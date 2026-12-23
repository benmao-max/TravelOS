// 旅伴面板:邀請、成員權限、要不要分享訂單、最近的變更
import { useEffect, useState } from 'react';
import { Pressable, Share, Switch, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import ShareI from 'lucide-react-native/icons/share-2';
import Copy from 'lucide-react-native/icons/copy';
import Play from 'lucide-react-native/icons/play';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { nowLocal } from '@core/dates.ts';
import { isOwner, type Bundle, type Person, type Role } from '@core/types.ts';
import { when } from './BookingCard';
import { join, tr, tx } from './i18n.ts';
import { showCode } from './invite.ts';
import { forgetSteps } from './canvasOps';
import { repo } from './repo';
import { useStore } from './store';
import { nameOf, tidy } from './people.ts';
import { Face, here, useLive, useTeam } from './team';
import { Text } from './Txt';
import { useBusy } from './useDirty';
import { B, Btn, Card, Chips, Field, Gap, H2, M, Row, Sheet, T, useAsk, useC, useToast } from './ui';

export const ROLE: Record<Role, string> = { owner: '建立這趟旅程的人', editor: '可以編輯', viewer: '只能看' };
const PICK = [['editor', '可以編輯'], ['viewer', '只能看']] as const;

export function TeamSheet({ b, onClose, onDemo }: { b: Bundle; onClose: () => void; onDemo?: () => void }) {
  return <Sheet title="旅伴" onClose={onClose}>{repo.team ? <Team b={b} onClose={onClose} /> : <>
    <T>邀請旅伴一起排同一份行程，誰改了什麼，大家的手機都會馬上更新。</T><Gap />
    <Card><B>這個版本還不能邀請</B><M style={{ fontSize: 15 }}>共編要登入帳號，資料才能同步給別人。目前是單機模式，旅程只存在這台裝置。</M></Card>
    {onDemo && <Btn icon={Play} title="看示範：和旅伴一起排" onPress={() => { onClose(); onDemo(); }} />}
  </>}</Sheet>;
}

function Team({ b, onClose }: { b: Bundle; onClose: () => void }) {
  const c = useC(), router = useRouter(), ask = useAsk(), toast = useToast(), { profile, run } = useStore(), team = repo.team!, id = b.trip.id, live = useLive(id), owner = isOwner(b), [all, setAll] = useState(false), [fresh, setFresh] = useState(0);
  useTeam(b, null, false, true); // 等人加入時也要更新
  const events = tidy(live?.events ?? []);
  const leave = async () => { if (await ask({ title: tx`離開「${b.trip.title}」？`, body: '你會看不到這趟旅程。想回來時，請旅伴再給你一次邀請碼。', yes: '離開旅程', bad: true })) { onClose(); if (await run(() => team.leave(id), '已離開這趟旅程')) { forgetSteps(id); router.dismissTo('/trips'); } } };
  return <>
    {owner && <Invite key={fresh} b={b} named={!!profile.display_name} />}
    {!owner && <Card><B>{b.share?.role === 'viewer' ? '你可以看，不能修改' : '你可以一起編輯'}</B><M style={{ fontSize: 15 }}>{b.share?.role === 'viewer' ? '想一起排行程，請建立這趟旅程的人把你改成「可以編輯」。' : '你改的內容，旅伴的手機會馬上更新。'}{b.share?.orders === false ? '訂單與花費沒有分享給旅伴。' : ''}</M></Card>}
    {!owner && !profile.display_name && <MyName />}
    <H2 style={{ marginTop: 6 }}>{live ? tx`旅程成員（${live.people.length}）` : '旅程成員'}</H2>
    {live ? live.people.map((x) => (x.me && profile.display_name ? { ...x, name: profile.display_name } : x)).map((p, i) => <Member key={p.id} p={p} i={i} trip={id} owner={owner} onVoid={() => setFresh((n) => n + 1)} />) : <M style={{ marginVertical: 12 }}>正在讀取…</M>}
    {events.length > 0 && <><H2 style={{ marginTop: 18, marginBottom: 4 }}>最近的變更</H2>
      {events.slice(0, all ? 30 : 5).map((e) => <View key={e.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: c.line }}><T style={{ fontSize: 15 }}>{tx`${e.me ? '你' : nameOf({ name: e.who })}：${e.what}`}</T><M>{when(nowLocal(new Date(e.at)))}</M></View>)}
      {events.length > 5 && !all && <Btn small kind="text" title="看更多" onPress={() => setAll(true)} />}</>}
    {!owner && <Btn kind="bad" title="離開這趟旅程" style={{ marginTop: 14 }} onPress={leave} />}
  </>;
}

