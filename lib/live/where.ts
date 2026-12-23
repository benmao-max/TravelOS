// 手機定位:只有開著導航時才持續讀取,離開就停
import * as Location from 'expo-location';
export type Fix = { lat: number; lng: number; heading: number | null; acc: number | null };
export async function watchMe(on: (f: Fix) => void): Promise<() => void> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('沒有定位權限，看得到路線但不會跟著你移動。可以到手機設定開啟');
  const s = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 4, timeInterval: 1500 }, (p) => on({ lat: p.coords.latitude, lng: p.coords.longitude, heading: (p.coords.speed ?? 0) > 0.6 && (p.coords.heading ?? -1) >= 0 ? p.coords.heading : null, acc: p.coords.accuracy }));
  return () => s.remove();
}
export const canSimulate = __DEV__;
