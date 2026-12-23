// 今日大地圖(網頁試用版):用 OpenStreetMap 的街道自己畫,可以拖動和縮放
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Plus from 'lucide-react-native/icons/plus';
import Minus from 'lucide-react-native/icons/minus';
import { placesOf } from '@/data/places.ts';
import { tr, tx } from '../i18n.ts';
import { Text } from '../Txt';
import { IconBtn, useC } from '../ui';
import type { BigMapProps } from './mapStyle';
import { LAND, drawGrid, drawStreets, streetsOf, type Streets } from './streets.web';

type Cam = { lat: number; lng: number; m: number }; // m:一個像素幾公尺
export function BigMap({ spots, path, still, city, center, on, onPick, pad, title }: BigMapProps) {
  const c = useC(), box = useRef<HTMLElement | null>(null), cv = useRef<HTMLCanvasElement | null>(null), [size, setSize] = useState({ w: 0, h: 0 }), [cam, setCam] = useState<Cam | null>(null), [map, setMap] = useState<Streets | null | undefined>(undefined);
  const live = useRef({ cam, size }); live.current = { cam, size };
  const key = spots.map((s) => s.key).join(), marks = useMemo(() => placesOf(city), [city]);
  useEffect(() => { let ok = true; streetsOf(city).then((r) => { if (ok) setMap(r); }); return () => { ok = false; }; }, [city]);
  const move = (f: (v: Cam) => Cam) => setCam((v) => { if (!v) return v; const n = f(v); return { lat: Math.max(-80, Math.min(80, n.lat)), lng: n.lng, m: Math.max(0.8, Math.min(400, n.m)) }; });
  // 一開始把今天每一站都放進畫面;點了某一站就移過去
  useEffect(() => {
    const { w, h } = size; if (!w || !h) return; const mid = (pad.top - pad.bottom) / 2, shift = (lat: number, m: number) => lat + (mid * m) / 110540, s = spots.find((x) => x.key === on);
    if (s) { const m = Math.min(live.current.cam?.m ?? 4, 4); return setCam({ lat: shift(s.lat, m), lng: s.lng, m }); }
    if (!spots.length) return setCam(center ? { lat: shift(center.lat, 16), lng: center.lng, m: 16 } : null);
    const la = spots.map((x) => x.lat), lo = spots.map((x) => x.lng), a = (Math.min(...la) + Math.max(...la)) / 2, o = (Math.min(...lo) + Math.max(...lo)) / 2, k = Math.cos((a * Math.PI) / 180), W = Math.max(120, w - 130), H = Math.max(120, h - pad.top - pad.bottom - 110), m = Math.max(2.6, ((Math.max(...lo) - Math.min(...lo)) * 111320 * k) / W, ((Math.max(...la) - Math.min(...la)) * 110540) / H);
    setCam({ lat: shift(a, m), lng: o, m });
  }, [size.w, size.h, on, key, pad.top, pad.bottom]);
  // 拖動、雙指縮放、滾輪
  useEffect(() => {
    const el = box.current; if (!el || still) return; const pt = new Map<number, { x: number; y: number }>(); let gap = 0;
    const zoomAt = (x: number, y: number, r: number) => move((v) => { const { w, h } = live.current.size, m = Math.max(0.8, Math.min(400, v.m * r)), k = Math.cos((v.lat * Math.PI) / 180), dx = x - w / 2, dy = y - h / 2; return { m, lng: v.lng + (dx * (v.m - m)) / (111320 * k), lat: v.lat - (dy * (v.m - m)) / 110540 }; });
    const down = (e: PointerEvent) => { if ((e.target as HTMLElement).closest('[role=button]')) return; pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { el.setPointerCapture(e.pointerId); } catch { /* 測試工具的假指標沒有 id */ } gap = 0; };
    const go = (e: PointerEvent) => {
      const was = pt.get(e.pointerId); if (!was) return; const all = [...pt.values()], r = el.getBoundingClientRect();
      if (all.length === 1) { const dx = e.clientX - was.x, dy = e.clientY - was.y; move((v) => ({ ...v, lng: v.lng - (dx * v.m) / (111320 * Math.cos((v.lat * Math.PI) / 180)), lat: v.lat + (dy * v.m) / 110540 })); }
      pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (all.length === 2) { const [p, q] = [...pt.values()], d = Math.hypot(p.x - q.x, p.y - q.y); if (gap && d) zoomAt((p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top, gap / d); gap = d; }
    };
    const up = (e: PointerEvent) => { pt.delete(e.pointerId); gap = 0; }, wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004)); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', go); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', go); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); };
  }, []);
  const k = cam ? Math.cos((cam.lat * Math.PI) / 180) : 1, X = (lng: number) => (cam ? size.w / 2 + ((lng - cam.lng) * 111320 * k) / cam.m : 0), Y = (lat: number) => (cam ? size.h / 2 - ((lat - cam.lat) * 110540) / cam.m : 0);
  // 畫街道:越重要的路越粗,拉遠時省略小巷
  useEffect(() => {
    const el = cv.current, g = el?.getContext('2d'); if (!el || !g || !cam || !size.w) return;
    const id = requestAnimationFrame(() => {
      const d = Math.min(2, window.devicePixelRatio || 1), { w, h } = size; if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); }
      g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = LAND; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
      if (map) drawStreets(g, map, { x: X(map.lng0), y: Y(map.lat0), sx: k / map.k / cam.m, m: cam.m, w, h });
      else if (map === null) drawGrid(g, X(0), Y(0), w, h);
      // 今天的順序
      if (path.length > 1) { const p = new Path2D(); path.forEach((q, i) => (i ? p.lineTo(X(q.lng), Y(q.lat)) : p.moveTo(X(q.lng), Y(q.lat)))); g.strokeStyle = '#FFFFFF'; g.lineWidth = 9; g.stroke(p); g.setLineDash([9, 8]); g.strokeStyle = c.fill; g.lineWidth = 4; g.stroke(p); g.setLineDash([]); }
    });
    return () => cancelAnimationFrame(id);
  }, [cam, size, map, key, path]);
  const taken: { x: number; y: number; w: number }[] = [], clear = (x: number, y: number, w: number) => { if (taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 && Math.abs(t.y - y) < 26)) return false; taken.push({ x, y, w }); return true; }, wide = (s: string) => [...s].reduce((n, x) => n + (x > '\u2e80' ? 14 : 8), 0);
  spots.forEach((s) => taken.push({ x: X(s.lng), y: Y(s.lat), w: 44 })); const same = new Set(spots.map((s) => s.name)), seen = (x: number, y: number) => x > 10 && x < size.w - 10 && y > pad.top && y < size.h - pad.bottom;
  const near = cam && cam.m < 20 ? marks.filter((q) => !same.has(q.name) && seen(X(q.lng), Y(q.lat))).filter((q) => clear(X(q.lng), Y(q.lat) + 13, wide(tr(q.name)))) : [];
  const unit = cam ? [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((u) => u / cam.m > 48) ?? 100000 : 0;
  return <View ref={(n) => { box.current = n as unknown as HTMLElement | null; }} aria-label={tr(title)} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={[{ flex: 1, overflow: 'hidden', backgroundColor: LAND }, { touchAction: still ? 'auto' : 'none', cursor: still ? 'default' : 'grab', userSelect: 'none' } as object]}>
    {createElement('canvas', { ref: cv, 'aria-hidden': true, style: { position: 'absolute', left: 0, top: 0, width: size.w, height: size.h } })}
    {cam && near.map((q) => <View key={q.id} pointerEvents="none" style={{ position: 'absolute', left: X(q.lng) - 70, top: Y(q.lat) - 4, width: 140, alignItems: 'center' }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#7E8A81', borderWidth: 1.5, borderColor: '#FFFFFF' }} /><Text style={{ fontSize: 13, lineHeight: 17, fontWeight: '600', color: '#4C544E', textAlign: 'center', textShadow: '0 0 3px #FFFFFF, 0 0 3px #FFFFFF, 0 0 2px #FFFFFF' } as object}>{q.name}</Text></View>)}
    {cam && [...spots].sort((a, b) => Number(a.key === on) - Number(b.key === on) || b.n - a.n).map((s) => { const hit = s.key === on, x = X(s.lng), y = Y(s.lat), r = hit ? 23 : 19, name = tr(s.name), w = Math.min(170, wide(name) + 26), below = hit || clear(x, y + 38, w); return <View key={s.key} pointerEvents="box-none" style={{ position: 'absolute', left: x - 90, top: y - r, width: 180, alignItems: 'center', zIndex: hit ? 99 : 50 - s.n }}>
      <Pressable role="button" aria-label={tx`地圖第 ${s.tag} 站：${s.name}`} aria-pressed={hit} onPress={() => onPick(s.key)} hitSlop={6} style={{ minWidth: r * 2, paddingHorizontal: s.tag.length > 2 ? 7 : 0, height: r * 2, borderRadius: r, backgroundColor: hit ? c.accentFill : s.done ? '#8B958D' : c.night, borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(20,23,21,0.28)' }}><Text style={{ color: hit ? c.onAccent : '#FFFFFF', fontSize: (hit ? 19 : 16) - (s.tag.length > 2 ? 3 : 0), fontWeight: '800' }}>{s.tag}</Text></Pressable>
      {below && <View pointerEvents="none" style={{ marginTop: 3, maxWidth: 170, backgroundColor: '#FFFFFF', borderRadius: 11, paddingHorizontal: 9, paddingVertical: 2, boxShadow: '0 1px 5px rgba(20,23,21,0.18)' }}><Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 19, fontWeight: '700', color: c.ink }}>{name}</Text></View>}</View>; })}
    {cam && <View pointerEvents="none" style={{ position: 'absolute', left: 14, bottom: pad.bottom + 8 }}><View style={{ width: unit / cam.m, height: 6, borderWidth: 2, borderTopWidth: 0, borderColor: '#505752' }} /><Text style={{ fontSize: 12, color: '#3E4540' }}>{unit < 1000 ? tx`${unit} 公尺` : tx`${unit / 1000} 公里`}{map ? ' · © OpenStreetMap' : ''}</Text></View>}
    <View style={{ position: 'absolute', right: 12, bottom: pad.bottom + 10, backgroundColor: '#FFFFFF', borderRadius: 24, boxShadow: '0 2px 10px rgba(20,23,21,0.16)' }}><IconBtn icon={Plus} label="放大" onPress={() => move((v) => ({ ...v, m: v.m / 1.6 }))} /><IconBtn icon={Minus} label="縮小" onPress={() => move((v) => ({ ...v, m: v.m * 1.6 }))} /></View>
    {map === null && <Text style={{ position: 'absolute', alignSelf: 'center', top: pad.top + 8, fontSize: 13, color: '#3E4540', backgroundColor: '#FFFFFFDD', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 }}>試用版這裡沒有街道圖，手機版會顯示真正的地圖</Text>}
  </View>;
}
