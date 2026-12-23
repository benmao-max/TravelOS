// 即時翻譯:拍菜單或招牌翻成中文、把想說的話翻給對方看。點的餐可以集合成一張給店員看
import { Text } from '../Txt';
import { lang, tr, tx } from '../i18n.ts';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Camera from 'lucide-react-native/icons/camera';
import Images from 'lucide-react-native/icons/images';
import Volume from 'lucide-react-native/icons/volume-2';
import Expand from 'lucide-react-native/icons/maximize-2';
import Plus from 'lucide-react-native/icons/plus';
import Check from 'lucide-react-native/icons/check';
import type { Menu, Said } from '@core/travel.ts';
import { useAiConsent } from '../consent';
import { MENU_PIC } from '../demo/pics.ts';
import { demoOn } from '../demo/state.ts';
import { DEMO_MENU } from '../demo/tour.ts';
import { phrases, spoken, type Tongue } from '../locale.ts';
import { shoot } from '../photo';
import { useBusy } from '../useDirty';
import { B, Btn, Chips, FullSheet, IconBtn, M, Row, T, useC, useToast } from '../ui';
import { readMenu, translate, type Photo } from './api';
import { ShowCard, useHold, useSay } from './bits';

export type Pick1 = { zh: string; local: string };
const blobOf = (b64: string, type: string) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], { type }); };
async function menuShot(camera: boolean): Promise<{ uri: string; photo: Photo } | null> { const o = await shoot(camera, '拍菜單'); return o && { uri: o.uri, photo: { base64: o.base64, type: 'image/jpeg', ...(Platform.OS === 'web' ? { blob: blobOf(o.base64, 'image/jpeg') } : {}) } }; }
export function TranslateSheet({ tongue, order, onOrder, onClose }: { tongue: Tongue; order: Pick1[]; onOrder: (l: Pick1[]) => void; onClose: () => void }) {
  useHold(); const c = useC(), toast = useToast(), ok = useAiConsent(), say = useSay(), own = spoken(tongue), [tab, setTab] = useState<'photo' | 'say'>('photo'), demo = demoOn(), [pic, setPic] = useState<string | null>(demo ? MENU_PIC : null), [menu, setMenu] = useState<Menu | null>(demo ? DEMO_MENU : null), [busy, guard] = useBusy(), [text, setText] = useState(''), [said, setSaid] = useState<(Said & { zh: string; code: string }) | null>(null), [show, setShow] = useState<'said' | 'order' | null>(null);
  const has = (x: Pick1) => order.some((y) => y.local === x.local), flip = (x: Pick1) => onOrder(has(x) ? order.filter((y) => y.local !== x.local) : [...order, { zh: x.zh, local: x.local }]);
  const snap = (camera: boolean) => guard(async () => { if (demo) { setPic(MENU_PIC); setMenu(DEMO_MENU); return toast('示範用的是準備好的菜單，正式使用時會讀你拍的照片'); } try { if (!(await ok())) return toast('要同意使用 AI 才能翻譯照片', 'bad'); const r = await menuShot(camera); if (!r) return; setPic(r.uri); setMenu(null); setMenu(await readMenu(r.photo)); } catch (e: any) { toast(e.message && /[一-龥]/.test(e.message) ? e.message : '照片讀不到，請再試一次', 'bad'); } });
  const speak = (zh: string) => guard(async () => { if (!zh.trim()) return; try { const known = own === tongue && phrases(tongue).some((p) => p.zh === zh.trim() || tr(p.zh) === zh.trim()); if (!known && !(await ok())) return toast('要同意使用 AI 才能翻譯自己打的話', 'bad'); setSaid({ ...(await translate(zh.trim(), tongue)), zh: zh.trim(), code: tongue.code }); } catch (e: any) { toast(e.message, 'bad'); } });
  return <FullSheet title="即時翻譯" onClose={onClose}>
    <View style={{ paddingHorizontal: 16 }}><Chips label="翻譯方式" items={[['photo', '拍菜單或招牌'], ['say', tx`我想說（${tongue.name}）`]] as const} value={tab} onChange={setTab} /></View>
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30 }}>
      {tab === 'photo' ? <>
        {pic ? <Image source={{ uri: pic }} accessibilityLabel={tr('剛拍的照片')} style={{ width: '100%', height: menu ? 130 : 260, borderRadius: 22, backgroundColor: c.card }} resizeMode="cover" /> : <View style={{ borderRadius: 28, backgroundColor: c.card, padding: 24, alignItems: 'center', gap: 6 }}><Camera size={40} color={c.brand} /><B>對準菜單拍一張</B><M style={{ textAlign: 'center', fontSize: 15 }}>會列出每道菜的中文、是什麼、價格和看得出來的過敏原。</M></View>}
        <Row style={{ marginTop: 12, marginBottom: 14 }}><Btn style={{ flex: 1 }} icon={Camera} title={pic ? '重拍' : '拍照'} disabled={busy} onPress={() => snap(true)} /><Btn style={{ flex: 1 }} kind="soft" icon={Images} title="選照片" disabled={busy} onPress={() => snap(false)} /></Row>
        {busy && <Row style={{ justifyContent: 'center', padding: 20 }}><ActivityIndicator color={c.brand} /><T>正在看照片…</T></Row>}
        {menu?.note && <T style={{ marginBottom: 10 }}>{menu.note}</T>}
        {menu?.items.map((x, i) => <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.line }}><View style={{ flex: 1 }}><Row style={{ alignItems: 'flex-start' }}><Text style={{ flex: 1, color: c.ink, fontSize: 18, lineHeight: 26, fontWeight: '700' }}>{x.zh}</Text>{x.price && <Text style={{ color: c.brand, fontSize: 16, lineHeight: 26, fontWeight: '700' }}>{x.price}</Text>}</Row><M style={{ fontSize: 15 }}>{x.local}</M>{x.desc && <T style={{ fontSize: 15 }}>{x.desc}</T>}{x.warn && <Text style={{ color: c.warn, fontSize: 14, lineHeight: 21, fontWeight: '600' }}>{tx`注意：${x.warn}`}</Text>}</View><AddBtn on={has(x)} name={x.zh} onPress={() => flip(x)} /></View>)}
        {menu && menu.items.length > 0 && <M style={{ marginTop: 10 }}>過敏原只依照片上的文字判斷，有過敏請直接跟店員確認。</M>}
      </> : <>
        <TextInput aria-label={tr('想說的話')} value={text} onChangeText={setText} multiline maxLength={200} placeholder={tr('例：這道可以不要加香菜嗎？')} placeholderTextColor={c.mu} style={{ minHeight: 84, borderRadius: 18, backgroundColor: c.card, color: c.ink, padding: 16, fontSize: 17, lineHeight: 25, textAlignVertical: 'top' }} />
        <Btn style={{ marginTop: 10, marginBottom: 14 }} title={tx`翻成${tongue.name}`} busy={busy} disabled={!text.trim()} onPress={() => speak(text)} />
        {said && <View style={{ backgroundColor: c.fill, borderRadius: 26, padding: 20, marginBottom: 16 }}>{tr(said.zh) === said.local || said.code === lang() ? null : <Text style={{ color: c.onFill, fontSize: 14 }}>{said.zh}</Text>}<Text selectable style={{ color: c.onFill, fontSize: 27, lineHeight: 38, fontWeight: '800' }}>{said.local}</Text>{said.read && <Text style={{ color: c.onFill, fontSize: 15, lineHeight: 22 }}>{said.read}</Text>}<Row style={{ marginTop: 12 }}><Btn small kind="soft" icon={Volume} title="唸出來" onPress={() => say(said.local, said.code)} /><Btn small kind="soft" icon={Expand} title="放大給對方看" onPress={() => setShow('said')} /></Row></View>}
        <M style={{ marginBottom: 6 }}>{own === tongue ? '常用句，沒網路也能用' : tx`常用句（${own.name}），沒網路也能用。要${tongue.name}請在上面輸入`}</M>
        {phrases(tongue).map((p) => <Row key={p.zh} style={{ minHeight: 56, borderBottomWidth: 1, borderColor: c.line }}><Pressable role="button" aria-label={tr(p.zh)} onPress={() => setSaid({ zh: p.zh, local: p.local, read: p.read ?? null, code: own.code })} style={{ flex: 1, paddingVertical: 8 }}><B>{p.zh}</B>{own.code === lang() ? null : <M>{p.local}</M>}</Pressable><IconBtn icon={Volume} label={tx`唸出「${p.zh}」`} color={c.brand} onPress={() => say(p.local, own.code)} /></Row>)}
      </>}
    </ScrollView>
    {order.length > 0 && <View style={{ padding: 16, borderTopWidth: 1, borderColor: c.line }}><Btn title={tx`給店員看（${order.length} 道）`} onPress={() => setShow('order')} /></View>}
    {show === 'said' && said && <ShowCard title={said.zh} big={said.local} read={said.read} code={said.code} onClose={() => setShow(null)} />}
    {show === 'order' && <OrderCard order={order} tongue={tongue} onClose={() => setShow(null)} />}
  </FullSheet>;
}
export const OrderCard = ({ order, tongue, onClose }: { order: Pick1[]; tongue: Tongue; onClose: () => void }) => <ShowCard title="給店員看" big={phrases(tongue)[1].local} more={order.map((x) => x.local)} code={spoken(tongue).code} onClose={onClose} />;
export function AddBtn({ on, name, onPress }: { on: boolean; name: string; onPress: () => void }) {
  const c = useC(); return <Pressable role="checkbox" aria-checked={on} aria-label={tx`想點 ${name}`} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? c.fill : c.soft, alignItems: 'center', justifyContent: 'center' }}>{on ? <Check size={20} color={c.onFill} strokeWidth={3} /> : <Plus size={20} color={c.ink} />}</Pressable>;
}
