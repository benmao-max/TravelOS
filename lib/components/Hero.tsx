// 一趟旅程的大圖標題:左下名稱與日期,右下倒數
import { View } from 'react-native';
import { daysUntil } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { tr, tx } from '../i18n.ts';
import { Text } from '../Txt';
import { countdown, dateLine } from '../TripBits';
import { R, S, useC } from '../ui';
import { Photo } from './Photo';

export function Hero({ b, height = 150 }: { b: Bundle; height?: number }) {
  const c = useC(), n = daysUntil(b.trip.depart_date), white = { color: '#FFFFFF' } as const;
  return <View style={{ borderRadius: R.l, overflow: 'hidden', marginBottom: S.m }}><Photo dest={b.trip.destination} height={height} shade at={232}>
    <View style={{ position: 'absolute', left: S.l, right: S.l, bottom: S.m, flexDirection: 'row', alignItems: 'flex-end', gap: S.m }}>
      <View style={{ flex: 1 }}><Text role="heading" numberOfLines={2} style={[white, { fontSize: 24, lineHeight: 31, fontWeight: '700' }]}>{b.trip.title}</Text><Text style={[white, { fontSize: 14, lineHeight: 20 }]}>{dateLine(b)}</Text></View>
      {n !== null && n > 0 ? <View accessible aria-label={tr(countdown(b))} style={{ alignItems: 'flex-end' }}><Text style={[white, { fontSize: 44, lineHeight: 48, fontWeight: '800', fontVariant: ['tabular-nums'] }]}>{n}</Text><Text style={[white, { fontSize: 13, lineHeight: 18 }]}>天後出發</Text></View>
        : <View style={{ backgroundColor: c.okSoft, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 4 }}><Text style={{ color: c.brand, fontSize: 13, lineHeight: 19, fontWeight: '700' }}>{countdown(b)}</Text></View>}
    </View>
  </Photo></View>;
}
