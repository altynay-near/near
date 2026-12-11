-- =====================================================================
--  NEAR v16.8 — уведомления v2 (11.12.2026)
--  * тексты без окончаний "(а)", "(ась)" (их же видит push)
--  * meta: id комментария (открывается нужный комментарий), цифры для умных уведомлений
--  * прочитать одно / все, удалить уведомление (сам лайк, комментарий и публикация остаются)
--  * умные уведомления раз в 15 минут, только при реальных условиях и один раз (dedupe_key):
--      stats_popular — публикация набирает популярность (просмотры за сутки >= порога)
--      event_soon    — встреча начнется примерно через час (хозяину и участникам)
--      event_full    — все места на встречу заняты (хозяину)
--      job_interest  — по вакансии начали общение несколько человек (автору)
--      deal_expiring — срок акции истекает в ближайшие сутки (автору)
--    Пороги — app_settings.notif. Демо-аккаунты не получают и не порождают умные уведомления.
-- =====================================================================

alter table public.notifications add column if not exists meta jsonb not null default '{}'::jsonb;
alter table public.notifications add column if not exists dedupe_key text;
create unique index if not exists notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.app_settings add column if not exists notif jsonb not null default '{}'::jsonb;
update public.app_settings set notif = '{
  "smart": true,
  "popular_views_24h": 100,
  "event_soon_min": [45, 75],
  "job_interest_min": 3,
  "deal_expiring_h": 24
}'::jsonb || coalesce(notif, '{}'::jsonb) where id = 1;

create or replace function public.notif_num(k text, d numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (notif ->> k)::numeric from public.app_settings where id = 1), d) $$;
revoke all on function public.notif_num(text, numeric) from public, anon, authenticated;

-- 1. лайки, комментарии, участники: нейтральный текст + id комментария
create or replace function public.notify_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; msg text; m jsonb := '{}'::jsonb;
begin
  select user_id into owner from public.posts where id = new.post_id;
  if owner is null or owner = new.user_id then return new; end if;
  if tg_table_name = 'comments' then msg := 'комментарий: ' || left(new.text, 60); m := jsonb_build_object('comment_id', new.id);
  elsif tg_table_name = 'likes' then msg := 'лайк вашей публикации';
  else msg := 'новый участник вашей встречи'; end if;
  insert into public.notifications (user_id, actor_id, type, post_id, text, meta) values (owner, new.user_id, tg_table_name, new.post_id, msg, m);
  return new;
end $$;

create or replace function public.notify_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare to_user uuid; owner uuid;
begin
  if new.parent_id is null then return new; end if;
  select user_id into to_user from public.comments where id = new.parent_id;
  select user_id into owner from public.posts where id = new.post_id;
  if to_user is not null and to_user <> new.user_id and to_user <> owner then
    insert into public.notifications (user_id, actor_id, type, post_id, text, meta)
    values (to_user, new.user_id, 'reply', new.post_id, 'ответ на ваш комментарий: ' || left(new.text, 60), jsonb_build_object('comment_id', new.id));
  end if;
  return new;
end $$;

-- 2. прочитать и удалить (только свои)
create or replace function public.notif_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return 0; end if;
  update public.notifications set read = true
  where user_id = auth.uid() and not read and (p_ids is null or id = any(p_ids));
  get diagnostics n = row_count; return n;
end $$;
grant execute on function public.notif_read(uuid[]) to authenticated;

