// 第一次打開:選語言,再用三頁說清楚這個 App 怎麼用。隨時可以跳過,之後在「我的」可以再看
import { Text } from '@/lib/Txt';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, PanResponder, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Play from 'lucide-react-native/icons/play';
import Plane from 'lucide-react-native/icons/plane';
import Turn from 'lucide-react-native/icons/corner-up-right';
import Pin from 'lucide-react-native/icons/map-pin';
import Food from 'lucide-react-native/icons/utensils';
import Check from 'lucide-react-native/icons/check';
import Left from 'lucide-react-native/icons/chevron-left';
import { Brick, TAB } from '@/lib/Brick';
import { useTour } from '@/lib/demo/DemoBar';
import { buzz } from '@/lib/haptics';
import { finishHello, helloDone } from '@/lib/hello.ts';
import { takeCode } from '@/lib/invite.ts';
import { LANGS, tr, tx, type Lang } from '@/lib/i18n.ts';
import { Logo } from '@/lib/Logo';
import { BLOCK_INK, KIND } from '@/lib/meta';
import { useStore } from '@/lib/store';
import { useLang } from '@/lib/Txt';
import { useBusy } from '@/lib/useDirty';
import { Btn, H1, IconBtn, T, useC, type IconT } from '@/lib/ui';

let page = 0; // 換語言時整個畫面會重建,所以記在外面
const LAST = 3;
export default function Welcome() {
  const c = useC(), ins = useSafeAreaInsets(), win = useWindowDimensions(), router = useRouter(), { lang, setLang } = useLang(), { signedIn, reload } = useStore(), tour = useTour(), [busy, guard] = useBusy(), [at, setAt] = useState(page), [still, setStill] = useState(false), again = useRef(helloDone()).current, small = win.height < 700, tiny = win.height < 620, pic = Math.max(206, Math.min(330, win.height - (at === LAST ? 420 : 345) - ins.top - ins.bottom));
  const go = (n: number) => { page = n; setAt(n); };
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); return () => { if (helloDone()) page = 0; }; }, []);
  const out = () => { page = 0; finishHello(); if (again && router.canGoBack()) router.back(); else router.replace(signedIn ? '/' : '/login'); };
  const done = async () => { out(); if (signedIn && !again) { const code = await takeCode(); if (code) router.push({ pathname: '/join', params: { code } }); } }; // 先前打開過邀請:接著加入
  const demo = () => guard(async () => { out(); await tour.start(); });
  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', () => { if (page === 0) return false; go(page - 1); return true; }); return () => h.remove(); }, []); // Android 返回鍵:回上一頁
  const pick = (l: Lang) => { go(1); if (l !== lang) { setLang(l); reload(); } };
  const body = [
    { title: '', text: '' },
    { title: '說一句話，行程就排好', text: '告訴 AI 想去哪裡、去幾天、喜歡什麼。它先排一份草稿，你看過再套用。' },
    { title: '拖動積木，喀一聲扣上', text: '每件事都是一塊積木。按住上下拖就能改時間，靠近另一塊會自動對齊。' },
    { title: '出發後，一次只看下一步', text: '登機、導航、餐廳、集合，到了時間就換到那個畫面，不用自己翻。' },
  ][at];
  return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: ins.top, paddingBottom: Math.max(ins.bottom, 14) }}><View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 12 }}>
      {at > 0 ? <IconBtn round icon={Left} label="返回" color={c.ink} onPress={() => go(at - 1)} /> : <View style={{ paddingLeft: 6 }}><Logo /></View>}
      <View style={{ flex: 1 }} /><Btn small kind="text" title={again ? '關閉' : '跳過'} onPress={done} /></View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingBottom: 12 }}>
      {at === 0 ? <View style={{ flex: 1, justifyContent: 'center' }}>
        <H1 style={{ fontSize: 32, lineHeight: 42 }}>TravelOS</H1><T style={{ color: c.mu, marginBottom: 24 }}>選擇語言 Language</T>
        {LANGS.map(([k, name]) => <Pressable key={k} role="radio" aria-checked={k === lang} onPress={() => pick(k)} style={({ pressed }) => ({ minHeight: 62, borderRadius: 24, paddingHorizontal: 20, marginBottom: 10, flexDirection: 'row', alignItems: 'center', backgroundColor: c.float, borderWidth: 2, borderColor: k === lang ? c.fill : c.float, opacity: pressed ? 0.7 : 1 })}><Text raw style={{ flex: 1, color: c.ink, fontSize: 18, fontWeight: '700' }}>{name}</Text>{k === lang && <Check size={22} color={c.fill} strokeWidth={2.8} />}</Pressable>)}
      </View> : <>
        <View style={{ height: pic, borderRadius: 32, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.edge, overflow: 'hidden', marginTop: 4 }}>{at === 1 ? <Say still={still} pic={pic} /> : at === 2 ? <Snap still={still} pic={pic} /> : <Now still={still} pic={pic} />}</View>
        <H1 style={{ marginTop: tiny ? 12 : small ? 16 : 26, fontSize: tiny ? 21 : small ? 24 : 28, lineHeight: tiny ? 28 : small ? 32 : 37 }}>{body.title}</H1><T style={{ marginTop: tiny ? 2 : 6, fontSize: tiny ? 15 : 17, lineHeight: tiny ? 22 : 26, color: c.mu }}>{body.text}</T></>}
    </ScrollView>
    <View style={{ paddingHorizontal: 20, gap: 8 }}>
      {at > 0 && <View aria-label={tx`第 ${at} 頁，共 ${LAST} 頁`} style={{ flexDirection: 'row', justifyContent: 'center', gap: 7, marginBottom: 6 }}>{[1, 2, 3].map((n) => <View key={n} style={{ height: 8, width: n === at ? 26 : 8, borderRadius: 4, backgroundColor: n === at ? c.fill : c.line }} />)}</View>}
      {at === 0 ? <Btn title="下一步" onPress={() => pick(lang)} /> : at < LAST ? <Btn title="下一步" onPress={() => go(at + 1)} /> : <><Btn icon={Play} title="走一趟示範旅途" busy={busy} onPress={demo} /><Btn kind="soft" title={again ? '知道了' : signedIn ? '直接開始規劃' : '登入或註冊'} disabled={busy} onPress={done} /></>}
    </View>
  </View></View>;
}

