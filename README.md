# TravelOS 1.0(Expo SDK 58 + Supabase)

自由行規劃 App:一句話建立旅程 → 排行程 → 記錄訂單 → 出發前提醒 → 旅途中帶路與記帳。

## 先在電腦跑起來(不用任何帳號)

```bash
npm install
npx expo start
```

手機裝 Expo Go,掃終端機的 QR code。沒有 `.env` 時是**單機模式**:資料只存在手機、不用登入、行程由內建規則產生。
如果 Expo Go 提示版本不符,用 `npx expo run:android`(需 Android Studio)或 `npx expo run:ios`(需 Mac 與 Xcode)建立開發版。

## 開啟雲端模式(登入、同步、真正的 AI)

1. 到 supabase.com 建立**全新專案**,在 SQL Editor 依序執行 `supabase/migrations/` 裡的 `0001_init.sql`、`0002_travel_mode.sql`、`0003_sharing.sql`、`0004_route.sql`、`0005_memory.sql`、`0006_stay.sql`。
   已經跑過前面的,只要接著跑後面的(0003 之後的重複執行也沒關係)。**更新 App 之前要先跑完 0004、0005 和 0006,並重新部署 `ai` 和 `travel` 函式**,不然建立旅程、讀取個人資料、存住宿積木會失敗。
   (先前給你的舊版 `schema.sql` 結構不同,不能直接升級,請用新專案。)
2. 複製 `.env.example` 為 `.env`,填入專案網址與 publishable / anon 金鑰。
3. 部署後端:

```bash
npx supabase login
npx supabase link --project-ref <專案代號>
npx supabase secrets set ANTHROPIC_API_KEY=<你的金鑰> AI_DAILY_LIMIT=40
npx supabase functions deploy ai delete-account flight travel
```

4. Authentication → Email Templates:把 **Reset Password** 範本內容改成包含 `{{ .Token }}`,忘記密碼才會收到驗證碼。
   Authentication → URL Configuration:把 Site URL 改成你的網站,註冊確認信的連結才會正常。
5. 重新執行 `npx expo start -c`。

### 航班動態(選用,需付費資料)

航班資料用 AeroDataBox。在 RapidAPI 或 API.Market 訂閱後:

```bash
npx supabase secrets set AERODATABOX_KEY=<你的金鑰> FLIGHT_DAILY_LIMIT=60 FLIGHT_TOTAL_LIMIT=500
# 用 API.Market 的話再加:AERODATABOX_HOST=prod.api.market
```

`FLIGHT_DAILY_LIMIT` 是每人每天、`FLIGHT_TOTAL_LIMIT` 是全站每天的付費查詢上限。沒設定金鑰時,App 會請使用者自己更新時間或用 Google 查。
飛機編號、機型、照片、即時位置也來自同一個資料商。照片只採用授權允許的,並會顯示作者;不一定是同一架飛機。
登機時間資料商不提供:App 先以起飛前 40 分鐘估算(`_shared/types.ts` 的 `BOARD_MIN`),使用者拿到登機證後可以改,提醒會跟著改。
**這段只用模擬資料測過,設定金鑰後請先拿一班今天的真實航班核對起降時間與登機門。**

### 導航路線與餐廳照片(選用,需付費資料)

到 Google Cloud 開啟 **Routes API** 和 **Places API (New)**,建立一把**伺服器用**金鑰(不要和 App 裡的地圖金鑰共用),只允許這兩個 API:

```bash
npx supabase secrets set GOOGLE_MAPS_SERVER_KEY=<金鑰> MAPS_DAILY_LIMIT=200 MAPS_TOTAL_LIMIT=2000 LIVE_DAILY_LIMIT=90 LIVE_TOTAL_LIMIT=3000
```

- `MAPS_*` 是地圖、`LIVE_*` 是菜單翻譯、推薦餐點、口譯、入境規定(會用到 Claude 與網路搜尋,都要付費)。`DAILY` 是每人每天、`TOTAL` 是全站每天的上限。
- 上限照實際花費扣:路線 1、店家照片 4、推薦餐點 3、入境規定 3、菜單翻譯 2、口譯 1。查失敗會退回。
- 要先在 Claude Console 允許網路搜尋。
- 沒設定金鑰時:導航只顯示方向和直線距離並標明,餐廳照片改用 Wikimedia 的示意照片或插圖。
- Google 有些地區查不到大眾運輸路線(例如日本),App 會說明並讓使用者改開 Google 地圖。
- 餐廳照片網址不會存進資料庫,每次打開重新取得;作者名稱一定會顯示。

