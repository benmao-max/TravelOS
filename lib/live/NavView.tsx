// 導航畫面:整頁地圖、上方是下一個動作、下方是抵達時間與工具(類似叫車 App)
import { Text } from '../Txt';
import { tr, tx, locale } from '../i18n.ts';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Speech from 'expo-speech';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Up from 'lucide-react-native/icons/arrow-up';
import UpL from 'lucide-react-native/icons/arrow-up-left';
import UpR from 'lucide-react-native/icons/arrow-up-right';
import Left from 'lucide-react-native/icons/corner-up-left';
import Right from 'lucide-react-native/icons/corner-up-right';
import Turn from 'lucide-react-native/icons/undo-2';
import Flag from 'lucide-react-native/icons/flag';
import Locate from 'lucide-react-native/icons/locate-fixed';
import Volume from 'lucide-react-native/icons/volume-2';
import Mute from 'lucide-react-native/icons/volume-x';
import Walk from 'lucide-react-native/icons/footprints';
import Compass from 'lucide-react-native/icons/compass';
import Nfc from 'lucide-react-native/icons/smartphone-nfc';
import Chev from 'lucide-react-native/icons/chevron-up';
import { nowLocal } from '@core/dates.ts';
import type { PlaceInfo, Route, RouteStep } from '@core/travel.ts';
import type { Mode3, Trip } from '@core/types.ts';
import { placesOf, findCity } from '@/data/places.ts';
import { hasPos, MODE } from '../flow.ts';
import { countryAt } from '../globe.ts';
import type { LL } from '../globe.ts';
import { span, type Stop } from '../journey.ts';
import { plusMin } from '../legs.ts';
import { mapGo } from '../links';
import { countryOf, tongueOf } from '../locale.ts';
import { RideThumb } from '../components/RideShot';
import { rideOf } from '../../data/ridePhotos.ts';
import { far, heading, meters, pathFrom, pointAt, progress, straightRoute, type Progress } from '../nav.ts';
import { B, Btn, IconBtn, LinkBtn, M, T, useC, useToast, type IconT } from '../ui';
import { getPlace, getRoute } from './api';
import { Big, DriverCard, useHold } from './bits';
import { NavMap } from './NavMap';
import { canSimulate, watchMe, type Fix } from './where';

const ICON = (t: string | null): IconT => (!t ? Up : /UTURN/.test(t) ? Turn : /SLIGHT_LEFT|RAMP_LEFT|FORK_LEFT/.test(t) ? UpL : /SLIGHT_RIGHT|RAMP_RIGHT|FORK_RIGHT|MERGE/.test(t) ? UpR : /LEFT/.test(t) ? Left : /RIGHT/.test(t) ? Right : Up);
const uber = (s: Stop) => (s.lat === null || s.lng === null ? null : `https://m.uber.com/ul/?action=setPickup&pickup=my_location&${encodeURIComponent('dropoff[latitude]')}=${s.lat}&${encodeURIComponent('dropoff[longitude]')}=${s.lng}&${encodeURIComponent('dropoff[nickname]')}=${encodeURIComponent(s.name)}`);
const PICK: Mode3[] = ['walk', 'metro', 'taxi', 'drive', 'bike'];

const say = (s: RouteStep) => (s.ride ? tx`搭 ${s.ride.line}，${s.ride.from} → ${s.ride.to}` : tr(s.text));
/** 矮螢幕把按鈕排成一列可以滑,地圖才不會被擠掉 */
const Tools = ({ slide, children }: { slide: boolean; children: ReactNode }) => slide ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, flexGrow: 0 }} contentContainerStyle={{ flexGrow: 1, gap: 8, paddingHorizontal: 18 }}>{children}</ScrollView> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 18, marginTop: 12 }}>{children}</View>;

