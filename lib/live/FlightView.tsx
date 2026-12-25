// 航班畫面:飛機照片與編號、登機倒數、登機門、即時動態、飛行位置、旅行須知
import { Text } from '../Txt';
import { tx, comma, join, tr, airName, lang, locale, type Lang } from '../i18n.ts';
import { useEffect, useMemo, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { useRouter } from 'expo-router';
import Plane from 'lucide-react-native/icons/plane';
import Door from 'lucide-react-native/icons/door-open';
import Bell from 'lucide-react-native/icons/bell-ring';
import Bag from 'lucide-react-native/icons/luggage';
import Check from 'lucide-react-native/icons/check';
import { dayDiff, shortDate } from '@core/dates.ts';
import { BOARD_MIN, canEdit, canOrder, type Bundle } from '@core/types.ts';
import { Globe3 } from './MiniGlobe';
import { flightNo } from '../flow.ts';
import { FlightPanel } from '../Flight';
import { STATE_NAME } from '../flightApi';
import { useAiConsent } from '../consent';
import { airLeft, airportsIn, boarding, endsIn, flown, minsTo, overdue, span, stayOf, wayOf } from '../journey.ts';
import { townIn } from '../i18n.ts';
import { stopOn } from '@core/route.ts';
import { homeLand, treksOf } from '../trek.ts';
import { countryName, countryOf } from '../locale.ts';
import { canNotify, hasPermission } from '../notify';
import { repo } from '../repo';
import { useStore } from '../store';
import { km } from '../timeline.ts';
import { useBusy } from '../useDirty';
import { B, Btn, Card, Chips, fixTime, H2, IconBtn, LinkBtn, M, Row, Sheet, T, Tag, TimeField, useC, useToast } from '../ui';
import { ENTRY, FORM } from '../visa.ts';
import { entryRules } from './api';
import { PlaneArt } from './art';
import { rideOf } from '../../data/ridePhotos.ts';
import { RideShot } from '../components/RideShot';
import { Big, CopyI, Fact, Sources, useCopy, useHold } from './bits';
import { PassBtn } from './PassSheet';

const DOCS: [string, string][] = [['fly:passport', '護照（效期與簽證都確認過）'], ['fly:pass', '登機證，截圖或列印一份'], ['fly:power', '行動電源和備用電池放隨身行李'], ['fly:liquid', '隨身液體每瓶 100ml 以下，裝進透明袋'], ['fly:form', '入境表單填好，QR code 存在手機']];

export function FlightView({ b, id, now, day }: { /** 旅程的目的地已經換成這班飛機要去的城市 */ b: Bundle; id: string; now: string; day: number }) {
  const c = useC(), router = useRouter(), { run, profile } = useStore(), copy = useCopy(), toast = useToast(), x = b.bookings.find((y) => y.id === id), [w, setW] = useState(0), [edit, setEdit] = useState(false), [bad, setBad] = useState(false), [rules, setRules] = useState<Awaited<ReturnType<typeof entryRules>> | null>(null), [asking, ask] = useBusy(), ok = useAiConsent(), [granted, setGranted] = useState(true);
  useEffect(() => { let on = true; if (canNotify) hasPermission().then((v) => { if (on) setGranted(v); }).catch(() => {}); return () => { on = false; }; }, [now]);
  const l = x?.live ?? null, [pa, pb] = useMemo(() => airportsIn(x?.title ?? ''), [x?.title]), from = l?.from ?? pa, to = l?.to ?? pb; if (!x) return null;
  const dep = l?.dep_est ?? x.start_local, arr = l?.arr_est ?? x.end_local, no = x.flight_no ?? flightNo(x.title), bd = boarding(x), left = bd ? minsTo(bd.at, now) : null, toDep = dep ? minsTo(dep, now) : null, lost = overdue(x, now), gone = lost || ['departed', 'arrived', 'diverted'].includes(l?.state ?? ''), way = wayOf(b, x), [ra, rz] = endsIn(x.title), off = l?.state === 'cancelled', photo = l?.craft?.photo && !bad ? l.craft.photo : null;
  const A = from && from.lat !== null && from.lng !== null ? { lat: from.lat, lng: from.lng } : null, Z = to && to.lat !== null && to.lng !== null ? { lat: to.lat, lng: to.lng } : null, dist = A && Z ? km(A, Z) : null, at = l?.state === 'arrived' ? 1 : A && Z && l?.pos ? km(A, l.pos) / (km(A, l.pos) + km(l.pos, Z)) : flown(x, now, dist ? dist / 780 + 0.5 : null);
  const chg = (n: string | null, o: string | null) => !!n && !!o && n !== o, trek = treksOf(b).find((t) => t.booked.some((y) => y.id === x.id)) ?? null, cc = countryOf(b.trip), shot = rideOf('plane', cc), form = FORM[cc ?? ''], stay = stayOf(b, arr?.slice(0, 10)), tasks = new Set(b.tasks), home = homeLand(b.trip), abroad = trek ? trek.from.country !== trek.to.country : cc !== home, enter = trek ? abroad && trek.to.country !== home : abroad && way === 'out', stop = stopOn(b.trip, day), near = left !== null && left <= 10 && !gone && !off, alarm = canNotify && profile.notify && granted;
  const End = ({ code, name, t, was, right }: { code: string; name: string; t: string | null; was: string | null; right?: boolean }) => <View style={{ flex: 1, alignItems: right ? 'flex-end' : 'flex-start' }}><Big size={36}>{code}</Big><M>{name}</M><Text style={{ color: chg(t, was) ? c.warn : c.ink, fontSize: 21, lineHeight: 28, fontWeight: '800', marginTop: 4 }}>{t ? t.slice(11) : '未填'}</Text>{chg(t, was) && <M style={{ textDecorationLine: 'line-through' }}>{tx`原訂 ${was!.slice(11)}`}</M>}{t && dep && t.slice(0, 10) !== dep.slice(0, 10) && <M>{shortDate(t.slice(0, 10))}</M>}</View>;
  const info: [string, string | null][] = [['航班編號', no], ['當地住宿', stay ? join([stay.title, stay.location], comma()) : null], ['停留天數', b.trip.depart_date && b.trip.return_date ? tx`${stop.to - stop.from + 1} 天` : null], ['訂位代號', x.confirmation_code]];
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
    {/* 飛機照片與編號 */}
    <View style={{ borderRadius: 28, overflow: 'hidden', backgroundColor: c.card, marginBottom: 6 }}>{w > 0 && (photo ? <Image source={{ uri: photo.url }} onError={() => setBad(true)} accessibilityLabel={tx`${l?.craft?.reg ?? '這架'}飛機的照片`} style={{ width: w, height: Math.round(w * 0.52) }} resizeMode="cover" /> : shot ? <RideShot mode="plane" country={cc} height={Math.round(w * 0.52)} radius={0} /> : <PlaneArt w={w} h={Math.round(w * 0.46)} />)}
      <View style={{ position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', gap: 6 }}><View style={{ backgroundColor: c.float, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 }}><Text style={{ color: c.ink, fontSize: 15, fontWeight: '800', letterSpacing: 0.5 }}>{l?.craft?.reg ?? no ?? '航班'}</Text></View>{l?.craft?.model && <View style={{ backgroundColor: c.float, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 }}><Text style={{ color: c.mu, fontSize: 14, lineHeight: 20 }}>{l.craft.model}</Text></View>}</View></View>
    <M style={{ marginBottom: 14, paddingHorizontal: 4 }}>{photo ? tx`照片：${photo.by ?? '作者不詳'}${photo.license ? tx`（${photo.license}）` : ''}，可能不是同一架` : l?.craft?.reg ? shot ? '這架飛機目前沒有可用的照片，先放一張示意照片' : '這架飛機目前沒有可用的照片，先用示意圖' : shot ? '先放示意照片，飛機編號多半在起飛前一天內公布' : '飛機編號多半在起飛前一天內公布'}</M>
    {/* 起訖 */}
    <Card><Row style={{ marginBottom: 10 }}><H2 style={{ flex: 1 }}>{x.title}</H2>{l && <Tag text={STATE_NAME[l.state][0]} tone={STATE_NAME[l.state][1]} />}</Row>
      <Row style={{ alignItems: 'flex-start' }}><End code={from?.iata ?? '起飛'} name={(from?.name && airName(from.iata, from.name)) || ra || (trek ? townIn(trek.from.name, trek.from.country) : way === 'back' ? b.trip.destination : '出發地')} t={dep} was={x.start_local} /><View style={{ alignItems: 'center', paddingTop: 8, width: 84 }}><Plane size={24} color={c.brand} style={{ transform: [{ rotate: '45deg' }] } as any} />{dist && <M style={{ fontSize: 13 }}>{tx`${Math.round(dist).toLocaleString('en-US')} 公里`}</M>}</View><End right code={to?.iata ?? '抵達'} name={(to?.name && airName(to.iata, to.name)) || rz || (trek ? townIn(trek.to.name, trek.to.country) : way === 'back' ? '回程' : b.trip.destination)} t={arr} was={x.end_local} /></Row></Card>
    {/* 登機倒數 */}
    {off ? <Card style={{ backgroundColor: c.warnSoft }}><H2 style={{ color: c.warn }}>航班顯示取消</H2><T>請盡快向航空公司確認改搭或退票。</T></Card> : lost ? <Card><H2>應該已經起飛了</H2><T>{tx`最後查到的動態還停在起飛前${l ? tx`（${new Date(l.updated_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false })}）` : ''}，多半是飛機上沒有網路。如果還沒起飛，請看機場看板。`}</T></Card> : bd && !gone ? <View aria-live="polite" style={{ backgroundColor: near ? c.accentFill : c.float, borderRadius: 28, padding: 20, marginBottom: 12 }}>
      <Row><Door size={20} color={near ? c.ink : c.fill} /><Text style={{ flex: 1, color: c.ink, fontSize: 16, fontWeight: '700' }}>{left! > 0 ? near ? '快登機了' : '距離登機' : '登機中'}</Text><Text style={{ color: c.ink, fontSize: 16, fontWeight: '700' }}>{bd.at.slice(11)}</Text></Row>
      <Text style={{ color: c.ink, fontSize: 42, lineHeight: 54, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{left! > 0 ? span(left!) : l?.gate ? tx`請到 ${l.gate}` : '請到登機門'}</Text>
      <Text style={{ color: c.ink, fontSize: 15, lineHeight: 22 }}>{bd.sure ? '照你登機證上的時間。' : bd.moved ? '起飛時間變了，登機時間跟著推算，請看現場公布。' : tx`先以起飛前 ${BOARD_MIN} 分鐘估算，拿到登機證後可以改。`}</Text>
      <Row style={{ marginTop: 12, flexWrap: 'wrap' }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(20,23,21,0.08)', borderRadius: 18, paddingHorizontal: 12, minHeight: 36 }}><Bell size={15} color={c.ink} /><Text style={{ color: c.ink, fontSize: 14, fontWeight: '700' }}>{left! > 10 ? tx`${bd && minus10(bd.at)} 提醒你登機` : left! > 0 ? '10 分鐘內登機' : '別錯過最後登機'}</Text></View>{canEdit(b) && <Btn small kind="soft" title="照登機證改" onPress={() => setEdit(true)} />}</Row>
      {alarm && Platform.OS === 'android' && left! > 10 && <Text style={{ color: c.ink, fontSize: 14, lineHeight: 20, marginTop: 8 }}>有些 Android 手機省電時會晚幾分鐘才跳通知。</Text>}
      {!alarm && left! > 10 && <Text style={{ color: c.ink, fontSize: 14, lineHeight: 20, marginTop: 8 }}>{canNotify ? granted ? '提醒目前關著，到「我的」打開才會跳通知。' : '手機沒有允許 TravelOS 的通知，到手機設定打開才會提醒。' : '網頁試用版不會跳通知，畫面開著時會在上方提醒。'}</Text>}
    </View> : null}
    {!off && !gone && <PassBtn b={b} x={x} main />}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
      {gone ? <><Fact none="未公布" name="抵達航廈" value={l?.arr_terminal ?? null} /><Fact hot={!!l?.belt} icon={Bag} none="未公布" name="行李轉盤" value={l?.belt ?? null} /></> : <><Fact hot={!!l?.gate} icon={Door} none="未公布" name="登機門" value={l?.gate ?? null} /><Fact none="未公布" name="航廈" value={l?.terminal ?? null} /><Fact none="未公布" name="報到櫃檯" value={l?.checkin ?? null} /></>}
    </View>
    <Card><FlightPanel b={b} id={x.id} bare /></Card>
    {/* 飛行位置 */}
    {A && Z && w > 0 && <View style={{ borderRadius: 28, overflow: 'hidden', backgroundColor: c.card, marginBottom: 12 }}><Globe3 from={A} to={Z} at={at} pos={l?.pos ?? null} w={w} h={250} /><View style={{ padding: 16, paddingTop: 10 }}><B>{at >= 1 ? '已經抵達' : at > 0 ? tx`飛了 ${Math.round(at * 100)}%${dist ? tx`，大約還有 ${span(airLeft(at, dist / 780 + 0.5)!)}` : ''}` : '起飛後會在這裡看到飛機位置'}</B><M>{l?.pos ? tx`即時位置${l.pos.alt ? tx`，高度 ${Math.round(l.pos.alt).toLocaleString('en-US')} 公尺` : ''}${l.pos.kmh ? tx`，時速 ${Math.round(l.pos.kmh)} 公里` : ''}` : at > 0 && at < 1 ? lost ? '動態還沒更新，位置依時間估算' : '位置依時間估算' : tx`直線約 ${Math.round(dist!).toLocaleString('en-US')} 公里`}</M></View></View>}
    {/* 旅行須知 */}
    <Card><H2>旅行須知</H2><M style={{ marginBottom: 4 }}>出門前逐項打勾</M>
      <Chips label="出門前確認" items={DOCS.filter(([k]) => (k === 'fly:passport' ? abroad : k === 'fly:form' ? enter : true)).map(([k, n]) => [k, `${tasks.has(k) ? '✓ ' : ''}${tr(n)}`] as const)} value={DOCS.map(([k]) => k).filter((k) => tasks.has(k))} onChange={(k) => run(() => repo.setTask(b.trip.id, k, !tasks.has(k)))} />
      {enter && <><B>入境表單會用到</B>{info.map(([n, v]) => <Row key={n} style={{ minHeight: 44, borderBottomWidth: 1, borderColor: c.line }}><M style={{ width: 76 }}>{n}</M><T style={{ flex: 1, color: v ? c.ink : c.mu }}>{v ?? '還沒填'}</T>{v && <IconBtn icon={CopyI} label={tx`複製${n}`} onPress={() => copy(v)} />}</Row>)}
        {!stay && canOrder(b) && <Btn small kind="text" title="補上住宿訂單" onPress={() => router.push({ pathname: '/booking/form', params: { trip: b.trip.id, type: 'hotel' } })} />}
        <View style={{ gap: 8, marginTop: 14 }}>{form && <LinkBtn title={form[0]} url={form[1]} />}<LinkBtn title={tr(ENTRY[lang()][0])} url={ENTRY[lang()][1]} />
          <Btn kind="soft" busy={asking} title={rules ? '再查一次入境規定' : tx`請 AI 上網查${countryName(b.trip)}入境規定`} onPress={() => ask(async () => { try { if (!(await ok())) return toast('要同意使用 AI 才能上網查，也可以直接看外交部網站', 'bad'); setRules(await entryRules(countryName(b.trip), b.trip.depart_date)); } catch (e: any) { toast(e.message, 'bad'); } })} /></View>
        <M style={{ marginTop: 8 }}>規定會變，需不需要填表與簽證以官方網站為準。</M>
        {rules && <View style={{ marginTop: 10 }}><T>{rules.text}</T><Sources list={rules.sources} /></View>}</>}
    </Card>
    {edit && bd && <><Hold /><BoardSheet dep={dep!} value={bd.at.slice(11)} onClose={() => setEdit(false)} onSave={async (min) => { if (await run(() => repo.patchBooking(b.trip.id, x.id, { board_min: min }), '登機時間已更新，提醒也跟著改')) setEdit(false); }} /></>}
  </View>;
}
const Hold = () => { useHold(); return null; };
const minus10 = (s: string) => { const t = Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16)) - 10, m = (t + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
function BoardSheet({ dep, value, onClose, onSave }: { dep: string; value: string; onClose: () => void; onSave: (min: number) => Promise<void> }) {
  const [t, setT] = useState(value), [err, setErr] = useState<string | null>(null), [busy, guard] = useBusy();
  return <Sheet title="登機證上的登機時間" onClose={onClose}><TimeField label="登機時間" value={t} onChange={(v) => { setT(v); setErr(null); }} error={err} hint={tx`這班 ${dep.slice(11)} 起飛`} />
    <Btn title="儲存" busy={busy} onPress={() => guard(async () => { const v = fixTime(t); if (!v) return setErr('時間格式不對，例如 08:10'); let m = Number(dep.slice(11, 13)) * 60 + Number(dep.slice(14, 16)) - Number(v.slice(0, 2)) * 60 - Number(v.slice(3)); if (m < 0) m += 1440; if (m < 5 || m > 180) return setErr('登機時間要在起飛前 5 分鐘到 3 小時之間'); await onSave(m); })} /></Sheet>;
}
