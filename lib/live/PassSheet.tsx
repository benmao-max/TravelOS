// 票卡夾:登機證與票券的條碼一按就全螢幕、調到最亮;另一頁說明當地怎麼用手機感應乘車
import { Text } from '../Txt';
import { tr, tx, join } from '../i18n.ts';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Camera from 'lucide-react-native/icons/camera';
import Images from 'lucide-react-native/icons/images';
import Trash from 'lucide-react-native/icons/trash-2';
import Wallet from 'lucide-react-native/icons/wallet';
import Ticket from 'lucide-react-native/icons/ticket';
import Scan from 'lucide-react-native/icons/scan-line';
import { nowLocal, shortDate } from '@core/dates.ts';
import type { Booking, Bundle } from '@core/types.ts';
import { brighten, canBrighten } from '../bright';
import { boarding, minsTo } from '../journey.ts';
import { countryOf, countryName } from '../locale.ts';
import { BOOKING } from '../meta';
import { passUri, savePass, dropPasses, usePasses, type Pass } from '../passes';
import { shoot, type Shot } from '../photo';
import { CHECKED, TAP } from '../transit.ts';
import { useBusy } from '../useDirty';
import { B, Btn, Card, Chips, Field, FullSheet, H2, IconBtn, LinkBtn, M, Row, Sheet, T, useAsk, useC, useToast } from '../ui';
import { useHold } from './bits';

const ios = Platform.OS === 'ios', android = Platform.OS === 'android';
export const passName = (x: Booking) => (x.type === 'flight' ? '登機證' : x.type === 'train' ? '車票' : x.type === 'hotel' ? '訂房憑證' : '票券');
const NEED = new Set(['flight', 'train', 'ticket', 'restaurant', 'car', 'hotel']);

/** 航班、車票、門票畫面上的大按鈕:有票就出示,沒有就加入 */
export function PassBtn({ b, x, main }: { b: Bundle; x: Booking; main?: boolean }) {
  const p = usePasses(b.trip.id).find((y) => y.booking_id === x.id), [show, setShow] = useState(false), [add, setAdd] = useState(false), n = passName(x);
  const c = useC();
  return <>{p ? <Pressable role="button" aria-label={tx`出示${n}`} onPress={() => setShow(true)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.float, borderRadius: 24, padding: 12, marginBottom: 12, borderWidth: main ? 2 : 0, borderColor: c.ink, opacity: pressed ? 0.75 : 1 })}>{p.file ? <Image source={{ uri: passUri(p)! }} style={{ width: 60, height: 60, borderRadius: 12, backgroundColor: '#fff' }} resizeMode="cover" /> : <View style={{ width: 60, height: 60, borderRadius: 12, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}><Wallet size={26} color={c.ink} /></View>}
      <View style={{ flex: 1 }}><B style={{ fontWeight: '800' }}>{tx`出示${n}`}</B><M>{join([x.flight_no, p.note, x.confirmation_code], '  ') || (p.file ? '全螢幕、螢幕調亮' : '在手機錢包裡')}</M></View><Scan size={24} color={c.ink} /></Pressable>
    : <Btn kind="soft" icon={Ticket} style={{ marginBottom: 12 }} title={tx`加入${n}`} onPress={() => setAdd(true)} />}
    {show && p && <ShowPass p={p} x={x} onClose={() => setShow(false)} />}{add && <AddPass b={b} x={x} onClose={() => setAdd(false)} />}</>;
}

