// 飯店畫面:入住需要的訂房資訊一次看完,地址可以直接給司機看
import { lang, tx } from '../i18n.ts';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { useRouter } from 'expo-router';
import Bed from 'lucide-react-native/icons/bed-double';
import { dayDiff, shortDate } from '@core/dates.ts';
import type { PlaceInfo } from '@core/travel.ts';
import { canEdit, type Bundle } from '@core/types.ts';
import { pinned, stopOf, type Step } from '../journey.ts';
import { mapSearch } from '../links';
import type { Tongue } from '../locale.ts';
import { STATUS } from '../meta';
import { Btn, Card, H2, IconBtn, LinkBtn, M, Row, T, Tag, twd, useC } from '../ui';
import { demoOn } from '../demo/state.ts';
import { DRIVER } from '../demo/tour.ts';
import { getPlace } from './api';
import { Big, CopyI, DriverCard, Fact, useCopy } from './bits';
import { PassBtn } from './PassSheet';

export function HotelView({ b, s, tongue, onGo }: { b: Bundle; s: Step; tongue: Tongue; onGo: () => void }) {
  const c = useC(), router = useRouter(), copy = useCopy(), x = b.bookings.find((y) => y.id === s.booking!.id) ?? s.booking!, stop = pinned(b, stopOf(s)!), [place, setPlace] = useState<PlaceInfo | null>(null), [driver, setDriver] = useState(false), [w, setW] = useState(0), out = s.role === 'end', n = x.start_local && x.end_local ? dayDiff(x.start_local.slice(0, 10), x.end_local.slice(0, 10)) : null;
  useEffect(() => { let on = true; getPlace(stop, b.trip.destination, tongue).then((v) => { if (on) setPlace(v); }); return () => { on = false; }; }, [stop.name, stop.address]);
  const shot = place?.photos[0], addr = x.location ?? place?.local?.address ?? null, line = (k: string, v: string | null) => <Row key={k} style={{ minHeight: 48, borderBottomWidth: 1, borderColor: c.line }}><M style={{ width: lang() === 'zh' ? 76 : lang() === 'ja' ? 116 : 104, paddingRight: 8 }}>{k}</M><T style={{ flex: 1, color: v ? c.ink : c.mu }}>{v ?? '還沒填'}</T>{v && <IconBtn icon={CopyI} label={tx`複製${k}`} onPress={() => copy(v)} />}</Row>;
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
    {shot && w > 0 ? <><Image source={{ uri: shot.url }} accessibilityLabel={tx`${x.title}的照片`} style={{ width: w, height: 200, borderRadius: 28 }} resizeMode="cover" /><M style={{ marginBottom: 10, paddingHorizontal: 4 }}>{tx`照片：${shot.by ?? 'Google 地圖使用者'}，Google 地圖`}</M></> : null}
    <Row style={{ alignItems: 'flex-start', marginBottom: 12 }}><View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Bed size={26} color={c.onFill} /></View><View style={{ flex: 1 }}><Big size={26}>{x.title}</Big><M style={{ fontSize: 15 }}>{x.location ?? '還沒填地址'}</M></View><Tag text={STATUS[x.status].name} tone={STATUS[x.status].tone} /></Row>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}><Fact hot={!out} name="入住" value={x.start_local ? x.start_local.slice(11) : null} /><Fact hot={out} name="退房" value={x.end_local ? x.end_local.slice(11) : null} /><Fact name="住幾晚" value={n ? tx`${n} 晚` : null} /></View>
    {!out && <Row style={{ marginBottom: 8 }}><Btn style={{ flex: 1 }} title="怎麼去" onPress={onGo} /><Btn style={{ flex: 1 }} kind="soft" title="給司機看" onPress={() => setDriver(true)} /></Row>}
    {!out && <PassBtn b={b} x={x} />}
    <Card style={{ marginTop: 4 }}><H2>訂房資訊</H2>
      {line('訂位代號', x.confirmation_code)}{line('入住', x.start_local ? `${shortDate(x.start_local.slice(0, 10))} ${x.start_local.slice(11)}` : null)}{line('退房', x.end_local ? `${shortDate(x.end_local.slice(0, 10))} ${x.end_local.slice(11)}` : null)}{line('人數', tx`${b.trip.travelers} 位`)}{line('地址', addr)}{place?.phone ? line('電話', place.phone) : null}{x.price !== null ? line('總金額', twd(x.price)) : null}{line('取消規定', x.cancel_policy)}
      {canEdit(b) && <Btn kind="soft" style={{ marginTop: 12 }} title="修改訂房資訊" onPress={() => router.push({ pathname: '/booking/form', params: { trip: b.trip.id, id: x.id } })} />}</Card>
    <Card><H2>{out ? '退房前' : '櫃檯會跟你要'}</H2><T>{out ? '確認護照、充電器和冰箱裡的東西；要寄放行李可以直接問櫃檯。' : `每位房客的護照、訂位代號，以及訂房時用的信用卡。早到的話可以先寄放行李。`}</T></Card>
    <LinkBtn title="在 Google 地圖開啟" url={place?.map ?? mapSearch(x.location ?? x.title, b.trip.destination)} />
    {driver && <DriverCard name={demoOn() ? DRIVER.name : x.location ? x.title : place?.local?.name ?? x.title} address={demoOn() ? DRIVER.address : addr} tongue={tongue} onClose={() => setDriver(false)} />}
  </View>;
}
