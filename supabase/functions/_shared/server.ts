import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { Prompt } from './prompts.ts';
import type { Bundle } from './types.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** 以呼叫者身分連線：RLS 生效，只碰得到自己的資料 */
export const userClient = (req: Request) =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
export const adminClient = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

export async function getUser(req: Request, sb: SupabaseClient) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  return token ? (await sb.auth.getUser(token)).data.user : null;
}

export async function loadBundle(sb: SupabaseClient, id: string): Promise<Bundle | null> {
  const q = (t: string) => sb.from(t).select('*').eq('trip_id', id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: trip, error } = await sb.from('trips').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!trip) return null;
  const [days, items, bookings] = await Promise.all([q('itinerary_days').order('day_no'), q('itinerary_items').order('sort_order'), q('bookings')]);
  for (const r of [days, items, bookings]) if (r.error) throw r.error;
  return {
    trip, days: days.data!, expenses: [], tasks: [],
    items: items.data!.map((i: any) => ({ ...i, start_time: i.start_time?.slice(0, 5) ?? null })),
    bookings: bookings.data!.map((b: any) => ({ ...b, start_local: b.start_local?.slice(0, 16) ?? null, end_local: b.end_local?.slice(0, 16) ?? null })),
  };
}

export class AiError extends Error { constructor(m: string, public refund = false) { super(m); } }
export type Source = { title: string; url: string };
export const callClaude = async (p: Prompt) => (await askClaude(p)).text;
/** web:允許上網查的次數。會附上真的查到的網頁,回答裡的連結要拿這份清單核對 */
export async function askClaude(p: Prompt, web = 0): Promise<{ text: string; sources: Source[] }> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 140_000), messages: any[] = [...p.messages], sources = new Map<string, Source>(), out: string[] = [];
  try {
   for (let turn = 0; ; turn++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'x-api-key': env('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      // 新模型預設會先思考，思考也算在 max_tokens 內，所以額度要留寬，並用 low effort 控制費用與等待時間。
      body: JSON.stringify({
        model: env('CLAUDE_MODEL') || 'claude-sonnet-5-6', max_tokens: p.maxTokens, system: p.system, messages,
        output_config: { effort: 'low', ...(p.schema ? { format: { type: 'json_schema', schema: p.schema } } : {}) },
        ...(web ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: web }] } : {}),
      }),
    });
    if (!res.ok) { console.error('claude', res.status, await res.text()); throw new AiError(res.status === 429 || res.status === 529 ? 'AI 目前忙碌，請稍後再試' : 'AI 服務暫時無法使用', true); }
    const data = await res.json();
    if (data.stop_reason === 'refusal') throw new AiError('這個要求 AI 無法處理，請換個說法');
    if (data.stop_reason === 'max_tokens') throw new AiError('內容太長，AI 沒有寫完，請縮短天數或分段調整');
    for (const b of data.content ?? []) {
      if (b.type === 'text') out.push(b.text);
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (typeof r?.url === 'string' && /^https?:\/\//.test(r.url)) sources.set(r.url, { title: String(r.title ?? r.url).slice(0, 120), url: r.url });
    }
    if (data.stop_reason === 'pause_turn' && turn < 3) { messages.push({ role: 'assistant', content: data.content }); continue; } // 還在查資料,接著讓它做完
    const text = out.join('').trim(); if (!text) throw new AiError('AI 沒有回覆，請再試一次');
    return { text, sources: [...sources.values()].slice(0, 12) };
   }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new AiError('AI 回應太久，請再試一次');
    throw e;
  } finally { clearTimeout(timer); }
}
