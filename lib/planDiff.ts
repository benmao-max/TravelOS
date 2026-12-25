// AI 的新草稿和現在的行程差在哪裡:新增、拿掉、換時間。交通、出發、住宿、備忘不列
import type { Item, Plan, PlanItem } from '@core/types.ts';
export type Diff = { add: { title: string; day: number; time: string | null }[]; gone: { title: string; day: number; time: string | null }[]; move: { title: string; from: { day: number; time: string | null }; to: { day: number; time: string | null } }[] };
const real = (i: Pick<PlanItem, 'kind' | 'data'>) => !['transport', 'start', 'stay', 'memo'].includes(i.kind) && !i.data?.leg;
export function planDiff(now: Item[], plan: Plan): Diff {
  const old = now.filter(real).sort((a, b) => a.day_no - b.day_no || a.sort_order - b.sort_order), used = new Set<string>(), out: Diff = { add: [], gone: [], move: [] };
  const next = plan.days.flatMap((d) => d.items.filter(real).map((i) => ({ title: i.title, kind: i.kind, day: d.day_no, time: i.start_time })));
  // 同名的先配同一天同一時間、再配同一天、最後配任何一天,「午餐」這種每天都有的才不會配錯
  const pair = new Map<(typeof next)[number], Item>();
  for (const ok of [(i: Item, x: (typeof next)[number]) => i.day_no === x.day && i.start_time === x.time, (i: Item, x: (typeof next)[number]) => i.day_no === x.day, () => true]) for (const x of next) { if (pair.has(x)) continue; const o = old.find((i) => !used.has(i.id) && i.title === x.title && i.kind === x.kind && ok(i, x)); if (o) { used.add(o.id); pair.set(x, o); } }
  for (const x of next) { const o = pair.get(x); if (!o) out.add.push({ title: x.title, day: x.day, time: x.time }); else if (o.day_no !== x.day || o.start_time !== x.time) out.move.push({ title: x.title, from: { day: o.day_no, time: o.start_time }, to: { day: x.day, time: x.time } }); }
  out.gone = old.filter((i) => !used.has(i.id)).map((i) => ({ title: i.title, day: i.day_no, time: i.start_time })); return out;
}
