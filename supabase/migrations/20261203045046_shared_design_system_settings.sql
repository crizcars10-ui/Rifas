alter table public.app_settings
  add column if not exists font_preset text not null default 'manrope',
  add column if not exists motion_preset text not null default 'subtle',
  add column if not exists sound_profile text not null default 'soft';
do $$
begin
  if not exists(select 1 from pg_constraint where conname='app_settings_font_preset_check') then
    alter table public.app_settings add constraint app_settings_font_preset_check check(font_preset in ('manrope','inter','jakarta','syne','space','playfair','outfit','dm-sans','bebas','cinzel','orbitron','anton','bungee'));
  end if;
  if not exists(select 1 from pg_constraint where conname='app_settings_motion_preset_check') then
    alter table public.app_settings add constraint app_settings_motion_preset_check check(motion_preset in ('off','subtle','cinematic','playful'));
  end if;
  if not exists(select 1 from pg_constraint where conname='app_settings_sound_profile_check') then
    alter table public.app_settings add constraint app_settings_sound_profile_check check(sound_profile in ('off','soft','crystal','tactile'));
  end if;
end $$;
comment on column public.app_settings.font_preset is 'Shared public/admin typography preset';
comment on column public.app_settings.motion_preset is 'Shared public/admin motion intensity preset';
comment on column public.app_settings.sound_profile is 'Shared UI audio feedback profile';
notify pgrst,'reload schema';