// 每日行程:上面選哪一天,下面一條時間軸。交通是兩站之間的細線,空檔可以直接加一站
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import Blocks from 'lucide-react-native/icons/blocks';
import CircleI from 'lucide-react-native/icons/circle';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Plus from 'lucide-react-native/icons/plus';
import { shortDate, toHM, toMin, todayStr, weekNames } from '@core/dates.ts';
import { canEdit, type Bundle, type Item } from '@core/types.ts';
import { BlockSheet, itemSub } from '../Blocks';
import { flight } from '../canvas.ts';
import { setDone } from '../canvasOps';
import { MODE } from '../flow.ts';
import { join, townIn, tr, tx } from '../i18n.ts';
import { BOOKING, iconOf, KIND } from '../meta';
import { SmoothBtn } from '../SmoothBtn';
import { span } from '../span.ts';
import { useStore } from '../store';
import { buildDays, type DayView, type Entry } from '../timeline';
import { cityOn } from '../trek.ts';
import { stopOn } from '@core/route.ts';
import { Text } from '../Txt';
import { countryOf } from '../locale.ts';
import { RideThumb } from './RideShot';
import { tapAllowed } from '../useDirty';
import { B, Btn, Card, H2, IconBtn, M, R, Row, S, T, useC } from '../ui';

