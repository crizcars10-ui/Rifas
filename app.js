
const {SB_URL, SB_KEY, BRAND, ADMIN_PATH, ADMIN_FALLBACK} = window.CFG || {};
if (typeof supabase == 'undefined' || !SB_URL || !SB_KEY || /PEGA/i.test(SB_URL) || /PEGA/i.test(SB_KEY)) {
  document.querySelector('main').innerHTML = '<div class="card"><h2>Falta configurar</h2><p class="mu">Verifica config.js y tu conexión.</p></div>';
  throw new Error('CFG configuration missing or invalid');
}
const sb = supabase.createClient(SB_URL, SB_KEY);
const $ = s => document.querySelector(s);

function secureRandom() {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] / 0x100000000;
}
const bs = n => 'Bs ' + Number(n || 0).toLocaleString('es-VE', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const nf = n => Number(n).toLocaleString('es-VE');
const haptic = (ms = 12) => {
  try {
    if (SETTINGS?.vibration_fx === false || !('vibrate' in navigator)) return;
    const strength = SETTINGS?.haptic_strength || 'soft';
    const factor = strength === 'strong' ? 1.35 : strength === 'medium' ? 1 : .7;
    const pattern = Array.isArray(ms) ? ms.map(v => Math.round(v * factor)) : Math.min(45, Math.max(5, Math.round((Number(ms) || 12) * factor)));
    navigator.vibrate(pattern);
  } catch (_) {}
};
 // ============================================================
// SISTEMA CENTRAL DE IMÁGENES — CRISTIANRIFAS
// Normalización y resolución de rutas de Supabase Storage
// ============================================================

function mediaUrl(u, bucket = 'rifas') {
  if (u === null || u === undefined) return '';

  const s = String(u).trim();

  if (!s) return '';

  // URLs externas y recursos locales válidos
  if (/^(https?:\/\/|data:image\/|blob:)/i.test(s)) {
    return s;
  }

  // Normalizar rutas
  const normalized = s
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');

  // Detectar rutas públicas relativas de Supabase
  const storageMatch = normalized.match(
    /^storage\/v1\/object\/public\/([^/]+)\/(.+)$/i
  );

  if (storageMatch) {
    const actualBucket = storageMatch[1];
    const objectPath = storageMatch[2].split(/[?#]/)[0];

    try {
      const result = sb.storage
        .from(actualBucket)
        .getPublicUrl(objectPath);

      return result?.data?.publicUrl || s;
    } catch (error) {
      console.warn('[CRISTIANRIFAS] Error de Storage:', error);
      return s;
    }
  }

  // Eliminar el nombre del bucket si ya viene incluido
  const prefix = bucket + '/';

  const clean = normalized.startsWith(prefix)
    ? normalized.slice(prefix.length)
    : normalized;

  try {
    const result = sb.storage
      .from(bucket)
      .getPublicUrl(clean);

    return result?.data?.publicUrl || s;
  } catch (error) {
    console.warn('[CRISTIANRIFAS] No se pudo resolver la imagen:', error);
    return s;
  }
}
 
// ==========================================================================
// DOPAMINE ENGINE: AUDIO UI, SCROLL VELOCITY, CURSOR, MAGNETIC & PARTICLES
// ==========================================================================
let DP_AUDIO_CTX = null;
let DP_LAST_SOUND_AT = 0;
function isSoundEnabled() {
  if (SETTINGS && SETTINGS.sound_fx === false) return false;
  if (SETTINGS?.sound_profile === 'off') return false;
  try { return localStorage.getItem('rifas_sound_fx') !== 'off'; } catch (_) { return true; }
}
function playUiSound(kind = 'tap') {
  if (!isSoundEnabled()) return;
  const stamp = performance.now();
  if (stamp - DP_LAST_SOUND_AT < 55) return;
  DP_LAST_SOUND_AT = stamp;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!DP_AUDIO_CTX) DP_AUDIO_CTX = new AudioCtx();
    if (DP_AUDIO_CTX.state === 'suspended') DP_AUDIO_CTX.resume().catch(() => {});
    const profile = SETTINGS?.sound_profile || 'soft';
    const now = DP_AUDIO_CTX.currentTime;
    const notes = kind === 'success'
      ? (profile === 'crystal' ? [784, 1174, 1568] : [523, 784, 1046])
      : kind === 'pick' ? [profile === 'tactile' ? 520 : 660, profile === 'crystal' ? 1180 : 880]
      : kind === 'error' ? [260, 190] : [profile === 'tactile' ? 420 : 540];
    const durations = kind === 'success' ? [.10,.12,.18] : kind === 'pick' ? [.055,.075] : kind === 'error' ? [.07,.09] : [.055];
    let cursor = 0;
    notes.forEach((frequency,index) => {
      const osc = DP_AUDIO_CTX.createOscillator();
      const gain = DP_AUDIO_CTX.createGain();
      const start = now + cursor;
      const duration = durations[index] || .07;
      osc.type = profile === 'tactile' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(frequency, start);
      osc.frequency.exponentialRampToValueAtTime(frequency * (kind === 'error' ? .82 : 1.035), start + duration);
      const baseVolume = profile === 'tactile' ? .018 : profile === 'crystal' ? .025 : .016;
      const volume = baseVolume * Math.max(0, Math.min(1.9, Number(SETTINGS?.sound_volume ?? .18) / .18));
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration + .025);
      osc.connect(gain); gain.connect(DP_AUDIO_CTX.destination);
      osc.start(start); osc.stop(start + duration + .03);
      cursor += duration * .72;
    });
  } catch (_) {}
}
function burstConfetti(x = window.innerWidth * 0.5, y = window.innerHeight * 0.5, count = 22) {
  if (SETTINGS?.animated_bg === false) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  playUiSound('success');
  const palette = ['#ffb703', '#00f5d4', '#ff007f', '#34d399', '#60a5fa', '#ffffff'];
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('i');
    dot.className = 'dp-burst';
    const angle = (Math.PI * 2 * i) / count + (secureRandom() - 0.5) * 0.5;
    const dist = 55 + secureRandom() * 95;
    dot.style.left = x + 'px';
    dot.style.top = y + 'px';
    dot.style.color = palette[i % palette.length];
    dot.style.background = palette[i % palette.length];
    dot.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
    dot.style.setProperty('--dy', Math.sin(angle) * dist - 20 + 'px');
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 800);
  }
}

/* =====================================================
   CRISTIANRIFAS — DIAGNÓSTICO DE IMÁGENES
   Temporal: no modifica imágenes ni temas.
===================================================== */

(function diagnoseRaffleImages() {
  function inspectImages() {
    const images = document.querySelectorAll('img');

    console.group('CRISTIANRIFAS — DIAGNÓSTICO DE IMÁGENES');

    console.log('Total de imágenes:', images.length);

    images.forEach((img, index) => {
      const css = getComputedStyle(img);

      console.log('Imagen #' + (index + 1), {
        src: img.currentSrc || img.src,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        display: css.display,
        visibility: css.visibility,
        opacity: css.opacity,
        width: img.clientWidth,
        height: img.clientHeight,
        hidden: img.hidden
      });
    });

    console.groupEnd();
  }

  window.addEventListener('load', inspectImages);

  setTimeout(inspectImages, 3000);
})();
 
function applyDopamineStyles() {
  const styleMode=SETTINGS?.visual_style||'glass',motionMode=SETTINGS?.motion_preset||'subtle';
  const fonts={manrope:{body:"'Manrope',sans-serif",display:"'Manrope',sans-serif"},inter:{body:"'Inter',sans-serif",display:"'Inter',sans-serif"},jakarta:{body:"'Plus Jakarta Sans',sans-serif",display:"'Plus Jakarta Sans',sans-serif"},syne:{body:"'Manrope',sans-serif",display:"'Syne',sans-serif"},space:{body:"'Inter',sans-serif",display:"'Space Grotesk',sans-serif"},playfair:{body:"'Manrope',sans-serif",display:"'Playfair Display',serif"},outfit:{body:"'Outfit',sans-serif",display:"'Outfit',sans-serif"},'dm-sans':{body:"'DM Sans',sans-serif",display:"'DM Sans',sans-serif"},bebas:{body:"'Manrope',sans-serif",display:"'Bebas Neue',sans-serif"},cinzel:{body:"'Manrope',sans-serif",display:"'Cinzel',serif"},orbitron:{body:"'Inter',sans-serif",display:"'Orbitron',sans-serif"},anton:{body:"'Manrope',sans-serif",display:"'Anton',sans-serif"},bungee:{body:"'Manrope',sans-serif",display:"'Bungee',sans-serif"}};
  const font=fonts[SETTINGS?.font_preset]||fonts.manrope;
  const displayFont=fonts[SETTINGS?.font_display]||font;
  document.body.className=document.body.className.replace(/\bdp-style-[a-z0-9-]+\b/g,'').replace(/\bdp-motion-[a-z0-9-]+\b/g,'').replace(/\btheme-(motion|buttons|cards|background|tables|charts)-[a-z0-9-]+\b/g,'').trim();
  if(styleMode&&styleMode!=='glass')document.body.classList.add('dp-style-'+styleMode);
  document.body.classList.add('dp-motion-'+motionMode);
  document.body.classList.add('theme-motion-'+(SETTINGS?.transition_speed||'normal'));
  document.body.classList.add('theme-buttons-'+(SETTINGS?.button_style||'theme'));
  document.body.classList.add('theme-cards-'+(SETTINGS?.card_style||'theme'));
  document.body.classList.add('theme-background-'+(SETTINGS?.background_style||'ambient'));
  document.body.classList.add('theme-tables-'+(SETTINGS?.table_style||'clean'));
  document.body.classList.add('theme-charts-'+(SETTINGS?.chart_style||'minimal'));
  ['--font-body','--font-display','--font-oversized','--font-mono'].forEach((key) => {
    const value = key === '--font-body' ? font.body :
      key === '--font-display' || key === '--font-oversized' ? displayFont.display :
      "'JetBrains Mono',ui-monospace,monospace";
    document.documentElement.style.setProperty(key,value);
    document.body.style.setProperty(key,value);
  });
  document.body.classList.toggle('dp-cursor-on',SETTINGS?.cursor_fx!==false);
}

(function initDopamineInteractions() {
  let cursorEl = document.getElementById('dp-cursor');
  if (!cursorEl) {
    cursorEl = document.createElement('div');
    cursorEl.id = 'dp-cursor';
    cursorEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cursorEl);
  }

  let lastScrollY = window.scrollY;
  window.addEventListener('scroll', () => {
    const dy = Math.max(-40, Math.min(40, window.scrollY - lastScrollY));
    lastScrollY = window.scrollY;
    document.documentElement.style.setProperty('--scroll-vel', dy + 'px');
  }, { passive: true });

  if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener('mousemove', e => {
      cursorEl.style.left = e.clientX + 'px';
      cursorEl.style.top = e.clientY + 'px';
      const hoverTarget = e.target.closest('button, a, .tcell, .car-slide, .pk button');
      document.body.classList.toggle('dp-cursor-hover', !!hoverTarget);

      if (SETTINGS?.animated_bg === false || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const mag = e.target.closest('.cta, .qty-btn');
      if (mag) {
        const r = mag.getBoundingClientRect();
        const mx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 10;
        const my = ((e.clientY - (r.top + r.height / 2)) / r.height) * 8;
        mag.style.transform = `translate3d(${mx.toFixed(1)}px, ${my.toFixed(1)}px, 0)`;
      }
    }, { passive: true });

    document.addEventListener('mouseout', e => {
      const mag = e.target.closest('.cta, .qty-btn');
      if (mag) mag.style.transform = '';
    });
  }

  document.addEventListener('click', e => {
    if (e.target.closest('button, .tcell, .pk button')) {
      playUiSound('tap');
    }
  });
})();
 
