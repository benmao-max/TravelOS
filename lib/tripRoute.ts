// 旅程總覽的路線:家 → 一段路 → 一座城市 → … → 家。只把現有資料排在一起,不另外存
import { dateOfDay } from '@core/dates.ts';
import { stopsOf, type StopDays } from '@core/route.ts';
import type { Bundle, Mode3 } from '@core/types.ts';
import { todosOf, type Todo } from './checklist.ts';
import { full, treksOf } from './trek.ts';

export type Node = { t: 'home'; key: string; name: string; country: string | null } | { t: 'leg'; key: string; day: number; mode: Mode3; from: string; to: string; todo: Todo | null }
  | { t: 'city'; key: string; name: string; country: string | null; day: number; last: number; from: string | null; to: string | null; nights: number; beds: Todo[]; places: string[]; tickets: Todo[] };
export function routeNodes(b: Bundle): Node[] {
  const todos = b.share?.orders === false ? [] : todosOf(b), legs = treksOf(b), stops = stopsOf(b.trip), out: Node[] = [], base = b.trip.origin ? full(b.trip.origin) : null;
  const leg = (x: (typeof legs)[number]): Node => ({ t: 'leg', key: x.key, day: x.day, mode: x.mode, from: x.from.name, to: x.to.name, todo: todos.find((y) => y.key === x.key) ?? null });
  if (base && legs.some((x) => x.kind === 'out')) out.push({ t: 'home', key: 'home', name: base.name, country: base.country }, leg(legs.find((x) => x.kind === 'out')!));
  stops.forEach((s: StopDays, k) => {
    const move = k ? legs.find((x) => x.kind === 'move' && x.day === s.from) : null; if (move) out.push(leg(move));
    const last = k === stops.length - 1, inDays = (d: number) => d >= s.from && (last || d < s.to), f = full(s);
    const list = b.items.filter((i) => inDays(i.day_no) && ['place', 'meal'].includes(i.kind) && !/^(早餐|午餐|晚餐|早午餐|下午茶|宵夜)$/.test(i.title)).sort((p, q) => p.day_no - q.day_no || p.sort_order - q.sort_order), ids = new Set(list.map((i) => i.id));
    out.push({ t: 'city', key: `c${k}`, name: s.name, country: f.country, day: s.from, last: s.to, from: dateOfDay(b.trip.depart_date, s.from), to: dateOfDay(b.trip.depart_date, s.to), nights: Math.max(0, s.to - s.from), places: list.filter((i) => i.kind === 'place').map((i) => i.title),
      beds: todos.filter((x) => x.kind === 'hotel' && inDays(Number(x.key.slice(3)))), tickets: todos.filter((x) => (x.kind === 'ticket' || x.kind === 'restaurant') && ids.has(x.key)) });
  });
  const back = legs.find((x) => x.kind === 'back'); if (base && back) out.push(leg(back), { t: 'home', key: 'end', name: base.name, country: base.country });
  return out;
}
