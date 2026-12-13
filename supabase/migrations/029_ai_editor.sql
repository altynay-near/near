-- 029: NEAR AI Editor — городские новости от официального аккаунта @near
-- * сбор: Edge Function ai-collector (каждые 30 минут) пишет сырые материалы и черновики
-- * публикация: только через ai_draft_approve (администратор) или ai_quake_publish (землетрясения, сервер)
-- * у ИИ-компонента нет прав публиковать: он работает с ролью service_role и пишет только в ai_raw_items/ai_drafts

-- ---------- 1. официальный аккаунт и поля публикаций ----------
alter table public.profiles add column if not exists official boolean not null default false;
alter table public.posts add column if not exists news jsonb;

-- пользователь не может сделать себя официальным и не может выдать свой пост за новость NEAR
create or replace function public.protect_official() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('near.system', true), '') = '1' then return new; end if;
  if tg_op = 'INSERT' then new.official := false; else new.official := old.official; end if;
  return new;
end $$;
drop trigger if exists profiles_official on public.profiles;
create trigger profiles_official before insert or update on public.profiles for each row execute function public.protect_official();

create or replace function public.protect_news() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('near.system', true), '') = '1' then return new; end if;
  if tg_op = 'INSERT' then new.news := null; else new.news := old.news; end if;
  return new;
end $$;
drop trigger if exists posts_news_guard on public.posts;
create trigger posts_news_guard before insert or update on public.posts for each row execute function public.protect_news();

-- официальный аккаунт @near — аккаунт владельца (ник near и права администратора выданы 13.12.2026)
do $$
declare nid uuid := '564d2c36-183a-4113-8848-aed7d4033782';
begin
  perform set_config('near.system', '1', true);
  update public.profiles set official = true, verified = true,
    avatar_url = coalesce(avatar_url, 'https://altynay-near.github.io/near/icon-192.png') where id = nid;
  perform set_config('near.system', '', true);
end $$;

create or replace function public.near_system_id() returns uuid language sql immutable as $$ select '564d2c36-183a-4113-8848-aed7d4033782'::uuid $$;

-- ---------- 2. таблицы AI Editor ----------
create table if not exists public.ai_sources (
  id          text primary key,
  name        text not null,
  kind        text not null check (kind in ('rss','json','emsc','weather')),
  url         text not null,
  category    text,                          -- подсказка: news/afisha/deal/sport/brief/quake
  enabled     boolean not null default true,
  auto_publish boolean not null default false, -- только землетрясения
  basis       text not null,                 -- на каком основании берем данные (лицензия, правила сайта)
  last_run_at timestamptz,
  last_error  text,
  created_at  timestamptz not null default now()
);

create table if not exists public.ai_raw_items (
  id           uuid primary key default gen_random_uuid(),
  source_id    text not null references public.ai_sources(id) on delete cascade,
  ext_id       text,
  url          text,
  title        text,
  body         text,
  published_at timestamptz,
  fetched_at   timestamptz not null default now(),
  hash         text not null unique,          -- дубликаты: один и тот же материал не обрабатываем дважды
  status       text not null default 'new' check (status in ('new','drafted','skipped','error')),
  error        text
);
create index if not exists ai_raw_status_idx on public.ai_raw_items (status, fetched_at);

