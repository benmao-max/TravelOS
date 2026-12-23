// 示範旅途的操作列:一直在畫面最上面,說明這一幕在看什麼,隨時可以換幕或結束
import { useCallback } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Prev from 'lucide-react-native/icons/chevron-left';
import X from 'lucide-react-native/icons/x';
import { forgetSteps, settled } from '../canvasOps';
import { tr, tx } from '../i18n.ts';
import { takeCode } from '../invite.ts';
import { dropPasses } from '../passes';
import { swapRepo } from '../repo';
import { useStore } from '../store';
import { forgetLive } from '../team';
import { Text } from '../Txt';
import { useC } from '../ui';
import { DEMO, DemoRepo, SCENES } from './tour.ts';
import { demoOn, setDemo, useDemo } from './state.ts';

let stage: DemoRepo | null = null;
/** 開始、換幕、結束。示範期間資料來源整個換掉,結束再換回來 */
export function useTour() {
  const router = useRouter(), { reload, profile, stash, signedIn } = useStore(), me = profile.display_name;
  const play = useCallback(async (i: number) => {
    if (!stage) return; const s = SCENES[Math.max(0, Math.min(i, SCENES.length - 1))]; forgetSteps(DEMO); forgetLive(); stage.play(SCENES.indexOf(s)); setDemo({ on: true, i: SCENES.indexOf(s) }); await reload();
    if (router.canDismiss()) router.dismissAll(); router.push(s.to(DEMO)); // 每一幕都從最底層打開,不會越疊越多
  }, [reload, router]);
  const start = useCallback(async (i = 0) => { if (demoOn()) return play(i); await settled(); stage = new DemoRepo(me); stash(true); swapRepo(stage); await play(i); }, [play, me, stash]);
  /** go:結束後要去的地方;示範途中收到的邀請碼會在這之後打開 */
  const leave = useCallback(async (go?: () => void) => {
    if (!demoOn()) return; if (router.canDismiss()) router.dismissAll();
    stage?.stop(); stage = null; forgetSteps(DEMO); forgetLive(); swapRepo(null); setDemo({ on: false, i: 0 }); stash(false); go?.(); reload(); dropPasses((p) => p.trip_id === DEMO).catch(() => {});
    if (signedIn) { const code = await takeCode(); if (code) router.push({ pathname: '/join', params: { code } }); }
  }, [reload, router, stash, signedIn]);
  return { start, play, leave };
}

export function DemoBar() {
  const c = useC(), ins = useSafeAreaInsets(), { i } = useDemo(), { play, leave } = useTour(), s = SCENES[i], end = i === SCENES.length - 1, slim = useWindowDimensions().width < 360;
  const Round = ({ icon: I, label, off, onPress }: { icon: typeof X; label: string; off?: boolean; onPress: () => void }) => <Pressable role="button" aria-label={tr(label)} aria-disabled={off} disabled={off} onPress={onPress} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : pressed ? 0.5 : 1 })}><I size={21} color={c.onNight} /></Pressable>;
  return <View role="region" aria-label={tr('示範旅途')} style={{ backgroundColor: c.night, paddingTop: ins.top }}><View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingLeft: 16, paddingRight: 8, paddingBottom: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
      <Text numberOfLines={1} style={{ flex: 1, color: c.onNight, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{slim ? `${i + 1}/${SCENES.length}` : tx`示範旅途 ${i + 1}/${SCENES.length}`}</Text>
      <Round icon={Prev} label="上一幕" off={i === 0} onPress={() => play(i - 1)} />
      {!end && <Pressable role="button" onPress={() => play(i + 1)} style={({ pressed }) => ({ minHeight: 40, borderRadius: 20, paddingHorizontal: 18, justifyContent: 'center', backgroundColor: c.accentFill, opacity: pressed ? 0.75 : 1 })}><Text style={{ color: c.onAccent, fontSize: 15, fontWeight: '800' }}>下一幕</Text></Pressable>}
      <Round icon={X} label="結束示範" onPress={() => leave()} />
    </View>
    <Text aria-live="polite" style={{ color: c.onNight, fontSize: 14, lineHeight: 20, paddingRight: 8 }}><Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{s.title}</Text>{'  '}{tr(s.text)}</Text>
  </View></View>;
}