const GAP = 60;
/** 這一筆從幾點到幾點;沒寫時間的、不佔時間的是 null */
export function spanOf(e: Entry): [number, number] | null {
  if (!e.time) return null; const a = toMin(e.time); if (e.kind === 'booking') { const z = e.booking.end_local, s = e.booking.start_local; return [a, e.role === 'start' && z && s && z.slice(0, 10) === s.slice(0, 10) && !['hotel', 'car'].includes(e.booking.type) ? Math.max(a, toMin(z.slice(11, 16))) : a]; }
  return e.item.kind === 'memo' ? null : [a, a + (e.item.kind === 'start' ? 0 : e.item.duration_min ?? 0)];
}
/** 一天的摘要:幾站、路上多久 */
export function sumOf(d: DayView): { spots: number; road: number } {
  return { spots: d.entries.filter((e) => (e.kind === 'item' ? ['place', 'meal', 'meet', 'split'].includes(e.item.kind) : e.role === 'start' && ['restaurant', 'ticket'].includes(e.booking.type))).length, road: d.entries.reduce((n, e) => n + (e.kind === 'item' && e.item.kind === 'transport' && !e.item.data?.leg ? e.item.duration_min ?? 0 : 0), 0) };
}
export function DayPlan({ b, day, onDay }: { b: Bundle; day: number; onDay: (d: number) => void }) {
  const days = buildDays(b), d = days[Math.min(days.length, Math.max(1, day)) - 1]; return <><DayStrip b={b} days={days} day={d.day_no} onDay={onDay} /><OneDay b={b} d={d} /></>;
}
function DayStrip({ b, days, day, onDay }: { b: Bundle; days: DayView[]; day: number; onDay: (d: number) => void }) {
  const c = useC(), sc = useRef<ComponentRef<typeof ScrollView>>(null), w = weekNames(), today = todayStr();
  useEffect(() => { sc.current?.scrollTo({ x: Math.max(0, (day - 1) * 66 - 120), animated: true }); }, [day]);
  return <ScrollView ref={sc} horizontal showsHorizontalScrollIndicator={false} role="radiogroup" aria-label={tr('選擇第幾天')} style={{ marginHorizontal: -16, marginBottom: S.l }} contentContainerStyle={{ gap: S.s, paddingHorizontal: 16 }}>{days.map((x) => { const on = x.day_no === day; return <Pressable key={x.day_no} role="radio" aria-checked={on} aria-label={tx`第 ${x.day_no} 天${x.date ? ` ${shortDate(x.date)}` : ''}`} onPress={() => onDay(x.day_no)} style={({ pressed }) => ({ width: 58, minHeight: 72, borderRadius: R.m, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.fill : c.card, borderWidth: 1, borderColor: on ? c.fill : c.edge, opacity: pressed ? 0.7 : 1 })}>
    <Text style={{ color: on ? c.onFill : c.mu, fontSize: 13, lineHeight: 18, fontWeight: '600' }}>{x.date ? w[new Date(`${x.date}T00:00:00Z`).getUTCDay()] : '天'}</Text><Text style={{ color: on ? c.onFill : c.ink, fontSize: 20, lineHeight: 26, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{x.date ? Number(x.date.slice(8)) : x.day_no}</Text>
    <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 3, backgroundColor: x.date === today ? c.accentFill : x.warnings.length ? c.warn : x.entries.length ? (on ? c.onFill : c.fill) : 'transparent' }} /></Pressable>; })}</ScrollView>;
}
function OneDay({ b, d }: { b: Bundle; d: DayView }) {
  const c = useC(), router = useRouter(), { run } = useStore(), id = b.trip.id, can = canEdit(b), [see, setSee] = useState<Item | null>(null), s = sumOf(d), city = cityOn(b, d.day_no), at = stopOn(b.trip, d.day_no);
  const add = (time?: number) => router.push({ pathname: '/trip/item', params: { trip: id, day: String(d.day_no), kind: 'place', ...(time === undefined ? {} : { time: toHM(time) }) } }); let end: number | null = null;
  return <>
    <Row style={{ alignItems: 'flex-start', marginBottom: S.m }}><View style={{ flex: 1 }}><H2 style={{ fontSize: 20, lineHeight: 28 }}>{tx`第 ${d.day_no} 天${d.date ? ` · ${shortDate(d.date)}` : ''}`}</H2><M style={{ fontSize: 15 }}>{join([townIn(city, at.name === city ? at.country ?? null : null), d.note ? tr(d.note) : null], ' · ')}</M>{d.entries.length > 0 && <M>{join([s.spots ? tx`${s.spots} 個地方` : null, s.road ? tx`路上共 ${span(s.road)}` : null], ' · ')}</M>}</View>
      <IconBtn round icon={Blocks} color={c.brand} label={tx`在畫布打開第 ${d.day_no} 天`} onPress={() => router.push({ pathname: '/trip/canvas', params: { id, day: String(d.day_no) } })} /></Row>
    {d.warnings.length > 0 && <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warnSoft, padding: 14 }}>{d.warnings.map((w) => <T key={w} style={{ color: c.warn, fontSize: 15 }}>{w}</T>)}</Card>}
    {can && s.spots > 2 && <View style={{ marginBottom: S.m }}><SmoothBtn b={b} day={d.day_no} small /></View>}
    {!d.entries.length && <Card><M style={{ fontSize: 15 }}>這天還沒有安排。</M></Card>}
    {d.entries.map((e, i) => {
      const x = spanOf(e), free = x && end !== null && x[0] - end >= GAP ? [end, x[0]] as const : null; if (x) end = Math.max(end ?? 0, x[1]);
      const item = e.kind === 'item' ? e.item : null, bk = e.kind === 'booking' ? BOOKING[e.booking.type] : null, I = item ? iconOf(item) : bk!.icon, last = i === d.entries.length - 1, road = item?.kind === 'transport' && !item.data?.leg, night = item?.kind === 'stay' && flight(item);
      const title = item ? item.title : tx`${e.kind === 'booking' && e.role === 'start' ? bk!.start : bk!.end}：${e.kind === 'booking' ? e.booking.title : ''}`, sub = item ? join([itemSub(item), item.kind === 'memo' ? null : item.note], ' · ') : '訂單';
      const open = () => { if (!tapAllowed()) return; if (e.kind === 'booking') router.push({ pathname: '/booking/form', params: { trip: id, id: e.booking.id } }); else if (can) router.push({ pathname: '/trip/item', params: { trip: id, id: e.item.id } }); else setSee(e.item); };
      return <View key={e.key}>
        {free && can && <Pressable role="button" aria-label={tx`${toHM(free[0])} 到 ${toHM(free[1])} 有空，加一站`} onPress={() => { if (tapAllowed()) add(free[0]); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 44, opacity: pressed ? 0.6 : 1 })}><View style={{ width: 50 }} /><Rail dash /><View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: S.s }}><Plus size={16} color={c.brand} /><Text style={{ color: c.brand, fontSize: 14, fontWeight: '600' }}>{tx`空 ${span(free[1] - free[0])}，加一站`}</Text></View></Pressable>}
        <View style={{ flexDirection: 'row' }}>
          <Text style={{ width: 50, paddingTop: road ? 11 : 14, color: road ? c.mu : c.ink, fontSize: road ? 13 : 15, lineHeight: 20, fontWeight: road ? '500' : '700', fontVariant: ['tabular-nums'] }}>{road ? '' : night ? '—' : e.time ?? '—'}</Text>
          <Rail dash={road} end={last} dot={<View style={{ width: road ? 26 : 34, height: road ? 26 : 34, borderRadius: 17, marginTop: road ? 7 : 7, backgroundColor: road ? c.bg : item ? KIND[item.kind].color : c.accentSoft, alignItems: 'center', justifyContent: 'center' }}><I size={road ? 15 : 18} color={road ? c.mu : '#1B201D'} strokeWidth={2.2} /></View>} />
          <Pressable role="button" aria-label={can ? tx`編輯 ${e.kind === 'item' ? e.item.title : e.booking.title}` : tr(e.kind === 'item' ? e.item.title : e.booking.title)} onPress={open} style={({ pressed }) => [{ flex: 1, marginLeft: S.s, marginBottom: road ? 2 : 10, opacity: pressed ? 0.7 : 1 }, road ? { minHeight: 40, justifyContent: 'center' } : { backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, borderRadius: R.m, paddingLeft: 14, paddingVertical: 11, paddingRight: 4, flexDirection: 'row', alignItems: 'center' }]}>
            {road ? <Row style={{ gap: 10 }}><View style={{ flex: 1 }}><M>{join([title, brief(item!)], ' · ')}</M></View>{item!.data?.mode && <RideThumb mode={item!.data.mode} country={at.country ?? countryOf(b.trip)} w={60} h={40} />}</Row> : <><View style={{ flex: 1 }}><B style={item?.done ? { color: c.mu, textDecorationLine: 'line-through' } : undefined}>{title}</B>{sub ? <M>{sub}</M> : null}</View>
              {can && item && !['start', 'memo'].includes(item.kind) ? <IconBtn icon={item.done ? CircleCheck : CircleI} color={item.done ? c.ok : c.mu} label={item.done ? tx`${item.title}改為未完成` : tx`${item.title}標記完成`} onPress={() => run(() => setDone(id, item, !item.done))} /> : <View style={{ width: 10 }} />}</>}
          </Pressable></View></View>;
    })}
    {can && <Btn small icon={Plus} kind="tint" title="加一站" style={{ marginTop: S.xs, marginBottom: S.m }} onPress={() => add()} />}
    <M>營業時間、票價與交通請以官方資訊為準。</M>
    {see && <BlockSheet b={b} i={b.items.find((x) => x.id === see.id) ?? see} at={null} onClose={() => setSee(null)} />}
  </>;
}
/** 名稱裡已經有交通工具就不再寫一次 */
const brief = (i: Item) => { const s = itemSub(i), m = i.data?.mode; return s && m && i.title.includes(tr(MODE[m].name)) ? s.split(' · ').slice(1).join(' · ') : s; };
/** 中間那條線 */
function Rail({ dash, end, dot }: { dash?: boolean; end?: boolean; dot?: React.ReactNode }) {
  const c = useC(); return <View style={{ width: 34, alignItems: 'center', alignSelf: 'stretch' }}>{!end && <View style={{ position: 'absolute', top: dot ? 24 : 0, bottom: -12, width: dash ? 0 : 2, borderLeftWidth: dash ? 2 : 0, borderStyle: 'dashed', borderColor: c.line, backgroundColor: dash ? undefined : c.line }} />}{dot}</View>;
}
