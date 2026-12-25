// 行程排好後的清單:要訂的、沿途簽證、出發物品
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Check from 'lucide-react-native/icons/check';
import Bed from 'lucide-react-native/icons/bed-double';
import Food from 'lucide-react-native/icons/utensils';
import Plane from 'lucide-react-native/icons/plane';
import Ship from 'lucide-react-native/icons/ship';
import Ticket from 'lucide-react-native/icons/ticket';
import Train from 'lucide-react-native/icons/train-front';
import { canEdit, canOrder } from '@core/types.ts';
import { Hero } from '@/lib/components/Hero';
import { PrepLine } from '@/lib/TripBits';
import { nameOf } from '@/lib/globe.ts';
import { KIND_NAME, openCount, todosOf, type Kind, type Todo } from '@/lib/checklist.ts';
import { useAiConsent } from '@/lib/consent';
import { landName, lang, tr, tx } from '@/lib/i18n.ts';
import { entryRules } from '@/lib/live/api';
import { Sources } from '@/lib/live/bits';
import { DONE, packCount, packList } from '@/lib/packing.ts';
import { repo } from '@/lib/repo';
import { useBundle, useStore } from '@/lib/store';
import { B, Bar, Btn, Card, Empty, Gap, H2, LinkBtn, M, Row, Screen, T, Tag, useC, useToast, type IconT } from '@/lib/ui';
import { useBusy } from '@/lib/useDirty';
import { ENTRY, visasOf, type Visa } from '@/lib/visa.ts';

