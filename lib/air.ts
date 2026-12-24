// 兩個城市之間實際上飛不飛得到:有沒有直飛、要在哪裡轉機、大概多久。航線資料是某個月份的快照,班次與季節航線會變,所以畫面上一律請使用者再確認。
import type { Base } from '@core/types.ts';
import DATA from '../data/routes.json';
import { between, countryAt, type LL } from './globe.ts';
import { km } from './timeline.ts';

export type Port = LL & { iata: string; country: string; zone: string; n: number };
export type Hop = { from: Port; to: Port; min: number };
/** door、exit:從市區到機場、從機場到市區幾分鐘;also:其他常見的轉機點 */
export type Route = { hops: Hop[]; wait: number; mins: number; door: number; exit: number; reach: number; land: number; also: Port[] };
export const MONTH = DATA.month;

let ports: Port[] | null = null, near: { j: number; min: number }[][] = [], code = new Map<string, number>();
function load(): Port[] {
  if (ports) return ports; const z = DATA.zones.split(';'), l: Port[] = DATA.air.split(';').map((s) => { const [iata, lat, lng, country, k] = s.split(','); return { iata, lat: Number(lat) / 100, lng: Number(lng) / 100, country, zone: z[Number(k)], n: 0 }; });
  near = l.map(() => []); const t = (c: string) => (c === '!' ? 0 : (c.charCodeAt(0) - 35) * 15);
  DATA.way.split('|').forEach((row, i) => { let j = 0; if (row) for (const x of row.split(' ')) { j += parseInt(x.slice(2), 36); const go = t(x[0]), back = t(x[1]); if (go) near[i].push({ j, min: Math.max(30, go) }); if (back) near[j].push({ j: i, min: Math.max(30, back) }); } });
  l.forEach((p, i) => { p.n = near[i].length; }); code = new Map(l.map((p, i) => [p.iata, i])); return (ports = l);
}
export const portOf = (iata: string | null | undefined): Port | null => { const l = load(); return l[code.get(iata ?? '') ?? -1] ?? null; };

