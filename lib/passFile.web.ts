// 網頁版沒有檔案系統,圖片直接記在瀏覽器裡
export async function keepFile(_id: string, pic: { uri: string; base64: string }) { return `data:image/jpeg;base64,${pic.base64}`; }
export async function dropFile(_name: string) {}
export const uriOf = (name: string) => name;
