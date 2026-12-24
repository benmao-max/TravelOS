// 「AI 記得的調整」:說過的要求、親手改過的積木。每一項都看得到,也能拿掉。
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Brain from 'lucide-react-native/icons/bookmark';
import X from 'lucide-react-native/icons/x';
import { tripDays } from '@core/dates.ts';
import { cleanAsks, forgetHand, handCount, handsOf, memoOf, type Gone } from '@core/memory.ts';
import { canEdit, type Bundle, type Item } from '@core/types.ts';
import { editMemo } from './canvasOps';
import { tr, tx } from './i18n.ts';
import { repo } from './repo';
import { useStore } from './store';
import { Text } from './Txt';
import { B, Btn, Card, H2, IconBtn, M, Row, T, useC } from './ui';

export const daysOf = (b: Bundle) => tripDays(b.trip) ?? Math.max(3, ...b.items.map((i) => i.day_no));
export function useMemory(b: Bundle) {
  const { profile } = useStore(), asks = memoOf(b.trip).asks, hands = handsOf(b, daysOf(b)), always = profile.asks ?? [], habits = always.filter((t) => !asks.some((a) => a.text === t));
  return { asks, hands, always, habits, count: asks.length + habits.length + handCount(hands) };
}
/** onForget:有東西被拿掉或加進習慣,草稿可能要重排 */
export function MemoryCard({ b, onForget }: { b: Bundle; onForget?: () => void }) {
  const c = useC(), { run, profile } = useStore(), { asks, hands, always, habits, count } = useMemory(b), [busy, setBusy] = useState(false);
  if (!count) return null;
  const act = async (f: () => Promise<unknown>) => { if (busy) return; setBusy(true); try { if (await run(f)) onForget?.(); } finally { setBusy(false); } };
  const habit = (t: string, on: boolean) => repo.saveProfile({ ...profile, asks: cleanAsks(on ? [...always, t] : always.filter((x) => x !== t)) });
  const forget = (x: Item | Gone) => act(() => editMemo(b.trip.id, (m, now) => forgetHand(m, now.items, x)));
  const line = { borderTopWidth: 1, borderColor: c.line, paddingVertical: 8, marginTop: 8 } as const;
  const chips = (title: string, l: { key: string; text: string; name: string; x: Item | Gone; stuck?: boolean }[]) => l.length > 0 && <View style={line}><B style={{ fontSize: 15 }}>{title}</B><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
    {l.map((y) => <Pressable key={y.key} role="button" aria-label={y.stuck ? y.text : tx`不再記得「${y.name}」`} disabled={busy || y.stuck} onPress={() => forget(y.x)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, maxWidth: '100%', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 22, backgroundColor: c.soft }}><Text style={{ color: c.ink, fontSize: 15, flexShrink: 1 }}>{y.text}</Text>{!y.stuck && <X size={16} color={c.mu} />}</Pressable>)}
  </View></View>;
  const spot = (i: Item) => ({ key: i.id, name: tr(i.title), text: tx`第 ${i.day_no} 天 ${i.data?.want ?? i.start_time ?? ''} ${tr(i.title)}`.replace(/\s+/g, ' '), x: i, stuck: !!i.data?.fixed });
  return (
    <Card>
      <Row><Brain size={20} color={c.ink} /><H2 style={{ flex: 1 }}>AI 記得的調整</H2></Row>
      <M style={{ marginTop: 4 }}>{b.share ? '之後重排都會照做，不用再說一次。旅伴重排時也會照這些做。' : '之後重排都會照做，不用再說一次。'}</M>
      {asks.map((a) => { const on = always.includes(a.text); return <View key={a.id} style={line}><Row style={{ alignItems: 'flex-start' }}><T style={{ flex: 1, paddingTop: 9 }}>{a.text}</T><IconBtn icon={X} label={tx`不再記得「${a.text}」`} disabled={busy} onPress={() => act(async () => { await editMemo(b.trip.id, (m) => ({ ...m, asks: m.asks.filter((x) => x.text !== a.text) })); if (on) await habit(a.text, false); })} /></Row>
        <Pressable role="switch" aria-checked={on} aria-label={tx`每趟旅程都照做：${a.text}`} disabled={busy} onPress={() => act(() => habit(a.text, !on))} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: on ? c.fill : c.line, backgroundColor: on ? c.fill : undefined }}><Text style={{ color: on ? c.onFill : c.mu, fontSize: 14, fontWeight: '700' }}>每趟旅程都這樣</Text></Pressable></View>; })}
      {habits.length > 0 && <View style={line}><B style={{ fontSize: 15 }}>你的習慣，每趟旅程都照做</B>{habits.map((t) => <T key={t} style={{ marginTop: 4 }}>{t}</T>)}<M style={{ marginTop: 4 }}>可以在「我的」修改。</M></View>}
      {chips('你移除的，不會再排進來', hands.gone.map((g) => ({ key: `${g.d}${g.n}`, name: tr(g.n), text: g.k === 'place' ? tr(g.n) : tx`第 ${g.d} 天 ${tr(g.n)}`, x: g })))}
      {chips('你加的，會留著', hands.added.map(spot))}
      {chips('你改過時間的，照你的時間', hands.moved.map(spot))}
    </Card>
  );
}
/** 行程分頁與草稿上的入口:有記得的東西才出現 */
export function MemoryPeek({ b, onForget }: { b: Bundle; onForget?: () => void }) {
  const [open, setOpen] = useState(false), { count } = useMemory(b); if (!count || !canEdit(b)) return null;
  return <><Btn small kind="text" icon={Brain} title={open ? '收起' : tx`AI 記得 ${count} 個調整`} style={{ marginTop: -8, marginBottom: 8 }} onPress={() => setOpen(!open)} />{open && <MemoryCard b={b} onForget={onForget} />}</>;
}
