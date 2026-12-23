import { Platform } from 'react-native';
import * as H from 'expo-haptics';
const web = (ms: number) => { try { (navigator as any).vibrate?.(ms); } catch {} };
/** 拿起、對準、扣上時的震動回饋;不支援的裝置會安靜略過 */
export const buzz = {
  pick: () => { Platform.OS === 'web' ? web(6) : H.selectionAsync().catch(() => {}); },
  near: () => { Platform.OS === 'web' ? web(8) : H.impactAsync(H.ImpactFeedbackStyle.Light).catch(() => {}); },
  click: () => { Platform.OS === 'web' ? web(16) : H.impactAsync(H.ImpactFeedbackStyle.Medium).catch(() => {}); },
};
