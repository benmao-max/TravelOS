import { Text } from './Txt';
import { View } from 'react-native';
import { weekNames } from '@core/dates.ts';
import { useC } from './ui';
/** 月曆最上面那一排星期 */
export function Weekdays() { const c = useC(); return <View style={{ flexDirection: 'row', marginBottom: 2 }}>{weekNames().map((d, i) => <Text key={i} style={{ width: '14.28%', textAlign: 'center', color: c.mu, fontSize: 13, fontWeight: '600' }}>{d}</Text>)}</View>; }
