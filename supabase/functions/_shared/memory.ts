// AI 排行程的記憶:使用者說過的調整,和親手在畫布上加、移、刪的積木。App 與後端共用。
import type { Bundle, Item, ItemKind, Trip } from './types.ts';

/** 說過的一則調整 */
export type Ask = { id: string; text: string };
/** 套用行程當下的一塊積木,之後拿來比對使用者改了什麼。p:當時就已經是使用者自己加(a)或改(m)的 */
export type Snap = { i: string; d: number; t: string | null; m: number | null; n: string; k: ItemKind; p?: 'a' | 'm' };
export type Gone = { d: number; n: string; k: ItemKind };
export type Memo = { asks: Ask[]; base: Snap[]; gone: Gone[] };
export type Hands = { gone: Gone[]; added: Item[]; moved: Item[] };
export const MAX_ASKS = 20, ASK_LEN = 200;

const KINDS = ['place', 'meal', 'meet', 'free', 'split', 'stay', 'memo', 'transport'];
/** 會記的積木:系統排的路程、交通、出發不算;自己放的飛機要算 */
export const mine = (i: Pick<Item, 'kind' | 'data'>) => KINDS.includes(i.kind) && !i.data?.leg && (i.kind !== 'transport' || i.data?.mode === 'plane');
const cut = (v: unknown, n: number) => (typeof v === 'string' ? Array.from(v.replace(/\s+/g, ' ').trim()).slice(0, n).join('') : '');
/** 原本計畫的時間。航班延誤、前面的積木變長而被往後推的,不算使用者改過 */
const planned = (i: Item) => i.data?.want ?? i.start_time;
export const cleanAsks = (l: unknown): string[] => [...new Set((Array.isArray(l) ? l : []).map((x) => cut(x, ASK_LEN)).filter(Boolean))].slice(-MAX_ASKS);
export function cleanMemo(x: any): Memo {
  const list = (l: unknown) => (Array.isArray(l) ? l : []).filter((y) => y && typeof y === 'object') as any[];
  const spot = (y: any) => Number.isInteger(y.d) && typeof y.n === 'string' && y.n && KINDS.includes(y.k);
  return {
    asks: list(x?.asks).map((a) => ({ id: cut(a.id, 40), text: cut(a.text, ASK_LEN) })).filter((a) => a.id && a.text).slice(-MAX_ASKS),
    base: list(x?.base).filter((y) => spot(y) && typeof y.i === 'string').slice(0, 600).map((y) => ({ i: y.i, d: y.d, t: typeof y.t === 'string' ? y.t : null, m: Number.isFinite(y.m) ? y.m : null, n: y.n.slice(0, 80), k: y.k, ...(y.p === 'a' || y.p === 'm' ? { p: y.p } : {}) })),
    gone: list(x?.gone).filter(spot).slice(-60).map((y) => ({ d: y.d, n: y.n.slice(0, 80), k: y.k })),
  };
}
export const memoOf = (t: Pick<Trip, 'memo'>) => cleanMemo(t.memo);
/** 新的放最後;同一句再說一次就移到最後 */
export const addAsk = (m: Memo, id: string, text: string): Memo => { const t = cut(text, ASK_LEN); return t ? { ...m, asks: [...m.asks.filter((a) => a.text !== t), { id, text: t }].slice(-MAX_ASKS) } : m; };

/** 是不是同一個地方。餐與自由時間每天都有同名的,要同一天才算 */
export const alike = (a: { n: string; d: number; k: string }, b: { n: string; d: number; k: string }) => a.n === b.n && (a.k === 'place' || a.d === b.d);
export const spotOf = (i: Pick<Item, 'title' | 'day_no' | 'kind'>): Gone => ({ d: i.day_no, n: i.title, k: i.kind });
const snap = (i: Item, p?: 'a' | 'm'): Snap => ({ i: i.id, d: i.day_no, t: planned(i), m: i.duration_min, n: i.title, k: i.kind, ...(p ? { p } : {}) });

