// 行李清單:依目的地、天數、季節和同行的人先列好。勾選、隱藏、自己加的都存在 trip_tasks(key 最長 40 字)
import { tripDays } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { isMulti, stopsOf } from '@core/route.ts';
import { join, landName, tx } from './i18n.ts';
import { nameOf } from './globe.ts';
import { inland } from './legs.ts';
import { countryOf } from './locale.ts';
import { full, homeLand, landsOf } from './trek.ts';

export type Pack = { key: string; name: string; done: boolean; own: boolean };
export type PackGroup = { name: string; items: Pack[] };
/** 插座形式與電壓。查不到的國家只提醒帶轉接頭 */
const PLUG: Record<string, string> = { TW: 'A,B 110', JP: 'A 100', US: 'A,B 120', CA: 'A,B 120', MX: 'A,B 127', PH: 'A,B,C 220', TH: 'A,B,C 230', VN: 'A,C 220', KH: 'A,C,G 230', LA: 'A,B,C 230', CN: 'A,C,I 220', KR: 'C,F 220', ID: 'C,F 230', HK: 'G 220', MO: 'G 220', SG: 'G 230', MY: 'G 240', GB: 'G 230', IE: 'G 230', AE: 'G 230', AU: 'I 230', NZ: 'I 230', AR: 'I 220', IN: 'C,D,M 230', NP: 'C,D,M 230', LK: 'D,G 230', MM: 'C,D,F,G 230', FR: 'C,E 230', BE: 'C,E 230', CZ: 'C,E 230', PL: 'C,E 230', DE: 'C,F 230', ES: 'C,F 230', PT: 'C,F 230', NL: 'C,F 230', AT: 'C,F 230', GR: 'C,F 230', HU: 'C,F 230', SE: 'C,F 230', NO: 'C,F 230', FI: 'C,F 230', IS: 'C,F 230', HR: 'C,F 230', TR: 'C,F 230', EG: 'C,F 220', DK: 'C,K 230', IT: 'C,F,L 230', CH: 'C,J 230', ZA: 'C,M,N 230', BR: 'C,N 127–220' };
export type Season = 'hot' | 'mild' | 'cold';
/** 用緯度和月份粗略判斷冷熱,只影響衣物建議 */
export function seasonOf(lat: number | null, month: number | null): Season | null {
  if (lat === null) return null; const a = Math.abs(lat); if (a < 20) return 'hot'; if (month === null) return null; const m = lat < 0 ? ((month + 5) % 12) + 1 : month; // 南半球換成北半球的月份
  if (a >= 60) return m >= 6 && m <= 8 ? 'mild' : 'cold'; if (m >= 6 && m <= 9) return a < 48 ? 'hot' : 'mild'; if (m === 12 || m <= 2) return a >= 27 ? 'cold' : 'mild'; if ((m === 3 || m === 11) && a >= 42) return 'cold'; return 'mild';
}
/** 需要帶的轉接頭;跟家裡一樣就不用 */
export function plugOf(country: string | null, home: string | null): { types: string; volt: string } | null {
  const p = country ? PLUG[country] : null; if (!p) return null; const [types, volt] = p.split(' '), mine = home ? PLUG[home]?.split(' ')[0].split(',')[0] : null; // 用家裡最常見的插頭來比
  return mine && types.split(',').includes(mine) ? null : { types: types.replace(/,/g, '/'), volt };
}
// 日本不接受台灣發的國際駕照,要帶日文譯本;日本駕照到台灣則要中文譯本
export const DONE = 'pack:', OWN = 'pack+:', HIDE = 'pack-:', MAX = 30;
export function packList(b: Bundle): PackGroup[] {
  const t = b.trip, tasks = new Set(b.tasks), home = homeLand(t), many = isMulti(t), lands = many ? landsOf(t).filter((x) => x !== home) : [countryOf(t)].flatMap((x) => x ?? []), country = lands[0] ?? (many ? null : countryOf(t)), abroad = many ? lands.length > 0 : country ? country !== (home ?? '') : !inland(t), days = tripDays(t) ?? 3, need = (x: string) => t.needs.includes(x);
  // 好幾站時:衣服照每一站的天氣準備,插座每個國家都列
  const lats = stopsOf(t).flatMap((s) => full(s).lat ?? []), month = t.depart_date ? Number(t.depart_date.slice(5, 7)) : null, seasons = new Set(lats.map((x) => seasonOf(x, month))), tropic = lats.some((x) => Math.abs(x) < 23), plugs = lands.flatMap((x) => { const p = plugOf(x, home); return p ? [{ ...p, land: landName(x, nameOf(x)) }] : []; }), plug = plugs[0] ?? null, blind = lands.some((x) => !PLUG[x]);
  const g: [string, [string, string | false][]][] = [
    ['證件與錢', [['passport', abroad && '護照'], ['id', !abroad && '身分證件'], ['tickets', '機票與訂房確認的截圖'], ['card', '信用卡'], ['cash', abroad ? '當地現金' : '現金'], ['insurance', abroad && '旅遊保險資料'], ['license', b.bookings.some((x) => x.type === 'car' && !x.status.startsWith('cancel')) && (!abroad ? '駕照' : home === 'TW' && lands.includes('JP') ? '駕照正本與日文譯本' : home === 'JP' && lands.includes('TW') ? '駕照正本與中文譯本' : '國際駕照與本國駕照')]]],
    ['電子用品', [['charger', '充電器與充電線'], ['bank', '行動電源（要隨身帶，不能托運）'], ['plug', abroad && (many && plugs.length ? tx`轉接頭（${join(plugs.map((p) => `${p.land} ${p.types}`))}）` : plug ? tx`轉接頭（當地是 ${plug.types} 型插座，${plug.volt}V）` : !country || blind ? '轉接頭' : false)], ['sim', abroad && 'eSIM 或 SIM 卡'], ['earphone', '耳機']]],
    ['衣物', [['tops', tx`上衣 ${Math.min(days, 7)} 件`], ['under', tx`內衣褲 ${Math.min(days + 1, 8)} 套`], ['socks', tx`襪子 ${Math.min(days + 1, 8)} 雙`], ['bottoms', tx`褲子或裙子 ${Math.max(1, Math.min(4, Math.ceil(days / 2)))} 件`], ['shoes', '好走的鞋'], ['pajamas', '睡衣'], ['coat', seasons.has('cold') && '厚外套'], ['warm', seasons.has('cold') && '發熱衣、手套與圍巾'], ['jacket', (seasons.has('mild') || seasons.has('hot')) && '薄外套（冷氣房也用得到）'], ['hat', seasons.has('hot') && '帽子與太陽眼鏡'], ['temple', lands.some((x) => ['TH', 'KH', 'LA', 'MM'].includes(x)) && '長褲與有袖上衣（進寺廟要穿）']]],
    ['盥洗與藥品', [['wash', '牙刷與保養品'], ['meds', '個人藥品'], ['firstaid', '常備藥與 OK 繃'], ['sun', seasons.has('hot') && '防曬乳'], ['bug', tropic && '防蚊液'], ['laundry', days > 6 && '旅行用洗衣精']]],
    ['其他', [['umbrella', '摺疊傘'], ['bottle', '水壺'], ['bags', '髒衣袋'], ['kids', need('親子') && '孩子的備用衣物與零食'], ['stroller', need('親子') && '推車或背巾'], ['elder', need('長輩') && '長輩的慢性病用藥與藥單'], ['aid', need('行動不便') && '輔具與備用電池']]],
  ];
  const out = g.map(([name, l]) => ({ name, items: l.flatMap(([id, n]) => (n && !tasks.has(HIDE + id) ? [{ key: id, name: n, done: tasks.has(DONE + id), own: false }] : [])) }));
  const own = b.tasks.filter((k) => k.startsWith(OWN)).map((k) => k.slice(OWN.length)); if (own.length) out.push({ name: '自己加的', items: own.map((n) => ({ key: `+${n}`, name: n, done: tasks.has(`${DONE}+${n}`), own: true })) });
  return out.filter((x) => x.items.length);
}
export const packCount = (l: PackGroup[]) => { const a = l.flatMap((x) => x.items); return { done: a.filter((x) => x.done).length, all: a.length }; };
