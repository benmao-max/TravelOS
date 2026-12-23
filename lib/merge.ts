// 兩個人同時改同一筆時怎麼合併:自己沒動過的欄位用最新的,動過的才蓋上去
import type { Item, ItemData } from '@core/types.ts';
/** 雲端讀回來的 JSON 欄位順序可能不同,比較前先排序 */
const flat = (x: any): any => (Array.isArray(x) ? x.map(flat) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter((k) => x[k] !== undefined).sort().map((k) => [k, flat(x[k])])) : x ?? null);
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(flat(a)) === JSON.stringify(flat(b));
/** 和打開表單時相比,真的改過的欄位 */
export const changed = <T extends object>(base: object | null | undefined, row: T): Partial<T> => (base ? Object.fromEntries(Object.entries(row).filter(([k, v]) => !same((base as any)[k], v))) as Partial<T> : row);
/** base:打開設定頁時;mine:要存的;now:資料庫裡最新的 */
export function mergeBlock(base: Item, mine: Item, now: Item): Item {
  const p: any = base.data ?? {}, q: any = mine.data ?? {}, r: any = now.data ?? {}, data: any = {};
  for (const k of new Set([...Object.keys(q), ...Object.keys(r)])) { const v = same(p[k], q[k]) ? r[k] : q[k]; if (v !== undefined) data[k] = v; }
  return { ...now, ...changed(base, mine), data: Object.keys(data).length ? data : null };
}

/** 一塊積木要改的欄位;data 逐項記錄,undefined 代表拿掉那一項 */
export type Edit = { id: string; set: Partial<Item>; data: Partial<ItemData> };
export type Diff = { fresh: Item[]; gone: string[]; edits: Edit[] };
/** 打勾和點名不算改過內容 */
const plain = (i: Item) => ({ ...i, done: null, sort_order: null, area: i.area ?? null, note: i.note ?? null, data: { ...i.data, want: undefined, todo: i.data?.todo?.map((x) => x.t), people: i.data?.people?.map((x) => x.name) } });
/** 收回自己的一步(back)時,跳過旅伴之後又改過的部分。mine:那一步當時改成什麼;now:現在的內容 */
export function onlyMine(back: Diff, mine: Diff, now: Item[]): { diff: Diff; kept: boolean } {
  let kept = false; const edits: Edit[] = [], gone: string[] = [];
  for (const e of back.edits) {
    const f = mine.edits.find((x) => x.id === e.id), o: any = now.find((x) => x.id === e.id); if (!f || !o) continue;
    const pick = (from: any, cur: any, want: any) => Object.fromEntries(Object.entries(from).filter(([k]) => { const ok = same(cur?.[k], want?.[k]); if (!ok && k !== 'sort_order') kept = true; return ok; }));
    const set = pick(e.set, o, f.set), data = pick(e.data, o.data, f.data); if (Object.keys(set).length || Object.keys(data).length) edits.push({ id: e.id, set, data });
  }
  for (const id of back.gone) { const f = mine.fresh.find((x) => x.id === id), o = now.find((x) => x.id === id); if (f && o && !same(plain(f), plain({ ...o, created_at: undefined } as Item))) kept = true; else gone.push(id); }
  return { diff: { fresh: back.fresh, gone, edits }, kept };
}
