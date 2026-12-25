// 可以旋轉的地球。GlobeArt 只負責畫;GlobeHost 把地球放在五個分頁的最底層,一直慢慢自轉;
// GlobeFront 放在「探索」裡,接手勢、放大、圖釘與「出發」。同一顆地球,換頁不會重畫或跳動。
import { Text } from './Txt';
import { tr, tx, canonHits, comma, landName, townIn } from './i18n.ts';
import { createContext, memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, PanResponder, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Pin from 'lucide-react-native/icons/map-pin';
import Plus from 'lucide-react-native/icons/plus';
import House from 'lucide-react-native/icons/house';
import X from 'lucide-react-native/icons/x';
import World from 'lucide-react-native/icons/earth';
import Go from 'lucide-react-native/icons/arrow-right';
import { arcPath, between, countries, countryAt, dragBy, farRings, findSpots, fitZoom, flyAt, gridPath, mainTown, nameOf, nearestTown, pathOf, project, spotAt, towns, unproject, wrap, type LL, type Ring, type Spot, type View as V } from './globe.ts';
import { hitMark, markOf, marks, seen, type Mark } from './landmarks.ts';
import { Badge, BADGE, Plate, Sight } from './Sight';
import { km } from './timeline.ts';
import { buzz } from './haptics';
import { LANDS, landOf, mix, part } from './hue.ts';
import { detail, drawTiles, HOLD, shapesVer } from './shapes';
import { EarthGL } from './EarthGL';
import { DestCard } from './components/DestCard';
import { B, Btn, FLOAT, IconBtn, M, R, S, Sheet, useC } from './ui';

/** 放大到幾倍時,衛星影像慢慢換成乾淨的地圖 */
const PLAIN = [11, 38] as const;
const SEA = '#E8EBE8', LAND = '#A9B4AC', EDGE = '#F6F8F6';
export type Arc = { from: LL; to: LL; at: number; pos?: LL | null };
/** 畫出某個視角的地球。moving 時省略文字與細節 */
export function GlobeArt({ v, w, h, pick, labels, arc, base, far, edge = [0, 0], hue = 0, sights, pinned, floor = Infinity, home, trail = NONE, real = 0, onMore }: { /** 精細的國界載入好了,請重畫 */ onMore?: () => void; /** 立體地球畫在下面了:1 就不畫球面和陸地,放大後才慢慢疊上清楚的國界 */ real?: number; /** 使用者住的城市 */ home?: LL | null; /** 選好的站,照順序 */ trail?: LL[]; /** 地標不畫到這個高度以下(導覽列後面) */ floor?: number; /** 主要城市的地標 */ sights?: boolean; /** 正中央有圖釘,那裡的地標先收起來(卡片上會畫) */ pinned?: boolean; /** 0 是白灰,1 是全彩 */ hue?: number; v: V; w: number; h: number; pick?: string | null; labels?: boolean; arc?: Arc | null; base: number; /** 背景自轉:用簡化的輪廓 */ far?: boolean; /** 上下被其他東西蓋住的高度,地名不放在那裡 */ edge?: [number, number] }) {
  const c = useC(), fine = v.k > base * 2.4, whole = v.k < Math.hypot(w, h) / 2 + 40, near = part(v.k / base, 2.2, 8), deep = part(v.k / base, ...PLAIN), flat = Math.max(1 - real, near * 0.42 + deep * 0.58), bare = real === 1 && near === 0; // 衛星影像放大會糊,所以國界接手
  const color = hue > 0, id = useId().replace(/[^\w-]/g, ''), sea = part(hue, 0, 0.55), end = part(hue, 0.45, 1); // 同一頁可能有兩顆地球,漸層的名字不能一樣
  const land = useMemo(() => {
    if (bare) return { rest: [], on: '', line: '', gap: [], own: '' };
    const g = !far && v.k > base * 2.2 ? detail(v, w, h, v.k / base, onMore) : null; if (g) { // 精細版:一格一格的,填色和線分開畫
      const d = drawTiles(g.l, v, w, h), sets = Array.from({ length: color ? LANDS.length : 1 }, () => ''), gap = sets.map(() => ''), me = pick ? HOLD[pick] ?? pick : null; for (const [a, x] of d.land) if (a !== me) sets[color ? landOf(a) : 0] += x; for (const [a, x] of d.seam) if (a !== me) gap[color ? landOf(a) : 0] += x;
      return { rest: sets, on: (me && d.land.get(me)) || '', line: d.line, gap, own: (me && d.seam.get(me)) || '' };
    }
    const sets = Array.from({ length: color ? LANDS.length : 1 }, () => [] as Ring[]), put = (a: string, l: readonly Ring[]) => sets[color ? landOf(a) : 0].push(...l);
    if (far) for (const x of farRings()) sets[color ? landOf(x.a) : 0].push(x); else for (const n of countries()) if (n.a !== pick) put(n.a, fine ? n.high : n.low);
    return { rest: sets.map((l) => pathOf(l, v, w, h)), on: pick && !far ? pathOf(countries().find((n) => n.a === pick)?.high ?? [], v, w, h) : '', line: '', gap: [], own: '' };
  }, [v.lat, v.lng, v.k, w, h, pick, fine, far, color, bare, !bare && shapesVer()]);
  // 主要城市的標記:每個一樣大,離太近的只留清單裡排前面的,放大後才出現(距離在 landmarks.ts)。名牌撞到標記或別的名牌就先不寫
  const half = (t: string) => (t.length * (/[a-z]/i.test(t) ? 5.8 : 11)) / 2 + 6, spots = useMemo(() => {
    if (!sights) return []; const near = home && { h: home }, l = seen(v, w, h).filter((q) => !(pinned && Math.hypot(q.x - w / 2, q.y - h / 2) < 26)).map((q) => ({ ...q, a: Math.min(q.a, (floor + 24 - q.y) / 24), t: townIn(q.m.name, q.m.a), name: false, home: !!near && km(q.m, near.h) < 30 })).filter((q) => q.a > 0.02), kept: typeof l = [];
    for (const q of [...l].sort((x, y) => Number(y.home) - Number(x.home) || x.m.from - y.m.from)) { const b = half(q.t); if (q.a < 0.55 || q.y + 20 > floor || q.x - b < 2 || q.x + b > w - 2 || kept.some((o) => Math.abs(o.x - q.x) < half(o.t) + b && Math.abs(o.y - q.y) < 18) || l.some((o) => o !== q && Math.abs(o.x - q.x) < b + BADGE.r - 3 && q.y + 19 > o.y - BADGE.up - BADGE.r && q.y + 3 < o.y - 4)) continue; q.name = true; kept.push(q); }
    return l;
  }, [sights, pinned, floor, v.lat, v.lng, v.k, w, h, home]);
  const names = useMemo(() => {
    if (!labels) return []; const p = project(v, w, h), out: { x: number; y: number; t: string }[] = [], put = (x: number, y: number, t: string, half: number) => { if (x < 8 + half || y < 26 + edge[0] || x > w - 8 - half || y > h - 6 - edge[1] || Math.abs(x - w / 2) < half + 22 && y > h / 2 - 56 && y < h / 2 + 30 || spots.some((o) => Math.abs(o.x - x) < half + BADGE.r + 2 && y > o.y - 46 && y - 22 < o.y + 20) || out.some((o) => Math.abs(o.x - x) < half + o.t.length * (/[a-z]/i.test(o.t) ? 4 : 7) + 6 && Math.abs(o.y - y) < 24)) return; out.push({ x, y, t }); };
    const deg = v.k * 0.01745; // 每一度幾個像素
    for (const t of towns()) { if (out.length > 13) break; if (t.r > (deg > 90 ? 9 : deg > 45 ? 7 : deg > 22 ? 5 : deg > 9 ? 3 : 0) || Math.abs(t.lat - v.lat) * deg > h || spots.some((o) => o.m.name === t.name && o.m.a === t.a)) continue; const q = p(t.lat, t.lng); if (q.z > 0.2) { const n = townIn(t.name, t.a); put(q.x, q.y, n, n.length * (/[a-z\u3130-\u318f\uac00-\ud7a3]/i.test(n) ? (/[a-z]/i.test(n) ? 4 : 6.5) : 7)); }; }
    return out;
  }, [labels, spots, v.lat, v.lng, v.k, w, h, edge[0], edge[1]]);
  const plane = arc ? (() => { const p = project(v, w, h), a = arc.pos ?? between(arc.from, arc.to, arc.at), b = between(arc.from, arc.to, Math.min(1, arc.at + 0.02)), z = between(arc.from, arc.to, Math.max(0, arc.at - 0.02)), q = p(a.lat, a.lng), e = p(b.lat, b.lng), s = p(z.lat, z.lng); return { ...q, deg: (Math.atan2(e.y - s.y, e.x - s.x) * 180) / Math.PI }; })() : null;
  const ends = arc ? [arc.from, arc.to].map((x) => project(v, w, h)(x.lat, x.lng)) : [];
  return (
    <Svg width={w} height={h} pointerEvents="none">
      <Defs><RadialGradient id={`sea${id}`} cx="38%" cy="30%" r="75%"><Stop offset="0" stopColor={mix('#FFFFFF', '#BFE6F7', sea)} /><Stop offset="0.6" stopColor={mix(SEA, '#5CB3DE', sea)} /><Stop offset="1" stopColor={mix('#C6CCC7', '#2C78B4', sea)} /></RadialGradient>
        <RadialGradient id={`light${id}`} cx="34%" cy="26%" r="80%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.3 * end} /><Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} /><Stop offset="0.72" stopColor="#0B2F4A" stopOpacity={0} /><Stop offset="1" stopColor="#0B2F4A" stopOpacity={0.3 * end} /></RadialGradient>
        <RadialGradient id={`halo${id}`} cx="50%" cy="50%" r="50%"><Stop offset="0.86" stopColor={mix('#FFFFFF', '#D6F0FC', sea)} stopOpacity={0.95} /><Stop offset="1" stopColor={mix('#FFFFFF', '#D6F0FC', sea)} stopOpacity={0} /></RadialGradient></Defs>
      {real < 1 && <G opacity={1 - real}>{whole ? <><Circle cx={w / 2} cy={h / 2} r={v.k * 1.13} fill={`url(#halo${id})`} /><Circle cx={w / 2} cy={h / 2} r={v.k} fill={`url(#sea${id})`} stroke="#FFFFFF" strokeWidth={1.5} /></> : <Rect width={w} height={h} fill={mix(SEA, '#8ECBE8', sea)} />}</G>}
      {real < 1 && <Path d={gridPath(v, w, h)} stroke={mix('#7C877F', '#FFFFFF', sea)} strokeOpacity={(0.16 + 0.12 * sea) * (1 - real)} strokeWidth={1} fill="none" />}
      {land.line && deep > 0.2 ? <Path d={land.line} fill="none" stroke="#FFFFFF" strokeOpacity={0.2 * deep} strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" /> : null /* 岸邊的淺水 */}
      <G opacity={flat}>{land.rest.map((d, i) => { if (!d) return null; const f = color ? mix(mix(LAND, LANDS[i], part(hue, 0.3 + i * 0.07, 0.65 + i * 0.07)), '#7FA66B', real * deep * 0.35) : LAND; return land.line ? <G key={i}><Path d={d} fill={f} fillRule="evenodd" />{land.gap[i] ? <Path d={land.gap[i]} fill="none" stroke={f} strokeWidth={0.9} /> : null}</G> : <Path key={i} d={d} fill={f} stroke={EDGE} strokeWidth={fine ? 1 : 0.6} strokeLinejoin="round" />; })}</G>
      {land.on ? (() => { const f = real === 1 ? mix('#57CF86', '#93D49B', deep) : mix(c.fill, '#17683A', end); return <G opacity={real < 1 ? Math.max(flat, 0.45) : 0.26 + deep * 0.74}><Path d={land.on} fill={f} fillRule={land.line ? 'evenodd' : 'nonzero'} stroke={land.line ? 'none' : EDGE} strokeWidth={1 + end * 1.2} strokeLinejoin="round" />{land.own ? <Path d={land.own} fill="none" stroke={f} strokeWidth={0.9} /> : null}</G>; })() : null}
      {land.line ? <Path d={land.line} fill="none" stroke={EDGE} strokeOpacity={Math.max(1 - real, near)} strokeWidth={Math.min(1.4, 0.75 + (v.k / base) * 0.03)} strokeLinejoin="round" strokeLinecap="round" /> : null}
      {whole && end > 0 && real < 1 && <Circle cx={w / 2} cy={h / 2} r={v.k} fill={`url(#light${id})`} opacity={1 - real} />}
      {arc && <><Path d={arcPath(arc.from, arc.to, v, w, h)} stroke={c.ink} strokeOpacity={0.45} strokeWidth={2} strokeDasharray="3 6" fill="none" /><Path d={arcPath(arc.from, arc.to, v, w, h, 0, arc.at)} stroke={c.fill} strokeWidth={3} strokeLinecap="round" fill="none" />
        {ends.map((q, i) => q.z > 0 && <Circle key={i} cx={q.x} cy={q.y} r={5} fill="#FFFFFF" stroke={c.fill} strokeWidth={2.5} />)}
        {plane && plane.z > 0 && <G transform={`translate(${plane.x} ${plane.y}) rotate(${plane.deg})`}><Circle r={15} fill={c.accentFill} /><Path d="M11 0C11 -1.3 9.6 -2 8 -2H3L-2.500 -9H-5L-2.300 -2H-6.500L-8.500 -4.500H-10.300L-9 0L-10.300 4.500H-8.500L-6.500 2H-2.300L-5 9H-2.500L3 2H8C9.600 2 11 1.300 11 0Z" fill={c.onAccent} /></G>}</>}
      {trail.length > 0 && (() => { const l = [...(home ? [home] : []), ...trail, ...(home ? [home] : [])]; return l.slice(1).map((x, i) => { const d = arcPath(l[i], x, v, w, h), back = !!home && i === l.length - 2; return d ? <G key={i}><Path d={d} stroke="#FFFFFF" strokeWidth={back ? 3 : 5} strokeOpacity={back ? 0.6 : 0.95} strokeLinecap="round" fill="none" /><Path d={d} stroke={c.fill} strokeWidth={back ? 1.6 : 3} strokeDasharray={back ? '2 6' : undefined} strokeLinecap="round" fill="none" /></G> : null; }); })()}
      {spots.map((q) => <G key={q.m.name} transform={`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) scale(${(0.7 + 0.3 * q.a).toFixed(3)})`} opacity={q.a}>{end < 1 && <Badge m={q.m} ring={q.home ? '#5E6D63' : undefined} />}{end > 0 && <G opacity={end}><Badge m={q.m} color ring={q.home ? c.fill : undefined} /></G>}</G>)}
      {spots.map((q) => q.name && <G key={q.m.name} opacity={q.a}><Plate x={q.x} y={q.y} t={q.t} half={half(q.t)} ink={c.ink} /></G>)}
      {home && sights && (() => { const tall = spots.find((o) => o.home), q = project(v, w, h)(home.lat, home.lng), a = Math.min(1, (q.z - 0.12) / 0.26, (floor + 24 - q.y) / 24); return a > 0.05 && !(pinned && Math.hypot(q.x - w / 2, q.y - h / 2) < 26) ? <G opacity={a} transform={`translate(${(tall ? tall.x + 14 : q.x).toFixed(1)} ${(tall ? tall.y - BADGE.up - 13 : q.y).toFixed(1)})`}><Circle r={9} fill={mix('#3C4A41', c.fill, end)} stroke="#FFFFFF" strokeWidth={1.8} /><Path d="M-4.600 0L0 -4.400L4.600 0H3.300V4H-3.300V0Z" fill="#FFFFFF" /></G> : null; })()}
      {trail.map((x, i) => { const q = project(v, w, h)(x.lat, x.lng); return q.z > 0.1 && !(pinned && Math.hypot(q.x - w / 2, q.y - h / 2) < 26) ? <G key={i} transform={`translate(${(q.x - 15).toFixed(1)} ${(q.y - BADGE.up - 14).toFixed(1)})`}><Circle r={9.5} fill={c.fill} stroke="#FFFFFF" strokeWidth={1.8} /><SvgText x={0} y={4.2} fontSize={12} fontWeight="800" fill="#FFFFFF" textAnchor="middle">{String(i + 1)}</SvgText></G> : null; })}
      {names.map((n) => { const on = pick && land.on; return <G key={n.t + n.x}><Circle cx={n.x} cy={n.y} r={2.5} fill={c.ink} stroke={EDGE} strokeWidth={1} /><SvgText x={n.x} y={n.y - 8} fontSize={13} fontWeight="700" fill={c.ink} stroke={EDGE} strokeWidth={on ? 4 : 3} textAnchor="middle">{n.t}</SvgText><SvgText x={n.x} y={n.y - 8} fontSize={13} fontWeight="700" fill={c.ink} textAnchor="middle">{n.t}</SvgText></G>; })}
    </Svg>
  );
}

const NONE: LL[] = [];
/** 縮放範圍(整顆地球剛好放進畫面是 1);放大到 PIN 倍以上才出現圖釘 */
const MIN = 0.7, MAX = 260, PIN = 2.2;
const BLOOM = 1900, FADE = 500; // 變成全彩、變回白灰各花多久(毫秒)
const HOME: LL = { lat: 18, lng: 125 }, FOOT = 76; // FOOT:地球下方留給提示或「出發」的高度
export const TAB_H = 74;
export type Tab = 'index' | 'explore' | 'trips' | 'orders' | 'me';
/** 每一頁看到的地球有多淡:「探索」是實體,首頁是主角,其他頁只當底圖,文字才看得清楚 */
const SHOW: Record<Tab, number> = { index: 0.92, explore: 1, trips: 0.4, orders: 0.4, me: 0.4 };
type Hand = { /** 使用者自己調過大小 */ sized: boolean; pan: object; wheel: (e: any) => void; zoomed: boolean; rest: boolean; spot: Spot | null; still: boolean; ready: boolean; cy: number; head: number; /** 有沒有位置放推薦目的地 */ roomy: boolean; lift: Animated.Value; whole: () => void; goTo: (a: string | null, at: LL) => void; /** 縮回整個地球,停在這裡 */ far: (at: LL) => void; mark: (l: LL[]) => void; cover: (v: boolean) => void };
const HandCtx = createContext<Hand | null>(null);
/** 目前圖釘對準的地方(「探索」用) */
/** 地球下方要不要放推薦目的地:高度夠才放,不能為了它把地球縮小 */
const CARDS = 134;
export const useSpot = () => useContext(HandCtx)?.spot ?? null;
/** 「探索」的內容從哪裡開始排,地球就讓出多少 */
export const headOf = (top: number) => top + 124;

/** 五個分頁共用的地球。tab 是現在這一頁;離開分頁(例如打開旅程)時是 null,地球停住省電 */
export function GlobeHost({ tab, home, children }: { tab: Tab | null; /** 使用者住的城市:一打開就看到自己家,不是別人的國家 */ home: LL | null; children: ReactNode }) {
  const c = useC(), here = useRef<Tab>('index'); if (tab) here.current = tab;
  const ins = useSafeAreaInsets(), [size, setSize] = useState({ w: 0, h: 0 }), live = tab === 'explore', { w, h: tall } = size;
  // 「探索」的地球放在標題與底部卡片中間;畫布上下對稱,放大後才蓋得滿整個畫面
  const scene = tall - TAB_H - Math.max(ins.bottom, 10), head = headOf(ins.top), foot = scene - head - CARDS >= w ? CARDS : FOOT, cy = (head + scene - foot) / 2, half = Math.max(cy, tall - cy), top = cy - half, h = half * 2, free = Math.max(120, scene - foot - head);
  const base = Math.max(80, Math.min(w / 2, free / 2) - 14), big = Math.min(w * 0.62, tall * 0.36), drop = tall * 0.77 - cy;
  const base0 = home ? { lat: Math.max(-28, Math.min(28, home.lat * 0.72)), lng: home.lng } : HOME, lat0 = base0.lat, [trail, mark] = useState<LL[]>(NONE);
  const cur = useRef<V>({ ...base0, k: 0 }), hue = useRef(live ? 1 : 0), paint = useRef(() => {}), draw = () => paint.current();
  const [zoomed, setZoomed] = useState(false), [pick, setPick] = useState<string | null>(null), [spot, setSpot] = useState<Spot | null>(null), [rest, setRest] = useState(true), [touched, setTouched] = useState(false), [still, setStill] = useState(false), [covered, cover] = useState(false), [sized, setSized] = useState(false);
  const Q = useRef({ w, h, top, free, base, zoomed, still, raf: 0, wait: undefined as ReturnType<typeof setTimeout> | undefined, from: cur.current, vx: 0, vy: 0, at: 0, two: null as null | { d: number; k: number; at: LL | null }, own: false, moved: false }); Object.assign(Q.current, { w, h, top, free, base, zoomed, still });
  const lift = useRef(new Animated.Value(0)).current, sink = useRef(new Animated.Value(live ? 0 : 1)).current, show = useRef(new Animated.Value(SHOW[tab ?? 'index'])).current;
  if (w && !cur.current.k) cur.current = { ...base0, k: live ? base : big };
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); return () => { cancelAnimationFrame(Q.current.raf); clearTimeout(Q.current.wait); }; }, []);

  const stop = () => { cancelAnimationFrame(Q.current.raf); clearTimeout(Q.current.wait); };
  const moving = () => { clearTimeout(Q.current.wait); setRest(false); setSpot(null); };
  /** 使用者自己縮放過就維持那個大小;否則還是整顆地球時,大小慢慢回到「探索」該有的樣子(剛從背景浮上來就被抓住的時候) */
  const near = (k: number) => (Q.current.own ? k : Q.current.zoomed || Math.abs(k - Q.current.base) < 0.5 ? Math.max(k, Q.current.base) : k + (Q.current.base - k) * 0.25);
  /** 畫面不再移動一小段時間後,才判斷地點並出現「出發」 */
  const settle = useCallback(() => { clearTimeout(Q.current.wait); const fit = () => { const k = near(cur.current.k); if (k === cur.current.k) return; cur.current = { ...cur.current, k }; draw(); Q.current.raf = requestAnimationFrame(fit); }; fit(); Q.current.wait = setTimeout(() => { setRest(true); if (!Q.current.zoomed) return; const s = spotAt(cur.current); setSpot(s); setPick(s?.a ?? null); if (s) buzz.near(); }, 260); }, []);
  const fly = useCallback((to: V) => {
    stop(); setTouched(true); setRest(false); setSpot(null); setZoomed(true); setSized(true); Q.current.zoomed = Q.current.own = true; const a = cur.current, t0 = Date.now(), ms = Q.current.still ? 0 : 1150;
    const step = () => { const t = ms ? Math.min(1, (Date.now() - t0) / ms) : 1; cur.current = flyAt(a, to, t); draw(); if (t < 1) Q.current.raf = requestAnimationFrame(step); else settle(); }; step();
  }, [settle]);
  const goTo = useCallback((a: string | null, at: LL) => { const q = Q.current; setPick(a); buzz.pick(); fly({ lat: at.lat, lng: at.lng, k: a ? fitZoom(a, at, q.w, q.free, q.base) : q.base * 10 }); }, [fly]);
  const far = useCallback((at: LL) => {
    stop(); setTouched(true); setPick(null); setSpot(null); setZoomed(false); setSized(false); Q.current.zoomed = Q.current.own = false; setRest(true); const a = cur.current, to = { lat: Math.max(-45, Math.min(45, at.lat)), lng: at.lng, k: Q.current.base }, t0 = Date.now(), ms = Q.current.still ? 0 : 900;
    const step = () => { const t = ms ? Math.min(1, (Date.now() - t0) / ms) : 1; cur.current = flyAt(a, to, t); draw(); if (t < 1) Q.current.raf = requestAnimationFrame(step); }; step();
  }, []);
  /** 回到整個地球,接著自轉(下面的迴圈會把大小和角度慢慢帶回來) */
  const whole = useCallback(() => { stop(); setPick(null); setSpot(null); setZoomed(false); setSized(false); Q.current.zoomed = Q.current.own = false; setRest(true); setTouched(false); }, []);

  useEffect(() => { if (tab && !live) whole(); }, [tab, live]); // 離開「探索」:圖釘收起來,回到背景
  useEffect(() => {
    if (!tab) return; const go = (a: Animated.Value, toValue: number) => (still ? a.setValue(toValue) : Animated.timing(a, { toValue, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start());
    go(sink, live ? 0 : 1); go(show, SHOW[tab]);
  }, [tab, still]);
  // 「探索」:地球浮上來的同時從白灰變成全彩;離開就褪回白灰。和自轉分開算,手指抓住地球時顏色照樣走完
  useEffect(() => {
    if (!tab || (live && covered)) return; // 被清單蓋住時先等著,收起來才看得到變色
    const to = live ? 1 : 0; if (still) { hue.current = to; return draw(); }
    let id = 0, last = 0; const step = (now: number) => { const dt = Math.min(60, last ? now - last : 16); last = now; const t = hue.current; if (t === to) return; hue.current = live ? Math.min(1, t + dt / BLOOM) : Math.max(0, t - dt / FADE); draw(); id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [tab, live, still, covered]);
  // 自轉。大小與角度還沒到位時每一格都畫,到位後一秒約 16 格就夠順(每格移動不到 1 像素);在「探索」碰過地球就交給使用者
  useEffect(() => {
    if (!w || !tab || (live && (touched || covered))) return; stop(); let last = 0, id = 0;
    const spin = (now: number) => {
      last ||= now - 16; const v = cur.current, k = live ? base : big, lat = live ? Math.max(-35, Math.min(45, v.lat)) : lat0, off = Math.abs(Math.log(k / v.k)) > 0.003 || Math.abs(lat - v.lat) > 0.1, dt = now - last;
      if (still) { cur.current = { ...v, k, lat }; return draw(); }
      if (off || dt > 58) { const f = off ? 1 - Math.exp(-Math.min(60, dt) * 0.008) : 1; last = now; cur.current = { lat: v.lat + (lat - v.lat) * f, lng: wrap(v.lng - Math.min(100, dt) * (live ? 0.004 : 0.0026)), k: v.k * (k / v.k) ** f }; draw(); }
      Q.current.raf = id = requestAnimationFrame(spin);
    };
    Q.current.raf = id = requestAnimationFrame(spin); return () => cancelAnimationFrame(id); // 只停自己:使用者剛開始的飛行也記在 Q.raf
  }, [tab, live, touched, covered, still, w, base, big, lat0]);
  useEffect(() => { Animated.spring(lift, { toValue: zoomed && !rest ? 1 : 0, useNativeDriver: false, speed: 24, bounciness: 9 }).start(); }, [zoomed, rest]);

  const tapRef = useRef((_x: number, _y: number) => {}); tapRef.current = (x, y) => {
    const v = cur.current, p = unproject(v, w, h, x, y - top); if (!p) return settle();
    const m = hitMark(v, w, h, x, y - top); if (m) return zoomed ? fly({ lat: m.lat, lng: m.lng, k: v.k }) : goTo(m.a, m); // 點到地標:圖釘落在那個城市
    if (zoomed) return fly({ ...p, k: v.k }); // 已經放大:點哪裡,圖釘就到哪裡
    const n = countryAt(p.lat, p.lng), by = nearestTown(p, null, (26 / v.k) * 6371), a = n && n.a !== 'AQ' ? n.a : by?.t.a ?? null; if (!a) return settle();
    goTo(a, mainTown(a, p));
  };
  /** 縮放到 k,螢幕上 (x, y) 那一點的地方留在手指下面 */
  const zoomTo = (k0: number, x?: number, y?: number, at?: LL | null) => { const q = Q.current, k = Math.max(q.base * MIN, Math.min(q.base * MAX, k0)); q.own = true; setSized(true); let v = { ...cur.current, k }; if (at && x !== undefined && y !== undefined) for (let i = 0; i < 3; i++) { const p = project(v, q.w, q.h)(at.lat, at.lng); if (p.z < 0.15) break; v = { ...dragBy(v, x - p.x, y - p.y), k }; } cur.current = v; const z = k > q.base * PIN; if (z !== q.zoomed) { q.zoomed = z; setZoomed(z); if (!z) setPick(null); } draw(); };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { stop(); setTouched(true); const q = Q.current; Object.assign(q, { from: cur.current, vx: 0, vy: 0, at: Date.now(), two: null, moved: false }); },
    onPanResponderMove: (e, g) => {
      const q = Q.current, t = e.nativeEvent.touches;
      if (t && t.length > 1) { // 兩指縮放
        const d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) || 1; const x = (t[0].pageX + t[1].pageX) / 2, y = (t[0].pageY + t[1].pageY) / 2 - q.top; if (!q.two) q.two = { d, k: cur.current.k, at: q.zoomed ? null : unproject(cur.current, q.w, q.h, x, y) }; // 還沒有圖釘時以手指為中心;有圖釘時以圖釘為中心,選好的地方才不會跑掉
        if (!q.moved) { q.moved = true; moving(); } return zoomTo((q.two.k * d) / q.two.d, x, y, q.two.at);
      }
      if (q.two) { q.two = null; q.from = dragBy(cur.current, -g.dx, -g.dy); }
      if (!q.moved) { if (Math.hypot(g.dx, g.dy) < 6) return; q.moved = true; moving(); }
      const soft = q.zoomed ? 1 : 0.9, k = near(cur.current.k); cur.current = { ...dragBy({ ...q.from, k }, g.dx * soft, g.dy * soft), k }; q.vx = g.vx; q.vy = g.vy; q.at = Date.now(); draw();
    },
    onPanResponderRelease: (e, g) => {
      const q = Q.current; if (!q.moved) return tapRef.current(e.nativeEvent.locationX, e.nativeEvent.locationY);
      let vx = Date.now() - q.at < 80 ? g.vx * 16 : 0, vy = Date.now() - q.at < 80 ? g.vy * 16 : 0; if (q.still || q.two) vx = vy = 0; // 放手後的慣性
      const glide = () => { vx *= 0.93; vy *= 0.93; if (Math.hypot(vx, vy) < 0.35) return settle(); cur.current = { ...dragBy(cur.current, vx, vy), k: near(cur.current.k) }; draw(); q.raf = requestAnimationFrame(glide); }; glide();
    },
    onPanResponderTerminate: () => settle(),
  })).current;
  const wheel = useRef((e: any) => { const q = Q.current; stop(); setTouched(true); moving(); const n = e.nativeEvent ?? e, x = n.offsetX as number, y = (n.offsetY as number) - q.top, on = Number.isFinite(x + y); zoomTo(cur.current.k * Math.exp(-e.deltaY * 0.0022), x, y, on && !q.zoomed ? unproject(cur.current, q.w, q.h, x, y) : null); settle(); }).current;

  const hand = useMemo<Hand>(() => ({ sized, pan: pan.panHandlers, wheel, zoomed, rest, spot, still, ready: w > 0, cy, head, roomy: foot === CARDS, lift, whole, goTo, far, mark, cover }), [sized, zoomed, rest, spot, still, w, cy, head, foot]);
  return <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => { const { width, height } = e.nativeEvent.layout; if (height > 60) setSize({ w: width, h: height }); }}>
    {w > 0 && <Animated.View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', left: 0, top, width: w, height: h, opacity: show, transform: [{ translateY: sink.interpolate({ inputRange: [0, 1], outputRange: [0, drop] }) }] }}>
      <Painter cur={cur} hue={hue} home={home} trail={live ? trail : NONE} paint={paint} w={w} h={h} pick={pick} labels={live && zoomed && rest} base={base} far={!live} sights={here.current === 'index' || here.current === 'explore'} pinned={live && zoomed} floor={scene - top - (live ? 0 : drop) - 2} top={head - top} foot={h + top - scene + foot} />
    </Animated.View>}
    {w > 0 && live && zoomed && <Svg pointerEvents="none" width={w} height={head} style={{ position: 'absolute', left: 0, top: 0 }}><Defs><LinearGradient id="veil" x1="0" y1="0" x2="0" y2="1"><Stop offset="0.35" stopColor={c.bg} stopOpacity={0.86} /><Stop offset="1" stopColor={c.bg} stopOpacity={0} /></LinearGradient></Defs><Rect width={w} height={head} fill="url(#veil)" /></Svg>}
    <HandCtx.Provider value={hand}>{children}</HandCtx.Provider>
  </View>;
}
/** 只有這一塊會跟著每一格重畫,分頁內容不受影響 */
function Painter({ cur, hue, paint, top, foot, ...o }: { cur: RefObject<V>; hue: RefObject<number>; paint: RefObject<() => void>; w: number; h: number; pick: string | null; labels: boolean; base: number; far: boolean; home: LL | null; trail: LL[]; sights: boolean; pinned: boolean; floor: number; top: number; foot: number }) {
  const [, tick] = useState(0); useEffect(() => { paint.current = () => tick((n) => n + 1); return () => { paint.current = () => {}; }; }, []);
  // 立體地球準備好之後,平面版花 0.6 秒淡出
  const c = useC(), [ok, setOk] = useState(false), real = useRef(0); useEffect(() => {
    if (!ok) { real.current = 0; return paint.current(); } let id = 0; const t0 = performance.now(), step = (now: number) => { real.current = Math.min(1, Math.max(0, now - t0) / 600); paint.current(); if (real.current < 1) id = requestAnimationFrame(step); }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [ok]);
  return <View style={{ width: o.w, height: o.h }}><EarthGL v={cur.current} hue={hue.current} w={o.w} h={o.h} bg={c.bg} plain={part(cur.current.k / o.base, ...PLAIN)} onReady={setOk} />
    <View style={{ position: 'absolute' }}><GlobeArt v={cur.current} hue={hue.current} {...o} real={real.current} onMore={() => paint.current()} far={o.far && cur.current.k < o.base * 2.4} edge={[top, foot]} /></View></View>;
}

/** 「探索」裡可以操作的那一層:轉動、點國家放大、移動地圖讓圖釘對準、停下來後按「出發」 */
export function GlobeFront({ onDepart, busy, stops, onStops, from, find, onFind, onJoin, about, goal, onGoal }: { /** 一打開就飛去這裡 */ goal?: Spot | null; onGoal?: () => void; /** 有旅程可以加的時候才有 */ onJoin?: (s: Spot) => void; /** 從家裡怎麼飛 */ about: (s: Spot) => string | null; /** 搜尋面板開著嗎(按鈕在標題列) */ find: boolean; onFind: (v: boolean) => void; onDepart: (l: Spot[]) => void; busy?: boolean; /** 已經選好的站 */ stops: Spot[]; onStops: (l: Spot[]) => void; /** 從哪裡出發 */ from: string }) {
  const c = useC(), g = useContext(HandCtx), zoomed = !!g?.zoomed;
  useEffect(() => { if (!goal || !g?.ready) return; const t = setTimeout(() => { g.goTo(goal.a, goal); onGoal?.(); }, 380); return () => clearTimeout(t); }, [goal, g?.ready]); // 等分頁切換完再飛
  useEffect(() => { if (!(zoomed || g?.sized) || Platform.OS !== 'android') return; const h = BackHandler.addEventListener('hardwareBackPress', () => { g!.whole(); return true; }); return () => h.remove(); }, [zoomed, g?.sized]); // Android 返回鍵:先縮回整個地球
  if (!g?.ready) return null; const { spot, rest, still, cy, head, lift, roomy } = g, mark = spot && markOf(spot.name, spot.a), fresh = !!spot && stops.at(-1)?.name !== spot.name, bar = stops.length > 0, fly = zoomed && rest && spot ? about(spot) : null;
  return <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
    <View {...g.pan} {...(Platform.OS === 'web' ? { onWheel: g.wheel } : null)} accessible role="img" aria-label={tr('地球。拖動可以旋轉，點國家或地區會放大')} style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'grab', userSelect: 'none' } as object) : null]} />
    {zoomed && <View pointerEvents="none" aria-label={tr('地圖標')} style={{ position: 'absolute', left: 0, right: 0, top: cy - 60, height: 120, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: 10, height: 5, borderRadius: 5, backgroundColor: 'rgba(20,23,21,0.35)' }} />
      <Animated.View style={{ marginBottom: mark && rest ? 68 : 44, transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }] }}>{mark && rest ? <Svg width={62} height={70} viewBox="-22 -47 44 49.7"><Badge m={mark} color ring={c.fill} /></Svg> : <Pin size={46} color="#FFFFFF" fill={c.fill} strokeWidth={1.8} />}</Animated.View>
    </View>}
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, maxWidth: 640, width: '100%', marginHorizontal: 'auto' }}>
      {zoomed && <Text raw pointerEvents="none" style={{ position: 'absolute', left: 14, top: head + 4, color: c.ink, fontSize: 10, lineHeight: 15, backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: 7, paddingHorizontal: 6, overflow: 'hidden' }}>© OpenStreetMap</Text>}
      <View style={{ position: 'absolute', right: 12, top: head + 4, gap: 8 }}>
        {(zoomed || g.sized) && <Round><IconBtn icon={World} label="回到整個地球" color={c.ink} onPress={g.whole} /></Round>}
      </View>
      {!zoomed && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: bar ? 74 : roomy ? 98 : 22, alignItems: 'center' }}><M style={{ backgroundColor: 'rgba(255,255,255,0.86)', overflow: 'hidden', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4 }}>{bar ? '再點下一站，或直接出發' : '轉動地球或兩指縮放，點一個國家或地區'}</M></View>}
      {!zoomed && !bar && roomy && <Picks home={from} onPick={(s) => g.goTo(s.a, s)} />}
      {bar && <View style={{ position: 'absolute', left: 14, right: 14, bottom: zoomed ? (rest && spot ? 148 : 84) : 12, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.float, ...FLOAT, borderRadius: 28, paddingLeft: 6, paddingRight: 6, minHeight: 54 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} role="list" aria-label={tr('選好的站')} contentContainerStyle={{ alignItems: 'center', gap: 6, paddingLeft: 6 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><House size={15} color={c.brand} strokeWidth={2.4} /><Text style={{ color: c.mu, fontSize: 14, fontWeight: '600' }}>{from}</Text></View>
          {stops.map((x, i) => <View key={x.name + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Go size={13} color={c.mu} /><Pressable role="button" aria-label={tx`移除第 ${i + 1} 站：${spotName(x)}`} onPress={() => onStops(stops.filter((_, k) => k !== i))} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, borderRadius: 22 }}><Text style={{ color: c.ink, fontSize: 15, fontWeight: '700' }}>{spotName(x)}</Text><X size={14} color={c.mu} /></Pressable></View>)}</ScrollView>
        {!zoomed && <Btn small title="出發" icon={Go} busy={busy} onPress={() => onDepart(stops)} />}</View>}
      {zoomed && rest && <Rise still={still}>{spot
        ? <View role="group" aria-label={tr('目的地')} style={{ backgroundColor: c.float, ...FLOAT, borderRadius: R.xl, padding: S.m }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, paddingHorizontal: S.xs, marginBottom: S.m }}>{mark && <Svg width={40} height={48} viewBox="-19 -45 38 47"><Sight m={mark} color /></Svg>}
            <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.ink, fontSize: 19, lineHeight: 26, fontWeight: '700' }}>{spotName(spot)}</Text>{(mark || spot.country !== spot.name) && <M lines={1} style={{ lineHeight: 19 }}>{[spot.country !== spot.name && landName(spot.a ?? '', spot.country), mark && tr(mark.sight)].filter(Boolean).join(' · ')}</M>}{fly && <M lines={2} style={{ lineHeight: 19 }}>{fly}</M>}</View>
            {fresh && stops.length < 7 && <View style={{ borderRadius: 22, backgroundColor: c.soft }}><IconBtn icon={Plus} label="加入這一站，再選下一站" color={c.ink} onPress={() => { onStops([...stops, spot]); g.far(spot); }} /></View>}</View>
          <View style={{ flexDirection: 'row', gap: S.s }}>{onJoin && fresh && !stops.length && <Btn small kind="tint" title="加入旅程" style={{ flex: 1 }} onPress={() => onJoin(spot)} />}<Btn small title="出發" icon={Go} style={{ flex: 1 }} busy={busy} onPress={() => onDepart(fresh ? [...stops, spot] : stops)} /></View></View>
        : <View style={{ backgroundColor: c.float, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 12 }}><Text style={{ color: c.ink, fontSize: 15, textAlign: 'center' }}>這裡離陸地太遠，把圖釘移到想去的地方</Text></View>}</Rise>}
    </View>
    {find && <FindSheet home={from} onClose={() => onFind(false)} onPick={(s) => { onFind(false); g.goTo(s.a, s); }} />}
  </View>;
}
/** 把選好的站畫在地球上 */
export function useTrail(l: LL[]) { const mark = useContext(HandCtx)?.mark; useEffect(() => { mark?.(l); }, [l, mark]); }
/** 清單蓋住地球時先停下來 */
export function useCover(on: boolean) { const cover = useContext(HandCtx)?.cover; useEffect(() => { cover?.(on); return () => cover?.(false); }, [on, cover]); }
const Round = ({ children }: { children: ReactNode }) => { const c = useC(); return <View style={{ backgroundColor: c.float, ...FLOAT, borderRadius: 22 }}>{children}</View>; };
function Rise({ children, still }: { children: ReactNode; still: boolean }) {
  const a = useRef(new Animated.Value(still ? 1 : 0)).current; useEffect(() => { Animated.spring(a, { toValue: 1, useNativeDriver: false, speed: 18, bounciness: 9 }).start(); }, []);
  return <Animated.View style={{ position: 'absolute', left: 14, right: 14, bottom: 12, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }}>{children}</Animated.View>;
}
export const spotName = (s: Spot) => (s.name === s.country ? landName(s.a ?? '', s.country) : townIn(s.name, s.a));
/** 中、英、日、韓文都找得到 */
function look(q: string): Spot[] { const seen = new Set<string>(); return [...canonHits(q).flatMap((z) => findSpots(z, 3).filter((s) => s.name === z)), ...findSpots(q, 8)].filter((s) => { const k = s.name + s.a; return seen.has(k) ? false : !!seen.add(k); }).slice(0, 8); }
/** 不用手勢也能選:打國家或城市名稱 */
/** 還沒想好去哪:有地標的城市挑幾個,自己家不列 */
const PICKS = ['東京', '首爾', '曼谷', '新加坡', '京都', '香港', '倫敦', '巴黎', '雪梨', '紐約'];
export const picksFor = (home: string): (Spot & { m: Mark })[] => marks().filter((m) => PICKS.includes(m.name) && townIn(m.name, m.a) !== home).sort((x, y) => PICKS.indexOf(x.name) - PICKS.indexOf(y.name)).map((m) => ({ name: m.name, lat: m.lat, lng: m.lng, a: m.a, country: nameOf(m.a), m }));
function Picks({ home, onPick }: { home: string; onPick: (s: Spot) => void }) {
  const c = useC(), list = useMemo(() => picksFor(home), [home]);
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} role="list" aria-label={tr('推薦的地方')} style={{ position: 'absolute', left: 0, right: 0, bottom: 6 }} contentContainerStyle={{ gap: S.s, paddingHorizontal: S.l, paddingVertical: 6 }}>
    {list.map(({ m, ...s }) => <DestCard key={s.name} name={spotName(s)} sub={landName(s.a ?? '', s.country)} art={<Svg width={36} height={44} viewBox="-19 -45 38 47"><Sight m={m} color /></Svg>} onPress={() => onPick(s)} />)}
  </ScrollView>;
}
function FindSheet({ home, onClose, onPick }: { home: string; onClose: () => void; onPick: (s: Spot) => void }) {
  const c = useC(), [q, setQ] = useState(''), hits = useMemo((): Spot[] => (q.trim() ? look(q) : picksFor(home)), [q, home]);
  return <Sheet title="想去哪裡" onClose={onClose}>
    <TextInput aria-label={tr('國家或城市')} autoFocus value={q} onChangeText={setQ} placeholder={tr('例：冰島、京都、峇里島')} placeholderTextColor={c.mu} style={{ minHeight: 50, borderRadius: R.m, backgroundColor: c.soft, color: c.ink, paddingHorizontal: 16, fontSize: 16, marginBottom: 10 }} />
    <View style={{ minHeight: 230 }}>{hits.map((s) => <Pressable key={s.name + s.a} role="button" aria-label={`${spotName(s)}${comma()}${landName(s.a ?? '', s.country)}`} onPress={() => onPick(s)} style={{ minHeight: 50, justifyContent: 'center', borderBottomWidth: 1, borderColor: c.line }}><B>{spotName(s)}</B>{s.country !== s.name && <M>{landName(s.a ?? '', s.country)}</M>}</Pressable>)}
      {!!q.trim() && !hits.length && <M style={{ paddingVertical: 14, fontSize: 15 }}>{tx`找不到「${q.trim()}」。換個寫法，或直接在地球上點選。`}</M>}</View>
  </Sheet>;
}
