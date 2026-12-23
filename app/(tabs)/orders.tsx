import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Plus from 'lucide-react-native/icons/plus';
import { todayStr } from '@core/dates.ts';
import { canOrder } from '@core/types.ts';
import { BookingCard } from '@/lib/BookingCard';
import { useStore } from '@/lib/store';
import { Btn, Chips, Empty, Gap, H1, Screen } from '@/lib/ui';

const F = [['next', '即將使用'], ['pay', '待付款'], ['all', '全部']] as const;
export default function Orders() {
  const { bundles, active } = useStore(), router = useRouter(), ins = useSafeAreaInsets();
  const [f, setF] = useState<(typeof F)[number][0]>('next');
  const rows = bundles.flatMap((b) => b.bookings.map((x) => ({ x, t: b.trip.title }))).sort((p, q) => (p.x.start_local ?? '9').localeCompare(q.x.start_local ?? '9'))
    .filter(({ x }) => f === 'all' || (f === 'pay' ? x.status === 'pending_payment' : x.status !== 'cancelled' && (!x.start_local || (x.end_local ?? x.start_local).slice(0, 10) >= todayStr())));
  return (
    <Screen clear>
      <H1 style={{ marginTop: ins.top }}>訂單</H1><Gap />
      <Chips label="篩選訂單" items={F} value={f} onChange={setF} />
      {rows.map(({ x, t }) => <BookingCard key={x.id} x={x} trip={t} />)}
      {!rows.length && <Empty title={f === 'pay' ? '沒有待付款的訂單' : bundles.some((b) => b.bookings.length) ? '沒有即將使用的訂單' : '還沒有訂單'} body={bundles.some((b) => b.bookings.length) ? '過去或已取消的訂單在「全部」裡。' : '在外部平台訂好後記錄在這裡，行程、提醒與預算會一起更新。'} />}
      <Btn icon={Plus} title="記錄訂單" onPress={() => { const own = active && canOrder(active) ? active : bundles.find(canOrder); if (own) router.push({ pathname: '/booking/form', params: { trip: own.trip.id } }); else router.push('/trip/form'); }} />
    </Screen>
  );
}
