// 旅行模式:跟著行程走。現在輪到什麼,就顯示航班、導航、餐廳或飯店的畫面
import { Text } from '@/lib/Txt';
import { tr, tx } from '@/lib/i18n.ts';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Languages from 'lucide-react-native/icons/languages';
import Left from 'lucide-react-native/icons/chevron-left';
import Down from 'lucide-react-native/icons/chevron-down';
import Check from 'lucide-react-native/icons/check';
import MapIcon from 'lucide-react-native/icons/map';
import Wallet from 'lucide-react-native/icons/wallet';
import { nowLocal, shortDate, toHM } from '@core/dates.ts';
import { canEdit, type Bundle } from '@core/types.ts';
import { clockOf, firstDay, dateOf, hasAny, datesFrom, dayToday, isDemo, modeOf, nowAt, stepsOf, targetOf, type Step } from '@/lib/journey.ts';
import { Coach, type Anchor } from '@/lib/Coach';
import { demoOn } from '@/lib/demo/state.ts';
import { HoldCtx } from '@/lib/live/bits';
import { FlightView } from '@/lib/live/FlightView';
import { FoodView } from '@/lib/live/FoodView';
import { HotelView } from '@/lib/live/HotelView';
import { NavView } from '@/lib/live/NavView';
import { FirstPass, PassSheet } from '@/lib/live/PassSheet';
import { StopView } from '@/lib/live/StopView';
import { TranslateSheet, type Pick1 } from '@/lib/live/Translate';
import { isChinese, tongueOf } from '@/lib/locale.ts';
import { BOOKING, iconOf } from '@/lib/meta';
import { setDone } from '@/lib/canvasOps';
import { repo } from '@/lib/repo';
import { StayView } from '@/lib/live/StayView';
import { hotelOn } from '@/lib/stay.ts';
import { LegView } from '@/lib/live/LegView';
import { placeAt } from '@/lib/trek.ts';
import { useBundle, useStore } from '@/lib/store';
import { useTeam } from '@/lib/team';
import { takeJump } from '@/lib/today.ts';
import { dayCount } from '@/lib/timeline';
import { useBusy } from '@/lib/useDirty';
import { B, Btn, Empty, IconBtn, M, Screen, Sheet, st, TopBar, useC, useToast } from '@/lib/ui';

