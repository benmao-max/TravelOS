// 探索:地球在這一頁是實體,可以轉、點國家、用圖釘選地點後「出發」。點上面的類別,清單會蓋上來。
import { tr, tx } from '@/lib/i18n.ts';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, View } from 'react-native';
import { useIsFocused, useLocalSearchParams, useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Search from 'lucide-react-native/icons/search';
import { Text } from '@/lib/Txt';
import { PlaceCard } from '@/lib/components/PlaceCard';
import World from 'lucide-react-native/icons/earth';
import Ext from 'lucide-react-native/icons/external-link';
import { CITIES, findCity, placesOf, type Place } from '@/data/places.ts';
import { dateOfDay, daysUntil } from '@core/dates.ts';
import { canEdit, canOrder, MAX_STOPS } from '@core/types.ts';
import { waysOf } from '@/lib/airCheck.ts';
import { CatBar } from '@/lib/components/CatBar';
import { GlobeFront, headOf, spotName, useCover, useSpot, useTrail } from '@/lib/GlobeView';
import { stopsOf, titleOf } from '@core/route.ts';
import { relayTreks } from '@/lib/canvasOps';
import { townIn } from '@/lib/i18n.ts';
import { FlyCheck } from '@/lib/FlyCheck';
import { baseOf, full, guessHome, treksOf } from '@/lib/trek.ts';
import type { Spot } from '@/lib/globe.ts';
import { useTour } from '@/lib/demo/DemoBar';
import { demoOn } from '@/lib/demo/state.ts';
import { useBusy } from '@/lib/useDirty';
import { linksFor, mapSearch, type Cat } from '@/lib/links';
import { newId, saveBlock } from '@/lib/canvasOps';
import { repo } from '@/lib/repo';
import { useStore } from '@/lib/store';
import { dayOptions } from '@/lib/timeline';
import { B, Btn, Card, Chips, Empty, Field, FLOAT, Gap, H1, IconBtn, LinkBtn, M, R, Row, S, Screen, Sheet, T, useC } from '@/lib/ui';

const CATS: [Cat, string][] = [['place', '景點'], ['flight', '機票'], ['hotel', '住宿'], ['train', '車票'], ['restaurant', '餐廳'], ['ticket', '票券']];
export default function Explore() {
  const c = useC(), ins = useSafeAreaInsets(), router = useRouter(), p = useLocalSearchParams<{ cat?: string; at?: string; /** 直接到這個城市(從首頁的推薦目的地來) */ go?: string }>(), { active, favorites, run, bundles: all, profile } = useStore();
  const [way, setWay] = useState<Spot[]>([]), home = profile.home ?? guessHome(); useTrail(way);
  const [cat, setCat] = useState<Cat>('place'), [city, setCity] = useState<string | null>(null), [q, setQ] = useState(''), [fav, setFav] = useState(false), [add, setAdd] = useState<Place | null>(null);
  const [open, setOpen] = useState(false), [find, setFind] = useState(false), [goal, setGoal] = useState<Spot | null>(null), [join, setJoin] = useState<Spot | null>(null), focused = useIsFocused(), spot = useSpot(), tour = useTour(), [busy, guard] = useBusy();
  const seg = useSegments() as string[], left = seg[0] === '(tabs)' && seg[1] !== 'explore'; useCover(open);
  useEffect(() => { if (left) setOpen(false); }, [left]); // 換到別的分頁再回來,先看到地球
  useEffect(() => { if (p.at && CATS.some(([k]) => k === p.cat)) { setCat(p.cat as Cat); setOpen(true); } else if (p.at && p.go) { try { const s = JSON.parse(p.go) as Spot; if (typeof s.name === 'string' && Number.isFinite(s.lat) && Number.isFinite(s.lng)) { setOpen(false); setGoal(s); } } catch { /* 網址壞掉就停在地球 */ } } }, [p.cat, p.at]); // 從首頁的捷徑進來:直接打開清單
  useEffect(() => { if (!open || !focused || Platform.OS !== 'android') return; const h = BackHandler.addEventListener('hardwareBackPress', () => { setOpen(false); return true; }); return () => h.remove(); }, [open, focused]);
  const at = spot && findCity(spot.name)?.name; useEffect(() => { if (at) setCity(at); }, [at]); // 圖釘停在有內建景點的城市,清單就先列那裡
  const depart = (l: Spot[]) => guard(async () => {
    const at4 = (n: number) => Math.round(n * 1e4) / 1e4, spots = l.map((s) => ({ name: s.name, lat: at4(s.lat), lng: at4(s.lng), country: s.a })), s = spots[0]; if (!s) return;
    let id = ''; if (demoOn()) await tour.leave(); // 在示範裡從地球出發:結束示範,排自己的
    if (await run(async () => { id = (await repo.createTrip({ title: titleOf(spots.map((x) => x.name)), destination: s.name, origin: full(home), ...(spots.length > 1 ? { stops: spots.map((x) => ({ ...x, nights: 2 })) } : {}), depart_date: null, return_date: null, travelers: 2, budget: null, mode: 'self', pace: 'normal', needs: [], styles: [], lat: s.lat, lng: s.lng, country: s.country })).id; await relayTreks(id, true); })) { setWay([]); router.push({ pathname: '/trip/canvas', params: { id, fresh: '1' } }); }
  });
  // 有好幾站的旅程:訂房訂票要先選哪一站、哪一段
  const legs = active ? treksOf(active) : [], places = active ? stopsOf(active.trip) : [], [part, setPart] = useState(0), hop = cat === 'flight' ? legs[part] ?? legs[0] : null, stop = cat !== 'flight' && cat !== 'place' && places.length > 1 ? places[Math.min(part, places.length - 1)] : null;
  useEffect(() => setPart(0), [cat, active?.trip.id]);
  // 還沒結束、可以改、站數沒滿的旅程,才能多加一站
  const mine = all.filter((b) => canEdit(b) && (daysUntil(b.trip.return_date ?? b.trip.depart_date) ?? 0) >= 0 && stopsOf(b.trip).length < MAX_STOPS), about = useCallback((s: Spot) => { const w = waysOf([full(home), { name: s.name, lat: s.lat, lng: s.lng, country: s.a }])[0]; return w ? tx`從${townIn(home.name, home.country)}：${w.text}` : null; }, [home.name]);
  const here = city ?? findCity(active?.trip.destination)?.name ?? (active ? null : '東京');
  const dest = active?.trip.destination ?? here ?? '';
  const kw = q.trim().toLowerCase();
  const list = (here ? placesOf(here) : []).filter((x) => (!fav || favorites.includes(x.id)) && (!kw || [x.name, x.area, x.blurb, ...x.tags].flatMap((s) => [s, tr(s)]).join().toLowerCase().includes(kw)));
  return (
    <View style={{ flex: 1 }}>
      {!open && <GlobeFront onDepart={depart} busy={busy} stops={way} onStops={setWay} from={townIn(home.name, home.country)} find={find} onFind={setFind} goal={goal} onGoal={() => setGoal(null)} about={about} onJoin={mine.length ? setJoin : undefined} />}
      <View pointerEvents="box-none" style={{ height: headOf(ins.top), paddingTop: ins.top + 16, paddingHorizontal: 16, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: S.l, height: 44, marginBottom: S.s }}><View pointerEvents="none" style={open && { flex: 1 }}><H1>探索</H1></View>{open ? <IconBtn round icon={World} label="收起清單，回到地球" color={c.ink} onPress={() => setOpen(false)} />
          : <Pressable role="button" aria-label={tr('用名稱找地點')} onPress={() => setFind(true)} style={({ pressed }) => ({ flex: 1, height: 44, flexDirection: 'row', alignItems: 'center', gap: S.s, paddingHorizontal: 14, borderRadius: 22, backgroundColor: c.float, ...FLOAT, opacity: pressed ? 0.75 : 1 })}><Search size={18} color={c.mu} /><Text numberOfLines={1} style={{ flex: 1, color: c.mu, fontSize: 15 }}>搜尋國家或城市</Text></Pressable>}</View>
        <CatBar label="類別" items={CATS} value={open ? cat : ''} onChange={(k) => { setCat(k); setOpen(true); }} />
      </View>
      {open && <View style={{ flex: 1, backgroundColor: c.bg, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, overflow: 'hidden' }}><Screen>
      {cat === 'place' ? <>
        <Chips scroll label="城市" items={CITIES.map((x) => [x.name, x.name] as const)} value={here ?? ''} onChange={setCity} />
        <Field label="搜尋景點" value={q} onChangeText={setQ} placeholder={tr('名稱、區域或類型，例如：美食')} />
        <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}><M>{here ? tx`${here} · ${list.length} 個景點` : ''}</M><Chips label="收藏" items={[['fav', '只看收藏']]} value={fav ? ['fav'] : []} onChange={() => setFav(!fav)} /></Row>
        {!here && active && <Empty title={tx`${active.trip.destination}還沒有內建景點`} body="可以用 Google 地圖找，再自己加入行程；或選上面的城市看看。"><LinkBtn title="在 Google 地圖搜尋景點" url={mapSearch('景點', active.trip.destination)} /></Empty>}
        {here && !list.length && <Empty title="找不到符合的景點" body={fav ? '點愛心就能收藏景點。' : '換個關鍵字試試。'} />}
        {list.map((x) => {
          const on = favorites.includes(x.id);
          return <PlaceCard key={x.id} p={x} on={on} onHeart={() => run(() => repo.setFavorite(x.id, !on))} onAdd={() => setAdd(x)} />;
        })}
      </> : <>
        <M style={{ marginBottom: 12, fontSize: 15 }}>{active ? tx`為「${active.trip.title}」準備。` : ''}{'在下列平台完成預訂後，回來記錄訂單，行程與提醒就會一起更新。'}</M>
        {cat === 'flight' && legs.length > 2 && <Chips scroll label="哪一段" items={legs.map((x, i) => [String(i), `${townIn(x.from.name, x.from.country)} → ${townIn(x.to.name, x.to.country)}`] as const)} value={String(legs.indexOf(hop!))} onChange={(k) => setPart(Number(k))} />}
        {stop && <Chips scroll label="哪一站" items={places.map((x, i) => [String(i), townIn(x.name, x.country)] as const)} value={String(places.indexOf(stop))} onChange={(k) => setPart(Number(k))} />}
        {cat === 'flight' && (() => { const a = hop && hop.mode === 'plane' ? hop : null, from = a?.from ?? full(active?.trip.origin ?? home), to = a?.to ?? baseOf(dest); return (!hop || a) && from.name !== to.name ? <FlyCheck from={from} to={to} date={active ? dateOfDay(active.trip.depart_date, a?.day ?? 1) : null} /> : null; })()}
        {linksFor(cat, hop && legs.length > 2 ? hop.to.name : stop?.name ?? dest, active?.trip, { from: hop && legs.length > 2 ? hop.from.name : full(active?.trip.origin ?? home).name, hop: hop && legs.length > 2 ? hop.day : null, stay: stop }).map((l) => <Card key={l.name}><B>{l.name}</B><M style={{ marginBottom: 10 }}>{l.hint}</M><LinkBtn small icon={Ext} title={tx`前往 ${l.name}`} url={l.url} /></Card>)}
        <Btn title="我訂好了，記錄訂單" onPress={() => { const own = active && canOrder(active) ? active : all.find(canOrder); if (own) router.push({ pathname: '/booking/form', params: { trip: own.trip.id, type: cat } }); else router.push('/trip/form'); }} />
        <Gap /><M>連結由外部平台提供，價格與規定以各平台為準。TravelOS 不經手付款。</M>
      </>}
      </Screen></View>}
      {join && <Sheet title={tx`把${spotName(join)}加入旅程`} onClose={() => setJoin(null)}><M style={{ marginBottom: S.m, fontSize: 15 }}>會接在最後一站後面，先排 2 晚。下一頁可以調整，按「儲存」才會改。</M>{mine.map((b) => <Btn key={b.trip.id} kind="soft" title={b.trip.title} style={{ marginBottom: S.s }} onPress={() => { const s = join; setJoin(null); router.push({ pathname: '/trip/form', params: { id: b.trip.id, add: JSON.stringify({ name: s.name, lat: Math.round(s.lat * 1e4) / 1e4, lng: Math.round(s.lng * 1e4) / 1e4, country: s.a }) } }); }} />)}</Sheet>}
      {add && <AddSheet place={add} onClose={() => setAdd(null)} />}
    </View>
  );
}
function AddSheet({ place, onClose }: { place: Place; onClose: () => void }) {
  const { bundles: all, run } = useStore(), router = useRouter(), bundles = all.filter(canEdit);
  const match = bundles.filter((b) => stopsOf(b.trip).some((s) => findCity(s.name)?.name === place.city)), opts = match.length ? match : bundles;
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
        {!match.length && <M style={{ marginBottom: 8 }}>{tx`注意：這個景點在${place.city}，「${b.trip.title}」的目的地是${stopsOf(b.trip).map((s) => s.name).join('、')}。`}</M>}
        <M style={{ marginBottom: 8 }}>選擇第幾天</M>
        <Row style={{ flexWrap: 'wrap' }}>{Array.from({ length: dayOptions(b) }, (_, i) => <Btn key={i} small kind="soft" style={{ minWidth: 88 }} title={tx`第 ${i + 1} 天`} onPress={() => save(i + 1)} />)}</Row>
      </>}
    </Sheet>
  );
}
