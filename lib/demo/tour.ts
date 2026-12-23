// 示範旅途的劇本與資料。整趟只存在記憶體裡:結束就消失,不會碰到使用者自己的旅程,也不會連網路。
// 航班、飯店、餐廳與訂單都是虛構的;景點是真的。
import type { Href } from 'expo-router';
import { addDays, localToDate, nowLocal, setClock, todayStr } from '@core/dates.ts';
import type { Menu } from '@core/travel.ts';
import type { Booking, Bundle, Item, ItemData, ItemKind, Person, Role, Sync, Trip, TripEvent } from '@core/types.ts';
import { act, JOINED } from '../acts.ts';
import { lang, tr } from '../i18n.ts';
import { DONE, packList } from '../packing.ts';
import { setExtraPass, type Pass } from '../passes';
import { empty, LocalRepo, type Db, type Team } from '../repo';
import { PASS_PIC, PASS_RATIO } from './pics.ts';

export const DEMO = 'demo-trip';
const PALS = { zh: ['小美', '阿哲'], en: ['May', 'Alex'], ja: ['さくら', 'けん'], ko: ['민지', '준호'] };
export const pals = () => PALS[lang()];
export const DEMO_MENU: Menu = { note: null, items: [
  { zh: '天婦羅定食', local: '天ぷら定食', desc: '炸蝦、魚和當季蔬菜，附白飯、味噌湯與小菜。', price: '¥1,500', warn: '蝦、魚、小麥、蛋' },
  { zh: '炸蝦蓋飯', local: '海老天丼', desc: '兩尾大炸蝦鋪在飯上，淋甜醬油。', price: '¥1,300', warn: '蝦、小麥、蛋' },
  { zh: '蕎麥冷麵', local: 'ざるそば', desc: '冷的蕎麥麵，沾醬汁吃。', price: '¥900', warn: '蕎麥、小麥' },
  { zh: '茶碗蒸', local: '茶碗蒸し', desc: '高湯蒸蛋，裡面有蝦和香菇。', price: '¥450', warn: '蛋、蝦' },
  { zh: '抹茶冰淇淋', local: '抹茶アイス', desc: '飯後甜點，微苦不太甜。', price: '¥380', warn: '乳製品' },
] };

/** 一幕:什麼時間、打開哪個畫面、說明什麼。day 是相對出發日的天數;pal 是旅伴過幾秒會做的事 */
export type Scene = { title: string; text: string; day: number; at: string; to: (id: string) => Href; pal?: 'add' | 'here' };
const live = (show?: string) => (id: string): Href => ({ pathname: '/trip/live', params: { id, ...(show ? { show } : {}) } });
export const SCENES: Scene[] = [
  { title: '和旅伴一起排', text: '出發前三天。這是大家共用的畫布：你可以拖動積木，小美也正在另一支手機上排。', day: -3, at: '20:10', to: (id) => ({ pathname: '/trip/canvas', params: { id, day: '3' } }), pal: 'add' },
  { title: '行李清單', text: '出發前一晚。清單依目的地和天數先列好，收好一樣就打勾。', day: -1, at: '21:00', to: (id) => ({ pathname: '/trip/packing', params: { id } }) },
  { title: '準備登機', text: '起飛當天 13:42。旅行模式自動切到航班：登機門、登機時間都在這裡，前 10 分鐘會提醒你。', day: 0, at: '13:42', to: live() },
  { title: '出示登機證', text: '到登機門了。登機證直接打開，螢幕調到最亮，不用翻相簿。', day: 0, at: '13:52', to: live('pass') },
  { title: '抵達飯店', text: '晚上 20:20。訂位代號、地址都在。按「給司機看」，會換成當地文字的大字卡。', day: 0, at: '20:20', to: live() },
  { title: '早上打開 App', text: '第二天早上。每天第一次打開，先用一張大地圖看完今天，再問你準備好了嗎。', day: 1, at: '08:40', to: (id) => ({ pathname: '/trip/today', params: { id, day: '2' } }) },
  { title: '帶你走過去', text: '09:02 該出門了。大地圖、下一個轉彎、幾點會到。現在是模擬行進。', day: 1, at: '09:02', to: live('walk') },
  { title: '到了景點', text: '09:25 到淺草寺。先前寫的攻略和待辦自動出現，做完一件打一個勾。', day: 1, at: '09:25', to: live() },
  { title: '找到想吃的', text: '11:32 午餐。看圖挑當地推薦的餐點，按「＋」先記下來。', day: 1, at: '11:32', to: live() },
  { title: '菜單看得懂', text: '對著菜單拍一張，就列出中文、內容、價格和過敏原。按「＋」就能做成點餐卡給店員看。', day: 1, at: '11:40', to: live('menu') },
  { title: '集合點名', text: '15:00 集合。每個人的手機看到同一份名單，到了就點名字。小美快到了。', day: 1, at: '15:00', to: live(), pal: 'here' },
  { title: '走完一趟了', text: '剛才看到的都是示範，已經可以開始排你自己的。', day: 1, at: '15:20', to: () => '/demo' },
];

