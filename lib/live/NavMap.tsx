// 手機版導航地圖:真正的街道圖,鏡頭跟著人走
import { tr } from '../i18n.ts';
import { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import Arrow from 'lucide-react-native/icons/navigation-2';
import Flag from 'lucide-react-native/icons/flag';
import type { LL } from '../globe.ts';
import { GRAY } from './mapStyle';
import { useC } from '../ui';

export type NavMapProps = { line: LL[]; done: LL[]; me: (LL & { heading: number | null }) | null; to: LL | null; from: LL | null; follow: boolean; onFree: () => void; pad: { top: number; bottom: number }; title: string; dash?: boolean; marks?: { name: string; lat: number; lng: number }[] };
export const REAL = true;
const at = (p: LL) => ({ latitude: p.lat, longitude: p.lng });
export function NavMap({ line, done, me, to, from, follow, onFree, pad, title, dash }: NavMapProps) {
  const c = useC(), ref = useRef<MapView>(null), ready = useRef(false), start = me ?? from ?? line[0] ?? to ?? { lat: 25.04, lng: 121.56 };
  const view = () => { if (!ready.current) return; if (follow && me) ref.current?.animateCamera({ center: at(me), heading: me.heading ?? 0, pitch: 50, zoom: 17.5, altitude: 500 }, { duration: 900 }); else if (me) return; /* 導航中自己拖開地圖:不要拉回來 */ else if (line.length > 1) ref.current?.fitToCoordinates(line.map(at), { edgePadding: { top: 40, bottom: 40, left: 50, right: 50 }, animated: true }); else if (to) ref.current?.animateCamera({ center: at(to), zoom: 15, altitude: 2500 }, { duration: 500 }); };
  useEffect(view, [follow, me?.lat, me?.lng, line, to?.lat]);
  return <MapView ref={ref} style={{ flex: 1 }} onMapReady={() => { ready.current = true; view(); }} onPanDrag={onFree} accessibilityLabel={tr(title)} userInterfaceStyle="light" customMapStyle={Platform.OS === 'android' ? GRAY : undefined} showsCompass={false} showsPointsOfInterests={false} toolbarEnabled={false} mapPadding={{ top: pad.top, bottom: pad.bottom, left: 0, right: 0 }} initialRegion={{ ...at(start), latitudeDelta: 0.03, longitudeDelta: 0.03 }}>
    {line.length > 1 && <Polyline coordinates={line.map(at)} strokeColor="#FFFFFF" strokeWidth={dash ? 0 : 11} lineCap="round" lineJoin="round" />}
    {line.length > 1 && <Polyline coordinates={line.map(at)} strokeColor={c.fill} strokeWidth={dash ? 5 : 7} lineDashPattern={dash ? [10, 12] : undefined} lineCap="round" lineJoin="round" />}
    {done.length > 1 && <Polyline coordinates={done.map(at)} strokeColor="#9DA9A1" strokeWidth={7} lineCap="round" lineJoin="round" />}
    {to && <Marker coordinate={at(to)} anchor={{ x: 0.5, y: 0.5 }}><View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#FFFFFF' }}><Flag size={18} color={c.onAccent} fill={c.onAccent} /></View></Marker>}
    {me && <Marker coordinate={at(me)} anchor={{ x: 0.5, y: 0.5 }} flat rotation={me.heading ?? 0}><View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.fill, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}><Arrow size={20} color={c.onFill} fill={c.onFill} /></View></Marker>}
  </MapView>;
}
