// 首頁的旅程卡。出發前:大圖、倒數、準備進度、最急的一件事。旅途中:下一站、幾點、還有多久、帶我去
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import Nav from 'lucide-react-native/icons/navigation';
import Play from 'lucide-react-native/icons/play';
import { nowLocal, toHM } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { tr, tx } from '../i18n.ts';
import { clockOf, soonest, stopOf } from '../journey.ts';
import { guideOf } from '../missions';
import { span } from '../span.ts';
import { Text } from '../Txt';
import { nextUp } from '../timeline';
import { countdown, dateLine } from '../TripBits';
import { tapAllowed } from '../useDirty';
import { Bar, Btn, H2, M, R, Row, S, Tag, useC } from '../ui';
import { Photo } from './Photo';
import { TaskList } from './TaskList';

export function TripCard({ b, on, tight }: { b: Bundle; /** 旅途中 */ on: boolean; /** 小螢幕:照片矮一點 */ tight?: boolean }) {
  const c = useC(), router = useRouter(), g = guideOf(b), open = () => { if (tapAllowed()) router.push(`/trip/${b.trip.id}`); };
  return <View style={{ borderRadius: R.l, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, marginBottom: S.m }}>
    <Pressable role="button" aria-label={tx`開啟${b.trip.title}`} onPress={open} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Photo dest={b.trip.destination} height={tight ? 84 : on ? 104 : 148} />
      <View style={{ paddingHorizontal: S.l, paddingTop: S.m, paddingBottom: on ? 0 : S.m }}>
        <Row><H2 lines={1} style={{ flex: 1 }}>{b.trip.title}</H2><Tag text={countdown(b)} tone={on ? 'tint' : 'warn'} /></Row><M>{dateLine(b)}</M>
        {!on && g.phase === 'before' && g.visible.length > 0 && <><View style={{ marginTop: S.s, marginBottom: S.xs }}><Bar height={6} pct={(g.doneCount / g.visible.length) * 100} /></View><M>{tx`準備進度 ${g.doneCount} / ${g.visible.length}`}</M></>}
      </View>
    </Pressable>
    {on ? <NextStop b={b} /> : <TaskList b={b} max={1} />}
  </View>;
}
/** 旅途中:下一站 */
function NextStop({ b }: { b: Bundle }) {
  const c = useC(), router = useRouter(), now = nowLocal(), e = soonest(b, now), u = nextUp(b, now), id = b.trip.id, wait = e && !e.on ? e.s.from - (Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16))) : 0, live = { pathname: '/trip/live' as const, params: { id } }, spot = e ? stopOf(e.s) : null;
  return <View style={{ paddingHorizontal: S.l, paddingTop: S.s, paddingBottom: S.l }}>
    {e ? <View style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: S.m }}><M>{e.on ? '現在' : '下一站'}</M>
      <Row style={{ alignItems: 'baseline', gap: S.s }}><Text style={{ color: c.ink, fontSize: 24, lineHeight: 32, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{clockOf(e.s)}</Text><Text numberOfLines={2} style={{ flex: 1, color: c.ink, fontSize: 20, lineHeight: 28, fontWeight: '700' }}>{e.s.title}</Text></Row>
      <M>{e.on ? tx`到 ${toHM(e.s.to)}` : wait > 0 ? tx`還有 ${span(wait)}` : tr('時間到了')}</M></View>
      : <M style={{ fontSize: 15 }}>{u?.left ? tx`今天還有 ${u.left} 項沒勾選` : '今天的安排都完成了'}</M>}
    <Row style={{ marginTop: S.m }}>{spot && <Btn icon={Nav} title="導航" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/trip/nav', params: { id, day: String(e!.s.day), key: e!.s.key } })} />}<Btn icon={Play} kind={spot ? 'soft' : 'main'} title="旅行模式" style={{ flex: 1 }} onPress={() => router.push(live)} /></Row>
  </View>;
}
