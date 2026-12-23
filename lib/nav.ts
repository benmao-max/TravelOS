// 導航計算:沿路線走到哪、還剩多少、下一個動作、有沒有偏離。純函式。
import { tx } from './i18n.ts';
import type { Route, RouteStep } from '@core/travel.ts';
import type { Mode3 } from '@core/types.ts';
import { MODE } from './flow.ts';
import type { LL } from './globe.ts';
import { decode, encode } from './polyline.ts';
import { km } from './timeline.ts';

const R = Math.PI / 180;
export const meters = (a: LL, b: LL) => km(a, b) * 1000;
export function heading(a: LL, b: LL) { const y = Math.sin((b.lng - a.lng) * R) * Math.cos(b.lat * R), x = Math.cos(a.lat * R) * Math.sin(b.lat * R) - Math.sin(a.lat * R) * Math.cos(b.lat * R) * Math.cos((b.lng - a.lng) * R); return ((Math.atan2(y, x) / R) + 360) % 360; }
export const compass = (d: number) => ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][Math.round(d / 45) % 8];
export const far = (m: number) => (m < 950 ? tx`${Math.max(10, Math.round(m / 10) * 10)} 公尺` : tx`${(m / 1000).toFixed(m < 9950 ? 1 : 0)} 公里`);

export type Path = { pts: LL[]; cum: number[]; steps: number[] };
export function pathFrom(r: Route): Path {
  const f = decode(r.line), pts: LL[] = []; for (let i = 0; i < f.length; i += 2) pts.push({ lat: f[i], lng: f[i + 1] });
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + meters(pts[i - 1], pts[i]));
  let at = 0; const steps = r.steps.map((s) => (at = Math.max(at, snap({ pts, cum, steps: [] }, s, at).along))); // 每一步從路線的哪裡開始;一定是往前的
  return { pts, cum, steps };
}
/** 離路線最近的一點。from:只往前找,避免繞圈的路跳回去 */
export function snap(p: Path, pos: LL, from = 0): { along: number; off: number; at: LL } {
  let best = { along: 0, off: Infinity, at: p.pts[0] ?? pos }; const c = Math.cos(pos.lat * R);
  for (let i = 1; i < p.pts.length; i++) {
    if (p.cum[i] < from) continue; const a = p.pts[i - 1], b = p.pts[i], ax = (a.lng - pos.lng) * c, ay = a.lat - pos.lat, dx = (b.lng - a.lng) * c, dy = b.lat - a.lat, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0, q = { lat: a.lat + dy * t, lng: a.lng + (b.lng - a.lng) * t }, off = meters(q, pos);
    if (off < best.off - 0.5) best = { along: p.cum[i - 1] + (p.cum[i] - p.cum[i - 1]) * t, off, at: q };
  }
  if (p.pts.length === 1) best.off = meters(p.pts[0], pos); return best;
}
export type Progress = { along: number; left: number; secs: number; off: number; at: LL; now: RouteStep | null; next: RouteStep | null; toNext: number; idx: number; arrived: boolean };
export function progress(r: Route, p: Path, pos: LL, prev = 0): Progress {
  const total = p.cum.at(-1) ?? 0, s = snap(p, pos, Math.max(0, prev - 80)), left = Math.max(0, total - s.along); let i = 0; while (i + 1 < p.steps.length && p.steps[i + 1] <= s.along + 8) i++;
  // 剩餘時間:走完的步驟扣掉,目前這一步按比例
  const end = p.steps[i + 1] ?? total, len = Math.max(1, end - (p.steps[i] ?? 0)), sum = r.steps.reduce((n, x) => n + x.secs, 0), rest = r.steps.slice(i + 1).reduce((n, x) => n + x.secs, 0) + (r.steps[i]?.secs ?? 0) * Math.max(0, Math.min(1, (end - s.along) / len));
  const secs = sum > 0 ? Math.round((rest / sum) * r.secs) : total ? Math.round((left / total) * r.secs) : 0;
  return { along: s.along, left, secs, off: s.off, at: s.at, now: r.steps[i] ?? null, next: r.steps[i + 1] ?? null, toNext: Math.max(0, end - s.along), idx: i, arrived: left < 35 && s.off < 60 };
}
/** 路線上距離起點 m 公尺的位置與方向(試用版模擬用) */
export function pointAt(p: Path, m: number): LL & { heading: number } {
  const i = Math.max(1, p.cum.findIndex((c) => c >= m)), k = i < 1 ? p.pts.length - 1 : i, a = p.pts[k - 1] ?? p.pts[0], b = p.pts[k] ?? a, l = (p.cum[k] ?? 0) - (p.cum[k - 1] ?? 0), t = l ? Math.max(0, Math.min(1, (m - p.cum[k - 1]) / l)) : 0; return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t, heading: heading(a, b) };
}
/** 查不到真正的路線時:只給方向和直線距離,不假裝知道街道和轉彎 */
export function straightRoute(a: LL, b: LL, mode: Mode3): Route {
  const m = meters(a, b), fast = MODE[mode], secs = Math.round(((m * 1.3) / 1000 / fast.kmh) * 3600 + fast.wait * 60);
  return { mode, meters: Math.round(m), secs, line: encode([[a.lat, a.lng], [b.lat, b.lng]]), source: 'rough', steps: [{ text: tx`往${compass(heading(a, b))}方`, meters: Math.round(m), secs, ...a, turn: null, walk: mode === 'walk' }] };
}
/** 示範旅程用的假街道,讓人看到導航的樣子 */
export function roughRoute(a: LL, b: LL, mode: Mode3): Route {
  const c = Math.cos(a.lat * R), dx = (b.lng - a.lng) * c, dy = b.lat - a.lat, th = 0.35, ux = Math.cos(th), uy = Math.sin(th), p = dx * ux + dy * uy, q = -dx * uy + dy * ux; // 轉個角度走兩段折線,像在街區裡
  const mk = (u: number, v: number): LL => ({ lat: a.lat + u * uy + v * ux, lng: a.lng + (u * ux - v * uy) / c }), pts = [a, mk(p * 0.45, 0), mk(p * 0.45, q), b].filter((x, i, l) => !i || meters(x, l[i - 1]) > 15), fast = MODE[mode];
  const len = pts.slice(1).map((x, i) => meters(pts[i], x)), total = len.reduce((n, x) => n + x, 0), steps = len.map((m, i): RouteStep => { const h = heading(pts[i], pts[i + 1]), was = i ? heading(pts[i - 1], pts[i]) : h, d = ((h - was + 540) % 360) - 180; return { text: tx`${!i ? '往' : d > 20 ? '右轉，往' : d < -20 ? '左轉，往' : '直走，往'}${compass(h)}方前進 ${far(m)}`, meters: Math.round(m), secs: Math.round((m / 1000 / fast.kmh) * 3600), ...pts[i], turn: !i ? 'DEPART' : d > 20 ? 'TURN_RIGHT' : d < -20 ? 'TURN_LEFT' : 'STRAIGHT', walk: mode === 'walk' }; });
  return { mode, meters: Math.round(total), secs: Math.round((total / 1000 / fast.kmh) * 3600 + fast.wait * 60), line: encode(pts.map((x) => [x.lat, x.lng])), steps, source: 'demo' };
}
