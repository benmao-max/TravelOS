import { Text } from './Txt';
import { tr, tx } from './i18n.ts';
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ComponentType, type ReactNode } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation, useRouter } from 'expo-router';
import { useDemo } from './demo/state.ts';
import { isGhost, tapAllowed } from './useDirty';
import { addDays, isDate, isTime, monthCells, shortDate, todayStr, weekNames, yearMonth } from '@core/dates.ts';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import X from 'lucide-react-native/icons/x';

// ---------- 設計規範:改外觀先改這裡 ----------
/** 色彩。白與灰佔八成以上;綠是「可以按、已選取」;黃只給提醒。
 *  bg 頁面底、card 卡片、float 浮在底色/地球/地圖上的白面、soft 卡片裡外都看得到的灰填色、edge 卡片細邊 */
const LIGHT = { bg: '#F1F3F0', card: '#FFFFFF', float: '#FFFFFF', soft: '#E6EAE6', edge: '#E1E6E1', ink: '#202522', mu: '#59615B', line: '#DCE1DC', brand: '#1F6A42', fill: '#287A50', onFill: '#FFFFFF', accent: '#7A5200', accentFill: '#E8B84A', onAccent: '#202522', accentSoft: '#FBF1D9', ok: '#1F6A42', okSoft: '#E0EFE5', warn: '#8A4B00', warnSoft: '#FBEBD0', bad: '#B3362A', badFill: '#B3362A', night: '#1B201D', onNight: '#D9DDDA' };
/** 圓角:s 小圖示格、m 輸入框與小格、l 卡片、xl 底部面板與大輸入列、pill 按鈕 */
export const R = { s: 12, m: 16, l: 22, xl: 28, pill: 999 } as const;
/** 間距以 4 為單位 */
export const S = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
/** 陰影只給浮在地球、地圖或內容上面的東西;放在頁面裡的卡片只用細邊 */
export const FLOAT = { boxShadow: '0 1px 2px rgba(27,32,29,0.06), 0 6px 20px rgba(27,32,29,0.09)' } as const;
export type Theme = typeof LIGHT;
const ThemeCtx = createContext<Theme>(LIGHT);
export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => { if (Platform.OS === 'web') { document.body.style.background = LIGHT.bg; document.documentElement.style.colorScheme = 'light'; } }, []);
  return <ThemeCtx.Provider value={LIGHT}>{children}</ThemeCtx.Provider>;
}
export const useC = () => useContext(ThemeCtx);

/** Android 15 起全螢幕顯示,系統不再自動把畫面推高,兩個平台都要自己讓開鍵盤 */
export const KB = Platform.OS === 'web' ? undefined : ('padding' as const);
export type IconT = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

// ---------- 文字 ----------
type TP = { children: ReactNode; style?: StyleProp<TextStyle>; lines?: number };
const mk = (size: number, weight: TextStyle['fontWeight'], lh: number, color: 'ink' | 'mu', heading = false) => ({ children, style, lines }: TP) => {
  const c = useC();
  return <Text role={heading ? 'heading' : undefined} numberOfLines={lines} style={[{ fontSize: size, fontWeight: weight, lineHeight: lh, color: c[color] }, style]}>{children}</Text>;
};
export const H1 = mk(29, '700', 37, 'ink', true);
export const H2 = mk(18, '700', 26, 'ink', true);
export const T = mk(16, '400', 24, 'ink');
export const B = mk(16, '600', 24, 'ink');
export const M = mk(14, '400', 21, 'mu');