const ICON: Record<Kind, IconT> = { flight: Plane, hotel: Bed, train: Train, ferry: Ship, ticket: Ticket, restaurant: Food };
const SLIM = { paddingLeft: 13, paddingRight: 13 };
function Box({ on, label, sub, onPress, disabled }: { on: boolean; label: string; sub?: string; onPress: () => void; disabled?: boolean }) {
  const c = useC(); return <Pressable role="checkbox" aria-checked={on} aria-label={label} disabled={disabled} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 }}><View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 0 : 1.8, borderColor: c.mu, backgroundColor: on ? c.fill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Check size={15} color={c.onFill} strokeWidth={3} />}</View><View style={{ flex: 1 }}><T style={on ? { color: c.mu, textDecorationLine: 'line-through' } : undefined}>{label}</T>{sub ? <M>{sub}</M> : null}</View></Pressable>;
}
export default function Checklist() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>(), b = useBundle(id), router = useRouter(), c = useC(), { run } = useStore(), [open, setOpen] = useState<string | null>(null);
  if (!b) return <Screen title="出發前清單"><Empty title="找不到這趟旅程" body="可能已經刪除了。"><Btn title="回到我的旅程" onPress={() => router.replace('/trips')} /></Empty></Screen>;
  const orders = b.share?.orders !== false, l = orders ? todosOf(b) : [], left = openCount(l), visas = visasOf(b), unsure = visas.filter((x) => !x.done).length, packs = packList(b), { done, all } = packCount(packs), papers = packs[0]?.items ?? [], set = (k: string, v: boolean) => run(() => repo.setTask(b.trip.id, k, v)), can = canOrder(b), edit = canEdit(b);
  const line = { borderTopWidth: 1, borderColor: c.line } as const, sum = [orders && (left ? tx`${left} 項還沒訂` : l.length ? '都訂好了' : null), visas.length ? unsure ? tx`${unsure} 個國家的簽證要確認` : '簽證都確認過了' : null, all > done ? tx`行李還有 ${all - done} 樣` : '行李收好了'].filter(Boolean).join(' · ');
  const record = (x: Todo) => router.push({ pathname: '/booking/form', params: { trip: b.trip.id, ...(x.booking ? { id: x.booking } : { type: x.form.type, ...(x.form.title ? { title: x.form.title } : {}), ...(x.form.sd ? { sd: x.form.sd } : {}), ...(x.form.sh ? { sh: x.form.sh } : {}), ...(x.form.ed ? { ed: x.form.ed } : {}) }) } });
  return <Screen title="出發前清單" footer={fresh ? <Btn title="打開排程畫布" onPress={() => router.replace({ pathname: '/trip/canvas', params: { id: b.trip.id, fresh: 'plan' } })} /> : undefined}>
    <Hero b={b} /><View style={{ paddingHorizontal: 4, marginBottom: 14 }}><H2>{fresh ? '行程排好了，接著準備這些' : '接下來準備這些'}</H2><M style={{ fontSize: 15 }}>{sum}</M></View>
    <PrepLine b={b} />
    {orders ? l.length > 0 && <Card><H2 style={{ marginBottom: 6 }}>要訂的</H2>{(Object.keys(KIND_NAME) as Kind[]).filter((k) => l.some((x) => x.kind === k)).map((k) => { const I = ICON[k], part = l.filter((x) => x.kind === k); return <View key={k} style={{ marginBottom: 6 }}>
      <Row style={{ paddingTop: 10, gap: 8 }}><I size={18} color={c.ink} strokeWidth={2.2} /><B style={{ flex: 1 }}>{KIND_NAME[k]}</B><M>{tx`已訂 ${part.filter((x) => x.state === 'booked').length} / ${part.filter((x) => x.state !== 'skip').length}`}</M></Row>
      {part.map((x) => <View key={x.key} style={[line, { marginTop: 8, paddingTop: 10 }]}>
        <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}><B style={x.state === 'skip' ? { color: c.mu, textDecorationLine: 'line-through' } : undefined}>{x.title}</B>{x.sub ? <M style={{ fontSize: 15 }}>{x.sub}</M> : null}</View><Tag tone={x.state === 'booked' ? 'ok' : x.hot && x.state === 'open' ? 'warn' : 'soft'} text={x.state === 'booked' ? '已訂' : x.state === 'skip' ? '不用訂' : x.hot ? '建議先訂' : '還沒訂'} /></Row>
        {x.state === 'booked' ? can && x.booking && <Btn small kind="text" title="看訂單" style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} onPress={() => record(x)} />
          : <Row style={{ flexWrap: 'wrap', marginTop: 8 }}>{x.state === 'open' && x.link && <LinkBtn small kind="soft" title={(x.link.url.includes('google.com/maps') ? tx`到 ${x.link.name} 查` : tx`到 ${x.link.name} 訂`).replace(/([\u4e00-\u9fff]) (?=[\u4e00-\u9fff])/g, '$1')} url={x.link.url} style={SLIM} />}{x.state === 'open' && can && <Btn small kind="soft" title="記錄訂單" style={SLIM} onPress={() => record(x)} />}{edit && x.skip && <Btn small kind="text" title={x.state === 'skip' ? '還是要訂' : '不用訂'} style={x.state === 'skip' ? { paddingLeft: 0, paddingRight: 0 } : { paddingLeft: 6, paddingRight: 6 }} onPress={() => set(x.skip!, x.state !== 'skip')} />}</Row>}
      </View>)}</View>; })}</Card>
      : <Card><H2>要訂的</H2><T>旅程主人沒有分享訂單，所以這裡看不到訂了哪些。</T></Card>}
    {visas.length > 0 && <Card><H2>沿途簽證與入境</H2><M style={{ marginBottom: 6 }}>要不要簽證看護照決定。這裡只列常見的規定，訂票前請到官方網站確認。</M>
      {visas.map((x) => <View key={x.key} style={[line, { paddingTop: 4, paddingBottom: 8 }]}><Row style={{ alignItems: 'center' }}><View style={{ flex: 1 }}><Box on={x.done} label={landName(x.a, nameOf(x.a))} onPress={() => set(x.key, !x.done)} /></View><Tag text={x.pass ? '只轉機' : '入境'} /></Row><T style={{ fontSize: 15 }}>{x.tip}</T>
        {x.form && <LinkBtn small kind="text" title={tx`填 ${x.form[0]}`} url={x.form[1]} style={{ alignSelf: 'flex-start', paddingLeft: 0 }} />}
        <Ask v={x} date={b.trip.depart_date} on={open === x.key} onOpen={() => setOpen(x.key)} /></View>)}
      <LinkBtn small title={ENTRY[lang()][0]} url={ENTRY[lang()][1]} style={{ marginTop: 6 }} /></Card>}
    <Card><Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}><H2>出發物品</H2><M>{`${done} / ${all}`}</M></Row><View style={{ marginVertical: 10 }}><Bar pct={all ? (done / all) * 100 : 0} /></View>
      {papers.map((x) => <View key={x.key} style={line}><Box on={x.done} label={tr(x.name)} onPress={() => set(DONE + x.key, !x.done)} /></View>)}
      <Btn small kind="soft" title={tx`看完整行李清單（還有 ${Math.max(0, all - done)} 樣）`} style={{ marginTop: 8 }} onPress={() => router.push({ pathname: '/trip/packing', params: { id: b.trip.id } })} /></Card><Gap />
  </Screen>;
}
/** 上網查這個國家目前的規定 */
function Ask({ v, date, on, onOpen }: { v: Visa; date: string | null; on: boolean; onOpen: () => void }) {
  const toast = useToast(), ok = useAiConsent(), [asking, ask] = useBusy(), [r, setR] = useState<Awaited<ReturnType<typeof entryRules>> | null>(null), name = nameOf(v.a);
  return <><Btn small kind="soft" busy={asking} title={r ? '再查一次入境規定' : v.pass ? tx`請 AI 上網查在${landName(v.a, name)}轉機的規定` : tx`請 AI 上網查${landName(v.a, name)}入境規定`} style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => ask(async () => { try { if (!(await ok())) return toast('要同意使用 AI 才能上網查，也可以直接看外交部網站', 'bad'); setR(await entryRules(name, date, v.pass)); onOpen(); } catch (e: any) { toast(e.message, 'bad'); } })} />
    {r && on && <View style={{ marginTop: 10 }}><T>{r.text}</T><Sources list={r.sources} /></View>}</>;
}
