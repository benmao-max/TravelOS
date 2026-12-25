// 第一次走到某個畫面時的提示:把要看的地方亮出來,旁邊一句話說明。每個畫面只出現一次,最多兩步
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useDemo } from './demo/state.ts';
import { markCoach, stopCoach, useHello } from './hello.ts';
import { tr, tx } from './i18n.ts';
import { Text } from './Txt';
import { useC } from './ui';

export type Anchor = ComponentRef<typeof View>;
type Ref = RefObject<Anchor | null>;
/** show:目標在畫面外時,先把它捲進來 */
export type Hint = { at: Ref; text: string; round?: number; show?: () => void };
type Box = { x: number; y: number; w: number; h: number };
const measure = (r: Ref) => new Promise<Box | null>((done) => { const v = r.current; if (!v) return done(null); let ok = false; const t = setTimeout(() => { if (!ok) done(null); }, 400); v.measureInWindow((x, y, w, h) => { ok = true; clearTimeout(t); done(w > 0 && h > 0 ? { x, y, w, h } : null); }); });
/** 放在畫面最外層的 View 裡(不能放在捲動區裡面)。hold 是 true 時先不出現 */
export function Coach({ id, hints, hold = false }: { id: string; hints: Hint[]; hold?: boolean }) {
  const c = useC(), focus = useIsFocused(), win = useWindowDimensions(), { on: demo } = useDemo(), h = useHello(), want = h.ready && h.hello && !h.off && !h.seen.includes(id) && focus && !demo && !hold, me = useRef<Anchor>(null), [step, setStep] = useState(0), [box, setBox] = useState<Box | null>(null), [area, setArea] = useState({ w: 0, h: 0 }), fade = useRef(new Animated.Value(0)).current, [tall, setTall] = useState(160), card = useRef<Anchor>(null), live = useRef(hints); live.current = hints;
  useEffect(() => { // 等畫面排好再量位置;量不到(還沒畫出來)就跳過那一步
    setBox(null); if (!want) return; let on = true;
    const t = setTimeout(async () => { const lead = live.current[step]?.show; if (lead) { lead(); await new Promise((r) => setTimeout(r, 150)); if (!on) return; } const root = await measure(me), x = live.current[step] && await measure(live.current[step].at); if (!on || !root) return; const y = x ? { ...x, x: x.x - root.x, y: x.y - root.y } : null; setArea({ w: root.w, h: root.h }); if (!y || y.y > root.h - 20 || y.y + y.h < 20) { if (step + 1 < live.current.length) setStep(step + 1); else if (step > 0) markCoach(id); return; } setBox(y); AccessibilityInfo.announceForAccessibility?.(tr(live.current[step].text)); const still = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false); if (still) fade.setValue(1); else { fade.setValue(0); Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: false }).start(); } }, 450);
    return () => { on = false; clearTimeout(t); };
  }, [want, step, win.width, win.height]);
  useEffect(() => { if (box && Platform.OS === 'web') (card.current as any)?.focus?.({ preventScroll: true }); }, [!!box]); // 鍵盤操作時直接從提示開始
  if (!want) return null; const x = hints[step], more = step + 1 < hints.length, next = () => { if (more) setStep(step + 1); else { markCoach(id); setStep(0); } };
  if (!box || !x) return <View ref={me} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />;
  const P = 6, E = 5, l = Math.max(E, box.x - P), t = Math.max(E, box.y - P), r = Math.min(area.w - E, box.x + box.w + P), b = Math.min(area.h - E, box.y + box.h + P), fits = b + 14 + tall < area.h - 8, below = fits || t < tall + 22, q = Math.min(x.round ?? 24, (r - l) / 2, (b - t) / 2);
  const hole = `M${l + q} ${t}H${r - q}a${q} ${q} 0 0 1 ${q} ${q}V${b - q}a${q} ${q} 0 0 1 ${-q} ${q}H${l + q}a${q} ${q} 0 0 1 ${-q} ${-q}V${t + q}a${q} ${q} 0 0 1 ${q} ${-q}Z`; // 圓角的洞
  return <Animated.View ref={me as any} collapsable={false} style={[StyleSheet.absoluteFill, { zIndex: 999, opacity: fade }]}>
    <Svg pointerEvents="none" width={area.w} height={area.h} style={{ position: 'absolute', left: 0, top: 0 }}><Path d={`M0 0H${area.w}V${area.h}H0Z${hole}`} fill="#111312" fillOpacity={0.62} fillRule="evenodd" /><Path d={hole} fill="none" stroke={c.accentFill} strokeWidth={3} /></Svg>
    <Pressable aria-hidden tabIndex={-1} style={StyleSheet.absoluteFill} onPress={next} />
    <View role="dialog" aria-modal accessibilityViewIsModal onLayout={(e) => setTall(e.nativeEvent.layout.height)} aria-label={tx`使用提示，第 ${step + 1} 個，共 ${hints.length} 個`} style={[{ position: 'absolute', left: 16, right: 16, maxWidth: 480, backgroundColor: c.float, borderRadius: 24, padding: 18, paddingBottom: 10 }, { top: below ? Math.max(8, Math.min(b + 14, area.h - tall - 10)) : t - tall - 14 }]}>
      <View ref={card} collapsable={false} {...(Platform.OS === 'web' ? { tabIndex: -1, style: { outlineStyle: 'none' } as object } : null)}><Text style={{ color: c.ink, fontSize: 17, lineHeight: 26, fontWeight: '600' }}>{x.text}</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}><Pressable role="button" onPress={stopCoach} style={{ minHeight: 44, justifyContent: 'center', paddingRight: 10, flexShrink: 1 }}><Text style={{ color: c.mu, fontSize: 15, fontWeight: '600' }}>不用再提示</Text></Pressable><View style={{ flex: 1 }} />
        <Pressable role="button" onPress={next} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: c.fill }}><Text style={{ color: c.onFill, fontSize: 16, fontWeight: '700' }}>{more ? '下一個' : '知道了'}</Text></Pressable></View>
    </View>
  </Animated.View>;
}
