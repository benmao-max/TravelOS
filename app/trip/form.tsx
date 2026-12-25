import { tr, tx, sep, canon, keep as same, townIn } from '@/lib/i18n.ts';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { addDays, dayDiff, todayStr, tripDays } from '@core/dates.ts';
import { isMulti, sameWay, stopsOf, titleOf } from '@core/route.ts';
import { cleanDraft, sortByTime } from '@core/validate.ts';
import { canEdit, isOwner, MAX_DAYS, MAX_STOPS, NEEDS, STYLES, type Base, type Mode, type Pace, type TripStop } from '@core/types.ts';
import { editMemo, relayTreks } from '@/lib/canvasOps';
import { baseOf, full, guessHome } from '@/lib/trek.ts';
import { FlyLines, NightsRow, RouteLine } from '@/lib/RouteBits';
import { askPermission } from '@/lib/notify';
import { PACE } from '@/lib/meta';
import { daysIn } from '@/lib/parse.ts';
import { dropPasses } from '@/lib/passes';
import { RETRIP } from '@/lib/acts.ts';
import { changed } from '@/lib/merge.ts';
import { logAct, repo, type NewTrip } from '@/lib/repo';
import { useBundle, useStore } from '@/lib/store';
import { itemsOf } from '@/lib/timeline';
import { useBusy, useDirty } from '@/lib/useDirty';
import { useTour } from '@/lib/demo/DemoBar';
import { useDemo } from '@/lib/demo/state.ts';
import { Btn, Card, Chips, DateField, Empty, Field, Label, M, Row, Screen, T, twd, useAsk, useC } from '@/lib/ui';

const num = (s: string) => { const t = s.normalize('NFKC').replace(/[,\s]/g, ''); return /^\d+$/.test(t) ? Number(t) : null; };
const flip = <X,>(a: X[], x: X) => (a.includes(x) ? a.filter((y) => y !== x) : [...a, x]);

