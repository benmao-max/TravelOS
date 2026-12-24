import { tripOn } from '@core/route.ts';
import { join, tr, tx } from './i18n.ts';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { canEdit, type Bundle } from '@core/types.ts';
import { DayMap, REAL_MAP } from './DayMap';
import { mapItem, mapRoute } from './links';
import { SmoothBtn } from './SmoothBtn';
import { buildDays, km } from './timeline';
import { B, Card, Chips, Empty, LinkBtn, M, Row, useC } from './ui';

// 依真實座標畫出相對位置的示意圖，不需要地圖金鑰；導航交給 Google 地圖。
export function RouteMap({ b }: { b: Bundle }) {
  const c = useC(), days = buildDays(b);
  const pts = (d: (typeof days)[number]) => d.entries.flatMap((e) => (e.kind === 'item' && e.item.lat !== null && e.item.lng !== null ? [{ id: e.item.id, name: e.item.title, lat: e.item.lat, lng: e.item.lng, item: e.item }] : []));
  const [sel, setSel] = useState(String(days.find((d) => pts(d).length)?.day_no ?? 1));
  const day = days.find((d) => String(d.day_no) === sel) ?? days[0], p = pts(day), other = day.entries.filter((e) => e.kind === 'item' && ['place', 'meet', 'start'].includes(e.item.kind) && e.item.lat === null && (e.item.kind !== 'start' || !!e.item.data?.address));
  const W = 340, H = 250, pad = 38;
  const lat0 = p.reduce((s, x) => s + x.lat, 0) / (p.length || 1), k = Math.cos((lat0 * Math.PI) / 180);
  const xs = p.map((x) => x.lng * k), ys = p.map((x) => -x.lat), minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min((W - pad * 2) / Math.max(maxX - minX, 0.004), (H - pad * 2) / Math.max(maxY - minY, 0.004));
  const xy = p.map((_, i) => [W / 2 + (xs[i] - (minX + maxX) / 2) * s, H / 2 + (ys[i] - (minY + maxY) / 2) * s] as const);
  const total = p.slice(1).reduce((a, x, i) => a + km(p[i], x), 0);
  const label = tx`第 ${day.day_no} 天路線示意圖，依序為${join(p.map((x) => x.name))}`;
  // 比例尺取整數公里
  const kmPx = s / 111.32, unit = [0.2, 0.5, 1, 2, 5, 10, 20, 50].find((u) => u * kmPx > 34) ?? 100;
  return <>
    <Chips scroll label="選擇日期" items={days.map((d) => [String(d.day_no), tx`第 ${d.day_no} 天`] as const)} value={String(day.day_no)} onChange={setSel} />
    {!p.length ? <Empty title="這天沒有可標示的地點" body="從「探索」加入的景點，或 AI 排的行程會標出位置。" /> : <>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <DayMap points={p} title={label} fallback={<Svg width="100%" height={250} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
          {[1, 2, 3, 4, 5].map((i) => <Line key={'v' + i} x1={(W / 6) * i} x2={(W / 6) * i} y1={0} y2={H} stroke={c.line} strokeWidth={1} />)}{[1, 2, 3].map((i) => <Line key={'h' + i} y1={(H / 4) * i} y2={(H / 4) * i} x1={0} x2={W} stroke={c.line} strokeWidth={1} />)}
          <Path d={xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')} fill="none" stroke={c.accentFill} strokeWidth={3} strokeDasharray="7 6" />
          {xy.map(([x, y], i) => <Circle key={'c' + i} cx={x} cy={y} r={14} fill={c.fill} stroke={c.card} strokeWidth={2} />)}
          {xy.map(([x, y], i) => <SvgText key={'t' + i} x={x} y={y + 5} fontSize={14} fontWeight="700" fill={c.onFill} textAnchor="middle">{i + 1}</SvgText>)}
          <Path d={`M14 ${H - 16}v5h${unit * kmPx}v-5`} stroke={c.mu} strokeWidth={2} fill="none" /><SvgText x={20 + unit * kmPx} y={H - 10} fontSize={12} fill={c.mu}>{unit < 1 ? tx`${unit * 1000} 公尺` : tx`${unit} 公里`}</SvgText>
          <SvgText x={W - 14} y={20} fontSize={12} fill={c.mu} textAnchor="end">{tr('北方朝上')}</SvgText>
        </Svg>} />
      </Card>
      <M style={{ marginBottom: 12 }}>{REAL_MAP ? '' : '相對位置示意圖。'}{p.length > 1 ? tx`各站直線距離合計約 ${total.toFixed(1)} 公里，實際路程會更長。` : ''}</M>
      {canEdit(b) && <View style={{ marginBottom: 12 }}><SmoothBtn b={b} day={day.day_no} /></View>}
      {p.map((x, i) => <View key={x.id}>
        {i > 0 && <Row style={{ marginBottom: 12, paddingLeft: 12 }}><M style={{ flex: 1 }}>{tx`直線約 ${km(p[i - 1], x) < 1 ? tx`${Math.round(km(p[i - 1], x) * 100) * 10} 公尺` : tx`${km(p[i - 1], x).toFixed(1)} 公里`}`}</M><LinkBtn small kind="text" title="查大眾運輸" url={mapRoute(p[i - 1], x)} /></Row>}
        <Card><Row><B style={{ flex: 1 }}>{i + 1}. {x.name}</B><LinkBtn small title="開啟地圖" url={mapItem(x.item, tripOn(b.trip, x.item.day_no).destination)} /></Row></Card>
      </View>)}
    </>}
    {other.length > 0 && <><M style={{ marginBottom: 8 }}>下面的地點沒有座標，畫不進示意圖：</M>{other.map((e) => e.kind === 'item' && <Card key={e.key}><Row><B style={{ flex: 1 }}>{e.item.title}</B><LinkBtn small title="開啟地圖" url={mapItem(e.item, tripOn(b.trip, e.item.day_no).destination)} /></Row></Card>)}</>}
  </>;
}