// --- MICROINTERACCIONES (RIPPLE & CONFETTI) ---
function createRipple(e) {
  const btn = e.currentTarget || e.target.closest('button');
  if(!btn) return;
  const circle = document.createElement('span');
  const diameter = Math.max(btn.clientWidth, btn.clientHeight);
  const radius = diameter / 2;
  const rect = btn.getBoundingClientRect();
  circle.style.width = circle.style.height = `${diameter}px`;
  circle.style.left = `${e.clientX - rect.left - radius}px`;
  circle.style.top = `${e.clientY - rect.top - radius}px`;
  circle.classList.add('ripple');
  const ripple = btn.getElementsByClassName('ripple')[0];
  if (ripple) ripple.remove();
  btn.appendChild(circle);
  haptic(8);
}
// --- 3D TILT EFFECT (Solo Desktop) ---
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  document.addEventListener('mousemove', e => {
    if (document.body.dataset.themeId === 'apple') return;
    document.querySelectorAll('.card').forEach(card => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x > 0 && x < rect.width && y > 0 && y < rect.height) {
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
        const rotateX = ((y - rect.height / 2) / rect.height) * -6;
        const rotateY = ((x - rect.width / 2) / rect.width) * 6;
        card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.01, 1.01, 1.01)`;
      } else {
        card.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale3d(1, 1, 1)';
      }
    });
  });
}

function syncOnlineState() {
  const offline = navigator.onLine === false;
  document.body.classList.toggle('offline', offline);
  if (offline && !R) restoreOfflineSnapshot();
}
window.addEventListener('online', () => { syncOnlineState(); load().catch(() => {}); });
window.addEventListener('offline', syncOnlineState);
 document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    syncOnlineState();
    load().catch(() => {});
  }
});
syncOnlineState();

function ticketDigits(total) {
  const maxVal = Math.max(1, (Number(total) || 1000) - 1);
  return Math.max(2, String(maxVal).length);
}
function fmtNum(n, total) { return String(n).padStart(ticketDigits(total), '0'); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
 const SOCIAL_ICONS = {
  whatsapp:  { cls: 'bi-whatsapp',  fb: '💬' },
  instagram: { cls: 'bi-instagram', fb: '📸' },
  tiktok:    { cls: 'bi-tiktok',    fb: '🎵' },
  facebook:  { cls: 'bi-facebook',  fb: '📘' },
  telegram:  { cls: 'bi-telegram',  fb: '✈️' },
  email:     { cls: 'bi-envelope-fill', fb: '✉️' }
};
function socialIcon(key, size = '1.15em') {
  const it = SOCIAL_ICONS[key] || { cls: 'bi-link-45deg', fb: '🔗' };
  return `<i class="bi ${it.cls}" aria-hidden="true" style="font-size:${size};line-height:1;display:inline-flex;align-items:center"></i><span class="ico-fb" style="display:none">${it.fb}</span>`;
}
window.addEventListener('load', () => {
  const test = document.createElement('i');
  test.className = 'bi bi-whatsapp';
  test.style.cssText = 'position:absolute;visibility:hidden';
  document.body.appendChild(test);
    const loaded = Number.parseFloat(getComputedStyle(test).fontSize) > 0;
  test.remove();
  if (!loaded) document.querySelectorAll('.ico-fb').forEach(el => { el.style.display = 'inline'; if (el.previousElementSibling) el.previousElementSibling.style.display = 'none'; });
}, { once: true });

function getCurrencyRate(raffle, currency) {
  const code = (currency || 'VES').toUpperCase();
  const rates = (raffle?.currency_rates && typeof raffle.currency_rates === 'object') ? raffle.currency_rates : {};
  if (rates[code] && Number(rates[code]) > 0) return Number(rates[code]);
  if (code === 'VES' || code === 'BS') return Number(raffle?.rate || 1);
  return 1;
}
function formatMoneyForMethod(ticketQty, raffle, methodObj) {
  const code = (methodObj?.currency || 'VES').toUpperCase();
  const baseUsd = Number(ticketQty || 0) * Number(raffle?.price_usd || 0);
  if (code === 'VES' || code === 'BS') {
    const val = round2(baseUsd * Number(raffle?.rate || 1));
    return {code: 'VES', amount: val, text: bs(val), rawAmount: val.toFixed(2)};
  }
  const rate = getCurrencyRate(raffle, code);
  const val = round2(baseUsd * rate);
  const symbolMap = {USD: '$', USDT: 'USDT ', COP: 'COP ', PEN: 'S/ ', MXN: 'MXN ', EUR: '€'};
  const sym = symbolMap[code] || (code + ' ');
  return { code, amount: val, text: `${sym}${val.toLocaleString('es-VE', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`, rawAmount: val.toFixed(2) };
}
const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
async function copyText(value) {
  const text = String(value ?? '');
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (_) {}
  try { const area = document.createElement('textarea'); area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0'; document.body.appendChild(area); area.select(); const ok = document.execCommand('copy'); area.remove(); return !!ok; } catch (_) { return false; }
}

let SMODE = 'num', CAR_TIMER = null, CD_TIMER = null, FX_TIMER = null, CHAR_TIMER = null, SETTINGS = null;
 
const ST = {}, TOP = {}, TAKEN_CACHE = {};
let ALL_RAFFLES = [], ACTIVES = [], IDX = 0, R = null, PAST = [], OFF = 0, MORE = false;
let CUR_ID = null, AUTO = true, PENDING = false, LAST_ACT = 0, SEARCH_RID = null, RT = null;
let UI_THEME = 'dark';
try { UI_THEME = localStorage.getItem('rifas_theme_mode') === 'light' ? 'light' : 'dark'; } catch (_) {}

let DRAFT = {ty: 'V'};
try { const saved = JSON.parse(localStorage.getItem('rifas_buyer_profile') || '{}'); if (saved && typeof saved === 'object') Object.assign(DRAFT, saved); } catch (_) {}

function saveBuyerProfile() {
  try { localStorage.setItem('rifas_buyer_profile', JSON.stringify({ ty: DRAFT.ty || 'V', ce: DRAFT.ce || '', nm: DRAFT.nm || '', ph: DRAFT.ph || '', em: DRAFT.em || '' })); } catch (_) {}
}

// ==========================================================================
// FX Y TEMAS DINÁMICOS (CON CONTROL DE ANIMACIÓN, FONDO CUSTOM Y PARTÍCULAS)
// ==========================================================================
function applyThemeAndFx() {
  if (window.applyRifasThemeBundle && SETTINGS) SETTINGS = window.applyRifasThemeBundle(SETTINGS);
  if (window.applyRifasThemeDOM && SETTINGS) window.applyRifasThemeDOM(SETTINGS);
  const theme = SETTINGS?.theme || 'default';
  const animBg = SETTINGS?.animated_bg !== false;
  const isLightTheme = theme === 'blanco' || theme === 'arena' || theme === 'apple';

  document.body.className = document.body.className
    .replace(/\btheme-[a-z0-9-]+\b/g, '')
    .replace(/\bdp-style-[a-z0-9-]+\b/g, '')
    .replace(/\bdp-motion-[a-z0-9-]+\b/g, '')
    .trim();
  if (theme && theme !== 'default') document.body.classList.add('theme-' + theme);
  document.body.classList.add('theme-motion-' + (SETTINGS.motion_preset || 'subtle'));
  document.body.classList.add('theme-buttons-' + (SETTINGS.button_style || 'theme'));
  document.body.classList.add('theme-cards-' + (SETTINGS.card_style || 'theme'));
  document.body.classList.add('theme-background-' + (SETTINGS.background_style || 'ambient'));
  document.body.classList.add('theme-tables-' + (SETTINGS.table_style || 'clean'));
  document.body.classList.add('theme-charts-' + (SETTINGS.chart_style || 'minimal'));

  document.body.classList.toggle('user-light', UI_THEME === 'light' && !isLightTheme);
  document.body.classList.toggle('no-anim', !animBg);

  if (SETTINGS?.custom_bg_url) {
    document.body.style.setProperty('--custom-bg', `url("${SETTINGS.custom_bg_url}")`);
    document.body.classList.add('has-custom-theme-background');
  } else {
    document.body.style.removeProperty('--custom-bg');
    document.body.classList.remove('has-custom-theme-background');
  }

  if (SETTINGS?.primary_color) document.documentElement.style.setProperty('--ac', SETTINGS.primary_color); document.body.style.setProperty('--ac', SETTINGS.primary_color);
  if (SETTINGS?.secondary_color) document.documentElement.style.setProperty('--ac2', SETTINGS.secondary_color); document.body.style.setProperty('--ac2', SETTINGS.secondary_color);
  if (SETTINGS?.theme_radius) document.documentElement.style.setProperty('--theme-radius', SETTINGS.theme_radius); document.body.style.setProperty('--theme-radius', SETTINGS.theme_radius); document.body.style.setProperty('--radius', SETTINGS.theme_radius); document.body.style.setProperty('--card-radius', SETTINGS.theme_radius);
  if (SETTINGS?.theme_border) document.documentElement.style.setProperty('--theme-border', SETTINGS.theme_border); document.body.style.setProperty('--theme-border', SETTINGS.theme_border);
  if (SETTINGS?.theme_shadow) document.documentElement.style.setProperty('--theme-shadow', SETTINGS.theme_shadow); document.body.style.setProperty('--theme-shadow', SETTINGS.theme_shadow);
  applyDopamineStyles();

  clearInterval(FX_TIMER);
  clearInterval(CHAR_TIMER);
  const layer = $('#fx-layer');
  layer.innerHTML = '';

  if (!animBg || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  // Spawner de personajes especiales (sin fugas de intervalos)
  const spawnCharacter = () => {
    if (document.hidden) return;
    const el = document.createElement('div');
    if (theme === 'navidad') {
      el.className = 'santa-walker'; el.textContent = '🎅'; layer.appendChild(el); setTimeout(() => el.remove(), 25000);
    } else if (theme === 'halloween') {
      el.className = 'ghost-floater'; el.textContent = secureRandom() > .5 ? '👻' : '🦇'; el.style.top = (secureRandom() * 50 + 10) + 'vh'; layer.appendChild(el); setTimeout(() => el.remove(), 18000);
    } else if (theme === 'cumpleanos' || theme === 'san-valentin') {
      el.className = 'balloon-floater'; el.textContent = theme === 'cumpleanos' ? '🎈' : '💘'; el.style.left = (secureRandom() * 80 + 10) + 'vw'; layer.appendChild(el); setTimeout(() => el.remove(), 15000);
    }
  };
  if (['navidad', 'halloween', 'cumpleanos', 'san-valentin'].includes(theme)) {
    spawnCharacter();
    CHAR_TIMER = setInterval(spawnCharacter, 6500);
  }

  // Partículas atmosféricas por tema
  const particleMap = {
    'navidad': ['❄️', '❅', '✨'],
    'halloween': ['🍂', '🕸️', '✨'],
    'cumpleanos': ['✨', '🎉', '🎊'],
    'san-valentin': ['❤️', '✨', '💖'],
    'oro': ['✦', '✨', '👑'],
    'esmeralda': ['🍀', '✨', '💎'],
    'neon': ['⚡', '💠', '✨'],
    'atardecer': ['✨', '☀️', '🌴'],
    'patrio': ['⭐', '✨']
  };
  const glyphs = particleMap[theme] || null;

  if (glyphs) {
    const isMobile = window.innerWidth < 540;
    const spawnParticle = () => {
      if (document.hidden) return;
      const el = document.createElement('span');
      el.className = 'particle'; el.textContent = glyphs[Math.floor(secureRandom() * glyphs.length)];
      el.style.left = (secureRandom() * 96) + 'vw'; el.style.fontSize = (11 + secureRandom() * 11) + 'px';
      el.style.setProperty('--drift', ((secureRandom() - 0.5) * 90) + 'px');
      el.style.setProperty('--rot', ((secureRandom() - 0.5) * 360) + 'deg');
      const dur = 6500 + secureRandom() * 5500; el.style.animationDuration = dur + 'ms';
      layer.appendChild(el); setTimeout(() => el.remove(), dur + 200);
    };
    const density = SETTINGS?.particle_density || 'medium';
    const densityFactor = density === 'high' ? 1.7 : density === 'low' ? .55 : 1;
    const initialBurst = Math.max(1, Math.round((isMobile ? 4 : 8) * densityFactor));
    for (let i = 0; i < initialBurst; i++) setTimeout(spawnParticle, i * 250);
    FX_TIMER = setInterval(spawnParticle, Math.max(500, Math.round((isMobile ? 1200 : 850) / densityFactor)));
  }
}

async function loadSettings() {
  let cached = {};
  try {
    const value = JSON.parse(localStorage.getItem('app_settings_cache') || '{}');
    if (value && typeof value === 'object' && !Array.isArray(value)) cached = value;
  } catch (_) {}
  let remote = null;
  try {
    const query = sb.from('app_settings').select('*').eq('id', 1).maybeSingle();
    const timeout = new Promise(resolve => setTimeout(() => resolve({ data: null, timedOut: true }), 3500));
    const result = await Promise.race([query, timeout]);
    remote = result?.data || null;
  } catch (_) {}
  SETTINGS = {
    brand_name: BRAND || 'Rifas',
    theme: 'default',
    animated_bg: true,
    payment_methods: [],
    ...cached,
    ...(remote || {})
  };
  const activeThemeProfile = SETTINGS.theme_library && SETTINGS.theme_library[SETTINGS.theme];
  if (activeThemeProfile && typeof activeThemeProfile === 'object') SETTINGS = {...SETTINGS, ...activeThemeProfile, theme: SETTINGS.theme};
  // No reemplazar una configuración local válida por valores predeterminados
  // cuando el dispositivo está sin conexión o Supabase aún no responde.
  try { localStorage.setItem('app_settings_cache', JSON.stringify(SETTINGS)); } catch (_) {}
  applyThemeAndFx();
  const wa = $('#wafloat');
  if (wa) {
    if (SETTINGS.whatsapp) {
      wa.href = `https://wa.me/${SETTINGS.whatsapp.replace(/\D/g, '')}`;
      wa.innerHTML = socialIcon('whatsapp', '1.65rem');
      wa.classList.remove('hid');
    } else {
      wa.classList.add('hid');
    }
  }
  document.title = SETTINGS.brand_name || BRAND || 'Rifas';
}
 

function limits(rf) {
  const total = Math.max(0, Number(rf?.total) || 0);
  const sold = Math.max(0, Number(rf?.sold) || 0);
  const reserved = Math.max(0, Number(rf?.reserved_count) || 0);
  const avail = Math.max(0, total - sold - reserved);
  const min = Math.max(1, Math.floor(Number(rf?.min_qty)) || 1);
  const cfg = Math.max(1, Math.floor(Number(rf?.max_qty)) || 100);
  const max = Math.min(cfg, total);
  const valid = total > 0 && min <= max;
  const canBuy = valid && avail >= min;
  const maxNow = canBuy ? Math.min(max, avail) : 0;
  const lo = canBuy ? min : 0;
  return {min, max, maxNow, lo, avail, reserved, valid, canBuy, total, digits: ticketDigits(total)};
}

function presetsFor(rf) {
  const L = limits(rf); if (L.maxNow < 1) return [];
  const ok = n => Number.isInteger(n) && n > L.lo && n <= L.maxNow;
  let extra = (Array.isArray(rf.qty_presets) ? rf.qty_presets.map(Number) : []).filter(ok);
  if (!extra.length) extra = [2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].filter(ok);
  return [...new Set([L.lo, ...extra])].sort((a, b) => a - b).slice(0, 6);
}

function S(rf = R) { return ST[rf.id] || (ST[rf.id] = {qty: limits(rf).lo || 1, picked: [], gridFilter: ''}); }
function fixState(rf) {
  const L = limits(rf), s = S(rf);
  s.qty = Math.min(Math.max(s.qty || 0, L.lo), L.maxNow) || L.lo;
  s.picked = s.picked.filter(n => n >= 0 && n < L.total).slice(0, L.maxNow);
}
function cnt() { return R ? (R.pick_mode == 'choose' ? S().picked.length : S().qty) : 0; }

function bindDigits(inp, digits, msg) {
  inp.removeAttribute('maxlength');
  inp.oninput = () => {
    const d = typeof digits == 'function' ? digits() : digits;
    const clean = inp.value.replace(/\D/g, '');
    if (clean.length > d) { inp.value = clean.slice(0, d); msg(`Esta rifa usa números de ${d} dígitos.`); }
    else { if (clean !== inp.value) inp.value = clean; msg(''); }
  };
}

const busy = () => !!$('#dlg')?.open || (document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && $('#app').contains(document.activeElement)) || Date.now() - LAST_ACT < 5000;
['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(e => addEventListener(e, () => { LAST_ACT = Date.now(); AUTO = false; }, {passive: true}));

const OFFLINE_SNAPSHOT_KEY = 'rifas_public_snapshot_v1';
function readOfflineSnapshot() {
  try { const v = JSON.parse(localStorage.getItem(OFFLINE_SNAPSHOT_KEY) || 'null'); return v && Array.isArray(v.raffles) ? v : null; }
  catch (_) { return null; }
}
function saveOfflineSnapshot(raffles, history, top) {
  try { localStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify({saved_at:Date.now(),raffles:raffles||[],history:history||[],top:top||[]})); }
  catch (_) { /* No bloquear la aplicación si el almacenamiento está lleno. */ }
}
function restoreOfflineSnapshot() {
  const cached = readOfflineSnapshot();
  if (!cached) {
    const app = document.querySelector('#app');
    if (app) app.innerHTML = '<section class="card" style="padding:22px"><h2>Sin conexión</h2><p class="mu">Este dispositivo todavía no tiene una copia guardada de las rifas. Conéctate y vuelve a cargar.</p><button class="cta" data-action="reload">Reintentar</button></section>';
    return false;
  }
  ALL_RAFFLES=cached.raffles||[]; ACTIVES=ALL_RAFFLES.filter(x=>x.status==='activa'&&!x.paused); PAST=cached.history||[];
  IDX=Math.max(0,ACTIVES.findIndex(x=>x.id===CUR_ID)); R=ACTIVES[IDX]||null; CUR_ID=R?.id||null;
  ACTIVES.forEach(fixState); if(R&&Array.isArray(cached.top))TOP[R.id]=cached.top;
  render();
  const banner=document.querySelector('.net-banner'); if(banner)banner.textContent='📡 Sin conexión · Última información guardada: '+new Date(cached.saved_at||Date.now()).toLocaleString('es');
  return true;
}
let LOADING_R = false;
function receiveThemePreview(event) {
  if (window.parent === window || event.source !== window.parent || event.origin !== window.location.origin) return;
  const payload = event.data;
  if (!payload || payload.type !== 'rifas:theme-preview' || typeof payload.theme !== 'string' || !payload.profile || typeof payload.profile !== 'object') return;
  if (!SETTINGS) { window.__RIFAS_THEME_PREVIEW_PENDING = payload; return; }
  const theme_library = {...(SETTINGS.theme_library || {}), [payload.theme]: payload.profile};
  SETTINGS = window.applyRifasThemeBundle({...SETTINGS, theme: payload.theme, theme_library});
  applyThemeAndFx(SETTINGS);
}
function sendThemePreviewReady() {
  if (window.parent !== window) window.parent.postMessage({type:'rifas:theme-preview-ready'}, window.location.origin);
}
window.addEventListener('message', receiveThemePreview);

async function load(more) {
  if (!more && navigator.onLine === false) { restoreOfflineSnapshot(); return; }
  if (!more) {
    if (LOADING_R) { PENDING = true; return; }
    if (R && busy()) { PENDING = true; return; }
    LOADING_R = true;
    try {
      await loadSettings();
      if (SETTINGS && SETTINGS.maintenance_mode === true) {
        const result = renderMaintenance();
        sendThemePreviewReady();
        return result;
      }
            const [allRes, h0] = await Promise.all([
  sb.from('raffles').select('*').order('created_at', { ascending: false }),
  sb.rpc('raffle_history', { p_off: 0 })
]);
// Si hay un error de red (como al despertar el teléfono), detenemos la carga y NO borramos la pantalla
if (allRes.error) {
  console.warn('Fallo de red; intentando recuperar la última copia local.');
  restoreOfflineSnapshot();
  return;
}
const all = allRes.data;
      const act = (all || []).filter(x => x.status === 'activa' && !x.paused);
      await Promise.all(act.map(async rf => {
        const [{ data: soldVal }, reservedRes, tkRes] = await Promise.all([
          sb.rpc('raffle_sold', { r: rf.id }),
          sb.rpc('raffle_reserved', { r: rf.id }),
          (rf.pick_mode === 'choose' && rf.total <= 10000)
            ? sb.rpc('get_taken_tickets', { r: rf.id })
            : Promise.resolve({ data: null })
        ]);
        rf.sold = Number(soldVal) || 0;
        rf.reserved_count = reservedRes?.error
          ? (Number(rf.reserved_count) || 0)
          : (Number(reservedRes.data) || 0);
        if (tkRes && Array.isArray(tkRes.data)) {
          TAKEN_CACHE[rf.id] = new Set(tkRes.data.map(x => Number(x)));
        }
      }));

      const cur = act.find(x => x.id === CUR_ID) || act[0] || null;
      const top = cur ? ((await sb.rpc('top_buyers', { r: cur.id })).data || []) : [];

      if (R && busy()) { PENDING = true; return; }

      PENDING = false;
      ALL_RAFFLES = all || [];
      ACTIVES = act;
      IDX = Math.max(0, ACTIVES.findIndex(x => x.id === CUR_ID));
      R = ACTIVES[IDX] || null;
      CUR_ID = R?.id || null;
      ACTIVES.forEach(fixState);
      if (R) TOP[R.id] = top;
      PAST = h0.data || [];
      saveOfflineSnapshot(ALL_RAFFLES, PAST, R ? (TOP[R.id] || []) : []);
      OFF = 12;
      MORE = PAST.length == 12;

      const rendered = render();
      sendThemePreviewReady();
      return rendered;
    } finally {
      LOADING_R = false;
    }
  }

  if (LOADING_R) return;
  LOADING_R = true;
  try {
    const h = await sb.rpc('raffle_history', { p_off: OFF });
    PAST = PAST.concat(h.data || []);
    OFF += 12;
    MORE = (h.data || []).length == 12;
    render();
  } finally {
    LOADING_R = false;
  }
}
 

function fetchTop(rf) {
  sb.rpc('top_buyers', {r: rf.id}).then(({data}) => {
    TOP[rf.id] = data || [];
    if (R && R.id === rf.id && $('#topbox')) $('#topbox').innerHTML = topHtml(rf);
  });
}
function topHtml(rf) {
  const top = TOP[rf.id] || [];
  return top.length ? `<div class="card"><h2>🏆 Top participantes</h2>${top.map((t, i) => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><span style="flex:1;font-weight:600">${i == 0 ? '🥇' : i == 1 ? '🥈' : i == 2 ? '🥉' : '#' + (i + 1)} ${esc(t.name)}</span><b style="color:var(--ac)">${nf(t.qty)} boletos</b></div>`).join('')}</div>` : '';
}

function go(i) {
  if (!ACTIVES.length) return; haptic(10);
  IDX = (i + ACTIVES.length) % ACTIVES.length; R = ACTIVES[IDX]; fixState(R); CUR_ID = R.id;
  const tr = $('#ctrack'); if (tr) tr.style.transform = `translateX(-${IDX * 100}%)`;
  document.querySelectorAll('[data-dot]').forEach((d, k) => d.classList.toggle('on', k === IDX));
  if ($('#ccount')) $('#ccount').textContent = `${IDX + 1}/${ACTIVES.length}`;
  renderBody(); fetchTop(R);
}

function heroHtml() {
  const multi = ACTIVES.length > 1;
  return `<div class="car-wrap" id="car"><div class="car-track" id="ctrack" style="transform:translateX(-${IDX * 100}%)">
    ${ACTIVES.map((rf, i) => {
      const L = limits(rf), p = Math.min(100, (rf.sold || 0) / rf.total * 100).toFixed(1);
      const drawPending = rf.draw_at && rf.winner_num == null && new Date(rf.draw_at).getTime() <= Date.now();
      return `<div class="car-slide">
        ${rf.image_url && mediaUrl(rf.image_url)
  ? `
    <img
      class="essential-media"
      src="${esc(mediaUrl(rf.image_url))}"
      alt="${esc(rf.title)}"
      loading="eager"
      decoding="async"
      data-fallback="reveal"
    >
    <div class="car-noimg media-fallback"
         style="height:255px"
         hidden>🏆</div>
  `
  : `<div class="car-noimg">🏆</div>`
        }
        <div class="car-grad"></div>
        <div class="car-info">
          ${L.avail <= 0 ? `<span class="badge-sold">AGOTADA</span>` : drawPending ? `<span class="badge-sold">RESULTADO PENDIENTE</span>` : `<span class="badge-live">● SORTEO ACTIVO${multi ? ` ${i + 1}/${ACTIVES.length}` : ''}</span>`}
          <div class="car-title">${esc(rf.title)}</div>
          <div class="car-meta"><span><b>${bs(rf.price_usd * rf.rate)}</b> ($${rf.price_usd})</span>${rf.show_pct !== false ? `<span><b>${p}%</b> vendido</span>` : `<span>Disponible</span>`}</div>
        </div></div>`;
    }).join('')}</div>
    ${multi ? `<span class="car-count" id="ccount">${IDX + 1}/${ACTIVES.length}</span>
    <button class="car-arrow car-prev" id="cprev" aria-label="Anterior">‹</button>
    <button class="car-arrow car-next" id="cnext" aria-label="Siguiente">›</button>
    <div class="car-dots">${ACTIVES.map((_, i) => `<i data-dot="${i}" class="${i === IDX ? 'on' : ''}"></i>`).join('')}</div>` : ''}
  </div>`;
}

function render() {
  clearInterval(CD_TIMER);
  const app = $('#app');
  const brandName = SETTINGS?.brand_name || BRAND || 'Rifas';
  const logoSrc = SETTINGS?.logo_url
  ? mediaUrl(SETTINGS.logo_url)
  : '';

const logoHtml = logoSrc
  ? `
    <img
  class="essential-media"
  src="${esc(logoSrc)}"
  alt="Logo CRISTIANRIFAS"
  loading="eager"
  decoding="async"
