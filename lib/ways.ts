// 給 AI 看的路程說明(中文,不顯示在畫面上)
import { toHM } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { treksOf, type Trek } from './trek.ts';

const at = (m: number) => toHM(((m % 1440) + 1440) % 1440);
function how(x: Trek): string {
  if (x.booked.length) return '已訂票'; if (x.lost) return '查不到可以搭的航線，提醒使用者確認'; if (x.mode !== 'plane') return '走陸路或搭船'; if (!x.route) return '不確定有沒有直飛';
  const via = x.route.hops.slice(0, -1).map((h) => h.to.iata); return via.length ? `沒有直飛，轉機 ${via.length} 次（經 ${via.join('、')}）` : '有直飛';
}
export const waysText = (b: Bundle): string[] => treksOf(b).map((x) => `第${x.day}天 ${x.from.name}→${x.to.name}：${how(x)}，${at(x.dep)} 出發，${x.arr >= 1440 ? `第${x.day + Math.floor(x.arr / 1440)}天 ` : ''}${at(x.arr)} 抵達（當地時間）${x.given ? '，時間是使用者自己排的，不能改' : x.booked.length ? '' : '，時間是估的'}`.slice(0, 200));
