// 單一 AI 入口：parse(一句話解析)、plan(排行程)、guide(下一步說明)、chat(對話)
import { isDate, isTime, dayDiff, tripDays } from '../_shared/dates.ts';
import { chatPrompt, cleanWays, guidePrompt, isLang, parsePrompt, planPrompt, withLang, type Prompt } from '../_shared/prompts.ts';
import { adminClient, AiError, callClaude as ask, cors, getUser, json, loadBundle, userClient } from '../_shared/server.ts';
import { cleanAsks } from '../_shared/memory.ts';
import { cleanDraft, cleanPlan, extractJson } from '../_shared/validate.ts';

/** App 算好的每日空檔。只收格式對的 */
const windows = (l: unknown) => (Array.isArray(l) ? l : []).slice(0, 30).flatMap((x: any) => (Number.isInteger(x?.day_no) && typeof x.city === 'string' ? [{ day_no: x.day_no, city: x.city.slice(0, 40), from: isTime(x.from) ? x.from : null, to: isTime(x.to) ? x.to : null }] : []));
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

Deno.serve(async (req) => {
  let refund: (() => PromiseLike<unknown>) | null = null;
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    const sb = userClient(req);
    const user = await getUser(req, sb);
    if (!user) return json({ error: '請重新登入' }, 401);
    const body = await req.json().catch(() => null);
    if (!body || !['parse', 'plan', 'guide', 'chat'].includes(body.action)) return json({ error: '要求格式錯誤' }, 400);

    const server = new Date().toISOString().slice(0, 10);
    const today = isDate(body.today) && Math.abs(dayDiff(server, body.today)) <= 1 ? body.today : server;
    const msg = text(body.text, body.action === 'plan' ? 7000 : 2000);
    if ((body.action === 'parse' || body.action === 'chat') && !msg) return json({ error: '請輸入內容' }, 400);

    // 先確認旅程是自己的，再扣額度
    const bundle = body.action === 'parse' ? null : await loadBundle(sb, text(body.trip_id, 40));
    if (body.action !== 'parse' && !bundle) return json({ error: '找不到這趟旅程' }, 404);

    const { data: ok, error } = await adminClient().rpc('consume_ai_quota', { p_user: user.id, p_limit: Number(Deno.env.get('AI_DAILY_LIMIT') ?? '40') });
    if (error) throw error;
    if (!ok) return json({ error: '今天的 AI 使用次數已用完，明天會重新計算' }, 429);

    refund = () => adminClient().rpc('refund_ai_quota', { p_user: user.id });
    const callClaude = (p: Prompt) => ask(withLang(p, isLang(body.lang) ? body.lang : 'zh'));
    switch (body.action) {
      case 'parse': return json(cleanDraft(extractJson(await callClaude(parsePrompt(msg, today))), today));
      case 'plan': return json(cleanPlan(extractJson(await callClaude(planPrompt(bundle!, today, msg || undefined, windows(body.free), cleanAsks(body.always), cleanWays(body.ways)))), tripDays(bundle!.trip) ?? 3));
      case 'guide': {
        const step = body.step ? { title: text(body.step.title, 60), why: text(body.step.why, 200) } : null;
        return json({ text: await callClaude(guidePrompt(bundle!, today, step, text(body.phase, 10))) });
      }
      default: {
        const history = (Array.isArray(body.history) ? body.history : []).slice(-12)
          .filter((m: any) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
          .map((m: any) => ({ role: m.role, content: m.content.slice(0, 3000) }));
        return json({ text: await callClaude(chatPrompt(bundle!, today, history, msg, cleanWays(body.ways))) });
      }
    }
  } catch (e) {
    console.error(e);
    if (refund && e instanceof AiError && e.refund) await refund();
    // 只把自己寫的錯誤訊息給使用者，內部錯誤不外洩
    const known = e instanceof AiError || (e instanceof Error && e.message.startsWith('AI '));
    return json({ error: known ? (e as Error).message : '系統忙碌，請稍後再試' }, 502);
  }
});
