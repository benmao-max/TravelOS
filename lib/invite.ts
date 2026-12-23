// 邀請碼:10 個字,顯示時中間加一槓比較好唸。登入前打開的邀請先記著,登入後接著加入
import AsyncStorage from '@react-native-async-storage/async-storage';
export const LEN = 10;
/** 使用者可能整段訊息一起貼上:找出最後一段像邀請碼的字(邀請碼不用容易看錯的 I、L、O、0、1) */
export function readCode(s: string): string {
  const t = s.normalize('NFKC').toUpperCase(), m = [...t.matchAll(/(?:^|[^A-Z0-9])([A-HJKMNP-Z2-9]{5}[-‐‑–—][A-HJKMNP-Z2-9]{5})(?![A-Z0-9])/g)].at(-1); return (m ? m[1] : t).replace(/[^A-Z0-9]/g, '').slice(0, LEN);
}
export const showCode = (c: string) => (c.length > 5 ? `${c.slice(0, 5)}-${c.slice(5)}` : c);
const KEY = 'travelos.join';
export const holdCode = (c: string) => AsyncStorage.setItem(KEY, c).catch(() => {});
export const takeCode = async () => { try { const c = await AsyncStorage.getItem(KEY); if (c) await AsyncStorage.removeItem(KEY); return c; } catch { return null; } };
