// 旅行模式共用的小零件
import { Text } from '../Txt';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Speech from 'expo-speech';
import Copy from 'lucide-react-native/icons/copy';
import Volume from 'lucide-react-native/icons/volume-2';
import { takeMe, type Tongue } from '../locale.ts';
import { Btn, FullSheet, LinkBtn, M, useC, useToast, type IconT } from '../ui';

export const Big = ({ children, size = 34, color }: { children: ReactNode; size?: number; color?: string }) => { const c = useC(); return <Text style={{ color: color ?? c.ink, fontSize: size, lineHeight: size * 1.18, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{children}</Text>; };
/** 小標題在上、大字在下的一格資料 */
export const Fact = ({ name, value, icon: I, hot, wide, none = '還沒填' }: { name: string; value: string | null; icon?: IconT; hot?: boolean; wide?: boolean; none?: string }) => { const c = useC(); return <View style={{ flexGrow: 1, flexBasis: wide ? '100%' : '29%', minWidth: 92, backgroundColor: hot ? c.fill : c.float, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 }}><View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>{I && <I size={14} color={hot ? c.onFill : c.mu} />}<Text style={{ color: hot ? c.onFill : c.mu, fontSize: 13, lineHeight: 19, fontWeight: '600' }}>{name}</Text></View><Text style={{ color: value ? (hot ? c.onFill : c.ink) : c.mu, fontSize: value && value.length > 7 ? 17 : 24, lineHeight: 31, fontWeight: '800' }}>{value ?? none}</Text></View>; };
export function useSay() { const toast = useToast(); return (text: string, code: string) => { try { Speech.stop(); Speech.speak(text, { language: code, rate: 0.92, onError: () => toast('這支手機沒有這個語言的語音', 'bad') }); } catch { toast('這支手機沒有這個語言的語音', 'bad'); } }; }
export const useCopy = () => { const toast = useToast(); return (t: string, done = '已複製') => Clipboard.setStringAsync(t).then(() => toast(done)).catch(() => toast('無法複製，請長按選取', 'bad')); };
export const CopyI = Copy;
/** 正在導航、給人看卡片或翻譯時,不要因為時間到了就自動換頁 */
export const HoldCtx = createContext<() => () => void>(() => () => {});
export function useHold(on = true) { const hold = useContext(HoldCtx); useEffect(() => (on ? hold() : undefined), [on, hold]); }
/** 整個畫面的大字,直接轉給店員或司機看。給當地人看的字不能翻成使用者的語言 */
export function ShowCard({ title, big, read, more, code, onClose }: { title: string; big: string; read?: string | null; more?: (string | null | undefined)[]; code: string; onClose: () => void }) {
  useHold(); const c = useC(), say = useSay(), copy = useCopy(), rest = (more ?? []).filter((x): x is string => !!x), all = [big, ...rest].join('\n');
  return <FullSheet title={title} onClose={onClose}><ScrollView style={{ flex: 1, backgroundColor: c.fill, marginHorizontal: 12, borderRadius: 28 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 26, gap: 14 }}>
    <Text raw selectable style={{ color: c.onFill, fontSize: big.length > 40 ? 28 : 38, lineHeight: big.length > 40 ? 40 : 52, fontWeight: '800' }}>{big}</Text>
    {read ? <Text raw style={{ color: c.onFill, fontSize: 17, lineHeight: 26 }}>{read}</Text> : null}
    {rest.map((x) => <Text raw key={x} selectable style={{ color: c.onFill, fontSize: 24, lineHeight: 34, fontWeight: '700' }}>{x}</Text>)}
  </ScrollView><View style={{ flexDirection: 'row', gap: 10, padding: 16 }}><Btn style={{ flex: 1 }} icon={Volume} title="唸出來" onPress={() => say(all, code)} /><Btn style={{ flex: 1 }} kind="soft" icon={Copy} title="複製" onPress={() => copy(all)} /></View></FullSheet>;
}
export const DriverCard = ({ name, address, tongue, onClose }: { name: string; address: string | null; tongue: Tongue; onClose: () => void }) => <ShowCard title="給司機看" big={takeMe(tongue).text} more={[name, address !== name ? address : null]} code={takeMe(tongue).code} onClose={onClose} />;
export const Sources = ({ list }: { list: { title: string; url: string }[] }) => (list.length ? <View style={{ marginTop: 6 }}><M>資料來源</M>{list.slice(0, 5).map((s) => <LinkBtn key={s.url} small kind="text" title={s.title.length > 34 ? `${s.title.slice(0, 33)}…` : s.title} url={s.url} style={{ justifyContent: 'flex-start', paddingLeft: 0, paddingRight: 0 }} />)}</View> : null);
