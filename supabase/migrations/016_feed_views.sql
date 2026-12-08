-- =====================================================================
--  NEAR v15.1 — просмотры публикаций (08.12.2026)
--  post_stats: счетчик просмотров (отдельно от posts, чтобы не трогать триггеры публикаций)
--  post_views: один просмотр от человека (или гостя по хешу IP) в день
--  post_seen(ids): приложение отмечает карточки, которые человек действительно видел на экране
-- =====================================================================
create table if not exists public.post_stats (
  post_id uuid primary key references public.posts(id) on delete cascade,
  views   int not null default 0
);
alter table public.post_stats enable row level security;
drop policy if exists "stats read" on public.post_stats;
create policy "stats read" on public.post_stats for select using (true);

create table if not exists public.post_views (
  post_id uuid not null references public.posts(id) on delete cascade,
  viewer  text not null,
  day     date not null default (now() at time zone 'Asia/Almaty')::date,
  primary key (post_id, viewer, day)
);
alter table public.post_views enable row level security;

create or replace function public.post_seen(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare v text := coalesce(auth.uid()::text, public.req_ip_hash()); n int := 0; pid uuid;
begin
  if v is null or p_ids is null then return 0; end if;
  foreach pid in array p_ids[1:30] loop
    insert into public.post_views (post_id, viewer) select pid, v
      where exists (select 1 from public.posts p where p.id = pid and p.status in ('active','closed') and p.user_id is distinct from auth.uid())
      on conflict do nothing;
    if found then
      insert into public.post_stats (post_id, views) values (pid, 1)
        on conflict (post_id) do update set views = public.post_stats.views + 1;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
grant execute on function public.post_seen(uuid[]) to anon, authenticated;

-- уборка: отметки просмотров старше 30 дней (счетчик остается)
create or replace function public.post_views_cleanup() returns void
language sql security definer set search_path = public as $$
  delete from public.post_views where day < (now() at time zone 'Asia/Almaty')::date - 30 $$;

-- демо-публикации: стартовые просмотры, чтобы лента выглядела живой
insert into public.post_stats (post_id, views)
select p.id, 40 + (select count(*) from public.likes l where l.post_id = p.id) * 23 + floor(random() * 260)::int
from public.posts p join public.profiles u on u.id = p.user_id
where u.nickname like 'demo\_%'
on conflict (post_id) do nothing;
