// 住宿積木:每晚住哪裡。還沒訂就寫城市,記錄住宿後換成飯店名稱。使用者自己放的住宿不動
import { dateOfDay, toHM, toMin, tripDays } from '@core/dates.ts';
import { stopDays, stopOn } from '@core/route.ts';
import { activeBookings, type Booking, type Bundle, type Item, type Plan, type PlanItem } from '@core/types.ts';
import { treksOf } from './trek.ts';

/** late:飛過換日線的那天,當地幾點才到 */
export type Night = { day: number; city: string; hotel: Booking | null; late: number | null };
export const LAST = 1435;
const lenOfTrip = (b: Bundle) => tripDays(b.trip) ?? Math.max(stopDays(b.trip), 3, ...b.items.map((i) => i.day_no));
/** 住這一晚的訂單:入住日(含)到退房日(不含) */
export const hotelOn = (b: Bundle, date: string | null) => (date ? activeBookings(b.bookings).find((x) => x.type === 'hotel' && x.start_local && x.start_local.slice(0, 10) <= date && (x.end_local ? x.end_local.slice(0, 10) > date : x.start_local.slice(0, 10) === date)) ?? null : null);
/** 需要住宿的每一晚。最後一天回家不用;在飛機上過夜的那晚也不用 */
export function nightsOf(b: Bundle): Night[] {
  const total = lenOfTrip(b), l = treksOf(b), out: Night[] = [];
  for (let day = 1; day < total; day++) {
    if (l.some((x) => x.kind !== 'back' && x.day <= day && x.arr >= (day - x.day + 1) * 1440)) continue;
    const roll = l.find((x) => x.day === day && x.roll && x.kind !== 'back'); out.push({ day, city: stopOn(b.trip, day).name, hotel: hotelOn(b, dateOfDay(b.trip.depart_date, day)), late: roll ? roll.arr : null });
  }
  return out;
}
export const stayKey = (day: number) => `stay${day}`;
export const isStay = (i: Pick<Item, 'kind' | 'data'>) => i.kind === 'stay' && !!i.data?.leg?.startsWith('stay');
const sigOf = (n: Night) => `${n.city}@${n.day}:${n.hotel ? `${n.hotel.title}|${n.hotel.location ?? ''}`.slice(0, 120) : 'open'}${n.late === null ? '' : ` ${n.late}`}`;
/** 當天最後一件事之後;沒排什麼就晚上九點 */
function bedtime(items: { kind: string; start_time: string | null; duration_min: number | null }[], late: boolean): number {
  if (late) return LAST; const end = Math.max(0, ...items.filter((i) => i.start_time && !['memo', 'stay'].includes(i.kind)).map((i) => toMin(i.start_time!) + (i.duration_min ?? (i.kind === 'start' ? 0 : 60)))); return Math.min(LAST, Math.max(1260, Math.ceil((end + 15) / 30) * 30));
}
export function stayItem(n: Night, day: { kind: string; start_time: string | null; duration_min: number | null }[]): PlanItem {
  const at = bedtime(day, n.late !== null); return { title: (n.hotel?.title ?? `${n.city}的住宿`).slice(0, 80), kind: 'stay', area: n.city.slice(0, 30), start_time: toHM(at), duration_min: Math.min(30, 1440 - at), lat: null, lng: null, note: n.hotel ? null : '還沒訂住宿。記錄住宿後會換成飯店名稱。', data: { leg: stayKey(n.day), sig: sigOf(n), ...(n.hotel?.location ? { address: n.hotel.location.slice(0, 200) } : {}), ...(n.late === null ? {} : { land: n.late }) } };
}
/** 草稿的每一晚都放一塊住宿 */
export function addStays(b: Bundle, plan: Plan): Plan {
  const l = nightsOf(b); return { ...plan, days: plan.days.map((d) => { const n = l.find((x) => x.day === d.day_no); return !n || d.items.some((i) => i.kind === 'stay') ? d : { ...d, items: [...d.items, stayItem(n, d.items)] }; }) };
}
/** 有住宿積木過時了(訂了飯店、改了站點) */
export const staleStays = (b: Bundle) => b.items.some(isStay) && fixStays(b, false).drop.length > 0;
/** 還有哪幾晚沒有住宿積木 */
export const bare = (b: Bundle) => nightsOf(b).filter((n) => !b.items.some((i) => i.kind === 'stay' && i.day_no === n.day)).length;
/** 住宿積木要換掉哪些、補上哪些。all:沒有住宿積木的晚上也補(改了日期或站點、按「放進每晚住宿」) */
export function fixStays(b: Bundle, all: boolean): { drop: Item[]; add: { day: number; item: PlanItem }[] } {
  const l = nightsOf(b), mine = b.items.filter(isStay), drop = mine.filter((i) => { const n = l.find((x) => stayKey(x.day) === i.data!.leg && x.day === i.day_no); return !n || i.data!.sig !== sigOf(n); }), keep = b.items.filter((i) => i.kind === 'stay' && !drop.includes(i));
  return { drop, add: l.filter((n) => !keep.some((i) => i.day_no === n.day) && (all || drop.some((i) => i.data!.leg === stayKey(n.day)))).map((n) => ({ day: n.day, item: stayItem(n, b.items.filter((i) => i.day_no === n.day)) })) };
}
