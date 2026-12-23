// 出示條碼時把螢幕調到最亮,關掉就恢復原本的亮度
import * as Brightness from 'expo-brightness';
import { Platform } from 'react-native';
export async function brighten(): Promise<() => void> {
  try { const was = await Brightness.getBrightnessAsync(); await Brightness.setBrightnessAsync(1); return () => { (Platform.OS === 'android' ? Brightness.restoreSystemBrightnessAsync() : Brightness.setBrightnessAsync(was)).catch(() => {}); }; } catch { return () => {}; }
}
export const canBrighten = Platform.OS !== 'web';
