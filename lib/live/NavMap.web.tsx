// 試用版的導航地圖:沒有街道圖資,畫示意的街區、路線與附近景點;操作方式和手機版相同
import { tr } from '../i18n.ts';
import { useMemo, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useC } from '../ui';
import type { NavMapProps } from './NavMap';
export const REAL = false;
export function NavMap({ line, done, me, to, from, follow, onFree, pad, title, marks, dash }: NavMapProps) {
  const c = useC(), [s, setS] = useState({ w: 0, h: 0 }), [pan, setPan] = useState({ x: 0, y: 0 }), was = useRef(pan), free = useRef(onFree); free.current = onFree;
  const p = useMemo(() => PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false, onPanResponderGrant: () => { setPan((v) => (was.current = v)); }, onPanResponderMove: (_e, g) => { if (Math.hypot(g.dx, g.dy) > 5) { free.current(); setPan({ x: was.current.x + g.dx, y: was.current.y + g.dy }); } } }), []);
  const pts = line.length ? line : ([from, to].filter(Boolean) as { lat: number; lng: number }[]), k0 = Math.cos(((pts[0]?.lat ?? 35) * Math.PI) / 180), view = { w: s.w, h: Math.max(120, s.h - pad.top - pad.bottom) };
  const box = pts.length ? { a: Math.min(...pts.map((q) => q.lat)), b: Math.max(...pts.map((q) => q.lat)), l: Math.min(...pts.map((q) => q.lng)), r: Math.max(...pts.map((q) => q.lng)) } : { a: 0, b: 0, l: 0, r: 0 };
  const all = Math.min((view.w - 90) / Math.max((box.r - box.l) * k0, 0.0008), (view.h - 90) / Math.max(box.b - box.a, 0.0008)), z = follow && me ? Math.max(all, Math.min(90000, all * 3.2)) : all; // 每一緯度幾個像素
  const mid = follow && me ? me : { lat: (box.a + box.b) / 2, lng: (box.l + box.r) / 2 }, off = follow ? { x: 0, y: 0 } : pan, cy = pad.top + view.h * (follow && me ? 0.62 : 0.5);
  const X = (q: { lng: number }) => s.w / 2 + (q.lng - mid.lng) * k0 * z + off.x, Y = (q: { lat: number }) => cy - (q.lat - mid.lat) * z + off.y, d = (l: { lat: number; lng: number }[]) => l.map((q, i) => `${i ? 'L' : 'M'}${X(q).toFixed(1)} ${Y(q).toFixed(1)}`).join('');
  // 示意街區:跟著路線起點對齊的斜格線,移動時才有速度感
  const o = pts[0] ?? mid, g = 74, ox = X(o), oy = Y(o), rows = Math.ceil(Math.hypot(s.w, s.h) / g) + 2, road = (deg: number, w: number, skip: number) => { const a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), n0 = Math.round((-(ox - s.w / 2) * -uy + -(oy - s.h / 2) * ux) / g); let t = ''; for (let i = -rows; i <= rows; i++) { const n = n0 + i; if (skip && n % skip) continue; const px = ox - uy * n * g, py = oy + ux * n * g; t += `M${(px - ux * 1600).toFixed(0)} ${(py - uy * 1600).toFixed(0)}L${(px + ux * 1600).toFixed(0)} ${(py + uy * 1600).toFixed(0)}`; } return <Path key={deg + '/' + w} d={t} stroke="#FFFFFF" strokeWidth={w} />; };
  const seen: { x: number; y: number }[] = [];
  return <View {...p.panHandlers} role="img" aria-label={tr(title)} onLayout={(e) => setS({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={[{ flex: 1, backgroundColor: '#E6E9E6', overflow: 'hidden' }, { touchAction: 'none', userSelect: 'none' } as object]}>
    {s.w > 0 && <Svg width={s.w} height={s.h} pointerEvents="none">
      <Rect width={s.w} height={s.h} fill="#E6E9E6" />{road(-20, 7, 0)}{road(70, 7, 0)}{road(-20, 17, 4)}{road(70, 17, 4)}
      {marks?.map((m) => { const x = X(m), y = Y(m); if (x < 30 || y < pad.top || x > s.w - 30 || y > s.h - pad.bottom || (to && Math.hypot(x - X(to), y - Y(to)) < 50) || seen.some((q) => Math.abs(q.x - x) < 92 && Math.abs(q.y - y) < 26)) return null; seen.push({ x, y }); return <G key={m.name}><Circle cx={x} cy={y} r={4} fill="#505752" /><SvgText x={x} y={y - 9} fontSize={13} fontWeight="600" fill="#505752" stroke="#E6E9E6" strokeWidth={3} textAnchor="middle">{tr(m.name)}</SvgText><SvgText x={x} y={y - 9} fontSize={13} fontWeight="600" fill="#505752" textAnchor="middle">{tr(m.name)}</SvgText></G>; })}
      {line.length > 1 && <><Path d={d(line)} stroke="#FFFFFF" strokeWidth={dash ? 0 : 13} strokeLinecap="round" strokeLinejoin="round" fill="none" /><Path d={d(line)} stroke={c.fill} strokeWidth={dash ? 5 : 8} strokeDasharray={dash ? "2 13" : undefined} strokeLinecap="round" strokeLinejoin="round" fill="none" /></>}
      {done.length > 1 && <Path d={d(done)} stroke="#9DA9A1" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />}
      {to && <G transform={`translate(${X(to)} ${Y(to)})`}><Circle r={19} fill={c.accentFill} stroke="#FFFFFF" strokeWidth={3} /><Path d="M-5 9V-9H6L3 -4.500L6 0H-5" fill={c.onAccent} stroke={c.onAccent} strokeWidth={2} strokeLinejoin="round" /></G>}
      {me && <G transform={`translate(${X(me)} ${Y(me)}) rotate(${me.heading ?? 0})`}><Circle r={30} fill={c.fill} opacity={0.18} /><Circle r={19} fill={c.fill} stroke="#FFFFFF" strokeWidth={4} /><Path d="M0 -10L7 8L0 4.500L-7 8Z" fill={c.onFill} /></G>}
    </Svg>}
  </View>;
}