type Props = { trip: Trip; to: Stop | null; from: Stop | null; mode: Mode3; line?: string | null; demo?: boolean; /** 路線一好就模擬行進(示範旅途) */ play?: boolean; onArrive?: (() => void) | null; /** 最下面一排(上一步、完成);沒有就自己留安全距離 */ bar?: (arrived: boolean) => ReactNode; onTap?: () => void };
export function NavView({ trip, to, from, mode: mode0, line: chosen, demo = false, play, onArrive, bar, onTap }: Props) {
  const land = useMemo(() => (to && hasPos(to) ? countryAt(to.lat, to.lng)?.a : null) ?? countryOf(trip), [to?.lat, to?.lng, trip]), c = useC(), toast = useToast(), ins = useSafeAreaInsets(), tall = useWindowDimensions().height, short = tall < 700, tiny = tall < 600, town = trip.destination, city = to?.away ? '' : town, [mode, setMode] = useState(mode0), [route, setRoute] = useState<Route | null>(null), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false), [arrived, setArrived] = useState(false);
  const [me, setMe] = useState<Fix | null>(null), [on, setOn] = useState<'off' | 'gps' | 'sim'>('off'), [follow, setFollow] = useState(true), [voice, setVoice] = useState(false), [open, setOpen] = useState(false), [driver, setDriver] = useState(false), [info, setInfo] = useState<PlaceInfo | null>(null), [low, setLow] = useState(190);
  const path = useMemo(() => (route ? pathFrom(route) : null), [route]), prog = useRef<Progress | null>(null), seq = useRef(0), last = useRef(0), astray = useRef(0), alive = useRef(true), stopGps = useRef<(() => void) | null>(null), turn = useRef(0), again = useRef({ n: 0, at: Infinity }), timer = useRef<ReturnType<typeof setInterval>>(undefined), tongue = tongueOf(trip);
  useHold(on !== 'off');
  const start: LL | null = from && from.lat !== null && from.lng !== null ? { lat: from.lat, lng: from.lng } : null, goal: LL | null = to && to.lat !== null && to.lng !== null ? { lat: to.lat, lng: to.lng } : null;
  const load = useCallback(async (a: LL, m: Mode3) => {
    if (!to) return; const n = ++seq.current; last.current = Date.now(); again.current.at = Infinity; setBusy(true); const r = await getRoute(a, to, m, city, demo); if (n !== seq.current || !alive.current) return;
    prog.current = null; astray.current = 0; setRoute(r.route); setWhy(r.why); setBusy(false); const k = r.retry ? again.current.n + 1 : 0; again.current = { n: k, at: r.retry ? Date.now() + Math.min(300, 30 * 2 ** (k - 1)) * 1000 : Infinity }; // 查失敗就越隔越久再試,不要一直扣查詢次數
  }, [to?.name, to?.lat, to?.lng, to?.address, city, demo]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; seq.current++; turn.current++; stopGps.current?.(); clearInterval(timer.current); Speech.stop(); deactivateKeepAwake('nav').catch(() => {}); }; }, []);
  useEffect(() => { setRoute(null); setArrived(false); again.current = { n: 0, at: Infinity }; if (start) load(start, mode); else if (to) setWhy(goal || !to.away ? '按「開始導航」，用你現在的位置查路線' : '還不知道是哪個機場，先用 Google 地圖查'); }, [load, start?.lat, start?.lng]);
  const halt = () => { turn.current++; stopGps.current?.(); stopGps.current = null; clearInterval(timer.current); setOn('off'); deactivateKeepAwake('nav').catch(() => {}); };
  const change = (m: Mode3) => { const a = on === 'gps' && me ? me : start; setMode(m); halt(); setArrived(false); again.current.n = 0; if (a) load(a, m); };
  const reach = () => { halt(); setArrived(true); toast(tx`到了：${to!.name}`); };

  const R = useRef({ route, path, mode, voice }); Object.assign(R.current, { route, path, mode, voice });
  const fix = (f: Fix) => {
    if (!alive.current) return; const { route: r, path: p, mode: m, voice: v } = R.current; let head = f.heading;
    if (r && p && r.source !== 'rough') {
      const was = prog.current, g = progress(r, p, f, was?.along ?? 0); prog.current = g; if (head === null) head = pointAt(p, g.along + 1).heading;
      if (g.arrived && !was?.arrived) reach(); else if (was && g.idx !== was.idx && v && g.now) Speech.speak(say(g.now), { language: locale() });
      astray.current = g.off > 60 + (f.acc ?? 0) * 0.5 ? astray.current + 1 : 0; if (r.source === 'google' && astray.current >= 3 && Date.now() - last.current > 20_000) { toast('偏離路線了，重新找路'); load(f, m); } // 連續三次都離很遠才重查,避免訊號跳動
    } else {
      // 沒有真的路線:只更新直線距離和方向,不播報轉彎、也不會說偏離
      if (goal) { if (meters(f, goal) < 40) reach(); else setRoute(straightRoute(f, goal, m)); if (head === null) head = heading(f, goal); }
      if (!r && !goal && last.current === 0 || Date.now() > again.current.at) load(f, m);
    }
    setMe({ ...f, heading: head });
  };
  const go = async () => {
    const my = ++turn.current; setFollow(true); setArrived(false); setOn('gps'); activateKeepAwakeAsync('nav').catch(() => {});
    try { let first = true; const off = await watchMe((f) => { if (my !== turn.current) return; if (first) { first = false; const p = R.current.path; if (!p || meters(f, p.pts[0] ?? f) > 150) load(f, R.current.mode); } fix(f); }); if (my !== turn.current || !alive.current) off(); else stopGps.current = off; } // 還在等第一次定位就按了結束:拿到後立刻關掉
    catch (e: any) { if (my !== turn.current) return; halt(); toast(e.message, 'bad'); }
  };
  const pretend = () => { if (!path) return; halt(); setArrived(false); setOn('sim'); setFollow(true); prog.current = null; const total = path.cum.at(-1) ?? 0; let m = 0; const stepM = Math.max(total / 260, 1.2); timer.current = setInterval(() => { m += stepM; const p = pointAt(path, Math.min(m, total)); fix({ ...p, acc: 5 }); if (m >= total) clearInterval(timer.current); }, 100); };

  const played = useRef(false); useEffect(() => { if (play && path && !played.current) { played.current = true; const t = setTimeout(pretend, 900); return () => clearTimeout(t); } }, [play, path]);
  const rough = route?.source === 'rough', g = prog.current, moving = on !== 'off' && !!g && !arrived && !rough, secs = moving ? g.secs : route?.secs ?? 0, left = moving ? g.left : route?.meters ?? 0, eta = route ? plusMin(nowLocal(), Math.max(1, Math.round(secs / 60))).slice(11) : null;
  const done = useMemo(() => { if (!path || !g || !moving) return []; const i = path.cum.findIndex((x) => x > g.along); return [...path.pts.slice(0, i < 0 ? path.pts.length : i), g.at]; }, [path, g?.along, moving]);
  const end = goal ?? path?.pts.at(-1) ?? null, marks = useMemo(() => (findCity(town) ? placesOf(findCity(town)!.name) : []).filter((x) => x.name !== to?.name), [town, to?.name]);
  const act = moving ? (g.next ?? null) : null, TurnI = arrived ? Flag : rough ? Compass : ICON(moving ? act?.turn ?? null : route?.steps[0]?.turn ?? null), rides = route?.steps.filter((s) => s.ride) ?? [], transit = ['metro', 'train', 'bus', 'ferry'].includes(mode), link = to ? mapGo(me && on === 'gps' ? `${me.lat},${me.lng}` : start ? `${start.lat},${start.lng}` : '', end ? `${end.lat},${end.lng}` : `${city} ${to.address || to.name}`.trim(), MODE[mode].google) : null, ride = to ? uber(to) : null;
  const showDriver = async () => { setDriver(true); if (!info && to) setInfo(await getPlace(to, city, tongue)); }, more = !!route && !rough && !arrived && route.steps.length > 1, chips = !short || open;
  const foot = bar ? bar(arrived) : <View style={{ height: Math.max(ins.bottom, 10) }} />;
  if (!to) return <View style={{ flex: 1 }}><View style={{ flex: 1, justifyContent: 'center', padding: 24 }}><B style={{ textAlign: 'center' }}>後面還沒有要去的地方</B><T style={{ textAlign: 'center', color: c.mu, marginTop: 6 }}>在這塊交通積木後面放一塊有地點的積木，就能導航過去。</T></View>{foot}</View>;
  return <View style={{ flex: 1 }}>
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}><NavMap line={path?.pts ?? []} done={done} me={on === 'off' && !arrived ? null : me} to={end} from={start} follow={follow && on !== 'off'} onFree={() => setFollow(false)} pad={{ top: 84, bottom: low }} title={tx`前往${to.name}的地圖`} marks={marks} dash={rough} /></View>
    <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, left: 12, right: 12 }}>
      {(route || arrived) && <View aria-live="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.fill, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12 }}>
        <TurnI size={34} color={c.onFill} strokeWidth={2.6} />
        <View style={{ flex: 1 }}>{arrived ? <Text style={{ color: c.onFill, fontSize: 24, lineHeight: 32, fontWeight: '800' }}>到了</Text> : <Text style={{ color: c.onFill, fontSize: 24, lineHeight: 30, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{moving ? far(g.toNext) : `${rough ? tr('直線 ') : ''}${far(route!.meters)}`}</Text>}
          <Text numberOfLines={2} style={{ color: c.onFill, fontSize: 15, lineHeight: 21, fontWeight: '600' }}>{arrived ? to.name : rough ? tx`${route!.steps[0].text}，轉彎請看 Google 地圖` : moving ? (act ? say(act) : tx`前方就是${to.name}`) : (route!.steps[0] ? say(route!.steps[0]) : tx`往${to.name}`)}</Text></View>
        {!rough && <IconBtn icon={voice ? Volume : Mute} color={c.onFill} label={voice ? '關閉語音' : '開啟語音'} onPress={() => { setVoice(!voice); if (voice) Speech.stop(); }} />}</View>}
    </View>
    {!follow && on !== 'off' && <Pressable role="button" aria-label={tr('跟著我')} onPress={() => setFollow(true)} style={{ position: 'absolute', right: 14, bottom: low + 14, width: 54, height: 54, borderRadius: 27, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}><Locate size={24} color={c.brand} /></Pressable>}
    <View onLayout={(e) => setLow(e.nativeEvent.layout.height)} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 14 }}>
      <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
        {!short && rideOf(mode, land) && <View style={{ alignSelf: 'center' }}><RideThumb mode={mode} country={land} w={92} h={68} radius={16} /></View>}
        <View style={{ flex: 1 }}>{!(tiny && route && !arrived) && <M style={{ fontSize: 15 }}>{arrived ? '已經抵達' : busy && !route ? '正在找路線…' : route ? rough ? tx`估計 ${eta} 左右到` : tx`預計 ${eta} 到` : '前往'}</M>}{route && !arrived ? <Big size={tiny ? 26 : 32}>{`${rough ? tr('約 ') : ''}${span(Math.max(1, Math.round(secs / 60)))}`}</Big> : <Big size={22}>{to.name}</Big>}<M lines={1}>{route && !arrived ? tx`${tiny ? tx`${eta} 左右到，` : ''}${far(left)}，${to.name}` : to.address ?? ''}</M></View>
        {(more || short) && <Btn small kind="soft" icon={Chev} title={open ? '收起' : more ? '步驟' : '換交通'} onPress={() => setOpen(!open)} />}
      </View>
      {chosen ? <T lines={short ? 1 : undefined} style={{ paddingHorizontal: 18, marginTop: 6, fontSize: 15 }}>{tx`你選的路線：${chosen}`}</T> : null}
      {!arrived && (route?.source === 'demo' ? <M style={{ paddingHorizontal: 18, marginTop: 4 }}>示範旅程的假街道，不能照著走。</M> : rough ? <M lines={tiny ? 1 : undefined} style={{ paddingHorizontal: 18, marginTop: 4 }}>{why && !tiny ? tx`${why.replace(/。$/, '')}。` : ''}{tiny ? '只有方向和直線距離，走法看 Google 地圖。' : '只算得出方向和直線距離，實際走法請看 Google 地圖。'}</M> : !route && !busy && why ? <M style={{ paddingHorizontal: 18, marginTop: 4 }}>{why}</M> : null)}
      {rides.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 18, marginTop: 10, alignItems: 'center' }}>{rides.map((s, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.soft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: s.ride!.color ?? c.fill }} /><Text style={{ color: c.ink, fontSize: 14, fontWeight: '700' }}>{s.ride!.line}</Text><M>{s.ride!.stops ? tx`${s.ride!.stops} 站` : ''}{s.ride!.dep ? ` ${s.ride!.dep}` : ''}</M></View>)}</ScrollView>}
      {open && more && <ScrollView style={{ maxHeight: Math.min(210, Math.round(tall * (short ? 0.16 : 0.25))), marginTop: 10 }} contentContainerStyle={{ paddingHorizontal: 18 }}>{route.steps.map((s, i) => { const I = s.ride ? Flag : s.walk && !s.turn ? Walk : ICON(s.turn); return <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderColor: c.line, opacity: moving && i < g.idx ? 0.45 : 1 }}><I size={20} color={moving && i === g.idx ? c.brand : c.mu} /><View style={{ flex: 1 }}><T style={{ fontSize: 15 }}>{say(s)}</T>{s.ride?.toward ? <M>{tx`往 ${s.ride.toward}`}</M> : null}</View><M>{far(s.meters)}</M></View>; })}</ScrollView>}
      {chips && <ScrollView horizontal showsHorizontalScrollIndicator={false} role="radiogroup" aria-label={tr('移動方式')} style={{ marginTop: 12, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>{(PICK.includes(mode0) ? PICK : [mode0, ...PICK]).map((m) => <Pressable key={m} role="radio" aria-checked={m === mode} onPress={() => change(m)} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: m === mode ? c.ink : c.soft }}><Text style={{ color: m === mode ? c.onFill : c.ink, fontSize: 15, fontWeight: '700' }}>{MODE[m].name}</Text></Pressable>)}</ScrollView>}
      <Tools slide={short}>
        {arrived ? onArrive && !bar && <Btn style={{ flexGrow: 1 }} title="完成這段，下一步" onPress={onArrive} /> : on !== 'off' ? <Btn style={{ flexGrow: 1 }} kind="soft" title={on === 'sim' ? '停止模擬' : '結束導航'} onPress={halt} /> : <Btn style={{ flexGrow: 1 }} title="開始導航" onPress={go} />}
        {transit && onTap && <Btn kind="soft" icon={Nfc} title="感應乘車" onPress={onTap} />}
        {mode === 'taxi' && <Btn kind="soft" title="給司機看" onPress={showDriver} />}
        {link && <LinkBtn kind="soft" title={transit ? 'Google 地圖看轉乘' : 'Google 地圖'} url={link} />}
        {mode === 'taxi' && ride && <LinkBtn kind="soft" title="叫 Uber" url={ride} />}
        {on === 'off' && !arrived && canSimulate && route && <Btn kind="soft" title="模擬移動" onPress={pretend} />}
      </Tools>
      {foot}
    </View>
    {driver && <DriverCard name={to.address ? to.name : info?.local?.name ?? to.name} address={to.address ?? info?.local?.address ?? null} tongue={tongue} onClose={() => setDriver(false)} />}
  </View>;
}