// ---------- 版面 ----------
export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  const c = useC(), ins = useSafeAreaInsets();
  return <View style={{ paddingTop: ins.top, backgroundColor: c.bg }}><View style={[st.wide, { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: onBack ? 12 : 16, gap: onBack ? 10 : 0 }]}>
    {onBack && <IconBtn round icon={ChevronLeft} label="返回" color={c.ink} onPress={onBack} />}
    <Text role="heading" numberOfLines={1} style={{ flex: 1, fontSize: 19, fontWeight: '700', color: c.ink }}>{title}</Text>{right}
  </View></View>;
}
export function Screen({ children, title, back = true, pad = true, footer, right, dirty, over, clear }: { dirty?: boolean; /** 不畫底色,看得到後面的地球(分頁用) */ clear?: boolean; /** 蓋在整個畫面上的東西(第一次使用的提示) */ over?: ReactNode; children: ReactNode; title?: string; back?: boolean; pad?: boolean; footer?: ReactNode; right?: ReactNode }) {
  const c = useC(), ins = useSafeAreaInsets(), router = useRouter();
  const { ask } = useContext(ApiCtx), focused = useIsFocused();
  const sc = useRef<ComponentRef<typeof ScrollView>>(null), off = useRef(0), [locked, setLocked] = useState(false);
  const dim = useRef({ content: 0, view: 0 });
  const [scroll] = useState(() => ({ lock: setLocked, y: () => off.current, by: (d: number) => { off.current = Math.max(0, Math.min(off.current + d, Math.max(0, dim.current.content - dim.current.view))); sc.current?.scrollTo({ y: off.current, animated: false }); } }));
  const nav = useNavigation();
  useEffect(() => { nav.setOptions({ gestureEnabled: !dirty }); }, [nav, dirty]); // 有未存內容時,iOS 滑動返回不會直接丟掉
  const goBack = async () => {
    if (dirty && !(await ask({ title: '還沒儲存', body: '離開後，剛才輸入的內容不會保留。', yes: '離開', no: '繼續編輯' }))) return;
    router.canGoBack() ? router.back() : router.replace('/');
  };
  useEffect(() => { // Android 實體返回鍵也走同一個確認
    if (!dirty || !focused || Platform.OS !== 'android') return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => h.remove();
  });
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: clear ? 'transparent' : c.bg }} behavior={KB}>
      {title !== undefined && <TopBar title={title} onBack={back ? goBack : undefined} right={right} />}
      <ScrollView ref={sc} onContentSizeChange={(_w, h) => { dim.current.content = h; }} onLayout={(e) => { dim.current.view = e.nativeEvent.layout.height; }} scrollEnabled={!locked} scrollEventThrottle={16} onScroll={(e) => { off.current = e.nativeEvent.contentOffset.y; }} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[st.wide, { paddingBottom: footer ? 24 : 40 + ins.bottom }, pad && { padding: 16 }]}><ScrollCtx.Provider value={scroll}>{children}</ScrollCtx.Provider></ScrollView>
      {footer && <View style={{ backgroundColor: c.bg, paddingBottom: Math.max(ins.bottom, 12), paddingTop: 12 }}><View style={[st.wide, { paddingHorizontal: 16 }]}>{footer}</View></View>}{over}
    </KeyboardAvoidingView>
  );
}
/** 拖曳積木時用:暫停頁面捲動,並在靠近邊緣時自動捲 */
export const ScrollCtx = createContext<{ lock: (v: boolean) => void; by: (dy: number) => void; y: () => number }>({ lock: () => {}, by: () => {}, y: () => 0 });
/** 示範旅途的操作列。全頁面板會蓋住整個畫面,所以裡面也要放一份 */
export const SlotCtx = createContext<ReactNode>(null);
/** 真正的上方安全距離。示範旅途進行時,畫面裡量到的是 0(操作列已經讓開了) */
export const TopCtx = createContext(0);
/** 全頁面板:內容自己處理手勢(例如地圖),不包在捲動區裡 */
export function FullSheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const c = useC(), ins = useSafeAreaInsets(), { layer } = useContext(ApiCtx), level = useContext(LevelCtx) + 1, slot = useContext(SlotCtx);
  useEffect(() => { layer(1); return () => layer(-1); }, [layer]);
  return (
    <Modal visible transparent={Platform.OS === 'web'} animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}><LevelCtx.Provider value={level}>
      <KeyboardAvoidingView behavior={KB} style={{ flex: 1, backgroundColor: c.bg, paddingTop: slot ? 0 : ins.top, paddingBottom: ins.bottom }}>{slot}
        <View role="dialog" aria-label={tr(title)} style={[st.wide, { flex: 1 }]}>
          <Row style={{ paddingLeft: 16, paddingRight: 4, minHeight: 52 }}><H2 lines={1} style={{ flex: 1 }}>{title}</H2><IconBtn icon={X} label="關閉" onPress={onClose} /></Row>
          {children}
        </View>
      </KeyboardAvoidingView><DialogHost /></LevelCtx.Provider>
    </Modal>
  );
}
export function Card({ children, style, onPress, label }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  const c = useC();
  const s = [{ backgroundColor: c.card, borderRadius: R.l, padding: 18, marginBottom: S.m, borderWidth: 1, borderColor: c.edge }, style];
  return onPress ? <Pressable role="button" aria-label={tr(label)} onPress={() => { if (tapAllowed()) onPress(); }} style={({ pressed }) => [s, pressed && { opacity: 0.75 }]}>{children}</Pressable> : <View style={s}>{children}</View>;
}
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
export const Gap = ({ h = 12 }: { h?: number }) => <View style={{ height: h }} />;

