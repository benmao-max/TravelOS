// 路程:離家、換城市、回家。預設人在家裡,不是一開始就在目的地。
// 訂了機票或車票就用真的時間;還沒訂就先估一個合理的時段,之後記錄訂單會自動換掉。
import { dateOfDay, dayDiff, todayStr, toHM, toMin, tripDays } from '@core/dates.ts';
import { stopOn, stopsOf, tripAt } from '@core/route.ts';
import { sortByTime } from '@core/validate.ts';
import { activeBookings, type Base, type Bundle, type Item, type LiveBooking, type Mode3, type Plan, type PlanItem, type Trip } from '@core/types.ts';
import { routeOf, zoneAt, type Route } from './air.ts';
import { airportsIn } from './airports.ts';
import { MODE } from './flow.ts';
import { between, countryAt } from './globe.ts';
import { legsOf } from './legs.ts';
import { knownTown } from './i18n.ts';
import { countryOf, homeOf, whereIs } from './locale.ts';
import { km } from './timeline.ts';

/** 只知道名字的城市,補上位置和國家 */
const FULL = new Map<string, Base>();
export function full(b: Base): Base {
  if (b.lat !== null && b.country) return b; const id = `${b.name}|${b.lat}|${b.lng}|${b.country}`; let x = FULL.get(id); if (!x) FULL.set(id, x = look(b)); return x;
}
function look(b: Base): Base {
  const p = b.lat !== null && b.lng !== null ? { lat: b.lat, lng: b.lng } : whereIs(b.name); return { name: b.name, lat: p?.lat ?? null, lng: p?.lng ?? null, country: b.country ?? countryOf({ destination: b.name, lat: b.lat, lng: b.lng, country: null }) };
}
export const baseOf = (name: string): Base => full({ name, lat: null, lng: null, country: null });
const TZ: Record<string, string> = { 'Asia/Taipei': '台北', 'Asia/Tokyo': '東京', 'Asia/Seoul': '首爾', 'Asia/Hong_Kong': '香港', 'Asia/Macau': '澳門', 'Asia/Shanghai': '上海', 'Asia/Singapore': '新加坡', 'Asia/Kuala_Lumpur': '吉隆坡', 'Asia/Bangkok': '曼谷', 'Asia/Ho_Chi_Minh': '胡志明', 'Asia/Saigon': '胡志明', 'Asia/Manila': '馬尼拉', 'Asia/Jakarta': '雅加達', 'Asia/Kolkata': '新德里', 'Asia/Dubai': '杜拜', 'Europe/London': '倫敦', 'Europe/Paris': '巴黎', 'Europe/Berlin': '柏林', 'Europe/Rome': '羅馬', 'Europe/Madrid': '馬德里', 'Europe/Amsterdam': '阿姆斯特丹', 'Europe/Istanbul': '伊斯坦堡', 'America/New_York': '紐約', 'America/Chicago': '芝加哥', 'America/Los_Angeles': '洛杉磯', 'America/Toronto': '多倫多', 'America/Vancouver': '溫哥華', 'Australia/Sydney': '雪梨', 'Australia/Melbourne': '墨爾本', 'Pacific/Auckland': '奧克蘭' };
/** 還沒設定住哪裡時,先用手機的時區猜一個城市。不需要定位權限 */
export function guessHome(zone?: string): Base {
  let z = zone; try { z ??= Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* 有些裝置不支援 */ }
  return baseOf(TZ[z ?? ''] ?? knownTown((z ?? '').split('/').at(-1)!.replace(/_/g, ' ')) ?? ({ TW: '台北', JP: '東京', KR: '首爾' } as Record<string, string>)[homeOf() ?? ''] ?? '台北');
}
/** 使用者的國家:旅程從哪裡出發就是哪裡,沒有才用介面語言猜 */
export const homeLand = (t: Pick<Trip, 'origin'>) => (t.origin ? full(t.origin).country : null) ?? homeOf();
/** 會去到的國家(照順序、不重複) */
export const landsOf = (t: Trip) => [...new Set(stopsOf(t).flatMap((s) => full(s).country ?? []))];

