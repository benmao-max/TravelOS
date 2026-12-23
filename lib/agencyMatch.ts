// 旅行社方案比對引擎（純函式，不呼叫 AI）。
// 原則：只有「條件符合」或「明確更划算」才推薦；資料不足就不推薦，寧可不出現也不亂推。
// 贊助(sponsored)不影響是否推薦、也不影響排序。

export type Offer = {
  id: string;
  title: string;
  destination: string;       // 例：'東京'
  nights: number;
  price_pp: number;          // 每人總價 (TWD)
  min_pax: number;
  max_pax: number;
  includes: string[];        // flight | hotel | transport | ticket
  tags: string[];            // 例：長輩、親子、蜜月、簽證代辦、行動不便
  valid_from: string;        // YYYY-MM-DD，出發日需落在區間內
  valid_to: string;
  url: string | null;
  verified_at: string;       // 我方最後核對價格的時間
  agency: { id: string; name: string; license_no: string | null; sponsored: boolean; website: string | null };
};

// 我方維護的行情參考價。unit: 'trip' = 每人整趟;'night' = 每人每晚（雙人房均攤）
export type PriceRef = { destination: string; component: string; unit: 'trip' | 'night'; price_pp: number; updated_at: string };

import { tx } from './i18n.ts';
import { dayDiff, todayStr } from '@core/dates.ts';

export type TripLite = {
  destination: string; depart_date: string | null; return_date: string | null;
  travelers: number; budget: number | null; needs: string[];
};
export type BookingLite = { type: string; price: number | null };

export type Match = {
  offer: Offer;
  reason: 'value' | 'fit';
  total: number;
  diy: number | null;
  saving: number | null;       // 正數 = 比自行訂便宜
  savingPct: number | null;
  matchedTags: string[];
  notes: string[];
};

const FRESH_DAYS = 45;
const REF_FRESH_DAYS = 180;
const VALUE_THRESHOLD = 0.97;   // 方案價 ≤ 自行估價 97% 才算「更划算」
const FIT_PREMIUM_MAX = 1.15;   // 因需求而推薦時，價格最多比自行估價高 15%
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const BOOKING_TO_COMPONENT: Record<string, string> = { flight: 'flight', hotel: 'hotel', train: 'transport', ticket: 'ticket' };

export function evaluateOffer(trip: TripLite, offer: Offer, bookings: BookingLite[], refs: PriceRef[], today = todayStr()): Match | null {
  // ---- 硬性條件：任何一項不符就不推薦 ----
  if (!trip.depart_date || !trip.return_date) return null;                       // 沒日期無法確認檔期
  if (!offer.agency.license_no) return null;                                     // 必須有註冊編號
  if (dayDiff(offer.verified_at.slice(0, 10), today) > FRESH_DAYS) return null;  // 價格資料太舊
  if (trip.depart_date <= today) return null;                                     // 已出發或已結束
  if (trip.depart_date < offer.valid_from || trip.depart_date > offer.valid_to) return null;
  const a = norm(trip.destination), b = norm(offer.destination);
  if (!a || !b || !(a.includes(b) || b.includes(a))) return null;
  const nights = dayDiff(trip.depart_date, trip.return_date);
  if (Math.abs(nights - offer.nights) > 1) return null;
  if (trip.travelers < offer.min_pax || trip.travelers > offer.max_pax) return null;

  const total = offer.price_pp * trip.travelers;
  if (trip.budget && total > trip.budget) return null;                           // 超出預算不推薦

  // 已經自己訂了方案裡一半以上的項目 → 用戶已自行安排，不再推旅行社
  const booked = new Set(bookings.map((x) => BOOKING_TO_COMPONENT[x.type]).filter(Boolean));
  const overlap = offer.includes.filter((c) => booked.has(c)).length;
  if (offer.includes.length > 0 && overlap / offer.includes.length >= 0.5) return null;

  // ---- 自行訂的估價：任一項目缺行情資料就不估（不亂猜）----
  let diy: number | null = 0;
  const notes: string[] = [];
  for (const comp of offer.includes) {
    if (booked.has(comp)) continue; // 已經訂好的不能再算進「自行訂」的花費，否則會誇大省下的金額
    const ref = refs.find((r) => norm(r.destination) === norm(offer.destination) && r.component === comp
      && dayDiff(r.updated_at.slice(0, 10), today) <= REF_FRESH_DAYS);
    if (!ref) { diy = null; notes.push('部分項目缺乏行情資料，無法精確比價'); break; }
    diy += (ref.unit === 'night' ? ref.price_pp * offer.nights : ref.price_pp) * trip.travelers;
  }

  if (nights !== offer.nights) notes.unshift(tx`方案是 ${offer.nights} 晚，你的旅程是 ${nights} 晚；比價以 ${offer.nights} 晚計算`);

  const saving = diy !== null ? diy - total : null;
  const savingPct = diy !== null && diy > 0 ? Math.round(((diy - total) / diy) * 100) : null;
  const matchedTags = offer.tags.filter((t) => trip.needs.includes(t));

  // ---- 推薦條件 ----
  if (diy !== null && total <= diy * VALUE_THRESHOLD) {
    return { offer, reason: 'value', total, diy, saving, savingPct, matchedTags, notes };
  }
  if (matchedTags.length > 0 && (diy === null || total <= diy * FIT_PREMIUM_MAX)) {
    if (diy !== null && total > diy) notes.push('價格略高於自行訂的估價，但包含你需要的服務');
    return { offer, reason: 'fit', total, diy, saving, savingPct, matchedTags, notes };
  }
  return null;
}

export function recommend(trip: TripLite, offers: Offer[], bookings: BookingLite[], refs: PriceRef[], limit = 2, today = todayStr()): Match[] {
  return offers
    .map((o) => evaluateOffer(trip, o, bookings, refs, today))
    .filter((m): m is Match => m !== null)
    // 排序：更划算（省越多越前）優先，其次需求符合（符合標籤越多越前）。不看贊助。
    .sort((x, y) => {
      if (x.reason !== y.reason) return x.reason === 'value' ? -1 : 1;
      if (x.reason === 'value') return (y.savingPct ?? 0) - (x.savingPct ?? 0);
      return y.matchedTags.length - x.matchedTags.length || x.total - y.total;
    })
    .slice(0, limit);
}
