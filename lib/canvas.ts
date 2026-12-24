// 排程畫布的規則:時間就是位置。全部是純函式,方便測試。
// - 積木放在哪裡就是幾點;前一塊的結束 = 下一塊的開始,就算「扣在一起」
// - 拖動時,扣在下面的積木會一起走;放下時被壓到的積木往後讓,固定時間與訂單不動
import { tx } from './i18n.ts';
import { dateOfDay, toHM, toMin } from '@core/dates.ts';
import { activeBookings, type Bundle, type Item, type LiveBooking } from '@core/types.ts';
import { autoTitle, isFixed, neighbor, roughMin, suggestMode } from './flow.ts';
import { legsOf, plusMin } from './legs.ts';
import { itemsOf } from './timeline.ts';
import { span } from './span.ts';
import { isStay } from './stay.ts';
import { freeOn, treksOn } from './trek.ts';

export const SLOT = 30, STEP = 5, DAY = 1440, LAST = DAY - STEP;
export type Block = { id: string; from: number; to: number; item: Item };
export type Wall = { key: string; from: number; to: number; booking: LiveBooking; role: 'start' | 'end'; solid: boolean };
const up = (n: number, k: number) => Math.ceil(n / k) * k, clamp = (n: number, a: number, z: number) => Math.max(a, Math.min(z, n));
export const lenOf = (i: Pick<Item, 'kind' | 'duration_min'>) => (i.kind === 'start' || i.kind === 'memo' ? 0 : i.duration_min ?? (i.kind === 'meet' ? 10 : 60));
const hit = (a: { from: number; to: number }, z: { from: number; to: number }) => a.from < z.to && z.from < a.to;
const locked = (x: Block) => isFixed(x.item) || x.item.kind === 'start';
export const range = (from: number, to: number) => (to > from ? `${toHM(Math.min(from, 1439))}–${to >= DAY ? (to === DAY ? '24:00' : tx`隔天 ${toHM(to - DAY)}`) : toHM(to)}` : toHM(from));

/** 路程:飛多久、當地幾點到。跨時區時兩個鐘點相減不是飛行時間 */
export function flight(i: Pick<Item, 'start_time' | 'duration_min' | 'data'>): string | null {
  const { fly, land, trek, leg } = i.data ?? {}; if (leg?.startsWith('stay') && land !== undefined) return tx`當地 ${toHM(((land % DAY) + DAY) % DAY)} 抵達後入住`; if (!trek || !i.start_time || fly === undefined || land === undefined) return null; const d = Math.floor(land / DAY), hm = toHM(land - d * DAY), at = d < 0 ? tx`前一天 ${hm}` : d === 0 ? hm : d === 1 ? tx`隔天 ${hm}` : tx`${d} 天後 ${hm}`;
  return land === toMin(i.start_time) + fly ? tx`約 ${span(fly)}，${at} 抵達` : tx`約 ${span(fly)}，當地 ${at} 抵達`;
}
/** 訂單在這一天佔用的時段。住宿與租車只是一個時間點,不擋行程 */
export function wallsOf(b: Bundle, day: number): Wall[] {
  const date = dateOfDay(b.trip.depart_date, day), out: Wall[] = []; if (!date) return out;
  const mins: Partial<Record<LiveBooking['type'], number>> = { flight: 120, train: 60, restaurant: 90, ticket: 90 };
  const end = b.trip.return_date ?? b.trip.depart_date!;
  for (const y of activeBookings(b.bookings)) {
    const x = y.orig_start && y.start_local && y.start_local.slice(0, 10) > end ? { ...y, start_local: y.orig_start } : y; // 延誤到旅程結束後的航班,仍畫在原訂那天
    if (!x.start_local) continue;
    const sd = x.start_local.slice(0, 10), ed = x.end_local?.slice(0, 10) ?? sd, s = toMin(x.start_local.slice(11, 16)), e = x.end_local ? toMin(x.end_local.slice(11, 16)) : null;
    if (['hotel', 'car'].includes(x.type)) {
      if (sd === date) out.push({ key: x.id + 's', from: s, to: Math.min(DAY, s + SLOT), booking: x, role: 'start', solid: false });
      if (e !== null && ed === date) out.push({ key: x.id + 'e', from: e, to: Math.min(DAY, e + SLOT), booking: x, role: 'end', solid: false });
    } else if (date >= sd && date <= ed) {
      const from = sd === date ? s : 0, to = e === null ? Math.min(DAY, s + (mins[x.type] ?? 60)) : ed === date ? (sd === date && e < s ? DAY : e) : DAY; // 飛過換日線,抵達的鐘點比起飛早:畫到那天結束
      if (to > from || sd === date) out.push({ key: x.id + (sd === date ? 's' : 'e'), from, to: Math.max(to, from + 10), booking: x, role: sd === date ? 'start' : 'end', solid: !x.off });
    }
  }
  return out.sort((p, q) => p.from - q.from);
}