export default function TripForm() {
  const p = useLocalSearchParams<Record<string, string>>(), { on } = useDemo(), tour = useTour(), router = useRouter();
  // 示範裡建立的旅程留不住:先結束示範再填,一句話整理好的內容會帶過去
  if (on && !p.id) return <Screen title="新增旅程"><Empty title="要排自己的旅程嗎？" body="示範旅途裡的變更不會保留。先結束示範，就能開始排你自己的。"><Btn title="結束示範，開始規劃" onPress={() => tour.leave(() => router.push({ pathname: '/trip/form', params: p }))} /></Empty></Screen>;
  return <Form />;
}
function Form() {
  const p = useLocalSearchParams<{ id?: string; draft?: string; by?: string; said?: string; /** 從地球加進這趟的一站 */ add?: string }>(), router = useRouter(), ask = useAsk(), { run, reload, profile } = useStore();
  const old = useBundle(p.id), [base] = useState(old?.trip), t = base ?? old?.trip, today = todayStr(); // base:打開表單時的內容,旅伴同時修改也不會混在一起
  const [draft] = useState(() => { try { return p.draft ? cleanDraft(JSON.parse(p.draft), today) : null; } catch { return null; } });
  // 從「探索」按「加入旅程」:多一站住兩晚,回程跟著延後;還沒存,看過再按儲存
  const [extra] = useState<Base | null>(() => { try { const x = p.add && t ? JSON.parse(p.add) : null; return x && typeof x.name === 'string' && Number.isFinite(x.lat) && Number.isFinite(x.lng) && stopsOf(t!).length < MAX_STOPS ? { name: x.name, lat: x.lat, lng: x.lng, country: x.country ?? null } : null; } catch { return null; } }), [long] = useState(() => (p.said && !draft?.return_date ? daysIn(p.said) : null));
  // 目的地可以有好幾站。was:原本的站,名字沒改就沿用它的位置
  const [was] = useState<TripStop[]>(() => (t ? stopsOf(t) : [])), nameOf = (x: Base) => townIn(x.name, x.country), [dests, setDests] = useState<string[]>(() => (t ? [...was.map(nameOf), ...(extra ? [nameOf(extra)] : [])] : draft?.stops?.length ? draft.stops.map((x) => tr(canon(x.name))) : [tr(canon(draft?.destination ?? ''))]));
  const [nights, setNights] = useState<number[]>(() => (t ? [...was.map((x) => x.nights || 2), ...(extra ? [2] : [])] : draft?.stops?.length ? draft.stops.map((x) => x.nights ?? 2) : [2])), home0 = t ? t.origin ?? null : draft?.origin ? baseOf(canon(draft.origin)) : profile.home ?? guessHome(), [org0] = useState(home0), [org, setOrg] = useState(org0 ? nameOf(org0) : ''), many = dests.length > 1, dest = dests[0];
  const [title, setTitle] = useState(tr(t?.title ?? ''));
  const [dep, setDep] = useState(t?.depart_date ?? draft?.depart_date ?? null), [ret, setRet] = useState(t?.return_date && extra ? addDays(t.return_date, 2) : t?.return_date ?? draft?.return_date ?? null);
  const [people, setPeople] = useState(String(t?.travelers ?? (draft ? draft.travelers ?? '' : 2))), [budget, setBudget] = useState(String(t?.budget ?? draft?.budget ?? ''));
  const [mode, setMode] = useState<Mode>(t?.mode ?? 'ai'), [pace, setPace] = useState<Pace>(t?.pace ?? 'normal');
  const [needs, setNeeds] = useState<string[]>(t?.needs ?? draft?.needs ?? []), [styles, setStyles] = useState<string[]>(t?.styles ?? draft?.styles ?? []);
  const [err, setErr] = useState<{ dests?: (string | undefined)[]; ret?: string; people?: string; budget?: string }>({});
  const [busy, guard] = useBusy(), c = useC();
  const dirty = useDirty([dests, nights, org, title, dep, ret, people, budget, mode, pace, needs, styles]) || !!draft || !!extra;
  useEffect(() => setErr({}), [dests, nights, dep, ret, people, budget]);
  if (p.id && !old) return <Screen title="編輯旅程"><T>找不到這趟旅程。</T></Screen>;
  if (old && !canEdit(old)) return <Screen title="編輯旅程"><T>你在這趟旅程只能看，不能修改。</T></Screen>;

  const all = dep && ret ? dayDiff(dep, ret) : null, rest = all === null ? null : all - nights.slice(0, -1).reduce((a, x) => a + x, 0); // rest:最後一站住到回程
  const setAt = <X,>(l: X[], i: number, v: X) => l.map((x, k) => (k === i ? v : x)), swap = <X,>(l: X[], i: number) => l.map((x, k) => (k === i ? l[i - 1] : k === i - 1 ? l[i] : x));
  const find = (name: string, l: (Base | null)[]): Base => { const x = l.find((y) => y && nameOf(y) === name.trim()); return x ? full(x) : baseOf(canon(name)); }; // 地名統一存中文名,換語言才對得上
  const n = num(people), money = budget.trim() ? num(budget) : null;
  const setDepart = (d: string | null) => {
    // 改出發日時保留原本天數，不用重選回程
    if (d && dep && ret) setRet(addDays(d, dayDiff(dep, ret))); else if (d && !ret && long) setRet(addDays(d, long - 1)); else if (!d) setRet(null);
    setDep(d);
  };
  const save = () => guard(async () => {
    const e: typeof err = {};
    const bad = dests.map((x, i) => (!x.trim() ? '請輸入目的地' : i && x.trim() === dests[i - 1].trim() ? '和上一站一樣' : undefined)); if (bad.some(Boolean)) e.dests = bad;
    if (dep && !ret) e.ret = '請選擇回程日期';
    if (dep && ret && dayDiff(dep, ret) >= MAX_DAYS) e.ret = tx`一趟旅程最多 ${MAX_DAYS} 天`;
    else if (many && rest !== null && rest < 1) e.ret = '天數不夠分給每一站，請減少晚數或把回程延後';
    if (!n || n > 50) e.people = '請輸入 1 到 50 的人數';
    if (budget.trim() && (money === null || money > 99999999)) e.budget = '請輸入數字，例如 60000';
    setErr(e); if (Object.keys(e).length) return;
    const spots = dests.map((x) => find(x, [...was, extra])), d = spots[0].name, name = same(title.trim(), t?.title), old0 = t ? titleOf(was.map((x) => x.name)) : '', origin = org.trim() ? find(org, [org0]) : null, known = was.find((x) => x.name === d) ?? null;
    const row: NewTrip = { title: name && !(t && name === t.title && [old0, `${t.destination}之旅`].includes(t.title)) ? name : titleOf(spots.map((x) => x.name)), destination: d, depart_date: dep, return_date: dep ? ret : null, travelers: n!, budget: money, mode, pace, needs, styles,
      ...(origin || t?.origin ? { origin } : {}), ...(many ? { stops: spots.map((x, i) => ({ ...x, nights: i === spots.length - 1 ? rest ?? nights[i] : nights[i] })) } : t?.stops ? { stops: null } : {}),
      ...(many ? { lat: spots[0].lat, lng: spots[0].lng, country: spots[0].country } : t && (t.destination !== d || isMulti(t)) ? { lat: known?.lat ?? null, lng: known?.lng ?? null, country: known?.country ?? null } : {}) }; // 換了目的地,地球上標的位置就不適用
    const learn = async () => { if (origin && !profile.home) await repo.saveProfile({ ...profile, home: origin }).catch(() => {}); }; // 第一次填的出發地就記成住的城市
    if (!t) {
      let id = '';
      if (await run(async () => { id = (await repo.createTrip(row)).id; if (mode === 'self') await relayTreks(id, true); await learn(); })) { // 自行安排:直接進排程畫布,畫面上只有一塊出發積木
        if (mode === 'self') router.replace({ pathname: '/trip/canvas', params: { id, fresh: '1' } }); else router.replace(`/trip/${id}`);
        if (dep) askPermission().then((g) => { if (g) reload(); }).catch(() => {}); }
      return;
    }
    const len = tripDays(row), over = len ? old!.items.filter((i) => i.day_no > len) : [];
    const keep = over.filter((i) => i.kind !== 'start' && !i.data?.leg); // 路程的積木會照新日期重排
    if (over.length && !(await ask({ title: tx`縮短成 ${len} 天？`, body: tx`第 ${len! + 1} 天之後的 ${keep.length} 個項目會移到最後一天，不會刪除${keep.length < over.length ? '，只有那幾天的「出發」會拿掉' : ''}。那天的時間可能重疊，之後可以在畫布上調整。`, yes: '確定縮短' }))) return;
    const left = dep && ret ? old!.bookings.filter((x) => x.start_local && !x.status.startsWith('cancel') && (x.start_local.slice(0, 10) < dep || x.start_local.slice(0, 10) > ret)) : [];
    if (left.length && (dep !== t.depart_date || ret !== t.return_date) && !(await ask({ title: '有訂單不在新日期內', body: tx`${left.slice(0, 3).map((x) => tx`「${x.title}」`).join(sep())}${left.length > 3 ? tx` 等 ${left.length} 筆` : ''}的日期在旅程之外。記得到原平台改期，再回來更新訂單。`, yes: '知道了，儲存' }))) return;
    const moves = !sameWay(t, { ...t, ...row }), places = JSON.stringify(was.map((x) => x.name)) !== JSON.stringify(spots.map((x) => x.name)) || (many && moves), replan = places && old!.items.some((i) => !i.data?.leg && i.kind !== 'start') && await ask({ title: many || was.length > 1 ? '去的地方或天數變了' : tx`目的地改成${d}了`, body: tx`現在的行程是照${was.map((x) => x.name).join('、')}排的。要重新排一份嗎？套用新行程之前，舊的會先保留。`, yes: '重新排', no: '先不用' });
    const moved = dep && t.depart_date && dep !== t.depart_date && old!.bookings.some((b) => b.start_local);
    if (await run(async () => {
      // 先移項目再改日期:萬一中途失敗,項目仍留在看得到的天數裡
      if (over.length) await repo.patchItems(t.id, sortByTime([...itemsOf(old!, len!), ...keep.sort((a, b) => a.day_no - b.day_no || a.sort_order - b.sort_order)]).map((i, k) => ({ id: i.id, patch: { day_no: len!, sort_order: k } })));
      for (const i of over) if (i.kind === 'start' || i.data?.leg) await repo.deleteItem(i.id);
      if (places && t.memo) await editMemo(t.id, (m) => ({ ...m, base: [], gone: [] })).catch(() => {}); // 換了城市,改過的積木不用再留;說過的要求還在
      const diff = changed(base, row); // 只存改過的欄位,不會蓋掉旅伴剛改的
      if (Object.keys(diff).length) { await repo.updateTrip(t.id, diff); logAct(t.id, RETRIP); }
      if (moves || dep !== t.depart_date || ret !== t.return_date) await relayTreks(t.id, moves || old!.items.some((i) => i.data?.leg));
      await learn();
    }, moved ? '已儲存。日期改了，請確認已訂的訂單是否也要改期' : '已儲存')) { if (replan) router.replace({ pathname: '/trip/plan', params: { id: t.id } }); else router.back(); }
  });
  return (
    <Screen dirty={dirty} title={t ? '編輯旅程' : draft ? '確認一下，對嗎？' : '新增旅程'} footer={<Btn title={t ? '儲存' : '建立旅程'} busy={busy} onPress={save} />}>
      {draft && <Card><T>{p.by === 'ai' ? 'AI 從你的描述整理出這些資訊。' : '系統從你的描述整理出這些資訊（目前未連上 AI）。'}{!draft.destination || !draft.depart_date || !draft.travelers ? '沒提到的部分請補上。' : '有錯可以直接改。'}</T>{p.said ? <M style={{ marginTop: 6 }}>{tx`你說的是：「${p.said}」`}</M> : null}</Card>}
      {extra && <Card style={{ borderColor: c.fill }}><T>{t?.return_date ? tx`加了${nameOf(extra)}，先排 2 晚，回程延後 2 天。可以調整，確認後按「儲存」。` : tx`加了${nameOf(extra)}，先排 2 晚。可以調整，確認後按「儲存」。`}</T></Card>}
      <Field label="從哪裡出發" value={org} onChangeText={setOrg} placeholder={tr('例：台北')} maxLength={40} hint={profile.home || (t && !org.trim()) ? '你住的城市。第一天從家裡出發，最後一天回到家。' : '你住的城市，會記住給之後的旅程用。第一天從家裡出發，最後一天回到家。'} />
      {dests.map((x, i) => <View key={i}><Field label={many ? tx`第 ${i + 1} 站` : '目的地'} value={x} onChangeText={(v) => setDests(setAt(dests, i, v))} error={err.dests?.[i]} placeholder={tr(i ? '例：首爾' : '例：東京')} maxLength={40} />
        {many && <NightsRow n={i === dests.length - 1 && rest !== null ? Math.max(0, rest) : nights[i]} auto={i === dests.length - 1 && rest !== null} at={i} onChange={(v) => setNights(setAt(nights, i, v))} onUp={i ? () => { setDests(swap(dests, i)); setNights(swap(nights, i)); } : null} onRemove={() => { setDests(dests.filter((_, k) => k !== i)); setNights(nights.filter((_, k) => k !== i)); }} />}</View>)}
      {dests.length < MAX_STOPS && <Btn small kind="soft" title="再加一站" style={{ marginBottom: 16, alignSelf: 'flex-start' }} onPress={() => { setDests([...dests, '']); setNights([...nights, 2]); }} />}
      {(many || org.trim()) && dests.some((x) => x.trim()) ? <RouteLine names={[org.trim(), ...dests.map((x) => x.trim()), org.trim()].filter(Boolean)} /> : null}
      <FlyLines stops={[org, ...dests, org].filter((x) => x.trim()).map((x) => find(x, [org0, ...was, extra]))} />
      <Row style={{ alignItems: 'flex-start', gap: 12, rowGap: 0, flexWrap: 'wrap' }}>
        <DateField label="出發" value={dep} onChange={setDepart} min={t?.depart_date && t.depart_date < today ? t.depart_date : today} />
        <DateField label="回程" value={ret} onChange={setRet} min={dep ?? today} max={dep ? addDays(dep, MAX_DAYS - 1) : undefined} focus={dep} error={err.ret} />
      </Row>
      <M style={{ marginTop: -8, marginBottom: 16 }}>{dep && ret ? tx`共 ${dayDiff(dep, ret) + 1} 天 ${dayDiff(dep, ret)} 夜` : long && !dep ? tx`你說了 ${long} 天。選好出發日，回程會自動帶出來。` : '還沒決定日期可以先留空。'}</M>
      <Field label="人數" value={people} onChangeText={setPeople} error={err.people} keyboardType="number-pad" inputMode="numeric" />
      <Field label="全團總預算（新台幣，選填）" value={budget} onChangeText={setBudget} error={err.budget} keyboardType="number-pad" inputMode="numeric" placeholder={tr('例：60000')} hint={money && n ? tx`每人約 ${twd(money / n)}` : undefined} />
      <Label>怎麼安排</Label>
      <Chips label="怎麼安排" items={[['ai', 'AI 輔助安排'], ['self', '自行安排']]} value={mode} onChange={setMode} />
      <M style={{ marginTop: -8, marginBottom: 16 }}>{mode === 'ai' ? '一次只告訴你一件該做的事，做完再往下。' : '建立後直接打開排程畫布，自己一塊一塊排。之後隨時能切換。'}</M>
      <Label>喜歡的風格</Label><Chips label="喜歡的風格" items={STYLES.map((x) => [x, x] as const)} value={styles} onChange={(x) => setStyles(flip(styles, x))} />
      <Label>旅伴與特殊需求</Label><Chips label="旅伴與特殊需求" items={NEEDS.map((x) => [x, x] as const)} value={needs} onChange={(x) => setNeeds(flip(needs, x))} />
      <Label>步調</Label><Chips label="步調" items={(Object.keys(PACE) as Pace[]).map((k) => [k, PACE[k]] as const)} value={pace} onChange={setPace} />
      {t && <Field label="旅程名稱" value={title} onChangeText={setTitle} maxLength={80} />}
      {t && old && isOwner(old) && <View><Btn kind="bad" title="刪除這趟旅程" onPress={async () => {
        if (await ask({ title: tx`刪除「${t.title}」？`, body: `${tr('行程、訂單、花費與對話都會一起刪除，無法復原。外部平台上的訂單不會被取消。')}${old.share ? tx`${old.share.others} 位旅伴也會看不到這趟旅程。` : ''}`, yes: '刪除', bad: true }) && await run(async () => { await repo.deleteTrip(t.id); await dropPasses((p) => p.trip_id === t.id).catch(() => {}); }, '已刪除')) router.dismissTo('/trips');
      }} /></View>}
    </Screen>
  );
}
