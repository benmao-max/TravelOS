// 第一次使用:有沒有看過歡迎頁、哪些畫面的提示已經看過
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
const HELLO = 'travelos.hello', COACH = 'travelos.coach';
type State = { ready: boolean; hello: boolean; seen: string[]; off: boolean };
let s: State = { ready: false, hello: false, seen: [], off: false }; const subs = new Set<() => void>(), set = (p: Partial<State>) => { s = { ...s, ...p }; subs.forEach((f) => f()); };
const keep = (k: string, v: string) => { AsyncStorage.setItem(k, v).catch(() => {}); };
let going = false;
const load = () => { if (going) return; going = true; Promise.all([AsyncStorage.getItem(HELLO), AsyncStorage.getItem(COACH)]).then(([h, c]) => { const l = c && c !== 'off' ? JSON.parse(c) : []; set({ ready: true, hello: !!h, off: c === 'off', seen: Array.isArray(l) ? l : [] }); }).catch(() => set({ ready: true })); };
export function useHello(): State { load(); return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => s, () => s); }
export const helloDone = () => s.hello;
export const finishHello = () => { set({ hello: true }); keep(HELLO, '1'); };
export const markCoach = (id: string) => { if (s.seen.includes(id)) return; set({ seen: [...s.seen, id] }); keep(COACH, JSON.stringify(s.seen)); };
export const stopCoach = () => { set({ off: true }); keep(COACH, 'off'); };
export const resetCoach = () => { set({ seen: [], off: false }); AsyncStorage.removeItem(COACH).catch(() => {}); };
