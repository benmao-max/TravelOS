// 探索上方的類別。放得下就平均排滿,不會有被切掉的;放不下才左右滑,右邊有箭頭提示後面還有
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import More from 'lucide-react-native/icons/chevron-right';
import { Text } from '../Txt';
import { tr } from '../i18n.ts';
import { FLOAT, space, useC } from '../ui';

export function CatBar<K extends string>({ items, value, onChange, label }: { items: readonly (readonly [K, string])[]; value: string; onChange: (k: K) => void; label: string }) {
  const c = useC(), sc = useRef<ComponentRef<typeof ScrollView>>(null), at = useRef(0), [w, setW] = useState(0), [end, setEnd] = useState(false);
  const wide = (s: string) => [...tr(s)].reduce((n, ch) => n + (/[\u1100-\u9fff\uac00-\ud7a3]/.test(ch) ? 15.5 : 8.6), 0), need = items.reduce((n, [, l]) => n + wide(l) + 19, 0) + (items.length - 1) * 6, fits = w === 0 || need <= w;
  const list = items.map(([k, l]) => { const on = value === k; return <Pressable key={k} role="radio" aria-checked={on} onPress={() => onChange(k)} {...space(() => onChange(k))} style={{ minHeight: 44, flexGrow: fits ? 1 : 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: fits ? 6 : 14, borderRadius: 22, borderWidth: 1.5, borderColor: on ? c.fill : c.edge, backgroundColor: on ? c.okSoft : c.float }}><Text numberOfLines={1} style={{ color: on ? c.brand : c.ink, fontSize: 15, fontWeight: on ? '700' : '500' }}>{l}</Text></Pressable>; });
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 44 }}>{fits ? <View role="radiogroup" aria-label={tr(label)} style={{ flexDirection: 'row', gap: 6 }}>{list}</View> : <>
    <ScrollView ref={sc} horizontal showsHorizontalScrollIndicator={false} role="radiogroup" aria-label={tr(label)} scrollEventThrottle={32} onScroll={(e) => { const n = e.nativeEvent; at.current = n.contentOffset.x; setEnd(n.contentOffset.x + n.layoutMeasurement.width > n.contentSize.width - 12); }} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingLeft: 16, paddingRight: 60 }}>{list}</ScrollView>
    {!end && <Pressable role="button" aria-label={tr('看更多類別')} onPress={() => sc.current?.scrollTo({ x: at.current + w * 0.7, animated: true })} style={{ position: 'absolute', right: -8, top: 0, width: 44, height: 44, borderRadius: 22, backgroundColor: c.float, ...FLOAT, alignItems: 'center', justifyContent: 'center' }}><More size={20} color={c.ink} /></Pressable>}</>}</View>;
}
