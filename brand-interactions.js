/* RIFAS — sonidos ASMR digitales y respuesta háptica ligera, compartidos por ambas interfaces. */
(() => {
  'use strict';
  let context = null, lastPlayed = 0, lastBuzz = 0;
  const readSettings = () => {
    try { return JSON.parse(localStorage.getItem('app_settings_cache') || '{}'); }
    catch (_) { return {}; }
  };
  const soundEnabled = () => {
    const s = readSettings(), control = document.querySelector('#sfx');
    return control ? control.checked && s.sound_profile !== 'off' : s.sound_fx !== false && s.sound_profile !== 'off';
  };
  const vibrationEnabled = () => {
    const s = readSettings(), control = document.querySelector('#vibfx');
    return control ? control.checked : s.vibration_fx !== false;
  };
  const buzz = kind => {
    if (!vibrationEnabled() || !navigator.vibrate) return;
    const now = performance.now(); if (now - lastBuzz < 65) return; lastBuzz = now;
    const strength = readSettings().haptic_strength || 'soft';
    const factor = strength === 'strong' ? 1.35 : strength === 'medium' ? 1 : .7;
    const patterns = {tap:8,pick:12,success:[18,28,18],error:[24,35,24]};
    const pattern = patterns[kind] || 8;
    try { navigator.vibrate(Array.isArray(pattern) ? pattern.map(v=>Math.round(v*factor)) : Math.round(pattern*factor)); } catch (_) {}
  };
  const play = kind => {
    if (!soundEnabled()) return;
    const nowMs = performance.now(); if (nowMs - lastPlayed < 65) return; lastPlayed = nowMs;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!context) context = new AC();
      if (context.state === 'suspended') context.resume().catch(() => {});
      const profile = readSettings().sound_profile || 'soft';
      const notes = kind === 'success' ? (profile === 'crystal' ? [784,1174,1568] : [523,784,1046])
        : kind === 'error' ? [260,190] : kind === 'pick' ? [660,880] : [profile === 'tactile' ? 420 : 540];
      const duration = kind === 'success' ? .12 : .065;
      notes.forEach((hz,i) => {
        const at=context.currentTime+i*duration*.72, osc=context.createOscillator(), gain=context.createGain();
        osc.type=profile==='tactile'?'triangle':'sine'; osc.frequency.setValueAtTime(hz,at);
        osc.frequency.exponentialRampToValueAtTime(hz*(kind==='error'?.82:1.035),at+duration);
        const volumeScale=Math.max(0,Math.min(1.9,Number(readSettings().sound_volume??.18)/.18));
        gain.gain.setValueAtTime((profile==='tactile'?.018:profile==='crystal'?.025:.016)*volumeScale,at);
        gain.gain.exponentialRampToValueAtTime(.0001,at+duration+.025);
        osc.connect(gain);gain.connect(context.destination);osc.start(at);osc.stop(at+duration+.03);
      });
    } catch (_) {}
  };
  document.addEventListener('pointerdown', event => {
    const button=event.target.closest('button,[role="button"],a.action');
    if(!button||button.disabled||button.getAttribute('aria-disabled')==='true')return;
    const kind=button.matches('.ok,.ac,[data-feedback="success"]')?'success':button.matches('[data-feedback="pick"]')?'pick':'tap';
    buzz(kind); play(kind);
  },{capture:true,passive:true});
  document.addEventListener('change',event=>{
    if(event.target.matches('#sfx')) { try{localStorage.setItem('rifas_sound_fx',event.target.checked?'on':'off')}catch(_){} if(event.target.checked)play('success'); }
    if(event.target.matches('#vibfx') && event.target.checked) buzz('success');
  });
  window.RifasFeedback = {play,buzz};
})();