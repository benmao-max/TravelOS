// 放大後用的精細海岸線與國界(OpenStreetMap,ODbL)。分三級、切成小格,看到哪裡才載入哪裡;還沒載入時由 globe.ts 的簡化輪廓先頂著。
import type { View } from './globe.ts';
import { loadPack } from './shapePacks.ts';
const R = Math.PI / 180;
/** 每一級:一格幾度、一個檔案幾度、座標的最小單位、放大幾倍開始用 */
const LEVELS = [null, { t: 15, p: 60, q: 0.002, from: 0 }, { t: 5, p: 30, q: 0.0005, from: 11 }, { t: 2.5, p: 30, q: 0.0002, from: 42 }] as const;
export const levelOf = (zoom: number): 1 | 2 | 3 => (zoom >= LEVELS[3].from ? 3 : zoom >= LEVELS[2].from ? 2 : 1);

/** 一圈輪廓。v 是單位球上的點;cut[i] 是 1 表示從這點到下一點是切格子切出來的,不是真的海岸線 */
type Shape = { v: Float64Array; cut: Uint8Array };
type Tile = { x: number; y: number; z: number; r: number; l: { a: string; s: Shape[]; /** 和隔壁格相接的地方,補一條細線才不會有縫 */ seam: Float64Array[] }[] };
let ver = 0;
/** 每載入一塊就加一,畫面用來判斷要不要重畫 */
export const shapesVer = () => ver;
const packs = new Map<string, 'wait' | 'ok' | 'none'>(), tiles = new Map<string, Tile | null>(), raw = () => (globalThis as { __shapes?: Record<string, Record<string, string>> }).__shapes ?? {};

