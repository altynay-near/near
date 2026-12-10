-- =====================================================================
--  NEAR v16.6 — точный подсчет просмотров (шаг 1 NEAR Insights)
--  * IP берется из cf-connecting-ip (ставит Cloudflare, клиент подделать не может),
--    хранится только как HMAC с серверным ключом (shield_hash)
--  * гость = случайный visitor_id из приложения; IP — дополнительный сигнал против накрутки
--  * лимиты настраиваются в app_settings.views без выпуска приложения
--  * у каждого засчитанного просмотра запоминается первый источник (лента, карта, профиль, поиск…)
--  * долгосрочная статистика по дням без персональных идентификаторов (post_daily_stats)
--  * отметки "кто смотрел" живут 30 дней, служебные счетчики — 2 дня; уборка каждый день
-- =====================================================================

-- 1. доверенный IP клиента
create or replace function public.req_ip_hash() returns text
language plpgsql stable security definer set search_path = public as $$
declare h jsonb; ip text;
begin
  begin h := current_setting('request.headers', true)::jsonb; exception when others then h := null; end;
  if h is null then return null; end if;
  ip := nullif(trim(h->>'cf-connecting-ip'), '');
  -- запасной вариант: последний адрес, который добавил прокси (первый клиент может подставить сам)
  if ip is null then ip := nullif(trim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', -1)), ''); end if;
  if ip is null then return null; end if;
  return public.shield_hash('ip:' || ip);
end $$;

-- 2. настройки (меняются без выпуска приложения)
alter table public.app_settings add column if not exists views jsonb not null default '{}'::jsonb;
update public.app_settings set views = '{
  "batch_max": 30,
  "guest_post_ip_daily": 20,
  "guest_ip_daily": 3000,
  "viewer_daily": 1500,
  "keep_days": 30
}'::jsonb || coalesce(views, '{}'::jsonb) where id = 1;

create or replace function public.views_cfg(k text, d int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select (views->>k)::int from public.app_settings where id = 1), d) $$;

-- 3. источник первого просмотра и долгосрочная статистика
alter table public.post_views add column if not exists source text;
alter table public.post_stats add column if not exists reach int not null default 0;

create table if not exists public.post_daily_stats (
  post_id      uuid not null references public.posts(id) on delete cascade,
  day          date not null,
  views        int not null default 0,
  from_feed    int not null default 0,
  from_map     int not null default 0,
  from_profile int not null default 0,
  from_search  int not null default 0,
  from_other   int not null default 0,
  primary key (post_id, day)
);
alter table public.post_daily_stats enable row level security;
-- статистику по дням видит только автор публикации
drop policy if exists "daily stats author" on public.post_daily_stats;
create policy "daily stats author" on public.post_daily_stats for select
  using (exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid()));

-- служебные счетчики для лимитов (ключи — HMAC IP или id зрителя), живут 2 дня
create table if not exists public.view_counters (
  k   text not null,
  day date not null,
  n   int not null default 0,
  primary key (k, day)
);
alter table public.view_counters enable row level security;

create or replace function public.view_bump(p_key text, p_day date) returns int
language sql security definer set search_path = public as $$
  insert into public.view_counters (k, day, n) values (p_key, p_day, 1)
  on conflict (k, day) do update set n = public.view_counters.n + 1
  returning n $$;
revoke all on function public.view_bump(text, date) from public, anon, authenticated;

