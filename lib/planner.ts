// 離線行程規劃：用內建景點排出順路的行程。沒有 AI 時的備援，結果固定可測試。
import { dateOfDay, toHM, toMin, tripDays } from '@core/dates.ts';
import { activeBookings, type Bundle, type Plan, type PlanItem } from '@core/types.ts';
import { findCity, latestEnd, NIGHT, openOn, placesOf, type Place } from '../data/places.ts';
import { handsOf } from '@core/memory.ts';
import { fillMoves, keepHands } from './memory.ts';
import { legsOf } from './legs.ts';
import { addTreks, cityOn, freeOn, treksOf } from './trek.ts';
import { km } from './timeline.ts';

const LIMIT = { relaxed: 2, normal: 3, packed: 4 } as const;

/** 某天可以排行程的時間窗（分鐘），以及已被訂單佔用的區間 */
export function dayWindow(b: Bundle, day: number, total: number) {
  const date = dateOfDay(b.trip.depart_date, day), { arrive, leave, out, back } = legsOf(b), legs = [...out, ...back];
  let from = day === 1 ? 13 * 60 : 9 * 60 + 30, to = day === total && total > 1 ? 14 * 60 : 21 * 60;
  if (total === 1) from = 9 * 60 + 30;
  const busy: [number, number][] = [];
  const free = freeOn(b, day); // 還沒訂票的路程:先照估的時間讓開
  if (free && !(day === 1 && arrive)) { if (free.from !== null) from = free.from >= 1440 ? 1440 : Math.max(free.from, 510); if (free.from !== null && day > 1) to = 21 * 60; }
  if (free?.to != null && !leave) to = Math.min(21 * 60, free.to);
  if (!date) return { from, to, busy };
  if (arrive) {
    const d = arrive.slice(0, 10), t = toMin(arrive.slice(11)) + (out.at(-1)!.type === 'flight' ? 90 : 30);
    if (date < d || (date === d && out.some((x) => x.end_local && x.end_local < x.start_local!))) return { from: 0, to: 0, busy }; // 還在路上;飛過換日線的那天留給搭機
    if (date === d) from = Math.max(day === 1 ? 0 : from, t, 8 * 60 + 30);
  }
  if (leave) {
    const d = leave.slice(0, 10);
    if (date > d) return { from: 0, to: 0, busy };           // 已經離開
    if (date === d) to = Math.min(21 * 60, toMin(leave.slice(11)) - (back[0].type === 'flight' ? 180 : 60));
  }
  for (const x of activeBookings(b.bookings)) {
    if (!x.start_local || x.off || legs.some((l) => l.id === x.id) || !['flight', 'restaurant', 'ticket', 'train'].includes(x.type)) continue;
    const sd = x.start_local.slice(0, 10), ed = x.end_local?.slice(0, 10) ?? sd;
    if (date < sd || date > ed) continue;
    const s = toMin(x.start_local.slice(11)), e = x.end_local ? toMin(x.end_local.slice(11)) : s + 90, pad = x.type === 'flight' ? 120 : 30;
    busy.push([(date === sd ? s : 0) - pad, (date === ed ? e : 1440) + (x.type === 'flight' ? 90 : 30)]);
  }
  return { from, to, busy };
}
/** 從 t 起找到第一個放得下 len 分鐘的時間；放不下回傳 null */
function fit(t: number, len: number, to: number, busy: [number, number][]): number | null {
  for (let guard = 0; guard < 50; guard++) {
    if (t + len > to) return null;
    const hit = busy.find(([a, z]) => t < z && t + len > a);
    if (!hit) return t;
    t = hit[1];
  }
  return null;
}
const round = (m: number) => Math.ceil(m / 15) * 15;

/** 補上「出發」與「交通」積木,讓離線草稿和 AI 草稿用同一種方式呈現 */
function withBlocks(b: Bundle, day: number, items: PlanItem[], from: number): PlanItem[] {
  if (!items.length) return items;
  const blank = { area: null, lat: null, lng: null, note: null, data: null }, first = toMin(items[0].start_time!), { arrive } = legsOf(b);
  const landed = arrive?.slice(0, 10) === dateOfDay(b.trip.depart_date, day), hotel = b.bookings.some((x) => x.type === 'hotel' && x.status !== 'cancelled');
  const out: PlanItem[] = [{ ...blank, title: landed ? '從機場或車站出發' : hotel && day > 1 ? '從飯店出發' : '出發', kind: 'start', start_time: toHM(Math.max(Math.min(from, first), first - 30)), duration_min: null }];
  return fillMoves([...out, ...items]);
}

