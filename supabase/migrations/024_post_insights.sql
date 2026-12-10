-- =====================================================================
--  NEAR v16.7 — статистика публикации для автора (NEAR Insights, шаг 2)
--  post_insights(post, days): просмотры, уникальные зрители, лайки, комментарии,
--  сохранения, отправки друзьям, график по дням, источники за 7 или 30 дней;
--  для событий — сколько присоединились. Вовлеченность считает приложение.
--  Видит только автор (и модераторы). Кто именно смотрел — не возвращается.
-- =====================================================================
create or replace function public.post_insights(p_post uuid, p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  owner uuid; cat text;
  d int := least(greatest(coalesce(p_days, 7), 1), 30);   -- подробные отметки хранятся 30 дней
  today date := (now() at time zone 'Asia/Almaty')::date;
  since date := today - (d - 1);
  since_ts timestamptz := (since::timestamp at time zone 'Asia/Almaty');
  r jsonb;
begin
  select user_id, category into owner, cat from public.posts where id = p_post;
  if owner is null then raise exception using errcode = 'NR404', message = 'Публикация не найдена'; end if;
  if owner is distinct from auth.uid() and not public.is_mod() then
    raise exception using errcode = 'NR403', message = 'Статистика доступна только автору';
  end if;

  select jsonb_build_object(
    'days', d,
    'category', cat,
    -- событие: сколько человек присоединились за период (организатор не считается)
    'joins', case when cat in ('meetup', 'event') then (select count(*) from public.event_members m
               where m.post_id = p_post and m.status = 'going' and m.user_id is distinct from owner and m.created_at >= since_ts) end,
    'since', since,
    'views', coalesce((select sum(views) from public.post_daily_stats where post_id = p_post and day >= since), 0),
    'reach', (select count(distinct viewer) from public.post_views where post_id = p_post and day >= since),
    'likes', (select count(*) from public.likes where post_id = p_post and created_at >= since_ts),
    'comments', (select count(*) from public.comments where post_id = p_post and created_at >= since_ts),
    'saves', (select count(*) from public.saved_posts where post_id = p_post and created_at >= since_ts),
    'shares', (select count(*) from public.chat_messages where ref_post = p_post and created_at >= since_ts),
    'total', jsonb_build_object(
      'views', coalesce((select views from public.post_stats where post_id = p_post), 0),
      'reach', coalesce((select reach from public.post_stats where post_id = p_post), 0),
      'likes', (select count(*) from public.likes where post_id = p_post),
      'comments', (select count(*) from public.comments where post_id = p_post),
      'saves', (select count(*) from public.saved_posts where post_id = p_post)),
    'series', (select jsonb_agg(jsonb_build_object('day', g::date, 'views', coalesce(s.views, 0)) order by g)
               from generate_series(since, today, interval '1 day') g
               left join public.post_daily_stats s on s.post_id = p_post and s.day = g::date),
    'sources', (select jsonb_build_object(
                  'feed', coalesce(sum(from_feed), 0), 'map', coalesce(sum(from_map), 0),
                  'profile', coalesce(sum(from_profile), 0), 'search', coalesce(sum(from_search), 0),
                  'other', coalesce(sum(from_other), 0))
                from public.post_daily_stats where post_id = p_post and day >= since)
  ) into r;
  return r;
end $$;
revoke all on function public.post_insights(uuid, int) from public, anon;
grant execute on function public.post_insights(uuid, int) to authenticated;
