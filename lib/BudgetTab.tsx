import { keep, tr, tx } from './i18n.ts';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { shortDate, todayStr } from '@core/dates.ts';
import { canEdit, type Bundle, type Expense } from '@core/types.ts';
import { act } from './acts.ts';
import Plus from 'lucide-react-native/icons/plus';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CAT_OF, CATS } from './meta';
import { changed } from './merge.ts';
import { logAct, repo } from './repo';
import { useStore } from './store';
import { useBusy } from './useDirty';
import { B, Bar, Btn, Card, Chips, DateField, Empty, Field, Gap, H1, H2, Label, M, Row, Sheet, T, twd, useAsk, useC } from './ui';

const RATE = 'travelos.rate.';
export function totals(b: Bundle) {
  const by = new Map<string, number>(CATS.map((c) => [c, 0]));
  const add = (k: string, n: number) => by.set(k, (by.get(k) ?? 0) + Number(n));
  for (const x of b.bookings) if (x.price && x.status !== 'cancelled') add(CAT_OF[x.type], x.price);
  for (const e of b.expenses) add(e.category, e.amount);
  return { by: [...by].filter(([, n]) => n > 0).sort((p, q) => q[1] - p[1]), sum: [...by.values()].reduce((a, n) => a + n, 0) };
}
export function BudgetTab({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), { sum, by } = totals(b), t = b.trip, [edit, setEdit] = useState<Expense | 'new' | null>(null);
  const over = t.budget !== null && sum > t.budget, can = canEdit(b);
  return <>
    <Card>
      <M>目前花費（含已記錄的訂單）</M><H1 style={{ fontSize: 32, lineHeight: 42 }}>{twd(sum)}</H1>
      {t.budget !== null ? <><Bar height={12} pct={t.budget ? (sum / t.budget) * 100 : 100} color={over ? c.bad : c.fill} /><T style={{ marginTop: 8, color: over ? c.bad : c.ink }}>{over ? tx`超出預算 ${twd(sum - t.budget)}` : tx`還剩 ${twd(t.budget - sum)}`} <M>{tx`/ 預算 ${twd(t.budget)}`}</M></T></> : can && <Btn small kind="soft" title="設定預算" onPress={() => router.push({ pathname: '/trip/form', params: { id: t.id } })} />}
      {t.travelers > 1 && <M style={{ marginTop: 4 }}>{tx`平均每人 ${twd(sum / t.travelers)}`}</M>}
    </Card>
    {by.length > 0 && <Card><H2 style={{ marginBottom: 8 }}>花在哪裡</H2>{by.map(([k, n]) => <View key={k} style={{ marginBottom: 12 }}><Row style={{ justifyContent: 'space-between', marginBottom: 4 }}><T>{k}</T><B>{twd(n)}</B></Row><Bar pct={(n / sum) * 100} /></View>)}</Card>}
    {can && <><Btn icon={Plus} title="記一筆花費" onPress={() => setEdit('new')} /><Gap /></>}
    {!b.expenses.length && !by.length && <Empty title="還沒有花費" body="記錄訂單時填的金額會自動算進來；現場花費在這裡記。" />}
    {[...b.expenses].sort((p, q) => q.spent_on.localeCompare(p.spent_on)).map((e) => <Card key={e.id} label={tx`編輯花費 ${e.note ?? e.category}`} onPress={can ? () => setEdit(e) : undefined}><Row><View style={{ flex: 1 }}><B>{e.note || e.category}</B><M>{shortDate(e.spent_on)} · {e.category}</M></View><B>{twd(e.amount)}</B></Row></Card>)}
    {edit && <ExpenseSheet b={b} old={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
  </>;
}
function ExpenseSheet({ b, old, onClose }: { b: Bundle; old: Expense | null; onClose: () => void }) {
  const { run } = useStore(), ask = useAsk(), [busy, guard] = useBusy();
  const [amt, setAmt] = useState(String(old?.amount ?? '')), [cat, setCat] = useState(old?.category ?? '餐飲'), [note, setNote] = useState(tr(old?.note ?? '')), [day, setDay] = useState<string | null>(old?.spent_on ?? todayStr()), [err, setErr] = useState<string | null>(null);
  // 外幣:以使用者自己填的匯率換算,不假裝有即時匯率
  const [cur, setCur] = useState<'twd' | 'fx'>('twd'), [rate, setRate] = useState('');
  useEffect(() => { AsyncStorage.getItem(RATE + b.trip.id).then((v) => { if (v) setRate(v); }).catch(() => {}); }, [b.trip.id]);
  useEffect(() => setErr(null), [amt, rate, cur]);
  const toNum = (s: string) => Number(s.normalize('NFKC').replace(/[,\s]/g, '') || NaN), conv = toNum(amt) * toNum(rate);
  const save = () => guard(async () => {
    const raw = toNum(amt), n = cur === 'fx' ? conv : raw;
    if (cur === 'fx' && !(toNum(rate) > 0)) return setErr('請填匯率，例如日圓約 0.2 多');
    if (!amt.trim() || !Number.isFinite(n) || n <= 0 || n > 99999999) return setErr('請輸入大於 0 的數字');
    const row = { trip_id: b.trip.id, amount: Math.round(n * 100) / 100, category: cat, note: [keep(note.trim(), old?.note), cur === 'fx' ? `外幣 ${raw.toLocaleString('en-US')} × ${toNum(rate)}` : ''].filter(Boolean).join('｜') || null, spent_on: day ?? todayStr() };
    if (cur === 'fx') AsyncStorage.setItem(RATE + b.trip.id, rate).catch(() => {});
    if (await run(async () => { if (!old || !(await repo.patchExpense(b.trip.id, old.id, changed(old, row)))) await repo.saveExpense(old ? { ...row, id: old.id } : row); if (!old) logAct(b.trip.id, act.spend(row.note?.split('｜')[0] || row.category), true); }, '已記錄')) onClose();
  });
  return <Sheet title={old ? '編輯花費' : '記一筆花費'} onClose={onClose}>
    <Chips label="幣別" items={[['twd', '新台幣'], ['fx', '外幣換算']] as const} value={cur} onChange={setCur} />
    <Field label={cur === 'fx' ? '外幣金額' : '金額（新台幣）'} value={amt} onChangeText={setAmt} error={err} keyboardType="decimal-pad" inputMode="decimal" placeholder={tr('例：850')} />
    {cur === 'fx' && <Field label="匯率（1 單位外幣 = 多少台幣）" value={rate} onChangeText={setRate} keyboardType="decimal-pad" inputMode="decimal" placeholder={tr('例：0.21')} hint={conv > 0 ? tx`約 ${twd(conv)}。匯率會記住，下次不用再填` : '可以參考換匯或刷卡當天的匯率'} />}
    <Label>類別</Label><Chips label="類別" items={CATS.map((x) => [x, x] as const)} value={cat} onChange={setCat} />
    <Field label="說明（選填）" value={note} onChangeText={setNote} maxLength={100} placeholder={tr('例：淺草午餐')} />
    <DateField label="日期" value={day} onChange={setDay} />
    <Btn title="儲存" busy={busy} onPress={save} />
    {old && <Btn kind="bad" title="刪除" onPress={async () => { if (await ask({ title: '刪除這筆花費？', yes: '刪除', bad: true }) && await run(() => repo.deleteExpense(old.id), '已刪除')) onClose(); }} />}
  </Sheet>;
}
