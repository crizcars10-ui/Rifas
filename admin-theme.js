document.querySelectorAll('link[data-async-style]').forEach(link => {
  if (link.sheet) link.media = 'all';
  else link.addEventListener('load', () => { link.media = 'all'; }, { once: true });
});

  // Aplica el tema guardado INMEDIATAMENTE para evitar el parpadeo feo
  try {
    const c = JSON.parse(localStorage.getItem('app_settings_cache') || '{}');
    if (c.theme && c.theme !== 'default') document.body.classList.add('theme-' + c.theme);
    if (c.primary_color) document.documentElement.style.setProperty('--ac', c.primary_color);
    if (c.secondary_color) document.documentElement.style.setProperty('--ac2', c.secondary_color);
  } catch(e) {}
