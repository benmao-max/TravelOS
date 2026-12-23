// 產生「今日地圖」試用版用的街道資料:OpenStreetMap 的道路 → 接成連續的街 → 簡化 → 壓成文字。
// 來源:github.com/anvaka/index-large-cities 舊版本裡的 .pbf(2020 年的 OpenStreetMap,ODbL 授權,畫面上必須標示來源)。
// 用法:node scripts/streets.mjs <放 .pbf 的資料夾>   (檔名 tokyo.pbf、kyoto.pbf…)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), src = process.argv[2], TOL = 3.2; // 簡化容許誤差(公尺)
// 內建景點的範圍,外加約兩公里
const NAMES = { 東京: 'tokyo', 京都: 'kyoto', 大阪: 'osaka', 首爾: 'seoul', 曼谷: 'bangkok', 台南: 'tainan' }, box = {};
{ let city = null; for (const line of fs.readFileSync(path.join(root, 'data/places.ts'), 'utf8').split('\n')) { const c = line.match(/^\s*(?:name: )?'?([\u4e00-\u9fff]{2})'?: ?[\[{]|name: '([\u4e00-\u9fff]{2})'/); if (c) city = NAMES[c[1] ?? c[2]] ?? city; const m = line.match(/^\s+\['[^']+', '[^']+', ([\d.]+), ([\d.]+),/); if (m && city) { const b = (box[city] ??= [90, 180, -90, -180]), la = +m[1], lo = +m[2]; b[0] = Math.min(b[0], la); b[1] = Math.min(b[1], lo); b[2] = Math.max(b[2], la); b[3] = Math.max(b[3], lo); } } }
const varint = (b, p) => { let r = 0, m = 1, x; do { x = b[p.i++]; r += (x & 127) * m; m *= 128; } while (x & 128); return r; };
function load(file, [s, w, n, e]) {
  const b = fs.readFileSync(file), p = { i: 0 }, N = new Map(), W = []; let date = '';
  while (p.i < b.length) {
    const t = varint(b, p); if ((t & 7) === 0) { varint(b, p); continue; } const len = varint(b, p), end = p.i + len, k = t >> 3; if (k === 3) date = b.toString('utf8', p.i, end);
    if (k === 5) { let id = 0, la = 0, lo = 0; while (p.i < end) { const q = varint(b, p); if (q === 8) id = varint(b, p); else { const v = b.readFloatLE(p.i); p.i += 4; if (q === 21) la = v; else lo = v; } } if (la > s && la < n && lo > w && lo < e) N.set(id, [la, lo]); }
    else if (k === 6) { while (p.i < end) { varint(b, p); const z = varint(b, p), stop = p.i + z, a = []; while (p.i < stop) a.push(varint(b, p)); W.push(a); } }
    p.i = end;
  }
  return { N, W, date };
}
function strokes(N, W, k) { // 每個路口把最直的兩段接起來,接出來越長的多半是越重要的路
  const xy = (id) => { const q = N.get(id); return [q[1] * 111320 * k, q[0] * 110540]; }, E = [], at = new Map(), seen = new Set();
  for (const w of W) for (let i = 1; i < w.length; i++) { const a = w[i - 1], b = w[i]; if (a === b || !N.has(a) || !N.has(b)) continue; const key = a < b ? `${a}_${b}` : `${b}_${a}`; if (seen.has(key)) continue; seen.add(key); const id = E.push([a, b, null, null]) - 1; for (const n of [a, b]) { const l = at.get(n); if (l) l.push(id); else at.set(n, [id]); } }
  for (const [n, l] of at) { const o = xy(n), dir = l.map((id) => { const t = xy(E[id][0] === n ? E[id][1] : E[id][0]); return Math.atan2(t[1] - o[1], t[0] - o[0]); }), pairs = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { let d = Math.abs(dir[i] - dir[j]); if (d > Math.PI) d = 2 * Math.PI - d; pairs.push([Math.PI - d, i, j]); } pairs.sort((a, b) => a[0] - b[0]); const used = new Set(); for (const [d, i, j] of pairs) { if (d > (l.length === 2 ? 1.4 : 0.6) || used.has(i) || used.has(j)) continue; used.add(i); used.add(j); const link = (x, y) => { E[x][E[x][0] === n ? 2 : 3] = y; }; link(l[i], l[j]); link(l[j], l[i]); } }
  const done = new Uint8Array(E.length), out = [];
  for (let s = 0; s < E.length; s++) { if (done[s]) continue; const walk = (start, end) => { const ids = []; let e = start, from = end; for (;;) { const to = E[e][0] === from ? E[e][1] : E[e][0]; ids.push(to); const nx = E[e][E[e][0] === to ? 2 : 3]; if (nx === null || done[nx]) return ids; done[nx] = 1; e = nx; from = to; } }; done[s] = 1; const [a, b] = E[s], ahead = walk(s, a), back = walk(s, b); out.push([...back.reverse(), ...ahead].map(xy)); }
  return out;
}
function thin(p, tol) { const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(), [x, y] = p[a], dx = p[b][0] - x, dy = p[b][1] - y, L = dx * dx + dy * dy; let m = 0, at = -1; for (let i = a + 1; i < b; i++) { const t = L ? Math.max(0, Math.min(1, ((p[i][0] - x) * dx + (p[i][1] - y) * dy) / L)) : 0, d = Math.hypot(p[i][0] - x - t * dx, p[i][1] - y - t * dy); if (d > m) { m = d; at = i; } } if (m > tol) { keep[at] = 1; st.push([a, at], [at, b]); } } return p.filter((_x, i) => keep[i]); }
fs.mkdirSync(path.join(root, 'public/maps'), { recursive: true });
for (const [c, b0] of Object.entries(box)) {
  const b = [b0[0] - 0.045, b0[1] - 0.055, b0[2] + 0.045, b0[3] + 0.055], k = Math.cos(((b[0] + b[2]) / 2) * Math.PI / 180), { N, W, date } = load(path.join(src, `${c}.pbf`), b), ox = b[1] * 111320 * k, oy = b[0] * 110540, tiers = [[], [], []], m = [0.027 * 110540, 0.033 * 111320 * k], far = [(b[3] - b[1]) * 111320 * k, (b[2] - b[0]) * 110540]; let pts = 0; // 小巷只留在景點周圍兩公里內,外圈只畫主要道路
  for (const s of strokes(N, W, k)) { let len = 0; for (let i = 1; i < s.length; i++) len += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); if (len < 30) continue; const mx = s.reduce((q, z) => q + z[0], 0) / s.length - ox, my = s.reduce((q, z) => q + z[1], 0) / s.length - oy; if (len <= 700 && (mx < m[1] || my < m[0] || mx > far[0] - m[1] || my > far[1] - m[0])) continue; const q = thin(s, TOL).map(([x, y]) => [Math.round((x - ox) / 2), Math.round((y - oy) / 2)]); pts += q.length; tiers[len > 2200 ? 0 : len > 700 ? 1 : 2].push(q); } // 座標單位 2 公尺
  const out = []; const raw = (u) => { while (u > 127) { out.push((u & 127) | 128); u = Math.floor(u / 128); } out.push(u); }, put = (v) => raw(v < 0 ? -v * 2 - 1 : v * 2);
  for (const t of tiers) { t.sort((p, q) => p[0][0] - q[0][0]); raw(t.length); let px = 0, py = 0; for (const l of t) { raw(l.length); for (const [x, y] of l) { put(x - px); put(y - py); px = x; py = y; } } }
  const text = Buffer.from(out).toString('base64'); fs.writeFileSync(path.join(root, `public/maps/${c}.js`), `(window.__streets=window.__streets||{}).${c}=${JSON.stringify({ s: +b[0].toFixed(5), w: +b[1].toFixed(5), k: +k.toFixed(6), date: date.slice(0, 7), d: text })};\n`);
  console.log(c, tiers.map((t) => t.length).join('/'), pts, '點', (text.length / 1024).toFixed(0), 'KB');
}
