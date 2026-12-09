-- =====================================================================
--  NEAR v16 — четыре раздела: Обсуждение, Событие, Акция, Работа (09.12.2026)
--  Новые посты создаются только в talk, meetup, deal, job.
--  Старые категории (incident, lost, found, ad, event) остаются в базе:
--  приложение показывает их как "Обсуждение" и "Событие". SOS по-прежнему incident + is_sos.
-- =====================================================================
alter table public.posts drop constraint if exists posts_category_check;
alter table public.posts add constraint posts_category_check
  check (category in ('talk', 'meetup', 'deal', 'job', 'incident', 'event', 'lost', 'found', 'ad'));
