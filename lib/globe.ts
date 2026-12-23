// 地球:正射投影、地平線裁切、點選國家、圖釘地點命名、飛行路徑。純函式,不依賴畫面。
// 輪廓、國名、城市名取自 Natural Earth(公有領域)。
import CITY from '../data/cities.json';
import WORLD from '../data/world.json';
import { CITIES } from '../data/places.ts';
import { decode } from './polyline.ts';
import { centerOf } from './geo.ts';
import { km } from './timeline.ts';

export type View = { lat: number; lng: number; k: number }; // k = 地球半徑(像素)
export type LL = { lat: number; lng: number };
export type Town = { name: string; lat: number; lng: number; a: string; r: number };
export type Ring = { v: Float32Array; cx: number; cy: number; cz: number; cos: number };
export type Country = { a: string; name: string; low: Ring[]; readonly high: Ring[] };
const R = Math.PI / 180;

function ring(s: string, f: number): Ring {
  const p = decode(s, f), n = p.length / 2, v = new Float32Array(n * 3); let x = 0, y = 0, z = 0;
  for (let i = 0; i < n; i++) { const la = p[i * 2] * R, ln = p[i * 2 + 1] * R, c = Math.cos(la); x += v[i * 3] = c * Math.cos(ln); y += v[i * 3 + 1] = c * Math.sin(ln); z += v[i * 3 + 2] = Math.sin(la); }
  const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; let cos = 1;
  for (let i = 0; i < n; i++) cos = Math.min(cos, v[i * 3] * x + v[i * 3 + 1] * y + v[i * 3 + 2] * z);
  return { v, cx: x, cy: y, cz: z, cos };
}
let all: Country[] | null = null;
/** 第一次用到才解碼;細緻版等到放大才解 */
export function countries(): Country[] {
  return (all ??= (WORLD as { a: string; n: string; l: string[]; h: string[] }[]).map((c) => { let hi: Ring[] | null = null; return { a: c.a, name: c.n, low: c.l.map((s) => ring(s, 100)), get high() { return (hi ??= c.h.map((s) => ring(s, 1000))); } }; }));
}
export const nameOf = (a: string) => countries().find((c) => c.a === a)?.name ?? '';
let list: Town[] | null = null;
let rough: (Ring & { a: string })[] | null = null;
/** 背景自轉用的簡化輪廓:小島不畫、彎曲處只留看得出差別的點(半徑 240 像素時誤差不到 1.5 像素),一直轉也不耗電 */
export function farRings(): (Ring & { a: string })[] {
  return (rough ??= countries().flatMap((c) => c.low.map((r) => ({ ...r, a: c.a }))).filter((r) => r.cos < 0.9999).map((r) => {
    const v = r.v, n = v.length / 3, keep = new Uint8Array(n); if (n < 6) return r; keep[0] = keep[n - 1] = 1; let mid = 0, md = -1;
    for (let i = 1; i < n - 1; i++) { const d = Math.hypot(v[i * 3] - v[0], v[i * 3 + 1] - v[1], v[i * 3 + 2] - v[2]); if (d > md) { md = d; mid = i; } } keep[mid] = 1; // 頭尾相接,先切成兩段
    const cut = (a: number, b: number) => { const dx = v[b * 3] - v[a * 3], dy = v[b * 3 + 1] - v[a * 3 + 1], dz = v[b * 3 + 2] - v[a * 3 + 2], l = dx * dx + dy * dy + dz * dz || 1e-12; let k = -1, m = 0.006;
      for (let i = a + 1; i < b; i++) { const x = v[i * 3] - v[a * 3], y = v[i * 3 + 1] - v[a * 3 + 1], z = v[i * 3 + 2] - v[a * 3 + 2], t = Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) / l)), d = Math.hypot(x - t * dx, y - t * dy, z - t * dz); if (d > m) { m = d; k = i; } }
      if (k > 0) { keep[k] = 1; cut(a, k); cut(k, b); } };
    cut(0, mid); cut(mid, n - 1); const out: number[] = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); return { ...r, v: Float32Array.from(out) };
  }));
}
export function towns(): Town[] {
  return (list ??= Object.entries(CITY as Record<string, string>).flatMap(([a, s]) => s.split(';').map((t) => { const [name, la, ln, r] = t.split(','); return { name, lat: Number(la) / 100, lng: Number(ln) / 100, a, r: Number(r) }; })));
}

