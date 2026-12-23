// 首頁:上半是問候、AI 與進行中的旅程;下半是地球,轉到想去的地方按「出發」就開始排程。
import { Text } from '@/lib/Txt';
import { tr, tx } from '@/lib/i18n.ts';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Sparkles from 'lucide-react-native/icons/sparkles';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Nav from 'lucide-react-native/icons/navigation';
import MapI from 'lucide-react-native/icons/map';
import Play from 'lucide-react-native/icons/play';
import Bell from 'lucide-react-native/icons/bell';
import { addDays, daysUntil, wallClock } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { Coach, type Anchor } from '@/lib/Coach';
import { useTour } from '@/lib/demo/DemoBar';
import { demoOn } from '@/lib/demo/state.ts';
import { Globe } from '@/lib/GlobeView';
import type { Spot } from '@/lib/globe.ts';
import { AskBox, countdown, dateLine } from '@/lib/TripBits';
import { guideOf } from '@/lib/missions';
import { BOOKING } from '@/lib/meta';
import { repo } from '@/lib/repo';
import { useStore } from '@/lib/store';
import { nextUp } from '@/lib/timeline';
import { nowLocal, toHM } from '@core/dates.ts';
import { clockOf, soonest } from '@/lib/journey.ts';
import { buildReminders } from '@/lib/reminders';
import { useBusy } from '@/lib/useDirty';
import { Logo } from '@/lib/Logo';
import { Btn, Card, Empty, H1, H2, IconBtn, M, Row, Sheet, T, Tag, useC, type IconT } from '@/lib/ui';

const QUICK: { k: string; name: string; icon: IconT }[] = [
  ...(['flight', 'hotel', 'train', 'restaurant', 'ticket'] as const).map((k) => ({ k, name: k === 'train' ? '交通' : BOOKING[k].name, icon: BOOKING[k].icon })), { k: 'map', name: '地圖', icon: MapI }];

