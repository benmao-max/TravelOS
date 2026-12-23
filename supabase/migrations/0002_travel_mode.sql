-- 旅行模式。已經跑過 0001 的專案接著跑這一份即可;重跑也不會壞。
-- 航班動態多了飛機、位置與機場資料,放寬長度上限
alter table public.bookings drop constraint if exists bookings_live_check;
alter table public.bookings add constraint bookings_live_check check (live is null or (jsonb_typeof(live) = 'object' and length(live::text) <= 5000));
-- 照登機證填的登機時間(起飛前幾分鐘),和航班動態分開存
alter table public.bookings add column if not exists board_min int check (board_min between 5 and 180);
-- 在地球上標的位置:同名的城市(例如巴西與美國的聖保羅)靠它分辨
alter table public.trips add column if not exists lat double precision check (lat between -90 and 90);
alter table public.trips add column if not exists lng double precision check (lng between -180 and 180);
alter table public.trips add column if not exists country text check (country ~ '^[A-Z0-9]{2,4}$');

-- 地圖與旅行模式 AI 的用量:一次操作可能呼叫好幾次付費服務,照實際次數扣。個人與全站上限一起檢查
create or replace function public.spend(p_user uuid, p_kind text, p_n int, p_user_limit int, p_total_limit int) returns text
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Taipei')::date;
begin
  if p_n < 1 then return 'ok'; end if;
  insert into public.provider_usage as u (kind, day, count) select p_kind, d, p_n where p_n <= p_total_limit
    on conflict (kind, day) do update set count = u.count + p_n where u.count + p_n <= p_total_limit;
  if not found then return 'total'; end if;
  insert into public.ai_usage as u (user_id, day, kind, count) select p_user, d, p_kind, p_n where p_n <= p_user_limit
    on conflict (user_id, day, kind) do update set count = u.count + p_n where u.count + p_n <= p_user_limit;
  if not found then update public.provider_usage set count = greatest(count - p_n, 0) where kind = p_kind and day = d; return 'user'; end if;
  return 'ok';
end $$;
create or replace function public.unspend(p_user uuid, p_kind text, p_n int) returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage set count = greatest(count - p_n, 0) where user_id = p_user and kind = p_kind and day = (now() at time zone 'Asia/Taipei')::date;
  update public.provider_usage set count = greatest(count - p_n, 0) where kind = p_kind and day = (now() at time zone 'Asia/Taipei')::date;
$$;
revoke all on function public.spend(uuid, text, int, int, int), public.unspend(uuid, text, int) from public, anon, authenticated;
grant execute on function public.spend(uuid, text, int, int, int), public.unspend(uuid, text, int) to service_role;