>
    <span class="brand-dot media-fallback" hidden></span>
  `
  : `<span class="brand-dot"></span>`;
  const topBar = `<div class="top"><div class="brand" title="Mantén presionado 2s para acceder al panel">${logoHtml}<span>${esc(brandName)}</span></div><button id="push-optin" class="push-optin" type="button" hidden aria-label="Activar notificaciones" title="Activar notificaciones" >♧</button><button id="theme-toggle" class="btn-ghost" type="button" style="width:42px;height:42px;border-radius:14px;font-size:1.2rem;padding:0" aria-label="Tema">${UI_THEME === 'light' ? '☀️' : '🌙'}</button><button id="mis" class="btn-ghost" style="border-radius:14px;padding:0 16px;height:42px">🎟️ Mis boletos</button></div>`;
   applyDopamineStyles();
  const engagement = SETTINGS?.engagement_config || {};
  const tickerText = engagement.ticker_mode === 'custom'
    ? String(engagement.ticker_text || '').trim()
    : engagement.ticker_mode === 'payments'
      ? (Array.isArray(SETTINGS?.payment_methods) && SETTINGS.payment_methods.length
          ? '💳 Métodos disponibles: ' + SETTINGS.payment_methods.map(x => x.name).filter(Boolean).join(' · ')
          : '💳 Métodos de pago disponibles')
      : engagement.ticker_mode === 'raffle'
        ? '🎉 Rifa destacada: ' + String(R?.title || brandName)
        : '🎟️ ' + nf(R?.sold || 0) + ' boletos confirmados · Participación abierta';
  const marqueeText = `✨ ${esc(tickerText || brandName)} · `;
  const marqueeHtml = (engagement.ticker_enabled !== false && SETTINGS?.animated_bg !== false && SETTINGS?.marquee_fx !== false)
    ? `<div class="dopamine-marquee" aria-label="Novedades"><div class="dopamine-marquee-track"><span>${marqueeText}${marqueeText}</span><span>${marqueeText}${marqueeText}</span></div></div>`
    : '';

  if (!R) {
    app.innerHTML = `${topBar}<div class="card"><h2>Sin sorteos activos</h2><p class="mu">Vuelve pronto o consulta tus boletos y sorteos anteriores.</p></div><div id="searchbox"></div>${histHtml(PAST)}${footerHtml()}`;
    $('#bot').classList.add('hid'); renderSearch(); bindStatic(); preparePushButton(); return;
  }
    app.innerHTML = `${topBar}${marqueeHtml}<div id="herobox">${heroHtml()}</div><div id="rbody"></div><div id="searchbox"></div>${histHtml(PAST)}${footerHtml()}`;
  $('#bot').classList.remove('hid'); renderBody(); renderSearch(); bindStatic(); bindHero(); startCarousel(); preparePushButton();
}
// ==========================================================================
// SISTEMA DE MANTENIMIENTO Y MINI-JUEGO
// ==========================================================================
function renderMaintenance() {
  const s = SETTINGS || {};
    const socialsHtml = [
    s.instagram && `<a href="https://instagram.com/${esc(s.instagram)}" target="_blank" rel="noopener">Instagram</a>`,
    s.tiktok && `<a href="https://tiktok.com/@${esc(s.tiktok)}" target="_blank" rel="noopener">TikTok</a>`,
    s.facebook && `<a href="${esc(s.facebook.startsWith('http') ? s.facebook : 'https://facebook.com/' + s.facebook)}" target="_blank" rel="noopener">Facebook</a>`,
    s.telegram && `<a href="https://t.me/${esc(s.telegram)}" target="_blank" rel="noopener">Telegram</a>`,
    s.email && `<a href="mailto:${esc(s.email)}">Correo</a>`
  ].filter(Boolean).join('');
  document.body.innerHTML = `
    <div id="fx-layer" aria-hidden="true"></div>
    <div id="maint-screen">
    
      <div class="maint-content">
        <div class="maint-title">🚧 Estamos Mejorando</div>
        <div class="maint-text">Estamos trabajando para darte la mejor experiencia. ¡Mientras tanto, intenta romper el récord!</div>
        
        <div class="game-area" id="game-area">
          <div class="game-score" id="game-score">0</div>
          <div class="game-player" id="game-player">🦖</div>
          <div class="game-ground"></div>
          
          <div class="game-overlay" id="game-over">
            <h2 style="color:var(--err); margin-bottom:10px;">¡Game Over!</h2>
            <button class="cta" id="btn-retry" style="width:auto; padding:12px 30px;">Reintentar</button>
          </div>
        </div>
        <p class="mu" style="margin-top:10px; font-size:0.8rem;">Toca la pantalla para saltar</p>
      </div>

      <div class="footer" style="margin-bottom:20px;">
        <b style="font-size:1.2rem; font-weight:900; color:var(--tx);">${esc(s.brand_name || BRAND || 'Rifas')}</b>
        <div class="maint-socials">${socialsHtml}</div>
      </div>
    </div>
  `;

  // Reaplica el mismo paquete visual y sus efectos sobre la pantalla de mantenimiento.
  applyThemeAndFx();

  // Lógica del Juego
  const area = document.getElementById('game-area');
  const player = document.getElementById('game-player');
  const scoreEl = document.getElementById('game-score');
  const overlay = document.getElementById('game-over');
  const btnRetry = document.getElementById('btn-retry');

  const chars = ['🦖', '🚀', '🥷', '🐧', '🤖'];
  const obstaclesList = ['🌵', '🪨', '🛸', '🔥', '💣'];
  const bgColors = ['#0b1324', '#1a0a1e', '#071912', '#051024'];

  let isPlaying = false, isJumping = false, score = 0, speed = 5;
  let playerY = 0, velocity = 0, gravity = 0.8;
  let obstacleX = 100, obstacleEl = null;
  let gameLoopId;

  function initGame() {
    player.textContent = chars[Math.floor(secureRandom() * chars.length)];
    area.style.background = bgColors[Math.floor(secureRandom() * bgColors.length)];
    playerY = 0; velocity = 0; score = 0; speed = 5; obstacleX = 100;
    scoreEl.textContent = score;
    overlay.style.display = 'none';
    player.style.bottom = '25px';
    if (obstacleEl) obstacleEl.remove();
    isPlaying = true; isJumping = false;
    spawnObstacle();
    cancelAnimationFrame(gameLoopId);
    gameLoop();
  }

  function spawnObstacle() {
    if (obstacleEl) obstacleEl.remove();
    obstacleEl = document.createElement('div');
    obstacleEl.className = 'game-obstacle';
    obstacleEl.textContent = obstaclesList[Math.floor(secureRandom() * obstaclesList.length)];
    obstacleEl.style.left = '100%';
    area.appendChild(obstacleEl);
    obstacleX = area.offsetWidth;
  }

  function jump(e) {
    if (e) e.preventDefault();
    if (!isPlaying || isJumping) return;
    isJumping = true;
    velocity = 12; // Fuerza del salto
    if (navigator.vibrate) navigator.vibrate(10);
  }

  area.addEventListener('pointerdown', jump);

  function gameLoop() {
    if (!isPlaying) return;

    // Física del jugador
    if (isJumping) {
      playerY += velocity;
      velocity -= gravity;
      if (playerY <= 0) {
        playerY = 0;
        isJumping = false;
      }
      player.style.bottom = (25 + playerY) + 'px';
    }

    // Mover obstáculo
    obstacleX -= speed;
    if (obstacleEl) obstacleEl.style.left = obstacleX + 'px';

    // Si el obstáculo sale de pantalla, generar otro y subir puntos
    if (obstacleX < -50) {
      score += 10;
      scoreEl.textContent = score;
      speed += 0.2;
      spawnObstacle();
    }

    // Detección de colisiones
    if (obstacleEl) {
      const pRect = { bottom: 25 + playerY, left: 50, right: 50 + player.offsetWidth };
      const oRect = { bottom: 25, left: obstacleX, right: obstacleX + obstacleEl.offsetWidth };

      if (pRect.right > oRect.left && pRect.left < oRect.right && pRect.bottom < oRect.bottom + 30) {
        // Colisión
        isPlaying = false;
        overlay.style.display = 'flex';
        if (navigator.vibrate) navigator.vibrate([50, 30, 50]);
        return;
      }
    }

    gameLoopId = requestAnimationFrame(gameLoop);
  }

  btnRetry.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    initGame();
  });

  initGame();
}

function closePushConsent() {
  const prompt = document.getElementById('push-consent');
  if (prompt) prompt.remove();
}
function showPushConsent() {
  if (window.__rifasPushPromptShown || document.getElementById('push-consent')) return;
  window.__rifasPushPromptShown = true;
  const blocked = Notification.permission === 'denied';
  const layer = document.createElement('div');
  layer.id = 'push-consent';
  layer.className = 'push-consent-backdrop';
  layer.innerHTML = `
    <section class="push-consent-card" role="dialog" aria-modal="true" aria-labelledby="push-consent-title" aria-describedby="push-consent-copy">
      <div class="push-consent-icon" aria-hidden="true">🔔</div>
      <h2 id="push-consent-title">${blocked ? 'Activa las notificaciones' : 'No te pierdas las próximas novedades'}</h2>
      <p id="push-consent-copy">${blocked ? 'Las notificaciones están bloqueadas en tu navegador. Puedes habilitarlas desde los ajustes del sitio para recibir avisos de nuevas rifas y noticias.' : 'Recibe avisos de nuevas rifas, eventos y noticias importantes directamente en tu dispositivo. Tú decides si quieres activarlos.'}</p>
      <div class="push-consent-actions">
        <button class="push-consent-accept" id="push-consent-accept" type="button">${blocked ? 'Cómo habilitarlas' : 'Aceptar y activar'}</button>
        <button class="push-consent-later" id="push-consent-later" type="button">Ahora no</button>
      </div>
    </section>`;
  document.body.appendChild(layer);
  layer.addEventListener('click',event=>{if(event.target===layer)closePushConsent();});
  layer.querySelector('#push-consent-later').addEventListener('click',closePushConsent);
  layer.querySelector('#push-consent-accept').addEventListener('click',async()=>{
    if(blocked){
      alert('Abre los ajustes del navegador, entra en Configuración del sitio → Notificaciones y permite las notificaciones para esta página. Después vuelve a visitarnos.');
      closePushConsent();
      return;
    }
    const button=layer.querySelector('#push-consent-accept');
    button.disabled=true;button.textContent='Activando…';
    const ok=await enablePushNotifications();
    if(ok)closePushConsent();
    else {button.disabled=false;button.textContent='Intentar de nuevo';}
  });
  layer.querySelector('#push-consent-accept').focus({preventScroll:true});
}
async function enablePushNotifications() {
  const button = document.getElementById('push-optin');
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    alert('Este navegador no admite notificaciones push. Prueba con un navegador compatible.');
    return false;
  }
  if (!window.isSecureContext) {
    alert('Las notificaciones necesitan una conexión segura HTTPS.');
    return false;
  }
  try {
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') {
      if (button) button.title = 'Permite las notificaciones en los ajustes del navegador';
      return false;
    }
    const { data: config, error: configError } = await sb.functions.invoke('push-dispatch', { body: { action: 'config' } });
    if (configError || !config?.enabled || !config.publicKey) throw new Error(config?.error || 'El servicio de notificaciones todavía no está configurado.');
    await navigator.serviceWorker.register('/service-worker.js');
    const ready = await navigator.serviceWorker.ready;
    const existing = await ready.pushManager.getSubscription();
    const subscription = existing || await ready.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.publicKey)
    });
    const { data, error } = await sb.functions.invoke('push-dispatch', { body: { action: 'subscribe', subscription: subscription.toJSON() } });
    if (error || !data?.ok) throw error || new Error(data?.error || 'No se pudo guardar la suscripción.');
    if (button) { button.textContent = '🔔'; button.title = 'Notificaciones activadas'; button.setAttribute('aria-label','Notificaciones activadas'); }
    if (typeof toast === 'function') toast('¡Notificaciones activadas!');
    window.__rifasPushPromptShown = true;
    return true;
  } catch (error) {
    console.error('[push]', error);
    alert(error?.message || 'No se pudieron activar las notificaciones. Inténtalo de nuevo.');
    return false;
  }
}
function urlBase64ToUint8Array(value) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const raw = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(ch => ch.charCodeAt(0)));
}
async function preparePushButton() {
  const button = document.getElementById('push-optin');
  if (!button || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window) || !window.isSecureContext) return;
  try {
    const { data } = await sb.functions.invoke('push-dispatch', { body: { action: 'config' } });
    if (!data?.enabled) return;
    button.hidden = false;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const {data:syncData,error:syncError}=await sb.functions.invoke('push-dispatch',{body:{action:'subscribe',subscription:sub.toJSON()}});
      if(syncError||!syncData?.ok)throw syncError||new Error(syncData?.error||'No se pudo verificar la suscripción.');
      button.textContent = '🔔'; button.title = 'Notificaciones activadas';
      window.__rifasPushPromptShown = true;
      closePushConsent();
      return;
    }
    button.textContent = '🔔'; button.title = 'Activar notificaciones';
    if (!window.__rifasPushPromptTimer && !window.__rifasPushPromptShown) {
      window.__rifasPushPromptTimer = window.setTimeout(() => {
        window.__rifasPushPromptTimer = null;
        showPushConsent();
      }, 10000);
    }
  } catch (_) {}
}

function renderBody() {
  const rb = $('#rbody'); if (!rb || !R) return;
  const rf = R, L = limits(rf), s = S(rf), choose = rf.pick_mode == 'choose';
  const pct = Math.min(100, (rf.sold || 0) / rf.total * 100).toFixed(1);
  const popular = Array.isArray(rf.popular_qtys) ? rf.popular_qtys.map(Number) : [];
  const limTxt = L.avail <= 0 ? 'Agotada' : !L.valid ? 'Configuración de compra inválida' : !L.canBuy ? `Quedan ${nf(L.avail)} · mínimo ${nf(L.min)}` : `Mín ${nf(L.lo)} · Máx ${nf(L.maxNow)}`;

  const progress = rf.show_pct !== false
    ? `<div class="row" style="margin-bottom:10px"><span class="mu" style="flex:1;font-weight:600">Progreso del sorteo (${nf(L.avail)} disp.)</span><b style="color:var(--ac);font-size:1.1rem;text-shadow:0 0 10px var(--glow)">${pct}%</b></div><div class="bar"><i style="width:${pct}%"></i></div>`
    : `<div class="mu" style="font-weight:600">🎟️ Participación abierta — del <b>${fmtNum(0, L.total)}</b> al <b>${fmtNum(L.total - 1, L.total)}</b></div>`;

  let selector;
  if (L.avail <= 0) {
    selector = `<h2>😔 Esta rifa está agotada</h2><p class="mu">Revisa las otras rifas activas.</p>`;
  } else if (!L.valid) {
    selector = `<h2>⚠️ Configuración de compra inválida</h2><p class="mu">El mínimo y máximo de boletos de esta rifa deben ser compatibles con su inventario. Contacta al organizador.</p>`;
  } else if (!L.canBuy) {
    selector = `<h2>⏳ Quedan pocos boletos</h2><p class="mu">Quedan ${nf(L.avail)} disponibles, pero la compra mínima es de ${nf(L.min)}. No es posible realizar otra compra en este momento.</p>`;
  } else if (choose) {
    const hasGrid = L.total <= 10000;
    selector = `<h2>🎯 Escoge tus números</h2>
      <p class="mu" style="margin-top:-4px">Del <b>${fmtNum(0, L.total)}</b> al <b>${fmtNum(L.total - 1, L.total)}</b> (${L.digits} dígitos) · mín ${nf(L.lo)} · máx ${nf(L.maxNow)}</p>
      <div class="row" style="margin-top:12px">
        <input id="pn" inputmode="numeric" autocomplete="off" placeholder="Escribe o filtra..." style="margin:0;flex:1">
        <button class="cta" id="addn" style="width:auto;padding:14px 20px;border-radius:14px;font-size:1rem">Agregar</button>
        <button class="btn-ghost" id="lucky" type="button" style="padding:14px;border-radius:14px;font-size:1.2rem">🎲</button>
      </div>
      <p id="pick-err" class="err-txt"></p>
      <div class="mu" id="pick-count" style="font-weight:600;margin-bottom:8px"></div>
      <div class="nums" id="pl"></div>
      ${hasGrid ? `<div class="tgrid" id="tgrid"></div>` : ''}`;
  } else {
    selector = `<h2>🎟️ Selecciona cantidad</h2>
      <div class="pk">
        ${presetsFor(rf).map(n => {
          const price = n * rf.price_usd * rf.rate;
          const isPopular = popular.includes(n);
          return `<div class="pk-wrap">
            <button type="button" data-n="${n}" class="${n == s.qty ? 'on' : ''}">
              <span style="font-size:1.25rem">${nf(n)}</span>
              <span class="qty-price">${bs(price)}</span>
            </button>
            ${isPopular ? `<span class="pop-badge">POPULAR</span>` : ''}
          </div>`;
        }).join('')}
      </div>
      <div class="qty-box">
        <button type="button" class="qty-btn" id="m" aria-label="Menos">−</button>
        <div style="flex:1;text-align:center">
          <input type="text" inputmode="numeric" autocomplete="off" id="q-input" class="qty-input" value="${s.qty || ''}" aria-label="Cantidad">
          <div class="mu" style="font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em">boletos al azar</div>
        </div>
        <button type="button" class="qty-btn" id="p" aria-label="Más">+</button>
      </div>
      <p id="qty-err" class="err-txt"></p>`;
  }

  rb.innerHTML = `<h1>${esc(rf.title)}</h1>
  ${rf.draw_at ? `<div class="mu" style="font-weight:600">📅 Sorteo: ${new Date(rf.draw_at).toLocaleString('es-VE', { timeZone: 'America/Caracas' })}</div><div class="cd" id="cd"></div>` : ''}
  <div class="card">${progress}
    <div class="row" style="margin-top:16px;justify-content:space-between">
      <div><span class="mu" style="font-weight:600">Valor del boleto</span><div style="font-size:1.4rem;font-weight:900;color:var(--ac);text-shadow:0 0 15px var(--glow)">${bs(rf.price_usd * rf.rate)} <span class="mu" style="font-size:.9rem;text-shadow:none">/ $${rf.price_usd}</span></div></div>
      <div style="text-align:right"><span class="mu" style="font-weight:600">Límites</span><div style="font-weight:800;font-size:.95rem">${limTxt}</div></div>
    </div>
  </div>
  ${rf.description ? `<div class="card"><h2>🎁 Premios y detalles</h2><div style="white-space:pre-line;font-weight:500;line-height:1.6">${esc(rf.description)}</div></div>` : ''}
  
  <div class="card" id="selector">${selector}${L.avail > 0 ? `<button class="cta" id="go2" style="margin-top:20px">Participar ahora →</button>` : ''}</div>
  ${(() => { const c = SETTINGS?.engagement_config || {}; const href = String(c.community_url || '').trim(); if (c.community_enabled === false || !href) return ''; try { const u = new URL(href); if (!['https:','http:'].includes(u.protocol)) return ''; return `<a class="community-card" href="${esc(u.toString())}" target="_blank" rel="noopener noreferrer"><span class="community-icon">👥</span><span class="community-copy"><b>${esc(c.community_title || 'Únete a nuestra comunidad')}</b><span>${esc(c.community_text || 'Recibe novedades y mantente al día con nuestras rifas.')}</span></span><span class="community-arrow">›</span></a>`; } catch (_) { return ''; } })()}
  <div class="trust-strip" style="display:flex;justify-content:space-around;gap:6px;padding:14px;border-radius:16px;background:rgba(255,255,255,.03);border:1px solid var(--line);font-size:.78rem;color:var(--mu);text-align:center;margin:16px 0;font-weight:600">
    <span>🔒 Asignación atómica</span>
    <span>⚡ Verificación directa</span>
    <span>🧾 Comprobante auditado</span>
  </div>
  <div id="topbox">${topHtml(rf)}</div>`;

  rb.classList.remove('swap'); void rb.offsetWidth; rb.classList.add('swap');
  clearInterval(CD_TIMER); startCountdown(); upd(); bindBody();
}


function footerHtml() {
  const s = SETTINGS || {};

  const socials = [
    s.instagram && `<a href="https://instagram.com/${esc(s.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">${socialIcon('instagram')} Instagram</a>`,
    s.tiktok && `<a href="https://tiktok.com/@${esc(s.tiktok.replace(/^@/, ''))}" target="_blank" rel="noopener">${socialIcon('tiktok')} TikTok</a>`,
    s.facebook && `<a href="${esc(s.facebook.startsWith('http') ? s.facebook : 'https://facebook.com/' + s.facebook.replace(/^@/, ''))}" target="_blank" rel="noopener">${socialIcon('facebook')} Facebook</a>`,
    s.telegram && `<a href="https://t.me/${esc(s.telegram.replace(/^@/, ''))}" target="_blank" rel="noopener">${socialIcon('telegram')} Telegram</a>`,
    s.email && `<a href="mailto:${esc(s.email)}">${socialIcon('email')} Correo</a>`
  ].filter(Boolean).join('');

  const footerLogo = s.logo_url
    ? `<img
        class="essential-media"
        src="${esc(mediaUrl(s.logo_url))}"
        alt="Logo CRISTIANRIFAS"
        loading="lazy"
        decoding="async"
        style="width:44px;height:44px;object-fit:contain;border-radius:10px"
        data-fallback="hide"
      >`
    : '';

  return `
    <div class="footer"
         style="margin:40px 0 20px;text-align:center;padding:20px 12px;border-top:1px solid var(--line)">

      <div style="display:flex;justify-content:center;align-items:center;gap:10px;margin-bottom:12px">

        ${footerLogo}

        <b style="font-size:1.2rem;font-weight:900">
          ${esc(s.brand_name || BRAND || 'Rifas')}
        </b>

      </div>

      <p class="mu" style="font-weight:500">
        ${esc(s.footer_text || 'Plataforma de rifas segura y transparente.')}
      </p>

      ${s.terms_text
        ? `<p class="mu" style="font-size:.75rem;max-width:440px;margin:10px auto;opacity:.7">${esc(s.terms_text)}</p>`
        : ''
      }

      ${socials
        ? `<div style="display:flex;justify-content:center;gap:16px;margin-top:16px;flex-wrap:wrap">${socials}</div>`
        : ''
      }

    </div>
  `;
}
 

function getSearchableRaffles() { return ALL_RAFFLES.filter(rf => (rf.status === 'activa' && !rf.paused) || (rf.status === 'finalizada' && rf.show_public_history !== false)); }

function searchCard() {
  const list = getSearchableRaffles();
  const cur = list.find(x => x.id === SEARCH_RID) || list.find(x => x.id === R?.id) || list[0];
  SEARCH_RID = cur?.id || null;
  const d = cur ? ticketDigits(cur.total) : 4;
  return `<div class="card">
    <h2>🔍 Verificar boletos</h2>
    <div class="tabs">
      <button id="tnum" class="${SMODE == 'num' ? 'on' : ''}">Por Nº de boleto</button>
      <button id="tced" class="${SMODE == 'ced' ? 'on' : ''}">Por Cédula</button>
    </div>
    ${SMODE == 'num' ? `
      <select id="sr" aria-label="Seleccionar rifa">${list.length ? list.map(r => `<option value="${r.id}" data-tot="${r.total}" data-status="${r.status}" ${cur && r.id == cur.id ? 'selected' : ''}>${esc(r.title)} ${r.status === 'finalizada' ? '(Finalizada)' : ''}</option>`).join('') : '<option value="">No hay rifas disponibles</option>'}</select>
      <div class="row"><input id="sn" inputmode="numeric" autocomplete="off" placeholder="${'0'.repeat(d)}" style="flex:1;margin:0"><button id="sb2" class="cta" style="width:auto;padding:14px 20px;border-radius:14px;font-size:1rem">Buscar</button></div>
      <div class="mu" id="sn-hint" style="margin-top:8px;font-size:.8rem;font-weight:600">Esta rifa usa números de <b>${d} dígitos</b>.</div>
    ` : `
      <div class="row"><select id="sct" style="width:80px;margin:0" aria-label="Tipo de documento"><option>V</option><option>E</option><option>J</option></select><input id="scv" inputmode="numeric" autocomplete="off" placeholder="Ej: 24551789" style="flex:1;margin:0"><button id="sb2" class="cta" style="width:auto;padding:14px 20px;border-radius:14px;font-size:1rem">Buscar</button></div>
      <label class="lb" style="margin-top:10px">WhatsApp registrado en la compra</label>
      <input id="sph" type="tel" inputmode="tel" autocomplete="tel" placeholder="Número usado al comprar" maxlength="18">
    `}
    <div id="sres" style="margin-top:14px" aria-live="polite"></div>
  </div>`;
}
function renderSearch() { const b = $('#searchbox'); if (b) { b.innerHTML = searchCard(); bindSearch(); } }

function bindSearch() {
  $('#tnum').onclick = (e) => { createRipple(e); SMODE = 'num'; renderSearch(); };
  $('#tced').onclick = (e) => { createRipple(e); SMODE = 'ced'; renderSearch(); };
  const sr = $('#sr'), sn = $('#sn'), out = $('#sres');
  const dg = () => ticketDigits(+(sr?.options[sr.selectedIndex]?.dataset.tot || 10000));
  const msg = t => { const h = $('#sn-hint'); if (!h) return; h.className = t ? 'err-txt' : 'mu'; h.style.margin = '6px 0 0'; h.innerHTML = t ? esc(t) : `Esta rifa usa números de <b>${dg()} dígitos</b>.`; };

  if (sr) {
    sr.onchange = () => { SEARCH_RID = sr.value; sn.value = ''; sn.placeholder = '0'.repeat(dg()); msg(''); out.innerHTML = ''; };
    bindDigits(sn, dg, msg);
    sn.onkeydown = e => { if (e.key === 'Enter') $('#sb2').click(); };
  } else {
    const sv = $('#scv');
    const sp = $('#sph');
    sv.oninput = () => { sv.value = sv.value.replace(/\D/g, '').slice(0, 12); };
    sp.oninput = () => { sp.value = sp.value.replace(/\D/g, '').slice(0, 15); };
    sv.onkeydown = e => { if (e.key === 'Enter') $('#sb2').click(); };
    sp.onkeydown = e => { if (e.key === 'Enter') $('#sb2').click(); };
  }

  $('#sb2').onclick = async (e) => {
    createRipple(e);
    if (SMODE == 'num') {
      const o = sr?.options[sr.selectedIndex];
      if (!o || !sr.value) { out.innerHTML = `<div class="err-txt">No hay una rifa válida seleccionada.</div>`; return; }
      const tot = +o.dataset.tot, rStatus = o.dataset.status, d = ticketDigits(tot), raw = sn.value.trim();
      if (!raw) return msg(`Escribe un número de ${d} dígitos.`);
      if (raw.length > d) return msg(`Esta rifa usa números de ${d} dígitos.`);
      const numVal = Number.parseInt(raw, 10);
      if (numVal >= tot) return msg(`Número fuera de rango: va del ${fmtNum(0, tot)} al ${fmtNum(tot - 1, tot)}.`);
      sn.value = fmtNum(numVal, tot); msg('');
      const code = fmtNum(numVal, tot), rid = sr.value;
      out.innerHTML = '<span class="mu">Consultando…</span>';
      let lookup = await sb.rpc('ticket_owner_public', {r: rid, n: numVal});
      // Compatibilidad temporal durante el despliegue coordinado frontend/SQL.
      if (lookup.error && lookup.error.code === 'PGRST202') {
        lookup = await sb.rpc('ticket_owner', {r: rid, n: numVal});
      }
      if (sr.value !== rid) return;
      const {data, error} = lookup;
      if (error) { out.innerHTML = '<div class="err-txt">No se pudo consultar ahora. Revisa tu conexión.</div>'; return; }
      const w = (data || [])[0];
      if (!w) {
        out.innerHTML = rStatus !== 'activa' ? `<div style="padding:12px;border-radius:14px;background:rgba(148,163,184,.1);border:1px solid rgba(148,163,184,.3)">🔒 Sorteo finalizado: el boleto <b>#${code}</b> no tuvo comprador asignado.</div>` : `<span class="mu" style="color:var(--ok);font-weight:700">El boleto <b>#${code}</b> está libre y disponible.</span>`;
      } else if (w.status == 'aprobado') {
        out.innerHTML = `<div style="padding:12px;border-radius:14px;background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.4);color:#6ee7b7">✅ Boleto <b>#${code}</b> pertenece a <b>${esc(w.display_name)}</b></div>`;
      } else {
        out.innerHTML = `<div style="padding:12px;border-radius:14px;background:rgba(245,158,11,.15);border:1px solid rgba(245,158,11,.4);color:#fde68a">⏳ Boleto <b>#${code}</b> reservado (pago en revisión)</div>`;
      }
    } else {
      const num = $('#scv').value.trim();
      const phone = ($('#sph').value || '').replace(/\D/g, '');
      if (num.length < 5) { out.innerHTML = '<div class="err-txt">Escribe tu cédula completa (mínimo 5 dígitos).</div>'; return; }
      if (phone.length < 10 || phone.length > 15) { out.innerHTML = '<div class="err-txt">Escribe el WhatsApp usado en la compra (10 a 15 dígitos).</div>'; return; }
      out.innerHTML = '<span class="mu">Buscando tus compras…</span>';
      const {data, error} = await sb.rpc('my_orders', {ced: $('#sct').value + num, ph: phone});
      out.innerHTML = error ? '<div class="err-txt">No se pudo consultar. Inténtalo nuevamente.</div>' : renderOrdersList(data || []);
    }
  };
}