export type Proj = (lat: number, lng: number) => { x: number; y: number; z: number };
/** 螢幕座標:正上方是北,z > 0 才看得到 */
export function project(v: View, w: number, h: number): Proj {
  const sl = Math.sin(v.lng * R), cl = Math.cos(v.lng * R), sp = Math.sin(v.lat * R), cp = Math.cos(v.lat * R);
  return (lat, lng) => { const c = Math.cos(lat * R), x = c * Math.cos(lng * R), y = c * Math.sin(lng * R), z = Math.sin(lat * R), q = cl * x + sl * y; return { x: w / 2 + v.k * (cl * y - sl * x), y: h / 2 - v.k * (cp * z - sp * q), z: cp * q + sp * z }; };
}
/** 螢幕上的一點是地球的哪裡;點在地球外面回傳 null */
export function unproject(v: View, w: number, h: number, sx: number, sy: number): LL | null {
  const x = (sx - w / 2) / v.k, y = (h / 2 - sy) / v.k, q = x * x + y * y; if (q > 1) return null;
  const z = Math.sqrt(1 - q), sp = Math.sin(v.lat * R), cp = Math.cos(v.lat * R), up = cp * y + sp * z, f = cp * z - sp * y;
  return { lat: Math.asin(Math.max(-1, Math.min(1, up))) / R, lng: wrap(v.lng + Math.atan2(x, f) / R) };
}
export const wrap = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;

/** 一圈輪廓投影成螢幕上的點。被地平線遮住的部分沿著地球邊緣走,不會橫切過畫面 */
function outline(r: Ring, v: View, w: number, h: number): number[] | null {
  const sl = Math.sin(v.lng * R), cl = Math.cos(v.lng * R), sp = Math.sin(v.lat * R), cp = Math.cos(v.lat * R);
  const cz = cp * (cl * r.cx + sl * r.cy) + sp * r.cz, reach = Math.sqrt(Math.max(0, 1 - r.cos * r.cos)); // 整圈都在背面就跳過
  if (r.cos > 0 && cz < -reach) return null;
  if (r.cos > 0 && v.k > w) { const x = cl * r.cy - sl * r.cx, y = cp * r.cz - sp * (cl * r.cx + sl * r.cy), m = reach + Math.hypot(w, h) / 2 / v.k; if (Math.hypot(x, y) > m + 0.02) return null; } // 放大後畫面外的不畫
  const out: number[] = [], n = r.v.length / 3, mx = w / 2, my = h / 2; let seen = false, last = NaN;
  for (let i = 0; i < n; i++) {
    const a = r.v[i * 3], b = r.v[i * 3 + 1], c = r.v[i * 3 + 2], q = cl * a + sl * b, z = cp * q + sp * c; let x = cl * b - sl * a, y = cp * c - sp * q;
    if (z >= 0) { seen = true; last = NaN; out.push(mx + v.k * x, my - v.k * y); continue; }
    const l = Math.hypot(x, y) || 1; x /= l; y /= l; const t = Math.atan2(y, x);
    if (!Number.isNaN(last)) { let d = t - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; const s = Math.floor(Math.abs(d) / 0.12); for (let j = 1; j <= s; j++) { const u = last + (d * j) / (s + 1); out.push(mx + v.k * Math.cos(u), my - v.k * Math.sin(u)); } }
    last = t; out.push(mx + v.k * x, my - v.k * y);
  }
  return seen ? out : null;
}
const fix = (n: number) => Math.round(n * 2) / 2;
export function pathOf(rings: Ring[], v: View, w: number, h: number): string {
  let s = '';
  for (const r of rings) { const p = outline(r, v, w, h); if (!p) continue; let a = fix(p[0]), b = fix(p[1]); s += `M${a} ${b}`; for (let i = 2; i < p.length; i += 2) { const x = fix(p[i]), y = fix(p[i + 1]); if (x === a && y === b) continue; s += `L${x} ${y}`; a = x; b = y; } s += 'Z'; }
  return s;
}
/** 經緯線 */
export function gridPath(v: View, w: number, h: number): string {
  const p = project(v, w, h); let s = ''; const line = (f: (t: number) => [number, number], a: number, z: number) => { let on = false; for (let t = a; t <= z; t += 6) { const q = p(...f(t)); if (q.z < 0) { on = false; continue; } s += `${on ? 'L' : 'M'}${fix(q.x)} ${fix(q.y)}`; on = true; } };
  for (let l = -180; l < 180; l += 30) line((t) => [t, l], -84, 84); for (let a = -60; a <= 60; a += 30) line((t) => [a, t], -180, 180); return s;
}

