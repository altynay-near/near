-- =====================================================================
--  NEAR v15.4 — подтверждения важных постов и своя иконка лайка (08.12.2026)
--  Происшествия, SOS и потерянное: соседи нажимают "Подтверждаю" — так видно, что информация верная.
--  profiles.like_style: иконка и цвет лайка, которые выбрал пользователь (как в Threads).
-- =====================================================================
create table if not exists public.post_confirms (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_confirms enable row level security;
drop policy if exists "confirms own" on public.post_confirms;
create policy "confirms own" on public.post_confirms for select using (user_id = auth.uid());
alter table public.post_stats add column if not exists confirms int not null default 0;

-- подтвердить / снять подтверждение. Автор свой пост не подтверждает
create or replace function public.post_confirm(p_post uuid, p_on boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); p record; n int;
begin
  if me is null then raise exception using errcode = 'NR401', message = 'Войдите, чтобы подтвердить'; end if;
  perform public.shield_require('write');
  select id, user_id, category, is_sos, status into p from public.posts where id = p_post;
  if p.id is null or not public.can_see_post(p_post) then raise exception using errcode = 'NR404', message = 'Публикация не найдена'; end if;
  if not (p.category in ('incident','lost') or p.is_sos) then raise exception using errcode = 'NR422', message = 'Подтверждать можно происшествия, SOS и потерянное'; end if;
  if p.user_id = me then raise exception using errcode = 'NR422', message = 'Свою публикацию подтверждать не нужно'; end if;
  if p_on then
    perform public.rate('like');
    insert into public.post_confirms (post_id, user_id) values (p_post, me) on conflict do nothing;
  else
    delete from public.post_confirms where post_id = p_post and user_id = me;
  end if;
  select count(*) into n from public.post_confirms where post_id = p_post;
  insert into public.post_stats (post_id, confirms) values (p_post, n) on conflict (post_id) do update set confirms = excluded.confirms;
  return jsonb_build_object('confirms', n, 'mine', p_on);
end $$;
revoke execute on function public.post_confirm(uuid, boolean) from anon;
grant execute on function public.post_confirm(uuid, boolean) to authenticated;

create or replace function public.my_confirms(p_ids uuid[]) returns setof uuid
language sql stable security definer set search_path = public as $$
  select post_id from public.post_confirms where user_id = auth.uid() and post_id = any(p_ids) $$;
grant execute on function public.my_confirms(uuid[]) to authenticated;

-- своя иконка лайка: heart / apple / fire / mountain / star / near + цвет
alter table public.profiles add column if not exists like_style text;
alter table public.profiles drop constraint if exists profiles_like_style_check;
alter table public.profiles add constraint profiles_like_style_check check (like_style is null or like_style ~ '^(heart|apple|fire|mountain|star|near):#[0-9a-f]{6}$');

-- демо: подтверждения у демо-происшествий
insert into public.post_stats (post_id, confirms)
select p.id, 2 + abs(hashtext(p.id::text)) % 9 from public.posts p join public.profiles a on a.id = p.user_id
where a.nickname like 'demo\_%' and p.category in ('incident','lost')
on conflict (post_id) do update set confirms = greatest(public.post_stats.confirms, excluded.confirms);

-- обложка и иконка лайка меняются самим пользователем (остальные колонки профиля защищены)
grant update (cover_url, like_style) on public.profiles to authenticated;
