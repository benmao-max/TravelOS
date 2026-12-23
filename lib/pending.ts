// 進行中的 AI 提問。放在畫面之外,離開對話再回來時仍看得到「正在回答」。
const wait = new Map<string, string>(), subs = new Set<(id: string) => void>();
export const pendingOf = (id: string) => wait.get(id) ?? null;
export function setPending(id: string, q: string | null) { q === null ? wait.delete(id) : wait.set(id, q); subs.forEach((f) => f(id)); }
export function onPending(f: (id: string) => void) { subs.add(f); return () => { subs.delete(f); }; }
