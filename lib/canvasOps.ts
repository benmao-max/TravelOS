// 畫布的寫入與「收回」。所有寫入排成一列依序執行:先讀最新資料,只改真的有變的欄位,快速操作也不會互相蓋掉。
import { tx } from './i18n.ts';
import { useSyncExternalStore } from 'react';
import * as Crypto from 'expo-crypto';
import { toMin, tripDays } from '@core/dates.ts';
import type { Bundle, Item, ItemData, Template } from '@core/types.ts';
import { blocksOf, dayItems, floorOf, isBlank, landAt, putItem, tooLate, toItems, wallsOf } from './canvas.ts';
import { act } from './acts.ts';
import { mergeBlock, onlyMine, same, type Diff, type Edit } from './merge.ts';
import { logAct, repo, type ItemPatch } from './repo';
import { itemsOf } from './timeline.ts';

export const FULL = '這天排不下了，可以移幾塊到別天';
export const newId = () => Crypto.randomUUID();
/** 剛加入或剛收回的積木:回到畫布時捲到那裡並標示出來 */
let added: string | null = null;
export const markAdded = (id: string | null) => { added = id; };
export const peekAdded = () => added;

let chain: Promise<unknown> = Promise.resolve();
const inLine = <T,>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f); chain = p.catch(() => {}); return p; };
/** 畫布上排隊等著存的動作 */
const jobs = new Set<Promise<unknown>>();
export const queued = <T,>(p: Promise<T>): Promise<T> => { jobs.add(p); const end = () => { jobs.delete(p); }; p.then(end, end); return p; };
/** 等所有寫入都存好(換資料來源之前) */
export const settled = async () => { while (jobs.size) await Promise.allSettled([...jobs]); await chain; };
const latest = async (trip: string) => { const b = await repo.bundle(trip); if (!b) throw new Error('找不到這趟旅程'); return b; };

const FAST = ['sort_order', 'day_no', 'start_time', 'done', 'title'] as const, SLOW = ['kind', 'area', 'duration_min', 'lat', 'lng', 'note'] as const, KEYS = [...FAST, ...SLOW] as const;
const row = (i: Item): Item => ({ id: i.id, trip_id: i.trip_id, day_no: i.day_no, sort_order: i.sort_order, title: i.title, kind: i.kind, area: i.area, start_time: i.start_time, duration_min: i.duration_min, lat: i.lat, lng: i.lng, note: i.note, done: i.done, data: i.data ?? null });

type Step = { trip: string; label: string; diff: Diff; mine: Diff }; // diff = 收回時要套用的反向修改;mine = 當時改成什麼
let steps: Step[] = []; const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
/** 最近一步可以收回的動作 */
export const useLastStep = (trip: string) => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => steps.filter((s) => s.trip === trip).at(-1)?.label ?? null, () => null);
export const forgetSteps = (trip: string) => { steps = steps.filter((s) => s.trip !== trip); tell(); };

function compare(prev: Item[], next: Item[]): Diff {
  const fresh: Item[] = [], edits: Edit[] = [];
  for (const i of next) {
    const o = prev.find((x) => x.id === i.id); if (!o) { fresh.push(row(i)); continue; }
    const p: any = o.data ?? {}, q: any = i.data ?? {}, keys = KEYS.filter((k) => !same(o[k], i[k])), dk = [...new Set([...Object.keys(p), ...Object.keys(q)])].filter((k) => !same(p[k], q[k]));
    if (keys.length || dk.length) edits.push({ id: i.id, set: Object.fromEntries(keys.map((k) => [k, i[k] ?? null])), data: Object.fromEntries(dk.map((k) => [k, q[k]])) });
  }
  return { fresh, edits, gone: prev.filter((o) => !next.some((i) => i.id === o.id)).map((o) => o.id) };
}
/** 套用到最新資料,回傳反向的修改 */
async function apply(trip: string, now: Item[], d: Diff): Promise<Diff> {
  const back: Edit[] = [], patches: { id: string; patch: ItemPatch }[] = [], full: Item[] = [], removed: Item[] = [];
  for (const e of d.edits) {
    const o = now.find((x) => x.id === e.id); if (!o) continue; // 已經在別處刪掉
    const old: any = o.data ?? {}, merged: any = { ...old, ...e.data }; for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
    const next: Item = { ...o, ...e.set, data: Object.keys(merged).length ? merged : null }, keys = KEYS.filter((k) => k in e.set), touched = Object.keys(e.data).length > 0;
    back.push({ id: e.id, set: Object.fromEntries(keys.map((k) => [k, o[k] ?? null])), data: Object.fromEntries(Object.keys(e.data).map((k) => [k, old[k]])) });
    if (keys.some((k) => (SLOW as readonly string[]).includes(k))) full.push(row(next));
    else patches.push({ id: e.id, patch: { ...(e.set as ItemPatch), ...(touched ? { data: next.data } : {}) } });
  }
  for (const i of [...d.fresh, ...full]) await repo.saveItem(i);
  if (patches.length) await repo.patchItems(trip, patches);
  for (const id of d.gone) { const o = now.find((x) => x.id === id); if (o) { removed.push(row(o)); await repo.deleteItem(id); } }
  return { fresh: removed, edits: back, gone: d.fresh.map((i) => i.id) };
}
async function commitNow(b: Bundle, prev: Item[], next: Item[], label: string) {
  const d = compare(prev.filter((i) => !isBlank(i.id)), solid(next)); if (!d.edits.length && !d.fresh.length && !d.gone.length) return;
  const diff = await apply(b.trip.id, b.items, d); steps = [...steps, { trip: b.trip.id, label, diff, mine: d }].slice(-60); tell(); logAct(b.trip.id, label);
}
/** 存下 prev → next 的差異,並放進可收回的清單 */
export const commitItems = (trip: string, prev: Item[], next: Item[], label: string) => inLine(async () => commitNow(await latest(trip), prev, next, label));

