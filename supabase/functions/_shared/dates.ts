// 日期一律以 YYYY-MM-DD 字串處理。
// 不能寫 new Date('2027-03-10'):它會被當成 UTC 午夜,在台灣(UTC+8)算倒數會差一天。
const pad = (n: number) => String(n).padStart(2, '0');

export function isDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const isLocal = (s: unknown): s is string =>
  typeof s === 'string' && s.length === 16 && s[10] === 'T' && isDate(s.slice(0, 10)) && isTime(s.slice(11));

/** 示範旅途會把時間換成劇本裡的時間;平常就是裝置的時間 */
let clock: (() => Date) | null = null;
export const setClock = (f: (() => Date) | null) => { clock = f; };
export const wallClock = () => (clock ? clock() : new Date());
/** 使用者裝置當地的今天 */
export function todayStr(now = wallClock()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
export function nowLocal(now = wallClock()) {
  return `${todayStr(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}
const utc = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const dayDiff = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86400000);
export function addDays(s: string, n: number) {
  const t = new Date(utc(s) + n * 86400000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export const daysUntil = (d: string | null | undefined, today = todayStr()) => (d ? dayDiff(today, d) : null);
export const weekday = (s: string) => '日一二三四五六'[new Date(utc(s)).getUTCDay()];

/** 旅程天數(含頭尾);日期不全時回傳 null */
export function tripDays(t: { depart_date: string | null; return_date: string | null }) {
  return t.depart_date && t.return_date ? dayDiff(t.depart_date, t.return_date) + 1 : null;
}
export const dateOfDay = (depart: string | null, dayNo: number) => (depart ? addDays(depart, dayNo - 1) : null);
export const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
export const toHM = (m: number) => { const x = Math.max(0, Math.min(1439, Math.round(m))); return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
// ---- 顯示用的日期,跟著介面語言走(計算一律不受影響) ----
export type Lang = 'zh' | 'en' | 'ja' | 'ko';
const WEEK: Record<Lang, string[]> = { zh: [...'日一二三四五六'], ja: [...'日月火水木金土'], ko: [...'일월화수목금토'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let dl: Lang = 'zh';
export const setDateLang = (l: Lang) => { dl = l; };
export const weekNames = () => WEEK[dl];
/** 3/10(三)、Mar 10 (Wed) */
export const shortDate = (s: string) => { const m = Number(s.slice(5, 7)), d = Number(s.slice(8, 10)), w = WEEK[dl][new Date(utc(s)).getUTCDay()]; return dl === 'en' ? `${MONTH[m - 1].slice(0, 3)} ${d} (${w})` : `${m}/${d}(${w})`; };
export const yearMonth = (s: string) => { const y = s.slice(0, 4), m = Number(s.slice(5, 7)); return dl === 'en' ? `${MONTH[m - 1]} ${y}` : dl === 'ko' ? `${y}년 ${m}월` : dl === 'ja' ? `${y}年${m}月` : `${y} 年 ${m} 月`; };
/** 某個月的格子,從星期日開始;空格是 null。first 是當月 1 號 */
export function monthCells(first: string, rows?: number): (string | null)[] {
  const n = dayDiff(first, `${addDays(first, 32).slice(0, 8)}01`), out: (string | null)[] = [...Array(new Date(utc(first)).getUTCDay()).fill(null), ...Array.from({ length: n }, (_, i) => addDays(first, i))];
  while (out.length < (rows ? rows * 7 : 0) || out.length % 7) out.push(null); return out;
}
/** 把當地時間字串轉成裝置時區的 Date(排通知用) */
export function localToDate(s: string) {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, Number(s.slice(11, 13)), Number(s.slice(14, 16)));
}
