// 旅程總覽:月曆標出每趟旅程與航班日,環形圖看各國待了幾天
import { Text } from './Txt';
import { tr, tx } from './i18n.ts';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import Left from 'lucide-react-native/icons/chevron-left';
import Right from 'lucide-react-native/icons/chevron-right';
import Up from 'lucide-react-native/icons/plane-takeoff';
import Down from 'lucide-react-native/icons/plane-landing';
import { addDays, dayDiff, monthCells, todayStr, tripDays, yearMonth } from '@core/dates.ts';
import { activeBookings, type Bundle } from '@core/types.ts';
import { legsOf } from './legs.ts';
import { countryName } from './locale.ts';
import { Weekdays } from './Weekdays';
import { B, Card, H2, IconBtn, M, Row, useC } from './ui';

type Mark = { b: Bundle; edge: 'one' | 'start' | 'end' | null; fly: 'out' | 'back' | null };
export function marksOf(bundles: Bundle[]): Map<string, Mark> {
  const out = new Map<string, Mark>();
  for (const b of bundles) {
    const { depart_date: a, return_date: r } = b.trip; if (!a) continue; const z = r ?? a, n = dayDiff(a, z), legs = legsOf(b), go = new Set(legs.out.map((x) => x.start_local!.slice(0, 10))), home = new Set(legs.back.map((x) => x.start_local!.slice(0, 10)));
    for (let i = 0; i <= n; i++) { const d = addDays(a, i); if (!out.has(d)) out.set(d, { b, edge: n === 0 ? 'one' : i === 0 ? 'start' : i === n ? 'end' : null, fly: go.has(d) ? 'out' : home.has(d) ? 'back' : null }); }
  }
  return out;
}
export function TripCalendar({ bundles, onOpen }: { bundles: Bundle[]; onOpen: (b: Bundle) => void }) {
  const c = useC(), today = todayStr(), marks = useMemo(() => marksOf(bundles), [bundles]), soon = bundles.map((b) => b.trip.depart_date).filter((d): d is string => !!d && d >= today).sort()[0];
  const [first, setFirst] = useState(`${(marks.has(today) ? today : soon ?? today).slice(0, 8)}01`), move = (n: number) => setFirst(`${addDays(first, n > 0 ? 32 : -1).slice(0, 8)}01`), cells = monthCells(first);
  return <Card style={{ backgroundColor: c.soft, paddingHorizontal: 12, paddingBottom: 12 }}>
    <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}><View style={{ backgroundColor: c.card, borderRadius: 22 }}><IconBtn icon={Left} label="上個月" color={c.ink} onPress={() => move(-1)} /></View><H2>{yearMonth(first)}</H2><View style={{ backgroundColor: c.card, borderRadius: 22 }}><IconBtn icon={Right} label="下個月" color={c.ink} onPress={() => move(1)} /></View></Row>
    <Weekdays />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cells.map((d, i) => {
      if (!d) return <View key={i} style={{ width: '14.28%', height: 44 }} />; const m = marks.get(d), I = m?.fly === 'out' ? Up : m?.fly === 'back' ? Down : null, bg = m?.fly === 'out' ? c.fill : m?.fly === 'back' ? c.accentFill : m ? m.edge ? '#BFDCC8' : c.okSoft : 'transparent', fg = m?.fly === 'out' ? c.onFill : c.ink;
      const dot = <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: d === today ? 2 : 0, borderColor: c.ink }}>{I ? <I size={18} color={fg} strokeWidth={2.4} /> : <Text style={{ color: m || d >= today ? c.ink : c.mu, fontSize: 15, fontWeight: m ? '700' : '500', fontVariant: ['tabular-nums'] }}>{Number(d.slice(8))}</Text>}</View>, box = { width: '14.28%' as const, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const };
      return m ? <Pressable key={d} role="button" aria-label={`${d} ${tr(m.b.trip.title)}`} onPress={() => onOpen(m.b)} style={box}>{dot}</Pressable> : <View key={d} style={box}>{dot}</View>;
    })}</View>
    <Row style={{ flexWrap: 'wrap', gap: 14, paddingHorizontal: 6, marginTop: 4 }}>{([[c.fill, '去程'], [c.accentFill, '回程'], [c.okSoft, '旅程中']] as const).map(([color, name]) => <Row key={name} style={{ gap: 6 }}><View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: color, borderWidth: 1, borderColor: 'rgba(20,23,21,0.15)' }} /><M>{name}</M></Row>)}</Row>
  </Card>;
}

