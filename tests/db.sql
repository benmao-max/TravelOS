\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = warning;
-- 模擬 Supabase 的 auth 環境
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth to public; grant execute on function auth.uid() to public; grant usage on schema public to anon, authenticated, service_role;
\ir ../supabase/migrations/0001_init.sql
\ir ../supabase/migrations/0002_travel_mode.sql
\ir ../supabase/migrations/0002_travel_mode.sql
\ir ../supabase/migrations/0003_sharing.sql
\ir ../supabase/migrations/0003_sharing.sql
\ir ../supabase/migrations/0004_route.sql
\ir ../supabase/migrations/0004_route.sql
\ir ../supabase/migrations/0005_memory.sql
\ir ../supabase/migrations/0005_memory.sql
\ir ../supabase/migrations/0006_stay.sql
\ir ../supabase/migrations/0006_stay.sql
\ir ../supabase/seed_demo.sql
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','a@x'),('00000000-0000-0000-0000-00000000000b','b@x');
create table public.r (n serial, name text, ok boolean); grant all on public.r to public; grant all on sequence public.r_n_seq to public;
create function public.denied(q text) returns boolean language plpgsql security invoker as $$ begin execute q; return false; exception when others then return true; end $$;

-- A 建立資料
set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000a';
insert into trips (id,title,destination,depart_date,return_date) values ('10000000-0000-0000-0000-000000000001','東京','東京','2027-03-10','2027-03-14') returning id \gset
select from replace_plan('10000000-0000-0000-0000-000000000001', '[{"day_no":1,"note":"淺草","items":[{"title":"A","kind":"place","start_time":"09:00","duration_min":60,"lat":35.1,"lng":139.1},{"title":"B","kind":"meal"}]},{"day_no":2,"note":null,"items":[]}]');
insert into bookings (trip_id,type,title,start_local,price) values ('10000000-0000-0000-0000-000000000001','flight','BR198','2027-03-10T14:30',100);
insert into expenses (trip_id,category,amount) values ('10000000-0000-0000-0000-000000000001','餐飲',10);
insert into trip_tasks (trip_id,key) values ('10000000-0000-0000-0000-000000000001','esim'); insert into messages (trip_id,role,content) values ('10000000-0000-0000-0000-000000000001','user','hi');
insert into favorites (place_id) values ('東京-淺草寺'); insert into profiles (display_name) values ('A');
select from (select create_lead(id,'10000000-0000-0000-0000-000000000001') from agency_offers offset 0) z; select from (select create_lead(id,'10000000-0000-0000-0000-000000000001') from agency_offers offset 0) z;
insert into r(name,ok) select '名單不重複且 Email 由系統填', count(*)=1 and min(contact_email)='a@x' from agency_leads;
insert into r(name,ok) values ('不能直接偽造名單', denied($q$insert into agency_leads(agency_id,contact_email) values('00000000-0000-0000-0000-0000000000a1','victim@x')$q$)), ('空值不會清掉行程', denied($q$select replace_plan('10000000-0000-0000-0000-000000000001',null)$q$)), ('過長內容會被擋', denied($q$update trips set needs=array[repeat('x',9999)]$q$) and denied($q$update bookings set location=repeat('x',9999)$q$)), ('NaN 金額會被擋', denied($q$update trips set budget='NaN'$q$) and denied($q$update expenses set amount='Infinity'$q$));
insert into r(name,ok) values ('調整順序全有或全無', denied($q$select patch_items('10000000-0000-0000-0000-000000000001', (select jsonb_agg(jsonb_build_object('id',id,'patch',jsonb_build_object('sort_order',9))) || '[{"id":"00000000-0000-0000-0000-000000000000","patch":{}}]' from itinerary_items))$q$) and (select max(sort_order) from itinerary_items)=1);
select from patch_items('10000000-0000-0000-0000-000000000001', (select jsonb_agg(jsonb_build_object('id',id,'patch',jsonb_build_object('sort_order',1-sort_order,'start_time',case when title='B' then '08:00' end))) from itinerary_items));
insert into r(name,ok) select '調整順序成功', array_agg(title||coalesce(start_time::text,'-') order by sort_order)=array['B08:00:00','A-'] from itinerary_items;
select from patch_items('10000000-0000-0000-0000-000000000001', (select jsonb_agg(jsonb_build_object('id',id,'patch',jsonb_build_object('sort_order',1-sort_order))) from itinerary_items));
insert into r(name,ok) select '套用行程寫入正確順序', (select array_agg(title order by sort_order) from itinerary_items) = array['A','B'] and (select count(*) from itinerary_days)=2;
insert into r(name,ok) values ('重排失敗時保留舊行程', denied($q$select replace_plan('10000000-0000-0000-0000-000000000001','[{"day_no":1,"items":[{"title":"X","kind":"壞"}]}]')$q$) and (select count(*) from itinerary_items)=2);
insert into r(name,ok) values ('空行程不會清掉資料', denied($q$select replace_plan('10000000-0000-0000-0000-000000000001','[]')$q$) and (select count(*) from itinerary_items)=2);
insert into r(name,ok) values ('出發地與好幾站存得進去', not denied($q$update trips set origin='{"name":"台北","lat":25.04,"lng":121.55,"country":"TW"}', stops='[{"name":"東京","lat":35.6,"lng":139.7,"country":"JP","nights":2},{"name":"首爾","lat":null,"lng":null,"country":null,"nights":2}]'$q$));
insert into r(name,ok) values ('讀回來一樣', (select stops->1->>'name' = '首爾' and origin->>'name' = '台北' from trips)),
 ('格式不對的站點會被擋', denied($q$update trips set stops='[{"name":"東京","nights":2}]'$q$) and denied($q$update trips set stops='{"a":1}'$q$) and denied($q$update trips set stops='[{"name":"東京","nights":2},{"name":"首爾"}]'$q$) and denied($q$update trips set stops='[{"name":"東京","nights":2},{"name":"","nights":1}]'$q$) and denied($q$update trips set stops=(select jsonb_agg(jsonb_build_object('name','x','nights',1)) from generate_series(1,9))$q$)),
 ('格式不對的出發地會被擋', denied($q$update trips set origin='{"name":5}'$q$) and denied($q$update trips set origin='"台北"'$q$) and denied($q$update trips set origin='{"name":"x","lat":999}'$q$) and denied($q$update trips set origin=jsonb_build_object('name','x','more',repeat('x',500))$q$) and denied($q$update trips set origin='{"name":"x","country":"tw!"}'$q$)),
 ('住的城市存在自己的資料裡', not denied($q$update profiles set home='{"name":"高雄"}'$q$) and denied($q$update profiles set home='[]'$q$));
