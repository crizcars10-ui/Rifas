/* RIFAS — micro-sonido compartido del panel privado.
   La vista pública ya dispone de su motor de audio; este módulo evita duplicarlo. */
(() => {
  'use strict';
  if (typeof window.playUiSound === 'function') return;
  let context = null;
  let lastPlayed = 0;
  const enabled = () => {
    const control = document.querySelector('#sfx');
    if (control) return control.checked;
    try { return localStorage.getItem('rifas_sound_fx') === 'on'; } catch (_) { return false; }
  };
  const play = (kind) => {
    if (!enabled() || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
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
      const success = kind === 'success';
      oscillator.type = success ? 'sine' : 'triangle';
      oscillator.frequency.setValueAtTime(success ? 660 : 420, now);
      oscillator.frequency.exponentialRampToValueAtTime(success ? 990 : 360, now + (success ? .12 : .055));
      gain.gain.setValueAtTime(success ? .035 : .018, now);
      gain.gain.exponentialRampToValueAtTime(.0001, now + (success ? .16 : .075));
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + (success ? .17 : .08));
    } catch (_) { /* Audio opcional: nunca bloquea las acciones de negocio. */ }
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