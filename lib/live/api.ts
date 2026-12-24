// 旅行模式的資料來源:雲端函式 → 試用版的 Claude → 手機內建。畫面會標示資料是哪裡來的。
import { lang, tr, tx } from '../i18n.ts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { withLang } from '@core/prompts.ts';
import { cleanDishes, cleanMenu, cleanSaid, dishesPrompt, airPrompt, entryPrompt, menuPrompt, sayPrompt, type Dishes, type Menu, type PlaceInfo, type Route, type Said, type Src } from '@core/travel.ts';
import type { Mode3 } from '@core/types.ts';
import { findCity } from '@/data/places.ts';
import { askPage, pageCan } from '../ai';
import type { LL } from '../globe.ts';
import type { Stop } from '../journey.ts';
import { phrases, spoken, type Tongue } from '../locale.ts';
import { roughRoute, straightRoute } from '../nav.ts';
import { demoOn } from '../demo/state.ts';
import { online, supabase } from '../supabase';

async function cloud<T>(body: object): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('travel', { body: { ...body, ui: lang() } });
  if (error) { const x = await (error as any).context?.json?.().catch(() => null); throw Object.assign(new Error(x?.error ?? '連線失敗，請檢查網路後再試'), { code: x?.code }); }
  return data as T;
}
const missing = new Set<string>(); // 後端還沒設定金鑰的項目,這次開啟期間不再問
const setup = (e: any, k: string) => { if (e?.code === 'not_configured') missing.add(k); return e?.code === 'not_configured'; };

/** 路線。查不到就只給方向和直線距離。retry:等一下再試可能會有 */
export async function getRoute(from: LL, to: Stop, mode: Mode3, city: string, demo: boolean): Promise<{ route: Route | null; why: string | null; retry: boolean }> {
  const at = to.lat !== null && to.lng !== null ? { lat: to.lat, lng: to.lng } : null; if (demo && at) return { route: roughRoute(from, at, mode), why: null, retry: false };
  const rough = at ? straightRoute(from, at, mode) : null, lost = at ? null : to.away ? '還不知道是哪個機場，先用 Google 地圖查' : '這個地點還沒標在地圖上';
  if (!online()) return { route: rough, why: lost, retry: false };
  if (missing.has('maps')) return { route: rough, why: lost ?? '還沒設定路線資料', retry: false };
  if (!at && to.away) return { route: null, why: lost, retry: false }; // 只有「機場」兩個字,查了會導到別的機場
  try { return { route: await cloud<Route>({ action: 'route', from: { lat: from.lat, lng: from.lng }, to: at, name: (to.address || to.name).slice(0, 80), city, mode }), why: null, retry: false }; }
  catch (e: any) { return { route: rough, why: setup(e, 'maps') ? '還沒設定路線資料' : e.message, retry: !['not_configured', 'no_route', 'limit'].includes(e.code) }; }
}
const seen = new Map<string, { at: number; v: Promise<PlaceInfo | null> }>(); // 同一家店半小時內不重複查(照片網址會過期,不長存)
export function getPlace(s: Stop, city: string, t: Tongue): Promise<PlaceInfo | null> {
  if (!online() || missing.has('maps') || s.away) return Promise.resolve(null); const k = [s.name, s.address, city, t.code, lang()].join('|'), had = seen.get(k); if (had && Date.now() - had.at < 18e5) return had.v;
  const v = cloud<PlaceInfo>({ action: 'place', name: s.name, city, address: s.address, to: s.lat !== null ? { lat: s.lat, lng: s.lng } : null, lang: t.code }).catch((e) => { if (!setup(e, 'maps') && !['no_place', 'limit'].includes(e.code)) seen.delete(k); return null; }); seen.set(k, { at: Date.now(), v }); return v;
}

