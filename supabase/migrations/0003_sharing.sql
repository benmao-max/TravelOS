-- 多人共編。已經跑過 0001、0002 的專案接著跑這一份即可;重跑也不會壞。
-- 擁有者:全部權限。可以編輯:改行程、訂單、花費與旅程資料。只能看:只讀。
-- 每個人自己的東西不共享:AI 對話、行李清單與出門前確認的勾選、收藏、票卡夾(票卡夾本來就只在手機上)。

alter table public.trips add column if not exists share_orders boolean not null default true; -- 訂單(含訂位代號)與花費要不要一起分享

create table if not exists public.trip_members (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('editor','viewer')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index if not exists trip_members_user on public.trip_members (user_id);
create table if not exists public.trip_invites (
  code text primary key,
  trip_id uuid not null references public.trips(id) on delete cascade,
  role text not null check (role in ('editor','viewer')),
  expires_at timestamptz not null default now() + interval '7 days',
  uses int not null default 0,
  unique (trip_id, role)
);
create table if not exists public.invite_tries (user_id uuid not null references auth.users(id) on delete cascade, hour timestamptz not null, n int not null default 0, primary key (user_id, hour)); -- 防止猜邀請碼
create table if not exists public.trip_ticks (trip_id uuid primary key references public.trips(id) on delete cascade, rev bigint not null default 0, actor uuid, at timestamptz not null default now()); -- 有人改了就加一,其他人收到後重新讀取
create table if not exists public.trip_seen (trip_id uuid not null references public.trips(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, day int, at timestamptz not null default now(), primary key (trip_id, user_id)); -- 誰正在看哪一天
create table if not exists public.trip_events (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  what text not null check (length(what) between 1 and 160),
  at timestamptz not null default now()
);
alter table public.trip_events add column if not exists money boolean not null default false; -- 和訂單、花費有關:沒有分享訂單的旅伴看不到
create index if not exists trip_events_trip on public.trip_events (trip_id, id desc);

-- 勾選與對話改成記在每個人名下
alter table public.trip_tasks add column if not exists user_id uuid references auth.users(id) on delete cascade;
update public.trip_tasks k set user_id = t.user_id from public.trips t where t.id = k.trip_id and k.user_id is null;
alter table public.trip_tasks alter column user_id set default auth.uid(), alter column user_id set not null;
alter table public.trip_tasks drop constraint if exists trip_tasks_pkey;
alter table public.trip_tasks add constraint trip_tasks_pkey primary key (trip_id, key, user_id);
alter table public.messages add column if not exists user_id uuid references auth.users(id) on delete cascade;
update public.messages m set user_id = t.user_id from public.trips t where t.id = m.trip_id and m.user_id is null;
alter table public.messages alter column user_id set default auth.uid(), alter column user_id set not null;

-- ===== 誰可以做什麼 =====
-- 用 security definer 直接查表,避免規則互相引用造成無限迴圈。先算出「我的旅程」清單再比對,資料多時也能用索引
create or replace function public.my_trips() returns uuid[] language sql stable security definer set search_path = '' as $$
  select array(select id from public.trips where user_id = auth.uid() union all select trip_id from public.trip_members where user_id = auth.uid());
$$;
create or replace function public.my_edits() returns uuid[] language sql stable security definer set search_path = '' as $$
  select array(select id from public.trips where user_id = auth.uid() union all select trip_id from public.trip_members where user_id = auth.uid() and role = 'editor');
$$;
create or replace function public.my_orders() returns uuid[] language sql stable security definer set search_path = '' as $$
  select array(select id from public.trips where user_id = auth.uid() union all select m.trip_id from public.trip_members m join public.trips t on t.id = m.trip_id where m.user_id = auth.uid() and t.share_orders);
$$;
create or replace function public.can_view(t uuid) returns boolean language sql stable security definer set search_path = '' as $$ select t = any(public.my_trips()); $$;
create or replace function public.can_edit(t uuid) returns boolean language sql stable security definer set search_path = '' as $$ select t = any(public.my_edits()); $$;
/* 只屬於自己的勾選:行李清單、出門前確認 */
create or replace function public.own_key(k text) returns boolean language sql immutable set search_path = '' as $$ select k like 'pack%' or k like 'fly:%' or k like 'lead\_%' or k in ('passport','insurance','esim','money','offline','checkin','hide_agency'); $$;
revoke all on function public.my_trips(), public.my_edits(), public.my_orders(), public.can_view(uuid), public.can_edit(uuid), public.own_key(text) from public, anon;
grant execute on function public.my_trips(), public.my_edits(), public.my_orders(), public.can_view(uuid), public.can_edit(uuid), public.own_key(text) to authenticated;

do $$ declare t text; begin
  foreach t in array array['trip_members','trip_invites','invite_tries','trip_ticks','trip_seen','trip_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['trips','itinerary_days','itinerary_items','bookings','expenses','trip_tasks','messages'] loop execute format('drop policy if exists own on public.%I', t); end loop;
  foreach t in array array['trips','itinerary_days','itinerary_items','bookings','expenses','trip_tasks','messages','trip_members','trip_invites','trip_ticks','trip_events'] loop
    execute format('drop policy if exists look on public.%I', t); execute format('drop policy if exists add on public.%I', t); execute format('drop policy if exists change on public.%I', t); execute format('drop policy if exists remove on public.%I', t);
  end loop;
  foreach t in array array['itinerary_days','itinerary_items'] loop
    execute format('create policy look on public.%I for select to authenticated using (trip_id = any ((select public.my_trips())::uuid[]))', t);
    execute format('create policy add on public.%I for insert to authenticated with check (trip_id = any ((select public.my_edits())::uuid[]))', t);
    execute format('create policy change on public.%I for update to authenticated using (trip_id = any ((select public.my_edits())::uuid[])) with check (trip_id = any ((select public.my_edits())::uuid[]))', t);
    execute format('create policy remove on public.%I for delete to authenticated using (trip_id = any ((select public.my_edits())::uuid[]))', t);
  end loop;
  foreach t in array array['bookings','expenses'] loop
    execute format('create policy look on public.%I for select to authenticated using (trip_id = any ((select public.my_orders())::uuid[]))', t);
    execute format('create policy add on public.%I for insert to authenticated with check (trip_id = any ((select public.my_edits())::uuid[]) and trip_id = any ((select public.my_orders())::uuid[]))', t);
    execute format('create policy change on public.%I for update to authenticated using (trip_id = any ((select public.my_edits())::uuid[]) and trip_id = any ((select public.my_orders())::uuid[])) with check (trip_id = any ((select public.my_edits())::uuid[]) and trip_id = any ((select public.my_orders())::uuid[]))', t);
    execute format('create policy remove on public.%I for delete to authenticated using (trip_id = any ((select public.my_edits())::uuid[]) and trip_id = any ((select public.my_orders())::uuid[]))', t);
  end loop;
end $$;
create policy look on public.trips for select to authenticated using (user_id = (select auth.uid()) or id = any ((select public.my_trips())::uuid[]));
create policy add on public.trips for insert to authenticated with check (user_id = (select auth.uid()));
create policy change on public.trips for update to authenticated using (id = any ((select public.my_edits())::uuid[])) with check (id = any ((select public.my_edits())::uuid[]));
create policy remove on public.trips for delete to authenticated using (user_id = (select auth.uid()));
create policy look on public.trip_tasks for select to authenticated using (trip_id = any ((select public.my_trips())::uuid[]) and (user_id = (select auth.uid()) or not public.own_key(key)));
create policy add on public.trip_tasks for insert to authenticated with check (user_id = (select auth.uid()) and (trip_id = any ((select public.my_edits())::uuid[]) or (public.own_key(key) and trip_id = any ((select public.my_trips())::uuid[]))));
create policy change on public.trip_tasks for update to authenticated using (user_id = (select auth.uid()) and trip_id = any ((select public.my_trips())::uuid[])) with check (user_id = (select auth.uid()) and (trip_id = any ((select public.my_edits())::uuid[]) or (public.own_key(key) and trip_id = any ((select public.my_trips())::uuid[]))));
create policy remove on public.trip_tasks for delete to authenticated using ((user_id = (select auth.uid()) and trip_id = any ((select public.my_trips())::uuid[])) or (trip_id = any ((select public.my_edits())::uuid[]) and not public.own_key(key)));
create policy look on public.messages for select to authenticated using (user_id = (select auth.uid()) and trip_id = any ((select public.my_trips())::uuid[]));
create policy add on public.messages for insert to authenticated with check (user_id = (select auth.uid()) and trip_id = any ((select public.my_trips())::uuid[]));
create policy change on public.messages for update to authenticated using (user_id = (select auth.uid()) and trip_id = any ((select public.my_trips())::uuid[])) with check (user_id = (select auth.uid()) and trip_id = any ((select public.my_trips())::uuid[]));
create policy remove on public.messages for delete to authenticated using (user_id = (select auth.uid()));
-- 成員:大家看得到有誰;只有擁有者能改權限或移除別人,自己可以退出
grant select, delete on public.trip_members to authenticated; grant update (role) on public.trip_members to authenticated;
create policy look on public.trip_members for select to authenticated using (trip_id = any ((select public.my_trips())::uuid[]));
create policy change on public.trip_members for update to authenticated using (public.owns_trip(trip_id)) with check (public.owns_trip(trip_id));
create policy remove on public.trip_members for delete to authenticated using (public.owns_trip(trip_id) or user_id = (select auth.uid()));
-- 邀請碼:只有擁有者看得到、能作廢;建立與使用都走函式
grant select, delete on public.trip_invites to authenticated;
create policy look on public.trip_invites for select to authenticated using (public.owns_trip(trip_id));
create policy remove on public.trip_invites for delete to authenticated using (public.owns_trip(trip_id));
grant select on public.trip_ticks to authenticated;
create policy look on public.trip_ticks for select to authenticated using (trip_id = any ((select public.my_trips())::uuid[]));
grant select on public.trip_events to authenticated; grant insert (trip_id, what, money) on public.trip_events to authenticated;
create policy look on public.trip_events for select to authenticated using (trip_id = any ((select public.my_trips())::uuid[]) and (not money or trip_id = any ((select public.my_orders())::uuid[])));
create policy add on public.trip_events for insert to authenticated with check (user_id = (select auth.uid()) and trip_id = any ((select public.my_edits())::uuid[]));

-- 旅程不能轉給別人;只有擁有者能決定要不要分享訂單
create or replace function public.guard_trip() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if new.user_id is distinct from old.user_id or new.id is distinct from old.id then raise exception 'cannot move trip'; end if;
  if new.share_orders is distinct from old.share_orders and old.user_id <> auth.uid() then raise exception 'owner only'; end if;
  return new;
end $$;
drop trigger if exists guard on public.trips; create trigger guard before update on public.trips for each row execute function public.guard_trip();

-- ===== 有人改了就通知 =====
create or replace function public.tick(ids uuid[]) returns void language sql security definer set search_path = '' as $$
  insert into public.trip_ticks as k (trip_id, rev, actor) select t.id, 1, auth.uid() from public.trips t where t.id = any(ids) and exists (select 1 from public.trip_members m where m.trip_id = t.id)
    on conflict (trip_id) do update set rev = k.rev + 1, actor = auth.uid(), at = now();
$$;
revoke all on function public.tick(uuid[]) from public, anon, authenticated;
create or replace function public.on_new() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform public.tick(array(select distinct trip_id from rows)); return null; end $$;
/* 改到別趟去的訂單,原本那一趟也要通知 */
create or replace function public.on_edit() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform public.tick(array(select trip_id from rows union select trip_id from olds)); return null; end $$;
/* 只屬於自己的勾選不用吵到別人 */
create or replace function public.on_task() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform public.tick(array(select distinct trip_id from rows where not public.own_key(key))); return null; end $$;
/* 最後一位旅伴離開後,也要通知剩下的那個人 */
create or replace function public.on_leave() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  insert into public.trip_ticks as k (trip_id, rev, actor) select t.id, 1, auth.uid() from public.trips t where t.id in (select trip_id from rows) on conflict (trip_id) do update set rev = k.rev + 1, actor = auth.uid(), at = now(); return null; end $$;
create or replace function public.on_trip() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform public.tick(array(select id from rows)); return null; end $$;
do $$ declare t text; f text; begin
  foreach t in array array['itinerary_days','itinerary_items','bookings','expenses','trip_tasks','trip_members'] loop
    execute format('drop trigger if exists tick_add on public.%I; drop trigger if exists tick_change on public.%I; drop trigger if exists tick_remove on public.%I', t, t, t); f := case t when 'trip_tasks' then 'on_task' else 'on_new' end;
    execute format('create trigger tick_add after insert on public.%I referencing new table as rows for each statement execute function public.%I()', t, f);
    execute format('create trigger tick_change after update on public.%I referencing new table as rows old table as olds for each statement execute function public.%I()', t, case t when 'trip_tasks' then 'on_task' else 'on_edit' end);
    execute format('create trigger tick_remove after delete on public.%I referencing old table as rows for each statement execute function public.%I()', t, case t when 'trip_members' then 'on_leave' else f end);
  end loop;
end $$;
drop trigger if exists tick_change on public.trips; create trigger tick_change after update on public.trips referencing new table as rows for each statement execute function public.on_trip();
-- 有新紀錄就通知,並且只留最近 200 筆
create or replace function public.trim_events() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.trip_ticks set at = now() where trip_id = new.trip_id; -- 版本不變,只是通知旅伴有新的紀錄
  delete from public.trip_events e where e.trip_id = new.trip_id and e.id <= (select id from public.trip_events where trip_id = new.trip_id order by id desc offset 200 limit 1); return null; end $$;
drop trigger if exists trim on public.trip_events; create trigger trim after insert on public.trip_events for each row execute function public.trim_events();

-- ===== 邀請與加入 =====
create or replace function public.make_invite(p_trip uuid, p_role text, p_fresh boolean default false) returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea; c text := '';
begin
  if not exists (select 1 from public.trips t where t.id = p_trip and t.user_id = auth.uid()) or p_role not in ('editor','viewer') then raise exception 'not allowed'; end if;
  if not p_fresh then return query select i.code, i.expires_at from public.trip_invites i where i.trip_id = p_trip and i.role = p_role and i.expires_at > now() + interval '1 day'; if found then return; end if; end if;
  b := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  for k in 0..9 loop c := c || substr(a, 1 + get_byte(b, case when k < 6 then k else k + 10 end) % 31, 1); end loop; -- 只取完全隨機的位元組
  return query insert into public.trip_invites as i (code, trip_id, role) values (c, p_trip, p_role)
    on conflict (trip_id, role) do update set code = excluded.code, expires_at = excluded.expires_at, uses = 0 returning i.code, i.expires_at;
end $$;
/* 記一次嘗試;一小時內超過 20 次就擋下。用回傳值而不是丟錯誤,次數才不會跟著復原 */
create or replace function public.try_invite(p_code text) returns public.trip_invites language plpgsql security definer set search_path = '' as $$
declare c int; i public.trip_invites;
begin
  if auth.uid() is null then return null; end if;
  delete from public.invite_tries where user_id = auth.uid() and hour < now() - interval '1 day';
  insert into public.invite_tries as x (user_id, hour, n) values (auth.uid(), date_trunc('hour', now()), 1) on conflict (user_id, hour) do update set n = x.n + 1 returning x.n into c;
  if c > 20 then i.code := '!'; return i; end if;
  select * into i from public.trip_invites v where v.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) and v.expires_at > now(); return i;
end $$;
create or replace function public.name_of(p uuid) returns text language sql stable security definer set search_path = '' as $$ select nullif(trim(display_name), '') from public.profiles where user_id = p; $$;
revoke all on function public.try_invite(text), public.name_of(uuid) from public, anon, authenticated;
/* 加入前先看是哪一趟 */
create or replace function public.peek_invite(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.trip_invites := public.try_invite(p_code); t public.trips;
begin
  if i.code = '!' then return '{"error":"busy"}'; end if; if i.trip_id is null then return '{"error":"none"}'; end if;
  select * into t from public.trips where id = i.trip_id;
  return jsonb_build_object('trip_id', case when public.can_view(t.id) then t.id end, 'title', t.title, 'destination', t.destination, 'depart_date', t.depart_date, 'return_date', t.return_date, 'owner', public.name_of(t.user_id), 'role', i.role, 'orders', t.share_orders, 'people', 1 + (select count(*) from public.trip_members m where m.trip_id = t.id));
end $$;
create or replace function public.join_trip(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare i public.trip_invites := public.try_invite(p_code); fresh boolean;
begin
  if i.code = '!' then return '{"error":"busy"}'; end if; if i.trip_id is null then return '{"error":"none"}'; end if;
  perform 1 from public.trips where id = i.trip_id for update; -- 同時很多人加入時排隊,人數上限才準
  if exists (select 1 from public.trips where id = i.trip_id and user_id = auth.uid()) then return jsonb_build_object('trip_id', i.trip_id); end if;
  fresh := not exists (select 1 from public.trip_members where trip_id = i.trip_id and user_id = auth.uid());
  if fresh and (select count(*) from public.trip_members where trip_id = i.trip_id) >= 19 then return '{"error":"full"}'; end if;
  insert into public.trip_members as m (trip_id, user_id, role) values (i.trip_id, auth.uid(), i.role) on conflict (trip_id, user_id) do update set role = 'editor' where excluded.role = 'editor'; -- 用編輯的邀請碼可以升級,不會被降級
  if fresh then update public.trip_invites set uses = uses + 1 where code = i.code; insert into public.trip_events (trip_id, user_id, what) values (i.trip_id, auth.uid(), '加入了這趟旅程'); end if;
  return jsonb_build_object('trip_id', i.trip_id);
end $$;
/* 回報「我正在看哪一天」,並拿回目前的版本、成員與最近的變更 */
create or replace function public.sync_trip(p_trip uuid, p_day int default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.can_view(p_trip) then return null; end if;
  if exists (select 1 from public.trip_members where trip_id = p_trip) then insert into public.trip_seen as s (trip_id, user_id, day) values (p_trip, me, p_day) on conflict (trip_id, user_id) do update set day = excluded.day, at = now(); end if;
  return jsonb_build_object('rev', coalesce((select rev from public.trip_ticks where trip_id = p_trip), 0),
    'people', (select jsonb_agg(jsonb_build_object('id', p.id, 'name', public.name_of(p.id), 'role', p.role, 'me', p.id = me, 'day', s.day, 'ago', extract(epoch from now() - s.at)::int) order by p.at)
      from (select user_id id, 'owner' role, '-infinity'::timestamptz at from public.trips where id = p_trip union all select user_id, role, joined_at from public.trip_members where trip_id = p_trip) p left join public.trip_seen s on s.trip_id = p_trip and s.user_id = p.id),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'who', public.name_of(e.user_id), 'me', e.user_id = me, 'what', e.what, 'at', e.at) order by e.id desc) from (select * from public.trip_events where trip_id = p_trip and (not money or p_trip = any(public.my_orders())) order by id desc limit 30) e), '[]'::jsonb));
end $$;
revoke all on function public.make_invite(uuid, text, boolean), public.peek_invite(text), public.join_trip(text), public.sync_trip(uuid, int) from public, anon;
grant execute on function public.make_invite(uuid, text, boolean), public.peek_invite(text), public.join_trip(text), public.sync_trip(uuid, int) to authenticated;
-- 離開或被移除的人,不再顯示「正在看」
create or replace function public.forget_member() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from public.trip_seen where trip_id = old.trip_id and user_id = old.user_id; return null; end $$;
drop trigger if exists forget on public.trip_members; create trigger forget after delete on public.trip_members for each row execute function public.forget_member();

-- 改成只能看,或被移出旅程:現有的邀請碼一起作廢,不然拿舊的碼就能再變回可以編輯
create or replace function public.void_codes() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if tg_op = 'DELETE' then if old.user_id is distinct from auth.uid() then delete from public.trip_invites where trip_id = old.trip_id; end if;
  elsif old.role = 'editor' and new.role = 'viewer' then delete from public.trip_invites where trip_id = old.trip_id and role = 'editor'; end if; return null; end $$;
drop trigger if exists void_codes on public.trip_members; create trigger void_codes after update or delete on public.trip_members for each row execute function public.void_codes();
-- 離開的人勾過的共同進度(例如「住宿訂好了」)留給旅程主人,不會跟著消失
create or replace function public.hand_over() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  insert into public.trip_tasks (trip_id, key, user_id) select k.trip_id, k.key, t.user_id from public.trip_tasks k join public.trips t on t.id = k.trip_id where k.trip_id = old.trip_id and k.user_id = old.user_id and not public.own_key(k.key) on conflict do nothing;
  delete from public.trip_tasks where trip_id = old.trip_id and user_id = old.user_id; return old; end $$;
drop trigger if exists hand_over on public.trip_members; create trigger hand_over before delete on public.trip_members for each row execute function public.hand_over();

-- 勾一項待辦、點一個名字:在資料庫裡只改那一格,兩個人同時點也不會互相蓋掉
create or replace function public.set_mark(p_trip uuid, p_item uuid, p_list text, p_key text, p_on boolean) returns void language plpgsql security invoker set search_path = '' as $$
declare k text := case p_list when 'people' then 'name' when 'todo' then 't' end; f text := case p_list when 'people' then 'here' else 'done' end;
begin
  if k is null then raise exception 'bad list'; end if;
  update public.itinerary_items i set data = jsonb_set(i.data, array[p_list], (select jsonb_agg(case when x.e->>k = p_key then jsonb_set(x.e, array[f], to_jsonb(p_on)) else x.e end order by x.n) from jsonb_array_elements(i.data->p_list) with ordinality x(e, n)))
    where i.id = p_item and i.trip_id = p_trip and jsonb_typeof(i.data->p_list) = 'array' and jsonb_array_length(i.data->p_list) > 0;
  if not found then raise exception 'items changed'; end if;
end $$;
revoke all on function public.set_mark(uuid, uuid, text, text, boolean) from public, anon; grant execute on function public.set_mark(uuid, uuid, text, text, boolean) to authenticated;

-- 這兩個函式原本只認擁有者,改成可以編輯的人都能用
create or replace function public.replace_plan(p_trip uuid, p_days jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.trips where id = p_trip and public.can_edit(id) for update;
  if not found then raise exception 'trip not found'; end if;
  if p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then raise exception 'empty plan'; end if;
  delete from public.itinerary_items where trip_id = p_trip;
  delete from public.itinerary_days where trip_id = p_trip;
  insert into public.itinerary_days (trip_id, day_no, note)
    select p_trip, (d->>'day_no')::int, d->>'note' from jsonb_array_elements(p_days) d;
  insert into public.itinerary_items (trip_id, day_no, sort_order, title, kind, area, start_time, duration_min, lat, lng, note, data)
    select p_trip, (d->>'day_no')::int, (i.ord - 1)::int, i.v->>'title', i.v->>'kind', i.v->>'area', (i.v->>'start_time')::time,
           (i.v->>'duration_min')::int, (i.v->>'lat')::float8, (i.v->>'lng')::float8, i.v->>'note', nullif(i.v->'data', 'null'::jsonb)
    from jsonb_array_elements(p_days) d, jsonb_array_elements(d->'items') with ordinality i(v, ord);
end $$;
create or replace function public.patch_items(p_trip uuid, p_items jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  perform 1 from public.trips where id = p_trip and public.can_edit(id) for update;
  if not found then raise exception 'trip not found'; end if;
  update public.itinerary_items i set
    sort_order = coalesce((p.v->>'sort_order')::int, i.sort_order),
    day_no = coalesce((p.v->>'day_no')::int, i.day_no),
    start_time = case when p.v ? 'start_time' then (p.v->>'start_time')::time else i.start_time end,
    done = coalesce((p.v->>'done')::boolean, i.done),
    title = coalesce(p.v->>'title', i.title),
    data = case when p.v ? 'data' then nullif(p.v->'data', 'null'::jsonb) else i.data end
  from jsonb_array_elements(p_items) e, lateral (select (e->>'id')::uuid as id, e->'patch' as v) p
  where i.id = p.id and i.trip_id = p_trip;
  get diagnostics n = row_count;
  if n <> jsonb_array_length(p_items) then raise exception 'items changed'; end if;
end $$;

-- 即時同步:有人改了,其他人的 App 會馬上收到。只廣播版本號,內容仍照上面的權限讀取
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trip_ticks') then
    alter publication supabase_realtime add table public.trip_ticks;
  end if;
end $$;
