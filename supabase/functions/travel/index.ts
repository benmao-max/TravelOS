// 旅行模式的後端:路線、店家照片、推薦餐點、菜單翻譯、口譯、入境須知。金鑰只留在這裡,不會進到 App。
import { adminClient, AiError, askClaude, cors, getUser, json, userClient } from '../_shared/server.ts';
import { isLang, withLang } from '../_shared/prompts.ts';
import type { Lang } from '../_shared/dates.ts';
import { airPrompt, cleanDishes, cleanMenu, cleanSaid, dishesPrompt, entryPrompt, GMODE, menuPrompt, parsePlace, parseRoute, PLACE_FIELDS, ROUTE_FIELDS, sayPrompt } from '../_shared/travel.ts';

const GOOGLE = { zh: 'zh-TW', en: 'en', ja: 'ja', ko: 'ko' };
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const point = (p: any) => (typeof p?.lat === 'number' && typeof p?.lng === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? { latitude: p.lat, longitude: p.lng } : null);
const env = (k: string, d: string) => Number(Deno.env.get(k) ?? d);
class Say extends Error { constructor(m: string, public status = 422, public code?: string) { super(m); } }

async function google(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) { console.error('google', r.status, (await r.text()).slice(0, 300)); throw new Say('地圖資料暫時無法使用，請稍後再試', 502, 'upstream'); }
  return r.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let refund: (() => PromiseLike<unknown>) | null = null;
  try {
    const user = await getUser(req, userClient(req)); if (!user) return json({ error: '請重新登入' }, 401);
    if (Number(req.headers.get('content-length') ?? 0) > 6_000_000) return json({ error: '照片太大，請靠近一點重拍' }, 413);
    const q = await req.json().catch(() => null), a = q?.action, maps = a === 'route' || a === 'place';
    if (!maps && !['dishes', 'menu', 'say', 'entry', 'air'].includes(a)) return json({ error: '要求格式錯誤' }, 400);
    const key = Deno.env.get('GOOGLE_MAPS_SERVER_KEY') ?? ''; if (maps && !key) return json({ error: '還沒設定地圖資料來源', code: 'not_configured' }, 501);

    // 先檢查內容,再扣次數
    const from = point(q.from), to = point(q.to), name = text(q.name, 80), city = text(q.city, 40), said = text(q.text, 300), lang = /^[a-z]{2}(-[A-Z]{2})?$/.test(q.lang) ? q.lang : 'en', langName = text(q.lang_name, 20) || '英文';
    if (a === 'route' && (!from || (!to && !name) || !Object.hasOwn(GMODE, String(q.mode)))) return json({ error: '缺少起點或終點' }, 400);
    if ((a === 'place' || a === 'dishes') && !name) return json({ error: '缺少店名' }, 400);
    if (a === 'say' && !said) return json({ error: '請輸入要說的話' }, 400);
    if (a === 'air' && (!city || !name)) return json({ error: '缺少出發地或目的地' }, 400);
    if (a === 'entry' && !city) return json({ error: '缺少國家' }, 400);
    if (a === 'menu' && (typeof q.image !== 'string' || q.image.length < 100 || q.image.length > 5_600_000 || !/^[A-Za-z0-9+/=]+$/.test(q.image.slice(0, 200)) || !['image/jpeg', 'image/png', 'image/webp'].includes(q.type))) return json({ error: '照片讀不到，請重拍一次' }, 400);

    const ui: Lang = isLang(q.ui) ? q.ui : 'zh'; // 使用者的介面語言
    const admin = adminClient(), kind = maps ? 'maps' : 'live', n = { route: 1, place: 4, dishes: 3, entry: 3, air: 3, menu: 2, say: 1 }[a as string]!, rpc = async (fn: string, args: object) => { const r = await admin.rpc(fn, args); if (r.error) throw r.error; return r.data; };
    // 一家店要向 Google 問四次、推薦餐點會上網查好幾次:照實際花費扣,個人與全站都有上限
    const ok = await rpc('spend', { p_user: user.id, p_kind: kind, p_n: n, p_user_limit: maps ? env('MAPS_DAILY_LIMIT', '200') : env('LIVE_DAILY_LIMIT', '90'), p_total_limit: maps ? env('MAPS_TOTAL_LIMIT', '2000') : env('LIVE_TOTAL_LIMIT', '3000') });
    if (ok !== 'ok') return json({ error: maps ? (ok === 'user' ? '今天的路線查詢次數已用完，請改用 Google 地圖' : '今天的路線查詢量已滿，請改用 Google 地圖') : ok === 'user' ? '今天的翻譯與推薦次數已用完，明天會重新計算' : '今天使用的人太多，翻譯與推薦暫停到明天', code: 'limit' }, 429);
    refund = () => admin.rpc('unspend', { p_user: user.id, p_kind: kind, p_n: n });

    if (a === 'route') {
      const mode = GMODE[q.mode as keyof typeof GMODE], j = await google('https://routes.googleapis.com/directions/v2:computeRoutes', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'x-goog-fieldmask': ROUTE_FIELDS },
        body: JSON.stringify({ origin: { location: { latLng: from } }, destination: to ? { location: { latLng: to } } : { address: `${city} ${name}`.trim() }, travelMode: mode, languageCode: GOOGLE[ui], units: 'METRIC', ...(mode === 'DRIVE' ? { routingPreference: 'TRAFFIC_AWARE' } : {}) }) });
      const r = parseRoute(j, q.mode); if (!r) throw new Say(mode === 'TRANSIT' ? '這一帶查不到大眾運輸路線，請用 Google 地圖看轉乘' : '查不到這段路線', 404, 'no_route');
      return json(r);
    }
    if (a === 'place') {
      const head = { 'content-type': 'application/json', 'x-goog-api-key': key };
      const j = await google('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { ...head, 'x-goog-fieldmask': PLACE_FIELDS }, body: JSON.stringify({ textQuery: `${name} ${text(q.address, 120) || city}`.trim(), languageCode: GOOGLE[ui], pageSize: 1, ...(to ? { locationBias: { circle: { center: to, radius: 2000 } } } : {}) }) });
      const p = j.places?.[0]; if (!p) throw new Say('Google 地圖上找不到這個地點', 404, 'no_place');
      const [photos, local] = await Promise.all([
        Promise.all((p.photos ?? []).slice(0, 2).map(async (x: any) => { try { const m = await google(`https://places.googleapis.com/v1/${x.name}/media?maxWidthPx=900&skipHttpRedirect=true&key=${key}`); const w = x.authorAttributions?.[0]; return /^https:\/\//.test(m.photoUri ?? '') ? { url: m.photoUri, by: text(w?.displayName, 60) || null, page: /^(https:)?\/\//.test(w?.uri ?? '') ? (w.uri.startsWith('//') ? 'https:' + w.uri : w.uri) : null } : null; } catch { return null; } })),
        google(`https://places.googleapis.com/v1/places/${encodeURIComponent(p.id)}?languageCode=${lang}`, { headers: { ...head, 'x-goog-fieldmask': 'displayName,formattedAddress' } }).catch(() => null)]);
      return json(parsePlace(p, photos.filter((x): x is NonNullable<typeof x> => !!x), local));
    }
    if (a === 'dishes') { const r = await askClaude(withLang(dishesPrompt(name, city, text(q.address, 120) || null), ui), 4); return json(cleanDishes(r.text, r.sources, true)); }
    if (a === 'menu') return json(cleanMenu((await askClaude(withLang(menuPrompt(q.image, q.type), ui))).text));
    if (a === 'say') return json(cleanSaid((await askClaude(withLang(sayPrompt(said, langName), ui))).text));
    const day = /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : null;
    if (a === 'air') { const r = await askClaude(withLang(airPrompt(city, name, day), ui), 4); if (!r.sources.length) throw new Say('沒有查到航班資料，請直接看航空公司網站', 502, 'no_source'); return json({ text: r.text.slice(0, 1500), sources: r.sources.slice(0, 6) }); }
    const r = await askClaude(withLang(entryPrompt(city, day, ui, q.pass === true), ui), 4); if (!r.sources.length) throw new Say('沒有查到官方資料，請直接看外交部網站', 502, 'no_source'); return json({ text: r.text.slice(0, 1500), sources: r.sources.slice(0, 6) });
  } catch (e) {
    if (e instanceof Say) { if (e.status >= 500 && refund) await refund(); return json({ error: e.message, code: e.code }, e.status); }
    console.error(e); if (refund && ((e instanceof AiError && e.refund) || (e as Error).name === 'TimeoutError')) await refund();
    const known = e instanceof AiError || (e instanceof Error && e.message.startsWith('AI '));
    return json({ error: known ? (e as Error).message : (e as Error).name === 'TimeoutError' ? '地圖資料回應太久，請再試一次' : '系統忙碌，請稍後再試' }, 502);
  }
});