/** 收回上一步。之後在別處勾選或修改的欄位不受影響,旅伴之後又改過的也不動(kept);回傳改到哪一天,讓畫面跳過去 */
export const undo = (trip: string) => inLine(async () => {
  const s = steps.filter((x) => x.trip === trip).at(-1); if (!s) return null;
  const b = await latest(trip), max = tripDays(b.trip) ?? 30, day = (n: number) => Math.min(n, max); // 旅程縮短過:放回最後一天,不會跑到看不見的日子
  const { diff, kept } = b.share ? onlyMine(s.diff, s.mine, b.items.map(row)) : { diff: s.diff, kept: false }, none = kept && !diff.fresh.length && !diff.gone.length && !diff.edits.some((e) => Object.keys(e.data).length || Object.keys(e.set).some((k) => k !== 'sort_order'));
  if (!none) await apply(trip, b.items, { ...diff, fresh: diff.fresh.map((i) => ({ ...i, day_no: day(i.day_no) })), edits: diff.edits.map((e) => (e.set.day_no ? { ...e, set: { ...e.set, day_no: day(e.set.day_no) } } : e)) });
  steps = steps.filter((x) => x !== s); tell(); if (!none) logAct(trip, act.undo(s.label));
  const id = s.diff.fresh[0]?.id ?? s.diff.edits[0]?.id ?? null, at = s.diff.fresh[0]?.day_no ?? s.diff.edits.find((e) => e.set.day_no)?.set.day_no ?? b.items.find((i) => i.id === id || s.diff.gone.includes(i.id))?.day_no;
  return { label: s.label, day: at ? day(at) : null, id, kept, none };
});
/** 空白的「出發」第一次真的要存時,換成正式的編號 */
export const solid = (l: Item[]) => l.map((i) => (isBlank(i.id) ? { ...i, id: newId() } : i));

/** 加入或修改一塊(設定頁、探索、我的積木)。at = 指定時間(分),null = 自動找空位;base = 打開設定頁時的內容 */
export const saveBlock = (trip: string, y: Item, to: number | null, base?: Item) => inLine(async () => {
  const b = await latest(trip), old = b.items.find((i) => i.id === y.id), x = base && old ? mergeBlock(base, y, old) : y; let at = to;
  if (base && old && x.start_time !== y.start_time) at = x.start_time ? toMin(x.start_time) : null; // 時間是旅伴剛改的,照他的
  const day = dayItems(b, x.day_no), rest = x.kind === 'start' ? day.filter((i) => !isBlank(i.id)) : day, walls = wallsOf(b, x.day_no);
  // 只換日期、沒改時間:那個時間被占住就讓到旁邊。自己填的時間則一律照放
  if (at !== null && old && old.day_no !== x.day_no && old.start_time === x.start_time && !x.data?.fixed && x.kind !== 'meet') at = landAt(blocksOf(rest, walls), walls, [], at);
  const next = putItem(rest, walls, x, at, floorOf(b, x.day_no, x.kind)); if (tooLate(next)) throw new Error(at === null ? tx`${FULL}，或自己指定時間` : FULL);
  const from = old && old.day_no !== x.day_no ? itemsOf(b, old.day_no) : [], left = from.filter((i) => i.id !== x.id); // 搬走後,原本那天的交通積木也要改名
  await commitNow(b, [...day, ...from], [...next, ...toItems(left, blocksOf(left, wallsOf(b, old?.day_no ?? 1)))], (old ? act.edit : act.add)(x.title));
  if (!old || from.length) markAdded(x.id);
});
export const removeBlock = (trip: string, x: Item) => inLine(async () => {
  const b = await latest(trip), now = b.items.find((i) => i.id === x.id); if (!now) return; const l = itemsOf(b, now.day_no), left = l.filter((i) => i.id !== x.id); // 旅伴可能剛把它搬到別天
  await commitNow(b, l, toItems(left, blocksOf(l, wallsOf(b, now.day_no)).filter((y) => y.id !== x.id)), act.drop(now.title));
});
/** 標記完成。不列入收回,再點一次就是取消 */
export const setDone = async (trip: string, i: Item, done: boolean) => { await repo.patchItems(trip, [{ id: i.id, patch: { done } }]); if (done) logAct(trip, act.done(i.title)); };

export const fromTemplate = (t: Template): Omit<Item, 'id' | 'trip_id' | 'day_no' | 'sort_order'> => ({
  title: t.title, kind: t.kind, area: t.area, duration_min: t.duration_min, lat: t.lat, lng: t.lng, note: t.note, start_time: null, done: false,
  data: t.data ? { ...t.data, fixed: undefined, want: undefined, todo: t.data.todo?.map((x) => ({ ...x, done: false })), people: t.data.people?.map((x) => ({ ...x, here: false })) } : null,
});