insert into r(name,ok) values ('AI 記憶存得進去', not denied($q$update trips set memo='{"asks":[{"id":"1","text":"不要太早起"}],"base":[{"i":"x","d":1,"t":"10:00","m":60,"n":"淺草寺","k":"place"}],"gone":[]}'$q$)),
 ('格式不對或太大的記憶會被擋', denied($q$update trips set memo='[]'$q$) and denied($q$update trips set memo='{"asks":[]}'$q$) and denied($q$update trips set memo=jsonb_build_object('asks',jsonb_build_array(jsonb_build_object('id','1','text',repeat('x',201))),'base','[]'::jsonb,'gone','[]'::jsonb)$q$) and denied($q$update trips set memo=jsonb_build_object('asks','[]'::jsonb,'gone','[]'::jsonb,'base',(select jsonb_agg(1) from generate_series(1,601)))$q$)),
 ('習慣存在自己的資料裡,格式不對會被擋', not denied($q$update profiles set asks='["少走路"]'$q$) and denied($q$update profiles set asks='["",1]'$q$) and denied($q$update profiles set asks='{}'$q$) and denied($q$update profiles set asks=(select jsonb_agg('x'||g) from generate_series(1,21) g)$q$));
insert into r(name,ok) values ('住宿積木存得進去,不認得的種類照樣擋', not denied($q$insert into itinerary_items(trip_id,day_no,title,kind) select id,1,'東京的住宿','stay' from trips limit 1$q$) and denied($q$insert into itinerary_items(trip_id,day_no,title,kind) select id,1,'x','bed' from trips limit 1$q$));
set timezone='America/New_York';
insert into r(name,ok) select '訂單時間換時區不位移', to_json(start_local)#>>'{}' = '2027-03-10T14:30:00' from bookings;
insert into r(name,ok) values ('回程早於出發會被擋', denied($q$update trips set return_date='2027-03-01'$q$)), ('超過 30 天會被擋', denied($q$update trips set return_date='2027-05-01'$q$)),
 ('不能替別人建旅程', denied($q$insert into trips(user_id,title,destination) values('00000000-0000-0000-0000-00000000000b','x','x')$q$)),
 ('使用者不能改旅行社', denied($q$update agencies set sponsored=true$q$)), ('使用者不能新增方案', denied($q$insert into price_refs(destination,component,unit,price_pp) values('x','hotel','night',1)$q$)),
 ('使用者不能直接扣/重設 AI 額度', denied($q$select consume_ai_quota('00000000-0000-0000-0000-00000000000a',5)$q$) and denied($q$delete from ai_usage$q$) and denied($q$select * from ai_usage$q$)),
 ('看得到已核對的方案', (select count(*) from agency_offers)=1);
