// 做了什麼:「收回」按鈕和旅伴看到的變更紀錄用同一套說法。
// 這裡一律存中文的固定句型,顯示時由 i18n.ts 的 SHAPES 換成每個人自己的語言,所以不用 tx。
export const act = {
  add: (t: string) => `加入「${t}」`, edit: (t: string) => `修改「${t}」`, drop: (t: string) => `移除「${t}」`, move: (t: string) => `移動「${t}」`, done: (t: string) => `完成「${t}」`,
  shift: (day: number) => `調整第 ${day} 天的時間`, undo: (what: string) => `收回：${what}`,
  book: (t: string) => `加入訂單「${t}」`, rebook: (t: string) => `修改訂單「${t}」`, unbook: (t: string) => `刪除訂單「${t}」`, spend: (t: string) => `記了一筆花費「${t}」`,
};
export const SMOOTH = '一鍵順路', STAYS = '放進每晚住宿', REPLAN = '重新排了整份行程', RETRIP = '修改了旅程資料', JOINED = '加入了這趟旅程'; // JOINED 由資料庫的 join_trip 寫入
