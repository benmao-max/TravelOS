import { tr, tx, LANGS } from '@/lib/i18n.ts';
import { useEffect, useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Book from 'lucide-react-native/icons/book-open';
import Play from 'lucide-react-native/icons/play';
import X from 'lucide-react-native/icons/x';
import { cleanAsks } from '@core/memory.ts';
import { nowLocal } from '@core/dates.ts';
import { isOwner } from '@core/types.ts';
import { canon, townIn } from '@/lib/i18n.ts';
import { baseOf, guessHome } from '@/lib/trek.ts';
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
import { B, Btn, Card, Chips, Field, Gap, H1, H2, IconBtn, LinkBtn, M, Row, Screen, Sheet, T, useAsk, useC, useToast } from '@/lib/ui';
import { CREDITS } from '@/data/cityPhotos.ts';
import { RIDES } from '@/data/ridePhotos.ts';

export default function Me() {
  const router = useRouter(), tour = useTour(), { lang, setLang } = useLang(), c = useC(), ins = useSafeAreaInsets(), ask = useAsk(), toast = useToast(), { profile, run, reload, bundles } = useStore();
  const [name, setName] = useState(profile.display_name), town = profile.home ? townIn(profile.home.name, profile.home.country) : '', [home, setHome] = useState(town);
  useEffect(() => setHome(town), [town]);
  const [habit, setHabit] = useState(''), [pics, setPics] = useState(false);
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
      <Card><Field label="怎麼稱呼你" value={name} onChangeText={setName} maxLength={40} placeholder={tr('暱稱')} /><Field label="住在哪個城市" value={home} onChangeText={setHome} maxLength={40} placeholder={(() => { const g = guessHome(); return townIn(g.name, g.country); })()} hint="新旅程會從這裡出發，最後回到這裡。只記城市，不記住址。" /><Btn kind="soft" title="儲存" disabled={name.trim() === profile.display_name && home.trim() === town} onPress={() => run(() => repo.saveProfile({ ...profile, display_name: name.trim(), home: home.trim() === town ? profile.home ?? null : home.trim() ? baseOf(canon(home)) : null }), '已儲存')} /></Card>
      <Card><H2 style={{ marginBottom: 10 }}>語言 Language</H2><Chips label="語言" items={LANGS} value={lang} onChange={(l) => { setLang(l); reload(); }} /><M style={{ marginTop: -6 }}>介面、提醒、地名和 AI 的回答都會一起換。你自己輸入的內容不會改變。</M></Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><H2>旅程提醒</H2>{canNotify && <Switch aria-label={tr('旅程提醒')} value={profile.notify && perm} onValueChange={notify} trackColor={{ true: c.fill, false: c.line }} />}</Row>
        <M>{canNotify ? '準備事項、報到、出門時間與每天的行程，會用手機通知提醒你。' : '網頁版只能列出提醒時間；安裝手機版後才會跳出通知。'}</M>
        <Row style={{ justifyContent: 'space-between', marginTop: 10, borderTopWidth: 1, borderColor: c.line, paddingTop: 10 }}><View style={{ flex: 1, paddingRight: 12 }}><B>每天先看今日地圖</B><M>旅途中每天第一次打開 App，先用大地圖看完今天的行程。</M></View><Switch aria-label={tr('每天先看今日地圖')} value={morning} onValueChange={(v) => { setDawn(v); setMorning(v); }} trackColor={{ true: c.fill, false: c.line }} /></Row>
        {next.map((r) => <View key={r.key} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 10, marginTop: 8 }}><M>{when(r.at)}</M><B>{r.title}</B><T style={{ fontSize: 15 }}>{r.body}</T></View>)}
        {!next.length && <M style={{ marginTop: 8 }}>目前沒有排定的提醒。設定旅程日期後會自動建立。</M>}
        {canNotify && profile.notify && !perm && <Btn kind="soft" small title="允許手機通知" onPress={() => notify(true)} />}
      </Card>
      <Card><H2>AI 記得的習慣</H2><M style={{ marginBottom: 6 }}>每趟旅程請 AI 排行程時都會照做，只有你看得到。</M>
        {(profile.asks ?? []).map((t) => <Row key={t} style={{ borderTopWidth: 1, borderColor: c.line }}><T style={{ flex: 1, paddingVertical: 10 }}>{t}</T><IconBtn icon={X} label={tx`不再記得「${t}」`} onPress={() => run(() => repo.saveProfile({ ...profile, asks: profile.asks!.filter((x) => x !== t) }))} /></Row>)}
        <Field label="加一個習慣" value={habit} onChangeText={setHabit} maxLength={200} placeholder={tr('例：早上 10 點以後才開始')} style={{ marginTop: 6 }} />
        <Btn kind="soft" title="記住" disabled={!habit.trim()} onPress={async () => { if (await run(() => repo.saveProfile({ ...profile, asks: cleanAsks([...(profile.asks ?? []), habit]) }))) setHabit(''); }} /></Card>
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
      <Btn small kind="text" title="照片來源與授權" onPress={() => setPics(true)} />
      <M style={{ textAlign: 'center' }}>TravelOS 1.0.0</M>
      {pics && <Sheet title="照片來源與授權" onClose={() => setPics(false)}><M style={{ marginBottom: 8 }}>目的地和交通工具的照片來自維基共享資源，畫面上有縮小和裁切。地球的衛星影像來自 NASA Blue Marble，調過亮度與顏色。</M><M style={{ marginBottom: 8 }}>地球放大後的海岸線與國界是 © OpenStreetMap 貢獻者的資料（ODbL），簡化過，僅供參考，不代表任何立場。</M><LinkBtn small kind="text" title="授權條款" url="https://www.openstreetmap.org/copyright" style={{ paddingLeft: 0, alignSelf: 'flex-start' }} />{[...Object.entries(CREDITS), ...Object.values(RIDES).map((x) => [x.name, x] as const)].map(([zh, x]) => <View key={zh} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 8 }}><B>{zh}</B><M>{`${x.by} · ${x.license}`}</M><Row style={{ flexWrap: 'wrap' }}><LinkBtn small kind="text" title="看原圖" url={x.page} style={{ paddingLeft: 0 }} />{x.licenseUrl ? <LinkBtn small kind="text" title="授權條款" url={x.licenseUrl.replace(/^http:/, 'https:')} /> : null}</Row></View>)}</Sheet>}
    </Screen>
  );
}
