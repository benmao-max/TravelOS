// 旅伴與變更紀錄的文字。純函式
import type { TripEvent } from '@core/types.ts';
import { tr, tx } from './i18n.ts';
export const nameOf = (x: { name: string | null; me?: boolean }) => x.name ?? tr(x.me ? '你' : '旅伴');
/** 頭像上的字:中文名字取最後一個字(小明、小美才分得出來),其他取第一個字母 */
export const letterOf = (name: string) => { const l = [...name.trim()]; return (/^\p{Script=Han}{2,4}$/u.test(name.trim()) ? l.at(-1)! : l[0] ?? '?').toUpperCase(); };
/** 同一個人連續做同一件事(例如拖了好幾次)只算一次。list 是新的在前 */
export const tidy = (list: TripEvent[]) => list.filter((e, i) => { const p = list[i - 1]; return !(p && p.who === e.who && p.me === e.me && p.what === e.what); });
/** 別人剛剛改了什麼。一次很多項時只說最新的一項 */
export function news(old: TripEvent[] | null, now: TripEvent[]): string | null {
  if (!old) return null; const from = Math.max(0, ...old.map((e) => e.id)), l = tidy(now.filter((e) => !e.me && e.id > from)); if (!l.length) return null;
  const who = nameOf({ name: l[0].who }); return l.length > 1 ? tx`${who}：${l[0].what}，還有 ${l.length - 1} 項變更` : tx`${who}：${l[0].what}`;
}
