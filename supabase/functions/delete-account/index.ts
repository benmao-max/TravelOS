// App 內刪除帳號（App Store 要求）。所有資料表都會跟著 auth.users 連帶刪除。
import { adminClient, cors, getUser, json, userClient } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const user = await getUser(req, userClient(req));
  if (!user) return json({ error: '請重新登入' }, 401);
  const admin = adminClient(); await admin.from('trip_members').delete().eq('user_id', user.id); // 先離開旅伴的旅程,勾過的共同進度才會留給他們
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) { console.error(error); return json({ error: '刪除失敗，請稍後再試' }, 500); }
  return json({ ok: true });
});
