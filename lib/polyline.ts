/** Google 編碼折線的解碼(路線、地球輪廓共用)。回傳 [緯度, 經度] 交錯排列 */
export function decode(s: string, f = 1e5): number[] {
  const out: number[] = []; let i = 0, a = 0, b = 0;
  const next = () => { let r = 0, k = 0, c = 0; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32 && i < s.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { a += next(); b += next(); out.push(a / f, b / f); }
  return out;
}
export function encode(p: [number, number][], f = 1e5): string {
  let o = '', a = 0, b = 0; const put = (n: number) => { let v = n < 0 ? ~(n << 1) : n << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); };
  for (const [y, x] of p) { const q = Math.round(y * f), r = Math.round(x * f); put(q - a); put(r - b); a = q; b = r; } return o;
}
