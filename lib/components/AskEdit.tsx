// 旅程頁下方的「跟 AI 說要怎麼改」:說一句 → AI 排出新的草稿 → 看過差在哪裡再套用
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Bot from 'lucide-react-native/icons/bot';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Up from 'lucide-react-native/icons/arrow-up';
import { canEdit, type Bundle } from '@core/types.ts';
import { hasAi } from '../ai';
import { tr, tx } from '../i18n.ts';
import { Text } from '../Txt';
import { tapAllowed } from '../useDirty';
import { Btn, Gap, M, R, S, Sheet, useC } from '../ui';

export function AskEdit({ b, day }: { b: Bundle; /** 正在看的那一天;看整趟時沒有 */ day?: number | null }) {
  const c = useC(), router = useRouter(), id = b.trip.id, [open, setOpen] = useState(false), chat = () => { setOpen(false); router.push({ pathname: '/trip/chat', params: { id } }); };
  if (!canEdit(b)) return <Btn icon={Bot} kind="soft" title="問 AI" onPress={chat} />;
  return <><View style={{ flexDirection: 'row', gap: S.s }}>
    <Pressable role="button" aria-label={tr('跟 AI 說要怎麼改')} onPress={() => { if (tapAllowed()) setOpen(true); }} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 26, backgroundColor: c.float, borderWidth: 1, borderColor: c.edge, paddingLeft: S.l, paddingRight: 6, opacity: pressed ? 0.75 : 1 })}><Sparkles size={19} color={c.brand} /><Text numberOfLines={1} style={{ flex: 1, color: c.mu, fontSize: 15, fontWeight: '500' }}>跟 AI 說要怎麼改</Text><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Up size={19} color={c.onFill} strokeWidth={2.5} /></View></Pressable>
    <Pressable role="button" aria-label={tr('問 AI')} onPress={() => { if (tapAllowed()) chat(); }} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 26, backgroundColor: c.float, borderWidth: 1, borderColor: c.edge, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Bot size={21} color={c.ink} /></Pressable></View>
    {open && <EditSheet b={b} day={day ?? null} onClose={() => setOpen(false)} onChat={chat} />}</>;
}
export function EditSheet({ b, day, start = '', onClose, onChat }: { b: Bundle; day: number | null; start?: string; onClose: () => void; onChat: () => void }) {
  const c = useC(), router = useRouter(), [text, setText] = useState(start), [ai, setAi] = useState<boolean | null>(null); useEffect(() => { let live = true; hasAi().then((v) => { if (live) setAi(v); }); return () => { live = false; }; }, []);
  const tips = day ? [tx`第 ${day} 天輕鬆一點`, tx`第 ${day} 天多排一家好吃的`, tx`第 ${day} 天少走一點路`, tx`第 ${day} 天換成雨天也能去的`] : [tr('每天晚一點出門'), tr('多排一點美食'), tr('留半天逛街'), tr('整趟少走一點路')];
  const go = () => { onClose(); router.push({ pathname: '/trip/plan', params: { id: b.trip.id, say: text.trim().slice(0, 200) } }); };
  return <Sheet title="想怎麼改" onClose={onClose}>
    <TextInput aria-label={tr('想怎麼改')} multiline value={text} onChangeText={setText} maxLength={200} placeholder={tr('例：第二天輕鬆一點，想多留時間逛街')} placeholderTextColor={c.mu} style={{ minHeight: 84, borderRadius: R.m, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, color: c.ink, padding: 14, fontSize: 16, lineHeight: 24, textAlignVertical: 'top' }} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s, marginVertical: S.m }}>{tips.map((x) => <Pressable key={x} role="button" onPress={() => setText(x)} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 14, backgroundColor: c.okSoft, opacity: pressed ? 0.6 : 1 })}><Text raw style={{ color: c.brand, fontSize: 14, fontWeight: '600' }}>{x}</Text></Pressable>)}</View>
    <M style={{ marginBottom: S.m }}>{ai === false ? '目前沒有連上 AI，沒辦法照文字改。可以在畫布上自己調整。' : 'AI 會先排出草稿，列出改了什麼，你看過再決定要不要套用。沒提到的地方盡量不動。'}</M>
    <Btn title="排出新的草稿" disabled={!text.trim() || ai !== true} onPress={go} /><Gap h={4} /><Btn kind="text" small title="先跟 AI 討論" onPress={onChat} />
  </Sheet>;
}
