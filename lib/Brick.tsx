// 積木外形:上緣有凹槽、下緣有凸榫,兩塊對準時會真的卡進去
import { memo } from 'react';
import Svg, { Line, Path } from 'react-native-svg';

export const TAB = { x: 26, w: 34, d: 7 };
/** notch:上緣凹槽(出發沒有)  tab:下緣凸榫  ticket:訂單,兩側有撕票缺口 */
export function brickPath(w: number, h: number, o: { notch?: boolean; tab?: boolean; ticket?: number } = {}) {
  const r = Math.min(12, h / 2), { x, w: t, d } = TAB, s = 5, z = o.ticket;
  return [`M${r} 0`, o.notch && `H${x}l${s} ${d}h${t - s * 2}l${s} ${-d}`, `H${w - r}a${r} ${r} 0 0 1 ${r} ${r}`, z && `V${z - 7}a7 7 0 0 0 0 14`, `V${h - r}a${r} ${r} 0 0 1 ${-r} ${r}`,
    o.tab && `H${x + t}l${-s} ${d}h${-(t - s * 2)}l${-s} ${-d}`, `H${r}a${r} ${r} 0 0 1 ${-r} ${-r}`, z && `V${z + 7}a7 7 0 0 0 0 -14`, `V${r}a${r} ${r} 0 0 1 ${r} ${-r}Z`].filter(Boolean).join('');
}
export const Brick = memo(function Brick({ w, h, color, stroke, dash, fill = true, notch = true, tab = true, ticket }: { w: number; h: number; color: string; stroke?: string; dash?: boolean; fill?: boolean; notch?: boolean; tab?: boolean; ticket?: number }) {
  if (w < 12 || h < 4) return null;
  if (w < TAB.x + TAB.w + 8) notch = tab = false; // 並排太多塊時放不下卡榫,只畫方塊
  return <Svg pointerEvents="none" width={w + 4} height={h + TAB.d + 4} viewBox={`-2 -2 ${w + 4} ${h + TAB.d + 4}`} style={{ position: 'absolute', left: -2, top: -2 }}>
    <Path d={brickPath(w, h, { notch, tab, ticket })} fill={fill ? color : 'none'} stroke={stroke} strokeWidth={stroke ? 2 : 0} strokeDasharray={dash ? '6 5' : undefined} />
    {ticket ? <Line x1={14} x2={w - 14} y1={ticket} y2={ticket} stroke="#141715" strokeOpacity={0.35} strokeWidth={1.5} strokeDasharray="4 5" /> : null}
  </Svg>;
});
