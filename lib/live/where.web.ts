export type Fix = { lat: number; lng: number; heading: number | null; acc: number | null };
export function watchMe(on: (f: Fix) => void): Promise<() => void> {
  return new Promise((ok, no) => {
    const g = typeof navigator === 'undefined' ? null : navigator.geolocation; if (!g) return no(new Error('這個畫面不能定位，可以按「模擬移動」看導航的樣子'));
    let first = true; const id = g.watchPosition((p) => { on({ lat: p.coords.latitude, lng: p.coords.longitude, heading: p.coords.heading, acc: p.coords.accuracy }); if (first) { first = false; ok(() => g.clearWatch(id)); } }, () => { if (first) { first = false; g.clearWatch(id); no(new Error('這個畫面不能定位，可以按「模擬移動」看導航的樣子')); } }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 8000 });
  });
}
export const canSimulate = true;
