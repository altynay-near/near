-- v16.2: к событию можно присоединиться, пока оно идет (до окончания), а не только до начала
create or replace function public.meeting_join(p_post uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e record;
begin
  perform public.shield_require('meeting');
  select * into e from public.events where post_id = p_post for update;
  if e.post_id is null or not public.can_see_post(p_post) then raise exception using errcode = 'NR404', message = 'Событие не найдено'; end if;
  if e.status = 'cancelled' then raise exception using errcode = 'NR409', message = 'Событие отменено'; end if;
  if coalesce(e.ends_at, e.starts_at + interval '3 hours') < now() then raise exception using errcode = 'NR409', message = 'Событие уже завершилось'; end if;
  if exists (select 1 from public.event_members where post_id = p_post and user_id = auth.uid() and status = 'excluded') then
    raise exception using errcode = 'NR403', message = 'Организатор исключил вас из этого события', hint = 'excluded';
  end if;
  insert into public.event_members (post_id, user_id, status) values (p_post, auth.uid(), 'going')
  on conflict (post_id, user_id) do update set status = 'going', withdrawn_at = null where public.event_members.status = 'withdrawn';
  if e.chat_id is not null then
    insert into public.chat_members (chat_id, user_id) values (e.chat_id, auth.uid()) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'chat_id', e.chat_id);
end $$;