insert into r(name,ok) values ('航班動態放得下飛機照片與位置,但有上限', not denied($q$update bookings set live=jsonb_build_object('x',repeat('x',4500))$q$) and denied($q$update bookings set live=jsonb_build_object('x',repeat('x',5100))$q$) and denied($q$update bookings set live='[]'$q$)); update bookings set live=null;
insert into r(name,ok) values ('登機時間與地球位置有範圍限制', not denied($q$update bookings set board_min=35$q$) and denied($q$update bookings set board_min=999$q$) and not denied($q$update trips set lat=-23.55,lng=-46.63,country='BR'$q$) and denied($q$update trips set lat=99$q$) and denied($q$update trips set country='<x>'$q$)), ('使用者不能自己扣或退地圖額度', denied($q$select spend('00000000-0000-0000-0000-00000000000a','maps',1,9,9)$q$) and denied($q$select unspend('00000000-0000-0000-0000-00000000000a','maps',9)$q$)); update bookings set board_min=null; update trips set lat=null,lng=null,country=null;
insert into block_templates(title,kind,data) values ('我的積木','place','{"guide":"早上去"}');
insert into itinerary_items(id,trip_id,day_no,title,kind,data) values ('30000000-0000-0000-0000-0000000000aa','10000000-0000-0000-0000-000000000001',2,'集合','meet','{"people":[{"name":"小美","here":false}]}');
insert into r(name,ok) values ('積木內容太大或格式錯會被擋', denied($q$update itinerary_items set data=jsonb_build_object('guide',repeat('x',13000))$q$) and denied($q$update itinerary_items set data='[]'$q$)), ('航班編號格式', denied($q$update bookings set flight_no='br 198'$q$) and not denied($q$update bookings set flight_no='BR198', live='{"state":"delayed"}'$q$)), ('使用者碰不到航班快取', denied('select * from flight_cache'));
select from replace_plan('10000000-0000-0000-0000-000000000001', '[{"day_no":3,"items":[{"title":"搭車","kind":"transport","data":{"mode":"metro"}},{"title":"A","kind":"place","data":null}]}]');
insert into r(name,ok) select '套用草稿保留積木內容', count(*) filter (where data->>'mode'='metro')=1 and count(*) filter (where data is null)=1 from itinerary_items;
-- B 偷看 A
set request.uid = '00000000-0000-0000-0000-00000000000b';
insert into r(name,ok) select 'B 看不到 A 的 '||t, not exists(select 1 from (select 1 from trips where t='trips' union all select 1 from itinerary_days where t='itinerary_days' union all select 1 from itinerary_items where t='itinerary_items' union all select 1 from bookings where t='bookings' union all select 1 from expenses where t='expenses' union all select 1 from trip_tasks where t='trip_tasks' union all select 1 from messages where t='messages' union all select 1 from favorites where t='favorites' union all select 1 from profiles where t='profiles' union all select 1 from agency_leads where t='agency_leads' union all select 1 from block_templates where t='block_templates') z)
 from unnest(array['trips','itinerary_days','itinerary_items','bookings','expenses','trip_tasks','messages','favorites','profiles','agency_leads','block_templates']) t;
