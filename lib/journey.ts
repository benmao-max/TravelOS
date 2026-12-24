// 旅行模式:把一天的積木和訂單排成一步一步,並判斷現在走到哪。純函式。
import { tx, airName } from './i18n.ts';
import { BOARD_MIN, MAX_DAYS, type Booking, type Bundle, type Item, type LiveBooking, type Mode3 } from '@core/types.ts';
import { dateOfDay, dayDiff, nowLocal, toHM, toMin } from '@core/dates.ts';
import { airportsIn, endsIn } from './airports.ts';
import { span } from './span.ts';
export { span } from './span.ts';
export { airport, airportsIn, endsIn } from './airports.ts';
import { blocksOf, dayItems, isBlank, wallsOf } from './canvas.ts';
import { legsOf, plusMin } from './legs.ts';
import { countryAt, nearestTown } from './globe.ts';
import { homeLand, landed } from './trek.ts';
import { inland } from './legs.ts';
import { dayCount, itemsOf } from './timeline.ts';

export type StepKind = 'flight' | 'ride' | 'move' | 'food' | 'hotel' | 'place' | 'meet' | 'start' | 'split' | 'free' | 'ticket' | 'leg' | 'stay';
export type Step = { key: string; day: number; kind: StepKind; title: string; from: number; to: number; item?: Item; booking?: LiveBooking; role?: 'start' | 'end' };
const OF: Record<Item['kind'], StepKind | null> = { start: 'start', transport: 'move', place: 'place', meal: 'food', meet: 'meet', split: 'split', free: 'free', stay: 'stay', memo: null };
const BK: Record<Booking['type'], StepKind> = { flight: 'flight', train: 'ride', restaurant: 'food', hotel: 'hotel', ticket: 'ticket', car: 'ride', other: 'ticket' };

const goesTo = (title: string, x: Booking) => title.includes(x.title) || (x.type === 'hotel' && /飯店|旅館|酒店|民宿|旅店|住宿|hotel/i.test(title));
export function stepsOf(b: Bundle, day: number): Step[] {
  const walls = wallsOf(b, day), blocks = blocksOf(dayItems(b, day), walls).filter((x) => !isBlank(x.id));
  const bk = walls.map((w): Step => ({ key: w.key, day, kind: BK[w.booking.type], title: w.booking.title, from: w.from, to: w.to, booking: w.booking, role: w.role }));
  const it = blocks.flatMap((x): Step[] => { const kind = x.item.data?.trek ? 'leg' : OF[x.item.kind]; if (!kind) return [];
    // 訂了位的餐廳又放了同名的用餐積木:只留訂單那一步
    if (kind === 'food' && bk.some((y) => y.kind === 'food' && y.from < x.to && x.from < y.to + 30 && (y.title.includes(x.item.title) || x.item.title.includes(y.title)))) return [];
    return [{ key: x.id, day, kind, title: x.item.title, from: x.from, to: x.to, item: x.item }]; });
  // 下午三點可以入住,但七點才落地:入住排在抵達之後;落地後接著搭車去飯店,就排在那段交通之後
  for (const h of bk) if (h.kind === 'hotel' && h.role === 'start') {
    const land = Math.max(-1, ...bk.filter((y) => y.kind === 'flight' && !y.booking!.off && y.to > h.from && y.to < 1440).map((y) => y.to)); if (land > h.from) h.from = land;
    const ride = it.filter((y) => y.kind === 'move' && y.from >= h.from && y.from <= h.from + 240 && goesTo(y.title, h.booking!)).at(-1); if (ride) h.from = ride.to; h.to = Math.max(h.to, h.from + 30);
  }
  return [...it, ...bk].sort((p, q) => p.from - q.from || p.to - q.to || (p.item?.sort_order ?? 99) - (q.item?.sort_order ?? 99));
}
/** 這一步顯示的時間。前一晚起飛、今天才到的航班顯示抵達時間 */
export const clockOf = (s: Step) => toHM(s.kind === 'flight' && s.role === 'end' ? s.to : s.from);
/** 今天是旅程第幾天;不在旅程期間回傳 null */
export function dayToday(b: Bundle, now = nowLocal()): number | null {
  if (!b.trip.depart_date) return null; const n = dayDiff(b.trip.depart_date, now.slice(0, 10)) + 1; return n >= 1 && n <= dayCount(b) ? n : null;
}
/** 現在該看哪一步:正在進行的優先,航班從起飛前三小時開始算,都沒有就看下一步 */
export function indexNow(steps: Step[], hm: string): number {
  if (!steps.length) return -1; const t = toMin(hm), open = (s: Step) => !s.item?.done;
  const on = steps.map((s, i) => ({ s, i })).filter(({ s }) => open(s) && s.from <= t && t < Math.max(s.to, s.from + 1)); if (on.length) return on.at(-1)!.i;
  const next = steps.findIndex((s) => open(s) && s.from > t), soon = steps.findIndex((s) => s.kind === 'flight' && s.role !== 'end' && !s.booking?.off && s.from > t && s.from - t <= 180);
  if (soon >= 0 && (next < 0 || steps[next].from - t > 20 || next === soon)) return soon;
  return next >= 0 ? next : steps.length - 1;
}

