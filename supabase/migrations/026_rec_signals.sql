-- =====================================================================
--  NEAR v16.8 — рекомендации, этап 1: сбор сигналов (10.12.2026)
--  Порядок ленты НЕ меняется: таблицы только копят данные для следующих этапов.
--  * app_settings.recs — все коэффициенты, пороги и сроки (меняются без выпуска приложения)
--  * rec_events — действия вошедшего пользователя с публикацией: чтение, комментарии, медиа,
--    профиль автора, быстрый пропуск, чат по вакансии, "Не интересно". Одна строка на
--    (пользователь, пост, действие, день): повтор только обновляет максимум, накрутки нет.
--    Хранятся recs.keep_days (30) дней, затем удаляются.
--  * rec_prefs — переключатель "Персональные рекомендации" и сброс истории
--  * rec_hidden — "Не интересно": пост скрыт у пользователя
--  * post_imps + post_buckets — показы и просмотры по 15 минутам без идентификаторов (для Trending)
--  * posts.valid_until (срок акции), posts.job_kind (ищу сотрудника / ищу работу),
--    posts.content_at (когда менялось содержание: для пересчета embedding и повторного показа)
--  Демо-аккаунты (nickname demo_*) не попадают ни в события, ни в окна просмотров.
--  Пользователь определяется только по токену (auth.uid()), подменить его из приложения нельзя.
--  Откат: drop function rec_track, rec_hide, rec_hidden_list, rec_prefs_get, rec_set_personal,
--  rec_reset, rec_cfg_public; drop table rec_events, rec_hidden, rec_prefs, post_imps, post_buckets;
--  вернуть post_seen_v2 из 023; колонки posts можно оставить.
-- =====================================================================

-- 1. настройки
alter table public.app_settings add column if not exists recs jsonb not null default '{}'::jsonb;
update public.app_settings set recs = '{
  "algo": "v1",
  "collect": true,
  "keep_days": 30,
  "imp_keep_days": 2,
  "bucket_keep_days": 3,
  "batch_max": 40,
  "user_daily": 3000,
  "guest_imp_daily": 3000,
  "guest_imp_ip_daily": 6000,
  "client": { "read_s": 10, "read_max_s": 300, "cm_read_s": 8, "skip_ms": 800, "imp_ratio": 0.3, "flush_ms": 4000 },
  "cap": { "read": 300, "cm_read": 600, "video": 1, "photo": 5, "cm_open": 5, "expand": 3, "profile": 3, "skip": 1, "job_chat": 1, "not_interested": 1 },
  "weights": {
    "view":     { "stranger": 0.1, "friend": 0.05 },
    "like":     { "stranger": 1,   "friend": 0.5 },
    "read10":   { "stranger": 1.5, "friend": 1 },
    "cm_open":  { "stranger": 1,   "friend": 0.5 },
    "cm_read":  { "stranger": 2,   "friend": 1.5 },
    "expand":   { "stranger": 2,   "friend": 1.5 },
    "video50":  { "stranger": 2,   "friend": 1.5 },
    "video100": { "stranger": 4,   "friend": 3 },
    "comment":  { "stranger": 3,   "friend": 1.5 },
    "profile":  { "stranger": 3,   "friend": 0.5, "topic_share": 0.2 },
    "save":     { "stranger": 5,   "friend": 4 },
    "share":    { "stranger": 5,   "friend": 3 },
    "join":     { "stranger": 10,  "friend": 8 },
    "job_chat": { "stranger": 10,  "friend": 8 },
    "skip":     { "stranger": -0.1, "friend": -0.1 },
    "not_interested": { "stranger": -8, "friend": -8 }
  },
  "trending": {
    "min_viewers": 30, "min_viewers_floor": 10, "audience_ref": 2000,
    "windows_min": [15, 60, 180, 1440],
    "w": { "velocity": 0.25, "quality_read": 0.20, "shares": 0.15, "saves": 0.15, "comments": 0.10, "likes": 0.10, "diversity": 0.05 },
    "friends_share_max": 0.6
  }
}'::jsonb || coalesce(recs, '{}'::jsonb) where id = 1;

