// 排程畫布:左側是 30 分鐘刻度,積木自由拖動,靠近別塊的上下緣會吸住並扣上。旁邊只有「收回」與「排程」。
import { Text } from '@/lib/Txt';
import { townIn, tr, tx } from '@/lib/i18n.ts';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, Pressable, ScrollView, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Undo from 'lucide-react-native/icons/undo-2';
import Blocks from 'lucide-react-native/icons/blocks';
import Trash from 'lucide-react-native/icons/trash-2';
import Alert from 'lucide-react-native/icons/triangle-alert';
import Bot from 'lucide-react-native/icons/bot';
import Cal from 'lucide-react-native/icons/calendar-days';
import Mark from 'lucide-react-native/icons/bookmark';
import { isMulti, stopOn, tripOn } from '@core/route.ts';
import { dayDiff, nowLocal, shortDate, todayStr, toHM, toMin } from '@core/dates.ts';
import { canEdit, type Bundle, type Item, type ItemKind } from '@core/types.ts';
import { act } from '@/lib/acts.ts';
import { badgesOf, BlockSheet, MineSheet, Mini } from '@/lib/Blocks';
import { SmoothBtn } from '@/lib/SmoothBtn';
import { Brick, TAB } from '@/lib/Brick';
import { blocksOf, DAY, dayItems, flight, highest, isBlank, joined, landAt, lanes, moveTo, range, SLOT, snapTo, stackOf, tight, tooLate, toItems, wallsOf, type Block, type Wall } from '@/lib/canvas.ts';
import { commitItems, fromTemplate, FULL, markAdded, newId, peekAdded, putStays, queued, relayTreks, saveBlock, solid, undo, useLastStep } from '@/lib/canvasOps';
import { Coach, type Anchor } from '@/lib/Coach';
import { FlightPanel } from '@/lib/Flight';
import { STATE_NAME } from '@/lib/flightApi';
import { buzz } from '@/lib/haptics';
import { mapSearch } from '@/lib/links';
import { BLOCK_INK, BOOKING, BOOKING_COLOR, iconOf, KIND, KINDS } from '@/lib/meta';
import { useBundle, useStore } from '@/lib/store';
import { Faces, useTeam } from '@/lib/team';
import { TeamSheet } from '@/lib/TeamSheet';
import { buildDays, dayOptions, itemsOf } from '@/lib/timeline';
import { bare, staleStays } from '@/lib/stay.ts';
import { staleTreks } from '@/lib/trek.ts';
import ListIcon from 'lucide-react-native/icons/list-checks';
import { hush, tapAllowed } from '@/lib/useDirty';
import { B, Btn, Chips, Empty, IconBtn, LinkBtn, M, Row, Screen, Sheet, T, TopBar, useC, useToast, type IconT } from '@/lib/ui';

const SLOT_H = 64, PX = SLOT_H / SLOT, RULER = 60, RAIL = 88, PAD = 76, START_H = 54, MIN_H = 24, NEAR = 22; // NEAR:幾個像素內會吸住
const yOf = (m: number) => PAD + m * PX, hOf = (x: { from: number; to: number }) => Math.max(MIN_H, (x.to - x.from) * PX - 2);
const topOf = (x: Block) => (x.item.kind === 'start' ? yOf(x.from) - START_H - 1 : yOf(x.from)); // 出發積木的下緣就是出發那一刻
const web = Platform.OS === 'web';

export default function CanvasScreen() {
  const p = useLocalSearchParams<{ id: string; day?: string; fresh?: string }>(), b = useBundle(p.id), router = useRouter(), c = useC();
  const total = b ? (b.trip.depart_date ? buildDays(b).length : dayOptions(b)) : 1, now = b?.trip.depart_date ? dayDiff(b.trip.depart_date, todayStr()) + 1 : 1;
  const [day, setDay] = useState(() => Number(p.day) || b?.items.find((i) => i.id === peekAdded())?.day_no || (now >= 1 && now <= total ? now : 1)), n = Math.min(day, total), [team, setTeam] = useState(false), { run } = useStore(), fixed = useRef(false);
  const old = !!b && now < 1 && canEdit(b) && (staleTreks(b) || staleStays(b));
  useEffect(() => { if (old && !fixed.current) { fixed.current = true; run(() => relayTreks(p.id)); } }, [old, p.id, run]); // 航線資料更新過:還沒出發的旅程照新的重估,使用者自己排的時間不動
  if (!b) return <Screen title="排程"><Empty title="找不到這趟旅程" body="可能已經刪除了。"><Btn title="回到我的旅程" onPress={() => router.replace('/trips')} /></Empty></Screen>;
  const back = () => (p.fresh || !router.canGoBack() ? router.dismissTo({ pathname: '/trip/[id]', params: { id: b.trip.id, tab: p.fresh === 'plan' ? 'plan' : 'next' } }) : router.back());
  const days = buildDays(b, b.trip.depart_date ? 1 : dayOptions(b));
  return <View style={{ flex: 1, backgroundColor: c.bg }}>
    <TopBar title={b.trip.title} onBack={back} right={<Row style={{ gap: 6 }}>{b.items.length > 0 && <IconBtn round icon={ListIcon} label="出發前清單" color={c.ink} onPress={() => router.push({ pathname: '/trip/checklist', params: { id: b.trip.id } })} />}{b.share ? <Faces b={b} onPress={() => setTeam(true)} /> : null}</Row>} />{team && <TeamSheet b={b} onClose={() => setTeam(false)} />}
    {days.length > 1 && <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16 }}><Chips scroll label="選擇日期" items={days.map((d) => [String(d.day_no), tx`第 ${d.day_no} 天${d.date ? ` ${shortDate(d.date)}` : ''}${isMulti(b.trip) ? ` ${cityOf(b, d.day_no)}` : ''}`] as const)} value={String(n)} onChange={(v) => setDay(Number(v))} /></View>}
    <DayCanvas key={n} b={b} n={n} onDay={setDay} warnings={days.find((d) => d.day_no === n)?.warnings ?? []} today={days.find((d) => d.day_no === n)?.date === todayStr()} />
  </View>;
}

