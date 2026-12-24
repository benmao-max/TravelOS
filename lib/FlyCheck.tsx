// 兩個城市之間實際怎麼飛:有沒有直飛、在哪裡轉、總共多久,可以再請 AI 上網確認
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Plane from 'lucide-react-native/icons/plane';
import type { Base } from '@core/types.ts';
import { MONTH, routeOf } from './air.ts';
import { cityOf, flyNotes, flyText } from './airCheck.ts';
import { useAiConsent } from './consent';
import { townIn, tx } from './i18n.ts';
import { flightsNow } from './live/api';
import { Sources } from './live/bits';
import { span } from './span.ts';
import { B, Btn, Card, M, Row, T, useC, useToast } from './ui';
import { useBusy } from './useDirty';

export function FlyCheck({ from, to, date }: { from: Base; to: Base; date: string | null }) {
  const c = useC(), toast = useToast(), ok = useAiConsent(), [asking, ask] = useBusy(), [now, setNow] = useState<Awaited<ReturnType<typeof flightsNow>> | null>(null), id = `${from.name}>${to.name}`, r = routeOf(from, to), known = [from, to].every((x) => x.lat !== null);
  useEffect(() => setNow(null), [id, date]); if (!known) return null;
  return <Card>
    <Row style={{ alignItems: 'flex-start' }}><View style={{ paddingTop: 2 }}><Plane size={20} color={r ? c.ink : c.warn} /></View><B style={{ flex: 1, color: r ? c.ink : c.warn }}>{r ? flyText(r) : '查不到可以搭的航線，請確認地點，或改去附近的城市。'}</B></Row>
    {r && <View style={{ marginTop: 8, gap: 4 }}>
      {r.hops.map((h, i) => <M key={i} style={{ fontSize: 15 }}>{tx`${cityOf(h.from)} ${h.from.iata} → ${cityOf(h.to)} ${h.to.iata}，約 ${span(h.min)}`}</M>)}
      {r.hops.length > 1 && <M style={{ fontSize: 15 }}>{tx`轉機以每次 ${span(r.wait / (r.hops.length - 1))}估算。`}</M>}
      {flyNotes(r, from, to).map((x) => <M key={x} style={{ fontSize: 15 }}>{x}</M>)}
    </View>}
    <M style={{ marginTop: 8 }}>{tx`照 ${MONTH} 的航線資料。航班每季會變，也不一定每天都有，訂票前請再確認。`}</M>
    <Btn small kind="soft" busy={asking} title={now ? '再查一次航班' : '請 AI 上網查目前的航班'} style={{ marginTop: 10 }} onPress={() => ask(async () => { try { if (!(await ok())) return toast('要同意使用 AI 才能上網查，也可以直接看航空公司網站', 'bad'); setNow(await flightsNow(townIn(from.name, from.country), townIn(to.name, to.country), date)); } catch (e: any) { toast(e.message, 'bad'); } })} />
    {now && <View style={{ marginTop: 10 }}><T>{now.text}</T><Sources list={now.sources} /></View>}
  </Card>;
}
