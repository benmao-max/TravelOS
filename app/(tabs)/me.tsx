import { tr, tx, LANGS } from '@/lib/i18n.ts';
import { useEffect, useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Book from 'lucide-react-native/icons/book-open';
import Play from 'lucide-react-native/icons/play';
import { nowLocal } from '@core/dates.ts';
import { isOwner } from '@core/types.ts';
import { resetCoach } from '@/lib/hello.ts';
import { useTour } from '@/lib/demo/DemoBar';
import { AI_TERMS, getConsent, setConsent } from '@/lib/consent';
import { askPermission, canNotify, hasPermission } from '@/lib/notify';
import { buildReminders } from '@/lib/reminders';
import { dropPasses } from '@/lib/passes';
import { repo } from '@/lib/repo';
import { useStore } from '@/lib/store';
import { readAsked, setMorning } from '@/lib/today.ts';
import { supabase } from '@/lib/supabase';
import { when } from '@/lib/BookingCard';
import { useLang } from '@/lib/Txt';
import { B, Btn, Card, Chips, Field, Gap, H1, H2, LinkBtn, M, Row, Screen, T, useAsk, useC, useToast } from '@/lib/ui';

export default function Me() {
  const router = useRouter(), tour = useTour(), { lang, setLang } = useLang(), c = useC(), ins = useSafeAreaInsets(), ask = useAsk(), toast = useToast(), { profile, run, reload, bundles } = useStore();
  const [name, setName] = useState(profile.display_name);
  const [morning, setDawn] = useState(true), [perm, setPerm] = useState(true), [aiOn, setAiOn] = useState(false), privacy = process.env.EXPO_PUBLIC_PRIVACY_URL;
  useEffect(() => { readAsked().then((v) => setDawn(v !== 'off')); hasPermission().then(setPerm).catch(() => {}); getConsent().then((v) => setAiOn(v === 'yes')); }, [profile.notify]);
  useEffect(() => setName(profile.display_name), [profile.display_name]);
  const next = bundles.flatMap((b) => buildReminders(b, nowLocal())).sort((a, b) => a.at.localeCompare(b.at)).slice(0, 5);
  async function notify(on: boolean) {
    if (on && canNotify && !(await askPermission())) { if (await ask({ title: '需要通知權限', body: '請到手機設定裡允許 TravelOS 傳送通知。', yes: '開啟設定' })) Linking.openSettings(); return; }
    setPerm(true);
    run(() => repo.saveProfile({ ...profile, notify: on }));
  }
  async function wipe() {
    const cloud = repo.kind === 'cloud';
    if (!(await ask({ title: cloud ? '永久刪除帳號？' : '清除所有資料？', body: bundles.some((b) => b.share && isOwner(b)) ? '所有旅程、訂單、花費與對話都會刪除，無法復原。你建立的共編旅程，旅伴也會看不到。' : '所有旅程、訂單、花費與對話都會刪除，無法復原。', yes: cloud ? '永久刪除' : '全部清除', bad: true }))) return;
    try { await repo.wipe(); await dropPasses(() => true).catch(() => {}); toast('已刪除'); if (!cloud) await reload(); } catch (e: any) { toast(e.message, 'bad'); }
  }
  return (
    <Screen clear>
      <H1 style={{ marginTop: ins.top }}>我的</H1><Gap />
      <Card><Field label="怎麼稱呼你" value={name} onChangeText={setName} maxLength={40} placeholder={tr('暱稱')} /><Btn kind="soft" title="儲存" disabled={name.trim() === profile.display_name} onPress={() => run(() => repo.saveProfile({ ...profile, display_name: name.trim() }), '已儲存')} /></Card>
      <Card><H2 style={{ marginBottom: 10 }}>語言 Language</H2><Chips label="語言" items={LANGS} value={lang} onChange={(l) => { setLang(l); reload(); }} /><M style={{ marginTop: -6 }}>介面、提醒、地名和 AI 的回答都會一起換。你自己輸入的內容不會改變。</M></Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><H2>旅程提醒</H2>{canNotify && <Switch aria-label={tr('旅程提醒')} value={profile.notify && perm} onValueChange={notify} trackColor={{ true: c.fill, false: c.line }} />}</Row>
        <M>{canNotify ? '準備事項、報到、出門時間與每天的行程，會用手機通知提醒你。' : '網頁版只能列出提醒時間；安裝手機版後才會跳出通知。'}</M>
        <Row style={{ justifyContent: 'space-between', marginTop: 10, borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }}><View style={{ flex: 1, paddingRight: 12 }}><B>每天先看今日地圖</B><M>旅途中每天第一次打開 App，先用大地圖看完今天的行程。</M></View><Switch aria-label={tr('每天先看今日地圖')} value={morning} onValueChange={(v) => { setDawn(v); setMorning(v); }} trackColor={{ true: c.fill, false: c.line }} /></Row>
        {next.map((r) => <View key={r.key} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 10, marginTop: 8 }}><M>{when(r.at)}</M><B>{r.title}</B><T style={{ fontSize: 15 }}>{r.body}</T></View>)}
        {!next.length && <M style={{ marginTop: 8 }}>目前沒有排定的提醒。設定旅程日期後會自動建立。</M>}
        {canNotify && profile.notify && !perm && <Btn kind="soft" small title="允許手機通知" onPress={() => notify(true)} />}
      </Card>
      <Card><H2 style={{ marginBottom: 10 }}>怎麼用</H2><Btn kind="soft" icon={Book} title="再看一次使用教學" onPress={() => { resetCoach(); router.push('/welcome'); }} /><Btn kind="soft" icon={Play} title="走一趟示範旅途" style={{ marginTop: 8 }} onPress={() => tour.start()} /></Card>
      <Card>
        <H2>資料與隱私</H2>
        <T style={{ fontSize: 15, marginBottom: 12 }}>{repo.kind === 'cloud' ? '資料存在你的帳號裡，只有你和你邀請的旅伴看得到。' : '單機模式：資料只存在這台裝置，換裝置或清除瀏覽資料就會消失。'}</T>
        {supabase ? <Row style={{ marginBottom: 4 }}><B style={{ flex: 1 }}>使用 AI 功能</B><Switch aria-label={tr('使用 AI 功能')} value={aiOn} onValueChange={(v) => { setAiOn(v); setConsent(v ? 'yes' : 'no'); }} trackColor={{ true: c.fill, false: c.line }} /></Row> : null}
        <M style={{ marginBottom: 12 }}>{tx`使用 AI 時，${AI_TERMS}`}</M>
        {privacy?.startsWith('https://') && <LinkBtn small kind="text" title="隱私權政策" url={privacy} />}
        {supabase && <><Btn kind="soft" title="登出" onPress={() => supabase!.auth.signOut({ scope: 'local' })} /><Gap h={8} /></>}
        <Btn kind="bad" title={repo.kind === 'cloud' ? '刪除帳號' : '清除所有資料'} onPress={wipe} />
      </Card>
      <M style={{ textAlign: 'center' }}>TravelOS 1.0.0</M>
    </Screen>
  );
}
