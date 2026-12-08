-- =====================================================================
--  NEAR v15.3 — личные сообщения между друзьями (08.12.2026)
--  Общий чат города и районов: только текст и модерация, как раньше.
--  Личный чат (kind = 'dm'): только между друзьями (взаимная подписка),
--  текст, фото, видео, голосовые, место и публикации.
--  Файлы лежат в закрытом бакете chat-media: <автор>/<чат>/<файл>, читают только участники чата.
-- =====================================================================

-- 1. личный чат — тот же group_chats с двумя участниками
alter table public.group_chats drop constraint if exists group_chats_kind_check;
alter table public.group_chats add constraint group_chats_kind_check check (kind in ('city','district','meeting','dm'));
alter table public.group_chats add column if not exists user_a uuid references public.profiles(id) on delete cascade;
alter table public.group_chats add column if not exists user_b uuid references public.profiles(id) on delete cascade;
create unique index if not exists group_chats_dm_pair on public.group_chats (user_a, user_b) where kind = 'dm';

-- 2. сообщение с вложением
alter table public.chat_messages add column if not exists kind text not null default 'text';
alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check check (kind in ('text','image','video','voice','location','post'));
alter table public.chat_messages add column if not exists media_path text;
alter table public.chat_messages add column if not exists duration int;
alter table public.chat_messages add column if not exists lat double precision;
alter table public.chat_messages add column if not exists lng double precision;
alter table public.chat_messages add column if not exists ref_post uuid references public.posts(id) on delete set null;
alter table public.chat_messages alter column text drop not null;
alter table public.chat_messages drop constraint if exists chat_messages_text_check;
alter table public.chat_messages add constraint chat_messages_text_check check (
  (text is null or char_length(text) between 1 and 1000) and (kind <> 'text' or text is not null));

-- 3. файлы личного чата: загрузка и чтение — только участники этого чата
create or replace function public.chat_file_allowed(obj_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_chats c
                  where c.kind = 'dm' and c.id::text = (storage.foldername(obj_name))[2]
                    and auth.uid() in (c.user_a, c.user_b)
                    and not public.is_blocked(c.user_a, c.user_b)) $$;

-- 4. открыть личный чат: только с другом
create or replace function public.dm_open(p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); a uuid; b uuid; cid uuid;
begin
  perform public.shield_require('write');
  if me is null then raise exception using errcode = 'NR401', message = 'Войдите, чтобы писать'; end if;
  if p_user is null or p_user = me then raise exception using errcode = 'NR422', message = 'Нельзя написать самому себе'; end if;
  if public.is_blocked(me, p_user) then raise exception using errcode = 'NR403', message = 'Пользователь недоступен'; end if;
  a := least(me, p_user); b := greatest(me, p_user);
  select id into cid from public.group_chats where kind = 'dm' and user_a = a and user_b = b;
  if cid is null then
    if not public.are_friends(me, p_user) then
      raise exception using errcode = 'NR403', message = 'Писать можно только друзьям — подпишитесь друг на друга', hint = 'not_friends';
    end if;
    insert into public.group_chats (kind, title, user_a, user_b) values ('dm', 'Личный чат', a, b)
      on conflict (user_a, user_b) where kind = 'dm' do nothing returning id into cid;
    if cid is null then select id into cid from public.group_chats where kind = 'dm' and user_a = a and user_b = b; end if;
    insert into public.chat_members (chat_id, user_id) values (cid, a), (cid, b) on conflict do nothing;
  end if;
  return cid;
end $$;
grant execute on function public.dm_open(uuid) to authenticated;

