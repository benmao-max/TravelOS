import { tx } from '@/lib/i18n.ts';
import { MemoryPeek } from '@/lib/MemoryCard';
import ListIcon from 'lucide-react-native/icons/list-checks';
import { useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import UserPlus from 'lucide-react-native/icons/user-plus';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import BlocksI from 'lucide-react-native/icons/blocks';
import Bot from 'lucide-react-native/icons/bot';
import Nav from 'lucide-react-native/icons/navigation';
import { nowLocal, tripDays } from '@core/dates.ts';
import { canEdit, isOwner, type Bundle, type Mode } from '@core/types.ts';
import { AgencyOffers } from '@/lib/AgencyOffers';
import { BookingCard, when } from '@/lib/BookingCard';
import { BudgetTab } from '@/lib/BudgetTab';
import { packCount, packList } from '@/lib/packing.ts';
import { dayToday, hasAny } from '@/lib/journey.ts';
import { Coach, type Anchor } from '@/lib/Coach';
import { useTour } from '@/lib/demo/DemoBar';
import { guideOf } from '@/lib/missions';
import { buildReminders } from '@/lib/reminders';
import { repo } from '@/lib/repo';
import { RouteMap } from '@/lib/RouteMap';
import { useBundle, useStore } from '@/lib/store';
import { Faces, useTeam } from '@/lib/team';
import { TeamSheet } from '@/lib/TeamSheet';
import { NextStep, SelfList } from '@/lib/TripBits';
import { AskEdit } from '@/lib/components/AskEdit';
import { DayPlan } from '@/lib/components/DayPlan';
import { Hero } from '@/lib/components/Hero';
import { RouteTimeline } from '@/lib/components/RouteTimeline';
import { TaskList } from '@/lib/components/TaskList';
import { homeTasks } from '@/lib/homeTasks.ts';
import { Stat } from '@/lib/Overview';
import { stopDays, stopsOf } from '@core/route.ts';
import { B, Bar, Btn, Card, Chips, Empty, H2, IconBtn, M, Row, Screen, ScrollCtx, useC } from '@/lib/ui';

const TABS = [['next', '總覽'], ['plan', '行程'], ['map', '地圖'], ['orders', '訂單'], ['budget', '預算']] as const;
type Tab = (typeof TABS)[number][0];
export default function TripScreen() {
  const p = useLocalSearchParams<{ id: string; tab?: string; day?: string }>(), b = useBundle(p.id), router = useRouter(), c = useC(), { run } = useStore();
  const valid = TABS.some(([k]) => k === p.tab) ? (p.tab as Tab) : null, [tab, setTab] = useState<Tab>(valid ?? 'next'), [team, setTeam] = useState(false), tour = useTour(), tabs = useRef<Anchor>(null), [day, setDay] = useState(() => Number(p.day) || (b && dayToday(b)) || 1), pals = useRef<Anchor>(null);
  useTeam(b);
  useEffect(() => { if (valid) setTab(valid); }, [valid]);
  const go = (k: Tab) => { setTab(k); router.setParams({ tab: k }); };
  const see = (d: number) => { setDay(d); go('plan'); };
  if (!b) return <Screen title="旅程"><Empty title="找不到這趟旅程" body="可能已經刪除了。"><Btn title="回到我的旅程" onPress={() => router.replace('/trips')} /></Empty></Screen>;
  const id = b.trip.id, can = canEdit(b), orders = b.share?.orders !== false;
  return (
    <Screen title={b.trip.title} over={<Coach id="trip" hold={team} hints={[{ at: tabs, text: '這趟旅程的東西都在這一排：整趟總覽、每天的行程、地圖、訂單和預算。' }, ...(isOwner(b) ? [{ at: pals, text: '要和朋友一起排，按這裡邀請。', round: 30 }] : [])]} />}
      right={<Row><View ref={pals} collapsable={false}>{b.share ? <Faces b={b} onPress={() => setTeam(true)} /> : <IconBtn round icon={UserPlus} color={c.ink} label="邀請旅伴" onPress={() => setTeam(true)} />}</View>{can && <IconBtn round icon={Pencil} color={c.ink} label="編輯旅程" onPress={() => router.push({ pathname: '/trip/form', params: { id } })} />}</Row>}
      footer={<AskEdit b={b} day={tab === 'plan' ? day : null} />}>
      <View ref={tabs} collapsable={false}><Chips scroll label="旅程分頁" items={TABS} value={tab} onChange={go} /></View>
      {tab === 'next' && <>
        <Hero b={b} height={180} />
        <FirstTask b={b} />
        <Row style={{ marginBottom: 12, gap: 8 }}><Stat box n={tripDays(b.trip) ?? (stopDays(b.trip) || '–')} name="天數" /><Stat box n={stopsOf(b.trip).length} name="城市" /><Stat box n={b.items.filter((i) => i.kind === 'place' || i.kind === 'meal').length} name="景點與餐廳" /><Stat box n={b.bookings.filter((x) => !x.status.startsWith('cancel')).length} name="訂單" /></Row>
        <RouteTimeline b={b} onDay={see} />
        {can ? <Chips label="安排方式" items={[['ai', 'AI 輔助安排'], ['self', '自行安排']] as const} value={b.trip.mode} onChange={(m: Mode) => { if (m !== b.trip.mode) run(() => repo.updateTrip(id, { mode: m })); }} /> : <Card><B>你在這趟旅程只能看</B><M style={{ fontSize: 15 }}>行程有變動時會自動更新。想一起排，請旅伴把你改成「可以編輯」。</M></Card>}
        {hasAny(b) && <Btn icon={Nav} kind={guideOf(b).phase === 'during' ? 'main' : 'soft'} title="旅行模式" style={{ marginBottom: 12 }} onPress={() => router.push({ pathname: '/trip/live', params: { id } })} />}
        <NextStep b={b} />
        {guideOf(b).phase !== 'after' && <PackCard b={b} />}
        {isOwner(b) && <AgencyOffers b={b} />}
        {(b.trip.mode === 'ai' || guideOf(b).phase !== 'before') && <MoreList b={b} />}
        <Reminders b={b} />
      </>}
      {tab === 'plan' && <PlanTab b={b} day={day} onDay={setDay} />}
      {tab === 'map' && <RouteMap b={b} />}
      {tab === 'orders' && !orders && <Empty title="沒有分享訂單" body="建立這趟旅程的人沒有分享訂單與花費。要看機票或住宿，請直接問他。" />}
      {tab === 'orders' && orders && <>
        {[...b.bookings].sort((x, y) => (x.start_local ?? '9').localeCompare(y.start_local ?? '9')).map((x) => <BookingCard key={x.id} x={x} />)}
        {!b.bookings.length && <Empty title="還沒有訂單" body="訂好機票、住宿後記錄在這裡，排行程時就會自動避開。" />}
        {can && <Btn icon={Plus} title="記錄訂單" onPress={() => router.push({ pathname: '/booking/form', params: { trip: id } })} />}
      </>}
      {tab === 'budget' && (orders ? <BudgetTab b={b} /> : <Empty title="沒有分享花費" body="建立這趟旅程的人沒有分享訂單與花費。" />)}
      {team && <TeamSheet b={b} onClose={() => setTeam(false)} onDemo={() => tour.start()} />}
    </Screen>
  );
}
/** 封面下面一列:現在最該做的一件事 */
function FirstTask({ b }: { b: Bundle }) { return homeTasks(b, nowLocal(), 1).length ? <Card style={{ padding: 0, marginTop: 0 }}><TaskList b={b} max={1} flat /></Card> : null; }
function PackCard({ b }: { b: Bundle }) {
  const router = useRouter(), { done, all } = packCount(packList(b));
  return <Card label={tx`行李清單，收好 ${done} 樣，共 ${all} 樣`} onPress={() => router.push({ pathname: '/trip/packing', params: { id: b.trip.id } })}><Row style={{ justifyContent: 'space-between' }}><H2>行李清單</H2><M>{`${done} / ${all}`}</M></Row><View style={{ marginTop: 10 }}><Bar pct={all ? (done / all) * 100 : 0} /></View></Card>;
}
function MoreList({ b }: { b: Bundle }) {
  const [open, setOpen] = useState(false);
  return open ? <><SelfList b={b} /><Btn small kind="text" title="收起清單" onPress={() => setOpen(false)} /></> : <Btn small kind="text" title="看完整準備清單" onPress={() => setOpen(true)} />;
}
function Reminders({ b }: { b: Bundle }) {
  const c = useC(), list = buildReminders(b, nowLocal());
  if (!list.length) return null;
  return <Card><H2>接下來的提醒</H2>{list.slice(0, 4).map((r) => <View key={r.key} style={{ borderTopWidth: 1, borderColor: c.line, marginTop: 10, paddingTop: 10 }}><M>{when(r.at)}</M><B>{r.title}</B><M style={{ fontSize: 15 }}>{r.body}</M></View>)}</Card>;
}
function PlanTab({ b, day, onDay }: { b: Bundle; day: number; onDay: (d: number) => void }) {
  const router = useRouter(), id = b.trip.id, has = b.items.length > 0, sc = useContext(ScrollCtx); useEffect(() => { sc.by(-sc.y()); }, []); // 從總覽點城市過來時,從最上面開始看
  return <>
    <Row style={{ marginBottom: 12, flexWrap: 'wrap' }}><Btn small icon={BlocksI} kind={has ? 'soft' : 'main'} title="打開排程畫布" style={{ flexGrow: 1 }} onPress={() => router.push({ pathname: '/trip/canvas', params: { id } })} />{has && <Btn small icon={ListIcon} kind="soft" title="出發前清單" style={{ flexGrow: 1 }} onPress={() => router.push({ pathname: '/trip/checklist', params: { id } })} />}</Row>
    {canEdit(b) && !has && <Btn icon={Bot} kind="soft" title="請 AI 排一份" onPress={() => router.push({ pathname: '/trip/plan', params: { id } })} style={{ marginBottom: 16 }} />}
    <MemoryPeek b={b} />
    <DayPlan b={b} day={day} onDay={onDay} />
    {canEdit(b) && has && <Btn icon={Bot} small kind="text" title="請 AI 重新排一份" onPress={() => router.push({ pathname: '/trip/plan', params: { id } })} style={{ marginTop: 12 }} />}
  </>;
}
