-- Isolate visual profiles: a legacy global background had been copied into every theme.
-- Keep the uploaded Storage object intact; only detach the shared URL from theme settings.
update public.app_settings a
set
  custom_bg_url = null,
  theme_library = coalesce((
    select jsonb_object_agg(
      e.key,
      case
        when jsonb_typeof(e.value) = 'object'
          then jsonb_set(e.value, '{custom_bg_url}', 'null'::jsonb, true)
        else e.value
      end
    )
    from jsonb_each(coalesce(a.theme_library, '{}'::jsonb)) e
  ), '{}'::jsonb),
  updated_at = clock_timestamp()
where a.id = 1
  and (
    a.custom_bg_url is not null
    or exists (
      select 1 from jsonb_each(coalesce(a.theme_library, '{}'::jsonb)) e
      where e.value ? 'custom_bg_url' and e.value->>'custom_bg_url' is not null
    )
  );
