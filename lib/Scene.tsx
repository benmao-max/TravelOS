import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { findCity, type Scene as Kind } from '../data/places.ts';
import { marks } from './landmarks.ts';
import { Sight } from './Sight';

// 目的地插圖:原創的幾何風景,照目的地換景,有地標的城市放上地標。照片載入前、載不到、沒網路時都看這張。
export function sceneOf(dest: string): Kind {
  const c = findCity(dest); if (c) return c.scene;
  if (/沖繩|海|島|澎湖|墾丁|峇里|普吉|長灘|關島|馬爾地夫/.test(dest)) return 'beach';
  if (/北海道|瑞士|富士|山|冰島|長野|花蓮/.test(dest)) return 'mountain';
  if (/奈良|金澤|吳哥|清邁|西安/.test(dest)) return 'temple';
  return 'city';
}
const SKY: Record<Kind, [string, string, string]> = { city: ['#3F78B5', '#A9CFEA', '#F1EBDF'], temple: ['#5B86B4', '#C3D9E6', '#F6E6D2'], beach: ['#3B8CC4', '#A5DAEC', '#EEF4EC'], mountain: ['#4A7FB8', '#B4D4EA', '#EDF1EE'] };
/** 固定的亂數:同一個地方每次畫出來都一樣 */
const seed = (s: string) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; }; };
/** 一排樓:寬窄高低不一,中間讓出一塊給地標 */
function towers(rnd: () => number, base: number, low: number, high: number, wide: number, gap?: [number, number]) {
  let d = `M0 200V${base}`, x = 0; const win: string[] = [];
  while (x < 400) { const w = Math.round(wide * (0.6 + rnd() * 0.9)), inGap = gap && x + w > gap[0] && x < gap[1], y = Math.round(base - (inGap ? low * 0.4 : low + rnd() ** 1.7 * (high - low))); d += `V${y}h${w}`; if (rnd() > 0.7 && !inGap) d += `v-5h-2v5`; for (let k = y + 6; k < 190; k += 8) for (let q = x + 3; q < x + w - 3; q += 5) if (rnd() > 0.55) win.push(`M${q} ${k}h2v3h-2z`); x += w; }
  return { d: `${d}V200Z`, win: win.join('') };
}
let n = 0;
export function Scene({ dest, height = 150, at = 300 }: { dest: string; height?: number; /** 地標放在哪裡(0 到 400),右下要放字時往左移 */ at?: number }) {
  const k = sceneOf(dest), [a, b, z] = SKY[k], id = useMemo(() => `sc${n++}`, []), m = useMemo(() => marks().find((x) => dest.startsWith(x.name)) ?? null, [dest]), fuji = /東京|橫濱|富士|箱根/.test(dest);
  const art = useMemo(() => { const r = seed(dest); return { hill: r() * 60, far: towers(r, 158, 12, 46, 13), mid: towers(r, 172, 14, 52, 17, m ? [at - 30, at + 30] : undefined), near: towers(r, 192, 10, 40, 24, m ? [at - 38, at + 38] : undefined) }; }, [dest, m, at]), city = k === 'city' || (k === 'mountain' && !!m);
  return (
    <View aria-hidden style={{ height, overflow: 'hidden', backgroundColor: b }}>
      <Svg width="100%" height="100%" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="0.55" stopColor={b} /><Stop offset="0.8" stopColor={z} /></LinearGradient>
          <LinearGradient id={`${id}m`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#4B6A93" /><Stop offset="1" stopColor="#B7CADB" /></LinearGradient>
          <LinearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={z} stopOpacity={0} /><Stop offset="1" stopColor={z} stopOpacity={0.85} /></LinearGradient>
          <LinearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#7CC3DB" /><Stop offset="1" stopColor="#2F86B0" /></LinearGradient>
        </Defs>
        <Rect width="400" height="200" fill={`url(#${id}s)`} />
        <G fill="#fff"><Ellipse cx={70 + art.hill} cy={42} rx={46} ry={5} opacity={0.5} /><Ellipse cx={104 + art.hill} cy={36} rx={26} ry={5} opacity={0.6} /><Ellipse cx={318 - art.hill / 2} cy={58} rx={40} ry={4} opacity={0.45} /></G>
        {fuji ? <><Path d="M40 160C100 132 142 88 172 50Q178 43 184 45L192 43 200 46 210 43Q218 44 224 52C256 92 300 134 362 160Z" fill={`url(#${id}m)`} /><Path d="M172 50Q178 43 184 45L192 43 200 46 210 43Q218 44 224 52C232 62 240 72 249 82L240 79 234 90 226 78 218 94 209 80 200 97 191 80 183 92 175 78 166 88 160 77 147 82C156 72 164 60 172 50Z" fill="#fff" opacity={0.95} /></>
          : k === 'mountain' ? <><Path d="M0 160L60 96 92 124 150 58 208 120 250 84 320 140 400 112V200H0Z" fill={`url(#${id}m)`} /><Path d="M150 58L172 82 160 80 152 92 142 80 130 81ZM60 96L73 108 63 107 57 114 47 110Z" fill="#fff" opacity={0.95} /></>
          : <Path d={`M0 156Q${70 + art.hill} 118 150 142T300 136T400 146V200H0Z`} fill="#8FA9C4" opacity={0.7} />}
        <Rect y={96} width="400" height="68" fill={`url(#${id}h)`} />
        {city && <><Path d={art.far.d} fill="#8FA5BC" /><Path d={art.mid.d} fill="#6E879F" /><Path d={art.mid.win} fill="#DCE8F0" opacity={0.5} />{m && <G transform={`translate(${at} 178) scale(2.05)`}><Sight m={m} color /></G>}<Path d={art.near.d} fill="#4C6478" /><Path d={art.near.win} fill="#F4E3BE" opacity={0.75} /></>}
        {k === 'beach' && <><Rect y={132} width="400" height="70" fill={`url(#${id}w)`} /><Path d="M22 132Q60 104 104 126L122 132Z" fill="#6F9A7C" /><Path d="M0 176Q110 150 230 168T400 160V200H0Z" fill="#F1E0B8" /><Path d="M0 171Q110 145 230 163T400 155" fill="none" stroke="#fff" strokeWidth={3} opacity={0.8} /><Path d="M196 148L216 118V148ZM220 148V122L236 148ZM190 150H242L236 157H198Z" fill="#fff" /><Path d="M330 186Q322 146 336 116L342 118Q332 148 339 186Z" fill="#7A5B41" /><Path d="M338 118Q312 100 292 122 316 114 338 118ZM338 118Q322 88 296 96 322 100 338 118ZM338 118Q342 88 370 92 346 100 338 118ZM338 118Q366 104 384 130 360 116 338 118Z" fill="#3E7D55" /></>}
        {k === 'temple' && <><Path d="M0 164Q80 138 180 156T400 148V200H0Z" fill="#7FA083" /><Path d="M0 178Q100 160 210 172T400 166V200H0Z" fill="#587F63" />{m ? <G transform={`translate(${at - 10} 180) scale(2.1)`}><Sight m={m} color /></G> : <Path d="M262 182V166H334V182ZM254 164Q276 160 280 148H316Q320 160 342 164ZM270 148V136H326V148ZM264 136Q282 133 286 122H310Q314 133 332 136ZM282 122V112H314V122ZM276 112Q290 109 296 98L298 84 300 98Q306 109 320 112Z" fill="#8C4A3C" />}
          <G>{[30, 62, 104, 150, 196, 366].map((x, i) => <G key={x}><Path d={`M${x - 1.5} ${182 - (i % 2) * 6}h3v14h-3z`} fill="#6B5140" /><Ellipse cx={x} cy={176 - (i % 2) * 6} rx={15 + (i % 3) * 3} ry={11 + (i % 2) * 2} fill={i % 2 ? '#F0B9C2' : '#E9A3B1'} /></G>)}</G></>}
        {k === 'mountain' && !city && <><Path d="M0 178Q110 150 220 170T400 158V200H0Z" fill="#6E977A" /><G fill="#3F6B4F">{[24, 48, 70, 300, 326, 350, 378].map((x, i) => <Path key={x} d={`M${x - 11} ${190 - (i % 2) * 5}l11-32 11 32z`} />)}</G></>}
      </Svg>
    </View>
  );
}