const STACK: [keyof typeof KIND, string, string][] = [['start', '09:00', '從飯店出發'], ['place', '09:20', '淺草寺'], ['meal', '11:30', '午餐']];
/** 一句話打完,積木一塊一塊落下來 */
type Pic = { still: boolean; pic: number };
function Say({ still, pic }: Pic) {
  const c = useC(), H = Math.min(52, Math.floor((pic - 124) / 3) - 2), all = tr('下個月去東京五天，想吃美食'), [n, setN] = useState(still ? all.length : 0), drop = useRef(STACK.map(() => new Animated.Value(still ? 1 : 0))).current, [w, setW] = useState(0);
  useEffect(() => { if (still) { setN(all.length); drop.forEach((d) => d.setValue(1)); return; } setN(0); drop.forEach((d) => d.setValue(0)); const t = setInterval(() => setN((v) => { if (v >= all.length) { clearInterval(t); return v; } return v + 1; }), 1400 / all.length); const a = Animated.sequence([Animated.delay(1700), Animated.stagger(260, drop.map((d) => Animated.spring(d, { toValue: 1, useNativeDriver: false, speed: 14, bounciness: 9 })))]); a.start(); return () => { clearInterval(t); a.stop(); }; }, [still]);
  return <View accessible aria-label={tr('示意：說一句話，排出三塊積木')} style={{ flex: 1, padding: 18 }} onLayout={(e) => setW(e.nativeEvent.layout.width - 36)}>
    <View style={{ alignSelf: 'flex-end', maxWidth: '92%', backgroundColor: c.fill, borderRadius: 22, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 11, marginBottom: 20 }}><Text raw style={{ color: c.onFill, fontSize: 16, lineHeight: 23, fontWeight: '600' }}>{all.slice(0, n)}{n < all.length ? '|' : ''}</Text></View>
    {w > 0 && STACK.map(([k, time, name], i) => <Animated.View key={k} style={{ height: H, marginBottom: 2, zIndex: 9 - i, opacity: drop[i], transform: [{ translateY: drop[i].interpolate({ inputRange: [0, 1], outputRange: [-46, 0] }) }] }}><Block kind={k} w={w} h={H} time={time} name={name} first={!i} /></Animated.View>)}
  </View>;
}
function Block({ kind, w, h, time, name, first }: { kind: keyof typeof KIND; w: number; h: number; time: string; name: string; first?: boolean }) {
  const I = KIND[kind].icon; return <><Brick w={w} h={h} color={KIND[kind].color} notch={!first} /><View pointerEvents="none" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, paddingTop: first ? 0 : TAB.d - 3 }}><I size={18} color={BLOCK_INK} strokeWidth={2.4} /><Text numberOfLines={1} style={{ flex: 1, color: BLOCK_INK, fontSize: 16, fontWeight: '700' }}>{name}</Text><Text style={{ color: BLOCK_INK, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{time}</Text></View></>;
}

/** 真的可以拖:把下面那塊拖上去,靠近就扣上 */
const TOP = 26;
function Snap({ still, pic }: Pic) {
  const SIZE = Math.min(74, Math.floor((pic - TOP - 62) / 3.1)), GAP = Math.round(SIZE * 1.1); const c = useC(), [w, setW] = useState(0), y = useRef(new Animated.Value(GAP)).current, off = useRef(GAP), near = useRef(false), [on, setOn] = useState(false), [ok, setOk] = useState(false), S = useRef({ still, GAP }); Object.assign(S.current, { still, GAP }); // 手勢只建立一次,尺寸從這裡讀
  const slide = (to: number, done?: () => void) => { off.current = to; if (S.current.still) { y.setValue(to); done?.(); } else Animated.spring(y, { toValue: to, useNativeDriver: false, speed: 26, bounciness: 9 }).start(() => done?.()); };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { y.stopAnimation(); near.current = off.current === 0; setOn(near.current); buzz.pick(); },
    onPanResponderMove: (_e, g) => { const v = Math.max(0, Math.min(S.current.GAP + 30, off.current + g.dy)), snap = v < 26; if (snap !== near.current) { near.current = snap; setOn(snap); if (snap) buzz.near(); } y.setValue(snap ? 0 : v); },
    onPanResponderRelease: (_e, g) => { if (Math.abs(g.dy) < 5) { const to = off.current === 0 ? S.current.GAP : 0; near.current = to === 0; setOn(to === 0); if (to === 0) { buzz.click(); setOk(true); } return slide(to); } if (near.current) { off.current = 0; y.setValue(0); buzz.click(); setOk(true); } else slide(S.current.GAP); },
    onPanResponderTerminate: () => slide(near.current ? 0 : S.current.GAP),
  })).current;
  return <View style={{ flex: 1 }} onLayout={(e) => setW(e.nativeEvent.layout.width - 70 - 24)}>
    {['09:00', '10:00', '11:00', '12:00'].map((t, i) => <View key={t} pointerEvents="none" style={{ position: 'absolute', left: 14, right: 0, top: TOP - 10 + i * SIZE, flexDirection: 'row', alignItems: 'center', gap: 8, height: 20 }}><Text style={{ width: 42, color: c.mu, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{t}</Text><View style={{ flex: 1, height: 1, backgroundColor: c.line }} /></View>)}
    {w > 0 && <><View style={{ position: 'absolute', left: 70, top: TOP, width: w, height: SIZE, zIndex: 2 }}><Block kind="place" w={w} h={SIZE - 2} time="09:00" name="淺草寺" first /></View>
      <Animated.View {...pan.panHandlers} accessible role="button" aria-label={tr('午餐積木，往上拖就會扣上')} style={[{ position: 'absolute', left: 70, top: TOP + SIZE, width: w, height: SIZE, zIndex: 1, transform: [{ translateY: y }] }, Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object) : null]}><Block kind="meal" w={w} h={SIZE - 2} time={on ? '10:00' : '11:00'} name="午餐" /></Animated.View></>}
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: pic < 260 ? 8 : 16, alignItems: 'center' }}><View style={{ backgroundColor: ok ? c.fill : c.accentFill, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8 }}><Text aria-live="polite" style={{ color: ok ? c.onFill : c.onAccent, fontSize: 15, fontWeight: '700' }}>{ok ? '扣上了！' : '試試看：把午餐往上拖'}</Text></View></View>
  </View>;
}

