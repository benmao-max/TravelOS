import { tr, tx } from '@/lib/i18n.ts';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Heart from 'lucide-react-native/icons/heart';
import Ext from 'lucide-react-native/icons/external-link';
import { CITIES, findCity, placesOf, type Place } from '@/data/places.ts';
import { canEdit, canOrder } from '@core/types.ts';
import { linksFor, mapSearch, type Cat } from '@/lib/links';
import { newId, saveBlock } from '@/lib/canvasOps';
import { repo } from '@/lib/repo';
import { useStore } from '@/lib/store';
import { dayOptions } from '@/lib/timeline';
import { B, Btn, Card, Chips, Empty, Field, Gap, H1, H2, IconBtn, LinkBtn, M, Row, Screen, Sheet, T, Tag, useC } from '@/lib/ui';

const CATS: [Cat, string][] = [['place', '景點'], ['flight', '機票'], ['hotel', '住宿'], ['train', '車票'], ['restaurant', '餐廳'], ['ticket', '票券']];
export default function Explore() {
  const c = useC(), ins = useSafeAreaInsets(), router = useRouter(), p = useLocalSearchParams<{ cat?: string }>(), { active, favorites, run, bundles: all } = useStore();
  const [cat, setCat] = useState<Cat>('place'), [city, setCity] = useState<string | null>(null), [q, setQ] = useState(''), [fav, setFav] = useState(false), [add, setAdd] = useState<Place | null>(null);
  useEffect(() => { if (CATS.some(([k]) => k === p.cat)) setCat(p.cat as Cat); }, [p.cat]);
  const pick = (k: Cat) => { setCat(k); router.setParams({ cat: k }); };
  const here = city ?? findCity(active?.trip.destination)?.name ?? (active ? null : '東京');
  const dest = active?.trip.destination ?? here ?? '';
  const kw = q.trim().toLowerCase();
  const list = (here ? placesOf(here) : []).filter((x) => (!fav || favorites.includes(x.id)) && (!kw || [x.name, x.area, x.blurb, ...x.tags].flatMap((s) => [s, tr(s)]).join().toLowerCase().includes(kw)));
  return (
    <Screen>
      <H1 style={{ marginTop: ins.top }}>探索</H1><Gap />
      <Chips scroll label="類別" items={CATS} value={cat} onChange={pick} />
      {cat === 'place' ? <>
        <Chips scroll label="城市" items={CITIES.map((x) => [x.name, x.name] as const)} value={here ?? ''} onChange={setCity} />
        <Field label="搜尋景點" value={q} onChangeText={setQ} placeholder={tr('名稱、區域或類型，例如：美食')} />
        <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}><M>{here ? tx`${here} · ${list.length} 個景點` : ''}</M><Chips label="收藏" items={[['fav', '只看收藏']]} value={fav ? ['fav'] : []} onChange={() => setFav(!fav)} /></Row>
        {!here && active && <Empty title={tx`${active.trip.destination}還沒有內建景點`} body="可以用 Google 地圖找，再自己加入行程；或選上面的城市看看。"><LinkBtn title="在 Google 地圖搜尋景點" url={mapSearch('景點', active.trip.destination)} /></Empty>}
        {here && !list.length && <Empty title="找不到符合的景點" body={fav ? '點愛心就能收藏景點。' : '換個關鍵字試試。'} />}
        {list.map((x) => {
          const on = favorites.includes(x.id);
          return (
            <Card key={x.id}>
              <Row style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}><H2>{x.name}</H2><M>{tx`${x.area} · 約 ${x.min} 分鐘`}</M></View>
                <IconBtn icon={(o) => <Heart {...o} fill={on ? c.fill : 'none'} />} color={on ? c.fill : c.mu} label={on ? tx`取消收藏${x.name}` : tx`收藏${x.name}`} onPress={() => run(() => repo.setFavorite(x.id, !on))} />
              </Row>
              <T style={{ marginBottom: 8 }}>{x.blurb}</T>
              <Row style={{ flexWrap: 'wrap', marginBottom: 12 }}>{x.tags.map((t) => <Tag key={t} text={t} />)}{!x.easy && <Tag text="步行或階梯較多" tone="warn" />}</Row>
              <Row><Btn small style={{ flex: 1 }} title="加入行程" onPress={() => setAdd(x)} /><LinkBtn small style={{ flex: 1 }} title="看地圖" url={mapSearch(x.name, x.city)} /></Row>
            </Card>
          );
        })}
      </> : <>
        <M style={{ marginBottom: 12, fontSize: 15 }}>{tx`${active ? tx`為「${active.trip.title}」準備。` : ''}在下列平台完成預訂後，回來記錄訂單，行程與提醒就會一起更新。`}</M>
        {linksFor(cat, dest, active?.trip).map((l) => <Card key={l.name}><B>{l.name}</B><M style={{ marginBottom: 10 }}>{l.hint}</M><LinkBtn small icon={Ext} title={tx`前往 ${l.name}`} url={l.url} /></Card>)}
        <Btn title="我訂好了，記錄訂單" onPress={() => { const own = active && canOrder(active) ? active : all.find(canOrder); if (own) router.push({ pathname: '/booking/form', params: { trip: own.trip.id, type: cat } }); else router.push('/trip/form'); }} />
        <Gap /><M>連結由外部平台提供，價格與規定以各平台為準。TravelOS 不經手付款。</M>
      </>}
      {add && <AddSheet place={add} onClose={() => setAdd(null)} />}
    </Screen>
  );
}
function AddSheet({ place, onClose }: { place: Place; onClose: () => void }) {
  const { bundles: all, run } = useStore(), router = useRouter(), bundles = all.filter(canEdit);
  const match = bundles.filter((b) => findCity(b.trip.destination)?.name === place.city), opts = match.length ? match : bundles;
  const [id, setId] = useState(opts[0]?.trip.id ?? ''), b = opts.find((x) => x.trip.id === id);
  const save = async (day: number) => {
    if (!b) return;
    onClose();
    await run(() => saveBlock(b.trip.id, { id: newId(), trip_id: b.trip.id, day_no: day, sort_order: 0, title: place.name, kind: 'place', area: place.area, start_time: null, duration_min: place.min, lat: place.lat, lng: place.lng, note: place.blurb, done: false, data: null }, null), tx`已加入第 ${day} 天`);
  };
  return (
    <Sheet title={tx`把${place.name}加入行程`} onClose={onClose}>
      {!b ? <><T style={{ marginBottom: 12 }}>先建立一趟旅程，才能加入景點。</T><Btn title="建立旅程" onPress={() => { onClose(); router.push('/trip/form'); }} /></> : <>
        {opts.length > 1 && <Chips label="選擇旅程" items={opts.map((x) => [x.trip.id, x.trip.title] as const)} value={id} onChange={setId} />}
        {!match.length && <M style={{ marginBottom: 8 }}>{tx`注意：這個景點在${place.city}，「${b.trip.title}」的目的地是${b.trip.destination}。`}</M>}
        <M style={{ marginBottom: 8 }}>選擇第幾天</M>
        <Row style={{ flexWrap: 'wrap' }}>{Array.from({ length: dayOptions(b) }, (_, i) => <Btn key={i} small kind="soft" style={{ minWidth: 88 }} title={tx`第 ${i + 1} 天`} onPress={() => save(i + 1)} />)}</Row>
      </>}
    </Sheet>
  );
}