/** 直接出示第一張票(示範旅途) */
export function FirstPass({ b, onClose }: { b: Bundle; onClose: () => void }) { const p = usePasses(b.trip.id)[0]; return p ? <ShowPass p={p} x={b.bookings.find((x) => x.id === p.booking_id) ?? null} onClose={onClose} /> : null; }
export function PassSheet({ b, first, onClose }: { b: Bundle; first?: 'mine' | 'tap'; onClose: () => void }) {
  useHold(); const c = useC(), ask = useAsk(), toast = useToast(), list = usePasses(b.trip.id), [tab, setTab] = useState<'mine' | 'tap'>(first ?? 'mine'), [show, setShow] = useState<Pass | null>(null), [add, setAdd] = useState<Booking | 'other' | null>(null);
  const of = (p: Pass) => b.bookings.find((x) => x.id === p.booking_id) ?? null, left = b.bookings.filter((x) => !x.status.startsWith('cancel') && NEED.has(x.type) && !list.some((p) => p.booking_id === x.id)).sort((p, q) => (p.start_local ?? '9').localeCompare(q.start_local ?? '9'));
  const when = (x: Booking | null) => (x?.start_local ? `${shortDate(x.start_local.slice(0, 10))} ${x.start_local.slice(11)}` : ''), sorted = [...list].sort((p, q) => (of(p)?.start_local ?? '9').localeCompare(of(q)?.start_local ?? '9'));
  const remove = async (p: Pass) => { if (await ask({ title: tx`刪除「${p.title}」？`, body: '只會從票卡夾移除，不影響原本的訂單。', yes: '刪除', bad: true })) dropPasses((x) => x.id === p.id).then(() => toast('已刪除')).catch(() => toast('刪除失敗，請再試一次', 'bad')); };
  return <FullSheet title="票卡夾" onClose={onClose}>
    <View style={{ paddingHorizontal: 16 }}><Chips label="票卡夾" items={[['mine', '登機證與票券'], ['tap', '感應乘車']] as const} value={tab} onChange={setTab} /></View>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
      {tab === 'tap' ? <TapGuideView b={b} /> : <>
        {sorted.map((p) => <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.fill, borderRadius: 26, marginBottom: 10 }}>
          <Pressable role="button" aria-label={tx`出示 ${p.title}`} onPress={() => setShow(p)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>{p.file ? <Image source={{ uri: passUri(p)! }} style={{ width: 58, height: 58, borderRadius: 14, backgroundColor: '#fff' }} resizeMode="cover" /> : <View style={{ width: 58, height: 58, borderRadius: 14, backgroundColor: c.onFill, alignItems: 'center', justifyContent: 'center' }}><Wallet size={26} color={c.fill} /></View>}
            <View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: c.onFill, fontSize: 17, lineHeight: 24, fontWeight: '800' }}>{p.title}</Text><Text style={{ color: c.onFill, fontSize: 14, lineHeight: 20 }}>{join([when(of(p)), p.note], '  ') || (p.file ? '點一下出示' : '在手機錢包裡')}</Text></View></Pressable>
          <IconBtn icon={Trash} label={tx`刪除 ${p.title}`} color={c.onFill} onPress={() => remove(p)} /></View>)}
        {!list.length && <Card><H2>把票都放在這裡</H2><T>登機證、車票、門票的截圖存進來，到了要用的時候，旅行模式會直接給你一個「出示」按鈕，螢幕自動調到最亮。</T></Card>}
        {left.length > 0 && <B style={{ marginTop: 8, marginBottom: 6 }}>還沒放票的訂單</B>}
        {left.map((x) => <Row key={x.id} style={{ minHeight: 60, borderBottomWidth: 1, borderColor: c.line }}><View style={{ flex: 1 }}><B>{x.title}</B><M>{join([BOOKING[x.type].name, when(x)], '  ')}</M></View><Btn small kind="soft" title={tx`加入${passName(x)}`} onPress={() => setAdd(x)} /></Row>)}
        <Btn kind="soft" style={{ marginTop: 14 }} title="加入其他票券或會員卡" onPress={() => setAdd('other')} />
        <M style={{ marginTop: 12 }}>圖片只存在這支手機，TravelOS 不會上傳，也不會給 AI。航空公司要求重新整理條碼時，請用航空公司的 App。</M></>}
    </ScrollView>
    {show && <ShowPass p={show} x={of(show)} onClose={() => setShow(null)} />}{add && <AddPass b={b} x={add === 'other' ? null : add} onClose={() => setAdd(null)} />}
  </FullSheet>;
}