function histHtml(p) {
  if (!p.length) return '';
  return `<h2 style="margin-top:30px">🏁 Sorteos finalizados</h2>${p.map(r => {
    const soldOutText = esc(r.sold_out_label || SETTINGS?.sold_out_label || 'AGOTADA');
    return `<div class="card past-card" data-id="${r.id}" style="padding:0;overflow:hidden;cursor:pointer">
      ${r.image_url ? `<img src="${esc(mediaUrl(r.image_url))}" alt="" loading="lazy" decoding="async" style="width:100%;height:160px;object-fit:cover;display:block">` : ''}
      <div style="padding:16px">
        <div class="row" style="justify-content:space-between;align-items:center;gap:8px"><b style="font-size:1.1rem">${esc(r.title)}</b><span class="badge-sold">${soldOutText}</span></div>
        <div style="margin-top:8px;font-weight:800;color:var(--ac)">${bs((r.price_usd || 0) * (r.rate || 1))} <span class="mu" style="font-weight:500">/ $${r.price_usd || 0}</span></div>
        ${r.description ? `<p class="mu" style="margin:10px 0 0;white-space:pre-line;line-height:1.5">${esc(r.description)}</p>` : ''}
        ${r.winner_num != null && r.show_winner !== false ? `<div style="margin-top:12px;padding:10px 14px;border-radius:12px;background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.4);color:#6ee7b7">🎉 Ganador: <b>#${fmtNum(r.winner_num, r.total)}</b> ${esc(r.winner || '')}</div>` : ''}
      </div>
    </div>`;
  }).join('')}${MORE ? '<button class="cta" id="vm" style="margin-top:16px">Ver más sorteos</button>' : ''}`;
}

