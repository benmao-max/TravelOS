// 手機版:當天路線畫在真正的地圖上
import { Text } from './Txt';
import { useEffect, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useC } from './ui';
export type DayPoint = { id: string; name: string; lat: number; lng: number };
export const REAL_MAP = true;
export function DayMap({ points }: { points: DayPoint[]; fallback: ReactNode; title: string }) {
  const c = useC(), ref = useRef<MapView>(null), xy = points.map((p) => ({ latitude: p.lat, longitude: p.lng }));
  const fit = () => ref.current?.fitToCoordinates(xy, { edgePadding: { top: 50, right: 50, bottom: 40, left: 50 }, animated: false });
  const key = points.map((p) => p.id).join(); useEffect(() => { fit(); }, [key]);
  return <MapView ref={ref} onMapReady={fit} style={{ width: '100%', height: 300 }} initialRegion={{ ...xy[0], latitudeDelta: 0.05, longitudeDelta: 0.05 }}>
    <Polyline coordinates={xy} strokeColor={c.accentFill} strokeWidth={3} lineDashPattern={[8, 6]} />
    {points.map((p, i) => <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lng }} title={p.name}><View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.fill, borderWidth: 2, borderColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onFill, fontWeight: '700' }}>{i + 1}</Text></View></Marker>)}
  </MapView>;
}
