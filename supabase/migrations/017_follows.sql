-- =====================================================================
--  NEAR v15.2 — подписки, подписчики и друзья (08.12.2026)
--  follows: кто на кого подписан. Друзья = взаимная подписка.
--  Старые заявки в друзья переносятся: заявка → подписка, принятая дружба → взаимная подписка.
--  are_friends() теперь считает друзьями тех, кто подписан друг на друга (лента "Друзья", чаты).
--  profiles.cover_url — обложка профиля.
-- =====================================================================
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee_idx on public.follows (followee_id);
alter table public.follows enable row level security;
drop policy if exists "follows read" on public.follows;
create policy "follows read" on public.follows for select using (true);

alter table public.profiles add column if not exists cover_url text;

insert into public.follows (follower_id, followee_id, created_at)
select requester_id, addressee_id, created_at from public.friendships on conflict do nothing;
insert into public.follows (follower_id, followee_id, created_at)
select addressee_id, requester_id, coalesce(accepted_at, created_at) from public.friendships where status = 'accepted' on conflict do nothing;

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.follows where follower_id = a and followee_id = b)
     and exists (select 1 from public.follows where follower_id = b and followee_id = a) $$;

-- состояние подписки и счетчики профиля
create or replace function public.follow_state(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'following',   exists (select 1 from public.follows where follower_id = auth.uid() and followee_id = p_user),
    'followed_by', exists (select 1 from public.follows where follower_id = p_user and followee_id = auth.uid()),
    'followers',   (select count(*) from public.follows where followee_id = p_user),
    'following_count', (select count(*) from public.follows where follower_id = p_user),
    'friends',     (select count(*) from public.follows f where f.follower_id = p_user
                      and exists (select 1 from public.follows g where g.follower_id = f.followee_id and g.followee_id = p_user)),
    'mutual',      case when auth.uid() is null or auth.uid() = p_user then 0 else
                     (select count(*) from public.follows f where f.follower_id = auth.uid()
                        and public.are_friends(auth.uid(), f.followee_id) and public.are_friends(p_user, f.followee_id)) end) $$;
grant execute on function public.follow_state(uuid) to anon, authenticated;

-- подписаться / отписаться
create or replace function public.follow_set(p_user uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); was boolean;
begin
  if me is null then raise exception using errcode = 'NR401', message = 'Войдите, чтобы подписаться'; end if;
  if p_user is null or p_user = me then raise exception using errcode = 'NR422', message = 'Нельзя подписаться на себя'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception using errcode = 'NR404', message = 'Пользователь не найден'; end if;
  if p_on then
    if public.is_blocked(me, p_user) then raise exception using errcode = 'NR403', message = 'Пользователь недоступен'; end if;
    perform public.rate_check('follow', 60, 200, interval '1 hour');
    insert into public.follows (follower_id, followee_id) values (me, p_user) on conflict do nothing;
    if found then
      if public.are_friends(me, p_user) then
        insert into public.notifications (user_id, actor_id, type, text) values (p_user, me, 'friend_accept', 'подписался(ась) в ответ — теперь вы друзья');
      else
        insert into public.notifications (user_id, actor_id, type, text) values (p_user, me, 'follow', 'подписался(ась) на вас');
      end if;
    end if;
  else
    delete from public.follows where follower_id = me and followee_id = p_user;
  end if;
  return public.follow_state(p_user);
end $$;
grant execute on function public.follow_set(uuid, boolean) to authenticated;

-- списки: подписчики, подписки, друзья
create or replace function public.follow_list(p_user uuid, p_kind text)
returns table (id uuid, name text, nickname text, avatar_url text, verified boolean, bio text, district text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.nickname, p.avatar_url, p.verified, p.bio, p.district from public.profiles p
  where case p_kind
    when 'followers' then exists (select 1 from public.follows where follower_id = p.id and followee_id = p_user)
    when 'following' then exists (select 1 from public.follows where follower_id = p_user and followee_id = p.id)
    else public.are_friends(p_user, p.id) end
  order by p.nickname nulls last limit 300 $$;
grant execute on function public.follow_list(uuid, text) to anon, authenticated;

-- блокировка снимает подписки в обе стороны
create or replace function public.blocks_unfollow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and followee_id = new.blocked_id) or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return null;
end $$;
drop trigger if exists blocks_unfollow on public.blocks;
create trigger blocks_unfollow after insert on public.blocks for each row execute function public.blocks_unfollow();

-- демо: подписки между демо-аккаунтами, чтобы были видны подписчики и друзья
insert into public.follows (follower_id, followee_id)
select a.id, b.id from public.profiles a, public.profiles b
where a.nickname like 'demo\_%' and b.nickname like 'demo\_%' and a.id <> b.id
  and (abs(hashtext(a.nickname || b.nickname)) % 3 = 0 or abs(hashtext(least(a.nickname, b.nickname) || greatest(a.nickname, b.nickname))) % 4 = 0)
on conflict do nothing;
