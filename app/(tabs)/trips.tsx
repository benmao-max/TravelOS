import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Plus from 'lucide-react-native/icons/plus';
import Users from 'lucide-react-native/icons/users';
import { daysUntil } from '@core/dates.ts';
import { Insights, TripCalendar } from '@/lib/Overview';
import { TripCover } from '@/lib/TripBits';
import { repo } from '@/lib/repo';
import { makeSample } from '@/lib/sample';
import { useStore } from '@/lib/store';
import { readAsked } from '@/lib/today.ts';
import { useBusy } from '@/lib/useDirty';
import { Btn, Empty, Gap, H1, H2, Screen } from '@/lib/ui';

export default function Trips() {
  const { bundles, run } = useStore(), [busy, guard] = useBusy(), router = useRouter(), ins = useSafeAreaInsets();
  const past = bundles.filter((b) => (daysUntil(b.trip.return_date ?? b.trip.depart_date) ?? 0) < 0), now = bundles.filter((b) => !past.includes(b));
  return (
    <Screen clear>
      <H1 style={{ marginTop: ins.top }}>我的旅程</H1><Gap />
      <TripCalendar bundles={bundles} onOpen={(b) => router.push(`/trip/${b.trip.id}`)} />
      {now.map((b) => <TripCover key={b.trip.id} b={b} />)}
      {!bundles.length && <Empty title="還沒有旅程" body="建立第一趟旅程，行程、訂單、預算都會集中在這裡。">{repo.kind === 'local' && <Btn small kind="text" title="放一趟示範旅程進來" busy={busy} onPress={() => guard(async () => { let id = ''; if (await run(async () => { id = await makeSample(); })) router.push({ pathname: (await readAsked()) === 'off' ? '/trip/live' : '/trip/today', params: { id } }); })} />}</Empty>}
      <Btn icon={Plus} title="新增旅程" onPress={() => router.push('/trip/form')} />
      <Btn icon={Users} kind="soft" title="輸入邀請碼" style={{ marginTop: 8 }} onPress={() => router.push('/join')} />
      {bundles.length > 0 && <><Gap /><Insights bundles={bundles} /></>}
      {past.length > 0 && <><Gap h={24} /><H2 style={{ marginBottom: 8 }}>去過的地方</H2>{past.map((b) => <TripCover key={b.trip.id} b={b} />)}</>}
    </Screen>
  );
}
