// 網頁試用版的街道:資料放在 public/maps/,用到哪個城市才載入
import { CITIES } from '@/data/places.ts';
import { km } from '../timeline.ts';

export type Streets = { date: string; tiers: { box: Float32Array; at: Uint32Array; xy: Float32Array }[]; k: number; lat0: number; lng0: number };
const FILE: Record<string, string> = { 東京: 'tokyo', 京都: 'kyoto', 大阪: 'osaka', 首爾: 'seoul', 曼谷: 'bangkok', 台南: 'tainan' }, ready = new Map<string, Promise<Streets | null>>();
type Raw = { s: number; w: number; k: number; date: string; d: string };
/** 座標以公尺為單位:x 往東、y 往北,原點是資料的西南角 */
function unpack(r: Raw): Streets {
  const b = Uint8Array.from(atob(r.d), (x) => x.charCodeAt(0)); let i = 0; const num = () => { let v = 0, m = 1, x; do { x = b[i++]; v += (x & 127) * m; m *= 128; } while (x & 128); return v; }, sig = () => { const v = num(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  const tiers = [0, 1, 2].map(() => { const n = num(), at = new Uint32Array(n + 1), box = new Float32Array(n * 4), xy: number[] = []; let x = 0, y = 0; for (let l = 0; l < n; l++) { const m = num(); let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (let p = 0; p < m; p++) { x += sig(); y += sig(); const X = x * 2, Y = y * 2; xy.push(X, Y); if (X < a) a = X; if (X > d) d = X; if (Y < c) c = Y; if (Y > e) e = Y; } at[l + 1] = xy.length; box.set([a, c, d, e], l * 4); } return { box, at, xy: Float32Array.from(xy) }; });
  return { date: r.date, tiers, k: r.k, lat0: r.s, lng0: r.w };
}
export function streetsOf(city: string): Promise<Streets | null> {
  const f = FILE[city]; if (!f) return Promise.resolve(null); const old = ready.get(f); if (old) return old;
  const p = new Promise<Streets | null>((done) => {
    const w = window as unknown as { __streets?: Record<string, Raw> }, app = Array.from(document.scripts).find((s) => /app\.js(\?|$)/.test(s.src))?.src, el = document.createElement('script');
    el.src = new URL(`maps/${f}.js`, app ?? location.origin + '/').href; el.onload = () => { try { done(unpack(w.__streets![f])); } catch { done(null); } }; el.onerror = () => { ready.delete(f); done(null); }; document.head.append(el);
  });
  ready.set(f, p); return p;
}

export const LAND = '#E3E6E3';
/** x、y:資料西南角在畫面上的位置;sx:每公尺幾個像素(東西向);m:每個像素幾公尺。越重要的路越粗,拉遠時省略小巷 */
export function drawStreets(g: CanvasRenderingContext2D, map: Streets, v: { x: number; y: number; sx: number; m: number; w: number; h: number }) {
  const { x: ox, y: oy, sx: s, m, w, h } = v, t = 1 / m, look = [[Math.max(2.4, 15 / m), '#FFFFFF'], [Math.max(1.5, 9 / m), '#FFFFFF'], [Math.max(0.55, 5 / m), m > 9 ? '#F1F3F1' : '#FBFCFB']] as const; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const lv of [2, 1, 0] as const) {
    if (lv === 2 && m > 26) continue; const { box: b, at, xy } = map.tiers[lv], path = new Path2D(), n = at.length - 1;
    for (let i = 0; i < n; i++) { if (ox + b[i * 4 + 2] * s < -20 || ox + b[i * 4] * s > w + 20 || oy - b[i * 4 + 3] * t > h + 20 || oy - b[i * 4 + 1] * t < -20) continue; for (let p = at[i]; p < at[i + 1]; p += 2) { const x = ox + xy[p] * s, y = oy - xy[p + 1] * t; if (p === at[i]) path.moveTo(x, y); else path.lineTo(x, y); } }
    if (lv < 2 && m < 12) { g.strokeStyle = '#C9CFCA'; g.lineWidth = look[lv][0] + 1.6; g.stroke(path); } g.strokeStyle = look[lv][1]; g.lineWidth = look[lv][0]; g.stroke(path);
  }
}
/** 沒有街道資料的地方:畫格線當底 */
export function drawGrid(g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number) { const step = 80; g.strokeStyle = '#D3D8D3'; g.lineWidth = 1; g.beginPath(); for (let x = ((x0 % step) + step) % step; x < w; x += step) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = ((y0 % step) + step) % step; y < h; y += step) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); }
/** 這個位置在哪個有街道資料的城市(中心 16 公里內) */
export const cityNear = (p: { lat: number; lng: number }) => CITIES.find((c) => FILE[c.name] && km(c, p) < 16)?.name ?? null;
