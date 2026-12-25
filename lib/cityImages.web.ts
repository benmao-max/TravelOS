// 網頁版:照片放在 public/photos/,用到才載入
import type { ImageSourcePropType } from 'react-native';
import { CREDITS } from '../data/cityPhotos.ts';
import { fileUrl } from './here.web';
export const cityImage = (zh: string): ImageSourcePropType | null => (CREDITS[zh] ? { uri: fileUrl(`photos/${CREDITS[zh].file}.jpg`) } : null);
