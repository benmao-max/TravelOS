import { tx } from '@/lib/i18n.ts';
import { useEffect, useRef } from 'react';
import { AppState, Platform, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { nowLocal } from '@core/dates.ts';
import { boarding, minsTo } from '@/lib/journey.ts';
import { canNotify } from '@/lib/notify';
import { DemoBar, useTour } from '@/lib/demo/DemoBar';
import { demoOn, useDemo } from '@/lib/demo/state.ts';
import { DialogProvider, Loading, SlotCtx, ThemeProvider, TopCtx, useC, useToast } from '@/lib/ui';
import { StoreProvider, useStore } from '@/lib/store';
import { morningOf, readAsked } from '@/lib/today.ts';
import { useHello } from '@/lib/hello.ts';
import { takeCode } from '@/lib/invite.ts';
import { LangProvider, useLang } from '@/lib/Txt';

/** 網頁版沒有系統通知:畫面開著時,登機前 10 分鐘在上方提醒 */
function useBoardingAlert() {
  const { bundles } = useStore(), toast = useToast(), told = useRef(new Set<string>());
  const { on: demo } = useDemo();
  useEffect(() => { if (canNotify || demo) return; const look = () => { const now = nowLocal(); for (const x of bundles.flatMap((b) => b.bookings)) { const bd = x.type === 'flight' && !x.status.startsWith('cancel') && x.live?.state !== 'cancelled' ? boarding(x) : null, m = bd ? minsTo(bd.at, now) : -1, k = `${x.id}${bd?.at}`; if (bd && m > 0 && m <= 10 && !told.current.has(k)) { told.current.add(k); toast(tx`${m} 分鐘後登機${x.live?.gate ? tx`：登機門 ${x.live.gate}` : ''}`, 'bad'); } } }; look(); const t = setInterval(look, 20_000); return () => clearInterval(t); }, [bundles, toast, demo]);
}
/** 旅途中每天第一次打開 App:先看今日地圖,問「準備好了嗎?」。只在首頁時跳出,不打斷正在做的事 */
function useMorning() {
  const { ready, signedIn, bundles } = useStore(), hello = useHello(), router = useRouter(), seg = useSegments() as string[], home = seg[0] === '(tabs)' && (seg.length < 2 || seg[1] === 'index'), live = useRef({ home, bundles, ok: false }); live.current = { home, bundles, ok: ready && signedIn && !demoOn() };
  const look = useRef(async () => { const asked = await readAsked(), { home: at, bundles: l, ok } = live.current; if (!ok || !at) return; const m = morningOf(l, asked); if (m) router.push({ pathname: '/trip/today', params: { id: m.id, day: String(m.day) } }); });
  // 每次回到首頁、從背景回來都檢查一次;問過就不會再出現。稍等一下,從通知打開時會先跳到別的畫面
  useEffect(() => { if (!ready || !signedIn || !home || demoOn() || !hello.hello) return; const t = setTimeout(() => look.current(), 350); return () => clearTimeout(t); }, [ready, signedIn, home, hello.hello]);
  useEffect(() => { const s = AppState.addEventListener('change', (v) => { if (v === 'active') look.current(); }); return () => s.remove(); }, []);
}
function Nav() {
  useMorning();
  useBoardingAlert(); const { lang } = useLang(); // 換語言時整個畫面樹重建,所有文字一起換
  const { ready, signedIn } = useStore(), seg = useSegments(), router = useRouter(), c = useC();
  const atLogin = seg[0] === 'login', lost = (seg as string[])[0] === '+not-found', // 不認得的網址會先轉回首頁
     demo = useDemo(), hello = useHello(), ins = useSafeAreaInsets(), bar = demo.on ? <DemoBar /> : null, { leave } = useTour();
  useEffect(() => { if (demo.on && signedIn && atLogin) leave(); }, [demo.on, signedIn, atLogin]); // 示範途中登入成功:結束示範,進到自己的首頁
  useEffect(() => {
    if (!ready || !hello.ready || demo.on || lost || seg[0] === 'welcome') return; // 歡迎頁與示範旅途不用登入
    if (!hello.hello) router.replace('/welcome');
    else if (!signedIn && !atLogin) router.replace('/login');
    else if (signedIn && atLogin) takeCode() // 登入前打開過邀請:接著加入
      .then((x) => { router.replace('/'); if (x) router.push({ pathname: '/join', params: { code: x } }); });
  }, [ready, signedIn, atLogin, demo.on, lost, hello.ready, hello.hello]);
  const leaving = useRef(leave); leaving.current = leave;
  useEffect(() => {
    if (Platform.OS === 'web' || !ready || !signedIn) return;
    const open = (r: Notifications.NotificationResponse | null) => { const id = r?.notification.request.content.data?.trip_id; if (typeof id !== 'string') return; const go = () => router.push(`/trip/${id}`); if (demoOn()) leaving.current(go); else go(); };
    open(Notifications.getLastNotificationResponse()); Notifications.clearLastNotificationResponse(); // App 關閉時點通知開啟
    const s = Notifications.addNotificationResponseReceivedListener(open);
    return () => s.remove();
  }, [ready, signedIn]);
  if (!ready || !hello.ready) return <Loading />;
  return <TopCtx.Provider value={ins.top}><SlotCtx.Provider value={bar && <SafeAreaInsetsContext.Provider value={ins}>{bar}</SafeAreaInsetsContext.Provider>}><StatusBar style={demo.on ? 'light' : 'dark'} />{bar}<View style={{ flex: 1 }}><SafeAreaInsetsContext.Provider value={demo.on ? { ...ins, top: 0 } : ins}><Stack key={lang} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: Platform.OS === 'web' ? 'none' : 'default' }}>
    {/* iOS 26 預設整個畫面都能右滑返回,會和拖動積木打架;畫布只保留從左緣返回 */}
    <Stack.Screen name="trip/canvas" options={{ fullScreenGestureEnabled: false }} />
    <Stack.Screen name="trip/live" options={{ fullScreenGestureEnabled: false }} />
    <Stack.Screen name="trip/today" options={{ fullScreenGestureEnabled: false, animation: Platform.OS === 'web' ? 'none' : 'fade' }} />
    <Stack.Screen name="trip/nav" options={{ fullScreenGestureEnabled: false }} />
  </Stack></SafeAreaInsetsContext.Provider></View></SlotCtx.Provider></TopCtx.Provider>;
}
export default function Root() {
  return <SafeAreaProvider><LangProvider><ThemeProvider><DialogProvider><StoreProvider><Nav /></StoreProvider></DialogProvider></ThemeProvider></LangProvider></SafeAreaProvider>;
}
