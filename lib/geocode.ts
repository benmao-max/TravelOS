// 手機版:用系統內建的地址服務,不需要金鑰。
import * as Location from 'expo-location';
export type Hit = { name: string; lat: number; lng: number };
export const canLocate = true;
export async function searchAddress(q: string): Promise<Hit[]> {
  // Android 查地址需要定位權限
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('查地址需要定位權限。可以到手機設定開啟，或直接移動地圖標點');
  const r = await Location.geocodeAsync(q);
  return r.slice(0, 5).map((x) => ({ name: q, lat: x.latitude, lng: x.longitude }));
}
/** 不打擾使用者的查詢:已經有定位權限才查,查不到就算了 */
export async function quietly(q: string): Promise<{ lat: number; lng: number } | null> {
  try { if (!(await Location.getForegroundPermissionsAsync()).granted) return null; const [x] = await Location.geocodeAsync(q); return x ? { lat: x.latitude, lng: x.longitude } : null; } catch { return null; }
}
export async function describe(lat: number, lng: number): Promise<string | null> {
  if (!(await Location.getForegroundPermissionsAsync()).granted) return null;
  const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
  if (!a) return null;
  return a.formattedAddress || [a.region, a.city, a.district, a.street, a.streetNumber, a.name !== a.street && a.name !== a.streetNumber ? a.name : null].filter(Boolean).join('') || null;
}
export async function here(): Promise<{ lat: number; lng: number }> {
  if (!(await Location.requestForegroundPermissionsAsync()).granted) throw new Error('沒有定位權限，可以到手機設定開啟，或直接移動地圖');
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: p.coords.latitude, lng: p.coords.longitude };
}
