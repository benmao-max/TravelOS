// 把航線查到的事講成人話:路上怎麼飛、哪裡不合理。畫布、草稿、表單、AI 都用這一份。
import { dayDiff, toHM, toMin } from '@core/dates.ts';
import { stopOn } from '@core/route.ts';
import { activeBookings, type Base, type Bundle, type LiveBooking } from '@core/types.ts';
import { direct, portOf, routeOf, serves, type Port, type Route } from './air.ts';
import { airportsIn } from './airports.ts';
import { nearestTown } from './globe.ts';
import { airName, sep, townIn, tx } from './i18n.ts';
import { span } from './span.ts';
import { km } from './timeline.ts';
import { baseOf, full, legMode, treksOf, zoneMin, type Trek } from './trek.ts';

/** 機場所在的城市名稱 */
export const cityOf = (p: Port) => { const t = nearestTown(p, p.country, 90) ?? nearestTown(p, null, 60); return t ? townIn(t.t.name, t.t.a) : airName(p.iata, p.iata); };
const via = (r: Route) => r.hops.slice(0, -1).map((h) => cityOf(h.to)).join(sep());
/** 直飛約 3 小時／沒有直飛,在香港轉機,全程約 16 小時 */
export const flyText = (r: Route) => (r.hops.length > 1 ? tx`沒有直飛，要在${via(r)}轉機，全程約 ${span(r.mins)}` : tx`有直飛，約 ${span(r.mins)}`);
/** 還可以在哪裡轉、要不要另外辦證件 */
export function flyNotes(r: Route, from: Base, to: Base): string[] {
  const out: string[] = [], lands = r.hops.slice(0, -1).map((h) => h.to.country), ends = [from.country, to.country];
  if (r.also.length) out.push(tx`也常在${r.also.map(cityOf).join(sep())}轉機。`);
  if (lands.includes('US') && !ends.includes('US')) out.push('在美國轉機也要先辦 ESTA 或簽證。'); else if (lands.includes('CA') && !ends.includes('CA')) out.push('在加拿大轉機也要先辦電子旅行證（eTA）或簽證。'); else if (lands.length) out.push('有些國家轉機也要簽證，訂票前先確認。');
  if (r.reach > 70) out.push(tx`要先到${cityOf(r.hops[0].from)}的機場（約 ${r.reach} 公里）。`); if (r.land > 70) out.push(tx`降落在${cityOf(r.hops.at(-1)!.to)}，離${townIn(to.name, to.country)}約 ${r.land} 公里。`);
  return out;
}
/** 表單上邊選邊看:每一段怎麼去 */
export function waysOf(l: Base[]): { key: string; title: string; text: string; bad: boolean }[] {
  return l.slice(1).flatMap((to, i) => { const from = l[i]; if ([from, to].some((x) => x.lat === null || x.lng === null) || from.name === to.name || legMode(from, to) !== 'plane') return []; const r = routeOf(from, to); return [{ key: `${i}`, title: `${townIn(from.name, from.country)} → ${townIn(to.name, to.country)}`, text: r ? flyText(r) : '查不到可以搭的航線，請確認地點，或改去附近的城市。', bad: !r }]; });
}
const clock = (x: Trek) => { const d = Math.floor(x.arr / 1440), t = toHM(((x.arr % 1440) + 1440) % 1440); return d < 0 ? tx`前一天 ${t}` : d > 0 ? tx`第 ${x.day + d} 天 ${t}` : t; };
const clip = (m: number) => ((m % 1440) + 1440) % 1440;

type End = { iata: string | null; lat: number; lng: number; name: string } | null;
function ends(x: LiveBooking): [End, End] { const [a, z] = airportsIn(x.title), f = (l: any, p: typeof a): End => (l && l.lat !== null && l.lng !== null ? { iata: l.iata, lat: l.lat, lng: l.lng, name: airName(l.iata, l.name) } : p ? { iata: p.iata, lat: p.lat, lng: p.lng, name: airName(p.iata, p.name) } : null); return [f(x.live?.from, a), f(x.live?.to, z)]; }
const min = (s: string) => dayDiff('2000-01-01', s.slice(0, 10)) * 1440 + toMin(s.slice(11, 16));
const place = (e: NonNullable<End>): Base => ({ name: e.name, lat: e.lat, lng: e.lng, country: portOf(e.iata)?.country ?? null });