### 從家裡出發、一趟去好幾國

- 起點是使用者住的城市。還沒設定時先用手機的時區猜,第一次建立旅程或在「我的 → 住在哪個城市」填好後就記住。**只存城市,不存住址,也不用定位權限。**旅伴看得到這趟旅程的出發城市,看不到別人的個人資料。
- 每趟旅程會自動放進三種路程:第一天離家、換城市那天移動、最後一天回家。訂票前的時間是照真實航線估的(有沒有直飛、要不要轉機),會寫明「還沒記錄機票」;記錄訂單後換成真的時間,取消或刪除訂單又會回到估的。
- 一趟最多 8 站,每站選住幾晚,最後一站住到回程那天。表單按「再加一站」、地球上選好城市按「加入這一站，再選下一站」,或一句話說「從高雄出發去東京和首爾」都可以。
- 翻譯、地圖、插座、入境規定、交通卡都照那一天(旅行模式是那一刻)人在哪個國家。
- AI 只排系統給的空檔,路程由系統補;排到人還在路上的時間會拿掉。
- 這一版之前建立的旅程沒有出發地,內容不會變;在「編輯旅程」填上「從哪裡出發」就會補上路程。

### 航班照現實排

- App 帶著一份全球航線快照(`data/routes.json`,2026 年 12 月)。每段先找直飛,沒有才找最順的轉機點,最多轉兩次,每次轉機算 2 小時 30 分。飛行時間去回分開算。
- 城市沒有機場就用附近的(花蓮 → 桃園),路程也算進去;不會要人越過邊境或海。飛不到會直接說。
- 往東飛過換日線(例:台北→舊金山)時,抵達的當地鐘點會比起飛還早。預設排晚上起飛、當地同一天傍晚到,那天只有搭機,景點從隔天開始。畫面同時寫出飛多久和當地幾點到。
- 抵達時間避開半夜。還沒到、在路上的時間不排景點;天數不夠飛到下一站會提醒。
- **使用者直接排的航班優先**:在畫布上拖動飛機那塊,或自己加一塊「飛機」交通,出門、去機場、進市區會跟著移,抵達時間照實際飛行時間重算。之後請 AI 重排,航班仍照使用者排的時間。
- 記錄的機票會檢查:填的時間飛不飛得到、轉機來不來得及、要不要換機場、票有沒有買到最後一站。
- 「請 AI 上網查目前的航班」會附來源。快照不知道哪幾天有飛、有沒有座位、票價,畫面上都會請使用者訂票前再確認。

更新快照:下載新的 `airline_routes.json`,執行 `node scripts/routes.mjs <檔案> <年-月>`。

### 住宿積木與出發前清單

- 請 AI 排好的行程,每晚會有一塊住宿積木,放在當天最後。最後一天、在飛機上過夜的那晚沒有。自己排的旅程在畫布按「排程 → 放進每晚住宿」。
- 記錄飯店訂單後,那幾晚的積木會換成飯店名稱與地址;取消訂單就換回來。使用者改過名稱或地址的積木,App 不會再動。
- 套用行程後先打開「出發前清單」,之後從排程畫布右上角或「行程」分頁再進去。清單有三塊:
  - **要訂的**:機票、車票、船票、住宿、門票、餐廳。每一項能帶去外部平台訂,或記錄訂單(日期先填好);已經訂的自動打勾,不用訂的可以標掉。App 不會代訂。
  - **沿途簽證與入境**:每個入境的國家,加上只轉機的。內容在 `lib/visa.ts`,只寫常見規定,ETIAS 與英國 ETA 是 2026 年 12 月查的;規定常變,**上架前和之後每一季要重新查一次**。可以請 AI 上網查,會附來源。
  - **出發物品**:證件類直接勾,其他到完整行李清單。
- 還有簽證沒確認,出發前 45 天和 21 天提醒;行李沒收完,出發前兩天晚上提醒。

### AI 記得的調整

請 AI 重排時,之前調整過的不用再說一次,也會照做:

