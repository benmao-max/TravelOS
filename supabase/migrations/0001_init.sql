-- TravelOS 第一版資料庫 (Supabase / PostgreSQL)
-- 請在「全新的」Supabase 專案執行一次。每個人只能讀寫自己的資料(Row Level Security)。

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text check (length(display_name) <= 40),
  notify boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 80),
  destination text not null check (length(destination) between 1 and 60),
  depart_date date,
  return_date date,
  travelers int not null default 1 check (travelers between 1 and 50),
  budget numeric check (budget >= 0 and budget < 1e9),
  mode text not null default 'ai' check (mode in ('ai','self')),
  needs text[] not null default '{}' check (cardinality(needs) <= 10 and length(array_to_string(needs, '')) <= 100),
  styles text[] not null default '{}' check (cardinality(styles) <= 10 and length(array_to_string(styles, '')) <= 100),
  pace text not null default 'normal' check (pace in ('relaxed','normal','packed')),
  created_at timestamptz not null default now(),
  check (return_date is null or (depart_date is not null and return_date >= depart_date and return_date - depart_date < 30))
);
create index on public.trips (user_id);

-- 每日主題。日期不另存,由出發日推算,改日期後不會殘留舊日期。
create table public.itinerary_days (
  trip_id uuid not null references public.trips(id) on delete cascade,
  day_no int not null check (day_no between 1 and 30),
  note text check (length(note) <= 200),
  primary key (trip_id, day_no)
);

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  day_no int not null check (day_no between 1 and 30),
  sort_order int not null default 0,
  title text not null check (length(title) between 1 and 200),
  kind text not null default 'place' check (kind in ('start','place','meal','transport','meet','split','free','memo')),
  area text check (length(area) <= 60),
  start_time time,
  duration_min int check (duration_min between 1 and 1440),
  lat double precision, lng double precision,
  note text check (length(note) <= 1000),
  data jsonb check (data is null or (jsonb_typeof(data) = 'object' and length(data::text) <= 12000)),  -- 各種積木專屬內容
  done boolean not null default false
);
create index on public.itinerary_items (trip_id, day_no);

-- start_local / end_local 用「不帶時區」的 timestamp:存的是當地時鐘時間,飛到別的時區也不會位移。
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  type text not null check (type in ('flight','hotel','train','restaurant','ticket','car','other')),
  title text not null check (length(title) between 1 and 200),
  status text not null default 'confirmed' check (status in ('pending_payment','paid','confirmed','cancelling','cancelled')),
  start_local timestamp, end_local timestamp,
  location text check (length(location) <= 200), confirmation_code text check (length(confirmation_code) <= 100),
  price numeric check (price >= 0 and price < 1e9),
  cancel_policy text check (length(cancel_policy) <= 1000),
  flight_no text check (flight_no ~ '^[A-Z0-9]{2}[0-9]{1,4}$'),
  live jsonb check (live is null or (jsonb_typeof(live) = 'object' and length(live::text) <= 2000)),  -- 航班即時動態
  created_at timestamptz not null default now()
);
create index on public.bookings (trip_id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  category text not null check (length(category) <= 20), amount numeric not null check (amount > 0 and amount < 1e9),
  note text check (length(note) <= 200), spent_on date not null default current_date
);
create index on public.expenses (trip_id);

create table public.trip_tasks (
  trip_id uuid not null references public.trips(id) on delete cascade,
  key text not null check (length(key) <= 40),
  done_at timestamptz not null default now(),
  primary key (trip_id, key)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (length(content) <= 8000),
  created_at timestamptz not null default now()
);
create index on public.messages (trip_id, created_at);

create table public.favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id text not null check (length(place_id) <= 80),
  primary key (user_id, place_id)
);

-- 使用者存起來、可在其他旅程重複使用的積木
create table public.block_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  kind text not null check (kind in ('start','place','meal','transport','meet','split','free','memo')),
  area text check (length(area) <= 60), duration_min int check (duration_min between 1 and 1440),
  lat double precision, lng double precision,
  note text check (length(note) <= 1000),
  data jsonb check (data is null or (jsonb_typeof(data) = 'object' and length(data::text) <= 12000)),
  created_at timestamptz not null default now()
);
create index on public.block_templates (user_id);

