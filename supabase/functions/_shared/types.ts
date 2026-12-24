// App 與 Edge Function 共用的資料型別。
import type { Memo } from './memory.ts';
export type Mode = 'ai' | 'self';
export type Pace = 'relaxed' | 'normal' | 'packed';
export type BookingType = 'flight' | 'hotel' | 'train' | 'restaurant' | 'ticket' | 'car' | 'other';
export type BookingStatus = 'pending_payment' | 'paid' | 'confirmed' | 'cancelling' | 'cancelled';
// 每一塊「積木」就是一個行程項目;清單檢視與積木檢視看的是同一份資料。
export type ItemKind = 'start' | 'place' | 'meal' | 'transport' | 'meet' | 'split' | 'free' | 'stay' | 'memo';
export type Mode3 = 'walk' | 'metro' | 'train' | 'bus' | 'taxi' | 'drive' | 'bike' | 'ferry' | 'plane';
export type Group = { name: string; steps: { time: string | null; title: string }[] };
/** 各種積木專屬的內容 */
export type ItemData = {
  address?: string;                               // 出發、景點、集合:地址或標點說明
  want?: string;                                  // 原本計畫的時間:可以被往後推,情況好轉時會自動回來
  auto?: boolean;                                 // 交通積木的名稱由系統依下一站產生
  fixed?: boolean;                                // 使用者指定的時間,自動接續時不移動
  mode?: Mode3; line?: string;                    // 交通:工具與路線
  guide?: string; links?: string[]; todo?: { t: string; done: boolean }[]; // 景點:攻略
  people?: { name: string; here: boolean }[];     // 集合:到齊點名
  groups?: Group[];                               // 分頭行動
  leg?: string; trek?: boolean; sig?: string;     // 系統排的路程(離家、換城市、回家):哪一段、是不是搭車搭飛機那一塊、照什麼資料排的
  book?: boolean;                                 // 最好先訂位或買票
  fly?: number; land?: number;                    // 路程實際要幾分鐘;抵達時當地是當天 0 點起算的第幾分鐘(跨時區,不能用開始時間加長度算。負的是前一天)
  home?: boolean;                                 // 從家裡出發
};
/** 航班即時動態。時間都是當地時間 */
export type FlightLive = {
  state: 'scheduled' | 'delayed' | 'boarding' | 'departed' | 'arrived' | 'cancelled' | 'diverted' | 'unknown';
  dep_est: string | null; arr_est: string | null;
  terminal: string | null; gate: string | null; arr_terminal: string | null; belt: string | null;
  updated_at: string; source: 'api' | 'manual' | 'demo';
  checkin?: string | null;                         // 報到櫃檯
  from?: Airport | null; to?: Airport | null;
  craft?: { reg: string | null; model: string | null; photo: { url: string; page: string | null; by: string | null; license: string | null } | null } | null;
  pos?: { lat: number; lng: number; alt: number | null; kmh: number | null; at: string } | null; // 飛行中的即時位置
};
export type Airport = { iata: string | null; name: string; lat: number | null; lng: number | null };
/** 航空公司多在起飛前 30–40 分鐘開始登機;實際以登機證為準 */
export const BOARD_MIN = 40;

