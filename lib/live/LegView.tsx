// 還沒訂票的一段路程:從哪裡到哪裡、大概多久,訂好後記錄訂單就換成真的班次
import { join, townIn, tx } from '../i18n.ts';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { canOrder, type Bundle } from '@core/types.ts';
import { flight, range } from '../canvas.ts';
import { MODE } from '../flow.ts';
import { BLOCK_INK, iconOf, KIND } from '../meta';
import { rideOf } from '../../data/ridePhotos.ts';
import { span, type Step } from '../journey.ts';
import { dateOfDay, toHM } from '@core/dates.ts';
import { FlyCheck } from '../FlyCheck';
import { linksFor } from '../links';
import { treksOf } from '../trek.ts';
import { countryOf } from '../locale.ts';
import { stopOn, tripOn } from '@core/route.ts';
import { RideShot } from '../components/RideShot';
import { Btn, Card, LinkBtn, M, T } from '../ui';
import { Big, Fact } from './bits';

export function LegView({ b, s }: { b: Bundle; s: Step }) {
  const router = useRouter(), i = s.item!, I = iconOf(i), x = treksOf(b).find((t) => t.key === i.data?.leg), air = (x?.mode ?? i.data?.mode) === 'plane', mode = x?.mode ?? i.data?.mode ?? 'train', land = x?.from.country ?? countryOf(tripOn(b.trip, s.day)), shot = rideOf(mode, land), link = x ? linksFor(air ? 'flight' : 'train', x.to.name, b.trip, { from: x.from.name, hop: x.day })[0] : null;
  return <View>
    {shot && <RideShot mode={mode} country={land} height={176} radius={28} />}<View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginTop: shot ? 14 : 0, marginBottom: 14 }}>{!shot && <View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: KIND.transport.color, alignItems: 'center', justifyContent: 'center' }}><I size={30} color={BLOCK_INK} strokeWidth={2.2} /></View>}<View style={{ flex: 1 }}><Big size={28}>{s.title}</Big><M style={{ fontSize: 15 }}>{join([x ? `${townIn(x.from.name, x.from.country)} → ${townIn(x.to.name, x.to.country)}` : null, flight(i) ? `${toHM(s.from)}  ${flight(i)}` : range(s.from, s.to)], '  ')}</M></View></View>
    {x && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}><Fact name={air ? (x.route?.hops.length ?? 1) > 1 ? '含轉機約' : '飛行約' : tx`${MODE[x.mode].name}約`} value={span(x.mins)} /><Fact name="時差" value={x.shift ? x.shift > 0 ? tx`快 ${span(x.shift)}` : tx`慢 ${span(x.shift)}` : '沒有'} /></View>}
    {x && air && <FlyCheck from={x.from} to={x.to} date={dateOfDay(b.trip.depart_date, x.day)} />}
    <Card><T>{air ? '還沒記錄機票，時間先用估的。訂好後記錄機票，這裡會換成登機門、登機時間與航班動態。' : '還沒記錄車票，時間先用估的。訂好後記錄車票，就會換成真的班次。'}</T></Card>
    {canOrder(b) && <Btn title={air ? '記錄機票' : '記錄車票'} style={{ marginBottom: 8 }} onPress={() => router.push({ pathname: '/booking/form', params: { trip: b.trip.id, type: air ? 'flight' : 'train' } })} />}
    {link && <LinkBtn title={tx`前往 ${link.name}`} url={link.url} />}
  </View>;
}