-- 航班查詢快取:同一班機多人查詢只向資料商要一次(只有後端能存取)
create table public.flight_cache (
  flight_no text not null, day date not null,
  payload jsonb, fetched_at timestamptz, claimed_at timestamptz not null default now(),
  primary key (flight_no, day)
);

-- ===== 旅行社(由營運者在後台維護,使用者唯讀) =====
create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  license_no text,                          -- 交通部觀光署註冊編號,需人工查證
  website text,
  verified boolean not null default false,  -- 人工核對後才改成 true
  sponsored boolean not null default false  -- 只影響標示,不影響推薦與排序
);
create table public.agency_offers (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  title text not null, destination text not null check (length(destination) > 0),
  nights int not null check (nights >= 0),
  price_pp numeric not null check (price_pp > 0),
  min_pax int not null default 1, max_pax int not null default 20,
  includes text[] not null default '{}' check (includes <@ array['flight','hotel','transport','ticket']),
  tags text[] not null default '{}',
  valid_from date not null, valid_to date not null check (valid_to >= valid_from),
  url text check (url like 'https://%'),
  verified_at timestamptz not null default now(),
  active boolean not null default true
);
create table public.price_refs (
  id uuid primary key default gen_random_uuid(),
  destination text not null,
  component text not null check (component in ('flight','hotel','transport','ticket')),
  unit text not null check (unit in ('trip','night')),
  price_pp numeric not null check (price_pp > 0),
  source text,                              -- 行情來源,方便日後查核
  updated_at timestamptz not null default now(),
  unique (destination, component)
);
create table public.agency_leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  offer_id uuid references public.agency_offers(id) on delete set null,
  trip_id uuid references public.trips(id) on delete set null,
  contact_email text not null,
  message text check (length(message) <= 1000),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, offer_id, trip_id)
);

-- ===== AI 用量(只有後端能寫,使用者改不了) =====
create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null default 'ai',            -- ai / flight 分開計次
  count int not null default 0,
  primary key (user_id, day, kind)
);
-- 原子扣一次額度;超過上限回傳 false
create function public.consume_ai_quota(p_user uuid, p_limit int, p_kind text default 'ai') returns boolean
language sql security definer set search_path = '' as $$
  with up as (
    insert into public.ai_usage as u (user_id, day, kind, count)
    select p_user, (now() at time zone 'Asia/Taipei')::date, p_kind, 1 where p_limit > 0
    on conflict (user_id, day, kind) do update set count = u.count + 1 where u.count < p_limit
    returning 1)
  select exists (select 1 from up);
$$;
revoke all on function public.consume_ai_quota(uuid, int, text) from public, anon, authenticated;
grant execute on function public.consume_ai_quota(uuid, int, text) to service_role;

-- Claude 沒有成功處理時退回一次
create function public.refund_ai_quota(p_user uuid, p_kind text default 'ai') returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage set count = greatest(count - 1, 0) where user_id = p_user and kind = p_kind and day = (now() at time zone 'Asia/Taipei')::date;
$$;
revoke all on function public.refund_ai_quota(uuid, text) from public, anon, authenticated;
grant execute on function public.refund_ai_quota(uuid, text) to service_role;

-- 全站每日付費查詢總量上限(防止帳號被大量註冊後灌爆費用)
create table public.provider_usage (kind text not null, day date not null, count int not null default 0, primary key (kind, day));
create function public.consume_provider(p_kind text, p_limit int) returns boolean
language sql security definer set search_path = '' as $$
  with up as (
    insert into public.provider_usage as u (kind, day, count) select p_kind, (now() at time zone 'Asia/Taipei')::date, 1 where p_limit > 0
    on conflict (kind, day) do update set count = u.count + 1 where u.count < p_limit returning 1)
  select exists (select 1 from up);
