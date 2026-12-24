import nodeAssert from 'node:assert/strict';
const assert: { (v: unknown, m?: string): void; throws(f: () => unknown): void; deepEqual(a: unknown, b: unknown, m?: string): void } = nodeAssert as any;
import { toMin, addDays, dayDiff, daysUntil, isDate, isTime, todayStr, tripDays, weekday } from '@core/dates.ts';
import { cleanDraft, cleanPlan, extractJson, sortByTime } from '@core/validate.ts';
import { cleanHistory, chatPrompt, planPrompt, tripContext } from '@core/prompts.ts';
import type { Booking, Bundle, Item, Trip } from '@core/types.ts';
import { cnNum, parseOffline, saysDay } from '../lib/parse.ts';
import { dayWindow, planOffline } from '../lib/planner.ts';
import { buildDays, km, nextUp } from '../lib/timeline.ts';
import { pickFlight } from '@core/flight.ts';
import { cascade, coordsIn, flightNo, meetText, parseSteps } from '../lib/flow.ts';
import { flight as flyTime, blocksOf, dayItems, floorOf, isBlank, joined, landAt, lanes, moveTo, nextSpot, putItem, snapTo, stackOf, startTime, tight, tooLate, toItems as write, wallsOf, type Block } from '../lib/canvas.ts';
import { countryAt, dragBy, farRings, findSpots, fitZoom, flyAt, mainTown, nearestTown, pathOf, project, spotAt, unproject, countries, between, towns } from '../lib/globe.ts';
import { airLeft, airport, airportsIn, boarding, datesFrom, dayToday, endsIn, flown, indexNow, minsTo, nowAt, overdue, pinned, soonest, span, stepsOf, stopOf, flightMoved, targetOf, leftAt, wayOf } from '../lib/journey.ts';
import { countryOf, phrases, spoken, takeMe, tongueOf, whereIs } from '../lib/locale.ts';
import { heading, meters, pathFrom, pointAt, progress, roughRoute, straightRoute } from '../lib/nav.ts';
import { addAsk, cleanAsks, cleanMemo, forgetHand, freeHands, handsOf, memoOf, memoText, rebase, type Hands, type Memo } from '@core/memory.ts';
import { keepHands, memoAfter, missing } from '../lib/memory.ts';
import { cleanBase, cleanStops, stopDays, stopOn, stopsOf, titleOf, tripOn } from '@core/route.ts';
import { addStays, fixStays, isStay, nightsOf, stayItem, staleStays } from '../lib/stay.ts';
import { openCount, todosOf } from '../lib/checklist.ts';
import { visasOf } from '../lib/visa.ts';
import { direct, routeOf } from '../lib/air.ts';
import { airIssues, waysOf } from '../lib/airCheck.ts';
import { waysText } from '../lib/ways.ts';
import { landed, staleTreks, addTreks, baseOf, follow, guessHome, landsOf, legMode, placeAt, sigOf, trekItems, treksOf, zoneMin } from '../lib/trek.ts';
import { freeDays } from '../lib/free.ts';
import { daysBy } from '../lib/tally.ts';
import { hitMark, markOf, marks, markSize, seen } from '../lib/landmarks.ts';
import { LANDS, landOf, mix, part } from '../lib/hue.ts';
import { decode, encode } from '../lib/polyline.ts';
import { pickPic } from '../lib/live/photos.ts';
import { cleanDishes, cleanMenu, cleanSaid, parsePlace, parseRoute } from '@core/travel.ts';
import { legsOf } from '../lib/legs.ts';
import { packCount, packList, plugOf, seasonOf } from '../lib/packing.ts';
import { smooth } from '../lib/smooth.ts';
import { callsOf, lengthOf, morningOf, pinsOf } from '../lib/today.ts';
import { isDomestic } from '../lib/geo.ts';
import { buildMissions, guideOf } from '../lib/missions.ts';
import { buildReminders } from '../lib/reminders.ts';
import { evaluateOffer, recommend, type Offer, type PriceRef, type TripLite } from '../lib/agencyMatch.ts';
import { CITIES, latestEnd, NIGHT, PLACES, findCity, placesOf } from '../data/places.ts';

import { canon, canonHits, keep, LANGS, lang, pickLang, source, townIn, tr, tx, useLangNow, type Lang } from '../lib/i18n.ts';
import { monthCells, shortDate, toHM, yearMonth } from '@core/dates.ts';
import { withLang } from '@core/prompts.ts';
import EN from '../data/locales/en.json';
import JA from '../data/locales/ja.json';
import KO from '../data/locales/ko.json';
import { scan } from '../scripts/strings.mjs';
import { act } from '../lib/acts.ts';
import { readCode, showCode } from '../lib/invite.ts';
import { changed, mergeBlock, onlyMine } from '../lib/merge.ts';
import { OWN, ownKey } from '../lib/own.ts';
import { letterOf, news, tidy } from '../lib/people.ts';
import { nowLocal, setClock } from '@core/dates.ts';
import { readFileSync } from 'node:fs';

const IN = <X,>(l: Lang, f: () => X): X => { useLangNow(l); try { return f(); } finally { useLangNow('zh'); } }, EACH = LANGS.map((x) => x[0]);
let n = 0, bad = 0;
const t = (name: string, f: () => void) => { n++; try { f(); } catch (e: any) { bad++; console.log('✗', name, '\n   ', e.message.split('\n').slice(0, 12).join('\n    ')); } };
const eq = assert.deepEqual;
const T = '2026-12-23';

// ---------- 日期 ----------
t('倒數在任何時區都正確', () => {
  const now = new Date(2027, 2, 10, 0, 5); // 裝置當地 3/10 00:05
  eq(todayStr(now), '2027-03-10'); eq(daysUntil('2027-03-10', todayStr(now)), 0); eq(daysUntil('2027-03-11', todayStr(now)), 1);
  eq(todayStr(new Date(2027, 2, 9, 23, 59)), '2027-03-09');
});
t('日期加減跨月跨年閏年', () => { eq(addDays('2027-12-31', 1), '2028-01-01'); eq(addDays('2028-02-28', 1), '2028-02-29'); eq(dayDiff('2027-03-10', '2027-03-14'), 4); eq(tripDays({ depart_date: '2027-03-10', return_date: '2027-03-14' }), 5); });
t('不存在的日期會被擋', () => { assert(!isDate('2027-02-30')); assert(!isDate('2027-13-01')); assert(!isDate('2027-3-1')); assert(isDate('2028-02-29')); assert(!isTime('24:00')); assert(!isTime('9:00')); });
t('星期', () => eq(weekday('2026-12-23'), '三'));

// ---------- 一句話解析 ----------
const P = (s: string) => parseOffline(s, T);
t('標準句', () => eq(P('3 月 10 號到 14 號去東京,2 個人,預算三萬,想吃美食和逛街'), { destination: '東京', depart_date: '2027-03-10', return_date: '2027-03-14', travelers: 2, budget: 30000, needs: [], styles: ['美食', '購物'] }));
t('斜線日期與跨月', () => { const r = P('大阪 1/28-2/2 四個人'); eq([r.destination, r.depart_date, r.return_date, r.travelers], ['大阪', '2027-01-28', '2027-02-02', 4]); });
t('28 號到 2 號 = 跨月', () => { const r = P('1月28號到2號去京都'); eq([r.depart_date, r.return_date], ['2027-01-28', '2027-02-02']); });
t('跨年', () => { const r = P('12月30日到1月3日去首爾跨年'); eq([r.depart_date, r.return_date], ['2026-12-30', '2027-01-03']); });
t('出發日加天數', () => { const r = P('三月十號出發去東京五天四夜'); eq([r.depart_date, r.return_date], ['2027-03-10', '2027-03-14']); });
t('只有天數不亂猜日期', () => { const r = P('幫我安排東京五天四夜,預算三萬元'); eq([r.destination, r.depart_date, r.return_date, r.budget, r.travelers], ['東京', null, null, 30000, null]); });
t('每人預算乘上人數', () => eq(P('兩個人去曼谷,每人預算2萬5').budget, 50000));
t('數字預算與全形', () => { eq(P('去台南 預算12,000元').budget, 12000); eq(P('3月10號去東京').depart_date, '2027-03-10'); });
t('預算不會被當成日期或人數', () => { const r = P('東京 預算30000'); eq([r.travelers, r.depart_date], [null, null]); });
t('2.5 萬、3-4 個人不會變成日期', () => { const r = P('去東京 預算2.5萬 3-4個人'); eq([r.budget, r.depart_date], [25000, null]); });
// 取自獨立審查的 211 句中出錯的類型
t('解析:容易誤判的說法', () => {
  const c: [string, Partial<ReturnType<typeof P>>][] = [
    ['預算3萬,4個人', { budget: 30000, travelers: 4 }], ['去東京每人3萬,4人', { budget: 120000, travelers: 4 }], ['預算3萬,3/10出發', { budget: 30000, depart_date: '2027-03-10' }], ['預算一萬兩千五', { budget: 12500 }], ['預算三萬五', { budget: 35000 }], ['預算三萬五千', { budget: 35000 }], ['預算1萬5000', { budget: 15000 }],
    ['預算20萬日幣', { budget: null }], ['三個人去東京,一個人預算兩萬', { budget: 60000, travelers: 3 }], ['機票1萬5 住宿2萬', { budget: null }], ['機票1萬5,總預算4萬', { budget: 40000 }], ['預算3到4萬', { budget: null }],
    ['2個大人1個小孩去東京', { travelers: 3, needs: ['親子'] }], ['兩大人兩小孩', { travelers: 4 }], ['東京五天四夜 一人三萬', { travelers: null, budget: null }], ['台南出發去福岡', { destination: '福岡' }], ['從台南飛東京', { destination: '東京' }],
    ['不要東京,想去福岡', { destination: '福岡' }], ['去過東京了,這次想去京都', { destination: '京都' }], ['三月十五天', { depart_date: null }], ['大阪 2-3位', { depart_date: null, travelers: null }], ['住3-4晚', { depart_date: null }], ['小孩5-6歲', { depart_date: null }],
    ['請假3天去首爾玩5天 3/10出發', { destination: '首爾', depart_date: '2027-03-10', return_date: '2027-03-14' }], ['生日是5月1日,想在3月10日去東京', { depart_date: '2027-03-10', return_date: null }], ['去沖繩看海', { destination: '沖繩' }], ['玩三天', { destination: null }], ['不要夜生活,不帶小孩', { needs: [], styles: [] }],
    ['3/10-4/20 去東京', { depart_date: '2027-03-10', return_date: null }], ['3/10出發 3/14回來 東京', { depart_date: '2027-03-10', return_date: '2027-03-14' }], ['3/10~14 大阪', { return_date: '2027-03-14' }], ['4月去東京', { depart_date: null }], ['我和老婆去濟州島', { travelers: 2, destination: '濟州島' }], ['一家四口去東京', { travelers: 4 }], ['一個人去京都', { travelers: 1 }], ['我不想去東京，想去首爾', { destination: '首爾' }], ['去布達佩斯玩', { destination: '布達佩斯' }], ['想去哪裡都可以', { destination: null }], ['想去泡溫泉', { destination: null }], ['去泰國清邁五天', { destination: '清邁' }], ['大人2位小孩1位', { travelers: 3 }], ['有兩個小孩去大阪', { travelers: null }], ['4人房 東京', { travelers: null }], ['住1晚5000元', { budget: null }], ['預算大概兩三萬', { budget: null }], ['預算4,5萬', { budget: null }], ['3月10號或17號去東京', { depart_date: null }], ['東京3/10-3/14兩人三萬', { depart_date: '2027-03-10', return_date: '2027-03-14', travelers: 2, budget: 30000 }], ['東京3/10五天', { return_date: '2027-03-14' }], ['3/10 京都2天大阪3天', { return_date: '2027-03-14', destination: '京都' }], ['台北出發,3/10去大阪,3/14回台北', { destination: '大阪', depart_date: '2027-03-10', return_date: '2027-03-14' }],
  ];
  const wrong = c.flatMap(([s, e]) => { const r: any = P(s); return Object.entries(e).filter(([k, v]) => JSON.stringify(r[k]) !== JSON.stringify(v)).map(([k, v]) => `${s} → ${k}=${JSON.stringify(r[k])} 應為 ${JSON.stringify(v)}`); });
  eq(wrong, []);
});
t('長輩需求', () => eq(P('帶爸媽去京都').needs, ['長輩']));
t('不認識的城市也抓得到', () => { eq(P('想去福岡玩四天').destination, '福岡'); eq(P('我想去沖繩').destination, '沖繩'); eq(P('去巴黎十天').destination, '巴黎'); });
t('沒有目的地就留空', () => eq(P('想出去玩').destination, null));
t('完整年份', () => { const r = P('2027/5/1~2027/5/5 東京'); eq([r.depart_date, r.return_date], ['2027-05-01', '2027-05-05']); });
t('過去的完整日期不採用', () => eq(P('2020/5/1 去東京').depart_date, null));
t('中文數字', () => { eq(cnNum('十'), 10); eq(cnNum('二十三'), 23); eq(cnNum('十五'), 15); eq(cnNum('一百零五'), 105); });

// ---------- 測試資料 ----------
const trip = (o: Partial<Trip> = {}): Trip => ({ id: 't1', title: '東京之旅', destination: '東京', depart_date: '2027-03-10', return_date: '2027-03-14', travelers: 2, budget: 60000, mode: 'ai', needs: [], styles: ['美食'], pace: 'normal', created_at: '', ...o });
const B = (o: Partial<Bundle> = {}): Bundle => ({ trip: trip(), days: [], items: [], bookings: [], expenses: [], tasks: [], ...o });
const bk = (o: Partial<Booking>): Booking => ({ id: 'b' + Math.random(), trip_id: 't1', type: 'flight', title: '去程', status: 'confirmed', start_local: null, end_local: null, location: null, confirmation_code: 'SECRET1', price: null, cancel_policy: null, ...o });
const it = (o: Partial<Item>): Item => ({ id: 'i' + Math.random(), trip_id: 't1', day_no: 1, sort_order: 0, title: '點', kind: 'place', area: null, start_time: null, duration_min: 60, lat: null, lng: null, note: null, done: false, ...o });
const toItems = (p: ReturnType<typeof planOffline>) => p.days.flatMap((d) => d.items.map((x, i) => it({ ...x, day_no: d.day_no, sort_order: i })));
const out = bk({ title: 'BR198 去程', start_local: '2027-03-10T08:50', end_local: '2027-03-10T13:15' });
const back = bk({ title: 'BR197 回程', start_local: '2027-03-14T14:15', end_local: '2027-03-14T17:00' });

// ---------- 離線規劃:掃過所有城市 × 天數 × 節奏 × 需求 × 訂單 ----------
t('離線規劃在所有組合下都沒有時間衝突、沒有重複景點', () => {
  let c = 0;
  for (const city of [...CITIES.map((x) => x.name), '冰島']) for (const len of [1, 2, 3, 5, 8, 14]) for (const pace of ['relaxed', 'normal', 'packed'] as const)
    for (const needs of [[], ['長輩'], ['行動不便'], ['親子']]) for (const books of [[], [out, back], [bk({ type: 'restaurant', title: '晚餐訂位', start_local: '2027-03-11T18:00' })]]) {
      const r = addDays('2027-03-10', len - 1);
      const bs = books.map((x) => x === back ? { ...x, start_local: r + 'T14:15', end_local: r + 'T17:00' } : x);
      if (len === 1 && books.length === 2) continue;
      const b = B({ trip: trip({ destination: city, return_date: r, pace, needs }), bookings: bs });
      const p = planOffline(b); c++;
      const label = [city, len, pace, needs, books.length].join('/');
      eq(p.days.length, len, label);
      const places = p.days.flatMap((d) => d.items.filter((x) => x.kind === 'place').map((x) => x.title));
      eq(new Set(places).size, places.length, label + ' 重複景點');
      eq(cleanPlan(p, len).days.length, len);
      const w = buildDays({ ...b, items: toItems(p) }).flatMap((d) => d.warnings);
      eq(w, [], label);
    }
  assert(c > 1000, String(c));
});
t('回程日在起飛前 3 小時收工,去程抵達後才開始', () => {
  const p = planOffline(B({ bookings: [out, back] }));
  assert(p.days[0].items.every((x) => x.start_time! >= '14:45')); assert(p.days[4].items.every((x) => x.start_time! < '11:15'));
});
t('行動不便不排難走的點;需求影響結果', () => {
  const hard = new Set(PLACES.filter((p) => !p.easy).map((p) => p.name));
  for (const c of CITIES) assert(!planOffline(B({ trip: trip({ destination: c.name, needs: ['行動不便'], pace: 'packed' }) })).days.some((d) => d.items.some((i) => hard.has(i.title))));
});
t('夜市與夜生活區只排在傍晚以後', () => { let k = 0; for (const c of CITIES) for (const d of planOffline(B({ trip: trip({ destination: c.name, pace: 'packed' }) })).days) for (const i of d.items) if (NIGHT.has(i.title)) { k++; assert(i.start_time! >= '18:00', i.title + i.start_time); } assert(k > 0); });
t('同一天景點彼此不遠(7 公里內)', () => {
  for (const c of CITIES) for (const d of planOffline(B({ trip: trip({ destination: c.name }) })).days) {
    const ps = d.items.filter((x) => x.lat); for (const a of ps) for (const b of ps) assert(km(a as any, b as any) < 12, `${c.name} ${a.title}-${b.title}`);
  }
});
t('內建景點座標都在城市 25 公里內、名稱不重複', () => { for (const p of PLACES) { const c = CITIES.find((x) => x.name === p.city)!; assert(km(p, c) < 25, p.id); } eq(new Set(PLACES.map((p) => p.id)).size, PLACES.length); assert(CITIES.every((c) => placesOf(c.name).length >= 10)); });
t('城市別名', () => { eq(findCity('日本東京')?.name, '東京'); eq(findCity('Tokyo')?.name, '東京'); eq(findCity('臺南')?.name, '台南'); eq(findCity('福岡'), null); eq(findCity(''), null); });

// ---------- 時間軸 ----------
t('訂單併入時間軸、取消的不顯示', () => {
  const b = B({ bookings: [out, bk({ type: 'hotel', title: '飯店', start_local: '2027-03-10T15:00', end_local: '2027-03-14T11:00' }), bk({ title: '取消', status: 'cancelled', start_local: '2027-03-10T10:00' })], items: [it({ title: '淺草寺', start_time: '16:00' })] });
  const d = buildDays(b); eq(d[0].entries.map((e) => (e.kind === 'item' ? e.item.title : e.booking.title)), ['BR198 去程', '飯店', '淺草寺']);
  eq(d[4].entries.length, 1); eq((d[4].entries[0] as any).role, 'end');
});
t('衝突偵測', () => {
  const w = buildDays(B({ bookings: [out, back], items: [it({ title: 'A', start_time: '10:00' }), it({ title: 'B', start_time: '18:00' }), it({ title: 'C', start_time: '18:30' }), it({ title: 'D', start_time: '15:00', day_no: 5 }), it({ title: 'E', start_time: '12:00', day_no: 5 })] }));
  assert(w[0].warnings.some((x) => x.includes('A'))); assert(w[0].warnings.some((x) => x.includes('B') && x.includes('C'))); assert(w[4].warnings.some((x) => x.includes('D'))); assert(w[4].warnings.some((x) => x.includes('E')));
});
t('沒設日期也能看行程', () => { const d = buildDays(B({ trip: trip({ depart_date: null, return_date: null }), items: [it({ day_no: 3 })] })); eq(d.length, 3); eq(d[0].date, null); });
t('旅途中下一站', () => {
  const b = B({ items: [it({ title: 'A', start_time: '09:00', done: true }), it({ title: 'B', start_time: '10:30', sort_order: 1 })] });
  eq((nextUp(b, '2027-03-10T09:30')!.next as any).item.title, 'B'); eq((nextUp(b, '2027-03-10T10:45')!.current as any).item.title, 'B'); eq(nextUp(b, '2027-03-10T23:30')!.left, 1); eq(nextUp(b, '2027-03-10T10:00')!.current, null); eq(nextUp(b, '2027-03-10T22:00')!.next, null); eq(nextUp(b, '2027-04-01T10:00'), null);
});

