// 航班時間變動後,把當天的積木重新接好
import { tx, sep } from './i18n.ts';
import type { Bundle, Item } from '@core/types.ts';
import { act } from './acts.ts';
import { commitItems } from './canvasOps';
import { cascade, type Flow } from './flow.ts';
import { itemsOf } from './timeline.ts';

export async function reflow(b: Bundle, day: number, list: Item[]): Promise<Flow> {
  const flow = cascade(b, day, list);
  const next = list.map((i) => {
    const t = flow.times.get(i.id) ?? null; if (t === i.start_time) return i;
    // 出發被延誤往後推時記住原定時間,航班恢復準時就能自動回來
    return { ...i, start_time: t, data: i.kind === 'start' && i.start_time ? { ...i.data, want: i.data?.want ?? i.start_time } : i.data ?? null };
  });
  await commitItems(b.trip.id, itemsOf(b, day), next, act.shift(day));
  return flow;
}
export function flowNote(f: Flow): string | null {
  if (f.late.length) return tx`${f.late.map((l) => tx`「${l.title}」會晚 ${l.min} 分鐘`).join(sep())}，前面排太滿了`;
  return f.overflow ? '這天排到超過午夜了，可以移幾塊到別天' : null;
}
