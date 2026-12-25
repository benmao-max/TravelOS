import type { BookingStatus, BookingType, ItemData, ItemKind, Mode3, Pace } from '@core/types.ts';
import Walk from 'lucide-react-native/icons/footprints';
import Bus from 'lucide-react-native/icons/bus';
import Bike from 'lucide-react-native/icons/bike';
import Ship from 'lucide-react-native/icons/ship';
import type { IconT } from './ui';
import Plane from 'lucide-react-native/icons/plane';
import Bed from 'lucide-react-native/icons/bed-double';
import Train from 'lucide-react-native/icons/train-front';
import Food from 'lucide-react-native/icons/utensils';
import Ticket from 'lucide-react-native/icons/ticket';
import Car from 'lucide-react-native/icons/car';
import Pin from 'lucide-react-native/icons/map-pin';
import Flag from 'lucide-react-native/icons/flag';
import Users from 'lucide-react-native/icons/users';
import Split from 'lucide-react-native/icons/split';
import Note from 'lucide-react-native/icons/sticky-note';
import Coffee from 'lucide-react-native/icons/coffee';
import Bag from 'lucide-react-native/icons/luggage';

export const BOOKING: Record<BookingType, { name: string; icon: IconT; start: string; end: string | null; place: string; holder: string }> = {
  flight: { name: '機票', icon: Plane, start: '起飛', end: '抵達', place: '航廈或機場', holder: '例：長榮 BR198 桃園→成田' },
  hotel: { name: '住宿', icon: Bed, start: '入住', end: '退房', place: '地址或區域', holder: '例：上野車站飯店' },
  train: { name: '車票', icon: Train, start: '發車', end: '到達', place: '車站', holder: '例：新幹線 東京→京都' },
  restaurant: { name: '餐廳', icon: Food, start: '訂位時間', end: null, place: '地址或區域', holder: '例：淺草壽司店' },
  ticket: { name: '票券', icon: Ticket, start: '入場', end: '結束', place: '地點', holder: '例：晴空塔展望台' },
  car: { name: '租車', icon: Car, start: '取車', end: '還車', place: '取車地點', holder: '例：那霸機場租車' },
  other: { name: '其他', icon: Bag, start: '開始', end: '結束', place: '地點', holder: '例：和服體驗' },
};
export const TYPES = Object.keys(BOOKING) as BookingType[];
export const STATUS: Record<BookingStatus, { name: string; tone: 'ok' | 'warn' | 'soft' | 'accent' }> = {
  confirmed: { name: '已確認', tone: 'ok' }, paid: { name: '已付款', tone: 'ok' }, pending_payment: { name: '待付款', tone: 'warn' }, cancelling: { name: '取消中', tone: 'accent' }, cancelled: { name: '已取消', tone: 'soft' },
};
/** 積木的顏色、圖示與說明。順序就是積木盒裡的排列順序 */
export const KIND: Record<ItemKind, { name: string; icon: IconT; color: string; hint: string }> = {
  start: { name: '出發', icon: Flag, color: '#A9D0B4', hint: '從哪裡、幾點開始' },
  transport: { name: '交通', icon: Train, color: '#A3C5DD', hint: '選工具、查路線、估時間' },
  place: { name: '景點', icon: Pin, color: '#8FCBC3', hint: '標點、攻略、待辦' },
  meal: { name: '用餐', icon: Food, color: '#E6BC8A', hint: '餐廳與想吃的' },
  meet: { name: '集合', icon: Users, color: '#E5AFBB', hint: '時間、地點、點名' },
  split: { name: '分頭行動', icon: Split, color: '#C1B6DF', hint: '各組自己的行程' },
  stay: { name: '住宿', icon: Bed, color: '#B7C4E8', hint: '每晚住哪裡' },
  free: { name: '自由活動', icon: Coffee, color: '#C2CBC2', hint: '留白與休息' },
  memo: { name: '備忘', icon: Note, color: '#E5D9AC', hint: '不佔時間的提醒' },
};
export const MODE_ICON: Record<Mode3, IconT> = { walk: Walk, metro: Train, train: Train, bus: Bus, taxi: Car, drive: Car, bike: Bike, ferry: Ship, plane: Plane };
/** 積木的圖示:交通依乘坐工具換圖 */
export const iconOf = (i: { kind: ItemKind; data?: ItemData | null }): IconT => (i.kind === 'transport' && i.data?.mode ? MODE_ICON[i.data.mode] : KIND[i.kind].icon);
export const KINDS = Object.keys(KIND) as ItemKind[];
/** 積木上的文字一律用深色,每種底色對比都在 7 以上 */
export const BLOCK_INK = '#141715';
export const BOOKING_COLOR = '#FFFFFF';
export const PACE: Record<Pace, string> = { relaxed: '輕鬆', normal: '適中', packed: '緊湊' };
export const CATS = ['餐飲', '交通', '住宿', '門票', '購物', '其他'];
export const CAT_OF: Record<BookingType, string> = { flight: '交通', train: '交通', car: '交通', hotel: '住宿', restaurant: '餐飲', ticket: '門票', other: '其他' };