const KEY = 'travelos.dishes.', DAY = 864e5;
export async function savedDishes(k: string): Promise<Dishes | null> { try { const x = JSON.parse((await AsyncStorage.getItem(KEY + lang() + k)) ?? 'null'); return x && Date.now() - x.at < 14 * DAY ? x.v : null; } catch { return null; } }
const LOCAL: Record<string, string> = { 壽司: '寿司', 拉麵: 'ラーメン', 湯豆腐: '湯豆腐', 抹茶甜點: '抹茶スイーツ', 京料理: '京料理', 章魚燒: 'たこ焼き', 大阪燒: 'お好み焼き', 串炸: '串カツ', 烤肉: '고기구이', 部隊鍋: '부대찌개', 韓式炸雞: '치킨', 船麵: 'ก๋วยเตี๋ยวเรือ', 泰式炒河粉: 'ผัดไทย', 芒果糯米: 'ข้าวเหนียวมะม่วง' };
/** 不用 AI 也有的內容:這個城市的代表餐點 */
export function cityDishes(city: string): Dishes | null {
  const f = findCity(city)?.food; if (!f) return null; const art = (n: string): Dishes['dishes'][number]['art'] => (/麵|粉/.test(n) ? 'noodle' : /壽司|生魚/.test(n) ? 'sushi' : /鍋|湯/.test(n) ? 'hotpot' : /甜|抹茶|糯米/.test(n) ? 'dessert' : /炸|串|捲/.test(n) ? 'fried' : /烤|燒/.test(n) ? 'grill' : /海|蝦|魚/.test(n) ? 'seafood' : 'rice');
  return { dishes: f.split('、').filter((zh) => zh !== '居酒屋').map((zh) => ({ zh, local: LOCAL[zh] ?? null, why: tx`${findCity(city)!.name}常見的代表餐點`, price: null, art: art(zh), photo: null, url: null })), note: null, sources: [], from: 'city' };
}
export async function getDishes(k: string, s: Stop, city: string): Promise<Dishes> {
  let v: Dishes;
  if (online()) v = await cloud<Dishes>({ action: 'dishes', name: s.name, city, address: s.address });
  else { const c = await pageCan(); if (!c.ai) { const x = cityDishes(city); if (!x) throw new Error('目前沒有連上 AI，查不到推薦餐點'); return x; } const r = await askPage(withLang(dishesPrompt(s.name, city, s.address), lang()), c.search ? { webSearch: true } : {}); v = cleanDishes(r.text, r.sources, c.search); }
  AsyncStorage.setItem(KEY + lang() + k, JSON.stringify({ at: Date.now(), v })).catch(() => {}); return v;
}
export type Photo = { base64: string; type: string; blob?: Blob };
export async function readMenu(p: Photo): Promise<Menu> {
  if (online()) return cloud<Menu>({ action: 'menu', image: p.base64, type: p.type });
  const c = await pageCan(); if (!c.images || !p.blob) throw new Error('這個畫面目前不能看照片，可以改用打字翻譯');
  return cleanMenu((await askPage(withLang(menuPrompt('', p.type), lang()), { images: [p.blob] })).text);
}
export async function translate(text: string, t: Tongue): Promise<Said> {
  const known = spoken(t) === t ? phrases(t).find((x) => x.zh === text || tr(x.zh) === text) : null; if (known) return { local: known.local, read: known.read ?? null };
  if (online()) return cloud<Said>({ action: 'say', text, lang_name: t.name, lang: t.code });
  if (!(await pageCan()).ai) throw new Error(demoOn() ? '示範旅途不連網路，只能用下面的常用句' : '目前沒有連上 AI，只能用下面的常用句'); return cleanSaid((await askPage(withLang(sayPrompt(text, t.name), lang()))).text);
}
export async function entryRules(country: string, date: string | null, pass = false): Promise<{ text: string; sources: Src[] }> {
  if (online()) return cloud({ action: 'entry', city: country, date, pass });
  const c = await pageCan(); if (!c.ai || !c.search) throw new Error(demoOn() ? '示範旅途不連網路，正式使用時會查給你' : '這個畫面目前不能上網查，請到外交部網站確認'); const r = await askPage(withLang(entryPrompt(country, date, lang(), pass), lang()), { webSearch: true }); if (!r.sources.length) throw new Error('沒有查到官方資料，請直接看外交部網站'); return r;
}
/** 上網查這一段目前怎麼飛 */
export async function flightsNow(from: string, to: string, date: string | null): Promise<{ text: string; sources: Src[] }> {
  if (online()) return cloud({ action: 'air', city: from, name: to, date });
  const c = await pageCan(); if (!c.ai || !c.search) throw new Error(demoOn() ? '示範旅途不連網路，正式使用時會查給你' : '這個畫面目前不能上網查，請到航空公司網站確認'); const r = await askPage(withLang(airPrompt(from, to, date), lang()), { webSearch: true }); if (!r.sources.length) throw new Error('沒有查到航班資料，請直接看航空公司網站'); return r;
}
export const canAsk = async () => !!online() || (await pageCan()).ai;
