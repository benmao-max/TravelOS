// 航班資料商回應 → App 用的格式。資料商:AeroDataBox。純函式,方便測試。
import { dayDiff, isLocal, toMin } from './dates.ts';
import type { Airport, FlightLive } from './types.ts';

const STATE: Record<string, FlightLive['state']> = {
  expected: 'scheduled', checkin: 'scheduled', boarding: 'boarding', gateclosed: 'boarding', departed: 'departed', enroute: 'departed', approaching: 'departed',
  arrived: 'arrived', delayed: 'delayed', canceled: 'cancelled', canceleduncertain: 'cancelled', diverted: 'diverted',
};
/** "2025-03-28 12:45+01:00" → "2025-03-28T12:45"(當地時間) */
const local = (t: any): string | null => { const s = typeof t?.local === 'string' ? t.local.slice(0, 16).replace(' ', 'T') : null; return isLocal(s) ? s : null; };
const short = (v: unknown) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() ? String(v).trim().slice(0, 12) : null;
const gap = (a: string, b: string) => dayDiff(b.slice(0, 10), a.slice(0, 10)) * 1440 + toMin(a.slice(11)) - toMin(b.slice(11));

const num = (v: any): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null), str = (v: any, n: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const https = (v: any) => { const s = str(v, 500); return s && /^https:\/\//.test(s) ? s : null; };
const airport = (a: any): Airport | null => (a && typeof a === 'object' && (a.iata || a.name) ? { iata: str(a.iata, 4), name: str(a.municipalityName ?? a.shortName ?? a.name, 40) ?? '', lat: num(a.location?.lat), lng: num(a.location?.lon) } : null);
/** 資料商給的授權代號 → 看得懂的寫法。不准商用、不准改作(畫面會裁切)或保留所有權利的照片回 null,不拿來用 */
const licence = (v: any): string | null => { const s = str(v, 60) ?? ''; if (/non-?commercial|no-?deriv|\bN[CD]\b|all ?rights/i.test(s)) return null; return /attribution/i.test(s) ? `CC BY${/share/i.test(s) ? '-SA' : ''}` : s.replace(/([a-z])([A-Z])/g, '$1 $2'); };
function craftOf(a: any): FlightLive['craft'] {
  if (!a || typeof a !== 'object' || (!a.reg && !a.model)) return null; const i = a.image, lic = licence(i?.license), url = lic === null ? null : https(i?.url);
  return { reg: str(a.reg, 12), model: str(a.model, 40), photo: url ? { url, page: https(i.webUrl), by: str(i.author, 60), license: lic || null } : null }; // 照片都有授權條件,作者與授權一定要一起顯示
}
const posOf = (l: any): FlightLive['pos'] => { const lat = num(l?.lat), lng = num(l?.lon); return lat === null || lng === null ? null : { lat, lng, alt: num(l.altitude?.meter), kmh: num(l.groundSpeed?.kmPerHour), at: str(l.reportedAtUtc, 24) ?? '' }; };

export function pickFlight(payload: unknown, sched: string, now: string): (FlightLive & { sched_dep: string | null; sched_arr: string | null }) | null {
  const list = (Array.isArray(payload) ? payload : []).filter((f: any) => f && typeof f === 'object')
    .map((f: any) => ({ f, dep: local(f.departure?.scheduledTime), arr: local(f.arrival?.scheduledTime) }))
    .filter((x) => x.dep && Math.abs(gap(x.dep, sched)) <= 12 * 60)          // 同編號一天可能飛好幾段,挑起飛時間最接近的
    .sort((a, b) => Math.abs(gap(a.dep!, sched)) - Math.abs(gap(b.dep!, sched)));
  const x = list[0]; if (!x) return null;
  const { departure: d = {}, arrival: a = {} } = x.f;
  const dep = local(d.revisedTime) ?? local(d.predictedTime) ?? local(d.runwayTime) ?? x.dep, arr = local(a.revisedTime) ?? local(a.predictedTime) ?? local(a.runwayTime) ?? x.arr;
  let state = STATE[String(x.f.status ?? '').toLowerCase()] ?? 'unknown';
  if ((state === 'scheduled' || state === 'unknown') && dep && gap(dep, x.dep!) >= 15) state = 'delayed';
  return { state, dep_est: dep, arr_est: arr, terminal: short(d.terminal), gate: short(d.gate), arr_terminal: short(a.terminal), belt: short(a.baggageBelt ?? a.baggage), updated_at: now, source: 'api',
    checkin: short(d.checkInDesk), from: airport(d.airport), to: airport(a.airport), craft: craftOf(x.f.aircraft), pos: state === 'departed' || state === 'diverted' ? posOf(x.f.location) : null, sched_dep: x.dep, sched_arr: x.arr };
}
