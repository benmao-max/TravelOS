import { lang } from './i18n.ts';
// 目的地 → 國家與當地語言,以及離線也能用的常用句
import type { Trip } from '@core/types.ts';
import { CITIES } from '../data/places.ts';
import { centerOf } from './geo.ts';
import { countries, countryAt, findSpots, nameOf, nearestTown, type LL } from './globe.ts';

const L: Record<string, [string, string]> = { JP: ['日文', 'ja'], KR: ['韓文', 'ko'], TH: ['泰文', 'th'], VN: ['越南文', 'vi'], CN: ['簡體中文', 'zh-CN'], HK: ['粵語', 'zh-HK'], MO: ['粵語', 'zh-HK'], TW: ['中文', 'zh-TW'], MY: ['馬來文', 'ms'], ID: ['印尼文', 'id'], KH: ['高棉文', 'km'], LA: ['寮文', 'lo'], MM: ['緬甸文', 'my'], IN: ['印地文', 'hi'], NP: ['尼泊爾文', 'ne'], FR: ['法文', 'fr'], MC: ['法文', 'fr'], PF: ['法文', 'fr'], DE: ['德文', 'de'], AT: ['德文', 'de'], CH: ['德文', 'de'], IT: ['義大利文', 'it'], ES: ['西班牙文', 'es'], MX: ['西班牙文', 'es'], AR: ['西班牙文', 'es'], CL: ['西班牙文', 'es'], PE: ['西班牙文', 'es'], BO: ['西班牙文', 'es'], CO: ['西班牙文', 'es'], EC: ['西班牙文', 'es'], CU: ['西班牙文', 'es'], PT: ['葡萄牙文', 'pt'], BR: ['葡萄牙文', 'pt'], NL: ['荷蘭文', 'nl'], BE: ['荷蘭文', 'nl'], GR: ['希臘文', 'el'], TR: ['土耳其文', 'tr'], RU: ['俄文', 'ru'], EG: ['阿拉伯文', 'ar'], AE: ['阿拉伯文', 'ar'], SA: ['阿拉伯文', 'ar'], MA: ['阿拉伯文', 'ar'], JO: ['阿拉伯文', 'ar'], QA: ['阿拉伯文', 'ar'], CZ: ['捷克文', 'cs'], HU: ['匈牙利文', 'hu'], PL: ['波蘭文', 'pl'], SE: ['瑞典文', 'sv'], NO: ['挪威文', 'nb'], DK: ['丹麥文', 'da'], FI: ['芬蘭文', 'fi'], IS: ['冰島文', 'is'], HR: ['克羅埃西亞文', 'hr'], IL: ['希伯來文', 'he'] };
export type Tongue = { name: string; code: string };
/** 旅程或單純的地名。旅程有在地球上標過的位置,就不用名字猜 */
export type Where = string | Pick<Trip, 'destination' | 'lat' | 'lng' | 'country'>;
const same = (s: string) => s.replace(/臺/g, '台').trim();
/** 目的地大約在哪裡 */
export function whereIs(w: Where): LL | null {
  if (typeof w !== 'string') { if (typeof w.lat === 'number' && typeof w.lng === 'number') return { lat: w.lat, lng: w.lng }; w = w.destination; }
  const d = same(w); return countries().some((c) => c.name === d) ? findSpots(d, 1)[0] ?? null : centerOf(d) ?? findSpots(d, 1)[0] ?? null;
}
/** 目的地在哪個國家(ISO 代碼) */
export function countryOf(w: Where): string | null {
  if (typeof w !== 'string') { if (w.country) return w.country; const p = typeof w.lat === 'number' && typeof w.lng === 'number' ? countryAt(w.lat, w.lng) : null; if (p) return p.a; w = w.destination; }
  const d = same(w), whole = countries().find((c) => c.name === d); if (whole) return whole.a; // 「羅馬尼亞」不是「羅馬」
  const c = CITIES.find((x) => d.includes(x.name)), p = c ?? centerOf(d); if (p) { const n = countryAt(p.lat, p.lng) ?? null; if (n) return n.a; const t = nearestTown(p, null, 60); if (t) return t.t.a; }
  return findSpots(d, 1)[0]?.a ?? null;
}
export const countryName = (w: Where) => { const a = countryOf(w); return a ? nameOf(a) : typeof w === 'string' ? w : w.destination; };
export function tongueOf(w: Where): Tongue { const [name, code] = L[countryOf(w) ?? ''] ?? ['英文', 'en']; return { name, code }; }
/** 當地語言就是使用者的介面語言:不需要翻譯卡 */
/** 使用者的國家:照介面語言推測,英文猜不出來 */
export const homeOf = () => ({ zh: 'TW', ja: 'JP', ko: 'KR', en: null } as const)[lang()];
export const isChinese = (t: Tongue) => (lang() === 'zh' ? t.code.startsWith('zh') : t.code === lang());