function AddPass({ b, x, onClose }: { b: Bundle; x: Booking | null; onClose: () => void }) {
  const toast = useToast(), [pic, setPic] = useState<Shot | null>(null), [name, setName] = useState(''), [note, setNote] = useState(''), [err, setErr] = useState<string | null>(null), [busy, guard] = useBusy(), n = x ? passName(x) : '票券';
  const snap = (cam: boolean) => guard(async () => { try { const r = await shoot(cam, tx`拍${n}`, 0.9); if (r) setPic(r); } catch (e: any) { toast(e.message && /[一-龥]/.test(e.message) ? e.message : '照片讀不到，請換一張', 'bad'); } });
  const save = (wallet: boolean) => guard(async () => { const title = x ? `${n}：${x.title}` : name.trim(); if (!title) return setErr('請取個名字，例如 樂園門票'); try { await savePass({ trip_id: b.trip.id, booking_id: x?.id ?? null, title: title.slice(0, 80), note: note.trim().slice(0, 40) || null, ratio: pic?.ratio ?? 1 }, wallet ? null : pic); toast('已放進票卡夾'); onClose(); } catch (e: any) { toast(e.message, 'bad'); } });
  return <Sheet title={tx`加入${n}`} onClose={onClose}>
    {!x && <Field label="名稱" value={name} onChangeText={(v) => { setName(v); setErr(null); }} error={err ?? undefined} maxLength={40} placeholder={tr('例：樂園門票')} />}
    {pic ? <Image source={{ uri: pic.uri }} accessibilityLabel={tx`${n}的圖片`} style={{ width: '100%', height: 240, borderRadius: 20, backgroundColor: '#fff', marginBottom: 12 }} resizeMode="contain" /> : <T style={{ marginBottom: 12 }}>{tx`選${n}的截圖，或直接拍紙本。條碼要完整、清楚。`}</T>}
    <Row style={{ marginBottom: 14 }}><Btn style={{ flex: 1 }} kind={pic ? 'soft' : 'main'} icon={Images} title={pic ? '換一張' : '選截圖'} disabled={busy} onPress={() => snap(false)} /><Btn style={{ flex: 1 }} kind="soft" icon={Camera} title="拍照" disabled={busy} onPress={() => snap(true)} /></Row>
    <Field label={x?.type === 'flight' ? '座位（選填）' : '備註（選填）'} value={note} onChangeText={setNote} maxLength={40} placeholder={tr(x?.type === 'flight' ? '例：23A' : '例：2 位')} />
    {pic && <Btn title="放進票卡夾" busy={busy} onPress={() => save(false)} />}
    {!pic && x && <><Btn kind="soft" icon={Wallet} title={ios ? '已經在 Apple 錢包裡' : android ? '已經在 Google 錢包裡' : '已經在手機錢包裡'} disabled={busy} onPress={() => save(true)} /><M style={{ marginTop: 8 }}>{tx`航空公司 App 或報到信裡的「加入錢包」會把${n}放進手機錢包。放好後按這裡，要用時會提醒你怎麼打開。`}</M></>}
  </Sheet>;
}

