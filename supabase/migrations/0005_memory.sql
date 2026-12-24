-- AI 排行程的記憶。已經跑過 0004 的專案接著跑這一份即可;重跑也不會壞。
-- trips.memo:這趟旅程說過的調整,和親手改過的積木(旅伴也看得到、也適用)。profiles.asks:自己每趟旅程都要照做的習慣(只有自己看得到)。
create or replace function public.ok_asks(l jsonb) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(l) <> 'array' then false else jsonb_array_length(l) <= 20
    and not exists (select 1 from jsonb_array_elements(l) as s(x) where jsonb_typeof(x) <> 'string' or length(x #>> '{}') not between 1 and 200) end
$$;
create or replace function public.ok_memo(m jsonb) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(m) <> 'object' or length(m::text) > 120000 or jsonb_typeof(m->'asks') is distinct from 'array' or jsonb_typeof(m->'base') is distinct from 'array' or jsonb_typeof(m->'gone') is distinct from 'array' then false
    else jsonb_array_length(m->'asks') <= 20 and jsonb_array_length(m->'base') <= 600 and jsonb_array_length(m->'gone') <= 60
      and not exists (select 1 from jsonb_array_elements(m->'asks') as s(x) where jsonb_typeof(x->'text') is distinct from 'string' or length(x->>'text') not between 1 and 200) end
$$;
revoke all on function public.ok_asks(jsonb), public.ok_memo(jsonb) from public, anon; grant execute on function public.ok_asks(jsonb), public.ok_memo(jsonb) to authenticated, service_role;
alter table public.trips add column if not exists memo jsonb;
alter table public.trips drop constraint if exists trips_memo_check; alter table public.trips add constraint trips_memo_check check (memo is null or public.ok_memo(memo));
alter table public.profiles add column if not exists asks jsonb;
alter table public.profiles drop constraint if exists profiles_asks_check; alter table public.profiles add constraint profiles_asks_check check (asks is null or public.ok_asks(asks));
