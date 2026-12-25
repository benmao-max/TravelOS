// 積木的內容:小標籤、點開後的內容面板、我的積木、行程草稿。拖動與排列在 app/trip/canvas.tsx。
import { toHM, toMin } from '@core/dates.ts';
import { tripOn } from '@core/route.ts';
import { countryOf } from './locale.ts';
import { RideShot } from './components/RideShot';
import { rideOf } from '../data/ridePhotos.ts';
import { Text } from './Txt';
import { tr, tx, join } from './i18n.ts';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import Check from 'lucide-react-native/icons/check';
import Lock from 'lucide-react-native/icons/lock';
import { canEdit, type Bundle, type Item, type Template } from '@core/types.ts';
import { flight, range, type Block } from './canvas.ts';
import { fromTemplate, setDone } from './canvasOps';
import { Brick } from './Brick';
import { hasPos, meetText, MODE, neighbor } from './flow.ts';
import { BLOCK_INK, BOOKING, BOOKING_COLOR, iconOf, KIND } from './meta';
import { mapGo, mapItem } from './links';
import { repo } from './repo';
import { useStore } from './store';
import { itemsOf, type DayView } from './timeline.ts';
import { B, Btn, Chips, Empty, LinkBtn, M, Row, Sheet, space, T, useAsk, useC, useToast, type IconT } from './ui';

export function itemSub(i: Item): string | null {
  const d = i.data, min = !i.duration_min ? null : flight(i) ? flight(i) : d?.trek && i.start_time ? tx`${toHM(toMin(i.start_time) + i.duration_min)} 抵達` : tx`${i.duration_min} 分鐘`; // 跨時區的路程,鐘面差不等於飛行時間,寫抵達時刻
  if (i.kind === 'transport') return join([d?.mode ? MODE[d.mode].name : null, min, d?.line], ' · ') || null;
  if (i.kind === 'memo') return i.note;
  if (i.kind === 'split') return d?.groups?.map((g) => g.name).join(tr('／')) || min;
  return join([d?.address ?? i.area, i.kind === 'start' ? null : min], ' · ') || null;
}
/** 積木上的小標籤,放得下幾個就放幾個 */
export function badgesOf(i: Item): { icon?: IconT; text: string }[] {
  const d = i.data, out: { icon?: IconT; text: string }[] = [];
  if (i.done) out.push({ icon: Check, text: '完成' });
  if (d?.fixed && i.kind !== 'meet') out.push({ icon: Lock, text: '固定' });
  if (d?.people?.length) out.push({ text: tx`到齊 ${d.people.filter((x) => x.here).length}/${d.people.length}` });
  if (d?.todo?.length) out.push({ text: tx`待辦 ${d.todo.filter((x) => x.done).length}/${d.todo.length}` });
  if (d?.guide || d?.links?.length) out.push({ text: '有攻略' });
  return out;
}
export const Mini = ({ text, icon: I }: { text: string; icon?: IconT }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(20,32,25,0.14)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 }}>{I && <I size={12} color={BLOCK_INK} strokeWidth={2.6} />}<Text style={{ color: BLOCK_INK, fontSize: 13, lineHeight: 18, fontWeight: '600' }}>{text}</Text></View>;

