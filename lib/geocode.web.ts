// 網頁試用版沒有地址服務:只能用內建景點、貼座標或在示意地圖上標點。
export type Hit = { name: string; lat: number; lng: number };
export const canLocate = false;
export async function searchAddress(_q: string): Promise<Hit[]> { return []; }
export async function describe(_lat: number, _lng: number): Promise<string | null> { return null; }
export async function here(): Promise<{ lat: number; lng: number }> { throw new Error('試用版不能讀取目前位置'); }
export async function quietly(_q: string): Promise<{ lat: number; lng: number } | null> { return null; }
