// 品牌標記:兩塊扣在一起的積木,和 App 圖示相同
import Svg, { Path } from 'react-native-svg';
import { useC } from './ui';
export function Logo({ size = 34 }: { size?: number }) {
  const c = useC(); return <Svg width={size} height={size} viewBox="0 0 34 34" aria-hidden><Path d="M4 3h19a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-7.500l-1.500 2.500H9.500L8 16H4a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" fill={c.fill} /><Path d="M11 18h4l1.500 2.500H21L22.500 18H30a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3z" fill={c.night} /></Svg>;
}