- **說過的**:在草稿按「照這樣重排」的每一句,原文記在這趟旅程(最多 20 則)。從「問 AI」帶過來重排的,由 AI 整理成重點再記,提問和閒聊不記。新的要求推翻舊的,舊的那則會拿掉並告訴使用者。
- **親手改過的**:套用行程時記下當時的樣子(`trips.memo.base`),之後比對出使用者加了、移除了、改了時間的積木。航班延誤往後推、旅程縮短而移動的不算。
- **習慣**:在一則調整上按「每趟旅程都這樣」,或在「我的 → AI 記得的習慣」新增,之後每一趟都適用。只有自己看得到。

AI 沒照做時由 `lib/memory.ts` 補正:移除過的拿掉,加的和改過時間的放回原位,撞到時間的其他項目往後挪,挪不開才拿掉。只有這次明講要改的那一塊、或這次提到的那一天,才照 AI 的。放不進去的(例如人在飛機上)會列出來。說過的要求只有連上 AI 時才能照做;沒有 AI 的內建規則只照親手改過的。

每一項都能在草稿或「行程」分頁按「AI 記得 N 個調整」看到,按 × 就忘記。換目的地時,親手改過的紀錄會清掉,說過的保留。

### 多人共編

旅程頁右上角的「邀請旅伴」產生 10 個字的邀請碼,旅伴在「旅程」按「輸入邀請碼」加入。**要開啟雲端模式才能用**,單機模式只能看示範。

- 三種身分:建立的人(能刪除旅程、邀請、改權限、移除旅伴)、可以編輯、只能看。權限在資料庫擋(`0003_sharing.sql` 的 RLS),不是只把按鈕藏起來。
- 邀請碼 7 天過期、一趟最多 20 人、每人每小時最多試 20 次,可以隨時作廢。
- 「分享訂單與花費」預設打開,產生邀請碼之前會在旁邊說明:有訂位代號就能更改訂位。關掉後旅伴連資料都讀不到。
- 行李清單、護照、保險、出門前確認、AI 對話、票卡夾是每個人自己的,不共享。
- 即時同步:有人改了,資料庫的 `trip_ticks` 版本號加一,經由 Supabase Realtime 通知其他人重新讀取;連不上時每 20 秒問一次。跑 0003 時會自動把這張表加進 Realtime;到 Database → Publications → `supabase_realtime` 確認有 `trip_ticks`。
- 同時改同一塊積木、同一筆訂單或旅程資料時,只存各自改過的欄位;兩個人改同一格,後存的為準。
- 刪除帳號會一起刪掉自己建立的旅程,旅伴也看不到;離開或被移除不影響旅程本身。

### 使用教學與示範旅途

- 第一次打開:選語言 → 三頁說明(`app/welcome.tsx`),可以跳過。之後第一次走到首頁、旅程、畫布、旅行模式時,各出現一到兩個提示(`lib/Coach.tsx`),可以按「不用再提示」。「我的 → 再看一次使用教學」會全部重來。
- 示範旅途:12 幕,從一起排行程走到集合點名。劇本、時間與資料都在 `lib/demo/tour.ts`,想改順序、文字或加一幕,改 `SCENES` 就好。
- 示範期間資料來源整個換成記憶體裡的假資料,時鐘換成劇本裡的時間;不連網路、不排通知、不花 AI 次數,結束就消失。沒登入也能看。

### 票卡夾與感應乘車

- 登機證與票券的圖片只存在手機(`lib/passes.ts`、`lib/passFile.ts`),不上傳、不給 AI。刪除旅程或帳號時一起刪。
- 交通卡(悠遊卡、Suica 等)只能放在手機系統的錢包,第三方 App 不能代替它感應。App 只說明做法並帶使用者過去;各地說明在 `lib/transit.ts`,**會變動,請每半年核對一次並更新 `CHECKED`**。
- 要在 App 裡直接按「加入 Apple 錢包」,需要航空公司提供的 pkpass 檔或你自己的 Pass Type ID 憑證,這一版沒有做。

### 今日地圖

旅程期間,每天第一次打開 App 會先出現全螢幕地圖,依順序標出當天每一站,問「準備好了嗎?」。使用者可以在「我的」關掉。

- 手機版用系統的地圖(iPhone 是 Apple 地圖,Android 是 Google 地圖)。沒有標點但有地址的站,會用手機的地址服務補上位置(要先給過定位權限)。
- 網頁試用版不能載入外部地圖,改用 `public/maps/` 裡的街道資料自己畫,只有內建的六個城市有。要重新產生:`node scripts/streets.mjs <放 .pbf 的資料夾>`,來源寫在檔案開頭。
- 站與站之間畫的是直線,代表順序,不是實際路線。

