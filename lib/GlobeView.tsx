// 可以旋轉的地球。GlobeArt 只負責畫;Globe 加上手勢、放大、圖釘與「出發」。
import { Text } from './Txt';
import { tr, tx, canonHits, comma, landName, townIn } from './i18n.ts';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, TextInput, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useIsFocused } from 'expo-router';
import Pin from 'lucide-react-native/icons/map-pin';
import Search from 'lucide-react-native/icons/search';
import World from 'lucide-react-native/icons/earth';
import Go from 'lucide-react-native/icons/arrow-right';
import { arcPath, between, countries, countryAt, dragBy, findSpots, fitZoom, flyAt, gridPath, mainTown, nearestTown, pathOf, project, spotAt, towns, unproject, wrap, type LL, type Spot, type View as V } from './globe.ts';
import { buzz } from './haptics';
import { B, Btn, IconBtn, M, Sheet, useC } from './ui';

const SEA = '#E8EBE8', LAND = '#A9B4AC', EDGE = '#F6F8F6';
export type Arc = { from: LL; to: LL; at: number; pos?: LL | null };
/** 畫出某個視角的地球。moving 時省略文字與細節 */
export function GlobeArt({ v, w, h, pick, labels, arc, base }: { v: V; w: number; h: number; pick?: string | null; labels?: boolean; arc?: Arc | null; base: number }) {
  const c = useC(), fine = v.k > base * 2.4, whole = v.k < Math.hypot(w, h) / 2 + 40;
  const land = useMemo(() => { const all = countries(); return { rest: pathOf(all.flatMap((n) => (n.a === pick ? [] : fine ? n.high : n.low)), v, w, h), on: pick ? pathOf(all.find((n) => n.a === pick)?.high ?? [], v, w, h) : '' }; }, [v.lat, v.lng, v.k, w, h, pick, fine]);
  const names = useMemo(() => {
    if (!labels) return []; const p = project(v, w, h), out: { x: number; y: number; t: string }[] = [], put = (x: number, y: number, t: string, half: number) => { if (x < 8 + half || y < 26 || x > w - 8 - half || y > h - 6 || Math.abs(x - w / 2) < half + 22 && y > h / 2 - 56 && y < h / 2 + 30 || out.some((o) => Math.abs(o.x - x) < half + o.t.length * (/[a-z]/i.test(o.t) ? 4 : 7) + 6 && Math.abs(o.y - y) < 24)) return; out.push({ x, y, t }); };
    const deg = v.k * 0.01745; // 每一度幾個像素
    for (const t of towns()) { if (out.length > 13) break; if (t.r > (deg > 90 ? 9 : deg > 45 ? 7 : deg > 22 ? 5 : deg > 9 ? 3 : 0) || Math.abs(t.lat - v.lat) * deg > h) continue; const q = p(t.lat, t.lng); if (q.z > 0.2) { const n = townIn(t.name, t.a); put(q.x, q.y, n, n.length * (/[a-z\u3130-\u318f\uac00-\ud7a3]/i.test(n) ? (/[a-z]/i.test(n) ? 4 : 6.5) : 7)); }; }
    return out;
  }, [labels, v.lat, v.lng, v.k, w, h]);
  const plane = arc ? (() => { const p = project(v, w, h), a = arc.pos ?? between(arc.from, arc.to, arc.at), b = between(arc.from, arc.to, Math.min(1, arc.at + 0.02)), z = between(arc.from, arc.to, Math.max(0, arc.at - 0.02)), q = p(a.lat, a.lng), e = p(b.lat, b.lng), s = p(z.lat, z.lng); return { ...q, deg: (Math.atan2(e.y - s.y, e.x - s.x) * 180) / Math.PI }; })() : null;
  const ends = arc ? [arc.from, arc.to].map((x) => project(v, w, h)(x.lat, x.lng)) : [];
  return (
    <Svg width={w} height={h} pointerEvents="none">
      <Defs><RadialGradient id="sea" cx="38%" cy="30%" r="75%"><Stop offset="0" stopColor="#FFFFFF" /><Stop offset="0.6" stopColor={SEA} /><Stop offset="1" stopColor="#C6CCC7" /></RadialGradient>
        <RadialGradient id="halo" cx="50%" cy="50%" r="50%"><Stop offset="0.86" stopColor="#FFFFFF" stopOpacity={0.95} /><Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} /></RadialGradient></Defs>
      {whole ? <><Circle cx={w / 2} cy={h / 2} r={v.k * 1.13} fill="url(#halo)" /><Circle cx={w / 2} cy={h / 2} r={v.k} fill="url(#sea)" stroke="#FFFFFF" strokeWidth={1.5} /></> : <Rect width={w} height={h} fill={SEA} />}
      <Path d={gridPath(v, w, h)} stroke="#7C877F" strokeOpacity={0.16} strokeWidth={1} fill="none" />
      <Path d={land.rest} fill={LAND} stroke={EDGE} strokeWidth={fine ? 1 : 0.6} strokeLinejoin="round" />
      {land.on ? <Path d={land.on} fill={c.fill} stroke={EDGE} strokeWidth={1} strokeLinejoin="round" /> : null}
      {arc && <><Path d={arcPath(arc.from, arc.to, v, w, h)} stroke={c.ink} strokeOpacity={0.45} strokeWidth={2} strokeDasharray="3 6" fill="none" /><Path d={arcPath(arc.from, arc.to, v, w, h, 0, arc.at)} stroke={c.fill} strokeWidth={3} strokeLinecap="round" fill="none" />
        {ends.map((q, i) => q.z > 0 && <Circle key={i} cx={q.x} cy={q.y} r={5} fill="#FFFFFF" stroke={c.fill} strokeWidth={2.5} />)}
        {plane && plane.z > 0 && <G transform={`translate(${plane.x} ${plane.y}) rotate(${plane.deg})`}><Circle r={15} fill={c.accentFill} /><Path d="M11 0C11 -1.3 9.6 -2 8 -2H3L-2.500 -9H-5L-2.300 -2H-6.500L-8.500 -4.500H-10.300L-9 0L-10.300 4.500H-8.500L-6.500 2H-2.300L-5 9H-2.500L3 2H8C9.600 2 11 1.300 11 0Z" fill={c.onAccent} /></G>}</>}
      {names.map((n) => { const on = pick && land.on; return <G key={n.t + n.x}><Circle cx={n.x} cy={n.y} r={2.5} fill={c.ink} stroke={EDGE} strokeWidth={1} /><SvgText x={n.x} y={n.y - 8} fontSize={13} fontWeight="700" fill={c.ink} stroke={EDGE} strokeWidth={on ? 4 : 3} textAnchor="middle">{n.t}</SvgText><SvgText x={n.x} y={n.y - 8} fontSize={13} fontWeight="700" fill={c.ink} textAnchor="middle">{n.t}</SvgText></G>; })}
    </Svg>
  );
}