export default function Home() {
  const c = useC(), ins = useSafeAreaInsets(), router = useRouter(), { active, bundles, profile, error, reload, run } = useStore(), win = useWindowDimensions(), [ask, setAsk] = useState(false), [ready, setReady] = useState<Record<string, string> | null>(null), [busy, guard] = useBusy(), tour = useTour(), say = useRef<Anchor>(null), ball = useRef<Anchor>(null);
  const h = wallClock().getHours(), hi = h < 5 ? '夜深了' : h < 11 ? '早安' : h < 18 ? '午安' : '晚安', small = win.height < 700, on = active && (daysUntil(active.trip.depart_date) ?? 1) <= 0;
  const soon = useMemo(() => bundles.some((b) => buildReminders(b, nowLocal()).some((r) => r.at.slice(0, 10) <= addDays(nowLocal().slice(0, 10), 1))), [bundles]); // 今明兩天有提醒才亮紅點
  const depart = (s: Spot) => guard(async () => {
    let id = ''; const d = s.name; if (demoOn()) await tour.leave(); // 在示範裡從地球出發:結束示範,排自己的
    if (await run(async () => { id = (await repo.createTrip({ title: `${d}之旅`, destination: d, depart_date: null, return_date: null, travelers: 2, budget: null, mode: 'self', pace: 'normal', needs: [], styles: [], lat: Math.round(s.lat * 1e4) / 1e4, lng: Math.round(s.lng * 1e4) / 1e4, country: s.a })).id; })) router.push({ pathname: '/trip/canvas', params: { id, fresh: '1' } });
  });
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: 10 }}>
        <View style={{ paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: small && active ? 0 : 8 }}><Logo /><Text style={{ flex: 1, color: c.ink, fontSize: 20, fontWeight: '800', letterSpacing: -0.2 }}>TravelOS</Text>
            <View><IconBtn round icon={Bell} label="旅程提醒" color={c.ink} onPress={() => router.navigate('/me')} />{soon && <View pointerEvents="none" style={{ position: 'absolute', right: 2, top: 1, width: 10, height: 10, borderRadius: 5, backgroundColor: c.badFill, borderWidth: 1.5, borderColor: c.soft }} />}</View></View>
          {!(small && active) && <><T style={{ color: c.mu }}>{hi}{profile.display_name ? tx`，${profile.display_name}` : ''}</T><H1>{active ? on ? '旅途愉快' : '下一站，準備好了嗎？' : '下一趟，想去哪裡？'}</H1></>}
          {error && <Empty title="資料讀取失敗" body={error}><Btn title="重新讀取" onPress={reload} /></Empty>}
          {active && on && <View style={{ marginTop: 10 }}><ActiveTrip b={active} on tight={small} /></View>}
          <View ref={say} collapsable={false}><Pressable role="button" aria-label={tr('跟 AI 說想去哪裡')} onPress={() => setAsk(true)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderRadius: 27, backgroundColor: c.soft, paddingHorizontal: 18, marginTop: 12, marginBottom: 12, opacity: pressed ? 0.75 : 1 })}><Sparkles size={19} color={c.brand} /><Text style={{ color: c.mu, fontSize: 15, flex: 1, fontWeight: '600' }}>跟 AI 說想去哪裡、去幾天</Text></Pressable></View>
          {ready && <Btn small kind="soft" title="查看整理好的旅程" style={{ marginBottom: 12 }} onPress={() => { const params = ready; setReady(null); router.push({ pathname: '/trip/form', params }); }} />}
          {active && !on && <ActiveTrip b={active} on={false} />}
          {!active && <Btn small kind="text" icon={Play} title="走一趟示範旅途" busy={busy} onPress={() => guard(() => tour.start())} />}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {QUICK.map(({ k, name, icon: I }) => <Pressable key={k} role="button" aria-label={tr(name)} onPress={() => k !== 'map' ? router.navigate({ pathname: '/explore', params: { cat: k } }) : active ? router.push({ pathname: '/trip/[id]', params: { id: active.trip.id, tab: 'map' } }) : router.navigate({ pathname: '/explore', params: { cat: 'place' } })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.edge, opacity: pressed ? 0.6 : 1 })}><I size={18} color={c.brand} /><Text style={{ fontSize: 15, fontWeight: '600', color: c.ink }}>{name}</Text></Pressable>)}
        </ScrollView>
      </ScrollView>
      <View ref={ball} collapsable={false} style={{ height: Math.max(210, Math.round((win.height - 90 - ins.bottom) * (on ? (small ? 0.44 : 0.52) : active ? (small ? 0.44 : 0.54) : 0.58))) }}><Globe onDepart={depart} busy={busy} /></View>
      {ask && <Sheet title="AI 旅遊助理" onClose={() => setAsk(false)}><AskBox bare onGo={() => setAsk(false)} onReady={setReady} /></Sheet>}
      <Coach id="home" hold={ask || !!active} hints={[{ at: say, text: '最快的方法：點這裡，說一句想去哪裡、去幾天。', round: 34 }, { at: ball, text: '還沒決定去哪，就轉一轉地球，點一個國家看看。' }]} />
    </View>
  );
}
function ActiveTrip({ b, on, tight }: { b: Bundle; on: boolean; tight?: boolean }) {
  const c = useC(), router = useRouter(), g = guideOf(b), now = nowLocal(), u = on ? nextUp(b, now) : null, e = on ? soonest(b, now) : null, line = on ? (e ? tx`${e.on ? '現在' : '接下來'}：${clockOf(e.s)} ${e.s.title}` : u?.left ? tx`今天還有 ${u.left} 項沒勾選` : '今天沒有其他安排了') : g.next ? tx`現在做這件事：${g.next.title}` : '這階段都準備好了';
  return <Card label={tx`開啟${b.trip.title}`} style={{ paddingVertical: tight ? 10 : 14, paddingHorizontal: 16 }} onPress={() => router.push(`/trip/${b.trip.id}`)}>
    <Row><H2 lines={tight ? 1 : undefined} style={{ flex: 1 }}>{b.trip.title}</H2><Tag text={countdown(b)} tone="accent" /></Row>
    {!tight && <M>{dateLine(b)}</M>}
    <Row style={{ marginTop: tight ? 0 : 6 }}><T lines={1} style={{ flex: 1, fontSize: 15 }}>{line}</T><ChevronRight size={18} color={c.mu} /></Row>
    {on && <Btn small icon={Nav} title="旅行模式" style={{ marginTop: tight ? 6 : 10 }} onPress={() => router.push({ pathname: '/trip/live', params: { id: b.trip.id } })} />}
  </Card>;
}
