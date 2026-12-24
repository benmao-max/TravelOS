// AI 來源依序：雲端函式 → 網頁試用版的 Claude → 裝置內建規則。
// 呼叫端會拿到 source，畫面據此誠實標示是不是 AI 產生的。
import { lang, tr, tx } from './i18n.ts';
import { Platform } from 'react-native';
import { todayStr, tripDays } from '@core/dates.ts';
import { chatPrompt, guidePrompt, parsePrompt, planPrompt, withLang, type Prompt } from '@core/prompts.ts';
import { cleanDraft, cleanPlan, extractJson } from '@core/validate.ts';
import type { Bundle, Message, Plan, TripDraft } from '@core/types.ts';
import { guideOf, type Mission } from './missions';
import { parseOffline, saysDay } from './parse';
import { handsOf } from '@core/memory.ts';
import { waysText } from './ways.ts';
import { freeDays } from './free.ts';
import { keepHands, missing } from './memory.ts';
import { planOffline } from './planner';
import { addStays } from './stay.ts';
import { addTreks } from './trek.ts';
import { demoOn } from './demo/state';
import { online, supabase } from './supabase';

export type Source = 'ai' | 'rules';
type Sample = ((input: { role: string; content: string }[], opts?: object) => Promise<{ text: string; truncated?: boolean; sources?: { url: string; title?: string }[] }>) & { limits?: () => Promise<{ images?: object; webSearch?: unknown }> };

let samplePromise: Promise<Sample | null> | null = null;
function getSample(): Promise<Sample | null> {
  const c = Platform.OS === 'web' ? (globalThis as any).claude : null;
  if (!c?.use || demoOn()) return Promise.resolve(null);
  return (samplePromise ??= Promise.race([c.use('sample').catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 8000))]));
}
export const hasAi = async () => !!online() || !!(await getSample());

async function cloud<T>(body: object): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('ai', { body: { ...body, today: todayStr(), lang: lang() } });
  if (error) {
    const msg = await (error as any).context?.json?.().then((x: any) => x?.error).catch(() => null);
    throw new Error(msg ?? 'AI 連線失敗，請檢查網路後再試');
  }
  return data as T;
}
const words = (c: Prompt['messages'][number]['content']) => (typeof c === 'string' ? c : c.map((x) => (x.type === 'text' ? x.text : '')).join('\n'));
async function web(p: Prompt, tier: 'default' | 'complex' = 'default'): Promise<string> { return (await askPage(withLang(p, lang()), { modelTier: tier })).text; }
/** 試用版:這個畫面能不能看圖、能不能上網查 */
export async function pageCan(): Promise<{ ai: boolean; images: boolean; search: boolean }> { const s = await getSample(), l = await s?.limits?.().catch(() => null); return { ai: !!s, images: !!l?.images, search: !!l?.webSearch }; }
/** 試用版:請使用者自己的 Claude 回答,可附照片或上網查 */
export async function askPage(p: Prompt, opt: { modelTier?: string; images?: Blob[]; webSearch?: boolean } = {}): Promise<{ text: string; sources: { url: string; title: string }[] }> {
  const s = (await getSample())!;
  const [first, ...rest] = p.messages.map((m) => ({ role: m.role as string, content: words(m.content) }));
  try {
    const r = await s([{ role: 'user', content: `${p.system}\n\n${first.content}` }, ...rest], { cache: false, ...opt });
    if (r.truncated) throw new Error('內容太長，AI 沒有寫完，請縮短天數再試');
    return { text: r.text.trim(), sources: (r.sources ?? []).filter((x) => /^https?:\/\//.test(x?.url ?? '')).map((x) => ({ url: x.url, title: x.title || x.url })) };
  } catch (e: any) {
    if (e?.code === 'not_granted') throw new Error('你尚未允許這個頁面使用 AI');
    if (e?.code === 'rate_limited') throw new Error('AI 使用太頻繁，請稍後再試');
    throw e instanceof Error && !(e as any).code && /[一-龥]/.test(e.message) ? e : new Error('AI 暫時無法回應，請再試一次');
  }
}

export async function parseTrip(text: string, allow = true): Promise<{ draft: TripDraft; source: Source }> {
  const today = todayStr();
  try {
    if (allow && online()) return { draft: await cloud({ action: 'parse', text }), source: 'ai' };
    if (allow && (await getSample())) return { draft: cleanDraft(extractJson(await web(parsePrompt(text, today))), today), source: 'ai' };
  } catch (e) { console.warn('parse fallback', e); } // 解析失敗就用內建規則，使用者下一步本來就會核對
  return { draft: parseOffline(text, today), source: 'rules' };
}
/** text:這次的調整要求(含目前草稿);always:每趟都照做的習慣。missed:記得要留、但這份草稿放不進去的積木 */
export type Made = { plan: Plan; source: Source; missed: string[] };
export async function makePlan(b: Bundle, o: { text?: string; said?: string; always?: string[]; freed?: string[] } = {}, allow = true): Promise<Made> {
  const days = tripDays(b.trip) ?? 3, h = handsOf(b, days), always = o.always ?? [];
  const settle = (p: Plan): Made => { // AI 沒照記得的做就補正。這次明確要改的(AI 列出來,或話裡直接提到名字)不補
    const free = (t: string) => !!o.text && (!!p.change?.includes(t) || !!o.freed?.includes(t) || !!o.said?.includes(t) || !!o.said?.includes(tr(t)));
    const plan = addStays(b, { ...p, ...addTreks(b, keepHands(p, h, days, { loose: (d) => !!o.text && saysDay(o.said ?? '', d), free })) }); return { plan, source: 'ai', missed: missing(plan, h, free) };
  };
  if (allow && online()) return settle(await cloud<Plan>({ action: 'plan', trip_id: b.trip.id, text: o.text, free: freeDays(b), always, ways: waysText(b) }));
  if (allow && (await getSample())) return settle(cleanPlan(extractJson(await web(planPrompt(b, todayStr(), o.text, freeDays(b), always, waysText(b)))), days));
  const plan = addStays(b, planOffline(b)); return { plan, source: 'rules', missed: missing(plan, h) };
}
export async function explain(b: Bundle, step: Mission | null, phase: string, allow = true): Promise<string> {
  if (allow && online()) return (await cloud<{ text: string }>({ action: 'guide', trip_id: b.trip.id, step: step && { title: step.title, why: step.why }, phase })).text;
  if (allow && (await getSample())) return web(guidePrompt(b, todayStr(), step, phase));
  return tr(step?.why ?? '目前沒有需要處理的事。');
}
export async function chat(b: Bundle, history: Message[], text: string, allow = true): Promise<{ text: string; source: Source }> {
  if (allow && online()) return { text: (await cloud<{ text: string }>({ action: 'chat', trip_id: b.trip.id, text, ways: waysText(b), history: history.map(({ role, content }) => ({ role, content })) })).text, source: 'ai' };
  if (allow && (await getSample())) return { text: await web(chatPrompt(b, todayStr(), history, text, waysText(b))), source: 'ai' };
  const g = guideOf(b);
  const rest = g.visible.filter((m) => !m.done).map((m) => `・${tr(m.title)}`).join('\n');
  return { text: tx`目前沒有使用 AI，先用內建規則回答。\n${g.next ? tx`現在最重要的是「${g.next.title}」。${g.next.why}\n\n還沒完成：\n${rest}` : '這個階段該做的都完成了。'}`, source: 'rules' };
}