insert into r(name,ok) values ('B 不能塞資料進 A 的旅程', denied($q$insert into itinerary_items(trip_id,day_no,title) values('10000000-0000-0000-0000-000000000001',1,'x')$q$)),
 ('B 不能重排 A 的行程', denied($q$select replace_plan('10000000-0000-0000-0000-000000000001','[{"day_no":1,"items":[]}]')$q$)),
 ('B 不能拿 A 的旅程送名單', denied($q$select create_lead((select id from agency_offers limit 1),'10000000-0000-0000-0000-000000000001')$q$)),
 ('B 不能調整 A 的項目', denied($q$select patch_items('10000000-0000-0000-0000-000000000001','[]')$q$));
insert into trips (id,title,destination) values ('20000000-0000-0000-0000-000000000002','B','大阪');
insert into itinerary_items(id,trip_id,day_no,title) values ('30000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002',1,'x');
insert into r(name,ok) values ('B 不能把項目搬進 A 的旅程', denied($q$update itinerary_items set trip_id='10000000-0000-0000-0000-000000000001'$q$));
update trips set title='hacked'; delete from bookings;
reset role; set role anon;
insert into r(name,ok) values ('未登入什麼都讀不到', denied('select * from trips') and denied('select * from agency_offers') and denied('select * from agency_leads'));
reset role;
insert into r(name,ok) select 'B 的更新刪除影響不到 A', (select title from trips where id='10000000-0000-0000-0000-000000000001')='東京' and (select count(*) from bookings)=1;
update agencies set verified=false; set role authenticated;
insert into r(name,ok) values ('未核對的旅行社與方案不顯示', (select count(*) from agencies)=0 and (select count(*) from agency_offers)=0); reset role;
set role service_role;
insert into r(name,ok) select 'AI 額度剛好用到上限就停', array_agg(consume_ai_quota('00000000-0000-0000-0000-00000000000b',3))=array[true,true,true,false,false] from generate_series(1,5);
select from refund_ai_quota('00000000-0000-0000-0000-00000000000b'); insert into r(name,ok) values ('AI 失敗會退回一次額度', consume_ai_quota('00000000-0000-0000-0000-00000000000b',3) and not consume_ai_quota('00000000-0000-0000-0000-00000000000b',3));
insert into r(name,ok) values ('同一航班只有一人能去查', claim_flight('BR198','2027-03-10',5) and not claim_flight('BR198','2027-03-10',5)), ('全站總量上限', consume_provider('flight',2) and consume_provider('flight',2) and not consume_provider('flight',2));
insert into r(name,ok) select '一次扣好幾格:超過個人或全站上限都不扣', array[spend(u,'m',4,10,9), spend(u,'m',4,10,9), spend(u,'m',4,10,9), spend(u,'m',1,8,99), spend(u,'m',0,0,0)] = array['ok','ok','total','user','ok'] from (select '00000000-0000-0000-0000-00000000000a'::uuid u) z;
insert into r(name,ok) select '被擋下的那次沒有留在帳上', (select count from provider_usage where kind='m')=8 and (select count from ai_usage where kind='m')=8;
select unspend('00000000-0000-0000-0000-00000000000a','m',4) \g /dev/null
insert into r(name,ok) select '退回後個人與全站一起減少', (select count from provider_usage where kind='m')=4 and (select count from ai_usage where kind='m')=4;
insert into r(name,ok) values ('上限 0 = 全部關閉', not consume_ai_quota('00000000-0000-0000-0000-00000000000a',0)); reset role;
-- ===== 多人共編 =====
insert into auth.users values ('00000000-0000-0000-0000-00000000000c','c@x'),('00000000-0000-0000-0000-00000000000d','d@x'); update public.agencies set verified=true;
create table public.k (n text primary key, v text); grant all on public.k to public;
set role authenticated; set request.uid='00000000-0000-0000-0000-00000000000a'; \set T '''10000000-0000-0000-0000-000000000001'''
insert into k select 'edit', code from make_invite(:T,'editor'); insert into k select 'view', code from make_invite(:T,'viewer'); insert into k select 'again', code from make_invite(:T,'editor');
insert into messages(trip_id,role,content) values (:T,'user','A 的祕密問題'); insert into trip_tasks(trip_id,key) values (:T,'pack:passport'),(:T,'hotel') on conflict do nothing;
insert into r(name,ok) select '邀請碼 10 碼、同權限重複索取是同一組、不同權限不同組', length((select v from k where n='edit'))=10 and (select v from k where n='edit')=(select v from k where n='again') and (select v from k where n='edit')<>(select v from k where n='view');
set request.uid='00000000-0000-0000-0000-00000000000b';
insert into r(name,ok) values ('加入前:看不到旅程、成員、邀請碼、變更與版本', (select count(*) from trips where id=:T)+(select count(*) from trip_members)+(select count(*) from trip_invites)+(select count(*) from trip_events)+(select count(*) from trip_ticks)=0 and sync_trip(:T,1) is null),
 ('不能幫別人的旅程產生邀請碼', denied($q$select make_invite('10000000-0000-0000-0000-000000000001','editor')$q$)), ('不能自己把自己加進去', denied($q$insert into trip_members values('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000b','editor')$q$)),
 ('錯的邀請碼進不去', join_trip('AAAAAAAAAA')->>'error'='none' and join_trip(null)->>'error'='none' and join_trip('%')->>'error'='none');