-- 4. засчитать просмотры: p_items = [{"id": uuid, "src": "feed"}, ...], p_visitor = id гостя
create or replace function public.post_seen_v2(p_items jsonb, p_visitor text default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  iph text := public.req_ip_hash();
  today date := (now() at time zone 'Asia/Almaty')::date;
  v text; it jsonb; pid uuid; src text; n int := 0; c int;
  bmax int := public.views_cfg('batch_max', 30);
begin
  if jsonb_typeof(p_items) <> 'array' then return 0; end if;
  if uid is not null then v := uid::text;
  elsif p_visitor ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then v := 'g:' || lower(p_visitor);
  elsif iph is not null then v := iph;                       -- старые версии приложения без visitor_id
  else return 0; end if;

  for it in select value from jsonb_array_elements(p_items) limit bmax loop
    begin pid := (it->>'id')::uuid; exception when others then continue; end;
    src := case when it->>'src' in ('feed', 'map', 'profile', 'search') then it->>'src' else 'other' end;
    -- уже засчитан сегодня — повторная отправка ничего не меняет
    continue when exists (select 1 from public.post_views where post_id = pid and viewer = v and day = today);
    -- только видимые чужие публикации
    continue when not exists (select 1 from public.posts p where p.id = pid and p.status in ('active', 'closed') and p.user_id is distinct from uid);
    -- лимиты против накрутки
    continue when public.view_bump('v:' || v, today) > public.views_cfg('viewer_daily', 1500);
    if uid is null and iph is not null then
      continue when public.view_bump('pip:' || pid || ':' || iph, today) > public.views_cfg('guest_post_ip_daily', 20);
      continue when public.view_bump('ip:' || iph, today) > public.views_cfg('guest_ip_daily', 3000);
    end if;

    insert into public.post_views (post_id, viewer, day, source) values (pid, v, today, src) on conflict do nothing;
    if not found then continue; end if;   -- параллельный запрос успел раньше

    -- охват: новый зритель, если за последние 30 дней он этот пост не видел
    c := case when exists (select 1 from public.post_views where post_id = pid and viewer = v and day < today) then 0 else 1 end;
    insert into public.post_stats (post_id, views, reach) values (pid, 1, c)
      on conflict (post_id) do update set views = public.post_stats.views + 1, reach = public.post_stats.reach + c;
    insert into public.post_daily_stats (post_id, day, views, from_feed, from_map, from_profile, from_search, from_other)
      values (pid, today, 1, (src = 'feed')::int, (src = 'map')::int, (src = 'profile')::int, (src = 'search')::int, (src = 'other')::int)
      on conflict (post_id, day) do update set
        views = public.post_daily_stats.views + 1,
        from_feed = public.post_daily_stats.from_feed + excluded.from_feed,
        from_map = public.post_daily_stats.from_map + excluded.from_map,
        from_profile = public.post_daily_stats.from_profile + excluded.from_profile,
        from_search = public.post_daily_stats.from_search + excluded.from_search,
        from_other = public.post_daily_stats.from_other + excluded.from_other;
    n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function public.post_seen_v2(jsonb, text) to anon, authenticated;

-- старые версии приложения продолжают работать через новый подсчет
create or replace function public.post_seen(p_ids uuid[]) returns int
language sql security definer set search_path = public as $$
  select public.post_seen_v2(coalesce((select jsonb_agg(jsonb_build_object('id', x, 'src', 'feed')) from unnest(p_ids) x), '[]'::jsonb), null) $$;
grant execute on function public.post_seen(uuid[]) to anon, authenticated;

-- перенос уже накопленных данных (старые версии считали только ленту)
insert into public.post_daily_stats (post_id, day, views, from_feed)
select post_id, day, count(*), count(*) from public.post_views group by post_id, day
on conflict (post_id, day) do nothing;
update public.post_stats s set reach = greatest(s.reach, d.n)
from (select post_id, count(distinct viewer) n from public.post_views group by post_id) d
where d.post_id = s.post_id;

-- 5. ежедневная уборка: отметки "кто смотрел" — 30 дней, служебные счетчики — 2 дня
create or replace function public.post_views_cleanup() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.post_views where day < (now() at time zone 'Asia/Almaty')::date - public.views_cfg('keep_days', 30);
  delete from public.view_counters where day < (now() at time zone 'Asia/Almaty')::date - 2;
end $$;
revoke all on function public.post_views_cleanup() from public, anon, authenticated;

create extension if not exists pg_cron;
do $$ begin
  perform cron.unschedule('near-views-cleanup');
exception when others then null; end $$;
select cron.schedule('near-views-cleanup', '15 21 * * *', 'select public.post_views_cleanup()');  -- 02:15 по Алматы
