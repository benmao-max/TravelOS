// 一鍵順路的按鈕:先說明會怎麼改、省多少,同意才套用;可以在畫布收回
import { tripOn } from '@core/route.ts';
import Way from 'lucide-react-native/icons/route';
import { nowLocal, toMin } from '@core/dates.ts';
import type { Bundle } from '@core/types.ts';
import { SMOOTH } from './acts.ts';
import { blocksOf, dayItems, toItems, wallsOf } from './canvas.ts';
import { commitItems } from './canvasOps';
import { tr, tx } from './i18n.ts';
import { dateOf, dayToday } from './journey.ts';
import { canMove, smooth } from './smooth.ts';
import { useStore } from './store';
import { useBusy } from './useDirty';
import { Btn, useAsk, useToast } from './ui';

export function SmoothBtn({ b, day, onDone, small }: { b: Bundle; day: number; onDone?: () => void; small?: boolean }) {
  const ask = useAsk(), toast = useToast(), { run } = useStore(), [busy, guard] = useBusy();
  const list = dayItems(b, day), walls = wallsOf(b, day), now = nowLocal(), from = dayToday(b, now) === day ? toMin(now.slice(11, 16)) : 0, blocks = blocksOf(list, walls);
  if (blocks.filter((x) => canMove(x, from)).length < 2) return null;
  const go = () => guard(async () => {
    const r = smooth(blocks, walls, from, { city: tripOn(b.trip, day).destination, date: dateOf(b, day) }); if (!r) return toast('這天的順序已經很順了');
    if (!(await ask({ title: '換成比較順的順序？', body: tx`${r.order.map((x) => tr(x)).join(' → ')}\n\n各站直線距離從 ${r.before.toFixed(1)} 公里變成 ${r.after.toFixed(1)} 公里。用餐、集合、固定時間和訂單不會動。營業時間請再自己確認。`, yes: '照這樣排', no: '維持原樣' }))) return;
    if (await run(() => commitItems(b.trip.id, list, toItems(list, r.blocks), SMOOTH), '排好了，在排程畫布可以收回')) onDone?.();
  });
  return <Btn kind="soft" small={small} icon={Way} title="一鍵順路" busy={busy} onPress={go} />;
}