insert into k select 'peek', peek_invite((select lower(left(v,5))||'-'||right(v,5) from k where n='edit'))::text;
insert into r(name,ok) select '加入前可以先看是哪一趟,但不給編號', v::jsonb->>'title'='東京' and v::jsonb->>'owner'='A' and v::jsonb->>'trip_id' is null and v::jsonb->>'role'='editor' from k where n='peek';
select join_trip((select v from k where n='edit')) \g /dev/null
insert into r(name,ok) values ('加入後看得到行程、訂單與花費', (select count(*) from trips where id=:T)=1 and (select count(*) from itinerary_items where trip_id=:T)>0 and (select count(*) from bookings where trip_id=:T)=1 and (select count(*) from expenses where trip_id=:T)=1),
 ('看不到別人的 AI 對話與行李清單,看得到共同的進度', (select count(*) from messages where trip_id=:T)=0 and (select count(*) from trip_tasks where trip_id=:T and key like 'pack%')=0 and (select count(*) from trip_tasks where trip_id=:T and key='hotel')=1);
insert into itinerary_items(id,trip_id,day_no,title) values ('30000000-0000-0000-0000-0000000000b1',:T,1,'B 加的'); select from patch_items(:T, '[{"id":"30000000-0000-0000-0000-0000000000b1","patch":{"start_time":"10:00"}}]'); update trips set title='一起去東京' where id=:T; insert into trip_tasks(trip_id,key) values (:T,'pack:passport'),(:T,'esim');
insert into r(name,ok) values ('可以編輯的人能改行程、旅程名稱與勾選', (select start_time from itinerary_items where id='30000000-0000-0000-0000-0000000000b1')='10:00' and (select title from trips where id=:T)='一起去東京' and (select count(*) from trip_tasks where trip_id=:T and key like 'pack%')=1),
 ('編輯者不能搶走旅程、改分享設定、管成員或邀請碼', denied($q$update trips set user_id='00000000-0000-0000-0000-00000000000b' where id='10000000-0000-0000-0000-000000000001'$q$) and denied($q$update trips set share_orders=false where id='10000000-0000-0000-0000-000000000001'$q$) and denied($q$select make_invite('10000000-0000-0000-0000-000000000001','editor',true)$q$) and (select count(*) from trip_invites)=0),
 ('編輯者不能用這趟旅程送名單給旅行社', denied($q$select create_lead((select id from agency_offers limit 1),'10000000-0000-0000-0000-000000000001')$q$)), ('不能冒用別人的名字留變更紀錄', denied($q$insert into trip_events(trip_id,user_id,what) values('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a','x')$q$));
