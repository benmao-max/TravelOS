// 航線小地球:拖動可以看不同角度
import { tr } from '../i18n.ts';
import { useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, View } from 'react-native';
import { between, dragBy, type LL, type View as V } from '../globe.ts';
import { GlobeArt } from '../GlobeView';
import { km } from '../timeline.ts';
export function Globe3({ from, to, at, pos, w, h }: { from: LL; to: LL; at: number; pos: LL | null; w: number; h: number }) {
  const span = Math.max(0.035, km(from, to) / 6371), base = Math.min(w, h) / 2 - 14, first = useMemo<V>(() => ({ ...between(from, to, 0.5), k: Math.max(base, Math.min(base * 14, (Math.min(w * 0.72, h * 0.95) / 2) / Math.sin(Math.min(span / 2, 1.4)))) }), [from.lat, from.lng, to.lat, to.lng, w, h]);
  const [, more] = useState(0), [v, setV] = useState(first), was = useRef(v), cur = useRef(v); cur.current = v; const seen = useRef(first); if (seen.current !== first) { seen.current = first; setV(first); }
  const p = useRef(PanResponder.create({ onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy), onPanResponderTerminationRequest: () => false, onPanResponderGrant: () => { was.current = cur.current; }, onPanResponderMove: (_e, g) => setV(dragBy(was.current, g.dx, g.dy * 0.6)) })).current;
  return <View {...p.panHandlers} role="img" aria-label={tr('航線地圖')} style={[{ width: w, height: h }, Platform.OS === 'web' ? ({ touchAction: 'pan-y', userSelect: 'none' } as object) : null]}><GlobeArt v={v} w={w} h={h} base={base} onMore={() => more((n) => n + 1)} arc={{ from, to, at, pos }} /></View>;
}
