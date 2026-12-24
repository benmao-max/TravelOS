// 只有「符合需求」或「更划算」才出現；沒有合適方案時整張卡片不顯示。
import { Text } from './Txt';
import { join, tx } from './i18n.ts';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { isMulti } from '@core/route.ts';
import { activeBookings, type Bundle } from '@core/types.ts';
import { recommend, type Match, type Offer, type PriceRef } from './agencyMatch';
import { repo } from './repo';
import { useStore } from './store';
import { B, Btn, Card, H2, LinkBtn, M, Tag, twd, useAsk, useC } from './ui';

const COMP: Record<string, string> = { flight: '機票', hotel: '住宿', transport: '交通', ticket: '票券' };
export function AgencyOffers({ b }: { b: Bundle }) {
  const c = useC(), ask = useAsk(), { run } = useStore(), t = b.trip, hidden = b.tasks.includes('hide_agency');
  const [src, setSrc] = useState<{ offers: Offer[]; refs: PriceRef[] } | null>(null);
  useEffect(() => { if (!hidden) repo.offers().then(setSrc).catch(() => setSrc(null)); }, [hidden]);
  const list = useMemo(() => (src && !hidden && !isMulti(t) ? /* 套裝行程只去一個地方,和跑好幾站的旅程沒辦法比 */ recommend(t, src.offers, activeBookings(b.bookings), src.refs) : []), [src, b, hidden]);
  if (!list.length) return null;
  const demo = repo.kind === 'local';
  async function contact(m: Match) {
    if (demo) { await ask({ title: '這是示範方案', body: '單機模式不會送出任何資料。連上正式後端後，按下同意才會把聯絡資料交給旅行社。', yes: '知道了', no: '關閉' }); return; }
    const text = tx`${t.destination} ${t.depart_date} 到 ${t.return_date}，${t.travelers} 人${t.budget ? tx`，預算 ${twd(t.budget)}` : ''}`;
    if (await ask({ title: '請旅行社聯絡你？', body: tx`會把你的 Email 和「${text}」提供給${m.offer.agency.name}。簽約與付款由你和旅行社直接進行，本平台不經手款項。`, yes: '同意並送出' }))
      await run(async () => { await repo.createLead(m.offer, t); await repo.setTask(t.id, `lead_${m.offer.id}`.slice(0, 40), true); }, '需求已送出');
  }
  return (
    <Card>
      <H2>也許更適合的旅行社方案</H2>
      <M>{tx`只有符合你的需求，或比自己訂划算時才會出現。${demo ? '以下為示範資料，名稱與價格都是虛構的。' : ''}`}</M>
      {list.map((m) => (
        <View key={m.offer.id} style={{ borderTopWidth: 1, borderColor: c.line, marginTop: 14, paddingTop: 14 }}>
          <Tag tone={m.reason === 'value' ? 'ok' : 'soft'} text={m.reason === 'value' ? tx`估計省 ${twd(m.saving!)}（${m.savingPct}%）` : tx`符合需求：${join(m.matchedTags)}`} />
          <B style={{ marginTop: 6 }}>{m.offer.title}</B>
          <M>{tx`${m.offer.agency.name} · 註冊編號 ${m.offer.agency.license_no}${m.offer.agency.sponsored ? ' · 贊助商' : ''}`}</M>
          <Text style={{ color: c.ink, fontSize: 16, marginTop: 4 }}>{tx`每人 ${twd(m.offer.price_pp)}`}</Text>
          <M>{tx`${t.travelers} 人合計 ${twd(m.total)}`}</M>
          <M>{tx`包含${join(m.offer.includes.map((x) => COMP[x]))}${m.diy !== null ? tx`。自己訂同樣項目約 ${twd(m.diy)}` : ''}`}</M>
          {m.notes.map((n) => <M key={n}>{n}</M>)}
          <View style={{ gap: 8, marginTop: 10 }}>{m.offer.url && <LinkBtn small title="查看方案" url={m.offer.url} />}{b.tasks.includes(`lead_${m.offer.id}`.slice(0, 40)) ? <Tag tone="ok" text="已請旅行社聯絡你" /> : <Btn small kind="soft" title="請旅行社聯絡我" onPress={() => contact(m)} />}</View>
        </View>))}
      <Btn small kind="text" title="這趟旅程不要再顯示" onPress={() => run(() => repo.setTask(t.id, 'hide_agency', true))} />
    </Card>
  );
}
