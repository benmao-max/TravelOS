// 景點、集合、出發、分頭行動、票券與車票的畫面
import { tx, join } from '../i18n.ts';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { shortDate } from '@core/dates.ts';
import { canEdit, type Bundle } from '@core/types.ts';
import { range } from '../canvas.ts';
import { ItemBody } from '../Blocks';
import { stopOf, type Step } from '../journey.ts';
import { mapSearch } from '../links';
import { BLOCK_INK, BOOKING, KIND } from '../meta';
import { Btn, Card, LinkBtn, M, Row, T, useC } from '../ui';
import { Big, CopyI, Fact, useCopy } from './bits';
import { PassBtn } from './PassSheet';

export function StopView({ b, s, onGo }: { b: Bundle; s: Step; onGo: () => void }) {
  const c = useC(), router = useRouter(), copy = useCopy(), i = s.item, x = s.booking, m = x ? BOOKING[x.type] : null, I = i ? KIND[i.kind].icon : m!.icon, stop = stopOf(s), empty = i && !i.note && !i.data?.guide && !i.data?.todo?.length && !i.data?.people?.length && !i.data?.groups && !i.data?.links?.length;
  return <View>
    <Row style={{ alignItems: 'flex-start', gap: 14, marginBottom: 14 }}><View style={{ width: 60, height: 60, borderRadius: 20, backgroundColor: i ? KIND[i.kind].color : c.accentFill, alignItems: 'center', justifyContent: 'center' }}><I size={30} color={BLOCK_INK} strokeWidth={2.2} /></View><View style={{ flex: 1 }}><Big size={28}>{s.title}</Big><M style={{ fontSize: 15 }}>{join([range(s.from, s.to), i?.data?.address ?? i?.area ?? x?.location], '  ')}</M></View></Row>
    {x && m && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}><Fact hot name={m.start} value={x.start_local?.slice(11) ?? null} />{m.end && <Fact name={m.end} value={x.end_local?.slice(11) ?? null} />}<Fact name="日期" value={x.start_local ? shortDate(x.start_local.slice(0, 10)) : null} /></View>}
    {x && <PassBtn b={b} x={x} main />}
    {x?.confirmation_code && <Btn kind="soft" icon={CopyI} title={tx`訂位代號 ${x.confirmation_code}`} onPress={() => copy(x.confirmation_code!)} style={{ marginBottom: 12 }} />}
    {stop && s.kind !== 'start' && <Row style={{ marginBottom: 14 }}><Btn style={{ flex: 1 }} title={x?.type === 'train' ? '導航到車站' : '怎麼去'} onPress={onGo} /><LinkBtn style={{ flex: 1 }} title="Google 地圖" url={stop.lat !== null ? `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}` : mapSearch(stop.address ?? stop.name, b.trip.destination)} /></Row>}
    {i && <Card>{empty ? <T style={{ color: c.mu }}>{i.data?.leg && ['前往市區', '前往飯店'].includes(i.title) ? '記錄住宿之後，這裡會直接帶你到飯店。' : i.data?.leg && i.title === '回家' ? '回家的路上慢慢來，這趟旅程到這裡結束。' : '還沒有攻略或待辦。在排程裡點這塊積木就能補上。'}</T> : <ItemBody b={b} i={i} bare />}</Card>}
    {(x || canEdit(b)) && <Btn kind="text" small title={x ? '開啟訂單' : '修改這塊積木'} onPress={() => router.push(x ? { pathname: '/booking/form', params: { trip: b.trip.id, id: x.id } } : { pathname: '/trip/item', params: { trip: b.trip.id, id: i!.id } })} />}
  </View>;
}