function startCountdown() {
  if (!R || !R.draw_at || !$('#cd')) return;
  const target = new Date(R.draw_at).getTime();
  const tick = () => {
    const diff = target - Date.now();
    if ($('#cd') && diff <= 0) {
      const pending = !R || R.winner_num == null;
      $('#cd').innerHTML = pending
        ? `<div style="grid-column:1/-1;text-align:center"><b style="font-size:1.05rem">Resultado pendiente</b><span>La fecha ya se cumplió</span></div>`
        : `<div><b>00</b><span>Días</span></div><div><b>00</b><span>Horas</span></div><div><b>00</b><span>Min</span></div><div><b>00</b><span>Seg</span></div>`;
      return;
    }
    const left = Math.max(0, diff);
    const d = Math.floor(left / 864e5), h = Math.floor(left % 864e5 / 36e5), m = Math.floor(left % 36e5 / 6e4), s = Math.floor(left % 6e4 / 1e3);
    if ($('#cd')) $('#cd').innerHTML = `<div><b>${String(d).padStart(2, '0')}</b><span>Días</span></div><div><b>${String(h).padStart(2, '0')}</b><span>Horas</span></div><div><b>${String(m).padStart(2, '0')}</b><span>Min</span></div><div><b>${String(s).padStart(2, '0')}</b><span>Seg</span></div>`;
  };
  tick(); CD_TIMER = setInterval(tick, 1000);
}

