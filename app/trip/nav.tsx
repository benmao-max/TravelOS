// 從任何一站「怎麼去」打開的整頁導航
import { tx } from '@/lib/i18n.ts';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { hasPos, suggestMode } from '@/lib/flow.ts';
import { isDemo, leftAt, pinned, stepsOf, stopOf } from '@/lib/journey.ts';
import { NavView } from '@/lib/live/NavView';
import { PassSheet } from '@/lib/live/PassSheet';
import { placeAt } from '@/lib/trek.ts';
import { useBundle } from '@/lib/store';
import { Empty, Screen, st, TopBar, useC } from '@/lib/ui';

export default function NavScreen() {
  const p = useLocalSearchParams<{ id: string; day?: string; key?: string }>(), b = useBundle(p.id), router = useRouter(), c = useC(), [tap, setTap] = useState(false), steps = b ? stepsOf(b, Number(p.day) || 1) : [], k = steps.findIndex((s) => s.key === p.key), s = steps[k], stop = s ? stopOf(s) : null;
  if (!b || !stop) return <Screen title="導航"><Empty title="找不到這個地點" body="它可能已經從行程移除了。" /></Screen>;
  const to = pinned(b, stop), prev = steps.slice(0, k).reverse().map(leftAt).find((x) => !!x), from = prev ? pinned(b, prev) : null;
  return <View style={{ flex: 1, backgroundColor: c.bg }}><TopBar title={tx`前往 ${to.name}`} onBack={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${b.trip.id}`))} /><View style={[st.wide, { flex: 1 }]}><NavView trip={placeAt(b, Number(p.day) || 1, steps, k)} demo={isDemo(b)} to={to} from={from} mode={hasPos(from) && hasPos(to) ? suggestMode(from, to) : 'walk'} onArrive={() => router.back()} onTap={() => setTap(true)} /></View>{tap && <PassSheet b={{ ...b, trip: placeAt(b, Number(p.day) || 1, steps, k) }} first="tap" onClose={() => setTap(false)} />}</View>;
}
