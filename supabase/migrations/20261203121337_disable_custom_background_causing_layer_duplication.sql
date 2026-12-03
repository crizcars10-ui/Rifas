-- Disable the active theme's custom background layer to prevent a page-like
-- image from being composited beneath the public/admin interfaces.
-- Preserve the original Storage URL so it can be restored intentionally later.
begin;
update public.app_settings a
set theme_library = jsonb_set(
  jsonb_set(
    coalesce(a.theme_library,'{}'::jsonb),
    array[a.theme,'custom_bg_url_backup'],
    to_jsonb(a.theme_library->a.theme->>'custom_bg_url'),
    true
  ),
  array[a.theme,'custom_bg_url'],
  'null'::jsonb,
  true
),
updated_at = clock_timestamp()
where a.id=1
  and a.theme='marlow'
  and nullif(a.theme_library->a.theme->>'custom_bg_url','') is not null;
commit;
