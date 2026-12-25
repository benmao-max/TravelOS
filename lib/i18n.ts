// 介面語言。原始碼裡的中文就是鍵值:英、日、韓的對照在 data/locales/。
// - 固定的字:直接寫中文,由 Txt 的 <Text> 在顯示時翻譯
// - 有變數的句子:寫成 tx`第 ${n} 天`,對照表的鍵是「第 {0} 天」
// - 傳給系統或螢幕閱讀器的字:用 tr('…')
import CITY from '../data/cities.json';
import EN from '../data/locales/en.json';
import JA from '../data/locales/ja.json';
import KO from '../data/locales/ko.json';
import NAMES from '../data/names.json';
import WORLD from '../data/world.json';
import { setDateLang, type Lang } from '@core/dates.ts';

export type { Lang };
export const LANGS: [Lang, string][] = [['zh', '繁體中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어']];
const DICT: Record<Exclude<Lang, 'zh'>, Record<string, string>> = { en: EN, ja: JA, ko: KO };
let now: Lang = 'zh';
export const lang = () => now;
export function useLangNow(l: Lang) { now = l; setDateLang(l); }
/** 手機系統語言 → 介面語言;其他語言一律用英文 */
export const pickLang = (locale: string | null | undefined): Lang => { const s = (locale ?? '').toLowerCase(); return s.startsWith('zh') || !s ? 'zh' : s.startsWith('ja') ? 'ja' : s.startsWith('ko') ? 'ko' : 'en'; };

