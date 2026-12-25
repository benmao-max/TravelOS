import { lang, tr } from '@/lib/i18n.ts';
import { useMemo, useRef } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { Tabs, useSegments } from 'expo-router';
import House from 'lucide-react-native/icons/house';
import Compass from 'lucide-react-native/icons/compass';
import Calendar from 'lucide-react-native/icons/calendar-days';
import Ticket from 'lucide-react-native/icons/ticket';
import User from 'lucide-react-native/icons/user-round';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlobeHost, TAB_H, type Tab } from '@/lib/GlobeView';
import { useLang } from '@/lib/Txt';
import { useStore } from '@/lib/store';
import { full, guessHome } from '@/lib/trek.ts';
import { FLOAT, useC, type IconT } from '@/lib/ui';

// 白色浮動導覽列:現在這一頁是綠色
const icon = (I: IconT, on: string) => ({ color, focused }: { color: any; focused: boolean }) => <View style={{ width: 46, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? on : 'transparent' }}><I size={21} color={color} strokeWidth={focused ? 2.5 : 2} /></View>;
export default function TabsLayout() {
  useLang(); const c = useC(), ins = useSafeAreaInsets(), slim = useWindowDimensions().width < 380; // 窄螢幕:字小一點,日文和英文才不會被截掉
  const seg = useSegments() as string[], tab = seg[0] === '(tabs)' ? ((seg[1] ?? 'index') as Tab) : null; // 地球在五個分頁的最底層,只有「探索」可以轉
  const { profile } = useStore(), home = useMemo(() => { const h = profile.home ? full(profile.home) : guessHome(); return h.lat !== null && h.lng !== null ? { lat: h.lat, lng: h.lng } : null; }, [profile.home?.name]);
  const at = useRef<Tab>('index'); if (tab) at.current = tab; // 分頁是透明的:手機會自動收起沒在看的分頁,網頁版要自己藏
  return (
    <GlobeHost tab={tab} home={home}><Tabs screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: c.brand, tabBarInactiveTintColor: c.mu, tabBarStyle: { backgroundColor: 'rgba(255,255,255,0.9)', ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(16px)' } as object) : null), borderTopWidth: 1, borderWidth: 1, borderColor: c.edge, borderTopColor: c.edge, ...FLOAT, borderRadius: 34, marginHorizontal: 10, marginBottom: Math.max(ins.bottom, 10), height: TAB_H, paddingTop: 6, paddingBottom: 8, elevation: 0 }, tabBarIconStyle: { height: 32, width: 46 }, tabBarItemStyle: { paddingHorizontal: slim ? 0 : 5 }, tabBarLabelStyle: { fontSize: !slim ? 12 : lang() === 'ja' ? 10 : 11, lineHeight: 18, fontWeight: '600' }, tabBarLabelPosition: 'below-icon', sceneStyle: { backgroundColor: 'transparent', ...(Platform.OS === 'web' && route.name !== at.current ? ({ visibility: 'hidden' } as object) : null) } })}>
      <Tabs.Screen name="index" options={{ title: tr('首頁'), tabBarIcon: icon(House, c.okSoft) }} />
      <Tabs.Screen name="explore" options={{ title: tr('探索'), tabBarIcon: icon(Compass, c.okSoft) }} />
      <Tabs.Screen name="trips" options={{ title: tr('旅程'), tabBarIcon: icon(Calendar, c.okSoft) }} />
      <Tabs.Screen name="orders" options={{ title: tr('訂單'), tabBarIcon: icon(Ticket, c.okSoft) }} />
      <Tabs.Screen name="me" options={{ title: tr('我的'), tabBarIcon: icon(User, c.okSoft) }} />
    </Tabs></GlobeHost>
  );
}
