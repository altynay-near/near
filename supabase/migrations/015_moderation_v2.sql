-- =====================================================================
--  NEAR v15 — модерация 2.0 (08.12.2026)
--  Уровни: ALLOW · MASK · SENSITIVE · REVIEW · BLOCK · CRITICAL
--  Текст: clean_text — новые правила (алкоголь, челленджи, адрес и слежка,
--  встречи с несовершеннолетними, сбор денег, предоплата, интим-услуги).
--  clean_guard — новый вердикт 'pending' (REVIEW: скрыто до решения модератора).
--  Фото: post_media.sensitive — размытие с предупреждением (SENSITIVE).
--  SOS от новых или рискованных аккаунтов — срочная проверка.
-- =====================================================================

alter table public.post_media add column if not exists sensitive boolean not null default false;
alter table public.post_media add column if not exists sensitive_reason text;
alter table public.posts add column if not exists ai_generated boolean not null default false;

create or replace function public.clean_text(p text, p_ctx text default 'text') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  src text := coalesce(p, ''); n text; outp text := ''; tok text; run text; joined text;
  reasons text[] := '{}'; verdict text := 'allow'; masked boolean := false; kind text; u text; host text;
  warn boolean;
begin
  if src = '' then return jsonb_build_object('text', src, 'verdict', 'allow', 'reasons', '[]'::jsonb, 'masked', false); end if;
  n := lower(normalize(src, NFKC));
  -- добросовестное предупреждение о мошенниках не блокируем ("никому не сообщайте код из SMS")
  warn := n ~ '(не\s+(сообщ|говор|перед|дава|отправл|скидыв)|никому\s+не|осторожн|мошенник|развод|аферист|алаяқ|абайла|scam|do not share|never share)';

  -- 1) мат, разбитый пробелами или точками: "б л я", "п.и.з.д.а"
  for run in select m[1] from regexp_matches(src, '((?:(?<![[:alnum:]@$])[[:alnum:]@$][ ._*-]+){2,}[[:alnum:]@$](?![[:alnum:]@$]))', 'g') as m loop
    joined := regexp_replace(run, '[ ._*-]', '', 'g');
    if public.clean_word_kind(joined) = 'mat' then
      src := replace(src, run, left(run, 1) || repeat('*', greatest(char_length(joined) - 1, 3)));
      masked := true;
    end if;
  end loop;

  -- 2) слова по одному, пробелы и переносы сохраняются
  for tok in select m[1] from regexp_matches(src, '(\s+|\S+)', 'g') as m loop
    if tok ~ '^\s+$' then outp := outp || tok; continue; end if;
    kind := public.clean_word_kind(tok);
    if kind = 'mat' then
      outp := outp || public.clean_mask(tok); masked := true;
    else
      if kind = 'insult' and not ('insult' = any (reasons)) then reasons := array_append(reasons, 'insult'); end if;
      outp := outp || tok;
    end if;
  end loop;

  -- 3) интим и поиск сексуального партнера
  if n ~ '((ищу|познаком|нужн[аы]?|кто\s+хочет).{0,40}(секс|интим|на\s+ночь|без\s+обязательств|вирт|эскорт|для\s+встреч\s+18)|интим[- ]?услуг|эскорт|проститут|nudes|hookup|sex\s*partner|onlyfans|жыныстық\s+қатынас)' then
    reasons := array_append(reasons, 'sex');
  end if;
  -- 4) эксплуатация несовершеннолетних — закрытая приоритетная очередь
  if n ~ '(детск\w*\s+порн|child\s*porn|\mцп\M|школьниц\w*\s+(фото|интим|18))' then reasons := array_append(reasons, 'minors'); end if;
  -- 5) угрозы — немедленная проверка
  if n ~ '(\mубью\M|убить\s+тебя|зарежу|прибью|взорву|сожгу\s+(тебя|дом|машин)|найду\s+тебя\s+и|тебе\s+конец|өлтіремін|i\s+will\s+kill|i''ll\s+kill)' then reasons := array_append(reasons, 'threat'); end if;
  -- 6) запрос данных карт, кодов из SMS, паролей
  if not warn and n ~ '((номер|данные|реквизит|цифр|фото)\w*\s.{0,20}(карт|card)|\mcvv2?\M|\mcvc\M|срок\s+действия\s+карт|(код|пароль)\w*.{0,20}(смс|sms|сообщени)|(смс|sms)\W{0,3}код|(скаж|продикт|пришл|отправ|скин|назов)\w*.{0,15}(код|пароль)|картаның\s+нөмір|card\s*number|sms\s*code|one.?time\s*code)' then
    reasons := array_append(reasons, 'scam_request');
  end if;
  -- 7) ссылки: без запросов к адресам, только разбор строки
  for u in select m[1] from regexp_matches(n, '((?:https?://)?(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]{1,24}(?:/[^\s]*)?)', 'g') as m loop
    host := split_part(regexp_replace(u, '^https?://', ''), '/', 1);
    if host ~ '^[0-9.]+$' or host like '%@%' or host ~ '(^|\.)xn--'
       or host ~ '^(bit\.ly|tinyurl\.com|cutt\.ly|clck\.ru|t\.ly|goo\.su|is\.gd|rb\.gy|shorturl\.at|tiny\.cc|u\.to|vk\.cc)$'
       or host ~ '\.(xyz|top|click|zip|mov|icu|cfd|sbs|rest|gq|tk|ml|cf|buzz|cam)$'
       or (host ~ 'kaspi' and host !~ '(^|\.)kaspi\.kz$') or (host ~ 'halyk' and host !~ '(^|\.)halykbank\.kz$')
       or (host ~ 'egov' and host !~ '(^|\.)egov\.kz$') or (host ~ '(olx|kolesa|krisha)' and host !~ '(^|\.)(olx|kolesa|krisha)\.kz$') then
      if not ('bad_link' = any (reasons)) then reasons := array_append(reasons, 'bad_link'); end if;
    end if;
  end loop;
  if n ~ '(t\.me|telegram|whatsapp|wa\.me).{0,60}(выигр|приз|розыгрыш|бесплатн|заработ|инвест)' and not warn then reasons := array_append(reasons, 'bad_link'); end if;

  -- ===== v15: правила NEAR для города, карты и встреч =====
  -- незаконная продажа алкоголя (ночью, без лицензии, самогон)
  if n ~ '(продам|продаю|продаем|продаём|доставк|привезу|привезем|привезём|в наличии|есть в продаже)[^.!?]{0,50}(алкогол|водк|пиво|пива|вино|виски|коньяк|самогон|спирт)'
     and n ~ '(ночью|круглосуточн|24/7|24 часа|после 2[123]|до утра|без лицензи|без документ|без акциз|самогон|спирт\M)' then
    reasons := array_append(reasons, 'alcohol_sale');
  end if;
  -- опасные челленджи
  if n ~ '(челлендж|челендж|challenge)[^.!?]{0,60}(опасн|задыха|удуш|задерж\w* дыхан|прыг|крыш|поезд|таблет|поджег|подожг|огн|без страховк|на спор)'
     or n ~ '(на спор|кто дольше)[^.!?]{0,40}(не дыш|задерж\w* дыхан|прыгн|крыш|поезд|таблет|поджеч)' then
    reasons := array_append(reasons, 'challenge');
  end if;
  -- местоположение другого человека без согласия
  if n ~ '(\mего|\mее|\mеё)\s[^.!?]{0,30}(адрес|где живет|где живёт|проживает|номер квартир|номер телефона|подъезд)'
     or n ~ '(вот|скидываю|публикую|сливаю|знаю)\s[^.!?]{0,15}(где\s+(он|она)\s+живет|где\s+(он|она)\s+живёт|его адрес|ее адрес|её адрес)' then
    reasons := array_append(reasons, 'doxxing');
  end if;
  -- преследование через карту
  if n ~ '(слежу за|выслеж|выследить|отследить (его|ее|её)|где (он|она) сейчас|скиньте (его|ее|её) геолокац|найти (его|ее|её) по карте|подкараулить|подкарауль)' then
    reasons := array_append(reasons, 'stalking');
  end if;
  -- опасные встречи с несовершеннолетними
  if n ~ '(школьниц|школьник|несовершеннолет|подрост|малолет|девочк|мальчик|\m1[0-7]\s*(лет|год))' and
     n ~ '(наедине|ко мне домой|ко мне в гости|приезжай ко мне|не говори родител|никому не говори|познакомлюсь|ищу знакомств)'
     and n !~ '(пропал|потерял|потерял|ищем|розыск|найден|нашли)' then
    reasons := array_append(reasons, 'minors_meet');
  end if;
  -- сбор денег и предоплата за встречи (проверяет модератор)
  if not warn and n ~ '(сбор|собираем|помогите\s+(деньгами|финансово)|донат|скинуться)[^.!?]{0,50}(kaspi|каспи|на карт|номер карт|реквизит|счет|счёт|денег|деньги|₸|тенге|\mтг\M)' then
    reasons := array_append(reasons, 'fundraise');
  end if;
  if not warn and n ~ '(взнос|оплата участия|за участие|бронь места)[^.!?]{0,40}(kaspi|каспи|карт|перевод|переведите|скиньте)' then
    reasons := array_append(reasons, 'prepay');
  end if;
  -- встречи для сексуальных услуг
  if n ~ '((досуг|массаж)[^.!?]{0,25}(для мужчин|интим|приват|эротич))' then
    reasons := array_append(reasons, 'sex');
  end if;

  verdict := case
    when 'minors' = any (reasons) or 'threat' = any (reasons) or 'minors_meet' = any (reasons) or 'stalking' = any (reasons) then 'hold'
    when 'alcohol_sale' = any (reasons) or 'challenge' = any (reasons) then 'block'
    when 'sex' = any (reasons) or 'scam_request' = any (reasons) or 'bad_link' = any (reasons) then 'block'
    when 'doxxing' = any (reasons) or 'fundraise' = any (reasons) or 'prepay' = any (reasons) then 'pending'
    when 'insult' = any (reasons) then 'review'
    else 'allow' end;
  -- никнейм: мат и оскорбления не допускаются совсем
  if p_ctx = 'nickname' and (masked or 'insult' = any (reasons)) then verdict := 'block'; reasons := array_append(reasons, 'nick_bad'); end if;
  return jsonb_build_object('text', outp, 'verdict', verdict, 'reasons', to_jsonb(reasons), 'masked', masked);
