import { tr, tx, sep } from '@/lib/i18n.ts';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { canEdit, type Item, type Plan } from '@core/types.ts';
import { makePlan, type Source } from '@/lib/ai';
import { useAiConsent } from '@/lib/consent';
import { DraftBlocks } from '@/lib/Blocks';
import { forgetSteps } from '@/lib/canvasOps';
import { REPLAN } from '@/lib/acts.ts';
import { logAct, repo } from '@/lib/repo';
import { useBundle, useStore } from '@/lib/store';
import { buildDays } from '@/lib/timeline';
import { useBusy } from '@/lib/useDirty';
import { findCity } from '@/data/places.ts';
import { B, Btn, Card, Empty, Field, Gap, H2, Loading, M, Screen, T, useAsk, useC } from '@/lib/ui';

const rich = (i: Item) => !!(i.data?.guide || i.data?.todo?.length || i.data?.links?.length || i.data?.people?.length || i.data?.groups?.some((g) => g.steps.length));
// 先看草稿、按下套用才會動到現有行程
export default function PlanScreen() {
  const { id, ask: preset } = useLocalSearchParams<{ id: string; ask?: string }>(), b = useBundle(id), c = useC(), router = useRouter(), ask = useAsk(), ok = useAiConsent(), { run } = useStore();
  const [draft, setDraft] = useState<{ plan: Plan; source: Source } | null>(null), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false), [more, setMore] = useState(''), [saving, guard] = useBusy();
  const started = useRef(false), alive = useRef(true);
  async function go(instruction?: string) {
    if (!b) return; setBusy(true); setErr(null);
    try { const r = await makePlan(b, instruction, await ok()); if (alive.current) setDraft(r); } catch (e: any) { if (alive.current) setErr(e.message); } finally { if (alive.current) setBusy(false); }
  }
  useEffect(() => { alive.current = true; if (b && canEdit(b) && !started.current) { started.current = true; go(preset); } return () => { alive.current = false; }; }, [!!b]);
  if (!b) return <Screen title="排行程"><T>找不到這趟旅程。</T></Screen>;
  if (!canEdit(b)) return <Screen title="排行程"><T>你在這趟旅程只能看，不能修改。</T></Screen>;
  const apply = () => guard(async () => {
    // 同名積木的攻略、待辦、點名會帶到新行程;帶不過去的先講清楚
    const pool = b.items.filter((i) => rich(i)), used = new Set<string>();
    const plan = { days: draft!.plan.days.map((d) => ({ ...d, items: d.items.map((x) => { const o = pool.find((i) => !used.has(i.id) && i.title === x.title && i.kind === x.kind); if (!o) return x; used.add(o.id); const { want: _w, fixed: _f, ...keep } = o.data!; return { ...x, data: { ...x.data, ...keep }, lat: x.lat ?? o.lat, lng: x.lng ?? o.lng }; }) })) };
    const lost = pool.filter((i) => !used.has(i.id));
    if (b.items.length && !(await ask({ title: '取代現有行程？', body: tx`目前的 ${b.items.length} 塊積木會換成這份草稿${b.share ? '，旅伴看到的也會一起換掉' : ''}。${lost.length ? tx`其中 ${lost.slice(0, 4).map((i) => tx`「${i.title}」`).join(sep())}${lost.length > 4 ? tx` 等 ${lost.length} 塊` : ''}的攻略、待辦或點名會一起消失，想留的可以先「存成我的積木」。` : ''}訂單和花費不受影響。`, yes: '取代', bad: lost.length > 0 }))) return;
    if (await run(() => repo.savePlan(b.trip.id, plan), '行程已套用')) { forgetSteps(b.trip.id); logAct(b.trip.id, REPLAN); router.replace({ pathname: '/trip/canvas', params: { id: b.trip.id, fresh: 'plan' } }); }
  });
  // 用草稿模擬一次時間軸，把和訂單衝突的地方先指出來
  const sim = draft ? buildDays({ ...b, days: draft.plan.days.map((d) => ({ trip_id: b.trip.id, day_no: d.day_no, note: d.note })), items: draft.plan.days.flatMap((d) => d.items.map((x, i) => ({ ...x, id: `${d.day_no}-${i}`, trip_id: b.trip.id, day_no: d.day_no, sort_order: i, done: false }))) }) : [];
  const warn = sim.flatMap((d) => d.warnings.map((w) => tx`第 ${d.day_no} 天：${w}`));
  return (
    <Screen title="行程草稿" footer={draft && !busy ? <Btn title="套用這份行程" busy={saving} onPress={apply} /> : undefined}>
      {busy && <><Loading /><T style={{ textAlign: 'center' }}>正在依你的日期、訂單和喜好排行程…</T><M style={{ textAlign: 'center' }}>天數多時可能需要一兩分鐘，離開這頁就看不到這次的結果。</M></>}
      {err && !busy && <Empty title="這次沒有排成功" body={err}><Btn title="再試一次" onPress={() => go(more || preset)} /></Empty>}
      {draft && !busy && <>
        <M style={{ marginBottom: 12, fontSize: 15 }}>{tx`${draft.source === 'ai' ? '由 AI 產生。' : tx`目前未連上 AI，由內建規則${findCity(b.trip.destination) ? '與景點資料' : ''}產生。`}營業時間、票價與交通請以官方資訊為準。`}</M>
        {warn.length > 0 && <Card style={{ backgroundColor: c.warnSoft, borderColor: c.warn }}><B style={{ color: c.warn }}>{tx`有 ${warn.length} 個地方要留意`}</B>{warn.slice(0, 5).map((w) => <T key={w} style={{ fontSize: 15 }}>{w}</T>)}</Card>}
        {sim.map((d) => <View key={d.day_no} style={{ marginBottom: 20 }}><H2 style={{ marginBottom: 8 }}>{tx`第 ${d.day_no} 天${d.note ? ` · ${tr(d.note)}` : ''}`}</H2>{d.entries.length ? <DraftBlocks day={d} /> : <M>這天主要在路上，沒有排行程。</M>}</View>)}
        <Field label="想怎麼調整" value={more} onChangeText={setMore} multiline maxLength={500} placeholder={tr('例：第二天輕鬆一點，想多留時間逛街')} hint={draft.source === 'rules' ? '沒有連上 AI 時無法依文字調整；可以套用後手動修改。' : undefined} />
        <Btn kind="soft" title="照這樣重排" disabled={!more.trim() || draft.source === 'rules'} onPress={() => go(tx`目前草稿：${JSON.stringify(draft.plan.days.map((d) => ({ d: d.day_no, i: d.items.map((x) => `${x.start_time ?? ''} ${tr(x.title)}`) }))).slice(0, 5500)}\n調整：${more}`)} />
      </>}<Gap />
    </Screen>
  );
}