/** 好幾站時,日期旁邊寫那天在哪個城市 */
const cityOf = (b: Bundle, day: number) => { const s = stopOn(b.trip, day); return townIn(s.name, s.country); };
type Fx = { id: number; y: number; phase: 'near' | 'click' };
function DayCanvas({ b, n, onDay, warnings, today }: { b: Bundle; n: number; onDay: (n: number) => void; warnings: string[]; today: boolean }) {
  const c = useC(), ins = useSafeAreaInsets(), router = useRouter(), toast = useToast(), { run } = useStore(), width = Math.min(640, useWindowDimensions().width), can = canEdit(b), W = width - RULER - (can ? RAIL : 14);
  // 放下後先照新位置顯示,存好再換成正式資料
  const [local, setLocal] = useState<Item[] | null>(null), pend = useRef({ list: null as Item[] | null, n: 0, q: Promise.resolve() as Promise<unknown> });
  const saved = useMemo(() => itemsOf(b, n), [b, n]), list = useMemo(() => dayItems(b, n, local ?? saved), [b, n, local, saved]), walls = useMemo(() => wallsOf(b, n), [b, n]);
  const blocks = useMemo(() => blocksOf(list, walls), [list, walls]), memos = list.filter((i) => i.kind === 'memo'), warn = [...new Set([...warnings, ...tight(blocks)])];
  const commit = (next: Item[], label: string) => {
    const q = pend.current, prev = q.list ?? saved, real = solid(next); q.list = real; q.n++; setLocal(real);
    q.q = queued(q.q.then(() => run(() => commitItems(b.trip.id, prev, real, label))).then(() => { if (--q.n === 0) { q.list = null; setLocal(null); } }));
  };
  /** 把整疊放到 at;沒有變就不存,會擠過午夜就不放 */
  const place = (ids: string[], at: number, title: string) => {
    const q = D.current, me = q.blocks.find((x) => x.id === ids[0]); if (!me || at === me.from) return false;
    const y = moveTo(q.blocks, q.walls, ids, at); if (tooLate(y)) { toast(FULL, 'bad'); return false; }
    commit(toItems(q.list, y), act.move(title)); return true;
  };
  /** 等剛才的變更都存好,再進設定頁或收回 */
  const ready = async () => { while (pend.current.n) await pend.current.q; };
  const [open, setOpen] = useState<string | null>(null), [box, setBox] = useState(false), [mine, setMine] = useState(false), [notes, setNotes] = useState(false), [lit, setLit] = useState<string | null>(null), last = useLastStep(b.trip.id), [undoing, setUndoing] = useState(false);
  const [still, setStill] = useState(false), brick = useRef<Anchor>(null), rail = useRef<Anchor>(null);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); }, []);

  // ---- 捲動 ----
  const sc = useRef<ComponentRef<typeof ScrollView>>(null), off = useRef(0), view = useRef(600), [lock, setLock] = useState(false), full = yOf(DAY) + 160;
  const scrollTo = (y: number, animated = false) => { off.current = Math.max(0, Math.min(y, full - view.current)); sc.current?.scrollTo({ y: off.current, animated }); };
  const first = Math.min(...blocks.map(topOf), ...walls.map((w) => yOf(w.from))), placed = useRef(false);
  const goTo = useRef((_id: string) => {}); goTo.current = (id) => { const x = blocks.find((y) => y.id === id); if (!x) return; const y = topOf(x) - off.current; if (y < 16 || y > view.current - 190) scrollTo(topOf(x) - view.current * 0.32, !still); }; // 已經看得到就不動畫面
  const wait = useRef<string | null>(null);
  useEffect(() => { const id = wait.current; if (!id || !placed.current || !blocks.some((x) => x.id === id)) return; wait.current = null; markAdded(null); goTo.current(id); setLit(id); buzz.pick(); });
  const was = useRef(saved); useEffect(() => { const old = was.current; was.current = saved; if (!b.share || pend.current.n || saved === old) return; const x = saved.find((i) => { const o = old.find((y) => y.id === i.id); return !o || o.start_time !== i.start_time || o.duration_min !== i.duration_min || o.title !== i.title; }); if (x && old.length) setLit(x.id); }, [saved]); // 旅伴剛改的那一塊亮一下
  useEffect(() => { if (!lit) return; const t = setTimeout(() => setLit(null), 1400); return () => clearTimeout(t); }, [lit]);

  // ---- 拖動 ----
  const pos = useRef(new Animated.ValueXY()).current, [drag, setDrag] = useState<string[] | null>(null), [land, setLand] = useState<number | null>(null), [over, setOver] = useState(false), [fx, setFx] = useState<Fx | null>(null), [drop, setDrop] = useState(0);
  useFocusEffect(useCallback(() => { wait.current = peekAdded(); if (wait.current) setDrop((v) => v + 1); }, [])); // 從設定頁回來:重畫一次,才會去標示新積木
  const undoRef = useRef<ComponentRef<typeof View>>(null), area = useRef<ComponentRef<typeof View>>(null), glide = useRef(new Map<string, { x: number; y: number }>()).current;
  const D = useRef({ blocks, walls, list, commit, place, still, id: '', ids: [] as string[], moved: false, y0: 0, dx: 0, dy: 0, px: 0, py: 0, py0: 0, cur: { x: 0, y: 0 }, land: null as number | null, snap: null as string | null, joint: 0, over: false, bin: { x: 0, y: 0, w: 0, h: 0 }, edge: { top: 0, bottom: 9999 }, timer: undefined as ReturnType<typeof setInterval> | undefined, tap: (_id: string) => {} });
  Object.assign(D.current, { blocks, walls, list, commit, place, still, tap: (id: string) => { if (!tapAllowed()) return; if (isBlank(id)) { if (can) router.push({ pathname: '/trip/item', params: { trip: b.trip.id, day: String(n), kind: 'start', time: list.find((i) => i.id === id)?.start_time ?? '' } }); } else setOpen(id); } });
  useEffect(() => () => clearInterval(D.current.timer), []);
  useTeam(b, n, !!drag || !!local || undoing); // 正在拖動或存檔時先不換,放下後再更新
  const track = () => {
    const q = D.current, me = q.blocks.find((x) => x.id === q.id); if (!me) return;
    const y = Math.max(-me.from * PX, Math.min((highest(q.blocks, q.ids) - me.from) * PX, q.dy + off.current - q.y0)), raw = me.from + y / PX;
    const over = q.bin.w > 0 && q.px > q.bin.x - 8 && q.px < q.bin.x + q.bin.w + 8 && q.py > q.bin.y - 8 && q.py < q.bin.y + q.bin.h + 8;
    if (over !== q.over) { q.over = over; setOver(over); if (over) buzz.near(); }
    const s = over || Math.abs(q.dx) > 150 ? null : snapTo(q.blocks, q.walls, q.ids, raw, NEAR / PX);
    if (s) {
      if (q.snap !== s.key) { // 進入吸附範圍:滑進卡榫位置
        q.snap = s.key; q.joint = s.joint; q.cur = { x: 0, y: (s.at - me.from) * PX }; buzz.near(); setFx({ id: Date.now(), y: yOf(s.joint), phase: 'near' });
        if (q.still) pos.setValue(q.cur); else Animated.spring(pos, { toValue: q.cur, useNativeDriver: false, speed: 40, bounciness: 9 }).start();
      }
    } else {
      if (q.snap) { q.snap = null; setFx(null); pos.stopAnimation(); }
      q.cur = { x: q.dx, y }; pos.setValue(q.cur);
    }
    const to = over ? null : s ? s.at : landAt(q.blocks, q.walls, q.ids, raw); if (to !== q.land) { q.land = to; setLand(to); }
  };
  const trackRef = useRef(track); trackRef.current = track;
  const pans = useRef(new Map<string, ReturnType<typeof PanResponder.create>>()).current;
  const panOf = (id: string) => {
    let p = pans.get(id); if (p) return p.panHandlers;
    const end = (ok: boolean) => {
      const q = D.current, { moved, land: at, snap, blocks: l } = q; clearInterval(q.timer); setLock(false); q.moved = false;
      if (!moved) { if (ok) q.tap(q.id); return; }
      const me = l.find((x) => x.id === q.id), title = me?.item.title ?? '';
      if (ok && q.over && me && !isBlank(me.id)) { q.commit(toItems(q.list.filter((i) => i.id !== q.id), l.filter((x) => x.id !== q.id)), act.drop(title)); toast(tx`已把「${title}」收回，按「收回」可以放回來`); }
      else if (ok && me && at !== null) {
        const shift = q.place(q.ids, at, title) ? (at - me.from) * PX : 0; for (const x of q.ids) glide.set(x, { x: q.cur.x, y: q.cur.y - shift });
      } else for (const x of q.ids) glide.set(x, { ...q.cur });
      if (ok && snap && !q.over) { buzz.click(); setFx({ id: Date.now(), y: yOf(q.joint), phase: 'click' });} else setFx(null);
      q.snap = null; q.land = null; q.over = false; setDrag(null); setLand(null); setOver(false); setDrop((v) => v + 1);
    };
    p = PanResponder.create({
      onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => { const q = D.current; Object.assign(q, { id, ids: stackOf(q.blocks, id), moved: false, y0: off.current, dx: 0, dy: 0, px: e.nativeEvent.pageX, py: e.nativeEvent.pageY, py0: e.nativeEvent.pageY, snap: null, land: null, over: false }); setLock(true); },
      onPanResponderMove: (_e, g) => {
        const q = D.current; q.dx = g.dx; q.dy = g.dy; q.px = g.moveX; q.py = g.moveY;
        if (!q.moved) {
          if (Math.hypot(g.dx, g.dy) < 7) return;
          q.moved = true; q.bin.w = 0; pos.setValue({ x: 0, y: 0 }); setDrag(q.ids); buzz.pick();
          undoRef.current?.measureInWindow((x, y, w, h) => { q.bin = { x, y, w, h }; }); area.current?.measureInWindow((_x, y, _w, h) => { q.edge = { top: y + 34, bottom: y + h - 60 }; });
          clearInterval(q.timer);
          q.timer = setInterval(() => { // 手指停在上下緣會持續捲動
            const go = q.over ? 0 : q.py > q.edge.bottom && q.py > q.py0 + 12 ? 8 : q.py < q.edge.top && q.py < q.py0 - 12 ? -8 : 0;
            if (go) { scrollTo(off.current + go); trackRef.current(); }
          }, 16);
        }
        trackRef.current();
      },
      onPanResponderRelease: () => end(true), onPanResponderTerminate: () => end(false),
    });
    pans.set(id, p); return p.panHandlers;
  };

  // ---- 面板動作 ----
  const nudge = (id: string, min: number) => { const x = blocks.find((y) => y.id === id); if (!x) return; const ids = stackOf(blocks, id), at = Math.max(0, x.from + min), to = min > 0 ? at : landAt(blocks, walls, ids, at); if (to === x.from) toast(at === x.from ? '已經是最早了' : '前一塊緊接著，先把它往前移', 'bad'); else place(ids, to, x.item.title); };
  const above = (id: string) => { const x = blocks.find((y) => y.id === id); if (!x || x.item.kind === 'start' || joined(blocks, walls, x)) return null; return [...blocks, ...walls.filter((w) => w.solid)].filter((y) => !('id' in y && stackOf(blocks, id).includes(y.id)) && y.to <= x.from).sort((p, q) => q.to - p.to)[0] ?? null; };
  const remove = (i: Item) => { setOpen(null); commit(toItems(list.filter((x) => x.id !== i.id), blocks.filter((x) => x.id !== i.id)), act.drop(i.title)); toast(tx`已移除「${i.title}」，按「收回」可以放回來`); };
  const back = async () => { if (undoing) return; setUndoing(true); await ready(); let s: Awaited<ReturnType<typeof undo>> = null; const ok = await run(async () => { s = await undo(b.trip.id); }), r = s as { label: string; day: number | null; id: string | null; kept: boolean; none: boolean } | null; setUndoing(false); if (!ok || !r) return; if (r.none) return toast(tx`${r.label}之後，旅伴又改過，所以沒有收回`, 'bad'); toast(r.kept ? tx`已收回：${r.label}。旅伴之後改的部分有保留` : tx`已收回：${r.label}`); if (r.day && r.day !== n) { markAdded(r.id); onDay(r.day); } else if (r.id) { wait.current = r.id; setDrop((v) => v + 1); } };
  const add = async (kind: ItemKind, e: GestureResponderEvent) => { hush(600, e); setBox(false); await ready(); router.push({ pathname: '/trip/item', params: { trip: b.trip.id, day: String(n), kind } }); };

  const cols = lanes([...blocks.map((x) => (x.item.kind === 'start' ? { key: x.id, from: x.from - 24, to: x.from } : { key: x.id, from: x.from, to: x.to })), ...walls.map((w) => ({ key: w.key, from: w.from, to: w.to }))]);
  const slot = (k: string) => { const l = cols.get(k) ?? { col: 0, cols: 1 }, w = (W - (l.cols - 1) * 4) / l.cols; return { left: RULER + l.col * (w + 4), w }; };
  const only = blocks.length === 1 && blocks[0].item.kind === 'start' && !walls.length, first1 = blocks.find((x) => x.item.kind !== 'start') ?? null, head = drag ? blocks.find((x) => x.id === drag[0]) : null, sel = list.find((i) => i.id === open) ?? null, wall = walls.find((w) => w.key === open) ?? null;
  const stackTo = head && drag ? Math.max(...blocks.filter((x) => drag.includes(x.id)).map((x) => x.to)) : 0;
  return <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
    {(memos.length > 0 || warn.length > 0 || (can && !b.trip.depart_date)) && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 10 }}>
      {can && !b.trip.depart_date && <Pressable role="button" onPress={() => router.push({ pathname: '/trip/form', params: { id: b.trip.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 22, paddingHorizontal: 14, backgroundColor: c.accentSoft }}><Cal size={16} color={c.brand} /><Text style={{ color: c.brand, fontSize: 15, fontWeight: '600' }}>設定出發日期</Text></Pressable>}
      {warn.length > 0 && <Pressable role="button" onPress={() => setNotes(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: 22, paddingHorizontal: 14, backgroundColor: c.warnSoft }}><Alert size={16} color={c.warn} /><Text style={{ color: c.warn, fontSize: 15, fontWeight: '600' }}>{tx`${warn.length} 個地方要留意`}</Text></Pressable>}
      {memos.map((i) => <Pressable key={i.id} role="button" aria-label={tx`備忘 ${i.title}`} onPress={() => setOpen(i.id)} style={{ minHeight: 44, maxWidth: 220, justifyContent: 'center', borderRadius: 10, paddingHorizontal: 14, backgroundColor: KIND.memo.color }}><Text numberOfLines={1} style={{ color: BLOCK_INK, fontSize: 15, fontWeight: '600' }}>{i.title}</Text></Pressable>)}
    </ScrollView>}
    <View ref={area} collapsable={false} style={{ flex: 1 }}><ScrollView ref={sc} aria-label={tx`第 ${n} 天的排程畫布`} scrollEnabled={!lock} scrollEventThrottle={16} onScroll={(e) => { off.current = e.nativeEvent.contentOffset.y; }} style={{ flex: 1 }} contentContainerStyle={{ height: full }}
      onLayout={(e) => { if (e.nativeEvent.layout.height < 50) return; /* 被設定頁蓋住時會量到 0 */ view.current = e.nativeEvent.layout.height; if (!placed.current) { placed.current = true; scrollTo(first - 120); setDrop((v) => v + 1); } }}>
      <Ruler W={width} />
      {today && <NowLine />}
      {only && <View style={{ position: 'absolute', left: RULER + 4, width: W - 8, top: yOf(blocks[0].from) + 28 }}><T style={{ color: c.mu, backgroundColor: c.bg }}>{can ? '按「排程」挑一塊積木，設定好地點就會放到這裡。' : '這天還沒有安排。旅伴排好後會自動出現在這裡。'}</T></View>}
      {walls.map((w) => { const s = slot(w.key); return <WallBlock key={w.key} x={w} left={s.left} w={s.w} onPress={() => setOpen(w.key)} />; })}
      {head && land !== null && <View pointerEvents="none" style={{ position: 'absolute', left: RULER, width: W, zIndex: 40, top: head.item.kind === 'start' ? yOf(land) - START_H - 1 : yOf(land), opacity: 0.85 }}><Brick w={W} h={(head.item.kind === 'start' ? START_H : 0) + Math.max(head.item.kind === 'start' ? 0 : MIN_H, (stackTo - head.from) * PX - 2)} color={c.fill} fill={false} stroke={c.fill} dash notch={head.item.kind !== 'start'} /></View>}
      {blocks.map((x, k) => {
        const s = slot(x.id), me = !!drag?.includes(x.id), prev = blocks[k - 1], cover = prev && !me && prev.item.kind !== 'start' ? Math.max(0, topOf(prev) + hOf(prev) - topOf(x)) : 0;
        return <BlockView key={x.id} x={x} at={me && head && land !== null ? x.from + land - head.from : x.from} left={s.left} w={s.w} top={topOf(x)} drop={drop} glide={glide} still={still} pos={me ? pos : null} lit={lit === x.id} dim={me && over} cover={cover < 20 ? cover : 0} z={me ? 90 : 60 - (hOf(x) < 40 ? 0 : 1)} pan={can ? panOf(x.id) : null} onOpen={() => D.current.tap(x.id)} />;
      })}
      {first1 && !drag && <View ref={brick} collapsable={false} pointerEvents="none" style={{ position: 'absolute', left: slot(first1.id).left, width: slot(first1.id).w, top: topOf(first1), height: Math.min(hOf(first1), 150) }} />}
      {head && land !== null && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: yOf(land) - 13, height: 26, zIndex: 95 }}><View style={{ position: 'absolute', left: 4, height: 26, minWidth: 52, borderRadius: 13, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onFill, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{toHM(land)}</Text></View></View>}
      {fx && <Joint key={fx.id} y={fx.y} w={W} phase={fx.phase} still={still} onDone={() => setFx((v) => (v?.id === fx.id ? null : v))} />}
    </ScrollView></View>
    {can && first1 && <Coach id="canvas" hold={!!drag || !!open || box || mine || notes || only} hints={[{ at: brick, show: () => { const y = topOf(first1) - off.current; if (y < 30 || y > view.current - 260) scrollTo(topOf(first1) - view.current * 0.25); }, text: '按住積木上下拖就能改時間，靠近另一塊會扣上。點一下可以看內容。' }, { at: rail, text: '「排程」加新的積木，「收回」復原上一步。把積木拖到「收回」上就會移除。', round: 30 }]} />}
    {can && <View ref={rail} collapsable={false} style={{ position: 'absolute', right: 12, bottom: Math.max(ins.bottom, 14) + 4, gap: 10, zIndex: 100 }}>
      <View ref={undoRef} collapsable={false}><RailBtn icon={drag && !isBlank(drag[0]) ? Trash : Undo} title={drag && !isBlank(drag[0]) ? '放這收回' : '收回'} label={last ? tx`收回：${last}` : '收回'} disabled={!drag && !last} hot={over} onPress={back} /></View>
      <RailBtn icon={Blocks} title="排程" label="排程" main onPress={() => setBox(true)} />
    </View>}
    {box && <Sheet title="選一塊積木" onClose={() => setBox(false)}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{KINDS.filter((k) => k !== 'start' || !blocks.some((x) => isBlank(x.id))).map((k) => <Tile key={k} kind={k} onPress={(e) => add(k, e)} />)}</View>
      <View style={{ gap: 8, marginTop: 16 }}><SmoothBtn b={b} day={n} onDone={() => setBox(false)} />{bare(b) > 0 && <Btn kind="soft" icon={KIND.stay.icon} title={tx`放進每晚住宿（${bare(b)} 晚）`} onPress={() => { setBox(false); run(() => putStays(b.trip.id), '每晚的住宿放好了'); }} />}<Btn kind="soft" icon={Mark} title="我的積木" onPress={() => { setBox(false); setTimeout(() => setMine(true), Platform.OS === 'ios' ? 420 : 0); }} /><Btn kind="soft" icon={Bot} title="請 AI 排一份" onPress={() => { setBox(false); router.push({ pathname: '/trip/plan', params: { id: b.trip.id } }); }} /></View>
    </Sheet>}
    {mine && <MineSheet city={tripOn(b.trip, n).destination} onClose={() => setMine(false)} onPick={(t) => { setMine(false); run(() => saveBlock(b.trip.id, { ...fromTemplate(t), id: newId(), trip_id: b.trip.id, day_no: n, sort_order: list.length }, null), tx`已加入「${t.title}」`).then((ok) => { if (ok) { wait.current = peekAdded(); setDrop((v) => v + 1); } }); }} />}
    {notes && <Sheet title="要留意的地方" onClose={() => setNotes(false)}>{warn.map((w) => <T key={w} style={{ marginBottom: 12 }}>{w}</T>)}</Sheet>}
    {sel && !isBlank(sel.id) && <BlockSheet b={b} i={sel} at={blocks.find((x) => x.id === sel.id) ?? null} onClose={() => setOpen(null)} {...(can ? { onEdit: async () => { setOpen(null); await ready(); router.push({ pathname: '/trip/item', params: { trip: b.trip.id, id: sel.id } }); }, onNudge: (m) => nudge(sel.id, m), onJoin: above(sel.id) ? () => { if (place(stackOf(blocks, sel.id), above(sel.id)!.to, sel.title)) buzz.click(); } : null, onRemove: () => remove(sel) } : null)} />}
    {wall && <Sheet title={wall.booking.title} onClose={() => setOpen(null)}>
      <M style={{ fontSize: 15, marginBottom: 12 }}>{tx`已訂的${BOOKING[wall.booking.type].name}，時間照訂單，不能在畫布上移動。`}</M>
      {wall.booking.type === 'flight' && <FlightPanel b={b} id={wall.booking.id} />}
      <View style={{ gap: 8, marginTop: 12 }}><Btn title="開啟訂單" onPress={() => { setOpen(null); router.push({ pathname: '/booking/form', params: { trip: b.trip.id, id: wall.booking.id } }); }} />{wall.booking.type !== 'flight' && wall.booking.location ? <LinkBtn title="在 Google 地圖開啟" url={mapSearch(wall.booking.location, '')} /> : null}</View>
    </Sheet>}
  </View>;
}