/** 空白的一天永遠有一塊「出發」。還沒動過就不寫進資料 */
export const isBlank = (id: string) => id.startsWith('blank:');
export function startTime(b: Bundle, day: number): string {
  const date = dateOfDay(b.trip.depart_date, day), { arrive, out } = legsOf(b), board = out[0]?.start_local;
  if (date && board?.slice(0, 10) === date) return toHM(Math.max(0, Math.floor((toMin(board.slice(11, 16)) - (out[0].type === 'flight' ? 180 : 60)) / SLOT) * SLOT)); // 出國那天:起飛前三小時出門
  if (date && arrive?.slice(0, 10) === date) return toHM(Math.min(LAST, up(toMin(arrive.slice(11, 16)) + 60, SLOT)));
  const away = board ? null : treksOn(b, day)[0]; return away ? toHM(Math.max(0, away.go)) : '09:00'; // 還沒訂票的移動日:照估的時間出門
}
export function dayItems(b: Bundle, day: number, list: Item[] = itemsOf(b, day)): Item[] {
  if (list.some((i) => i.kind !== 'memo' && !isStay(i))) return list;
  const home = treksOn(b, day)[0]?.kind === 'out';
  return [{ id: `blank:${day}`, trip_id: b.trip.id, day_no: day, sort_order: 0, title: home ? '從家裡出發' : '出發', kind: 'start', area: null, start_time: startTime(b, day), duration_min: null, lat: null, lng: null, note: null, done: false, data: home ? { home } : null }, ...list];
}
/** 每塊積木的位置。還沒有時間的,接在前一塊後面的空位 */
export function blocksOf(list: Item[], walls: Wall[] = []): Block[] {
  const out: Block[] = [], timed = list.filter((i) => i.start_time && i.kind !== 'memo').map((item) => ({ id: item.id, item, from: toMin(item.start_time!), to: toMin(item.start_time!) + lenOf(item) })); let end = 9 * 60;
  const first = list.find((i) => i.start_time && i.kind !== 'memo'); if (first) end = Math.min(end, toMin(first.start_time!));
  for (const item of list) {
    if (item.kind === 'memo') continue;
    const len = lenOf(item), from = item.start_time ? toMin(item.start_time) : Math.min(LAST, openSpot([...timed, ...out], walls, len, end));
    out.push({ id: item.id, from, to: from + len, item }); end = Math.min(LAST, Math.max(end, from + len));
  }
  return sort(out);
}
const sort = (l: Block[]) => [...l].sort((p, q) => p.from - q.from || p.to - q.to || p.item.sort_order - q.item.sort_order);

/** 抓起這塊時會一起走的積木:自己,加上一路扣在下面的 */
export function stackOf(l: Block[], id: string): string[] {
  const out = [id]; let cur = l.find((x) => x.id === id); if (!cur) return [];
  for (;;) {
    const next = l.find((x) => !out.includes(x.id) && x.from === cur!.to && !locked(x)); if (!next) return out;
    out.push(next.id); cur = next;
  }
}
/** 上緣有沒有扣住別的積木或訂單 */
export const joined = (l: Block[], w: Wall[], x: Block) => x.item.kind !== 'start' && (l.some((y) => y.id !== x.id && y.to === x.from && (y.from < x.from || y.item.kind === 'start')) || w.some((y) => y.solid && y.to === x.from));

