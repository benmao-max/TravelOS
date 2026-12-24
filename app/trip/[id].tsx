import { join, tr, tx } from '@/lib/i18n.ts';
import { flight } from '@/lib/canvas.ts';
import { MemoryPeek } from '@/lib/MemoryCard';
import ListIcon from 'lucide-react-native/icons/list-checks';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import UserPlus from 'lucide-react-native/icons/user-plus';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import BlocksI from 'lucide-react-native/icons/blocks';
import CircleI from 'lucide-react-native/icons/circle';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Bot from 'lucide-react-native/icons/bot';
import Nav from 'lucide-react-native/icons/navigation';
import { nowLocal, shortDate, todayStr } from '@core/dates.ts';
import { canEdit, isOwner, type Bundle, type Item, type Mode } from '@core/types.ts';
import { AgencyOffers } from '@/lib/AgencyOffers';
import { BookingCard, when } from '@/lib/BookingCard';
import { BudgetTab } from '@/lib/BudgetTab';
import { BlockSheet, itemSub } from '@/lib/Blocks';
import { setDone } from '@/lib/canvasOps';
import { packCount, packList } from '@/lib/packing.ts';
import { BOOKING, iconOf } from '@/lib/meta';
import { hasAny } from '@/lib/journey.ts';
import { Coach, type Anchor } from '@/lib/Coach';
import { useTour } from '@/lib/demo/DemoBar';
import { guideOf } from '@/lib/missions';
import { buildReminders } from '@/lib/reminders';
import { repo } from '@/lib/repo';
import { RouteMap } from '@/lib/RouteMap';
import { useBundle, useStore } from '@/lib/store';
import { Faces, useTeam } from '@/lib/team';
import { TeamSheet } from '@/lib/TeamSheet';
import { buildDays } from '@/lib/timeline';
import { NextStep, SelfList, TripCover } from '@/lib/TripBits';
import { B, Bar, Btn, Card, Chips, Empty, Gap, H2, IconBtn, M, Row, Screen, T, useC } from '@/lib/ui';