const HOME: LL = { lat: 18, lng: 125 };
/** 首頁的地球:轉動、點國家放大、移動地圖讓圖釘對準、停下來後按「出發」 */
export function Globe({ onDepart, busy }: { onDepart: (s: Spot) => void; busy?: boolean }) {
  const c = useC(), focused = useIsFocused(), [size, setSize] = useState({ w: 0, h: 0 }), base = Math.max(90, Math.min(size.w * 0.5, size.h * 0.5) - 22);
  const cur = useRef<V>({ ...HOME, k: 0 }), [, tick] = useState(0), draw = () => tick((n) => n + 1);
  const [zoomed, setZoomed] = useState(false), [pick, setPick] = useState<string | null>(null), [spot, setSpot] = useState<Spot | null>(null), [rest, setRest] = useState(true), [find, setFind] = useState(false), [touched, setTouched] = useState(false), [still, setStill] = useState(false);
  const Q = useRef({ size, base, zoomed, still, raf: 0, wait: undefined as ReturnType<typeof setTimeout> | undefined, from: cur.current, vx: 0, vy: 0, at: 0, two: null as null | { d: number; k: number }, moved: false }); Object.assign(Q.current, { size, base, zoomed, still });
  const lift = useRef(new Animated.Value(0)).current;
  if (size.w && !cur.current.k) cur.current = { ...HOME, k: base };
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); return () => { cancelAnimationFrame(Q.current.raf); clearTimeout(Q.current.wait); }; }, []);
  useEffect(() => { if (size.w && !zoomed) { cur.current = { ...cur.current, k: base }; draw(); } }, [base, zoomed]);

  const stop = () => { cancelAnimationFrame(Q.current.raf); clearTimeout(Q.current.wait); };
  const moving = () => { clearTimeout(Q.current.wait); setRest(false); setSpot(null); };
  /** 畫面不再移動一小段時間後,才判斷地點並出現「出發」 */
  const settle = useCallback(() => { clearTimeout(Q.current.wait); Q.current.wait = setTimeout(() => { setRest(true); if (!Q.current.zoomed) return; const s = spotAt(cur.current); setSpot(s); setPick(s?.a ?? null); if (s) buzz.near(); }, 260); }, []);
  const fly = useCallback((to: V, zoom: boolean) => {
    stop(); setTouched(true); setRest(false); setSpot(null); setZoomed(zoom); Q.current.zoomed = zoom; const a = cur.current, t0 = Date.now(), ms = Q.current.still ? 0 : 1150;
    const step = () => { const t = ms ? Math.min(1, (Date.now() - t0) / ms) : 1; cur.current = flyAt(a, to, t); draw(); if (t < 1) Q.current.raf = requestAnimationFrame(step); else settle(); }; step();
  }, [settle]);
  const goTo = useCallback((a: string | null, at: LL) => { const q = Q.current; setPick(a); buzz.pick(); fly({ lat: at.lat, lng: at.lng, k: a ? fitZoom(a, at, q.size.w, q.size.h, q.base) : q.base * 10 }, true); }, [fly]);
  const home = () => { setPick(null); fly({ lat: Math.max(-35, Math.min(45, cur.current.lat)), lng: cur.current.lng, k: base }, false); };

  // 還沒碰過時慢慢自轉;離開首頁就停
  useEffect(() => {
    if (!focused || touched || still || !size.w) return; let id = 0, last = 0, first = 0;
    const spin = (t: number) => { first ||= t; if (t - first > 45_000) return; // 放著不動就停下來,省電
      if (t - last > 32) { cur.current = { ...cur.current, lng: wrap(cur.current.lng - Math.min(60, last ? t - last : 32) * 0.006) }; last = t; draw(); } id = requestAnimationFrame(spin); };
    id = requestAnimationFrame(spin); return () => cancelAnimationFrame(id);
  }, [focused, touched, still, size.w]);
  useEffect(() => { Animated.spring(lift, { toValue: zoomed && !rest ? 1 : 0, useNativeDriver: false, speed: 24, bounciness: 9 }).start(); }, [zoomed, rest]);

  const tapRef = useRef((_x: number, _y: number) => {}); tapRef.current = (x, y) => {
    const v = cur.current, p = unproject(v, size.w, size.h, x, y); if (!p) return settle();
    if (zoomed) return fly({ ...p, k: v.k }, true); // 已經放大:點哪裡,圖釘就到哪裡
    const n = countryAt(p.lat, p.lng), near = nearestTown(p, null, (26 / v.k) * 6371), a = n && n.a !== 'AQ' ? n.a : near?.t.a ?? null; if (!a) return settle();
    goTo(a, mainTown(a, p));
  };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { stop(); setTouched(true); const q = Q.current; Object.assign(q, { from: cur.current, vx: 0, vy: 0, at: Date.now(), two: null, moved: false }); },
    onPanResponderMove: (e, g) => {
      const q = Q.current, t = e.nativeEvent.touches;
      if (t && t.length > 1) { // 兩指縮放
        const d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) || 1; if (!q.two) q.two = { d, k: cur.current.k };
        const k = Math.max(q.base, Math.min(q.base * 60, (q.two.k * d) / q.two.d)); if (!q.moved) { q.moved = true; moving(); } cur.current = { ...cur.current, k }; const z = k > q.base * 1.5; if (z !== q.zoomed) { q.zoomed = z; setZoomed(z); if (!z) setPick(null); } draw(); return;
      }
      if (q.two) { q.two = null; q.from = dragBy(cur.current, -g.dx, -g.dy); }
      if (!q.moved) { if (Math.hypot(g.dx, g.dy) < 6) return; q.moved = true; moving(); }
      const soft = q.zoomed ? 1 : 0.9; cur.current = { ...dragBy({ ...q.from, k: cur.current.k }, g.dx * soft, g.dy * soft), k: cur.current.k }; q.vx = g.vx; q.vy = g.vy; q.at = Date.now(); draw();
    },
    onPanResponderRelease: (e, g) => {
      const q = Q.current; if (!q.moved) return tapRef.current(e.nativeEvent.locationX, e.nativeEvent.locationY);
      let vx = Date.now() - q.at < 80 ? g.vx * 16 : 0, vy = Date.now() - q.at < 80 ? g.vy * 16 : 0; if (q.still || q.two) vx = vy = 0; // 放手後的慣性
      const glide = () => { vx *= 0.93; vy *= 0.93; if (Math.hypot(vx, vy) < 0.35) return settle(); cur.current = { ...dragBy(cur.current, vx, vy) }; draw(); q.raf = requestAnimationFrame(glide); }; glide();
    },
    onPanResponderTerminate: () => settle(),
  })).current;
  const wheel = (e: any) => { const q = Q.current; stop(); setTouched(true); moving(); const k = Math.max(q.base, Math.min(q.base * 60, cur.current.k * Math.exp(-e.deltaY * 0.0022))); cur.current = { ...cur.current, k }; const z = k > q.base * 1.5; if (z !== q.zoomed) { q.zoomed = z; setZoomed(z); if (!z) setPick(null); } draw(); settle(); };

  const v = cur.current, w = size.w, h = size.h;
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (height > 60) setSize({ w: width, h: height }); }}>
      {w > 0 && <>
        <View {...pan.panHandlers} {...(Platform.OS === 'web' ? { onWheel: wheel } : null)} accessible role="img" aria-label={tr('地球。拖動可以旋轉，點國家或地區會放大')} style={[{ width: w, height: h }, Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'grab', userSelect: 'none' } as object) : null]}>
          <GlobeArt v={v} w={w} h={h} pick={pick} labels={zoomed && rest} base={base} />
        </View>
        {zoomed && <View pointerEvents="none" aria-label={tr('地圖標')} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', width: 10, height: 5, borderRadius: 5, backgroundColor: 'rgba(20,23,21,0.35)' }} />
          <Animated.View style={{ marginBottom: 44, transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }] }}><Pin size={46} color={c.ink} fill={c.accentFill} strokeWidth={2} /></Animated.View>
        </View>}
        <View style={{ position: 'absolute', right: 10, top: 6, gap: 8 }}>
          <Round><IconBtn icon={Search} label="用名稱找地點" color={c.ink} onPress={() => setFind(true)} /></Round>
          {zoomed && <Round><IconBtn icon={World} label="回到整個地球" color={c.ink} onPress={home} /></Round>}
        </View>
        {!zoomed && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 8, alignItems: 'center' }}><M style={{ backgroundColor: 'rgba(255,255,255,0.86)', overflow: 'hidden', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3 }}>轉動地球，點一個國家或地區</M></View>}
        {zoomed && rest && <Rise still={still}>{spot
          ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.soft, borderRadius: 30, paddingLeft: 20, paddingRight: 6, paddingVertical: 6 }}><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.ink, fontSize: 19, lineHeight: 26, fontWeight: '800' }}>{spotName(spot)}</Text>{spot.country !== spot.name && <M style={{ lineHeight: 18 }}>{landName(spot.a ?? '', spot.country)}</M>}</View><Btn title="出發" icon={Go} busy={busy} onPress={() => onDepart(spot)} /></View>
          : <View style={{ backgroundColor: c.soft, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12 }}><Text style={{ color: c.ink, fontSize: 15, textAlign: 'center' }}>這裡離陸地太遠，把圖釘移到想去的地方</Text></View>}</Rise>}
      </>}
      {find && <FindSheet onClose={() => setFind(false)} onPick={(s) => { setFind(false); goTo(s.a, s); }} />}
    </View>
  );
}
const Round = ({ children }: { children: ReactNode }) => { const c = useC(); return <View style={{ backgroundColor: c.soft, borderRadius: 22 }}>{children}</View>; };
function Rise({ children, still }: { children: ReactNode; still: boolean }) {
  const a = useRef(new Animated.Value(still ? 1 : 0)).current; useEffect(() => { Animated.spring(a, { toValue: 1, useNativeDriver: false, speed: 18, bounciness: 9 }).start(); }, []);
  return <Animated.View style={{ position: 'absolute', left: 14, right: 14, bottom: 12, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }}>{children}</Animated.View>;
}
export const spotName = (s: Spot) => (s.name === s.country ? landName(s.a ?? '', s.country) : townIn(s.name, s.a));
/** 中、英、日、韓文都找得到 */
function look(q: string): Spot[] { const seen = new Set<string>(); return [...canonHits(q).flatMap((z) => findSpots(z, 3).filter((s) => s.name === z)), ...findSpots(q, 8)].filter((s) => { const k = s.name + s.a; return seen.has(k) ? false : !!seen.add(k); }).slice(0, 8); }
/** 不用手勢也能選:打國家或城市名稱 */
function FindSheet({ onClose, onPick }: { onClose: () => void; onPick: (s: Spot) => void }) {
  const c = useC(), [q, setQ] = useState(''), hits = useMemo(() => look(q), [q]);
  return <Sheet title="想去哪裡" onClose={onClose}>
    <TextInput aria-label={tr('國家或城市')} autoFocus value={q} onChangeText={setQ} placeholder={tr('例：冰島、京都、峇里島')} placeholderTextColor={c.mu} style={{ minHeight: 50, borderRadius: 14, backgroundColor: c.soft, color: c.ink, paddingHorizontal: 16, fontSize: 16, marginBottom: 10 }} />
    <View style={{ minHeight: 230 }}>{hits.map((s) => <Pressable key={s.name + s.a} role="button" aria-label={`${spotName(s)}${comma()}${landName(s.a ?? '', s.country)}`} onPress={() => onPick(s)} style={{ minHeight: 50, justifyContent: 'center', borderBottomWidth: 1, borderColor: c.line }}><B>{spotName(s)}</B>{s.country !== s.name && <M>{landName(s.a ?? '', s.country)}</M>}</Pressable>)}
      {!!q.trim() && !hits.length && <M style={{ paddingVertical: 14, fontSize: 15 }}>{tx`找不到「${q.trim()}」。換個寫法，或直接在地球上點選。`}</M>}</View>
  </Sheet>;
}
