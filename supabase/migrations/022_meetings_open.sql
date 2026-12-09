-- v16.3: события открыты для всех (закрытый пилот встреч выключен)
update public.app_settings
   set shield = coalesce(shield, '{}'::jsonb) || '{"meetings_pilot_only": false}'::jsonb
 where id = 1;
