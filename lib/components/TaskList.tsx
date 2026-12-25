// 首頁旅程卡下半部「接下來要做的」:最急的在最上面,一列一件事
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import Bell from 'lucide-react-native/icons/bell';
import Flag from 'lucide-react-native/icons/circle-dot';
import Stamp from 'lucide-react-native/icons/book-user';
import Ticket from 'lucide-react-native/icons/ticket';
import Bag from 'lucide-react-native/icons/luggage';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { nowLocal } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { homeTasks, type HomeTask } from '../homeTasks.ts';
import { Text } from '../Txt';
import { tapAllowed } from '../useDirty';
import { M, R, S, Tag, useC, type IconT } from '../ui';

const ICON: Record<HomeTask['icon'], IconT> = { bell: Bell, next: Flag, visa: Stamp, book: Ticket, pack: Bag };
export function TaskList({ b, max, flat }: { b: Bundle; max?: number; /** 自己一張卡時,上面不用線 */ flat?: boolean }) {
  const c = useC(), router = useRouter(), list = homeTasks(b, nowLocal(), max); if (!list.length) return null;
  return <View style={{ paddingHorizontal: S.l, paddingBottom: S.xs }}>{list.map((x) => { const I = ICON[x.icon]; return <Pressable key={x.key} role="button" onPress={() => { if (tapAllowed()) router.push(x.to === 'list' ? { pathname: '/trip/checklist', params: { id: b.trip.id } } : x.to === 'pack' ? { pathname: '/trip/packing', params: { id: b.trip.id } } : `/trip/${b.trip.id}`); }}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.m, minHeight: 60, paddingVertical: S.s, borderTopWidth: flat ? 0 : 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}>
    <View style={{ width: 36, height: 36, borderRadius: R.s, backgroundColor: x.when ? c.warnSoft : c.okSoft, alignItems: 'center', justifyContent: 'center' }}><I size={19} color={x.when ? c.warn : c.brand} /></View>
    <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: c.ink, fontSize: 16, lineHeight: 22, fontWeight: '600' }}>{x.title}</Text><M lines={1} style={{ lineHeight: 19 }}>{x.sub}</M></View>
    {x.when ? <Tag text={x.when} tone="warn" /> : <ChevronRight size={18} color={c.mu} />}
  </Pressable>; })}</View>;
}
