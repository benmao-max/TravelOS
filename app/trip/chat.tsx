import { Text } from '@/lib/Txt';
import { tr, tx } from '@/lib/i18n.ts';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Back from 'lucide-react-native/icons/chevron-left';
import Send from 'lucide-react-native/icons/send';
import Trash from 'lucide-react-native/icons/trash-2';
import { canEdit, type Message } from '@core/types.ts';
import { chat, hasAi } from '@/lib/ai';
import { useAiConsent } from '@/lib/consent';
import { onPending, pendingOf, setPending } from '@/lib/pending';
import { repo } from '@/lib/repo';
import { useBundle } from '@/lib/store';
import { ActivityLine } from '@/lib/ActivityLine';
import { Btn, H2, IconBtn, KB, M, Row, Screen, st, T, useAsk, useC, useToast } from '@/lib/ui';

const TRY = ['現在這個階段我該做什麼？', '第二天想輕鬆一點', '下雨天有什麼備案？', '帶長輩要注意什麼？'];
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>(), b = useBundle(id), c = useC(), ins = useSafeAreaInsets(), router = useRouter(), toast = useToast(), ask = useAsk(), ok = useAiConsent();
  const [list, setList] = useState<Message[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false), [ai, setAi] = useState(true), ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const load = useCallback(() => repo.messages(id).then(setList).catch((e) => toast(e.message, 'bad')), [id, toast]);
  const sending = useRef(false);
  useEffect(() => {
    hasAi().then(setAi);
    const show = async () => {
      const q = pendingOf(id); if (sending.current) return; // 這個畫面自己送出的,由 send() 更新
      const saved = await repo.messages(id).catch(() => null); if (!saved) return toast('對話讀取失敗', 'bad');
      setBusy(!!q); setList(q ? [...saved, { id: 'wait', trip_id: id, role: 'user', content: q, created_at: '' }] : saved);
    };
    show();
    return onPending((x) => { if (x === id) show(); });
  }, [id, toast]);
  if (!b) return <Screen title="問 AI"><T>找不到這趟旅程。</T></Screen>;
  async function send(raw: string) {
    const t = raw.trim(); if (!t || busy) return;
    if (pendingOf(id)) return;
    sending.current = true; setPending(id, t); setBusy(true); setText('');
    const tmp: Message = { id: 'tmp', trip_id: id, role: 'user', content: t, created_at: '' };
    setList((l) => [...l, tmp]);
    let answer: string | null = null;
    try {
      answer = (await chat(b!, list, t, await ok())).text;
      const text = answer;
      setList((l) => [...l, { ...tmp, id: `a${Date.now()}`, role: 'assistant' as const, content: text }].map((m) => (m.id === 'tmp' ? { ...m, id: `q${Date.now()}` } : m)));
      await repo.addMessages(id, [{ role: 'user', content: t }, { role: 'assistant', content: text }]);
      await load();
    } catch (e: any) {
      // 已經拿到回答但沒存成功:保留在畫面上,不用再問一次
      if (answer !== null) toast('回答沒有存成功，離開這頁後可能看不到', 'bad');
      else { toast(e.message, 'bad'); setList((l) => l.filter((m) => m.id !== 'tmp')); setText((x) => x || t); }
    } finally { setPending(id, null); sending.current = false; setBusy(false); }
  }
  const asked = list.filter((m) => m.role === 'user').slice(-3).map((m) => m.content), lastAi = list.filter((m) => m.role === 'assistant').at(-1);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={KB}>
      <View style={{ paddingTop: ins.top, backgroundColor: c.bg }}><Row style={[st.wide, { minHeight: 52, gap: 0 }]}><IconBtn icon={Back} label="返回" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${id}`))} /><H2 style={{ flex: 1 }} lines={1}>{tx`問 AI · ${b.trip.title}`}</H2>{list.length > 0 && <IconBtn icon={Trash} label="清除對話" onPress={async () => { if (await ask({ title: '清除這趟旅程的對話？', yes: '清除', bad: true })) { try { await repo.clearMessages(id); setList([]); } catch (e: any) { toast(e.message, 'bad'); } } }} />}</Row></View>
      <ScrollView ref={ref} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[st.wide, { padding: 16 }]} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}>
        {!list.length && <><T style={{ marginBottom: 12 }}>{ai ? '我看得到這趟旅程的日期、行程和訂單，直接問就好。' : '目前沒有連上 AI，只能用內建規則回答「現在該做什麼」。'}</T>{(ai ? TRY : TRY.slice(0, 1)).map((x) => <Btn key={x} kind="soft" title={x} style={{ marginBottom: 8 }} onPress={() => send(x)} />)}</>}
        {list.map((m) => { const me = m.role === 'user'; return <View key={m.id} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '88%', marginBottom: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: me ? c.fill : c.card, borderWidth: me ? 0 : 1, borderColor: c.line }}><Text selectable style={{ color: me ? c.onFill : c.ink, fontSize: 16, lineHeight: 25 }}>{m.content}</Text></View>; })}
        {busy && <ActivityLine text="AI 正在看你的行程…" />}
        {ai && !busy && lastAi && canEdit(b) && <Btn small kind="soft" title="照這段討論重排行程" onPress={() => router.push({ pathname: '/trip/plan', params: { id, ask: tx`使用者說：${asked.join(' / ')}\nAI 的建議：${lastAi.content}`.slice(0, 1400) } })} />}
        {lastAi && <M style={{ marginTop: 8 }}>AI 可能出錯，價格、班次與營業時間請以官方資訊為準。</M>}
      </ScrollView>
      <View style={{ backgroundColor: c.bg, paddingBottom: Math.max(ins.bottom, 10), paddingTop: 10 }}><Row style={[st.wide, { paddingHorizontal: 16, alignItems: 'flex-end' }]}>
        <TextInput aria-label={tr('輸入訊息')} value={text} onChangeText={setText} multiline maxLength={1000} placeholder={tr('想問什麼？')} placeholderTextColor={c.mu} style={{ flex: 1, minHeight: 48, maxHeight: 130, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.float, color: c.ink, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }} />
        <Pressable role="button" aria-label={tr('送出')} disabled={busy || !text.trim()} aria-disabled={busy || !text.trim()} onPress={() => send(text)} style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center', opacity: busy || !text.trim() ? 0.45 : 1 }}><Send size={20} color={c.onFill} /></Pressable>
      </Row></View>
    </KeyboardAvoidingView>
  );
}