create table if not exists public.ai_drafts (
  id               uuid primary key default gen_random_uuid(),
  raw_id           uuid references public.ai_raw_items(id) on delete set null,
  source_id        text references public.ai_sources(id) on delete set null,
  status           text not null default 'pending' check (status in ('pending','approved','rejected','published','expired','failed')),
  version          int not null default 1,
  approved_version int,
  news             jsonb not null,            -- kind, title, lines, place, badge, rows, score...
  text             text not null check (char_length(text) between 1 and 1000),
  lat              double precision,
  lng              double precision,
  district         text,
  event_at         timestamptz,
  expires_at       timestamptz,
  confidence       text not null default 'unverified' check (confidence in ('official','confirmed','unverified')),
  image            jsonb,                     -- url, kind (ai|template|partner), label, prompt, rights
  source_url       text not null,
  source_name      text not null,
  scheduled_at     timestamptz,
  regen            boolean not null default false,
  post_id          uuid references public.posts(id) on delete set null,
  reviewed_by      uuid references public.profiles(id) on delete set null,
  reviewed_at      timestamptz,
  reject_reason    text,
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists ai_drafts_status_idx on public.ai_drafts (status, created_at desc);
create unique index if not exists ai_drafts_post_uq on public.ai_drafts (post_id) where post_id is not null;

create table if not exists public.ai_publish_logs (
  id         bigint generated always as identity primary key,
  draft_id   uuid references public.ai_drafts(id) on delete set null,
  action     text not null,                   -- edit, approve, schedule, publish, reject, regen, expire, quake, fail
  actor      uuid,
  version    int,
  post_id    uuid,
  detail     jsonb,
  created_at timestamptz not null default now()
);

alter table public.ai_sources enable row level security;
alter table public.ai_raw_items enable row level security;
alter table public.ai_drafts enable row level security;
alter table public.ai_publish_logs enable row level security;
-- читать может только администратор; писать — только серверные функции ниже и service_role
drop policy if exists "ai sources admin" on public.ai_sources;
create policy "ai sources admin" on public.ai_sources for select using (public.is_admin());
drop policy if exists "ai drafts admin" on public.ai_drafts;
create policy "ai drafts admin" on public.ai_drafts for select using (public.is_admin());
drop policy if exists "ai logs admin" on public.ai_publish_logs;
create policy "ai logs admin" on public.ai_publish_logs for select using (public.is_admin());
revoke all on public.ai_sources, public.ai_raw_items, public.ai_drafts, public.ai_publish_logs from anon;
revoke insert, update, delete on public.ai_sources, public.ai_raw_items, public.ai_drafts, public.ai_publish_logs from authenticated;

-- ---------- 3. публикация (атомарно, защита от повтора) ----------
create or replace function public.ai_publish_internal(p_id uuid, p_actor uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare d public.ai_drafts; pid uuid; claims text;
begin
  select * into d from public.ai_drafts where id = p_id for update;
  if d.id is null then raise exception using errcode = 'NR404', message = 'Черновик не найден'; end if;
  if d.post_id is not null or d.status = 'published' then return d.post_id; end if;     -- повторная публикация не создает дубль
  if d.status <> 'approved' or d.approved_version is distinct from d.version then
    raise exception using errcode = 'NR409', message = 'Черновик изменен после одобрения — нужно одобрить заново';
  end if;
  if d.expires_at is not null and d.expires_at < now() then
    update public.ai_drafts set status = 'expired', updated_at = now() where id = d.id;
    insert into public.ai_publish_logs (draft_id, action, actor, version) values (d.id, 'expire', p_actor, d.version);
    return null;
  end if;
  -- пост создает система, а не администратор: проверки пользователя (лимиты, профиль) к нему не относятся
  claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('near.system', '1', true);
  insert into public.posts (user_id, category, text, lat, lng, status, news, valid_until)
  values (public.near_system_id(), case when d.news->>'kind' = 'deal' then 'deal' else 'talk' end, d.text,
          coalesce(d.lat, 43.2389), coalesce(d.lng, 76.8897), 'active',
          d.news || jsonb_build_object('src', d.source_name, 'src_url', d.source_url, 'confidence', d.confidence, 'image', d.image, 'draft', d.id),
          case when d.news->>'kind' = 'deal' then d.expires_at end)
  returning id into pid;
  perform set_config('near.system', '', true);
  perform set_config('request.jwt.claims', coalesce(claims, ''), true);
  update public.ai_drafts set status = 'published', post_id = pid, updated_at = now() where id = d.id;
  insert into public.ai_publish_logs (draft_id, action, actor, version, post_id) values (d.id, 'publish', p_actor, d.version, pid);
  return pid;
end $$;
revoke all on function public.ai_publish_internal(uuid, uuid) from public, anon, authenticated;

create or replace function public.ai_need_admin() returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception using errcode = 'NR403', message = 'Только для администратора'; end if;
  return auth.uid();
end $$;
revoke all on function public.ai_need_admin() from public, anon;

-- одобрить: сразу опубликовать или запланировать
create or replace function public.ai_draft_approve(p_id uuid, p_version int, p_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.ai_need_admin(); d public.ai_drafts; pid uuid;
begin
  select * into d from public.ai_drafts where id = p_id for update;
  if d.id is null then raise exception using errcode = 'NR404', message = 'Черновик не найден'; end if;
  if d.status = 'published' then return jsonb_build_object('post_id', d.post_id, 'status', 'published'); end if;
  if d.status not in ('pending','approved') then raise exception using errcode = 'NR409', message = 'Черновик уже обработан'; end if;
  if d.version <> p_version then raise exception using errcode = 'NR409', message = 'Черновик изменился — обновите страницу'; end if;
  update public.ai_drafts set status = 'approved', approved_version = version, reviewed_by = me, reviewed_at = now(),
    scheduled_at = case when p_at is not null and p_at > now() + interval '1 minute' then p_at end, updated_at = now() where id = p_id;
  insert into public.ai_publish_logs (draft_id, action, actor, version, detail) values (p_id, case when p_at > now() + interval '1 minute' then 'schedule' else 'approve' end, me, d.version, jsonb_build_object('at', p_at));
  if p_at is null or p_at <= now() + interval '1 minute' then pid := public.ai_publish_internal(p_id, me); end if;
  return jsonb_build_object('post_id', pid, 'status', case when pid is null then 'approved' else 'published' end);
end $$;

-- изменить: любое изменение одобренного черновика возвращает его на согласование
create or replace function public.ai_draft_edit(p_id uuid, p_version int, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.ai_need_admin(); d public.ai_drafts;
begin
  select * into d from public.ai_drafts where id = p_id for update;
  if d.id is null then raise exception using errcode = 'NR404', message = 'Черновик не найден'; end if;
  if d.status not in ('pending','approved','failed') then raise exception using errcode = 'NR409', message = 'Опубликованный или отклоненный черновик менять нельзя'; end if;
  if d.version <> p_version then raise exception using errcode = 'NR409', message = 'Черновик изменился — обновите страницу'; end if;
  if p ? 'text' and char_length(btrim(p->>'text')) not between 1 and 1000 then raise exception using errcode = 'NR422', message = 'Текст от 1 до 1000 символов'; end if;
  update public.ai_drafts set
    news = case when p ? 'news' and jsonb_typeof(p->'news') = 'object' then d.news || (p->'news') - 'src' - 'src_url' - 'draft' else d.news end,
    text = coalesce(nullif(btrim(p->>'text'), ''), d.text),
    image = case when p ? 'image' then p->'image' else d.image end,
    expires_at = case when p ? 'expires_at' then (p->>'expires_at')::timestamptz else d.expires_at end,
    status = 'pending', approved_version = null, scheduled_at = null, version = d.version + 1, updated_at = now()
  where id = p_id;
  insert into public.ai_publish_logs (draft_id, action, actor, version, detail) values (p_id, 'edit', me, d.version + 1, p - 'image');
  return jsonb_build_object('version', d.version + 1, 'status', 'pending');
end $$;

create or replace function public.ai_draft_reject(p_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.ai_need_admin(); d public.ai_drafts;
begin
  select * into d from public.ai_drafts where id = p_id for update;
  if d.id is null or d.status not in ('pending','approved','failed') then raise exception using errcode = 'NR409', message = 'Черновик уже обработан'; end if;
  update public.ai_drafts set status = 'rejected', reject_reason = left(p_reason, 300), reviewed_by = me, reviewed_at = now(), scheduled_at = null, updated_at = now() where id = p_id;
  insert into public.ai_publish_logs (draft_id, action, actor, version, detail) values (p_id, 'reject', me, d.version, jsonb_build_object('reason', left(p_reason, 300)));
end $$;

-- перегенерировать текст или картинку: черновик вернется после следующего запуска сборщика
create or replace function public.ai_draft_regen(p_id uuid, p_what text default 'text') returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.ai_need_admin(); d public.ai_drafts; n int;
begin
  select count(*) into n from public.ai_publish_logs where actor = me and action = 'regen' and created_at > now() - interval '1 hour';
  if n >= 30 then raise exception using errcode = 'NR429', message = 'Слишком много перегенераций за час'; end if;
  select * into d from public.ai_drafts where id = p_id for update;
  if d.id is null or d.status not in ('pending','approved','failed') then raise exception using errcode = 'NR409', message = 'Черновик уже обработан'; end if;
  update public.ai_drafts set regen = true, status = 'pending', approved_version = null, scheduled_at = null, version = version + 1,
    error = case when p_what = 'image' then 'regen:image' else 'regen:text' end, updated_at = now() where id = p_id;
  insert into public.ai_publish_logs (draft_id, action, actor, version, detail) values (p_id, 'regen', me, d.version + 1, jsonb_build_object('what', p_what));
  perform public.call_fn('ai-collector', jsonb_build_object('mode', 'regen', 'id', p_id));
end $$;

create or replace function public.ai_pending_count() returns int
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then (select count(*)::int from public.ai_drafts where status = 'pending') else 0 end $$;

-- ---------- 4. землетрясения: единственная автопубликация ----------
-- вызывается сборщиком с service_role; ext_id EMSC защищает от повтора
create or replace function public.ai_quake_publish(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; h text := 'emsc:' || (p->>'ext_id');
begin
  if (p->>'mag')::numeric < 4 or (p->>'dist_km')::numeric > 200 then return null; end if;
  if exists (select 1 from public.ai_raw_items where hash = h) then return null; end if;
  insert into public.ai_raw_items (source_id, ext_id, url, title, body, published_at, hash, status)
  values ('emsc', p->>'ext_id', p->>'src_url', p->>'title', p::text, (p->>'at')::timestamptz, h, 'drafted');
  perform set_config('near.system', '1', true);
  insert into public.posts (user_id, category, text, lat, lng, status, news)
  values (public.near_system_id(), 'talk', left(p->>'text', 1000), (p->>'lat')::float8, (p->>'lng')::float8, 'active',
          jsonb_build_object('kind', 'quake', 'title', p->>'title', 'mag', (p->>'mag')::numeric, 'dist_km', (p->>'dist_km')::int, 'dir', p->>'dir',
            'depth_km', (p->>'depth_km')::int, 'felt_city', p->>'felt_city', 'lines', p->>'lines', 'src', 'EMSC', 'src_url', p->>'src_url', 'confidence', 'official'))
  returning id into pid;
  perform set_config('near.system', '', true);
  insert into public.ai_publish_logs (action, post_id, detail) values ('quake', pid, p);
  perform public.call_fn('push', jsonb_build_object('kind', 'city', 'id', pid));
  return pid;
end $$;
revoke all on function public.ai_quake_publish(jsonb) from public, anon, authenticated;
grant execute on function public.ai_quake_publish(jsonb) to service_role;

-- ---------- 5. расписание: запланированные публикации и устаревание ----------
create or replace function public.ai_tick() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id from public.ai_drafts where status = 'approved' and scheduled_at <= now() order by scheduled_at limit 20 loop
    begin perform public.ai_publish_internal(r.id, null);
    exception when others then
      update public.ai_drafts set status = 'failed', error = left(sqlerrm, 300), updated_at = now() where id = r.id;
      insert into public.ai_publish_logs (draft_id, action, detail) values (r.id, 'fail', jsonb_build_object('error', sqlerrm));
    end;
  end loop;
  with x as (update public.ai_drafts set status = 'expired', updated_at = now()
             where status in ('pending','approved') and expires_at is not null and expires_at < now() returning id, version)
  insert into public.ai_publish_logs (draft_id, action, version) select id, 'expire', version from x;
  delete from public.ai_raw_items where fetched_at < now() - interval '30 days' and status <> 'new';
end $$;
revoke all on function public.ai_tick() from public, anon, authenticated;

grant execute on function public.ai_draft_approve(uuid, int, timestamptz), public.ai_draft_edit(uuid, int, jsonb),
  public.ai_draft_reject(uuid, text), public.ai_draft_regen(uuid, text), public.ai_pending_count() to authenticated;
revoke execute on function public.ai_draft_approve(uuid, int, timestamptz), public.ai_draft_edit(uuid, int, jsonb),
  public.ai_draft_reject(uuid, text), public.ai_draft_regen(uuid, text), public.ai_pending_count() from public, anon;

-- ---------- 6. источники (проверены по правилам сайтов, декабрь 2026) ----------
insert into public.ai_sources (id, name, kind, url, category, auto_publish, basis) values
  ('emsc', 'EMSC', 'emsc', 'https://www.seismicportal.eu/fdsnws/event/1/query?format=json&lat=43.24&lon=76.89&maxradius=1.8&minmag=3.5&limit=20&orderby=time', 'quake', true, 'Открытые данные EMSC, лицензия CC BY 4.0'),
  ('weather', 'Open-Meteo', 'weather', 'https://api.open-meteo.com/v1/forecast?latitude=43.24&longitude=76.89&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code&timezone=Asia%2FAlmaty&forecast_days=1', 'brief', false, 'Бесплатный API Open-Meteo, CC BY 4.0; для коммерческого использования — платный тариф'),
  ('air', 'Open-Meteo Air Quality', 'weather', 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=43.24&longitude=76.89&current=us_aqi,pm2_5&timezone=Asia%2FAlmaty', 'brief', false, 'Бесплатный API Open-Meteo, CC BY 4.0'),
  ('zakon', 'Zakon.kz', 'rss', 'https://www.zakon.kz/rss/', 'news', false, 'Правила Zakon.kz: до 1/3 материала с гиперссылкой в первом-втором предложении'),
  ('hltv', 'HLTV', 'rss', 'https://www.hltv.org/rss/news', 'sport', false, 'Публичный RSS: заголовок, краткий пересказ и ссылка')
on conflict (id) do nothing;

-- ---------- 7. задания pg_cron ----------
do $$
begin
  perform cron.unschedule('near-ai-collect') where exists (select 1 from cron.job where jobname = 'near-ai-collect');
  perform cron.unschedule('near-ai-quake') where exists (select 1 from cron.job where jobname = 'near-ai-quake');
  perform cron.unschedule('near-ai-tick') where exists (select 1 from cron.job where jobname = 'near-ai-tick');
  perform cron.schedule('near-ai-collect', '*/30 * * * *', $c$select public.call_fn('ai-collector', '{"mode":"collect"}'::jsonb)$c$);
  perform cron.schedule('near-ai-quake', '*/3 * * * *', $c$select public.call_fn('ai-collector', '{"mode":"quake"}'::jsonb)$c$);
  perform cron.schedule('near-ai-tick', '*/5 * * * *', 'select public.ai_tick()');
exception when others then null;
end $$;

-- ---------- 8. хранилище ИИ-иллюстраций (публичное чтение, запись только сервером) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ai-images', 'ai-images', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true;