function startCarousel() {
  clearInterval(CAR_TIMER);
  if (ACTIVES.length < 2) return;
  CAR_TIMER = setInterval(() => { if (AUTO && !document.hidden && !$('#dlg').open && !busy()) go(IDX + 1); }, 6000);
}

function bindHero() {
  $('#cprev') && ($('#cprev').onclick = (e) => { createRipple(e); go(IDX - 1); });
  $('#cnext') && ($('#cnext').onclick = (e) => { createRipple(e); go(IDX + 1); });
  document.querySelectorAll('[data-dot]').forEach(d => d.onclick = (e) => { createRipple(e); go(+d.dataset.dot); });
  const car = $('#car'); if (!car || ACTIVES.length < 2) return;
  let x0 = null, y0 = 0;
  car.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, {passive: true});
  car.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) go(IDX + (dx < 0 ? 1 : -1));
  }, {passive: true});
}

function bindStatic() {
  const themeBtn = $('#theme-toggle');
  if (themeBtn) themeBtn.onclick = (e) => {
    createRipple(e);
    UI_THEME = UI_THEME === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('rifas_theme_mode', UI_THEME); } catch (_) {}
    document.body.classList.toggle('user-light', UI_THEME === 'light');
    document.body.classList.toggle('user-dark', UI_THEME === 'dark' && SETTINGS?.theme === 'blanco');
    themeBtn.textContent = UI_THEME === 'light' ? '☀️' : '🌙';
    haptic(10);
  };
  $('#vm') && ($('#vm').onclick = (e) => { createRipple(e); load(true); });
  $('#mis') && ($('#mis').onclick = (e) => { createRipple(e); misTickets(); });
  $('#go').onclick = goAction;
  setupAdminHold();
  document.querySelectorAll('.past-card').forEach(card => card.onclick = () => {
    const rf = PAST.find(x => x.id == card.dataset.id);
    if (rf) showPastViewer(rf);
  });
}

function upd() {
  if (!R) return;
  const L = limits(R), n = cnt(), goBtn = $('#go');
  $('#botp').innerHTML = L.avail <= 0
  ? `<div style="font-weight:800">Rifa agotada</div>`
  : !L.valid
    ? `<div style="font-weight:800">Compra no disponible</div>`
    : !L.canBuy
      ? `<div style="font-weight:800">No alcanza para la compra mínima</div>`
  : n ? `<div style="display:flex; flex-direction:column; justify-content:center; line-height:1.2;">
           <div style="font-size:.82rem;color:var(--mu);font-weight:600;letter-spacing:.02em;margin-bottom:2px;">${nf(n)} boleto(s) · $${(n * R.price_usd).toFixed(2)}</div>
           <div style="font-weight:900;font-size:1.25rem;color:var(--ac);text-shadow:0 0 15px var(--glow)">${bs(n * R.price_usd * R.rate)}</div>
         </div>`
      : `<div style="font-weight:800">Elige tus boletos</div>`;
}
function showErr(t) {
  haptic(30);
  const e = $('#qty-err') || $('#pick-err'); if (!e) return;
  e.textContent = t;
  const sel = $('#selector');
  sel.scrollIntoView({behavior: 'smooth', block: 'center'});
  sel.style.animation = 'none'; void sel.offsetWidth; sel.style.animation = 'shake .4s';
}

function goAction(e) {
  if(e && e.type === 'click') createRipple(e);
  const rf = R; if (!rf) return;
  const L = limits(rf), s = S(rf);
  if (L.avail <= 0) return showErr('Esta rifa no tiene boletos disponibles.');
  if (!L.valid) return showErr('La configuración de cantidades de esta rifa no es válida. Contacta al organizador.');
  if (!L.canBuy) return showErr(`Quedan ${nf(L.avail)} boletos, pero el mínimo por compra es ${nf(L.min)}.`);

  if (rf.pick_mode !== 'choose') {
    const raw = Number.parseInt($('#q-input')?.value, 10);
    const typed = Number.isFinite(raw) ? raw : Number(s.qty) || 0;
    const clamped = Math.min(L.maxNow, Math.max(L.lo, typed || L.lo || 0));
    s.qty = clamped;
    const qi = $('#q-input'); if (qi) qi.value = String(clamped);
    upd();

    if (!Number.isFinite(raw) || typed < L.lo) {
      s.bumped = true;
      return showErr(`Mínimo ${nf(L.lo)} boleto(s) por compra. Ajustamos a ${nf(clamped)}. Toca Participar de nuevo.`);
    }
    if (typed > L.maxNow) {
      s.bumped = true;
      return showErr(`Máximo ${nf(L.maxNow)} boleto(s) por compra. Ajustamos a ${nf(clamped)}. Toca Participar de nuevo.`);
    }
    if (s.bumped) {
      s.bumped = false;
      return showErr(`Cantidad ajustada a ${nf(clamped)}. Toca Participar de nuevo para continuar.`);
    }
  }

  const n = cnt();
  if (n < L.lo) {
    return showErr(rf.pick_mode == 'choose' ? `Mínimo ${nf(L.lo)} número(s). Te faltan ${nf(L.lo - n)}.` : `Mínimo ${nf(L.lo)} boleto(s) por compra.`);
  }
  if (n > L.maxNow || n < 1) {
    return showErr(`Máximo ${nf(L.maxNow)} boleto(s) por compra en esta rifa.`);
  }

  haptic(20);
  openCheckout(rf);
}

function bindBody() {
  const rf = R, L = limits(rf), s = S(rf);
  const msg = t => { const e = $('#qty-err') || $('#pick-err'); if (e) e.textContent = t || ''; };
  const sync = () => {
    // Actualizar clases .on basandonos en el nuevo wrapper .pk-wrap
    document.querySelectorAll('.pk button[data-n]').forEach(x => x.classList.toggle('on', +x.dataset.n === s.qty));
    const i = $('#q-input'); if (i && document.activeElement !== i) i.value = s.qty || '';
    upd();
  };
  const setQ = (v, e) => {
    if(e && e.type === 'click') createRipple(e);
    const n = Math.min(L.maxNow, Math.max(L.lo, Number.isFinite(v) ? v : L.lo));
    msg(v > L.maxNow ? `El máximo por compra es ${nf(L.maxNow)}.` : v < L.lo ? `El mínimo es ${nf(L.lo)}.` : '');
    s.bumped = false; s.qty = n; const i = $('#q-input'); if (i) i.value = n; sync();
    if(e && e.type === 'click') {
      const rect = e.target.getBoundingClientRect();
      haptic(15);
    }
  };

  document.querySelectorAll('.pk button[data-n]').forEach(b => b.onclick = (e) => setQ(+b.dataset.n, e));
  $('#m') && ($('#m').onclick = (e) => setQ(Math.max(s.qty, L.lo) - 1, e));
  $('#p') && ($('#p').onclick = (e) => setQ(Math.max(s.qty, L.lo - 1) + 1, e));

  const qi = $('#q-input');
  if (qi) {
    qi.onfocus = () => qi.select();
    qi.oninput = () => {
      const raw = qi.value.replace(/\D/g, '').replace(/^0+/, '');
      if (raw === '') { qi.value = ''; s.qty = 0; msg(''); sync(); return; }
      let v = Number.parseInt(raw, 10);
      if (v > L.maxNow) { v = L.maxNow; msg(`Máximo ${nf(L.maxNow)}.`); }
      else msg(v < L.lo ? `Mínimo ${nf(L.lo)}.` : '');
      qi.value = v; s.qty = v; s.bumped = false; sync();
    };
    const commit = () => {
      const v = Number.parseInt(qi.value, 10);
      if (Number.isFinite(v) && v >= L.lo && v <= L.maxNow) { s.qty = v; sync(); return; }
      setQ(Number.isFinite(v) ? v : L.lo);
      s.bumped = !Number.isFinite(v) || v < L.lo;
    };
    qi.onblur = commit;
    qi.onkeydown = e => { if (e.key === 'Enter') { commit(); qi.blur(); } };
  }

  const pn = $('#pn');
  if (pn) {
    const takenSet = TAKEN_CACHE[rf.id] || new Set();
    const renderGrid = () => {
      const grid = $('#tgrid'); if (!grid) return;
      const filter = pn.value.replace(/\D/g, '');
      const cells = []; let shown = 0;
      for (let i = 0; i < L.total && shown < 250; i++) {
        const code = fmtNum(i, L.total);
        if (filter && !code.includes(filter)) continue;
        const isTaken = takenSet.has(i), isPicked = s.picked.includes(i);
        cells.push(`<div class="tcell ${isTaken ? 'taken' : isPicked ? 'picked' : ''}" data-gnum="${i}">${code}</div>`);
        shown++;
      }
      grid.innerHTML = cells.join('') || '<div class="mu" style="grid-column:1/-1;text-align:center;padding:16px">Sin coincidencias</div>';
      grid.querySelectorAll('.tcell:not(.taken)').forEach(cell => {
        cell.onclick = (e) => {
          const num = +cell.dataset.gnum;
          createRipple(e);
          if (s.picked.includes(num)) { s.picked = s.picked.filter(x => x !== num); }
          else {
            if (s.picked.length >= L.maxNow) return msg(`Máximo ${nf(L.maxNow)} boletos.`);
            s.picked.push(num);
            const rect = cell.getBoundingClientRect();
            burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2);
          }
          msg(''); renderPicks(); upd();
        };
      });
    };

    const renderPicks = () => {
      $('#pl').innerHTML = s.picked.map(x => `<span data-rm="${x}" style="cursor:pointer;padding:6px 12px;font-size:.9rem">${fmtNum(x, L.total)} ✕</span>`).join('');
      $('#pick-count').textContent = `${nf(s.picked.length)} elegido(s) · mín ${nf(L.lo)} · máx ${nf(L.maxNow)}`;
      document.querySelectorAll('[data-rm]').forEach(el => el.onclick = (e) => {
        createRipple(e);
        s.picked = s.picked.filter(x => x !== +el.dataset.rm);
        renderPicks(); upd();
      });
      renderGrid();
    };

    pn.oninput = () => {
      const clean = pn.value.replace(/\D/g, '');
      if (clean.length > L.digits) { pn.value = clean.slice(0, L.digits); msg(`Esta rifa usa ${L.digits} dígitos.`); }
      else { if (clean !== pn.value) pn.value = clean; msg(''); }
      renderGrid();
    };

    const add = async (e) => {
      if(e) createRipple(e);
      const raw = pn.value.trim();
      if (!raw) return msg(`Escribe un número de ${L.digits} dígitos.`);
      const n = Number.parseInt(raw, 10);
      pn.value = fmtNum(n, L.total);
      if (n >= L.total) return msg(`Fuera de rango: del ${fmtNum(0, L.total)} al ${fmtNum(L.total - 1, L.total)}.`);
      if (s.picked.includes(n)) return msg(`Ya agregaste el #${fmtNum(n, L.total)}.`);
      if (s.picked.length >= L.maxNow) return msg(`Máximo ${nf(L.maxNow)} boletos.`);
      pn.disabled = true; msg('Verificando disponibilidad…');
      let lookup = await sb.rpc('ticket_owner_public', {r: rf.id, n});
      if (lookup.error && lookup.error.code === 'PGRST202') {
        lookup = await sb.rpc('ticket_owner', {r: rf.id, n});
      }
      pn.disabled = false;
      if (rf !== R) return;
      if (lookup.error) return msg('No se pudo verificar la disponibilidad. Inténtalo nuevamente.');
      if ((lookup.data || [])[0]) { takenSet.add(n); renderGrid(); return msg(`El #${fmtNum(n, L.total)} ya está ocupado.`); }
      haptic(15); s.picked.push(n); pn.value = ''; msg(''); renderPicks(); upd(); pn.focus();
      const rect = pn.getBoundingClientRect(); burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2);
    };

    $('#lucky') && ($('#lucky').onclick = (e) => {
      createRipple(e);
      if (s.picked.length >= L.maxNow) return msg(`Máximo ${nf(L.maxNow)} boletos.`);
      for (let tries = 0; tries < 200; tries++) {
        const cand = Math.floor(secureRandom() * L.total);
        if (!takenSet.has(cand) && !s.picked.includes(cand)) {
          haptic(20); s.picked.push(cand); msg(`🎲 Agregado al azar: #${fmtNum(cand, L.total)}`);
          renderPicks(); upd();
          const rect = e.target.getBoundingClientRect(); burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2);
          return;
        }
      }
      msg('Escribe un número manualmente.');
    });

    $('#addn').onclick = add;
    pn.onkeydown = e => { if (e.key === 'Enter') add(); };
    renderPicks();
  }
  $('#go2') && ($('#go2').onclick = goAction);
}