export type Snap = { at: number; joint: number; key: string };
/** 找得到可以扣上的邊嗎?at = 積木要對準的時間,joint = 接點的時間。tol 為容許的分鐘數 */
export function snapTo(l: Block[], w: Wall[], ids: string[], top: number, tol: number): Snap | null {
  const me = l.filter((x) => ids.includes(x.id)), rest = l.filter((x) => !ids.includes(x.id)), hard = w.filter((x) => x.solid), head = me[0]; if (!head) return null;
  const len = Math.max(...me.map((x) => x.to)) - head.from, tail = Math.max(...me.map((x) => x.from)) - head.from, open = (at: number) => ![...rest.filter(locked), ...hard].some((x) => hit(x, { from: at, to: at + len })) && !rest.some((x) => x.from < at && at < x.to), c: (Snap & { d: number })[] = [], add = (at: number, joint: number, key: string) => { const d = Math.abs(at - top); if (d <= tol && at >= 0 && at + tail <= LAST && open(at)) c.push({ at, joint, key, d }); };
  if (head.item.kind !== 'start') { for (const x of rest) add(x.to, x.to, 'b' + x.id); for (const x of hard) add(x.to, x.to, 'b' + x.key); }
  const best = () => { const x = c.sort((p, q) => p.d - q.d)[0]; return x ? { at: x.at, joint: x.joint, key: x.key } : null; };
  if (c.length) return best(); // 上緣對下緣優先
  const clear = (at: number) => ![...rest, ...hard].some((x) => hit(x, { from: at, to: at + len }));
  for (const x of rest) if (x.item.kind !== 'start' && clear(x.from - len)) add(x.from - len, x.from, 't' + x.id);
  for (const x of hard) if (clear(x.from - len)) add(x.from - len, x.from, 't' + x.key);
  return best();
}
/** 整疊最晚能從幾點開始:最後一塊也要在午夜前開始 */
export const highest = (l: Block[], ids: string[]) => { const me = l.filter((x) => ids.includes(x.id)), head = me.find((x) => x.id === ids[0]); return head ? LAST - (Math.max(...me.map((x) => x.from)) - head.from) : LAST; };
/** 有積木被擠過午夜 */
export const tooLate = (l: (Block | Item)[]) => l.some((x) => ('from' in x ? x.from : x.start_time === OVER ? DAY : 0) > LAST_MIN);
const LAST_MIN = 1439, OVER = '24:00';
/** 放在別塊的中間時:落在上半就插到它前面,下半就接在它後面;訂單與固定時間一律接在後面 */
export function landAt(l: Block[], w: Wall[], ids: string[], top: number): number {
  let t = clamp(Math.round(top / STEP) * STEP, 0, highest(l, ids)); const rest = l.filter((x) => !ids.includes(x.id)), hard = [...rest.filter(locked), ...w.filter((x) => x.solid)], point = l.find((x) => x.id === ids[0])?.item.kind === 'start';
  for (let again = true; again;) { again = false; for (const x of hard) if ((point ? x.from < t : x.from <= t) && t < x.to) { t = x.to; again = true; } }
  const on = rest.find((x) => !locked(x) && x.from < t && t < x.to);
  return !on ? t : t - on.from < (on.to - on.from) / 2 ? on.from : on.to;
}
/** 把整疊移到 at,其餘被壓到的往後讓 */
export function moveTo(l: Block[], w: Wall[], ids: string[], at: number): Block[] {
  const head = l.find((x) => x.id === ids[0]); if (!head) return l;
  const d = at - head.from; return settle(l.map((x) => (ids.includes(x.id) ? { ...x, from: x.from + d, to: x.to + d } : x)), w, ids);
}
export function settle(l: Block[], w: Wall[], fixed: string[]): Block[] {
  const active = l.filter((x) => fixed.includes(x.id)), rest = sort(l.filter((x) => !fixed.includes(x.id))), hard = [...rest.filter(locked), ...w.filter((x) => x.solid)], out: Block[] = [...active];
  for (const x of rest) {
    // 只推被這次動作壓到的;指定時間剛好落在前一塊中間時,前一塊留在原位(並排顯示)
    if (locked(x) || !active.some((a) => hit(a, x) && !(fixed.includes(a.id) && x.from < a.from))) { out.push(x); continue; }
    let from = x.from; const len = x.to - x.from;
    for (let again = true; again;) { again = false; for (const o of [...active, ...hard]) if (hit(o, { from, to: from + len })) { from = o.to; again = true; } }
    const y = { ...x, from, to: from + len }; active.push(y); out.push(y);
  }
  return sort(out);
}
/** after 之後第一個放得下的空位 */
export function openSpot(l: Block[], w: Wall[], len: number, after: number): number {
  let t = after; const busy = [...l, ...w.filter((x) => x.solid)];
  for (let again = true; again;) { again = false; for (const o of busy) if (hit(o, { from: t, to: t + Math.max(len, 1) })) { t = o.to; again = true; } }
  return t;
}
/** 新積木預設放在最後一塊下面、隔一格,不直接連上 */
export const nextSpot = (l: Block[], w: Wall[], len: number, floor = 0) => openSpot(l, w, len, Math.max(floor, l.some((x) => !isStay(x.item)) ? up(Math.max(...l.filter((x) => !isStay(x.item)).map((x) => x.to)) + SLOT, SLOT) : 9 * 60));
/** 抵達那天,景點與用餐從落地後一小時開始找空位;交通與集合可能是要去機場,不限制 */
export function floorOf(b: Bundle, day: number, kind: Item['kind']): number {
  const { arrive } = legsOf(b), date = dateOfDay(b.trip.depart_date, day); if (!['place', 'meal', 'free', 'split'].includes(kind)) return 0; if (arrive && date === arrive.slice(0, 10)) return up(toMin(arrive.slice(11, 16)) + 60, SLOT);
  const free = freeOn(b, day)?.from ?? 0; return free < DAY ? up(free, SLOT) : 0;
}

