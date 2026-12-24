// 旅程會去哪幾站、哪一天在哪裡。App 與 Edge Function 共用,純函式。
import { tripDays } from './dates.ts';
import { MAX_STOPS, type Base, type Trip, type TripStop } from './types.ts';

const num = (v: unknown, m: number) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m ? v : null);
/** 不可信的資料:格式不對就當作沒有 */
export function cleanBase(x: any): Base | null {
  const name = typeof x?.name === 'string' ? Array.from(x.name.trim()).slice(0, 40).join('') : ''; if (!name) return null;
  const lat = num(x.lat, 90), lng = num(x.lng, 180), ok = lat !== null && lng !== null; return { name, lat: ok ? lat : null, lng: ok ? lng : null, country: typeof x.country === 'string' && /^[A-Z0-9]{2,4}$/.test(x.country) ? x.country : null };
}
export function cleanStops(l: any): TripStop[] | null {
  if (!Array.isArray(l)) return null; const out = l.slice(0, MAX_STOPS).flatMap((x) => { const b = cleanBase(x); return b ? [{ ...b, nights: Number.isInteger(x.nights) ? Math.max(0, Math.min(30, x.nights)) : 2 }] : []; });
  return out.length > 1 ? out : null;
}
type T = Pick<Trip, 'destination' | 'depart_date' | 'return_date'> & Partial<Pick<Trip, 'lat' | 'lng' | 'country' | 'stops' | 'origin'>>;
/** from:抵達這一站的那天;to:離開的那天(也是下一站的 from) */
export type StopDays = TripStop & { from: number; to: number };
export const isMulti = (t: Pick<Trip, 'stops'>) => (t.stops?.length ?? 0) > 1;
/** 每一站是第幾天到第幾天。有日期時最後一站住到回程;天數不夠時後面的站擠在最後一天 */
export function stopsOf(t: T): StopDays[] {
  const days = tripDays(t); if (!isMulti(t)) return [{ name: t.destination, lat: t.lat ?? null, lng: t.lng ?? null, country: t.country ?? null, nights: days ? days - 1 : 0, from: 1, to: days ?? 30 }];
  let at = 1; return t.stops!.map((s, i, l) => { const from = at, last = i === l.length - 1, end = from + Math.max(last ? 0 : 1, s.nights), to = last ? days ?? end : Math.min(end, days ?? end); at = to; return { ...s, nights: to - from, from, to }; });
}
/** 那天晚上在哪一站;換城市的那天算下一站 */
export const stopOn = (t: T, day: number): StopDays => stopsOf(t).filter((s) => s.from <= day).at(-1) ?? stopsOf(t)[0];
/** 把目的地換成那天所在的城市,其他欄位不變。只有一站時原樣傳回 */
export function tripOn<X extends T>(t: X, day: number): X { return isMulti(t) ? tripAt(t, stopOn(t, day)) : t; }
export const tripAt = <X extends T>(t: X, s: Base): X => ({ ...t, destination: s.name, lat: s.lat, lng: s.lng, country: s.country });
/** 沒設日期、但有好幾站時,至少要幾天 */
export const stopDays = (t: T) => (isMulti(t) ? stopsOf({ ...t, depart_date: null, return_date: null }).at(-1)!.to : 0);
export const wayLine = (t: Pick<Trip, 'destination' | 'stops'>) => (isMulti(t) ? t.stops!.map((s) => s.name) : [t.destination]);
/** 預設的旅程名稱 */
export const titleOf = (names: string[]) => `${names.length > 3 ? [...names.slice(0, 3), '…'].join('・').replace('・…', '…') : names.join('・')}之旅`;
/** 站點有沒有變(不看晚數以外的細節) */
export const sameWay = (a: T, b: T) => { const f = (t: T) => stopsOf(t).map((s) => `${s.name}/${s.from}`).join('>'); return f(a) === f(b) && (a.origin?.name ?? '') === (b.origin?.name ?? ''); };