/** 和上次套用的行程比對,找出使用者親手改了什麼。days:旅程現在有幾天 */
export function handsOf(b: Pick<Bundle, 'trip' | 'items'>, days: number): Hands {
  const m = memoOf(b.trip), now = b.items.filter(mine), had = new Map(m.base.map((s) => [s.i, s])), fresh = !!m.base.length && (!now.length || now.some((i) => had.has(i.id))); // 一塊都對不上:行程被別的方式整份換過,不能當成使用者全改了
  const added: Item[] = [], moved: Item[] = [], gone: Gone[] = [...m.gone];
  for (const i of now) {
    const s = had.get(i.id);
    if (fresh && (!s || s.p === 'a' || s.n !== i.title)) { added.push(i); if (s && s.n !== i.title) gone.push({ d: s.d, n: s.n, k: s.k }); }
    else if (fresh && s && (s.p === 'm' || (s.d <= days && (s.d !== i.day_no || s.t !== planned(i) || s.m !== i.duration_min)))) moved.push(i); // 旅程縮短而被移到最後一天的不算
    else if (i.data?.fixed) moved.push(i);
  }
  if (fresh) for (const s of m.base) if (!now.some((i) => i.id === s.i)) gone.push({ d: s.d, n: s.n, k: s.k });
  return { added, moved, gone: gone.filter((g, k) => !now.some((i) => alike(g, spotOf(i))) && gone.findIndex((x) => alike(x, g)) === k) };
}
/** 套用新行程之後重新記下。之前親手改過、這份行程裡還有的,繼續算是使用者的 */
export function rebase(m: Memo, items: Item[], h: Hands, freed: string[] = []): Memo {
  const now = items.filter(mine), tag = (i: Item) => (h.added.some((x) => alike(spotOf(x), spotOf(i))) ? 'a' as const : h.moved.some((x) => alike(spotOf(x), spotOf(i))) ? 'm' as const : undefined);
  return { ...m, base: now.map((i) => snap(i, tag(i))), gone: h.gone.filter((g) => !freed.includes(g.n) && !now.some((i) => alike(g, spotOf(i)))).slice(-60) };
}
/** 不再記得某一塊是使用者改的:當成行程本來就長這樣 */
export function forgetHand(m: Memo, items: Item[], x: Item | Gone): Memo {
  if ('id' in x) return { ...m, base: [...m.base.filter((s) => s.i !== x.id), snap(x)] };
  return { ...m, gone: m.gone.filter((g) => !alike(g, x)), base: m.base.flatMap((s) => { const i = items.find((y) => y.id === s.i); return !alike(s, x) || (i && i.title === s.n) ? [s] : i ? [{ ...s, n: i.title, p: 'a' as const }] : []; }) }; // 改過名字的:舊名字不記了,新的仍是使用者的
}
/** 使用者說了要改的那幾塊,不再當成要原樣保留 */
export function freeHands(m: Memo, b: Pick<Bundle, 'trip' | 'items'>, days: number, names: string[]): Memo {
  const h = handsOf(b, days); return [...h.gone.filter((g) => names.includes(g.n)), ...[...h.added, ...h.moved].filter((i) => names.includes(i.title))].reduce((x, y) => forgetHand(x, b.items, y), m);
}
export const handCount = (h: Hands) => h.added.length + h.moved.length + h.gone.length;

/** 給 AI 看的那一段。always:這個人每趟旅程都適用的習慣 */
export function memoText(b: Pick<Bundle, 'trip' | 'items'>, days: number, always: string[] = []): string {
  const asks = memoOf(b.trip).asks, h = handsOf(b, days), of = (i: Item) => ({ day_no: i.day_no, time: planned(i), minutes: i.duration_min, title: cut(i.title, 60) }), list = [...cleanAsks(always).map((t) => `[習慣] ${t}`), ...asks.map((a, n) => `[${n + 1}] ${a.text}`)];
  return (list.length ? `使用者以前說過的調整要求（編號越大越新）。這次沒有提到也要全部照做；互相衝突時，這次的要求優先，再來是較新的，最後才是習慣：
<remembered>${JSON.stringify(list)}</remembered>\n` : '') + (handCount(h) ? `使用者親手在行程上改過的地方。這次沒有提到也要照做：removed 不要再排進來；added 與 moved 照原本的日子、時間、長度放好，其他項目繞開它們。只有這次的要求、或上面說過的調整明確要改時才能動：
<hand_edits>${JSON.stringify({ removed: h.gone.slice(0, 40).map((g) => ({ day_no: g.d, title: cut(g.n, 60) })), added: h.added.slice(0, 60).map(of), moved: h.moved.slice(0, 60).map(of) })}</hand_edits>\n` : '');
}
