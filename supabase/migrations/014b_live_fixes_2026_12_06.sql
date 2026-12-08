-- =====================================================================
--  NEAR — правки, сделанные 06.12.2026 прямо в рабочей базе (перенесены сюда для синхронизации)
--  1) session_begin учитывает флаг shield.enforce_sessions (пока нет почты для кодов — вход без кода)
--  2) media_pending: исправлена ошибка new.kind на видео (поле читается через to_jsonb)
--  3) media_state_guard: системные функции (near.system = 1) могут менять состояние файла
--  4) media_enqueue: фото и видео публикуются сразу, ИИ проверяет после (photo_autopublish / video_autopublish)
--  5) text_ai_enqueue: ИИ-проверка текста постов, комментариев и сообщений чатов после публикации
--  6) настройки: ai_moderation = true, enforce_sessions = false
-- =====================================================================

CREATE OR REPLACE FUNCTION public.session_begin(p_installation text, p_label text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  uid uuid := auth.uid(); sid uuid := public.jwt_sid(); inst text; cur record; act record; ch record;
  code text; st jsonb; first_login boolean;
begin
  if uid is null or sid is null then raise exception using errcode = 'NR401', message = 'Войдите в NEAR', hint = 'auth'; end if;
  inst := public.shield_hash('inst:' || coalesce(nullif(p_installation, ''), sid::text));
  p_label := left(coalesce(nullif(p_label, ''), 'Устройство'), 60);
  -- блокировка строки пользователя: параллельные входы выстраиваются в очередь
  perform 1 from public.profiles where id = uid for update;
  first_login := not exists (select 1 from public.user_sessions where user_id = uid);

  st := public.account_state(uid);
  if st->>'state' in ('banned_until','banned_permanent') then
    -- бан при входе с любого устройства не снимается; доступен только экран решения
    return jsonb_build_object('state', 'banned', 'account', st);
  end if;

  select * into cur from public.user_sessions where session_id = sid;
  if cur.status = 'active' then
    update public.user_sessions set last_seen = now() where session_id = sid and last_seen < now() - interval '1 minute';
    return jsonb_build_object('state', 'active', 'account', st);
  end if;
  if cur.status = 'revoked' then
    return jsonb_build_object('state', 'revoked', 'reason', cur.revoke_reason);
  end if;

  insert into public.user_devices (user_id, installation_hash, label) values (uid, inst, p_label)
  on conflict (user_id, installation_hash) do update set last_seen = now(), label = excluded.label;
  if first_login then perform public.risk_on_register(uid, inst); end if;

  select * into act from public.user_sessions where user_id = uid and status = 'active';
  -- нет активной сессии или вход с того же устройства — активируем сразу
  if act.session_id is null or act.installation_hash = inst or coalesce((public.shield_cfg()->>'enforce_sessions')::boolean, true) = false then
    if act.session_id is not null then
      update public.user_sessions set status = 'revoked', revoked_at = now(), revoke_reason = 'same_device' where session_id = act.session_id;
    end if;
    insert into public.user_sessions (session_id, user_id, installation_hash, device_label, ip_hash, status, activated_at)
    values (sid, uid, inst, p_label, public.req_ip_hash(), 'active', now())
    on conflict (session_id) do update set status = 'active', activated_at = now();
    perform public.audit('session_activate', 'user', uid, jsonb_build_object('device', p_label, 'first', first_login));
    return jsonb_build_object('state', 'active', 'account', st);
  end if;

  -- новое устройство: нужна проверка по почте. Пока ее нет — закрытые данные недоступны.
  insert into public.user_sessions (session_id, user_id, installation_hash, device_label, ip_hash, status)
  values (sid, uid, inst, p_label, public.req_ip_hash(), 'pending') on conflict (session_id) do nothing;
  select * into ch from public.session_challenges
   where user_id = uid and consumed_at is null and cancelled_at is null and expires_at > now() order by created_at desc limit 1;
  if ch.id is not null and ch.session_id <> sid then
    raise exception using errcode = 'NR409', message = 'Вход уже подтверждается на другом устройстве. Попробуйте через 10 минут', hint = 'challenge_busy';
  end if;
  if ch.id is null then
    perform public.rate('challenge');
    code := lpad((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0');
    insert into public.session_challenges (user_id, session_id, old_session_id, code_hash)
    values (uid, sid, act.session_id, public.shield_hash('code:' || code)) returning * into ch;
    perform public.call_fn('shield-mail', jsonb_build_object('kind', 'login_code', 'user_id', uid, 'code', code, 'device', p_label));
    -- демо и тесты без почтового сервиса: код виден только серверу; в демо-режиме приложение работает локально
  end if;
  return jsonb_build_object('state', 'challenge', 'challenge_id', ch.id, 'expires_at', ch.expires_at, 'resend_at', ch.resend_at,
    'attempts_left', 5 - ch.attempts, 'old_device', act.device_label, 'old_last_seen', act.last_seen, 'server_now', now());
end $function$;

CREATE OR REPLACE FUNCTION public.media_pending()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (select ai_moderation from public.app_settings where id = 1) then
    if tg_table_name = 'post_media' then
      if new.type = 'image' then new.mod_status := 'pending'; else new.mod_status := 'ok'; end if;
    elsif tg_table_name = 'messages' then
      if (to_jsonb(new)->>'kind') in ('image','text') then new.mod_status := 'pending'; else new.mod_status := 'ok'; end if;
    else
      new.mod_status := 'ok';
    end if;
  else
    new.mod_status := 'ok';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.media_state_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is not null and not public.is_mod() and coalesce(current_setting('near.system', true), '') <> '1' then
    new.state := old.state; new.mod_status := old.mod_status; new.url := old.url; new.bucket := old.bucket;
    new.thumb_url := old.thumb_url; new.poster_url := old.poster_url; new.cover_key := old.cover_key; new.object_key := old.object_key;
  end if;
  new.mod_status := case new.state when 'approved' then 'ok' when 'rejected' then 'flagged' else 'pending' end;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.media_enqueue()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare jid uuid; auto boolean;
begin
  insert into public.media_jobs (media_id, kind) values (new.id, new.type) on conflict (media_id) do nothing returning id into jid;
  if jid is not null then
    update public.post_media set job_id = jid where id = new.id;
    auto := case new.type when 'image' then coalesce((public.shield_cfg()->>'photo_autopublish')::boolean, true)
                          when 'video' then coalesce((public.shield_cfg()->>'video_autopublish')::boolean, true) else false end;
    if auto then
      perform set_config('near.system', '1', true);
      perform public.media_job_done(jid, 'pending_review', jsonb_build_object('reason', 'auto_publish'));
      perform set_config('near.system', '0', true);
      perform public.call_fn('moderate', jsonb_build_object('kind', 'media_publish_check', 'id', new.id));
    elsif new.type = 'image' then
      perform public.call_fn('moderate', jsonb_build_object('kind', 'media_check', 'id', new.id));
    end if;
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.text_ai_enqueue()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or new.text is null or length(trim(new.text)) < 2 then return null; end if;
  if tg_op = 'UPDATE' and new.text is not distinct from old.text then return null; end if;
  if not coalesce((public.shield_cfg()->>'ai_text')::boolean, true) then return null; end if;
  if (select ai_moderation from public.app_settings where id = 1) is not true then return null; end if;
  perform public.call_fn('moderate', jsonb_build_object('kind','text_check','table',tg_table_name,'id',new.id));
  return null;
end $function$;

drop trigger if exists chat_messages_ai_text on public.chat_messages;
create trigger chat_messages_ai_text after insert on public.chat_messages for each row execute function public.text_ai_enqueue();
drop trigger if exists comments_ai_text on public.comments;
create trigger comments_ai_text after insert on public.comments for each row execute function public.text_ai_enqueue();
drop trigger if exists posts_ai_text on public.posts;
create trigger posts_ai_text after insert or update of text on public.posts for each row execute function public.text_ai_enqueue();

update public.app_settings set ai_moderation = true where id = 1;
update public.app_settings set shield = shield || '{"enforce_sessions": false}'::jsonb where id = 1;