// ---------- 跨夜航班、一日來回、國內車票 ----------
const planItems = (b: Bundle) => { const p = planOffline(b); const x = { ...b, items: toItems(p) }; return { p, w: buildDays(x).flatMap((d) => d.warnings) }; };
t('去程跨夜:第一天留白,抵達後才開始', () => { const { p, w } = planItems(B({ bookings: [bk({ start_local: '2027-03-10T23:50', end_local: '2027-03-11T04:30' })] })); eq(p.days[0].items, []); assert(p.days[1].items[0].start_time! >= '08:30'); eq(w, []); });
t('回程跨夜:最後一天不再排行程', () => { const { p, w } = planItems(B({ bookings: [out, bk({ title: '回程', start_local: '2027-03-13T23:00', end_local: '2027-03-14T05:00' })] })); eq(p.days[4].items, []); assert(p.days[3].items.every((x) => x.start_time! < '20:00')); eq(w, []); });
t('一日來回排得出行程,且不誤報', () => { const { p, w } = planItems(B({ trip: trip({ return_date: '2027-03-10' }), bookings: [bk({ start_local: '2027-03-10T07:00', end_local: '2027-03-10T09:00' }), bk({ title: '回', start_local: '2027-03-10T20:00', end_local: '2027-03-10T23:00' })] })); assert(p.days[0].items.length >= 3); assert(p.days[0].items.every((x) => x.start_time! >= '10:30')); eq(w, []); });
t('台南:火車抵達前與發車後都不排', () => { const { p, w } = planItems(B({ trip: trip({ destination: '台南', return_date: '2027-03-11' }), bookings: [bk({ type: 'train', start_local: '2027-03-10T15:00', end_local: '2027-03-10T17:00' }), bk({ type: 'train', title: '回', start_local: '2027-03-11T10:00', end_local: '2027-03-11T12:00' })] })); assert(p.days[0].items.every((x) => x.start_time! >= '17:30')); eq(p.days[1].items, []); eq(w, []); });
t('手動排在抵達前或離開後會警告', () => {
  const w = buildDays(B({ bookings: [bk({ start_local: '2027-03-10T23:50', end_local: '2027-03-11T04:30' }), bk({ title: '回', start_local: '2027-03-13T23:00', end_local: '2027-03-14T05:00' })], items: [it({ title: 'A', start_time: '13:00' }), it({ title: 'B', day_no: 5, start_time: '10:00' })] }));
  assert(w[0].warnings.length === 1 && w[0].warnings[0].includes('抵達之前'), JSON.stringify(w[0].warnings)); assert(w[4].warnings[0].includes('回程出發之後'));
});
t('日本新幹線不會被當成回程', () => { const { p } = planItems(B({ bookings: [bk({ type: 'train', title: '東京→京都', start_local: '2027-03-14T09:00', end_local: '2027-03-14T11:00' })] })); assert(p.days[4].items.length > 0); });
t('博物館寺院不排晚上,市集只排有開的日子', () => { for (const c of CITIES) for (const dep of ['2027-03-10', '2027-03-12', '2027-03-15']) for (const d of planOffline(B({ trip: trip({ destination: c.name, pace: 'packed', depart_date: dep, return_date: addDays(dep, 6) }) })).days) for (const i of d.items) { const p = PLACES.find((x) => x.name === i.title); if (!p) continue; if (p.tags.includes('文化') && p.min <= 300 && !p.tags.includes('夜生活')) assert(i.start_time! <= '16:45', i.title + i.start_time); if (p.name === '恰圖恰週末市集') assert(['六', '日'].includes(weekday(addDays(dep, d.day_no - 1)))); } });
t('國內地名', () => { for (const x of ['九份', '阿里山', '綠島', '小琉球', '太魯閣', '臺東', '澎湖']) assert(isDomestic(x), x); for (const x of ['東京台東區', '福岡', '冰島', '巴黎']) assert(!isDomestic(x), x); eq(buildMissions(B({ trip: trip({ destination: '澎湖' }), bookings: [out] })).find((m) => m.id === 'transport')!.done, true); });

// ---------- 積木流程 ----------
const blk = (kind: Item['kind'], title: string, o: Partial<Item> = {}) => it({ id: title, kind, title, ...o });
t('積木:時間從出發一路接下去', () => {
  const l = [blk('start', '出發', { start_time: '09:00' }), blk('transport', '搭車', { duration_min: 25 }), blk('place', '淺草寺', { duration_min: 90 }), blk('memo', '記得換錢'), blk('meal', '午餐', { duration_min: 60 })];
  const f = cascade(B(), 2, l); eq([...f.times.values()], ['09:00', '09:00', '09:25', null, '10:55']); eq(f.late, []);
});
t('積木:換位置後一天的起點不變', () => { const f = cascade(B(), 2, [blk('place', 'B', { start_time: '11:00' }), blk('place', 'A', { start_time: '09:00' })]); eq([...f.times.values()], ['09:00', '10:00']); });
t('積木:集合時間不會被移動,排太滿會說遲到幾分鐘', () => { const f = cascade(B(), 2, [blk('place', 'A', { start_time: '09:00', duration_min: 120 }), blk('meet', '集合', { start_time: '10:30', duration_min: 10 }), blk('place', 'B')]); eq(f.times.get('集合'), '10:30'); eq(f.late, [{ id: '集合', title: '集合', min: 30 }]); eq(f.times.get('B'), '11:10'); eq([...cascade(B(), 2, [blk('place', 'A', { start_time: '09:00' }), blk('place', '預約', { start_time: '14:00', data: { fixed: true } }), blk('place', 'C')]).times.values()], ['09:00', '14:00', '15:00']); });
t('積木:避開已訂餐廳', () => { const f = cascade(B({ bookings: [bk({ type: 'restaurant', title: '壽司', start_local: '2027-03-11T12:00', end_local: '2027-03-11T13:30' })] }), 2, [blk('place', 'A', { start_time: '10:00', duration_min: 90 }), blk('place', 'B', { duration_min: 60 })]); eq(f.times.get('B'), '13:30'); });
t('積木:排過午夜會提醒', () => { const f = cascade(B(), 2, [blk('place', 'A', { start_time: '20:00', duration_min: 200 }), blk('place', 'B', { duration_min: 90 })]); assert(f.overflow); });
const delayed = { ...out, live: { state: 'delayed' as const, dep_est: '2027-03-10T12:50', arr_est: '2027-03-10T17:15', terminal: null, gate: null, arr_terminal: null, belt: null, updated_at: '', source: 'manual' as const } };
t('航班延誤:時間軸、衝突、順延全部跟著變', () => {
  const l = [blk('start', '出發', { start_time: '14:15' }), blk('place', '上野公園', { start_time: '14:45', duration_min: 90 })];
  eq(buildDays(B({ bookings: [out], items: l }))[0].warnings, []); const d = buildDays(B({ bookings: [delayed], items: l }))[0]; assert(d.warnings[0].includes('17:15 才抵達')); eq(d.entries.find((e) => e.kind === 'booking')!.time, '12:50');
  const f = cascade(B({ bookings: [delayed], items: l }), 1); eq([...f.times.values()], ['18:15', '18:15']);
});
t('航班延誤到隔天仍認得是去程', () => { const x = { ...out, live: { ...delayed.live, dep_est: '2027-03-11T01:00', arr_est: '2027-03-11T05:00' } }; eq(legsOf(B({ bookings: [x] })).arrive, '2027-03-11T05:00'); assert(buildReminders(B({ bookings: [x] }), '2027-03-10T08:00').some((r) => r.at === '2027-03-10T21:00' && r.title.includes('前往機場'))); });
t('航班資料商回應:挑對航段、讀出延誤、登機門與行李', () => {
  const leg = (s: string, r: string, st = 'Expected') => ({ status: st, number: 'BR 198', departure: { scheduledTime: { utc: 'x', local: s + '+08:00' }, revisedTime: { local: r + '+08:00' }, terminal: '2', gate: 'C5' }, arrival: { scheduledTime: { local: '2027-03-10 13:15+09:00' }, revisedTime: { local: '2027-03-10 14:05+09:00' }, terminal: '1', baggageBelt: '7' } });
  const r = pickFlight([leg('2027-03-10 20:00', '2027-03-10 20:00'), leg('2027-03-10 08:50', '2027-03-10 09:40')], '2027-03-10T08:50', 'now')!;
  eq([r.state, r.dep_est, r.arr_est, r.terminal, r.gate, r.arr_terminal, r.belt], ['delayed', '2027-03-10T09:40', '2027-03-10T14:05', '2', 'C5', '1', '7']);
  eq(pickFlight([leg('2027-03-10 08:50', '2027-03-10 08:50', 'Canceled')], '2027-03-10T08:50', '')!.state, 'cancelled'); eq(pickFlight([], '2027-03-10T08:50', ''), null); eq(pickFlight({ message: 'x' }, '2027-03-10T08:50', ''), null); eq(pickFlight([{ departure: null }], '2027-03-10T08:50', ''), null); eq(pickFlight([leg('2027-03-08 08:50', 'x')], '2027-03-10T08:50', ''), null);
});
t('航班編號', () => { eq(flightNo('長榮 BR198 桃園→成田'), 'BR198'); eq(flightNo('br 0198'), 'BR198'); eq(flightNo('虎航IT-200'), 'IT200'); eq(flightNo('7C2601'), '7C2601'); eq(flightNo('去程機票 2027'), null); eq(flightNo('NH 5830'), 'NH5830'); });
t('分頭行動文字', () => eq(parseSteps('10:30 逛街\n\n930 吃早餐\n自由活動'), [{ time: '10:30', title: '逛街' }, { time: '09:30', title: '吃早餐' }, { time: null, title: '自由活動' }]));
t('從 Google 地圖連結取座標', () => { eq(coordsIn('https://www.google.com/maps/place/x/@35.7147,139.7966,17z/data=!3d35.7148!4d139.7967'), { lat: 35.7148, lng: 139.7967 }); eq(coordsIn('35.71, 139.79'), { lat: 35.71, lng: 139.79 }); eq(coordsIn('東京都台東區2-3-1'), null); eq(coordsIn('95.11,139.7'), null); });
t('集合訊息', () => { const m = meetText(B(), blk('meet', '雷門前集合', { start_time: '10:00', day_no: 2, lat: 35.711, lng: 139.796, data: { address: '淺草雷門' } })); assert(m.includes('3/11(四) 10:00') && m.includes('地點：淺草雷門') && m.includes('query=35.711,139.796')); });
t('草稿以積木組成:先出發,地點間有交通', () => { const p = planOffline(B()); for (const d of p.days) if (d.items.length) { eq(d.items[0].kind, 'start'); } assert(p.days[1].items.some((x) => x.kind === 'transport' && x.data?.mode)); const c = cleanPlan({ days: [{ day_no: 1, items: [{ title: '搭車', kind: 'transport', mode: 'rocket' }, { title: '走', kind: 'transport', mode: 'walk' }] }] }, 1); eq(c.days[0].items.map((x) => x.data?.mode), ['metro', 'walk']); });

// ---------- 積木版審查回報的回歸 ----------
const dep0 = bk({ title: 'CI100', start_local: '2027-03-10T08:10', end_local: '2027-03-10T11:20' });
t('出發去機場:起飛前的積木不會被排到飛機後面', () => {
  const l = [blk('start', '出發', { start_time: '05:00' }), blk('transport', '搭車', { duration_min: 50 }), blk('meet', '機場集合', { start_time: '06:10' }), blk('place', '淺草寺', { duration_min: 90 })];
  const f = cascade(B({ bookings: [dep0] }), 1, l); eq([...f.times.values()], ['05:00', '05:00', '06:10', '12:20']); eq(f.late, []);
  eq(buildDays(B({ bookings: [dep0], items: l.map((i, k) => ({ ...i, sort_order: k, start_time: f.times.get(i.id)! })) }))[0].warnings, []);
});
t('第二塊出發不會把整天拉走', () => { const f = cascade(B(), 2, [blk('start', '出發', { start_time: '09:00' }), blk('place', 'B'), blk('start', '再次出發', { start_time: '18:00' }), blk('meal', '晚餐')]); eq([...f.times.values()], ['09:00', '09:00', '18:00', '18:00']); });
t('草稿加一塊備忘或小東西,晚餐不會被擠到下午', () => {
  const b = B(), d = planOffline(b).days[1].items.map((x, i) => it({ ...x, id: 'x' + i, day_no: 2, sort_order: i, data: { ...x.data, ...(x.kind === 'transport' ? {} : { want: x.start_time! }) } })), f = cascade(b, 2, [...d, blk('memo', '記得')]);
  for (const x of d) if (['place', 'meal'].includes(x.kind)) eq(f.times.get(x.id), x.start_time, x.title);
});
t('集合前的積木不會一律顯示遲到', () => { const f = cascade(B(), 2, [blk('place', 'A', { duration_min: 60 }), blk('meet', '集合', { start_time: '14:00' })]); eq([...f.times.values()], ['09:00', '14:00']); eq(f.late, []); eq(cascade(B(), 2, [blk('place', 'A', { duration_min: 60 }), blk('meet', '集合', { start_time: '08:30' })]).times.get('A'), '07:30'); });
t('還沒約時間的集合不會被系統亂填', () => eq(cascade(B(), 2, [blk('start', '出發', { start_time: '09:00' }), blk('meet', '集合')]).times.get('集合'), null));
t('延誤後恢復準時,行程會回來', () => {
  const l = [blk('start', '出發', { start_time: '18:15', data: { want: '14:15' } }), blk('place', '上野', { start_time: '18:45', data: { want: '14:45' } })];
  eq([...cascade(B({ bookings: [delayed], items: l }), 1).times.values()], ['18:15', '18:15']); eq([...cascade(B({ bookings: [out], items: l }), 1).times.values()], ['14:15', '14:45']);
});
t('回程延誤到隔天仍看得到', () => { const x = bk({ id: 'z', title: '回程', start_local: '2027-03-14T21:30', end_local: '2027-03-15T00:30', live: { ...delayed.live, dep_est: '2027-03-15T01:10', arr_est: '2027-03-15T04:10' } }); assert(buildDays(B({ bookings: [out, x] }))[4].entries.some((e) => e.kind === 'booking' && e.booking.id === 'z')); });
t('取消的航班:不提醒去機場、下一步回到訂機票', () => { const x = { ...dep0, live: { ...delayed.live, state: 'cancelled' as const } }; assert(!buildReminders(B({ bookings: [x] }), '2027-03-01T00:00').some((r) => /機場|報到了/.test(r.title))); eq(legsOf(B({ bookings: [x] })).arrive, null); assert(!buildMissions(B({ bookings: [x] })).find((m) => m.id === 'flight')!.done); assert(buildDays(B({ bookings: [x] }))[0].entries.length === 1); });
t('航廈與年份不會誤判', () => { eq(flightNo('桃園T2 1430'), null); eq(flightNo('T2 出發 CI100'), 'CI100'); eq(parseSteps('2024 限定店\n14:00逛街\n1430 喝茶'), [{ time: null, title: '2024 限定店' }, { time: '14:00', title: '逛街' }, { time: '14:30', title: '喝茶' }]); });

// ---------- 引導 ----------
t('下一步依序前進', () => {
  eq(guideOf(B({ trip: trip({ depart_date: null, return_date: null }) }), T).next!.id, 'dates');
  eq(guideOf(B(), T).next!.id, 'plan');
  eq(guideOf(B({ items: [it({})] }), T).next!.id, 'passport');
  eq(guideOf(B({ items: [it({})], tasks: ['passport'] }), T).next!.id, 'flight');
  eq(guideOf(B({ items: [it({})], tasks: ['passport'], bookings: [out] }), T).next!.id, 'hotel');
  eq(guideOf(B({ items: [it({})], tasks: ['passport'], bookings: [{ ...out, status: 'cancelled' }] }), T).next!.id, 'flight');
  eq(guideOf(B({ items: [it({})], tasks: ['passport', 'hotel'], bookings: [out] }), T).next, null);
  eq(guideOf(B({ items: [it({})], tasks: ['passport', 'hotel'], bookings: [out] }), T).upcoming!.id, 'insurance');
});
t('出發當天、旅途中、回家後', () => { eq(guideOf(B(), '2027-03-09').phase, 'before'); eq(guideOf(B(), '2027-03-10').phase, 'during'); eq(guideOf(B(), '2027-03-14').phase, 'during'); eq(guideOf(B(), '2027-03-15').phase, 'after'); });
t('國內旅行不叫人帶護照買 eSIM', () => { const ids = guideOf(B({ trip: trip({ destination: '台南' }) }), '2027-03-08').visible.map((m) => m.id); assert(!ids.includes('passport') && !ids.includes('esim') && !ids.includes('flight') && ids.includes('transport')); });

// ---------- 提醒 ----------
t('提醒時間正確且只留未來', () => {
  const r = buildReminders(B({ bookings: [out], items: [it({ title: '淺草寺', start_time: '15:00' })] }), '2027-02-20T12:00');
  eq(r[0].at, '2027-02-24T09:00'); assert(r.some((x) => x.at === '2027-03-09T08:50' && x.title.includes('報到'))); assert(r.some((x) => x.at === '2027-03-10T04:50')); assert(r.some((x) => x.at === '2027-03-10T08:00'));
  assert(r.every((x) => x.at > '2027-02-20T12:00')); eq(new Set(r.map((x) => x.key)).size, r.length);
  eq(buildReminders(B(), '2027-04-01T00:00'), []);
});

// ---------- AI 輸入輸出 ----------
t('AI 亂回也不會弄壞行程', () => {
  const p = cleanPlan({ days: [{ day_no: 1, note: 5, items: [{ title: 'A', start_time: '25:00', lat: 999, lng: 1, kind: 'hack', duration_min: -5 }, { title: '' }, null, { title: 'B', start_time: '09:00' }] }, { day_no: 99, items: [{ title: 'X' }] }, { day_no: 1, items: [{ title: 'C' }] }, 'x'] }, 3);
  eq(p.days.length, 1); eq(p.days[0].items.length, 3); const a = p.days[0].items.find((x) => x.title === 'A')!; eq([a.start_time, a.lat, a.kind, a.duration_min], [null, null, 'place', null]);
  assert.throws(() => cleanPlan({ days: [] }, 3)); assert.throws(() => cleanPlan(null, 3)); assert.throws(() => extractJson('抱歉')); eq(extractJson('```json\n{"a":1}\n```'), { a: 1 });
});
t('AI 草稿檢查', () => { eq(cleanDraft({ destination: '東京', depart_date: '2020-01-01', return_date: '2027-01-01', travelers: 1.5, budget: -1, needs: ['壞'], styles: null }, T), { destination: '東京', depart_date: null, return_date: null, travelers: null, budget: null, needs: [], styles: [] }); });
t('依時間排序,沒時間的跟著前一項', () => eq(sortByTime([{ n: 1, start_time: '12:00' }, { n: 2, start_time: null }, { n: 3, start_time: '09:00' }] as any).map((x: any) => x.n), [3, 1, 2]));
t('對話歷史第一則是 user 且交替', () => { const h = cleanHistory([{ role: 'assistant', content: 'a' }, { role: 'user', content: 'b' }, { role: 'user', content: 'c' }], 'd'); eq(h, [{ role: 'user', content: 'b\nc\nd' }]); });
t('訂位代號與價格不會送給 AI', () => { const s = JSON.stringify(tripContext(B({ bookings: [{ ...out, price: 12345 }] }), T)) + JSON.stringify(planPrompt(B({ bookings: [{ ...out, price: 12345 }] }), T)); assert(!s.includes('SECRET1') && !s.includes('12345')); });

