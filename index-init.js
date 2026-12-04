document.querySelectorAll('link[data-async-style]').forEach(link => {
  if (link.sheet) link.media = 'all';
  else link.addEventListener('load', () => { link.media = 'all'; }, { once: true });
});

  // Registro del shell offline. La primera instalación requiere conexión.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/service-worker.js').catch(() => {}), { once: true });
  }
  // Aplica el tema guardado INMEDIATAMENTE para evitar el parpadeo
  try {
    const c = JSON.parse(localStorage.getItem('app_settings_cache') || '{}');
    if (c.theme && c.theme !== 'default') document.body.classList.add('theme-' + c.theme);
    if (c.primary_color) document.documentElement.style.setProperty('--ac', c.primary_color);
    if (c.secondary_color) document.documentElement.style.setProperty('--ac2', c.secondary_color);
    if (c.animated_bg === false) document.body.classList.add('no-anim');
     if (c.visual_style && ['clay','neo','chrome','oled'].includes(c.visual_style)) {
      document.body.classList.add('dp-style-' + c.visual_style);
    }
    if (c.cursor_fx !== false) document.body.classList.add('dp-cursor-on');
  } catch(e) {}
 