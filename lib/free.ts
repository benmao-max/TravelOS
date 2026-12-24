import { toHM, tripDays } from '@core/dates.ts';
import type { Free } from '@core/prompts.ts';
import type { Bundle } from '@core/types.ts';
import { dayWindow } from './planner.ts';
import { cityOn, treksOf } from './trek.ts';

/** 有離家或換城市的旅程:告訴 AI 每天在哪個城市、幾點到幾點有空,路程由系統排 */
export function freeDays(b: Bundle): Free[] | undefined {
  if (!treksOf(b).length) return undefined; const n = tripDays(b.trip) ?? 3; return Array.from({ length: n }, (_, i) => { const w = dayWindow(b, i + 1, n), ok = w.to - w.from >= 45; return { day_no: i + 1, city: cityOn(b, i + 1), from: ok ? toHM(w.from) : null, to: ok ? toHM(w.to) : null }; });
}
