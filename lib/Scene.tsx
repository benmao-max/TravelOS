import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { findCity, type Scene as Kind } from '../data/places.ts';

// 旅程封面插圖：原創的簡單幾何風景，依目的地類型換景。
export function sceneOf(dest: string): Kind {
  const c = findCity(dest); if (c) return c.scene;
  if (/沖繩|海|島|澎湖|墾丁|峇里|普吉|長灘|關島|馬爾地夫/.test(dest)) return 'beach';
  if (/北海道|瑞士|富士|山|冰島|長野|花蓮/.test(dest)) return 'mountain';
  if (/奈良|金澤|吳哥|清邁|西安/.test(dest)) return 'temple';
  return 'city';
}
const PAL: Record<Kind, [string, string, string, string, string, string]> = {
  // 天空上、天空下、太陽、遠景、中景、近景
  city: ['#D6DCD8', '#F8F9F8', '#F7D32E', '#BFC8C2', '#7D9085', '#171C19'],
  temple: ['#DAD9D2', '#F9F8F5', '#F7D32E', '#C6CBC2', '#8B9A8D', '#171C19'],
  beach: ['#D3DEE0', '#F8FAF9', '#F7D32E', '#B4C7C7', '#7FA19E', '#171C19'],
  mountain: ['#D4DBD9', '#F9FAF9', '#F7D32E', '#BBC5C0', '#76897F', '#171C19'],
};
let n = 0;
export function Scene({ dest, height = 150 }: { dest: string; height?: number }) {
  const k = sceneOf(dest), [a, b, sun, far, mid, near] = PAL[k], id = `sky${k}${n++ % 1000}`;
  return (
    <View aria-hidden style={{ height, overflow: 'hidden' }}>
      <Svg width="100%" height="100%" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice">
        <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></LinearGradient></Defs>
        <Rect width="400" height="160" fill={`url(#${id})`} />
        <Circle cx={k === 'beach' ? 280 : 300} cy="66" r="30" fill={sun} />
        <Path d="M36 44h46a9 9 0 0 0-3-17 15 15 0 0 0-28-3 11 11 0 0 0-15 20zM182 30h30a6 6 0 0 0-2-11 10 10 0 0 0-19-2 7 7 0 0 0-9 13z" fill="#fff" opacity="0.55" />
        {k === 'city' && <>
          {dest.includes('東京') && <><Path d="M0 112 L92 62 L108 62 L200 112 Z" fill={far} /><Path d="M82 67.500 L92 62 L108 62 L118 67.500 L108 73 L100 67 L91 73 Z" fill="#fff" opacity="0.85" /></>}
          <Path d="M0 160V104h26V90h30v22h18V84h22v30h30V96h26v18h20V88h24v24h34V98h24v16h28V80h26v28h30V94h32v66z" fill={mid} />
          {dest.includes('東京') ? <><Path d="M236 126l12-50 3-24 3 24 12 50h-6l-5-14h-8l-5 14z" fill={sun} /><Path d="M243 96h16v4h-16z" fill="#fff" /></> : <><Path d="M224 134l22-46 22 46" fill="none" stroke={near} strokeWidth="4" /><Circle cx="246" cy="88" r="31" fill="none" stroke="#fff" strokeWidth="3" /><Path d="M246 57v62M215 88h62M224 66l44 44M268 66l-44 44" stroke="#fff" strokeWidth="1.5" />{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Circle key={i} cx={246 + 31 * Math.cos((i * Math.PI) / 4)} cy={88 + 31 * Math.sin((i * Math.PI) / 4)} r="5" fill={i % 2 ? '#fff' : sun} />)}</>}
          <Path d="M0 160v-30h34v-10h26v18h40v-26h22v20h48v-12h26v16h52v-10h30v12h44v-24h28v18h50v28z" fill={near} />
          <G fill={b} opacity="0.8">{[14, 44, 70, 108, 150, 180, 300, 334, 366].map((x, i) => <Rect key={x} x={x} y={136 + (i % 3) * 5} width="5" height="6" />)}</G>
        </>}
        {k === 'temple' && <>
          <Path d="M0 118q60-46 130-22t120-12 150 30v46H0z" fill={far} /><Path d="M0 134q80-30 170-10t230-8v44H0z" fill={mid} />
          <Path d="M96 160v-18h72v18zM88 142q22-4 26-16h36q4 12 26 16zM104 126v-12h56v12zM98 114q18-3 22-14h24q4 11 22 14zM116 100V90h32v10zM110 90q14-3 20-14l2-14 2 14q6 11 20 14z" fill={near} />
          <Path d="M284 160v-46h7v46zM329 160v-46h7v46zM274 104q36 7 72 0l2 7q-38 7-76 0zM282 119h56v5h-56z" fill={sun} />
          <Path d="M0 160v-8q100-10 200-4t200 0v12z" fill={near} />
        </>}
        {k === 'beach' && <>
          <Path d="M0 108h400v52H0z" fill={far} /><Path d="M40 108q36-26 80-4l10 4z" fill={mid} /><Path d="M0 122q50-8 100 0t100 0 100 0 100 0v38H0z" fill={mid} />
          <Path d="M0 146q120-22 240-6t160-2v22H0z" fill={near} />
          <Path d="M338 150q-6-38 6-66l5 2q-10 28-4 64z" fill="#171C19" /><Path d="M346 86q-22-16-42 4 20-6 42-4zM346 86q-14-26-38-20 24 4 38 20zM346 86q4-26 30-24-22 6-30 24zM346 86q24-12 40 10-20-12-40-10z" fill="#3C5A49" />
          <Path d="M178 118l22-30v30zM204 118V92l16 26zM172 121h54l-8 9h-38z" fill="#fff" />
        </>}
        {k === 'mountain' && <>
          <Path d="M0 126 70 66l40 34 60-66 74 74 46-34 110 62v24H0z" fill={far} /><Path d="M170 34l22 22-12 8-10-7-12 9-9-9zM70 66l14 12-9 5-7-4-9 6-4-5z" fill="#fff" opacity="0.9" />
          <Path d="M0 160v-26l60-22 60 18 90-30 80 30 110-20v50z" fill={mid} />
          <Path d="M214 100v-22h-3v-5h4l5-22 5 22h4v5h-3v22z" fill={near} />
          <Path d="M0 160v-10q200-24 400 0v10z" fill={near} />
          <G fill={near}>{[24, 46, 316, 344, 372].map((x) => <Path key={x} d={`M${x} 156l9-28 9 28z`} />)}</G>
        </>}
      </Svg>
    </View>
  );
}