/** 把位置寫回積木:時間、順序、交通積木的名稱 */
export function toItems(list: Item[], blocks: Block[]): Item[] {
  const memos = list.filter((i) => i.kind === 'memo'), seq = [...blocks.map((x) => x.item), ...memos];
  return seq.map((i, k) => {
    const x = blocks.find((y) => y.id === i.id); if (!x) return i.sort_order === k ? i : { ...i, sort_order: k };
    const t = x.from > LAST_MIN ? OVER : toHM(x.from), flex = !isFixed({ ...i, start_time: t }) && i.kind !== 'start', stay = i.start_time === t; // 沒動到的積木保留原定時間,航班恢復準時才回得去
    const want = flex ? (stay && i.data?.want) || t : stay && i.kind === 'start' ? i.data?.want : undefined;
    const title = i.kind === 'transport' && i.data?.auto ? autoTitle(i.data.mode, neighbor(seq, k + 1, 1)).slice(0, 80) : i.title;
    const { want: _w, ...rest } = i.data ?? {}, data = i.data?.want === want ? i.data ?? null : want ? { ...rest, want } : Object.keys(rest).length ? rest : null;
    return i.start_time === t && i.sort_order === k && title === i.title && data === (i.data ?? null) ? i : { ...i, start_time: t, sort_order: k, title, data };
  });
}
/** 加入或修改一塊積木之後的整天。at = 指定時間(分),null = 自動找空位 */
export function putItem(list: Item[], w: Wall[], row: Item, at: number | null, floor = 0): Item[] {
  const old = list.find((i) => i.id === row.id), rest = list.filter((i) => i.id !== row.id);
  if (row.kind === 'memo') return toItems([...rest, row], blocksOf(rest, w));
  const base = blocksOf(rest, w), len = lenOf(row);
  const was = old && old.kind !== 'memo' ? blocksOf(list, w).find((x) => x.id === row.id)! : null, below = was ? stackOf(blocksOf(list, w), row.id).slice(1) : [];
  const from = at === null ? nextSpot(base, w, len, floor) : at; // 使用者填的時間一分不差照放
  const me: Block = { id: row.id, from, to: from + len, item: row };
  // 改了長度或時間:原本扣在下面的跟著走
  const d = was ? me.to - was.to : 0, moved = base.map((x) => (below.includes(x.id) && d ? { ...x, from: x.from + d, to: x.to + d } : x));
  return toItems([...rest, row], settle([...moved, me], w, [row.id, ...(d ? below : [])]));
}
/** 兩個有座標的地點之間,留的時間不夠走 */
export function tight(l: Block[]): string[] {
  const s = l.filter((x) => x.item.kind !== 'split' && x.item.kind !== 'free' && x.item.kind !== 'stay'), out: string[] = [];
  for (let k = 1; k < s.length; k++) {
    const p = s[k - 1], q = s[k]; if (p.item.kind === 'transport' || q.item.kind === 'transport') continue;
    const need = roughMin(p.item, q.item, suggestMode(p.item, q.item)), gap = q.from - p.to;
    if (need && need >= 10 && gap < need - 5 && gap >= 0) out.push(tx`「${p.item.title}」到「${q.item.title}」路程約 ${need} 分鐘，中間${gap ? tx`只留 ${gap} 分鐘` : '沒有留時間'}`);
  }
  return out;
}
/** 時間重疊的並排顯示 */
export function lanes(spans: { key: string; from: number; to: number }[]): Map<string, { col: number; cols: number }> {
  const out = new Map<string, { col: number; cols: number }>(), s = [...spans].sort((p, q) => p.from - q.from || q.to - p.to); let group: typeof s = [], end = -1;
  const flush = () => { const ends: number[] = [], col = new Map<string, number>(); for (const x of group) { let c = ends.findIndex((e) => e <= x.from); if (c < 0) c = ends.length; ends[c] = x.to; col.set(x.key, c); } for (const x of group) out.set(x.key, { col: col.get(x.key)!, cols: ends.length }); group = []; };
  for (const x of s) { if (x.from >= end && group.length) flush(); group.push(x); end = Math.max(group.length > 1 ? end : -1, x.to); } flush();
  return out;
}
export { plusMin };