### 語言

介面有繁中、英文、日文、韓文,第一次打開跟著手機語言,之後可以在「我的」切換。

- 原始碼裡的中文就是鍵值,對照表在 `data/locales/`。固定的字直接寫中文放進 `<Text>`(從 `lib/Txt.tsx` 匯入);有變數的句子寫成 tx`第 ${n} 天`,對照表的鍵是「第 {0} 天」;傳給系統的字用 `tr('…')`。
- 新增或修改文字後執行 `npm run strings`,會列出還沒翻的句子;`npm test` 也會檢查。
- 資料庫一律存中文的固定句型,顯示時才翻譯;使用者自己打的內容不會被改動。
- AI 的回答、提醒、Google 路線的說明會跟著介面語言。入境規定的查詢依語言假設護照(繁中 = 台灣、日文 = 日本、韓文 = 韓國,英文會列出幾個國家)。
- 手機要權限時的說明在 `data/permissions/`。
- **英日韓文由 AI 翻譯,上架前請找母語者看過。**

### 地圖金鑰

- iPhone:用 Apple 地圖,不用金鑰。
- Android:到 Google Cloud 開啟 Maps SDK for Android,把金鑰填進 `app.json` 的 `androidGoogleMapsApiKey`,並限制只給你的 App 使用。用 Expo Go 測試時不需要。

選填:`CLAUDE_MODEL`(預設 `claude-sonnet-5-6`)、`.env` 的 `EXPO_PUBLIC_PRIVACY_URL`(隱私權政策網址)。

**金鑰安全**:`ANTHROPIC_API_KEY` 只能放在 Supabase secrets,不要寫進 `.env` 或程式碼。

## 功能在哪裡

