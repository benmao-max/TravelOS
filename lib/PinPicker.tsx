// 選位置:輸入地址、從景點挑、貼 Google 地圖連結,或直接在地圖上標點
import { Text } from './Txt';
import { tr, tx } from './i18n.ts';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import Search from 'lucide-react-native/icons/search';
import Locate from 'lucide-react-native/icons/locate-fixed';
import { findCity, PLACES, placesOf } from '../data/places.ts';
import { coordsIn, hasPos } from './flow.ts';
import { canLocate, describe, here, searchAddress, type Hit } from './geocode';
import { whereIs } from './locale.ts';
import { MAP_NOTE, PinMap, type Mark } from './PinMap';
import { km } from './timeline.ts';
import { Btn, Field, FullSheet, IconBtn, M, Row, useC, useToast } from './ui';

export type Pin = { lat: number | null; lng: number | null; address: string };
export function PinPicker({ city, home, value, near, extra, onClose, onPick }: { city: string; home?: { lat: number; lng: number } | null; value: Pin; near?: { lat: number | null; lng: number | null } | null; extra?: Mark[]; onClose: () => void; onPick: (p: Pin & { name: string | null }) => void }) {
  const c = useC(), toast = useToast(), town = findCity(city);
  const start = hasPos(value) ? { lat: value.lat, lng: value.lng } : hasPos(near) ? { lat: near.lat, lng: near.lng } : home ?? whereIs(city) ?? { lat: 25.04, lng: 121.55 };
  const marks: Mark[] = [...(town ? placesOf(town.name) : []), ...(extra ?? [])].filter((m, i, a) => a.findIndex((x) => x.name === m.name) === i);
  const [q, setQ] = useState(''), [hits, setHits] = useState<Hit[] | null>(null), [busy, setBusy] = useState(false), [focus, setFocus] = useState<{ lat: number; lng: number; k: number } | null>(null);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(hasPos(value) ? start : null), [addr, setAddr] = useState(value.address), [name, setName] = useState<string | null>(null);
  const typed = useRef(!!value.address), [chosen, setChosen] = useState(hasPos(value)), seq = useRef(0), jump = useRef<{ lat: number; lng: number } | null>(null);
  useEffect(() => () => { seq.current++; }, []);

  const nearest = (p: { lat: number; lng: number }) => { const m = marks.map((x) => ({ x, d: km(p, x) })).sort((a, b) => a.d - b.d)[0]; return !m || m.d > 3 ? null : m.d < 0.06 ? m.x.name : tx`${m.x.name}附近（約 ${m.d < 1 ? tx`${Math.round(m.d * 20) * 50} 公尺` : tx`${m.d.toFixed(1)} 公里`}）`; };
  function moved(lat: number, lng: number) {
    const p = { lat, lng }; setPos(p);
    if (jump.current && km(jump.current, p) < 0.03) { jump.current = null; return; } // 剛從搜尋結果跳過來,保留搜尋的名稱
    setChosen(true); setName(null); if (typed.current) return; // 使用者自己寫的說明不覆蓋
    setAddr(nearest(p) ?? '');
    const n = ++seq.current; // 停下來才查地址,避免移動中一直查
    setTimeout(() => { if (n === seq.current) describe(lat, lng).then((a) => { if (a && n === seq.current && !typed.current) setAddr(a); }).catch(() => {}); }, 500);
  }
  function jumpTo(h: Hit) { seq.current++; jump.current = h; setHits(null); setQ(''); setName(h.name); setAddr(h.name); typed.current = false; setChosen(true); setPos({ lat: h.lat, lng: h.lng }); setFocus({ lat: h.lat, lng: h.lng, k: Date.now() }); }
  async function search() {
    const t = q.trim(); if (!t) return;
    const xy = coordsIn(t); if (xy) return jumpTo({ name: nearest(xy) ?? '標記的位置', ...xy });
    if (/^https?:/.test(t)) return toast('短網址讀不到座標。在 Google 地圖長按那個位置，複製出現的數字座標再貼過來', 'bad');
    // 其他城市的景點只列出來讓使用者選,不自動跳過去
    const own = PLACES.filter((p) => (p.city === town?.name ? p.name.includes(t) || t.includes(p.name) || tr(p.name).toLowerCase().includes(t.toLowerCase()) : p.name === t || tr(p.name).toLowerCase() === t.toLowerCase())).slice(0, 5).map((p) => ({ name: p.name, lat: p.lat, lng: p.lng, city: p.city }));
    setBusy(true);
    try {
      const far = await searchAddress(t.includes(city) ? t : `${city} ${t}`).catch((e) => { if (!own.length) toast(e.message && /[一-龥]/.test(e.message) ? e.message : '查地址失敗，請檢查網路，或直接移動地圖標點', 'bad'); return []; });
      const all = [...own, ...far.map((h) => ({ ...h, name: t }))]; all.length === 1 && (!own.length || own[0].city === town?.name) ? jumpTo(all[0]) : setHits(all);
    }
    finally { setBusy(false); }
  }
  return (
    <FullSheet title="選擇位置" onClose={onClose}>
      <Row style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <TextInput aria-label={tr('搜尋地址或景點')} value={q} onChangeText={(v) => { setQ(v); setHits(null); }} onSubmitEditing={search} returnKeyType="search" placeholder={tr('輸入地址、景點，或貼 Google 地圖連結')} placeholderTextColor={c.mu} style={{ flex: 1, minWidth: 0, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.float, color: c.ink, paddingHorizontal: 14, fontSize: 16 }} />
        {busy ? <View style={{ width: 44, alignItems: 'center' }}><ActivityIndicator color={c.brand} /></View> : <IconBtn icon={Search} label="搜尋" color={c.brand} onPress={search} />}
        {canLocate && <IconBtn icon={Locate} label="用目前位置" color={c.brand} onPress={() => { setBusy(true); here().then((p) => { setFocus({ ...p, k: Date.now() }); moved(p.lat, p.lng); }).catch((e) => toast(e.message, 'bad')).finally(() => setBusy(false)); }} />}
      </Row>
      {hits && <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 230, flexGrow: 0, paddingHorizontal: 16 }}>
        {hits.map((h, i) => <Pressable key={i} role="button" onPress={() => jumpTo(h)} style={{ minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: c.line }}><Text style={{ fontSize: 16, color: c.ink }}>{h.name}</Text><M>{(nearest(h) === h.name ? PLACES.find((x) => x.name === h.name)?.blurb : nearest(h)) ?? `${h.lat.toFixed(4)}, ${h.lng.toFixed(4)}`}</M></Pressable>)}
        {!hits.length && <M style={{ paddingVertical: 12 }}>{canLocate ? '找不到這個地址，換個寫法，或直接移動地圖標點。' : '試用版只找得到內建景點。可以直接在地圖上標點，或貼上座標。'}</M>}
      </ScrollView>}
      <PinMap start={start} focus={focus} marks={marks} onMove={moved} />
      <View style={{ padding: 16, paddingBottom: 24, backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }}>
        <M style={{ marginBottom: 8 }}>{chosen ? MAP_NOTE : tx`先搜尋或移動地圖，把圖釘對準位置。${canLocate ? '' : '（試用版是示意地圖）'}`}</M>
        <Field label="地址或說明" value={addr} onChangeText={(v) => { typed.current = true; setAddr(v); }} maxLength={120} placeholder={tr('例：雷門正前方')} />
        <Row><Btn kind="soft" title="只存文字" disabled={!addr.trim()} onPress={() => onPick({ lat: null, lng: null, address: addr.trim(), name })} /><Btn style={{ flex: 1 }} title="用圖釘的位置" disabled={!chosen} onPress={() => { const p = pos ?? start; onPick({ ...p, address: addr.trim(), name }); }} /></Row>
      </View>
    </FullSheet>
  );
}
