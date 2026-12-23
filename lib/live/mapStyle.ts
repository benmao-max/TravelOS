import type { LL } from '../globe.ts';
/** 地圖的白灰配色(Android 的 Google 地圖用;iOS 用系統的淡色地圖) */
export const GRAY = [{ elementType: 'geometry', stylers: [{ color: '#e6e9e6' }] }, { elementType: 'labels.text.fill', stylers: [{ color: '#505752' }] }, { elementType: 'labels.text.stroke', stylers: [{ color: '#f4f6f4' }] }, { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] }, { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#f3efda' }] }, { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#ccd4d6' }] }, { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#d3e0d6' }] }, { featureType: 'transit.line', elementType: 'geometry', stylers: [{ color: '#b9c2bb' }] }];
/** 今日地圖上的一站。同一個地方的幾站合成一個標記,tag 會是「4–5」 */
export type Spot = LL & { key: string; n: number; tag: string; name: string; done: boolean };
/** path:依順序走過的點(回到同一個地方也要畫);still:嵌在頁面裡,不攔截捲動 */
export type BigMapProps = { spots: Spot[]; path: LL[]; still?: boolean; city: string; center: LL | null; on: string | null; onPick: (key: string) => void; pad: { top: number; bottom: number }; title: string };
