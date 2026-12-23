// 一鍵順路:把當天的景點換成最順的順序。用餐、集合、固定時間、訂單、已經走完的都不動
import type { Item } from '@core/types.ts';
import { autoTitle, hasPos, isFixed, neighbor, roughMin, suggestMode } from './flow.ts';
import type { Block, Wall } from './canvas.ts';
import { findCity, latestEnd, NIGHT, placesOf } from '../data/places.ts';
import { km } from './timeline.ts';

export type Smooth = { blocks: Block[]; order: string[]; before: number; after: number };
type P = { lat: number; lng: number };
const pos = (i: Item): P | null => (hasPos(i) && i.kind !== 'transport' && i.kind !== 'memo' ? { lat: i.lat!, lng: i.lng! } : null);
/** 可以換順序的積木:有標點的景點,而且時間沒有固定、還沒走過 */
export const canMove = (x: Block, now: number) => x.item.kind === 'place' && !!pos(x.item) && !isFixed(x.item) && !x.item.done && x.from >= now;
const total = (l: Block[]) => { let a = 0, p: P | null = null; for (const x of l) { const q = pos(x.item); if (!q) continue; if (p) a += km(p, q); p = q; } return a; };

/** now:今天已經過去的時間(分),之前的積木不動。沒有更順的排法就回傳 null */
export function smooth(list: Block[], walls: Wall[], now = 0, at: { city: string; date: string | null } | null = null): Smooth | null {
  const seq = [...list].sort((p, q) => p.from - q.from || p.to - q.to), own = (x?: Block) => x?.item.kind === 'transport' && (!x.item.data?.auto || x.from < now); // 自己寫的交通(例如「搭 JR 去奈良」)和已經出發的那段,後面那一站跟著它
  const known = new Map(placesOf(findCity(at?.city)?.name ?? '').map((p) => [p.name, p])), good = (x: Block) => { const p = known.get(x.item.title); return !p || (x.to <= latestEnd(p) && (!NIGHT.has(p.name) || x.from >= 17 * 60)); }, sane = (x: Block, was: Block) => good(x) || !good(was); // 內建景點不排到關門後,夜市不排到白天
  const slots = seq.flatMap((x, i) => (canMove(x, now) && !own(seq[i - 1]) ? [i] : [])); if (slots.length < 2) return null;
  const solid = walls.filter((w) => w.solid), before = total(seq);
  const auto = (i: number) => seq[i].item.kind === 'transport' && !!seq[i].item.data?.auto && seq[i].from >= now;
  /** 依新順序重新排時間:連續可動的一段從原本的開頭往下接,中間的空檔保留,交通時間照新的距離估;塞不進下一個固定的時間點就不採用 */
  const lay = (perm: number[]): Block[] | null => {
    const put = new Map(slots.map((s, i) => [s, seq[perm[i]]])), out: Block[] = []; let t: number | null = null, last: Block | null = null; // last:上一個有標點的積木
    for (let i = 0; i < seq.length; i++) {
      const old = seq[i], prev = out[i - 1]; if (!put.has(i) && !auto(i)) { if (t !== null && t > old.from) return null; t = null; out.push(old); if (pos(old.item)) last = old; continue; }
      const gap = t !== null && prev ? Math.max(0, old.from - seq[i - 1].to) : 0; let at0 = t === null ? old.from : t + gap, next: Block;
      if (put.has(i)) { const p = put.get(i)!; if (last && prev?.item.kind !== 'transport') at0 = Math.max(at0, last.to + (roughMin(last.item, p.item, suggestMode(last.item, p.item)) ?? 0)); next = { ...p, from: at0, to: at0 + p.to - p.from }; if (!sane(next, p)) return null; last = next; }
      else { const goal = put.get(i + 1)?.item ?? seq.slice(i + 1).find((x) => pos(x.item))?.item ?? null, from = seq.slice(0, i).reverse().find((x) => pos(x.item))?.item ?? null, to = seq.slice(i + 1).find((x) => pos(x.item))?.item ?? null, same = from?.id === last?.item.id && to?.id === goal?.id, picked = old.item.data?.mode ?? 'metro', mode = last && goal && picked === suggestMode(from, to) ? suggestMode(last.item, goal) : picked, min = same ? old.to - old.from : (last && goal && roughMin(last.item, goal, mode)) || old.to - old.from; next = { ...old, from: at0, to: at0 + min, item: { ...old.item, duration_min: min, data: { ...old.item.data, mode, ...(same ? {} : { line: undefined }) } } }; }
      if (solid.some((w) => next.from < w.to && w.from < next.to)) return null; out.push(next); t = next.to;
    }
    return t !== null && t > 1439 ? null : out;
  };
  let best: { l: Block[]; d: number } | null = null; const tried = new Set<string>(), test = (perm: number[]) => { const k = perm.join(); if (tried.has(k)) return; tried.add(k); const l = lay(perm); if (!l) return; const d = total(l); if (!best || d < best.d - 1e-6) best = { l, d }; };
  if (slots.length <= 7) { const go = (rest: number[], p: number[]) => { if (!rest.length) return test(p); rest.forEach((x, i) => go([...rest.slice(0, i), ...rest.slice(i + 1)], [...p, x])); }; go(slots, []); }
  else { // 景點很多:從現在的順序開始,一直換到不能再短
    let cur = [...slots], cost = Infinity; const see = (p: number[]) => { const l = lay(p); return l ? total(l) : Infinity; }; cost = see(cur);
    for (let better = true, n = 0; better && n < 60; n++) { better = false; for (let i = 0; i < cur.length; i++) for (let j = i + 1; j < cur.length; j++) for (const p of [[...cur.slice(0, i), ...cur.slice(i, j + 1).reverse(), ...cur.slice(j + 1)], [...cur.slice(0, i), ...cur.slice(i + 1, j + 1), cur[i], ...cur.slice(j + 1)], [...cur.slice(0, i), cur[j], ...cur.slice(i, j), ...cur.slice(j + 1)]]) { const d = see(p); if (d < cost - 1e-6) { cur = p; cost = d; better = true; } } }
    test(cur);
  }
  const win = best as { l: Block[]; d: number } | null; if (!win || before - win.d < Math.max(0.3, before * 0.05)) return null; // 差不到 300 公尺不值得換
  const items = win.l.map((x) => x.item), blocks = win.l.map((x, i) => (x.item.kind === 'transport' && x.item.data?.auto ? { ...x, item: { ...x.item, title: autoTitle(x.item.data.mode, neighbor(items, i + 1, 1)).slice(0, 80) } } : x));
  return { blocks, order: win.l.filter((x) => pos(x.item)).map((x) => x.item.title), before, after: win.d };
}