const inside = (p: number[], x: number, y: number) => { let on = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) on = !on; return on; };
/** 這個座標屬於哪個國家或地區;海上回傳 null */
export function countryAt(lat: number, lng: number): Country | null {
  const c = Math.cos(lat * R), x = c * Math.cos(lng * R), y = c * Math.sin(lng * R), z = Math.sin(lat * R), v = { lat, lng, k: 1000 }; let best: Country | null = null, size = Infinity;
  for (const n of countries()) for (const r of n.high) {
    if (r.cx * x + r.cy * y + r.cz * z < r.cos - 1e-6) continue;
    const p = outline(r, v, 0, 0), a = 1 - r.cos; if (p && a < size && inside(p, 0, 0)) { best = n; size = a; } // 國中國(梵蒂岡、賴索托)取小的
  }
  return best;
}
export function nearestTown(p: LL, only?: string | null, reach = Infinity): { t: Town; d: number } | null {
  let best: Town | null = null, bd = reach;
  for (const t of towns()) { if (only && t.a !== only) continue; if (Math.abs(t.lat - p.lat) * 111 > bd) continue; const d = km(t, p); if (d < bd) { best = t; bd = d; } }
  return best && { t: best, d: bd };
}
export type Spot = LL & { name: string; country: string; a: string | null };
/** 圖釘下的地點叫什麼:附近有城市用城市名,沒有就用國名;遠離陸地回傳 null */
export function spotAt(p: LL): Spot | null {
  const c = countryAt(p.lat, p.lng), n = nearestTown(p, c?.a ?? null, c ? 90 : 60);
  if (n) return { lat: p.lat, lng: p.lng, name: n.t.name, country: nameOf(n.t.a), a: n.t.a };
  return c && c.a !== 'AQ' ? { lat: p.lat, lng: p.lng, name: c.name, country: c.name, a: c.a } : null;
}
/** 點選國家後圖釘要落在哪:離點選處不遠的大城市,小國直接用首都 */
export function mainTown(a: string, p: LL): LL & { name: string } {
  const own = towns().filter((t) => t.a === a); if (!own.length) { const r = countries().find((c) => c.a === a)?.high[0]; return r ? { lat: Math.asin(r.cz) / R, lng: Math.atan2(r.cy, r.cx) / R, name: nameOf(a) } : { ...p, name: '' }; }
  return own.map((t) => ({ t, s: km(t, p) * (1 + t.r * 0.35) + t.r * 110 })).sort((x, y) => x.s - y.s)[0].t;
}
/** 放大到整個國家(離城市最近的那塊陸地)剛好放進畫面 */
export function fitZoom(a: string, at: LL, w: number, h: number, base: number): number {
  const c = Math.cos(at.lat * R), x = c * Math.cos(at.lng * R), y = c * Math.sin(at.lng * R), z = Math.sin(at.lat * R), rs = countries().find((n) => n.a === a)?.high ?? [];
  const r = [...rs].sort((p, q) => q.cx * x + q.cy * y + q.cz * z - (p.cx * x + p.cy * y + p.cz * z))[0], near = rs[0] && rs[0].cx * x + rs[0].cy * y + rs[0].cz * z >= rs[0].cos - 0.002 ? rs[0] : r;
  const size = near ? Math.sin(Math.min(Math.acos(Math.max(-1, Math.min(1, near.cos))), Math.PI / 2)) : 0.05;
  return Math.max(base * 2.6, Math.min(base * 26, (Math.min(w, h) * 0.46) / Math.max(size, 0.002)));
}
/** 從 a 飛到 b 的中途畫面,走最短的大圓路徑 */
export function flyAt(a: View, b: View, t: number): View {
  const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, p = between(a, b, e), far = Math.min(1, km(a, b) / 9000), dip = Math.max(0, Math.log(Math.min(a.k, b.k) / 170)) * far * 0.7;
  return { ...p, k: Math.exp(Math.log(a.k) + (Math.log(b.k) - Math.log(a.k)) * e - dip * Math.sin(Math.PI * e)) };
}
export function between(a: LL, b: LL, t: number): LL {
  const v = (p: LL) => [Math.cos(p.lat * R) * Math.cos(p.lng * R), Math.cos(p.lat * R) * Math.sin(p.lng * R), Math.sin(p.lat * R)], p = v(a), q = v(b), d = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  if (d < 1e-6 || Math.PI - d < 1e-4) return { lat: a.lat + (b.lat - a.lat) * t, lng: wrap(a.lng + wrap(b.lng - a.lng) * t) };
  const m = Math.sin((1 - t) * d) / Math.sin(d), n = Math.sin(t * d) / Math.sin(d), x = p[0] * m + q[0] * n, y = p[1] * m + q[1] * n, z = p[2] * m + q[2] * n; return { lat: Math.atan2(z, Math.hypot(x, y)) / R, lng: Math.atan2(y, x) / R };
}
/** 兩點之間的航線(只畫看得到的部分) */
export function arcPath(a: LL, b: LL, v: View, w: number, h: number, from = 0, to = 1): string {
  const p = project(v, w, h); let s = '', on = false; for (let i = 0; i <= 48; i++) { const q = between(a, b, from + ((to - from) * i) / 48), m = p(q.lat, q.lng); if (m.z < 0) { on = false; continue; } s += `${on ? 'L' : 'M'}${fix(m.x)} ${fix(m.y)}`; on = true; } return s;
}
/** 拖動:手指移動多少,地球表面就跟著移動多少 */
export function dragBy(v: View, dx: number, dy: number): View { return { ...v, lat: Math.max(-85, Math.min(85, v.lat + dy / v.k / R)), lng: wrap(v.lng - dx / v.k / R / Math.max(0.2, Math.cos(v.lat * R))) }; }