/** 時間往前走,畫面自己換到下一步 */
const FEED: { time: string; icon: IconT; big: string; text: string }[] = [
  { time: '13:42', icon: Plane, big: '8 分鐘後登機', text: '登機門 C5' }, { time: '09:02', icon: Turn, big: '370 公尺後右轉', text: '步行到淺草寺' }, { time: '09:20', icon: Pin, big: '到了：淺草寺', text: '先在雷門拍照，再求籤' }, { time: '11:30', icon: Food, big: '午餐，已訂位', text: '菜單拍一下就翻成中文' }];
function Now({ still, pic }: Pic) {
  const low = pic < 260;
  const c = useC(), [i, setI] = useState(0), fade = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (still) return; const t = setInterval(() => Animated.timing(fade, { toValue: 0, duration: 180, useNativeDriver: false }).start(({ finished }) => { if (!finished) return; setI((v) => (v + 1) % FEED.length); Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: false }).start(); }), 2400); return () => clearInterval(t); }, [still]);
  const f = FEED[i], I = f.icon;
  return <View style={{ flex: 1, padding: low ? 12 : 18, justifyContent: 'center' }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: low ? 8 : 16 }}>{FEED.map((x, k) => { const J = x.icon; return <View key={x.time} style={{ width: '22.5%', height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 1, backgroundColor: k === i ? c.fill : c.float }}><J size={19} color={k === i ? c.onFill : c.ink} strokeWidth={2.3} /><Text style={{ color: k === i ? c.onFill : c.ink, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{x.time}</Text></View>; })}</View>
    <Animated.View style={{ opacity: fade, backgroundColor: i ? c.float : c.accentFill, borderRadius: 28, padding: low ? 14 : 20, minHeight: low ? 100 : 142, justifyContent: 'center' }}>{!low && <I size={30} color={c.ink} strokeWidth={2.4} />}<Text style={{ color: c.ink, fontSize: low ? 21 : 26, lineHeight: low ? 28 : 34, fontWeight: '800', marginTop: low ? 0 : 8 }}>{f.big}</Text><Text style={{ color: c.ink, fontSize: 16, lineHeight: 24 }}>{f.text}</Text></Animated.View>
  </View>;
}