/** 白底全螢幕。條碼太小時可以放大 */
function ShowPass({ p, x, onClose }: { p: Pass; x: Booking | null; onClose: () => void }) {
  useHold(); const win = useWindowDimensions(), [big, setBig] = useState(false), [box, setBox] = useState({ w: 0, h: 0 }), bd = x ? boarding(x) : null, l = x?.live, uri = passUri(p);
  useEffect(() => { let off: (() => void) | null = null, gone = false; if (p.file) brighten().then((f) => { if (gone) f(); else off = f; }); activateKeepAwakeAsync('pass').catch(() => {}); return () => { gone = true; off?.(); deactivateKeepAwake('pass').catch(() => {}); }; }, [p.file]);
  const down = useRef<ComponentRef<typeof ScrollView>>(null), side = useRef<ComponentRef<typeof ScrollView>>(null);
  const middle = () => { down.current?.scrollTo({ y: Math.max(0, (w * p.ratio - box.h) / 2), animated: false }); side.current?.scrollTo({ x: Math.max(0, (w - box.w) / 2), animated: false }); }; // 放大後先停在正中間,條碼多半在那裡
  const facts: [string, string | null | undefined][] = x?.type === 'flight' ? [['登機', bd ? `${bd.at.slice(11)}${bd.sure ? '' : tr('（估）')}` : null], ['登機門', l?.gate], ['座位', p.note], ['起飛', (l?.dep_est ?? x.start_local)?.slice(11)]] : [['時間', x?.start_local?.slice(11)], ['備註', p.note]], fit = Math.min(box.w, box.h / p.ratio), w = big ? Math.max(fit * 1.9, box.w * 1.5) : fit, late = bd ? minsTo(bd.at, nowLocal()) : null;
  return <FullSheet title={p.title} onClose={onClose}><View style={{ flex: 1, backgroundColor: '#fff', marginHorizontal: 12, borderRadius: 28, overflow: 'hidden' }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, paddingTop: 16, columnGap: 22, rowGap: 4 }}>{facts.filter(([, v]) => v).map(([k, v]) => <View key={k}><Text style={{ color: '#55645B', fontSize: 13, lineHeight: 18 }}>{k}</Text><Text style={{ color: '#000', fontSize: 22, lineHeight: 28, fontWeight: '800' }}>{v}</Text></View>)}</View>
    {uri ? <View style={{ flex: 1, margin: 10 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>{box.w > 0 && <ScrollView ref={down} onContentSizeChange={middle} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}><ScrollView ref={side} onContentSizeChange={middle} horizontal contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}><Image source={{ uri }} accessibilityLabel={tx`${p.title}，請掃描`} style={{ width: w, height: w * p.ratio }} resizeMode="contain" /></ScrollView></ScrollView>}</View>
      : <View style={{ flex: 1, justifyContent: 'center', padding: 26, gap: 12 }}><Text style={{ color: '#000', fontSize: win.width < 350 ? 24 : 28, lineHeight: 40, fontWeight: '800' }}>{ios ? '連按兩下側邊按鈕，就會打開 Apple 錢包' : android ? '從快速設定或主畫面打開 Google 錢包' : '打開手機上的錢包，出示這張票'}</Text><Text style={{ color: '#34423A', fontSize: 16, lineHeight: 25 }}>{ios ? '有主畫面按鈕的 iPhone，在鎖定畫面連按兩下主畫面按鈕。' : android ? '票在「錢包」首頁往下滑就看得到。' : 'iPhone 連按兩下側邊按鈕；Android 打開 Google 錢包。'}</Text></View>}
  </View><View style={{ flexDirection: 'row', gap: 10, padding: 16 }}>{uri && <Btn style={{ flex: 1 }} kind="soft" title={big ? '縮回整張' : '放大條碼'} onPress={() => setBig(!big)} />}<Btn style={{ flex: 1 }} title="完成" onPress={onClose} /></View>
    <M style={{ textAlign: 'center', paddingBottom: 10, paddingHorizontal: 16 }}>{late !== null && late > 0 && late <= 60 ? tx`${late} 分鐘後登機` : uri ? canBrighten ? '螢幕已調到最亮，關閉後會恢復' : '把螢幕調亮，比較容易掃到' : ' '}</M></FullSheet>;
}

function TapGuideView({ b }: { b: Bundle }) {
  const cc = countryOf(b.trip) ?? '', g = TAP[cc], here = TAP.TW, [os, setOs] = useState<'iphone' | 'android'>(android ? 'android' : 'iphone'), where = countryName(b.trip);
  const Guide = ({ t, name }: { t: typeof here; name: string }) => <Card><H2>{name}</H2><B style={{ marginBottom: 4 }}>{t.name}</B><T>{t[os]}</T><LinkBtn style={{ marginTop: 12 }} title={t.link[0]} url={t.link[1]} /></Card>;
  return <>
    {!ios && !android && <Chips label="你的手機" items={[['iphone', 'iPhone'], ['android', 'Android']] as const} value={os} onChange={setOs} />}
    {g ? <Guide t={g} name={cc === 'TW' ? '台灣' : where} /> : <Card><H2>{where}</H2><T>越來越多城市的地鐵可以直接感應信用卡或手機，但每個地方規定不同。出發前先查當地交通局的說明。</T><LinkBtn style={{ marginTop: 12 }} title={tx`查${where}怎麼感應乘車`} url={`https://www.google.com/search?q=${encodeURIComponent(tx`${b.trip.destination} 地鐵 感應信用卡 Apple Pay Google Pay 官方`)}`} /></Card>}
    <Card><H2>打開手機錢包</H2><T>{os === 'iphone' ? '連按兩下側邊按鈕就會跳出 Apple 錢包。交通卡設成「快速交通卡」後，不用打開，直接靠近感應區就好。' : '打開 NFC，把 Google 錢包設成預設感應付款。解鎖手機後靠近感應區。'}</T>{os === 'android' && <LinkBtn style={{ marginTop: 12 }} title="開啟 Google 錢包（Play 商店頁面）" url="https://play.google.com/store/apps/details?id=com.google.android.apps.walletnfcrel" />}</Card>
    {cc !== 'TW' && <Guide t={here} name="在台灣（去機場、回家）" />}
    <M>{tx`交通卡只能放在手機系統的錢包裡，TravelOS 沒辦法代替它感應，只能帶你找到它。規則會變，以官方說明為準（${CHECKED}整理）。`}</M>
  </>;
}
