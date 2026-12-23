import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { daysUntil } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { repo, type Profile } from './repo';
import { demoOn } from './demo/state';
import { supabase } from './supabase';
import { canTrack, flightChanges, flightNews, watchFlights } from './flightApi';
import { notifyNow, syncReminders } from './notify';
import { Btn, Empty, Screen, useToast } from './ui';

type Ctx = {
  ready: boolean; signedIn: boolean; error: string | null;
  bundles: Bundle[]; favorites: string[]; profile: Profile;
  active: Bundle | null;
  reload: () => Promise<void>;
  /** 執行寫入 → 重新讀取；失敗時顯示訊息並回傳 false */
  run: (f: () => Promise<unknown>, done?: string) => Promise<boolean>;
  /** 進示範前把目前的資料收著,結束時馬上放回來(沒有網路也看得到自己的旅程) */
  stash: (on: boolean) => void;
};
const C = createContext<Ctx>(null as any);
export const useStore = () => useContext(C);
export const useBundle = (id: string | undefined) => useStore().bundles.find((b) => b.trip.id === id) ?? null;

const NO_PROFILE: Profile = { display_name: '', notify: true };

export function sortTrips(bs: Bundle[]) {
  // 未結束的依出發日近到遠，沒日期的其次，結束的放最後
  const rank = (b: Bundle) => { const r = daysUntil(b.trip.return_date ?? b.trip.depart_date); return r === null ? 1 : r < 0 ? 2 : 0; };
  return [...bs].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? -1 : 1) * (a.trip.depart_date ?? '').localeCompare(b.trip.depart_date ?? '') || a.trip.created_at.localeCompare(b.trip.created_at));
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{ bundles: Bundle[]; favorites: string[]; profile: Profile }>({ bundles: [], favorites: [], profile: NO_PROFILE });
  const [offline, setOffline] = useState(false), retryAuth = useRef<() => void>(() => {});
  const seq = useRef(0), latest = useRef<Bundle[]>([]);
  const signedIn = !supabase || !!session;
  const user = session?.user.id ?? 'local';

  useEffect(() => {
    if (!supabase) return;
    const start = () => supabase!.auth.getSession().then(({ data: d, error: e }) => {
      // 連不上伺服器時登入狀態其實還在,不要把人丟回登入頁
      if (e && !d.session && /fetch|network|timeout/i.test(e.message)) { setOffline(true); return; }
      setOffline(false); setSession(d.session); setAuthReady(true);
    }).catch(() => setOffline(true));
    retryAuth.current = start; start();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const kept = useRef<typeof data | null>(null), shown = useRef(data); shown.current = data;
  const stash = useCallback((on: boolean) => { if (on) { kept.current = shown.current; return; } seq.current++; const d = kept.current ?? { bundles: [], favorites: [], profile: NO_PROFILE }; kept.current = null; latest.current = d.bundles; setData(d); setError(null); }, []);
  const inside = useRef(signedIn); inside.current = signedIn;
  const reload = useCallback(async () => {
    const n = ++seq.current;
    if (!inside.current && !demoOn()) { latest.current = []; setData({ bundles: [], favorites: [], profile: NO_PROFILE }); setLoaded(true); syncReminders([], false).catch(() => {}); return; } // 沒登入(看完示範,或示範途中登出):沒有自己的資料可讀
    try {
      const [bundles, favorites, profile] = await Promise.all([repo.bundles(), repo.favorites(), repo.profile()]);
      if (n !== seq.current) return; // 只採用最後一次讀取的結果
      if (!demoOn()) for (const x of flightChanges(latest.current, bundles)) { const m = flightNews(x, x.live!), bad = x.live!.state === 'cancelled' || x.live!.state === 'delayed'; toast(m, bad ? 'bad' : 'ok'); notifyNow('航班動態', m, x.trip_id).catch(() => {}); }
      latest.current = bundles; setData({ bundles: sortTrips(bundles), favorites, profile }); setError(null);
      if (repo.notice) { toast(repo.notice, 'bad'); repo.notice = null; }
      if (!demoOn()) syncReminders(bundles, profile.notify).catch(() => {}); // 示範旅途不排通知,也不動到原本的
    } catch (e: any) { if (n === seq.current) setError(e?.message ?? '讀取失敗'); }
    finally { if (n === seq.current) setLoaded(true); }
  }, [toast]);

  useEffect(() => {
    if (demoOn()) kept.current = null; // 示範途中登出或換帳號:收著的資料不能再放回來
    if (!authReady || demoOn()) return;
    seq.current++; setLoaded(false);
    latest.current = []; setData({ bundles: [], favorites: [], profile: NO_PROFILE }); // 換帳號時先清空，避免看到別人的資料
    if (signedIn) reload(); else { setLoaded(true); syncReminders([], false).catch(() => {}); }
  }, [authReady, signedIn, user, reload]);

  useEffect(() => {
    const s = AppState.addEventListener('change', (x) => { if (x === 'active' && (signedIn || demoOn()) && authReady) reload(); });
    return () => s.remove();
  }, [signedIn, authReady, reload]);

  // 航班自動追蹤:App 開著時每 10 分鐘看一次;有變動時由 reload 提示並跳通知,旅伴的 App 先更新的也會提示
  useEffect(() => {
    if (!canTrack || !signedIn || !loaded) return;
    const look = async () => {
      if (!(await watchFlights(latest.current))) return;
      await reload();
    };
    look(); const t = setInterval(look, 60_000); return () => clearInterval(t);
  }, [signedIn, loaded, data.bundles.length, reload, toast]);

  const run = useCallback(async (f: () => Promise<unknown>, done?: string) => {
    try { await f(); await reload(); if (done) toast(done); return true; }
    catch (e: any) { toast(e?.message ?? '操作失敗，請再試一次', 'bad'); await reload(); return false; }
  }, [reload, toast]);

  const active = data.bundles.find((b) => { const r = daysUntil(b.trip.return_date ?? b.trip.depart_date); return r === null || r >= 0; }) ?? null;
  const value = useMemo(() => ({ ready: authReady && loaded, signedIn, error, ...data, active, reload, run, stash }), [authReady, loaded, signedIn, error, data, active, reload, run, stash]);
  if (offline) return <Screen title="TravelOS" back={false}><Empty title="目前連不上伺服器" body="請確認網路連線。你的資料都還在，連上後就能繼續。"><Btn title="重新連線" onPress={() => retryAuth.current()} /></Empty></Screen>;
  return <C.Provider value={value}>{children}</C.Provider>;
}
