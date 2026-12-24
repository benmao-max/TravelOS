// 今日地圖:今天有哪些站、哪些標得上地圖,以及「今天問過了沒」
import AsyncStorage from '@react-native-async-storage/async-storage';
import { nowLocal } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { demoOn } from './demo/state.ts';
import { clockOf, dayToday, pinned, soonest, stepsOf, stopOf, type Step } from './journey.ts';
import type { Spot } from './live/mapStyle.ts';
import { km } from './timeline.ts';

export type Call = { key: string; n: number; step: Step; name: string; time: string; lat: number | null; lng: number | null; done: boolean };
/** 今天每一站(交通不算一站)。同一個地方連續出現只算一次,例如飯店退房後「從飯店出發」 */
export function callsOf(b: Bundle, day: number): Call[] {
  const out: Call[] = [];
  for (const step of stepsOf(b, day)) {
    if (step.kind === 'move' || step.kind === 'leg' || step.item?.data?.home) continue; const raw = stopOf(step), p = raw && !raw.away ? pinned(b, raw) : null, lat = p?.lat ?? null, lng = p?.lng ?? null, last = out.at(-1);
    if (last && lat !== null && last.lat !== null && km({ lat, lng: lng! }, { lat: last.lat, lng: last.lng! }) < 0.03 && step.kind === 'start') continue;
    out.push({ key: step.key, n: out.length + 1, step, name: step.title, time: clockOf(step), lat, lng, done: !!step.item?.done });
  }
  return out;
}
/** 標得上地圖的站。相距 40 公尺內的合成一個標記;of:每一站對應到哪個標記 */
export function pinsOf(l: Call[]): { spots: Spot[]; of: Record<string, string> } {
  const spots: (Spot & { ns: number[] })[] = [], of: Record<string, string> = {};
  for (const x of l) { if (x.lat === null || x.lng === null) continue; const p = { lat: x.lat, lng: x.lng }, near = spots.find((s) => km(s, p) < 0.04); if (near) { near.ns.push(x.n); near.done &&= x.done; of[x.key] = near.key; } else { spots.push({ ...p, key: x.key, n: x.n, tag: '', name: x.name, done: x.done, ns: [x.n] }); of[x.key] = x.key; } }
  return { spots: spots.map(({ ns, ...s }) => ({ ...s, tag: ns.length < 2 ? String(s.n) : ns.at(-1)! - ns[0] === ns.length - 1 ? `${ns[0]}–${ns.at(-1)}` : ns.join(',') })), of };
}
/** 地圖上各站直線距離加總(公里) */
export const lengthOf = (l: Call[]) => { const p = l.filter((x) => x.lat !== null) as { lat: number; lng: number }[]; return p.slice(1).reduce((a, x, i) => a + km(p[i], x), 0); };
const KEY = 'travelos.ready'; // 「旅程|日期」代表那天問過了;off 代表使用者關掉
export type Asked = string | null;
export const readAsked = () => AsyncStorage.getItem(KEY).catch(() => null);
export const markAsked = async (v: string) => { if (!demoOn()) await AsyncStorage.setItem(KEY, v).catch(() => {}); };
export const setMorning = async (on: boolean) => (demoOn() ? undefined : on ? AsyncStorage.removeItem(KEY).catch(() => {}) : markAsked('off'));
/** 現在該不該跳出今日地圖:正在旅途中、今天還沒問過、而且今天還沒走完 */
export function morningOf(bundles: Bundle[], asked: Asked, now = nowLocal()): { id: string; day: number; tag: string } | null {
  if (asked === 'off') return null;
  const on = bundles.flatMap((b) => { const day = dayToday(b, now); return day ? [{ b, day }] : []; }).sort((x, y) => (y.b.trip.depart_date ?? '').localeCompare(x.b.trip.depart_date ?? ''))[0]; if (!on) return null;
  const tag = `${on.b.trip.id}|${now.slice(0, 10)}`; if (asked === tag) return null; const s = soonest(on.b, now), any = stepsOf(on.b, on.day).length > 0;
  return any && (!s || s.s.day !== on.day) ? null : { id: on.b.trip.id, day: on.day, tag };
}
/** 從今日地圖點了某一站,要旅行模式跳過去。不靠網址參數:網頁版返回時參數偶爾會被瀏覽器的上一頁蓋掉 */
export type Jump = { trip: string; day: number; key: string };
let jump: Jump | null = null;
export const askJump = (j: Jump) => { jump = j; };
export const takeJump = (trip: string): Jump | null => { const j = jump; if (j) jump = null; return j?.trip === trip ? j : null; };