create or replace function public.notif_delete(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or p_ids is null then return 0; end if;
  delete from public.notifications where user_id = auth.uid() and id = any(p_ids);
  get diagnostics n = row_count; return n;
end $$;
grant execute on function public.notif_delete(uuid[]) to authenticated;

-- 3. умные уведомления
create or replace function public.notif_smart_put(p_user uuid, p_type text, p_post uuid, p_text text, p_meta jsonb, p_key text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or public.rec_is_demo(p_user) then return false; end if;
  insert into public.notifications (user_id, actor_id, type, post_id, text, meta, dedupe_key)
  values (p_user, null, p_type, p_post, p_text, coalesce(p_meta, '{}'::jsonb), p_key)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  return found;
end $$;
revoke all on function public.notif_smart_put(uuid, text, uuid, text, jsonb, text) from public, anon, authenticated;

create or replace function public.notif_smart() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; lo int; hi int;
begin
  if not coalesce((select (notif ->> 'smart')::boolean from public.app_settings where id = 1), true) then return 0; end if;

  -- публикация набирает популярность: просмотры за последние сутки (окна по 15 минут)
  for r in
    select b.post_id, p.user_id, p.text, sum(b.views)::int v
    from public.post_buckets b join public.posts p on p.id = b.post_id
    where b.t > now() - interval '24 hours' and p.status = 'active'
    group by 1, 2, 3 having sum(b.views) >= public.notif_num('popular_views_24h', 100)
  loop
    if public.notif_smart_put(r.user_id, 'stats_popular', r.post_id,
         'Ваша публикация набирает популярность: ' || r.v || ' просмотров за сутки',
         jsonb_build_object('views', r.v), 'popular:' || r.post_id) then n := n + 1; end if;
  end loop;

  -- встреча начнется примерно через час: хозяину и участникам
  begin hi := ((select notif -> 'event_soon_min' ->> 1 from public.app_settings where id = 1))::int; lo := ((select notif -> 'event_soon_min' ->> 0 from public.app_settings where id = 1))::int; exception when others then lo := 45; hi := 75; end;
  for r in
    select e.post_id, u.uid, p.text, e.starts_at
    from public.events e join public.posts p on p.id = e.post_id
    cross join lateral (select e.host_id uid union select m.user_id from public.event_members m where m.post_id = e.post_id and m.status = 'going') u
    where e.status = 'scheduled' and p.status = 'active'
      and e.starts_at between now() + make_interval(mins => lo) and now() + make_interval(mins => hi)
  loop
    if public.notif_smart_put(r.uid, 'event_soon', r.post_id,
         'Встреча начнется через час · ' || to_char(r.starts_at at time zone 'Asia/Almaty', 'HH24:MI'),
         jsonb_build_object('starts_at', r.starts_at), 'soon:' || r.post_id) then n := n + 1; end if;
  end loop;

  -- все места заняты: хозяину, один раз
  for r in
    select e.post_id, e.host_id, e.capacity, (select count(*) from public.event_members m where m.post_id = e.post_id and m.status = 'going' and m.user_id <> e.host_id)::int going
    from public.events e join public.posts p on p.id = e.post_id
    where e.status = 'scheduled' and p.status = 'active' and e.capacity is not null and e.starts_at > now()
  loop
    if r.going >= r.capacity and public.notif_smart_put(r.host_id, 'event_full', r.post_id,
         'Все места на встречу заняты: ' || r.going || ' из ' || r.capacity,
         jsonb_build_object('going', r.going, 'capacity', r.capacity), 'full:' || r.post_id) then n := n + 1; end if;
  end loop;

  -- вакансией заинтересовались: несколько человек начали личный чат с автором после вакансии
  for r in
    select e.post_id, p.user_id, count(distinct e.user_id)::int c
    from public.rec_events e join public.posts p on p.id = e.post_id
    where e.kind = 'job_chat' and p.category = 'job' and p.status = 'active' and e.day > current_date - 7
    group by 1, 2 having count(distinct e.user_id) >= public.notif_num('job_interest_min', 3)
  loop
    if public.notif_smart_put(r.user_id, 'job_interest', r.post_id,
         'Вашей вакансией заинтересовались: ' || r.c || ' человека начали общение',
         jsonb_build_object('chats', r.c), 'job:' || r.post_id) then n := n + 1; end if;
  end loop;

  -- срок акции скоро истекает
  for r in
    select p.id, p.user_id, p.expires_at from public.posts p
    where p.category = 'deal' and p.status = 'active'
      and p.expires_at between now() and now() + make_interval(hours => public.notif_num('deal_expiring_h', 24)::int)
  loop
    if public.notif_smart_put(r.user_id, 'deal_expiring', r.id,
         'Срок вашей акции скоро истекает · до ' || to_char(r.expires_at at time zone 'Asia/Almaty', 'DD.MM HH24:MI'),
         jsonb_build_object('expires_at', r.expires_at), 'deal:' || r.id) then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.notif_smart() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('near-notif-smart') where exists (select 1 from cron.job where jobname = 'near-notif-smart');
  perform cron.schedule('near-notif-smart', '*/15 * * * *', 'select public.notif_smart()');
end $$;

-- 4. подписка: нейтральный текст (функция follow_set меняется только в этой строке)
do $$ declare d text; begin
  d := pg_get_functiondef('public.follow_set(uuid,boolean)'::regprocedure);
  if position('подписался(ась) на вас' in d) > 0 then execute replace(d, 'подписался(ась) на вас', 'новый подписчик'); end if;
end $$;