const CJK = /[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/;
// ---- 地名 ----
type Names = { towns: Record<string, string>; lands: Record<string, string>; air: Record<string, string> };
const N = NAMES as Names, AT = { en: 0, ja: 1, ko: 2 };
const third = (s: string | undefined, l: Exclude<Lang, 'zh'>) => { const [en, ja, ko] = (s ?? '').split(','); return [en, ja || en, ko || en][AT[l]] || null; };
let zhName: Map<string, string> | null = null, back: Map<string, string> | null = null; // 中文 → "en,ja,ko";外文 → 中文
const key = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[\s'’\-・.]/g, '').toLowerCase();
function table() {
  if (zhName) return zhName; const m = new Map<string, string>(), r = new Map<string, string>(), rank = new Map<string, number>();
  const put = (zh: string, names: string, k: number) => { if (!names || !names.replace(/,/g, '')) return; if (!((rank.get(zh) ?? 99) <= k)) { m.set(zh, names); rank.set(zh, k); } for (const x of names.split(',')) if (x) { const q = key(x); if (!((rank.get('/' + q) ?? 99) <= k)) { r.set(q, zh); rank.set('/' + q, k); } } };
  for (const [a, s] of Object.entries(CITY as Record<string, string>)) { const names = N.towns[a].split(';'); s.split(';').forEach((t, i) => { const p = t.split(','); put(p[0], names[i], Number(p[3])); }); }
  for (const c of WORLD as { a: string; n: string }[]) put(c.n, N.lands[c.a], 0.5);
  back = r; return (zhName = m);
}
/** 指定國家的城市名稱(同名城市要靠國家分辨) */
export function townIn(zh: string, a: string | null | undefined): string {
  if (now === 'zh' || !a) return tr(zh); const i = ((CITY as Record<string, string>)[a] ?? '').split(';').findIndex((t) => t.startsWith(`${zh},`)); return (i >= 0 && third(N.towns[a]?.split(';')[i], now)) || tr(zh);
}
/** 英文地名,查圖片用;沒有就 null */
export const enTown = (zh: string): string | null => { const s = table().get(zh)?.split(',')[0]; return s || null; };
export const landName = (a: string, zh: string) => (now === 'zh' ? zh : third(N.lands[a], now) ?? zh);
export const airName = (iata: string | null | undefined, zh: string) => (now === 'zh' || !iata ? zh : third(N.air[iata], now) ?? tr(zh));
/** 使用者用英、日、韓文打的地名 → 內部統一用的中文名;不認得就照原樣 */
export function canon(name: string): string { table(); const s = name.trim(); return zhName!.has(s) ? s : back!.get(key(s)) ?? s; }
/** 認得的地名才回傳中文名 */
export const knownTown = (q: string): string | null => { table(); const s = q.trim(); return zhName!.has(s) ? s : back!.get(key(s)) ?? null; };
/** 外文搜尋:開頭相同的地名,回傳中文名 */
export function canonHits(q: string, max = 12): string[] { table(); const s = key(q); if (s.length < 2) return []; const out: string[] = []; for (const [k, zh] of back!) if (k.startsWith(s) && !out.includes(zh)) { out.push(zh); if (out.length >= max) break; } return out; }

// ---- 句子 ----
// 存在資料裡的固定句型(交通積木、旅程名稱):顯示時才拆開來翻
const SHAPES = ['搭地鐵到{0}', '搭火車到{0}', '搭公車到{0}', '搭計程車到{0}', '搭船到{0}', '搭飛機到{0}', '前往{0}', '步行到{0}', '開車到{0}', '騎車到{0}', '{0}之旅', '{0}市區探索', '{0}的住宿', '{0}可以試試：{1}', '{0}一帶', '從{0}出發', '登機證：{0}', '車票：{0}', '訂房憑證：{0}', '票券：{0}', '{0}；午餐可以在園區內吃', '外幣 {0} × {1}', '{0} 組',
  '加入「{0}」', '修改「{0}」', '移除「{0}」', '移動「{0}」', '完成「{0}」', '調整第 {0} 天的時間', '收回：{0}', '加入訂單「{0}」', '修改訂單「{0}」', '刪除訂單「{0}」', '記了一筆花費「{0}」'].map((k) => ({ k, r: new RegExp(`^${k.replace(/\{\d\}/g, '(.+)')}$`) }));
// 英文的單複數:對照表一律寫複數,數字是 1 時換成單數
const ONE: Record<string, string> = { people: 'person', days: 'day', sights: 'sight', nights: 'night', hours: 'hour', minutes: 'minute', trips: 'trip', items: 'item', stops: 'stop', things: 'thing', blocks: 'block', bookings: 'booking', places: 'place', reviews: 'review', times: 'time', tickets: 'ticket', groups: 'group', offers: 'offer', others: 'other', tasks: 'task', seats: 'seat', dishes: 'dish' };
const single = (s: string) => (now === 'en' ? s.replace(/(^|[^\d.,:/–-])1 (\w+)\b/g, (m, a, w) => (ONE[w] ? `${a}1 ${ONE[w]}` : m)) : s);
const fill = (s: string, args: string[]) => single(s.replace(/\{(\d)\}/g, (_m, i) => args[Number(i)] ?? ''));
/** 翻一段固定的字。不認得的(使用者自己打的內容)原樣回傳 */
export function tr(s: string): string;
export function tr(s: string | undefined): string | undefined;
export function tr(s: string | null | undefined): string | null | undefined;
export function tr(s: string | null | undefined): string | null | undefined {
  if (now === 'zh' || !s || !CJK.test(s)) return s; const t = s.trim(), d = DICT[now], hit = d[t] ?? third(table().get(t), now); if (hit !== undefined && hit !== null) return t === s ? hit : s.replace(t, () => hit.trim());
  for (const { k, r } of SHAPES) { const m = t.match(r); if (m && d[k]) return fill(d[k], m.slice(1).map((x) => tr(x))); }
  if (t.includes('｜')) { const l = t.split('｜'), o = l.map((x) => tr(x)); if (o.some((x, i) => x !== l[i])) return o.join(' | '); } // 花費說明:「晚餐｜外幣 1,000 × 0.21」
  if (/^[^，。：·\n]+・[^，。：·\n]+$/.test(t)) { const l = t.split(/・|(?=…)/), o = l.map((x) => tr(x)); if (l.some((x, i) => x !== o[i])) return o.join(now === 'ja' ? '・' : ' · ').replace(' · …', '…').replace('・…', '…'); } // 「東京・首爾」
  if (/^[^，。：·\n]+、[^，。：·\n]+$/.test(t)) { const l = t.split('、'), o = l.map((x) => tr(x)); if (o.some((x, i) => x !== l[i])) return o.join(sep()); } // 「壽司、拉麵」這種清單逐項翻
  return s;
}
const show = (x: unknown) => (x === null || x === undefined || typeof x === 'boolean' ? '' : typeof x === 'string' ? tr(x) : String(x));
/** 有變數的句子:tx`第 ${n} 天` */
export function tx(parts: TemplateStringsArray, ...args: unknown[]): string {
  const a = args.map(show); if (now === 'zh') return parts.reduce((o, p, i) => o + p + (i < a.length ? a[i] : ''), '');
  const k = parts.reduce((o, p, i) => o + p + (i < args.length ? `{${i}}` : ''), ''), t = k.trim(), hit = DICT[now][t]; if (hit !== undefined) return fill(k.replace(t, () => hit).replace(/^ {2,}/, ' '), a); // 鍵和譯文都帶開頭空格時只留一個
  return parts.reduce((o, p, i) => o + tr(p) + (i < a.length ? a[i] : ''), '');
}
/** 列舉用的頓號 */
export const sep = () => (now === 'zh' || now === 'ja' ? '、' : ', ');
export const semi = () => (now === 'zh' || now === 'ja' ? '；' : '; ');
export const comma = () => (now === 'zh' ? '，' : now === 'ja' ? '、' : ', ');
export const join = (l: (string | null | undefined | false)[], s = sep()) => l.filter((x): x is string => !!x).map((x) => tr(x)).join(s);
/** 編輯欄位裡顯示的是翻譯;使用者沒改過就存回原本的內容 */
export const keep = (input: string, original: string | null | undefined) => (original && input === tr(original) ? original : input);
/** 同上,清單版:畫面上的字對得到哪一筆原始內容,就用那一筆 */
export const source = (input: string, originals: readonly string[]) => originals.find((o) => o === input) ?? originals.find((o) => tr(o) === input) ?? input;
export const SPEECH: Record<Lang, string> = { zh: 'zh-TW', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR' };
/** Google 與時間格式用的語言代碼 */
export const locale = () => SPEECH[now];