export function decodeTile(s: string, x: number, y: number, t: number, q: number): Tile {
  const l: Tile['l'] = [], x0 = x * t, x1 = x0 + t, y0 = y * t, y1 = y0 + t, eps = q / 2;
  for (const part of s.split('#').slice(1)) {
    const [a, ...rings] = part.split(' '), out: Shape[] = [], ends: number[][] = [[], [], [], []];
    for (const r of rings) {
      const p: number[] = []; let i = 0, cx = Math.round(x0 / q), cy = Math.round(y0 / q); const num = () => { let n = 0, sh = 0, b; do { b = r.charCodeAt(i++) - 63; n |= (b & 31) << sh; sh += 5; } while (b >= 32); return n & 1 ? ~(n >> 1) : n >> 1; };
      while (i < r.length) { cx += num(); cy += num(); p.push(cx * q, cy * q); }
      const v: number[] = [], cut: number[] = [], n = p.length; const put = (lng: number, lat: number, c: number) => { const k = Math.cos(lat * R); v.push(k * Math.cos(lng * R), k * Math.sin(lng * R), Math.sin(lat * R)); cut.push(c); };
      for (let j = 0; j < n; j += 2) {
        const ax = p[j], ay = p[j + 1], bx = p[(j + 2) % n], by = p[(j + 3) % n], same = (m: number, z: number, e: number) => Math.abs(m - e) < eps && Math.abs(z - e) < eps, e = same(ax, bx, x0) ? 0 : same(ax, bx, x1) ? 1 : same(ay, by, y0) ? 2 : same(ay, by, y1) ? 3 : -1, c = e < 0 ? 0 : 1; if (e >= 0) ends[e].push(e < 2 ? ay : ax, e < 2 ? by : bx);
        put(ax, ay, c); const k = Math.floor(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / 0.25); for (let m = 1; m <= k; m++) put(ax + ((bx - ax) * m) / (k + 1), ay + ((by - ay) * m) / (k + 1), c); // 長的直線沿著經緯度彎,格子之間才接得起來
      }
      out.push({ v: Float64Array.from(v), cut: Uint8Array.from(cut) });
    }
    // 切出來的邊有時會一來一回疊在一起(那裡其實是海),端點排序後兩兩一組,留下的才是真的陸地
    const seam: Float64Array[] = []; ends.forEach((m, e) => { m.sort((p, r) => p - r); for (let i = 0; i + 1 < m.length; i += 2) { const A = m[i], B = m[i + 1]; if (B - A < eps) continue; const k = Math.ceil((B - A) / 0.25), v = new Float64Array((k + 1) * 3); for (let j = 0; j <= k; j++) { const u = A + ((B - A) * j) / k, lat = e < 2 ? u : e === 2 ? y0 : y1, lng = e === 0 ? x0 : e === 1 ? x1 : u, z = Math.cos(lat * R); v[j * 3] = z * Math.cos(lng * R); v[j * 3 + 1] = z * Math.sin(lng * R); v[j * 3 + 2] = Math.sin(lat * R); } seam.push(v); } });
    l.push({ a, s: out, seam });
  }
  const la = (y0 + y1) / 2 * R, ln = (x0 + x1) / 2 * R; return { x: Math.cos(la) * Math.cos(ln), y: Math.cos(la) * Math.sin(ln), z: Math.sin(la), r: Math.hypot(t, t) / 2 * R, l };
}
/** 畫面裡看得到的格子;有任何一塊還在載入就回傳 null。載入完成會叫 done */
export function tilesIn(v: View, w: number, h: number, level: 1 | 2 | 3, done?: () => void): Tile[] | null {
  const { t, p, q } = LEVELS[level], n = Math.round(p / t), far = Math.hypot(w, h) / 2 / v.k, reach = (far >= 1 ? 90 : Math.asin(far) / R) + 0.01, sl = Math.sin(v.lng * R), cl = Math.cos(v.lng * R), sp = Math.sin(v.lat * R), cp = Math.cos(v.lat * R), out: Tile[] = []; let wait = false;
  const c = Math.cos(Math.min(89.9, Math.abs(v.lat) + reach) * R), wide = Math.abs(v.lat) + reach >= 89 ? 180 : Math.min(180, Math.asin(Math.min(1, Math.sin(Math.min(90, reach) * R) / Math.cos(v.lat * R))) / R || 180), side = c <= 0 ? 180 : reach >= 89 ? 180 : wide;
  const a = Math.floor((v.lng - side) / t), b = Math.floor((v.lng + side) / t), s = Math.max(-Math.round(90 / t), Math.floor((v.lat - reach) / t)), e = Math.min(Math.round(90 / t) - 1, Math.floor((v.lat + reach) / t)), all = Math.round(360 / t), seen = new Set<number>();
  for (let i = a; i <= b; i++) { const x = ((((i + all / 2) % all) + all) % all) - all / 2; if (seen.has(x)) continue; seen.add(x); for (let y = s; y <= e; y++) {
    const pk = `${level}_${Math.floor(x / n) + 20}_${Math.floor(y / n) + 20}`, st = packs.get(pk);
    if (!st) { packs.set(pk, 'wait'); loadPack(pk).then((ok) => { packs.set(pk, ok ? 'ok' : 'none'); ver++; done?.(); }, () => { setTimeout(() => packs.delete(pk), 8000); }); wait = true; continue; }
    if (st === 'wait') { wait = true; continue; } if (st === 'none') continue;
    const k = `${level}/${x},${y}`; let g = tiles.get(k); if (g === undefined) { const d = raw()[pk]?.[`${x},${y}`]; g = d ? decodeTile(d, x, y, t, q) : null; if (tiles.size > 260) { let m = 0; for (const o of tiles.keys()) { if (m++ > 90) break; tiles.delete(o); } } } else tiles.delete(k); tiles.set(k, g); if (!g) continue; // 用過的排到後面,太多就丟掉最久沒用的
    const qz = cl * g.x + sl * g.y, z = cp * qz + sp * g.z, gx = cl * g.y - sl * g.x, gy = cp * g.z - sp * qz; if (z < -Math.sin(g.r)) continue; if (z > 0.3 && Math.hypot(gx, gy) > far + g.r) continue; out.push(g);
  } }
  return wait ? null : out;
}
/** 這個大小該用哪一級;還沒載入完就先用已經有的下一級 */
export function detail(v: View, w: number, h: number, zoom: number, done?: () => void): { l: Tile[]; level: number } | null { for (let k: number = levelOf(zoom); ; k--) { const l = tilesIn(v, w, h, k as 1 | 2 | 3, done); if (l) return { l, level: k }; if (k === 1) return null; } }
const NEAR = 0.9; // 比這更近的點看不出差別,不用畫
const fix = (n: number) => Math.round(n * 5) / 5;
/** 每個國家的填色,和一條所有海岸線、國界的線 */
export function drawTiles(l: Tile[], v: View, w: number, h: number): { land: Map<string, string>; seam: Map<string, string>; line: string } {
  const sl = Math.sin(v.lng * R), cl = Math.cos(v.lng * R), sp = Math.sin(v.lat * R), cp = Math.cos(v.lat * R), mx = w / 2, my = h / 2, K = v.k, land = new Map<string, string>(), seam = new Map<string, string>(), line: string[] = [];
  for (const g of l) for (const { a, s, seam: m } of g.l) { let d = land.get(a) ?? ''; for (const r of s) {
    const n = r.cut.length, px = new Array<number>(n), py = new Array<number>(n), up = new Uint8Array(n); let on = false, all = true, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) { const X = r.v[i * 3], Y = r.v[i * 3 + 1], Z = r.v[i * 3 + 2], q = cl * X + sl * Y; let x = cl * Y - sl * X, y = cp * Z - sp * q; if (cp * q + sp * Z >= 0) { up[i] = 1; on = true; } else { all = false; const m = Math.hypot(x, y) || 1; x /= m; y /= m; } const ex = (px[i] = fix(mx + K * x)), ey = (py[i] = fix(my - K * y)); if (ex < x0) x0 = ex; if (ex > x1) x1 = ex; if (ey < y0) y0 = ey; if (ey > y1) y1 = ey; }
    if (!on || x1 < -4 || x0 > w + 4 || y1 < -4 || y0 > h + 4) continue;
    let f = `M${px[0]} ${py[0]}`, bx = px[0], by = py[0]; for (let i = 1; i < n; i++) if (Math.abs(px[i] - bx) + Math.abs(py[i] - by) >= NEAR || r.cut[i] !== r.cut[i - 1]) f += `L${(bx = px[i])} ${(by = py[i])}`; d += `${f}Z`;
    let pen = false, lx = NaN, ly = NaN; for (let i = 0; i < n; i++) { const j = i + 1 === n ? 0 : i + 1; if (r.cut[i] || (!all && !(up[i] && up[j])) || (Math.max(px[i], px[j]) < -4 || Math.min(px[i], px[j]) > w + 4 || Math.max(py[i], py[j]) < -4 || Math.min(py[i], py[j]) > h + 4)) { pen = false; continue; } if (!pen) { line.push(`M${px[i]} ${py[i]}`); pen = true; lx = px[i]; ly = py[i]; } if (Math.abs(px[j] - lx) + Math.abs(py[j] - ly) >= NEAR || r.cut[j] || j === 0) line.push(`L${(lx = px[j])} ${(ly = py[j])}`); }
  } if (d) land.set(a, d);
    let e = seam.get(a) ?? ''; for (const v3 of m) { let pen = false; for (let i = 0; i < v3.length; i += 3) { const q = cl * v3[i] + sl * v3[i + 1]; if (cp * q + sp * v3[i + 2] < 0) { pen = false; continue; } e += `${pen ? 'L' : 'M'}${fix(mx + K * (cl * v3[i + 1] - sl * v3[i]))} ${fix(my - K * (cp * v3[i + 2] - sp * q))}`; pen = true; } } if (e) seam.set(a, e); }
  return { land, seam, line: line.join('') };
}
/** 精細資料裡沒有單獨列出的地區,算在哪裡 */
export const HOLD: Record<string, string> = { CYN: 'CY', SOL: 'SO', KAS: 'IN' };
