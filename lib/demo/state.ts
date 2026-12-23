// 示範旅途的開關。獨立成一個小檔案,資料層和畫面都能引用而不會互相依賴
import { useSyncExternalStore } from 'react';
type State = { on: boolean; i: number; n: number }; // i:第幾幕;n:每次換幕加一,畫面靠它重新整理
let s: State = { on: false, i: 0, n: 0 }; const subs = new Set<() => void>();
export const demoOn = () => s.on;
export const setDemo = (p: Partial<Omit<State, 'n'>>) => { s = { ...s, ...p, n: s.n + 1 }; subs.forEach((f) => f()); };
export const useDemo = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => s, () => s);
