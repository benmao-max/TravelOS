import { tr, tx, sep } from '@/lib/i18n.ts';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { planDiff, type Diff } from '@/lib/planDiff.ts';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { addAsk, freeHands, memoOf } from '@core/memory.ts';
import { canEdit, type Item } from '@core/types.ts';
import { makePlan, type Made } from '@/lib/ai';
import { useAiConsent } from '@/lib/consent';
import { DraftBlocks } from '@/lib/Blocks';
import { applyPlan, editMemo, forgetSteps, newId } from '@/lib/canvasOps';
import { daysOf, MemoryPeek } from '@/lib/MemoryCard';
import { REPLAN } from '@/lib/acts.ts';
import { logAct } from '@/lib/repo';
import { useBundle, useStore } from '@/lib/store';
import { buildDays, itemsOf } from '@/lib/timeline';
import { useBusy } from '@/lib/useDirty';
import { findCity } from '@/data/places.ts';
import { B, Btn, Card, Empty, Field, Gap, H2, Loading, M, Screen, T, useAsk, useC, Row, Tag } from '@/lib/ui';

const rich = (i: Item) => !!(i.data?.guide || i.data?.todo?.length || i.data?.links?.length || i.data?.people?.length || i.data?.groups?.some((g) => g.steps.length));
type Say = { said?: string; talk?: string };
// 先看草稿、按下套用才會動到現有行程
export default function PlanScreen() {
  const { id, ask: preset, say } = useLocalSearchParams<{ id: string; ask?: string; /** 從旅程頁說的一句話:照現在的行程改 */ say?: string }>(), b = useBundle(id), c = useC(), router = useRouter(), ask = useAsk(), ok = useAiConsent(), { run, profile } = useStore();
  const [draft, setDraft] = useState<Made | null>(null), [note, setNote] = useState<{ got: string[]; off: string[] } | null>(null), [stale, setStale] = useState(false), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [more, setMore] = useState(''), [saving, guard] = useBusy();
  const started = useRef(false), alive = useRef(true);
  const last = useRef<Say>({}), told = useRef(''), freed = useRef<string[]>([]);
  /** said:自己打的調整,原句記下來;talk:從問 AI 的對話帶過來的,由 AI 整理出要記的 */
  async function go(o: Say = {}) {
    if (!b) return; setBusy(true); setErr(null); last.current = o; const asks = memoOf(b.trip).asks;
    try {
      const said = o.said?.trim() || o.talk, text = o.said ? tx`目前草稿：${JSON.stringify((draft?.plan.days ?? buildDays(b).map((d) => ({ day_no: d.day_no, items: itemsOf(b, d.day_no) }))).map((d) => ({ d: d.day_no, i: d.items.map((x) => `${x.start_time ?? ''} ${tr(x.title)}`) })) ?? []).slice(0, 5500)}\n調整：${o.said}` : o.talk;
      const r = await makePlan(b, { text, said: text && `${told.current}\n${said}`, always: profile.asks, freed: freed.current }, await ok()); if (!alive.current) return;
      if (said) told.current += `\n${said}`; const change = r.plan.change ?? []; freed.current = [...freed.current, ...change];
      setDraft(r); setStale(false); setMore(''); setNote(null);
      const got = r.source !== 'ai' ? [] : o.said ? [o.said.trim()] : o.talk ? r.plan.remember ?? [] : [], off = got.length ? (r.plan.replaces ?? []).flatMap((n) => asks[n - 1] ?? []) : [];
      if ((got.length || change.length) && await run(() => editMemo(b.trip.id, (m, now) => got.reduce((x, t) => addAsk(x, newId(), t), freeHands({ ...m, asks: m.asks.filter((a) => !off.some((x) => x.id === a.id)) }, now, daysOf(now), change)))) && got.length && alive.current) setNote({ got, off: off.map((a) => a.text).filter((t) => !got.includes(t)) });
    } catch (e: any) { if (alive.current) setErr(e.message); } finally { if (alive.current) setBusy(false); }
  }
  useEffect(() => { alive.current = true; if (b && canEdit(b) && !started.current) { started.current = true; go(say ? { said: say } : { talk: preset }); } return () => { alive.current = false; }; }, [!!b]);
  if (!b) return <Screen title="排行程"><T>找不到這趟旅程。</T></Screen>;
  if (!canEdit(b)) return <Screen title="排行程"><T>你在這趟旅程只能看，不能修改。</T></Screen>;
  const apply = () => guard(async () => {
    // 同名積木的攻略、待辦、點名會帶到新行程;帶不過去的先講清楚
    const pool = b.items.filter((i) => rich(i)), used = new Set<string>();
    const plan = { days: draft!.plan.days.map((d) => ({ ...d, items: d.items.map((x) => { const o = pool.find((i) => !used.has(i.id) && i.title === x.title && i.kind === x.kind); if (!o) return x; used.add(o.id); const { want: _w, fixed: _f, ...keep } = o.data!; return { ...x, data: { ...x.data, ...keep }, lat: x.lat ?? o.lat, lng: x.lng ?? o.lng }; }) })) };
    const lost = pool.filter((i) => !used.has(i.id));
    if (b.items.length && !(await ask({ title: '取代現有行程？', body: tx`目前的 ${b.items.length} 塊積木會換成這份草稿${b.share ? '，旅伴看到的也會一起換掉' : ''}。${lost.length ? tx`其中 ${lost.slice(0, 4).map((i) => tx`「${i.title}」`).join(sep())}${lost.length > 4 ? tx` 等 ${lost.length} 塊` : ''}的攻略、待辦或點名會一起消失，想留的可以先「存成我的積木」。` : ''}訂單和花費不受影響。`, yes: '取代', bad: lost.length > 0 }))) return;
    if (await run(() => applyPlan(b.trip.id, plan, freed.current))) { forgetSteps(b.trip.id); logAct(b.trip.id, REPLAN); router.replace({ pathname: '/trip/checklist', params: { id: b.trip.id, fresh: 'plan' } }); }
  });
  const real = b.items.some((i) => !i.data?.leg && !['start', 'stay', 'memo', 'transport'].includes(i.kind)); // 原本就排過東西,才有得比
  // 用草稿模擬一次時間軸，把和訂單衝突的地方先指出來
  const sim = draft ? buildDays({ ...b, days: draft.plan.days.map((d) => ({ trip_id: b.trip.id, day_no: d.day_no, note: d.note })), items: draft.plan.days.flatMap((d) => d.items.map((x, i) => ({ ...x, id: `${d.day_no}-${i}`, trip_id: b.trip.id, day_no: d.day_no, sort_order: i, done: false }))) }) : [];
  const warn = sim.flatMap((d) => d.warnings.map((w) => tx`第 ${d.day_no} 天：${w}`));
  return (
    <Screen title="行程草稿" footer={draft && !busy ? <Btn title="套用這份行程" busy={saving} onPress={apply} /> : undefined}>
      {busy && <><Loading /><T style={{ textAlign: 'center' }}>正在依你的日期、訂單和喜好排行程…</T><M style={{ textAlign: 'center' }}>天數多時可能需要一兩分鐘，離開這頁就看不到這次的結果。</M></>}
      {err && !busy && <Empty title="這次沒有排成功" body={err}><Btn title="再試一次" onPress={() => go(last.current)} /></Empty>}
      {draft && !busy && <>
        <M style={{ marginBottom: 12, fontSize: 15 }}>{tx`${draft.source === 'ai' ? '由 AI 產生。' : tx`目前未連上 AI，由內建規則${findCity(b.trip.destination) ? '與景點資料' : ''}產生。`}營業時間、票價與交通請以官方資訊為準。`}</M>
        {real && <DiffCard d={planDiff(b.items, draft.plan)} />}
        {note && <Card><B>{tx`記住了：${note.got.map((t) => tx`「${t}」`).join(sep())}`}</B>{note.off.length > 0 && <T style={{ fontSize: 15, marginTop: 4 }}>{tx`照新的要求，不再記得：${note.off.map((t) => tx`「${t}」`).join(sep())}`}</T>}</Card>}
        {draft.missed.length > 0 && <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warn }}><B style={{ color: c.warn }}>有些你改過的放不進這份草稿</B><T style={{ fontSize: 15 }}>{tx`${draft.missed.map((t) => tx`「${tr(t)}」`).join(sep())}的時間人在路上，或超出旅程的天數。`}</T></Card>}
        <MemoryPeek b={b} onForget={() => setStale(true)} />
        {stale && <Btn kind="soft" title="照現在記得的再排一次" style={{ marginBottom: 16 }} onPress={() => go()} />}
        {warn.length > 0 && <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warn }}><B style={{ color: c.warn }}>{tx`有 ${warn.length} 個地方要留意`}</B>{warn.slice(0, 5).map((w) => <T key={w} style={{ fontSize: 15 }}>{w}</T>)}</Card>}
        {sim.map((d) => <View key={d.day_no} style={{ marginBottom: 20 }}><H2 style={{ marginBottom: 8 }}>{tx`第 ${d.day_no} 天${d.note ? ` · ${tr(d.note)}` : ''}`}</H2>{d.entries.length ? <DraftBlocks day={d} /> : <M>這天主要在路上，沒有排行程。</M>}</View>)}
        <Field label="想怎麼調整" value={more} onChangeText={setMore} multiline maxLength={200} placeholder={tr('例：第二天輕鬆一點，想多留時間逛街')} hint={draft.source === 'rules' ? '沒有連上 AI 時無法依文字調整；可以套用後手動修改，之後重排會照你改的。' : '說過的會記住，之後重排不用再說一次。'} />
        <Btn kind="soft" title="照這樣重排" disabled={!more.trim() || draft.source === 'rules'} onPress={() => go({ said: more })} />
      </>}<Gap />
    </Screen>
  );
}
/** 這份草稿和現在的行程差在哪裡 */
function DiffCard({ d }: { d: Diff }) {
  const c = useC(), at = (x: { day: number; time: string | null }) => tx`第 ${x.day} 天${x.time ? ` ${x.time}` : ''}`, [all, setAll] = useState(false);
  const rows = [...d.add.map((x) => ({ k: 'add', t: x.title, s: at(x) })), ...d.gone.map((x) => ({ k: 'gone', t: x.title, s: at(x) })), ...d.move.map((x) => ({ k: 'move', t: x.title, s: `${at(x.from)} → ${at(x.to)}` }))], TAG = { add: ['新增', 'tint'], gone: ['拿掉', 'soft'], move: ['改時間', 'warn'] } as const;
  return <Card><H2>和現在的行程比</H2>{rows.length ? <><M style={{ marginBottom: 6 }}>{tx`新增 ${d.add.length}、拿掉 ${d.gone.length}、改時間 ${d.move.length}`}</M>{(all ? rows : rows.slice(0, 5)).map((x, i) => { const [name, tone] = TAG[x.k as keyof typeof TAG]; return <Row key={i} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 8 }}><View style={{ flex: 1 }}><B style={x.k === 'gone' ? { color: c.mu, textDecorationLine: 'line-through' } : undefined}>{x.t}</B><M>{x.s}</M></View><Tag text={name} tone={tone} /></Row>; })}{rows.length > 5 && <Btn small kind="text" title={all ? '收起' : tx`看全部 ${rows.length} 項`} onPress={() => setAll(!all)} />}</> : <M style={{ fontSize: 15 }}>景點和用餐都一樣，沒有改動。</M>}</Card>;
}