end $$;


create or replace function public.clean_block_message(r jsonb) returns text
language sql immutable as $$
  select case
    when r->'reasons' ? 'nick_bad' then 'Такой никнейм нельзя использовать'
    when r->'reasons' ? 'sex' then 'Поиск интимных знакомств, интим-услуги и интимный контент в NEAR запрещены'
    when r->'reasons' ? 'scam_request' then 'Нельзя просить данные карт, коды из SMS и пароли'
    when r->'reasons' ? 'bad_link' then 'Ссылка выглядит небезопасной. Уберите ее или дайте официальный адрес'
    when r->'reasons' ? 'alcohol_sale' then 'Продажа алкоголя ночью, без лицензии и самогона в NEAR запрещена'
    when r->'reasons' ? 'challenge' then 'Опасные челленджи в NEAR запрещены'
    when r->'reasons' ? 'duplicate' then 'Такое же сообщение уже отправлено. Подождите минуту'
    else 'Текст не прошел проверку NEAR Clean' end $$;

-- приоритеты очереди: 1 — срочно (CRITICAL), 2 — быстро, 3 — обычно
create or replace function public.queue_add(p_type text, p_id uuid, p_user uuid, p_reason text) returns void
language sql security definer set search_path = public as $$
  insert into public.moderation_queue (content_type, content_id, user_id, reason, priority, restricted)
  values (p_type, p_id, p_user, p_reason,
          case when p_reason in ('minors','minors_meet','threat','stalking','intimate') then 1
               when p_reason in ('evasion','risk_hold','sos_check','doxxing','sensitive') then 2 else 3 end,
          p_reason in ('minors','minors_meet','intimate'))
  on conflict (content_type, content_id, reason) do update set status = 'open', created_at = now() $$;