const CHIP = 84;
export function useNow(ms = 15_000) { const [n, set] = useState(nowLocal()); useEffect(() => { const t = setInterval(() => set(nowLocal()), ms); return () => clearInterval(t); }, [ms]); return n; }
type At = { day: number; key: string | null };
export default function Live() {
  const p = useLocalSearchParams<{ id: string; day?: string; key?: string; show?: string }>(), show = demoOn() ? p.show : undefined, b = useBundle(p.id), router = useRouter(), c = useC(), ins = useSafeAreaInsets(), win = useWindowDimensions(), { run } = useStore(), toast = useToast(), now = useNow(), [busy, guard] = useBusy();
  const auto = b ? nowAt(b, now) : null, today = b ? dayToday(b, now) : null, autoKey = auto?.s.key ?? null;
  // pick 是 null 代表跟著時間走;自己點過就停在那一步,直到按「回到現在」
  const [pick, setPick] = useState<At | null>(() => (p.key || p.day ? { day: Number(p.day) || 1, key: p.key ?? null } : null)), holds = useRef(0), last = useRef<At | null>(null), hold = useCallback(() => { holds.current++; return () => { holds.current--; }; }, []);
  useFocusEffect(useCallback(() => { const j = takeJump(p.id); if (j) setPick({ day: j.day, key: j.key }); }, [p.id])); // 從今日地圖點了某一站回來
  let at0 = pick; // 正在導航或給人看卡片時,時間到了也先不換頁
  if (!pick && auto) { const was = last.current; if (holds.current > 0 && was?.key && was.key !== autoKey && b && stepsOf(b, was.day).some((s) => s.key === was.key)) at0 = was; else last.current = { day: auto.day, key: autoKey }; }
  const kept = !pick && at0 ? at0 : null;
  useEffect(() => { if (kept) { setPick(kept); if (!demoOn()) toast(tx`時間到了：${auto?.s.title ?? '下一步'}。忙完再按「回到現在」`); } }, [kept?.key]);
  useEffect(() => { if (pick?.key && auto && pick.key === autoKey && pick.day === auto.day) setPick(null); }, [pick, autoKey]);
  const day = at0?.day ?? auto?.day ?? today ?? (b ? firstDay(b) : 1), steps = useMemo(() => (b ? stepsOf(b, day) : []), [b, day]), found = at0?.key ? steps.findIndex((s) => s.key === at0!.key) : -1, at = found >= 0 ? found : !at0 && auto ? Math.min(auto.i, steps.length - 1) : 0, s: Step | undefined = steps[at], away = !!auto && (auto.day !== day || autoKey !== s?.key);
  const [days, setDays] = useState(false), [talk, setTalk] = useState(false), [wallet, setWallet] = useState<'mine' | 'tap' | null>(null), [pass, setPass] = useState(false), [orders, setOrders] = useState<Record<string, Pick1[]>>({}), strip = useRef<ComponentRef<typeof ScrollView>>(null), body = useRef<ComponentRef<typeof ScrollView>>(null), top = useRef<Anchor>(null), foot = useRef<Anchor>(null), key = s?.key ?? '', order = orders[key] ?? [];
  useTeam(b, day);
  useEffect(() => { if (show !== 'pass' && show !== 'menu') return; const t = setTimeout(() => (show === 'pass' ? setPass(true) : setTalk(true)), Platform.OS === 'web' ? 0 : 650); return () => clearTimeout(t); }, [show]); // 示範旅途:等換頁動畫結束再打開,iPhone 才不會漏掉
  useEffect(() => { strip.current?.scrollTo({ x: Math.max(0, at * CHIP - Math.min(640, win.width) / 2 + CHIP / 2 + 12), animated: true }); body.current?.scrollTo({ y: 0, animated: false }); }, [key]);
  if (!b) return <Screen title="旅行模式"><Empty title="找不到這趟旅程" body="可能已經刪除了。"><Btn title="回到我的旅程" onPress={() => router.replace('/trips')} /></Empty></Screen>;
  const id = b.trip.id, here = placeAt(b, day, steps, at), v: Bundle = here === b.trip ? b : { ...b, trip: here }, tongue = tongueOf(here), // here:這一步人在哪個城市。翻譯、票卡、地圖都照它,不是整趟旅程只有一個國家
     back = () => (router.canGoBack() ? router.back() : router.replace(`/trip/${id}`)), total = dayCount(b), go = (k: number) => { const n = steps[k]; if (n) setPick({ day, key: n.key }); };
  const more = at + 1 < steps.length, todo = canEdit(b) && !!s?.item && !s.item.done && s.kind !== 'start', tomorrow = !more && !todo && day < total;
  const next = () => guard(async () => {
    if (tomorrow) return setPick({ day: day + 1, key: null });
    if (todo && !(await run(() => setDone(id, s!.item!, true)))) return; if (more) setPick({ day, key: steps[at + 1].key });
  });
  const nav = () => router.push({ pathname: '/trip/nav', params: { id, day: String(day), key } }), target = s?.kind === 'move' ? targetOf(b, steps, at) : null;
  const bar = (arrived?: boolean) => <View ref={foot} collapsable={false} style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(ins.bottom, 12), backgroundColor: c.bg }}>
    <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.float, alignItems: 'center', justifyContent: 'center' }}><IconBtn icon={Left} label="上一步" color={c.ink} disabled={at === 0} onPress={() => go(at - 1)} /></View>
    {away ? <Btn kind="soft" title="回到現在" onPress={() => setPick(null)} /> : null}
    <Btn style={{ flex: 1 }} kind={target && !arrived ? 'soft' : 'main'} busy={busy} title={arrived ? '完成這段，下一步' : more ? (todo ? '完成，下一步' : '下一步') : todo ? '完成最後一站' : tomorrow ? tx`看第 ${day + 1} 天` : '全部走完了'} disabled={!more && !todo && !tomorrow} onPress={next} /></View>;
  return <HoldCtx.Provider value={hold}><View style={{ flex: 1, backgroundColor: c.bg }}>
    <TopBar title={b.trip.title} onBack={back} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 8 }}>
      {hasAny(b) && <Pressable role="button" aria-label={tr('今日地圖')} onPress={() => router.push({ pathname: '/trip/today', params: { id, day: String(day), from: 'live' } })} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.float, alignItems: 'center', justifyContent: 'center' }}><MapIcon size={20} color={c.brand} /></Pressable>}
      <Pressable role="button" aria-label={tr('票卡夾')} onPress={() => setWallet('mine')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.float, alignItems: 'center', justifyContent: 'center' }}><Wallet size={20} color={c.brand} /></Pressable>
      <Pressable role="button" aria-label={tx`第 ${day} 天，換一天`} onPress={() => setDays(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: c.float }}><Text style={{ color: c.ink, fontSize: 15, fontWeight: '700' }}>{tx`第 ${day} 天`}</Text><Down size={16} color={c.mu} /></Pressable></View>} />
    <View style={[st.wide, { flex: 1 }]}>
      {!b.trip.depart_date && <NoDates b={b} />}
      {steps.length > 0 && <View ref={top} collapsable={false} style={{ flexGrow: 0 }}><ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} role="tablist" aria-label={tr('今天的步驟')} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}>
        {steps.map((x, k) => { const on = k === at, I = x.item ? iconOf(x.item) : BOOKING[x.booking!.type].icon, f = on ? c.onFill : x.item?.done ? c.mu : c.ink; return <Pressable key={x.key} role="tab" aria-selected={on} aria-label={`${clockOf(x)} ${tr(x.title)}`} onPress={() => go(k)} style={{ width: CHIP - 8, marginRight: 8, height: 62, borderRadius: 20, backgroundColor: on ? c.fill : c.card, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
          {x.item?.done && !on ? <Check size={20} color={c.ok} strokeWidth={2.6} /> : <I size={20} color={f} strokeWidth={2.3} />}<Text style={{ color: f, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{clockOf(x)}</Text>{x.key === autoKey && !on && <View style={{ position: 'absolute', top: 7, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: c.fill }} />}</Pressable>; })}
      </ScrollView></View>}
      {!s ? <><ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}><Empty title={tx`第 ${day} 天還沒有安排`} body="把積木排好，旅行模式就會一步一步帶你走。"><Btn title="打開排程畫布" onPress={() => router.push({ pathname: '/trip/canvas', params: { id, day: String(day) } })} /></Empty></ScrollView>{(away || tomorrow) && bar()}</>
        : target && (target.to || !s.item?.data?.leg) ? <NavView key={key} trip={here} to={target.to} from={target.from} mode={modeOf(s)} line={s.item?.data?.line} demo={isDemo(b)} play={show === 'walk'} bar={bar} onTap={() => setWallet('tap')} />
        : <><ScrollView ref={body} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 }}>
          {b.trip.depart_date && day !== (auto?.day ?? today) && <M style={{ marginBottom: 10, fontSize: 15 }}>{today ? tx`今天是第 ${today} 天，你正在看第 ${day} 天。` : '現在是預覽。出發後會照時間自動切到該做的那一步。'}</M>}
          {s.kind === 'leg' ? <LegView key={key} b={b} s={s} /> : s.kind === 'flight' ? <FlightView key={key} b={v} day={day} id={s.booking!.id} now={now} /> : s.kind === 'food' ? <FoodView key={key} b={v} s={s} tongue={tongue} order={order} onOrder={(l) => setOrders({ ...orders, [key]: l })} onGo={nav} /> : s.kind === 'stay' ? (() => { const h = hotelOn(b, dateOf(b, s.day)); return h ? <HotelView key={key} b={v} s={{ ...s, booking: h, role: 'start' }} tongue={tongue} onGo={nav} /> : <StayView key={key} b={b} s={s} onGo={nav} />; })() : s.kind === 'hotel' ? <HotelView key={key} b={v} s={s} tongue={tongue} onGo={nav} /> : <StopView key={key} b={v} s={s} onGo={nav} />}
        </ScrollView>
        {!isChinese(tongue) && s.kind !== 'flight' && s.kind !== 'leg' && <Pressable role="button" aria-label={tr('即時翻譯')} onPress={() => setTalk(true)} style={({ pressed }) => ({ position: 'absolute', right: 14, bottom: 88 + Math.max(ins.bottom, 10), flexDirection: 'row', alignItems: 'center', gap: 8, height: 58, borderRadius: 29, paddingHorizontal: 20, backgroundColor: c.night, transform: [{ scale: pressed ? 0.95 : 1 }], boxShadow: '0 6px 20px rgba(20,23,21,0.3)' })}><Languages size={23} color={c.onFill} strokeWidth={2.3} /><Text style={{ color: c.onFill, fontSize: 16, fontWeight: '800' }}>即時翻譯</Text></Pressable>}
        {bar()}</>}
    </View>
    {days && <Sheet title="看哪一天" onClose={() => setDays(false)}><View style={{ gap: 8 }}>{Array.from({ length: total }, (_, i) => i + 1).map((n) => <Btn key={n} kind={n === day ? 'main' : 'soft'} title={tx`第 ${n} 天${dateOf(b, n) ? tx`　${shortDate(dateOf(b, n)!)}` : ''}${n === today ? '　今天' : ''}`} onPress={() => { setPick(n === auto?.day ? null : { day: n, key: null }); setDays(false); }} />)}</View></Sheet>}
    {talk && <TranslateSheet tongue={tongue} order={order} onOrder={(l) => setOrders({ ...orders, [key]: l })} onClose={() => setTalk(false)} />}
    {wallet && <PassSheet b={v} first={wallet} onClose={() => setWallet(null)} />}{pass && <FirstPass b={v} onClose={() => setPass(false)} />}
    <Coach id="live" hold={!s || days || talk || !!wallet} hints={[{ at: top, text: '今天的每一步都在這裡，時間到了會自己往前。點任何一格可以先看。' }, { at: foot, text: '做完這一步就按這裡，換到下一步。', round: 32 }]} />
  </View></HoldCtx.Provider>;
}
/** 從地球開始的旅程還沒有日期:訂單放不進任何一天,也沒辦法照時間切換 */
function NoDates({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), { run } = useStore(), [busy, guard] = useBusy(), d = datesFrom(b), has = b.bookings.some((x) => x.start_local && !x.status.startsWith('cancel'));
  return <View style={{ backgroundColor: c.card, borderRadius: 24, padding: 16, marginHorizontal: 16, marginBottom: 12 }}><B>這趟還沒設定日期</B><M style={{ marginBottom: 10 }}>{has ? '設定後才會顯示航班和飯店，並照時間切換。' : '設定後才會照時間自動切到該做的那一步。'}</M>
    {canEdit(b) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{d && <Btn small busy={busy} title={tx`用訂單日期 ${shortDate(d.depart_date)}–${shortDate(d.return_date)}`} onPress={() => guard(() => run(() => repo.updateTrip(b.trip.id, d), '日期已設定'))} />}<Btn small kind={d ? 'soft' : 'main'} title="自己設定日期" onPress={() => router.push({ pathname: '/trip/form', params: { id: b.trip.id } })} /></View>}</View>;
}
