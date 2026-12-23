import { join, tr, tx } from './i18n.ts';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { shortDate } from '@core/dates.ts';
import type { Booking } from '@core/types.ts';
import * as Clipboard from 'expo-clipboard';
import Copy from 'lucide-react-native/icons/copy';
import { FlightPanel } from './Flight';
import { useBundle } from './store';
import { BOOKING, STATUS } from './meta';
import { B, Card, IconBtn, M, Row, Tag, twd, useC, useToast } from './ui';

export const when = (s: string | null) => (s ? `${shortDate(s.slice(0, 10))} ${s.slice(11)}` : null);
export function BookingCard({ x, trip }: { x: Booking; trip?: string }) {
  const c = useC(), router = useRouter(), toast = useToast(), m = BOOKING[x.type], I = m.icon, off = x.status === 'cancelled', b = useBundle(x.trip_id);
  return (
    <Card style={{ padding: 0, overflow: 'hidden', opacity: off ? 0.65 : 1 }}>
      <Card label={tx`編輯訂單 ${x.title}`} style={{ borderWidth: 0, marginBottom: 0 }} onPress={() => router.push({ pathname: '/booking/form', params: { id: x.id, trip: x.trip_id } })}>
        <Row style={{ alignItems: 'flex-start', gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><I size={22} color={c.brand} /></View>
          <View style={{ flex: 1 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap' }}><B style={{ flex: 1, minWidth: 100 }}>{x.title}</B><Tag text={STATUS[x.status].name} tone={STATUS[x.status].tone} /></Row>
            <M style={{ fontSize: 15 }}>{x.start_local ? `${tr(m.start)} ${when(x.start_local)}` : '時間未填'}{x.end_local && m.end ? `\n${tr(m.end)} ${when(x.end_local)}` : ''}</M>
            {x.location && <M>{x.location}</M>}
            {(trip || x.price !== null) && <M>{join([trip, x.price !== null ? twd(x.price) : null], ' · ')}</M>}
          </View>
        </Row>
      </Card>
      {x.type === 'flight' && !off && b && x.start_local && <View style={{ borderTopWidth: 1, borderColor: c.line, padding: 16 }}><FlightPanel b={b} id={x.id} /></View>}
      {x.confirmation_code && <Row style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: c.line, paddingLeft: 16, minHeight: 48 }}><M>訂位代號</M><B style={{ flex: 1, letterSpacing: 1 }}>{x.confirmation_code}</B><IconBtn icon={Copy} label="複製訂位代號" onPress={() => { Clipboard.setStringAsync(x.confirmation_code!).then(() => toast('已複製')).catch(() => toast('無法複製，請長按選取', 'bad')); }} /></Row>}
    </Card>
  );
}