-- 5. отправка текста: в личном чате — только друзьям
create or replace function public.chat_send(p_chat uuid, p_text text, p_key uuid) returns public.chat_messages
language plpgsql security definer set search_path = public as $$
declare c record; m record; r public.chat_messages;
begin
  perform public.shield_require('write');
  if p_key is not null then
    select * into r from public.chat_messages where sender_id = auth.uid() and client_key = p_key;
    if r.id is not null then return r; end if;
  end if;
  select * into c from public.group_chats where id = p_chat;
  if c.id is null or not public.chat_can_read(p_chat) then raise exception using errcode = 'NR404', message = 'Чат не найден'; end if;
  if c.kind = 'meeting' and not exists (select 1 from public.chat_members where chat_id = p_chat and user_id = auth.uid()) then
    raise exception using errcode = 'NR403', message = 'Чат встречи — только для участников';
  end if;
  if c.kind = 'dm' then
    if public.is_blocked(c.user_a, c.user_b) then raise exception using errcode = 'NR403', message = 'Пользователь недоступен'; end if;
    if not public.are_friends(c.user_a, c.user_b) then
      raise exception using errcode = 'NR403', message = 'Писать можно только друзьям — подпишитесь друг на друга', hint = 'not_friends';
    end if;
  end if;
  select * into m from public.chat_members where chat_id = p_chat and user_id = auth.uid();
  if m.restricted_until > now() then
    raise exception using errcode = 'NR403', message = 'Организатор ограничил вас в этом чате до ' || to_char(m.restricted_until at time zone 'Asia/Almaty', 'DD.MM HH24:MI'), hint = 'chat_restricted';
  end if;
  if exists (select 1 from public.user_bans where user_id = auth.uid() and scope = 'chat' and scope_id = p_chat and status = 'active' and (expires_at is null or expires_at > now())) then
    raise exception using errcode = 'NR403', message = 'Модератор ограничил вас в этом чате', hint = 'chat_restricted';
  end if;
  perform public.rate('chat');
  if c.kind in ('city','district') then insert into public.chat_members (chat_id, user_id) values (p_chat, auth.uid()) on conflict do nothing; end if;
  insert into public.chat_messages (chat_id, sender_id, text, client_key) values (p_chat, auth.uid(), p_text, p_key) returning * into r;
  update public.group_chats set last_message_at = r.created_at where id = p_chat;
  update public.chat_members set last_read_at = r.created_at where chat_id = p_chat and user_id = auth.uid();
  return r;
end $$;

-- 6. вложения: только в личном чате друзей. В общем чате и чатах встреч — только текст
create or replace function public.chat_send_media(p_chat uuid, p_kind text, p_key uuid, p_text text default null,
  p_path text default null, p_duration int default null, p_lat double precision default null, p_lng double precision default null,
  p_post uuid default null, p_reply uuid default null) returns public.chat_messages
language plpgsql security definer set search_path = public as $$
declare c record; r public.chat_messages; me uuid := auth.uid();
begin
  perform public.shield_require('write');
  if p_key is not null then
    select * into r from public.chat_messages where sender_id = me and client_key = p_key;
    if r.id is not null then return r; end if;
  end if;
  select * into c from public.group_chats where id = p_chat;
  if c.id is null or not public.chat_can_read(p_chat) then raise exception using errcode = 'NR404', message = 'Чат не найден'; end if;
  if c.kind <> 'dm' then raise exception using errcode = 'NR403', message = 'В общем чате можно отправлять только текст', hint = 'text_only'; end if;
  if me not in (c.user_a, c.user_b) then raise exception using errcode = 'NR403', message = 'Чат не найден'; end if;
  if public.is_blocked(c.user_a, c.user_b) then raise exception using errcode = 'NR403', message = 'Пользователь недоступен'; end if;
  if not public.are_friends(c.user_a, c.user_b) then
    raise exception using errcode = 'NR403', message = 'Писать можно только друзьям — подпишитесь друг на друга', hint = 'not_friends';
  end if;
  if p_kind not in ('image','video','voice','location','post') then raise exception using errcode = 'NR422', message = 'Неизвестный тип сообщения'; end if;
  if p_kind in ('image','video','voice') then
    if p_path is null or p_path not like me::text || '/' || p_chat::text || '/%' then raise exception using errcode = 'NR422', message = 'Файл не найден'; end if;
    if not exists (select 1 from storage.objects where bucket_id = 'chat-media' and name = p_path) then raise exception using errcode = 'NR422', message = 'Файл не загрузился, попробуйте еще раз'; end if;
  elsif p_kind = 'location' then
    if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then raise exception using errcode = 'NR422', message = 'Место не определено'; end if;
  elsif p_kind = 'post' then
    if p_post is null or not public.can_see_post(p_post) then raise exception using errcode = 'NR404', message = 'Публикация недоступна'; end if;
  end if;
  perform public.rate('chat');
  insert into public.chat_messages (chat_id, sender_id, kind, text, client_key, media_path, duration, lat, lng, ref_post, reply_to)
  values (p_chat, me, p_kind, nullif(trim(coalesce(p_text, '')), ''), p_key,
          case when p_kind in ('image','video','voice') then p_path end,
          case when p_kind in ('video','voice') then least(greatest(coalesce(p_duration, 0), 0), 600) end,
          case when p_kind = 'location' then round(p_lat::numeric, 5)::double precision end,
          case when p_kind = 'location' then round(p_lng::numeric, 5)::double precision end,
          case when p_kind = 'post' then p_post end,
          case when p_reply is not null and exists (select 1 from public.chat_messages where id = p_reply and chat_id = p_chat) then p_reply end)
  returning * into r;
  update public.group_chats set last_message_at = r.created_at where id = p_chat;
  update public.chat_members set last_read_at = r.created_at where chat_id = p_chat and user_id = me;
  return r;
