-- 起點是使用者住的城市、一趟可以去好幾站。已經跑過 0003 的專案接著跑這一份即可;重跑也不會壞。
-- 只存到城市,不存住址。
create or replace function public.ok_base(x jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(x) = 'object' and length(x::text) <= 400 and jsonb_typeof(x->'name') = 'string' and length(x->>'name') between 1 and 60
    and (coalesce(jsonb_typeof(x->'lat'), 'null') = 'null' or (jsonb_typeof(x->'lat') = 'number' and (x->>'lat')::float8 between -90 and 90))
    and (coalesce(jsonb_typeof(x->'lng'), 'null') = 'null' or (jsonb_typeof(x->'lng') = 'number' and (x->>'lng')::float8 between -180 and 180))
    and (coalesce(jsonb_typeof(x->'country'), 'null') = 'null' or x->>'country' ~ '^[A-Z0-9]{2,4}$')
$$;
create or replace function public.ok_stops(l jsonb) returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(l) <> 'array' then false else jsonb_array_length(l) between 2 and 8
    and not exists (select 1 from jsonb_array_elements(l) as s(x) where not public.ok_base(x) or jsonb_typeof(x->'nights') is distinct from 'number' or (x->>'nights')::float8 not between 0 and 30) end
$$;
revoke all on function public.ok_base(jsonb), public.ok_stops(jsonb) from public, anon; grant execute on function public.ok_base(jsonb), public.ok_stops(jsonb) to authenticated, service_role;
alter table public.profiles add column if not exists home jsonb;
alter table public.profiles drop constraint if exists profiles_home_check; alter table public.profiles add constraint profiles_home_check check (home is null or public.ok_base(home));
alter table public.trips add column if not exists origin jsonb, add column if not exists stops jsonb;
alter table public.trips drop constraint if exists trips_origin_check; alter table public.trips add constraint trips_origin_check check (origin is null or public.ok_base(origin));
alter table public.trips drop constraint if exists trips_stops_check; alter table public.trips add constraint trips_stops_check check (stops is null or public.ok_stops(stops));
