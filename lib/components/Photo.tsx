// 目的地照片。App 裡有的直接用(沒網路也有);沒有的先畫插圖,再從維基共享資源找一張。一定標出作者;內建照片的授權與原圖連結在「我的 → 照片來源與授權」
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Platform, View, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { CREDITS } from '../../data/cityPhotos.ts';
import { cityImage } from '../cityImages';
import { canon, enTown, tx } from '../i18n.ts';
import { useDemo } from '../demo/state.ts';
import { cityPic, type Pic } from '../live/photos';
import { Scene } from '../Scene';
import { Text } from '../Txt';

export function Photo({ dest, height, shade, at, children }: { dest: string; height: number; /** 插圖的地標放哪裡 */ at?: number; /** 下半部壓暗,上面要放白字時用 */ shade?: boolean; children?: ReactNode }) {
  const zh = canon(dest), own = cityImage(zh), [far, setFar] = useState<Pic | null>(null), [bad, setBad] = useState(false), demo = useDemo().on, kept = !!own && !bad;
  useEffect(() => { setFar(null); setBad(false); }, [zh]);
  useEffect(() => { if (kept || demo) return; let live = true; cityPic(zh, enTown(zh)).then((p) => { if (live) setFar(p); }); return () => { live = false; }; }, [zh, kept, demo]);
  const src: ImageSourcePropType | null = kept ? own : far ? { uri: far.url, ...(Platform.OS === 'web' ? null : { headers: { 'User-Agent': 'TravelOS/1.0 (trip planner app)' } }) } : null, by = kept ? CREDITS[zh] : far;
  return <View style={{ height, overflow: 'hidden' }}>{(!kept || Platform.OS === 'web') && <Scene dest={dest} height={height} at={at} />}
    {src && <Image source={src} resizeMode="cover" onError={() => (kept ? setBad(true) : setFar(null))} accessible={false} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height }} />}
    {shade && <Svg width="100%" height={height} style={{ position: 'absolute', left: 0, top: 0 }}><Defs><LinearGradient id="dim" x1="0" y1="0" x2="0" y2="1"><Stop offset="0.15" stopColor="#101A20" stopOpacity={0} /><Stop offset="0.62" stopColor="#101A20" stopOpacity={0.5} /><Stop offset="1" stopColor="#101A20" stopOpacity={0.86} /></LinearGradient></Defs><Rect width="100%" height={height} fill="url(#dim)" /></Svg>}
    {children}
    {src && by && !/^(CC0|Public domain|PD)/i.test(by.license) && <Text numberOfLines={1} raw style={{ position: 'absolute', right: 8, top: 6, maxWidth: '72%', color: '#FFFFFF', fontSize: 10, lineHeight: 14, backgroundColor: 'rgba(16,26,32,0.45)', borderRadius: 7, paddingHorizontal: 6, overflow: 'hidden' }}>{kept ? `© ${by.by}` : tx`照片：${by.by}（${by.license}）`}</Text>}
  </View>;
}
