// 手機版標點地圖:像叫車 App 一樣,固定中央圖釘、移動地圖來選位置。
import { tr } from './i18n.ts';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import MapPin from 'lucide-react-native/icons/map-pin';
import { useC } from './ui';

export type Mark = { name: string; lat: number; lng: number };
export type PinMapProps = { start: { lat: number; lng: number }; focus: { lat: number; lng: number; k: number } | null; marks: Mark[]; onMove: (lat: number, lng: number) => void };
export const MAP_NOTE = '移動地圖，讓圖釘對準位置';
export function PinMap({ start, focus, marks, onMove }: PinMapProps) {
  const c = useC(), ref = useRef<MapView>(null), touched = useRef(false), D = 0.012; // 使用者真的碰過地圖才更新位置,避免地圖初始化或鍵盤改變大小時誤改
  useEffect(() => { if (focus) { touched.current = true; ref.current?.animateToRegion({ latitude: focus.lat, longitude: focus.lng, latitudeDelta: D / 2, longitudeDelta: D / 2 }, 350); } }, [focus]);
  return (
    <View style={{ flex: 1 }} onTouchStart={() => { touched.current = true; }}>
      <MapView ref={ref} style={{ flex: 1 }} showsUserLocation showsPointsOfInterests initialRegion={{ latitude: start.lat, longitude: start.lng, latitudeDelta: D, longitudeDelta: D }}
        onPress={(e) => { const p = e.nativeEvent.coordinate; ref.current?.animateCamera({ center: p }, { duration: 250 }); }}
        onPanDrag={() => { touched.current = true; }} onRegionChangeComplete={(r) => { if (touched.current) onMove(r.latitude, r.longitude); }}>
        {marks.map((m) => <Marker key={m.name + m.lat} coordinate={{ latitude: m.lat, longitude: m.lng }} title={tr(m.name)} pinColor={c.brand} />)}
      </MapView>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><View style={{ marginBottom: 40 }}><MapPin size={44} color={c.ink} strokeWidth={2} fill={c.accentFill} /></View></View>
    </View>
  );
}
