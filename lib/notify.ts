// 提醒用手機的「本機通知」:不需要推播伺服器,沒網路也會響。
// 每次資料變動或 App 回到前景就整批重排;抵達當地後時區改變,也會照當地時間重算。
import { tr } from './i18n.ts';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Bundle } from '@core/types.ts';
import { buildReminders, reminderDate } from './reminders';

export const canNotify = Platform.OS !== 'web';
if (canNotify) Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }) });

export const hasPermission = async () => canNotify && (await Notifications.getPermissionsAsync()).granted;
export async function askPermission() {
  if (!canNotify) return false;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('trip', { name: tr('旅程提醒'), importance: Notifications.AndroidImportance.HIGH });
  if ((await Notifications.getPermissionsAsync()).granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}
let running: Promise<void> = Promise.resolve(), done = ''; // done:上次排好的內容。旅伴一直在改時,提醒沒變就不用整批重排
export function syncReminders(bundles: Bundle[], enabled: boolean) {
  if (!canNotify) return running;
  return (running = running.catch(() => {}).then(async () => {
    const ok = enabled && (await Notifications.getPermissionsAsync()).granted;
    // iOS 最多保留 64 則,取最近的 60 則;之後開 App 會自動補上
    const list = ok ? bundles.flatMap((b) => buildReminders(b).map((r) => ({ r, id: b.trip.id, title: tr(r.title), body: tr(r.body), date: reminderDate(r) }))).sort((a, b) => a.r.at.localeCompare(b.r.at)).slice(0, 60) : [];
    const now = JSON.stringify(list.map((x) => [x.r.key, x.title, x.body, x.date.getTime(), x.id])); if (now === done) return;
    done = ''; await Notifications.cancelAllScheduledNotificationsAsync(); // 中途被打斷的話,下次會重來
    for (const { r, id, title, body, date } of list) await Notifications.scheduleNotificationAsync({
      identifier: r.key, content: { title, body, data: { trip_id: id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'trip' },
    });
    done = now;
  }));
}
/** 立刻跳出一則通知(航班變動) */
export async function notifyNow(title: string, body: string, trip_id: string) {
  if (!canNotify || !(await hasPermission())) return;
  await Notifications.scheduleNotificationAsync({ content: { title: tr(title), body: tr(body), data: { trip_id } }, trigger: null });
}
