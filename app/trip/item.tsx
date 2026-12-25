// 單一積木的編輯畫面:依種類顯示不同欄位
import { keep, sep, source, tr, tx } from '@/lib/i18n.ts';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MapPin from 'lucide-react-native/icons/map-pin';
import { dateOfDay, shortDate, toHM, toMin } from '@core/dates.ts';
import { tripOn } from '@core/route.ts';
import { full } from '@/lib/trek.ts';
import { tripAt } from '@core/route.ts';
import { canEdit, type Item, type ItemData, type ItemKind, type Mode3 } from '@core/types.ts';
import { findCity, placesOf } from '@/data/places.ts';
import { blocksOf, dayItems, floorOf, isBlank, lenOf, nextSpot, startTime, wallsOf } from '@/lib/canvas.ts';
import { newId, removeBlock, saveBlock } from '@/lib/canvasOps';
import { autoTitle, hasPos, MODE, neighbor, parseSteps, roughMin, stepsText, suggestMode } from '@/lib/flow.ts';
import { mapGo } from '@/lib/links';
import { KIND, KINDS } from '@/lib/meta';
import { PinPicker } from '@/lib/PinPicker';
import { countryOf, whereIs } from '@/lib/locale.ts';
import { RidePick } from '@/lib/components/RidePick';
import { useBundle, useStore } from '@/lib/store';
import { dayOptions } from '@/lib/timeline';
import { useBusy, useDirty } from '@/lib/useDirty';
import { Btn, Card, Chips, Field, fixTime, Label, LinkBtn, M, Row, Screen, T, TimeField, useAsk } from '@/lib/ui';

const TITLE: Partial<Record<ItemKind, string>> = { start: '出發', meet: '集合', split: '分頭行動', free: '自由活動' };
const HOLD: Record<ItemKind, string> = { start: '例：從飯店出發', transport: '例：搭銀座線到澀谷', place: '例：淺草寺', meal: '例：壽司午餐', meet: '例：雷門前集合', split: '例：下午分頭逛', free: '例：回飯店休息', stay: '例：上野的飯店', memo: '例：記得買 Suica' };
const DUR: Partial<Record<ItemKind, string>> = { place: '60', meal: '60', transport: '30', meet: '10', split: '120', free: '60', stay: '30' };
const lines = (s: string, n: number, len: number) => s.split('\n').map((x) => x.trim().slice(0, len)).filter(Boolean).slice(0, n);

