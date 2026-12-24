// 引導引擎：由程式決定下一步（固定、可測試），AI 只負責說明細節。
import { daysUntil, todayStr } from '@core/dates.ts';
import { activeBookings, canEdit, type BookingType, type Bundle } from '@core/types.ts';

import { isMulti, stopsOf } from '@core/route.ts';
import { dateOfDay } from '@core/dates.ts';
import { join, tr, tx } from './i18n.ts';
import { inland } from './legs.ts';
import { treksOf } from './trek.ts';

export type Mission = {
  id: string; title: string; why: string;
  from: number;                                  // 距出發 ≤ 幾天才出現（999 = 一直出現）
  kind: 'dates' | 'plan' | 'booking' | 'confirm';
  btype?: BookingType; done: boolean; skipped: boolean;
};
export type Guide = { phase: 'before' | 'during' | 'after'; next: Mission | null; visible: Mission[]; doneCount: number; upcoming: Mission | null };

export function buildMissions(b: Bundle): Mission[] {
  const act = activeBookings(b.bookings).filter((x) => !x.off), tasks = new Set(b.tasks);
  const domestic = inland(b.trip), many = isMulti(b.trip), dated = !!b.trip.depart_date && !!b.trip.return_date;
  // 有好幾站時,每一段機票、每一站住宿都訂了才算完成
  const air = many && dated ? treksOf(b).filter((x) => x.mode === 'plane' && !x.booked.length) : [], beds = many && dated ? stopsOf(b.trip).filter((s) => s.to > s.from && !act.some((x) => x.type === 'hotel' && x.start_local && x.start_local.slice(0, 10) < dateOfDay(b.trip.depart_date, s.to)! && (x.end_local ?? x.start_local).slice(0, 10) > dateOfDay(b.trip.depart_date, s.from)!)) : [], some = (t: BookingType) => act.some((x) => x.type === t);
  // 國內交通可能是車票、機票或租車;國外的機場交通只看車票與租車
  const got = (id: string, t: BookingType) => !(t === 'flight' && id === 'flight' && air.length) && !(t === 'hotel' && beds.length) && act.some((x) => x.type === t || (id === 'transport' && (x.type === 'car' || (domestic && x.type === 'flight'))));
  const bk = (id: string, btype: BookingType, title: string, from: number, why: string): Mission =>
    ({ id, kind: 'booking', btype, title, from, why, done: got(id, btype) || tasks.has(id) || tasks.has(`${id}:ok`), skipped: tasks.has(id) && !got(id, btype) });
  const ck = (id: string, title: string, from: number, why: string): Mission => ({ id, kind: 'confirm', title, from, why, done: tasks.has(id), skipped: false });
  const list: Mission[] = [
    { id: 'dates', kind: 'dates', from: 999, skipped: false, done: !!b.trip.depart_date && !!b.trip.return_date, title: '確認出發與回程日期', why: '日期決定機票價格、行程天數與提醒時間，是所有安排的起點。' },
    { id: 'plan', kind: 'plan', from: 999, skipped: false, done: b.items.length > 0, title: '排出每日行程', why: '先有行程骨架，才知道要住哪一區、需要哪些交通。' },
  ];
  if (!domestic) list.push(ck('passport', many ? '檢查護照效期與每個國家的簽證' : '檢查護照效期與簽證', 999, '多數國家要求護照效期至少剩六個月；要換發或辦簽證都需要時間。'));
  if (domestic) list.push(bk('transport', 'train', '訂去程與回程交通', 28, '連假與週末的車票很快售完，開放訂票就先訂。'));
  else list.push(bk('flight', 'flight', some('flight') && air.length ? tx`訂機票（還差 ${join(air.map((x) => `${tr(x.from.name)}→${tr(x.to.name)}`))}）` : '訂機票', 999, '機票通常是最大筆支出，也決定第一天與最後一天能玩多少。'));
  list.push(bk('hotel', 'hotel', some('hotel') && beds.length ? tx`訂住宿（還差${join(beds.map((s) => tr(s.name)))}）` : '訂住宿', 999, '選在行程集中的區域，優先挑可免費取消的方案。'));
  if (!domestic) list.push(ck('insurance', '買旅遊保險', 60, '機票訂好後就可以買，可涵蓋班機延誤、行李遺失與海外醫療。'));
  list.push(bk('restaurant', 'restaurant', '預約想吃的餐廳', 30, '熱門餐廳常在兩到四週前就訂滿。'));
  if (!domestic) list.push(
    bk('transport', 'train', '安排機場與城際交通', 30, '先確定機場到飯店怎麼走，跨城市的車票也趁早訂。'),
    ck('esim', '準備上網方式', 14, 'eSIM、實體卡或漫遊擇一，落地就能用地圖和叫車。'),
    ck('money', '確認付款方式', 14, '確認信用卡海外手續費與額度，並準備一些當地現金。'));
  list.push(ck('offline', '下載離線地圖', 7, '訊號不好時也能導航。'));
  list.push(ck('checkin', '線上報到並核對所有訂單', 3, '最後核對時間、代號與證件，避免出發當天出錯。'));
  // 只能看的人只列自己要準備的事;沒有分享訂單的旅伴看不到訂了沒,就不催他訂
  return !canEdit(b) ? list.filter((m) => m.kind === 'confirm') : b.share?.orders === false ? list.filter((m) => m.kind !== 'booking') : list;
}

export function guideOf(b: Bundle, today = todayStr()): Guide {
  const n = daysUntil(b.trip.depart_date, today), r = daysUntil(b.trip.return_date ?? b.trip.depart_date, today);
  const all = buildMissions(b);
  if (r !== null && r < 0) return { phase: 'after', next: null, visible: [], doneCount: 0, upcoming: null };
  if (n !== null && n <= 0) return { phase: 'during', next: null, visible: [], doneCount: 0, upcoming: null };
  const visible = all.filter((m) => (n === null ? m.from === 999 : m.from >= n));
  return {
    phase: 'before', visible, doneCount: visible.filter((m) => m.done).length,
    next: visible.find((m) => !m.done) ?? null,
    upcoming: all.filter((m) => !m.done && !visible.includes(m)).sort((x, y) => y.from - x.from)[0] ?? null,
  };
}
