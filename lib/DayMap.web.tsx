import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { cityNear } from './live/streets.web';
import { BigMap } from './live/BigMap.web';
export type DayPoint = { id: string; name: string; lat: number; lng: number };
export const REAL_MAP = false;
/** 網頁版:內建城市畫出街道,其他地方用示意圖 */
export function DayMap({ points, fallback, title }: { points: DayPoint[]; fallback: ReactNode; title: string }) {
  const [on, setOn] = useState<string | null>(null), city = points.length ? cityNear(points[0]) : null; if (!city || points.some((p) => cityNear(p) !== city)) return <>{fallback}</>;
  return <View style={{ height: 320 }}><BigMap spots={points.map((p, i) => ({ key: p.id, n: i + 1, tag: String(i + 1), name: p.name, lat: p.lat, lng: p.lng, done: false }))} city={city} center={null} on={points.some((p) => p.id === on) ? on : null} onPick={(k) => setOn(on === k ? null : k)} still path={points} pad={FLAT} title={title} /></View>;
}
const FLAT = { top: 0, bottom: 0 };