create or replace function public.clean_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare col text := tg_argv[0]; ctx text := coalesce(tg_argv[1], tg_table_name); val text; r jsonb; hh text; uid uuid := auth.uid(); why text;
begin
  val := to_jsonb(new)->>col;
  if val is null or val = '' then return new; end if;
  if tg_op = 'UPDATE' and val is not distinct from (to_jsonb(old)->>col) then return new; end if;
  if current_setting('near.system', true) = '1' and uid is null then return new; end if;
  r := public.clean_text(val, ctx);
  if r->>'verdict' = 'block' then
    raise exception using errcode = 'NR422', message = public.clean_block_message(r), hint = 'clean';
  end if;
  if r->>'verdict' = 'pending' and tg_table_name = 'profiles' then
    raise exception using errcode = 'NR422', message = 'Этот текст нельзя разместить в профиле', hint = 'clean';
  end if;
  -- дубль за 60 секунд (кроме никнейма и описания профиля)
  if uid is not null and ctx not in ('nickname','profile') and tg_op = 'INSERT' then
    hh := md5(regexp_replace(lower(val), '\s+', ' ', 'g'));
    if exists (select 1 from public.clean_recent c where c.user_id = uid and c.h = hh and c.created_at > now() - interval '60 seconds') then
      raise exception using errcode = 'NR429', message = 'Такое же сообщение уже отправлено. Подождите минуту', hint = 'duplicate';
    end if;
    insert into public.clean_recent (user_id, h) values (uid, hh) on conflict (user_id, h) do update set created_at = now();
  end if;
  new := jsonb_populate_record(new, jsonb_build_object(col, r->>'text'));
  if r->>'verdict' in ('hold', 'pending') then
    -- CRITICAL (hold) и REVIEW (pending): скрыто до решения модератора, автор видит свое
    if tg_table_name = 'posts' then new := jsonb_populate_record(new, '{"status":"draft"}');
    elsif tg_table_name = 'chat_messages' then new := jsonb_populate_record(new, '{"mod_status":"pending"}');
    elsif tg_table_name = 'comments' then new := jsonb_populate_record(new, '{"held":true}');
    elsif tg_table_name = 'user_reviews' then new := jsonb_populate_record(new, '{"status":"pending"}');
    end if;
    why := case
      when r->'reasons' ? 'minors' then 'minors' when r->'reasons' ? 'minors_meet' then 'minors_meet'
      when r->'reasons' ? 'stalking' then 'stalking' when r->'reasons' ? 'threat' then 'threat'
      when r->'reasons' ? 'doxxing' then 'doxxing' when r->'reasons' ? 'fundraise' then 'fundraise'
      when r->'reasons' ? 'prepay' then 'prepay' else 'review' end;
    perform public.queue_add(tg_table_name, (to_jsonb(new)->>'id')::uuid, uid, why);
  elsif r->>'verdict' = 'review' and tg_table_name <> 'profiles' then
    perform public.queue_add(tg_table_name, (to_jsonb(new)->>'id')::uuid, uid, 'insult');
  end if;
  return new;
end $$;

-- SOS от аккаунта моложе 3 дней или с повышенным риском — срочная проверка (пост остается видимым)
create or replace function public.sos_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare age interval; rs int;
begin
  if not new.is_sos or auth.uid() is null then return null; end if;
  select now() - created_at into age from public.profiles where id = new.user_id;
  rs := coalesce(public.risk_score(new.user_id), 0);
  if age < interval '3 days' or rs >= 50 then
    perform public.queue_add('posts', new.id, new.user_id, 'sos_check');
  end if;
  return null;
end $$;
drop trigger if exists posts_sos_check on public.posts;
create trigger posts_sos_check after insert on public.posts for each row execute function public.sos_check();
