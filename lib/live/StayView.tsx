// 還沒記錄訂單的住宿:今晚住哪個城市、去訂、記錄
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, dateOfDay } from '@core/dates.ts';
import { canOrder, type Bundle } from '@core/types.ts';
import { flight } from '../canvas.ts';
import type { Step } from '../journey.ts';
import { linksFor } from '../links';
import { tx } from '../i18n.ts';
import { BLOCK_INK, KIND } from '../meta';
import { stopsOf } from '@core/route.ts';
import { Btn, Card, LinkBtn, M, Row, T } from '../ui';
import { Big } from './bits';

export function StayView({ b, s, onGo }: { b: Bundle; s: Step; onGo: () => void }) {
  const router = useRouter(), i = s.item!, I = KIND.stay.icon, at = dateOfDay(b.trip.depart_date, i.day_no), stop = stopsOf(b.trip).find((x) => x.name === i.area) ?? null, link = linksFor('hotel', i.area ?? b.trip.destination, b.trip, { stay: stop })[0], known = !!i.data?.address || i.lat !== null || !i.data?.leg;
  return <View>
    <Row style={{ alignItems: 'flex-start', gap: 14, marginBottom: 14 }}><View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: KIND.stay.color, alignItems: 'center', justifyContent: 'center' }}><I size={30} color={BLOCK_INK} strokeWidth={2.2} /></View><View style={{ flex: 1 }}><Big size={28}>{s.title}</Big><M style={{ fontSize: 15 }}>{flight(i) ?? i.data?.address ?? i.area ?? ''}</M></View></Row>
    <Card><T>{known ? i.note || '記錄這筆住宿後，訂位代號和退房時間也會一起顯示。' : '還沒記錄住宿。訂好後記錄訂單，這裡會換成飯店的地址、入住時間與訂位代號。'}</T></Card>
    {known && <Btn title="帶我回住宿" style={{ marginBottom: 8 }} onPress={onGo} />}
    {canOrder(b) && <Btn kind={known ? 'soft' : 'main'} title="記錄住宿" style={{ marginBottom: 8 }} onPress={() => router.push({ pathname: '/booking/form', params: { trip: b.trip.id, type: 'hotel', ...(at ? { sd: at, ed: addDays(at, 1) } : {}) } })} />}
    {!known && link && <LinkBtn title={tx`前往 ${link.name}`} url={link.url} />}
  </View>;
}
