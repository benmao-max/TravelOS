// 把航線資料壓成 data/routes.json。用法:node scripts/routes.mjs <airline_routes.json> <年-月>
// 來源:https://github.com/Jonty/airline-route-data(作者沒有標示授權。上架前要先取得同意,或換成有授權的資料再重跑一次,格式不變)
import { readFileSync, writeFileSync } from 'node:fs';
const [, , from, month] = process.argv, d = JSON.parse(readFileSync(from, 'utf8')), used = new Set(Object.keys(d).filter((k) => d[k].routes.length));
for (const k of [...used]) for (const r of d[k].routes) if (d[r.iata]) used.add(r.iata);
const ok = (x) => Number.isFinite(Number(x.latitude)) && Number.isFinite(Number(x.longitude)) && /^[A-Z]{2}$/.test(x.country_code ?? ''), list = [...used].filter((k) => ok(d[k])).sort((a, b) => d[b].routes.length - d[a].routes.length), at = new Map(list.map((k, i) => [k, i]));
const zones = [...new Set(list.map((k) => d[k].timezone ?? ''))], sign = (m) => String.fromCharCode(35 + Math.min(85, Math.max(0, Math.round(m / 15)))); // 一個字元代表幾個 15 分鐘;! 代表這個方向沒有
const pair = new Map(); for (const k of list) for (const r of d[k].routes) { const j = at.get(r.iata), i = at.get(k); if (j === undefined || i === j || !(r.min > 0)) continue; const id = i < j ? `${i},${j}` : `${j},${i}`, p = pair.get(id) ?? ['!', '!']; p[i < j ? 0 : 1] = sign(r.min); pair.set(id, p); }
const rows = list.map(() => []); for (const [id, p] of pair) { const [i, j] = id.split(',').map(Number); rows[i].push([j, p.join('')]); }
const r = rows.map((l) => { let last = 0; return l.sort((a, b) => a[0] - b[0]).map(([j, p]) => { const n = (j - last).toString(36).toUpperCase(); last = j; return p + n; }).join(' '); });
while (r.length && !r.at(-1)) r.pop();
writeFileSync('data/routes.json', JSON.stringify({ month, zones: zones.join(';'), air: list.map((k) => [k, Math.round(d[k].latitude * 100), Math.round(d[k].longitude * 100), d[k].country_code, zones.indexOf(d[k].timezone ?? '')].join(',')).join(';'), way: r.join('|') }));
console.log(list.length, pair.size);
