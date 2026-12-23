import { useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';
/** 儲存完成後短暫忽略點擊:避免連點的第二下按到下一頁同位置的按鈕 */
let quietUntil = 0, spot: { x: number; y: number } | null = null;
/** 換頁前呼叫,避免連點開出兩個畫面 */
export const hush = (ms = 600, e?: GestureResponderEvent) => { quietUntil = Date.now() + ms; spot = e ? { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY } : null; };
/** 是不是換頁前那一下的連點:時間很近、位置也相同才算。點別的地方一律照常 */
export const isGhost = (e: GestureResponderEvent) => Date.now() < quietUntil && !!spot && Math.abs(e.nativeEvent.pageX - spot.x) < 30 && Math.abs(e.nativeEvent.pageY - spot.y) < 30;
export const tapAllowed = () => Date.now() >= quietUntil;
/** 表單送出鎖:避免連點造成重複建立 */
export function useBusy() {
  const [busy, set] = useState(false), lock = useRef(false);
  const guard = async (f: () => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true; set(true);
    try { await f(); } finally { hush(400); lock.current = false; set(false); }
  };
  return [busy, guard] as const;
}
/** 表單內容是否和剛打開時不同 */
export function useDirty(values: unknown) {
  const now = JSON.stringify(values), first = useRef(now);
  return now !== first.current;
}
