/* RIFAS — audio de interfaz del panel privado.
   Perfiles compartidos con la vista pública; Web Audio sin archivos externos. */
(() => {
  'use strict';
  let context = null;
  let lastPlayed = 0;
  const readSettings = () => {
    try { return JSON.parse(localStorage.getItem('app_settings_cache') || '{}'); }
    catch (_) { return {}; }
  };
  const enabled = () => {
    const settings = readSettings();
    const control = document.querySelector('#sfx');
    if (control) return control.checked && settings.sound_profile !== 'off';
    return settings.sound_fx !== false && settings.sound_profile !== 'off';
  };
  const play = (kind) => {
    if (!enabled()) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const nowMs = performance.now();
    if (nowMs - lastPlayed < 75) return;
    lastPlayed = nowMs;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!context) context = new AudioContextClass();
      if (context.state === 'suspended') context.resume().catch(() => {});
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const settings = readSettings();
      const profile = settings.sound_profile || 'soft';
      const success = kind === 'success';
      oscillator.type = profile === 'tactile' ? 'triangle' : 'sine';
      const start = success ? (profile === 'crystal' ? 880 : 660) : (profile === 'crystal' ? 560 : 390);
      const end = success ? (profile === 'crystal' ? 1320 : 990) : (profile === 'tactile' ? 300 : 310);
      const duration = success ? .16 : .06;
      oscillator.frequency.setValueAtTime(start, now);
      oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
      gain.gain.setValueAtTime(success ? (profile === 'tactile' ? .03 : .035) : .018, now);
      gain.gain.exponentialRampToValueAtTime(.0001, now + duration + .025);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + duration + .03);
    } catch (_) { /* Audio opcional: nunca bloquea las acciones. */ }
  };
  document.addEventListener('pointerdown', (event) => {
    const button = event.target.closest('button,[role="button"]');
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
    if (button.matches('[type="checkbox"],[type="radio"]')) return;
    play(button.classList.contains('ok') || button.classList.contains('ac') ? 'success' : 'tap');
  }, {capture:true,passive:true});
  document.addEventListener('change', (event) => {
    if (event.target.matches('#sfx')) {
      try { localStorage.setItem('rifas_sound_fx', event.target.checked ? 'on' : 'off'); } catch (_) {}
      if (event.target.checked) play('success');
    }
  });
})();