/** 現在該看哪一天的哪一步。快登機的航班優先;過了午夜才飛的班機,前一晚就先顯示。不在旅程期間回傳 null */
export function nowAt(b: Bundle, now = nowLocal()): { day: number; i: number; s: Step } | null {
  const t = toMin(now.slice(11, 16)), d = dayToday(b, now), next = dayToday(b, plusMin(now, 1440)), l = d ? stepsOf(b, d) : [], down = d ? landed(b, d, t) : null;
  if (down) { const k = l.findIndex((s) => (s.item?.data?.trek && s.item.data.leg === down.key) || down.booked.some((x) => x.id === s.booking?.id)); if (k >= 0) return { day: d!, i: k, s: l[k] }; }
  const fly = [[d, 0], [next, 1440]].flatMap(([n, off]) => (n ? stepsOf(b, n).map((s, i) => ({ day: n, i, s, left: s.from + off! - t })) : [])).filter(({ s, left }) => s.kind === 'flight' && s.role !== 'end' && !s.booking!.off && left > 0 && !['departed', 'arrived'].includes(s.booking!.live?.state ?? ''));
  const hot = fly.find((x) => x.left <= (x.s.booking!.board_min ?? BOARD_MIN) + 20); if (hot) return hot; // 登機前 20 分鐘起,別的事都先讓開
  const i = indexNow(l, now.slice(11)), cur = l[i], open = !!cur && !cur.item?.done && Math.max(cur.to, cur.from + 1) > t, red = fly.find((x) => x.day === next && x.left <= 180);
  if (red && !(open && cur.from - t <= 20)) return red;
  return d && cur ? { day: d, i, s: cur } : null;
}
/** 首頁那一行:和旅行模式打開時停在的那一步一致。今天的都過了就回傳 null */
export function soonest(b: Bundle, now = nowLocal()): { s: Step; on: boolean } | null {
  const x = nowAt(b, now); if (!x) return null; const t = toMin(now.slice(11, 16)), today = x.day === dayToday(b, now); if (x.s.item?.done || (today && Math.max(x.s.to, x.s.from + 1) <= t)) return null; return { s: x.s, on: today && x.s.from <= t };
}
/** 沒設日期的旅程:從訂單推算出發與回程日 */
export function datesFrom(b: Bundle): { depart_date: string; return_date: string } | null {
  const l = b.bookings.filter((x) => !x.status.startsWith('cancel') && x.start_local).flatMap((x) => [x.start_local!.slice(0, 10), (x.end_local ?? x.start_local!).slice(0, 10)]).sort(); if (!l.length) return null;
  return dayDiff(l[0], l.at(-1)!) < MAX_DAYS ? { depart_date: l[0], return_date: l.at(-1)! } : null;
}

