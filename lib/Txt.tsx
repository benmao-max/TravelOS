// 全 App 顯示文字都走這裡:畫面上的中文會依介面語言翻譯。也放語言的狀態
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Children, createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform, Text as RNText, type TextProps } from 'react-native';
import { lang, pickLang, tr, useLangNow, type Lang } from './i18n.ts';

const KEY = 'travelos.lang', Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'zh', setLang: () => {} });
export const useLang = () => useContext(Ctx);
const system = () => { try { return Platform.OS === 'web' ? navigator.language : Intl.DateTimeFormat().resolvedOptions().locale; } catch { return null; } };
export function LangProvider({ children }: { children: ReactNode }) {
  const [l, set] = useState<Lang | null>(null);
  const apply = (v: Lang) => { useLangNow(v); set(v); if (Platform.OS === 'web') document.documentElement.lang = { zh: 'zh-Hant', en: 'en', ja: 'ja', ko: 'ko' }[v]; };
  useEffect(() => { AsyncStorage.getItem(KEY).catch(() => null).then((v) => apply(['zh', 'en', 'ja', 'ko'].includes(v ?? '') ? (v as Lang) : pickLang(system()))); }, []);
  const setLang = useCallback((v: Lang) => { apply(v); AsyncStorage.setItem(KEY, v).catch(() => {}); }, []);
  return l ? <Ctx.Provider value={{ lang: l, setLang }}>{children}</Ctx.Provider> : null; // 語言確定前先不畫,避免閃一下中文
}
const local = (c: ReactNode): ReactNode => (typeof c === 'string' ? tr(c) : Array.isArray(c) ? Children.map(c, (x) => (typeof x === 'string' ? tr(x) : x)) : c);
/** raw:使用者打的人名,不翻譯 */
export function Text({ children, raw, ...p }: TextProps & { raw?: boolean }) { useLang(); return <RNText {...p}>{lang() === 'zh' || raw ? children : local(children)}</RNText>; }
