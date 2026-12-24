import { keep, tr, tx } from '@/lib/i18n.ts';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { addDays, shortDate } from '@core/dates.ts';
import { canEdit, canOrder, type BookingStatus, type BookingType } from '@core/types.ts';
import { flightNo } from '@/lib/flow.ts';
import { BOOKING, STATUS, TYPES } from '@/lib/meta';
import { act } from '@/lib/acts.ts';
import { changed } from '@/lib/merge.ts';
import { relayTreks } from '@/lib/canvasOps';
import { logAct, repo } from '@/lib/repo';
import { useStore } from '@/lib/store';
import { useBusy, useDirty } from '@/lib/useDirty';
import { Btn, Card, Chips, DateField, Field, fixTime, Label, M, Row, Screen, T, TimeField, useAsk } from '@/lib/ui';

export default function BookingForm() {
  const p = useLocalSearchParams<{ trip: string; id?: string; type?: string; title?: string; sd?: string; sh?: string; ed?: string }>(), { bundles, run } = useStore(), router = useRouter(), ask = useAsk();
  const [old] = useState(bundles.flatMap((b) => b.bookings).find((x) => x.id === p.id)); // 打開時的內容;編輯途中旅伴改了同一筆,存檔時再合併
  const mine = bundles.filter(canOrder), [tid, setTid] = useState(old?.trip_id ?? (mine.some((x) => x.trip.id === p.trip) ? p.trip : mine[0]?.trip.id ?? p.trip)), b = bundles.find((x) => x.trip.id === tid), t = b?.trip, view = !!b && !mine.includes(b); // 正在看的旅程不能記訂單時,先選自己能記的那一趟
  const [type, setType] = useState<BookingType>(old?.type ?? (TYPES.includes(p.type as BookingType) ? (p.type as BookingType) : 'flight'));
  const [status, setStatus] = useState<BookingStatus>(old?.status ?? 'confirmed'), [title, setTitle] = useState(tr(old?.title ?? p.title ?? ''));
  const [sd, setSd] = useState<string | null>(old ? old.start_local?.slice(0, 10) ?? null : p.sd || (t?.depart_date ?? null)), [sh, setSh] = useState(old?.start_local?.slice(11) ?? p.sh ?? '');
  const [ed, setEd] = useState<string | null>(old?.end_local?.slice(0, 10) ?? (p.ed || null)), [eh, setEh] = useState(old?.end_local?.slice(11) ?? '');
  const [loc, setLoc] = useState(tr(old?.location ?? '')), [code, setCode] = useState(old?.confirmation_code ?? ''), [price, setPrice] = useState(String(old?.price ?? '')), [policy, setPolicy] = useState(tr(old?.cancel_policy ?? ''));
  const [no, setNo] = useState(old?.flight_no ?? '');
  const [err, setErr] = useState<Record<string, string>>({}), [busy, guard] = useBusy();
  const m = BOOKING[type];
  const dirty = useDirty([no, title, type, status, sd, sh, ed, eh, loc, code, price, policy]);
  useEffect(() => setErr({}), [title, type, sd, sh, ed, eh, price]);
  if (!t || (p.id && !old)) return <Screen title="訂單"><T>找不到這筆訂單。</T></Screen>;
  const isHotel = type === 'hotel';
  const save = () => guard(async () => {
    const e: Record<string, string> = {}, a = fixTime(sh), z = fixTime(eh), pr = price.normalize('NFKC').replace(/[,\s]/g, '');
    if (!title.trim()) e.title = '請輸入名稱';
    const flight = type === 'flight' ? flightNo(no.trim() || title) : null;
    if (type === 'flight' && no.trim() && !flight) e.no = '格式像 BR198、CI100';
    if (a === null) e.sh = '時間格式不對，例如 14:30';
    if (z === null) e.eh = '時間格式不對，例如 14:30';
    if (a && !sd) e.sd = '請選擇日期';
    if (pr && !/^\d+(\.\d+)?$/.test(pr)) e.price = '請輸入數字';
    // 沒填時間時的預設：住宿 15:00 入住 / 11:00 退房；其他類型必須填時間，提醒才準
    const start = sd ? (a ? `${sd}T${a}` : isHotel ? `${sd}T15:00` : null) : null;
    if (sd && !a && !isHotel) e.sh = '請填時間，提醒才會準；不確定請先清除日期';
    // 只填抵達時間、而且比出發早 = 隔天到。直接問清楚,不默默存成同一天
    let nextDay = ed;
    if (!ed && z && a && sd && m.end && !isHotel && z <= a) {
      const next = addDays(sd, 1);
      if (!(await ask({ title: tx`${m.end}是隔天嗎？`, body: tx`${m.start} ${shortDate(sd)} ${a}，${m.end} ${shortDate(next)} ${z}。`, yes: '對，隔天', no: '不是，我來改' }))) return setErr({ ed: tx`請選擇${m.end}日期` });
      setEd(next); nextDay = next;
    }
    const endDay = nextDay ?? (z ? sd : null), end = m.end && endDay ? (z ? `${endDay}T${z}` : isHotel ? `${endDay}T11:00` : null) : null;
    if (m.end && ed && !z && !isHotel) e.eh = '請填時間，或清除日期';
    if (end && !start) e.sd = '請先填開始時間';
    // 跨時區航班的抵達當地時間可能早於起飛當地時間（例：東京飛夏威夷），最多容許一天
    if (start && end && end <= start && !(type === 'flight' && Date.parse(start + 'Z') - Date.parse(end + 'Z') < 864e5)) e.eh = tx`${m.end}時間要晚於${m.start}時間`;
    setErr(e); if (Object.keys(e).length) return;
    if (start && end && end <= start && !(await ask({ title: '抵達時間比起飛早？', body: tx`起飛 ${start.slice(11)}，抵達 ${end.slice(11)}（同一天）。只有往東跨過換日線的航班才會這樣，請再確認一次。`, yes: '沒錯', no: '回去修改' }))) return;
    if (start && t.depart_date && t.return_date && (start.slice(0, 10) < t.depart_date || start.slice(0, 10) > t.return_date) && !(await ask({ title: '日期不在旅程內', body: tx`這趟旅程是 ${t.depart_date} 到 ${t.return_date}。確定要用 ${sd} 嗎？`, yes: '確定', no: '回去修改' }))) return;
    const row = { trip_id: tid, type, status, title: keep(title.trim(), old?.title), start_local: start, end_local: end, location: keep(loc.trim(), old?.location) || null, confirmation_code: code.trim() || null, price: pr ? Number(pr) : null, cancel_policy: keep(policy.trim(), old?.cancel_policy) || null, flight_no: flight,
      live: old?.live && type === 'flight' && old.start_local === start && old.end_local === end && (old.flight_no ?? flight) === flight ? old.live : null, // 改了班次或時間,舊的動態就不適用
      board_min: type === 'flight' && old?.start_local === start ? old?.board_min ?? null : null };
    if (await run(async () => { // 改舊的只送改過的欄位,不會蓋掉旅伴剛改的;剛好被旅伴刪掉就整筆存回去
      if (!old || !(await repo.patchBooking(old.trip_id, old.id, changed(old, row)))) await repo.saveBooking(old ? { ...row, id: old.id } : row);
      if (['flight', 'train', 'hotel'].includes(row.type) || ['flight', 'train', 'hotel'].includes(old?.type ?? '')) { await relayTreks(tid); if (old && old.trip_id !== tid) await relayTreks(old.trip_id); } // 換成真的班次
      if (old && old.trip_id !== tid) logAct(old.trip_id, act.unbook(old.title), true); logAct(tid, (old && old.trip_id === tid ? act.rebook : act.book)(row.title), true);
    }, old ? '已更新' : '訂單已記錄')) router.back();
  });
  return (
    <Screen dirty={dirty && !view} title={view ? '訂單' : old ? '編輯訂單' : '記錄訂單'} footer={view ? undefined : <Btn title="儲存訂單" busy={busy} onPress={save} />}>
      {view && <Card><T>{canEdit(b!) ? '建立這趟旅程的人沒有分享訂單與花費。' : '你在這趟旅程只能看，不能修改。'}</T></Card>}<View pointerEvents={view ? 'none' : 'auto'} aria-disabled={view || undefined}>
      {!view && (mine.length > 1 || (!old && tid !== p.trip)) && <><Label>旅程</Label><Chips scroll label="旅程" items={mine.map((x) => [x.trip.id, x.trip.title] as const)} value={tid} onChange={setTid} /></>}
      <Label>類型</Label><Chips label="類型" items={TYPES.map((k) => [k, BOOKING[k].name] as const)} value={type} onChange={setType} />
      <Field label="名稱" value={title} onChangeText={setTitle} error={err.title} placeholder={tr(m.holder)} maxLength={100} />
      {type === 'flight' && <Field label="航班編號（選填）" value={no} onChangeText={setNo} error={err.no} autoCapitalize="characters" autoCorrect={false} maxLength={8} placeholder={tr('例：BR198')} hint={!no.trim() && flightNo(title) ? tx`從名稱讀到 ${flightNo(title)}，用來追蹤航班動態` : '用來追蹤延誤、登機門等動態'} />}
      <Row style={{ alignItems: 'flex-start', gap: 12, rowGap: 0, flexWrap: 'wrap' }}><DateField label={tx`${m.start}日期`} value={sd} onChange={setSd} error={err.sd} focus={t.depart_date} /><View style={{ flex: 1, minWidth: 140 }}><TimeField label={tx`${m.start}時間`} value={sh} onChange={setSh} error={err.sh} /></View></Row>
      {m.end && <Row style={{ alignItems: 'flex-start', gap: 12, rowGap: 0, flexWrap: 'wrap' }}><DateField label={tx`${m.end}日期`} value={ed} onChange={setEd} focus={sd} error={err.ed} /><View style={{ flex: 1, minWidth: 140 }}><TimeField label={tx`${m.end}時間`} value={eh} onChange={setEh} error={err.eh} /></View></Row>}
      <M style={{ marginTop: -8, marginBottom: 16 }}>{tx`一律填當地時間${type === 'flight' ? '（和機票上印的一樣）' : isHotel ? '，沒填就以 15:00 入住、11:00 退房計算' : ''}。`}</M>
      <Field label={tx`${m.place}（選填）`} value={loc} onChangeText={setLoc} maxLength={120} />
      <Field label="訂位代號（選填）" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={60} />
      <Field label="總金額（新台幣，選填）" value={price} onChangeText={setPrice} error={err.price} keyboardType="decimal-pad" inputMode="decimal" hint="會自動算進旅程預算" />
      <Label>狀態</Label><Chips label="狀態" items={(Object.keys(STATUS) as BookingStatus[]).filter((k) => old || !k.startsWith('cancel')).map((k) => [k, STATUS[k].name] as const)} value={status} onChange={setStatus} />
      {status.startsWith('cancel') && <M style={{ marginTop: -8, marginBottom: 16 }}>這裡只是記錄狀態，請記得到原平台辦理取消與退款。</M>}
      <Field label="取消與退款規定（選填）" value={policy} onChangeText={setPolicy} multiline maxLength={500} placeholder={tr('例：3/1 前免費取消')} />
      {old && !view && <Btn kind="bad" title="刪除這筆記錄" onPress={async () => { if (await ask({ title: '刪除這筆記錄？', body: '只會刪除 App 裡的記錄，不會取消實際訂單。', yes: '刪除', bad: true }) && await run(async () => { await repo.deleteBooking(old.id); await relayTreks(old.trip_id); logAct(old.trip_id, act.unbook(old.title), true); }, '已刪除')) router.back(); }} />}</View>
    </Screen>
  );
}
