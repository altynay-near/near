-- 028: NEAR Live — живые статусы мест (пилот: Шымбулак и Медеу)
-- Посетители отмечают состояние места одним нажатием; каждый статус живет ограниченное время (ttl),
-- затем честно помечается как устаревший. Читать могут все (и гости по ссылке), отмечать — только вошедшие.

create table if not exists public.live_places (
  id text primary key,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  radius_m int not null default 2000,
  emoji text not null default '📍',
  metrics jsonb not null,            -- [{key,label,icon,options:[...],ttl_min}]
  official_url text,
  official_label text,
  safety_note text,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.live_reports (
  id bigserial primary key,
  place_id text not null references public.live_places(id) on delete cascade,
  metric text not null,
  value text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  on_site boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists live_reports_pm_idx on public.live_reports (place_id, metric, created_at desc);
create index if not exists live_reports_user_idx on public.live_reports (user_id, created_at desc);

-- запросы свежей информации ("Запросить обновление")
create table if not exists public.live_requests (
  id bigserial primary key,
  place_id text not null references public.live_places(id) on delete cascade,
  metric text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists live_requests_pm_idx on public.live_requests (place_id, metric, created_at desc);
alter table public.live_requests enable row level security;

-- подписка на место ("Планирую поездку"): уведомления о свежих статусах, живет 6 часов
create table if not exists public.live_subs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id text not null references public.live_places(id) on delete cascade,
  until timestamptz not null,
  primary key (user_id, place_id)
);
alter table public.live_subs enable row level security;

-- "Статус неверный": сомнение в текущем статусе
create table if not exists public.live_flags (
  id bigserial primary key,
  place_id text not null references public.live_places(id) on delete cascade,
  metric text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists live_flags_pm_idx on public.live_flags (place_id, metric, created_at desc);
alter table public.live_flags enable row level security;

alter table public.live_places enable row level security;
alter table public.live_reports enable row level security;
drop policy if exists live_places_read on public.live_places;
create policy live_places_read on public.live_places for select using (active);
-- live_reports: прямого доступа нет, только через функции ниже

-- состояние одного места: по каждому показателю — значение большинства среди последних отметок разных людей за ttl.
-- Один человек = один голос (его последняя отметка). Ничья → "мнения расходятся". Устаревшее не выдается за текущее.
create or replace function public.live_state(p_place text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare pl live_places; m jsonb; out jsonb := '[]'::jsonb; ttl int; g record; lst record; mine text; mine_at timestamptz;
  reqs int; flags int; my_req timestamptz; answered boolean; uid uuid := auth.uid(); subd boolean := false;
begin
  select * into pl from live_places where id = p_place and active;
  if not found then return null; end if;
  if uid is not null then select exists (select 1 from live_subs where user_id = uid and place_id = p_place and until > now()) into subd; end if;
  for m in select * from jsonb_array_elements(pl.metrics) loop
    ttl := coalesce((m->>'ttl_min')::int, 30);
    select (array_agg(value order by n desc, at desc))[1] v1, (array_agg(n order by n desc, at desc))[1] n1,
           (array_agg(at order by n desc, at desc))[1] at1, (array_agg(os order by n desc, at desc))[1] os1,
           (array_agg(value order by n desc, at desc))[2] v2, (array_agg(n order by n desc, at desc))[2] n2,
           coalesce(sum(n), 0)::int total
      into g from (
        select value, count(*)::int n, max(created_at) at, bool_or(on_site) os from (
          select distinct on (user_id) user_id, value, created_at, on_site from live_reports
          where place_id = p_place and metric = m->>'key' and created_at > now() - make_interval(mins => ttl)
          order by user_id, created_at desc) r group by value) x;
    select value, created_at into lst from live_reports where place_id = p_place and metric = m->>'key' order by created_at desc limit 1;
    mine := null; mine_at := null; my_req := null; answered := false;
    if uid is not null then
      select value, created_at into mine, mine_at from live_reports where place_id = p_place and metric = m->>'key' and user_id = uid and created_at > now() - make_interval(mins => ttl) order by created_at desc limit 1;
      select max(created_at) into my_req from live_requests where place_id = p_place and metric = m->>'key' and user_id = uid and created_at > now() - interval '3 hours';
      if my_req is not null then select exists (select 1 from live_reports where place_id = p_place and metric = m->>'key' and user_id <> uid and created_at > my_req) into answered; end if;
    end if;
    -- открытые запросы: за последний час и после последнего свежего ответа (одинаковые запросы разных людей объединяются)
    select count(distinct user_id)::int into reqs from live_requests where place_id = p_place and metric = m->>'key'
      and created_at > greatest(now() - interval '60 minutes', coalesce(g.at1, '-infinity'::timestamptz));
    select count(distinct user_id)::int into flags from live_flags where place_id = p_place and metric = m->>'key' and created_at > coalesce(g.at1, now());
    out := out || jsonb_build_object(
      'key', m->>'key', 'label', m->>'label', 'icon', m->>'icon', 'options', m->'options', 'ttl_min', ttl,
      'value', coalesce(g.v1, lst.value), 'voters', coalesce(g.n1, 0), 'total', coalesce(g.total, 0), 'on_site', coalesce(g.os1, false),
      'alt', g.v2, 'alt_n', coalesce(g.n2, 0), 'at', coalesce(g.at1, lst.created_at),
      'state', case when g.v1 is null then (case when lst.value is not null then 'stale' else 'none' end)
                    when g.n2 is not null and g.n2 >= g.n1 then 'mixed' when g.n1 >= 2 then 'confirmed' else 'single' end,
      'mine', mine, 'mine_at', mine_at, 'requests', coalesce(reqs, 0), 'flags', coalesce(flags, 0),
      'my_request_at', my_req, 'my_request_answered', answered);
  end loop;
  return jsonb_build_object('id', pl.id, 'name', pl.name, 'lat', pl.lat, 'lng', pl.lng, 'radius_m', pl.radius_m, 'emoji', pl.emoji,
    'official_url', pl.official_url, 'official_label', pl.official_label, 'safety_note', pl.safety_note, 'subscribed', subd, 'metrics', out, 'now', now());
end $$;

-- все места пилота с главным показателем (для карты и ленты)
create or replace function public.live_places_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.live_state(id) order by sort, name), '[]'::jsonb) from live_places where active;
$$;

-- отметка статуса: одна отметка на показатель за 5 минут (повторное нажатие меняет ответ)
create or replace function public.live_report(p_place text, p_metric text, p_value text, p_on_site boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pl live_places; ok boolean; rid bigint; lbl text; r record;
begin
  if uid is null then raise exception 'Войдите, чтобы отметить статус'; end if;
  select * into pl from live_places where id = p_place and active;
  if not found then raise exception 'Место не найдено'; end if;
  select exists (select 1 from jsonb_array_elements(pl.metrics) x where x->>'key' = p_metric and (x->'options') ? p_value) into ok;
  if not ok then raise exception 'Такого варианта нет'; end if;
  if (select count(*) from live_reports where user_id = uid and created_at > now() - interval '1 hour') >= 40 then raise exception 'Слишком много отметок, попробуйте позже'; end if;
  select id into rid from live_reports where user_id = uid and place_id = p_place and metric = p_metric and created_at > now() - interval '5 minutes' order by created_at desc limit 1;
  if rid is not null then
    update live_reports set value = p_value, on_site = coalesce(p_on_site, false), created_at = now() where id = rid;
  else
    insert into live_reports (place_id, metric, value, user_id, on_site) values (p_place, p_metric, p_value, uid, coalesce(p_on_site, false));
  end if;
  -- свежий ответ: сообщаем тем, кто запрашивал этот показатель за последний час, и подписчикам места (не чаще раза в час)
  lbl := (select x->>'label' from jsonb_array_elements(pl.metrics) x where x->>'key' = p_metric limit 1);
  for r in select distinct user_id from live_requests where place_id = p_place and metric = p_metric and created_at > now() - interval '60 minutes' and user_id <> uid loop
    perform public.notif_smart_put(r.user_id, 'live_answer', null, pl.name || ': ' || lower(lbl) || ' — ' || p_value,
      jsonb_build_object('place', p_place, 'name', pl.name, 'metric', p_metric), 'live_ans:' || p_place || ':' || p_metric || ':' || to_char(now() at time zone 'Asia/Almaty', 'YYYYMMDDHH24'));
  end loop;
  for r in select user_id from live_subs where place_id = p_place and until > now() and user_id <> uid loop
    perform public.notif_smart_put(r.user_id, 'live_update', null, pl.name || ': ' || lower(lbl) || ' — ' || p_value,
      jsonb_build_object('place', p_place, 'name', pl.name), 'live_upd:' || p_place || ':' || to_char(now() at time zone 'Asia/Almaty', 'YYYYMMDDHH24'));
  end loop;
  return public.live_state(p_place);
end $$;

-- запрос свежего статуса: сохраняем и уведомляем тех, кто недавно отмечал это место (скорее всего, они еще там)
create or replace function public.live_request(p_place text, p_metrics text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pl live_places; k text; labels text := ''; n int := 0; r record;
begin
  if uid is null then raise exception 'Войдите, чтобы запросить обновление'; end if;
  select * into pl from live_places where id = p_place and active;
  if not found then raise exception 'Место не найдено'; end if;
  if (select count(*) from live_requests where user_id = uid and created_at > now() - interval '1 hour') >= 12 then raise exception 'Слишком много запросов, попробуйте позже'; end if;
  foreach k in array coalesce(p_metrics, '{}') loop
    if exists (select 1 from jsonb_array_elements(pl.metrics) x where x->>'key' = k)
       and not exists (select 1 from live_requests where user_id = uid and place_id = p_place and metric = k and created_at > now() - interval '30 minutes') then
      insert into live_requests (place_id, metric, user_id) values (p_place, k, uid); n := n + 1;
      labels := labels || case when labels = '' then '' else ', ' end || lower((select x->>'label' from jsonb_array_elements(pl.metrics) x where x->>'key' = k limit 1));
    end if;
  end loop;
  if n > 0 then
    for r in select distinct user_id from live_reports where place_id = p_place and created_at > now() - interval '2 hours' and user_id <> uid loop
      perform public.notif_smart_put(r.user_id, 'live_request', null, pl.name || ': людям нужен свежий статус — ' || labels,
        jsonb_build_object('place', p_place, 'name', pl.name), 'live:' || p_place || ':' || to_char(now() at time zone 'Asia/Almaty', 'YYYYMMDDHH24'));
    end loop;
  end if;
  return public.live_state(p_place);
end $$;
grant execute on function public.live_request(text, text[]) to authenticated;
revoke execute on function public.live_request(text, text[]) from anon;

-- подписка на место на 6 часов (планирую поездку)
create or replace function public.live_subscribe(p_place text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Войдите, чтобы подписаться'; end if;
  if not exists (select 1 from live_places where id = p_place and active) then raise exception 'Место не найдено'; end if;
  if p_on then insert into live_subs (user_id, place_id, until) values (uid, p_place, now() + interval '6 hours') on conflict (user_id, place_id) do update set until = excluded.until;
  else delete from live_subs where user_id = uid and place_id = p_place; end if;
  return public.live_state(p_place);
end $$;

-- "Статус неверный": один голос сомнения на показатель за 30 минут
create or replace function public.live_flag(p_place text, p_metric text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Войдите, чтобы сообщить'; end if;
  if not exists (select 1 from live_places where id = p_place and active) then raise exception 'Место не найдено'; end if;
  if not exists (select 1 from live_flags where user_id = uid and place_id = p_place and metric = p_metric and created_at > now() - interval '30 minutes') then
    insert into live_flags (place_id, metric, user_id) values (p_place, p_metric, uid);
  end if;
  return public.live_state(p_place);
end $$;

-- цифры пилота (только модераторам): без активности команды/демо — см. параметр p_exclude
create or replace function public.live_pilot_stats(p_days int default 7, p_exclude uuid[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_mod) then raise exception 'Только для модераторов'; end if;
  with rep as (select * from live_reports where created_at > now() - make_interval(days => p_days) and not (user_id = any(p_exclude)) and not public.rec_is_demo(user_id)),
       req as (select * from live_requests where created_at > now() - make_interval(days => p_days) and not (user_id = any(p_exclude)) and not public.rec_is_demo(user_id))
  select jsonb_build_object(
    'reports', (select count(*) from rep),
    'authors', (select count(distinct user_id) from rep),
    'on_site_share', (select round(100.0 * count(*) filter (where on_site) / nullif(count(*), 0)) from rep),
    'requests', (select count(*) from req),
    'answered_1h_share', (select round(100.0 * count(*) filter (where exists (select 1 from live_reports x where x.place_id = q.place_id and x.metric = q.metric and x.user_id <> q.user_id and x.created_at between q.created_at and q.created_at + interval '1 hour')) / nullif(count(*), 0)) from req q),
    'returning_authors', (select count(*) from (select user_id from rep group by user_id having count(distinct (created_at at time zone 'Asia/Almaty')::date) >= 2) t),
    'flags', (select count(*) from live_flags where created_at > now() - make_interval(days => p_days)),
    'by_place', (select coalesce(jsonb_object_agg(place_id, n), '{}') from (select place_id, count(*) n from rep group by place_id) t)) into res;
  return res;
end $$;

grant execute on function public.live_subscribe(text, boolean) to authenticated;
grant execute on function public.live_flag(text, text) to authenticated;
grant execute on function public.live_pilot_stats(int, uuid[]) to authenticated;
revoke execute on function public.live_subscribe(text, boolean) from anon;
revoke execute on function public.live_flag(text, text) from anon;
revoke execute on function public.live_pilot_stats(int, uuid[]) from anon;

grant execute on function public.live_state(text) to anon, authenticated;
grant execute on function public.live_places_list() to anon, authenticated;
grant execute on function public.live_report(text, text, text, boolean) to authenticated;
revoke execute on function public.live_report(text, text, text, boolean) from anon;

-- места пилота
insert into public.live_places (id, name, lat, lng, radius_m, emoji, sort, official_url, official_label, safety_note, metrics) values
('shymbulak', 'Шымбулак', 43.1283, 77.0807, 2500, '🏔', 1, 'https://t.me/shymbulakmountainresort', 'Официальный канал курорта',
 'Закрытие трасс, дорог и лавинная опасность — только по официальным данным курорта и МЧС. Статусы посетителей их не заменяют.',
 '[{"key":"lift","label":"Очередь на подъемник","icon":"lift","ttl_min":30,"options":["Нет очереди","До 15 мин","15–30 мин","Больше 30 мин"]},
   {"key":"parking","label":"Парковка","icon":"parking","ttl_min":30,"options":["Много мест","Мало мест","Нет мест"]},
   {"key":"crowd","label":"Людей","icon":"crowd","ttl_min":60,"options":["Мало","Умеренно","Много"]},
   {"key":"visibility","label":"Видимость","icon":"eye","ttl_min":30,"options":["Хорошая","Средняя","Плохая"]}]'),
('medeu', 'Медеу', 43.1573, 77.0590, 1500, '⛸', 2, 'https://medeu.kz', 'Официальный сайт катка: сеансы и цены',
 'Расписание сеансов и закрытия — по данным катка. Статусы посетителей их не заменяют.',
 '[{"key":"queue","label":"Очередь в кассу","icon":"queue","ttl_min":30,"options":["Нет очереди","До 15 мин","15–30 мин","Больше 30 мин"]},
   {"key":"crowd","label":"Людей на льду","icon":"crowd","ttl_min":60,"options":["Мало","Умеренно","Много"]},
   {"key":"ice","label":"Лед","icon":"ice","ttl_min":120,"options":["Хороший","Средний","Плохой"]},
   {"key":"parking","label":"Парковка","icon":"parking","ttl_min":30,"options":["Много мест","Мало мест","Нет мест"]}]')
on conflict (id) do update set name = excluded.name, lat = excluded.lat, lng = excluded.lng, radius_m = excluded.radius_m, emoji = excluded.emoji,
  sort = excluded.sort, official_url = excluded.official_url, official_label = excluded.official_label, safety_note = excluded.safety_note, metrics = excluded.metrics;

-- функции изменения доступны только вошедшим (по умолчанию EXECUTE есть у PUBLIC — убираем)
revoke execute on function public.live_report(text,text,text,boolean), public.live_request(text,text[]), public.live_subscribe(text,boolean), public.live_flag(text,text), public.live_pilot_stats(int,uuid[]) from public, anon;
grant execute on function public.live_report(text,text,text,boolean), public.live_request(text,text[]), public.live_subscribe(text,boolean), public.live_flag(text,text), public.live_pilot_stats(int,uuid[]) to authenticated;
