// 積木流程的規則:時間自動接續、交通粗估、集合訊息、航班編號。全部是純函式,方便測試。
import { tr, tx } from './i18n.ts';
import { shortDate, dateOfDay, toHM, toMin } from '@core/dates.ts';
import { tripOn } from '@core/route.ts';
import { activeBookings, type Bundle, type Group, type Item, type Mode3 } from '@core/types.ts';
import { legsOf } from './legs.ts';
import { itemsOf, km } from './timeline.ts';

export const MODE: Record<Mode3, { name: string; verb: string; kmh: number; wait: number; google: 'walking' | 'transit' | 'driving' | 'bicycling' }> = {
  walk: { name: '步行', verb: '步行到', kmh: 4.5, wait: 0, google: 'walking' }, metro: { name: '地鐵', verb: '搭地鐵到', kmh: 28, wait: 8, google: 'transit' },
  train: { name: '火車', verb: '搭火車到', kmh: 60, wait: 12, google: 'transit' }, bus: { name: '公車', verb: '搭公車到', kmh: 16, wait: 8, google: 'transit' },
  taxi: { name: '計程車', verb: '搭計程車到', kmh: 24, wait: 5, google: 'driving' }, drive: { name: '開車', verb: '開車到', kmh: 28, wait: 5, google: 'driving' },
  bike: { name: '單車', verb: '騎車到', kmh: 13, wait: 2, google: 'bicycling' }, ferry: { name: '船', verb: '搭船到', kmh: 25, wait: 15, google: 'transit' }, plane: { name: '飛機', verb: '搭飛機到', kmh: 800, wait: 40, google: 'transit' },
};
type Pos = { lat: number | null; lng: number | null };
export const hasPos = (x: Pos | null | undefined): x is { lat: number; lng: number } => !!x && x.lat !== null && x.lng !== null;
/** 用直線距離 ×1.3 粗估,取 5 分鐘為單位。只是排時間用,實際以地圖查詢為準 */
export function roughMin(a: Pos | null | undefined, b: Pos | null | undefined, mode: Mode3): number | null {
  if (!hasPos(a) || !hasPos(b)) return null;
  return Math.max(5, Math.ceil(((km(a, b) * 1.3) / MODE[mode].kmh * 60 + MODE[mode].wait) / 5) * 5);
}
export const suggestMode = (a: Pos | null | undefined, b: Pos | null | undefined): Mode3 => (hasPos(a) && hasPos(b) ? (km(a, b) < 1.2 ? 'walk' : km(a, b) > 40 ? 'train' : 'metro') : 'metro');

/** 往前/往後找最近一塊有位置的積木 */
export function neighbor(items: Item[], at: number, dir: -1 | 1): Item | null {
  for (let i = at; i >= 0 && i < items.length; i += dir) if (items[i].kind !== 'transport' && items[i].kind !== 'memo') return items[i];
  return null;
}

export type Flow = { times: Map<string, string | null>; late: { id: string; title: string; min: number }[]; overflow: boolean };
/** 時間約好、不能被系統移動的積木 */
export const isFixed = (i: Item) => !!i.start_time && (i.kind === 'meet' || !!i.data?.fixed);
/**
 * 航班時間變動時,把一天的積木重新往後接(平常的排列由 canvas.ts 決定)。
 * - 出發積木的時間由使用者決定;集合與固定時間的積木不移動,前面排太滿時回報會晚幾分鐘
 * - 積木原定的時間(want)是下限:可以往後推,航班恢復準時就會回來
 * - 去程航班當天:起飛前的積木照排,放不下的接到抵達之後;避開已訂的餐廳、票券、車票
 */