function showPastViewer(rf) {
  const d = $('#dlg');
  d.innerHTML = `
    <button class="back-btn" id="x" style="margin-bottom:12px">← Cerrar</button>
    ${rf.image_url ? `<img src="${esc(mediaUrl(rf.image_url))}" style="width:100%;border-radius:16px;margin-bottom:16px;max-height:240px;object-fit:cover;box-shadow:0 10px 30px rgba(0,0,0,.4)">` : ''}
    <div class="row" style="justify-content:space-between;align-items:center;gap:8px">
      <h2 style="margin:0;font-size:1.3rem">${esc(rf.title)}</h2>
      <span class="badge-sold">${esc(rf.sold_out_label || 'AGOTADA')}</span>
    </div>
    <div style="margin:14px 0">
      <span class="mu" style="font-weight:600">Precio del boleto</span>
      <div style="font-weight:900;font-size:1.3rem;color:var(--ac)">${bs((rf.price_usd || 0) * (rf.rate || 1))} <span class="mu" style="font-weight:500;font-size:.9rem">/ $${rf.price_usd || 0}</span></div>
    </div>
    ${rf.description ? `<div style="white-space:pre-line;margin-top:10px;line-height:1.6;font-weight:500">${esc(rf.description)}</div>` : ''}
    ${rf.winner_num != null && rf.show_winner !== false ? `<div class="notice" style="margin-top:18px">🎉 Ganador: <b>#${fmtNum(rf.winner_num, rf.total)}</b> ${esc(rf.winner || '')}${rf.draw_proof_hash ? `<div class="mu" style="font-size:.7rem;margin-top:8px;word-break:break-all;opacity:.7">Hash auditoría: ${esc(rf.draw_proof_hash.slice(0, 24))}…</div>` : ''}</div>` : ''}
  `;
  d.showModal();
  $('#x').onclick = (e) => { createRipple(e); d.close(); };
}

function buildCopyFieldsHtml(m, money) {
  const rows = [], quickLines = [];
  const addField = (label, val) => {
    if (!val) return;
    quickLines.push(`${label}: ${val}`);
    rows.push(`<div class="payment-detail"><div class="payment-detail-copy"><span class="mu">${esc(label)}</span><b>${esc(val)}</b></div><button type="button" class="btn-ghost" data-copy="${esc(val)}" aria-label="Copiar ${esc(label)}">Copiar</button></div>`);
  };
  if (m.account_name) addField('Titular', m.account_name);
  if (m.fields && typeof m.fields === 'object') {
    const f = m.fields;
    addField('Banco', f.bank); addField('Teléfono', f.phone); addField('Cédula / RIF', f.id_doc);
    addField('Correo / Cuenta', f.account); addField('Red', f.network); addField('País / Moneda', f.country); addField('Nota', f.note);
  }
  if (m.details) addField('Datos', m.details);
  if (money?.rawAmount) quickLines.push(`Monto: ${money.rawAmount} ${money.code}`);

  const copyAllBtn = quickLines.length > 1
    ? `<button type="button" class="cta" style="margin-top:12px;padding:12px;font-size:.9rem;border-radius:12px" data-copy="${esc(quickLines.join('\n'))}">📋 Copiar todos los datos + monto (${esc(money.text)})</button>`
    : '';

  return (rows.join('') || `<div class="mu">Consulta los datos con el organizador.</div>`) + copyAllBtn;
}

async function compressImg(f) {
  try {
    if (f.size < 400e3) return f;
    const b = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(b.width, b.height));
    const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
    return bl && bl.size < f.size ? new File([bl], 'comprobante.jpg', {type: 'image/jpeg'}) : f;
  } catch (_) { return f; }
}

const friendly = m => /ocupad|taken|duplicate|unique|no est[aá] disponible|tomado/i.test(m || '')
  ? 'Alguno de los números acaba de ser tomado. Vuelve, elige otros e intenta de nuevo.' : ('ERROR REAL: ' + (m || 'Desconocido'));

async function refreshPublicPaymentMethods() {
  try {
    const {data, error} = await sb.from('app_settings')
      .select('payment_methods,updated_at')
      .eq('id', 1)
      .abortSignal(AbortSignal.timeout(7000))
      .maybeSingle();
    if (error || !Array.isArray(data?.payment_methods)) return false;
    SETTINGS = {...(SETTINGS || {}), payment_methods: data.payment_methods, updated_at: data.updated_at};
    try { localStorage.setItem('app_settings_cache', JSON.stringify(SETTINGS)); } catch (_) {}
    return true;
  } catch (_) {
    return false;
  }
}

async function openCheckout(rf) {
  const d = $('#dlg'), L = limits(rf), s = S(rf), choose = rf.pick_mode == 'choose', D = DRAFT;
  const nums = choose ? [...s.picked] : null, n = choose ? nums.length : s.qty;
  if (n < L.lo || n > L.maxNow) return;

  // Leer la configuración vigente antes de pintar el método; evita mostrar un caché antiguo sin QR.
  await refreshPublicPaymentMethods();

  let methods = (Array.isArray(SETTINGS?.payment_methods) ? SETTINGS.payment_methods : []).filter(m => m && m.name);
  if (!methods.length) methods = [{name: 'Pago', currency: 'VES', fields: {}, details: rf.payment_info || ''}];
  else if (rf.payment_info) methods = [...methods, {name: 'Otro método', currency: 'VES', fields: {}, details: rf.payment_info}];
  if (!methods.some(m => m.name === D.method)) D.method = methods[0].name;
  const sig = `${rf.id}|${n}|${(nums || []).join(',')}`;
  if (D.sig !== sig) { D.sig = sig; D.oid = null; D.proofPath = null; D.reservedMethod = null; }

  const mObj = () => methods.find(m => m.name === D.method) || methods[0];
  const sum = `<div class="sum"><div style="min-width:0"><b>${esc(rf.title)}</b>
    <div class="mu" style="font-weight:600">${nf(n)} boleto(s)${choose ? ' · ' + nums.slice(0, 8).map(x => fmtNum(x, L.total)).join(', ') + (nums.length > 8 ? ` +${nums.length - 8}` : '') : ' al azar'}</div></div>
    <b style="color:var(--ac);white-space:nowrap;font-size:1.15rem;text-shadow:0 0 10px var(--glow)">${bs(n * rf.price_usd * rf.rate)}</b></div>`;
  const stepper = k => `<div class="stepper"><i class="on"></i><i class="${k == 2 ? 'on' : ''}"></i></div><div class="mu" style="margin:-10px 0 12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;font-size:.7rem">Paso ${k} de 2</div>`;
  const bad = (id, t) => { haptic(30); const el = $(id); el.classList.add('bad'); el.focus(); $('#er').textContent = t; };

  const step1 = () => {
    d.innerHTML = `<button class="back-btn" id="x">← Volver</button>${stepper(1)}<h2 style="font-size:1.3rem">👤 Tus datos</h2>${sum}
    <label class="lb" style="font-weight:700;color:var(--tx);margin-top:12px">Cédula o documento</label>
    <div class="row"><select id="ty" style="width:80px;margin:0" aria-label="Tipo de cédula">${['V', 'E', 'J'].map(t => `<option ${D.ty === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <input id="ce" inputmode="numeric" autocomplete="off" value="${esc(D.ce || '')}" placeholder="Número" style="flex:1;margin:0"></div>
    <label class="lb" style="font-weight:700;color:var(--tx);margin-top:14px">Nombre y apellido</label><input id="nm" autocomplete="name" value="${esc(D.nm || '')}" placeholder="Como en tu documento">
    <label class="lb" style="font-weight:700;color:var(--tx);margin-top:14px">WhatsApp</label><input id="ph" inputmode="tel" autocomplete="tel" value="${esc(D.ph || '')}" placeholder="04121234567 · exterior: 57300…">
    <label class="lb" style="font-weight:700;color:var(--tx);margin-top:14px">Correo (opcional)</label><input id="em" type="email" autocomplete="email" value="${esc(D.em || '')}" placeholder="Para tu respaldo">
    <p id="er" class="err-txt"></p>
    <button class="cta" id="nx" style="margin-top:20px">Continuar al pago →</button>`;
    $('#x').onclick = (e) => { createRipple(e); d.close(); };
    $('#ce').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 12); e.target.classList.remove('bad'); };
    $('#ph').oninput = e => { e.target.value = e.target.value.replace(/[^\d+]/g, '').slice(0, 16); e.target.classList.remove('bad'); };
    $('#nm').oninput = e => e.target.classList.remove('bad'); $('#em').oninput = e => e.target.classList.remove('bad');
    $('#nx').onclick = (e) => {
      createRipple(e);
      const ce = $('#ce').value.trim(), nm = $('#nm').value.trim().replace(/\s+/g, ' '), ph = $('#ph').value.replace(/\D/g, ''), em = $('#em').value.trim();
      if (ce.length < 5) return bad('#ce', 'Escribe tu cédula (mínimo 5 dígitos).');
      if (nm.length < 4 || !nm.includes(' ')) return bad('#nm', 'Escribe tu nombre y apellido.');
      if (ph.length < 10 || ph.length > 15) return bad('#ph', 'WhatsApp inválido (10-15 dígitos).');
      if (em && (!em.includes('@') || !em.includes('.') || /\s/.test(em))) return bad('em', 'Correo inválido.');
      Object.assign(D, {ty: $('#ty').value, ce, nm, ph, em}); saveBuyerProfile(); haptic(15); step2();
    };
  };

  const step2 = () => {
    d.innerHTML = `<button class="back-btn" id="x">← Mis datos</button>${stepper(2)}<h2 style="font-size:1.3rem">💳 Pago y comprobante</h2>${sum}
    <label class="lb" style="font-weight:700;color:var(--tx)">¿Cómo vas a pagar?</label>
    <div class="mchips" id="mch">${methods.map(m => `<button type="button" data-m="${esc(m.name)}" style="border-radius:12px;padding:12px 18px">${esc(m.name)} <span class="mu" style="font-weight:600">${esc((m.currency || 'VES').replace('OTHER', ''))}</span></button>`).join('')}</div>
    <div id="mbox"></div>
    <label class="lb" style="font-weight:700;color:var(--tx);margin-top:16px">Número de referencia del pago</label>
    <input id="rf" autocomplete="off" value="${esc(D.rf || '')}" placeholder="Últimos 4-6 dígitos o referencia completa">
    <label class="lb" style="font-weight:700;color:var(--tx);margin-top:16px">Captura del comprobante</label>
    <label class="proof" id="pf" style="border-radius:16px;padding:16px"><img id="pimg" class="hid" alt="" style="width:64px;height:64px;border-radius:12px">
      <div style="flex:1;min-width:0"><b id="ptxt" style="font-size:1rem">📷 Subir captura</b><div class="mu" id="psub" style="font-weight:500">Monto, fecha y referencia visibles.</div></div>
      <input id="fl" type="file" accept="image/*" class="hid"></label>
    <p id="er" class="err-txt"></p>
    <button class="cta" id="sd" style="margin-top:20px">Enviar comprobante</button>`;

    const paint = () => {
      const m = mObj(), money = formatMoneyForMethod(n, rf, m);
      d.querySelectorAll('#mch button').forEach(b => b.classList.toggle('on', b.dataset.m === m.name));
      const qrHtml = m.qr_url
        ? `<div class="payment-qr"><div class="payment-qr-head"><b>Escanea para pagar</b><span>QR de ${esc(m.name)}</span></div><a class="payment-qr-image" href="${esc(m.qr_url)}" target="_blank" rel="noopener" aria-label="Abrir código QR en tamaño completo"><img src="${esc(m.qr_url)}" alt="Código QR de ${esc(m.name)}" loading="lazy"></a><p>Abre este código en otro teléfono y escanéalo desde tu aplicación bancaria.</p></div>`
        : '';
      $('#mbox').innerHTML = `<div class="pay-card checkout-method-card"><div class="checkout-method-head"><b>${esc(m.name)}</b><span class="badge-live">${esc(money.code)}</span></div>${qrHtml}<div class="payment-details-grid">${buildCopyFieldsHtml(m, money)}</div></div>
        <div class="total-box" style="border-radius:16px;padding:16px;margin:14px 0;background:rgba(0,0,0,.2)">
          <div class="row" style="justify-content:space-between;align-items:center">
            <div><span class="mu" style="font-weight:600">Monto exacto</span>
              <div style="color:var(--ac);font-size:1.6rem;font-weight:900;text-shadow:0 0 15px var(--glow)">${esc(money.text)}</div>
            </div>
            <button type="button" class="btn-ghost" style="padding:10px 14px;border-radius:10px" data-copy="${esc(money.rawAmount)}">Copiar</button>
          </div>
          <div class="mu" style="font-size:.8rem;margin-top:6px;font-weight:600">Equivale a ${bs(n * rf.price_usd * rf.rate)} · $${(n * rf.price_usd).toFixed(2)}</div>
        </div>`;
      d.querySelectorAll('[data-copy]').forEach(b => b.onclick = async (e) => {
        createRipple(e); const ok = await copyText(b.dataset.copy); const prev = b.textContent;
        b.textContent = ok ? '✓ Copiado' : 'Error'; if (ok) setTimeout(() => { if (b.isConnected) b.textContent = prev; }, 1500);
      });
    };
    d.querySelectorAll('#mch button').forEach(b => b.onclick = (e) => {
      createRipple(e);
      if (D.oid && D.reservedMethod && D.reservedMethod !== b.dataset.m) { $('#er').textContent = 'Pedido reservado con otro método.'; return; }
      haptic(10); D.method = b.dataset.m; paint();
    });
    paint();

    let file = D.file || null;
    let purchaseRequestKey = null;
    let purchaseRequestSignature = null;
    const getPurchaseRequestKey = async signature => {
      const storageKey = 'rifas:purchase-idempotency:v1';
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signature));
      const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      if (purchaseRequestSignature === fingerprint && purchaseRequestKey) return purchaseRequestKey;
      try {
        const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
        if (saved && saved.fingerprint === fingerprint && saved.key) {
          purchaseRequestKey = saved.key;
          purchaseRequestSignature = fingerprint;
          return saved.key;
        }
      } catch (_) {}
      const key = crypto.randomUUID
        ? crypto.randomUUID()
        : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
            (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
      purchaseRequestKey = key;
      purchaseRequestSignature = fingerprint;
      try { sessionStorage.setItem(storageKey, JSON.stringify({fingerprint, key})); } catch (_) {}
      return key;
    };
    const clearPurchaseRequestKey = () => {
      purchaseRequestKey = null;
      purchaseRequestSignature = null;
      try { sessionStorage.removeItem('rifas:purchase-idempotency:v1'); } catch (_) {}
    };
    const showFile = () => {
      if (!file) return; if (D.url) URL.revokeObjectURL(D.url);
      D.url = URL.createObjectURL(file); $('#pimg').src = D.url; $('#pimg').classList.remove('hid');
      $('#ptxt').textContent = '✓ Captura lista'; $('#psub').textContent = 'Toca para cambiarla.';
    };
    $('#fl').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      if (!['image/jpeg','image/png','image/webp'].includes(f.type)) { $('#er').textContent = 'Usa JPG, PNG o WebP.'; return; }
      if (f.size > 20e6) { $('#er').textContent = 'Máximo 20 MB.'; return; }
      file = D.file = f; D.proofPath = null; $('#er').textContent = ''; showFile();
    };
    showFile();
    $('#x').onclick = (e) => { createRipple(e); D.rf = $('#rf').value; step1(); };
    $('#rf').oninput = e => e.target.classList.remove('bad');

    $('#sd').onclick = async (e) => {
      createRipple(e);
      const ref = $('#rf').value.trim(), btn = $('#sd'), er = $('#er');
      D.rf = ref; er.textContent = '';
      if (ref.length < 3) return bad('#rf', 'Escribe el número de referencia.');
      if (!file) { haptic(30); er.textContent = 'Adjunta la captura.'; $('#pf').style.animation='none'; void $('#pf').offsetWidth; $('#pf').style.animation='shake .4s'; return; }
      if (navigator.onLine === false) { er.textContent = 'Sin conexión. Reintenta cuando vuelva.'; return; }
      const label = btn.textContent, working = t => { btn.innerHTML = `<span class="spin"></span>${t}`; };
      btn.disabled = true;
      try {
        const m = mObj(), money = formatMoneyForMethod(n, rf, m), ced = D.ty + D.ce;

        if (!D.oid && D.lastOrderAttempt &&
            D.lastOrderAttempt.ced === ced &&
            D.lastOrderAttempt.qty === n &&
            (Date.now() - D.lastOrderAttempt.at) < 30000) {
          throw new Error('Ya enviaste una orden con esta cédula y cantidad hace menos de 30 segundos. Espera 30 segundos o cambia la cantidad.');
        }

        if (!D.oid) {
          working('Reservando…');
          const request = {r: rf.id, ced, nm: D.nm, ph: D.ph, st: '—', q: n, mth: m.name, pick: choose ? nums : null};
          const signature = JSON.stringify({
            raffle_id: rf.id, cedula: ced, name: D.nm, phone: D.ph,
            quantity: n, method: m.name,
            pick: choose ? [...nums].sort((a,b) => a-b) : null
          });
          const idempotencyKey = await getPurchaseRequestKey(signature);
          let result = await sb.rpc('create_order_idempotent', {
            p_idempotency_key: idempotencyKey, ...request
          });
          // Compatibilidad temporal: permite que el frontend nuevo funcione
          // antes de aplicar la migración aditiva en Supabase.
          if (result.error && result.error.code === 'PGRST202') {
            result = await sb.rpc('create_order', request);
          }
          const {data: oid, error} = result;
          if (error || !oid) throw new Error(friendly(error?.message));
          D.oid = oid; D.reservedMethod = m.name;
        } else if (D.reservedMethod && D.reservedMethod !== m.name) {
          throw new Error('Método de pago original requerido.');
        }

        working('Guardando datos…');
        const extra = await sb.rpc('attach_order_extra', {oid: D.oid, p_email: D.em || '', p_currency: money.code, p_amount: money.amount, p_nums: choose ? nums : null});
        if (extra.error) throw new Error(extra.error.message || 'Error en datos extra.');

        if (!D.proofPath) {
          working('Subiendo comprobante…');
          const small = await compressImg(file);
          const ext = (small.type.split('/')[1] || 'jpeg').replace(/[^a-z0-9]/gi, '') || 'jpeg';
          const uid = crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
          const path = `${rf.id}/${uid}.${ext}`;
          const up = await sb.storage.from('comprobantes').upload(path, small, {contentType: small.type || 'image/jpeg'});
          if (up.error) throw new Error('Reserva creada, pero falló la subida. Reintenta.');
          D.proofPath = path;
        }

        working('Validando…');
        const ap = await sb.rpc('attach_proof', {oid: D.oid, rf: ref, url: D.proofPath});
        if (ap.error) {
          // No cancelar ante un error de red: el servidor pudo haber confirmado
          // el comprobante y haberse perdido únicamente la respuesta.
          throw new Error(ap.error.message || 'No se pudo enlazar el comprobante. Reintenta sin crear otro pedido.');
        }

        const code = String(D.oid).slice(0, 8).toUpperCase();
        D.lastOrderAttempt = { ced, qty: n, at: Date.now() };
        clearPurchaseRequestKey();
        s.picked = []; s.qty = limits(rf).lo || 1;
        Object.assign(D, {oid: null, proofPath: null, file: null, rf: '', sig: null, reservedMethod: null});
        haptic([30, 50, 30]);
        for (let i = 0; i < 3; i++) { setTimeout(() => burstConfetti(window.innerWidth/2, window.innerHeight/2), i*200); }

        const wa = SETTINGS?.whatsapp ? `https://wa.me/${SETTINGS.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola, acabo de enviar mi pago.\nRifa: ${rf.title}\nCódigo: ${code}\nCédula: ${ced}\nReferencia: ${ref}`)}` : '';
        d.innerHTML = `<div style="text-align:center;padding:10px 0">
          <div class="ok-pop">🎉</div>
          <h2 style="justify-content:center;font-size:1.4rem;margin-bottom:16px">¡Comprobante recibido!</h2>
          <div class="notice" style="text-align:left;background:rgba(16,185,129,.1);border-color:rgba(16,185,129,.3);color:#6ee7b7">Tu compra quedó <b>PENDIENTE DE REVISIÓN</b>.<br><br>
            Código: <b>${code}</b><br>Referencia: <b>${esc(ref)}</b><br>${nf(n)} boleto(s) · ${esc(money.text)}<br><br>
            Cuando se apruebe, aparecerán en <b>Mis boletos</b> con tu cédula <b>${esc(ced)}</b>.</div>
          <button class="cta" id="gomis" style="margin-top:16px">Ver Mis boletos →</button>
          ${wa ? `<a class="btn-ghost" href="${wa}" target="_blank" rel="noopener" style="display:block;margin-top:12px;text-decoration:none;text-align:center;padding:12px;border-radius:12px">💬 Avisar por WhatsApp</a>` : ''}
          <button id="clz" style="width:100%;background:none;border:0;color:var(--mu);padding:16px;cursor:pointer;font-weight:700">Cerrar</button></div>`;
        $('#gomis').onclick = (e) => { createRipple(e); misTickets(ced, D.ph); };
        $('#clz').onclick = (e) => { createRipple(e); d.close(); if (R === rf) renderBody(); load(); };
      } catch (err) {
        btn.disabled = false; btn.textContent = label;
        er.textContent = err.message || 'Algo falló. Intenta de nuevo.';
      }
    };
  };

  d.innerHTML = ''; if (!d.open) d.showModal(); step1();
}

function renderOrdersList(list) {
  if (!list.length) return '<p class="mu" style="text-align:center;padding:20px;font-weight:600">No encontramos compras asociadas.</p>';
  return list.map(o => {
    const amtText = (o.currency && o.currency !== 'VES' && Number(o.amount_currency) > 0) ? `${Number(o.amount_currency).toFixed(2)} ${esc(o.currency)}` : bs(o.amount_bs);
    return `<div class="card" style="margin:12px 0;padding:16px">
      <div class="row" style="justify-content:space-between"><b style="font-size:1.05rem">${esc(o.raffle)}</b><span class="st ${esc(o.status)}">${esc(o.status)}</span></div>
      <div class="mu" style="margin-top:6px;font-weight:600">${nf(o.qty)} boleto(s) · ${amtText}</div>
      <div class="mu" style="font-size:.78rem;margin-top:2px">${new Date(o.created_at).toLocaleString('es-VE')}</div>
      ${o.status == 'cancelado' ? `<p style="color:#fda4af;font-size:.88rem;margin:10px 0 0;font-weight:600">Motivo: ${esc(o.cancel_reason || 'Pago no verificado')}</p>` : ''}
            ${o.status == 'aprobado' ? (() => {
        const arr = o.nums || [];
        if (!arr.length) return `<p class="mu" style="margin:10px 0 0;font-size:.82rem">⏳ Boletos en proceso de asignación.</p>`;
        const many = arr.length > 12;
        return `<div class="nums" style="margin-top:12px;${many ? 'max-height:132px;overflow-y:auto;padding:8px;border-radius:12px;background:rgba(0,0,0,.22);border:1px solid var(--line);' : ''}">
          ${arr.map(n => `<span style="padding:6px 12px;font-size:.9rem">${fmtNum(n, o.total)}</span>`).join('')}
        </div>`;
      })() : ''}
      ${o.status == 'pendiente' ? `<p class="mu" style="margin:10px 0 0;color:#fde68a;font-weight:600">⏳ En revisión. Aparecerán aquí al aprobarse.</p>` : ''}
    </div>`;
  }).join('');
}

function misTickets(prefillCed, prefillPhone) {
  const d = $('#dlg');
  const rawCed = prefillCed || (DRAFT.ce ? (DRAFT.ty || 'V') + DRAFT.ce : '');
  const letter = rawCed && /^[VEJ]/i.test(rawCed) ? rawCed[0].toUpperCase() : 'V';
  const digits = rawCed ? rawCed.replace(/^[VEJ]/i, '') : '';
  const phoneDigits = String(prefillPhone || D.ph || '').replace(/\D/g, '').slice(0, 15);
  d.innerHTML = `<button class="back-btn" id="x" style="margin-bottom:16px">← Cerrar</button>
  <h2 style="font-size:1.3rem">🎟️ Mis boletos</h2>
  <p class="mu" style="margin-top:-4px;font-weight:500">Consulta el estado de tu pago y tus números aprobados.</p>
  <div class="row" style="margin-top:16px"><select id="mt" style="width:80px;margin:0"><option ${letter == 'V' ? 'selected' : ''}>V</option><option ${letter == 'E' ? 'selected' : ''}>E</option><option ${letter == 'J' ? 'selected' : ''}>J</option></select>
  <input id="mc" inputmode="numeric" value="${esc(digits)}" placeholder="Ej: 24551789" style="flex:1;margin:0">
  <button class="cta" id="bq" style="width:auto;padding:14px 20px;border-radius:14px;font-size:1rem">Ver</button></div>
  <label class="lb" style="margin-top:12px">WhatsApp registrado en la compra</label>
  <input id="mp" type="tel" inputmode="tel" autocomplete="tel" value="${esc(phoneDigits)}" placeholder="Número usado al comprar" maxlength="18">
  <div id="rs" style="margin-top:14px" aria-live="polite"></div>`;
  if (!d.open) d.showModal();
  $('#x').onclick = (e) => { createRipple(e); d.close(); };
  const runSearch = async (e) => {
    if(e) createRipple(e);
    let c = $('#mc').value.trim().toUpperCase();
    if (!c) return;
    if (/^\d+$/.test(c)) c = $('#mt').value + c;
    const phone = ($('#mp').value || '').replace(/\D/g, '');
    if (phone.length < 10 || phone.length > 15) {
      $('#rs').innerHTML = '<div class="err-txt" style="text-align:center">Escribe el WhatsApp usado en la compra (10 a 15 dígitos).</div>';
      return;
    }
    $('#rs').innerHTML = '<p class="mu" style="text-align:center;padding:20px">Consultando…</p>';
    const {data, error} = await sb.rpc('my_orders', {ced: c, ph: phone});
    $('#rs').innerHTML = error ? '<div class="err-txt" style="text-align:center">No se pudo consultar. Revisa tu conexión.</div>' : renderOrdersList(data || []);
  };
  $('#bq').onclick = runSearch;
  $('#mc').onkeydown = e => { if (e.key === 'Enter') runSearch(); };
  $('#mp').oninput = e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 15); };
  $('#mp').onkeydown = e => { if (e.key === 'Enter') runSearch(); };
  if (digits && phoneDigits.length >= 10) runSearch();
}

const TARGET_ADMIN = ADMIN_PATH || 'x7k9m2p4q8w1n5v3.html';
const HOLD_MS = 2000;
let holdTimer = null, holdBar = null, holdStart = 0;

function setupAdminHold() {
  const brand = document.querySelector('.brand'); if (!brand) return;
  holdBar = brand.querySelector('.brand-hold');
  if (!holdBar) { holdBar = document.createElement('div'); holdBar.className = 'brand-hold'; brand.appendChild(holdBar); }
  const navigateToAdmin = async () => {
    haptic(50);
    try { const resp = await fetch(TARGET_ADMIN, {method: 'HEAD', cache: 'no-store'}); if (resp.ok) { location.href = TARGET_ADMIN; return; } } catch (_) {}
    location.href = ADMIN_FALLBACK || 'admin.html';
  };
  const startHold = e => {
    if (e.target.closest('#mis') || e.target.closest('button')) return;
    holdStart = Date.now(); holdBar.style.width = '0%'; holdBar.style.transition = 'none';
    clearInterval(holdTimer);
    holdTimer = setInterval(() => {
      const pct = Math.min(100, ((Date.now() - holdStart) / HOLD_MS) * 100);
      holdBar.style.width = pct + '%';
      if (pct >= 100) { clearInterval(holdTimer); holdTimer = null; navigateToAdmin(); }
    }, 30);
  };
  const cancelHold = () => { if (holdTimer) { clearInterval(holdTimer); holdTimer = null; } if (holdBar) { holdBar.style.transition = 'width .2s ease'; holdBar.style.width = '0%'; } };
  brand.addEventListener('touchstart', startHold, {passive: true});
  brand.addEventListener('touchend', cancelHold); brand.addEventListener('touchcancel', cancelHold); brand.addEventListener('touchmove', cancelHold);
  brand.addEventListener('mousedown', startHold); brand.addEventListener('mouseup', cancelHold); brand.addEventListener('mouseleave', cancelHold);
}

load().catch(() => { if (!R) restoreOfflineSnapshot(); });
sb.channel('r').on('postgres_changes', {event: '*', schema: 'public', table: 'raffles'}, () => { clearTimeout(RT); RT = setTimeout(() => load().catch(() => {}), 1500); }).subscribe();
setInterval(() => { if (!document.hidden) load().catch(() => {}); }, 30000);
setInterval(() => { if (PENDING && !document.hidden && !busy()) load().catch(() => {}); }, 8000);
$('#dlg').addEventListener('close', () => {
  if (DRAFT.url) { URL.revokeObjectURL(DRAFT.url); DRAFT.url = null; }
  if (R) { fixState(R); renderBody(); }
});


/* Delegated interactions replace inline HTML event attributes for strict CSP. */
document.addEventListener('click', event => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest('[data-action="reload"]')) {
    location.reload();
    return;
  }
  if (target.closest('#push-optin')) {
    enablePushNotifications();
  }
});

document.addEventListener('error', event => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  const mode = image.dataset.fallback;
  if (!mode) return;
  image.removeAttribute('data-fallback');
  image.style.display = 'none';
  if (mode === 'reveal') {
    const fallback = image.nextElementSibling;
    if (fallback) fallback.hidden = false;
  }
}, true);