export type Phrase = { zh: string; local: string; read?: string };
const ZH = ['有推薦的餐點嗎？', '請給我這個', '我不吃牛肉', '我對花生過敏', '請不要太辣', '可以刷卡嗎？', '請幫我結帳'];
const P: Record<string, [string, string?][]> = {
  'zh-TW': [['有推薦的餐點嗎？', 'yǒu tuījiàn de cāndiǎn ma'], ['請給我這個', 'qǐng gěi wǒ zhège'], ['我不吃牛肉', 'wǒ bù chī niúròu'], ['我對花生過敏', 'wǒ duì huāshēng guòmǐn'], ['請不要太辣', 'qǐng bùyào tài là'], ['可以刷卡嗎？', 'kěyǐ shuākǎ ma'], ['請幫我結帳', 'qǐng bāng wǒ jiézhàng']],
  'zh-CN': [['有什么推荐的菜吗？', 'yǒu shénme tuījiàn de cài ma'], ['请给我这个', 'qǐng gěi wǒ zhège'], ['我不吃牛肉', 'wǒ bù chī niúròu'], ['我对花生过敏', 'wǒ duì huāshēng guòmǐn'], ['请不要太辣', 'qǐng búyào tài là'], ['可以刷卡吗？', 'kěyǐ shuākǎ ma'], ['请帮我结账', 'qǐng bāng wǒ jiézhàng']],
  'zh-HK': [['有咩推介？', 'yau me tui gaai'], ['唔該要呢個', 'm goi yiu ni go'], ['我唔食牛肉', 'ngo m sik ngau yuk'], ['我對花生敏感', 'ngo deui fa sang man gam'], ['唔該唔好太辣', 'm goi m hou taai laat'], ['可唔可以碌卡？', 'ho m ho yi luk kaat'], ['唔該埋單', 'm goi maai daan']],
  ja: [['おすすめの料理はありますか？', 'osusume no ryōri wa arimasu ka'], ['これをください', 'kore o kudasai'], ['牛肉は食べられません', 'gyūniku wa taberaremasen'], ['ピーナッツアレルギーがあります', 'pīnattsu arerugī ga arimasu'], ['辛さ控えめでお願いします', 'karasa hikaeme de onegai shimasu'], ['カードは使えますか？', 'kādo wa tsukaemasu ka'], ['お会計をお願いします', 'okaikei o onegai shimasu']],
  ko: [['추천 메뉴가 있나요?', 'chucheon menyuga innayo'], ['이거 주세요', 'igeo juseyo'], ['소고기를 안 먹어요', 'sogogireul an meogeoyo'], ['땅콩 알레르기가 있어요', 'ttangkong allereugiga isseoyo'], ['안 맵게 해 주세요', 'an maepge hae juseyo'], ['카드 되나요?', 'kadeu doenayo'], ['계산해 주세요', 'gyesanhae juseyo']],
  th: [['มีเมนูแนะนำไหม', 'mii menu nae-nam mai'], ['ขออันนี้', 'kho an nii'], ['ฉันไม่กินเนื้อวัว', 'chan mai kin nuea wua'], ['ฉันแพ้ถั่วลิสง', 'chan phae thua lisong'], ['ขอไม่เผ็ด', 'kho mai phet'], ['จ่ายด้วยบัตรได้ไหม', 'jai duai bat dai mai'], ['เช็คบิลด้วย', 'chek bin duai']],
  vi: [['Quán có món nào đặc biệt không?'], ['Cho tôi món này'], ['Tôi không ăn thịt bò'], ['Tôi bị dị ứng đậu phộng'], ['Làm ơn đừng làm cay quá'], ['Có trả bằng thẻ được không?'], ['Tính tiền giúp tôi']],
  fr: [['Que me conseillez-vous ?'], ["Je voudrais ceci, s'il vous plaît"], ['Je ne mange pas de bœuf'], ['Je suis allergique aux cacahuètes'], ["Pas trop épicé, s'il vous plaît"], ['Je peux payer par carte ?'], ["L'addition, s'il vous plaît"]],
  de: [['Was können Sie empfehlen?'], ['Ich hätte gern das hier, bitte'], ['Ich esse kein Rindfleisch'], ['Ich bin allergisch gegen Erdnüsse'], ['Bitte nicht zu scharf'], ['Kann ich mit Karte zahlen?'], ['Die Rechnung, bitte']],
  es: [['¿Qué me recomienda?'], ['Quisiera esto, por favor'], ['No como carne de res'], ['Soy alérgico a los cacahuetes (maní)'], ['No muy picante, por favor'], ['¿Puedo pagar con tarjeta?'], ['La cuenta, por favor']],
  it: [['Cosa mi consiglia?'], ['Vorrei questo, per favore'], ['Non mangio carne di manzo'], ['Sono allergico alle arachidi'], ['Non troppo piccante, per favore'], ['Posso pagare con la carta?'], ['Il conto, per favore']],
  en: [['What do you recommend?'], ['I would like this one, please'], ["I don't eat beef"], ['I am allergic to peanuts'], ['Not too spicy, please'], ['Can I pay by card?'], ['The bill, please']],
};
/** 常用句實際是哪種語言:沒有收錄的語言用英文,畫面與發音都要照英文標 */
export const spoken = (t: Tongue): Tongue => (P[t.code] ? t : { name: '英文', code: 'en' });
export const phrases = (t: Tongue): Phrase[] => (P[t.code] ?? P.en).map(([local, read], i) => ({ zh: ZH[i], local, read }));
const HERE: Record<string, string> = { ja: 'ここまでお願いします', ko: '여기로 가 주세요', th: 'ช่วยพาไปที่นี่', vi: 'Cho tôi đến địa chỉ này', 'zh-CN': '请送我到这里', 'zh-HK': '唔該去呢度', 'zh-TW': '請送我到這裡', fr: "Emmenez-moi à cette adresse, s'il vous plaît", de: 'Bitte bringen Sie mich zu dieser Adresse', es: 'Lléveme a esta dirección, por favor', it: 'Mi porti a questo indirizzo, per favore' };
/** 給司機看的一句話;沒收錄的語言用英文 */
export const takeMe = (t: Tongue): { text: string; code: string } => (HERE[t.code] ? { text: HERE[t.code], code: t.code } : { text: 'Please take me to this address', code: 'en' });
