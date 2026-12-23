// 今日大地圖(手機版):真正的街道圖,依順序標出今天每一站
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { tr } from '../i18n.ts';
import { Text } from '../Txt';
import { useC } from '../ui';
import { GRAY, type BigMapProps } from './mapStyle';

const at = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng });
export function BigMap({ spots, path, center, on, onPick, pad, title }: BigMapProps) {
  const c = useC(), ref = useRef<MapView>(null), ready = useRef(false), [fresh, setFresh] = useState(true), first = spots[0] ?? center ?? { lat: 25.04, lng: 121.56 }, line = path.map(at), key = spots.map((s) => s.key).join();
  const view = () => {
    if (!ready.current) return; const s = spots.find((x) => x.key === on);
    if (s) ref.current?.animateCamera({ center: at(s), zoom: 16.2, altitude: 1400, pitch: 0 }, { duration: 450 });
    else if (line.length > 1) ref.current?.fitToCoordinates(line, { edgePadding: { top: 70, bottom: 60, left: 60, right: 60 }, animated: false });
    else ref.current?.animateCamera({ center: at(first), zoom: spots.length ? 15 : 12.5, altitude: spots.length ? 2600 : 16000 }, { duration: 0 });
  };
  useEffect(view, [on, key]);
  useEffect(() => { setFresh(true); const t = setTimeout(() => setFresh(false), 900); return () => clearTimeout(t); }, [on, key]); // 標記畫好後就停止重畫,拖動才順
  return <MapView ref={ref} style={{ flex: 1 }} onMapReady={() => { ready.current = true; view(); }} accessibilityLabel={tr(title)} userInterfaceStyle="light" mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'} customMapStyle={Platform.OS === 'android' ? GRAY : undefined} showsUserLocation showsMyLocationButton={false} showsCompass={false} toolbarEnabled={false} mapPadding={{ top: pad.top, bottom: pad.bottom, left: 0, right: 0 }} initialRegion={{ ...at(first), latitudeDelta: 0.06, longitudeDelta: 0.06 }}>
    {line.length > 1 && <Polyline coordinates={line} strokeColor="#FFFFFF" strokeWidth={9} lineCap="round" lineJoin="round" />}
    {line.length > 1 && <Polyline coordinates={line} strokeColor={c.fill} strokeWidth={4} lineDashPattern={[10, 9]} lineCap="round" lineJoin="round" />}
    {spots.map((s) => { const hit = s.key === on; return <Marker key={s.key} coordinate={at(s)} anchor={{ x: 0.5, y: 0.5 }} zIndex={hit ? 99 : 50 - s.n} tracksViewChanges={fresh} onPress={() => onPick(s.key)} title={tr(s.name)}>
      <View style={{ minWidth: hit ? 46 : 38, paddingHorizontal: s.tag.length > 2 ? 7 : 0, height: hit ? 46 : 38, borderRadius: 23, backgroundColor: hit ? c.accentFill : s.done ? '#8B958D' : c.night, borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: hit ? c.onAccent : '#FFFFFF', fontSize: (hit ? 19 : 16) - (s.tag.length > 2 ? 3 : 0), fontWeight: '800' }}>{s.tag}</Text></View></Marker>; })}
  </MapView>;
}
