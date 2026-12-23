-- 示範資料,只供開發測試。上線前不要執行;正式資料請換成你查證過的業者與行情。
insert into public.agencies (id, name, license_no, verified) values ('00000000-0000-0000-0000-0000000000a1', '示範旅行社(非真實業者)', 'DEMO', true);
insert into public.agency_offers (agency_id, title, destination, nights, price_pp, min_pax, max_pax, includes, tags, valid_from, valid_to)
values ('00000000-0000-0000-0000-0000000000a1', '示範方案:東京 5 天 4 夜機加酒', '東京', 4, 22000, 2, 10, '{flight,hotel}', '{長輩}', current_date, current_date + 365);
insert into public.price_refs (destination, component, unit, price_pp, source) values ('東京','flight','trip',14000,'示範數字'), ('東京','hotel','night',2500,'示範數字');
