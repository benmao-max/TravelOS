// 票卡夾:登機證、車票、門票的圖片。只存在這支手機,不會上傳,也不會給 AI。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { dropFile, keepFile, uriOf } from './passFile';

export type Pass = { id: string; trip_id: string; booking_id: string | null; title: string; note: string | null; file: string | null; ratio: number; at: string }; // file 是 null:票在手機錢包裡,這裡只留提醒
const KEY = 'travelos.passes';
let list: Pass[] = [], loaded: Promise<void> | null = null; const subs = new Set<() => void>();
let extra: Pass[] = []; // 示範旅途的假登機證,只在記憶體裡
export const setExtraPass = (l: Pass[]) => { extra = l; list = [...list]; subs.forEach((f) => f()); };
const load = () => (loaded ??= AsyncStorage.getItem(KEY).then((s) => { const v = JSON.parse(s ?? '[]'); if (Array.isArray(v)) list = v; subs.forEach((f) => f()); }).catch(() => {}));
const put = async (next: Pass[]) => { await AsyncStorage.setItem(KEY, JSON.stringify(next)); list = next; subs.forEach((f) => f()); };
export function usePasses(trip: string): Pass[] { load(); const all = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => list, () => list); return [...extra, ...all].filter((x) => x.trip_id === trip); }
export const passUri = (p: Pass) => (p.file ? (p.file.startsWith('data:') ? p.file : uriOf(p.file)) : null);
/** 同一張票再加一次就是換新的 */
export async function savePass(p: Omit<Pass, 'id' | 'at' | 'file'>, pic: { uri: string; base64: string } | null) {
  await load(); const id = `${Date.now()}${Math.random().toString(36).slice(2, 8)}`, old = p.booking_id ? list.filter((x) => x.booking_id === p.booking_id) : [];
  let file: string | null = null; try { file = pic ? await keepFile(id, pic) : null; await put([...list.filter((x) => !old.includes(x)), { ...p, id, file, at: new Date().toISOString() }]); }
  catch { if (file) await dropFile(file).catch(() => {}); throw new Error('這支手機的空間不夠，存不下這張票'); }
  for (const x of old) if (x.file) await dropFile(x.file).catch(() => {});
}
export async function dropPasses(which: (p: Pass) => boolean) { await load(); if (extra.some(which)) setExtraPass(extra.filter((x) => !which(x))); const gone = list.filter(which); if (!gone.length) return; await put(list.filter((x) => !which(x))); for (const x of gone) if (x.file) await dropFile(x.file).catch(() => {}); }