/** 最左側的刻度:每 30 分鐘一格 */
function Ruler({ W }: { W: number }) {
  const c = useC();
  return useMemo(() => <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: W, bottom: 0 }}>
    <View style={{ position: 'absolute', left: RULER - 8, top: yOf(0), width: 1, height: DAY * PX, backgroundColor: c.line }} />
    {Array.from({ length: DAY / SLOT + 1 }, (_, i) => { const hour = i % 2 === 0; return <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: yOf(i * SLOT) - 10, height: 20, justifyContent: 'center' }}>
      <Text style={{ position: 'absolute', left: 6, width: 38, textAlign: 'right', fontSize: hour ? 13 : 12, lineHeight: 20, fontWeight: hour ? '700' : '400', color: hour ? c.ink : c.mu, fontVariant: ['tabular-nums'] }}>{i === DAY / SLOT ? '24:00' : toHM(i * SLOT)}</Text>
      <View style={{ position: 'absolute', left: RULER - (hour ? 14 : 11), width: hour ? 13 : 7, height: hour ? 2 : 1, backgroundColor: hour ? c.ink : c.mu }} />
      <View style={{ position: 'absolute', left: RULER, right: 0, height: 1, backgroundColor: c.line, opacity: hour ? 0.9 : 0.45 }} />
    </View>; })}
  </View>, [W, c]);
}
function NowLine() {
  const c = useC(), [m, set] = useState(toMin(nowLocal().slice(11, 16))); useEffect(() => { const t = setInterval(() => set(toMin(nowLocal().slice(11, 16))), 30000); return () => clearInterval(t); }, []);
  return <View pointerEvents="none" aria-label={tx`現在 ${toHM(m)}`} style={{ position: 'absolute', left: RULER - 12, right: 0, top: yOf(m) - 4, height: 8, justifyContent: 'center', zIndex: 30 }}><View style={{ height: 2, backgroundColor: c.fill }} /><View style={{ position: 'absolute', left: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: c.fill }} /></View>;
}
const line = { color: BLOCK_INK, fontVariant: ['tabular-nums' as const] };
function Face({ icon: I, title, sub, where, h, w, badges, end }: { icon: IconT; title: string; sub: string; where?: string | null; h: number; w: number; badges?: ReactNode; end?: string | null }) {
  const slim = w < 130; // 時間重疊、並排顯示的時候
  if (h < 48) { const s = h < 30 ? 13 : 15; return <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: h > 38 ? 12 : 9, paddingRight: 12, paddingTop: h > 38 ? 5 : 0 }}><I size={s} color={BLOCK_INK} strokeWidth={2.4} />{h <= 38 && !slim && <View style={{ width: TAB.x + TAB.w - 9 - s - 8 }} />}<Text numberOfLines={1} style={[line, { flex: 1, fontSize: s, lineHeight: s + 5, fontWeight: '700' }]}>{title}</Text>{!slim && <Text style={[line, { fontSize: 13, lineHeight: s + 5 }]}>{sub.slice(0, 5)}</Text>}</View>; }
  return <View style={{ flex: 1, paddingHorizontal: w < 64 ? 5 : slim ? 9 : 12, paddingTop: 11, paddingBottom: 6, overflow: 'hidden' }}>
    <View style={{ flexDirection: 'row', gap: 7 }}><View style={{ paddingTop: 2 }}><I size={18} color={BLOCK_INK} strokeWidth={2.4} /></View><Text numberOfLines={h > 110 ? 2 : 1} style={[line, { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '700' }]}>{title}</Text></View>
    <Text numberOfLines={1} style={[line, { fontSize: w < 64 ? 13 : 14, lineHeight: 20, marginLeft: slim ? 0 : 25 }]}>{slim ? sub.slice(0, 5) : sub}</Text>
    {where && h > 78 ? <Text numberOfLines={h > 100 ? 2 : 1} style={[line, { fontSize: 14, lineHeight: 20, marginLeft: slim ? 0 : 25 }]}>{where}</Text> : null}
    {h > (where ? 112 : 92) && !slim && badges ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginLeft: 25, marginTop: 6 }}>{badges}</View> : null}
    {end && h > 150 ? <Text style={[line, { position: 'absolute', left: 37, bottom: 10, fontSize: 14, fontWeight: '700' }]}>{end}</Text> : null}
  </View>;
}
function BlockView({ x, at, left, w, top, drop, glide, still, pos, lit, dim, cover, z, pan, onOpen }: { x: Block; at: number; left: number; w: number; top: number; drop: number; glide: Map<string, { x: number; y: number }>; still: boolean; pos: Animated.ValueXY | null; lit: boolean; dim: boolean; cover: number; z: number; pan: object | null; onOpen: () => void }) {
  const c = useC(), i = x.item, off = useRef(new Animated.ValueXY()).current, was = useRef({ top, left }), lift = useRef(new Animated.Value(0)).current, start = i.kind === 'start', h = start ? START_H : hOf(x);
  // 位置改變時滑過去;剛放下的從手指的位置滑回來
  useLayoutEffect(() => {
    const g = glide.get(x.id), from = g ?? { x: was.current.left - left, y: was.current.top - top }; glide.delete(x.id); was.current = { top, left };
    if ((!from.x && !from.y) || still) { off.setValue({ x: 0, y: 0 }); return; }
    off.setValue(from); Animated.spring(off, { toValue: { x: 0, y: 0 }, useNativeDriver: false, speed: 22, bounciness: g ? 8 : 3 }).start();
  }, [top, left, drop]);
  const held = !!pos; useEffect(() => { if (still) return; Animated.spring(lift, { toValue: held ? 1 : 0, useNativeDriver: false, speed: 30, bounciness: 10 }).start(); }, [held, still]);
  useEffect(() => { if (!lit || still) return; lift.setValue(1); Animated.spring(lift, { toValue: 0, useNativeDriver: false, speed: 8, bounciness: 14 }).start(); }, [lit]);
  const badges = badgesOf(i), place = i.data?.address ?? i.area, where = place && place !== i.title ? place : i.kind === 'transport' ? i.data?.line : null;
  // 只能看的人:點一下看內容,手指滑過積木時照常捲動
  const touch = pan ?? { onStartShouldSetResponder: () => true, onResponderTerminationRequest: () => true, onResponderRelease: onOpen };
  return <Animated.View {...touch} accessible role="button" tabIndex={0} aria-label={tx`積木 ${i.title}`} accessibilityValue={{ text: flight(i) ?? range(x.from, x.to) }} accessibilityHint={tr(pan ? '點一下看內容，按住拖動可以改時間' : '點一下看內容')} onAccessibilityTap={onOpen} {...(web ? { onKeyDown: (e: any) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } } } : null)}
    style={[{ position: 'absolute', left, top, width: w, height: h, zIndex: z, opacity: dim ? 0.45 : i.done ? 0.6 : 1, transform: [...(pos ? [{ translateX: pos.x }, { translateY: pos.y }] : []), { translateX: off.x }, { translateY: off.y }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }] }, web ? ({ touchAction: pan ? 'none' : 'auto', userSelect: 'none', cursor: !pan ? 'pointer' : held ? 'grabbing' : 'grab' } as object) : null]}>
    <Brick w={w} h={h} color={KIND[i.kind].color} stroke={lit ? c.ink : undefined} notch={!start} />
    <View pointerEvents="none" style={{ flex: 1, paddingTop: cover }}><Face icon={iconOf(i)} title={i.title} sub={flight(i) ? tx`${toHM(at)} 出發` : range(at, at + x.to - x.from)} where={at === x.from ? flight(i) ?? where : where} w={w} h={h - cover} badges={badges.length ? badges.slice(0, 3).map((y) => <Mini key={y.text} {...y} />) : null} /></View>
  </Animated.View>;
}
function WallBlock({ x, left, w, onPress }: { x: Wall; left: number; w: number; onPress: () => void }) {
  const m = BOOKING[x.booking.type], h = hOf(x), live = x.booking.live, state = x.booking.type === 'flight' && live && live.state !== 'scheduled' && live.state !== 'unknown' ? STATE_NAME[live.state][0] : null, ends = x.booking.type === 'flight' || x.booking.type === 'train';
  return <Pressable role="button" aria-label={tx`訂單 ${x.booking.title}`} onPress={() => { if (tapAllowed()) onPress(); }} style={{ position: 'absolute', left, top: yOf(x.from), width: w, height: h, zIndex: 50, opacity: x.booking.off ? 0.5 : 1 }}>
    <Brick w={w} h={h} color={BOOKING_COLOR} notch={x.solid} tab={x.solid} ticket={h > 150 ? h - 44 : undefined} />
    <Face icon={m.icon} title={x.role === 'end' ? tx`${m.end}：${x.booking.title}` : x.booking.title} sub={x.solid || x.booking.off ? range(x.from, x.to) : `${toHM(x.from)} ${tr(x.role === 'start' ? m.start : m.end)}`} where={x.booking.type === 'flight' ? null : x.booking.location} w={w} h={h} badges={state ? <Mini icon={['delayed', 'cancelled', 'diverted'].includes(live!.state) ? Alert : undefined} text={x.booking.off ? '航班取消' : tx`航班${state}`} /> : null} end={ends && x.to < DAY ? `${toHM(x.to)} ${tr(m.end)}` : null} />
  </Pressable>;
}
/** 接點動畫。near:接縫亮起並呼吸;click:火花往兩側散開 */
function Joint({ y, w, phase, still, onDone }: { y: number; w: number; phase: 'near' | 'click'; still: boolean; onDone: () => void }) {
  const c = useC(), v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (phase === 'near') { if (still) { v.setValue(1); return; } const a = Animated.sequence([Animated.spring(v, { toValue: 1, useNativeDriver: false, speed: 24, bounciness: 10 }), Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 0.82, duration: 380, useNativeDriver: false }), Animated.timing(v, { toValue: 1, duration: 380, useNativeDriver: false })]))]); a.start(); return () => a.stop(); }
    const a = Animated.timing(v, { toValue: 1, duration: still ? 260 : 520, easing: Easing.out(Easing.cubic), useNativeDriver: false }); a.start(({ finished }) => { if (finished) onDone(); }); return () => a.stop();
  }, []);
  const mid = RULER + TAB.x + TAB.w / 2;
  if (phase === 'near') return <Animated.View pointerEvents="none" aria-label={tr('對準了')} style={{ position: 'absolute', zIndex: 96, left: RULER, width: w, top: y - 3, height: 5, borderRadius: 3, backgroundColor: c.fill, opacity: v, transform: [{ scaleX: v }], boxShadow: `0 0 14px ${c.fill}` }} />;
  return <View pointerEvents="none" aria-label={tr('扣上了')} style={{ position: 'absolute', zIndex: 96, left: 0, right: 0, top: y, height: 0 }}>
    <Animated.View style={{ position: 'absolute', left: RULER, width: w, top: -3, height: 5, borderRadius: 3, backgroundColor: c.ink, opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1, 0] }) }} />
    {!still && <Animated.View style={{ position: 'absolute', left: mid - 22, top: -22, width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: c.fill, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.9] }) }] }} />}
    {!still && [0, 1].flatMap((side) => [-24, 0, 24].map((deg) => <Animated.View key={side + '/' + deg} style={{ position: 'absolute', top: -1.5, left: side ? RULER + w - 4 : RULER - 14, width: 18, height: 3, borderRadius: 2, backgroundColor: c.fill, opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }), transform: [{ rotate: `${side ? deg : 180 - deg}deg` }, { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 22] }) }, { scaleX: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.2, 1, 0.4] }) }] }} />))}
  </View>;
}
function RailBtn({ icon: I, title, label, main, hot, disabled, onPress }: { icon: IconT; title: string; label: string; main?: boolean; hot?: boolean; disabled?: boolean; onPress: () => void }) {
  const c = useC(), bg = hot ? c.badFill : main ? c.fill : c.float, fg = hot || main ? c.onFill : c.ink;
  return <Pressable role="button" aria-label={tr(label)} disabled={disabled} aria-disabled={disabled} onPress={() => { if (tapAllowed()) onPress(); }} style={({ pressed }) => ({ width: 68, height: 68, borderRadius: 24, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', gap: 2, transform: [{ scale: hot ? 1.12 : pressed ? 0.95 : 1 }] })}>
    <View style={{ alignItems: 'center', gap: 2, opacity: disabled ? 0.45 : 1 }}><I size={24} color={fg} strokeWidth={2.2} /><Text style={{ color: fg, fontSize: 14, lineHeight: 19, fontWeight: '700' }}>{title}</Text></View>
  </Pressable>;
}
/** 積木盒裡的一塊 */
function Tile({ kind, onPress }: { kind: ItemKind; onPress: (e: GestureResponderEvent) => void }) {
  const k = KIND[kind], I = k.icon, [w, setW] = useState(0);
  return <Pressable role="button" aria-label={tx`加入${k.name}積木`} onPress={(e) => { if (tapAllowed()) onPress(e); }} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={({ pressed }) => ({ width: '46%', flexGrow: 1, height: 76, marginBottom: TAB.d, opacity: pressed ? 0.75 : 1 })}>
    <Brick w={w} h={76} color={k.color} notch={kind !== 'start'} />
    <View style={{ flex: 1, paddingHorizontal: 12, paddingTop: 14 }}><View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}><I size={19} color={BLOCK_INK} strokeWidth={2.4} /><Text style={{ color: BLOCK_INK, fontWeight: '800', fontSize: 16, lineHeight: 22 }}>{k.name}</Text></View><Text numberOfLines={1} style={{ color: BLOCK_INK, fontSize: 13, lineHeight: 19 }}>{k.hint}</Text></View>
  </Pressable>;
}