const norm = (s: string) => s.normalize('NFKC').replace(/臺/g, '台').trim().toLowerCase();
/** 用名字找地點(目的地 → 座標、清單搜尋共用) */
export function findSpots(q: string, max = 8): Spot[] {
  const s = norm(q); if (!s) return []; const out: (Spot & { w: number })[] = [], add = (x: Spot, w: number) => { if (!out.some((y) => y.name === x.name && y.a === x.a)) out.push({ ...x, w }); };
  for (const c of countries()) if (norm(c.name).includes(s) || (c.name.length > 1 && s.includes(norm(c.name)))) { const t = mainTown(c.a, { lat: 0, lng: 0 }), top = towns().filter((x) => x.a === c.a).sort((x, y) => x.r - y.r)[0] ?? t; add({ name: c.name, country: c.name, a: c.a, lat: top.lat, lng: top.lng }, norm(c.name) === s ? 0.5 : 3); if (norm(c.name) === s) for (const x of towns().filter((y) => y.a === c.a).slice(0, 6)) add({ ...x, country: c.name }, 4 + x.r); }
  for (const c of CITIES) if ([c.name, ...c.aliases].some((x) => norm(x) === s || s.includes(norm(x)))) { const t = nearestTown(c, null, 60); add({ name: c.name, country: c.country, a: t?.t.a ?? null, lat: c.lat, lng: c.lng }, 0); }
  const known = centerOf(q.trim()); if (known && !out.length) { const t = nearestTown(known, null, 90); add({ name: q.trim(), country: t ? nameOf(t.t.a) : '', a: t?.t.a ?? null, ...known }, 0.2); }
  for (const t of towns()) { const n = norm(t.name); if (n === s) add({ ...t, country: nameOf(t.a) }, 1 + t.r / 100); else if (s.length > 1 && s.includes(n) && n.length > 1) add({ ...t, country: nameOf(t.a) }, 2 + t.r / 10 - n.length / 5); else if (n.includes(s)) add({ ...t, country: nameOf(t.a) }, 5 + t.r); }
  return out.sort((x, y) => x.w - y.w).slice(0, max).map(({ w: _w, ...x }) => x);
}