/** 這一天的飛機有哪裡不合理 */
export function airIssues(b: Bundle, day: number, date: string): string[] {
  const out: string[] = [], l = treksOf(b);
  l.forEach((x, k) => {
    if (x.day !== day || x.mode !== 'plane') return; const from = townIn(x.from.name, x.from.country), to = townIn(x.to.name, x.to.country);
    if (!x.booked.length) {
      if (x.lost) out.push(tx`${from}到${to}查不到可以搭的航線，請確認怎麼去，或改去附近的城市。`);
      else if (x.route && x.route.hops.length > 1) out.push(tx`${from}到${to}${flyText(x.route)}，大約${clock(x)}到。`);
      if (x.given && x.go < 0) out.push(tx`${toHM(clip(x.dep))} 起飛太早，前一天就要住到機場附近。`);
    }
    const next = l[k + 1]; if (next && !x.lost && x.day * 1440 + x.arr + x.after > next.day * 1440 + next.go) out.push(tx`${to}要到${clock(x)}才抵達，那時已經該出發去${townIn(next.to.name, next.to.country)}了。請多留幾天，或換別的班次。`);
  });
  const fl = activeBookings(b.bookings).filter((x) => x.type === 'flight' && !x.off && x.start_local).sort((p, q) => p.start_local!.localeCompare(q.start_local!));
  fl.forEach((x, k) => {
    if (!date || x.start_local!.slice(0, 10) !== date) return; const [a, z] = ends(x), prev = fl[k - 1];
    if (x.end_local && a && z && a.iata !== z.iata) { // 填的時間飛不飛得到
      const real = min(x.end_local) - min(x.start_local!) - (zoneMin(place(z), x.end_local.slice(0, 10)) - zoneMin(place(a), date)), need = Math.round((km(a, z) / 950) * 60);
      if (real < need) out.push(real <= 0 ? tx`「${x.title}」填的抵達時間比起飛還早（算上時差），請檢查日期和時間。` : tx`「${x.title}」照填的時間只飛 ${span(real)}，這段至少要 ${span(need)}，請檢查日期和時間。`);
      else if (!x.live && a.iata && z.iata && direct(a.iata, z.iata) === 0 && direct(z.iata, a.iata) === 0) { const r = routeOf(place(a), place(z)); if (!r || r.hops.length > 1) out.push(tx`${a.name}到${z.name}查不到直飛，這張票可能要轉機，請看一下票上寫的。`); }
    }
    if (prev?.end_local && min(x.start_local!) - min(prev.end_local) < 1440) { // 接得上前一班嗎
      const gap = min(x.start_local!) - min(prev.end_local), on = ends(prev)[1], move = !!on && !!a && km(on, a) > 8 && km(on, a) < 200;
      if (gap < 0) out.push(tx`「${prev.title}」還沒到，「${x.title}」就起飛了，接不上。`);
      else if (move && gap < 240) out.push(tx`要從${on!.name}換到${a!.name}才能搭下一班，只有 ${span(gap)}，很可能趕不上。`);
      else if (gap < 60) out.push(tx`轉機只有 ${gap} 分鐘，很可能趕不上「${x.title}」。`);
      else if (gap < 90) out.push(tx`轉機只有 ${gap} 分鐘，有點趕，請確認是同一張票。`);
    }
  });
  for (const x of l) if (x.day === day && x.booked.length && x.mode === 'plane') { // 訂的票到不到得了
    const z = ends(x.booked.at(-1)!)[1], a = ends(x.booked[0])[0], from = townIn(x.from.name, x.from.country), to = townIn(x.to.name, x.to.country);
    if (z && !serves(z, x.to)) out.push(tx`機票只到${z.name}，還沒有到${to}的票。`); if (a && !serves(a, x.from)) out.push(tx`機票從${a.name}起飛，還沒有從${from}過去的票。`);
  }
  // 自己放的飛機積木
  for (const i of b.items) if (i.day_no === day && i.kind === 'transport' && i.data?.mode === 'plane' && !i.data.leg && !l.some((x) => x.day === day && x.mode === 'plane')) {
    const name = i.title.match(/^搭飛機到(.+)$/)?.[1] ?? null, to = name ? baseOf(name) : null, from = hereOn(b, day), r = to && to.lat !== null && from.lat !== null ? routeOf(from, to) : undefined; if (r === undefined || !to) continue;
    if (!r) out.push(tx`${townIn(from.name, from.country)}到${townIn(to.name, to.country)}查不到可以搭的航線，請確認怎麼去，或改去附近的城市。`);
    else if (r.hops.length > 1 || (i.duration_min ?? 0) < r.mins - 30) out.push(tx`${townIn(from.name, from.country)}到${townIn(to.name, to.country)}${flyText(r)}。`);
  }
  return out;
}
const hereOn = (b: Bundle, day: number): Base => { const s = [...treksOf(b)].filter((x) => x.day < day).at(-1)?.to; return s ?? full(stopOn(b.trip, day)); };