type BtnP = { title: string; onPress?: () => void; kind?: 'main' | 'tint' | 'soft' | 'text' | 'bad' | 'danger'; icon?: IconT; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean };
export function Btn({ title, onPress, kind = 'main', icon: I, busy, disabled, style, small }: BtnP) {
  const c = useC(), api = useContext(ApiCtx);
  const bg = { main: c.fill, tint: c.okSoft, soft: c.soft, text: 'transparent', bad: 'transparent', danger: c.badFill }[kind];
  const fg = { main: c.onFill, tint: c.brand, soft: c.ink, text: c.brand, bad: c.bad, danger: c.onFill }[kind];
  return (
    <Pressable role="button" aria-disabled={busy || disabled} disabled={busy || disabled} onPress={() => { if (!tapAllowed()) return; api.clearBad(); onPress?.(); }}
      style={({ pressed }) => [{ minHeight: small ? 44 : 52, borderRadius: 26, paddingHorizontal: small ? 16 : 20, paddingVertical: 8, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : I ? <I size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: small ? 15 : 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 }}>{title}</Text>
    </Pressable>
  );
}
/** 外部連結。網頁上必須是真正的 <a>，否則在嵌入環境會被瀏覽器擋下 */
export function LinkBtn({ title, url, icon: I, kind = 'soft', style, small }: { title: string; url: string; icon?: IconT; kind?: 'main' | 'soft' | 'tint' | 'text'; style?: ViewStyle; small?: boolean }) {
  const c = useC(), toast = useToast();
  const bg = { main: c.fill, tint: c.okSoft, soft: c.soft, text: 'transparent' }[kind], fg = { main: c.onFill, tint: c.brand, soft: c.ink, text: c.brand }[kind];
  if (Platform.OS === 'web') return createElement('a', { href: url, target: '_blank', rel: 'noopener noreferrer', onClick: (e: { preventDefault(): void }) => { if (!tapAllowed()) e.preventDefault(); }, style: { display: 'flex', boxSizing: 'border-box', minHeight: small ? 44 : 52, alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 26, padding: '8px 18px', background: bg, color: fg, fontSize: small ? 15 : 16, fontWeight: 700, textDecoration: 'none', fontFamily: 'inherit', textAlign: 'center', ...(style as object) } }, I ? <I key="i" size={18} color={fg} /> : null, tr(title));
  return <Btn title={title} icon={I} kind={kind} small={small} style={style} onPress={() => { Linking.openURL(url).catch(() => toast('無法開啟連結', 'bad')); }} />;
}
/** round:浮在底色或地球上的圓形白鈕 */
export function IconBtn({ icon: I, label, onPress, color, disabled, round }: { icon: IconT; label: string; onPress: () => void; color?: string; disabled?: boolean; round?: boolean }) {
  const c = useC();
  return <Pressable role="button" aria-label={tr(label)} disabled={disabled} aria-disabled={disabled} onPress={() => { if (tapAllowed()) onPress(); }} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, ...(round ? { backgroundColor: c.float, borderWidth: 1, borderColor: c.edge } : null), alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : pressed ? 0.5 : 1 })}><I size={20} color={color ?? c.mu} /></Pressable>;
}
export function Tag({ text, tone = 'soft' }: { text: string; tone?: 'soft' | 'ok' | 'tint' | 'warn' | 'accent' }) {
  const c = useC();
  const [bg, fg] = { soft: [c.soft, c.ink], ok: [c.fill, c.onFill], tint: [c.okSoft, c.brand], warn: [c.warnSoft, c.warn], accent: [c.accentFill, c.onAccent] }[tone];
  return <View style={{ backgroundColor: bg, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 4, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontSize: 13, fontWeight: '700', lineHeight: 19 }}>{text}</Text></View>;
}
/** 網頁鍵盤操作:選項類元件要能用空白鍵切換 */
export const space = (f: () => void): object => (Platform.OS === 'web' ? { onKeyDown: (e: any) => { if (e.key === ' ') { e.preventDefault(); f(); } } } : {});
export function Chips<K extends string>({ items, value, onChange, label, scroll, raw }: { items: readonly (readonly [K, string])[]; value: K | K[]; onChange: (k: K) => void; label: string; scroll?: boolean; raw?: boolean }) {
  const c = useC();
  const multi = Array.isArray(value);
  const body = items.map(([k, l]) => {
    const on = multi ? value.includes(k) : value === k;
    return <Pressable key={k} role={multi ? 'checkbox' : 'radio'} aria-checked={on} onPress={(e) => { if (!isGhost(e)) onChange(k); }} {...space(() => onChange(k))} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: on ? c.fill : c.edge, backgroundColor: on ? c.okSoft : c.float }}><Text style={{ color: on ? c.brand : c.ink, fontSize: 15, fontWeight: on ? '700' : '500' }} raw={raw}>{l}</Text></Pressable>;
  });
  return scroll
    ? <ScrollView horizontal showsHorizontalScrollIndicator={false} role={multi ? 'group' : 'radiogroup'} aria-label={tr(label)} style={{ marginHorizontal: -16, marginBottom: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>{body}</ScrollView>
    : <View role={multi ? 'group' : 'radiogroup'} aria-label={tr(label)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>{body}</View>;
}
export const Label = ({ children }: { children: ReactNode }) => { const c = useC(); return <Text style={{ color: c.ink, fontSize: 15, fontWeight: '600', marginBottom: 6 }}>{children}</Text>; };
export function Field({ label, hint, error, style, ...p }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const c = useC();
  return (
    <View style={{ marginBottom: 16 }}>
      <Label>{label}</Label>
      <TextInput aria-label={tr(label)} placeholderTextColor={c.mu} {...p} style={[{ minHeight: 48, borderWidth: 1, borderColor: error ? c.bad : c.line, borderRadius: R.m, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, color: c.ink, backgroundColor: c.card }, p.multiline && { minHeight: 88, textAlignVertical: 'top' }, style]} />
      {error ? <Text role="alert" style={{ color: c.bad, fontSize: 14, marginTop: 4 }}>{error}</Text> : hint ? <M style={{ marginTop: 4 }}>{hint}</M> : null}
    </View>
  );
}
/** 時間欄位：輸入 930 或 0930 會自動變成 09:30 */
export function fixTime(v: string): string | null {
  const s = v.normalize('NFKC').trim(); if (!s) return '';
  const m = s.match(/^(\d{1,2}):?(\d{2})$/) ?? s.match(/^(\d{1,2})()$/); if (!m) return null;
  const t = `${m[1].padStart(2, '0')}:${m[2] || '00'}`;
  return isTime(t) ? t : null;
}
export const TimeField = ({ label, value, onChange, error, hint }: { label: string; value: string; onChange: (v: string) => void; error?: string | null; hint?: string }) =>
  <Field label={label} value={value} error={error} hint={hint} onChangeText={onChange} onBlur={() => { const t = fixTime(value); if (t !== null) onChange(t); }} placeholder={tr('例：14:30')} keyboardType={Platform.OS === 'web' ? 'default' : 'numbers-and-punctuation'} inputMode="text" maxLength={5} />;

export function Bar({ pct, color, height = 8 }: { pct: number; color?: string; height?: number }) {
  const c = useC();
  return <View style={{ height, borderRadius: height, backgroundColor: c.line, overflow: 'hidden' }}><View style={{ height, borderRadius: height, width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: color ?? c.fill }} /></View>;
}
export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return <Card style={{ paddingVertical: 24 }}><H2>{title}</H2><M style={{ marginTop: 4, marginBottom: children ? 16 : 0, fontSize: 15 }}>{body}</M>{children}</Card>;
}
export const Loading = () => { const c = useC(); return <View style={{ flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.brand} size="large" /></View>; };

// ---------- 日期選擇（純 JS,iOS / Android / 網頁外觀一致） ----------
export function DateField({ label, value, onChange, min, max, error, focus }: { label: string; value: string | null; onChange: (v: string | null) => void; min?: string; max?: string; error?: string | null; focus?: string | null }) {
  const c = useC();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: 16, flex: 1, minWidth: 140 }}>
      <Label>{label}</Label>
      <Pressable role="button" aria-label={tx`${label}：${value ?? '尚未選擇'}`} onPress={() => setOpen(true)} style={{ minHeight: 48, borderWidth: 1, borderColor: error ? c.bad : c.line, borderRadius: R.m, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.card }}>
        <CalendarDays size={18} color={c.mu} /><Text style={{ fontSize: 16, color: value ? c.ink : c.mu }}>{value ? shortDate(value) : '選擇日期'}</Text>
      </Pressable>
      {error && <Text role="alert" style={{ color: c.bad, fontSize: 14, marginTop: 4 }}>{error}</Text>}
      {open && <DateSheet label={label} value={value} start={value ?? focus ?? min ?? todayStr()} min={min} max={max} onClose={() => setOpen(false)} onPick={(d) => { onChange(d); setOpen(false); }} />}
    </View>
  );
}
function DateSheet({ label, value, start, min, max, onClose, onPick }: { label: string; value: string | null; start: string; min?: string; max?: string; onClose: () => void; onPick: (d: string | null) => void }) {
  const c = useC();
  const [first, setFirst] = useState(start.slice(0, 8) + '01');
  const move = (n: number) => setFirst(addDays(first, n > 0 ? 32 : -1).slice(0, 8) + '01');
  const cells = monthCells(first, 6);
  const today = todayStr();
  return (
    <Sheet title={label} onClose={onClose}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <IconBtn icon={ChevronLeft} label="上個月" onPress={() => move(-1)} disabled={!!min && first <= min} /><B>{yearMonth(first)}</B><IconBtn icon={ChevronRight} label="下個月" onPress={() => move(1)} disabled={!!max && addDays(first, 32).slice(0, 8) + '01' > max} />
      </Row>
      <View style={{ flexDirection: 'row' }}>{weekNames().map((d, i) => <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: c.mu, fontSize: 13 }}>{d}</Text>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (!d) return <View key={i} style={{ width: '14.28%', height: 44 }} />;
          const off = (min && d < min) || (max && d > max), on = d === value;
          return <Pressable key={d} role="button" aria-label={tr(d)} aria-selected={on} disabled={!!off} aria-disabled={!!off} onPress={() => isDate(d) && onPick(d)} style={{ width: '14.28%', height: 44, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.fill : 'transparent', borderWidth: d === today && !on ? 1 : 0, borderColor: c.brand }}><Text style={{ fontSize: 16, color: on ? c.onFill : off ? c.line : c.ink }}>{Number(d.slice(8))}</Text></View></Pressable>;
        })}
      </View>
      {value && <Btn kind="text" title="清除日期" onPress={() => onPick(null)} />}
    </Sheet>
  );
}

