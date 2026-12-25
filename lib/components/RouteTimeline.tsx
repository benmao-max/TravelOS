// 旅程總覽:整趟的路線一條線看完。每段路訂了沒、每座城市住哪裡、排了什麼
import { Pressable, View, type DimensionValue } from 'react-native';
import { useRouter } from 'expo-router';
import House from 'lucide-react-native/icons/house';
import Bed from 'lucide-react-native/icons/bed-double';
import Pin from 'lucide-react-native/icons/map-pin';
import Ticket from 'lucide-react-native/icons/ticket';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { shortDate } from '@core/dates.ts';
import { canOrder, type Bundle } from '@core/types.ts';
import type { Todo } from '../checklist.ts';
import { join, townIn, tr, tx } from '../i18n.ts';
import { iconOf } from '../meta';
import { routeNodes } from '../tripRoute.ts';
import { Text } from '../Txt';
import { tapAllowed } from '../useDirty';
import { Card, H2, M, R, S, Tag, useC, type IconT } from '../ui';

const RAIL = 34;
export function RouteTimeline({ b, onDay }: { b: Bundle; onDay: (day: number) => void }) {
  const c = useC(), router = useRouter(), nodes = routeNodes(b), can = canOrder(b);
  const book = (x: Todo) => { if (tapAllowed()) router.push({ pathname: '/booking/form', params: { trip: b.trip.id, ...(x.booking ? { id: x.booking } : { type: x.form.type, ...(x.form.sd ? { sd: x.form.sd } : {}), ...(x.form.ed ? { ed: x.form.ed } : {}) }) } }); };
  const rail = (top: boolean, bottom: boolean, dash = false) => <>{top && <View style={{ position: 'absolute', left: RAIL / 2 - 1, top: 0, height: 20, width: 2, backgroundColor: c.line }} />}{bottom && <View style={{ position: 'absolute', left: RAIL / 2 - 1, top: 20, bottom: 0 as DimensionValue, width: dash ? 0 : 2, borderLeftWidth: dash ? 2 : 0, borderStyle: 'dashed', borderColor: c.line, backgroundColor: dash ? undefined : c.line }} />}</>;
  const state = (x: Todo) => <Tag tone={x.state === 'booked' ? 'tint' : x.state === 'skip' ? 'soft' : 'warn'} text={x.state === 'booked' ? '已訂' : x.state === 'skip' ? '不用訂' : '還沒訂'} />;
  const line = (I: IconT, text: string, x?: Todo) => <Pressable key={x?.key ?? text} role={x && can ? 'button' : undefined} disabled={!x || !can} onPress={() => x && book(x)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.s, minHeight: x ? 40 : 28, opacity: pressed ? 0.6 : 1 })}><I size={16} color={c.mu} /><Text numberOfLines={2} style={{ flex: 1, color: c.ink, fontSize: 15, lineHeight: 21 }}>{text}</Text>{x && <View style={{ justifyContent: 'center' }}>{state(x)}</View>}</Pressable>;
  return <Card style={{ paddingHorizontal: S.l, paddingVertical: S.m }}><H2 style={{ marginBottom: S.s }}>整趟路線</H2>
    {nodes.map((n, i) => { const first = i === 0, end = i === nodes.length - 1;
      if (n.t === 'home') return <View key={n.key} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>{rail(!first, !end)}<View style={{ width: RAIL, alignItems: 'center' }}><View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.okSoft, alignItems: 'center', justifyContent: 'center' }}><House size={15} color={c.brand} strokeWidth={2.4} /></View></View><Text style={{ marginLeft: S.m, color: c.ink, fontSize: 16, fontWeight: '600' }}>{townIn(n.name, n.country)}</Text></View>;
      if (n.t === 'leg') { const I = iconOf({ kind: 'transport', data: { mode: n.mode } }), x = n.todo; return <Pressable key={n.key} role="button" aria-label={x ? `${x.title}${x.sub ? ` ${x.sub}` : ''}` : tx`第 ${n.day} 天`} onPress={() => (x && can ? book(x) : tapAllowed() && onDay(n.day))} style={({ pressed }) => ({ flexDirection: 'row', paddingVertical: 6, opacity: pressed ? 0.6 : 1 })}>{rail(true, true, true)}<View style={{ width: RAIL, alignItems: 'center' }}><View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}><I size={17} color={c.mu} /></View></View>
        <View style={{ flex: 1, marginLeft: S.m, minHeight: 32, justifyContent: 'center' }}><M style={{ lineHeight: 20 }}>{x?.sub || tx`第 ${n.day} 天`}</M></View>{x && <View style={{ justifyContent: 'center', marginLeft: S.s }}>{state(x)}</View>}</Pressable>; }
      const days = n.from ? n.to && n.to !== n.from ? `${shortDate(n.from)} – ${shortDate(n.to)}` : shortDate(n.from) : tx`第 ${n.day} 天`;
      return <View key={n.key} style={{ flexDirection: 'row', paddingVertical: S.xs }}>{rail(!first, !end)}<View style={{ width: RAIL, alignItems: 'center', paddingTop: 8 }}><View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c.fill, borderWidth: 3, borderColor: c.okSoft }} /></View>
        <View style={{ flex: 1, marginLeft: S.m, backgroundColor: c.bg, borderRadius: R.m, paddingHorizontal: S.m, paddingVertical: 10 }}>
          <Pressable role="button" aria-label={tx`看${townIn(n.name, n.country)}的行程`} onPress={() => { if (tapAllowed()) onDay(n.day); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 44, opacity: pressed ? 0.6 : 1 })}><View style={{ flex: 1 }}><Text style={{ color: c.ink, fontSize: 18, lineHeight: 25, fontWeight: '700' }}>{townIn(n.name, n.country)}</Text><M style={{ lineHeight: 19 }}>{join([days, n.nights ? tx`住 ${n.nights} 晚` : null], ' · ')}</M></View><ChevronRight size={18} color={c.mu} /></Pressable>
          {n.beds.map((x) => line(Bed, x.state === 'booked' ? x.title : n.beds.length > 1 ? x.sub : tr('住宿'), x))}
          {line(Pin, n.places.length ? tx`${n.places.length} 個景點：${join(n.places.slice(0, 3).map((x) => tr(x)))}${n.places.length > 3 ? '…' : ''}` : tr('還沒排景點'))}
          {n.tickets.length > 0 && line(Ticket, tx`門票與餐廳：已訂 ${n.tickets.filter((x) => x.state === 'booked').length} / ${n.tickets.filter((x) => x.state !== 'skip').length}`)}
        </View></View>; })}
  </Card>;
}