const TABS = [['next', '準備'], ['plan', '行程'], ['map', '地圖'], ['orders', '訂單'], ['budget', '預算']] as const;
type Tab = (typeof TABS)[number][0];
export default function TripScreen() {
  const p = useLocalSearchParams<{ id: string; tab?: string }>(), b = useBundle(p.id), router = useRouter(), c = useC(), { run } = useStore();
  const valid = TABS.some(([k]) => k === p.tab) ? (p.tab as Tab) : null, [tab, setTab] = useState<Tab>(valid ?? 'next'), [team, setTeam] = useState(false), tour = useTour(), tabs = useRef<Anchor>(null), pals = useRef<Anchor>(null);
  useTeam(b);
  useEffect(() => { if (valid) setTab(valid); }, [valid]);
  const go = (k: Tab) => { setTab(k); router.setParams({ tab: k }); };
  if (!b) return <Screen title="旅程"><Empty title="找不到這趟旅程" body="可能已經刪除了。"><Btn title="回到我的旅程" onPress={() => router.replace('/trips')} /></Empty></Screen>;
  const id = b.trip.id, can = canEdit(b), orders = b.share?.orders !== false;
  return (
    <Screen title={b.trip.title} over={<Coach id="trip" hold={team} hints={[{ at: tabs, text: '這趟旅程的東西都在這一排：準備事項、每天的行程、地圖、訂單和預算。' }, ...(isOwner(b) ? [{ at: pals, text: '要和朋友一起排，按這裡邀請。', round: 30 }] : [])]} />}
      right={<Row><View ref={pals} collapsable={false}>{b.share ? <Faces b={b} onPress={() => setTeam(true)} /> : <IconBtn round icon={UserPlus} color={c.ink} label="邀請旅伴" onPress={() => setTeam(true)} />}</View>{can && <IconBtn round icon={Pencil} color={c.ink} label="編輯旅程" onPress={() => router.push({ pathname: '/trip/form', params: { id } })} />}</Row>}
      footer={<Btn icon={Bot} kind="soft" title="問 AI" onPress={() => router.push({ pathname: '/trip/chat', params: { id } })} />}>
      <View ref={tabs} collapsable={false}><Chips scroll label="旅程分頁" items={TABS} value={tab} onChange={go} /></View>
      {tab === 'next' && <>
        <TripCover b={b} big />
        {can ? <Chips label="安排方式" items={[['ai', 'AI 輔助安排'], ['self', '自行安排']] as const} value={b.trip.mode} onChange={(m: Mode) => { if (m !== b.trip.mode) run(() => repo.updateTrip(id, { mode: m })); }} /> : <Card><B>你在這趟旅程只能看</B><M style={{ fontSize: 15 }}>行程有變動時會自動更新。想一起排，請旅伴把你改成「可以編輯」。</M></Card>}
        {hasAny(b) && <Btn icon={Nav} kind={guideOf(b).phase === 'during' ? 'main' : 'soft'} title="旅行模式" style={{ marginBottom: 12 }} onPress={() => router.push({ pathname: '/trip/live', params: { id } })} />}
        <NextStep b={b} />
        {guideOf(b).phase !== 'after' && <PackCard b={b} />}
        {isOwner(b) && <AgencyOffers b={b} />}
        {(b.trip.mode === 'ai' || guideOf(b).phase !== 'before') && <MoreList b={b} />}
        <Reminders b={b} />
      </>}
      {tab === 'plan' && <PlanTab b={b} />}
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
function PlanTab({ b }: { b: Bundle }) {
  const router = useRouter(), id = b.trip.id;
  return <>
    <Btn icon={BlocksI} title="打開排程畫布" onPress={() => router.push({ pathname: '/trip/canvas', params: { id } })} style={{ marginBottom: 8 }} />
    {canEdit(b) && <Btn icon={Bot} kind="soft" title={b.items.length ? '請 AI 重新排一份' : '請 AI 排一份'} onPress={() => router.push({ pathname: '/trip/plan', params: { id } })} style={{ marginBottom: 16 }} />}
    <MemoryPeek b={b} />
    {b.items.length > 0 && <Btn icon={ListIcon} kind="soft" title="出發前清單" onPress={() => router.push({ pathname: '/trip/checklist', params: { id } })} style={{ marginBottom: 16 }} />}
    {b.items.length ? <ListView b={b} /> : <M style={{ textAlign: 'center', fontSize: 15 }}>排好的行程會在這裡列成清單。</M>}
  </>;
}
function ListView({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), { run } = useStore(), days = buildDays(b), id = b.trip.id, can = canEdit(b), [see, setSee] = useState<Item | null>(null);
  return <>
    {days.map((d) => {
      return (
        <Card key={d.day_no} style={d.date === todayStr() ? { borderColor: c.accentFill, borderWidth: 2 } : undefined}>
          <Row><View style={{ flex: 1 }}><H2>{tx`第 ${d.day_no} 天${d.date ? ` · ${shortDate(d.date)}` : ''}`}</H2>{d.note && <M style={{ fontSize: 15 }}>{d.note}</M>}</View><IconBtn icon={BlocksI} color={c.brand} label={tx`在畫布打開第 ${d.day_no} 天`} onPress={() => router.push({ pathname: '/trip/canvas', params: { id, day: String(d.day_no) } })} /></Row>
          {d.warnings.length > 0 && <View style={{ backgroundColor: c.warnSoft, borderRadius: 10, padding: 10, marginTop: 8 }}>{d.warnings.map((w) => <T key={w} style={{ color: c.warn, fontSize: 15 }}>{w}</T>)}</View>}
          {!d.entries.length && <M style={{ marginTop: 8 }}>這天還沒有安排。</M>}
          {d.entries.map((e) => {
            const bk = e.kind === 'booking' ? BOOKING[e.booking.type] : null, I = e.kind === 'item' ? iconOf(e.item) : bk!.icon;
            return (
              <Row key={e.key} style={{ alignItems: 'flex-start', paddingTop: 12, gap: 10 }}>
                <B style={{ width: 48, color: e.time ? c.ink : c.mu }}>{e.kind === 'item' && e.item.kind === 'stay' && flight(e.item) ? '—' : e.time ?? '—'}</B>
                <Pressable role="button" aria-label={can ? tx`編輯 ${e.kind === 'item' ? e.item.title : e.booking.title}` : tr(e.kind === 'item' ? e.item.title : e.booking.title)} style={{ flex: 1, flexDirection: 'row', gap: 10, minHeight: 44 }} onPress={() => e.kind === 'item' ? can ? router.push({ pathname: '/trip/item', params: { trip: id, id: e.item.id } }) : setSee(e.item) : router.push({ pathname: '/booking/form', params: { trip: id, id: e.booking.id } })}>
                  <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: bk ? c.accentSoft : c.soft, alignItems: 'center', justifyContent: 'center' }}><I size={17} color={bk ? c.accent : c.brand} /></View>
                  <View style={{ flex: 1 }}>
                    <B style={e.kind === 'item' && e.item.done ? { color: c.mu, textDecorationLine: 'line-through' } : undefined}>{e.kind === 'item' ? e.item.title : tx`${e.role === 'start' ? bk!.start : bk!.end}：${e.booking.title}`}</B>
                    <M>{e.kind === 'item' ? join([itemSub(e.item), e.item.kind === 'memo' ? null : e.item.note], ' · ') : '訂單'}</M>
                  </View>
                </Pressable>
                {can && e.kind === 'item' && !['start', 'memo'].includes(e.item.kind) && <IconBtn icon={e.item.done ? CircleCheck : CircleI} color={e.item.done ? c.ok : c.mu} label={e.item.done ? tx`${e.item.title}改為未完成` : tx`${e.item.title}標記完成`} onPress={() => run(() => setDone(id, e.item, !e.item.done))} />}
              </Row>
            );
          })}
        </Card>
      );
    })}
    <Gap h={4} /><M>營業時間、票價與交通請以官方資訊為準。</M>
    {see && <BlockSheet b={b} i={b.items.find((x) => x.id === see.id) ?? see} at={null} onClose={() => setSee(null)} />}
  </>;
}
