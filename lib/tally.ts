// 旅行統計:各國待了幾天
import { tripDays } from '@core/dates.ts';
import { isMulti, stopsOf } from '@core/route.ts';
import type { Bundle } from '@core/types.ts';
import { countryName } from './locale.ts';

/** 各國天數。只有一個國家時也成立;沒有日期的旅程不算 */
export function daysBy(bundles: Bundle[]): { name: string; days: number }[] {
  const m = new Map<string, number>(); for (const b of bundles) { const n = tripDays(b.trip); if (n) for (const s of stopsOf(b.trip)) { const k = countryName(isMulti(b.trip) ? { ...s, destination: s.name } : b.trip), d = s.to - s.from + (s.to === n ? 1 : 0); if (d > 0) m.set(k, (m.get(k) ?? 0) + d); } } // 換城市那天算下一站
  const l = [...m].map(([name, days]) => ({ name, days })).sort((a, b) => b.days - a.days); return l.length > 5 ? [...l.slice(0, 4), { name: '其他', days: l.slice(4).reduce((n, x) => n + x.days, 0) }] : l;
}
