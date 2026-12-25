// 手機版:照片包進 App,沒網路也看得到。網頁版在 rideImages.web.ts
import type { ImageSourcePropType } from 'react-native';
const IMAGES: Record<string, ImageSourcePropType> = {
  plane: require('../public/rides/plane.jpg'),
  train_JP: require('../public/rides/train-jp.jpg'),
  metro_JP: require('../public/rides/metro-jp.jpg'),
  bus_JP: require('../public/rides/bus-jp.jpg'),
  taxi_JP: require('../public/rides/taxi-jp.jpg'),
  train_TW: require('../public/rides/train-tw.jpg'),
  metro_TW: require('../public/rides/metro-tw.jpg'),
  bus_TW: require('../public/rides/bus-tw.jpg'),
  taxi_TW: require('../public/rides/taxi-tw.jpg'),
  train_KR: require('../public/rides/train-kr.jpg'),
  metro_KR: require('../public/rides/metro-kr.jpg'),
  bus_KR: require('../public/rides/bus-kr.jpg'),
  taxi_KR: require('../public/rides/taxi-kr.jpg'),
  walk_KR: require('../public/rides/walk-kr.jpg'),
  metro_HK: require('../public/rides/metro-hk.jpg'),
  bus_HK: require('../public/rides/bus-hk.jpg'),
  taxi_HK: require('../public/rides/taxi-hk.jpg'),
  ferry_HK: require('../public/rides/ferry-hk.jpg'),
  metro_GB: require('../public/rides/metro-gb.jpg'),
  bus_GB: require('../public/rides/bus-gb.jpg'),
  taxi_GB: require('../public/rides/taxi-gb.jpg'),
};
export const rideImage = (k: string): ImageSourcePropType => IMAGES[k];
