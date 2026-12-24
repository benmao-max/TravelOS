// 找出「去程抵達」與「回程離開」的時刻。跨夜航班、一日來回、國內車票都走同一套規則。
import { addDays, toMin, toHM } from '@core/dates.ts';
import { stopsOf } from '@core/route.ts';
import { activeBookings, type Base, type Bundle, type LiveBooking, type Trip } from '@core/types.ts';
import { isDomestic } from './geo.ts';
import { countryOf } from './locale.ts';

/** 整趟都在自己國內。有記出發地就比國家,沒有才用地名猜 */
export function inland(t: Trip): boolean {
  const o = t.origin && landOf(t.origin); return stopsOf(t).every((s) => (o ? (landOf(s) ?? o) === o : isDomestic(s.name)));
}
const landOf = (b: Base) => b.country ?? countryOf({ destination: b.name, lat: b.lat, lng: b.lng, country: null });

/** arrive:在這之前還沒到目的地;leave:在這之後已經離開(皆為當地時間) */
export type Legs = { arrive: string | null; leave: string | null; out: LiveBooking[]; back: LiveBooking[] };
export function plusMin(local: string, min: number) {
  const t = toMin(local.slice(11, 16)) + min, d = Math.floor(t / 1440);
  return `${addDays(local.slice(0, 10), d)}T${toHM(t - d * 1440)}`;
}
export function legsOf(b: Bundle): Legs {
  const { depart_date: dep, return_date: ret } = b.trip, none: Legs = { arrive: null, leave: null, out: [], back: [] };
  if (!dep) return none;
  const all = activeBookings(b.bookings).filter((x) => !x.off && x.start_local && (x.type === 'flight' || x.type === 'train')).sort((x, y) => x.start_local!.localeCompare(y.start_local!));
  const fl = all.filter((x) => x.type === 'flight');
  // 國外旅程的火車多半是當地移動,不當成來回交通
  const list = fl.length || !inland(b.trip) ? fl : all;
  const day = (x: LiveBooking) => (x.orig_start ?? x.start_local)!.slice(0, 10), end = (x: LiveBooking) => x.end_local ?? plusMin(x.start_local!, x.type === 'flight' ? 180 : 90);
  let out: LiveBooking[], back: LiveBooking[];
  if (ret && ret > dep) {
    out = list.filter((x) => day(x) <= dep);
    back = list.filter((x) => !out.includes(x) && (day(x) >= ret || end(x).slice(0, 10) >= ret));
  } else {
    const today = list.filter((x) => day(x) <= dep);
    out = today.length > 1 ? today.slice(0, Math.ceil(today.length / 2)) : today.filter((x) => x.start_local!.slice(11) < '14:00');
    back = today.filter((x) => !out.includes(x));
  }
  return { out, back, arrive: out.length ? out.map(end).sort().at(-1)! : null, leave: back.length ? back[0].start_local! : null };
}
