// 餐廳畫面:店家照片、大家推薦的餐點、想點的清單
import { Text } from '../Txt';
import { tx } from '../i18n.ts';
import { useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import Star from 'lucide-react-native/icons/star';
import Sparkles from 'lucide-react-native/icons/sparkles';
import { type Dish, type Dishes, type PlaceInfo } from '@core/travel.ts';
import { shortDate } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { ItemBody } from '../Blocks';
import { useAiConsent } from '../consent';
import { demoOn } from '../demo/state.ts';
import { pinned, stopOf, type Step } from '../journey.ts';
import { mapSearch } from '../links';
import { isChinese, type Tongue } from '../locale.ts';
import { useBusy } from '../useDirty';
import { B, Btn, Card, H2, LinkBtn, M, Row, T, useC, useToast } from '../ui';
import { cityDishes, getDishes, getPlace, savedDishes } from './api';
import { DishArt } from './art';
import { Big, CopyI, Fact, Sources, useCopy } from './bits';
import { dishPic, type Pic } from './photos';
import { AddBtn, OrderCard, type Pick1 } from './Translate';

export function FoodView({ b, s, tongue, order, onOrder, onGo }: { b: Bundle; s: Step; tongue: Tongue; order: Pick1[]; onOrder: (l: Pick1[]) => void; onGo: () => void }) {
  const c = useC(), toast = useToast(), ok = useAiConsent(), copy = useCopy(), city = b.trip.destination, stop = pinned(b, stopOf(s)!), key = `${b.trip.id}.${s.key}.${stop.name}`, x = s.booking;
  const [place, setPlace] = useState<PlaceInfo | null>(null), [data, setData] = useState<Dishes | null>(() => cityDishes(city)), [busy, guard] = useBusy(), [show, setShow] = useState(false), [w, setW] = useState(0);
  useEffect(() => { let on = true; savedDishes(key).then((v) => { if (on && v) setData(v); }); getPlace(stop, city, tongue).then((v) => { if (on) setPlace(v); }); return () => { on = false; }; }, [key]);
  const look = () => guard(async () => { if (demoOn()) return toast('示範旅途不連網路，正式使用時會查給你'); try { if (!(await ok())) return toast('要同意使用 AI 才能上網查推薦餐點', 'bad'); setData(await getDishes(key, stop, city)); } catch (e: any) { toast(e.message, 'bad'); } });
  const flip = (d: Dish) => { const p = { zh: d.zh, local: d.local ?? d.zh }; onOrder(order.some((o) => o.local === p.local) ? order.filter((o) => o.local !== p.local) : [...order, p]); };
  const shots = place?.photos ?? [], hero = data?.dishes[0]?.art ?? 'rice';
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
    {w > 0 && (shots.length ? <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ borderRadius: 28, marginBottom: 6 }}>{shots.map((p) => <View key={p.url} style={{ width: w }}><Image source={{ uri: p.url }} accessibilityLabel={tx`${stop.name}的照片`} style={{ width: w, height: 220 }} resizeMode="cover" /><M style={{ paddingHorizontal: 4, paddingTop: 4 }}>{tx`照片：${p.by ?? 'Google 地圖使用者'}，Google 地圖`}</M></View>)}</ScrollView>
      : <View style={{ borderRadius: 28, overflow: 'hidden', marginBottom: 12 }}><DishArt kind={hero} size={170} w={w} /></View>)}
    <Big size={28}>{stop.name}</Big>
    <Row style={{ flexWrap: 'wrap', marginTop: 4, marginBottom: 12 }}>{place?.rating ? <Row style={{ gap: 4 }}><Star size={16} color={c.brand} fill={c.brand} /><B>{place.rating.toFixed(1)}</B><M>{tx`（${place.votes ?? 0} 則）`}</M></Row> : null}{place?.open !== null && place ? <M style={{ color: place.open ? c.ok : c.warn, fontSize: 15 }}>{place.open ? '營業中' : '目前沒營業'}</M> : null}<M style={{ fontSize: 15 }}>{place?.address ?? stop.address ?? city}</M></Row>
    {x && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}><Fact hot name="訂位" value={x.start_local!.slice(11)} /><Fact name="日期" value={shortDate(x.start_local!.slice(0, 10))} /><Fact name="人數" value={tx`${b.trip.travelers} 位`} /></View>}
    {x?.confirmation_code && <Btn kind="soft" icon={CopyI} title={tx`訂位代號 ${x.confirmation_code}`} onPress={() => copy(x.confirmation_code!)} style={{ marginBottom: 12 }} />}
    <Row style={{ marginBottom: 16 }}><Btn style={{ flex: 1 }} title="怎麼去" onPress={onGo} /><LinkBtn style={{ flex: 1 }} title="看評價" url={place?.map ?? mapSearch(stop.address ?? stop.name, city)} /></Row>
    {s.item && <ItemBody b={b} i={s.item} bare />}
    <Row style={{ marginTop: 6, marginBottom: 4 }}><H2 style={{ flex: 1 }}>{!data ? '推薦餐點' : data.from === 'web' ? '網路上大家推薦' : data.from === 'ai' ? 'AI 建議可以點' : tx`${city}可以點這些`}</H2>{order.length > 0 && <Btn small title={tx`給店員看 ${order.length}`} onPress={() => setShow(true)} />}</Row>
    {!data && <T style={{ marginBottom: 4, fontSize: 15 }}>還沒有這裡的推薦。按下面的按鈕，AI 會上網查這家店的評價。</T>}
    {data?.note && <T style={{ marginBottom: 8, fontSize: 15 }}>{data.note}</T>}
    {data?.dishes.map((d) => <DishRow key={d.zh} d={d} on={order.some((o) => o.local === (d.local ?? d.zh))} onPress={() => flip(d)} />)}
    <Btn kind={data?.from === 'web' ? 'soft' : 'main'} icon={Sparkles} style={{ marginTop: 10 }} busy={busy} title={busy ? '正在查評價' : data?.from === 'web' || data?.from === 'ai' ? '重新查一次' : '上網查這家的推薦餐點'} onPress={look} />
    {data && <Sources list={data.sources} />}
    {place?.hours.length ? <Card style={{ marginTop: 14 }}><B>營業時間</B>{place.hours.map((h) => <M key={h} style={{ fontSize: 15 }}>{h}</M>)}{place.phone && <T>{tx`電話 ${place.phone}`}</T>}</Card> : null}
    {!isChinese(tongue) && <M style={{ marginTop: 12 }}>看不懂菜單？按右下角「即時翻譯」拍下來就好。</M>}
    {show && <OrderCard order={order} tongue={tongue} onClose={() => setShow(false)} />}
  </View>;
}
/** 有授權的照片優先,找不到就用示意圖 */
function DishRow({ d, on, onPress }: { d: Dish; on: boolean; onPress: () => void }) {
  const c = useC(), [pic, setPic] = useState<Pic | null>(null);
  useEffect(() => { let live = true; setPic(null); dishPic(d.photo).then((p) => { if (live) setPic(p); }); return () => { live = false; }; }, [d.photo]);
  return <View style={{ flexDirection: 'row', gap: 14, backgroundColor: c.card, borderRadius: 24, padding: 10, marginBottom: 10 }}>
    <View style={{ width: 112 }}><View style={{ width: 112, height: 112, borderRadius: 18, overflow: 'hidden' }}>{pic ? <Image source={{ uri: pic.url }} onError={() => setPic(null)} accessibilityLabel={tx`${d.zh}的示意照片`} style={{ width: 112, height: 112 }} resizeMode="cover" /> : <DishArt kind={d.art} size={112} />}</View>{pic && <Text style={{ color: c.mu, fontSize: 11, lineHeight: 15, marginTop: 3 }} numberOfLines={2}>{tx`示意照片：${pic.by}，${pic.license}`}</Text>}</View>
    <View style={{ flex: 1, paddingVertical: 4 }}><Text style={{ color: c.ink, fontSize: 18, lineHeight: 25, fontWeight: '800' }}>{d.zh}</Text>{d.local && <M>{d.local}</M>}{d.why && <T style={{ fontSize: 15, lineHeight: 22 }}>{d.why}</T>}<Row style={{ marginTop: 'auto' }}><Text style={{ flex: 1, color: c.brand, fontSize: 15, fontWeight: '700' }}>{d.price ?? ''}</Text>{d.url && <LinkBtn small kind="text" title="來源" url={d.url} style={{ paddingLeft: 6, paddingRight: 6 }} />}<AddBtn on={on} name={d.zh} onPress={onPress} /></Row></View>
  </View>;
}
