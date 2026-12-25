// 城市地標的圖案,與地球上統一大小的圓形標記
import { memo } from 'react';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { Mark } from './landmarks.ts';

const GREY = ['#FFFFFF', '#D5DBD6', '#8A968D'];
/** 一個地標。轉動時只有外層的位置在變,裡面不用重畫 */
export const Sight = memo(function Sight({ m, color }: { m: Mark; color?: boolean }) { return <><Path d={m.all} fill="none" stroke={color ? '#FFFFFF' : '#6F7B73'} strokeWidth={color ? 3 : 1.6} strokeLinejoin="round" />{m.parts.map(([d, f, t], i) => <Path key={i} d={d} fill={color ? f : GREY[t]} />)}</>; });
/** 圓形標記:尖端在 (0,0),圓心在上方。on 是選到的那個,綠色外框 */
export const BADGE = { r: 17, up: 25 };
export const Badge = memo(function Badge({ m, color, ring }: { m: Mark; color?: boolean; ring?: string }) {
  const { r, up } = BADGE;
  return <><Path d={`M-6 ${-up + r - 3}L0 0L6 ${-up + r - 3}Z`} fill={ring ?? '#FFFFFF'} stroke="rgba(27,32,29,0.22)" strokeWidth={0.8} /><Circle cy={-up} r={r} fill="#FFFFFF" stroke={ring ?? 'rgba(27,32,29,0.22)'} strokeWidth={ring ? 3 : 0.8} /><G transform={`translate(0 ${-up + 11.5}) scale(0.53)`}><Sight m={m} color={color} /></G></>;
});
/** 標記下面的小名牌 */
export function Plate({ x, y, t, half, ink, on }: { x: number; y: number; t: string; half: number; ink: string; on?: string }) {
  return <><Rect x={x - half - 1} y={y + 3} width={half * 2 + 2} height={16} rx={8} fill={on ?? '#FFFFFF'} fillOpacity={on ? 1 : 0.92} /><SvgText x={x} y={y + 15} fontSize={11} fontWeight="700" fill={on ? '#FFFFFF' : ink} textAnchor="middle">{t}</SvgText></>;
}