insert into trip_events(trip_id,what) values (:T,'加入「B 加的」'); delete from trips where id=:T; delete from trip_tasks where trip_id=:T and key='hotel'; delete from trip_tasks where trip_id=:T and key='pack:passport';
insert into r(name,ok) select '同步:版本、成員、是誰改的', (z->>'rev')::int>0 and jsonb_array_length(z->'people')=2 and z->'people'->0->>'name'='A' and z->'people'->0->>'role'='owner' and (z->'people'->1->>'me')::bool and z->'people'->1->>'day'='2' and z->'events'->0->>'what'='加入「B 加的」' and (z->'events'->0->>'me')::bool from (select sync_trip(:T,2) z) q;
set request.uid='00000000-0000-0000-0000-00000000000a';
insert into r(name,ok) values ('編輯者刪不掉旅程', (select count(*) from trips where id=:T)=1), ('共同的進度誰取消都算,護照與上網這類各自打勾', (select count(*) from trip_tasks where trip_id=:T and key='hotel')=0 and (select count(*) from trip_tasks where trip_id=:T and key='pack:passport')=1 and (select count(*) from trip_tasks where trip_id=:T and key='esim')=1);
-- 點名與待辦只改那一格
set request.uid='00000000-0000-0000-0000-00000000000b'; update itinerary_items set data='{"guide":"g","people":[{"name":"小美","here":false},{"name":"阿哲","here":false}],"todo":[{"t":"求籤","done":false}]}' where id='30000000-0000-0000-0000-0000000000b1';
select set_mark(:T,'30000000-0000-0000-0000-0000000000b1','people','小美',true), set_mark(:T,'30000000-0000-0000-0000-0000000000b1','todo','求籤',true) \g /dev/null
insert into r(name,ok) values ('點名與待辦只改那一格', (select data from itinerary_items where id='30000000-0000-0000-0000-0000000000b1')='{"guide":"g","people":[{"name":"小美","here":true},{"name":"阿哲","here":false}],"todo":[{"t":"求籤","done":true}]}'::jsonb), ('點名的欄位不能亂填', denied($q$select set_mark('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-0000000000b1','guide','x',true)$q$));
-- 只能看
set request.uid='00000000-0000-0000-0000-00000000000c'; select join_trip((select v from k where n='view')) \g /dev/null
update itinerary_items set title='hack' where trip_id=:T; delete from itinerary_items where trip_id=:T; update trips set title='hack' where id=:T; update bookings set title='hack' where trip_id=:T; delete from expenses where trip_id=:T; update trip_members set role='editor' where user_id='00000000-0000-0000-0000-00000000000c'; insert into trip_tasks(trip_id,key) values (:T,'pack:card');
insert into r(name,ok) values ('只能看的人改不了任何東西', (select count(*) from itinerary_items where trip_id=:T and title='hack')=0 and (select count(*) from itinerary_items where trip_id=:T)>0 and (select title from trips where id=:T)<>'hack' and (select count(*) from bookings where trip_id=:T and title='hack')=0 and (select count(*) from expenses where trip_id=:T)=1 and denied($q$insert into itinerary_items(trip_id,day_no,title) values('10000000-0000-0000-0000-000000000001',1,'x')$q$) and denied($q$select patch_items('10000000-0000-0000-0000-000000000001','[]')$q$) and denied($q$insert into trip_tasks(trip_id,key) values('10000000-0000-0000-0000-000000000001','hotel')$q$) and denied($q$insert into trip_events(trip_id,what) values('10000000-0000-0000-0000-000000000001','x')$q$) and denied($q$select set_mark('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-0000000000b1','people','阿哲',true)$q$)),
 ('只能看的人不能自己升級,但可以勾自己的行李', (select role from trip_members where user_id='00000000-0000-0000-0000-00000000000c')='viewer' and (select count(*) from trip_tasks where trip_id=:T and key='pack:card')=1);
