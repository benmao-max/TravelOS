// 區塊標題,右邊可以放一個「全部」之類的小按鈕
import { Pressable } from 'react-native';
import { Text } from '../Txt';
import { tapAllowed } from '../useDirty';
import { H2, Row, useC } from '../ui';

export function Section({ title, more, onMore }: { title: string; more?: string; onMore?: () => void }) {
  const c = useC();
  return <Row style={{ minHeight: 44, justifyContent: 'space-between' }}><H2 style={{ flexShrink: 1 }}>{title}</H2>
    {more && <Pressable role="button" onPress={() => { if (tapAllowed()) onMore?.(); }} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingLeft: 12, opacity: pressed ? 0.6 : 1 })}><Text style={{ color: c.brand, fontSize: 15, fontWeight: '600' }}>{more}</Text></Pressable>}</Row>;
}
