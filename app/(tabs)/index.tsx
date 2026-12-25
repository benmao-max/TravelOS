// 首頁:問候、AI 與進行中的旅程。後面的地球是背景(在 _layout 的 GlobeHost),要轉它就到「探索」。
import { Text } from '@/lib/Txt';
import { landName, townIn, tr, tx } from '@/lib/i18n.ts';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import World from 'lucide-react-native/icons/earth';
import Play from 'lucide-react-native/icons/play';
import Bell from 'lucide-react-native/icons/bell';
import { addDays, daysUntil, wallClock } from '@core/dates.ts';
import { Coach, type Anchor } from '@/lib/Coach';
import { useTour } from '@/lib/demo/DemoBar';
import { AskBox } from '@/lib/TripBits';
import { AIInputBar } from '@/lib/components/AIInputBar';
import { IdeaCard } from '@/lib/components/IdeaCard';
import { Section } from '@/lib/components/Section';
import { picksFor, spotName } from '@/lib/GlobeView';
import { guessHome } from '@/lib/trek.ts';
import { TripCard } from '@/lib/components/TripCard';
import { BOOKING } from '@/lib/meta';
import { useStore } from '@/lib/store';
import { nowLocal } from '@core/dates.ts';
import { buildReminders } from '@/lib/reminders';
import { useBusy } from '@/lib/useDirty';
import { Logo } from '@/lib/Logo';
import { B, Btn, Empty, H1, IconBtn, R, S, Sheet, T, useC, type IconT } from '@/lib/ui';

// 捷徑:常用的五個,其他類別在「探索」上面那一排
const QUICK: { k: string; name: string; icon: IconT }[] = [{ k: 'globe', name: '地球', icon: World }, ...(['flight', 'hotel', 'train', 'restaurant'] as const).map((k) => ({ k, name: k === 'train' ? '交通' : BOOKING[k].name, icon: BOOKING[k].icon }))];
// 第一次用的人不知道能說什麼:點一句就填進去,可以再改
const EXAMPLES = ['去東京五天四夜，想吃美食', '去首爾四天三夜，預算三萬元', '台北一日美食之旅'];