/** 行程草稿:依順序往下疊,方便一次看完 */
export function DraftBlocks({ day }: { day: DayView }) {
  return <View style={{ marginBottom: 8 }}>{day.entries.map((e, k) => {
    const last = k === day.entries.length - 1, bk = e.kind === 'booking' ? BOOKING[e.booking.type] : null, i = e.kind === 'item' ? e.item : null;
    return <DraftBrick key={e.key} z={99 - k} last={last} start={i?.kind === 'start'} color={i ? KIND[i.kind].color : BOOKING_COLOR} icon={i ? iconOf(i) : bk!.icon} time={i?.kind === 'stay' && flight(i) ? null : e.time}
      title={e.kind === 'item' ? e.item.title : tx`${e.role === 'start' ? bk!.start : bk!.end}：${e.booking.title}`} sub={i ? join([itemSub(i), i.note], '\n') || null : '已訂'} />;
  })}</View>;
}
function DraftBrick({ color, icon: I, time, title, sub, z, last, start }: { color: string; icon: IconT; time: string | null; title: string; sub: string | null; z: number; last: boolean; start: boolean }) {
  const [s, set] = useState({ w: 0, h: 0 });
  return <View onLayout={(e) => set({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ zIndex: z, marginBottom: 2, minHeight: 58, flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 15, paddingBottom: 12 }}>
    <Brick w={s.w} h={s.h} color={color} notch={!start} tab={!last} />
    <Text style={{ width: 46, color: BLOCK_INK, fontSize: 15, fontWeight: '800', lineHeight: 24, fontVariant: ['tabular-nums'] }}>{time ?? ''}</Text>
    <View style={{ width: 24, paddingTop: 2, alignItems: 'center' }}><I size={19} color={BLOCK_INK} strokeWidth={2.3} /></View>
    <View style={{ flex: 1 }}><Text style={{ color: BLOCK_INK, fontSize: 16, fontWeight: '700', lineHeight: 24 }}>{title}</Text>{sub ? <Text style={{ color: BLOCK_INK, fontSize: 14, lineHeight: 20 }}>{sub}</Text> : null}</View>
  </View>;
}

/** 積木的內容:攻略、待辦、點名、分組。畫布和旅行模式共用 */
export function ItemBody({ b, i, bare }: { b: Bundle; i: Item; bare?: boolean }) {
  const c = useC(), toast = useToast(), { run } = useStore(), list = itemsOf(b, i.day_no);
  const can = canEdit(b), mark = (list: 'todo' | 'people', key: string, on: boolean) => run(() => repo.setMark(b.trip.id, i.id, list, key, on));
  const d = i.data ?? {}, k = list.findIndex((x) => x.id === i.id), from = neighbor(list, k - 1, -1), to = neighbor(list, k + 1, 1), city = tripOn(b.trip, i.day_no).destination;
  const place = (x: Item | null) => (x ? (hasPos(x) ? `${x.lat},${x.lng}` : ['start', 'free', 'split', 'stay'].includes(x.kind) && !x.data?.address ? '' : `${city} ${x.data?.address ?? x.title}`) : '');
  return <>
      {i.kind === 'transport' && <><M>{from?.title ?? '上一站'} → {to?.title ?? '下一站'}</M>{d.line ? <T>{d.line}</T> : null}
        {place(to) ? <LinkBtn small style={{ marginTop: 8 }} title={tx`查${d.mode ? MODE[d.mode].name : ''}路線`} url={mapGo(place(from), place(to), MODE[d.mode ?? 'metro'].google)} /> : <M>後面接一塊有地點的積木，就能查路線。</M>}</>}
      {i.note && i.kind !== 'memo' ? <T>{i.note}</T> : null}
      {d.guide ? <><B>攻略</B><T style={{ marginBottom: 6 }}>{d.guide}</T></> : null}
      {d.links?.map((u) => <LinkBtn key={u} small kind="text" title={u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)} url={u} />)}
      {d.todo?.map((t, x) => { const f = () => mark('todo', t.t, !t.done); return <Pressable key={x} role="checkbox" aria-checked={t.done} aria-label={tr(t.t)} disabled={!can} aria-disabled={!can} onPress={f} {...space(f)} style={{ flexDirection: 'row', gap: 8, minHeight: 44, alignItems: 'center' }}><View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: t.done ? c.ok : c.mu, alignItems: 'center', justifyContent: 'center', backgroundColor: t.done ? c.okSoft : 'transparent' }}>{t.done && <Check size={14} color={c.ok} />}</View><T style={{ flex: 1, color: t.done ? c.mu : c.ink }}>{t.t}</T></Pressable>; })}
      {i.kind === 'meet' && <>
        {d.people?.length ? can ? <><M style={{ marginBottom: 6 }}>到了就點名字</M><Chips raw label="點名" items={d.people.map((x, z) => [String(z), `${x.here ? '✓ ' : ''}${x.name}`] as const)} value={d.people.flatMap((x, z) => (x.here ? [String(z)] : []))} onChange={(z) => { const x = d.people![Number(z)]; if (x) mark('people', x.name, !x.here); }} /></> : <><M style={{ marginBottom: 6 }}>誰到了</M><Text raw style={{ color: c.ink, fontSize: 16, lineHeight: 26, marginBottom: 12 }}>{d.people.map((x) => `${x.here ? '✓' : '–'} ${x.name}`).join('\n')}</Text></> : null}
        <Btn small kind="soft" title="複製集合訊息" onPress={() => Clipboard.setStringAsync(meetText(b, i)).then(() => toast('已複製，可以貼到群組')).catch(() => toast('無法複製', 'bad'))} /></>}
      {i.kind === 'split' && <View style={{ flexDirection: 'row', gap: 8 }}>{d.groups?.map((g, x) => <View key={x} style={{ flex: 1, backgroundColor: c.soft, borderRadius: 14, padding: 10 }}><B>{g.name}</B>{g.steps.map((s, y) => <M key={y} style={{ color: c.ink }}>{s.time ? `${s.time} ` : ''}{s.title}</M>)}{!g.steps.length && <M>還沒安排</M>}</View>)}</View>}
      {!bare && ['start', 'place', 'meal', 'meet'].includes(i.kind) && (i.kind !== 'start' || d.address) ? <LinkBtn small kind="text" title="在 Google 地圖開啟" url={mapItem(i, city)} /> : null}
  </>;
}