end $$;
grant execute on function public.chat_send_media(uuid, text, uuid, text, text, int, double precision, double precision, uuid, uuid) to authenticated;

-- 7. страница сообщений: тип, файл, место, публикация
drop function if exists public.chat_page(uuid, timestamptz, int);
create or replace function public.chat_page(p_chat uuid, p_before timestamptz default null, p_limit int default 40)
returns table (id uuid, chat_id uuid, sender_id uuid, nickname text, avatar_url text, text text, mod_status text, created_at timestamptz,
               reply_to uuid, reply_nick text, reply_text text, reactions jsonb, mine_reactions text[],
               kind text, media_path text, duration int, lat double precision, lng double precision, ref_post uuid)
language sql stable security definer set search_path = public as $$
  select m.id, m.chat_id, m.sender_id, p.nickname, p.avatar_url, m.text, m.mod_status, m.created_at,
         m.reply_to, rp.nickname,
         left(coalesce(r.text, case r.kind when 'image' then 'Фото' when 'video' then 'Видео' when 'voice' then 'Голосовое' when 'location' then 'Место' when 'post' then 'Публикация' end), 80),
         coalesce((select jsonb_object_agg(emoji, n) from (select x.emoji, count(*) n from public.chat_reactions x
                    where x.message_id = m.id and not public.is_blocked(auth.uid(), x.user_id) group by x.emoji) z), '{}'::jsonb),
         coalesce((select array_agg(x.emoji) from public.chat_reactions x where x.message_id = m.id and x.user_id = auth.uid()), '{}'),
         m.kind, m.media_path, m.duration, m.lat, m.lng, m.ref_post
    from public.chat_messages m join public.profiles p on p.id = m.sender_id
    left join public.chat_messages r on r.id = m.reply_to left join public.profiles rp on rp.id = r.sender_id
   where m.chat_id = p_chat and public.chat_can_read(p_chat) and (m.mod_status = 'ok' or m.sender_id = auth.uid())
     and not public.is_blocked(auth.uid(), m.sender_id) and (p_before is null or m.created_at < p_before)
   order by m.created_at desc limit least(greatest(p_limit, 1), 100) $$;
grant execute on function public.chat_page(uuid, timestamptz, int) to anon, authenticated;

-- 8. список чатов: личные чаты с собеседником
drop function if exists public.chat_list();
create or replace function public.chat_list() returns table (id uuid, kind text, title text, district text, post_id uuid, last_message_at timestamptz,
  last_text text, last_nick text, unread int, member boolean, role text,
  other_id uuid, other_nick text, other_avatar text, other_seen timestamptz, friend boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.title, c.district, c.post_id, c.last_message_at,
         coalesce(lm.text, case lm.kind when 'image' then '📷 Фото' when 'video' then '🎬 Видео' when 'voice' then '🎤 Голосовое' when 'location' then '📍 Место' when 'post' then '📰 Публикация' end),
         lm.nickname,
         (select count(*)::int from public.chat_messages x where x.chat_id = c.id and x.mod_status = 'ok' and x.sender_id <> auth.uid()
            and x.created_at > coalesce(m.last_read_at, now()) and not public.is_blocked(auth.uid(), x.sender_id)),
         m.user_id is not null, m.role,
         o.id, o.nickname, o.avatar_url, case when o.show_seen is false then null else o.last_seen_at end,
         case when c.kind = 'dm' then public.are_friends(c.user_a, c.user_b) end
    from public.group_chats c
    left join public.chat_members m on m.chat_id = c.id and m.user_id = auth.uid()
    left join public.profiles o on c.kind = 'dm' and o.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
    left join lateral (select x.text, x.kind, pr.nickname from public.chat_messages x join public.profiles pr on pr.id = x.sender_id
                        where x.chat_id = c.id and x.mod_status = 'ok' and not public.is_blocked(auth.uid(), x.sender_id)
                        order by x.created_at desc limit 1) lm on true
   where public.shield_ok() and (c.kind = 'city' or m.user_id is not null
      or (c.kind = 'district' and c.district = (select district from public.profiles where id = auth.uid())))
     and (c.kind <> 'dm' or (c.last_message_at is not null and not public.is_blocked(c.user_a, c.user_b)))
   order by (c.kind = 'city') desc, c.last_message_at desc nulls last $$;
grant execute on function public.chat_list() to authenticated;

revoke execute on function public.dm_open(uuid), public.chat_list(),
  public.chat_send_media(uuid, text, uuid, text, text, int, double precision, double precision, uuid, uuid) from anon;

-- Уведомления о личных сообщениях не создаются: значок "Чаты" считает непрочитанные.
-- Блокировка скрывает личный чат, отписка запрещает новые сообщения (история остается).
