// 提醒清單由旅程資料即時算出，不另外存檔，所以改日期、改訂單後一定同步。
import { join, tr, tx } from './i18n.ts';
import { addDays, localToDate, nowLocal, shortDate } from '@core/dates.ts';
import { activeBookings, type Bundle } from '@core/types.ts';
import { boarding } from './journey.ts';
import { legsOf } from './legs.ts';
import { buildDays } from './timeline.ts';
import { buildMissions } from './missions.ts';

export type Reminder = { key: string; at: string; title: string; body: string }; // at = 當地時間 YYYY-MM-DDTHH:MM

function shift(local: string, min: number) {
  const [y, m, d] = local.slice(0, 10).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, Number(local.slice(11, 13)), Number(local.slice(14, 16)) + min));
  return t.toISOString().slice(0, 16);
}

export function buildReminders(b: Bundle, now = nowLocal()): Reminder[] {
  const out: Reminder[] = [];
  const { depart_date: dep, destination, id } = b.trip; // 不用回程日擋:回程延誤到隔天時,登機提醒還是要響
  if (dep) {
    const open = buildMissions(b).filter((m) => !m.done);
    const first = legsOf(b).out[0]?.start_local, early = !!first && first.slice(0, 10) === dep && first.slice(11) < '06:00';
    for (const n of [60, 30, 14, 7, 3, 1]) {
      const todo = open.filter((m) => m.from >= n).map((m) => m.title);
      out.push({ key: `${id}-d${n}`, at: `${addDays(dep, -n)}T09:00`, title: n === 1 ? (early ? tx`今晚就要出門：${first!.slice(11)} 起飛` : tx`明天出發去${destination}`) : tx`${destination}倒數 ${n} 天`,
        body: todo.length ? tx`這個階段還有 ${todo.length} 件事：${join(todo.slice(0, 3))}${todo.length > 3 ? '…' : ''}` : '該準備的都完成了，期待出發。' });
    }
    for (const d of buildDays(b)) if (d.date && d.entries.length) {
      const first = d.entries.find((e) => e.time);
      const name = first ? (first.kind === 'item' ? first.item.title : first.booking.title) : null;
      out.push({ key: `${id}-day${d.day_no}`, at: `${d.date}T08:00`, title: tx`第 ${d.day_no} 天${d.note ? tx`：${d.note}` : ''}`,
        body: name ? tx`今天共 ${d.entries.length} 項，第一站 ${first!.time} ${name}` : tx`今天共 ${d.entries.length} 項安排` });
    }
  }
  if (dep) for (const i of b.items) if (i.kind === 'meet' && i.start_time && !i.done) {
    const who = i.data?.people?.length ? tx`，共 ${i.data.people.length} 人` : '';
    out.push({ key: `${i.id}-meet`, at: shift(`${addDays(dep, i.day_no - 1)}T${i.start_time}`, -30), title: tx`30 分鐘後集合：${i.title}`, body: `${i.start_time}${i.data?.address ? tx` 在 ${i.data.address}` : ''}${who}` });
  }
  for (const x of activeBookings(b.bookings)) if (x.start_local && !x.off) {
    const hm = x.start_local.slice(11);
    const add = (min: number, title: string, body: string) => out.push({ key: `${x.id}-${min}`, at: shift(x.start_local!, min), title, body });
    if (x.type === 'flight') {
      add(-1440, '可以線上報到了', tx`${x.title}，${shortDate(x.start_local.slice(0, 10))} ${hm} 起飛。實際開放時間依航空公司規定。`);
      add(-240, '準備前往機場', tx`${x.title} ${hm} 起飛，確認護照與行李。`);
      const bd = boarding(b.bookings.find((y) => y.id === x.id) ?? x), gate = x.live?.gate; // 延誤時登機時間跟著改
      if (bd) out.push({ key: `${x.id}-board`, at: shift(bd.at, -10), title: tx`10 分鐘後登機${gate ? tx`：登機門 ${gate}` : ''}`, body: tx`${x.title}，${bd.at.slice(11)} 開始登機${bd.sure ? '' : '（估算，以現場公布為準）'}${gate ? '' : '，登機門請看現場看板'}。` });
    } else if (x.type === 'train') add(-60, '準備搭車', tx`${x.title} ${hm} 發車`);
    else if (x.type === 'restaurant' || x.type === 'ticket') add(-90, `${hm} ${tr(x.title)}`, tx`記得預留交通時間${x.location ? tx`，地點：${x.location}` : ''}`);
    else if (x.type === 'hotel') out.push({ key: `${x.id}-in`, at: `${x.start_local.slice(0, 10)}T10:00`, title: '今天入住', body: tx`${x.title}，${hm} 起可入住` });
  }
  return out.filter((r) => r.at > now).sort((p, q) => p.at.localeCompare(q.at));
}
export const reminderDate = (r: Reminder) => localToDate(r.at);
