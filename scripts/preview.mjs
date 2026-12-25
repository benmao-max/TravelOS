// 把 Expo 網頁版整理成單頁試用版(preview/):相對路徑、不改網址列,可放在任何靜態空間。
import { cpSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const html = readFileSync('dist/index.html', 'utf8');
const src = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
mkdirSync('preview', { recursive: true });
let js = src.map((s) => readFileSync('dist' + s, 'utf8')).join('\n;\n');
// 試用版不改網址,改把目前路徑放在 history.state;讓路由器從那裡讀,瀏覽器上一頁才會回到正確畫面
const before = js;
js = js.replace(/,path:(\w\+\w\+\w)\}\}/, ',path:window.history.state?.__p??$1}}');
if (js === before) throw new Error('expo-router 版本改變,請更新 scripts/preview.mjs 的路徑修補');
writeFileSync('preview/app.js', js);
cpSync('dist/maps', 'preview/maps', { recursive: true }); // 今日地圖用的街道
cpSync('dist/earth', 'preview/earth', { recursive: true }); // 立體地球的貼圖
cpSync('dist/shapes', 'preview/shapes', { recursive: true }); // 精細的海岸線與國界
cpSync('dist/rides', 'preview/rides', { recursive: true }); // 交通工具照片
cpSync('dist/photos', 'preview/photos', { recursive: true }); // 目的地照片
writeFileSync('preview/index.html', `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<title>TravelOS 自由行助理</title>
<meta name="claude:search" content="TravelOS 自由行助理的試用版:手機版旅遊規劃 App,有繁中、英文、日文、韓文。用一句話建立旅程,把行程積木在時間軸上拖動排列,一鍵排成順路,記錄機票住宿訂單、預算與行李清單。旅途中每天先看今日大地圖,再一步一步帶路,也能翻譯菜單。白灰為主、白色導覽列、綠色按鈕。類似 trip planner、itinerary app。">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
html,body{height:100%;margin:0}:root{color-scheme:light}body{overflow:hidden;background:#F1F3F0;color:#202522;font-family:-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif}
#root{display:flex;height:100%;flex:1;box-sizing:border-box}
#boot{margin:auto;text-align:center;color:#59615B}#boot b{display:block;font-size:26px;color:#202522}
a:focus-visible,[role]:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #202522;outline-offset:2px}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style></head><body><div id="root"><div id="boot"><b>TravelOS</b>正在開啟…</div></div>
<script>{
// 試用版固定停在同一個網址:換頁只存在記憶體,重新整理會回到首頁
for(const k of ['pushState','replaceState']){const f=history[k].bind(history);history[k]=(s,t,u)=>f({...s,__p:u==null?undefined:String(u)},t)}
}</script>
<script src="app.js"></script></body></html>`);
console.log('preview 完成');