// ---------- 估時間 ----------
const ZONE: Record<string, string> = { TW: 'Asia/Taipei', JP: 'Asia/Tokyo', KR: 'Asia/Seoul', KP: 'Asia/Pyongyang', CN: 'Asia/Shanghai', HK: 'Asia/Hong_Kong', MO: 'Asia/Macau', SG: 'Asia/Singapore', MY: 'Asia/Kuala_Lumpur', TH: 'Asia/Bangkok', VN: 'Asia/Ho_Chi_Minh', KH: 'Asia/Phnom_Penh', LA: 'Asia/Vientiane', MM: 'Asia/Yangon', PH: 'Asia/Manila', IN: 'Asia/Kolkata', NP: 'Asia/Kathmandu', LK: 'Asia/Colombo', AE: 'Asia/Dubai', QA: 'Asia/Qatar', SA: 'Asia/Riyadh', TR: 'Europe/Istanbul', IL: 'Asia/Jerusalem', JO: 'Asia/Amman', EG: 'Africa/Cairo', MA: 'Africa/Casablanca', ZA: 'Africa/Johannesburg', KE: 'Africa/Nairobi', GB: 'Europe/London', IE: 'Europe/Dublin', PT: 'Europe/Lisbon', IS: 'Atlantic/Reykjavik', FR: 'Europe/Paris', ES: 'Europe/Madrid', IT: 'Europe/Rome', DE: 'Europe/Berlin', AT: 'Europe/Vienna', CH: 'Europe/Zurich', NL: 'Europe/Amsterdam', BE: 'Europe/Brussels', LU: 'Europe/Luxembourg', CZ: 'Europe/Prague', PL: 'Europe/Warsaw', HU: 'Europe/Budapest', HR: 'Europe/Zagreb', SI: 'Europe/Ljubljana', SK: 'Europe/Bratislava', GR: 'Europe/Athens', FI: 'Europe/Helsinki', SE: 'Europe/Stockholm', NO: 'Europe/Oslo', DK: 'Europe/Copenhagen', EE: 'Europe/Tallinn', LV: 'Europe/Riga', LT: 'Europe/Vilnius', RO: 'Europe/Bucharest', BG: 'Europe/Sofia', NZ: 'Pacific/Auckland', GU: 'Pacific/Guam', PW: 'Pacific/Palau', AR: 'America/Argentina/Buenos_Aires', PE: 'America/Lima', CL: 'America/Santiago', CO: 'America/Bogota' };
/** 和 UTC 差幾分鐘。橫跨好幾個時區的國家照經度估 */
export function zoneMin(b: Base, date: string): number {
  const id = `${b.country}|${b.lat}|${b.lng}|${date}`, old = SHIFT.get(id); if (old !== undefined) return old; const m = zoneOf(b, date); SHIFT.set(id, m); return m;
}
const SHIFT = new Map<string, number>();
function zoneOf(b: Base, date: string): number {
  const z = (b.country && ZONE[b.country]) || (b.lat !== null && b.lng !== null ? zoneAt({ lat: b.lat, lng: b.lng }) : null); if (z) try {
    const at = new Date(`${date}T12:00:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
    const m = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at.getTime()) / 60000); if (Number.isFinite(m)) return m;
  } catch { /* 裝置沒有時區資料就照經度估 */ }
  return b.lng === null ? 480 : Math.round(b.lng / 15) * 60;
}
/** 兩個城市之間怎麼去:中間隔著海或很遠就搭飛機,很近的離島搭船,其他搭火車 */
const WAY = new Map<string, Mode3>();
export function legMode(a: Base, b: Base): Mode3 { const id = `${a.lat},${a.lng},${a.country}>${b.lat},${b.lng},${b.country}`; let m = WAY.get(id); if (!m) WAY.set(id, m = pickMode(a, b)); return m; }
function pickMode(a: Base, b: Base): Mode3 {
  if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return a.country && b.country && a.country !== b.country ? 'plane' : 'train';
  const p = { lat: a.lat, lng: a.lng }, q = { lat: b.lat, lng: b.lng }, d = km(p, q); if (d > 700) return 'plane';
  let sea = 0; const N = 24; for (let i = 1; i < N; i++) { const x = between(p, q, i / N); if (!countryAt(x.lat, x.lng)) sea++; }
  return sea / (N - 1) < 0.22 ? 'train' : d < 90 ? 'ferry' : 'plane';
}
const near15 = (m: number) => Math.round(m / 15) * 15;
export function legMins(a: Base, b: Base, mode: Mode3): number {
  if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return mode === 'plane' ? 180 : 120;
  const d = km({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }); return Math.max(30, near15(mode === 'plane' ? (d / 800) * 60 + 40 : mode === 'ferry' ? (d / 30) * 60 + 20 : ((d * 1.25) / (d > 150 ? 170 : 70)) * 60 + 15));
}

/** key:out、move1…、back。dep、arr 是當天 0 點起算的當地分鐘,arr 可能超過 1440(隔天才到) */
export type Trek = { key: string; kind: 'out' | 'move' | 'back'; day: number; from: Base; to: Base; mode: Mode3; dep: number; arr: number; mins: number; shift: number; go: number; booked: LiveBooking[];
  /** 怎麼飛:直飛或在哪裡轉機。null:不是搭飛機、不知道城市在哪;lost:查過了,飛不到 */ route: Route | null; lost: boolean;
  /** 出發前路上幾分鐘、到了之後多久可以開始玩 */ road: number; after: number;
  /** 往東飛過換日線:到的時候當地鐘點比起飛還早。一天的時間軸沒辦法往回走,所以那天留給搭機,抵達後不排行程 */ roll: boolean;
  /** 系統估的出發時間;given:使用者自己排了別的時間 */ plan: number; given: boolean };
const DEP: Record<Trek['kind'], (m: Mode3) => number> = { out: (m) => (m === 'plane' ? 630 : 570), move: (m) => (m === 'plane' ? 720 : 630), back: (m) => (m === 'plane' ? 1020 : 960) };
/** 出發前多久要離開住的地方:去車站機場的路上,加上提早到的時間 */
const ROAD = (m: Mode3) => (m === 'plane' ? 60 : m === 'ferry' ? 45 : 30), WAIT = (m: Mode3, abroad: boolean) => (m === 'plane' ? (abroad ? 120 : 75) : m === 'ferry' ? 45 : 30);
const OUT = (m: Mode3) => (m === 'plane' ? 90 : 30); // 到了以後多久可以開始玩
const up15 = (m: number) => Math.ceil(m / 15) * 15, clock = (m: number) => ((m % 1440) + 1440) % 1440;
/** 半夜抵達沒有車可以搭,改早一點或晚一點的班次 */
function kindDep(base: number, travel: number, early: number): number {
  const bad = (d: number) => { const a = clock(d + travel); return Math.abs(d - base) + (a < 360 || a >= 1380 ? 600 : 0); }; let best = base; for (let d = Math.max(480, early); d <= 1410; d += 30) if (bad(d) < bad(best)) best = d; return best;
}
/** 使用者直接排的班次:把系統估的那塊拖到別的時間,或自己放了一塊飛機。照系統估的就是 null */
function givenDep(b: Bundle, key: string, day: number, from: Base, to: Base, first: number): number | null {
  const l = b.items.filter((i) => i.day_no === day && i.kind === 'transport' && i.start_time), at = (i: (typeof l)[number]) => toMin(i.data?.want ?? i.start_time!), mine = l.filter((i) => i.data?.leg === key);
  if (!mine.length) { const own = l.find((i) => !i.data?.leg && i.data?.mode === 'plane'); return own ? at(own) : null; }
  const i = mine.find((x) => x.data!.trek && x.data!.sig?.startsWith(`${from.name}>${to.name}@${day}:est`)); if (!i) return null;
  const was = Number(i.data!.sig!.match(/:est@(\d+)/)?.[1] ?? first); return at(i) === was ? null : at(i); // sig 裡記著系統當時估幾點
}
const same = (a: Base, b: Base) => a.name === b.name || (a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null && km({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) < 25);

/** 這趟旅程的每一段路程。沒有設定從哪裡出發時,只有城市之間的移動 */
export function treksOf(b: Bundle): Trek[] {
  const t = b.trip, stops = stopsOf(t), l = stops.map(full), home = t.origin ? full(t.origin) : null, end = tripDays(t) ?? (l.length > 1 ? stops.at(-1)!.to : null), legs = legsOf(b), out: Trek[] = [];
  const put = (key: string, kind: Trek['kind'], day: number, from: Base, to: Base, bk: LiveBooking[]) => {
    const date = dateOfDay(t.depart_date, day), abroad = from.country !== to.country, at = (s: string) => (date ? dayDiff(date, s.slice(0, 10)) * 1440 + toMin(s.slice(11, 16)) : 0), first = bk[0], fly = bk.some((x) => x.type === 'flight'), mode: Mode3 = first ? (fly ? 'plane' : 'train') : legMode(from, to), route = mode === 'plane' ? routeOf(from, to) : null, mins = route ? route.mins : legMins(from, to, mode), shift = zoneMin(to, date ?? todayStr()) - zoneMin(from, date ?? todayStr());
    const gate = first ? airportsIn(first.title)[0] : null, land = first ? airportsIn(bk.at(-1)!.title)[1] : null, far = (p: { lat: number; lng: number } | null, c: Base) => { if (!p || c.lat === null || c.lng === null) return 0; const d = km(p, { lat: c.lat, lng: c.lng }); return d > 60 && d < 400 ? 45 + (d / 90) * 60 : 0; }; // 訂好的機票照票上的機場算
    const road = mode === 'plane' ? Math.max(60, up15(first ? far(gate, from) : route?.door ?? 0)) : ROAD(mode), after = mode === 'plane' ? 30 + Math.max(60, up15(first ? far(land, to) : route?.exit ?? 0)) : OUT(mode);
    const plan = mode === 'plane' ? kindDep(mins + shift < 0 && kind !== 'back' ? 1380 : DEP[kind](mode), mins + shift, WAIT(mode, abroad) + road) : DEP[kind](mode), own = first ? null : givenDep(b, key, day, from, to, DEP[kind](mode)), dep = first ? at(first.start_local!) : own ?? plan, arr = first ? Math.max(...bk.map((x) => (x.end_local ? at(x.end_local) : at(x.start_local!) + (x.type === 'flight' ? 180 : 90)))) : mode === 'plane' ? dep + mins + shift : Math.max(dep + 15, dep + mins + shift);
    out.push({ key, kind, day, from, to, mode, dep, arr, mins, shift, go: dep - WAIT(mode, abroad) - road, booked: bk, route, lost: mode === 'plane' && !route && [from, to].every((x) => x.lat !== null && x.lng !== null), road, after, roll: arr < dep, plan, given: own !== null });
  };
  if (home && !same(home, l[0])) put('out', 'out', 1, home, l[0], legs.out);
  const used = new Set([...legs.out, ...legs.back].map((x) => x.id));
  for (let i = 1; i < l.length; i++) if (!same(l[i - 1], l[i])) { // 換城市那天的機票,或名稱有寫到下一站的車票
    const day = stops[i].from, date = dateOfDay(t.depart_date, day), bk = date ? activeBookings(b.bookings).filter((x) => !x.off && !used.has(x.id) && x.start_local && (x.orig_start ?? x.start_local).slice(0, 10) === date && (x.type === 'flight' || (x.type === 'train' && x.title.includes(l[i].name)))).sort((p, q) => p.start_local!.localeCompare(q.start_local!)) : [];
    for (const x of bk) used.add(x.id); put(`move${i}`, 'move', day, l[i - 1], l[i], bk);
  }
  if (home && end !== null && (end > 1 || l.length > 1 || legs.back.length || (out[0]?.arr ?? 0) <= 780) && !same(home, l.at(-1)!)) put('back', 'back', end, l.at(-1)!, home, legs.back);
  return out;
}
/** 那天排行程的城市。晚上才飛過換日線去下一站的那天,白天還在上一站 */
export const cityOn = (b: Bundle, day: number): string => treksOf(b).find((x) => x.day === day && x.kind === 'move' && x.roll)?.from.name ?? stopOn(b.trip, day).name;
/** 飛過換日線、已經降落:手機換成當地時區後,鐘點倒退,不能再照時間找下一步。off:手機現在和 UTC 差幾分鐘 */
export const landed = (b: Bundle, day: number, t: number, off = -new Date().getTimezoneOffset()): Trek | null => { const date = dateOfDay(b.trip.depart_date, day); return (date && treksOf(b).find((x) => x.day === day && x.roll && t >= x.arr - 30 && off === zoneMin(x.to, date) && off !== zoneMin(x.from, date))) || null; };
export const treksOn = (b: Bundle, day: number) => treksOf(b).filter((x) => x.day === day);
/** 照什麼資料排的:變了就要重排 */
export const sigOf = (x: Trek) => `${x.from.name}>${x.to.name}@${x.day}:${x.booked.length ? `${x.dep}-${x.arr}` : `est@${x.plan}~2${x.route ? ` ${x.route.hops.map((h) => h.to.iata).join(' ')}` : ''}`}`;

/** 畫布上的路程是照舊的估法(或舊的航線)排的 */
export const staleTreks = (b: Bundle) => { const l = treksOf(b); return b.items.some((i) => { const x = i.data?.leg ? l.find((y) => y.key === i.data!.leg) : null; return !!x && i.data!.sig !== sigOf(x); }); };
const HUB = (m: Mode3) => (m === 'plane' ? '前往機場' : m === 'ferry' ? '前往碼頭' : '前往車站');
/** 一段路程的積木。訂了票的話,搭機搭車那段由訂單顯示,這裡只放前後的接駁 */
export function trekItems(x: Trek): PlanItem[] {
  const out: PlanItem[] = [], sig = sigOf(x), blank = { area: null, lat: null, lng: null, note: null }, tag = { leg: x.key, sig }, add = (title: string, from: number, min: number, mode: Mode3, more: object = {}, note: string | null = null) => { if (from >= 0 && from < 1435) out.push({ ...blank, title, kind: 'transport', start_time: toHM(from), duration_min: Math.max(5, Math.min(1440, min)), note, data: { mode, ...tag, ...more } }); };
  const go = Math.max(0, x.go), road = x.road, hub = HUB(x.mode);
  if (x.kind === 'out') out.push({ ...blank, title: '從家裡出發', kind: 'start', area: x.from.name.slice(0, 30), start_time: toHM(go), duration_min: null, data: { home: true, ...tag } });
  else out.push({ ...blank, title: '從飯店出發', kind: 'start', start_time: toHM(go), duration_min: null, data: tag });
  if (x.dep - go >= 10) add(hub, go, Math.min(road, x.dep - go), 'metro');
  if (!x.booked.length) add(`${MODE[x.mode].verb}${x.to.name}`, x.dep, x.roll ? Math.max(5, Math.min(x.mins, 1435 - x.dep)) : x.arr - x.dep, x.mode, { trek: true, fly: x.mins, land: x.arr }, x.mode === 'plane' ? x.lost ? '查不到可以搭的航線，請先確認怎麼去。' : (x.route?.hops.length ?? 1) > 1 ? '沒有直飛，時間照要轉機估。記錄機票後會自動換成真的航班。' : '還沒訂機票，時間先用估的。記錄機票後會自動換成真的航班。' : '還沒訂票，時間先用估的。記錄車票後會自動換成真的班次。');
  const off = x.mode === 'plane' ? 30 : 0; if (x.arr < 1440 && !x.roll) add(x.kind === 'back' ? '回家' : x.mode === 'plane' ? '前往市區' : '前往飯店', x.arr + off, x.after - off, 'metro');
  return out;
}
/** 隔天才抵達的路程,抵達那天從幾點開始有空 */
const lateIn = (l: Trek[], day: number) => l.filter((x) => x.kind !== 'back' && x.arr >= 1440 && x.day + Math.floor(x.arr / 1440) >= day && x.day < day).map((x) => x.arr - (day - x.day) * 1440 + x.after).sort((p, q) => q - p)[0] ?? null;
/** 這一天幾點到幾點可以排行程。沒有路程的日子回傳 null,照一般的規則 */
export function freeOn(b: Bundle, day: number): { from: number | null; to: number | null } | null {
  const l = treksOf(b), here = l.filter((x) => x.day === day), late = lateIn(l, day); if (!here.length && late === null) return null;
  const last = here.filter((x) => x.kind !== 'back').at(-1), back = here.find((x) => x.kind === 'back'), from = last?.roll ? (last.kind === 'move' ? null : 1440) : last ? last.arr + last.after : late, to = back ? back.go : last?.roll && last.kind === 'move' ? last.go : null; // 飛過換日線:出發前的白天還在上一站
  return { from, to };
}
/** 把路程的積木併進草稿 */
export function addTreks(b: Bundle, plan: Plan): Plan {
  const l = treksOf(b); if (!l.length) return plan; const total = tripDays(b.trip) ?? Math.max(3, ...l.map((x) => x.day)), days = Array.from({ length: Math.max(total, ...plan.days.map((d) => d.day_no)) }, (_, i) => plan.days.find((d) => d.day_no === i + 1) ?? { day_no: i + 1, note: null, items: [] });
  return { days: days.map((d) => {
    const mine = l.filter((x) => x.day === d.day_no); if (!mine.length) return d;
    // AI 偶爾會排到時段外:還沒到、已經離開、人在路上的時間都不可能去,拿掉
    const end = (x: Trek) => x.roll ? 1440 : Math.max(x.arr, ...trekItems(x).map((i) => toMin(i.start_time!) + (i.duration_min ?? 0))), cant = (i: PlanItem) => { if (!i.start_time || i.kind === 'start' || i.kind === 'memo') return false; const s = toMin(i.start_time), e = s + (i.duration_min ?? 0); return mine.some((x) => (s < end(x) && e > x.go) || (x.kind === 'out' && s < end(x)) || (x.kind === 'back' && s >= x.go)); };
    let items = d.items.filter((i) => !(i.kind === 'transport' && i.data?.mode === 'plane') && !cant(i)), way = mine.flatMap(trekItems); const first = Math.min(...mine.map((x) => x.go));
    if (mine[0].kind === 'out' || !items.some((i) => i.start_time && toMin(i.start_time) < first)) items = items.filter((i) => i.kind !== 'start'); // 離家那天只有一個出發
    else way = way.filter((i) => i.kind !== 'start');
    const seen = { start: false }; way = way.filter((i) => i.kind !== 'start' || (!seen.start && (seen.start = true)));
    return { ...d, note: d.note ?? (mine[0].kind === 'back' ? '返程' : `前往${mine[0].to.name}`), items: [...way, ...items].map((i, n) => ({ i, n })).sort((p, q) => (p.i.start_time ? toMin(p.i.start_time) : 9999) - (q.i.start_time ? toMin(q.i.start_time) : 9999) || p.n - q.n).map((x) => x.i) };
  }) };
}
/** 旅程第幾天的這一刻人在哪裡:路程之前還在上一站(或家裡),之後就到了。is:這一步是不是那段路程本身 */
export function placeAt(b: Bundle, day: number, steps: { item?: { data?: { leg?: string; trek?: boolean } | null } | null; booking?: { id: string } | null; from: number }[], at: number): Trip {
  const l = treksOf(b), t = b.trip, stop = full(stopsOf(t).filter((s) => s.from <= day).at(-1) ?? stopsOf(t)[0]), here = l.filter((x) => x.day === day); let now: Base = here[0]?.from ?? stop;
  for (const x of here) { const k = steps.findIndex((s) => (s.item?.data?.trek && s.item.data.leg === x.key) || x.booked.some((y) => y.id === s.booking?.id)), hit = k >= 0 ? at >= k : (steps[at]?.from ?? 0) >= x.dep; if (hit) now = x.to; }
  return now.name === t.destination && (t.lat ?? null) === null ? t : tripAt(t, now);
}
/** 使用者在畫布上改了飛機(或車)的時間:前後的接駁跟著移,抵達時間照實際要多久重算 */
export function follow(b: Bundle, prev: Item[], next: Item[], id: () => string): Item[] {
  let out = next; for (const n of next) {
    if (!n.data?.trek || !n.data.leg || !n.start_time) continue; const o = prev.find((x) => x.id === n.id); if (!o || o.start_time === n.start_time || o.day_no !== n.day_no) continue;
    const now = b.items.filter((i) => !next.some((y) => y.id === i.id)).concat(next.map((i) => (i.id === n.id ? { ...i, data: { ...i.data, want: undefined } } : i))), x = treksOf({ ...b, items: now }).find((t) => t.key === n.data!.leg); if (!x || x.booked.length || x.day !== n.day_no) continue;
    const want = trekItems(x), mine = (i: Item) => i.data?.leg === x.key && i.day_no === x.day, kin = (i: { kind: string; title: string; data?: { trek?: boolean } | null }) => (i.kind === 'start' ? 'start' : i.data?.trek ? 'trek' : i.title), left = new Map(want.map((w) => [kin(w), w]));
    out = out.flatMap((i) => { if (!mine(i)) return [i]; const w = left.get(kin(i)); if (!w) return []; left.delete(kin(w)); const { want: _w, ...data } = i.data!; return [{ ...i, start_time: w.start_time, duration_min: w.duration_min, data: { ...data, sig: w.data?.sig, ...(w.data?.trek ? { fly: w.data.fly, land: w.data.land } : {}) } }]; });
    for (const w of left.values()) if (w.kind !== 'start') out = [...out, { ...w, id: id(), trip_id: n.trip_id, day_no: x.day, sort_order: 99, done: false }];
    const day = sortByTime(out.filter((i) => i.day_no === x.day)); out = [...out.filter((i) => i.day_no !== x.day), ...day.map((i, k) => (i.sort_order === k ? i : { ...i, sort_order: k }))];
  }
  return out;
}
