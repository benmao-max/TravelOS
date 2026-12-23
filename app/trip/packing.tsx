// 行李清單:先列好,打勾、隱藏、自己加
import { tr, tx } from '@/lib/i18n.ts';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Check from 'lucide-react-native/icons/check';
import X from 'lucide-react-native/icons/x';
import { DONE, HIDE, MAX, OWN, packCount, packList, type Pack } from '@/lib/packing.ts';
import { repo } from '@/lib/repo';
import { useBundle, useStore } from '@/lib/store';
import { Bar, Btn, Card, Empty, Field, H2, IconBtn, M, Row, Screen, T, useC, useToast } from '@/lib/ui';

export default function Packing() {
  const { id } = useLocalSearchParams<{ id: string }>(), b = useBundle(id), router = useRouter(), c = useC(), toast = useToast(), { run } = useStore(), [edit, setEdit] = useState(false), [name, setName] = useState('');
  if (!b) return <Screen title="行李清單"><Empty title="找不到這趟旅程" body="可能已經刪除了。"><Btn title="回到我的旅程" onPress={() => router.replace('/trips')} /></Empty></Screen>;
  const list = packList(b), { done, all } = packCount(list), left = b.tasks.filter((k) => k.startsWith(HIDE)).length;
  const flip = (x: Pack) => run(() => repo.setTask(b.trip.id, DONE + x.key, !x.done)), drop = (x: Pack) => run(async () => { if (x.done) await repo.setTask(b.trip.id, DONE + x.key, false); await (x.own ? repo.setTask(b.trip.id, OWN + x.key.slice(1), false) : repo.setTask(b.trip.id, HIDE + x.key, true)); });
  const add = async () => { const n = name.trim().replace(/\s+/g, ' ').slice(0, MAX); if (!n) return; if (list.some((g) => g.items.some((x) => tr(x.name) === n || x.name === n))) return toast(tx`「${n}」已經在清單裡`, 'bad'); if (await run(() => repo.setTask(b.trip.id, OWN + n, true))) setName(''); };
  return <Screen title="行李清單" footer={<Btn kind="soft" title={edit ? '完成編輯' : '編輯清單'} onPress={() => setEdit(!edit)} />}>
    <Card><Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}><H2>{done === all ? '都收好了' : tx`還有 ${all - done} 樣`}</H2><M>{`${done} / ${all}`}</M></Row><View style={{ marginTop: 10 }}><Bar pct={all ? (done / all) * 100 : 0} /></View><M style={{ marginTop: 10 }}>依目的地、天數和季節先列的，用不到的可以拿掉。</M></Card>
    {list.map((g) => <Card key={g.name}><H2 style={{ marginBottom: 4 }}>{g.name}</H2>{g.items.map((x) => <Row key={x.key} style={{ minHeight: 50 }}>
      <Pressable role="checkbox" aria-checked={x.done} aria-label={tr(x.name)} onPress={() => flip(x)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingVertical: 6 }}><View style={{ width: 26, height: 26, borderRadius: 9, borderWidth: x.done ? 0 : 2, borderColor: c.mu, backgroundColor: x.done ? c.fill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{x.done && <Check size={17} color={c.onFill} strokeWidth={3} />}</View><T style={{ flex: 1, color: x.done ? c.mu : c.ink, textDecorationLine: x.done ? 'line-through' : 'none' }}>{x.name}</T></Pressable>
      {edit && <IconBtn icon={X} label={tx`拿掉${x.name}`} onPress={() => drop(x)} />}</Row>)}</Card>)}
    <Card><Field label="自己加一樣" value={name} onChangeText={setName} maxLength={MAX} placeholder={tr('例：相機')} onSubmitEditing={add} /><Btn kind="soft" title="加入清單" disabled={!name.trim()} onPress={add} />
      {edit && left > 0 && <Btn kind="text" small title={tx`放回拿掉的 ${left} 樣`} onPress={() => run(async () => { for (const k of b.tasks.filter((y) => y.startsWith(HIDE))) await repo.setTask(b.trip.id, k, false); })} />}</Card>
  </Screen>;
}
