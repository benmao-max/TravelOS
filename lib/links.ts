import { tx, locale } from './i18n.ts';
import { dateOfDay } from '@core/dates.ts';
import type { StopDays } from '@core/route.ts';
import type { Trip } from '@core/types.ts';
/** from:從哪個城市飛;hop:這一段是第幾天(只飛單程);stay:住哪一站 */
export type Part = { from?: string | null; hop?: number | null; stay?: StopDays | null };
// 外部服務入口。取得聯盟行銷資格後，在這裡把網址換成帶追蹤參數的版本即可。
export type Cat = 'place' | 'flight' | 'hotel' | 'train' | 'restaurant' | 'ticket';
const q = encodeURIComponent;
export function linksFor(cat: Exclude<Cat, 'place'>, dest: string, trip?: Trip | null, part: Part = {}): { name: string; hint: string; url: string }[] {
  const d = q(dest), from = part.from ?? trip?.origin?.name ?? '台北', day = (n: number | undefined) => (n ? dateOfDay(trip?.depart_date ?? null, n) : null), a = part.hop ? day(part.hop) : trip?.depart_date, z = part.hop ? null : trip?.return_date, inn = part.stay ? day(part.stay.from) : trip?.depart_date, out = part.stay ? day(part.stay.to) : trip?.return_date;
  switch (cat) {
    case 'flight': return [
      { name: 'Google Flights', hint: '比較各航空公司的時間與票價', url: `https://www.google.com/travel/flights?hl=${locale()}&q=${q(tx`${from}到${dest}的航班${a ? ` ${a}` : ''}${z ? tx` 到 ${z}` : ''}`)}` },
      { name: 'Skyscanner', hint: '比價與彈性日期', url: 'https://www.skyscanner.com.tw/' }];
    case 'hotel': {
      const p = new URLSearchParams({ ss: dest, lang: 'zh-tw' });
      if (trip && inn && out && out > inn) { p.set('checkin', inn); p.set('checkout', out); p.set('group_adults', String(trip.travelers)); }
      return [{ name: 'Booking.com', hint: '會帶入這趟旅程的條件', url: `https://www.booking.com/searchresults.html?${p}` }, { name: 'Agoda', hint: '亞洲飯店選擇多', url: 'https://www.agoda.com/zh-tw/' }];
    }
    case 'train': return [
      { name: 'Google 地圖路線', hint: '查當地大眾運輸怎麼搭', url: `https://www.google.com/maps/search/?api=1&query=${q(dest + ' 車站')}` },
      { name: '台灣高鐵', hint: '國內車票', url: 'https://www.thsrc.com.tw/' }, { name: '台鐵', hint: '國內車票', url: 'https://www.railway.gov.tw/' },
      { name: 'Klook', hint: '海外車票與交通券', url: 'https://www.klook.com/zh-TW/' }];
    case 'restaurant': return [
      { name: 'Google 地圖', hint: '看評價、營業時間與訂位', url: `https://www.google.com/maps/search/?api=1&query=${q(dest + ' 餐廳')}` },
      { name: 'inline', hint: '台灣與部分海外餐廳訂位', url: 'https://inline.app/' }];
    case 'ticket': return [
      { name: 'Klook', hint: '景點門票與體驗', url: 'https://www.klook.com/zh-TW/' }, { name: 'KKday', hint: '景點門票與體驗', url: 'https://www.kkday.com/zh-tw' }];
  }
}
export const mapSearch = (name: string, city: string) => `https://www.google.com/maps/search/?api=1&query=${q(`${city} ${name}`.trim())}`;
/** 有標點就用座標,沒有才用名稱搜尋 */
export const mapItem = (i: { title: string; lat: number | null; lng: number | null; data?: { address?: string } | null }, city: string) =>
  i.lat !== null && i.lng !== null ? `https://www.google.com/maps/search/?api=1&query=${i.lat},${i.lng}` : mapSearch(i.data?.address || i.title, city);
export const mapGo = (from: string, to: string, mode: string) => `https://www.google.com/maps/dir/?api=1${from ? `&origin=${q(from)}` : ''}&destination=${q(to)}&travelmode=${mode}`;
export const mapRoute = (from: { lat: number; lng: number }, to: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=transit`;
