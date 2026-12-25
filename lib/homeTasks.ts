// 首頁「接下來要做的」:把提醒、準備步驟、訂單、簽證、行李排成一份,最急的在前,最多三件。只整理,不改動任何資料。
import { addDays, daysUntil } from '@core/dates.ts';
import { canOrder, type Bundle } from '@core/types.ts';
import { KIND_NAME, todosOf } from './checklist.ts';
import { nameOf } from './globe.ts';
import { join, landName, tr, tx } from './i18n.ts';
import { guideOf } from './missions.ts';
import { packCount, packList } from './packing.ts';
import { buildReminders } from './reminders.ts';
import { visasOf } from './visa.ts';

export type HomeTask = { key: string; icon: 'bell' | 'next' | 'visa' | 'book' | 'pack'; title: string; sub: string; /** 有時間壓力的才有:今天、明天、出發前 */ when: string | null; to: 'trip' | 'list' | 'pack' };
export function homeTasks(b: Bundle, now: string, max = 3): HomeTask[] {
  const today = now.slice(0, 10), g = guideOf(b, today), left = daysUntil(b.trip.depart_date, today); if (g.phase !== 'before') return [];
  const urgent: HomeTask[] = [], rest: HomeTask[] = [];
  // 倒數、簽證、行李的提醒,下面都有自己的一列
  for (const r of buildReminders(b, now)) if (r.at.slice(0, 10) <= addDays(today, 1) && !/-(d\d+|visa\d+|pack)$/.test(r.key)) urgent.push({ key: r.key, icon: 'bell', title: r.title, sub: r.body, when: r.at.slice(0, 10) === today ? '今天' : '明天', to: 'trip' });
  const visas = b.items.length ? visasOf(b).filter((x) => !x.done) : [], merged = g.next?.id === 'passport' && visas.length > 0; // 「檢查護照與簽證」和簽證那一列是同一件事
  if (g.next && !merged) rest.push({ key: 'next', icon: 'next', title: g.next.title, sub: tr('現在做這件事'), when: null, to: 'trip' });
  if (left !== null && b.items.length) {
    const open = canOrder(b) ? todosOf(b).filter((x) => x.state === 'open') : [],  { done, all } = packCount(packList(b));
    if (visas.length) (left <= 21 ? urgent : rest).push({ key: 'visa', icon: 'visa', title: merged ? g.next!.title : tx`${visas.length} 個國家的簽證要確認`, sub: join(visas.map((x) => landName(x.a, nameOf(x.a)))), when: left <= 21 ? '出發前' : null, to: 'list' });
    if (open.length) rest.push({ key: 'book', icon: 'book', title: tx`${open.length} 項還沒訂`, sub: join([...new Set(open.map((x) => tr(KIND_NAME[x.kind])))]), when: null, to: 'list' });
    if (done < all && left <= 14) (left <= 2 ? urgent : rest).push({ key: 'pack', icon: 'pack', title: tx`行李還有 ${all - done} 樣`, sub: tr('先放護照、機票截圖和信用卡'), when: left <= 2 ? '出發前' : null, to: 'pack' });
  }
  return [...urgent, ...rest].slice(0, max);
}
