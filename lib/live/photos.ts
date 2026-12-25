// 餐點與目的地的示意照片:維基共享資源,免金鑰。每張都有授權條件,作者與授權要一起顯示。
export type Pic = { url: string; by: string; license: string; page: string };
const memo = new Map<string, Promise<Pic | null>>(), plain = (s: unknown) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** 從維基共享資源的回應挑出第一張可用的照片 */
export function pickPic(j: any, wide = false): Pic | null {
  const list = Object.values(j?.query?.pages ?? {}).sort((a: any, b: any) => (a.index ?? 99) - (b.index ?? 99)) as any[];
  for (const p of list) { const i = p.imageinfo?.[0], m = i?.extmetadata ?? {}, lic = plain(m.LicenseShortName?.value), url = i?.thumburl; if (!/^https:\/\//.test(url ?? '') || !/\.(jpe?g|png|webp)$/i.test(p.title ?? '') || !/^(CC|Public domain|PD|No restrictions)/i.test(lic) || /NC|ND/.test(lic) || (i.width ?? 0) < 500 || (wide && (!((i.width ?? 0) >= (i.height ?? 0) * 1.25) || /\b(map|flag|logo|seal|coat of arms|diagram|poster)\b/i.test(p.title ?? '')))) continue; return { url, by: plain(m.Artist?.value).slice(0, 60) || '作者不詳', license: lic, page: /^https:/.test(i.descriptionurl ?? '') ? i.descriptionurl : 'https://commons.wikimedia.org' }; }
  return null;
}
export function dishPic(q: string | null): Promise<Pic | null> {
  if (!q) return Promise.resolve(null); let p = memo.get(q);
  if (!p) { p = fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=720`, { headers: { 'Api-User-Agent': 'TravelOS/1.0 (trip planner app)' } }).then((r) => (r.ok ? r.json() : null)).then((j) => pickPic(j)).catch(() => null); memo.set(q, p); }
  return p;
}

// 目的地照片。看過確認的固定用那一張(東京是新宿高樓與富士山),其他用「城市英文名 + skyline」去找:先找社群評過的優質照片,沒有才放寬,只收橫的
const FIXED: Record<string, string> = { 東京: 'File:Skyscrapers of Shinjuku 2009 January.jpg' };
/** zh 是中文城市名,en 是英文名;沒有英文名就不找,用插圖 */
export function cityPic(zh: string, en: string | null): Promise<Pic | null> {
  const id = `city:${zh}`; let p = memo.get(id); if (p) return p; if (!FIXED[zh] && !en) return Promise.resolve(null);
  const find = (q: string) => `generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=${encodeURIComponent(q)}`, get = (what: string) => fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&${what}&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=900`, { headers: { 'Api-User-Agent': 'TravelOS/1.0 (trip planner app)' } }).then((r) => (r.ok ? r.json() : null)).then((j) => pickPic(j, true)).catch(() => null);
  p = FIXED[zh] ? get(`titles=${encodeURIComponent(FIXED[zh])}`) : get(find(`${en} skyline filetype:bitmap incategory:"Quality images"`)).then((x) => x ?? get(find(`${en} skyline filetype:bitmap`)));
  memo.set(id, p); return p;
}
