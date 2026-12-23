// 示範旅程:讓人不用先輸入任何東西,就能看到旅行模式的樣子。航班、店名與訂單都是虛構的。只在單機模式提供
import { addDays, nowLocal } from '@core/dates.ts';
import type { Booking, Item, ItemData, ItemKind } from '@core/types.ts';
import { newId } from './canvasOps';
import { lang } from './i18n.ts';
import { plusMin } from './legs.ts';
import { repo } from './repo';

const PALS = { zh: ['小美', '阿哲'], en: ['May', 'Alex'], ja: ['さくら', 'けん'], ko: ['민지', '준호'] };
export async function makeSample(): Promise<string> {
  const now = nowLocal(), dep = plusMin(now, 65), today = dep.slice(0, 10), arr = plusMin(dep, 60 * 4 + 5);
  const { id } = await repo.createTrip({ title: '示範：東京兩天', destination: '東京', depart_date: today, return_date: addDays(today, 1), travelers: 2, budget: 40000, mode: 'self', pace: 'normal', needs: [], styles: ['美食', '拍照'] });
  const item = (day: number, n: number, kind: ItemKind, title: string, time: string, min: number | null, pos: [number, number] | null, data: ItemData | null = null): Item => ({ id: newId(), trip_id: id, day_no: day, sort_order: n, title, kind, area: null, start_time: time, duration_min: min, lat: pos?.[0] ?? null, lng: pos?.[1] ?? null, note: null, done: false, data: data || ['start', 'meet'].includes(kind) ? data : { want: time } });
  const items = [
    item(2, 0, 'start', '從上野飯店出發', '09:00', null, [35.7089, 139.7741], { address: '東京都台東区上野 7-0-0（虛構地址）' }),
    item(2, 1, 'transport', '搭地鐵到淺草寺', '09:00', 20, null, { mode: 'metro', line: '銀座線 上野→淺草，1 號出口', want: '09:00' }),
    item(2, 2, 'place', '淺草寺', '09:20', 90, [35.7148, 139.7967], { want: '09:20', guide: '先在雷門拍照，再沿仲見世通走進去。早上九點半前人最少。', todo: [{ t: '求籤', done: false }, { t: '買人形燒', done: false }] }),
    item(2, 3, 'transport', '步行到午餐', '10:50', 10, null, { mode: 'walk', want: '10:50' }),
    item(2, 4, 'meal', '示範天婦羅屋', '11:30', 60, [35.7118, 139.7942], { address: '淺草一帶（虛構店家）', want: '11:30' }),
    item(2, 5, 'transport', '搭計程車到東京晴空塔', '12:30', 15, null, { mode: 'taxi', want: '12:30' }),
    item(2, 6, 'place', '東京晴空塔', '12:45', 120, [35.7101, 139.8107], { want: '12:45', guide: '展望台門票先在網路上買。傍晚的光線最好看。' }),
    item(2, 7, 'meet', '晴空塔一樓集合', '15:00', 10, [35.7101, 139.8107], { people: PALS[lang()].map((name) => ({ name, here: false })) }),
  ];
  for (const i of items) await repo.saveItem(i);
  const base: Omit<Booking, 'id' | 'type' | 'title' | 'start_local' | 'end_local'> = { trip_id: id, status: 'confirmed', location: null, confirmation_code: null, price: null, cancel_policy: null };
  await repo.saveBooking({ ...base, type: 'flight', title: '示範航班 ZZ101 桃園→成田', flight_no: 'ZZ101', start_local: dep, end_local: arr, confirmation_code: 'DEMO12', price: 16800,
    live: { state: 'scheduled', dep_est: dep, arr_est: arr, terminal: '2', gate: 'C5', arr_terminal: '1', belt: null, checkin: '6', updated_at: new Date().toISOString(), source: 'demo', from: { iata: 'TPE', name: '桃園', lat: 25.08, lng: 121.23 }, to: { iata: 'NRT', name: '成田', lat: 35.76, lng: 140.38 }, craft: { reg: 'B-DEMO', model: 'Airbus A321neo', photo: null }, pos: null } });
  await repo.saveBooking({ ...base, type: 'hotel', title: '示範上野飯店', start_local: `${today}T15:00`, end_local: `${addDays(today, 1)}T08:30`, location: '東京都台東区上野 7-0-0（虛構地址）', confirmation_code: 'HTL-0420', price: 5200, cancel_policy: '入住前三天可以免費取消' });
  return id;
}