const pos = { hotel: [35.7125, 139.7835], sensoji: [35.7148, 139.7967], lunch: [35.7118, 139.7942], tower: [35.7101, 139.8107], ameyoko: [35.7102, 139.7745], park: [35.7125, 139.7738] } as const;
/** 給司機看的卡片要用當地文字 */
export const DRIVER = { name: 'サンプル上野ホテル', address: '東京都台東区東上野 6-0-0（架空の住所）' };
const PARK = 'demo-park', MEET = 'demo-meet';
function build(start: string, i: number, me: string): Db {
  const at = SCENES[i], now = `${addDays(start, at.day)}T${at.at}`, trip: Trip = { id: DEMO, title: '示範：東京三天', destination: '東京', depart_date: start, return_date: addDays(start, 2), travelers: 3, budget: 60000, mode: 'self', pace: 'normal', needs: [], styles: ['美食', '拍照'], created_at: '2026-01-01T00:00:00.000Z', share_orders: true };
  let n = 0; const item = (day: number, id: string, kind: ItemKind, title: string, time: string, min: number | null, p: readonly [number, number] | null, data: ItemData | null = null): Item => ({ id, trip_id: DEMO, day_no: day, sort_order: n++, title, kind, area: null, start_time: time, duration_min: min, lat: p?.[0] ?? null, lng: p?.[1] ?? null, note: null, data, done: kind !== 'start' && `${addDays(start, day - 1)}T${plus(time, min ?? 0)}` <= now });
  const [a, z] = pals(), hotel = '東京都台東区東上野 6-0-0（虛構地址）', items = [
    item(1, 'demo-go', 'start', '從家裡出發', '10:30', null, null),
    item(1, 'demo-bus', 'transport', '搭公車到機場', '10:30', 70, null, { mode: 'bus' }),
    item(1, 'demo-train', 'transport', '搭火車到飯店', '19:10', 65, null, { mode: 'train', line: '特急 成田→上野' }),
    item(2, 'demo-out', 'start', '從飯店出發', '09:00', null, pos.hotel, { address: hotel }),
    item(2, 'demo-metro', 'transport', '步行到淺草寺', '09:00', 20, null, { mode: 'walk' }),
    item(2, 'demo-temple', 'place', '淺草寺', '09:20', 90, pos.sensoji, { guide: '先在雷門拍照，再沿仲見世通走進去。早上九點半前人最少。', todo: [{ t: '求籤', done: false }, { t: '買人形燒', done: false }] }),
    item(2, 'demo-walk', 'transport', '步行到午餐', '10:50', 10, null, { mode: 'walk' }),
    item(2, 'demo-lunch', 'meal', '示範天婦羅屋', '11:30', 60, pos.lunch, { address: '淺草一帶（虛構店家）' }),
    item(2, 'demo-taxi', 'transport', '搭計程車到東京晴空塔', '12:30', 15, null, { mode: 'taxi' }),
    item(2, 'demo-tower', 'place', '東京晴空塔', '12:45', 120, pos.tower, { guide: '展望台門票先在網路上買。傍晚的光線最好看。' }),
    item(2, MEET, 'meet', '晴空塔一樓集合', '15:00', 10, pos.tower, { people: [me || tr('你'), a, z].map((name, k) => ({ name, here: k === 2 })) }),
    item(3, 'demo-last', 'start', '從飯店出發', '10:00', null, pos.hotel, { address: hotel }),
    item(3, 'demo-shop', 'place', '阿美橫町', '10:20', 80, pos.ameyoko, { todo: [{ t: '買伴手禮', done: false }] }),
    ...(i > 0 ? [item(3, PARK, 'place', '上野公園', '11:40', 60, pos.park)] : []),
  ];
  const T = (d: number, t: string) => `${addDays(start, d)}T${t}`, base: Omit<Booking, 'id' | 'type' | 'title' | 'start_local' | 'end_local'> = { trip_id: DEMO, status: 'confirmed', location: null, confirmation_code: null, price: null, cancel_policy: null };
  const bookings: Booking[] = [
    { ...base, id: 'demo-flight', type: 'flight', title: '示範航班 ZZ101 桃園→成田', flight_no: 'ZZ101', start_local: T(0, '14:30'), end_local: T(0, '18:35'), confirmation_code: 'DEMO12', price: 25200, board_min: 40,
      live: { state: i >= 4 ? 'arrived' : i >= 2 ? 'boarding' : 'scheduled', dep_est: T(0, '14:30'), arr_est: T(0, '18:35'), terminal: '2', gate: 'C5', arr_terminal: '1', belt: '6', checkin: '6', updated_at: localToDate(now).toISOString(), source: 'demo', from: { iata: 'TPE', name: '桃園', lat: 25.08, lng: 121.23 }, to: { iata: 'NRT', name: '成田', lat: 35.76, lng: 140.38 }, craft: { reg: 'B-DEMO', model: 'Airbus A321neo', photo: null }, pos: null } },
    { ...base, id: 'demo-hotel', type: 'hotel', title: '示範上野飯店', start_local: T(0, '15:00'), end_local: T(2, '09:00'), location: hotel, confirmation_code: 'HTL-0420', price: 10400, cancel_policy: '入住前三天可以免費取消' },
    { ...base, id: 'demo-back', type: 'flight', title: '示範航班 ZZ102 成田→桃園', flight_no: 'ZZ102', start_local: T(2, '17:20'), end_local: T(2, '20:25'), confirmation_code: 'DEMO12' },
  ];
  const db: Db = { ...empty(), trips: [trip], items, bookings, expenses: [{ id: 'demo-exp', trip_id: DEMO, amount: 1260, category: '餐飲', note: '機場午餐', spent_on: start }], profile: { display_name: me, notify: false } };
  const list = packList({ trip, days: [], items, bookings, expenses: [], tasks: [] }).flatMap((g) => g.items); db.tasks = list.slice(0, i > 1 ? list.length : Math.round(list.length * 0.4)).map((x) => ({ trip_id: DEMO, key: DONE + x.key }));
  return db;
}
const plus = (t: string, min: number) => { const m = Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + min; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

/** 記憶體裡的資料,加上一位會自己動手的示範旅伴 */
export class DemoRepo extends LocalRepo {
  private rev = 1; private events: TripEvent[] = []; private roles: Role[] = ['editor', 'viewer']; private ears = new Set<() => void>(); private timer: ReturnType<typeof setTimeout> | undefined; private start: string; private n = 0;
  constructor(private me: string) {
    super(); this.memoryOnly = true; this.db = empty(); this.start = addDays(todayStr(new Date()), 3); // 用真的今天,不受示範時鐘影響
    const no = async () => { throw new Error('示範旅途裡不能真的邀請，到你自己的旅程就可以'); };
    this.team = {
      invite: no, stop: no, peek: no, join: no, leave: no, shareOrders: no,
      sync: async (_trip, day) => this.sync(day),
      setRole: async (_t, id, r) => { this.roles[Number(id)] = r; this.bump(); }, remove: no,
      log: async (_t, what) => { this.say(true, null, what); },
      watch: (_t, tell) => { this.ears.add(tell); return () => { this.ears.delete(tell); }; },
    };
  }
  private bump() { this.rev++; this.ears.forEach((f) => f()); }
  private say(me: boolean, who: string | null, what: string) { this.events.unshift({ id: ++this.n, who, me, what, at: localToDate(nowLocal()).toISOString() }); }
  private sync(day: number | null): Sync {
    const [a, z] = pals(), who = (id: string, name: string | null, role: Role, ago: number, d: number | null): Person => ({ id, name, role, me: id === 'me', day: d, ago });
    return { rev: this.rev, people: [who('me', this.me || null, 'owner', 0, day), who('0', a, this.roles[0], 4, day), who('1', z, this.roles[1], 5400, null)], events: [...this.events] };
  }
  protected toBundle(d: Db, trip: Trip): Bundle { return { ...super.toBundle(d, trip), share: { role: 'owner', others: 2, rev: this.rev, orders: true } }; }
  /** 換到第 i 幕:資料回到那個時間點該有的樣子 */
  play(i: number) {
    const s = SCENES[i], from = localToDate(`${addDays(this.start, s.day)}T${s.at}`).getTime(), t0 = Date.now(), [a, z] = pals(); setClock(() => new Date(from + Date.now() - t0));
    clearTimeout(this.timer); this.db = build(this.start, i, this.me); this.events = []; this.rev++;
    this.say(false, z, JOINED); this.say(false, a, JOINED); this.say(false, a, act.add('東京晴空塔')); if (i > 0) this.say(false, a, act.add('上野公園'));
    setExtraPass([{ id: 'demo-pass', trip_id: DEMO, booking_id: 'demo-flight', title: '登機證：示範航班 ZZ101 桃園→成田', note: '23A', file: PASS_PIC, ratio: PASS_RATIO, at: '2026-01-01T00:00:00.000Z' } satisfies Pass]);
    if (s.pal) this.timer = setTimeout(() => this.pal(s.pal!), s.pal === 'add' ? 2600 : 3200);
  }
  /** 旅伴在另一支手機上動手 */
  private pal(what: 'add' | 'here') {
    const d = this.db!, a = pals()[0];
    if (what === 'add' && !d.items.some((x) => x.id === PARK)) { d.items.push({ id: PARK, trip_id: DEMO, day_no: 3, sort_order: 90, title: '上野公園', kind: 'place', area: null, start_time: '11:40', duration_min: 60, lat: pos.park[0], lng: pos.park[1], note: null, done: false, data: null }); this.say(false, a, act.add('上野公園')); }
    if (what === 'here') { const m = d.items.find((x) => x.id === MEET), p = m?.data?.people?.find((x) => x.name === a); if (!p || p.here) return; p.here = true; this.say(false, a, '到集合地點了'); }
    this.bump();
  }
  stop() { clearTimeout(this.timer); setClock(null); setExtraPass([]); this.ears.clear(); }
  async wipe() { throw new Error('示範旅途裡不能清除資料'); }
  // 這些做了也留不住,先講清楚
  private lose = async (): Promise<never> => { throw new Error('示範旅途裡的變更不會保留，請先按上方的 ✕ 結束示範'); };
  createTrip = this.lose; saveProfile = this.lose; setFavorite = this.lose; saveTemplate = this.lose; deleteTemplate = this.lose;
}
