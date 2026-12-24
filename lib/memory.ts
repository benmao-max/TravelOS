// AI 沒照記得的調整做時,由這裡補正:移除過的拿掉、親手加的和改過時間的放回原位。
import { toHM, toMin } from '@core/dates.ts';
import { alike, handsOf, memoOf, rebase, spotOf, type Hands, type Memo } from '@core/memory.ts';
import type { Bundle, Item, Plan, PlanItem } from '@core/types.ts';
import { sortByTime } from '@core/validate.ts';
import { MODE, roughMin, suggestMode } from './flow.ts';

/** 順手補的交通,可以隨便拿掉重補。自己放的飛機不算 */
const ride = (i: { kind: string; data?: { mode?: string } | null }) => i.kind === 'transport' && i.data?.mode !== 'plane';
const blank = { area: null, lat: null, lng: null, note: null };
/** 兩個有座標的地點之間還沒有交通積木就補一塊 */
export function fillMoves(items: PlanItem[]): PlanItem[] {
  const out: PlanItem[] = []; let prev: PlanItem | null = null;
  for (const it of items) {
    if (it.lat !== null && it.kind !== 'transport' && it.start_time && prev && prev.lat !== null && !out.slice(out.lastIndexOf(prev) + 1).some((x) => x.kind === 'transport')) {
      const mode = suggestMode(prev, it), need = roughMin(prev, it, mode)!, last = out.filter((x) => x.start_time).at(-1)!, end = toMin(last.start_time!) + (last.duration_min ?? 0), room = toMin(it.start_time) - end;
      if (room >= 5) out.push({ ...blank, title: `${MODE[mode].verb}${it.title}`, kind: 'transport', start_time: toHM(end), duration_min: Math.min(need, room), data: { mode } });
    }
    out.push(it); if (it.lat !== null && it.kind !== 'transport') prev = it;
  }
  return out;
}
const asPlan = (i: Item): PlanItem => { const { want, auto: _a, ...keep } = i.data ?? {}; return { title: i.title, kind: i.kind, area: i.area, start_time: want ?? i.start_time, duration_min: i.duration_min, lat: i.lat, lng: i.lng, note: i.note, data: Object.keys(keep).length ? keep : null }; };
const span = (i: PlanItem): [number, number] | null => (i.start_time ? [toMin(i.start_time), toMin(i.start_time) + (i.duration_min ?? 60)] : null);

/** free:這次明講要改的積木,不管它。loose:這次提到那一天,AI 移動了就照 AI,整塊不見才補回;其他一律放回使用者改的位置 */
export function keepHands(plan: Plan, h: Hands, days: number, o: { loose?: (day: number) => boolean; free?: (title: string) => boolean } = {}): Plan {
  const free = o.free ?? (() => false), pins = [...h.added, ...h.moved].filter((i) => i.day_no <= days && !free(i.title)), gone = h.gone.filter((g) => !free(g.n)); if (!pins.length && !gone.length) return plan;
  const list = Array.from({ length: Math.max(days, ...plan.days.map((d) => d.day_no)) }, (_, k) => plan.days.find((d) => d.day_no === k + 1) ?? { day_no: k + 1, note: null, items: [] }).map((d) => ({ ...d, items: [...d.items], hit: false }));
  const drop = (d: (typeof list)[number], f: (i: PlanItem) => boolean) => { const l = d.items.filter((i) => !f(i)); if (l.length !== d.items.length) { d.items = l; d.hit = true; } };
  for (const d of list) drop(d, (i) => !ride(i) && i.kind !== 'start' && gone.some((g) => alike(g, { n: i.title, d: d.day_no, k: g.k })));
  const has = (p: Item) => list.some((d) => d.items.some((i) => !ride(i) && alike(spotOf(p), { n: i.title, d: d.day_no, k: p.kind }))), put = pins.filter((p) => !o.loose?.(p.day_no) || !has(p)), fixed = new Set<PlanItem>();
  for (const p of put) for (const d of list) drop(d, (i) => !ride(i) && i.kind !== 'start' && alike(spotOf(p), { n: i.title, d: d.day_no, k: p.kind }));
  for (const p of put) {
    const d = list[p.day_no - 1], x = asPlan(p), a = span(x), solid = !['memo'].includes(x.kind); d.hit = true; fixed.add(x);
    d.items.push(x); if (!a || !solid) continue;
    // 和使用者的積木撞到時間的:往後挪兩小時內找得到空檔就挪,找不到才拿掉
    const busy = (i: PlanItem) => i.kind !== 'start' && !ride(i) && i.kind !== 'memo', hit = (i: PlanItem, z: [number, number]) => { const y = span(i); return !!y && y[0] < z[1] && y[1] > z[0]; };
    for (const i of d.items.filter((y) => busy(y) && !fixed.has(y) && hit(y, a)).sort((p, q) => span(p)![0] - span(q)![0])) {
      const [from, to] = span(i)!, others = d.items.filter((y) => y !== i && busy(y)); let t = from;
      for (let n = 0; n < 20; n++) { const wall = others.find((y) => hit(y, [t, t + to - from])); if (!wall) break; t = Math.ceil(span(wall)![1] / 5) * 5; }
      d.items = t - from <= 120 && t + to - from <= 23 * 60 ? d.items.map((y) => (y === i ? { ...i, start_time: toHM(t) } : y)) : d.items.filter((y) => y !== i);
    }
  }
  return { ...plan, days: list.map(({ hit, ...d }) => (hit ? { ...d, items: tidy(d.items) } : d)).filter((d) => d.items.length || plan.days.some((x) => x.day_no === d.day_no)) };
}
/** 有增減的那天:指向別處或擋到別人的交通拿掉,出發提早到第一站之前,再補上缺的交通 */
function tidy(items: PlanItem[]): PlanItem[] {
  let l = sortByTime(items); const stops = l.filter((i) => !ride(i) && i.kind !== 'start');
  l = l.filter((i, k) => { if (!ride(i)) return true; const next = l.slice(k + 1).find((x) => !ride(x) && x.kind !== 'memo'), a = span(i); return !!next && i.title.includes(next.title) && !stops.some((s) => { const z = span(s); return a && z && s.kind !== 'memo' && z[0] < a[1] && z[1] > a[0]; }); });
  const first = stops.find((i) => i.start_time), start = l.find((i) => i.kind === 'start');
  if (first && start?.start_time && start.start_time > first.start_time!) l = sortByTime(l.map((i) => (i === start ? { ...i, start_time: toHM(Math.max(0, toMin(first.start_time!) - 30)) } : i)));
  if (!stops.length) l = [];
  return fillMoves(l);
}
/** 記得的積木裡,這份草稿放不進去的(例如那段時間在飛機上) */
export const missing = (plan: Plan, h: Hands, free: (title: string) => boolean = () => false) => [...h.added, ...h.moved].filter((p) => p.kind !== 'transport' && !free(p.title) && !plan.days.some((d) => d.items.some((i) => i.title === p.title && (p.kind === 'place' || d.day_no === p.day_no)))).map((p) => p.title);
/** 套用之後要存的記憶 */
export const memoAfter = (before: Bundle, after: Bundle, days: number, freed: string[] = []): Memo => rebase(memoOf(after.trip), after.items, handsOf(before, days), freed);
