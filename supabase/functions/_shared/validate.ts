// AI 回傳的內容一律當成不可信資料：逐欄檢查，不合格就丟掉。
import { isDate, isTime, toMin } from './dates.ts';
import { MAX_DAYS, MAX_STOPS, NEEDS, STYLES, type ItemKind, type Mode3, type Plan, type PlanDay, type PlanItem, type TripDraft } from './types.ts';

const str = (v: unknown, max: number) => {
  if (typeof v !== 'string') return null;
  // 以完整字元截斷,避免切壞表情符號;並移除資料庫不接受的空字元
  const s = Array.from(v.replace(/\u0000/g, '').trim()).slice(0, max).join('').trim();
  return s || null;
};
const KINDS: ItemKind[] = ['start', 'place', 'meal', 'transport', 'meet', 'free'];
export const MODES: Mode3[] = ['walk', 'metro', 'train', 'bus', 'taxi', 'drive', 'bike', 'ferry', 'plane'];

/** 從模型輸出取出 JSON(容忍前後多餘文字或 ```json 包裝) */
export function extractJson(raw: string): unknown {
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AI 沒有回傳可用的資料，請再試一次');
  try { return JSON.parse(raw.slice(a, b + 1)); } catch { throw new Error('AI 回傳的格式不完整，請再試一次'); }
}

export function cleanDraft(p: any, today: string): TripDraft {
  const dep = isDate(p?.depart_date) && p.depart_date >= today ? p.depart_date : null;
  const ret = dep && isDate(p?.return_date) && p.return_date >= dep ? p.return_date : null;
  const stops = (Array.isArray(p?.stops) ? p.stops : []).flatMap((s: any) => { const name = str(typeof s === 'string' ? s : s?.name, 40), n = s?.nights; return name ? [{ name, nights: Number.isInteger(n) && n > 0 && n <= 29 ? n : null }] : []; }).filter((s: any, i: number, l: any[]) => !i || l[i - 1].name !== s.name).slice(0, MAX_STOPS);
  return {
    destination: stops.length > 1 ? stops[0].name : str(p?.destination, 40) ?? stops[0]?.name ?? null,
    ...(str(p?.origin, 40) ? { origin: str(p.origin, 40) } : {}), ...(stops.length > 1 ? { stops } : {}),
    depart_date: dep, return_date: ret,
    travelers: Number.isInteger(p?.travelers) && p.travelers > 0 && p.travelers <= 50 ? p.travelers : null,
    budget: Number.isFinite(p?.budget) && p.budget > 0 && p.budget < 1e8 ? Math.round(p.budget) : null,
    needs: Array.isArray(p?.needs) ? NEEDS.filter((x) => p.needs.includes(x)) : [],
    styles: Array.isArray(p?.styles) ? STYLES.filter((x) => p.styles.includes(x)) : [],
  };
}

export function cleanPlan(p: any, nDays: number): Plan {
  const byDay = new Map<number, PlanDay>();
  const max = Math.min(nDays, MAX_DAYS);
  for (const d of Array.isArray(p?.days) ? p.days : []) {
    const n = Number(d?.day_no);
    if (!Number.isInteger(n) || n < 1 || n > max) continue;
    const day = byDay.get(n) ?? { day_no: n, note: str(d?.note, 60), items: [] };
    for (const it of Array.isArray(d?.items) ? d.items : []) {
      const title = str(it?.title, 80);
      if (!title || day.items.length >= 18) continue;
      const okPos = Number.isFinite(it?.lat) && Number.isFinite(it?.lng) && Math.abs(it.lat) <= 90 && Math.abs(it.lng) <= 180 && !(it.lat === 0 && it.lng === 0);
      const item: PlanItem = {
        title, kind: KINDS.includes(it?.kind) ? it.kind : 'place', area: str(it?.area, 30),
        start_time: isTime(it?.start_time) ? it.start_time : null,
        duration_min: Number.isFinite(it?.duration_min) && it.duration_min > 0 && it.duration_min <= 720 ? Math.round(it.duration_min) : null,
        lat: okPos ? it.lat : null, lng: okPos ? it.lng : null, note: str(it?.note, 160), data: null,
      };
      if (it?.book === true && (item.kind === 'place' || item.kind === 'meal')) item.data = { book: true };
      if (item.kind === 'transport') item.data = { mode: MODES.includes(it?.mode) ? it.mode : 'metro' };
      day.items.push(item);
    }
    byDay.set(n, day);
  }
  const days = [...byDay.values()].sort((a, b) => a.day_no - b.day_no);
  for (const d of days) d.items = sortByTime(d.items);
  if (!days.some((d) => d.items.length)) throw new Error('AI 沒有排出任何行程，請再試一次');
  const texts = (l: unknown, n: number, len: number) => [...new Set((Array.isArray(l) ? l : []).map((x) => str(x, len)).filter((x): x is string => !!x))].slice(0, n);
  const remember = texts(p?.remember, 3, 60), change = texts(p?.change, 40, 80), replaces = [...new Set((Array.isArray(p?.replaces) ? p.replaces : []).filter((x: unknown) => Number.isInteger(x) && (x as number) > 0))] as number[];
  return { days, ...(remember.length ? { remember } : {}), ...(change.length ? { change } : {}), ...(replaces.length ? { replaces } : {}) };
}

/** 有時間的依時間排；沒時間的留在原本前一項後面 */
export function sortByTime<T extends { start_time: string | null }>(items: T[]): T[] {
  let last = -1;
  return items
    .map((it, i) => { if (it.start_time) last = toMin(it.start_time); return { it, k: it.start_time ? toMin(it.start_time) : last, i }; })
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.it);
}
