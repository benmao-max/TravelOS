// 餐點示意照片:維基共享資源,免金鑰。每張都有授權條件,作者與授權要一起顯示。
export type Pic = { url: string; by: string; license: string; page: string };
const memo = new Map<string, Promise<Pic | null>>(), plain = (s: unknown) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** 從維基共享資源的回應挑出第一張可用的照片 */
export function pickPic(j: any): Pic | null {
  const list = Object.values(j?.query?.pages ?? {}).sort((a: any, b: any) => (a.index ?? 99) - (b.index ?? 99)) as any[];
  for (const p of list) { const i = p.imageinfo?.[0], m = i?.extmetadata ?? {}, lic = plain(m.LicenseShortName?.value), url = i?.thumburl; if (!/^https:\/\//.test(url ?? '') || !/\.(jpe?g|png|webp)$/i.test(p.title ?? '') || !/^(CC|Public domain|PD|No restrictions)/i.test(lic) || /NC|ND/.test(lic) || (i.width ?? 0) < 500) continue; return { url, by: plain(m.Artist?.value).slice(0, 60) || '作者不詳', license: lic, page: /^https:/.test(i.descriptionurl ?? '') ? i.descriptionurl : 'https://commons.wikimedia.org' }; }
  return null;
}
export function dishPic(q: string | null): Promise<Pic | null> {
  if (!q) return Promise.resolve(null); let p = memo.get(q);
  if (!p) { p = fetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=720`, { headers: { 'Api-User-Agent': 'TravelOS/1.0 (trip planner app)' } }).then((r) => (r.ok ? r.json() : null)).then(pickPic).catch(() => null); memo.set(q, p); }
  return p;
}
