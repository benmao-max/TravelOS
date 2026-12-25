// 景點卡:名稱、多久、一句介紹。一頁有很多張,所以按鈕用淡綠,不用實心綠
import Heart from 'lucide-react-native/icons/heart';
import { View } from 'react-native';
import type { Place } from '../../data/places.ts';
import { tx } from '../i18n.ts';
import { mapSearch } from '../links';
import { Btn, Card, H2, IconBtn, LinkBtn, M, Row, S, T, Tag, useC } from '../ui';

export function PlaceCard({ p, on, onHeart, onAdd }: { p: Place; /** 已收藏 */ on: boolean; onHeart: () => void; onAdd: () => void }) {
  const c = useC();
  return <Card>
    <Row style={{ alignItems: 'flex-start' }}>
      <View style={{ flex: 1 }}><H2>{p.name}</H2><M>{tx`${p.area} · 約 ${p.min} 分鐘`}</M></View>
      <IconBtn icon={(o) => <Heart {...o} fill={on ? c.fill : 'none'} />} color={on ? c.fill : c.mu} label={on ? tx`取消收藏${p.name}` : tx`收藏${p.name}`} onPress={onHeart} />
    </Row>
    <T style={{ marginTop: S.xs, marginBottom: S.s }}>{p.blurb}</T>
    <Row style={{ flexWrap: 'wrap', marginBottom: S.m }}>{p.tags.map((t) => <Tag key={t} text={t} />)}{!p.easy && <Tag text="步行或階梯較多" tone="warn" />}</Row>
    <Row><Btn small kind="tint" style={{ flex: 1 }} title="加入行程" onPress={onAdd} /><LinkBtn small style={{ flex: 1 }} title="看地圖" url={mapSearch(p.name, p.city)} /></Row>
  </Card>;
}
