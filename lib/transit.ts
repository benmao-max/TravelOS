// 各地「感應乘車」怎麼用。第三方 App 不能代替交通卡感應,只能帶使用者到手機錢包。
// 內容整理於 2026 年 12 月,會變動;修改時請一併更新 CHECKED。
export const CHECKED = '2026 年 12 月';
export type TapGuide = { name: string; iphone: string; android: string; link: [string, string] };
export const TAP: Record<string, TapGuide> = {
  TW: { name: '悠遊卡與感應信用卡', iphone: '悠遊卡目前還不能放進 Apple 錢包。台北捷運可以直接用錢包裡的信用卡感應，開啟「快速交通卡」就不用解鎖；其他交通工具請帶實體悠遊卡。', android: '可以用「悠遊付」App 感應搭乘，部分三星手機能把悠遊卡放進 Samsung 錢包。台北捷運也收 Google 錢包裡的信用卡。', link: ['台北捷運官網', 'https://www.metro.taipei/'] },
  JP: { name: 'Suica、PASMO、ICOCA', iphone: '打開「錢包」→ 右上角 ＋ → 交通卡 → 選 Suica、PASMO 或 ICOCA，用錢包裡的信用卡儲值。也可以下載旅客版 Welcome Suica Mobile，180 天內有效，餘額不退。', android: '在日本以外買的 Android 手機，目前不能加 Suica。到車站買一張實體卡最快。', link: ['JR 東日本：Welcome Suica Mobile', 'https://www.jreast.co.jp/multi/zh-CHT/wsmlp'] },
  KR: { name: 'Tmoney', iphone: '可以把 Tmoney 加進「錢包」（iPhone XS 以後）。海外信用卡不是每張都能儲值，目前 Mastercard 可以；出發前先加一次試試，不行就買實體卡，用現金儲值。', android: '沒把握的話，到便利商店買一張實體 Tmoney 卡最穩。', link: ['Apple：把交通卡加入錢包', 'https://support.apple.com/zh-tw/105079'] },
  HK: { name: '八達通', iphone: '台灣的信用卡不能直接在「錢包」裡加八達通。下載官方的旅客版 App，就能把八達通加進 iPhone；或到香港買實體卡再轉進去。', android: '手機版八達通多半只支援在香港買的 Android 手機，請用實體卡。', link: ['八達通官網', 'https://www.octopus.com.hk/'] },
  SG: { name: '感應信用卡（SimplyGo）', iphone: '地鐵和公車直接感應錢包裡的 Visa 或 Mastercard，不用買票。進站和出站要用同一張卡、同一支手機，錢包裡的卡和實體卡算不同張。', android: '地鐵和公車直接感應 Google 錢包裡的 Visa 或 Mastercard，不用買票。進站和出站要用同一張卡、同一支手機，錢包裡的卡和實體卡算不同張。', link: ['SimplyGo 官網', 'https://www.simplygo.com.sg/'] },
  GB: { name: '感應信用卡（倫敦）', iphone: '倫敦地鐵和公車直接感應錢包裡的信用卡，車資有上限，不用買票。進站和出站要用同一張卡、同一支手機，錢包裡的卡和實體卡算不同張。', android: '倫敦地鐵和公車直接感應 Google 錢包裡的信用卡，車資有上限，不用買票。進站和出站要用同一張卡、同一支手機，錢包裡的卡和實體卡算不同張。', link: ['倫敦交通局 TfL', 'https://tfl.gov.uk/'] },
};