| 想改什麼 | 檔案 |
|---|---|
| 背景的地球(大小、位置、每頁多淡、轉多快) | `lib/GlobeView.tsx` 的 `GlobeHost`、`SHOW` |
| 地球上的主要城市與地標(38 個,自己畫的圖形) | `lib/landmarks.ts` 的 `LIST`;排前面的優先顯示 |
| 放大後的精細海岸線與國界:幾倍用哪一級、怎麼畫 | `lib/shapes.ts` 的 `LEVELS`;資料在 `public/shapes/`,產生方式在 `scripts/shapes/run.sh` |
| 地球可以縮放的範圍、幾倍以上出現圖釘 | `lib/GlobeView.tsx` 的 `MIN`、`MAX`、`PIN` |
| 立體地球的顏色、光線、大氣、國界濃淡 | `lib/earth.ts` 的著色器(手機、網頁共用);手機載入在 `lib/EarthGL.tsx`、網頁在 `lib/EarthGL.web.tsx` |
| 平面版地球(備援)的全彩配色、每個國家屬於哪一種顏色 | `lib/hue.ts`;動畫多長在 `lib/GlobeView.tsx` 的 `BLOOM`、`FADE` |
| 「探索」的地球:轉動、點選、圖釘、出發 | `lib/GlobeView.tsx` 的 `GlobeFront`、`app/(tabs)/explore.tsx`、計算在 `lib/globe.ts` |
| 旅行模式的主畫面 | `app/trip/live.tsx`、每天的步驟在 `lib/journey.ts` |
| 航班、導航、餐廳、飯店、景點畫面 | `lib/live/` 裡的 `FlightView`、`NavView`、`FoodView`、`HotelView`、`StopView` |
| 即時翻譯與給店員看的卡片 | `lib/live/Translate.tsx`、不用網路的常用句在 `lib/locale.ts` |
| 今日大地圖 | `app/trip/today.tsx`、哪些站與何時跳出在 `lib/today.ts`、地圖在 `lib/live/BigMap.tsx`(網頁版 `BigMap.web.tsx`) |
| 離家、換城市、回家:怎麼估時間、搭什麼、放哪些積木 | `lib/trek.ts` |
| 好幾站的算法(第幾天在哪一站)、旅程名稱 | `supabase/functions/_shared/route.ts` |
| 還沒訂票那段路的畫面 | `lib/live/LegView.tsx` |
| 表單裡的幾晚、路線那一排 | `lib/RouteBits.tsx` |
| 找航線:直飛、轉機、附近的機場 | `lib/air.ts` |
| 航班哪裡不合理、畫面上的說法 | `lib/airCheck.ts` |
| 告訴 AI 路上實際怎麼走 | `lib/ways.ts` |
| 怎麼飛的卡片、上網查航班 | `lib/FlyCheck.tsx` |
| 住宿積木:哪幾晚、放哪裡、換成飯店 | `lib/stay.ts` |
| 出發前清單 | `app/trip/checklist.tsx`、要訂哪些在 `lib/checklist.ts`、簽證在 `lib/visa.ts` |
| 旅程總覽的路線、每日行程、一句話請 AI 改 | `lib/components/` 的 `RouteTimeline`、`DayPlan`、`AskEdit`;資料在 `lib/tripRoute.ts`、`lib/planDiff.ts` |
| 還沒訂的住宿在旅行模式的畫面 | `lib/live/StayView.tsx` |
| AI 記得什麼:比對、清單、給 AI 看的那段文字 | `supabase/functions/_shared/memory.ts` |
| AI 沒照做時怎麼補正 | `lib/memory.ts` |
| 「AI 記得的調整」卡片 | `lib/MemoryCard.tsx` |
| 一鍵順路的規則 | `lib/smooth.ts` |
| 行李清單的內容 | `lib/packing.ts` |
| 語言與翻譯 | `lib/i18n.ts`、`data/locales/`、地名在 `data/names.json` |
| 示範旅途(一幕一幕) | `lib/demo/tour.ts`、操作列 `lib/demo/DemoBar.tsx` |
| 放進「旅程」的示範資料 | `lib/sample.ts` |
| 旅伴面板、邀請、加入 | `lib/TeamSheet.tsx`、`app/join.tsx`、同步在 `lib/team.tsx` |
| 「誰改了什麼」的說法 | `lib/acts.ts` |
| 同時修改時怎麼合併 | `lib/merge.ts` |
| 歡迎頁與提示 | `app/welcome.tsx`、`lib/Coach.tsx`、`lib/hello.ts` |
| 票卡夾、出示條碼、感應乘車說明 | `lib/live/PassSheet.tsx`、`lib/passes.ts`、`lib/transit.ts` |
| 旅行模式的後端與提示詞 | `supabase/functions/travel/`、`_shared/travel.ts` |
| 下一步的順序與出現時機 | `lib/missions.ts` |
| 提醒時間與文字 | `lib/reminders.ts` |
| AI 的說話方式與規則 | `supabase/functions/_shared/prompts.ts` |
| 旅行社推薦條件(便宜 3%、需求符合可貴 15%) | `lib/agencyMatch.ts` |
| 內建景點 | `data/places.ts` |
| 積木的種類、顏色、說明 | `lib/meta.ts` |
| 整個 App 的配色 | `lib/ui.tsx` 最上面的 `LIGHT`、地圖在 `lib/live/mapStyle.ts` |
| 吸附、讓位、疊在一起移動的規則 | `lib/canvas.ts` |
| 收回(上一步)與存檔 | `lib/canvasOps.ts` |
| 航班延誤時順延的規則 | `lib/flow.ts` 的 `cascade` |
| 排程畫布、拖動與動畫 | `app/trip/canvas.tsx` |
| 積木外形 | `lib/Brick.tsx` |
| 每種積木的編輯欄位 | `app/trip/item.tsx` |
| 外部預訂連結(之後換成聯盟連結) | `lib/links.ts` |
| 顏色與元件 | `lib/ui.tsx` |
| 資料存取(單機 / 雲端) | `lib/repo.ts` |

## 旅行社資料由你維護

在 Supabase 後台編輯 `agencies`、`agency_offers`、`price_refs`。`verified` 要人工查證註冊編號後才打開;方案 45 天、行情 180 天沒更新就自動不採用。
使用者送出的需求在 `agency_leads`,**系統不會自動寄給旅行社,要由你轉交**。
`supabase/seed_demo.sql` 是虛構資料,只能用在測試專案。

## 測試

```bash
npm run typecheck
npm test            # 核心邏輯
npm run strings     # 還沒翻譯的句子
npm run test:db     # 資料庫權限(需要本機 PostgreSQL 15+)
npm run build:preview  # 產生單頁網頁試用版 preview/
```

## 上架前一定要做