export type Stop = { name: string; address: string | null; lat: number | null; lng: number | null; away?: boolean }; // away:不一定在目的地城市(出發的機場),查地圖時不能加城市名
const landAt = (a: { lat: number | null; lng: number | null } | null | undefined) => (a && a.lat !== null && a.lng !== null ? countryAt(a.lat, a.lng)?.a ?? nearestTown({ lat: a.lat, lng: a.lng }, null, 60)?.t.a ?? null : null);
/** 去程、回程,或中間在當地移動。名稱沒寫地名時看它排在旅程的哪一段 */
export function wayOf(b: Bundle, x: Booking): 'out' | 'back' | 'mid' {
  const [pa, pz] = airportsIn(x.title), home = homeLand(b.trip) ?? 'TW', l = legsOf(b), a = inland(b.trip) ? null : landAt(x.live?.from ?? pa), z = inland(b.trip) ? null : landAt(x.live?.to ?? pz);
  if (a && z && a !== home && z !== home) return 'mid'; if (z && z === home && a !== home) return 'back'; if (a && a === home && z !== home) return 'out';
  return l.back.some((y) => y.id === x.id) ? 'back' : l.out.some((y) => y.id === x.id) || !b.trip.depart_date ? 'out' : 'mid';
}
export function stopOf(s: Step): Stop | null {
  if (s.item) { const i = s.item; if (i.kind === 'stay' && i.lat === null && !i.data?.address && i.data?.leg) return null; if (['move', 'free', 'split', 'leg'].includes(s.kind)) return null; if (i.kind === 'start' && i.lat === null && !i.data?.address) return null; return { name: i.title, address: i.data?.address ?? null, lat: i.lat, lng: i.lng }; }
  const b = s.booking!; if (b.type === 'flight') { const a = b.live?.from, x = airportsIn(b.title)[0]; const raw = endsIn(b.title)[0]; return { name: a?.name ? tx`${airName(a.iata, a.name.replace(/機場$/, ''))}機場` : x ? tx`${airName(x.iata, x.name)}機場` : raw ? tx`${raw}的機場` : '機場', address: b.location, lat: a?.lat ?? x?.lat ?? null, lng: a?.lng ?? x?.lng ?? null, away: true }; }
  return { name: b.type === 'train' && b.location ? b.location : b.title, address: b.location, lat: null, lng: null };
}
/** 這一步結束後人在哪裡。搭完飛機是在抵達的機場,不是起飛的那一座 */
export function leftAt(s: Step): Stop | null {
  const lg = s.item?.data; if (s.kind === 'leg' && lg) return { name: hubOf(s.item!, false), address: null, lat: null, lng: null, away: true };
  const b = s.booking; if (b?.type !== 'flight') return stopOf(s); const a = b.live?.to, x = airportsIn(b.title)[1], raw = endsIn(b.title)[1]; if (!a && !x && !raw) return null;
  return { name: a?.name ? tx`${airName(a.iata, a.name.replace(/機場$/, ''))}機場` : x ? tx`${airName(x.iata, x.name)}機場` : tx`${raw}的機場`, address: null, lat: a?.lat ?? x?.lat ?? null, lng: a?.lng ?? x?.lng ?? null, away: true };
}
/** 還沒訂票的那段路程:從哪個城市的機場(車站)出發、到哪裡 */
function hubOf(i: Item, start: boolean): string { const [a, z] = (i.data?.sig ?? '').split('@')[0].split('>'), n = start ? a : z; return i.data?.mode === 'plane' ? tx`${n ?? ''}的機場` : i.data?.mode === 'ferry' ? tx`${n ?? ''}的碼頭` : tx`${n ?? ''}車站`; }
/** 訂單沒有座標時,借用行程裡同名、有標點的積木 */
export function pinned(b: Bundle, s: Stop): Stop {
  if (s.lat !== null || s.away) return s; const n = (x: string) => x.replace(/\s+/g, '').toLowerCase(), i = b.items.find((x) => x.lat !== null && (n(x.title) === n(s.name) || (!!s.address && x.data?.address === s.address))); // 名稱要完全一樣:「一蘭 淺草店」不是「淺草」
  return i ? { ...s, lat: i.lat, lng: i.lng } : s;
}
/** 交通積木要去哪:往後找第一個有地點的步驟 */
export function targetOf(b: Bundle, steps: Step[], at: number): { to: Stop | null; next: Step | null; from: Stop | null } {
  const me = steps[at], lift = steps.findIndex((s, k) => k > at && s.kind === 'leg'), gap = lift > at && steps.slice(at + 1, lift).every((s) => !stopOf(s)); // 接下來就是還沒訂票的飛機或火車:先去機場、車站
  if (me && gap) { const p = steps.slice(0, at).reverse().flatMap((s) => leftAt(s) ?? [])[0] ?? null; return { to: { name: hubOf(steps[lift].item!, true), address: null, lat: null, lng: null, away: true }, next: steps[lift], from: p ? pinned(b, p) : null }; }
  if (me?.item?.data?.leg === 'back' && !steps.slice(at + 1).some((s) => stopOf(s))) return { to: null, next: null, from: null }; // 回家的路自己認得
  const all = (list: Step[]) => list.flatMap((s) => { const p = stopOf(s); return p ? [{ s, p }] : []; });
  // 退房只是一個時間點,不是目的地;積木名稱有寫去哪(搭地鐵到淺草寺)就以它為準
  const later = all(steps.slice(at + 1)).filter(({ s }) => !(s.kind === 'hotel' && s.role === 'end')), dawn = later.length || !me || me.day >= dayCount(b) ? [] : all(stepsOf(b, me.day + 1).filter((s) => s.from < 360)), n = later.find(({ p }) => me && me.title.includes(p.name)) ?? later[0] ?? dawn[0] ?? null, p = steps.slice(0, at).reverse().flatMap((s) => { const p = leftAt(s); return p ? [{ s, p }] : []; })[0] ?? null;
  // 「搭車回飯店」:後面沒有對得上的地點時,用當晚的住宿
  const date = dateOf(b, me?.day ?? 1), bed = me && !(n && me.title.includes(n.p.name)) && n?.s.kind !== 'hotel' && date ? b.bookings.find((x) => x.type === 'hotel' && !x.status.startsWith('cancel') && !!x.start_local && x.start_local.slice(0, 10) <= date && (x.end_local?.slice(0, 10) ?? '9999') > date && goesTo(me.title, x)) : null;
  if (bed) return { to: pinned(b, { name: bed.title, address: bed.location, lat: null, lng: null }), next: n?.s ?? null, from: p ? pinned(b, p.p) : null };
  return { to: n ? pinned(b, n.p) : null, next: n?.s ?? null, from: p ? pinned(b, p.p) : null };
}
export const modeOf = (s: Step): Mode3 => s.item?.data?.mode ?? 'walk';