/** 一個城市。只存到城市,不存住址 */
export type Base = { name: string; lat: number | null; lng: number | null; country: string | null };
/** 旅途中的一站,住幾晚 */
export type TripStop = Base & { nights: number };
export const MAX_STOPS = 8;
export type Trip = {
  id: string; title: string; destination: string;
  depart_date: string | null; return_date: string | null; // YYYY-MM-DD
  travelers: number; budget: number | null;               // 全團總預算 (TWD)
  mode: Mode; needs: string[]; styles: string[]; pace: Pace; created_at: string;
  lat?: number | null; lng?: number | null; country?: string | null; // 在地球上標的位置與國家代碼;同名的城市靠它分辨
  origin?: Base | null;                                    // 從哪裡出發、最後回到哪裡(住的城市)。舊的旅程沒有
  stops?: TripStop[] | null;                               // 兩站以上才有;第一站和 destination 一樣,最後一站住到回程
  memo?: Memo | null;                                      // AI 排行程的記憶
  user_id?: string; share_orders?: boolean;                // 雲端才有:旅程主人、要不要把訂單與花費分享給旅伴
};
export type DayNote = { trip_id: string; day_no: number; note: string | null };
export type Item = {
  id: string; trip_id: string; day_no: number; sort_order: number;
  title: string; kind: ItemKind; area: string | null;
  start_time: string | null; duration_min: number | null; // HH:MM
  lat: number | null; lng: number | null; note: string | null; done: boolean;
  data?: ItemData | null;
};
// start_local / end_local 是「當地牆上時鐘時間」(YYYY-MM-DDTHH:MM),不帶時區。
// 機票寫東京 14:30 就是 14:30,人飛到東京後顯示也不會跑掉。
export type Booking = {
  id: string; trip_id: string; type: BookingType; title: string; status: BookingStatus;
  start_local: string | null; end_local: string | null; location: string | null;
  confirmation_code: string | null; price: number | null; cancel_policy: string | null;
  flight_no?: string | null; live?: FlightLive | null;
  board_min?: number | null;                       // 起飛前幾分鐘登機(照登機證填的);沒有就用 BOARD_MIN 估
};
/** 套用航班最新時間後的訂單;orig_start 是原訂時間,用來判斷是哪一段航程 */
export type LiveBooking = Booking & { orig_start?: string | null; off?: boolean }; // off:航空公司已取消這個航班
export type Expense = { id: string; trip_id: string; category: string; amount: number; note: string | null; spent_on: string };
export type Message = { id: string; trip_id: string; role: 'user' | 'assistant'; content: string; created_at: string };

/** 共編的身分:主人、可以編輯、只能看 */
export type Role = 'owner' | 'editor' | 'viewer';
export type Share = { role: Role; others: number; rev: number; orders: boolean }; // others:除了自己還有幾個人;orders:自己看不看得到訂單
export type Person = { id: string; name: string | null; role: Role; me: boolean; day: number | null; ago: number | null }; // ago:幾秒前還在看
export type TripEvent = { id: number; who: string | null; me: boolean; what: string; at: string };
export type Sync = { rev: number; people: Person[]; events: TripEvent[] };
export type Bundle = {
  trip: Trip; days: DayNote[]; items: Item[]; bookings: Booking[]; expenses: Expense[]; tasks: string[];
  share?: Share | null; // 沒有就是自己一個人的旅程
};
export const canEdit = (b: Pick<Bundle, 'share'>) => b.share?.role !== 'viewer';
/** 看得到、也能新增修改訂單與花費 */
export const canOrder = (b: Pick<Bundle, 'share'>) => canEdit(b) && b.share?.orders !== false;
export const isOwner = (b: Pick<Bundle, 'share'>) => !b.share || b.share.role === 'owner';

export type TripDraft = {
  destination: string | null; depart_date: string | null; return_date: string | null;
  travelers: number | null; budget: number | null; needs: string[]; styles: string[];
  origin?: string | null; stops?: { name: string; nights: number | null }[] | null; // 兩站以上才有 stops
};
export type PlanItem = {
  title: string; kind: ItemKind; area: string | null; start_time: string | null;
  duration_min: number | null; lat: number | null; lng: number | null; note: string | null; data?: ItemData | null;
};
export type PlanDay = { day_no: number; note: string | null; items: PlanItem[] };
/** remember:從對話整理出來、之後也要照做的;replaces:被這次取代的第幾則舊要求;change:這次明確要改的親手修改 */
export type Plan = { days: PlanDay[]; remember?: string[]; replaces?: number[]; change?: string[] };

export const NEEDS = ['長輩', '親子', '蜜月', '簽證代辦', '行動不便'];
export const STYLES = ['美食', '購物', '文化', '自然', '拍照', '夜生活', '親子樂園', '放鬆'];
export const MAX_DAYS = 30;

/** 航班有最新時間就用最新的:時間軸、提醒、AI、衝突檢查全部跟著更新 */
export const withLive = (x: Booking): LiveBooking => (x.type === 'flight' && x.live?.state === 'cancelled' ? { ...x, off: true } : x.type === 'flight' && x.live && (x.live.dep_est || x.live.arr_est)
  ? { ...x, orig_start: x.start_local, start_local: x.live.dep_est ?? x.start_local, end_local: x.live.arr_est ?? x.end_local } : x);
export const activeBookings = (b: Booking[]): LiveBooking[] => b.filter((x) => x.status !== 'cancelled' && x.status !== 'cancelling').map(withLive);
/** 已儲存的常用積木 */
export type Template = Pick<Item, 'id' | 'title' | 'kind' | 'area' | 'duration_min' | 'lat' | 'lng' | 'note' | 'data'>;
