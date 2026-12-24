// 行程與訂單合併成同一條時間軸，並檢查衝突。訂單只存在 bookings，不複製進行程，所以永遠同步。
import { tx } from './i18n.ts';
import { dateOfDay, toHM, toMin, tripDays } from '@core/dates.ts';
import { stopDays } from '@core/route.ts';
import { airIssues } from './airCheck.ts';
import { legsOf, plusMin } from './legs.ts';
import { activeBookings, type Booking, type Bundle, type Item, type LiveBooking } from '@core/types.ts';

export type Entry =
  | { kind: 'item'; key: string; time: string | null; item: Item }
  | { kind: 'booking'; key: string; time: string | null; booking: Booking; role: 'start' | 'end' };
export type DayView = { day_no: number; date: string | null; note: string | null; entries: Entry[]; warnings: string[] };

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const itemsOf = (b: Bundle, day: number) => b.items.filter((i) => i.day_no === day).sort((x, y) => x.sort_order - y.sort_order);

export function dayCount(b: Bundle) {
  const n = tripDays(b.trip);
  // 沒設日期時，用現有行程的最大天數（至少 1 天）
  return n ?? Math.max(1, stopDays(b.trip), ...b.items.map((i) => i.day_no), ...b.days.map((d) => d.day_no));
}

export function buildDays(b: Bundle, atLeast = 1): DayView[] {
  const total = Math.max(dayCount(b), b.trip.depart_date ? 1 : atLeast), last = dateOfDay(b.trip.depart_date, total);
  // 延誤到旅程結束之後的航班,仍顯示在原訂那一天,才不會從行程裡消失
  const bookings = activeBookings(b.bookings).map((x) => (x.orig_start && last && x.start_local && x.start_local.slice(0, 10) > last ? { ...x, start_local: x.orig_start } : x));
  return Array.from({ length: total }, (_, i) => {
    const day_no = i + 1, date = dateOfDay(b.trip.depart_date, day_no);
    const items: Entry[] = itemsOf(b, day_no).map((item) => ({ kind: 'item', key: item.id, time: item.start_time, item }));
    const bk: Entry[] = [];
    if (date) for (const x of bookings) {
      if (x.start_local?.slice(0, 10) === date) bk.push({ kind: 'booking', key: x.id + 's', time: x.start_local.slice(11, 16), booking: x, role: 'start' });
      // 飯店退房、還車、跨日航班抵達：另外顯示結束那一刻
      if (x.end_local?.slice(0, 10) === date && (['hotel', 'car'].includes(x.type) || x.start_local?.slice(0, 10) !== date))
        bk.push({ kind: 'booking', key: x.id + 'e', time: x.end_local.slice(11, 16), booking: x, role: 'end' });
    }
    // 保持使用者手動排序：把訂單插到第一個時間比它晚的項目之前
    const entries = [...items];
    for (const e of bk.sort((x, y) => x.time!.localeCompare(y.time!))) {
      const at = entries.findIndex((x) => x.time !== null && x.time > e.time!);
      at < 0 ? entries.push(e) : entries.splice(at, 0, e);
    }
    return { day_no, date, note: b.days.find((d) => d.day_no === day_no)?.note ?? null, entries, warnings: date ? conflicts(b, day_no, date, bookings) : conflicts(b, day_no, '', []) };
  });
}

type Span = { name: string; from: number; to: number; fixed: boolean; leg?: boolean; kind?: string };
const DEFAULT_MIN: Partial<Record<Booking['type'], number>> = { restaurant: 90, ticket: 90, train: 60, flight: 120 };

