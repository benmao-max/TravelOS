import { tx } from './i18n.ts';
import { nowLocal, dayDiff, toMin } from '@core/dates.ts';
import { flightMoved } from './journey.ts';
import { canEdit, type Booking, type Bundle, type FlightLive } from '@core/types.ts';
import { online, supabase } from './supabase';

export const canTrack = !!supabase;
let off = false; // 後端還沒設定資料來源時,這次開啟期間不再自動詢問
export async function fetchFlight(id: string): Promise<{ live: FlightLive; sched_dep: string | null; sched_arr: string | null }> {
  const { data, error } = await supabase!.functions.invoke('flight', { body: { booking_id: id } });
  if (error) {
    const x = await (error as any).context?.json?.().catch(() => null);
    if (x?.code === 'not_configured') off = true;
    throw new Error(x?.error ?? '航班動態連線失敗，請檢查網路');
  }
  return data;
}
const mins = (a: string, b: string) => dayDiff(b.slice(0, 10), a.slice(0, 10)) * 1440 + toMin(a.slice(11)) - toMin(b.slice(11));
const tried = new Map<string, number>();
/** 起飛前 24 小時到抵達後 3 小時,App 開著時每 10 分鐘自動更新一次。有更新就回傳 true,重新讀取後由 flightChanges 說出變動 */
export async function watchFlights(bundles: Bundle[]): Promise<boolean> {
  if (!online() || off) return false; const now = nowLocal(); let any = false;
  for (const b of bundles.filter(canEdit).flatMap((x) => x.bookings)) { // 只能看的人不能寫入動態,由可以編輯的旅伴更新
    if (b.type !== 'flight' || !b.flight_no || !b.start_local || b.status.startsWith('cancel') || ['arrived', 'cancelled'].includes(b.live?.state ?? '') || b.live?.source === 'manual') continue;
    const until = mins(b.start_local, now), after = mins(now, b.live?.arr_est ?? b.end_local ?? b.start_local);
    if (until > 1440 || after > 180 || Date.now() - (tried.get(b.id) ?? 0) < 10 * 60_000) continue;
    tried.set(b.id, Date.now());
    try { await fetchFlight(b.id); any = true; } catch { /* 自動更新失敗不打擾使用者,手動按更新時才顯示原因 */ }
  }
  return any;
}
const quiet = new Map<string, number>();
/** 自己剛按了更新,不用再提醒自己 */
export const quietFlight = (id: string) => { quiet.set(id, Date.now() + 20_000); };
export const STATE_NAME: Record<FlightLive['state'], [string, 'ok' | 'warn' | 'soft' | 'accent']> = { scheduled: ['準時', 'ok'], delayed: ['延誤', 'accent'], boarding: ['登機中', 'warn'], departed: ['已起飛', 'ok'], arrived: ['已抵達', 'ok'], cancelled: ['取消', 'accent'], diverted: ['轉降', 'accent'], unknown: ['動態不明', 'soft'] };
export const flightNews = (b: Booking, l: FlightLive) => l.state === 'cancelled' ? tx`${b.title} 顯示取消，請盡快向航空公司確認` : tx`${b.title}：${STATE_NAME[l.state][0]}${l.dep_est && l.dep_est !== b.start_local ? tx`，改 ${l.dep_est.slice(11)} 起飛` : ''}${l.arr_est && l.arr_est !== b.end_local ? tx`，預計 ${l.arr_est.slice(11)} 抵達` : ''}${l.gate ? tx`，登機門 ${l.gate}` : ''}`;

/** 重新讀取前後比一比:哪些航班有變動(不管是自己的 App 還是旅伴的 App 更新的) */
export const flightChanges = (old: Bundle[], now: Bundle[]) => { const was = new Map(old.flatMap((b) => b.bookings).map((x) => [x.id, x])); return now.flatMap((b) => b.bookings).filter((x) => { const o = was.get(x.id); return !!o && flightMoved(o, x.live ?? null) && (quiet.get(x.id) ?? 0) < Date.now(); }); };
