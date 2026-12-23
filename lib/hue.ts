// 地球的顏色。t = 0 是白灰(背景),t = 1 是全彩(「探索」);中間依序是海先變藍、陸地再一種一種長出顏色。
const SETS: [string, string][] = [
  ['#5FAE6A', 'VN VE VU FM MH MP VI GU AS PR IO SH PN AI KY VG TC MS UG TT TO TG TL TH SR LK SB SG SL SC ST WS VC LC KN PH PG PA PW NI NU CK AW CW NR MU MV MY LR LA KI JM ID HN HT GY GW GN GT GD GA WF MF BL PF NC FJ GQ SV EC DO DM CU CI CR CD CG KM CO CM KH MM BI BN BR BJ BZ BB BD BS AG RW GH SX TW HK MO'], // 熱帶雨林
  ['#B9C76B', 'ZW ZM UY TZ SZ SS SN ZA NG MZ MX MG MW LS KE IN GM ET CV CF BF BW BO PY AO AR UA MN KZ KG TJ TR SY CY CYN PE BM'], // 草原
  ['#E8CE8F', 'YE AE TM UZ TN SD SO SOL SA QA PK OM NE NA MA EH MR ML LY KW JO IL PS IQ IR ER EG DJ TD BH AU DZ AF LB AZ HM'], // 沙漠
  ['#6FA58B', 'CA RU NO SE FI IS EE LV LT BY AX FO FK GS TF PM'], // 寒帶針葉林
  ['#F4F9FC', 'GL AQ KAS'], // 冰原
];
const TEMPERATE = '#8FC172'; // 其他:溫帶
export const LANDS = [TEMPERATE, ...SETS.map(([c]) => c)];
const of = new Map(SETS.flatMap(([, s], i) => s.split(' ').map((a) => [a, i + 1] as const)));
/** 這個國家用哪一種顏色(LANDS 的第幾個) */
export const landOf = (a: string) => of.get(a) ?? 0;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => { if (t <= 0) return a; if (t >= 1) return b; const p = rgb(a), q = rgb(b); return `#${p.map((x, i) => Math.round(x + (q[i] - x) * t).toString(16).padStart(2, '0')).join('')}`; };
/** 整段動畫裡,從 a 到 b 這一小段走了多少(頭尾放慢) */
export const part = (t: number, a: number, b: number) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
