// 探索下方的推薦目的地:地標、名稱、國家
import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../Txt';
import { tapAllowed } from '../useDirty';
import { FLOAT, M, R, S, useC } from '../ui';

export function DestCard({ name, sub, art, onPress }: { name: string; sub: string; art: ReactNode; onPress: () => void }) {
  const c = useC();
  return <Pressable role="button" aria-label={name} onPress={() => { if (tapAllowed()) onPress(); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.s, minHeight: 72, minWidth: 132, paddingLeft: S.m, paddingRight: S.l, borderRadius: R.l, backgroundColor: c.float, ...FLOAT, opacity: pressed ? 0.75 : 1 })}>
    {art}<View><Text style={{ color: c.ink, fontSize: 16, lineHeight: 22, fontWeight: '700' }}>{name}</Text><M style={{ fontSize: 13, lineHeight: 18 }}>{sub}</M></View>
  </Pressable>;
}
