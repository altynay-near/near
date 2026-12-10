-- =====================================================================
--  NEAR v16.7 — открытые счетчики сохранений и отправок друзьям под постом
--  Сами сохранения и личные сообщения закрыты правами доступа, поэтому числа
--  ведут триггеры в post_stats (видно только количество, не кто именно).
-- =====================================================================
alter table public.post_stats add column if not exists saves  int not null default 0;
alter table public.post_stats add column if not exists shares int not null default 0;

create or replace function public.post_stats_saves() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.post_stats (post_id, saves) values (new.post_id, 1)
      on conflict (post_id) do update set saves = public.post_stats.saves + 1;
  elsif tg_op = 'DELETE' then
    update public.post_stats set saves = greatest(saves - 1, 0) where post_id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists post_stats_saves on public.saved_posts;
create trigger post_stats_saves after insert or delete on public.saved_posts
  for each row execute function public.post_stats_saves();

-- отправка поста в личный чат (сообщение со ссылкой на пост)
create or replace function public.post_stats_shares() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ref_post is not null then
    insert into public.post_stats (post_id, shares) values (new.ref_post, 1)
      on conflict (post_id) do update set shares = public.post_stats.shares + 1;
  end if;
  return null;
end $$;
drop trigger if exists post_stats_shares on public.chat_messages;
create trigger post_stats_shares after insert on public.chat_messages
  for each row execute function public.post_stats_shares();

-- начальные значения из уже накопленных данных
insert into public.post_stats (post_id, saves)
select post_id, count(*) from public.saved_posts group by post_id
on conflict (post_id) do update set saves = excluded.saves;
insert into public.post_stats (post_id, shares)
select ref_post, count(*) from public.chat_messages where ref_post is not null and exists (select 1 from public.posts p where p.id = ref_post) group by ref_post
on conflict (post_id) do update set shares = excluded.shares;
