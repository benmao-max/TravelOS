// 航班動態面板:查最新動態、自己更新、延誤時順延當天積木
import { tx, semi, sep, locale } from './i18n.ts';
import { useState } from 'react';
import { View } from 'react-native';
import { dayDiff, shortDate, toMin } from '@core/dates.ts';
import { canEdit, type Booking, type Bundle, type FlightLive } from '@core/types.ts';
import { cascade, flightNo } from './flow.ts';
import { flowNote, reflow } from './flowOps';
import { online } from './supabase';
import { canTrack, fetchFlight, quietFlight, STATE_NAME } from './flightApi';
import { legsOf, plusMin } from './legs.ts';
import { repo } from './repo';
import { useStore } from './store';
import { buildDays, itemsOf } from './timeline.ts';
import { useBusy } from './useDirty';
import { B, Btn, Chips, DateField, Field, fixTime, Label, LinkBtn, M, Row, Sheet, T, Tag, TimeField, useAsk, useC, useToast } from './ui';

const at = (s: string | null) => (s ? `${shortDate(s.slice(0, 10))} ${s.slice(11)}` : '未填');
/** 航班時間變了之後,問要不要把抵達當天的積木往後接 */
export function useShift() {
  const ask = useAsk(), toast = useToast(), { run } = useStore();
  return async (b: Bundle, x: Booking) => {
    const next: Bundle = { ...b, bookings: b.bookings.map((y) => (y.id === x.id ? x : y)) }, legs = legsOf(next), arrive = legs.arrive;
    if (!arrive || !legs.out.some((y) => y.id === x.id)) return; // 只有去程會影響抵達後的行程;回程的衝突由提醒框說明
    const views = buildDays(next), d = views.find((v) => v.date === arrive.slice(0, 10)), before = views.filter((v) => (!d || v.day_no < d.day_no) && v.warnings.some((w) => w.includes('抵達之前')));
    if (before.length) toast(tx`第 ${before.map((v) => v.day_no).join(sep())} 天的行程會來不及，請移到其他天`, 'bad');
    // 抵達那天,加上之前因延誤被往後推的日子
    const days = views.filter((v) => v.day_no === d?.day_no || itemsOf(next, v.day_no).some((i) => i.start_time && i.data?.want && i.data.want !== i.start_time)).map((v) => { const list = itemsOf(next, v.day_no); return { n: v.day_no, list, f: cascade(next, v.day_no, list) }; }).filter((v) => v.list.some((i) => (v.f.times.get(i.id) ?? null) !== i.start_time));
    if (!days.length) return;
    const later = days.some((v) => v.list.some((i) => (v.f.times.get(i.id) ?? '') > (i.start_time ?? '99')));
    if (await ask({ title: later ? '把當天行程往後接？' : '把行程調回來？', body: tx`預計 ${arrive.slice(11)} 抵達。第 ${days.map((v) => v.n).join(sep())} 天的積木會依新的抵達時間調整；集合與固定時間的積木不會動。`, yes: later ? '往後接' : '調回來', no: '先不用' }))
      await run(async () => { const w: string[] = []; for (const v of days) { const m = flowNote(await reflow(next, v.n, v.list)); if (m) w.push(m); } if (w.length) toast(w.join(semi()), 'bad'); }, later ? '行程已往後接' : '行程已調回來');
  };
}
export function FlightPanel({ b, id, bare }: { b: Bundle; id: string; bare?: boolean }) {
  const c = useC(), toast = useToast(), { run, reload } = useStore(), shift = useShift(), [busy, guard] = useBusy(), [edit, setEdit] = useState(false);
  const x = b.bookings.find((y) => y.id === id); if (!x) return null;
  const can = canEdit(b), l = x.live ?? null, no = x.flight_no ?? flightNo(x.title), chg = (now: string | null | undefined, old: string | null) => !!now && now !== old;
  const refresh = () => guard(async () => {
    try {
      if (!x.flight_no && no) await repo.patchBooking(b.trip.id, x.id, { flight_no: no });
      quietFlight(x.id); const r = await fetchFlight(x.id); await reload(); toast(tx`已更新：${STATE_NAME[r.live.state][0]}`); await shift(b, { ...x, live: r.live });
    } catch (e: any) { toast(e.message, 'bad'); }
  });
  const Side = ({ name, sched, est, more }: { name: string; sched: string | null; est?: string | null; more: string }) => <View style={{ flex: 1, minWidth: 120 }}><M>{name}</M><B style={{ fontSize: 18, color: chg(est, sched) ? c.accent : c.ink }}>{at(chg(est, sched) ? est! : sched)}</B>{chg(est, sched) && <M style={{ textDecorationLine: 'line-through' }}>{tx`原訂 ${at(sched)}`}</M>}{more ? <M>{more}</M> : null}</View>;
  return <View>
    {!bare && <><Row style={{ marginBottom: 6 }}><B style={{ flex: 1 }}>{no ?? '還沒填航班編號'}</B>{l && <Tag text={STATE_NAME[l.state][0]} tone={STATE_NAME[l.state][1]} />}</Row>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Side name="起飛" sched={x.start_local} est={l?.dep_est} more={[l?.terminal && tx`航廈 ${l.terminal}`, l?.gate && tx`登機門 ${l.gate}`].filter(Boolean).join(' · ')} />
      <Side name="抵達" sched={x.end_local} est={l?.arr_est} more={[l?.arr_terminal && tx`航廈 ${l.arr_terminal}`, l?.belt && tx`行李轉盤 ${l.belt}`].filter(Boolean).join(' · ')} />
    </View></>}
    {l && <M style={{ marginTop: 4 }}>{l.source === 'manual' ? '你自己更新的' : l.source === 'demo' ? '示範資料，不是真的航班' : '航班資料來源'} · {new Date(l.updated_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false })}</M>}
    <View style={{ gap: 8, marginTop: 10 }}>
      {can && online() && no && x.start_local && <Btn small title="更新航班動態" busy={busy} onPress={refresh} />}
      {can && <Btn small kind="soft" title="時間有變，自己更新" onPress={() => setEdit(true)} />}
      {no && <LinkBtn small kind="text" title={tx`在 Google 查 ${no} 動態`} url={`https://www.google.com/search?q=${encodeURIComponent(tx`${no} 航班動態`)}`} />}
      {!canTrack && <M>自動追蹤要在正式版連上航班資料後才能使用。</M>}
    </View>
    {edit && <LiveSheet x={x} onClose={() => setEdit(false)} onSave={async (live) => { const n = { ...x, live }; if (await run(async () => { quietFlight(x.id); await repo.patchBooking(b.trip.id, x.id, { live }); }, live ? '航班時間已更新' : '已恢復原訂時間')) { setEdit(false); await shift(b, n); } }} />}
  </View>;
}
const PICK: [FlightLive['state'], string][] = [['scheduled', '準時'], ['delayed', '延誤'], ['cancelled', '取消'], ['departed', '已起飛'], ['arrived', '已抵達']];
const gapMin = (a: string, b: string) => dayDiff(b.slice(0, 10), a.slice(0, 10)) * 1440 + toMin(a.slice(11)) - toMin(b.slice(11));
function LiveSheet({ x, onClose, onSave }: { x: Booking; onClose: () => void; onSave: (l: FlightLive | null) => Promise<void> }) {
  const l = x.live, a = l?.dep_est ?? x.start_local, z = l?.arr_est ?? x.end_local, [busy, guard] = useBusy(), ask = useAsk();
  const [state, setState] = useState<FlightLive['state']>(l && PICK.some(([k]) => k === l.state) ? l.state : 'delayed'), [sd, setSd] = useState(a?.slice(0, 10) ?? null), [sh, setSh] = useState(a?.slice(11) ?? ''), [ed, setEd] = useState(z?.slice(0, 10) ?? null), [eh, setEh] = useState(z?.slice(11) ?? ''), [gate, setGate] = useState(l?.gate ?? ''), [err, setErr] = useState<string | null>(null);
  const save = () => guard(async () => {
    const p = fixTime(sh), q = fixTime(eh); if (p === null || q === null || (p && !sd) || (q && !ed)) return setErr('請填正確的日期與時間');
    let dep = p && sd ? `${sd}T${p}` : null, arr = q && ed ? `${ed}T${q}` : null;
    // 延誤卻填了更早的時間,多半是忘了改成隔天
    if (dep && x.start_local && state === 'delayed' && dep < x.start_local) {
      if (!(await ask({ title: '是隔天起飛嗎？', body: tx`原訂 ${at(x.start_local)}，你填的是 ${at(dep)}，比原訂還早。`, yes: '對，隔天', no: '我再改' }))) return;
      dep = plusMin(dep, 1440); if (arr && arr <= dep && x.end_local && arr < x.end_local) arr = plusMin(arr, 1440);
    }
    // 只改了起飛、沒動抵達:抵達照同樣的分鐘數往後推
    if (dep && x.start_local && x.end_local && arr === z && dep !== a) arr = plusMin(x.end_local, gapMin(dep, x.start_local));
    if (dep && arr && arr <= dep && gapMin(dep, arr) >= 1440) return setErr('抵達時間要晚於起飛時間');
    if (dep && arr && arr <= dep && !(await ask({ title: '抵達時間比起飛早？', body: tx`起飛 ${at(dep)}，抵達 ${at(arr)}。只有往東跨過換日線的航班才會這樣，請再確認一次。`, yes: '沒錯', no: '我再改' }))) return;
    if (dep && !arr && x.end_local && x.start_local) arr = plusMin(x.end_local, gapMin(dep, x.start_local)); // 沒填抵達就照延誤的分鐘數推
    await onSave({ ...l, state, dep_est: dep, arr_est: arr, terminal: l?.terminal ?? null, gate: gate.trim().slice(0, 12) || null, arr_terminal: l?.arr_terminal ?? null, belt: l?.belt ?? null, updated_at: new Date().toISOString(), source: 'manual', pos: null });
  });
  return <Sheet title="更新航班時間" onClose={onClose}>
    <Label>狀態</Label><Chips label="航班狀態" items={PICK} value={state} onChange={setState} />
    <Row style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, rowGap: 0 }}><DateField label="最新起飛日期" value={sd} onChange={setSd} /><View style={{ flex: 1, minWidth: 140 }}><TimeField label="最新起飛時間" value={sh} onChange={setSh} /></View></Row>
    <Row style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, rowGap: 0 }}><DateField label="最新抵達日期" value={ed} onChange={setEd} focus={sd} /><View style={{ flex: 1, minWidth: 140 }}><TimeField label="最新抵達時間" value={eh} onChange={setEh} error={err} /></View></Row>
    <Field label="登機門（選填）" value={gate} onChangeText={setGate} autoCapitalize="characters" maxLength={12} />
    <T style={{ fontSize: 15, marginBottom: 12 }}>更新後，提醒和當天的積木會一起跟著算。</T>
    <Btn title="儲存" busy={busy} onPress={save} />{l && <Btn kind="text" title="恢復原訂時間" onPress={() => guard(() => onSave(null))} />}
  </Sheet>;
}
