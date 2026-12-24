// 沿途簽證:會入境或轉機的國家,要先辦什麼、去哪裡查。規定看護照決定,這裡只提醒常見的,一律請使用者到官方網站確認
import type { Lang } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { portOf } from './air.ts';
import { airportsIn } from './airports.ts';
import { homeLand, landsOf, treksOf } from './trek.ts';

/** 入境前要在網路上先填的表 */
export const FORM: Record<string, [string, string]> = { JP: ['Visit Japan Web', 'https://www.vjw.digital.go.jp/'], KR: ['韓國電子入境卡', 'https://www.e-arrivalcard.go.kr/'], TH: ['泰國數位入境卡 TDAC', 'https://tdac.immigration.go.th/'], MY: ['馬來西亞入境卡 MDAC', 'https://imigresen-online.imi.gov.my/mdac/main'], ID: ['All Indonesia 入境申報', 'https://allindonesia.imigrasi.go.id/'], PH: ['菲律賓 eTravel', 'https://etravel.gov.ph/'] };
/** 各語言使用者最可能需要的官方簽證查詢 */
export const ENTRY: Record<Lang, [string, string]> = { zh: ['外交部：各國簽證與入境', 'https://www.boca.gov.tw/'], ja: ['外務省 海外安全ホームページ', 'https://www.anzen.mofa.go.jp/'], ko: ['외교부 해외안전여행', 'https://www.0404.go.kr/'], en: ['IATA Travel Centre', 'https://www.iatatravelcentre.com/'] };
const SCHENGEN = new Set('AT,BE,BG,HR,CZ,DK,EE,FI,FR,DE,GR,HU,IS,IT,LV,LI,LT,LU,MT,NL,NO,PL,PT,RO,SK,SI,ES,SE,CH'.split(','));
/** ETIAS、英國 ETA 轉機免辦是 2026 年 12 月查的,會變;其他是長期的規定 */
function tipOf(a: string, home: string | null, pass: boolean): string {
  if (home === 'TW' && a === 'CN') return pass ? '在中國大陸轉機，換航站或要出機場時需要台胞證。' : '台灣護照要有台胞證。';
  if (home === 'TW' && a === 'HK' && !pass) return '台灣護照要先辦預辦入境登記，或持有效台胞證。';
  if (a === 'US') return pass ? '在美國轉機也算入境，免簽旅客要先辦 ESTA，其他人要有簽證。' : '免簽旅客要先辦 ESTA，其他人要有簽證。';
  if (a === 'CA') return pass ? '在加拿大轉機，免簽旅客也要先辦 eTA，其他人要有簽證。' : '免簽旅客搭機前要先辦 eTA，其他人要有簽證。';
  if (a === 'GB') return pass ? '在機場管制區內轉機目前不用 ETA；要入境換機場或過夜就要先辦。' : '免簽旅客要先辦 ETA，其他人要有簽證。';
  if (a === 'NZ') return pass ? '在紐西蘭轉機，免簽旅客也要先辦 NZeTA。' : '免簽旅客要先辦 NZeTA，其他人要有簽證。';
  if (a === 'AU') return pass ? '在澳洲轉機可能需要過境簽證，訂票前先確認。' : '除了紐西蘭護照，都要先辦電子旅行許可或簽證。';
  if (SCHENGEN.has(a) && !(home && SCHENGEN.has(home))) return pass ? '在申根國家的機場轉機，有些護照需要過境簽證，訂票前先確認。' : '申根區免簽通常是 180 天內最多 90 天。ETIAS 預計 2027 年上路，出發前查一下開始了沒。';
  return pass ? '有些國家轉機也要簽證，訂票前先確認。' : '出發前確認你的護照要不要簽證、能停留幾天。';
}
export type Visa = { a: string; pass: boolean; key: string; tip: string; form: [string, string] | null; done: boolean };
/** 會入境的國家照順序,接著是只轉機的。home 那一國不用 */
export function visasOf(b: Bundle): Visa[] {
  const home = homeLand(b.trip), visit = landsOf(b.trip).filter((a) => a !== home), pass: string[] = [], tasks = new Set(b.tasks);
  for (const x of treksOf(b)) { // 訂了票照票上的機場,還沒訂照估的路線
    const l = x.booked.length ? x.booked.slice(0, -1).flatMap((y) => portOf(y.live?.to?.iata ?? airportsIn(y.title)[1]?.iata)?.country ?? []) : (x.route?.hops.slice(0, -1) ?? []).map((h) => h.to.country);
    for (const a of l) if (a !== home && a !== x.from.country && a !== x.to.country && !visit.includes(a) && !pass.includes(a)) pass.push(a);
  }
  return [...visit.map((a) => [a, false] as const), ...pass.map((a) => [a, true] as const)].map(([a, p]) => ({ a, pass: p, key: `fly:visa:${a}`, tip: tipOf(a, home, p), form: p ? null : FORM[a] ?? null, done: tasks.has(`fly:visa:${a}`) }));
}
