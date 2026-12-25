// 還沒有旅程時的推薦目的地:一張大圖一個城市,點了到地球上看
import { Pressable, View } from 'react-native';
import { Text } from '../Txt';
import { tapAllowed } from '../useDirty';
import { R, S } from '../ui';
import { Photo } from './Photo';

export function IdeaCard({ dest, name, sub, onPress }: { /** 中文城市名 */ dest: string; name: string; sub: string; onPress: () => void }) {
  return <Pressable role="button" aria-label={name} onPress={() => { if (tapAllowed()) onPress(); }} style={({ pressed }) => ({ width: 168, borderRadius: R.l, overflow: 'hidden', opacity: pressed ? 0.8 : 1 })}><Photo dest={dest} height={128} shade>
    <View style={{ position: 'absolute', left: S.m, right: S.m, bottom: 10 }}><Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 18, lineHeight: 24, fontWeight: '700' }}>{name}</Text><Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 13, lineHeight: 18 }}>{sub}</Text></View></Photo></Pressable>;
}
