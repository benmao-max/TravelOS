// 行程排好後的清單:機票、住宿、車票、船票、門票、餐廳,哪些訂了、哪些還沒
import { dateOfDay, shortDate, toHM } from '@core/dates.ts';
import { activeBookings, type BookingType, type Bundle, type Item, type LiveBooking } from '@core/types.ts';
import { PLACES } from '../data/places.ts';
import { flyText } from './airCheck.ts';
import { flight } from './canvas.ts';
import { join, townIn, tr, tx } from './i18n.ts';
import { linksFor } from './links';
import { nightsOf } from './stay.ts';
import { full, trekItems, treksOf } from './trek.ts';
import { stopOn, stopsOf } from '@core/route.ts';

export type Kind = 'flight' | 'hotel' | 'train' | 'ferry' | 'ticket' | 'restaurant';
export const KIND_NAME: Record<Kind, string> = { flight: '機票', hotel: '住宿', train: '車票', ferry: '船票', ticket: '門票', restaurant: '餐廳' };
export type Todo = { key: string; kind: Kind; title: string; sub: string; state: 'booked' | 'open' | 'skip'; hot: boolean; skip: string | null; booking: string | null; link: { name: string; url: string } | null; form: { type: BookingType; title?: string; sd?: string; sh?: string; ed?: string } };
const PLAIN = /^(早餐|早午餐|午餐|下午茶|晚餐|宵夜)$/, like = (a: string, b: string) => a.includes(b) || b.includes(a);
/** 要先買票的大型樂園 */
const PARK = new Set(PLACES.filter((p) => p.tags.includes('親子樂園') && p.min >= 240).map((p) => p.name));
const skipKey = (i: Item) => `skip:${i.id.slice(0, 30)}`;

export function todosOf(b: Bundle): Todo[] {
  const act = activeBookings(b.bookings).filter((x) => !x.off), tasks = new Set(b.tasks), out: Todo[] = [], date = (d: number) => dateOfDay(b.trip.depart_date, d), when = (d: number) => { const x = date(d); return x ? shortDate(x) : tx`第 ${d} 天`; }, town = (n: { name: string; country: string | null }) => townIn(n.name, n.country);
  // 離家、換城市、回家
  for (const x of treksOf(b)) {
    const kind: Kind = x.mode === 'plane' ? 'flight' : x.mode === 'ferry' ? 'ferry' : 'train', it = x.booked.length ? null : trekItems(x).find((i) => i.data?.trek) ?? null, type: BookingType = kind === 'flight' ? 'flight' : 'train';
    out.push({ key: x.key, kind, title: `${town(x.from)} → ${town(x.to)}`, state: x.booked.length ? 'booked' : tasks.has(`skip:${x.key}`) ? 'skip' : 'open', skip: kind === 'flight' ? null : `skip:${x.key}`, hot: false, booking: x.booked[0]?.id ?? null,
      sub: x.booked.length ? join(x.booked.map((y) => y.title)) : join([when(x.day), x.lost ? '查不到可以搭的航線，請先確認怎麼去。' : x.route && x.route.hops.length > 1 ? flyText(x.route) : it ? flight(it) : null], ' · '),
      link: linksFor(kind === 'flight' ? 'flight' : 'train', x.to.name, b.trip, { from: x.from.name, hop: x.day })[0] ?? null, form: { type, sd: date(x.day) ?? undefined } });
  }
  // 住宿:同一個城市連續的晚上算一筆,只訂了一部分就拆開
  const nights = nightsOf(b); for (let i = 0; i < nights.length;) {
    const a = nights[i]; let j = i + 1; while (j < nights.length && nights[j].city === a.city && nights[j].day === nights[j - 1].day + 1 && nights[j].hotel?.id === a.hotel?.id) j++;
    const n = j - i, z = nights[j - 1].day + 1, s = stopOn(b.trip, a.day), key = `bed${a.day}`;
    out.push({ key, kind: 'hotel', title: a.hotel?.title ?? tx`${town(full(s))}住 ${n} 晚`, sub: join([`${when(a.day)} – ${when(z)}`, a.hotel ? tx`${town(full(s))}住 ${n} 晚` : null], ' · '), state: a.hotel ? 'booked' : tasks.has(`skip:${key}`) ? 'skip' : 'open', skip: `skip:${key}`, hot: false, booking: a.hotel?.id ?? null,
      link: linksFor('hotel', s.name, b.trip, { stay: { ...(stopsOf(b.trip).find((y) => y.name === s.name) ?? stopsOf(b.trip)[0]), from: a.day, to: z } })[0] ?? null, form: { type: 'hotel', sd: date(a.day) ?? undefined, ed: date(z) ?? undefined } }); i = j;
  }
  const used = new Set(out.map((x) => x.booking)), spots = [...b.items].filter((i) => !i.data?.leg).sort((p, q) => p.day_no - q.day_no || (p.start_time ?? '99').localeCompare(q.start_time ?? '99'));
  const push = (i: Item, kind: Kind, types: BookingType[], hot: boolean) => {
    const d = date(i.day_no), hit = act.find((x: LiveBooking) => types.includes(x.type) && !used.has(x.id) && (like(x.title, i.title) || like(tr(x.title), tr(i.title))) && (!d || !x.start_local || x.start_local.slice(0, 10) === d)); if (hit) used.add(hit.id);
    out.push({ key: i.id, kind, title: tr(i.title), sub: `${when(i.day_no)}${i.start_time ? ` ${i.start_time}` : ''}`, state: hit ? 'booked' : tasks.has(skipKey(i)) ? 'skip' : 'open', hot, skip: skipKey(i), booking: hit?.id ?? null, link: linksFor(kind === 'ferry' ? 'train' : kind === 'flight' ? 'flight' : kind, stopOn(b.trip, i.day_no).name, b.trip)[0] ?? null, form: { type: types[0], title: tr(i.title), sd: d ?? undefined, sh: kind === 'restaurant' ? i.start_time ?? undefined : undefined } });
  };
  for (const i of spots) {
    if (i.kind === 'transport' && i.data?.mode === 'plane') push(i, 'flight', ['flight'], false);
    else if (i.kind === 'transport' && i.data?.mode === 'ferry') push(i, 'ferry', ['ticket', 'train', 'other'], false);
    else if (i.kind === 'transport' && i.data?.mode === 'train' && (i.duration_min ?? 0) >= 60) push(i, 'train', ['train'], false);
    else if (i.kind === 'place' && (i.data?.book || PARK.has(i.title))) push(i, 'ticket', ['ticket'], true);
    else if (i.kind === 'meal' && !PLAIN.test(i.title)) push(i, 'restaurant', ['restaurant'], !!i.data?.book);
  }
  // 行程裡沒有、但已經訂了的餐廳與門票也列出來
  for (const x of act) if ((x.type === 'restaurant' || x.type === 'ticket') && !used.has(x.id)) out.push({ key: x.id, kind: x.type, title: tr(x.title), sub: x.start_local ? `${shortDate(x.start_local.slice(0, 10))} ${x.start_local.slice(11)}` : '', state: 'booked', hot: false, skip: null, booking: x.id, link: null, form: { type: x.type } });
  const order = Object.keys(KIND_NAME); return out.sort((p, q) => order.indexOf(p.kind) - order.indexOf(q.kind));
}
export const openCount = (l: Todo[]) => l.filter((x) => x.state === 'open').length;
