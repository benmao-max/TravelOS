// 拍照或選照片,縮到適合傳送或保存的大小
import { tx } from './i18n.ts';
import { Platform } from 'react-native';
import * as Picker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
export type Shot = { uri: string; base64: string; ratio: number };
export async function shoot(camera: boolean, why: string, compress = 0.7): Promise<Shot | null> {
  if (camera && Platform.OS !== 'web' && !(await Picker.requestCameraPermissionsAsync()).granted) throw new Error(tx`沒有相機權限，不能${why}。可以到手機設定開啟，或改選照片`);
  const r = camera ? await Picker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 }) : await Picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 }), a = r.canceled ? null : r.assets?.[0]; if (!a) return null;
  const m = ImageManipulator.manipulate(a.uri); if (Math.max(a.width, a.height) > 1600) m.resize(a.width >= a.height ? { width: 1600 } : { height: 1600 }); // 長邊 1600:字和條碼都還清楚
  const o = await (await m.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress, base64: true }); if (!o.base64) throw new Error('照片讀不到，請換一張');
  return { uri: o.uri, base64: o.base64.replace(/^data:[^,]*,/, ''), ratio: (o.height || 1) / (o.width || 1) };
}
