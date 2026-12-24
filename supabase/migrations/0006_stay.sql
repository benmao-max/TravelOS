-- 住宿積木。已經跑過 0005 的專案接著跑這一份即可;重跑也不會壞。
alter table public.itinerary_items drop constraint if exists itinerary_items_kind_check;
alter table public.itinerary_items add constraint itinerary_items_kind_check check (kind in ('start','place','meal','transport','meet','split','free','stay','memo'));
alter table public.block_templates drop constraint if exists block_templates_kind_check;
alter table public.block_templates add constraint block_templates_kind_check check (kind in ('start','place','meal','transport','meet','split','free','stay','memo'));
