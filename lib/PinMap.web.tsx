// 網頁試用版:內建城市畫 OpenStreetMap 的街道,其他地方畫「以內建景點當參考點」的示意地圖。操作方式和手機版相同。
import { tr, tx } from './i18n.ts';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import MapPin from 'lucide-react-native/icons/map-pin';
import Plus from 'lucide-react-native/icons/plus';
import Minus from 'lucide-react-native/icons/minus';
import type { PinMapProps } from './PinMap';
import { cityNear, drawStreets, LAND, streetsOf, type Streets } from './live/streets.web';
import { IconBtn, useC } from './ui';

export const MAP_NOTE = '試用版只有部分城市畫得出街道；手機版會顯示真正的地圖';
export function PinMap({ start, focus, marks, onMove }: PinMapProps) {
  const c = useC(), [size, setSize] = useState({ w: 360, h: 320 }), [pos, setPos] = useState(start), [z, setZ] = useState(3200); // z:每經度幾個像素
  const cv = useRef<HTMLCanvasElement | null>(null), [map, setMap] = useState<Streets | null>(null), city = cityNear(pos); useEffect(() => { let ok = true; if (city) streetsOf(city).then((r) => { if (ok) setMap(r); }); else setMap(null); return () => { ok = false; }; }, [city]);
  const live = useRef({ pos, z, size, onMove }); live.current = { pos, z, size, onMove };
  const from = useRef(pos), go = (p: { lat: number; lng: number }) => { const q = { lat: Math.max(-85, Math.min(85, p.lat)), lng: ((p.lng + 540) % 360) - 180 }; setPos(q); live.current.onMove(q.lat, q.lng); };
  useEffect(() => { if (focus) { setZ((v) => Math.max(v, 6400)); go(focus); } }, [focus]);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { from.current = live.current.pos; },
    onPanResponderMove: (_e, g) => { const { z: s } = live.current, k = Math.cos((from.current.lat * Math.PI) / 180); if (Math.abs(g.dx) + Math.abs(g.dy) > 5) go({ lat: from.current.lat + g.dy / (s / k), lng: from.current.lng - g.dx / s }); },
    onPanResponderRelease: (e, g) => { // 輕點:把那個點移到中央
      if (Math.abs(g.dx) + Math.abs(g.dy) > 5) return;
      const { z: s, size: sz } = live.current, k = Math.cos((from.current.lat * Math.PI) / 180), x = e.nativeEvent.locationX, y = e.nativeEvent.locationY;
      go({ lat: from.current.lat - (y - sz.h / 2) / (s / k), lng: from.current.lng + (x - sz.w / 2) / s });
    },
  }), []);
  const k = Math.cos((pos.lat * Math.PI) / 180), kmPx = z / (111.32 * k), X = (lng: number) => size.w / 2 + (lng - pos.lng) * z, Y = (lat: number) => size.h / 2 - (lat - pos.lat) * (z / k);
  const unit = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find((u) => u * kmPx > 50) ?? 100, step = unit * kmPx, ox = (((X(0) % step) + step) % step), oy = (((Y(0) % step) + step) % step);
  useEffect(() => { // 街道
    const el = cv.current, g = el?.getContext('2d'); if (!el || !g) return; const d = Math.min(2, window.devicePixelRatio || 1), { w, h } = size; if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = LAND; g.fillRect(0, 0, w, h); const m = (111320 * k) / z; if (map) drawStreets(g, map, { x: X(map.lng0), y: Y(map.lat0), sx: z / (111320 * map.k), m, w, h });
  }, [map, pos.lat, pos.lng, z, size.w, size.h]);
  const shown: { x: number; y: number }[] = [];
  return (
    <View style={{ flex: 1, minHeight: 200, overflow: 'hidden', backgroundColor: LAND }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <View {...pan.panHandlers} aria-label={tr('標點地圖')} style={[{ flex: 1 }, { touchAction: 'none', cursor: 'grab', userSelect: 'none' } as object]}>
        {map && createElement('canvas', { ref: cv, 'aria-hidden': true, style: { position: 'absolute', left: 0, top: 0, width: size.w, height: size.h, pointerEvents: 'none' } })}
        <Svg width={size.w} height={size.h} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
          {!map && Array.from({ length: Math.ceil(size.w / step) + 1 }, (_, i) => <Line key={'v' + i} x1={ox + i * step} x2={ox + i * step} y1={0} y2={size.h} stroke={c.line} />)}
          {!map && Array.from({ length: Math.ceil(size.h / step) + 1 }, (_, i) => <Line key={'h' + i} y1={oy + i * step} y2={oy + i * step} x1={0} x2={size.w} stroke={c.line} />)}
          {marks.map((m) => {
            const x = X(m.lng), y = Y(m.lat); if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) return null;
            const label = !shown.some((s) => Math.abs(s.x - x) < 84 && Math.abs(s.y - y) < 20); if (label) shown.push({ x, y });
            return [<Circle key={m.name + 'c'} cx={x} cy={y} r={6} fill={c.fill} stroke={c.card} strokeWidth={2} />, label ? <SvgText key={m.name + 't'} x={x} y={y - 11} fontSize={13} fontWeight="600" fill={c.ink} textAnchor="middle">{tr(m.name)}</SvgText> : null];
          })}
          <Path d={`M14 ${size.h - 18}v5h${step}v-5`} stroke={c.mu} strokeWidth={2} fill="none" /><SvgText x={14} y={size.h - 24} fontSize={12} fill={c.mu}>{unit < 1 ? tx`${unit * 1000} 公尺` : tx`${unit} 公里`}{map ? ' · © OpenStreetMap' : ''}</SvgText>
        </Svg>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><View style={{ marginBottom: 40 }}><MapPin size={44} color={c.ink} fill={c.accentFill} /></View></View>
      <View style={{ position: 'absolute', right: 10, bottom: 10, backgroundColor: c.card, borderRadius: 12, borderWidth: 1, borderColor: c.line }}><IconBtn icon={Plus} label="放大" onPress={() => setZ(Math.min(60000, z * 1.7))} /><IconBtn icon={Minus} label="縮小" onPress={() => setZ(Math.max(300, z / 1.7))} /></View>
    </View>
  );
}