const RING = ['#2D7A4C', '#F7D32E', '#E08FA0', '#8FB7D3', '#A9B4AC'];
/** 各國天數。只有一個國家時也成立;沒有日期的旅程不算 */
export function daysBy(bundles: Bundle[]): { name: string; days: number }[] {
  const m = new Map<string, number>(); for (const b of bundles) { const n = tripDays(b.trip); if (n) { const k = countryName(b.trip); m.set(k, (m.get(k) ?? 0) + n); } }
  const l = [...m].map(([name, days]) => ({ name, days })).sort((a, b) => b.days - a.days); return l.length > 5 ? [...l.slice(0, 4), { name: '其他', days: l.slice(4).reduce((n, x) => n + x.days, 0) }] : l;
}
export function Insights({ bundles }: { bundles: Bundle[] }) {
  const c = useC(), list = daysBy(bundles), total = list.reduce((n, x) => n + x.days, 0); if (!total) return null;
  const R = 50, len = 2 * Math.PI * R, gap = list.length > 1 ? 5 : 0; let at = 0;
  const stops = bundles.reduce((n, b) => n + b.items.filter((i) => i.kind === 'place' || i.kind === 'meal').length, 0), orders = bundles.reduce((n, b) => n + activeBookings(b.bookings).length, 0);
  return <Card><H2>旅行統計</H2><Row style={{ gap: 18, marginTop: 10 }}>
    <View style={{ width: 128, height: 128, alignItems: 'center', justifyContent: 'center' }}><Svg width={128} height={128} viewBox="0 0 128 128" style={{ position: 'absolute' }}><Circle cx={64} cy={64} r={R} stroke={c.soft} strokeWidth={13} fill="none" /><G transform="rotate(-90 64 64)">{list.map((x, i) => { const w = (x.days / total) * len, o = at; at += w; return <Circle key={x.name} cx={64} cy={64} r={R} stroke={RING[i]} strokeWidth={13} fill="none" strokeDasharray={`${Math.max(2, w - gap)} ${len}`} strokeDashoffset={-o} />; })}</G></Svg>
      <Text style={{ color: c.ink, fontSize: 32, lineHeight: 38, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{total}</Text><M style={{ lineHeight: 18 }}>天</M></View>
    <View style={{ flex: 1, gap: 6 }}>{list.map((x, i) => <Row key={x.name}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: RING[i] }} /><B style={{ flex: 1, fontSize: 15 }}>{x.name}</B><M>{tx`${x.days} 天`}</M></Row>)}</View></Row>
    <Row style={{ marginTop: 12, gap: 8 }}><Stat n={bundles.length} name="趟旅程" /><Stat n={stops} name="個景點與餐廳" /><Stat n={orders} name="筆訂單" /></Row></Card>;
}
/** 大數字配小標題 */
export function Stat({ n, name, plain }: { n: number | string; name: string; plain?: boolean }) {
  const c = useC(); return <View style={{ flex: 1, alignItems: 'center', paddingVertical: plain ? 2 : 9, borderRadius: 18, backgroundColor: plain ? 'transparent' : c.soft }}><Text style={{ color: c.ink, fontSize: 23, lineHeight: 29, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{n}</Text><Text numberOfLines={1} style={{ color: c.mu, fontSize: 13, lineHeight: 18 }}>{name}</Text></View>;
}
