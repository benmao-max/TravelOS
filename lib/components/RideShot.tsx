// 交通工具的照片。只有幾個主要地區有,而且是當地的車(日本新幹線、台灣高鐵);其他地方由呼叫的畫面照舊畫圖示。照片只是示意,不是實際要搭的那一班;授權與原圖在「我的 → 照片來源與授權」
import { useState, type ReactNode } from 'react';
import { Image, View } from 'react-native';
import type { Mode3 } from '@core/types.ts';
import { RIDES, rideOf } from '../../data/ridePhotos.ts';
import { MODE } from '../flow.ts';
import { tx } from '../i18n.ts';
import { rideImage } from '../rideImages';
import { Text } from '../Txt';
import { R, useC } from '../ui';

/** 滿版的照片,標出作者 */
export function RideShot({ mode, country, height, radius = R.m, children }: { mode: Mode3; country?: string | null; height: number; radius?: number; children?: ReactNode }) {
  const c = useC(), k = rideOf(mode, country), [bad, setBad] = useState<string | null>(null); if (!k || bad === k) return null;
  return <View style={{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: c.soft }}>
    <Image source={rideImage(k)} resizeMode="cover" onError={() => setBad(k)} accessibilityLabel={tx`${MODE[mode].name}的示意照片`} style={{ width: '100%', height }} />
    <Text numberOfLines={1} style={{ position: 'absolute', right: 8, top: 6, maxWidth: '80%', color: '#FFFFFF', fontSize: 10, lineHeight: 14, backgroundColor: 'rgba(16,26,32,0.45)', borderRadius: 7, paddingHorizontal: 6, overflow: 'hidden' }}>{tx`示意照片 © ${RIDES[k].by}`}</Text>{children}
  </View>;
}
/** 清單裡的小圖 */
export function RideThumb({ mode, country, w = 52, h = 38, radius = 10 }: { mode: Mode3; country?: string | null; w?: number; h?: number; radius?: number }) {
  const c = useC(), k = rideOf(mode, country); return !k ? null : <Image source={rideImage(k)} resizeMode="cover" accessible={false} style={{ width: w, height: h, borderRadius: radius, backgroundColor: c.soft }} />;
}