export function conflicts(b: Bundle, day: number, date: string, bookings: LiveBooking[]): string[] {
  const out: string[] = airIssues(b, day, date);
  const spans: Span[] = [];
  const l0 = legsOf(b), legIds = new Set([...l0.out, ...l0.back].map((x) => x.id));
  for (const i of itemsOf(b, day)) if (i.start_time && i.kind !== 'start' && i.kind !== 'memo' && i.kind !== 'stay') {
    const s = toMin(i.start_time);
    spans.push({ name: i.title, from: s, to: s + (i.duration_min ?? 30), fixed: false, kind: i.kind });
  }
  for (const x of bookings) {
    if (x.off || x.type === 'hotel' || x.type === 'car' || x.type === 'other' || !x.start_local) continue; // 入住/租車不佔用整段時間
    const sd = x.start_local.slice(0, 10), ed = x.end_local?.slice(0, 10) ?? sd;
    if (date < sd || date > ed) continue;
    const from = sd === date ? toMin(x.start_local.slice(11)) : 0;
    const to = x.end_local ? (ed === date && x.end_local >= x.start_local ? toMin(x.end_local.slice(11)) : 1440) : from + (DEFAULT_MIN[x.type] ?? 60);
    spans.push({ name: x.title, from, to: Math.max(to, from + 1), fixed: true, leg: legIds.has(x.id) });
  }
  spans.sort((p, q) => p.from - q.from || p.to - q.to);
  for (let i = 0; i < spans.length; i++) for (let j = i + 1; j < spans.length; j++) {
    const p = spans[i], q = spans[j];
    if (q.from < p.to && !(date && [p, q].some((z) => z.leg))) out.push(tx`「${p.name}」和「${q.name}」時間重疊（${toHM(p.from)}–${toHM(p.to)} / ${toHM(q.from)} 開始）`);
  }
  // 還沒抵達、已經離開、離開前太趕
  if (date) {
    const { arrive, leave, back, out: go } = legsOf(b), air = back[0]?.type === 'flight', buf = air ? 120 : 30;
    const board = go[0]?.start_local ?? null;
    for (const p of spans) if (!p.fixed) {
      // 去機場、集合、早餐這類起飛前的安排不算錯
      if (board && p.kind !== 'place' && plusMin(`${date}T00:00`, p.to) <= board) continue;
      const at = `${date}T${toHM(p.from)}`, end = plusMin(`${date}T00:00`, p.to);
      if (arrive && at < arrive) out.push(tx`「${p.name}」排在抵達之前（${arrive.slice(0, 10) === date ? '' : '隔天 '}${arrive.slice(11)} 才抵達）`);
      else if (leave && at >= leave) out.push(tx`「${p.name}」排在回程出發之後（${leave.slice(11)} 就離開了）`);
      else if (leave && end > plusMin(leave, -buf)) out.push(tx`「${p.name}」離回程${air ? '航班' : '發車'}不到 ${air ? '2 小時' : '30 分鐘'}，建議提早結束`);
    }
  }
  return [...new Set(out)];
}

/** 旅途中：今天接下來的一件事 */
export function nextUp(b: Bundle, now: string) {
  const d = buildDays(b).find((x) => x.date === now.slice(0, 10));
  if (!d) return null;
  const hm = now.slice(11, 16), left = d.entries.filter((e) => e.kind === 'item' && !e.item.done && !['start', 'transport', 'memo'].includes(e.item.kind)).length;
  const pending = d.entries.filter((e) => !(e.kind === 'item' && e.item.done));
  // 正在進行中的那一站優先,才不會在景點裡就叫人勾選下一站
  const current = pending.filter((e) => e.kind === 'item' && e.time !== null && e.time <= hm && toMin(hm) < toMin(e.time) + (e.item.duration_min ?? 60)).at(-1) ?? null;
  return { day: d, current, left, next: pending.find((e) => e.time !== null && e.time > hm) ?? pending.find((e) => e.time === null) ?? null };
}

/** 可以選的天數。沒設日期時多給一天，讓使用者能繼續往後加 */
export const dayOptions = (b: Bundle) => tripDays(b.trip) ?? Math.min(30, Math.max(3, dayCount(b) + 1));