// base:打開設定頁時的內容。編輯到一半旅伴改了或移除了同一塊,畫面不會跳掉,存檔時再合併
export default function ItemForm() {
  const p = useLocalSearchParams<{ trip: string; id?: string; day?: string; kind?: string; time?: string }>(), b = useBundle(p.trip), live = b?.items.find((i) => i.id === p.id), [base] = useState(live), old = base ?? live, router = useRouter(), ask = useAsk(), { run } = useStore();
  const kind0: ItemKind = old?.kind ?? (KINDS.includes(p.kind as ItemKind) ? (p.kind as ItemKind) : 'place'), d0 = old?.data ?? {};
  const [kind, setKind] = useState<ItemKind>(kind0), [title, setTitle] = useState(tr(old?.title ?? TITLE[kind0] ?? '')), [day, setDay] = useState(String(old?.day_no ?? p.day ?? 1));
  const [time, setTime] = useState(old?.start_time ?? p.time ?? (kind0 === 'start' && b ? startTime(b, Number(p.day) || 1) : '')), [hold, setHold] = useState(!!d0.fixed), [dur, setDur] = useState(old ? String(old.duration_min ?? '') : DUR[kind0] ?? ''), [note, setNote] = useState(tr(old?.note ?? ''));
  const [pin, setPin] = useState({ lat: old?.lat ?? null, lng: old?.lng ?? null, address: tr(d0.address ?? '') }), [picking, setPicking] = useState(false), [cleared, setCleared] = useState(false), [fresh] = useState(newId), [durSet, setDurSet] = useState(!!old);
  const [guide, setGuide] = useState(tr(d0.guide ?? '')), [links, setLinks] = useState((d0.links ?? []).join('\n')), [todo, setTodo] = useState((d0.todo ?? []).map((x) => tr(x.t)).join('\n'));
  const lastMeet = b ? [...b.items].filter((i) => i.kind === 'meet' && i.data?.people?.length).at(-1) : null;
  const [people, setPeople] = useState((old ? d0.people : lastMeet?.data?.people)?.map((x) => x.name).join(sep()) ?? '');
  const [groups, setGroups] = useState((d0.groups ?? [{ name: 'A 組', steps: [] }, { name: 'B 組', steps: [] }]).map((g) => ({ name: tr(g.name), text: stepsText(g) })));
  const [mode, setMode] = useState<Mode3 | null>(d0.mode ?? null), [line, setLine] = useState(tr(d0.line ?? ''));
  const [err, setErr] = useState<{ title?: string; time?: string; dur?: string; links?: string }>({}), [busy, guard] = useBusy();
  const dirty = useDirty([title, day, kind, time, hold, dur, note, pin, guide, links, todo, people, groups, mode, line]);
  useEffect(() => setErr({}), [title, time, dur, links]);
  // 前後各是哪一塊:有填時間就看時間,沒填就是接在最後
  const d = Number(day) || 1, others = b ? dayItems(b, d).filter((i) => i.id !== old?.id && !(kind === 'start' && isBlank(i.id))) : [], tm0 = fixTime(time), walls = b ? wallsOf(b, d) : [], l0 = blocksOf(others, walls);
  const cut = tm0 ? l0.filter((x) => x.from < toMin(tm0) || (x.from === toMin(tm0) && x.item.kind === 'start')).length : l0.length, seq = l0.map((x) => x.item), prev = neighbor(seq, cut - 1, -1), next = neighbor(seq, cut, 1);
  const realMode = mode ?? suggestMode(prev, next), rough = kind === 'transport' ? roughMin(prev, next, realMode) : null;
  useEffect(() => { if (rough && !durSet) setDur(String(rough)); }, [rough, durSet]);
  if (!b || (p.id && !old)) return <Screen title="積木"><T>找不到這塊積木。</T></Screen>;

  if (!canEdit(b)) return <Screen title="積木"><T>你在這趟旅程只能看，不能修改。</T></Screen>;
  const total = Math.max(dayOptions(b), d), spot = d === 1 && kind === 'start' && b.trip.origin ? tripAt(b.trip, full(b.trip.origin)) : tripOn(b.trip, d), city = findCity(spot.destination); // 那天在哪個城市;第一天的出發在家裡
  const place = (x: Item | null) => (x ? (hasPos(x) ? `${x.lat},${x.lng}` : ['start', 'free', 'split', 'stay'].includes(x.kind) && !x.data?.address ? '' : `${spot.destination} ${x.data?.address ?? x.title}`) : '');
  const canPin = ['start', 'place', 'meal', 'meet', 'free', 'stay'].includes(kind), has = kind !== 'start' && kind !== 'memo';
  const pickKind = (k: ItemKind) => { setKind(k); if (!title.trim() || title === tr(TITLE[kind])) setTitle(tr(TITLE[k] ?? '')); if (dur === (DUR[kind] ?? '')) setDur(DUR[k] ?? ''); };

  const save = () => guard(async () => {
    const tm = kind === 'memo' ? '' : fixTime(time), mins = Number(dur.normalize('NFKC')), e: typeof err = {}, urls = lines(links, 10, 500);
    const named = kind === 'transport' && (!title.trim() || (!!d0.auto && keep(title.trim(), old?.title) === old?.title)), name = named ? autoTitle(realMode, next) : keep(keep(title.trim(), old?.title), TITLE[kind]);
    if (!name) e.title = '請輸入名稱';
    if (tm === null) e.time = '時間格式不對，例如 09:30';
    if (kind === 'meet' && !tm && tm !== null) e.time = '集合要約好時間';
    if (has && dur.trim() && !(Number.isInteger(mins) && mins > 0 && mins <= 1440)) e.dur = '請輸入 1 到 1440 的分鐘數';
    if (urls.some((u) => !/^https?:\/\/\S+$/.test(u))) e.links = '連結要以 https:// 開頭，一行一個';
    setErr(e); if (Object.keys(e).length) return;
    const known = city && placesOf(city.name).find((x) => x.name === name || tr(x.name) === name), data: ItemData = {};
    if (canPin && pin.address.trim()) data.address = keep(pin.address.trim(), d0.address);
    for (const k of ['leg', 'trek', 'sig', 'home', 'fly', 'land'] as const) if (d0[k] !== undefined && kind === old?.kind && d === old?.day_no && !(kind === 'stay' && (name !== old.title || pin.address.trim() !== (d0.address ?? '') || pin.lat !== old.lat))) (data as any)[k] = d0[k]; // 系統排的路程:改了內容還是同一段
    if (d0.book && kind === old?.kind) data.book = true;
    if (hold && tm && !['meet', 'start'].includes(kind)) data.fixed = true;
    if (kind === 'transport') { data.mode = realMode; if (named) data.auto = true; if (line.trim()) data.line = keep(line.trim(), d0.line); }
    if (kind === 'place' || kind === 'meal') {
      if (guide.trim()) data.guide = keep(guide.trim(), d0.guide); if (urls.length) data.links = urls;
      const td = lines(todo, 20, 80).map((x, k) => { const o = d0.todo?.[k]?.t; return o && tr(o) === x ? o : source(x, (d0.todo ?? []).map((y) => y.t)); }); if (td.length) data.todo = td.map((t) => ({ t, done: d0.todo?.find((x) => x.t === t)?.done ?? false }));
    }
    if (kind === 'meet') { const ps = [...new Set(people.split(/^[\u4e00-\u9fff]{1,4}(\s+[\u4e00-\u9fff]{1,4})+$/.test(people.trim()) ? /\s+/ : /[、,，\n]+/).map((x) => x.trim().slice(0, 20)).filter(Boolean))].slice(0, 30); if (ps.length) data.people = ps.map((n) => ({ name: n, here: old ? d0.people?.find((x) => x.name === n)?.here ?? false : false })); }
    if (kind === 'split') data.groups = groups.map((g, i) => { const was = d0.groups?.flatMap((q) => q.steps.map((s) => s.title)) ?? [], fresh0 = `${'ABC'[i]} 組`; return { name: source(g.name.trim().slice(0, 20), [...(d0.groups ?? []).map((q) => q.name), 'A 組', 'B 組', 'C 組']) || fresh0, steps: parseSteps(g.text).map((s) => ({ ...s, title: source(s.title, was) })) }; });
    const pos = pin.lat !== null ? pin : known && canPin && !cleared ? known : { lat: null, lng: null };
    const row: Item = { id: old?.id ?? fresh, trip_id: b.trip.id, day_no: d, sort_order: old?.sort_order ?? others.length, title: (known?.name ?? name).slice(0, 80), kind, area: known?.area ?? (old?.title === name ? old.area : null),
      start_time: tm || null, duration_min: has && dur.trim() ? mins : null, lat: canPin ? pos.lat : null, lng: canPin ? pos.lng : null, note: keep(note.trim(), old?.note) || null, done: old?.done ?? false, data: Object.keys(data).length ? data : null };
    if (await run(() => saveBlock(b.trip.id, row, tm ? toMin(tm) : kind === 'start' ? toMin(startTime(b, d)) : null, base), old || p.day ? undefined : tx`已放到第 ${d} 天的畫布`)) router.back();
  });
  const size = lenOf({ kind, duration_min: Number(dur) || null }), free = !time.trim() && kind !== 'memo' && kind !== 'start' && kind !== 'meet' ? nextSpot(l0, walls, size, floorOf(b, d, kind)) : null;
  // 填的時間會不會撞到不能移動的東西:先講,但照使用者填的放
  const t0 = tm0 && kind !== 'memo' ? toMin(tm0) : null, clash = t0 === null || t0 === toMin(old?.day_no === d && old.start_time ? old.start_time : '00:00') ? null : l0.find((x) => x.item.kind !== 'start' && x.from < t0 && t0 < x.to)?.item.title ?? walls.find((w) => w.solid && w.from < t0 + size && t0 < w.to)?.booking.title ?? null;
  return (
    <Screen dirty={dirty} title={tx`${KIND[kind].name}積木設定`} footer={<Btn title="設定完成" busy={busy} onPress={save} />}>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: KIND[kind].color, marginBottom: 14 }} />
      <Label>積木種類</Label><Chips scroll label="積木種類" items={KINDS.map((k) => [k, KIND[k].name] as const)} value={kind} onChange={pickKind} />
      {kind === 'start' && !old && others.some((i) => i.kind === 'start') && <Card><T>這天已經有出發積木了。這塊會當成「再次出發」，例如回飯店休息後再出門。</T></Card>}
      {kind === 'transport' && <>
        <Card><T>{prev?.title ?? '上一站'} → {next?.title ?? '下一站'}</T><M>{rough ? tx`粗估 ${rough} 分鐘（依直線距離推算）` : '前後兩塊都有標點時，會幫你粗估時間。'}</M></Card>
        <Label>乘坐工具</Label><RidePick country={countryOf(tripOn(b.trip, d))} value={realMode} onChange={(k) => { setMode(k); const r = roughMin(prev, next, k); if (r) setDur(String(r)); }} />
        {place(next) ? <LinkBtn title={tx`在 Google 地圖查${MODE[realMode].name}路線`} url={mapGo(place(prev), place(next), MODE[realMode].google)} style={{ marginBottom: 16 }} /> : null}
        <Field label="選好的路線（選填）" value={line} onChangeText={setLine} maxLength={200} multiline placeholder={tr('例：銀座線 淺草→澀谷，2 號出口')} />
      </>}
      {canPin && <View style={{ marginBottom: 16 }}><Label>{kind === 'meet' ? '集合地點' : kind === 'start' ? '出發地點' : '位置'}</Label>
        <Btn kind="soft" icon={MapPin} title={pin.address || (pin.lat !== null ? '已標點' : '輸入地址或在地圖上標點')} onPress={() => setPicking(true)} />
        {(pin.address || pin.lat !== null) ? <Row style={{ justifyContent: 'space-between' }}><M>{pin.lat !== null ? '已標在地圖上' : '只有文字，還沒標點'}</M><Btn small kind="text" title="清除位置" onPress={() => { setCleared(true); setPin({ lat: null, lng: null, address: '' }); }} /></Row> : null}</View>}
      <Field label={kind === 'transport' ? '名稱（留空會自動命名）' : '名稱'} value={title} onChangeText={setTitle} error={err.title} placeholder={tr(HOLD[kind])} maxLength={80} />
      {(old || !p.day) && <><Label>哪一天</Label><Chips scroll label="哪一天" items={Array.from({ length: total }, (_, i) => { const x = dateOfDay(b.trip.depart_date, i + 1); return [String(i + 1), tx`第 ${i + 1} 天${x ? ` ${shortDate(x)}` : ''}`] as const; })} value={day} onChange={setDay} /></>}
      {kind !== 'memo' && <Row style={{ alignItems: 'flex-start', gap: 12, rowGap: 0, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 140 }}><TimeField label={kind === 'start' ? '出發時間' : kind === 'meet' ? '集合時間' : '開始時間（選填）'} value={time} onChange={setTime} error={err.time} hint={clash ? tx`和「${clash}」時間重疊，會並排顯示` : free === null ? undefined : free > 1435 ? '這天已經排滿，請指定時間或換一天' : tx`留空會先放在 ${toHM(free)}，之後拖動就能改`} /></View>
        {has && <View style={{ flex: 1, minWidth: 140 }}><Field label={kind === 'transport' ? '移動（分鐘）' : '停留（分鐘）'} value={dur} onChangeText={(v) => { setDurSet(true); setDur(v); }} error={err.dur} keyboardType="number-pad" inputMode="numeric" /></View>}</Row>}
      {!['start', 'meet', 'memo'].includes(kind) && !!time.trim() && <><Chips label="固定時間" items={[['y', '固定這個時間']] as const} value={hold ? ['y'] : []} onChange={() => setHold(!hold)} /><M style={{ marginTop: -8, marginBottom: 16 }}>固定後，移動別的積木或航班延誤時，這塊都不會被往後推。</M></>}
      {(kind === 'place' || kind === 'meal') && <>
        <Field label="攻略（選填）" value={guide} onChangeText={setGuide} multiline maxLength={4000} style={{ minHeight: 130 }} placeholder={tr(kind === 'meal' ? '必點、排隊技巧、訂位方式…' : '怎麼逛、必拍角度、避開人潮的時間…')} />
        <Field label="參考連結（選填，一行一個）" value={links} onChangeText={setLinks} error={err.links} multiline autoCapitalize="none" autoCorrect={false} placeholder="https://" />
        <Field label="待辦（選填，一行一個）" value={todo} onChangeText={setTodo} multiline placeholder={tr('買御守\n拍五重塔')} /></>}
      {kind === 'meet' && <Field label="有誰要來（用頓號隔開）" value={people} onChangeText={setPeople} multiline maxLength={600} placeholder={tr('小美、阿哲、爸爸')} hint="到現場可以逐一點名，也會在集合前 30 分鐘提醒你。" />}
      {kind === 'split' && <>{groups.map((g, i) => <Card key={i}><Field label={tx`第 ${i + 1} 組名稱`} value={g.name} maxLength={20} onChangeText={(v) => setGroups(groups.map((x, y) => (y === i ? { ...x, name: v } : x)))} /><Field label="行程（一行一件，可在前面寫時間）" value={g.text} multiline maxLength={800} onChangeText={(v) => setGroups(groups.map((x, y) => (y === i ? { ...x, text: v } : x)))} placeholder={tr('14:00 逛街\n15:30 喝咖啡')} />{groups.length > 2 && <Btn small kind="bad" title="移除這組" onPress={() => setGroups(groups.filter((_, y) => y !== i))} />}</Card>)}
        {groups.length < 3 && <Btn small kind="soft" title="再加一組" onPress={() => setGroups([...groups, { name: tx`${'ABC'[groups.length]} 組`, text: '' }])} />}<M style={{ marginVertical: 10 }}>後面接一塊「集合」積木，大家就知道何時何地會合。</M></>}
      <Field label={kind === 'memo' ? '內容（選填）' : '備註（選填）'} value={note} onChangeText={setNote} multiline maxLength={500} />
      {old && <Btn kind="bad" title="移除這塊積木" onPress={async () => { if (await ask({ title: tx`移除「${old.title}」？`, body: '回到畫布後可以按「收回」放回來。', yes: '移除', bad: true }) && await run(() => removeBlock(b.trip.id, old), '已移除')) router.back(); }} />}
      {picking && <PinPicker city={spot.destination} home={whereIs(spot)} value={pin} near={prev ?? next} extra={b.items.filter(hasPos).map((i) => ({ name: i.title, lat: i.lat!, lng: i.lng! }))} onClose={() => setPicking(false)} onPick={(x) => { setCleared(false); setPin({ lat: x.lat, lng: x.lng, address: x.address }); if (!title.trim() && x.name) setTitle(x.name); setPicking(false); }} />}
    </Screen>
  );
}
