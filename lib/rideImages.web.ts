// 網頁版:照片放在 public/rides/,用到才載入
import type { ImageSourcePropType } from 'react-native';
import { RIDES } from '../data/ridePhotos.ts';
import { fileUrl } from './here.web';
export const rideImage = (k: string): ImageSourcePropType => ({ uri: fileUrl(`rides/${RIDES[k].file}.jpg`) });
