// 旅程相關的共用區塊：一句話開始、封面卡、下一步卡、自行安排清單、今天卡
import { isMulti, stopsOf, tripOn, wayLine } from '@core/route.ts';
import { treksOf } from './trek.ts';
import { Text } from './Txt';
import { tr, tx } from './i18n.ts';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { addDays, daysUntil, nowLocal, shortDate, tripDays } from '@core/dates.ts';
import { canEdit, type Bundle } from '@core/types.ts';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Check from 'lucide-react-native/icons/check';
import CircleI from 'lucide-react-native/icons/circle';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Nav from 'lucide-react-native/icons/navigation';
import Open from 'lucide-react-native/icons/arrow-up-right';
import { explain, hasAi, parseTrip } from './ai';
import { buildMissions, guideOf, type Mission } from './missions';
import { linksFor, mapItem, mapSearch } from './links';
import { useAiConsent } from './consent';
import { nextUp } from './timeline';
import { setDone } from './canvasOps';
import { repo } from './repo';
import { useStore } from './store';
import { Photo } from './components/Photo';
import { supabase } from './supabase';
import { B, Bar, Btn, Card, Gap, H1, H2, LinkBtn, M, R, Row, Sheet, space, T, Tag, useC, useToast } from './ui';

export function dateLine(b: Bundle) {
  const { depart_date: a, return_date: z } = b.trip, n = tripDays(b.trip);
  return a ? `${shortDate(a)}${z ? ` – ${shortDate(z)}` : ''}${n ? tx` · ${n} 天` : ''}` : '日期未定';
}
export function countdown(b: Bundle) {
  const n = daysUntil(b.trip.depart_date), r = daysUntil(b.trip.return_date ?? b.trip.depart_date);
  return n === null ? '規劃中' : r! < 0 ? '已結束' : n > 0 ? tx`倒數 ${n} 天` : n === 0 ? '今天出發' : tx`第 ${1 - n} 天`;
}

/** GPT 版首頁的核心：一句話開始規劃 */
export function AskBox({ bare, start = '', onGo, onReady }: { bare?: boolean; /** 先填好的句子(從範例點進來) */ start?: string; onGo?: () => void; onReady?: (p: Record<string, string>) => void } = {}) {
  const c = useC(), router = useRouter(), toast = useToast(), ok = useAiConsent();
  const [text, setText] = useState(start), [busy, setBusy] = useState(false);
  const focused = useIsFocused(), here = useRef(focused), [ready, setReady] = useState<Record<string, string> | null>(null);
  here.current = focused; const shown = useRef(true); useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);
  const open = (params: Record<string, string>) => { setReady(null); setText(''); onGo?.(); router.push({ pathname: '/trip/form', params }); };
  async function go() {
    if (busy) return;
    if (!text.trim()) return toast('先說說想去哪裡，例如「3/10 到 3/14 去東京」', 'bad');
    setBusy(true); setReady(null);
    try {
      const said = text.trim().slice(0, 1000), { draft, source } = await parseTrip(said, await ok());
      const params = { draft: JSON.stringify(draft), by: source, said: said.slice(0, 200) };
      // 等待期間使用者可能已經去看別的東西,不要把他拉走
      if (here.current && shown.current) open(params); else { onReady ? onReady(params) : setReady(params); toast('旅程資訊整理好了，回首頁就能查看'); }
    } catch (e: any) { toast(e.message, 'bad'); } finally { if (shown.current) setBusy(false); }
  }
  return (
    <Box bare={bare}>
      {!bare && <Row><Sparkles size={20} color={c.accent} /><H2>AI 旅遊助理</H2></Row>}
      <TextInput aria-label={tr('描述你想要的旅程')} multiline value={text} onChangeText={setText} maxLength={1000} placeholder={tr('想去哪裡？例如：3 月 10 號到 14 號去東京，2 個人，預算六萬，想吃美食')} placeholderTextColor={c.mu}
        style={{ minHeight: 92, marginTop: 12, borderRadius: R.m, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, color: c.ink, padding: 14, fontSize: 16, lineHeight: 24, textAlignVertical: 'top' }} />
      <Gap /><Btn title={busy ? '正在理解你的需求' : '開始規劃'} busy={busy} onPress={go} />
      {ready && <><Gap h={8} /><Btn kind="soft" title="查看整理好的旅程" onPress={() => open(ready)} /></>}
      <Gap h={4} /><Btn kind="text" small title="自己填寫表單" onPress={() => { onGo?.(); router.push('/trip/form'); }} />
    </Box>
  );
}

const Box = ({ bare, children }: { bare?: boolean; children: ReactNode }) => (bare ? <View>{children}</View> : <Card>{children}</Card>);

