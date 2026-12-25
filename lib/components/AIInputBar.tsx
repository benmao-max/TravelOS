// 首頁最主要的入口:一句話開始。按下去打開 AI 面板,不是真的輸入框
import { Pressable, View } from 'react-native';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Up from 'lucide-react-native/icons/arrow-up';
import { Text } from '../Txt';
import { tr } from '../i18n.ts';
import { FLOAT, R, S, useC } from '../ui';

export function AIInputBar({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  const c = useC();
  return <Pressable role="button" aria-label={tr(label)} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.m, minHeight: 64, borderRadius: 32, backgroundColor: c.float, ...FLOAT, paddingLeft: S.l + S.xs, paddingRight: 10, opacity: pressed ? 0.8 : 1 })}>
    <Sparkles size={21} color={c.brand} /><Text style={{ flex: 1, color: c.mu, fontSize: 16, lineHeight: 22, fontWeight: '500' }}>{text}</Text>
    <View style={{ width: 44, height: 44, borderRadius: R.pill, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Up size={21} color={c.onFill} strokeWidth={2.5} /></View>
  </Pressable>;
}
