// 單機模式的示範方案。名稱與價格都是虛構的，畫面會明確標示「示範」。
import { addDays } from '@core/dates.ts';
import type { Offer, PriceRef } from '../lib/agencyMatch';

const agency = { id: 'demo-a', name: '示範旅行社（非真實業者）', license_no: 'DEMO', sponsored: false, website: null };
export const demoOffers = (today: string): Offer[] => [
  { id: 'demo-1', title: '東京 5 天 4 夜機加酒', destination: '東京', nights: 4, price_pp: 22000, min_pax: 2, max_pax: 10, includes: ['flight', 'hotel'], tags: ['蜜月'], valid_from: today, valid_to: addDays(today, 365), url: null, verified_at: today, agency },
  { id: 'demo-2', title: '京都慢遊 4 天 3 夜（專車接送）', destination: '京都', nights: 3, price_pp: 27500, min_pax: 2, max_pax: 8, includes: ['flight', 'hotel', 'transport'], tags: ['長輩', '行動不便', '親子'], valid_from: today, valid_to: addDays(today, 365), url: null, verified_at: today, agency },
];
export const demoRefs = (today: string): PriceRef[] => [
  { destination: '東京', component: 'flight', unit: 'trip', price_pp: 14000, updated_at: today }, { destination: '東京', component: 'hotel', unit: 'night', price_pp: 2500, updated_at: today },
  { destination: '京都', component: 'flight', unit: 'trip', price_pp: 14500, updated_at: today }, { destination: '京都', component: 'hotel', unit: 'night', price_pp: 2700, updated_at: today }, { destination: '京都', component: 'transport', unit: 'trip', price_pp: 2500, updated_at: today },
];