$$;
-- 搶「這次由誰去查」:同一航班同時多人查詢,只有一個人真的向資料商付費
create function public.claim_flight(p_no text, p_day date, p_ttl_min int) returns boolean
language sql security definer set search_path = '' as $$
  with up as (
    insert into public.flight_cache as f (flight_no, day, payload, claimed_at) values (p_no, p_day, null, now())
    on conflict (flight_no, day) do update set claimed_at = now()
      where f.claimed_at < now() - interval '30 seconds' and (f.fetched_at is null or f.fetched_at < now() - make_interval(mins => p_ttl_min)) returning 1)
  select exists (select 1 from up);
$$;
revoke all on function public.consume_provider(text, int), public.claim_flight(text, date, int) from public, anon, authenticated;
grant execute on function public.consume_provider(text, int), public.claim_flight(text, date, int) to service_role;

-- ===== 權限 =====
create function public.owns_trip(t uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.trips where id = t and user_id = (select auth.uid()));
$$;
revoke all on function public.owns_trip(uuid) from public, anon;
grant execute on function public.owns_trip(uuid) to authenticated;

do $$ declare t text; begin
  foreach t in array array['profiles','trips','itinerary_days','itinerary_items','bookings','expenses','trip_tasks','messages','favorites','block_templates','flight_cache','provider_usage','agencies','agency_offers','price_refs','agency_leads','ai_usage'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['profiles','trips','favorites','block_templates'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy own on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
  foreach t in array array['itinerary_days','itinerary_items','bookings','expenses','trip_tasks','messages'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy own on public.%I for all to authenticated using (public.owns_trip(trip_id)) with check (public.owns_trip(trip_id))', t);
  end loop;
end $$;

grant select on public.agencies, public.agency_offers, public.price_refs to authenticated;
create policy read_verified on public.agencies for select to authenticated using (verified and license_no is not null);
create policy read_active on public.agency_offers for select to authenticated
  using (active and exists (select 1 from public.agencies a where a.id = agency_id and a.verified));
create policy read_refs on public.price_refs for select to authenticated using (true);

-- 名單只能透過 create_lead 建立:Email、時間、內容都由資料庫填,使用者無法冒用他人資料
grant select on public.agency_leads to authenticated;
create policy lead_read on public.agency_leads for select to authenticated using (user_id = (select auth.uid()));
create function public.create_lead(p_offer uuid, p_trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); t public.trips; a uuid; mail text;
begin
  select * into t from public.trips where id = p_trip and user_id = u;
  if not found then raise exception 'trip not found'; end if;
  select o.agency_id into a from public.agency_offers o join public.agencies g on g.id = o.agency_id where o.id = p_offer and o.active and g.verified and g.license_no is not null;
  if a is null then raise exception 'offer not found'; end if;
  select email into mail from auth.users where id = u;
  if mail is null then raise exception 'no email'; end if;
  insert into public.agency_leads (user_id, agency_id, offer_id, trip_id, contact_email, message)
    values (u, a, p_offer, p_trip, mail, format('%s %s 到 %s,%s 人,預算 %s', t.destination, t.depart_date, t.return_date, t.travelers, coalesce(t.budget::text, '未填')))
    on conflict do nothing;   -- 重按或重試不會重複建立
end $$;
revoke all on function public.create_lead(uuid, uuid) from public, anon;
grant execute on function public.create_lead(uuid, uuid) to authenticated;

-- 整批換掉行程:一次交易,中途失敗會完整保留舊行程
create function public.replace_plan(p_trip uuid, p_days jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  -- 鎖住這趟旅程:兩台裝置同時套用行程時排隊執行,不會變成兩份
  perform 1 from public.trips where id = p_trip and user_id = (select auth.uid()) for update;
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
revoke all on function public.replace_plan(uuid, jsonb) from public, anon;
grant execute on function public.replace_plan(uuid, jsonb) to authenticated;

-- 一次更新多個項目的順序、天數、時間、完成狀態;全部成功或全部不變
create function public.patch_items(p_trip uuid, p_items jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  perform 1 from public.trips where id = p_trip and user_id = (select auth.uid()) for update;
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
revoke all on function public.patch_items(uuid, jsonb) from public, anon;
grant execute on function public.patch_items(uuid, jsonb) to authenticated;
