// 示範旅途的最後一幕:看完可以做什麼
import { Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Go from 'lucide-react-native/icons/chevron-right';
import Again from 'lucide-react-native/icons/rotate-ccw';
import { useTour } from '@/lib/demo/DemoBar';
import { useDemo } from '@/lib/demo/state.ts';
import { SCENES } from '@/lib/demo/tour.ts';
import { useStore } from '@/lib/store';
import { useBusy } from '@/lib/useDirty';
import { B, Btn, Card, H1, M, Screen, T, useC } from '@/lib/ui';

export default function DemoEnd() {
  const c = useC(), router = useRouter(), { start, play, leave } = useTour(), { on } = useDemo(), { signedIn } = useStore(), [busy, guard] = useBusy(), list = SCENES.slice(0, -1);
  return <Screen>
    <H1 style={{ marginTop: 8 }}>{on ? '換你排自己的旅程' : '示範旅途'}</H1>
    <T style={{ marginTop: 4, marginBottom: 16 }}>{on ? '從說一句想去哪裡開始，或在地球上點一個國家。' : '不用等到出發，先走一遍旅途中的每個畫面。用的是示範資料，不會動到你的旅程。'}</T>
    {on ? <Btn title={signedIn ? '開始規劃我的旅程' : '登入，開始規劃'} busy={busy} onPress={() => guard(() => leave(() => { if (signedIn) router.navigate('/'); }))} /> : <Btn title="走一趟示範旅途" busy={busy} onPress={() => guard(() => start())} />}
    <Card style={{ marginTop: 18 }}><B style={{ marginBottom: 6 }}>{on ? '想再看哪一段？' : '會看到這些'}</B>{list.map((s, i) => <Pressable key={s.title} role="button" disabled={busy} onPress={() => guard(() => (on ? play(i) : start(i)))} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderTopWidth: i ? 1 : 0, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}><M style={{ width: 24, fontVariant: ['tabular-nums'] }}>{String(i + 1)}</M><T style={{ flex: 1 }}>{s.title}</T><Go size={18} color={c.mu} /></Pressable>)}</Card>
    {on && <Btn kind="soft" icon={Again} title="從頭再看一次" onPress={() => guard(() => play(0))} />}
    {!on && <Btn kind="text" title="回首頁" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
  </Screen>;
}