/** 登機時間:使用者填過就照登機證,沒填用一般情況估。延誤後是往後推算的,不再是登機證上的時間 */
export function boarding(x: Booking): { at: string; min: number; sure: boolean; moved: boolean } | null {
  const dep = x.live?.dep_est ?? x.start_local; if (!dep || x.type !== 'flight') return null; const min = x.board_min ?? BOARD_MIN, own = typeof x.board_min === 'number', moved = own && !!x.start_local && dep !== x.start_local; return { at: plusMin(dep, -min), min, sure: own && !moved, moved };
}
/** 已經過了起飛時間,但最後查到的動態還停在起飛前:多半是手機在飛機上沒有網路 */
export function overdue(x: Booking, now = nowLocal()): boolean {
  const dep = x.live?.dep_est ?? x.start_local; return !!dep && minsTo(dep, now) < -5 && !['departed', 'arrived', 'cancelled', 'diverted'].includes(x.live?.state ?? '');
}
export const minsTo = (at: string, now = nowLocal()) => dayDiff(now.slice(0, 10), at.slice(0, 10)) * 1440 + toMin(at.slice(11, 16)) - toMin(now.slice(11, 16));
/** 飛行進度 0–1。沒有即時位置時依時間估算;起訖時區不同,用航程長度校正 */
export function flown(x: Booking, now = nowLocal(), hours?: number | null): number {
  if (x.live?.state === 'arrived') return 1; const dep = x.live?.dep_est ?? x.start_local; if (!dep || x.live?.state === 'cancelled') return 0; if (x.live && ['scheduled', 'delayed', 'boarding'].includes(x.live.state) && !overdue(x, now)) return 0;
  const t = -minsTo(dep, now); return Math.max(0, Math.min(1, t / Math.max(30, (hours ?? 3) * 60)));
}
/** 還要飛多久(分鐘)。兩地時區不同,不能直接拿抵達時間減現在,用航程長度推 */
export const airLeft = (at: number, hours: number | null | undefined) => (hours ? Math.max(1, Math.round((1 - at) * hours * 60)) : null);
/** 入境表單常要填的住宿資料。有好幾站時,找抵達那天入住的那一間 */
export const stayOf = (b: Bundle, date?: string | null) => { const l = b.bookings.filter((x) => x.type === 'hotel' && !x.status.startsWith('cancel')); return (date ? l.find((x) => x.start_local && x.start_local.slice(0, 10) <= date && (x.end_local?.slice(0, 10) ?? '9999') > date) ?? l.find((x) => x.start_local?.slice(0, 10) === date) : null) ?? (b.trip.stops?.length ? null : l[0]) ?? null; };
export const dateOf = (b: Bundle, day: number) => dateOfDay(b.trip.depart_date, day);
/** 示範旅程:裡面的航班是虛構的,可以用示意街道與模擬移動 */
export const isDemo = (b: Bundle) => b.bookings.some((x) => x.live?.source === 'demo');
export const hasAny = (b: Bundle) => b.items.length > 0 || b.bookings.length > 0;
export const firstDay = (b: Bundle) => { for (let d = 1; d <= dayCount(b); d++) if (itemsOf(b, d).length || wallsOf(b, d).length) return d; return 1; };
/** 航班動態和原本的比,旅客需要知道的有沒有變:狀態、起降時間、登機門 */
export function flightMoved(b: Booking, live: Booking['live']): boolean {
  const o = b.live; if (b.type !== 'flight' || !live) return false; return (o?.state ?? 'scheduled') !== live.state || (o?.dep_est ?? b.start_local) !== live.dep_est || (o?.arr_est ?? b.end_local) !== live.arr_est || (!!live.gate && (o?.gate ?? null) !== live.gate);
}
