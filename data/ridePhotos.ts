// 內建的交通工具照片與出處。檔案在 public/rides/,來自維基共享資源,只縮小;畫面上會裁切。plane 另外裁掉機翼末端的航空公司名稱,才不會被當成使用者的班機。
// 只有幾個主要地區有照片,名稱是「交通方式_國家」,都是當地的車;飛機只有一張,這幾區共用。其他地方照舊畫圖示。換照片時這裡和 lib/rideImages.ts 要一起改,授權要允許商用與改作。
import type { Credit } from './cityPhotos.ts';
export const RIDES: Record<string, Credit & { name: string }> = {
  plane: { name: "飛機", file: "plane", by: "Andrew Bone", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Asa_de_avi%C3%A3o_da_easyJet_sobre_o_Atl%C3%A2ntico_num_voo_da_Madeira_para_Londres-Gatwick_em_2025_(54293512955).jpg", licenseUrl: "https://creativecommons.org/licenses/by/2.0" },
  train_JP: { name: "新幹線", file: "train-jp", by: "tansaisuketti", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Shinkansen_N700_with_Mount_Fuji.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0" },
  metro_JP: { name: "東京地鐵", file: "metro-jp", by: "MaedaAkihiko", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Ginza-Line-Series1031.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  bus_JP: { name: "日本公車", file: "bus-jp", by: "TTTNIS", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:2016_Isuzu_Erga_QDG-LV290N1_Hiroshima_Bus.jpg", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en" },
  taxi_JP: { name: "日本計程車", file: "taxi-jp", by: "Ypy31", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:Hinomaru_Limousine_393_Toyota_JPN_Taxi.jpg", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en" },
  train_TW: { name: "台灣高鐵", file: "train-tw", by: "蒼空 翔", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Car_1,_TR01_at_Taichung_Station_20120421.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0" },
  metro_TW: { name: "台北捷運", file: "metro-tw", by: "Kirk", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:C371_on_Tamsui_Line_20090221.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0" },
  bus_TW: { name: "台灣公車", file: "bus-tw", by: "S5A-0043", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:(TWN-Taipei_City)_Metropolitan_Bus_EAL-5575_281_2026-11-30.jpg", licenseUrl: "https://creativecommons.org/licenses/by/4.0" },
  taxi_TW: { name: "台灣計程車", file: "taxi-tw", by: "S5A-0043", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:(TWN-Taipei_City)_Taiwan_Taxi_Toyota_Corolla_Cross_TDU-6986_2026-12-01.jpg", licenseUrl: "https://creativecommons.org/licenses/by/4.0" },
  train_KR: { name: "韓國 KTX", file: "train-kr", by: "Minseong Kim", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:KTX-Sancheon.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  metro_KR: { name: "首爾地鐵", file: "metro-kr", by: "LERK", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Seoul-metro-2022-20180916-102152.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  bus_KR: { name: "韓國公車", file: "bus-kr", by: "Yooho1120", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:BYD_K9_korea_(%EC%84%9C%EC%9A%B874%EC%82%AC9376).jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  taxi_KR: { name: "韓國計程車", file: "taxi-kr", by: "Chu", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:20110903_hyundai_new_ef_sonata_taxi_02.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0" },
  walk_KR: { name: "首爾北村", file: "walk-kr", by: "Basile Morin", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Bukchon-ro_11-gil_street_with_hanok_houses_in_Bukchon_Hanok_Village_Seoul.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  metro_HK: { name: "香港港鐵", file: "metro-hk", by: "TrainGuyHK102", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:20231119_WuKaiSha.jpg", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en" },
  bus_HK: { name: "香港巴士", file: "bus-hk", by: "S5A-0043", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:(HKG-Hong_Kong)_Citybus_51436_TW8025_115_2024-05-29.jpg", licenseUrl: "https://creativecommons.org/licenses/by/4.0" },
  taxi_HK: { name: "香港計程車", file: "taxi-hk", by: "LN9267", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:JU9389(Hong_Kong_Urban_Taxi)_14-03-2024.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  ferry_HK: { name: "香港渡輪", file: "ferry-hk", by: "Bernard Spragg", license: "Public domain", page: "https://commons.wikimedia.org/wiki/File:First_Ferry_Victoria_Harbour_Hong_Kong._(53738256508).jpg", licenseUrl: "" },
  metro_GB: { name: "倫敦地鐵", file: "metro-gb", by: "mattbuck", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Hillingdon_tube_station_MMB_12_S_Stock.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  bus_GB: { name: "倫敦巴士", file: "bus-gb", by: "Diego Delso", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Double-deckers_en_la_calle_Cornhill,_Londres,_Inglaterra,_2014-08-11,_DD_145.JPG", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
  taxi_GB: { name: "倫敦計程車", file: "taxi-gb", by: "Oleg Yunakov", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:2016_LTI_TX4_London_black_cab.jpg", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" },
};
/** 有照片的地區 */
const REGIONS = ['JP', 'TW', 'KR', 'HK', 'GB'];
export const hasRides = (country?: string | null) => !!country && REGIONS.includes(country);
/** 這個地區的這種交通工具用哪張照片;沒有就是 null,畫面照舊用圖示 */
export const rideOf = (mode: string, country?: string | null): string | null => { if (!hasRides(country)) return null; const k = `${mode}_${country}`; return RIDES[k] ? k : mode === 'plane' ? mode : null; };
