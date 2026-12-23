// 用邀請碼加入旅伴的旅程:先看清楚是哪一趟、誰建立的,再決定要不要加入
import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Play from 'lucide-react-native/icons/play';
import { shortDate } from '@core/dates.ts';
import { tr, tx } from '@/lib/i18n.ts';
import { demoOn } from '@/lib/demo/state.ts';
import { helloDone } from '@/lib/hello.ts';
import { holdCode, LEN, readCode, showCode } from '@/lib/invite.ts';
import { useTour } from '@/lib/demo/DemoBar';
import { repo, type Peek } from '@/lib/repo';
import { useStore } from '@/lib/store';
import { ROLE } from '@/lib/TeamSheet';
import { useBusy } from '@/lib/useDirty';
import { Scene } from '@/lib/Scene';
import { B, Btn, Card, Empty, Field, Gap, H2, M, Screen, T } from '@/lib/ui';

export default function Join() {
  const p = useLocalSearchParams<{ code?: string }>(), router = useRouter(), { profile, reload, run, signedIn } = useStore(), team = repo.team, tour = useTour(), [code, setCode] = useState(showCode(readCode(p.code ?? ''))), [trip, setTrip] = useState<Peek | null>(null), [name, setName] = useState(profile.display_name), [err, setErr] = useState<string | null>(null), [busy, guard] = useBusy();
  const look = () => guard(async () => { const x = readCode(code); if (x.length !== LEN) return setErr('邀請碼是 10 個英文字母和數字'); try { setTrip(await team!.peek(x)); } catch (e: any) { setErr(e.message); } });
  // 還沒登入、還沒看過歡迎頁,或正在看示範時打開邀請:先記著,結束後會再回到這裡
  useEffect(() => { if (!p.code) return; if (demoOn()) holdCode(p.code).then(() => tour.leave()); else if (!signedIn || !helloDone()) holdCode(p.code); }, []);
  useEffect(() => { if (signedIn && helloDone() && !demoOn() && team && p.code && readCode(p.code).length === LEN) look(); }, []);
  if (!team) return <Screen title="加入旅伴的旅程"><Empty title="這個版本還不能加入" body="共編要登入帳號，資料才能同步。目前是單機模式，旅程只存在這台裝置。"><Btn icon={Play} title="看示範：和旅伴一起排" onPress={() => tour.start()} /></Empty></Screen>;
  const go = () => guard(async () => {
    if (!trip) return; if (trip.trip_id) return router.replace(`/trip/${trip.trip_id}`); let id = '';
    if (name.trim() && name.trim() !== profile.display_name) await repo.saveProfile({ ...profile, display_name: name.trim() }).catch(() => {}); // 名字存不成也可以先加入
    try { id = await team.join(readCode(code)); } catch (e: any) { setTrip(null); setErr(e.message); return; }
    if (await run(async () => {}, tx`已加入「${trip.title}」`)) router.replace(`/trip/${id}`); else reload();
  });
  return <Screen title="加入旅伴的旅程" footer={trip ? <Btn title={trip.trip_id ? '打開這趟旅程' : '加入這趟旅程'} busy={busy} onPress={go} /> : <Btn title="下一步" busy={busy} onPress={look} />}>
    {!trip ? <><Field label="邀請碼" value={code} onChangeText={(v) => { setErr(null); const x = readCode(v); setCode(v.length < code.length ? v.toUpperCase() : showCode(x)); }} error={err} autoCapitalize="characters" autoCorrect={false} autoComplete="off" maxLength={200} placeholder="ABCDE-23456" style={{ fontSize: 22, letterSpacing: 2, fontWeight: '700' }} onSubmitEditing={look} />
      <M style={{ fontSize: 15 }}>旅伴在旅程頁右上角按「邀請旅伴」，就會看到邀請碼。</M></>
      : <><Card style={{ padding: 0, overflow: 'hidden' }}><Scene dest={trip.destination} height={150} /><T style={{ paddingHorizontal: 18, paddingTop: 14, fontSize: 15 }}>{trip.owner ? tx`${trip.owner}邀請你一起規劃` : '旅伴邀請你一起規劃'}</T><H2 style={{ paddingHorizontal: 18, fontSize: 22, lineHeight: 30 }}>{trip.title}</H2><M style={{ paddingHorizontal: 18, paddingBottom: 18, fontSize: 15 }}>{tx`${trip.destination} · ${trip.depart_date ? `${shortDate(trip.depart_date)}${trip.return_date ? ` – ${shortDate(trip.return_date)}` : ''}` : tr('日期未定')} · 目前 ${trip.people} 人`}</M></Card>
        {trip.trip_id ? <T>你已經在這趟旅程裡了。</T> : <>
          <Card><B>{ROLE[trip.role]}</B><M style={{ fontSize: 15 }}>{trip.role === 'viewer' ? '你看得到行程、地圖和集合時間，不能修改。' : '你改的內容，旅伴的手機會馬上更新。'}{trip.orders ? '' : '訂單與花費沒有分享給旅伴。'}</M></Card>
          {!profile.display_name && <Field label="旅伴會看到的名字" value={name} onChangeText={setName} maxLength={20} placeholder={tr('例：小美')} />}
          <M>旅伴看得到你的名字，以及你改了什麼。你自己的其他旅程不會分享。</M></>}
        <Gap /><Btn small kind="text" title="換一組邀請碼" onPress={() => { setTrip(null); setCode(''); }} /></>}
  </Screen>;
}