create or replace function public.rec_cfg(p text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select recs #> p from public.app_settings where id = 1 $$;
create or replace function public.rec_num(p text[], d numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (recs #>> p)::numeric from public.app_settings where id = 1), d) $$;
revoke all on function public.rec_cfg(text[]) from public, anon, authenticated;
revoke all on function public.rec_num(text[], numeric) from public, anon, authenticated;

-- демо-аккаунты: исключаются из обучения, Trending и метрик
create or replace function public.rec_is_demo(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select nickname like 'demo\_%' from public.profiles where id = p_user), false) $$;
revoke all on function public.rec_is_demo(uuid) from public, anon, authenticated;

-- 2. поля публикации для правил актуальности
alter table public.posts add column if not exists valid_until timestamptz;
alter table public.posts add column if not exists job_kind text;
alter table public.posts add column if not exists content_at timestamptz;
alter table public.posts drop constraint if exists posts_job_kind_check;
alter table public.posts add constraint posts_job_kind_check check (job_kind is null or job_kind in ('hire', 'seek'));
update public.posts set content_at = created_at where content_at is null;
update public.posts set job_kind = case when text like 'Ищу работу:%' then 'seek' else 'hire' end where category = 'job' and job_kind is null;

-- срок акции задает автор (до 60 дней), он же срок актуальности; content_at ставит только сервер
create or replace function public.rec_post_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.category <> 'deal' then new.valid_until := null; end if;
  if new.category <> 'job' then new.job_kind := null;
  elsif new.job_kind is null then new.job_kind := case when tg_op = 'UPDATE' and old.job_kind is not null then old.job_kind else 'hire' end; end if;
  if new.valid_until is not null and (tg_op = 'INSERT' or new.valid_until is distinct from old.valid_until) then
    if new.valid_until <= now() or new.valid_until > now() + interval '60 days' then
      raise exception using errcode = 'NR422', message = 'Срок акции: от сегодня до 60 дней';
    end if;
    new.expires_at := new.valid_until;
  end if;
  if tg_op = 'INSERT' then new.content_at := now();
  elsif new.text is distinct from old.text or new.category is distinct from old.category then new.content_at := now();
  else new.content_at := old.content_at; end if;
  return new;
end $$;
drop trigger if exists posts_zz_rec on public.posts;
create trigger posts_zz_rec before insert or update on public.posts for each row execute function public.rec_post_fields();

-- 3. личные настройки рекомендаций
create table if not exists public.rec_prefs (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  personal   boolean not null default true,
  reset_at   timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.rec_prefs enable row level security;
drop policy if exists "rec_prefs own" on public.rec_prefs;
create policy "rec_prefs own" on public.rec_prefs for select using (user_id = auth.uid());

create or replace function public.rec_personal_on(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select personal from public.rec_prefs where user_id = p_user), true) $$;
revoke all on function public.rec_personal_on(uuid) from public, anon, authenticated;

-- 4. события
create table if not exists public.rec_events (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  post_id    uuid not null references public.posts(id) on delete cascade,
  author_id  uuid not null,
  kind       text not null check (kind in ('read','cm_open','cm_read','expand','photo','video','profile','skip','job_chat','not_interested')),
  day        date not null,
  val        real not null default 1,
  n          smallint not null default 1,
  src        text,
  social     boolean not null default false,   -- автор был другом в момент действия
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, post_id, kind, day)
);
create index if not exists rec_events_user_idx on public.rec_events (user_id, updated_at desc);
create index if not exists rec_events_day_idx on public.rec_events (day);
alter table public.rec_events enable row level security;
drop policy if exists "rec_events own" on public.rec_events;
create policy "rec_events own" on public.rec_events for select using (user_id = auth.uid());

-- "Не интересно"
create table if not exists public.rec_hidden (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  post_id    uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.rec_hidden enable row level security;
drop policy if exists "rec_hidden own" on public.rec_hidden;
create policy "rec_hidden own" on public.rec_hidden for select using (user_id = auth.uid());

-- 5. показы и окна по 15 минут (без идентификаторов в окнах)
create table if not exists public.post_imps (
  post_id uuid not null references public.posts(id) on delete cascade,
  viewer  text not null,
  day     date not null,
  primary key (post_id, viewer, day)
);
alter table public.post_imps enable row level security;   -- политик нет: только через функции

create table if not exists public.post_buckets (
  post_id uuid not null references public.posts(id) on delete cascade,
  t       timestamptz not null,
  imps    int not null default 0,
  views   int not null default 0,
  reach   int not null default 0,
  primary key (post_id, t)
);
create index if not exists post_buckets_t_idx on public.post_buckets (t);
alter table public.post_buckets enable row level security;

create or replace function public.rec_bucket(p_post uuid, p_imps int, p_views int, p_reach int) returns void
language sql security definer set search_path = public as $$
  insert into public.post_buckets (post_id, t, imps, views, reach)
  values (p_post, date_bin('15 minutes', now(), timestamptz '2000-01-01'), p_imps, p_views, p_reach)
  on conflict (post_id, t) do update set imps = public.post_buckets.imps + excluded.imps,
    views = public.post_buckets.views + excluded.views, reach = public.post_buckets.reach + excluded.reach $$;
revoke all on function public.rec_bucket(uuid, int, int, int) from public, anon, authenticated;

-- 6. прием событий: p_items = [{"p": uuid, "k": "read", "v": 14, "s": "feed"}, ...]
create or replace function public.rec_track(p_items jsonb, p_visitor text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  iph text := public.req_ip_hash();
  today date := (now() at time zone 'Asia/Almaty')::date;
  v text; it jsonb; pid uuid; k text; val real; cap real; src text;
  au uuid; cat text; personal boolean; ni int := 0; ne int := 0;
  bmax int := public.rec_num('{batch_max}', 40);
begin
  if jsonb_typeof(p_items) <> 'array' then return jsonb_build_object('imps', 0, 'events', 0); end if;
  if uid is not null then v := uid::text;
  elsif p_visitor ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then v := 'g:' || lower(p_visitor);
  else v := iph; end if;
  personal := uid is not null and coalesce((public.rec_cfg('{collect}'))::boolean, true)
              and public.rec_personal_on(uid) and not public.rec_is_demo(uid);

  for it in select value from jsonb_array_elements(p_items) limit bmax loop
    begin pid := (it->>'p')::uuid; exception when others then continue; end;
    k := it->>'k';
    select p.user_id, p.category into au, cat from public.posts p where p.id = pid and p.status in ('active', 'closed');
    continue when au is null or au = uid or public.rec_is_demo(au);

    if k = 'imp' then
      continue when v is null;
      continue when public.view_bump('ri:' || v, today) > public.rec_num(case when uid is null then '{guest_imp_daily}' else '{user_daily}' end::text[], 3000);
      if uid is null and iph is not null then
        continue when public.view_bump('rip:' || iph, today) > public.rec_num('{guest_imp_ip_daily}', 6000);
      end if;
      continue when uid is not null and public.rec_is_demo(uid);
      insert into public.post_imps (post_id, viewer, day) values (pid, v, today) on conflict do nothing;
      if found then perform public.rec_bucket(pid, 1, 0, 0); ni := ni + 1; end if;
      continue;
    end if;

    continue when not personal;
    continue when k not in ('read','cm_open','cm_read','expand','photo','video','profile','skip','job_chat');
    continue when public.view_bump('re:' || uid, today) > public.rec_num('{user_daily}', 3000);
    -- чат по вакансии: только если пост — работа и личный чат с автором действительно есть
    if k = 'job_chat' then
      continue when cat <> 'job' or not exists (select 1 from public.group_chats g where g.kind = 'dm' and g.user_a = least(uid, au) and g.user_b = greatest(uid, au));
    end if;
    cap := public.rec_num(array['cap', k], 1);
    begin val := coalesce((it->>'v')::real, 1); exception when others then val := 1; end;
    val := greatest(0, least(val, cap));
    continue when val <= 0;
    src := case when it->>'s' in ('feed', 'map', 'profile', 'search', 'post') then it->>'s' else 'other' end;
    insert into public.rec_events (user_id, post_id, author_id, kind, day, val, src, social)
    values (uid, pid, au, k, today, val, src, public.are_friends(uid, au))
    on conflict (user_id, post_id, kind, day) do update
      set val = greatest(public.rec_events.val, excluded.val), n = least(public.rec_events.n + 1, 50), updated_at = now();
    ne := ne + 1;
  end loop;
  return jsonb_build_object('imps', ni, 'events', ne);
end $$;
grant execute on function public.rec_track(jsonb, text) to anon, authenticated;

-- 7. "Не интересно" и возврат
create or replace function public.rec_hide(p_post uuid, p_on boolean default true) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); au uuid; today date := (now() at time zone 'Asia/Almaty')::date;
begin
  if uid is null then raise exception using errcode = 'NR401', message = 'Войдите, чтобы настраивать ленту'; end if;
  if not p_on then
    delete from public.rec_hidden where user_id = uid and post_id = p_post;
    delete from public.rec_events where user_id = uid and post_id = p_post and kind = 'not_interested';
    return false;
  end if;
  select user_id into au from public.posts where id = p_post;
  if au is null then raise exception using errcode = 'NR404', message = 'Публикация не найдена'; end if;
  if au = uid then raise exception using errcode = 'NR422', message = 'Это ваша публикация'; end if;
  insert into public.rec_hidden (user_id, post_id) values (uid, p_post) on conflict do nothing;
  if public.rec_personal_on(uid) and not public.rec_is_demo(uid) and not public.rec_is_demo(au) then
    insert into public.rec_events (user_id, post_id, author_id, kind, day, val, src, social)
    values (uid, p_post, au, 'not_interested', today, 1, 'menu', public.are_friends(uid, au))
    on conflict (user_id, post_id, kind, day) do nothing;
  end if;
  return true;
end $$;
grant execute on function public.rec_hide(uuid, boolean) to authenticated;

create or replace function public.rec_hidden_list() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(post_id order by created_at desc), '{}') from (
    select post_id, created_at from public.rec_hidden where user_id = auth.uid() order by created_at desc limit 1000) x $$;
grant execute on function public.rec_hidden_list() to authenticated;

-- 8. переключатель, сброс, настройки для приложения
create or replace function public.rec_prefs_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'personal', case when auth.uid() is null then false else public.rec_personal_on(auth.uid()) end,
    'reset_at', (select reset_at from public.rec_prefs where user_id = auth.uid()),
    'algo', coalesce(public.rec_cfg('{algo}') #>> '{}', 'v1'),
    'collect', coalesce((public.rec_cfg('{collect}'))::boolean, true),
    'client', coalesce(public.rec_cfg('{client}'), '{}'::jsonb)) $$;
grant execute on function public.rec_prefs_get() to anon, authenticated;

create or replace function public.rec_set_personal(p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception using errcode = 'NR401', message = 'Войдите в аккаунт'; end if;
  insert into public.rec_prefs (user_id, personal, updated_at) values (auth.uid(), p_on, now())
  on conflict (user_id) do update set personal = excluded.personal, updated_at = now();
  return p_on;
end $$;
grant execute on function public.rec_set_personal(boolean) to authenticated;

-- сброс: удаляется история действий и (на следующих этапах) профиль интересов; скрытые посты остаются скрытыми
create or replace function public.rec_reset() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception using errcode = 'NR401', message = 'Войдите в аккаунт'; end if;
  delete from public.rec_events where user_id = auth.uid();
  get diagnostics n = row_count;
  insert into public.rec_prefs (user_id, reset_at, updated_at) values (auth.uid(), now(), now())
  on conflict (user_id) do update set reset_at = now(), updated_at = now();
  return n;
end $$;
grant execute on function public.rec_reset() to authenticated;

-- 9. просмотры: те же правила, что в 023, плюс 15-минутные окна (без демо)
create or replace function public.post_seen_v2(p_items jsonb, p_visitor text default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  iph text := public.req_ip_hash();
  today date := (now() at time zone 'Asia/Almaty')::date;
  v text; it jsonb; pid uuid; src text; n int := 0; c int; au uuid;
  bmax int := public.views_cfg('batch_max', 30);
  demo_me boolean := uid is not null and public.rec_is_demo(uid);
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
    au := null;
    select p.user_id into au from public.posts p where p.id = pid and p.status in ('active', 'closed');
    continue when au is null or au is not distinct from uid;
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
    if not demo_me and not public.rec_is_demo(au) then perform public.rec_bucket(pid, 0, 1, c); end if;
    n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function public.post_seen_v2(jsonb, text) to anon, authenticated;

-- 10. ежедневная уборка: события — recs.keep_days, показы — 2 дня, окна — 3 дня
create or replace function public.rec_cleanup() returns void
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Almaty')::date;
begin
  delete from public.rec_events where day < today - public.rec_num('{keep_days}', 30)::int;
  delete from public.post_imps where day < today - public.rec_num('{imp_keep_days}', 2)::int;
  delete from public.post_buckets where t < now() - make_interval(days => public.rec_num('{bucket_keep_days}', 3)::int);
end $$;
revoke all on function public.rec_cleanup() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('near-rec-cleanup') where exists (select 1 from cron.job where jobname = 'near-rec-cleanup');
  perform cron.schedule('near-rec-cleanup', '25 21 * * *', 'select public.rec_cleanup()');
end $$;

-- 11. вернуть все скрытые ("Скрытые публикации" в настройках): вместе с отметками "Не интересно"
create or replace function public.rec_unhide_all() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception using errcode = 'NR401', message = 'Войдите в аккаунт'; end if;
  delete from public.rec_hidden where user_id = auth.uid();
  get diagnostics n = row_count;
  delete from public.rec_events where user_id = auth.uid() and kind = 'not_interested';
  return n;
end $$;
grant execute on function public.rec_unhide_all() to authenticated;