function MyName() {
  const { profile, run } = useStore(), [name, setName] = useState(''), [busy, guard] = useBusy();
  return <Card><Field label="旅伴會看到的名字" value={name} onChangeText={setName} maxLength={20} placeholder={tr('例：小美')} /><Btn kind="soft" title="儲存名字" busy={busy} disabled={!name.trim()} onPress={() => guard(() => run(() => repo.saveProfile({ ...profile, display_name: name.trim() }), '已儲存'))} /></Card>;
}

function Invite({ b, named }: { b: Bundle; named: boolean }) {
  const c = useC(), ask = useAsk(), toast = useToast(), { run } = useStore(), id = b.trip.id, team = repo.team!, [role, setRole] = useState<'editor' | 'viewer'>('editor'), [code, setCode] = useState<{ code: string; expires_at: string; role: string } | null>(null), [busy, guard] = useBusy(), open = b.trip.share_orders !== false, [on, setOn] = useState(open);
  useEffect(() => setOn(open), [open]);
  const make = (r: typeof role) => guard(async () => { try { setCode({ ...(await team.invite(id, r)), role: r }); } catch (e: any) { toast(e.message, 'bad'); } });
  const pick = (r: typeof role) => { setRole(r); if (code) make(r); };
  const text = code ? tx`一起規劃「${b.trip.title}」！打開 TravelOS，在「旅程」按「輸入邀請碼」，輸入 ${showCode(code.code)}。${when(nowLocal(new Date(code.expires_at)))} 前有效。` : '';
  const copy = () => Clipboard.setStringAsync(text).then(() => toast('已複製，貼給旅伴就可以')).catch(() => toast('無法複製，請長按選取', 'bad'));
  const send = () => Share.share({ message: text }).catch((e) => { if (e?.name !== 'AbortError') copy(); }); // 電腦瀏覽器沒有分享功能,改成複製;自己按取消就不做事
  const stop = async () => { if (await ask({ title: '作廢所有邀請碼？', body: '還沒加入的人就不能再用。已經加入的旅伴不受影響。', yes: '作廢', bad: true })) { try { await team.stop(id); setCode(null); toast('邀請碼已作廢'); } catch (e: any) { toast(e.message, 'bad'); } } };
  const orders = (v: boolean) => { setOn(v); run(() => team.shareOrders(id, v), v ? '旅伴看得到訂單與花費了' : '旅伴看不到訂單與花費了').then((ok) => { if (!ok) setOn(!v); }); };
  return <>
    <H2 style={{ marginBottom: 8 }}>邀請旅伴</H2>
    {!named && <MyName />}
    <Chips label="旅伴可以做什麼" items={PICK} value={role} onChange={pick} />
    <M style={{ marginTop: -8, marginBottom: 12, fontSize: 15 }}>{role === 'editor' ? '可以加入、移動和刪除行程，也能重新排。不能刪除整趟旅程。' : '看得到行程、地圖和集合時間，不能修改。適合長輩或接送的人。'}</M>
    <Row style={{ backgroundColor: c.soft, borderRadius: 20, padding: 14, marginBottom: 12, alignItems: 'flex-start' }}><View style={{ flex: 1 }}><B>分享訂單與花費</B><M style={{ fontSize: 15 }}>{on ? '旅伴看得到機票和住宿的訂位代號、金額。有訂位代號就能更改訂位，只給信任的人。' : '旅伴只看得到行程，看不到訂位代號和金額。'}</M></View><Switch aria-label={tr('分享訂單與花費')} value={on} onValueChange={orders} trackColor={{ true: c.fill, false: c.line }} /></Row>
    {code ? <View style={{ backgroundColor: c.soft, borderRadius: 24, padding: 16, marginBottom: 18, alignItems: 'center' }}>
      <M>{tx`邀請碼（${ROLE[code.role as Role]}）`}</M>
      <Text raw selectable aria-label={code.code.split('').join(' ')} style={{ color: c.ink, fontSize: 30, lineHeight: 42, fontWeight: '800', letterSpacing: 2, fontVariant: ['tabular-nums'] }}>{showCode(code.code)}</Text>
      <M style={{ textAlign: 'center', marginBottom: 12 }}>{tx`${when(nowLocal(new Date(code.expires_at)))} 前有效，最多 20 人。拿到的人都能加入，不要公開貼出來。`}</M>
      <Row style={{ alignSelf: 'stretch' }}><Btn style={{ flex: 1 }} icon={ShareI} title="傳給旅伴" onPress={send} /><Btn style={{ flex: 1 }} kind="soft" icon={Copy} title="複製邀請" onPress={copy} /></Row>
      <Btn small kind="text" title="作廢邀請碼" onPress={stop} />
    </View> : <Btn icon={ShareI} title="產生邀請碼" busy={busy} style={{ marginBottom: 18 }} onPress={() => make(role)} />}
  </>;
}