// ---------- 底部面板、確認視窗、提示訊息 ----------
export function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const c = useC(), ins = useSafeAreaInsets();
  const { layer } = useContext(ApiCtx), level = useContext(LevelCtx) + 1;
  useEffect(() => { layer(1); return () => layer(-1); }, [layer]);
  return (
    <Modal transparent visible animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={onClose}><LevelCtx.Provider value={level}>
      <KeyboardAvoidingView behavior={KB} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable aria-label={tr('關閉')} tabIndex={-1} onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,23,21,0.45)' }]} />
        <View role="dialog" aria-label={tr(title)} style={[st.wide, { flexShrink: 1, maxHeight: '90%', backgroundColor: c.card, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl }]}>
          <Row style={{ paddingLeft: 16, paddingRight: 4, paddingTop: 8 }}><H2 style={{ flex: 1 }}>{title}</H2><IconBtn icon={X} label="關閉" onPress={onClose} /></Row>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 20 + ins.bottom }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
      <DialogHost /></LevelCtx.Provider>
    </Modal>
  );
}
type Ask = { title: string; body?: string; yes: string; no?: string; bad?: boolean };
type Q = Ask & { done: (v: boolean) => void };
const ApiCtx = createContext<{ ask: (a: Ask) => Promise<boolean>; toast: (m: string, tone?: 'ok' | 'bad') => void; layer: (d: 1 | -1) => void; clearBad: () => void }>(null as any);
const HostCtx = createContext<{ q: Q | null; msg: { m: string; tone: 'ok' | 'bad' } | null; top: number; end: (v: boolean) => void }>(null as any);
export const useAsk = () => useContext(ApiCtx).ask;
export const useToast = () => useContext(ApiCtx).toast;
const LevelCtx = createContext(0);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [q, setQ] = useState<Q | null>(null), [top, setTop] = useState(0);
  const [msg, setMsg] = useState<{ m: string; tone: 'ok' | 'bad' } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [api] = useState(() => ({
    toast: (m: string, tone: 'ok' | 'bad' = 'ok') => { clearTimeout(timer.current); setMsg({ m, tone }); timer.current = setTimeout(() => setMsg(null), tone === 'bad' ? 6000 : 2500); },
    ask: (a: Ask) => new Promise<boolean>((done) => setQ((old) => { old?.done(false); return { ...a, done }; })),
    clearBad: () => setMsg((x) => (x?.tone === 'bad' ? null : x)),
    layer: (d: 1 | -1) => setTop((n) => n + d),
  }));
  const end = (v: boolean) => { q?.done(v); setQ(null); };
  return <ApiCtx.Provider value={api}><HostCtx.Provider value={{ q, msg, top, end }}>{children}<DialogHost /></HostCtx.Provider></ApiCtx.Provider>;
}
/** iOS 同一時間只能由最上層的視窗再開視窗,所以每個面板裡都放一個 Host,只有最上層那個負責顯示 */
function DialogHost() {
  const c = useC(), ins = useSafeAreaInsets(), { q, msg, top, end } = useContext(HostCtx), level = useContext(LevelCtx), demo = useDemo().on, real = useContext(TopCtx);
  if (level !== top) return null;
  return <>
    {msg && <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, top: Math.max(ins.top, real) + (demo ? 118 : 60), alignItems: 'center' }}><View role="alert" style={{ backgroundColor: msg.tone === 'bad' ? c.badFill : c.ink, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 480 }}><Text style={{ color: c.onFill, fontWeight: '600', fontSize: 15, lineHeight: 22 }}>{msg.m}</Text></View></View>}
    {q && <Modal transparent visible animationType={Platform.OS === 'web' ? 'none' : 'fade'} onRequestClose={() => end(false)}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(20,23,21,0.45)' }}>
        <View role="alertdialog" aria-label={tr(q.title)} style={{ backgroundColor: c.card, borderRadius: R.l, padding: 20, width: '100%', maxWidth: 420, alignSelf: 'center' }}>
          <H2>{q.title}</H2>{q.body && <T style={{ marginTop: 8, color: c.mu }}>{q.body}</T>}
          <Gap h={20} /><Row><Btn style={{ flex: 1 }} kind="soft" title={q.no ?? '取消'} onPress={() => end(false)} /><Btn style={{ flex: 1 }} kind={q.bad ? 'danger' : 'main'} title={q.yes} onPress={() => end(true)} /></Row>
        </View>
      </View>
    </Modal>}
  </>;
}
export const st = StyleSheet.create({ wide: { width: '100%', maxWidth: 640, alignSelf: 'center' } });
export const twd = (n: number) => `NT$${Math.round(n).toLocaleString('en-US')}`;