/** 點開一塊積木:看內容、微調時間、進設定 */
export function BlockSheet({ b, i, at, onClose, onEdit, onNudge, onJoin, onRemove }: { b: Bundle; i: Item; at: Block | null; onClose: () => void; onEdit?: () => void; onNudge?: (min: number) => void; onJoin?: (() => void) | null; onRemove?: () => void }) { // 沒有 onEdit:只能看
  const { run } = useStore(), d = i.data ?? {}, land = countryOf(tripOn(b.trip, i.day_no));
  return <Sheet title={i.title} onClose={onClose}>
    <Row style={{ marginBottom: 12 }}><View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: KIND[i.kind].color }} /><M style={{ fontSize: 15 }}>{join([KIND[i.kind].name, at ? (flight(i) ? `${toHM(at.from)}  ${flight(i)}` : range(at.from, at.to)) : null, d.address ?? i.area], '  ')}</M></Row>
    {i.kind === 'transport' && d.mode && rideOf(d.mode, land) && <View style={{ marginBottom: 12 }}><RideShot mode={d.mode} country={land} height={150} /></View>}
    <ItemBody b={b} i={i} />
    {at && onNudge && <><B style={{ marginTop: 14, marginBottom: 8 }}>移動時間</B><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Btn small kind="soft" title="早 30 分" onPress={() => onNudge(-30)} /><Btn small kind="soft" title="早 5 分" onPress={() => onNudge(-5)} /><Btn small kind="soft" title="晚 5 分" onPress={() => onNudge(5)} /><Btn small kind="soft" title="晚 30 分" onPress={() => onNudge(30)} />
      {onJoin && <Btn small kind="soft" title="扣到上一塊" onPress={onJoin} />}</View></>}
    <View style={{ gap: 8, marginTop: 18 }}>
      {onEdit && <Btn title="修改設定" onPress={onEdit} />}
      {onEdit && !['start', 'memo'].includes(i.kind) && <Btn kind="soft" title={i.done ? '改為未完成' : '標記完成'} onPress={() => run(() => setDone(b.trip.id, i, !i.done))} />}
      <Btn kind="soft" title="存成我的積木" onPress={() => run(() => repo.saveTemplate(fromTemplate(i)), '已存到「我的積木」，其他旅程也能用')} />
      {onRemove && <Btn kind="bad" title="從畫布移除" onPress={onRemove} />}
    </View>
  </Sheet>;
}
export function MineSheet({ onClose, onPick, city }: { city: string; onClose: () => void; onPick: (t: Template) => void }) {
  const c = useC(), ask = useAsk(), toast = useToast(), [list, setList] = useState<Template[] | null>(null);
  const load = () => repo.templates().then(setList).catch((e) => { toast(e.message, 'bad'); setList([]); });
  useEffect(() => { load(); }, []);
  return <Sheet title="我的積木" onClose={onClose}>
    {list && !list.length && <Empty title="還沒有存過積木" body="點選任何一塊積木，按「存成我的積木」，連同攻略和待辦一起存起來，下一趟旅程就能直接用。" />}
    {list?.map((t) => { const I = KIND[t.kind].icon; return <Row key={t.id} style={{ marginBottom: 8 }}><Pressable role="button" aria-label={tx`加入 ${t.title}`} onPress={() => onPick(t)} style={{ flex: 1, flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: KIND[t.kind].color, borderRadius: 14, padding: 12, minHeight: 56 }}><I size={20} color={BLOCK_INK} /><View style={{ flex: 1 }}><Text style={{ color: BLOCK_INK, fontSize: 16, fontWeight: '700' }}>{t.title}</Text>{t.data?.address || t.area ? <Text style={{ color: BLOCK_INK, fontSize: 13 }}>{t.data?.address ?? t.area}</Text> : null}</View></Pressable><Btn small kind="bad" title="刪除" onPress={async () => { if (await ask({ title: tx`從我的積木刪除「${t.title}」？`, body: '已經放進行程的不受影響。', yes: '刪除', bad: true })) { try { await repo.deleteTemplate(t.id); } catch (e: any) { toast(e.message, 'bad'); } load(); } }} /></Row>; })}
  </Sheet>;
}