export default function Home() {
  const c = useC(), ins = useSafeAreaInsets(), router = useRouter(), { active, bundles, profile, error, reload } = useStore(), win = useWindowDimensions(), [ask, setAsk] = useState(false), [said, setSay] = useState(''), [ready, setReady] = useState<Record<string, string> | null>(null), [busy, guard] = useBusy(), tour = useTour(), say = useRef<Anchor>(null), ball = useRef<Anchor>(null);
  const h = wallClock().getHours(), hi = h < 5 ? '夜深了' : h < 11 ? '早安' : h < 18 ? '午安' : '晚安', small = win.height < 700, on = active && (daysUntil(active.trip.depart_date) ?? 1) <= 0;
  const soon = useMemo(() => bundles.some((b) => buildReminders(b, nowLocal()).some((r) => r.at.slice(0, 10) <= addDays(nowLocal().slice(0, 10), 1))), [bundles]); // 今明兩天有提醒才亮紅點
  const ideas = useMemo(() => { const x = profile.home ?? guessHome(); return picksFor(townIn(x.name, x.country)); }, [profile.home?.name]);
  const openList = (cat: string) => router.navigate({ pathname: '/explore', params: { cat, at: String(Date.now()) } }); // at:連按兩次同一類也會打開
  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: ins.top + 8, paddingBottom: S.l }}>
        <View style={{ paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: small && active ? 0 : 8 }}><Logo /><Text style={{ flex: 1, color: c.ink, fontSize: 20, fontWeight: '800', letterSpacing: -0.2 }}>TravelOS</Text>
            <View><IconBtn round icon={Bell} label="旅程提醒" color={c.ink} onPress={() => router.navigate('/me')} />{soon && <View pointerEvents="none" style={{ position: 'absolute', right: 2, top: 1, width: 10, height: 10, borderRadius: 5, backgroundColor: c.badFill, borderWidth: 1.5, borderColor: c.soft }} />}</View></View>
          {!(small && active) && <><T style={{ color: c.mu }}>{hi}{profile.display_name ? tx`，${profile.display_name}` : ''}</T><H1>{active ? on ? '旅途愉快' : '下一站，準備好了嗎？' : '下一趟，想去哪裡？'}</H1></>}
          {error && <Empty title="資料讀取失敗" body={error}><Btn title="重新讀取" onPress={reload} /></Empty>}
          {active && on && <View style={{ marginTop: S.m }}><TripCard b={active} on tight={small} /></View>}
          <View ref={say} collapsable={false} style={{ marginTop: on ? 0 : S.l, marginBottom: S.m }}><AIInputBar label="跟 AI 說想去哪裡" text="跟 AI 說想去哪裡、去幾天" onPress={() => setAsk(true)} /></View>
          {ready && <Btn small kind="tint" title="查看整理好的旅程" style={{ marginBottom: S.m }} onPress={() => { const params = ready; setReady(null); router.push({ pathname: '/trip/form', params }); }} />}
          {!active && <ScrollView horizontal showsHorizontalScrollIndicator={false} role="group" aria-label={tr('可以這樣說')} style={{ marginHorizontal: -S.l }} contentContainerStyle={{ gap: S.s, paddingHorizontal: S.l }}>{EXAMPLES.map((x) => <Pressable key={x} role="button" onPress={() => { setSay(tr(x)); setAsk(true); }} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 14, backgroundColor: c.okSoft, opacity: pressed ? 0.6 : 1 })}><Text style={{ color: c.brand, fontSize: 14, fontWeight: '600' }}>{x}</Text></Pressable>)}</ScrollView>}
          {active && !on && <><Section title="近期旅程" more={bundles.length > 1 ? '全部' : undefined} onMore={() => router.navigate('/trips')} /><TripCard b={active} on={false} tight={small} /></>}
          {!active && <><Section title="推薦目的地" more="看地球" onMore={() => router.navigate('/explore')} /><ScrollView horizontal showsHorizontalScrollIndicator={false} role="list" aria-label={tr('推薦目的地')} style={{ marginHorizontal: -S.l }} contentContainerStyle={{ gap: S.m, paddingHorizontal: S.l }}>{ideas.map((x) => <IdeaCard key={x.name} dest={x.name} name={spotName(x)} sub={landName(x.a ?? '', x.country)} onPress={() => router.navigate({ pathname: '/explore', params: { go: JSON.stringify({ name: x.name, a: x.a, country: x.country, lat: x.lat, lng: x.lng }), at: String(Date.now()) } })} />)}</ScrollView></>}
          <View style={{ marginTop: active ? 0 : S.m, borderRadius: R.l, backgroundColor: c.float, borderWidth: 1, borderColor: c.edge, paddingTop: S.m, paddingBottom: S.s }}><B style={{ paddingHorizontal: S.l }}>{active ? '快速入口' : '快速搜尋'}</B><View style={{ flexDirection: 'row', paddingHorizontal: S.xs }}>
            {QUICK.map(({ k, name, icon: I }) => <Pressable key={k} ref={k === 'globe' ? ball : undefined} role="button" aria-label={tr(name)} onPress={() => (k === 'globe' ? router.navigate('/explore') : openList(k))}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: S.xs, minHeight: 60, opacity: pressed ? 0.6 : 1 })}><I size={22} color={c.brand} /><Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', color: c.ink }}>{name}</Text></Pressable>)}
          </View></View>
          {!active && <Btn small kind="text" icon={Play} title="走一趟示範旅途" style={{ marginTop: S.m, alignSelf: 'center', backgroundColor: c.float, borderWidth: 1, borderColor: c.edge }} busy={busy} onPress={() => guard(() => tour.start())} />}
        </View>
      </ScrollView>
      {ask && <Sheet title="AI 旅遊助理" onClose={() => { setAsk(false); setSay(''); }}><AskBox bare start={said} onGo={() => { setAsk(false); setSay(''); }} onReady={setReady} /></Sheet>}
      <Coach id="home" hold={ask || !!active} hints={[{ at: say, text: '最快的方法：點這裡，說一句想去哪裡、去幾天。', round: 34 }, { at: ball, text: '還沒決定去哪，就點這裡轉一轉地球，選一個國家看看。', round: 24 }]} />
    </View>
  );
}