delete from trip_members where user_id='00000000-0000-0000-0000-00000000000b'; insert into r(name,ok) values ('不能移除別的成員', (select count(*) from trip_members)=2);
select join_trip((select v from k where n='edit')) \g /dev/null
insert into r(name,ok) values ('用編輯的邀請碼可以升級', (select role from trip_members where user_id='00000000-0000-0000-0000-00000000000c')='editor'); select join_trip((select v from k where n='view')) \g /dev/null
insert into r(name,ok) values ('不會被降級', (select role from trip_members where user_id='00000000-0000-0000-0000-00000000000c')='editor');
-- 擁有者管理
set request.uid='00000000-0000-0000-0000-00000000000a'; update trip_members set role='viewer' where user_id='00000000-0000-0000-0000-00000000000c';
insert into r(name,ok) values ('改成只能看時,可以編輯的邀請碼一起作廢', (select string_agg(role, ',') from trip_invites where trip_id=:T)='viewer'); update trips set share_orders=false where id=:T; insert into trip_events(trip_id,what,money) values (:T,'記了一筆花費「求婚戒指」',true); insert into r(name,ok) values ('擁有者看得到自己的花費紀錄', sync_trip(:T,1)->'events'->0->>'what'='記了一筆花費「求婚戒指」');
insert into k select 'new', code from make_invite(:T,'editor',true);
insert into r(name,ok) values ('擁有者自己仍看得到訂單', (select count(*) from bookings where trip_id=:T)=1), ('換新的邀請碼', (select v from k where n='new')<>(select v from k where n='edit'));
set request.uid='00000000-0000-0000-0000-00000000000b';
insert into r(name,ok) values ('關掉訂單分享後,旅伴看不到也加不了訂單與花費', (select count(*) from bookings where trip_id=:T)+(select count(*) from expenses where trip_id=:T)=0 and denied($q$insert into bookings(trip_id,type,title) values('10000000-0000-0000-0000-000000000001','hotel','x')$q$) and (select count(*) from itinerary_items where trip_id=:T)>0);
insert into r(name,ok) values ('沒有分享訂單時,變更紀錄也看不到訂單與花費', (select count(*) from trip_events where money)=0 and not (sync_trip(:T,1)::text like '%求婚%'));
insert into trip_tasks(trip_id,key) values (:T,'transport:ok'),(:T,'money');
delete from trip_members where user_id='00000000-0000-0000-0000-00000000000b'; reset role; insert into r(name,ok) values ('離開的人勾過的共同進度留給主人,自己的勾選清掉', (select string_agg(key||user_id::text, ',') from trip_tasks where key in ('transport:ok','money'))='transport:ok00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into r(name,ok) values ('退出後什麼都看不到', (select count(*) from trips where id=:T)+(select count(*) from itinerary_items where trip_id=:T)+(select count(*) from trip_events)=0 and sync_trip(:T,1) is null);
insert into r(name,ok) values ('舊的邀請碼失效', join_trip((select v from k where n='edit'))->>'error'='none');
set request.uid='00000000-0000-0000-0000-00000000000d';
insert into r(name,ok) select '一直猜邀請碼會被擋', bool_or(z->>'error'='busy') and not bool_or(z ? 'title') from (select peek_invite('ZZZZZZZZ'||n) z from generate_series(10,34) n) q; insert into r(name,ok) values ('被擋後連對的也不給', join_trip((select v from k where n='new'))->>'error'='busy');
insert into r(name,ok) values ('碰不到嘗試次數與內部函式', denied('delete from invite_tries') and denied($q$select tick(array['10000000-0000-0000-0000-000000000001'::uuid])$q$) and denied($q$select name_of('00000000-0000-0000-0000-00000000000a')$q$) and denied($q$select try_invite('x')$q$));
reset role; set role anon; insert into r(name,ok) values ('未登入不能用邀請功能', denied($q$select peek_invite('x')$q$) and denied($q$select join_trip('x')$q$) and denied('select * from trip_members')); reset role;
update trip_invites set expires_at=now()-interval '1 minute'; delete from invite_tries; set role authenticated; insert into r(name,ok) values ('過期的邀請碼不能用', join_trip((select v from k where n='new'))->>'error'='none'); reset role;
insert into trip_events(trip_id,user_id,what) select :T,'00000000-0000-0000-0000-00000000000a','x'||n from generate_series(1,230) n; insert into r(name,ok) values ('變更紀錄只留最近 200 筆', (select count(*) from trip_events where trip_id=:T)=200);
select rev as r0 from trip_ticks where trip_id=:T \gset
set role authenticated; set request.uid='00000000-0000-0000-0000-00000000000a'; select from patch_items(:T,(select jsonb_agg(jsonb_build_object('id',id,'patch','{"done":true}'::jsonb)) from itinerary_items where trip_id=:T)); reset role;
insert into r(name,ok) values ('一次改很多塊只通知一次', (select rev from trip_ticks where trip_id=:T)=:r0+1);
set role authenticated; insert into trip_tasks(trip_id,key) values (:T,'pack:x'),(:T,'pack:y'); delete from trip_tasks where key='pack:x'; reset role; insert into r(name,ok) values ('自己的勾選不吵到旅伴', (select rev from trip_ticks where trip_id=:T)=:r0+1);
insert into trips(id,user_id,title,destination,travelers) values('10000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-00000000000a','自己的','大阪',1); set role authenticated; update bookings set trip_id='10000000-0000-0000-0000-0000000000a2' where trip_id=:T; reset role; insert into r(name,ok) values ('訂單移到別趟,原本的旅伴也會收到通知', (select rev from trip_ticks where trip_id=:T)=:r0+2);
set role authenticated; delete from trip_members where trip_id=:T; reset role; insert into r(name,ok) values ('最後一位旅伴離開後也通知主人,移除時邀請碼作廢', (select rev from trip_ticks where trip_id=:T)=:r0+3 and not exists(select 1 from trip_invites where trip_id=:T));
insert into trip_members(trip_id,user_id,role) values (:T,'00000000-0000-0000-0000-00000000000c','viewer'); insert into itinerary_items(trip_id,day_no,title) values('20000000-0000-0000-0000-000000000002',1,'y'); insert into r(name,ok) values ('沒有旅伴的旅程不通知', not exists(select 1 from trip_ticks where trip_id='20000000-0000-0000-0000-000000000002'));
delete from auth.users where email='a@x'; insert into r(name,ok) values ('擁有者刪除帳號,共享的旅程一起消失', (select count(*) from trip_members)+(select count(*) from trip_events)+(select count(*) from trip_ticks)+(select count(*) from trip_invites)=0);
insert into r(name,ok) values ('刪除帳號會清光個人資料', (select count(*) from trips where user_id='00000000-0000-0000-0000-00000000000a')+(select count(*) from bookings)+(select count(*) from expenses)+(select count(*) from messages)+(select count(*) from agency_leads)+(select count(*) from favorites)+(select count(*) from profiles)=0);
\pset format unaligned
\pset tuples_only on
select case when ok then '✓ ' else '✗ ' end||name from r order by n;
select '資料庫 '||count(*) filter (where ok)||'/'||count(*)||' 通過' from r;
select 1/(case when bool_and(ok) then 1 else 0 end) from r;