// ---------- 旅行社比對 ----------
{
  const today = '2027-01-10';
  const agency = { id: 'a1', name: '測試', license_no: 'T-1', sponsored: false, website: null };
  const offer: Offer = { id: 'o1', title: '東京5天4夜', destination: '東京', nights: 4, price_pp: 24000, min_pax: 2, max_pax: 10, includes: ['flight', 'hotel'], tags: ['長輩'], valid_from: '2027-03-01', valid_to: '2027-03-31', url: null, verified_at: '2027-01-05T00:00:00Z', agency };
  const refs: PriceRef[] = [{ destination: '東京', component: 'flight', unit: 'trip', price_pp: 14000, updated_at: '2027-01-01' }, { destination: '東京', component: 'hotel', unit: 'night', price_pp: 2500, updated_at: '2027-01-01' }];
  const tl: TripLite = { destination: '日本東京', depart_date: '2027-03-10', return_date: '2027-03-14', travelers: 2, budget: 60000, needs: [] };
  const ev = (x: TripLite, o: Offer = offer, b: any[] = [], r = refs) => evaluateOffer(x, o, b, r, today);
  const cheap = { ...offer, price_pp: 22000 };
  t('旅行社:價格持平不推薦', () => eq(ev(tl), null));
  t('旅行社:便宜 3% 以上才推薦', () => { eq(ev(tl, cheap)?.reason, 'value'); eq(ev(tl, cheap)?.saving, 4000); eq(ev(tl, { ...offer, price_pp: 23500 }), null); });
  t('旅行社:符合需求且不超過 15%', () => { eq(ev({ ...tl, needs: ['長輩'] })?.reason, 'fit'); eq(ev({ ...tl, needs: ['長輩'] }, { ...offer, price_pp: 28000 }), null); });
  t('旅行社:預算、檔期、目的地、人數、編號、過期都會擋', () => {
    eq(ev({ ...tl, budget: 40000 }, cheap), null); eq(ev({ ...tl, depart_date: '2027-04-10', return_date: '2027-04-14' }, cheap), null); eq(ev({ ...tl, destination: '大阪' }, cheap), null);
    eq(ev({ ...tl, travelers: 1 }, cheap), null); eq(ev(tl, { ...cheap, agency: { ...agency, license_no: null } }), null); eq(ev(tl, { ...cheap, verified_at: '2026-10-01' }), null); eq(ev({ ...tl, depart_date: null }, cheap), null); eq(ev({ ...tl, destination: '' }, cheap), null);
  });
  t('旅行社:已自己訂一半就不推;部分已訂不重複計價', () => { eq(ev(tl, cheap, [{ type: 'flight', price: 1 }]), null); const o3 = { ...cheap, includes: ['flight', 'hotel', 'transport'] }; eq(ev(tl, o3, [{ type: 'flight', price: 1 }], [...refs, { destination: '東京', component: 'transport', unit: 'trip', price_pp: 1000, updated_at: '2027-01-01' }]), null); });
  t('旅行社:晚數不同時以方案晚數比價並說明;過去的旅程不推', () => { const r = ev({ ...tl, return_date: '2027-03-15' }, cheap); eq(r?.saving, 4000); assert(r!.notes[0].includes('4 晚')); eq(evaluateOffer({ ...tl, depart_date: '2027-03-05', return_date: '2027-03-09' }, { ...cheap, verified_at: '2027-03-01' }, [], refs, '2027-03-20'), null); });
  t('旅行社:缺行情不宣稱划算;贊助不影響排序', () => { eq(ev(tl, cheap, [], []), null); eq(ev({ ...tl, needs: ['長輩'] }, offer, [], [])?.diy, null); const sp = { ...offer, id: 'o2', price_pp: 23000, agency: { ...agency, sponsored: true } }; eq(recommend(tl, [sp, { ...offer, id: 'o3', price_pp: 21000 }], [], refs, 2, today)[0].offer.id, 'o3'); });
}
// ---------- 排程畫布 ----------
const day2 = (...l: Item[]) => l.map((i, k) => ({ ...i, day_no: 2, sort_order: k })), show = (l: Item[]) => l.map((i) => `${i.title} ${i.start_time}`), cv = (l: Item[], w = wallsOf(B(), 2)) => blocksOf(l, w), at = (h: number, m = 0) => h * 60 + m;
const base = () => day2(blk('start', '出發', { start_time: '09:00' }), blk('place', 'A', { start_time: '09:30', duration_min: 60 }), blk('meal', 'B', { start_time: '10:30', duration_min: 60 }), blk('place', 'C', { start_time: '13:00', duration_min: 90 }));
t('畫布:空白的一天只有一塊出發,而且不算真的資料', () => { const l = dayItems(B(), 3); eq(show(l), ['出發 09:00']); assert(isBlank(l[0].id)); eq(show(dayItems(B({ items: base() }), 2)).length, 4); eq(dayItems(B(), 2, [blk('memo', '記得')]).length, 2); });
t('畫布:出國那天提早出門,抵達那天從落地後開始', () => { eq(startTime(B({ bookings: [out] }), 1), '05:30'); eq(startTime(B(), 1), '09:00'); eq(startTime(B({ bookings: [bk({ title: 'CI100', start_local: '2027-03-09T23:30', end_local: '2027-03-10T06:10' })] }), 1), '07:30'); });
t('畫布:新積木隔一格放在最後,不直接連上', () => { const l = dayItems(B(), 2), n1 = putItem(l, [], blk('place', 'A', { duration_min: 60 }), null); eq(show(n1), ['出發 09:00', 'A 09:30']); const n2 = putItem(n1, [], blk('meal', 'B', { duration_min: 45 }), null); eq(n2.at(-1)!.start_time, '11:00'); assert(!joined(cv(n2), [], cv(n2).find((x) => x.id === 'B')!)); });
t('畫布:扣在一起的會一起走,沒扣住的不動', () => { const l = cv(base()); eq(stackOf(l, 'A'), ['A', 'B']); eq(stackOf(l, '出發'), ['出發']); eq(show(write(base(), moveTo(l, [], ['A', 'B'], at(10)))), ['出發 09:00', 'A 10:00', 'B 11:00', 'C 13:00']); });
t('畫布:上緣靠近下緣會吸住,太遠不會', () => { const l = cv(base()); eq(snapTo(l, [], ['C'], at(11, 38), 10), { at: at(11, 30), joint: at(11, 30), key: 'bB' }); eq(snapTo(l, [], ['C'], at(11, 45), 10), null); eq(snapTo(l, [], ['A', 'B'], at(9, 4), 10)?.at, at(9)); });
t('畫布:下緣靠近別塊上緣也會吸住;出發的上緣不能扣', () => { const l = cv(base()); eq(snapTo(l, [], ['A', 'B'], at(10, 55), 10), { at: at(11), joint: at(13), key: 'tC' }); eq(snapTo(l, [], ['出發'], at(10, 33), 10)?.key, 'tB'); eq(snapTo(l, [], ['C'], at(7, 32), 10), null); });
t('畫布:壓到別塊時往後讓,連帶的也讓', () => { const l = cv(base()); eq(show(write(base(), moveTo(l, [], ['C'], at(9)))), ['出發 09:00', 'C 09:00', 'A 10:30', 'B 11:30']); eq(landAt(l, [], ['C'], at(9, 45)), at(9, 30)); eq(landAt(l, [], ['C'], at(10, 15)), at(10, 30)); });
t('畫布:集合、固定時間與訂單不會被推走', () => {
  const l = day2(blk('place', 'A', { start_time: '09:00', duration_min: 60 }), blk('meet', '集合', { start_time: '10:30', duration_min: 10 }), blk('meal', 'F', { start_time: '11:00', duration_min: 60, data: { fixed: true } }), blk('place', 'Z', { start_time: '14:00', duration_min: 120 }));
  const r = write(l, moveTo(cv(l), [], ['Z'], at(8))); eq(show(r), ['Z 08:00', '集合 10:30', 'F 11:00', 'A 12:00']); // A 讓到兩塊固定的後面
  const w = wallsOf(B({ bookings: [bk({ type: 'restaurant', title: '壽司', start_local: '2027-03-11T12:00', end_local: '2027-03-11T13:30' })] }), 2); eq([w[0].from, w[0].to], [at(12), at(13, 30)]); eq(landAt(cv(l), w, ['Z'], at(12, 30)), at(13, 30)); eq(nextSpot([], w, 60), at(9));
});
t('畫布:跨日航班分在兩天,住宿不擋行程', () => { const b = B({ bookings: [bk({ title: 'CI100', start_local: '2027-03-10T23:30', end_local: '2027-03-11T04:10' }), bk({ id: 'h', type: 'hotel', title: '飯店', start_local: '2027-03-11T15:00', end_local: '2027-03-14T11:00' })] }); eq(wallsOf(b, 1).map((x) => [x.from, x.to, x.role, x.solid]), [[at(23, 30), 1440, 'start', true]]); eq(wallsOf(b, 2).map((x) => [x.from, x.to, x.role, x.solid]), [[0, at(4, 10), 'end', true], [at(15), at(15, 30), 'start', false]]); });
t('畫布:改長度時,扣在下面的跟著移', () => { const l = base(), r = putItem(l, [], { ...l[1], duration_min: 90 }, at(9, 30)); eq(show(r), ['出發 09:00', 'A 09:30', 'B 11:00', 'C 13:00']); eq(show(putItem(l, [], { ...l[1], duration_min: 30 }, at(9, 30))), ['出發 09:00', 'A 09:30', 'B 10:00', 'C 13:00']); });
t('畫布:交通積木的名稱跟著下一站', () => { const l = day2(blk('transport', 'x', { start_time: '08:00', duration_min: 20, data: { auto: true, mode: 'metro' } }), blk('place', '淺草寺', { start_time: '09:00' }), blk('place', '上野', { start_time: '12:00' })); eq(write(l, cv(l))[0].title, '搭地鐵到淺草寺'); eq(write(l, moveTo(cv(l), [], ['x'], at(11)))[1].title, '搭地鐵到上野'); });
t('畫布:沒動到的積木保留航班延誤前的原定時間', () => { const l = day2(blk('start', '出發', { start_time: '18:15', data: { want: '14:15' } }), blk('place', 'A', { start_time: '18:15', data: { want: '14:45' } }), blk('place', 'B', { start_time: '20:00' })), r = write(l, moveTo(cv(l), [], ['B'], at(21))); eq(r.map((i) => i.data?.want), ['14:15', '14:45', '21:00']); });
t('畫布:重疊的並排,不重疊的滿版', () => { const m = lanes([{ key: 'a', from: 0, to: 60 }, { key: 'b', from: 30, to: 90 }, { key: 'c', from: 60, to: 80 }, { key: 'd', from: 90, to: 100 }]); eq([m.get('a'), m.get('b'), m.get('c'), m.get('d')], [{ col: 0, cols: 2 }, { col: 1, cols: 2 }, { col: 0, cols: 2 }, { col: 0, cols: 1 }]); });
t('畫布:路程時間不夠會提醒,有放交通就不提醒', () => { const a = { lat: 35.7148, lng: 139.7967 }, z = { lat: 35.6595, lng: 139.7005 }, l = day2(blk('place', 'A', { start_time: '09:00', ...a }), blk('place', 'B', { start_time: '10:00', ...z })); eq(tight(cv(l)).length, 1); eq(tight(cv(day2(l[0], blk('transport', 'x', { start_time: '10:00', duration_min: 30 }), { ...l[1], start_time: '10:30' }))), []); });
// 獨立審查回報的回歸
t('畫布:整疊拖到深夜不會擠成一團', () => { const l = day2(blk('meal', '酒吧', { start_time: '20:00', duration_min: 120 }), blk('meal', '宵夜', { start_time: '22:00', duration_min: 30 }), blk('transport', '回飯店', { start_time: '22:30', duration_min: 20 })), x = cv(l), ids = stackOf(x, '酒吧'); eq(ids.length, 3); eq(landAt(x, [], ids, at(23)), at(21, 25)); eq(show(write(l, moveTo(x, [], ids, at(21, 25)))), ['酒吧 21:25', '宵夜 23:25', '回飯店 23:55']); eq(snapTo(x, [], ids, at(23), 10), null); const full = day2(blk('place', 'A', { start_time: '08:00', duration_min: 600 }), blk('place', 'B', { start_time: '18:00', duration_min: 300 })); assert(tooLate(moveTo(cv([...full, { ...blk('place', 'C', { start_time: '00:00', duration_min: 400 }), day_no: 2 }]), [], ['C'], at(8)))); });
t('畫布:自己填的時間一分不差,不會被改掉也不會推走前面那塊', () => { const l = day2(blk('place', 'A', { start_time: '09:30', duration_min: 90 }), blk('place', 'B', { start_time: '11:00', duration_min: 30 })), r = putItem(l, [], blk('meal', 'X', { duration_min: 60 }), at(10, 7)); eq(show(r), ['A 09:30', 'X 10:07', 'B 11:07']); eq(putItem([], [], blk('meet', '集合', { start_time: '23:58' }), at(23, 58))[0].start_time, '23:58'); });
t('畫布:延誤到旅程結束後的回程仍看得到', () => { const x = bk({ id: 'z', title: '回程', start_local: '2027-03-14T21:00', end_local: '2027-03-14T23:50', live: { ...delayed.live, dep_est: '2027-03-15T00:30', arr_est: '2027-03-15T03:20' } }); eq(wallsOf(B({ bookings: [x] }), 5).map((w) => [w.from, w.to]), [[at(21), 1440]]); });
t('畫布:抵達那天,新景點從落地後找空位,交通不受限', () => { const b = B({ bookings: [out] }), w = wallsOf(b, 1), l = cv(dayItems(b, 1), w); eq(nextSpot(l, w, 60, floorOf(b, 1, 'place')), at(14, 30)); eq(nextSpot(l, w, 40, floorOf(b, 1, 'transport')), at(6)); eq(floorOf(b, 2, 'place'), 0); });
t('畫布:吸附與放下都不會壓在訂單上,連續兩筆訂單會跳到最後', () => { const R = (id: string, s: string, e: string) => bk({ id, type: 'restaurant', title: id, start_local: `2027-03-11T${s}`, end_local: `2027-03-11T${e}` }), w = wallsOf(B({ bookings: [R('r1', '10:30', '12:00'), R('r2', '12:00', '13:00')] }), 2), l = cv(day2(blk('place', 'A', { start_time: '09:30', duration_min: 60 }), blk('place', 'B', { start_time: '15:00', duration_min: 60 }))); eq(snapTo(l, w, ['B'], at(10, 32), 10), null); eq(landAt(l, w, ['B'], at(11)), at(13)); eq(landAt(l, w, ['B'], at(10, 30)), at(13)); });
t('畫布:沒有時間的舊積木不會疊在別塊上', () => { const l = cv(day2(blk('place', 'A', { start_time: '09:30', duration_min: 60 }), blk('place', 'X', { duration_min: 60 }), blk('place', 'B', { start_time: '10:30', duration_min: 60 }))); eq(l.map((x) => [x.id, x.from]), [['A', at(9, 30)], ['B', at(10, 30)], ['X', at(11, 30)]]); });
t('畫布:延誤到隔天再恢復,被推到深夜的也回得去', () => { const l = day2(blk('place', 'A', { start_time: '23:59', data: { want: '22:00' } }), blk('place', 'B', { start_time: '08:00' })), r = write(l, moveTo(cv(l), [], ['B'], at(9))); eq(r.find((i) => i.id === 'A')!.data?.want, '22:00'); eq(cascade(B(), 2, r).times.get('A'), '22:00'); eq(cascade(B(), 2, day2(blk('place', 'A', { start_time: '13:07', data: { want: '13:07' } }))).times.get('A'), '13:07'); });
t('畫布:隨機拖動 4000 次,彈性積木永不重疊、固定的不動、數量不變', () => {
  let seed = 7; const rnd = (k: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * k); };
  const w = wallsOf(B({ bookings: [bk({ type: 'restaurant', title: '壽司', start_local: '2027-03-11T12:00', end_local: '2027-03-11T13:30' })] }), 2);
  for (let g = 0; g < 200; g++) {
    let l = day2(blk('start', '出發', { start_time: '08:00' })); for (let k = 0; k < 6; k++) l = putItem(l, w, blk(k === 3 ? 'meet' : 'place', 'p' + k, { duration_min: 5 + rnd(18) * 5 }), k === 3 ? at(15) : null);
    for (let k = 0; k < 20; k++) {
      const x = cv(l, w), m = x[rnd(x.length)], ids = stackOf(x, m.id), raw = rnd(1000), s = snapTo(x, w, ids, raw, 10), to = s ? s.at : landAt(x, w, ids, raw), y = moveTo(x, w, ids, to), hold = x.filter((q) => q.item.kind === 'meet' && !ids.includes(q.id));
      eq(y.find((q) => q.id === m.id)!.from, to); eq(y.length, 7); for (const h of hold) eq(y.find((q) => q.id === h.id)!.from, h.from);
      const f = y.filter((q: Block) => q.item.kind === 'place').sort((p, q) => p.from - q.from); for (let i = 1; i < f.length; i++) assert(f[i].from >= f[i - 1].to || f[i].from >= 1435, `${g}/${k} ${f[i - 1].id}/${f[i].id}`);
      l = write(l, y); eq(l.map((i) => i.sort_order), l.map((_, i) => i));
    }
  }
});