/** 路上有沒有隔著海 */
function dry(a: LL, b: LL) { const d = km(a, b); if (d < 45) return true; const n = Math.min(24, Math.max(6, Math.round(d / 15))); let sea = 0; for (let i = 1; i < n; i++) { const x = between(a, b, i / n); if (!countryAt(x.lat, x.lng)) sea++; } return sea / (n - 1) < 0.3; }
/** 到機場要幾分鐘:近的坐市區交通,遠的照火車或巴士估 */
const road = (d: number) => Math.round((d < 60 ? 30 + d * 0.6 : 45 + (d / 90) * 60) / 5) * 5;
type Gate = { i: number; road: number; d: number };
const GATES = new Map<string, Gate[]>();
/** 這個城市的人會用的機場,最近的排前面。附近只有小機場時,也看遠一點的大機場 */
function gates(b: Base): Gate[] {
  if (b.lat === null || b.lng === null) return []; const id = `${b.lat},${b.lng}`, old = GATES.get(id); if (old) return old;
  const here = { lat: b.lat, lng: b.lng }, l = load().map((p, i) => ({ i, d: km(here, p), n: p.n, c: p.country })).filter((x) => x.n > 0 && x.d < 330).sort((x, y) => x.d - y.d), out: Gate[] = [];
  let best = 0; for (const x of l) { // 更遠的機場,航線要明顯比較多才值得跑
    if (out.length >= 6 || (x.d > 90 && x.n < best * 1.5 + 4)) continue; if (b.country && x.c !== b.country && (best > 0 || AVOID.has(b.country) || AVOID.has(x.c))) continue; // 別國的機場只有自己國內沒得選才用 if (!dry(here, load()[x.i])) continue;
    out.push({ i: x.i, d: x.d, road: road(x.d) }); best = Math.max(best, x.n);
  }
  GATES.set(id, out); return out;
}
/** 不能在這裡轉:多數人買不到票,或航線資料已經停飛 */
const AVOID = new Set(['RU', 'BY', 'KP', 'SY', 'IR', 'AF', 'YE', 'LY', 'SD', 'UA']);
const WAIT = 150, STOP = 90; // 轉機平均等多久;STOP:多轉一次的不方便,比較路線時才算
const FOUND = new Map<string, Route | null>();
/** 找最順的飛法,最多轉兩次。null = 沒有座標或真的飛不到 */
export function routeOf(a: Base, b: Base): Route | null {
  const id = `${a.lat},${a.lng}>${b.lat},${b.lng}`, old = FOUND.get(id); if (old !== undefined) return old; const r = search(a, b); FOUND.set(id, r); return r;
}
function search(a: Base, b: Base): Route | null {
  const l = load(), A = gates(a), Z = new Map(gates(b).map((g) => [g.i, g])); if (!A.length || !Z.size) return null;
  const hub = (i: number, ends: string[]) => !(AVOID.has(l[i].country) && !ends.includes(l[i].country)) && l[i].n >= 12, ends = [a.country ?? '', b.country ?? ''], fee = (i: number) => WAIT + STOP + (l[i].n < 60 ? 45 : 0) + (['US', 'CA'].includes(l[i].country) && !ends.includes(l[i].country) ? 60 : 0) + (l[i].country === 'CN' && ends.includes('TW') && !ends.includes('CN') ? 60 : 0); // 要另外辦證件的多算一點
  type Node = { i: number; cost: number; from: Node | null; min: number; gate: Gate }; type Best = { n: Node; cost: number }; let best = null as Best | null, picks: { i: number; cost: number }[] = [], edge: Map<number, Node> = new Map(A.map((g) => [g.i, { i: g.i, cost: g.road, from: null, min: 0, gate: g }]));
  for (let legs = 1; legs <= 3; legs++) {
    const next = new Map<number, Node>(); picks = [];
    for (const n of edge.values()) { const pay = legs === 1 ? 0 : hub(n.i, ends) ? fee(n.i) : Infinity; if (pay === Infinity) continue;
      for (const e of near[n.i]) { const cost = n.cost + pay + e.min, z = Z.get(e.j); if (z && legs === 2) picks.push({ i: n.i, cost: cost + z.road }); if (z && !A.some((g) => g.i === e.j) && (!best || cost + z.road < best.cost)) best = { n: { i: e.j, cost, from: n, min: e.min, gate: n.gate }, cost: cost + z.road }; const o = next.get(e.j); if (!o || cost < o.cost) next.set(e.j, { i: e.j, cost, from: n, min: e.min, gate: n.gate }); } }
    if (best && legs < 3 && best.cost < 1e9 && legs >= 2) break; edge = next;
  }
  if (!best) return null; const hops: Hop[] = []; for (let n: Node = best.n; n.from; n = n.from) hops.unshift({ from: l[n.from.i], to: l[n.i], min: n.min });
  const wait = (hops.length - 1) * WAIT; const end = Z.get(best.n.i)!, via = hops.length === 2 ? hops[0].to : null, also: Port[] = [];
  if (via) for (const p of picks.filter((x) => x.cost < best!.cost + 300).sort((x, y) => x.cost - Math.min(200, l[x.i].n) * 1.2 - (y.cost - Math.min(200, l[y.i].n) * 1.2))) { const x = l[p.i]; if (also.length < 3 && km(x, via) > 150 && !also.some((y) => km(x, y) < 150)) also.push(x); }
  return { hops, wait, mins: hops.reduce((s, h) => s + h.min, wait), door: best.n.gate.road, exit: end.road, reach: Math.round(best.n.gate.d), land: Math.round(end.d), also };
}
/** 兩個機場之間有沒有直飛 */
export const direct = (from: string, to: string): number | null => { load(); const i = code.get(from), j = code.get(to); return i === undefined || j === undefined ? null : near[i].find((e) => e.j === j)?.min ?? 0; };
/** 離這裡最近的機場的時區:一個國家有好幾個時區時用這個 */
const NEAR = new Map<string, string | null>();
export function zoneAt(p: LL): string | null { const id = `${p.lat},${p.lng}`, old = NEAR.get(id); if (old !== undefined) return old; let z: string | null = null, d = 400; for (const x of load()) { if (Math.abs(x.lat - p.lat) > 4) continue; const k = km(p, x); if (k < d && x.zone) { d = k; z = x.zone; } } NEAR.set(id, z); return z; }
/** 這個機場是不是這座城市的人會用的 */
export const serves = (p: LL, b: Base) => b.lat === null || b.lng === null || km(p, { lat: b.lat, lng: b.lng }) < 90 || gates(b).some((g) => km(load()[g.i], p) < 5);
