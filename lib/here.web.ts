// 網頁版:public/ 裡的檔案在哪個網址。試用版放在子路徑,所以從 app.js 的位置算起
const here = () => Array.from(document.scripts).find((s) => /app\.js(\?|$)/.test(s.src))?.src ?? `${location.origin}/`;
export const fileUrl = (path: string) => new URL(path, here()).href;
