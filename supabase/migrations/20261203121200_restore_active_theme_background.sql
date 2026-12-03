-- Restore the previous custom background to the active theme only.
-- The Storage object remains intact; other theme profiles stay independent.
update public.app_settings a
set theme_library = jsonb_set(
  coalesce(a.theme_library, '{}'::jsonb),
  array[a.theme, 'custom_bg_url'],
  to_jsonb('https://dyzlprijwoxyxvynlkai.supabase.co/storage/v1/object/public/rifas/bg-1795904874101'::text),
  true
),
updated_at = clock_timestamp()
where a.id = 1
  and a.theme = 'marlow'
  and exists (
    select 1
    from storage.objects o
    join storage.buckets b on b.id = o.bucket_id
    where b.name = 'rifas'
      and o.name = 'bg-1795904874101'
  );