- 實機測試旅行模式:邊走邊導航的定位、語音、相機拍菜單、登機前 10 分鐘的通知、出示登機證時螢幕調亮(這些沒有在實體手機上驗證過)
- 實機看一次今日地圖:標記、縮放、第一次打開會不會跳出;四種語言各切換一次
- 用兩支手機、兩個帳號測多人共編:一起拖積木、關掉其中一支的網路再打開、改權限、移除(只在本機的模擬環境驗證過,沒有接過真正的 Supabase)
- 用真的金鑰各查一次:路線、餐廳照片、推薦餐點、菜單翻譯
- 實機測試積木拖動、震動回饋、地圖標點、定位權限(這些沒有在實體手機上驗證過)
- `app.json` 的 `com.yourname.travelos` 換成你自己的識別碼(上架後不能改)
- 在實體 iPhone 與 Android 上測:通知、鍵盤、返回手勢
- 隱私權政策要寫到:旅伴看得到名字、共編的行程、改了什麼,以及(有分享時)訂單與花費
- 隱私權政策頁面、商店截圖與說明、App 圖示確認
- `npx eas-cli build` 雲端打包、送 TestFlight 與 Google Play 內部測試
- 涉及代收款、代售旅遊商品或媒合收費前,先確認旅行業相關法規

## 這一版沒有的功能

App 關閉時的航班變動推播(目前要開著 App 才會更新)、App 關閉後的背景導航、離線地圖、購票與叫車、天氣、App 內訂購付款、訂單信自動匯入、用連結直接加入旅程(目前是輸入邀請碼;要做成網址需要你自己的網域與 Universal Links / App Links)、分帳、社群與優惠券、電子票券 QR Code、旅行社後台。

## 資料來源與授權

- 地球輪廓、城市、機場:Natural Earth(公有領域),放在 `data/world.json`、`cities.json`、`airports.json`。國界是簡化過的示意,不代表任何立場。
- **航線快照 `data/routes.json`:來自 [Jonty/airline-route-data](https://github.com/Jonty/airline-route-data),作者沒有標示授權。上架前要先取得同意,或換成有授權的資料再重跑 `scripts/routes.mjs`。**只有這一個檔案用到,換掉不影響其他程式。
- 網頁試用版的街道:© OpenStreetMap 貢獻者,ODbL 授權,資料是 2020 年 5 月的版本,放在 `public/maps/`。畫面上的「© OpenStreetMap」標示不能拿掉。手機版沒有用到。
- 城市與國家的英日韓文名稱:Natural Earth,部分景點手動補上。
- 立體地球:衛星影像是 NASA Blue Marble Next Generation(含地形與海底地形,公有領域),存成 `public/earth/day.jpg`;`public/earth/data.jpg` 是我們自己算的,紅色是海、綠色是地形明暗、藍色是國界。兩張都是 4096×2048。手機用 `expo-gl` 畫,加了 `expo-gl` 與 `expo-asset` 兩個套件,**更新後要重新 `npm install`**。顯示晶片不支援、圖載不到或中途斷掉時,自動換回原本的平面版。**還沒在實體手機上測過。**
- 放大後的海岸線與國界:OpenStreetMap 資料(ODbL,取自 npm 的 `@geo-maps/countries-land-100m`,2017 年版),簡化成三級、切成 162 個檔案,共約 12 MB。網頁放大到哪裡才載入哪裡;手機包在 App 裡,用到才執行。放大時畫面左上標「© OpenStreetMap」,「我的 → 照片來源與授權」也有說明。**這份資料要保留出處;如果公開散布改過的資料,也要用 ODbL。** 邊界僅供參考,不代表立場。
- 交通工具照片:只有日本、台灣、韓國、香港、英國有,都是當地的車,放在 `public/rides/`,來自 Wikimedia Commons,授權同樣可以商用。是示意照片,不是使用者要搭的那一班。其他國家、還有這幾區沒有照片的交通工具,照舊畫圖示。要加地區:放圖檔,改 `data/ridePhotos.ts`(含 `REGIONS`)與 `lib/rideImages.ts`。
- 目的地照片:30 個城市內建在 `public/photos/`,來自 Wikimedia Commons,都是 CC BY、CC BY-SA、CC0 或公有領域。圖上標作者,授權與原圖連結在「我的 → 照片來源與授權」,出處記在 `data/cityPhotos.ts`。換照片時這個檔案、`lib/cityImages.ts` 和圖檔要一起改。其他城市用到時才上網找,**不是逐張看過的**,找不到就用插圖。
- 餐點示意照片:Wikimedia Commons,只用 CC、公有領域授權,畫面上會標作者與授權。
- 路線與餐廳照片:Google Maps Platform。飛機照片與航班:AeroDataBox。