/** onVoid:資料庫把現有的邀請碼作廢了,畫面上的也要收起來 */
function Member({ p, i, trip, owner, onVoid }: { p: Person; i: number; trip: string; owner: boolean; onVoid: () => void }) {
  const c = useC(), ask = useAsk(), { run } = useStore(), [open, setOpen] = useState(false), team = repo.team!, can = owner && p.role !== 'owner', on = here(p);
  const seen = p.me ? null : on ? (p.day ? tx`正在看第 ${p.day} 天` : '正在看這趟旅程') : p.ago === null ? '還沒打開過' : p.ago < 3600 ? tx`${Math.max(1, Math.round(p.ago / 60))} 分鐘前看過` : p.ago < 86400 ? tx`${Math.round(p.ago / 3600)} 小時前看過` : tx`${Math.round(p.ago / 86400)} 天前看過`;
  const face = <><Face p={p} i={i} ring={on && !p.me ? c.fill : undefined} /><View style={{ flex: 1 }}><B>{p.me && p.name ? tx`${p.name}（你）` : nameOf(p)}</B><M>{join([ROLE[p.role], seen], ' · ')}</M></View></>;
  return <View style={{ borderTopWidth: i ? 1 : 0, borderColor: c.line, paddingVertical: 8 }}>
    {can ? <Pressable role="button" aria-expanded={open} aria-label={tx`調整${nameOf(p)}的權限`} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>{face}<ChevronDown size={20} color={c.mu} /></Pressable> : <Row style={{ gap: 12, minHeight: 48 }}>{face}</Row>}
    {open && can && <View style={{ paddingTop: 8 }}><Chips label="權限" items={PICK} value={p.role as 'editor'} onChange={(r) => { if (r !== p.role) run(() => team.setRole(trip, p.id, r), r === 'viewer' ? '權限已更新，現有的「可以編輯」邀請碼已作廢' : '權限已更新').then((ok) => { if (ok && r === 'viewer') onVoid(); }); }} /><Btn small kind="bad" title="移出這趟旅程" onPress={async () => { if (await ask({ title: tx`把${nameOf(p)}移出旅程？`, body: '他會看不到這趟旅程，現有的邀請碼也會一起作廢。', yes: '移出', bad: true })) run(() => team.remove(trip, p.id), '已移出').then((ok) => { if (ok) onVoid(); }); }} /></View>}
  </View>;
}
