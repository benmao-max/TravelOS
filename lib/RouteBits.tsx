// 站點的小元件:住幾晚、整趟路線
import { tr, tx } from './i18n.ts';
import { View } from 'react-native';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import Up from 'lucide-react-native/icons/arrow-up';
import X from 'lucide-react-native/icons/x';
import House from 'lucide-react-native/icons/house';
import Arrow from 'lucide-react-native/icons/arrow-right';
import Plane from 'lucide-react-native/icons/plane';
import Alert from 'lucide-react-native/icons/triangle-alert';
import type { Base } from '@core/types.ts';
import { waysOf } from './airCheck.ts';
import { Text } from './Txt';
import { IconBtn, useC } from './ui';

export function NightsRow({ n, auto, at, onChange, onUp, onRemove }: { n: number; auto: boolean; at: number; onChange: (n: number) => void; onUp: (() => void) | null; onRemove: () => void }) {
  const c = useC();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -8, marginBottom: 16 }}>
    {auto ? <Text style={{ flex: 1, color: c.mu, fontSize: 15 }}>{tx`住 ${n} 晚，到回程那天`}</Text> : <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}><IconBtn round icon={Minus} label={tx`第 ${at + 1} 站少住一晚`} color={c.ink} disabled={n <= 1} onPress={() => onChange(n - 1)} /><Text style={{ color: c.ink, fontSize: 16, fontWeight: '700', minWidth: 62, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{tx`住 ${n} 晚`}</Text><IconBtn round icon={Plus} label={tx`第 ${at + 1} 站多住一晚`} color={c.ink} disabled={n >= 29} onPress={() => onChange(n + 1)} /></View>}
    {onUp && <IconBtn icon={Up} label={tx`第 ${at + 1} 站往前移`} color={c.mu} onPress={onUp} />}<IconBtn icon={X} label={tx`移除第 ${at + 1} 站`} color={c.mu} onPress={onRemove} />
  </View>;
}
/** 每一段怎麼飛:直飛、轉機、到不了 */
export function FlyLines({ stops, style }: { stops: Base[]; style?: object }) {
  const c = useC(), l = waysOf(stops); if (!l.length) return null;
  return <View style={[{ gap: 8, marginTop: -6, marginBottom: 16 }, style]}>{l.map((x) => <View key={x.key} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}><View style={{ paddingTop: 3 }}>{x.bad ? <Alert size={16} color={c.warn} /> : <Plane size={16} color={c.mu} />}</View><Text style={{ flex: 1, color: x.bad ? c.warn : c.mu, fontSize: 14, lineHeight: 21 }}>{`${x.title}  ${x.text}`}</Text></View>)}</View>;
}
/** 家 → 東京 → 首爾 → 家。頭尾一樣時用房子表示 */
export function RouteLine({ names, style }: { names: string[]; style?: object }) {
  const c = useC(), round = names.length > 2 && names[0] === names.at(-1);
  return <View accessible aria-label={tx`路線：${names.map((x) => tr(x)).join(' → ')}`} style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 16 }, style]}>
    {names.map((x, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{i > 0 && <Arrow size={14} color={c.mu} />}<View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.soft, borderRadius: 16, minHeight: 32, paddingHorizontal: 11 }}>{round && (i === 0 || i === names.length - 1) && <House size={14} color={c.brand} strokeWidth={2.4} />}<Text style={{ color: c.ink, fontSize: 15, fontWeight: '600' }}>{x}</Text></View></View>)}
  </View>;
}
