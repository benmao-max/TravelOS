// 從訂單名稱認出機場
import AIR from '../data/airports.json';

// 資料裡沒有收錄、但台灣旅客常飛的機場,以及改成台灣慣用的名稱
const MORE = 'CTS,新千歲,4278,14169;OKA,那霸,2620,12765;TSA,台北松山,2507,12155;KMQ,小松,3639,13641;OKJ,岡山,3476,13386;TAK,高松,3421,13402;HIJ,廣島,3444,13292;KOJ,鹿兒島,3180,13072;OIT,大分,3348,13174;KMJ,熊本,3284,13086;NGS,長崎,3292,12991;KIJ,新潟,3796,13911;HKD,函館,4177,14082;AOJ,青森,4073,14069;UKB,神戶,3463,13522;ISG,新石垣,2440,12425;TAE,大邱,3589,12866;CJJ,清州,3672,12750;PQC,富國島,1017,10399;PKX,北京大興,3951,11641;USM,蘇美,955,10006;KBV,甲米,810,9899;MZG,馬公,2357,11963;KNH,金門,2443,11836;HUN,花蓮,2402,12162;TTT,台東,2275,12110;TNN,台南,2295,12021';
const NAMES: Record<string, string> = { TPE: '台灣桃園', PUS: '釜山金海', HKT: '普吉', HAN: '河內內排', SGN: '胡志明新山一', SYD: '雪梨', NGO: '名古屋中部', BKK: '曼谷素萬那普', DMK: '曼谷廊曼', HND: '東京羽田', NRT: '成田', KIX: '關西', JFK: '紐約甘迺迪', DPS: '峇里島', MNL: '馬尼拉', CEB: '宿霧', BNE: '布里斯本', ICN: '仁川', GMP: '金浦' };
/** 口語講的城市 → 機場。一個城市有好幾座機場時不能猜,猜錯會把人導去別的機場 */
const ALIAS: Record<string, string> = { 札幌: 'CTS', 千歲: 'CTS', 北海道: 'CTS', 沖繩: 'OKA', 名古屋: 'NGO', 釜山: 'PUS', 普吉島: 'HKT', 河內: 'HAN', 胡志明: 'SGN', 胡志明市: 'SGN', 石垣島: 'ISG', 石垣: 'ISG', 澎湖: 'MZG', 羽田: 'HND', 桃園: 'TPE', 松山機場: 'TSA', 濟州島: 'CJU', 蘇美島: 'USM', 長灘島: '' };
const MANY = new Set(['台北', '東京', '大阪', '首爾', '曼谷', '上海', '北京', '紐約', '倫敦', '巴黎', '米蘭', '羅馬', '芝加哥', '華盛頓', '伊斯坦堡', '莫斯科']);
const AIRPORTS = `${AIR as string};${MORE}`.split(';').map((s) => { const [iata, name, la, ln] = s.split(','); return { iata, name: NAMES[iata] ?? name, lat: Number(la) / 100, lng: Number(ln) / 100 }; });
export const airport = (q: string | null | undefined) => { const s = (q ?? '').replace(/臺/g, '台').trim(), code = ALIAS[s]; if (!s || MANY.has(s)) return null; return AIRPORTS.find((a) => a.iata === (code ?? s.toUpperCase())) ?? AIRPORTS.find((a) => a.name && (a.name === s || a.name.endsWith(s) || s.includes(a.name))) ?? null; };
/** 「桃園→成田」這種名稱裡的兩個地名 */
export function endsIn(title: string): [string | null, string | null] {
  const m = title.normalize('NFKC').replace(/\b[A-Z0-9]{2}\s?\d{1,4}\b/g, ' ').match(/([\p{L}]{2,8})\s*(?:→|->|—|–|-|到|飛)\s*([\p{L}]{2,8})/u); return m ? [m[1], m[2]] : [null, null];
}
export function airportsIn(title: string): [ReturnType<typeof airport>, ReturnType<typeof airport>] { const [a, z] = endsIn(title); return [airport(a), airport(z)]; }