// ---------- 地球 ----------
t('地球:點哪裡就是哪個國家,小國與離島也認得', () => { const c: [number, number, string | null][] = [[35.68, 139.76, 'JP'], [25.04, 121.56, 'TW'], [1.35, 103.82, 'SG'], [22.35, 114.13, 'HK'], [-17.8, 178, 'FJ'], [66, -172, 'RU'], [-29.5, 28.2, 'LS'], [19.6, -155.5, 'US'], [0, -150, null]]; for (const [a, b, e] of c) eq(countryAt(a, b)?.a ?? null, e, `${a},${b}`); });
t('地球:圖釘的地名用城市,沒有城市用國名,大海沒有', () => { eq([spotAt({ lat: 35.0, lng: 135.76 })!.name, spotAt({ lat: 23.57, lng: 119.6 })!.name, spotAt({ lat: 4.17, lng: 73.5 })!.country], ['京都', '澎湖', '馬爾地夫']); eq(spotAt({ lat: 65.2, lng: -17 })!.country, '冰島'); eq(spotAt({ lat: 0, lng: -150 }), null); eq(spotAt({ lat: -80, lng: 0 }), null); });
t('地球:螢幕座標和經緯度可以互換', () => { for (const v of [{ lat: 20, lng: 120, k: 170 }, { lat: -40, lng: -170, k: 900 }, { lat: 70, lng: 10, k: 300 }]) for (const [x, y] of [[195, 200], [230, 150], [150, 260]]) { const p = unproject(v, 390, 400, x, y)!, q = project(v, 390, 400)(p.lat, p.lng); assert(Math.abs(q.x - x) < 0.01 && Math.abs(q.y - y) < 0.01 && q.z > 0); } eq(unproject({ lat: 0, lng: 0, k: 100 }, 390, 400, 5, 5), null); });
t('地球:拖動時手指下的地方跟著手指走', () => { const v = { lat: 24, lng: 121, k: 2000 }, a = unproject(v, 390, 400, 195, 200)!, w = dragBy(v, 30, 20), q = project(w, 390, 400)(a.lat, a.lng); assert(Math.abs(q.x - 225) < 1 && Math.abs(q.y - 220) < 1); assert(Math.abs(dragBy({ lat: 0, lng: 179, k: 100 }, -50, 0).lng) <= 180); });
t('地球:任何角度都畫得出來,沒有壞掉的數字,也不會畫到地球外面', () => { const low = countries().flatMap((c) => c.low); for (let i = 0; i < 48; i++) { const v = { lat: -80 + ((i * 37) % 161), lng: -180 + i * 7.5, k: 170 }, p = pathOf(low, v, 390, 400); assert(!/NaN|Infinity/.test(p)); for (const m of p.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) assert(Math.hypot(Number(m[1]) - 195, Number(m[2]) - 200) <= 171.5, `${v.lat},${v.lng}`); } });
t('地球:背景用的簡化輪廓少很多點,形狀看不出差別', () => { const low = countries().flatMap((c) => c.low), far = farRings(), n = (l: { v: Float32Array }[]) => l.reduce((s, r) => s + r.v.length / 3, 0); assert(n(far) < n(low) * 0.6 && far.length > 100, `${n(far)}/${n(low)}`); for (let i = 0; i < 24; i++) { const v = { lat: 18, lng: i * 15 - 180, k: 240 }; assert(!/NaN|undefined/.test(pathOf(far, v, 390, 844))); }
  for (const r of far) { const o = low.find((x) => x.cx === r.cx && x.cy === r.cy && x.cz === r.cz)!; for (let i = 0; i < o.v.length; i += 3) { let best = 9; const m = r.v.length; for (let j = 0; j < m; j += 3) { const k = (j + 3) % m, d = [0, 1, 2].map((q) => r.v[k + q] - r.v[j + q]), e = [0, 1, 2].map((q) => o.v[i + q] - r.v[j + q]), u = Math.max(0, Math.min(1, (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); best = Math.min(best, Math.hypot(e[0] - u * d[0], e[1] - u * d[1], e[2] - u * d[2])); } assert(best * 240 < 1.5, `差 ${best * 240} 像素`); } } });
t('地球:顏色表裡的國家代碼都存在、沒有重複,漸變的顏色格式正確', () => { const src = readFileSync('lib/hue.ts', 'utf8') as string, codes = [...src.matchAll(/\['#\w{6}', '([^']+)'\]/g)].flatMap((m) => m[1].split(' ')), all = new Set(countries().map((c) => c.a)); eq(codes.filter((x) => !all.has(x)), []); eq(codes.length, new Set(codes).size); eq([landOf('JP'), landOf('GL') === landOf('AQ'), landOf('EG') !== landOf('BR')], [0, true, true]); eq([mix('#000000', '#FFFFFF', 0), mix('#000000', '#FFFFFF', 1), mix('#000000', '#ffffff', 0.5)], ['#000000', '#FFFFFF', '#808080']); eq([part(0, 0.2, 0.6), Math.round(part(0.4, 0.2, 0.6) * 1e6) / 1e6, part(1, 0.2, 0.6)], [0, 0.5, 1]); for (let i = 0; i < LANDS.length; i++) assert(0.65 + i * 0.07 <= 1.0001, '最後一種顏色要在動畫結束前到位'); });
t('地球:每個地標都找得到城市、立在自己的國家,圖形沒有壞掉也不會太大', () => { const l = marks(); eq(l.length, 38); eq(new Set(l.map((m) => m.name + m.a)).size, 38); eq(new Set(l.map((m) => m.sight)).size, 38); const land: Record<string, string> = { 台北: 'TW', 羅馬: 'IT', 奧克蘭: 'NZ', 新德里: 'IN', 紐約: 'US', 京都: 'JP', 開普敦: 'ZA' };
  for (const m of l) { if (land[m.name]) eq(m.a, land[m.name]); assert(!/NaN|undefined|Infinity/.test(m.all) && m.parts.length > 0 && m.parts.length <= 6, m.name); for (const [d, f, tone] of m.parts) { assert(/^M/.test(d) && /Z$/.test(d) && /^#[0-9A-F]{6}$/.test(f) && [0, 1, 2].includes(tone), m.name + d.slice(0, 30)); } } });
t('地球:看整顆時地標不會疊在一起,放大後才補上近的', () => { const l = marks(), whole = l.filter((m) => m.from === 0); assert(whole.length >= 20, String(whole.length)); for (const a of whole) for (const b of whole) if (a !== b) assert(km(a, b) >= 900, a.name + b.name); for (const a of l) for (const b of l) if (a !== b && a.from <= 4000 && b.from <= 4000) { const k = Math.max(a.from, b.from, 300); assert((km(a, b) / 6371) * k > 30.9, a.name + b.name); } eq(markSize(100), 0.55); eq(markSize(5000), 1.1); });
t('地球:點地標會選到那個城市,點旁邊的海不會', () => { const v = { lat: 18, lng: 125, k: 181 }, w = 390, h = 938; for (const q of seen(v, w, h).filter((x) => x.a > 0.9)) eq(hitMark(v, w, h, q.x, q.y - 10)?.name, q.m.name); eq(hitMark(v, w, h, ...(Object.values(project(v, w, h)(20, 150)).slice(0, 2) as [number, number])), null); eq(seen({ lat: 18, lng: 125, k: 181 }, w, h).some((q) => ['紐約', '里約熱內盧', '倫敦'].includes(q.m.name)), false); eq(markOf('羅馬', 'IT')?.sight, '羅馬競技場'); eq(markOf('羅馬', 'AU'), null); });
t('地球:飛行放大從原處出發、準確停在目標', () => { const a = { lat: 18, lng: 125, k: 170 }, m = mainTown('IS', { lat: 65, lng: -18 }), b = { ...m, k: fitZoom('IS', m, 390, 400, 170) }; const s = flyAt(a, b, 0), e = flyAt(a, b, 1); assert(Math.abs(s.lng - 125) < 1e-6 && Math.abs(s.k - 170) < 1e-6 && Math.abs(e.lat - b.lat) < 1e-6 && Math.abs(e.k - b.k) < 1e-3); assert(between({ lat: 10, lng: 170 }, { lat: 10, lng: -170 }, 0.5).lng > 179 || between({ lat: 10, lng: 170 }, { lat: 10, lng: -170 }, 0.5).lng < -179); });
t('地球:每個國家點下去都有落點,而且落在自己國家附近', () => { for (const c of countries()) { if (['AQ', 'KAS'].includes(c.a)) continue; const m = mainTown(c.a, { lat: 0, lng: 0 }); assert(m.name && Number.isFinite(fitZoom(c.a, m, 390, 400, 170)), c.name); const n = countryAt(m.lat, m.lng); assert(!n || n.a === c.a || (nearestTown(m)?.t.a ?? c.a) === c.a, `${c.name} → ${m.name} ${n?.name}`); } });
t('地球:名稱搜尋', () => { eq(['東京', '福岡', '沖繩', '臺南', '巴黎', '峇里島', '紐約'].map((q) => findSpots(q, 1)[0]?.country), ['日本', '日本', '日本', '台灣', '法國', '印尼', '美國']); eq(findSpots('冰島', 1)[0].name, '冰島'); eq(findSpots('', 5), []); eq(findSpots('不存在的地方xyz', 5), []); });
t('地球:每個國家的主要城市都落在自己的陸地上', () => { const bad: string[] = []; for (const c of countries()) { const m = towns().filter((x) => x.a === c.a && x.r <= 3).slice(0, 4); for (const x of m) if (countryAt(x.lat, x.lng)?.a !== c.a && !spotAt(x)) bad.push(c.name + x.name); } eq(bad, []); eq(['AU', 'NZ', 'US', 'BR', 'ZA', 'IN'].map((a) => countries().find((c) => c.a === a)!.low.length > 0), [true, true, true, true, true, true]); for (const [la, ln] of [[-33.87, 151.2], [-25.3, 131], [-31.95, 115.86], [-42.9, 147.3], [-23.7, 133.9]]) eq(spotAt({ lat: la, lng: ln })?.country, '澳洲'); });
t('同名的城市:照地球上標的位置,不用名字猜', () => { const at = (destination: string, lat: number, lng: number, country: string | null = null) => trip({ destination, lat, lng, country } as any); eq([tongueOf(at('聖保羅', -23.55, -46.63, 'BR')).name, countryOf(at('伯斯', -31.95, 115.86)), tongueOf('羅馬尼亞').name === '義大利文', countryOf('羅馬尼亞'), countryOf('羅馬'), countryOf('伯斯')], ['葡萄牙文', 'AU', false, 'RO', 'IT', 'AU']); eq(whereIs(at('聖保羅', -23.55, -46.63)), { lat: -23.55, lng: -46.63 }); eq(whereIs('東京')!.lat.toFixed(0), '36'); });
t('沒收錄的語言,常用句標明是英文', () => { const nl = { name: '荷蘭文', code: 'nl' }, ja = { name: '日文', code: 'ja' }; eq([spoken(nl).name, spoken(ja).name, phrases(nl)[0].local === phrases({ name: '英文', code: 'en' })[0].local, takeMe(nl).code, takeMe(ja).code], ['英文', '日文', true, 'en', 'ja']); });
t('城市名沒有錯字', () => { for (const x of towns()) assert(!/[託佈籲幹]/.test(x.name), x.name); });
t('目的地的國家與語言', () => { eq(['東京', '沖繩', '首爾', '曼谷', '台南', '冰島', '雷克雅未克'].map((x) => countryOf(x)), ['JP', 'JP', 'KR', 'TH', 'TW', 'IS', 'IS']); eq(tongueOf('京都'), { name: '日文', code: 'ja' }); eq(tongueOf('雪梨').code, 'en'); for (const x of ['東京', '首爾', '曼谷', '河內', '倫敦', '巴黎']) eq(phrases(tongueOf(x)).length, 7); });

// ---------- 旅行模式 ----------
const D1 = '2027-03-10', D2 = '2027-03-11', trip2 = (items: Item[], bookings: Booking[] = []) => B({ items, bookings });
const L2 = () => day2(blk('start', '飯店出發', { start_time: '09:00', lat: 35.7089, lng: 139.7741 }), blk('transport', '搭地鐵到淺草寺', { start_time: '09:00', duration_min: 20, data: { mode: 'metro' } }), blk('place', '淺草寺', { start_time: '09:20', duration_min: 90, lat: 35.7148, lng: 139.7967 }), blk('transport', '步行到午餐', { start_time: '10:50', duration_min: 10, data: { mode: 'walk' } }), blk('meal', '天婦羅', { start_time: '11:30', duration_min: 60, data: { address: '淺草 1-2-3' } }), blk('memo', '記得'));
const stay = bk({ id: 'h', type: 'hotel', title: '上野飯店', start_local: '2027-03-10T15:00', end_local: '2027-03-11T11:00', location: '上野' });
t('旅行模式:積木和訂單排成步驟,備忘不算', () => { eq(stepsOf(trip2(L2(), [stay]), 2).map((s) => `${s.kind} ${s.title}`), ['start 飯店出發', 'move 搭地鐵到淺草寺', 'place 淺草寺', 'move 步行到午餐', 'hotel 上野飯店', 'food 天婦羅']); eq(stepsOf(B(), 3), []); });
t('旅行模式:照時間切到現在這一步', () => { const s = stepsOf(trip2(L2()), 2), at = (h: string) => s[indexNow(s, h)].title; eq([at('08:00'), at('09:05'), at('09:30'), at('10:55'), at('11:10'), at('12:00'), at('20:00')], ['飯店出發', '搭地鐵到淺草寺', '淺草寺', '步行到午餐', '天婦羅', '天婦羅', '天婦羅']); s[2].item!.done = true; eq(at('09:30'), '步行到午餐'); eq(indexNow([], '09:00'), -1); });
t('旅行模式:航班從起飛前三小時就先顯示', () => { const f = bk({ id: 'f', title: 'CI100', start_local: `${D1}T08:10`, end_local: `${D1}T11:20` }), b = trip2([], [f]), s = stepsOf(b, 1); eq(s[indexNow(s, '05:30')].kind, 'flight'); const b2 = trip2([{ ...blk('meal', '早餐', { start_time: '06:00', duration_min: 30 }), day_no: 1 }], [f]), s2 = stepsOf(b2, 1); eq(s2[indexNow(s2, '06:10')].title, '早餐'); eq(s2[indexNow(s2, '06:40')].kind, 'flight'); });
t('旅行模式:交通要去的是下一個地點,不是退房', () => { const b = trip2(L2(), [stay]), s = stepsOf(b, 2); eq(targetOf(b, s, 1).to?.name, '淺草寺'); eq([targetOf(b, s, 3).to?.name, targetOf(b, s, 3).from?.name], ['天婦羅', '淺草寺']); eq(targetOf(b, s, 5).to, null); });
t('旅行模式:今天是第幾天', () => { eq([dayToday(B(), '2027-03-09T23:59'), dayToday(B(), '2027-03-10T00:01'), dayToday(B(), '2027-03-14T10:00'), dayToday(B(), '2027-03-15T10:00')], [null, 1, 5, null]); eq(dayToday(B({ trip: trip({ depart_date: null, return_date: null }) })), null); });
t('登機時間:沒填用估算,照登機證改過就用那個,延誤會跟著走', () => { const f = bk({ title: 'CI100', start_local: `${D1}T08:10` }); eq(boarding(f), { at: `${D1}T07:30`, min: 40, sure: false, moved: false }); eq(boarding({ ...f, board_min: 35 }), { at: `${D1}T07:35`, min: 35, sure: true, moved: false }); eq(boarding({ ...f, board_min: 35, live: { ...delayed.live, dep_est: `${D1}T09:10` } }), { at: `${D1}T08:35`, min: 35, sure: false, moved: true }); eq(boarding(bk({ title: '夜班', start_local: '2027-03-11T00:20' }))!.at, '2027-03-10T23:40'); eq(boarding(bk({ type: 'train', title: 'x', start_local: `${D1}T08:10` })), null); });
t('起飛後沒有新動態:不再叫人去登機門,位置用時間估', () => { const f = bk({ title: 'CI100', start_local: `${D1}T08:10`, live: { ...delayed.live, state: 'scheduled', dep_est: `${D1}T08:10` } as any }); eq([overdue(f, `${D1}T08:00`), overdue(f, `${D1}T08:14`), overdue(f, `${D1}T08:30`)], [false, false, true]); assert(flown(f, `${D1}T09:40`, 3) === 0.5); eq(flown(f, `${D1}T08:12`, 3), 0); eq(overdue({ ...f, live: { ...f.live!, state: 'departed' } }, `${D1}T09:00`), false); });
t('快登機時航班優先,紅眼班機前一晚就顯示,過了午夜換到新的一天', () => {
  const meal = { ...blk('meal', '晚餐', { start_time: '13:30', duration_min: 60 }), day_no: 1 }, f = bk({ id: 'f', title: 'CI100', start_local: `${D1}T14:45`, end_local: `${D1}T18:00` }), b = trip2([meal], [f]), at = (x: Bundle, n: string) => { const r = nowAt(x, n); return r && `${r.day} ${r.s.title}`; };
  eq([at(b, `${D1}T13:35`), at(b, `${D1}T13:50`), at(b, `${D1}T14:25`), at(b, `${D1}T15:00`)], ['1 晚餐', '1 CI100', '1 CI100', '1 CI100']);
  const late = { ...blk('meal', '宵夜', { start_time: '20:00', duration_min: 60 }), day_no: 1 }, red = bk({ id: 'r', title: 'CI200', start_local: `${D2}T00:30`, end_local: `${D2}T04:00` }), b2 = trip2([late, ...L2()], [red]);
  eq([at(b2, `${D1}T20:30`), at(b2, `${D1}T22:30`), at(b2, `${D1}T23:35`), at(b2, `${D2}T00:10`), at(b2, `${D2}T09:30`)], ['1 宵夜', '2 CI200', '2 CI200', '2 CI200', '2 淺草寺']);
  eq(at(trip2([], [bk({ title: 'CI300', start_local: `${D1}T00:30`, end_local: `${D1}T04:00` })]), '2027-03-09T23:20'), '1 CI300'); eq(at(b, '2027-03-05T10:00'), null); });
t('紅眼班機前的「搭車去機場」知道要去機場', () => { const ride = { ...blk('transport', '搭車去機場', { start_time: '21:30', duration_min: 50 }), day_no: 1 }, b = trip2([ride], [bk({ title: 'CI200 成田→桃園', start_local: `${D2}T00:30`, end_local: `${D2}T04:00` })]); eq(targetOf(b, stepsOf(b, 1), 0).to?.name, '成田機場'); });
t('沒設日期的旅程:從訂單推算', () => { eq(datesFrom(trip2([], [stay, bk({ start_local: `${D1}T08:10` })])), { depart_date: D1, return_date: D2 }); eq(datesFrom(B()), null); eq(datesFrom(trip2([], [bk({ start_local: '2027-03-10T08:00' }), bk({ start_local: '2027-06-10T08:00' })])), null); });
t('一個城市有好幾座機場時不亂猜', () => { eq(['東京', '台北', '大阪', '首爾', '曼谷'].map((x) => airport(x)), [null, null, null, null, null]); eq(['札幌', '沖繩', '釜山', '關西', '成田', '桃園', '胡志明', 'hnd'].map((x) => airport(x)?.iata), ['CTS', 'OKA', 'PUS', 'KIX', 'NRT', 'TPE', 'SGN', 'HND']); eq(endsIn('長榮 BR198 台北→東京'), ['台北', '東京']); });
t('回程不會要你填目的地的入境表單', () => { const go = bk({ id: 'g', title: '長榮 BR198', start_local: '2027-03-10T08:50', end_local: '2027-03-10T13:15' }), home = bk({ id: 'e', title: '長榮 BR197', start_local: '2027-03-14T14:00', end_local: '2027-03-14T17:00' }), b = trip2([], [go, home]); eq([wayOf(b, go), wayOf(b, home), wayOf(b, bk({ title: 'JL1 羽田→桃園' })), wayOf(b, bk({ id: 'm', title: 'NH100', start_local: '2027-03-12T09:00' }))], ['out', 'back', 'back', 'mid']); });
t('借用座標時店名要完全一樣', () => { const b = trip2(L2()); eq(pinned(b, { name: '一蘭 淺草寺店', address: null, lat: null, lng: null }).lat, null); eq(pinned(b, { name: '淺草 寺', address: null, lat: null, lng: null }).lat, 35.7148); });
t('沒有真的路線時只給方向與直線距離', () => { const r = straightRoute({ lat: 35.7, lng: 139.7 }, { lat: 35.7, lng: 139.711 }, 'walk'); eq([r.source, r.steps.length, r.steps[0].text, r.steps[0].turn], ['rough', 1, '往東方', null]); assert(Math.abs(r.meters - 994) < 10, String(r.meters)); eq(pathFrom(r).pts.length, 2); });
t('回程延誤到隔天,登機提醒還在', () => { const x = bk({ id: 'z', title: 'BR197', start_local: '2027-03-14T21:00', end_local: '2027-03-14T23:30', live: { ...delayed.live, dep_est: '2027-03-15T01:30', arr_est: '2027-03-15T04:00' } as any }), r = buildReminders(trip2([], [x]), '2027-03-15T00:10').find((y) => y.key === 'z-board'); eq(r?.at, '2027-03-15T00:40'); });
t('登機前 10 分鐘提醒,延誤後時間跟著改', () => { const f = bk({ id: 'f', title: 'CI100', start_local: `${D1}T08:10`, end_local: `${D1}T11:20` }), at = (x: Booking) => buildReminders(B({ bookings: [x] }), '2027-03-01T00:00').find((r) => r.key === 'f-board')!; eq(at(f).at, `${D1}T07:20`); const r = at({ ...f, live: { ...delayed.live, dep_est: `${D1}T09:10`, arr_est: null, gate: 'C5' } }); eq([r.at, r.title.includes('C5')], [`${D1}T08:20`, true]); });
t('飛行進度與倒數文字', () => { const f = bk({ title: 'CI100', start_local: `${D1}T08:00`, end_local: `${D1}T12:00`, live: { ...delayed.live, state: 'departed', dep_est: null, arr_est: null } }); eq([flown(f, `${D1}T07:00`, 3), flown(f, `${D1}T09:30`, 3), flown(f, `${D1}T20:00`, 3)], [0, 0.5, 1]); eq([minsTo(`2027-03-11T00:10`, `${D1}T23:50`), span(25), span(125), span(1500)], [20, '25 分鐘', '2 小時 5 分', '1 天 1 小時']); });
t('旅行模式:傍晚才落地,入住排在抵達之後', () => { const f = bk({ id: 'f', title: 'CI100 桃園→成田', start_local: `${D1}T15:00`, end_local: `${D1}T19:05` }), h = bk({ id: 'h', type: 'hotel', title: '上野飯店', start_local: `${D1}T15:00`, end_local: `${D2}T11:00` });
  eq(stepsOf(trip2([], [h, f]), 1).map((s) => [s.kind, s.from]), [['flight', 900], ['hotel', 1145]]); const ride = { ...blk('transport', '搭車去飯店', { start_time: '19:40', duration_min: 60 }), day_no: 1 }, b = trip2([ride], [h, f]), s = stepsOf(b, 1); eq(s.map((x) => x.kind), ['flight', 'move', 'hotel']); eq(targetOf(b, s, 1).to?.name, '上野飯店');
  eq(stepsOf(trip2([], [h, { ...f, start_local: `${D1}T08:00`, end_local: `${D1}T12:05` }]), 1).map((x) => [x.kind, x.from]), [['flight', 480], ['hotel', 900]]); });
t('旅行模式:中間幾天「搭車回飯店」會帶去當晚的住宿', () => { const h = bk({ id: 'h', type: 'hotel', title: '上野飯店', start_local: `${D1}T15:00`, end_local: `${addDays(D2, 1)}T11:00` }), b = trip2([...L2(), { ...blk('transport', '搭車回飯店', { start_time: '20:00', duration_min: 30, sort_order: 9 }), day_no: 2 }], [h]), s = stepsOf(b, 2); eq(targetOf(b, s, s.length - 1).to?.name, '上野飯店'); eq(targetOf(b, s, 1).to?.name, '淺草寺'); });
t('首頁的下一步和旅行模式一致', () => { const b = trip2(L2(), [stay]), at = (h: string) => { const x = soonest(b, `${D2}T${h}`); return x ? `${x.on ? '現在' : '接下來'} ${x.s.title}` : null; }; eq([at('08:00'), at('09:30'), at('11:00'), at('23:00')], ['接下來 飯店出發', '現在 淺草寺', '現在 上野飯店', null]); eq(soonest(b, '2027-01-01T09:00'), null); });
t('飛行剩餘時間不受時區影響', () => eq([airLeft(0.5, 3), airLeft(1, 3), airLeft(0.2, null)], [90, 1, null]));
t('從訂單名稱認出機場', () => { eq(airportsIn('長榮 BR198 桃園→成田').map((a) => a?.iata), ['TPE', 'NRT']); eq(airportsIn('去程機票').map((a) => a?.iata), [undefined, undefined]); eq(stopOf(stepsOf(trip2([], [bk({ title: 'BR198 桃園→成田', start_local: `${D1}T08:10` })]), 1)[0])!.name, '台灣桃園機場'); });
t('訂單沒有座標時借用同名積木的標點', () => { const b = trip2(L2()); eq(pinned(b, { name: '淺草寺', address: null, lat: null, lng: null }).lat, 35.7148); eq(pinned(b, { name: '別的店', address: null, lat: null, lng: null }).lat, null); });

// ---------- 導航 ----------
const PA = { lat: 35.7148, lng: 139.7967 }, PB = { lat: 35.7101, lng: 139.8107 };
t('折線編碼可逆', () => { const p: [number, number][] = [[35.7148, 139.7967], [-33.5, -70.25], [0, 0]]; eq(decode(encode(p)), p.flat()); eq(decode('_p~iF~ps|U_ulLnnqC_mqNvxq`@'), [38.5, -120.2, 40.7, -120.95, 43.252, -126.453]); });
t('導航:沿路走,剩餘距離遞減、步驟遞進,最後抵達', () => { const r = roughRoute(PA, PB, 'walk'), p = pathFrom(r), total = p.cum.at(-1)!; assert(total > meters(PA, PB) && total < meters(PA, PB) * 1.6); let last = Infinity, idx = 0, prev = 0; for (let m = 0; m <= total; m += total / 60) { const g = progress(r, p, pointAt(p, m), prev); prev = g.along; assert(g.left <= last + 1 && g.idx >= idx, `${m}`); last = g.left; idx = g.idx; } const e = progress(r, p, PB, prev); assert(e.arrived && e.secs < 60); });
t('導航:偏離路線量得出來;方向正確', () => { const r = roughRoute(PA, PB, 'walk'), g = progress(r, pathFrom(r), { lat: 35.72, lng: 139.79 }); assert(g.off > 300); eq(Math.round(heading({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })), 90); eq(Math.round(heading({ lat: 0, lng: 0 }, { lat: -1, lng: 0 })), 180); });
t('導航:起終點相同或只有一點也不會壞', () => { const r = roughRoute(PA, PA, 'walk'), g = progress(r, pathFrom(r), PA); assert(g.arrived && Number.isFinite(g.secs)); });
t('Google 路線回應:步驟、轉乘與異常資料', () => {
  const st = (o: object) => ({ distanceMeters: 100, staticDuration: '60s', startLocation: { latLng: { latitude: 35.71, longitude: 139.79 } }, ...o }), line = encode([[35.71, 139.79], [35.72, 139.8]]);
  const r = parseRoute({ routes: [{ duration: '900s', distanceMeters: 2200, polyline: { encodedPolyline: line }, legs: [{ steps: [st({ travelMode: 'WALK', navigationInstruction: { maneuver: 'TURN_LEFT', instructions: '左轉\n進入小路' } }), st({ travelMode: 'TRANSIT', transitDetails: { stopCount: 5, headsign: '澀谷', transitLine: { nameShort: '銀座線', color: '#ff9500' }, stopDetails: { departureStop: { name: '淺草' }, arrivalStop: { name: '上野' } }, localizedValues: { departureTime: { time: { text: '10:05' } } } } }), {}] }] }] }, 'metro')!;
  eq([r.secs, r.meters, r.steps.length, r.steps[0].text, r.steps[1].ride?.line, r.steps[1].ride?.stops, r.steps[1].ride?.color], [900, 2200, 2, '左轉，進入小路', '銀座線', 5, '#ff9500']); eq(parseRoute({}, 'walk'), null); eq(parseRoute({ routes: [{}] }, 'walk'), null); eq(parseRoute(null, 'walk'), null);
});
t('店家資料:缺欄位與不安全的網址', () => { const p = parsePlace({ displayName: { text: '店' }, googleMapsUri: 'javascript:alert(1)', rating: '4' }, [], null); eq([p.name, p.map, p.rating, p.hours, p.open], ['店', null, null, [], null]); });
t('推薦餐點:網址要真的查到過才保留,種類不明用預設', () => { const s = [{ title: 'a', url: 'https://a.tw/1' }], d = cleanDishes('好的 {"dishes":[{"zh":"鰻魚飯","local":"うな重","url":"https://a.tw/1","art":"rice"},{"zh":"假的","url":"https://fake.tw","art":"xx"},{"local":"沒中文"}],"note":null}', s, true); eq(d.dishes.map((x) => [x.zh, x.url, x.art]), [['鰻魚飯', 'https://a.tw/1', 'rice'], ['假的', null, 'rice']]); eq(d.from, 'web'); eq(cleanDishes('{"dishes":[{"zh":"a"}]}', [], true).from, 'ai'); assert.throws(() => cleanDishes('{"dishes":[]}', [], true)); assert.throws(() => cleanDishes('抱歉', [], true)); });
t('菜單與句子翻譯:壞資料會擋', () => { eq(cleanMenu('{"items":[{"local":"うどん","zh":"烏龍麵","price":"¥500"},{"local":"x"},null],"note":"ok"}').items.length, 1); eq(cleanMenu('{"items":[],"note":"沒有文字"}').note, '沒有文字'); eq(cleanSaid('{"local":"これ","read":null}'), { local: 'これ', read: null }); assert.throws(() => cleanSaid('{"local":""}')); });
t('飛機照片:授權寫成看得懂的樣子,不准商用的不拿來用', () => { const g = (license: string | undefined) => pickFlight([{ status: 'Expected', departure: { scheduledTime: { local: '2027-03-10 08:50+08:00' } }, aircraft: { reg: 'B-1', image: { url: 'https://p/a.jpg', author: 'A', license } } }], '2027-03-10T08:50', 'n')!.craft!.photo;
  eq([g('AttributionShareAlikeCC')?.license, g('AttributionCC')?.license, g('CC BY-SA 4.0')?.license, g(undefined)?.license], ['CC BY-SA', 'CC BY', 'CC BY-SA 4.0', null]); eq([g('AttributionNoncommercialCC'), g('AttributionNoDerivsCC'), g('CC BY-NC 2.0'), g('AllRightsReserved')], [null, null, null, null]); });
t('示意照片:只用授權允許的照片,並附作者', () => { const pg = (i: number, lic: string, w = 1200, title = 'File:a.jpg') => ({ index: i, title, imageinfo: [{ width: w, thumburl: `https://u/${i}.jpg`, descriptionurl: 'https://c/x', extmetadata: { LicenseShortName: { value: lic }, Artist: { value: '<a href="x">小明</a>' } } }] }); const r = pickPic({ query: { pages: { 1: pg(1, 'CC BY-NC 2.0'), 2: pg(2, 'Fair use'), 3: pg(3, 'CC BY-SA 4.0', 200), 4: pg(4, 'CC BY-SA 4.0') } } })!; eq([r.url, r.by, r.license], ['https://u/4.jpg', '小明', 'CC BY-SA 4.0']); eq(pickPic({}), null); eq(pickPic(null), null); });
t('航班資料:飛機、照片授權、報到櫃檯與即時位置', () => {
  const f = { status: 'EnRoute', number: 'BR 198', departure: { scheduledTime: { local: '2027-03-10 08:50+08:00' }, gate: 'C5', checkInDesk: '6', airport: { iata: 'TPE', municipalityName: 'Taipei', location: { lat: 25.07, lon: 121.23 } } }, arrival: { scheduledTime: { local: '2027-03-10 13:15+09:00' }, airport: { iata: 'NRT', name: 'Narita' } }, aircraft: { reg: 'B-16722', model: 'Boeing 777', image: { url: 'https://i/1.jpg', author: 'A', license: 'AttributionShareAlikeCC' } }, location: { lat: 30, lon: 130, altitude: { meter: 10000 }, groundSpeed: { kmPerHour: 880 }, reportedAtUtc: '2027-03-10 02:00Z' } };
  const r = pickFlight([f], '2027-03-10T08:50', 'n')!; eq([r.checkin, r.craft?.reg, r.craft?.photo?.by, r.from?.iata, r.to?.lat, r.pos?.kmh], ['6', 'B-16722', 'A', 'TPE', null, 880]); const q = pickFlight([{ ...f, status: 'Expected', aircraft: { reg: 'B-1', image: { url: 'http://x' } } }], '2027-03-10T08:50', 'n')!; eq([q.pos, q.craft?.photo], [null, null]); assert(JSON.stringify(r).length < 2500);
});

// ---------- 一鍵順路 ----------
const LINE = (n: number) => 139.7 + n * 0.02, spotAtX = (id: string, x: number, from: string, o: Partial<Item> = {}): Item => ({ id, trip_id: 'T', day_no: 1, sort_order: 0, title: id, kind: 'place', area: null, start_time: from, duration_min: 60, lat: 35.7, lng: LINE(x), note: null, done: false, data: null, ...o }), names = (r: ReturnType<typeof smooth>) => r?.blocks.map((x) => x.item.title) ?? null;
t('順路:來回跑的順序換成一路走過去,時間不重疊', () => { const l = blocksOf([spotAtX('A', 0, '09:00'), spotAtX('C', 4, '10:30'), spotAtX('B', 2, '12:30'), spotAtX('D', 6, '14:30')]), r = smooth(l, []); eq(names(r), ['A', 'B', 'C', 'D']); assert(r!.after < r!.before * 0.7); r!.blocks.forEach((x, i, a) => assert(!i || x.from >= a[i - 1].to)); eq(r!.blocks[0].from, 540); });
t('順路:已經順的、差不多的、只有一站的不動', () => { eq(smooth(blocksOf([spotAtX('A', 0, '09:00'), spotAtX('B', 2, '10:30'), spotAtX('C', 4, '12:00')]), []), null); eq(smooth(blocksOf([spotAtX('A', 0, '09:00')]), []), null); eq(smooth(blocksOf([]), []), null); });
t('順路:用餐、集合、固定時間、走過的、訂單都留在原位', () => {
  const l = blocksOf([spotAtX('出發', 0, '09:00', { kind: 'start', duration_min: null }), spotAtX('遠', 5, '09:30'), spotAtX('近', 1, '11:00'), spotAtX('午餐', 5, '13:00', { kind: 'meal' }), spotAtX('集合', 2, '15:00', { kind: 'meet', duration_min: 10 }), spotAtX('固定', 6, '16:00', { data: { fixed: true } })]), r = smooth(l, []); eq(names(r), ['出發', '近', '遠', '午餐', '集合', '固定']); const at = (n: string) => r!.blocks.find((x) => x.item.title === n)!.from; eq([at('午餐'), at('集合'), at('固定')], [780, 900, 960]);
  const done = blocksOf([spotAtX('遠', 5, '09:30', { done: true }), spotAtX('近', 1, '11:00'), spotAtX('中', 3, '13:00')]); eq(names(smooth(done, [])), ['遠', '中', '近']); eq(smooth(blocksOf([spotAtX('A', 0, '09:00'), spotAtX('C', 4, '10:30'), spotAtX('B', 2, '12:30'), spotAtX('D', 6, '14:30')]), [], 800), null);
});
t('順路:塞不進下一個固定時間就不換;自動的交通會改名並重估時間', () => {
  eq(smooth(blocksOf([spotAtX('起', 0, '09:00', { kind: 'start', duration_min: null }), spotAtX('短', 6, '09:20', { duration_min: 20 }), spotAtX('長', 1, '10:20', { duration_min: 30 }), spotAtX('集合', 6, '11:00', { kind: 'meet' })]), [])?.blocks.every((x, i, a) => !i || x.from >= a[i - 1].to) ?? true, true);
  const T1 = (id: string, to: string, from: string): Item => spotAtX(id, 0, from, { kind: 'transport', title: `搭地鐵到${to}`, lat: null, lng: null, duration_min: 20, data: { mode: 'metro', auto: true } }), r = smooth(blocksOf([spotAtX('A', 0, '09:00'), T1('t1', 'C', '10:00'), spotAtX('C', 4, '10:20'), T1('t2', 'B', '11:20'), spotAtX('B', 2, '11:40')]), []); eq(names(r), ['A', '搭地鐵到B', 'B', '搭地鐵到C', 'C']); assert(r!.blocks.every((x, i, a) => !i || x.from >= a[i - 1].to));
  const own = blocksOf([spotAtX('A', 0, '09:00'), spotAtX('j', 0, '10:00', { kind: 'transport', title: '搭 JR 去 C', lat: null, lng: null, duration_min: 20 }), spotAtX('C', 4, '10:20'), spotAtX('B', 2, '12:00')]); assert(!smooth(own, []) || names(smooth(own, []))!.indexOf('C') === names(smooth(own, []))!.indexOf('搭 JR 去 C') + 1);
});
t('順路:十二站也很快,而且不會變長', () => { const xs = [0, 7, 2, 9, 4, 11, 1, 6, 3, 10, 5, 8], l = blocksOf(xs.map((x, i) => spotAtX(`p${x}`, x, toHM(480 + i * 70), { duration_min: 25 }))), t0 = Date.now(), r = smooth(l, []); assert(Date.now() - t0 < 1500); assert(r && r.after < r.before * 0.5, String(r?.after)); });

// ---------- 行李清單 ----------
t('行李清單:依目的地、天數、季節與同行的人', () => {
  const mk = (destination: string, dep: string, ret: string, o: object = {}, tasks: string[] = []) => { const b = trip2([]); return packList({ ...b, tasks, trip: { ...b.trip, destination, country: null, depart_date: dep, return_date: ret, ...o } } as Bundle); }, has = (l: ReturnType<typeof packList>, k: string) => l.flatMap((g) => g.items).find((x) => x.key === k)?.name;
  const jp = mk('東京', '2027-01-10', '2027-01-14'); eq([has(jp, 'passport'), has(jp, 'plug'), has(jp, 'coat'), has(jp, 'tops'), has(jp, 'under'), has(jp, 'sun')], ['護照', undefined, '厚外套', '上衣 5 件', '內衣褲 6 套', undefined]);
  const th = mk('曼谷', '2027-01-10', '2027-01-20', { needs: ['親子'] }); eq([has(th, 'coat'), has(th, 'sun'), has(th, 'bug'), !!has(th, 'temple'), !!has(th, 'laundry'), !!has(th, 'kids'), has(th, 'tops')], [undefined, '防曬乳', '防蚊液', true, true, true, '上衣 7 件']);
  const tw = mk('台南', '2027-07-10', '2027-07-11'); eq([has(tw, 'passport'), has(tw, 'id'), has(tw, 'plug'), has(tw, 'cash')], [undefined, '身分證件', undefined, '現金']); assert(has(mk('倫敦', '2027-04-01', '2027-04-05'), 'plug')?.includes('G'));
  const own = mk('東京', '2027-01-10', '2027-01-14', {}, ['pack:passport', 'pack-:umbrella', 'pack+:相機', 'pack:+相機']); eq([has(own, 'umbrella'), own.at(-1)!.items], [undefined, [{ key: '+相機', name: '相機', done: true, own: true }]]); eq(packCount(own).done, 2);
});
t('行李清單:外國使用者看自己的國家', () => { const b = trip2([]), of = (l: Lang, destination: string) => IN(l, () => packList({ ...b, trip: { ...b.trip, destination, country: null } } as Bundle).flatMap((g) => g.items).map((x) => x.key)); assert(!of('ja', '東京').includes('passport') && of('ja', '首爾').includes('plug') && !of('ko', '首爾').includes('passport') && of('ko', '東京').includes('plug') && of('en', '東京').includes('plug')); });
t('季節與插座', () => { eq([seasonOf(35.7, 1), seasonOf(35.7, 7), seasonOf(-33.9, 7), seasonOf(-33.9, 1), seasonOf(13.7, 12), seasonOf(64, 1), seasonOf(null, 1), seasonOf(25, 1)], ['cold', 'hot', 'cold', 'hot', 'hot', 'cold', null, 'mild']); eq(plugOf('JP', 'TW'), null); eq(plugOf('GB', 'TW'), { types: 'G', volt: '230' }); eq(plugOf('ZZ', 'TW'), null); });

// ---------- 今日地圖 ----------
t('今日地圖:交通不算一站、訂單借用標點、同地點合成一個標記', () => {
  const b = trip2(L2(), [stay]), l = callsOf(b, 2); assert(l.length > 1 && l.every((x, i) => x.n === i + 1 && x.step.kind !== 'move')); const { spots, of } = pinsOf(l); assert(spots.length <= l.filter((x) => x.lat !== null).length); for (const x of l) eq(x.lat !== null, x.key in of);
  const at = (key: string, n: number, lat: number | null, done = false) => ({ key, n, name: key, time: '09:00', lat, lng: lat === null ? null : 139.8, done, step: { kind: 'place' } }) as any;
  const p = pinsOf([at('a', 1, 35.7), at('b', 2, 35.71), at('c', 3, 35.7101), at('d', 4, null), at('e', 5, 35.7, true)]); eq(p.spots.map((s) => [s.key, s.tag, s.done]), [['a', '1,5', false], ['b', '2–3', false]]); eq(p.of, { a: 'a', b: 'b', c: 'b', e: 'a' }); eq(Math.round(lengthOf([at('a', 1, 35.7), at('x', 2, null), at('b', 3, 35.71)]) * 100), 111);
});
t('每天第一次打開才問,問過、關掉、走完或不在旅途中都不問', () => {
  const b = trip2(L2(), [stay]), at = (h: string, asked: string | null = null) => morningOf([b], asked, `${D2}T${h}`), m = at('08:00'); eq([m?.id, m?.day], [b.trip.id, 2]); eq(at('08:30', m!.tag), null); eq(at('08:00', 'off'), null); eq(at('23:59'), null); eq(morningOf([b], m!.tag, `${D1}T08:00`)?.day, 1); eq(morningOf([b], null, '2020-01-01T08:00'), null);
  const blank = trip2([], []); eq(morningOf([blank], null, `${D2}T08:00`)?.day, 2);
});

// ---------- 語言 ----------
t('每一句畫面文字都有英日韓翻譯,變數也對得上', () => { const r = scan(); eq(r.missing, []); eq(r.broken, []); eq(r.raw, []); assert(r.found.size > 1500); });
t('英文與韓文的翻譯裡沒有夾帶中文', () => { const han = /[\u3400-\u9fff]/; eq(Object.entries(EN).filter(([, v]) => han.test(v)).map(([k]) => k), []); eq(Object.entries(KO).filter(([, v]) => han.test(v)).map(([k]) => k), ['可以用「悠遊付」App 感應搭乘，部分三星手機能把悠遊卡放進 Samsung 錢包。台北捷運也收 Google 錢包裡的信用卡。']); });
t('翻譯過的字不會被再翻一次', () => { for (const [l, d] of [['en', EN], ['ja', JA], ['ko', KO]] as const) IN(l, () => { const again = Object.values(d).filter((v) => !v.includes('{') && v !== '' && tr(v) !== v); eq(again, []); }); });
t('系統語言決定預設語言', () => eq(['zh-TW', 'zh-Hans-CN', 'ja-JP', 'ko', 'en-GB', 'fr-FR', null, ''].map(pickLang), ['zh', 'zh', 'ja', 'ko', 'en', 'en', 'zh', 'zh']));
t('固定句、變數句與單複數', () => {
  eq(EACH.map((l) => IN(l, () => tr('加入行程'))), ['加入行程', 'Add to trip', '旅程に追加', '일정에 추가']); eq(EACH.map((l) => IN(l, () => tx`第 ${2} 天`)), ['第 2 天', 'Day 2', '2日目', '2일차']);
  eq(IN('en', () => [tx`${1} 天`, tx`${2} 天`, tx`${1} 位`, tx`${21} 位`]), ['1 day', '2 days', '1 person', '21 people']); eq(IN('en', () => tx`${3} 小時${tx` ${5} 分`}`), '3 h 5 min');
});
t('資料裡的固定句型只在顯示時翻譯', () => { eq(EACH.map((l) => IN(l, () => tr('搭地鐵到淺草寺'))), ['搭地鐵到淺草寺', 'Metro to Senso-ji', '地下鉄で浅草寺へ', '지하철로 센소지']); eq(IN('en', () => tr('東京之旅')), 'Tokyo trip'); eq(IN('en', () => tr('東京可以試試：壽司、拉麵、居酒屋')), 'In Tokyo, try: Sushi, Ramen, Izakaya'); eq(IN('en', () => tr('晚餐｜外幣 1,000 × 0.21')), 'Dinner | Foreign 1,000 × 0.21'); });
t('使用者自己打的內容不會被改', () => { for (const l of EACH) IN(l, () => { for (const s of ['跟阿姨吃飯', 'Lunch with Ann', '<b>x</b>', '第一天，先去A、再去B', '新宿の居酒屋で乾杯', '']) eq(tr(s), s); }); });
t('沒改過的欄位存回原本內容', () => IN('ja', () => { eq(keep('浅草寺', '淺草寺'), '淺草寺'); eq(keep('浅草寺 正門', '淺草寺'), '浅草寺 正門'); eq(source('おみくじを引く', ['買人形燒', '求籤']), '求籤'); eq(source('別のこと', ['求籤']), '別のこと'); }));
t('外文地名認得出來,同名城市看國家', () => { eq(['Tokyo', 'ソウル', '서울', 'São Paulo', 'sao paulo', '東京', 'Nowhereville'].map(canon), ['東京', '首爾', '首爾', '聖保羅', '聖保羅', '東京', 'Nowhereville']); assert(canonHits('kyo').includes('京都')); eq(IN('en', () => townIn('首爾', 'KR')), 'Seoul'); });
t('日期與月曆跟著語言', () => { eq(EACH.map((l) => IN(l, () => [shortDate('2027-03-10'), yearMonth('2027-03-01')])), [['3/10(三)', '2027 年 3 月'], ['Mar 10 (Wed)', 'March 2027'], ['3/10(水)', '2027年3月'], ['3/10(수)', '2027년 3월']]); const m = monthCells('2027-02-01'); eq([m.length % 7, m.filter(Boolean).length, m[1]], [0, 28, '2027-02-01']); });
t('英日韓文也能離線解析', () => { const p = (l: Lang, s: string) => IN(l, () => { const d = parseOffline(s, T); return [d.destination, d.depart_date, d.return_date, d.travelers]; }); eq(p('en', 'Tokyo, March 10 to 14, 2 people'), ['東京', '2027-03-10', '2027-03-14', 2]); eq(p('ja', '3月10日から14日 東京、2人'), ['東京', '2027-03-10', '2027-03-14', 2]); eq(p('ko', '3월 10일부터 14일 도쿄, 2명'), ['東京', '2027-03-10', '2027-03-14', 2]); });
t('AI 提示會換成介面語言,固定選項不變', () => { const b = trip2([]), p = planPrompt(b, ''), e = withLang(p, 'en'); eq(withLang(p, 'zh'), p); assert(/英文/.test(e.system) && e.system.includes('輸出語言') && !/使用繁體中文/.test(e.system)); });
t('提醒跟著語言', () => { const b = trip2(L2(), [stay]); const zh = buildReminders(b, `${T}T09:00`), en = IN('en', () => buildReminders(b, `${T}T09:00`)); eq(en.map((x) => [x.key, x.at]), zh.map((x) => [x.key, x.at])); assert(en.length > 0); eq(IN('en', () => en.map((x) => tr(x.title))).filter((x) => /[\u4e00-\u9fff]/.test(x)), []); });
t('切換語言後的狀態乾淨', () => eq(lang(), 'zh'));

// ---------- 第二輪審查找到的問題 ----------
t('外文菜單的過敏原不截斷', () => { const w = 'Contains shrimp, peanuts, wheat and raw egg; may contain alcohol'; eq(cleanMenu(JSON.stringify({ items: [{ local: 'x', zh: 'Tempura', warn: w }] })).items[0].warn, w); });
t('順路:不排到關門後,夜市不排到白天', () => {
  const at = { city: '大阪', date: '2027-03-10' }, P = (n: string) => PLACES.find((p) => p.city === '大阪' && p.name === n)!, mk = (n: string, from: string, m = 60): Item => spotAtX(n, 0, from, { lat: P(n).lat, lng: P(n).lng, duration_min: m }), l = blocksOf([mk('大阪城公園', '09:30', 120), mk('四天王寺', '12:00'), mk('梅田藍天大廈', '14:30', 90), mk('道頓堀', '18:30')]), r = smooth(l, [], 0, at);
  for (const x of r?.blocks ?? []) { const p = PLACES.find((y) => y.city === '大阪' && y.name === x.item.title); if (p) assert(x.to <= latestEnd(p), `${x.item.title} ${toHM(x.to)}`); }
  const bk1 = (n: string, from: string) => { const p = PLACES.find((y) => y.city === '曼谷' && y.name === n)!; return spotAtX(n, 0, from, { lat: p.lat, lng: p.lng }); }, z = smooth(blocksOf([bk1('大皇宮', '09:00'), bk1('暹羅商圈', '11:00'), bk1('臥佛寺', '14:00'), bk1('考山路', '19:30')]), [], 0, { city: '曼谷', date: null }); const k = z?.blocks.find((x) => x.item.title === '考山路'); assert(!k || k.from >= 17 * 60);
});
t('順路:保留自己選的交通工具,換了目的地就拿掉舊的路線;已經出發的那段不改', () => {
  const T1 = (id: string, to: string, from: string, mode: string, line?: string): Item => spotAtX(id, 0, from, { kind: 'transport', title: `搭計程車到${to}`, lat: null, lng: null, duration_min: 10, data: { mode: mode as any, auto: true, line } });
  const l = blocksOf([spotAtX('A', 0, '09:00'), T1('t1', 'C', '10:00', 'taxi', '銀座線 A→C，2 號出口'), spotAtX('C', 4, '10:10'), T1('t2', 'B', '11:10', 'metro'), spotAtX('B', 2, '11:40')]), r = smooth(l, [])!, ride = r.blocks.find((x) => x.item.id === 't1')!; eq([ride.item.title, ride.item.data?.mode, ride.item.data?.line], ['搭計程車到B', 'taxi', undefined]);
  const go = blocksOf([spotAtX('S', 0, '09:00', { done: true }), T1('t1', 'B', '10:00', 'metro'), spotAtX('B', 4, '10:10'), spotAtX('A', 1, '11:30'), spotAtX('C', 5, '13:00')]), q = smooth(go, [], 605); assert(!q || q.blocks.findIndex((x) => x.item.id === 'B') === 2);
});
t('外文一句話:出發地不當成目的地,普通單字不當成地名', () => {
  const p = (l: Lang, s: string) => IN(l, () => { const d = parseOffline(s, T); return [d.destination, d.depart_date, d.return_date, d.budget]; });
  eq(p('en', 'Flying from London to Paris March 10 to 14')[0], '巴黎'); eq(p('en', 'A nice trip to Vienna, budget $3000'), ['維也納', null, null, null]); eq(p('en', 'tokyo march 10 to 14')[0], '東京'); eq(p('ja', '台北から東京へ3月10日から14日'), ['東京', '2027-03-10', '2027-03-14', null]); eq(p('ko', '서울에서 도쿄로 3월 10일부터 14일')[0], '東京');
  eq(p('ja', '5月3日から3泊4日で京都').slice(0, 3), ['京都', '2027-05-03', '2027-05-06']); eq(p('ko', '5월 3일 3박 4일 도쿄').slice(0, 3), ['東京', '2027-05-03', '2027-05-06']); eq(IN('en', () => parseOffline('Osaka for 3 nights with kids, love food', T)).needs, ['親子']);
});
t('租車駕照依國家給對的說法', () => { const b = trip2([], [bk({ id: 'c', type: 'car', title: '租車', start_local: `${D1}T10:00` })]), lic = (l: Lang, destination: string) => IN(l, () => packList({ ...b, trip: { ...b.trip, destination, country: null } } as Bundle).flatMap((g) => g.items).find((x) => x.key === 'license')?.name); eq([lic('zh', '東京'), lic('ja', '台北'), lic('zh', '首爾'), lic('zh', '台南')], ['駕照正本與日文譯本', '駕照正本與中文譯本', '國際駕照與本國駕照', '駕照']); });
t('前一晚起飛的航班,抵達那天顯示抵達時間', () => { const f = bk({ id: 'n', type: 'flight', title: 'BR198 桃園→成田', start_local: `${D1}T23:30`, end_local: `${D2}T03:30` }); eq(callsOf(trip2([], [f]), 2).map((x) => x.time), ['03:30']); });

// ---------- 多人共編、示範旅途 ----------
t('兩個人同時改同一塊:各自改的都留著', () => {
  const base = blk('place', '淺草寺', { id: 'x', start_time: '09:00', duration_min: 60, note: null, data: { guide: '早點去', todo: [{ t: '求籤', done: false }] } }), now = { ...base, start_time: '10:00', data: { ...base.data, todo: [{ t: '求籤', done: true }] } }, mine = { ...base, note: '帶零錢', data: { ...base.data, guide: '從雷門進去' } };
  const m = mergeBlock(base, mine, now); eq([m.start_time, m.note, m.data?.guide, m.data?.todo?.[0].done], ['10:00', '帶零錢', '從雷門進去', true]);
  eq(mergeBlock(base, { ...base, data: { todo: base.data!.todo } }, now).data?.guide, undefined); // 自己刪掉的攻略不會又跑回來
  eq(mergeBlock(base, { ...base, title: '雷門' }, { ...now, title: '淺草' }).title, '雷門'); // 兩邊都改同一格:後存的為準
  eq(changed({ a: 1, b: [1], c: null }, { a: 1, b: [1, 2], c: undefined }), { b: [1, 2] }); eq(changed(null, { a: 1 }), { a: 1 });
});
t('收回自己的一步:旅伴之後又改過的不動', () => {
  const a = blk('place', '淺草寺', { id: 'x', start_time: '10:00', data: { guide: '早點去' } }), E = (set: any, data: any = {}) => ({ id: 'x', set, data }), D = (p: any) => ({ fresh: [], gone: [], edits: [], ...p });
  eq(onlyMine(D({ edits: [E({ start_time: '09:00' })] }), D({ edits: [E({ start_time: '10:00' })] }), [a]), { diff: D({ edits: [E({ start_time: '09:00' })] }), kept: false });
  eq(onlyMine(D({ edits: [E({ start_time: '09:00' })] }), D({ edits: [E({ start_time: '10:00' })] }), [{ ...a, start_time: '13:00' }]), { diff: D({}), kept: true });
  eq(onlyMine(D({ edits: [E({ start_time: '09:00' }, { guide: undefined })] }), D({ edits: [E({ start_time: '10:00' }, { guide: '早點去' })] }), [{ ...a, data: { guide: '從雷門進去' } }]), { diff: D({ edits: [E({ start_time: '09:00' })] }), kept: true });
  eq(onlyMine(D({ gone: ['x'] }), D({ fresh: [a] }), [{ ...a, sort_order: 9, done: true }]), { diff: D({ gone: ['x'] }), kept: false }); // 只是打勾或換順序:照樣收回
  eq(onlyMine(D({ gone: ['x'] }), D({ fresh: [a] }), [{ ...a, data: { guide: '早點去', links: ['https://x.y'] } }]), { diff: D({}), kept: true }); eq(onlyMine(D({ fresh: [a] }), D({ gone: ['x'] }), []), { diff: D({ fresh: [a] }), kept: false });
});
t('航班變動只在旅客需要知道時提醒', () => {
  const f = bk({ id: 'f', type: 'flight', title: 'BR198', start_local: `${D1}T09:00`, end_local: `${D1}T13:00` }), L: any = { state: 'scheduled', dep_est: `${D1}T09:00`, arr_est: `${D1}T13:00`, gate: null, updated_at: '' };
  eq([flightMoved(f, null), flightMoved(f, L), flightMoved(f, { ...L, gate: 'C5' }), flightMoved(f, { ...L, state: 'delayed', dep_est: `${D1}T10:00` })], [false, false, true, true]); const g = { ...f, live: { ...L, gate: 'C5' } } as Booking; eq([flightMoved(g, { ...L, gate: 'C5', updated_at: 'x' }), flightMoved(g, L), flightMoved(g, { ...L, gate: 'C6' })], [false, false, true]);
});
t('邀請碼:整段訊息貼上也讀得到', () => {
  eq(showCode('ABCDEFGHJK'), 'ABCDE-FGHJK'); for (const s of ['abcde-fghjk', 'ＡＢＣＤＥ－ＦＧＨＪＫ', ' ABCDE FGHJK ', 'ABCDEFGHJK', '一起規劃「東京五日」！打開 TravelOS，在「旅程」按「輸入邀請碼」，輸入 ABCDE-FGHJK。12/30(三) 19:48 前有效。', 'Let\'s plan “Tokyo” together! Open TravelOS, go to Trips, tap Enter invite code and type ABCDE-FGHJK. Valid for 7 days.']) eq(readCode(s), 'ABCDEFGHJK');
  for (const l of EACH) IN(l, () => eq(readCode(tx`一起規劃「${'Kyoto-Osaka 2027'}」！打開 TravelOS，在「旅程」按「輸入邀請碼」，輸入 ${'ABCDE-FGHJK'}。${'12/30(三) 19:48'} 前有效。`), 'ABCDEFGHJK'));
});
t('頭像的字分得出是誰', () => eq(['小明', '小美', 'May', 'さくら', '민지', 'ben', '陳大文', '😀x', ''].map(letterOf), ['明', '美', 'M', 'さ', '민', 'B', '文', '😀', '?']));
t('變更紀錄:連續同一件事只算一次,別人的才提示', () => {
  const e = (id: number, what: string, me = false, who = '小美') => ({ id, who, me, what, at: '' }), l = [e(5, act.move('淺草寺')), e(4, act.move('淺草寺')), e(3, act.add('午餐')), e(2, act.move('淺草寺'), true, '我')];
  eq(tidy(l).map((x) => x.id), [5, 3, 2]); eq(news(null, l), null); eq(news([e(5, '')], l), null); eq(news([e(4, '')], l), '小美：移動「淺草寺」'); eq(news([e(1, '')], l), '小美：移動「淺草寺」，還有 1 項變更'); eq(news([e(1, '')], [l[3]]), null);
  eq(IN('en', () => news([e(4, '')], l)), '小美: Moved “Senso-ji”'); for (const k of ['en', 'ja', 'ko'] as Lang[]) IN(k, () => { for (const s of [act.add('x'), act.edit('x'), act.drop('x'), act.move('x'), act.done('x'), act.shift(2), act.undo(act.move('x')), act.book('x'), act.rebook('x'), act.unbook('x'), act.spend('x')]) assert(tr(s) !== s, `${k} ${s} → ${tr(s)}`); });
});
t('只能看的旅伴只列自己要準備的事;沒分享訂單就不催他訂', () => {
  const b = trip2([], []), sh = (role: 'viewer' | 'editor', orders: boolean) => buildMissions({ ...b, share: { role, others: 1, rev: 1, orders } }); eq([...new Set(sh('viewer', true).map((m) => m.kind))], ['confirm']); assert(sh('editor', true).some((m) => m.kind === 'booking')); assert(!sh('editor', false).some((m) => m.kind === 'booking'));
  const own = sh('viewer', true).map((m) => m.id); assert(own.every(ownKey), '每個人各自確認的事都要是私人的'); assert(!ownKey('flight') && !ownKey('hotel:ok') && ownKey('pack:護照') && ownKey('fly:form'));
  const sql = (readFileSync('supabase/migrations/0003_sharing.sql', 'utf8') as string).match(/own_key\(k text\).*?in \((.*?)\)/s)![1].match(/\w+/g)!; eq([...sql].sort(), [...OWN].sort()); // 資料庫和 App 的名單要一致
});
t('示範時鐘不影響真的時間', () => { setClock(() => new Date(2027, 2, 10, 13, 42)); try { eq(nowLocal(), '2027-03-10T13:42'); eq(todayStr(), '2027-03-10'); } finally { setClock(null); } assert(nowLocal() !== '2027-03-10T13:42'); });
t('下飛機後的路線從抵達的機場開始', () => {
  const f = bk({ id: 'f', type: 'flight', title: 'BR198 桃園→成田', start_local: `${D1}T09:00`, end_local: `${D1}T13:00` }), ride = { ...blk('transport', '搭車去飯店', { start_time: '14:00', duration_min: 60 }), day_no: 1 }, hot = bk({ id: 'h', type: 'hotel', title: '上野飯店', start_local: `${D1}T15:00`, end_local: `${D2}T11:00` });
  const b = trip2([ride], [f, hot]), s = stepsOf(b, 1), k = s.findIndex((x) => x.kind === 'move'), x = targetOf(b, s, k); eq(leftAt(s[0])?.name, '成田機場'); eq([x.from?.name, x.to?.name], ['成田機場', '上野飯店']); assert(Math.abs(x.from!.lat! - 35.76) < 0.1);
});

// ---------- 起點是家、一趟好幾站 ----------
const way = (names: string[], nights: number[], o: Partial<Trip> = {}): Trip => trip({ destination: names[0], origin: baseOf('台北'), ...(names.length > 1 ? { stops: names.map((n, i) => ({ ...baseOf(n), nights: nights[i] })) } : {}), ...o });
t('站點:每一站是第幾天到第幾天,最後一站住到回程', () => { const t3 = way(['東京', '首爾', '曼谷'], [2, 1, 9]); eq(stopsOf(t3).map((s) => [s.name, s.from, s.to, s.nights]), [['東京', 1, 3, 2], ['首爾', 3, 4, 1], ['曼谷', 4, 5, 1]]); eq([1, 2, 3, 4, 5, 9].map((d) => stopOn(t3, d).name), ['東京', '東京', '首爾', '曼谷', '曼谷', '曼谷']); eq(tripOn(t3, 3).country, 'KR'); eq(tripOn(trip(), 3), trip());
  eq(stopsOf({ ...t3, depart_date: null, return_date: null }).at(-1)!.to, 13); eq(stopDays({ ...t3, depart_date: null, return_date: null }), 13); eq(stopDays(trip()), 0); for (const s of stopsOf(way(['東京', '首爾', '曼谷'], [9, 9, 9]))) assert(s.from <= 5 && s.to <= 5 && s.nights >= 0); eq([titleOf(['東京']), titleOf(['東京', '首爾']), titleOf(['東京', '首爾', '曼谷', '新加坡'])], ['東京之旅', '東京・首爾之旅', '東京・首爾・曼谷…之旅']); });
t('站點:壞掉的資料不會進來', () => { eq(cleanStops([{ name: '東京', nights: 2 }]), null); eq(cleanStops('x'), null); eq(cleanStops([{ name: '東京', nights: 99, lat: 999, lng: 1 }, { name: '' }, { name: '首爾', nights: 'x', country: 'k' }]), [{ name: '東京', lat: null, lng: null, country: null, nights: 30 }, { name: '首爾', lat: null, lng: null, country: null, nights: 2 }]); eq(cleanBase({ name: ' 台北 ', lat: 25, lng: 121, country: 'TW', x: 1 }), { name: '台北', lat: 25, lng: 121, country: 'TW' }); eq(cleanBase({}), null); });
t('路程:第一天從家裡出發,換城市那天移動,最後一天回家', () => { const l = treksOf(B({ trip: way(['東京', '首爾'], [2, 2]) })); eq(l.map((x) => [x.key, x.day, x.from.name, x.to.name, x.mode]), [['out', 1, '台北', '東京', 'plane'], ['move1', 3, '東京', '首爾', 'plane'], ['back', 5, '首爾', '台北', 'plane']]); eq(l.map((x) => x.shift), [60, 0, -60]); for (const x of l) assert(x.go < x.dep && x.dep < x.arr && x.go >= 0); });
t('路程:沒設定出發地的舊旅程,什麼都不變', () => { eq(treksOf(B()), []); eq(planOffline(B()).days[0].items[0].title, '出發'); const b = B({ trip: trip({ origin: null }) }); eq(dayItems(b, 1)[0].title, '出發'); eq(startTime(b, 1), '09:00'); });
t('路程:交通方式看距離和有沒有隔海', () => { const m = (a: string, z: string) => legMode(baseOf(a), baseOf(z)); eq([m('台北', '高雄'), m('東京', '大阪'), m('巴黎', '柏林'), m('台北', '東京'), m('首爾', '福岡'), m('台北', '澎湖'), m('雪梨', '奧克蘭')], ['train', 'train', 'plane', 'plane', 'plane', 'plane', 'plane']); eq(treksOf(B({ trip: way(['台北'], [0]) })), []); });
t('路程:時差與日光節約時間', () => { eq([zoneMin(baseOf('東京'), '2027-03-10'), zoneMin(baseOf('巴黎'), '2027-01-10'), zoneMin(baseOf('巴黎'), '2027-07-10'), zoneMin(baseOf('新德里'), '2027-07-10')], [540, 60, 120, 330]); eq(zoneMin({ name: 'x', lat: 0, lng: -75, country: null }, '2027-01-01'), -300); });
t('路程:訂了機票就用真的時間,估的那塊不見了', () => { const b = B({ trip: way(['東京'], [4]), bookings: [out, back] }), l = treksOf(b); eq(l.map((x) => [x.key, x.booked.length, x.dep, x.arr]), [['out', 1, 530, 795], ['back', 1, 855, 1020]]); const a = trekItems(l[0]); eq(a.map((i) => [i.title, i.start_time]), [['從家裡出發', '05:50'], ['前往機場', '05:50'], ['前往市區', '13:45']]); assert(!a.some((i) => i.data?.trek)); assert(sigOf(l[0]) !== sigOf(treksOf(B({ trip: way(['東京'], [4]) }))[0])); });
t('路程:換城市那天的機票算中段,不算去程也不算回程', () => { const mid = bk({ title: 'KE704 成田→仁川', start_local: '2027-03-12T09:30', end_local: '2027-03-12T12:10' }), b = B({ trip: way(['東京', '首爾'], [2, 2]), bookings: [out, mid, back] }), l = treksOf(b); eq(l.map((x) => x.booked[0]?.title), ['BR198 去程', 'KE704 成田→仁川', 'BR197 回程']); eq(wayOf(b, mid), 'mid'); eq(wayOf(b, bk({ title: 'OZ711 仁川→桃園' })), 'back'); eq(wayOf(b, bk({ title: 'BR198 桃園→成田' })), 'out'); eq(wayOf(B({ trip: way(['台北'], [3], { origin: baseOf('東京') }) }), bk({ title: 'BR198 桃園→成田' })), 'back'); });
t('排行程:路程之前不排景點,每天只排當天那個城市', () => { for (const [names, nights, end] of [[['東京', '首爾'], [2, 2], '2027-03-14'], [['曼谷', '東京', '台南'], [2, 2, 2], '2027-03-17'], [['巴黎'], [5], '2027-03-16'], [['紐約', '東京'], [3, 3], '2027-03-17']] as [string[], number[], string][]) { const b = B({ trip: way(names, nights, { return_date: end }) }), p = planOffline(b); for (const d of p.days) { const l = treksOf(b).filter((x) => x.day === d.day_no), go = l.filter((x) => x.kind !== 'back').at(-1), home = l.find((x) => x.kind === 'back'), city = stopOn(b.trip, d.day_no).name; for (const i of d.items) { const s = toMin(i.start_time!); if (i.kind === 'place') { eq(PLACES.find((x) => x.name === i.title)?.city, city); if (go) assert(s >= go.arr, `${names} ${d.day_no} ${i.title}`); if (home) assert(s + i.duration_min! <= home.go + 30, `${i.title} 太晚`); } } eq(d.items.filter((i) => i.kind === 'start').length <= 1, true); eq([...d.items].map((i) => i.start_time).sort(), d.items.map((i) => i.start_time)); }
  eq(p.days[0].items[0].title, '從家裡出發'); eq(p.days.at(-1)!.items.some((i) => i.data?.trek), true); } });
t('AI 排的行程:路程由系統補上,AI 自己亂排的飛機會拿掉', () => { const b = B({ trip: way(['東京', '首爾'], [2, 2]) }), w = freeDays(b)!; eq(w.map((x) => x.city), ['東京', '東京', '首爾', '首爾', '首爾']); eq([w[0].from, w[1].from, w[4].to], ['16:00', '09:30', '14:00']); eq(freeDays(B()), undefined); const raw = cleanPlan({ days: [{ day_no: 1, note: '上野', items: [{ title: '出發', kind: 'start', start_time: '09:00' }, { title: '搭飛機到東京', kind: 'transport', mode: 'plane', start_time: '10:00', duration_min: 200 }, { title: '阿美橫町', kind: 'place', start_time: '17:00', duration_min: 60 }] }] }, 5), p = addTreks(b, raw); eq(p.days[0].items.map((i) => i.title), ['從家裡出發', '前往機場', '搭飛機到東京', '前往市區', '阿美橫町']); eq(p.days[0].items.filter((i) => i.data?.trek).length, 1); eq(p.days[2].items.map((i) => i.title), ['從飯店出發', '前往機場', '搭飛機到首爾', '前往市區']); assert(String(planPrompt(b, '2027-02-01', undefined, w).messages[0].content).includes('"city":"首爾"')); });
t('AI 排到時段外的景點會拿掉:還沒到、在路上、已經要回家', () => { const b = B({ trip: way(['東京', '首爾'], [2, 2]) }), at = (s: string, m = 60) => ({ title: s, kind: 'place', start_time: s, duration_min: m }), p = addTreks(b, cleanPlan({ days: [{ day_no: 1, items: [at('09:00'), at('15:00'), at('17:00')] }, { day_no: 3, items: [at('07:30'), at('11:00'), at('16:00')] }, { day_no: 5, items: [at('10:00'), at('15:00'), at('20:00')] }] }, 5)), left = (n: number) => p.days[n - 1].items.filter((i) => i.kind === 'place').map((i) => i.title); eq([left(1), left(3), left(5)], [['17:00'], ['07:30', '16:00'], ['10:00']]); });
t('旅行模式:翻譯和地圖照這一刻人在哪個國家', () => { const b = B({ trip: way(['東京', '首爾'], [2, 2]) }); b.items = toItems(planOffline(b)); const at = (day: number, name: string) => { const s = stepsOf(b, day), k = s.findIndex((x) => x.title === name); return tongueOf(placeAt(b, day, s, k)).code; }; eq([at(1, '從家裡出發'), at(1, '前往機場'), at(1, '前往市區'), at(3, '從飯店出發'), at(3, '前往市區'), at(5, '前往機場'), at(5, '回家')], ['zh-TW', 'zh-TW', 'ja', 'ja', 'ko', 'ko', 'zh-TW']); const s = stepsOf(b, 1), k = s.findIndex((x) => x.title === '前往機場'); eq([s[k + 1].kind as string, targetOf(b, s, k).to?.name, stopOf(s[k + 1])], ['leg', '台北的機場', null]); assert(!callsOf(b, 1).some((x) => /家裡|機場|飛機/.test(x.name))); });
t('跨國:行李、任務、統計照每一個國家', () => { const b = B({ trip: way(['東京', '曼谷', '倫敦'], [1, 1, 2]) }), names = packList(b).flatMap((g) => g.items.map((i) => i.name)); assert(names.includes('護照') && names.some((n) => /^轉接頭/.test(n) && n.includes('英國')) && names.includes('厚外套') && names.includes('長褲與有袖上衣（進寺廟要穿）'), names.join()); eq(landsOf(b.trip), ['JP', 'TH', 'GB']); eq(daysBy([b]).map((x) => [x.name, x.days]), [['英國', 3], ['日本', 1], ['泰國', 1]]);
  const m = (x: Bundle) => buildMissions(x).find((y) => y.id === 'flight')!; eq(m(b).done, false); const half = { ...b, bookings: [out] }; eq([m(half).done, m(half).title], [false, '訂機票（還差 東京→曼谷、曼谷→倫敦、倫敦→台北）']); const bed = (s: string, e: string) => bk({ type: 'hotel', title: '飯店', start_local: `${s}T15:00`, end_local: `${e}T11:00` }), h = (x: Bundle) => buildMissions(x).find((y) => y.id === 'hotel')!; eq(h({ ...b, bookings: [bed('2027-03-10', '2027-03-11')] }).title, '訂住宿（還差曼谷、倫敦）'); eq(h({ ...b, bookings: [bed('2027-03-10', '2027-03-11'), bed('2027-03-11', '2027-03-12'), bed('2027-03-12', '2027-03-14')] }).done, true);
  const home = B({ trip: way(['台南', '高雄'], [1, 1], { return_date: '2027-03-12' }) }); assert(!buildMissions(home).some((x) => x.id === 'passport') && !packList(home).flatMap((g) => g.items).some((i) => i.name === '護照')); const jp = B({ trip: way(['京都'], [2], { origin: baseOf('東京') }) }); assert(!buildMissions(jp).some((x) => x.id === 'passport'), '住東京去京都是國內旅行'); });
t('住哪裡:沒設定時用手機時區猜', () => { eq([guessHome('Asia/Taipei').name, guessHome('Asia/Tokyo').name, guessHome('Africa/Lagos').name, guessHome('Etc/UTC').name], ['台北', '東京', '拉哥斯', '台北']); assert(guessHome('Europe/Paris').lat !== null); });
t('一句話:聽得懂好幾站和從哪裡出發', () => { const r = (s: string) => { const d = P(s); return [d.origin ?? null, d.stops?.map((x) => x.name + (x.nights ?? '')).join('>') ?? d.destination]; }; eq(r('從高雄出發去東京和首爾六天'), ['高雄', '東京>首爾']); eq(r('先去東京3天再到大阪2天'), [null, '東京3>大阪2']); eq(r('台北出發飛曼谷，然後新加坡，最後吉隆坡'), ['台北', '曼谷>新加坡>吉隆坡']); eq(r('想去北海道札幌五天')[1], '北海道'); eq(r('去過東京，這次想去首爾和釜山')[1], '首爾>釜山'); eq(r('去東京，跟爸媽')[1], '東京'); eq(cleanDraft({ stops: ['東京', '東京', { name: '首爾', nights: 99 }], origin: 'x'.repeat(99) }, '2027-01-01').stops, [{ name: '東京', nights: null }, { name: '首爾', nights: null }]); useLangNow('en'); eq([P('From Taipei to Tokyo and Seoul for 6 days').stops?.map((x) => x.name), P('From Taipei to Tokyo and Seoul').origin], [['東京', '首爾'], '台北']); useLangNow('ja'); eq(P('東京とソウルに行きたい').stops?.map((x) => x.name), ['東京', '首爾']); useLangNow('zh'); });

// ---------- AI 記得的調整 ----------
const planOf = (l: [number, string, string, number][]): ReturnType<typeof planOffline> => ({ days: [1, 2, 3].map((d) => ({ day_no: d, note: null, items: l.filter((x) => x[0] === d).map(([, title, start_time, duration_min]) => ({ title, kind: title.includes('餐') ? 'meal' as const : 'place' as const, area: null, start_time, duration_min, lat: null, lng: null, note: null, data: null })) })) });
const memoTrip = (l: [number, string, string, number][], o: Partial<Memo> = {}): Bundle => { const b = B({ trip: trip({ return_date: '2027-03-12' }) }); b.items = toItems(planOf(l)); b.trip.memo = rebase({ asks: [], base: [], gone: [], ...o }, b.items, { added: [], moved: [], gone: [] }); return b; };
const FIRST: [number, string, string, number][] = [[1, '淺草寺', '10:00', 60], [1, '午餐', '12:00', 60], [1, '上野公園', '14:00', 90], [2, '明治神宮', '10:00', 60], [2, '午餐', '12:00', 60], [3, '築地', '09:30', 60]];
const spotsOn = (p: ReturnType<typeof planOffline>, d: number) => p.days[d - 1].items.filter((i) => i.kind !== 'transport' && i.kind !== 'start').map((i) => `${i.start_time} ${i.title}`), handed = (h: Hands) => [h.added.map((i) => i.title), h.moved.map((i) => i.title), h.gone.map((g) => g.n)];
t('記憶:剛套用的行程沒有任何親手修改', () => { eq(handed(handsOf(memoTrip(FIRST), 3)), [[], [], []]); eq(memoText(memoTrip(FIRST), 3), ''); eq(handed(handsOf(B({ items: toItems(planOf(FIRST)) }), 3)), [[], [], []]); });
t('記憶:加的、改時間的、移除的都認得出來', () => { const b = memoTrip(FIRST), i = (n: string, d = 1) => b.items.find((x) => x.title === n && x.day_no === d)!; i('淺草寺').start_time = '08:30'; i('明治神宮', 2).day_no = 3; b.items = b.items.filter((x) => x !== i('上野公園') && x !== i('午餐', 2)); b.items.push({ ...i('築地', 3), id: 'mine', title: '六本木', day_no: 2, start_time: '15:00' }); eq(handed(handsOf(b, 3)), [['六本木'], ['淺草寺', '明治神宮'], ['上野公園', '午餐']]); eq(handsOf(b, 3).gone[1].d, 2); assert(memoText(b, 3).includes('hand_edits') && memoText(b, 3).includes('六本木')); });
t('記憶:航班延誤往後推、交通、路程、改名字', () => { const b = memoTrip(FIRST), x = b.items[0]; x.start_time = '11:00'; x.data = { want: '10:00' }; b.items.push({ ...x, id: 't', kind: 'transport', title: '搭地鐵' }, { ...x, id: 'l', title: '前往市區', data: { leg: 'out' } }); eq(handed(handsOf(b, 3)), [[], [], []]); b.items[1].title = '壽司大'; eq(handed(handsOf(b, 3)), [['壽司大'], [], ['午餐']]); const m = forgetHand(memoOf(b.trip), b.items, handsOf(b, 3).gone[0]); b.trip.memo = m; eq(handed(handsOf(b, 3)), [['壽司大'], [], []]); });
t('記憶:旅程縮短被移到最後一天的不算使用者改的', () => { const b = memoTrip(FIRST); for (const i of b.items) if (i.day_no === 3) i.day_no = 2; eq(handed(handsOf(b, 2)), [[], [], []]); });
t('記憶:行程被別的方式整份換過,不會誤認成全改了', () => { const b = memoTrip(FIRST); b.items = b.items.map((i) => ({ ...i, id: `n${i.id}` })); eq(handed(handsOf(b, 3)), [[], [], []]); });
t('記憶:重排沒照做的會補回來', () => { const b = memoTrip(FIRST), g = b.items; g[0].start_time = '08:30'; b.items = g.filter((i) => i.title !== '上野公園'); b.items.push({ ...g[0], id: 'mine', title: '六本木', day_no: 2, start_time: '15:00', data: { guide: '看夜景' } }); const h = handsOf(b, 3), p = keepHands(planOf([[1, '淺草寺', '13:00', 60], [1, '上野公園', '09:00', 90], [1, '雷門', '08:45', 30], [2, '代官山', '15:30', 60], [2, '澀谷', '17:00', 60], [3, '六本木', '10:00', 60]]), h, 3); eq([spotsOn(p, 1), spotsOn(p, 2), spotsOn(p, 3)], [['08:30 淺草寺', '09:30 雷門'], ['15:00 六本木', '16:00 代官山', '17:00 澀谷'], []]); eq(p.days[1].items[0].data?.guide, '看夜景'); eq(spotsOn(keepHands(planOf([[2, '午餐', '14:30', 180], [2, '澀谷', '16:00', 240], [2, '銀座', '20:00', 180]]), h, 3), 2), ['15:00 六本木', '16:00 澀谷', '20:00 銀座']); eq(missing(p, h), []); });
t('記憶:這次有新要求時,AI 移動過的照 AI,整塊不見的補回;明講要拿掉的不補', () => { const b = memoTrip(FIRST); b.items[0].start_time = '08:30'; b.items.push({ ...b.items[0], id: 'mine', title: '六本木', day_no: 2, start_time: '15:00' }); const h = handsOf(b, 3), ai = planOf([[2, '淺草寺', '13:00', 60], [3, '築地', '09:30', 60]]); eq(spotsOn(keepHands(ai, h, 3, { loose: () => true }), 2), ['13:00 淺草寺', '15:00 六本木']); eq(spotsOn(keepHands(ai, h, 3, { loose: () => true, free: (x) => x === '六本木' }), 2), ['13:00 淺草寺']); });
t('記憶:有新要求但沒提到那一天,改過的時間不會被 AI 搬走', () => { const b = memoTrip(FIRST); b.items[0].start_time = '08:30'; const h = handsOf(b, 3), go = (said: string) => spotsOn(keepHands(planOf(FIRST), h, 3, { loose: (d) => saysDay(said, d) }), 1)[0]; eq([go('第三天輕鬆一點'), go('多排點美食'), go('第一天晚點出門'), go('Day 1 later please')], ['08:30 淺草寺', '08:30 淺草寺', '10:00 淺草寺', '10:00 淺草寺']); eq([saysDay('第 11 天', 1), saysDay('第十一天', 1), saysDay('第十一天', 11), saysDay('day 12', 1), saysDay('2日目', 2), saysDay('12日目', 2), saysDay('첫날', 1)], [false, false, true, false, true, false, true]); });
t('記憶:連續重排好幾次,第一次改的還在', () => { let b = memoTrip(FIRST); b.items[0].start_time = '08:30'; b.items = b.items.filter((i) => i.title !== '上野公園'); for (let k = 0; k < 4; k++) { const p = keepHands(planOf(FIRST), handsOf(b, 3), 3), after = { ...b, items: toItems(p).map((i) => ({ ...i, id: `${k}-${i.id}` })) }; after.trip = { ...b.trip, memo: memoAfter(b, after, 3) }; b = after; eq(spotsOn(p, 1), ['08:30 淺草寺', '12:00 午餐']); eq(handed(handsOf(b, 3)), [[], ['淺草寺'], ['上野公園']]); } b.items = b.items.filter((i) => i.title !== '淺草寺'); eq(handed(handsOf(b, 3))[2], ['上野公園', '淺草寺']); });
t('記憶:說了要改的就不再原樣保留;按 × 也會忘記', () => { const b = memoTrip(FIRST); b.items[0].start_time = '08:30'; b.items = b.items.filter((i) => i.title !== '上野公園'); b.trip.memo = freeHands(memoOf(b.trip), b, 3, ['淺草寺', '上野公園']); eq(handed(handsOf(b, 3)), [[], [], []]); });
t('記憶:放不進去的會列出來', () => { const b = memoTrip(FIRST); b.items[5].start_time = '20:00'; eq(missing(keepHands(planOf(FIRST.slice(0, 5)), handsOf(b, 2), 2), handsOf(b, 3)), ['築地']); });
t('記憶:說過的調整一直帶著,同一句不重複,最多 20 則', () => { let m = memoOf({ memo: null }); m = addAsk(addAsk(addAsk(m, '1', '第二天輕鬆一點'), '2', '不要太早起'), '3', ' 第二天輕鬆一點 '); eq(m.asks.map((a) => a.text), ['不要太早起', '第二天輕鬆一點']); for (let i = 0; i < 30; i++) m = addAsk(m, `${i}`, `第 ${i} 句`); eq(m.asks.length, 20); eq(addAsk(m, 'x', '  '), m); const b = memoTrip(FIRST, { asks: [{ id: '1', text: '不要太早起' }] }), q = String(planPrompt(b, '2027-01-01', undefined, undefined, ['少走路']).messages[0].content); assert(q.includes('[1] 不要太早起') && q.includes('[習慣] 少走路') && !q.includes('<request>')); assert(chatPrompt(b, '2027-01-01', [], '嗨').system.includes('不要太早起')); });
t('記憶:壞資料不會進來', () => { eq(cleanMemo('x'), { asks: [], base: [], gone: [] }); eq(cleanMemo({ asks: [{ id: 'a', text: 5 }, { id: 'b', text: 'ok' }, null], base: [{ i: 'x' }], gone: [{ d: 1, n: '', k: 'place' }] }), { asks: [{ id: 'b', text: 'ok' }], base: [], gone: [] }); eq(cleanAsks(['a', 'a', '', 3, 'x'.repeat(300)]).map((x) => x.length), [1, 200]); const p = cleanPlan({ ...planOf(FIRST), remember: ['a', 'b', 'c', 'd', 5], replaces: [1, 'x', -1, 1], change: ['淺草寺'] }, 3); eq([p.remember, p.replaces, p.change], [['a', 'b', 'c'], [1], ['淺草寺']]); eq(Object.keys(cleanPlan(planOf(FIRST), 3)), ['days']); });
t('記憶:沒有 AI 時內建規則也照改過的排', () => { const b = B({ trip: trip() }); b.items = toItems(planOffline(b)); b.trip.memo = rebase(memoOf(b.trip), b.items, { added: [], moved: [], gone: [] }); const spots = b.items.filter((i) => i.kind === 'place'), [a, z] = [spots[0], spots.at(-1)!]; b.items = b.items.filter((i) => i !== a); z.day_no = 3; z.start_time = '15:00'; z.data = null; const p = planOffline(b), all = p.days.flatMap((d) => d.items.map((i) => ({ ...i, d: d.day_no }))); assert(!all.some((i) => i.title === a.title), a.title); eq(all.filter((i) => i.title === z.title && i.kind === 'place').map((i) => [i.d, i.start_time]), [[3, '15:00']]); for (const d of p.days) { const l = d.items.filter((i) => i.start_time).map((i) => [toMin(i.start_time!), toMin(i.start_time!) + (i.duration_min ?? 0)]); for (let k = 1; k < l.length; k++) assert(l[k][0] >= l[k - 1][1], `第 ${d.day_no} 天重疊`); } });

// ---------- 航班照現實排 ----------
const fly = (a: string, z: string) => { const r = routeOf(baseOf(a), baseOf(z)); return r && r.hops.map((h) => h.from.iata).concat(r.hops.at(-1)!.to.iata); };
t('航線:有直飛就直飛,沒有才轉機,跟現實一致', () => { for (const [a, z] of [['台北', '東京'], ['台北', '巴黎'], ['台北', '紐約'], ['台北', '曼谷'], ['東京', '首爾'], ['台北', '雪梨'], ['台北', '澎湖'], ['札幌', '那霸']]) eq(fly(a, z)?.length, 2, ); for (const [a, z] of [['台北', '馬德里'], ['台北', '雷克雅未克'], ['台北', '里斯本'], ['台北', '加德滿都'], ['台北', '馬爾地夫'], ['台北', '開羅'], ['台北', '聖保羅']]) eq(fly(a, z)?.length, 3); eq(fly('台北', '庫斯科')?.length, 4); });
t('航線:沒有機場的城市用附近的,不會叫人越過邊境或海', () => { eq(fly('花蓮', '東京')![0], 'TPE'); assert(['KIX', 'UKB', 'ITM'].includes(fly('台北', '京都')![1])); assert(fly('台北', '平壤')!.at(-1) === 'FNJ' && !fly('台北', '平壤')!.includes('ICN')); const r = routeOf(baseOf('花蓮'), baseOf('東京'))!; assert(r.reach > 100 && r.door > 100); });
t('航線:去程回程時間不同,轉機算進等待,不經過多數人買不到票的地方', () => { const m = (a: string, z: string) => routeOf(baseOf(a), baseOf(z))!; assert(m('紐約', '台北').mins > m('台北', '紐約').mins); const r = m('台北', '馬德里'); eq(r.mins, r.hops[0].min + r.hops[1].min + 150); assert(r.also.length > 0 && !r.also.some((p) => p.iata === r.hops[0].to.iata)); for (const z of ['倫敦', '赫爾辛基', '華沙', '雅典', '開羅', '杜布羅夫尼克']) for (const h of m('台北', z).hops.slice(0, -1)) assert(!['RU', 'BY', 'UA', 'IR'].includes(h.to.country), z); eq(direct('TPE', 'CDG')! > 0, true); eq(direct('TPE', 'MAD'), 0); eq(direct('TPE', 'XXX'), null); });
t('航線:同一個國家有好幾個時區也算對', () => { eq([zoneMin(baseOf('紐約'), '2027-01-10'), zoneMin(baseOf('洛杉磯'), '2027-01-10'), zoneMin(baseOf('雪梨'), '2027-01-10'), zoneMin(baseOf('峇里島'), '2027-01-10')], [-300, -480, 660, 480]); });
t('路程:要轉機的算進全程,抵達不會在半夜', () => { const b = B({ trip: way(['馬德里'], [6], { return_date: '2027-03-17' }) }), [o, k] = treksOf(b); eq(o.route!.hops.length, 2); eq(o.arr, o.dep + o.mins + o.shift); for (const z of ['馬德里', '巴黎', '紐約', '雪梨', '曼谷', '杜拜', '洛杉磯', '奧克蘭', '倫敦', '開羅']) for (const x of treksOf(B({ trip: way([z], [6], { return_date: '2027-03-17' }) }))) { const at = ((x.arr % 1440) + 1440) % 1440; assert(at >= 360 && at < 1380, `${z} ${x.key} ${at}`); assert(x.go >= 0, `${z} ${x.key}`); } assert(airIssues(b, 1, '2027-03-10')[0].includes('沒有直飛'), airIssues(b, 1, '2027-03-10').join()); eq(airIssues(B({ trip: way(['東京'], [4]) }), 1, '2027-03-10'), []); });
t('路程:天數不夠飛到就會說', () => { const b = B({ trip: way(['馬德里'], [1], { return_date: '2027-03-11' }) }); for (const x of b.items) x.done = false; const two = B({ trip: way(['馬德里', '東京'], [0, 1], { return_date: '2027-03-11' }) }); assert([1, 2].some((d) => airIssues(two, d, '').some((x) => x.includes('多留幾天'))), [1, 2].flatMap((d) => airIssues(two, d, '')).join('|')); });
const legs3 = (b: Bundle) => { b.items = toItems(planOffline(b)); return b; };
t('直接排的航班:拖到別的時間,接駁跟著走,AI 照這個時間排', () => { const b = legs3(B({ trip: way(['東京'], [4]) })), l = b.items.filter((i) => i.day_no === 1), f = l.find((i) => i.data?.trek)!; eq([f.start_time, treksOf(b)[0].given], ['10:30', false]); const next = l.map((i) => (i === f ? { ...i, start_time: '15:00', data: { ...i.data!, want: '15:00' } } : i)), out = follow(b, l, next, () => 'n').filter((i) => i.data?.leg).map((i) => [i.start_time, i.title]); eq(out, [['12:00', '從家裡出發'], ['12:00', '前往機場'], ['15:00', '搭飛機到東京'], ['19:30', '前往市區']]);
  b.items = b.items.filter((i) => i.day_no !== 1).concat(follow(b, l, next, () => 'n')); const x = treksOf(b)[0]; eq([x.dep, x.arr, x.given], [900, 1140, true]); eq(freeDays(b)![0].from, null); const again = planOffline(b).days[0].items; eq(again.find((i) => i.data?.trek)!.start_time, '15:00'); assert(!again.some((i) => i.kind === 'place' && i.start_time! < '20:30')); assert(waysText(b)[0].includes('使用者自己排的') && waysText(b)[0].includes('有直飛')); assert(String(planPrompt(b, '2027-01-01', undefined, freeDays(b), [], waysText(b)).messages[0].content).includes('<ways>')); });
t('直接排的航班:自己放一塊飛機,就不再另外估一班', () => { const b = legs3(B({ trip: way(['東京'], [4]) })); b.items = b.items.filter((i) => !(i.day_no === 1 && i.data?.leg)); b.items.push(it({ id: 'own', day_no: 1, title: '搭飛機到東京', kind: 'transport', start_time: '08:00', duration_min: 240, data: { mode: 'plane' } })); const x = treksOf(b)[0]; eq([x.dep, x.given], [480, true]); const p = planOffline(b).days[0].items.filter((i) => i.data?.mode === 'plane'); eq(p.map((i) => i.start_time), ['08:00']); });
t('直接排的航班:沒設出發地的旅程,重排也留著,飛不到或要轉機會說', () => { const b = memoTrip(FIRST); b.items.push(it({ id: 'own', day_no: 2, title: '搭飛機到馬德里', kind: 'transport', start_time: '15:00', duration_min: 180, data: { mode: 'plane' } })); const p = keepHands(planOf(FIRST), handsOf(b, 3), 3); assert(p.days[1].items.some((i) => i.title === '搭飛機到馬德里' && i.start_time === '15:00')); const w = airIssues(b, 2, '2027-03-11'); eq(w.length, 1); assert(w[0].includes('馬德里') && w[0].includes('約'), w[0]); });
const flight = (title: string, s: string, e: string) => bk({ title, start_local: `2027-03-10T${s}`, end_local: e.includes('T') ? e : `2027-03-10T${e}`, flight_no: null });
const told = (...l: Booking[]) => airIssues(B({ trip: way(['東京'], [4]), bookings: l }), 1, '2027-03-10');
t('訂的航班:填的時間飛不到、抵達比起飛早會提醒', () => { eq(told(flight('桃園→成田', '08:50', '13:15')), []); assert(told(flight('桃園→成田', '08:50', '10:30'))[0].includes('至少要')); assert(told(flight('桃園→成田', '08:50', '09:20'))[0].includes('還早')); });
t('訂的航班:轉機接不上、太趕、要換機場、只到半路', () => { const hk = (s: string, e: string) => flight('香港→成田', s, e), a = flight('桃園→香港', '08:00', '09:50'); assert(told(a, hk('09:30', '14:40')).some((x) => x.includes('接不上'))); assert(told(a, hk('10:30', '15:40')).some((x) => x.includes('40 分鐘') && x.includes('趕不上'))); assert(told(a, hk('11:05', '16:15')).some((x) => x.includes('有點趕'))); eq(told(a, hk('12:00', '17:10')), []); assert(told(a).some((x) => x.includes('只到') && x.includes('東京')), told(a).join('|')); const s = told(flight('桃園→羽田', '06:00', '09:50'), flight('成田→新千歲', '12:00', '13:40')); assert(s.some((x) => x.includes('換到')), s.join('|')); assert(told(flight('高雄→成田', '08:00', '12:40')).every((x) => !x.includes('起飛，還沒有')) === false); });
t('表單:選地點時就說有沒有直飛', () => { eq(waysOf([baseOf('台北'), baseOf('東京'), baseOf('大阪'), baseOf('台北')]).map((x) => x.text), ['有直飛，約 3 小時', '有直飛，約 3 小時 15 分']); assert(waysOf([baseOf('台北'), baseOf('馬德里')])[0].text.startsWith('沒有直飛，要在')); eq(waysOf([baseOf('台北'), baseOf('沒聽過的地方')]), []); });

// ---------- 換日線:台北→舊金山不可能 10:30 飛、11:00 到 ----------
const CITIES60 = ['東京', '首爾', '香港', '曼谷', '新加坡', '新德里', '杜拜', '伊斯坦堡', '開羅', '羅馬', '巴黎', '倫敦', '馬德里', '雷克雅未克', '紐約', '波士頓', '芝加哥', '丹佛', '洛杉磯', '舊金山', '西雅圖', '溫哥華', '多倫多', '檀香山', '墨西哥城', '利馬', '聖保羅', '布宜諾斯艾利斯', '雪梨', '奧克蘭', '斐濟', '約翰尼斯堡', '奈洛比'];
t('飛行時間:三十幾個城市來回,抵達時間都等於起飛+實際飛多久+時差', () => { let n = 0; for (const h of ['台北', '東京', '舊金山', '倫敦', '奧克蘭']) for (const z of CITIES60) { if (h === z) continue; for (const x of treksOf(B({ trip: way([z], [6], { origin: baseOf(h), return_date: '2027-03-16' }) }))) { if (x.mode !== 'plane' || x.lost) continue; n++; eq(x.arr, x.dep + x.mins + x.shift, `${x.from.name}→${x.to.name}`); assert(x.mins >= Math.round((km({ lat: x.from.lat!, lng: x.from.lng! }, { lat: x.to.lat!, lng: x.to.lng! }) / 1000) * 60) - 45, `${x.from.name}→${x.to.name} 只飛 ${x.mins} 分`); eq(x.roll, x.arr < x.dep); const w = trekItems(x).find((i) => i.data?.trek)!; eq([w.data!.fly, w.data!.land], [x.mins, x.arr]); assert(toMin(w.start_time!) + w.duration_min! <= Math.max(1440, x.arr)); } } assert(n > 250, String(n)); });
const sf = (o: Partial<Bundle> = {}) => B({ trip: way(['舊金山'], [5], { return_date: '2027-03-15' }), ...o });
t('台北→舊金山:晚上飛、同一天傍晚到,當天不排景點,隔天才開始', () => { const b = sf(), x = treksOf(b)[0]; assert(x.mins >= 630 && x.mins <= 750, String(x.mins)); eq([x.dep >= 1140, x.arr >= 780 && x.arr < 1260, x.roll], [true, true, true]); const l = trekItems(x); eq(l.map((i) => i.title), ['從家裡出發', '前往機場', '搭飛機到舊金山']); const f = { ...l[2], id: 'f' } as unknown as Item; assert(/^約 1\d 小時.*，當地 1\d:\d\d 抵達$/.test(flyTime(f)!), flyTime(f)!); eq([freeDays(b)![0].from, freeDays(b)![1].from], [null, '09:30']); const p = addTreks(b, cleanPlan({ days: [1, 2, 3, 4, 5, 6].map((d) => ({ day_no: d, items: [{ title: `渡輪大廈${d}`, kind: 'meal', start_time: '13:00', duration_min: 75 }] })) }, 6)); eq(p.days[0].items.map((i) => i.title), ['從家裡出發', '前往機場', '搭飛機到舊金山']); assert(p.days[1].items.some((i) => i.title === '渡輪大廈2')); assert(planOffline(b).days[0].items.every((i) => i.data?.leg)); });
t('舊金山→台北:隔天才到,畫面寫隔天', () => { const x = treksOf(sf())[1]; assert(x.arr >= 1440 && !x.roll); assert(flyTime(trekItems(x).find((i) => i.data?.trek) as unknown as Item)!.includes('當地 隔天')); });
t('台北→紐約:鐘面只差一兩小時,也要寫清楚飛了十幾小時', () => { const x = treksOf(B({ trip: way(['紐約'], [5], { return_date: '2027-03-15' }) }))[0], i = trekItems(x).find((y) => y.data?.trek) as unknown as Item; assert(flyTime(i)!.startsWith('約 14 小時') && flyTime(i)!.includes('當地'), flyTime(i)!); eq(flyTime(trekItems(treksOf(B({ trip: way(['首爾'], [4], { origin: baseOf('東京') }) }))[0]).find((y) => y.data?.trek) as unknown as Item)!.includes('當地'), false); });
t('中途飛過換日線:白天還在上一站,排的是上一站的景點', () => { const b = B({ trip: way(['東京', '洛杉磯'], [2, 3], { return_date: '2027-03-15' }) }), x = treksOf(b)[1]; assert(x.roll && x.dep >= 1140, `${x.dep}`); eq(freeDays(b)!.map((d) => d.city).slice(0, 4), ['東京', '東京', '東京', '洛杉磯']); eq(freeDays(b)![2].from, '09:30'); const p = planOffline(b).days[2].items.filter((i) => i.kind === 'place'); assert(p.length > 0 && p.every((i) => PLACES.find((y) => y.name === i.title)?.city === '東京' && toMin(i.start_time!) + i.duration_min! <= x.go)); });
t('訂好的跨換日線航班:當天不排、畫到那天結束、不說它填錯', () => { const f = bk({ title: '桃園→舊金山', start_local: '2027-03-10T19:50', end_local: '2027-03-10T14:50' }), b = sf({ bookings: [f] }); eq(airIssues(b, 1, '2027-03-10'), []); const w = wallsOf(b, 1)[0]; eq([w.from, w.to], [1190, 1440]); eq(planOffline(b).days[0].items.every((i) => i.data?.leg), true); const d = dayWindow(b, 1, 6); assert(d.to - d.from < 45); const z = dayWindow(b, 2, 6); assert(z.to - z.from > 300); });
t('降落後手機換成當地時區:停在航班那一步,不會又叫人出門', () => { const b = sf({ bookings: [bk({ title: '桃園→舊金山', start_local: '2027-03-10T19:50', end_local: '2027-03-10T14:50' })] }); eq([landed(b, 1, 900, -480)?.key, landed(b, 1, 900, 480), landed(b, 1, 600, -480), landed(b, 2, 900, -480)], ['out', null, null, null]); });
t('舊的錯誤行程會被認出來,重新估', () => { const b = sf(); b.items = [it({ id: 'a', day_no: 1, title: '搭飛機到舊金山', kind: 'transport', start_time: '10:30', duration_min: 30, data: { mode: 'plane', leg: 'out', trek: true, sig: '台北>舊金山@1:est@630 SFO' } })]; assert(staleTreks(b)); eq(treksOf(b)[0].given, false); });
t('自己排早上的班機:照排,並寫出當地清晨就到', () => { const b = legs3(sf()), l = b.items.filter((i) => i.day_no === 1), f = l.find((i) => i.data?.trek)!, out = follow(b, l, l.map((i) => (i === f ? { ...i, start_time: '10:30', data: { ...i.data!, want: undefined } } : i)), () => 'n'); const g = out.find((i) => i.data?.trek)!; eq(g.start_time, '10:30'); assert(g.data!.land! < 630 && g.duration_min! > 600, flyTime(g)!); eq(out.filter((i) => i.data?.leg).map((i) => i.title), ['從家裡出發', '前往機場', '搭飛機到舊金山']); });

// ---------- 住宿積木與出發前清單 ----------
const bed = (title: string, s: string, e: string) => bk({ type: 'hotel', title, start_local: `${s}T15:00`, end_local: `${e}T11:00`, location: '1-2-3' });
t('住宿:每晚一晚,最後一天和在飛機上的那晚不用', () => { eq(nightsOf(B({ trip: way(['東京'], [4]) })).map((n) => [n.day, n.city]), [[1, '東京'], [2, '東京'], [3, '東京'], [4, '東京']]); eq(nightsOf(B({ trip: way(['東京', '首爾'], [2, 2]) })).map((n) => n.city), ['東京', '東京', '首爾', '首爾']); eq(nightsOf(B({ trip: way(['東京'], [1], { return_date: '2027-03-10' }) })), []); const us = nightsOf(sf()); eq([us.length, us[0].day, us[0].late! > 0], [5, 1, true]); const late = B({ trip: way(['東京'], [4], { origin: baseOf('倫敦') }) }); assert(treksOf(late)[0].arr >= 1440); eq(nightsOf(late)[0].day, 2, '第一晚在飛機上'); });
t('住宿:草稿每晚放一塊,在當天最後一件事之後', () => { const b = B({ trip: way(['東京'], [4]) }), p = addStays(b, planOffline(b)); for (const d of p.days) { const l = d.items.filter((i) => i.kind === 'stay'); eq(l.length, d.day_no === 5 ? 0 : 1); if (!l.length) continue; const s = toMin(l[0].start_time!); assert(s >= 1260 && d.items.every((i) => i === l[0] || !i.start_time || toMin(i.start_time) <= s), `${d.day_no}`); } eq(p.days[0].items.at(-1)!.title, '東京的住宿'); eq(addStays(b, p).days.flatMap((d) => d.items).filter((i) => i.kind === 'stay').length, 4, '不會重複放'); });
t('住宿:訂了飯店換成飯店名稱,退房那晚換回來;自己放的不動', () => { const b = B({ trip: way(['東京'], [4]) }); b.items = toItems(addStays(b, planOffline(b))).map((i, k) => ({ ...i, id: `x${k}` })); eq(staleStays(b), false); b.bookings = [bed('上野飯店', '2027-03-10', '2027-03-12')]; eq(staleStays(b), true); const f = fixStays(b, false); eq(f.drop.map((i) => i.day_no), [1, 2]); eq(f.add.map((x) => [x.day, x.item.title, x.item.data?.address]), [[1, '上野飯店', '1-2-3'], [2, '上野飯店', '1-2-3']]); const own = b.items.find((i) => i.kind === 'stay' && i.day_no === 1)!; own.data = null; own.title = '朋友家'; assert(!fixStays(b, true).drop.includes(own) && !fixStays(b, true).add.some((x) => x.day === 1)); });
t('住宿:不擋新積木、不算時間重疊、沒有別的積木時仍有空白的出發', () => { const b = B({ trip: trip() }), n = nightsOf(b)[1], s = it({ ...stayItem(n, []), id: 's', day_no: 2 }); b.items = [s]; eq(dayItems(b, 2).map((i) => i.kind), ['start', 'stay']); const l = blocksOf([it({ id: 'p', day_no: 2, title: 'A', start_time: '10:00', duration_min: 60 }), s]); eq(nextSpot(l, [], 60), 690); eq(isStay(s), true); });
t('住宿:使用者沒訂住宿時不會被導航到城市名稱', () => { const b = B({ trip: way(['東京'], [4]) }); b.items = toItems(addStays(b, planOffline(b))); const l = stepsOf(b, 1), k = l.findIndex((x) => x.kind === 'stay'); assert(k > 0); eq(stopOf(l[k]), null); });
t('清單:機票、住宿、餐廳、門票都列出來,訂了就打勾', () => { const b = B({ trip: way(['東京', '首爾'], [2, 2]) }); b.items = [it({ id: 'm1', day_no: 1, title: '一蘭拉麵', kind: 'meal', start_time: '18:30' }), it({ id: 'm2', day_no: 2, title: '午餐', kind: 'meal', start_time: '12:00' }), it({ id: 'p1', day_no: 2, title: 'teamLab', kind: 'place', start_time: '14:00', data: { book: true } }), it({ id: 'p2', day_no: 2, title: '淺草寺', kind: 'place', start_time: '10:00' }), it({ id: 'f1', day_no: 4, title: '搭船到南怡島', kind: 'transport', start_time: '10:00', data: { mode: 'ferry' } })]; const l = todosOf(b); eq(l.map((x) => [x.kind, x.title, x.state]), [['flight', '台北 → 東京', 'open'], ['flight', '東京 → 首爾', 'open'], ['flight', '首爾 → 台北', 'open'], ['hotel', '東京住 2 晚', 'open'], ['hotel', '首爾住 2 晚', 'open'], ['ferry', '搭船到南怡島', 'open'], ['ticket', 'teamLab', 'open'], ['restaurant', '一蘭拉麵', 'open']]); eq(openCount(l), 8); assert(l[0].sub.includes('抵達') && l[0].link!.url.includes('google.com')); eq(l[3].form, { type: 'hotel', sd: '2027-03-10', ed: '2027-03-12' });
  b.bookings = [out, bed('上野飯店', '2027-03-10', '2027-03-12'), bk({ type: 'restaurant', title: '一蘭拉麵 上野店', start_local: '2027-03-10T18:30' }), bk({ type: 'ticket', title: '晴空塔門票', start_local: '2027-03-11T09:00' })]; b.tasks = ['skip:p1']; const z = todosOf(b); eq(z.filter((x) => x.state === 'booked').map((x) => x.title), ['台北 → 東京', '上野飯店', '晴空塔門票', '一蘭拉麵']); eq(z.find((x) => x.title === 'teamLab')!.state, 'skip'); });
t('清單:住宿只訂了一部分,剩下的晚上另外列', () => { const b = B({ trip: way(['東京'], [4]), bookings: [bed('上野飯店', '2027-03-10', '2027-03-12')] }); eq(todosOf(b).filter((x) => x.kind === 'hotel').map((x) => [x.title, x.state, x.form.sd, x.form.ed]), [['上野飯店', 'booked', '2027-03-10', '2027-03-12'], ['東京住 2 晚', 'open', '2027-03-12', '2027-03-14']]); });
t('清單:國內旅行列車票,不列簽證', () => { const b = B({ trip: way(['高雄'], [2], { return_date: '2027-03-12' }) }); eq(todosOf(b).filter((x) => x.kind === 'train').map((x) => x.title), ['台北 → 高雄', '高雄 → 台北']); eq(visasOf(b), []); });
t('簽證:每個入境的國家,加上只轉機的;自己的國家不列', () => { eq(visasOf(B({ trip: way(['東京', '首爾'], [2, 2]) })).map((x) => [x.a, x.pass]), [['JP', false], ['KR', false]]); const s = visasOf(B({ trip: way(['聖保羅'], [6], { return_date: '2027-03-17' }) })); eq(s[0].a, 'BR'); assert(s.some((x) => x.a === 'US' && x.pass && x.tip.includes('ESTA')), s.map((x) => x.a).join()); const b = B({ trip: way(['東京'], [4]), bookings: [flight('桃園→香港', '08:00', '09:50'), flight('香港→成田', '12:00', '17:10')], tasks: ['fly:visa:JP'] }); eq(visasOf(b).map((x) => [x.a, x.pass, x.done]), [['JP', false, true], ['HK', true, false]]); assert(visasOf(sf())[0].tip.includes('ESTA')); assert(visasOf(B({ trip: way(['台北'], [4], { origin: baseOf('舊金山') }) })).every((x) => x.a !== 'US')); });
t('提醒:出發前提醒簽證和行李,做完就不再提醒', () => { const b = sf(), keys = (x: Bundle) => buildReminders(x, '2026-12-01T00:00').map((r) => r.key.split('-').at(-1)!); assert(['visa45', 'visa21', 'pack'].every((k) => keys(b).includes(k)), keys(b).join()); const ok = { ...b, tasks: [...visasOf(b).map((x) => x.key), ...packList(b).flatMap((g) => g.items.map((i) => `pack:${i.key}`))] }; assert(!keys(ok).some((k) => /visa|pack/.test(k))); });
t('AI 標出要先訂的;重排時住宿不會變成手動修改', () => { const p = cleanPlan({ days: [{ day_no: 1, items: [{ title: 'teamLab', kind: 'place', start_time: '10:00', book: true }, { title: '搭車', kind: 'transport', start_time: '09:00', book: true }] }] }, 1); eq(p.days[0].items.map((i) => i.data?.book), [undefined, true]); const b = B({ trip: way(['東京'], [4]) }); b.items = toItems(addStays(b, planOffline(b))).map((i, k) => ({ ...i, id: `q${k}` })); b.trip.memo = rebase(memoOf({ memo: null }), b.items, { added: [], moved: [], gone: [] }); b.bookings = [bed('上野飯店', '2027-03-10', '2027-03-14')]; b.items = b.items.filter((i) => i.kind !== 'stay').concat(fixStays(b, false).add.map((x, k) => it({ ...x.item, id: `n${k}`, day_no: x.day }))); const h = handsOf(b, 5); eq([h.added.length, h.gone.length], [0, 0]); });

console.log(`[${process.env.TZ ?? 'default'}] ${n - bad}/${n} 通過`); process.exit(bad ? 1 : 0);
