// 票卡圖片存成 App 自己的檔案,其他 App 看不到。只記檔名:iOS 更新 App 後資料夾路徑會變
import { Directory, File, Paths } from 'expo-file-system';
const dir = () => { const d = new Directory(Paths.document, 'passes'); if (!d.exists) d.create({ intermediates: true, idempotent: true }); return d; };
export async function keepFile(id: string, pic: { uri: string }) { const f = new File(dir(), `${id}.jpg`); await new File(pic.uri).copy(f); return `${id}.jpg`; }
export async function dropFile(name: string) { const f = new File(Paths.document, 'passes', name); if (f.exists) f.delete(); }
export const uriOf = (name: string) => new File(Paths.document, 'passes', name).uri;