export function planOffline(b: Bundle): Plan {
  const total = tripDays(b.trip) ?? 3, hands = handsOf(b, total), pins = [...hands.added, ...hands.moved], skip = new Set([...pins, ...hands.gone.filter((g) => g.k === 'place').map((g) => ({ title: g.n }))].map((x) => x.title)); // 親手改過的:移除的不再排,加的和移的先占好位置
  const gentle = b.trip.needs.some((n) => ['長輩', '行動不便', '親子'].includes(n));
  const perDay = gentle ? Math.min(LIMIT[b.trip.pace], 3) : LIMIT[b.trip.pace];
  const score = (p: Place) => p.tags.filter((t) => b.trip.styles.includes(t)).length * 2
    + (b.trip.needs.includes('親子') && p.tags.includes('親子樂園') ? 2 : 0) - (gentle && !p.easy ? 3 : 0);
  const pools = new Map<string, Place[]>(), poolOf = (name: string | undefined) => { if (!name) return []; let l = pools.get(name); if (!l) pools.set(name, l = placesOf(name).filter((p) => !skip.has(p.name) && !(b.trip.needs.includes('行動不便') && !p.easy))); return l; }, treks = treksOf(b);
  const days = [];

  for (let day = 1; day <= total; day++) {
    const city = findCity(cityOn(b, day)); let pool = poolOf(city?.name);
    const { from, to, busy } = dayWindow(b, day, total), date = dateOfDay(b.trip.depart_date, day);
    if (to - from < 45) { days.push({ day_no: day, note: treks.some((x) => x.day === day && x.kind !== 'back') ? null : day === 1 ? '前往目的地' : '返程', items: [] }); continue; }
    const held = pins.filter((i) => i.day_no === day && i.start_time), eaten = (a: number, z: number) => [...held.filter((i) => i.kind === 'meal').map((i) => toMin(i.start_time!)), ...hands.gone.filter((g) => g.k === 'meal' && g.d === day).map((g) => (g.n === '午餐' ? 720 : g.n === '晚餐' ? 1080 : -1))].some((m) => m >= a && m < z);
    for (const i of held) busy.push([toMin(i.start_time!) - 15, toMin(i.start_time!) + (i.duration_min ?? 60) + 15]);
    const items: PlanItem[] = [], want = Math.max(0, perDay - held.filter((i) => i.kind === 'place').length);
    let t = round(from), note: string | null = held.find((i) => i.kind === 'place' && i.area)?.area ? `${held.find((i) => i.kind === 'place' && i.area)!.area}一帶` : null, lunch = eaten(630, 900), dinner = eaten(1020, 1320);
    const meal = (kind: 'lunch' | 'dinner', area: string | null) => {
      const start = fit(round(t), kind === 'lunch' ? 60 : 75, 22 * 60, busy);
      if (start === null || start + 60 > to + 60) return;
      const len = kind === 'lunch' ? 60 : 75;
      items.push({ title: kind === 'lunch' ? '午餐' : '晚餐', kind: 'meal', area, start_time: toHM(start), duration_min: len, lat: null, lng: null,
        note: city ? `${city.name}可以試試：${city.food}` : null });
      t = start + len + 15;
    };
    if (t > 12 * 60 + 30) lunch = true;

    let seed: Place | null = null;
    const push = (p: Place): boolean => {
      const start = fit(round(t), p.min, Math.min(to, latestEnd(p)), busy);
      if (start === null || (date && !openOn(p, date))) return false;
      items.push({ title: p.name, kind: 'place', area: p.area, start_time: toHM(start), duration_min: p.min, lat: p.lat, lng: p.lng, note: p.blurb });
      pool = pool.filter((x) => x.id !== p.id); if (city) pools.set(city.name, pool);
      t = start + p.min + 30; // 留 30 分鐘移動
      return true;
    };
    for (let k = 0; k < want; k++) {
      if (!lunch && t >= 11 * 60 + 30) { meal('lunch', seed?.area ?? null); lunch = true; }
      if (!dinner && t >= 17 * 60 + 30 && to >= 19 * 60) { meal('dinner', seed?.area ?? null); dinner = true; }
      if (dinner) break; // 晚餐後只考慮夜間景點(在下面處理)
      const s: Place | null = seed;
      const cands: { p: Place; v: number }[] = [...pool]
        .filter((p) => !NIGHT.has(p.name))
        .map((p) => ({ p, v: score(p) - (s ? km(s, p) * 0.9 : 0) - (p.min > 300 && k > 0 ? 99 : 0) }))
        .sort((x, y) => y.v - x.v);
      const got: { p: Place } | undefined = cands.find(({ p }) => (!s || km(s, p) < 6) && push(p));
      if (!got) break;
      if (!s) { seed = got.p; note ??= `${got.p.area}一帶`; }
      if (got.p.min > 300) { lunch = true; items.at(-1)!.note += '；午餐可以在園區內吃'; break; }
    }
    if (!items.some((i) => i.kind === 'place') && !held.length) {
      const len = 120, start = fit(round(t), len, to, busy);
      if (start !== null) {
        items.push({ title: city ? '自由活動' : `${cityOn(b, day)}市區探索`, kind: 'free', area: null, start_time: toHM(start), duration_min: len, lat: null, lng: null,
          note: city ? '留白的時間，可以補逛或休息' : '這個城市還沒有內建景點，可以自己加入想去的地方' });
        t = start + len + 15;
      }
    }
    if (!lunch && t >= 11 * 60) meal('lunch', seed?.area ?? null);
    if (!dinner && to >= 19 * 60) { t = Math.max(t, 18 * 60); meal('dinner', seed?.area ?? null); dinner = true; }
    // 晚餐後還有時間,就近加一個夜間景點(輕鬆步調與帶長輩、小孩時不加)
    if (dinner && !gentle && b.trip.pace !== 'relaxed') {
      const s: Place | null = seed, night = pool.filter((p) => NIGHT.has(p.name) && s && km(s, p) < 8).sort((x, y) => km(s!, x) - km(s!, y))[0];
      if (night) { t = Math.max(t, 19 * 60); push(night); }
    }
    const sorted = items.sort((x, y) => toMin(x.start_time!) - toMin(y.start_time!));
    days.push({ day_no: day, note: note ?? (day === total && total > 1 ? '收尾與返程' : '自由安排'), items: withBlocks(b, day, sorted, from) });
  }
  return addTreks(b, keepHands({ days }, hands, total));
}
