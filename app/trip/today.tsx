// 今日地圖:旅途中每天第一次打開 App 時出現,用一張大地圖看完今天,再問「準備好了嗎?」
import { join, tx } from '@/lib/i18n.ts';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import X from 'lucide-react-native/icons/x';
import Go from 'lucide-react-native/icons/navigation';
import { shortDate } from '@core/dates.ts';
import { tripOn } from '@core/route.ts';
import { findCity } from '@/data/places.ts';
import { Text } from '@/lib/Txt';
import { BigMap } from '@/lib/live/BigMap';
import { dateOf, dayToday, firstDay, nowAt, stopOf } from '@/lib/journey.ts';
import { quietly } from '@/lib/geocode';
import { whereIs } from '@/lib/locale.ts';
import { BOOKING, iconOf } from '@/lib/meta';
import { useBundle } from '@/lib/store';
import { askJump, callsOf, lengthOf, markAsked, pinsOf, readAsked } from '@/lib/today.ts';
import { Btn, Empty, IconBtn, M, Screen, useC } from '@/lib/ui';
import { useNow } from './live';

const W = 158;
export default function Today() {
  const p = useLocalSearchParams<{ id: string; day?: string; from?: string }>(), b = useBundle(p.id), router = useRouter(), c = useC(), ins = useSafeAreaInsets(), win = useWindowDimensions(), now = useNow(30_000);
  const today = b ? dayToday(b, now) : null, day = Number(p.day) || today || (b ? firstDay(b) : 1), raw = useMemo(() => (b ? callsOf(b, day) : []), [b, day]), [found, setFound] = useState<Record<string, { lat: number; lng: number }>>({}), calls = useMemo(() => raw.map((x) => (x.lat === null && found[x.key] ? { ...x, ...found[x.key] } : x)), [raw, found]), [on, setOn] = useState<string | null>(null), [tall, setTall] = useState(250), strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const path = useMemo(() => calls.flatMap((x) => (x.lat !== null && x.lng !== null ? [{ lat: x.lat, lng: x.lng }] : [])), [calls]);
  const pinned = useMemo(() => pinsOf(calls), [calls]), spots = pinned.spots, atPin = on ? pinned.of[on] ?? null : null;
  const spot = b ? tripOn(b.trip, day) : null, center = useMemo(() => { if (!spot) return null; const t = findCity(spot.destination); return t ? { lat: t.lat, lng: t.lng } : whereIs(spot); }, [spot?.destination, spot?.country]);
  useEffect(() => { // 有地址但沒標點的:用手機的地址服務補上位置(不寫回資料)
    let ok = true; (async () => { for (const x of raw) { if (x.lat !== null || x.step.kind === 'flight') continue; const s = stopOf(x.step); if (!s || (!s.address && x.step.kind !== 'hotel')) continue; const p = await quietly(s.address ?? `${spot?.destination} ${s.name}`); if (!ok) return; if (p) setFound((v) => ({ ...v, [x.key]: p })); } })(); return () => { ok = false; };
  }, [raw]);
  useEffect(() => { if (b && today === day) readAsked().then((v) => { if (v !== 'off') markAsked(`${b.trip.id}|${now.slice(0, 10)}`); }); }, [b?.trip.id, today, day]); // 看過今天的就算問過了;關掉的人不會因此又打開
  useEffect(() => { const k = calls.findIndex((x) => x.key === on); if (k >= 0) strip.current?.scrollTo({ x: Math.max(0, k * (W + 10) - Math.min(640, win.width) / 2 + W / 2 + 16), animated: true }); }, [on]);
  if (!b) return <Screen title="今日地圖"><Empty title="找不到這趟旅程" body="可能已經刪除了。"><Btn title="回到我的旅程" onPress={() => router.replace('/trips')} /></Empty></Screen>;
  const id = b.trip.id, again = p.from === 'live', auto = nowAt(b, now), next = today === day && auto?.day === day ? auto.s.key : null, far = lengthOf(calls), off = calls.filter((x) => x.lat === null && x.step.kind !== 'flight').length, date = dateOf(b, day);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/')), go = (key?: string) => { if (again && router.canGoBack()) { if (key) askJump({ trip: id, day, key }); router.back(); } else router.replace({ pathname: '/trip/live', params: key ? { id, day: String(day), key } : { id } }); };
  const pick = (k: string) => setOn(on === k ? null : k), picked = calls.find((x) => x.key === on), top = Math.max(ins.top, 10);
  return <View style={{ flex: 1, backgroundColor: c.bg }}>
    <View style={{ flex: 1 }}>
      <BigMap spots={spots} path={path} city={spot!.destination} center={center} on={atPin} onPick={(k) => setOn(atPin === k ? null : k)} pad={{ top: top + 62, bottom: tall }} title={tx`第 ${day} 天的地圖，共 ${calls.length} 站`} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, top, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View pointerEvents="none" style={{ flex: 1, alignItems: 'flex-start' }}><View style={{ backgroundColor: c.float, borderRadius: 24, minHeight: 48, paddingHorizontal: 18, paddingVertical: 5, justifyContent: 'center', boxShadow: '0 2px 12px rgba(20,23,21,0.14)', maxWidth: '100%' }}><Text numberOfLines={1} style={{ color: c.ink, fontSize: 16, lineHeight: 21, fontWeight: '800' }}>{tx`第 ${day} 天`}{date ? ` ${shortDate(date)}` : ''}</Text><Text numberOfLines={1} style={{ color: c.mu, fontSize: 13, lineHeight: 17 }}>{b.trip.title}</Text></View></View>
        <View style={{ backgroundColor: c.float, borderRadius: 24, boxShadow: '0 2px 12px rgba(20,23,21,0.14)' }}><IconBtn icon={X} label="關閉地圖" color={c.ink} onPress={close} /></View>
      </View>
    </View>
    <View onLayout={(e) => setTall(Math.round(e.nativeEvent.layout.height))} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 18, paddingBottom: Math.max(ins.bottom, 14), boxShadow: '0 -4px 22px rgba(20,23,21,0.14)', alignItems: 'center' }}><View style={{ width: '100%', maxWidth: 640 }}>
      <View style={{ paddingHorizontal: 18 }}>
        <Text role="heading" style={{ color: c.ink, fontSize: 27, lineHeight: 34, fontWeight: '800' }}>{!calls.length ? '今天沒有安排行程' : again ? '今天的路線' : '準備好了嗎？'}</Text>
        <M style={{ marginTop: 2 }}>{calls.length ? join([tx`今天 ${calls.length} 站`, tx`${calls[0].time} 開始`, far >= 0.5 ? tx`直線合計 ${far.toFixed(1)} 公里` : null], ' · ') : '可以自由逛逛，也可以現在排。'}</M>
      </View>
      {calls.length > 0 && <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>{calls.map((x) => { const hit = x.key === on, I = x.step.item ? iconOf(x.step.item) : BOOKING[x.step.booking!.type].icon; return <Pressable key={x.key} role="button" aria-pressed={hit} aria-label={tx`第 ${x.n} 站，${x.time} ${x.name}`} onPress={() => pick(x.key)} style={{ width: W, minHeight: 84, borderRadius: 22, padding: 13, backgroundColor: hit ? c.accentFill : c.float }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: x.lat === null ? 'transparent' : c.night, borderWidth: x.lat === null ? 1.5 : 0, borderColor: c.mu, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: x.lat === null ? (hit ? c.onAccent : c.mu) : '#FFFFFF', fontSize: 13, fontWeight: '800' }}>{String(x.n)}</Text></View><Text style={{ color: hit ? c.onAccent : c.ink, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{x.time}</Text><View style={{ flex: 1 }} /><I size={17} color={hit ? c.onAccent : c.mu} strokeWidth={2.3} /></View>
        <Text numberOfLines={2} style={{ color: hit ? c.onAccent : c.ink, fontSize: 15, lineHeight: 20, marginTop: 5, fontWeight: x.key === next ? '800' : '500', textDecorationLine: x.done ? 'line-through' : 'none' }}>{x.name}</Text></Pressable>; })}</ScrollView>}
      {off > 0 && <M style={{ paddingHorizontal: 18, marginTop: 8 }}>{tx`${off} 站還沒有標點，地圖上看不到。`}</M>}
      <View style={{ paddingHorizontal: 16, marginTop: 14, flexDirection: 'row', gap: 10 }}>
        {!calls.length ? <><Btn kind="soft" style={{ flex: 1 }} title="自由逛逛" onPress={close} /><Btn style={{ flex: 1 }} title="安排今天" onPress={() => router.replace({ pathname: '/trip/canvas', params: { id, day: String(day) } })} /></>
          : picked ? <Btn style={{ flex: 1 }} title={tx`看${picked.name}`} onPress={() => go(picked.key)} />
          : again ? <Btn style={{ flex: 1 }} title="回到旅行模式" onPress={close} />
          : <><Btn kind="soft" title="晚點再說" onPress={close} /><Btn style={{ flex: 1 }} icon={Go} title={win.width < 360 ? '出發' : '準備好了，出發'} onPress={() => go()} /></>}
      </View>
    </View></View>
  </View>;
}
