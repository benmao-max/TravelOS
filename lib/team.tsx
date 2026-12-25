// 多人共編的同步:看著共編的旅程時,有人改了就馬上換成最新的,並說出是誰改了什麼。
// 雲端會即時通知;連不上通知時,每 20 秒自己問一次。
import { Text } from './Txt';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import type { Bundle, Person, Sync } from '@core/types.ts';
import { tx } from './i18n.ts';
import { BLOCK_INK, KIND } from './meta';
import { letterOf, nameOf, news } from './people.ts';
import { repo } from './repo';
import { useStore } from './store';
import { useC, useToast } from './ui';

type Live = Sync & { at: number };
const live = new Map<string, Live>(), subs = new Set<() => void>(); const tell = () => subs.forEach((f) => f());
const put = (id: string, s: Sync | null) => { if (s) live.set(id, { ...s, at: Date.now() }); else live.delete(id); tell(); };
export const useLive = (id: string | undefined) => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (id ? live.get(id) ?? null : null), () => null);
export const forgetLive = () => { live.clear(); tell(); };


/** 放在看得到共編旅程的畫面。day = 正在看第幾天;busy = 正在拖動或存檔,先不要換掉畫面;always = 還沒有旅伴也要問(等人加入時) */
export function useTeam(b: Bundle | null, day: number | null = null, busy = false, always = false) {
  const { reload } = useStore(), toast = useToast(), focus = useIsFocused(), id = b?.trip.id, on = !!id && focus && !!repo.team && (!!b?.share || always);
  const q = useRef({ rev: 0, day, busy, stale: false, look: () => {} }); Object.assign(q.current, { rev: b?.share?.rev ?? 0, day, busy });
  useEffect(() => {
    const team = repo.team; if (!on || !id || !team) return; let alive = true, going = false, again = false, soon: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      if (going) { again = true; return; } going = true;
      try {
        const old = live.get(id), s = await team.sync(id, q.current.day); if (!alive) return; put(id, s);
        if (!s) { toast('你已經不在這趟旅程了', 'bad'); await reload(); return; }
        const m = old && Date.now() - old.at < 90_000 ? news(old.events, s.events) : null; if (m) toast(m);
        if (s.rev > q.current.rev) { if (q.current.busy) q.current.stale = true; else await reload(); }
      } catch { /* 沒有網路:下一次再問 */ } finally { going = false; if (again && alive) { again = false; look(); } }
    };
    q.current.look = look; look();
    const t = setInterval(look, 20_000), off = team.watch(id, () => { clearTimeout(soon); soon = setTimeout(look, 200); }), s = AppState.addEventListener('change', (x) => { if (x === 'active') look(); });
    return () => { alive = false; q.current.look = () => {}; clearInterval(t); clearTimeout(soon); off(); s.remove(); };
  }, [id, on]);
  const first = useRef(true); useEffect(() => { if (first.current) first.current = false; else q.current.look(); }, [day]);
  useEffect(() => { if (!busy && q.current.stale) { q.current.stale = false; reload(); } }, [busy]);
}

export const here = (p: Person) => p.me || (p.ago !== null && p.ago < 60);
const TINT = [KIND.place.color, KIND.meal.color, KIND.transport.color, KIND.meet.color, KIND.free.color, KIND.split.color];
export function Face({ p, i, size = 40, ring }: { p: Person; i: number; size?: number; ring?: string }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: TINT[i % TINT.length], borderWidth: 2, borderColor: ring ?? 'transparent', alignItems: 'center', justifyContent: 'center' }}><Text raw style={{ color: BLOCK_INK, fontSize: size * 0.4, lineHeight: size * 0.56, fontWeight: '800' }}>{letterOf(nameOf(p))}</Text></View>;
}
/** 右上角的旅伴頭像。綠圈代表現在也開著這趟旅程 */
export function Faces({ b, onPress }: { b: Bundle; onPress: () => void }) {
  const c = useC(), l = useLive(b.trip.id)?.people ?? null, total = (b.share?.others ?? 0) + 1, order = l ? [...l].map((p, i) => ({ p, i })).sort((x, y) => Number(x.p.me) - Number(y.p.me) || Number(here(y.p)) - Number(here(x.p))).slice(0, 3) : [], on = l?.filter((p) => !p.me && here(p)).length ?? 0;
  return <Pressable role="button" aria-label={on ? tx`旅伴，共 ${total} 人，${on} 位旅伴在線上` : tx`旅伴，共 ${total} 人`} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', height: 44, minWidth: 44, borderRadius: 22, paddingHorizontal: 5, backgroundColor: c.float, opacity: pressed ? 0.6 : 1 })}>
    {order.length ? order.map(({ p, i }, k) => <View key={p.id} style={{ marginLeft: k ? -10 : 0, zIndex: 9 - k }}><Face p={p} i={i} size={34} ring={here(p) && !p.me ? c.fill : c.float} /></View>) : null}
    {(!order.length || total > order.length) && <Text raw style={{ color: c.ink, fontSize: 14, fontWeight: '700', paddingHorizontal: 6 }}>{order.length ? `+${total - order.length}` : String(total)}</Text>}
  </Pressable>;
}
