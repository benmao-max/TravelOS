// 選交通工具。主要地區:一張照片配一個名稱,左右滑,沒有照片的畫圖示;其他地區照舊是文字按鈕
import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Check from 'lucide-react-native/icons/check';
import type { Mode3 } from '@core/types.ts';
import { MODE } from '../flow.ts';
import { hasRides, rideOf } from '../../data/ridePhotos.ts';
import { MODE_ICON } from '../meta';
import { tr } from '../i18n.ts';
import { Text } from '../Txt';
import { tapAllowed } from '../useDirty';
import { Chips, R, useC } from '../ui';
import { RideThumb } from './RideShot';

export function RidePick({ value, country, onChange }: { value: Mode3; country?: string | null; onChange: (m: Mode3) => void }) {
  const c = useC(), sc = useRef<ComponentRef<typeof ScrollView>>(null), n = (Object.keys(MODE) as Mode3[]).indexOf(value);
  useEffect(() => { const t = setTimeout(() => sc.current?.scrollTo({ x: Math.max(0, n * 126 - 110), animated: false }), 60); return () => clearTimeout(t); }, []); // 一打開就看得到現在選的
  if (!hasRides(country)) return <Chips label="乘坐工具" items={(Object.keys(MODE) as Mode3[]).map((k) => [k, MODE[k].name] as const)} value={value} onChange={onChange} />;
  return <ScrollView ref={sc} horizontal showsHorizontalScrollIndicator={false} role="radiogroup" aria-label={tr('乘坐工具')} style={{ marginHorizontal: -16, marginBottom: 14, flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>{(Object.keys(MODE) as Mode3[]).map((m) => { const on = m === value, I = MODE_ICON[m]; return <Pressable key={m} role="radio" aria-checked={on} aria-label={tr(MODE[m].name)} onPress={() => { if (tapAllowed()) onChange(m); }} style={({ pressed }) => ({ width: 116, borderRadius: R.m, backgroundColor: on ? c.okSoft : c.card, borderWidth: 2, borderColor: on ? c.fill : c.edge, padding: 4, opacity: pressed ? 0.75 : 1 })}>
    {rideOf(m, country) ? <RideThumb mode={m} country={country} w={104} h={68} radius={R.m - 6} /> : <View style={{ width: 104, height: 68, borderRadius: R.m - 6, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><I size={28} color={c.brand} strokeWidth={2} /></View>}
    {on && <View style={{ position: 'absolute', right: 10, top: 10, width: 22, height: 22, borderRadius: 11, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Check size={14} color={c.onFill} strokeWidth={3} /></View>}
    <Text numberOfLines={1} style={{ color: on ? c.brand : c.ink, fontSize: 15, lineHeight: 28, fontWeight: on ? '700' : '600', textAlign: 'center' }}>{MODE[m].name}</Text></Pressable>; })}</ScrollView>;
}