export function TripCover({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter();
  return <Card label={tx`開啟${b.trip.title}`} style={{ padding: 0, overflow: 'hidden' }} onPress={() => router.push(`/trip/${b.trip.id}`)}>
    <View><Photo dest={b.trip.destination} height={128} /><View style={{ position: 'absolute', right: 12, bottom: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}><Open size={19} color={c.ink} /></View></View>
    <View style={{ padding: 16 }}><Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}><H2 style={{ flex: 1 }}>{b.trip.title}</H2><Tag text={countdown(b)} tone={daysUntil(b.trip.return_date ?? b.trip.depart_date)! < 0 ? 'soft' : 'tint'} /></Row>
      <M style={{ marginTop: 2, fontSize: 15 }}>{tx`${wayLine(b.trip).map((x) => tr(x)).join(' → ')} · ${dateLine(b)} · ${b.trip.travelers} 人`}</M></View>
  </Card>;
}

const CAT = { flight: 'flight', hotel: 'hotel', train: 'train', restaurant: 'restaurant', ticket: 'ticket' } as const;

/** AI 輔助模式：永遠只有一件「現在要做的事」 */
export function GuideCard({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), toast = useToast(), ok = useAiConsent(), { run } = useStore();
  const g = guideOf(b), step = g.next;
  const [tip, setTip] = useState<{ k: string; t: string } | null>(null), [busy, setBusy] = useState(false), [ai, setAi] = useState(false);
  const key = `${b.trip.id}/${g.phase}/${step?.id}/${b.bookings.length}`;
  useEffect(() => { hasAi().then(setAi); }, []);
  async function more() {
    setBusy(true);
    try { setTip({ k: key, t: await explain(b, step, g.phase, await ok()) }); } catch (e: any) { toast(e.message, 'bad'); } finally { setBusy(false); }
  }
  if (g.phase === 'during') return <TodayCard b={b} />;
  if (g.phase === 'after') return <Card><H2>歡迎回來</H2><T style={{ marginTop: 4 }}>這趟旅程已經結束，行程、訂單與花費都留在這裡。</T></Card>;
  // 好幾站時,直接帶到還沒訂的那一段機票、那一站住宿
  const open = isMulti(b.trip) && step?.btype === 'flight' ? treksOf(b).find((x) => x.mode === 'plane' && !x.booked.length) : null, gap = open ? { from: open.from.name, to: open.to.name, day: open.day } : null, bed = isMulti(b.trip) && step?.btype === 'hotel' ? stopsOf(b.trip).find((s) => s.to > s.from && !b.bookings.some((x) => x.type === 'hotel' && !x.status.startsWith('cancel') && x.start_local && b.trip.depart_date && x.start_local.slice(0, 10) >= addDays(b.trip.depart_date, s.from - 1) && x.start_local.slice(0, 10) < addDays(b.trip.depart_date, s.to - 1))) ?? null : null;
  const link = step?.kind === 'booking' ? linksFor(CAT[step.btype as keyof typeof CAT] ?? 'train', gap?.to ?? b.trip.destination, b.trip, gap ? { from: gap.from, hop: gap.day } : bed ? { stay: bed } : {})[0] : null;
  return (
    <Card style={{ borderColor: c.accentFill, borderWidth: 2 }}>
      <Row style={{ justifyContent: 'space-between' }}><Row><Sparkles size={18} color={c.accent} /><B style={{ color: c.accent }}>{step ? '現在做這件事' : '目前都完成了'}</B></Row><M>{tx`這階段 ${g.doneCount}/${g.visible.length}`}</M></Row>
      <Gap h={8} /><Bar pct={(g.doneCount / Math.max(1, g.visible.length)) * 100} color={c.accentFill} /><Gap />
      <H1 style={{ fontSize: 22, lineHeight: 30 }}>{step?.title ?? '可以先放心了'}</H1>
      <T style={{ marginTop: 4, marginBottom: 14 }}>{tip?.k === key ? tip.t : step?.why ?? (g.upcoming ? tx`出發前 ${g.upcoming.from} 天左右，會提醒你「${g.upcoming.title}」。` : '準備事項都完成，期待出發。')}</T>
      <View style={{ gap: 8 }}>
        {step?.kind === 'dates' && <Btn title="設定日期" onPress={() => router.push({ pathname: '/trip/form', params: { id: b.trip.id } })} />}
        {step?.kind === 'plan' && <><Btn title="幫我排行程" onPress={() => router.push({ pathname: '/trip/plan', params: { id: b.trip.id } })} /><Btn kind="soft" title="自己用積木排" onPress={() => router.push({ pathname: '/trip/canvas', params: { id: b.trip.id } })} /></>}
        {step?.kind === 'booking' && link && <>
          <LinkBtn kind="main" title={tx`前往 ${link.name}`} url={link.url} />
          <Btn kind="soft" title="我訂好了，記錄訂單" onPress={() => router.push({ pathname: '/booking/form', params: { trip: b.trip.id, type: step.btype } })} />
          <Btn kind="text" small title="這次不需要" onPress={() => run(() => repo.setTask(b.trip.id, step.id, true), tx`已略過「${step.title}」`)} />
        </>}
        {step?.kind === 'confirm' && <Btn icon={Check} title="我完成了" onPress={() => run(() => repo.setTask(b.trip.id, step.id, true), tx`完成「${step.title}」`)} />}
        {ai && tip?.k !== key && <Btn kind="text" small busy={busy} title="請 AI 針對我的行程說明" onPress={more} />}
      </View>
    </Card>
  );
}

function useNow() { const [n, set] = useState(nowLocal()); useEffect(() => { const t = setInterval(() => set(nowLocal()), 30000); return () => clearInterval(t); }, []); return n; }
export function TodayCard({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), { run } = useStore(), now = useNow();
  const u = nextUp(b, now), e = u?.current ?? u?.next;
  // 航班等沒填地點的訂單查不到正確位置,就不顯示地圖按鈕
  const where = !e ? null : e.kind === 'item' ? (['place', 'meet', 'meal'].includes(e.item.kind) && !['午餐', '晚餐'].includes(e.item.title) ? mapItem(e.item, tripOn(b.trip, e.item.day_no).destination) : null) : e.booking.location ? mapSearch(e.booking.location, '') : ['hotel', 'restaurant', 'ticket'].includes(e.booking.type) ? mapSearch(e.booking.title, b.trip.destination) : null;
  const title = e ? (e.kind === 'item' ? e.item.title : e.booking.title) : null;
  return (
    <Card style={{ borderColor: c.accentFill, borderWidth: 2 }}>
      <B style={{ color: c.accent }}>{u ? tx`第 ${u.day.day_no} 天${u.day.note ? ` · ${tr(u.day.note)}` : ''}` : '旅途中'}</B>
      <H1 style={{ fontSize: 22, lineHeight: 30, marginTop: 4 }}>{title ? tx`${u!.current ? '現在' : '接下來'}：${e!.time ? e!.time + ' ' : ''}${title}` : !u?.day.entries.length ? '今天還沒有安排' : u.left ? tx`今天沒有其他安排了，還有 ${u.left} 項沒勾選` : '今天的安排都完成了'}</H1>
      {e?.kind === 'item' && e.item.note && <T style={{ marginTop: 4 }}>{e.item.note}</T>}
      {e?.kind === 'booking' && e.booking.location && <T style={{ marginTop: 4 }}>{tx`地點：${e.booking.location}`}</T>}
      <Gap /><View style={{ gap: 8 }}>
        {where && <LinkBtn kind="tint" icon={Nav} title="用 Google 地圖查怎麼去" url={where} />}
        {canEdit(b) && e?.kind === 'item' && <Btn kind="soft" icon={Check} title="已完成這一站" onPress={() => run(() => setDone(b.trip.id, e.item, true))} />}
        <Btn title="打開旅行模式" onPress={() => router.push({ pathname: '/trip/live', params: { id: b.trip.id } })} />
        <Btn kind="text" small title="問 AI 今天怎麼調整" onPress={() => router.push({ pathname: '/trip/chat', params: { id: b.trip.id } })} />
      </View>
    </Card>
  );
}

/** 準備的時間軸:左右滑,什麼時候該做什麼。確認類的點一下就打勾,其他的帶去該去的地方 */
export function PrepLine({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), { run } = useStore(), id = b.trip.id, left = daysUntil(b.trip.depart_date), list = [...buildMissions(b)].sort((x, y) => Number(x.done) - Number(y.done) || y.from - x.from);
  if (!list.length || guideOf(b).phase !== 'before') return null;
  const tap = (m: Mission) => { if (m.kind === 'confirm') run(() => repo.setTask(id, m.id, !m.done)); else if (m.kind === 'dates') router.push({ pathname: '/trip/form', params: { id } }); else if (m.kind === 'plan') router.push({ pathname: '/trip/canvas', params: { id } }); else if (m.done) router.push({ pathname: '/trip/[id]', params: { id, tab: 'orders' } }); else router.push({ pathname: '/booking/form', params: { trip: id, type: m.btype } }); };
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} role="group" aria-label={tr('準備時間軸')} style={{ marginHorizontal: -16, marginBottom: 14 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>{list.map((m) => { const late = !m.done && left !== null && m.from !== 999 && left <= m.from; return <Pressable key={m.id} role={m.kind === 'confirm' ? 'checkbox' : 'button'} aria-checked={m.kind === 'confirm' ? m.done : undefined} aria-label={tr(m.title)} onPress={() => tap(m)} style={({ pressed }) => ({ width: 164, minHeight: 84, borderRadius: R.l, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, padding: 14, gap: 4, opacity: pressed ? 0.6 : 1 })}>
    <Row style={{ gap: 6 }}>{m.done ? <CircleCheck size={17} color={c.ok} /> : <CircleI size={17} color={late ? c.warn : c.mu} />}<Text style={{ color: late ? c.warn : c.mu, fontSize: 13, lineHeight: 18, fontWeight: '600' }}>{m.done ? '完成' : late ? '現在就做' : m.from === 999 ? '越早越好' : tx`出發前 ${m.from} 天`}</Text></Row>
    <Text numberOfLines={2} style={{ color: m.done ? c.mu : c.ink, fontSize: 15, lineHeight: 21, fontWeight: '600', textDecorationLine: m.done ? 'line-through' : 'none' }}>{m.title}</Text></Pressable>; })}</ScrollView>;
}
/** 自行安排模式：全部攤開，順序自己決定 */
export function SelfList({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), { run } = useStore();
  const [pick, setPick] = useState<Mission | null>(null);
  const list = buildMissions(b), done = list.filter((m) => m.done).length;
  function tap(m: Mission) {
    if (m.kind === 'dates') return router.push({ pathname: '/trip/form', params: { id: b.trip.id } });
    if (m.kind === 'plan') return router.push({ pathname: '/trip/canvas', params: { id: b.trip.id } });
    if (m.kind === 'booking' && !m.done) return setPick(m);
    if (m.kind === 'booking' && m.done && !m.skipped) return router.push({ pathname: '/trip/[id]', params: { id: b.trip.id, tab: 'orders' } });
    run(async () => { if (m.done && m.kind === 'booking') await repo.setTask(b.trip.id, `${m.id}:ok`, false); await repo.setTask(b.trip.id, m.id, !m.done); });
  }
  const choose = (key: string) => { setPick(null); run(() => repo.setTask(b.trip.id, key, true)); };
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}><H2>準備清單</H2><M>{done}/{list.length}</M></Row>
      <M>{!canEdit(b) ? '這裡只列你自己要準備的事。' : b.share ? '護照、保險這類每個人自己打勾，其他的和旅伴共用。' : '順序和做不做都由你決定。'}</M><Gap h={4} />
      {list.map((m) => (
        <Row key={m.id} style={{ borderTopWidth: 1, borderColor: c.line, minHeight: 52 }}>
          <Pressable role="checkbox" aria-checked={m.done} aria-label={tr(m.title)} onPress={() => tap(m)} {...space(() => tap(m))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52 }}>
            {m.done ? <CircleCheck size={22} color={c.ok} /> : <CircleI size={22} color={c.mu} />}
            <Text style={{ flex: 1, fontSize: 16, color: m.done ? c.mu : c.ink }}>{m.title}{m.skipped ? '（不需要）' : ''}</Text>
          </Pressable>
          {m.kind === 'booking' && !m.done && <Btn small kind="soft" title="記錄訂單" onPress={() => router.push({ pathname: '/booking/form', params: { trip: b.trip.id, type: m.btype } })} />}
          {(m.kind === 'dates' || m.kind === 'plan') && !m.done && <ChevronRight size={20} color={c.mu} />}
        </Row>
      ))}
      {pick && <Sheet title={pick.title} onClose={() => setPick(null)}><View style={{ gap: 8 }}>
        <Btn title="記錄訂單" onPress={() => { setPick(null); router.push({ pathname: '/booking/form', params: { trip: b.trip.id, type: pick.btype } }); }} />
        <Btn kind="soft" title="已經訂好，不用記錄" onPress={() => choose(`${pick.id}:ok`)} />
        <Btn kind="soft" title="這次不需要" onPress={() => choose(pick.id)} />
      </View></Sheet>}
    </Card>
  );
}
export const NextStep = ({ b }: { b: Bundle }) => (b.trip.mode === 'self' && guideOf(b).phase === 'before' ? <SelfList b={b} /> : <GuideCard b={b} />);
export const DemoNote = () => (supabase ? null : <M style={{ textAlign: 'center', marginTop: 4 }}>單機模式：資料只存在這台裝置</M>);
