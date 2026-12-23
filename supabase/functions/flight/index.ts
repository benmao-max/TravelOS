// 查詢航班動態並存回訂單。快取避免重複付費;只能查自己訂單裡的航班。
import { pickFlight } from '../_shared/flight.ts';
import { adminClient, cors, getUser, json, userClient } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    const sb = userClient(req), user = await getUser(req, sb);
    if (!user) return json({ error: '請重新登入' }, 401);
    const key = Deno.env.get('AERODATABOX_KEY');
    if (!key) return json({ error: '還沒設定航班資料來源', code: 'not_configured' }, 501);
    const { booking_id: id } = await req.json().catch(() => ({}));
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: '要求格式錯誤' }, 400);
    const { data: b, error } = await sb.from('bookings').select('id, type, flight_no, start_local').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!b || b.type !== 'flight') return json({ error: '找不到這筆航班' }, 404);
    if (!b.flight_no || !b.start_local) return json({ error: '請先填航班編號與起飛時間' }, 400);
    const sched = b.start_local.slice(0, 16), day = sched.slice(0, 10), hours = (Date.parse(sched + 'Z') - Date.now()) / 36e5;
    if (hours > 24 * 14 || hours < -48) return json({ error: '起飛前 14 天內才查得到動態', code: 'too_early' }, 422);

    const admin = adminClient();
    const ttl = hours < 24 && hours > -20 ? 5 : 180;                        // 起飛前一天起每 5 分鐘可更新,更早以前 3 小時
    const { data: mine, error: ce } = await admin.rpc('claim_flight', { p_no: b.flight_no, p_day: day, p_ttl_min: ttl });
    if (ce) throw ce;
    let payload: unknown, at: string;
    if (mine) {
      // 沒查成就讓出名額並退回次數,下一次可以馬上重試
      const giveUp = async (refund: boolean) => { await admin.from('flight_cache').update({ claimed_at: '2000-01-01T00:00:00Z' }).eq('flight_no', b.flight_no).eq('day', day); if (refund) await admin.rpc('refund_ai_quota', { p_user: user.id, p_kind: 'flight' }); };
      const quota = async (fn: string, args: object) => { const r = await admin.rpc(fn, args); if (r.error) throw r.error; return r.data; };
      if (!(await quota('consume_ai_quota', { p_user: user.id, p_limit: Number(Deno.env.get('FLIGHT_DAILY_LIMIT') ?? '60'), p_kind: 'flight' }))) { await giveUp(false); return json({ error: '今天的航班查詢次數已用完' }, 429); }
      if (!(await quota('consume_provider', { p_kind: 'flight', p_limit: Number(Deno.env.get('FLIGHT_TOTAL_LIMIT') ?? '500') }))) { await giveUp(true); return json({ error: '今天的航班查詢量已滿，請用 Google 查詢或稍後再試' }, 429); }
      const host = Deno.env.get('AERODATABOX_HOST') ?? 'aerodatabox.p.rapidapi.com', market = host.includes('api.market');
      const url = `https://${host}${market ? '/api/v1/aedbx/aerodatabox' : ''}/flights/number/${b.flight_no}/${day}?dateLocalRole=Departure&withAircraftImage=true&withLocation=true`;
      try {
        const res = await fetch(url, { headers: market ? { 'x-api-market-key': key } : { 'x-rapidapi-key': key, 'x-rapidapi-host': host }, signal: AbortSignal.timeout(20_000) });
        if (res.status === 204 || res.status === 404) payload = [];
        else if (!res.ok) { console.error('flight api', res.status, (await res.text()).slice(0, 300)); throw new Error('upstream'); }
        else payload = await res.json();
      } catch (e) { await giveUp(true); if ((e as Error).name === 'TimeoutError') throw e; return json({ error: '航班資料來源暫時無法使用' }, 502); }
      at = new Date().toISOString();
      const w = await admin.from('flight_cache').update({ payload, fetched_at: at }).eq('flight_no', b.flight_no).eq('day', day); if (w.error) console.error(w.error);
    } else {
      const { data: hit } = await admin.from('flight_cache').select('payload, fetched_at').eq('flight_no', b.flight_no).eq('day', day).maybeSingle();
      if (!hit?.fetched_at) return json({ error: '正在查詢中，請過幾秒再按一次', code: 'busy' }, 409);
      payload = hit.payload; at = hit.fetched_at;
    }
    const live = pickFlight(payload, sched, at);
    if (!live) return json({ error: `查不到 ${b.flight_no} 在 ${day} 的資料，請確認航班編號與日期`, code: 'not_found' }, 404);
    const { sched_dep, sched_arr, ...got } = live;
    const u = await sb.from('bookings').update({ live: got }).eq('id', id); if (u.error) throw u.error;
    return json({ live: got, sched_dep, sched_arr });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).name === 'TimeoutError' ? '航班資料來源回應太久，請稍後再試' : '系統忙碌，請稍後再試' }, 502);
  }
});