export function cascade(b: Bundle, day: number, list: Item[] = itemsOf(b, day)): Flow {
  const date = dateOfDay(b.trip.depart_date, day), { arrive, out, back } = legsOf(b), legs = new Set([...out, ...back].map((x) => x.id)), busy: [number, number][] = [];
  if (date) for (const x of activeBookings(b.bookings)) {
    if (x.off || !x.start_local || x.start_local.slice(0, 10) !== date || legs.has(x.id) || ['hotel', 'car', 'other'].includes(x.type)) continue;
    const s = toMin(x.start_local.slice(11)); busy.push([s, x.end_local && x.end_local < x.start_local ? 1440 : x.end_local?.slice(0, 10) === date ? Math.max(s + 5, toMin(x.end_local.slice(11))) : s + 90]);
  }
  const lenOf = (i: Item) => (i.kind === 'start' || i.kind === 'memo' ? 0 : i.duration_min ?? (i.kind === 'meet' ? 10 : 60));
  const start = list.find((i) => i.kind === 'start' && (i.data?.want ?? i.start_time)), free = list.filter((i) => i.kind !== 'memo' && i.kind !== 'start' && !isFixed(i) && i.kind !== 'meet').flatMap((i) => i.data?.want ?? i.start_time ?? []).sort();
  let t: number;
  if (start) t = toMin((start.data?.want ?? start.start_time)!);
  else if (free.length) t = toMin(free[0]);
  else { // 只有約好的時間:往前推算要幾點開始才來得及,最早 6 點,一般從 9 點開始
    const k = list.findIndex(isFixed), need = list.slice(0, Math.max(k, 0)).reduce((n, i) => n + lenOf(i), 0);
    t = k >= 0 ? Math.max(Math.min(9 * 60, toMin(list[k].start_time!) - need), 6 * 60) : 9 * 60;
    if (k === 0) t = Math.min(t, toMin(list[0].start_time!));
  }
  // 去程航班
  if (date && arrive) {
    const board = out[0].start_local!, land = toMin(arrive.slice(11)) + (out.at(-1)!.type === 'flight' ? 60 : 15);
    const pre = board.slice(0, 10) === date && t < toMin(board.slice(11));
    if (arrive.slice(0, 10) === date) { if (pre) busy.push([toMin(board.slice(11)), land]); else t = Math.max(t, land); }
  }
  busy.sort((p, q) => p[0] - q[0]);
  const res: Flow = { times: new Map(), late: [], overflow: false };
  for (const i of list) {
    if (i.kind === 'memo') { res.times.set(i.id, null); continue; }
    const len = lenOf(i);
    if (i.kind === 'meet' && !i.start_time) { res.times.set(i.id, null); t += len; }
    else if (isFixed(i) || (i.kind === 'start' && i !== start && i.start_time)) {
      const m = toMin(i.start_time!); if (t > m && i.kind !== 'start') res.late.push({ id: i.id, title: i.title, min: t - m });
      res.times.set(i.id, i.start_time); t = Math.max(t, m) + len;
    } else {
      const w = i.data?.want && i.kind !== 'start' ? toMin(i.data.want) : -1; t = w >= t ? w : Math.ceil(t / 5) * 5;
      if (len) for (const [s, e] of busy) if (t < e && t + len > s) t = Math.ceil(e / 5) * 5;
      if (t > 1439) { res.overflow = true; res.times.set(i.id, '23:59'); } else res.times.set(i.id, toHM(t));
      t += len;
    }
  }
  if (t > 1440) res.overflow = true;
  return res;
}
export const autoTitle = (mode: Mode3 | undefined, next: Item | null) => `${MODE[mode ?? 'metro'].verb}${next?.title ?? '下一站'}`;

/** 從訂單名稱或欄位取出航班編號,例:「長榮 BR198 桃園→成田」→ BR198 */
export function flightNo(s: string | null | undefined): string | null {
  // T1–T4 是航廈,不是航空公司代碼
  const m = (s ?? '').normalize('NFKC').toUpperCase().match(/(?<![A-Z0-9])(?!T[1-4])([A-Z]{2}|[A-Z]\d|\d[A-Z])[\s-]?(\d{1,4})(?![A-Z0-9])/);
  return m ? m[1] + String(Number(m[2])) : null;
}

/** 分頭行動:一行一件事,「10:30 逛街」會拆出時間 */
export function parseSteps(text: string): Group['steps'] {
  return text.split('\n').map((l) => l.normalize('NFKC').trim()).filter(Boolean).slice(0, 12).map((l) => {
    // 「14:00逛街」「930 早餐」算時間;「2024 限定店」這種年份不算
    const m = l.match(/^([01]?\d|2[0-3]):([0-5]\d)\s*(\S.*)$/) ?? l.match(/^(?!19|20)([01]?\d|2[0-3])([0-5]\d)\s+(\S.*)$/);
    return m ? { time: `${m[1].padStart(2, '0')}:${m[2]}`, title: m[3].slice(0, 60) } : { time: null, title: l.slice(0, 60) };
  });
}
export const stepsText = (g: Group) => g.steps.map((s) => (s.time ? `${s.time} ${tr(s.title)}` : tr(s.title))).join('\n');

/** 貼到 LINE 群組的集合訊息 */
export function meetText(b: Bundle, i: Item): string {
  const d = dateOfDay(b.trip.depart_date, i.day_no), q = hasPos(i) ? `${i.lat},${i.lng}` : encodeURIComponent(`${tripOn(b.trip, i.day_no).destination} ${i.data?.address || i.title}`);
  return [tx`【集合】${i.title}`, tx`時間：${d ? shortDate(d) + ' ' : ''}${i.start_time ?? '待定'}`, i.data?.address ? tx`地點：${i.data.address}` : null, i.note ? tx`備註：${i.note}` : null,
    tx`地圖：${`https://www.google.com/maps/search/?api=1&query=${q}`}`].filter(Boolean).join('\n');
}

/** 從貼上的文字取出座標:支援「35.71, 139.79」與 Google 地圖長網址 */
export function coordsIn(text: string): { lat: number; lng: number } | null {
  const t = text.normalize('NFKC');
  const m = t.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/) ?? t.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/) ?? t.match(/(?:query|q|destination|ll)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i) ?? t.match(/^\s*\(?(-?\d{1,2}\.\d{2,})\s*,\s*(-?\d{1,3}\.\d{2,})\)?\s*$/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
