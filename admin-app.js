
const {SB_URL, SB_KEY, BRAND} = window.CFG || {};
if (typeof supabase == 'undefined' || !SB_URL || /PEGA/.test(SB_URL)) {
  document.getElementById('app').innerHTML = '<div class="card"><h2>Falta configurar</h2><p class="mu">Verifica config.js</p></div>';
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
function ticketDigits(total) { return Math.max(2, String(Math.max(1, (Number(total) || 1000) - 1)).length); }
function fmtNum(n, total) { return String(n).padStart(ticketDigits(total), '0'); }
function bindDigits(inp, digits, msg) {
  inp.removeAttribute('maxlength');
  inp.oninput = () => {
    const clean = inp.value.replace(/\D/g, '');
    if (clean.length > digits) { inp.value = clean.slice(0, digits); msg(`Esta rifa usa números de ${digits} dígitos.`); }
    else { if (clean !== inp.value) inp.value = clean; msg(''); }
  };
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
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

// --- MICROINTERACCIONES GLOBALES ---
function createRipple(e) {
  const btn = e.target.closest('button') || e.target.closest('.swatch') || e.target.closest('.tabs button');
  if (!btn) return;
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
  if (SETTINGS?.vibration_fx !== false && navigator.vibrate) {
    const strength = SETTINGS?.haptic_strength || 'soft';
    navigator.vibrate(strength === 'strong' ? 12 : strength === 'medium' ? 9 : 6);
  }
}

function burstConfetti(x, y) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['var(--ac)', 'var(--ac2)', '#fff', '#ffe066'];
  for (let i = 0; i < 15; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.background = colors[Math.floor(secureRandom() * colors.length)];
    document.body.appendChild(p);
    requestAnimationFrame(() => {
      p.style.transition = 'all 0.8s cubic-bezier(0.25, 1, 0.5, 1)';
      p.style.transform = `translate(${(secureRandom() - 0.5) * 250}px, ${(secureRandom() - 0.5) * 250}px) rotate(${secureRandom() * 720}deg)`;
      p.style.opacity = '0';
    });
    setTimeout(() => p.remove(), 800);
  }
}

document.addEventListener('click', createRipple);

function dispatchOrderEmail(orderId) {
  // El cambio de estado ya quedó confirmado en Supabase. El correo nunca bloquea la interfaz.
  void (async () => {
    try {
      const {data, error} = await sb.functions.invoke('email-order-notification', {body:{order_id:orderId}});
      if (error || !data?.ok) {
        console.warn('[CRISTIANRIFAS] Aviso de correo pendiente:', error?.message || data?.error || data?.message || 'Error de envío');
        toast('Estado actualizado. El correo quedó pendiente; puedes reintentarlo desde el pedido.', 'error');
      } else {
        toast('Correo de confirmación enviado.');
      }
    } catch (error) {
      console.warn('[CRISTIANRIFAS] No se pudo iniciar el aviso de correo:', error?.message || error);
      toast('Estado actualizado. El correo quedó pendiente; puedes reintentarlo desde el pedido.', 'error');
    }
  })();
}

function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = 'toast ' + (type === 'error' ? 'error' : '');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

const PALETTE = ['#ffb703', '#f5c451', '#fb8500', '#ff7b54', '#10b981', '#00f5d4', '#3b82f6', '#a855f7', '#ef4444', '#ec4899', '#b45309', '#e2e8f0'];
const THEME_PRESETS = {
  apple:         { ac: '#0071e3', ac2: '#64d2ff', label: 'Apple · Claro, vidrio y tipografía de sistema' },
  default:       { ac: '#ffb703', ac2: '#fb8500', label: 'Default (Oscuro moderno)' },
  oro:           { ac: '#f5c451', ac2: '#d97706', label: '👑 Oro / VIP (Lujo y premios mayores)' },
  esmeralda:     { ac: '#10b981', ac2: '#34d399', label: '🍀 Esmeralda / Fortuna (Dinero y suerte)' },
  neon:          { ac: '#00f5d4', ac2: '#ff007f', label: '⚡ Neón / Cyber (Tecnología y gaming)' },
  atardecer:     { ac: '#ff7b54', ac2: '#ffb26b', label: '🌅 Atardecer / Tropical (Verano y energía)' },
  arena:         { ac: '#b45309', ac2: '#d97706', label: '🏛️ Minimalista / Arena (Editorial claro)' },
  patrio:        { ac: '#facc15', ac2: '#ef4444', label: '🇻🇪 Patrio / Tricolor (Celebración)' },
  navidad:       { ac: '#ff3333', ac2: '#10b981', label: '🎄 Navidad (Nieve + tonos festivos)' },
  halloween:     { ac: '#f97316', ac2: '#a855f7', label: '🎃 Halloween (Fantasmas + púrpura/naranja)' },
  cumpleanos:    { ac: '#ec4899', ac2: '#f43f5e', label: '🎂 Cumpleaños (Globos + rosa/fucsia)' },
  'san-valentin':{ ac: '#ef4444', ac2: '#fda4af', label: '💘 San Valentín (Corazones + rojo)' },
  azul:          { ac: '#3b82f6', ac2: '#60a5fa', label: '🔵 Azul profesional' },
  negro:         { ac: '#e2e8f0', ac2: '#94a3b8', label: '⚫ Negro elegante' },
  blanco:        { ac: '#b45309', ac2: '#92400e', label: '⚪ Claro / Blanco' },
  custom:        { ac: '#ffb703', ac2: '#fb8500', label: '🖼️ Personalizado (Imagen / GIF)' }
};

const FONT_PRESETS = {
  manrope:{label:'Manrope · Premium geométrica',body:"'Manrope',sans-serif",display:"'Manrope',sans-serif"},
  inter:{label:'Inter · Producto moderno',body:"'Inter',sans-serif",display:"'Inter',sans-serif"},
  jakarta:{label:'Plus Jakarta Sans · Suave',body:"'Plus Jakarta Sans',sans-serif",display:"'Plus Jakarta Sans',sans-serif"},
  syne:{label:'Syne · Branding expresivo',body:"'Manrope',sans-serif",display:"'Syne',sans-serif"},
  space:{label:'Space Grotesk · Tech',body:"'Inter',sans-serif",display:"'Space Grotesk',sans-serif"},
  playfair:{label:'Playfair Display · Editorial',body:"'Manrope',sans-serif",display:"'Playfair Display',serif"},
  outfit:{label:'Outfit · Contemporánea',body:"'Outfit',sans-serif",display:"'Outfit',sans-serif"},
  'dm-sans':{label:'DM Sans · Minimal',body:"'DM Sans',sans-serif",display:"'DM Sans',sans-serif"},
  bebas:{label:'Bebas Neue · Titulares de marca',body:"'Manrope',sans-serif",display:"'Bebas Neue',sans-serif"},
  cinzel:{label:'Cinzel · Lujo clásico',body:"'Manrope',sans-serif",display:"'Cinzel',serif"},
  orbitron:{label:'Orbitron · Futurista',body:"'Inter',sans-serif",display:"'Orbitron',sans-serif"},
  anton:{label:'Anton · Impacto',body:"'Manrope',sans-serif",display:"'Anton',sans-serif"},
  bungee:{label:'Bungee · Display contundente',body:"'Manrope',sans-serif",display:"'Bungee',sans-serif"}
};
function applyAdminDesignTokens(cfg = SETTINGS || {}) {
  const style = cfg.visual_style || 'glass', motion = cfg.motion_preset || 'subtle';
  const font = FONT_PRESETS[cfg.font_preset] || FONT_PRESETS.manrope;
  const displayFont = FONT_PRESETS[cfg.font_display] || font;
  document.body.className = document.body.className.replace(/\bdp-style-[a-z0-9-]+\b/g,'').replace(/\bdp-motion-[a-z0-9-]+\b/g,'').replace(/\btheme-(motion|buttons|cards|background|tables|charts)-[a-z0-9-]+\b/g,'').trim();
  if (style && style !== 'glass') document.body.classList.add('dp-style-' + style);
  document.body.classList.add('dp-motion-' + motion);
  document.body.classList.add('theme-motion-' + (cfg.transition_speed || 'normal'));
  document.body.classList.add('theme-buttons-' + (cfg.button_style || 'theme'));
  document.body.classList.add('theme-cards-' + (cfg.card_style || 'theme'));
  document.body.classList.add('theme-background-' + (cfg.background_style || 'ambient'));
  document.body.classList.add('theme-tables-' + (cfg.table_style || 'clean'));
  document.body.classList.add('theme-charts-' + (cfg.chart_style || 'minimal'));
  ['--font-body','--font-display','--font-oversized','--font-mono'].forEach((key) => {
    const value = key === '--font-body' ? font.body :
      key === '--font-display' || key === '--font-oversized' ? displayFont.display :
      "'JetBrains Mono',ui-monospace,monospace";
    document.documentElement.style.setProperty(key,value);
    document.body.style.setProperty(key,value);
  });
}

const PAYMENT_TYPES = [
  {code: 'pago_movil', label: 'Pago Móvil (Venezuela)', currency: 'VES'},
  {code: 'transferencia', label: 'Transferencia Bancaria', currency: 'VES'},
  {code: 'zelle', label: 'Zelle', currency: 'USD'},
  {code: 'binance', label: 'Binance / USDT', currency: 'USDT'},
  {code: 'internacional', label: 'Otro país / Moneda (COP, PEN, MXN, EUR...)', currency: 'OTHER'}
];

let RID = null, FLT = 'pendiente', METHOD_FLT = 'ALL', VIEW = 'home', SETTINGS = null, RAFFLES_CACHE = [];
let ADMIN_PERMISSIONS = new Set();
function applyAdminPermissions(){document.querySelectorAll('[data-permission]').forEach(el=>{const allowed=ADMIN_PERMISSIONS.has(el.dataset.permission);el.hidden=!allowed;el.setAttribute('aria-hidden',String(!allowed));});}
let FX_TIMER = null, CHAR_TIMER = null;

function applyThemeAndFx(override = null) {
  let cfg = override ? {...SETTINGS, ...override} : SETTINGS;
  if (window.applyRifasThemeBundle && cfg) cfg = window.applyRifasThemeBundle(cfg);
  if (window.applyRifasThemeDOM && cfg) window.applyRifasThemeDOM(cfg);
  const theme = cfg?.theme || 'default';
  const animBg = cfg?.animated_bg !== false;

  // Limpiar primero las clases heredadas; después aplicar los tokens del perfil activo.
  document.body.className = document.body.className.replace(/\btheme-[a-z0-9-]+\b/g, '').trim();
  applyAdminDesignTokens(cfg);
  if (theme && theme !== 'default') document.body.classList.add('theme-' + theme);
  document.body.classList.toggle('no-anim', !animBg);

  if (cfg?.custom_bg_url) {
    document.body.style.setProperty('--custom-bg', `url("${cfg.custom_bg_url}")`);
    document.body.classList.add('has-custom-theme-background');
  } else {
    document.body.style.removeProperty('--custom-bg');
    document.body.classList.remove('has-custom-theme-background');
  }

  if (cfg?.primary_color) document.documentElement.style.setProperty('--ac', cfg.primary_color); document.body.style.setProperty('--ac', cfg.primary_color);
  if (cfg?.secondary_color) document.documentElement.style.setProperty('--ac2', cfg.secondary_color); document.body.style.setProperty('--ac2', cfg.secondary_color);
  if (cfg?.theme_radius) document.documentElement.style.setProperty('--theme-radius', cfg.theme_radius); document.body.style.setProperty('--theme-radius', cfg.theme_radius); document.body.style.setProperty('--radius', cfg.theme_radius); document.body.style.setProperty('--card-radius', cfg.theme_radius);
  if (cfg?.theme_border) document.documentElement.style.setProperty('--theme-border', cfg.theme_border); document.body.style.setProperty('--theme-border', cfg.theme_border);
  if (cfg?.theme_shadow) document.documentElement.style.setProperty('--theme-shadow', cfg.theme_shadow); document.body.style.setProperty('--theme-shadow', cfg.theme_shadow);

  clearInterval(FX_TIMER);
  clearInterval(CHAR_TIMER);
  const layer = $('#fx-layer');
  if (!layer) return;
  layer.innerHTML = '';

  if (!animBg || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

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
    for (let i = 0; i < 6; i++) setTimeout(spawnParticle, i * 250);
    FX_TIMER = setInterval(spawnParticle, 1000);
  }
}
   
async function loadSettings() {
  try {
    const { data } = await sb
      .from('app_settings')
      .select('*')
      .eq('id', 1)
      .abortSignal(AbortSignal.timeout(4000))
      .maybeSingle();
    SETTINGS = data || { brand_name: BRAND || 'Rifas', theme: 'default', animated_bg: true, payment_methods: [] };
    const activeThemeProfile = SETTINGS.theme_library && SETTINGS.theme_library[SETTINGS.theme];
    if (activeThemeProfile && typeof activeThemeProfile === 'object') SETTINGS = {...SETTINGS, ...activeThemeProfile, theme: SETTINGS.theme};
  } catch (_) {
    SETTINGS = SETTINGS || { brand_name: BRAND || 'Rifas', theme: 'default', animated_bg: true, payment_methods: [] };
  }
  try { localStorage.setItem('app_settings_cache', JSON.stringify(SETTINGS)); } catch (_) {}
  applyThemeAndFx();
  document.title = (SETTINGS.brand_name || BRAND || 'Rifas') + ' · Admin';
}

async function start() {
  const app = $('#app');
  if (app) app.innerHTML = '<section class="card" role="status" aria-live="polite" style="max-width:520px;margin:10vh auto;text-align:center"><h2 style="justify-content:center">Cargando panel administrativo</h2><p class="mu">Verificando sesión y permisos de acceso…</p><div class="skeleton" style="height:8px;border-radius:99px;margin-top:18px"></div></section>';
  try {
    const { data: authData, error: sessionError } = await sb.auth.getSession();
    if (sessionError) throw sessionError;
    const session = authData?.session;
    if (!session) return login();

    const { data: canEnter, error: permissionError } = await sb.rpc('has_admin_permission', { p_permission: 'dashboard.view' });
    if (permissionError) throw permissionError;
    if (canEnter !== true) {
      await sb.auth.signOut();
      return login('Esta cuenta no tiene permisos para acceder al panel.');
    }

    const { data: permissionRows, error: permissionsError } = await sb.rpc('admin_my_permissions');
    if (permissionsError) throw permissionsError;
    ADMIN_PERMISSIONS = new Set(Array.isArray(permissionRows) ? permissionRows : []);

    if (!window.__rifasPermissionObserver) {
      window.__rifasPermissionObserver = new MutationObserver(() => applyAdminPermissions());
      window.__rifasPermissionObserver.observe(document.body, { childList: true, subtree: true });
    }

    await loadSettings();
    await home();

    if (!window.__rifasAdminRealtime) {
      window.__rifasAdminRealtime = sb.channel('admin-live-orders')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
          if (VIEW === 'home' && $('#od')) {
            const cur = RAFFLES_CACHE.find(x => x.id == RID);
            orders(cur || null);
          } else if (VIEW === 'operations' && $('#main')) {
            renderOperationsCenter();
          }
        })
        .subscribe();
    }
  } catch (error) {
    console.error('[Rifas Admin] No se pudo iniciar el panel:', error);
    login(humanError(error, 'No se pudo cargar el panel. Revisa la conexión e inténtalo de nuevo.'));
  }
}

function login(errMsg = '') {
  $('#app').innerHTML = `<div class="card" style="max-width:440px;margin:clamp(28px,9vh,90px) auto">
    <h2>🔐 Panel del organizador</h2>
    <p class="mu">Ingresa con tu cuenta autorizada.</p>
    <input id="em" type="email" placeholder="Correo electrónico">
    <input id="pw" type="password" placeholder="Contraseña">
    <button class="ac" id="lg" style="width:100%;margin-top:12px;padding:14px">Entrar al panel</button>
    <p class="mu" id="er" style="color:#fda4af;margin-top:12px;font-weight:700">${esc(errMsg)}</p>
  </div>`;
  $('#lg').onclick = async (e) => {
    const { error } = await sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value });
    if (error) {
      $('#er').textContent = 'Correo o contraseña incorrectos';
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      burstConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);
      await start();
    }
  };
}

let HOME_BUSY = false;
async function renderOperationsCenter() {
  VIEW='operations';const host=$('#main');if(!host)return;
  host.innerHTML='<div class="card"><p class="mu">Actualizando centro de operaciones…</p></div>';
  const now=new Date(),dayStart=new Date(now.getFullYear(),now.getMonth(),now.getDate()).toISOString(),nowIso=now.toISOString();
  const count=async q=>{const r=await q;if(r.error)throw r.error;return Number(r.count||0);};
  try{
    const [all,pending,approved,cancelled,today,expired,recent]=await Promise.all([
      count(sb.from('orders').select('id',{count:'exact',head:true})),
      count(sb.from('orders').select('id',{count:'exact',head:true}).eq('status','pendiente')),
      count(sb.from('orders').select('id',{count:'exact',head:true}).eq('status','aprobado')),
      count(sb.from('orders').select('id',{count:'exact',head:true}).eq('status','cancelado')),
      count(sb.from('orders').select('id',{count:'exact',head:true}).gte('created_at',dayStart)),
      count(sb.from('orders').select('id',{count:'exact',head:true}).eq('status','pendiente').lt('expires_at',nowIso)),
      sb.from('orders').select('id,status,qty,created_at,raffle_id').order('created_at',{ascending:false}).limit(8)
    ]);
    if(recent.error)throw recent.error;
    const active=RAFFLES_CACHE.filter(r=>r.status==='activa'&&!r.paused).length;
    const paused=RAFFLES_CACHE.filter(r=>r.status==='activa'&&r.paused).length;
    const sold=RAFFLES_CACHE.reduce((n,r)=>n+Number(r.sold_count??r.sold??0),0);
    const reserved=RAFFLES_CACHE.reduce((n,r)=>n+Number(r.reserved_count||0),0);
    const raffleNames=new Map(RAFFLES_CACHE.map(r=>[r.id,r.title]));
    const alerts=[];
    if(pending)alerts.push({tone:'warn',title:pending+' pedido(s) esperando revisión',detail:'Revisa comprobantes y confirma pagos',tab:'pedidos'});
    if(expired)alerts.push({tone:'error',title:expired+' reserva(s) vencida(s)',detail:'Verifica la liberación automática de boletos',tab:'pedidos'});
    if(paused)alerts.push({tone:'warn',title:paused+' rifa(s) pausada(s)',detail:'Confirma si la pausa es intencional',tab:'rifas'});
    if(!alerts.length)alerts.push({tone:'ok',title:'Sin alertas operativas detectadas',detail:'No hay pedidos pendientes ni rifas pausadas según los datos consultados'});
    const label=v=>({pendiente:'Pendiente',aprobado:'Aprobado',cancelado:'Cancelado'}[v]||v||'—');
    host.innerHTML=`
      <section class="ops-intro"><div><span class="ops-eyebrow">PANEL DE CONTROL</span><h2>Centro de operaciones</h2><p class="mu">Resumen actualizado desde Supabase.</p></div><button class="mini-btn" id="ops-refresh">↻ Actualizar</button></section>
      <div class="ops-grid">
        <article class="ops-stat"><span>Rifas activas</span><strong>${active}</strong><small>${RAFFLES_CACHE.length} en total · ${paused} pausadas</small></article>
        <article class="ops-stat"><span>Pedidos registrados</span><strong>${all.toLocaleString('es-VE')}</strong><small>${today} creados hoy</small></article>
        <article class="ops-stat"><span>Por revisar</span><strong>${pending.toLocaleString('es-VE')}</strong><small>Comprobantes pendientes</small></article>
        <article class="ops-stat"><span>Pedidos aprobados</span><strong>${approved.toLocaleString('es-VE')}</strong><small>${cancelled} cancelados</small></article>
        <article class="ops-stat"><span>Boletos vendidos</span><strong>${sold.toLocaleString('es-VE')}</strong><small>${reserved.toLocaleString('es-VE')} reservados</small></article>
      </div>
      <div class="ops-columns">
        <section class="card ops-panel"><div class="row ops-panel-head"><h2>Alertas y tareas</h2><span class="mu">Estado operativo</span></div>
        ${alerts.map(a=>`<div class="ops-alert ${a.tone}"><span class="ops-dot"></span><div><b>${esc(a.title)}</b><p class="mu">${esc(a.detail)}</p></div>${a.tab?'<button class="mini-btn" data-ops-tab="'+a.tab+'">Abrir</button>':''}</div>`).join('')}</section>
        <section class="card ops-panel"><div class="row ops-panel-head"><h2>Actividad reciente</h2><span class="mu">Últimos 8 pedidos</span></div>
        ${(recent.data||[]).map(o=>`<div class="ops-activity"><div><b>${esc(label(o.status))}</b><span class="mu">${esc(raffleNames.get(o.raffle_id)||'Rifa')}</span></div><div class="ops-activity-meta"><b>${Number(o.qty||0).toLocaleString('es-VE')} boleto(s)</b><span class="mu">${new Date(o.created_at).toLocaleString('es-VE')}</span></div></div>`).join('')||'<p class="mu">Todavía no hay actividad registrada.</p>'}</section>
      </div><p class="ops-footnote">Vista de solo lectura. No aprueba pagos ni modifica reservas.</p>`;
    $('#ops-refresh')?.addEventListener('click',renderOperationsCenter);
    document.querySelectorAll('[data-ops-tab]').forEach(b=>b.addEventListener('click',()=>document.querySelector('[data-tab="'+b.dataset.opsTab+'"]')?.click()));
  }catch(error){
    host.innerHTML='<div class="card"><h2>No se pudo actualizar el centro</h2><p class="mu">'+esc(error?.message||'Error de consulta en Supabase')+'</p><button class="mini-btn" id="ops-retry">Reintentar</button></div>';
    $('#ops-retry')?.addEventListener('click',renderOperationsCenter);
  }
}

async function renderFinanceCenter(fromDate=null,toDate=null) {
  VIEW='finance';const host=$('#main');if(!host)return;
  const pad=n=>String(n).padStart(2,'0');
  const localDate=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const today=new Date(),startDefault=new Date(today);startDefault.setDate(today.getDate()-29);
  const from=fromDate||localDate(startDefault),to=toDate||localDate(today);
  const renderError=msg=>{host.innerHTML='<div class="card"><h2>No se pudo cargar el informe</h2><p class="mu">'+esc(msg)+'</p><button class="mini-btn" id="finance-retry">Reintentar</button></div>';$('#finance-retry')?.addEventListener('click',()=>renderFinanceCenter(from,to));};
  host.innerHTML='<div class="card"><p class="mu">Calculando métricas financieras…</p></div>';
  const fromTs=new Date(from+'T00:00:00'),toExclusive=new Date(to+'T00:00:00');toExclusive.setDate(toExclusive.getDate()+1);
  if(!Number.isFinite(fromTs.getTime())||!Number.isFinite(toExclusive.getTime())||fromTs>=toExclusive){renderError('Selecciona un rango de fechas válido.');return;}
  if(toExclusive-fromTs>366*24*60*60*1000){renderError('El rango máximo permitido es de 366 días.');return;}
  try{
    const {data,error}=await sb.rpc('admin_metrics_snapshot',{p_from:fromTs.toISOString(),p_to:toExclusive.toISOString()});
    if(error)throw error;
    const m=data||{},daily=Array.isArray(m.daily)?m.daily:[],methods=m.by_method&&typeof m.by_method==='object'?m.by_method:{};
    const maxGross=Math.max(1,...daily.map(d=>Number(d.gross_bs)||0));
    const methodRows=Object.entries(methods).sort((a,b)=>Number(b[1])-Number(a[1]));
    host.innerHTML=`
      <section class="ops-intro"><div><span class="ops-eyebrow">CONTROL FINANCIERO</span><h2>Finanzas y recaudación</h2><p class="mu">Solo incluye pedidos aprobados para calcular ingresos.</p></div><button class="mini-btn" id="finance-refresh">↻ Actualizar</button></section>
      <div class="card finance-filter"><div><label for="finance-from">Desde</label><input type="date" id="finance-from" value="${esc(from)}"></div><div><label for="finance-to">Hasta</label><input type="date" id="finance-to" value="${esc(to)}"></div><button class="ac" id="finance-apply">Aplicar período</button></div>
      <div class="ops-grid finance-grid">
        <article class="ops-stat"><span>Recaudación aprobada</span><strong>${bs(m.gross_bs||0)}</strong><small>En bolívares registrados</small></article>
        <article class="ops-stat"><span>Pedidos aprobados</span><strong>${Number(m.orders_approved||0).toLocaleString('es-VE')}</strong><small>${Number(m.orders_pending||0)} pendientes · ${Number(m.orders_cancelled||0)} cancelados</small></article>
        <article class="ops-stat"><span>Boletos confirmados</span><strong>${Number(m.approved_tickets||0).toLocaleString('es-VE')}</strong><small>Solo pedidos aprobados</small></article>
        <article class="ops-stat"><span>Compradores</span><strong>${Number(m.buyers_approved||0).toLocaleString('es-VE')}</strong><small>Identidades únicas con compra aprobada</small></article>
        <article class="ops-stat"><span>Pedidos totales</span><strong>${Number(m.orders_total||0).toLocaleString('es-VE')}</strong><small>Dentro del período seleccionado</small></article>
      </div>
      <div class="ops-columns">
        <section class="card ops-panel"><h2>Recaudación diaria</h2><p class="mu">Monto aprobado por día · Bs</p>
          ${daily.length?'<div class="finance-bars">'+daily.map(d=>'<div class="finance-bar-row"><span>'+new Date(d.date+'T12:00:00').toLocaleDateString('es-VE',{day:'2-digit',month:'short'})+'</span><div><i style="width:'+Math.max(2,Math.min(100,(Number(d.gross_bs||0)/maxGross)*100))+'%"></i></div><b>'+bs(d.gross_bs||0)+'</b></div>').join('')+'</div>':'<p class="mu">No hay operaciones en este período.</p>'}
        </section>
        <section class="card ops-panel"><h2>Pagos por método</h2><p class="mu">Pedidos aprobados agrupados por método</p>
          ${methodRows.length?methodRows.map(([name,total])=>'<div class="finance-method"><span>'+esc(name)+'</span><b>'+Number(total).toLocaleString('es-VE')+'</b></div>').join(''):'<p class="mu">Sin pagos aprobados en el período.</p>'}
        </section>
      </div>
      <p class="ops-footnote">Informe de lectura protegido por la autorización administrativa de Supabase. Los importes se suman desde amount_bs; no se convierten divisas ni se estiman comisiones.</p>`;
    const apply=()=>renderFinanceCenter($('#finance-from').value,$('#finance-to').value);
    $('#finance-apply')?.addEventListener('click',apply);$('#finance-refresh')?.addEventListener('click',apply);
  }catch(error){renderError(error?.message||'Error de consulta financiera.');}
}

async function home() {
  if (HOME_BUSY) return;
  HOME_BUSY = true;
  try {
    VIEW = 'home';
    const { data: rs, error: raffleError } = await sb.from('raffles').select('*').order('created_at', { ascending: false });
    if (raffleError) throw raffleError;
    RAFFLES_CACHE = Array.isArray(rs) ? rs : [];
    // sold_count se mantiene transaccionalmente en create_order/set_order_status.
    // Evitamos un COUNT + JOIN por cada rifa al abrir el panel.
    await Promise.all(RAFFLES_CACHE.map(async raffle => {
      raffle.sold = Number(raffle.sold_count ?? raffle.sold ?? 0);
      raffle.sold_count = raffle.sold;
      // Las reservas excluyen pedidos vencidos; conservamos la consulta exacta.
      const reservedRes = await sb.rpc('raffle_reserved', {r: raffle.id});
      raffle.reserved_count = reservedRes?.error
        ? (Number(raffle.reserved_count) || 0)
        : (Number(reservedRes.data) || 0);
    }));
    RID = (RID === 'ALL' || RAFFLES_CACHE.some(x => x.id == RID) ? RID : (RAFFLES_CACHE[0] && RAFFLES_CACHE[0].id)) || null;
    const activeCount = RAFFLES_CACHE.filter(x => x.status == 'activa' && !x.paused).length;

    $('#app').innerHTML = `
    <div class="row" style="margin-bottom:12px">
      <div style="flex:1">
        <h2>⚙️ Panel · ${esc((SETTINGS && SETTINGS.brand_name) || BRAND || 'Rifas')}</h2>
        <span class="mu">${activeCount} rifa(s) activa(s) visibles al público</span>
      </div>
      <button id="cfg" type="button" aria-label="Abrir configuración" title="Configuración de la plataforma" style="border-radius:14px;padding:10px 16px">⚙️ Configuración</button>
      <button id="so" style="border-radius:14px;padding:10px 16px">Salir</button>
    </div>

    <div class="admin-workspace">
      <nav class="tabs admin-nav" aria-label="Navegación administrativa">
        <button class="on" data-tab="operaciones">Centro</button><button data-tab="rifas">Rifas</button>
        <button data-tab="pedidos">Pedidos</button>
        <button data-tab="finanzas">Finanzas</button>
        <button data-tab="buscar">Compradores</button><button data-tab="notificaciones" data-permission="settings.manage">🔔 Notificaciones</button><button data-tab="accesos" data-permission="roles.manage">Accesos</button>
      </nav>
      <div id="main"></div>
    </div>`;

    $('#so').onclick = async () => { await sb.auth.signOut(); location.reload(); };
    $('#cfg').onclick = () => settingsView();
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
      document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
      if (b.dataset.tab === 'operaciones') {
        renderOperationsCenter();
      } else if (b.dataset.tab === 'rifas') {
  if (RID === 'ALL' || !RAFFLES_CACHE.some(x => x.id == RID)) {
    RID = (RAFFLES_CACHE[0] && RAFFLES_CACHE[0].id) || null;
  }
  renderRaffles(RAFFLES_CACHE);
      }
      else if (b.dataset.tab === 'pedidos') {
        VIEW = 'home';
        $('#main').innerHTML = `
          <div class="card" style="padding:16px">
            <label>Ver pedidos de</label>
            <select id="ord-raffle" style="margin:0">
              <option value="ALL">Todas las rifas (historial unificado)</option>
              ${RAFFLES_CACHE.map(x => '<option value="' + x.id + '">' + (x.status == 'activa' ? (x.paused ? 'P ' : 'OK ') : 'X ') + esc(x.title) + '</option>').join('')}
            </select>
          </div>
          <div id="od"></div>`;
        const goOrd = () => {
          const v = $('#ord-raffle')?.value || 'ALL';
          RID = v;
          if (v === 'ALL') orders(null);
          else {
            const cur = RAFFLES_CACHE.find(x => x.id == v);
            if (cur) orders(cur);
            else $('#od').innerHTML = '<div class="card"><p class="mu">Rifa no encontrada.</p></div>';
          }
        };
        $('#ord-raffle').onchange = goOrd;
        goOrd();
      } else if (b.dataset.tab === 'finanzas') {
        renderFinanceCenter();
      } else if (b.dataset.tab === 'buscar') {
        renderBuyerSearch();
      } else if (b.dataset.tab === 'notificaciones') {
        renderPushCenter();
      } else if (b.dataset.tab === 'accesos') {
        renderAccessCenter();
      }
    });
    applyAdminPermissions();
    renderOperationsCenter();
  } finally {
    HOME_BUSY = false;
  }
}


async function offerRaffleReleaseNotification(raffle){
  if(!raffle||!ADMIN_PERMISSIONS.has('settings.manage'))return;
  const title=String(raffle.title||'Nueva rifa disponible').trim().slice(0,80);
  const body=`¡Ya está disponible ${title}! Entra ahora y elige tus boletos.`.slice(0,240);
  if(!confirm(`La rifa “${title}” ya está publicada. ¿Quieres avisar ahora a las personas que aceptaron recibir notificaciones?`))return;
  try{
    const {data,error}=await sb.functions.invoke('push-dispatch',{body:{action:'send',title:'¡Nueva rifa disponible!',body,url:'/'}});
    if(error||!data?.ok)throw new Error(data?.error||error?.message||'No se pudo enviar el aviso.');
    const sent=Number(data.acceptedByPushServices||0),attempted=Number(data.attempted||0);
    if(!attempted)toast('La rifa está publicada, pero todavía no hay dispositivos suscritos.');
    else toast(`Aviso enviado al servicio push: ${sent} de ${attempted} intentos aceptados.`);
  }catch(error){toast('La rifa se publicó, pero el aviso no se pudo enviar: '+(error?.message||'error'));}
}

async function renderPushCenter(){
  if (!ADMIN_PERMISSIONS.has('settings.manage')) {
    toast('No tienes permiso para enviar notificaciones.', 'error');
    return;
  }
  VIEW='notifications';
  const host=$('#main');
  if(!host)return;
  host.innerHTML=`
    <section class="ops-intro">
      <div><span class="ops-eyebrow">COMUNICACIÓN DIRECTA</span><h2>Notificaciones push</h2>
      <p class="mu">Envía avisos reales al navegador o dispositivo de las personas que aceptaron recibirlos.</p></div>
    </section>
    <div class="card" style="max-width:760px">
      <h2>🔔 Crear y enviar notificación</h2>
      <p class="mu">El mensaje llegará como una notificación del dispositivo. Solo se contactarán los dispositivos suscritos; no se revelan datos personales.</p>
      <label for="push-title">Título</label>
      <input id="push-title" maxlength="80" placeholder="¡Nueva rifa disponible!">
      <label for="push-body">Mensaje</label>
      <textarea id="push-body" rows="4" maxlength="240" placeholder="Ya puedes participar. Entra y elige tus boletos."></textarea>
      <label for="push-url">Página que se abrirá al tocar la notificación</label>
      <input id="push-url" type="url" placeholder="/">
      <button class="ac" id="push-send" type="button" style="width:100%;padding:15px;border-radius:14px;margin-top:14px">Enviar notificación</button>
      <p class="mu" id="push-result" role="status" aria-live="polite" style="margin-top:12px"></p>
    </div>
    <div class="card" style="max-width:760px">
      <h2>Cómo funciona</h2>
      <p class="mu">Los visitantes deben activar la campanita y aceptar el permiso del navegador. Después, desde aquí puedes redactar el aviso y pulsar Enviar. Los dispositivos sin suscripción no reciben el mensaje.</p>
    </div>`;
  $('#push-send')?.addEventListener('click',async()=>{
    const button=$('#push-send'),output=$('#push-result');
    const title=$('#push-title').value.trim(),body=$('#push-body').value.trim(),url=$('#push-url').value.trim()||'/';
    if(!title||!body){output.textContent='Escribe el título y el mensaje antes de enviar.';return;}
    if(!confirm('¿Enviar esta notificación a todos los dispositivos suscritos?'))return;
    button.disabled=true;output.textContent='Enviando notificaciones…';
    try{
      const {data,error}=await sb.functions.invoke('push-dispatch',{body:{action:'send',title,body,url}});
      if(error||!data?.ok)throw new Error(data?.error||error?.message||'No se pudo completar el envío.');
      output.textContent=`Envío procesado: ${Number(data.acceptedByPushServices||0)} aceptadas por el servicio push y ${Number(data.failed||0)} fallidas. Intentos: ${Number(data.attempted||0)}.`;
      $('#push-title').value='';$('#push-body').value='';
    }catch(error){output.textContent=error?.message||'Error al enviar.';}
    finally{button.disabled=false;}
  });
}

async function renderAccessCenter(){
  VIEW='access';const host=$('#main');if(!host)return;
  host.innerHTML='<div class="card"><p class="mu">Cargando matriz de roles y permisos…</p></div>';
  try{
    const {data,error}=await sb.rpc('admin_access_snapshot');if(error)throw error;
    const roles=(data?.roles||[]).filter(r=>r.key!=='owner');
    const users=data?.users||[];
    host.innerHTML=`
      <section class="ops-intro"><div><span class="ops-eyebrow">CONTROL DE IDENTIDAD</span><h2>Roles y permisos</h2><p class="mu">Acceso por módulo, con validación en Supabase y registro de asignaciones</p></div><button class="mini-btn" id="access-refresh">↻ Actualizar</button></section>
      <div class="card">
        <h2>Asignar acceso a un usuario existente</h2>
        <p class="mu">El usuario debe haberse registrado previamente en la autenticación de Supabase. El rol propietario no se puede asignar desde este formulario.</p>
        <label for="access-user-id">UUID del usuario</label><input id="access-user-id" autocomplete="off" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx">
        <label for="access-role">Rol</label><select id="access-role">${roles.map(r=>'<option value="'+esc(r.key)+'">'+esc(r.label)+'</option>').join('')}</select>
        <button class="ac" id="access-assign">Asignar rol</button><p class="mu" id="access-msg" aria-live="polite"></p>
      </div>
      <div class="card"><h2>Personal con acceso</h2>
        ${users.length?users.map(u=>'<div class="pay-card"><div class="row" style="justify-content:space-between"><b>'+esc(u.email||u.user_id)+'</b><span class="active-pill">'+esc((u.roles||[]).join(', '))+'</span></div><div class="mu" style="font-size:.76rem;word-break:break-all">'+esc(u.user_id)+'</div>'+((u.roles||[]).includes('owner')?'':'<button class="mini-btn no access-revoke" data-user-id="'+esc(u.user_id)+'" style="margin-top:10px">Revocar acceso</button>')+'</div>').join(''):'<p class="mu">No hay usuarios asignados todavía.</p>'}
      </div>
      <div class="card"><h2>Matriz de permisos por rol</h2>
        ${roles.map(r=>'<details class="pay-card"><summary><b>'+esc(r.label)+'</b><span class="mu"> · '+(r.permissions||[]).length+' permisos activos</span></summary><p class="mu">'+esc(r.description||'')+'</p><div class="g2" style="margin-top:10px">'+(data?.permissions_catalog||[]).map(p=>'<label class="chk-row" style="margin:4px 0"><input type="checkbox" data-role-permission="'+esc(r.key)+'" value="'+esc(p.key)+'" '+((r.permissions||[]).includes(p.key)?'checked':'')+'><span><b>'+esc(p.label)+'</b><small class="mu" style="display:block">'+esc(p.key)+'</small></span></label>').join('')+'</div><button class="mini-btn ac role-permissions-save" data-role="'+esc(r.key)+'" style="margin-top:10px">Guardar permisos de '+esc(r.label)+'</button></details>').join('')}
      </div>
      <div class="card"><h2>Historial de cambios de acceso</h2>${(data?.audit||[]).concat(data?.permission_audit||[]).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,20).map(a=>'<div class="hist-item"><b>'+esc(a.role_key||'Asignación de rol')+'</b><div class="mu">'+esc((a.previous_roles||a.previous_permissions||[]).join(', ')||'Sin permisos previos')+' → '+esc((a.new_roles||a.new_permissions||[]).join(', ')||'Acceso revocado')+'</div><small class="mu">'+esc(new Date(a.created_at).toLocaleString('es-VE'))+'</small></div>').join('')||'<p class="mu">Todavía no hay cambios registrados.</p>'}</div>`;
    $('#access-refresh')?.addEventListener('click',renderAccessCenter);
    document.querySelectorAll('.role-permissions-save').forEach(btn=>btn.addEventListener('click',async()=>{
      const role=btn.dataset.role,permissions=[...document.querySelectorAll('[data-role-permission="'+role+'"]:checked')].map(el=>el.value);
      btn.disabled=true;
      try{const {error}=await sb.rpc('admin_update_role_permissions',{p_role_key:role,p_permissions:permissions});if(error)throw error;await renderAccessCenter();}
      catch(e){const msg=$('#access-msg');if(msg)msg.textContent=e?.message||'No se pudieron guardar los permisos.';btn.disabled=false;}
    }));
    document.querySelectorAll('.access-revoke').forEach(btn=>btn.addEventListener('click',async()=>{
      if(!confirm('¿Revocar todos los roles de este usuario?'))return;
      btn.disabled=true;
      try{const {error}=await sb.rpc('admin_revoke_user_access',{p_user_id:btn.dataset.userId});if(error)throw error;await renderAccessCenter();}
      catch(e){const msg=$('#access-msg');if(msg)msg.textContent=e?.message||'No se pudo revocar el acceso.';btn.disabled=false;}
    }));
    $('#access-assign')?.addEventListener('click',async()=>{
      const id=$('#access-user-id').value.trim(),role=$('#access-role').value,msg=$('#access-msg'),btn=$('#access-assign');
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)){msg.textContent='Introduce un UUID válido.';return;}
      btn.disabled=true;msg.textContent='Guardando asignación…';
      try{const {data,error}=await sb.rpc('admin_set_user_role',{p_user_id:id,p_role_key:role});if(error)throw error;msg.textContent='Acceso asignado correctamente a '+(data?.email||id)+'.';await renderAccessCenter();}
      catch(e){msg.textContent=e?.message||'No se pudo asignar el rol.';}
      finally{btn.disabled=false;}
    });
  }catch(e){host.innerHTML='<div class="card"><h2>No se pudo cargar el control de accesos</h2><p class="mu">'+esc(e?.message||'Error de autorización')+'</p><button class="mini-btn" id="access-retry">Reintentar</button></div>';$('#access-retry')?.addEventListener('click',renderAccessCenter);}
}

function renderBuyerSearch() {
  VIEW = 'buscar';
  $('#main').innerHTML = `
  <div class="card">
    <h2>🔎 Búsqueda global de participantes</h2>
    <p class="mu" style="margin-bottom:12px">Busca por número de boleto, nombre, cédula, teléfono, correo o referencia.</p>
    <div class="row">
      <input id="bq-input" placeholder="Ej: 0333, V-24551789, María, REF-8821" style="flex:1;margin:0">
      <button class="ac" id="bq-btn" style="padding:14px 20px;border-radius:14px;font-size:1rem">Buscar</button>
    </div>
    <div id="bq-results" style="margin-top:16px"></div>
  </div>`;

  const run = async (e) => {
    const q = ($('#bq-input').value || '').trim();
    const box = $('#bq-results');
    if (!q) { box.innerHTML = '<p class="mu">Escribe un criterio para buscar.</p>'; return; }
    box.innerHTML = '<p class="mu">Buscando en rifas vigentes…</p>';
    const {data, error} = await sb.rpc('admin_search_buyers', {p_query: q});
    if (error) { box.innerHTML = `<p class="mu" style="color:#fda4af">${esc(error.message)}</p>`; return; }
    const rows = Array.isArray(data) ? data : [];
    if (!rows.length) { box.innerHTML = '<p class="mu">No se encontraron registros.</p>'; return; }

    const grouped = new Map();
    rows.forEach(item => {
      const key = (item.cedula || item.name || item.order_id).toLowerCase();
      if (!grouped.has(key)) {
        grouped.set(key, {name: item.name, cedula: item.cedula, phone: item.phone, email: item.email, items: []});
      }
      grouped.get(key).items.push(item);
    });

    box.innerHTML = Array.from(grouped.values()).map(person => `
      <div class="card" style="margin:10px 0;padding:16px">
        <div class="row" style="justify-content:space-between">
          <div>
            <b style="font-size:1.05rem">${esc(person.name)}</b> <span class="mu">· ${esc(person.cedula || 'Sin cédula')}</span>
            <div class="mu" style="margin-top:4px">${esc(person.phone || '')}${person.email ? ` · ${esc(person.email)}` : ''}</div>
          </div>
          <span class="active-pill">${person.items.length} pedido(s)</span>
        </div>
        ${person.items.map(o => {
          const nums = Array.isArray(o.nums) ? o.nums.map(n => fmtNum(n, o.raffle_total)) : [];
          const amtText = (o.currency && o.currency !== 'VES' && Number(o.amount_currency) > 0)
            ? `${Number(o.amount_currency).toFixed(2)} ${esc(o.currency)} (${bs(o.amount_bs)})`
            : bs(o.amount_bs);
          return `<div class="pay-card" style="margin:10px 0 0">
            <div class="row" style="justify-content:space-between">
              <b>${esc(o.raffle_title)} <span class="mu">(${esc(o.raffle_status)})</span></b>
              <span class="st ${esc(o.status)}">${esc(o.status)}</span>
            </div>
            <div class="mu" style="margin-top:6px">${o.qty} boleto(s) · ${amtText} · Método: <b>${esc(o.method || '—')}</b> · Ref: <b>${esc(o.ref || '—')}</b></div>
            <div class="mu" style="margin-top:2px">${new Date(o.created_at).toLocaleString('es-VE')}</div>
            ${o.cancel_reason ? `<div style="color:#fda4af;font-size:.85rem;margin-top:6px;font-weight:600">Motivo: ${esc(o.cancel_reason)}</div>` : ''}
            ${nums.length ? `<div class="nums" style="margin-top:8px">${nums.map(n => `<span>${n}</span>`).join('')}</div>` : ''}
          </div>`;
        }).join('')}
      </div>`).join('');
  };

  $('#bq-btn').onclick = run;
  $('#bq-input').onkeydown = e => { if (e.key === 'Enter') run(); };
}

function renderRaffles(list) {
  VIEW = 'home';
  const r = list.find(x => x.id == RID);
  $('#main').innerHTML = `
  <div class="card">
    <div class="row">
      <select id="sel" style="flex:1;margin:0;padding:14px">${list.length ? list.map(x => `<option value="${x.id}" ${x.id == RID ? 'selected' : ''}>${x.status == 'activa' ? (x.paused ? '⏸️' : '🟢') : '🔴'} ${esc(x.title)}</option>`).join('') : '<option>Sin rifas aún</option>'}</select>
      <button class="ac" id="nw" data-permission="raffles.manage" style="padding:14px 20px;border-radius:14px">+ Nueva</button>
    </div>
    <div id="ed" style="margin-top:16px"></div>
  </div>
  <div id="od"></div>`;

    $('#sel').onchange = e => { RID = e.target.value; renderRaffles(RAFFLES_CACHE); };
  $('#nw').onclick = () => form(null);

  if (!r) { form(null); return; }

  sb.rpc('raffle_sold', {r: r.id}).then(async ({data: sold}) => {
    sold = sold || 0;
    const pct = Math.min(100, sold / r.total * 100).toFixed(1);
    const {data: allOrd} = await sb.from('orders').select('status,amount_bs,amount_currency,currency,qty').eq('raffle_id', r.id);
    const pendCnt = (allOrd || []).filter(o => o.status == 'pendiente').length;
    const approved = (allOrd || []).filter(o => o.status == 'aprobado');
    const approvedBs = approved.reduce((a, b) => a + Number(b.amount_bs || 0), 0);
    const approvedUsdEq = approved.reduce((a, b) => a + (Number(b.qty || 0) * Number(r.price_usd || 0)), 0);

    let statusHtml = '';
    if (r.status === 'finalizada') statusHtml = `<span class="closed-pill">■ FINALIZADA</span>`;
    else if (r.paused) statusHtml = `<span class="paused-pill">⏸️ PAUSADA</span>`;
    else statusHtml = `<span class="active-pill">● ABIERTA</span>`;

    $('#ed').innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:12px">
      ${statusHtml}
      <span class="mu" style="font-weight:600">Límites: <b>${r.min_qty} – ${r.max_qty || 100}</b></span>
    </div>
    <div class="g4">
      <div class="stat"><b>${sold.toLocaleString()} / ${r.total.toLocaleString()}</b><span>Vendidos (${pct}%)</span></div>
      <div class="stat"><b>${bs(approvedBs)}</b><span>Recaudado Bs</span></div>
      <div class="stat"><b>$${approvedUsdEq.toFixed(2)}</b><span>Equiv. USD</span></div>
      <div class="stat"><b>${pendCnt}</b><span>Por revisar</span></div>
    </div>

    <div class="row" style="margin-top:14px">
      <button id="ev" data-permission="raffles.manage" style="flex:1;padding:14px;border-radius:14px">✏️ Editar</button>
      ${r.status === 'activa' ? `
        <button id="pause" data-permission="raffles.manage" class="warn" style="flex:1;padding:14px;border-radius:14px">${r.paused ? '▶️ Reanudar' : '⏸️ Pausar'}</button>
        <button id="close" data-permission="draws.manage" class="no" style="flex:1;padding:14px;border-radius:14px">🔒 Sortear / Cerrar</button>
      ` : `
        <button id="open" data-permission="raffles.manage" class="ok" style="flex:1;padding:14px;border-radius:14px">🔓 Reabrir</button>
      `}
      <button id="expcsv" data-permission="reports.read" title="Exportar pedidos aprobados a Excel/CSV" style="padding:14px;border-radius:14px">📥 CSV</button>
    </div>

    <div class="row" style="margin-top:14px">
      <input id="wn" inputmode="numeric" placeholder="Auditar boleto (${ticketDigits(r.total)} dígitos, ej: ${fmtNum(Math.floor((r.total - 1) / 3), r.total)})" style="flex:1;margin:0;padding:14px" autocomplete="off">
      <button id="wb" data-permission="tickets.read" style="padding:14px 20px;border-radius:14px">🔍 Auditar</button>
    </div>
    <div id="wr" style="margin-top:12px"></div>

    <div class="card danger-zone" style="margin-top:20px;padding:16px;border-radius:16px">
      <b style="color:#fda4af;font-size:1.05rem">Zona peligrosa</b>
      <p class="mu" style="margin:8px 0 14px">Borrar esta rifa elimina pedidos, boletos, contador y bitácora asociada de forma permanente.</p>
      <button class="no" id="del" data-permission="raffles.manage" style="width:100%;padding:14px;border-radius:14px">🗑️ Borrar rifa definitivamente</button>
    </div>`;

    $('#ev').onclick = () => form(r);
    $('#pause') && ($('#pause').onclick = async () => {
      await sb.from('raffles').update({paused: !r.paused}).eq('id', r.id);
      home();
    });
    $('#close') && ($('#close').onclick = () => closeRaffle(r));
    $('#open') && ($('#open').onclick = async () => {
      if (!confirm('¿Reabrir esta rifa al público?')) return;
      const {error} = await sb.from('raffles').update({status: 'activa', paused: false}).eq('id', r.id);
      if (error) return toast('No se pudo reabrir la rifa: ' + error.message);
      await home();
      await offerRaffleReleaseNotification(r);
    });
    $('#expcsv').onclick = () => exportCsv(r);
    $('#wb').onclick = () => showTicketHistory(r);
    bindDigits($('#wn'), ticketDigits(r.total), t => { $('#wr').innerHTML = t ? `<p class="mu" style="color:#fda4af">${esc(t)}</p>` : ''; });
    $('#wn').onkeydown = e => { if (e.key === 'Enter') showTicketHistory(r); };
    $('#del').onclick = () => confirmDelete(r);
    orders(r);
  });
}

async function exportCsv(r) {
  toast('Generando archivo CSV…');
  const {data: ordersData,error: ordersError} = await sb.from('orders')
    .select('*').eq('raffle_id',r.id).order('created_at',{ascending:false}).limit(5000);
  if (ordersError) return toast('No se pudieron consultar los pedidos: ' + ordersError.message);
  if (!ordersData || !ordersData.length) return toast('No hay pedidos para exportar.');

  const ids = ordersData.map(o => o.id);
  const {data: ticketData,error: ticketError} = await sb.from('tickets')
    .select('raffle_id,order_id,num').eq('raffle_id',r.id).in('order_id',ids);
  if (ticketError) return toast('No se pudieron consultar los boletos: ' + ticketError.message);

  const byOrder = new Map();
  (ticketData || []).forEach(t => {
    if (!byOrder.has(t.order_id)) byOrder.set(t.order_id, []);
    byOrder.get(t.order_id).push(t);
  });

  const lines = [['Fecha','Estado','Nombre','Cedula','Telefono','Correo','Cantidad','Metodo','Moneda','Monto_Moneda','Monto_Bs','Referencia','Boletos'].join(',')];
  ordersData.forEach(o => {
    const nums = (byOrder.get(o.id) || []).map(t => fmtNum(t.num,r.total)).sort().join(' ');
    const cols = [
      new Date(o.created_at).toLocaleString('es-VE'),
      o.status,o.name,o.cedula,o.phone,o.email || '',o.qty,o.method,
      o.currency || 'VES',o.amount_currency || o.amount_bs,o.amount_bs,o.ref || '',nums
    ].map(v => '"' + String(v ?? '').replace(/"/g,'""') + '"');
    lines.push(cols.join(','));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'rifa-' + r.title.replace(/[^a-z0-9]/gi,'_').toLowerCase() + '.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

function closeRaffle(r) {
  let generatedHash = null;
  const modal = document.createElement('div');
  modal.className = 'modal-bg';
  modal.innerHTML = `<div class="modal">
    <h2>🔒 Finalizar y sortear rifa</h2>
    <p class="mu" style="margin-bottom:16px">Puedes ingresar el número ganador según la lotería oficial o generar un ganador criptográfico (CSPRNG) entre los boletos vendidos.</p>
    <label>Número ganador</label>
    <div class="row">
      <input id="wnum" inputmode="numeric" autocomplete="off" placeholder="${ticketDigits(r.total)} dígitos" style="flex:1;margin:0">
      <button type="button" class="ac" id="csprng-btn" data-permission="draws.manage" style="padding:12px 16px;border-radius:12px">🎲 Sortear</button>
    </div>
    <p id="wnum-err" class="mu" style="color:#fda4af;margin:6px 0;font-weight:600"></p>
    <div id="csprng-info" class="mu" style="margin-bottom:12px"></div>
    <label class="chk-row"><input type="checkbox" id="sw" ${r.show_winner !== false ? 'checked' : ''}><span>Mostrar boleto ganador al público</span></label>
    <label class="chk-row"><input type="checkbox" id="sh" ${r.show_public_history !== false ? 'checked' : ''}><span>Mostrar esta rifa en el historial público</span></label>
    <div class="row" style="margin-top:20px">
      <button id="cx" style="flex:1;padding:14px;border-radius:14px">Cancelar</button>
      <button class="no" id="ok" data-permission="draws.manage" style="flex:1;padding:14px;border-radius:14px">Finalizar ahora</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
  $('#cx').onclick = () => modal.remove();
  bindDigits($('#wnum'), ticketDigits(r.total), t => { $('#wnum-err').textContent = t; generatedHash = null; });

  $('#csprng-btn').onclick = async () => {
    const btn = $('#csprng-btn');
    btn.disabled = true;
    const {data, error} = await sb.rpc('draw_cryptographic_winner', {p_raffle_id: r.id, p_only_sold: true});
    btn.disabled = false;
    if (error || !data?.ok) {
      $('#wnum-err').textContent = error?.message || data?.error || 'No se pudo sortear.';
      return;
    }
    $('#wnum').value = fmtNum(data.winner_num, r.total);
    generatedHash = data.proof_hash;
    $('#wnum-err').textContent = '';
    $('#csprng-info').innerHTML = `✅ Seleccionado: <b>#${fmtNum(data.winner_num, r.total)}</b> (${esc(data.owner)})<br><span style="font-size:.74rem">Hash SHA-256: ${esc(data.proof_hash.slice(0, 24))}…</span>`;
    const rect = btn.getBoundingClientRect(); burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2);
  };

  $('#ok').onclick = async () => {
    const w = $('#wnum').value.trim(), d = ticketDigits(r.total);
    if (w !== '' && (!/^\d+$/.test(w) || w.length > d || +w >= r.total)) {
      $('#wnum-err').textContent = `Número ganador inválido: esta rifa usa ${d} dígitos (del ${fmtNum(0, r.total)} al ${fmtNum(r.total - 1, r.total)}).`;
      return;
    }
    if (!confirm(w === '' ? '¿Finalizar la rifa SIN número ganador?' : `¿Finalizar la rifa con ganador #${fmtNum(+w, r.total)}?`)) return;
    $('#ok').disabled = true;
    const {error} = await sb.from('raffles').update({
      status: 'finalizada',
      winner_num: w === '' ? null : +w,
      draw_proof_hash: generatedHash,
      show_winner: $('#sw').checked,
      show_public_history: $('#sh').checked
    }).eq('id', r.id);
    if (error) { $('#ok').disabled = false; $('#wnum-err').textContent = error.message; return; }
    modal.remove();
    for(let i=0; i<3; i++) setTimeout(() => burstConfetti(window.innerWidth/2, window.innerHeight/2), i*200);
    home();
  };
}

function confirmDelete(r) {
  const modal = document.createElement('div');
  modal.className = 'modal-bg';
  modal.innerHTML = `<div class="modal" style="border-color:#fb7185">
    <div style="text-align:center;font-size:3rem;margin-bottom:12px">⚠️</div>
    <h2 style="text-align:center;color:#fda4af;justify-content:center">¿Borrar definitivamente?</h2>
    <p class="mu" style="text-align:center;margin:16px 0">Vas a eliminar <b>${esc(r.title)}</b> y TODO lo relacionado:<br>• Pedidos<br>• Boletos y contador<br>• Historial de boletos<br><br>Esta acción <b>no se puede deshacer</b>.</p>
    <label style="text-align:center">Escribe <b>BORRAR</b> para confirmar</label>
    <input id="conf" placeholder="BORRAR" autocomplete="off" style="text-align:center;font-size:1.2rem;font-weight:900;letter-spacing:.1em">
    <div class="row" style="margin-top:20px">
      <button id="cx" style="flex:1;padding:14px;border-radius:14px">Cancelar</button>
      <button class="no" id="ok" data-permission="raffles.manage" style="flex:1;padding:14px;border-radius:14px" disabled>Eliminar para siempre</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
  const ok = $('#ok');
  $('#conf').oninput = e => { ok.disabled = e.target.value.trim().toUpperCase() !== 'BORRAR'; };
  $('#cx').onclick = () => modal.remove();
  ok.onclick = async () => {
    ok.disabled = true;
    ok.textContent = 'Borrando…';
    const {data, error} = await sb.rpc('delete_raffle_complete', {p_id: r.id});
    if (error || (data && data.ok === false)) {
      ok.disabled = false;
      ok.textContent = 'Eliminar para siempre';
      alert(error?.message || data?.error || 'No se pudo borrar. Revisa permisos en Supabase.');
      return;
    }
    RID = null;
    modal.remove();
    home();
  };
}

async function showTicketHistory(r) {
  const d = ticketDigits(r.total), raw = $('#wn').value.trim(), out = $('#wr');
  const fail = t => { out.innerHTML = `<p class="mu" style="color:#fda4af">${esc(t)}</p>`; };
  if (!raw) return fail(`Escribe un número de ${d} dígitos.`);
  if (!/^\d+$/.test(raw) || raw.length > d) return fail(`Esta rifa usa números de ${d} dígitos.`);
  const n = Number.parseInt(raw, 10);
  if (n >= r.total) return fail(`Número fuera de rango: esta rifa va del ${fmtNum(0, r.total)} al ${fmtNum(r.total - 1, r.total)}.`);
  $('#wn').value = fmtNum(n, r.total);
  $('#wr').innerHTML = '<p class="mu">Consultando auditoría…</p>';
  const {data, error} = await sb.rpc('ticket_status', {r: r.id, n});
  if (error || !data) {
    $('#wr').innerHTML = `<p class="mu" style="color:#fda4af">${esc(error?.message || 'Error al consultar.')}</p>`;
    return;
  }

  let html = `<div class="card" style="margin:0">`;
  if (data.free && (!data.history || data.history.length === 0)) {
    html += `<p style="color:#6ee7b7;font-weight:800;font-size:1.05rem">✅ Boleto #${fmtNum(n, r.total)} libre</p>
             <p class="mu" style="margin:6px 0 0">${esc(data.message || 'Nadie lo ha comprado ni reservado.')}</p>`;
  } else {
    const st = data.status || 'libre';
    html += `<div class="row" style="justify-content:space-between">
      <b style="font-size:1.05rem">Boleto #${fmtNum(n, r.total)}</b>
      <span class="st ${data.free ? 'cancelado' : st}">${data.free ? 'LIBRE' : st}</span>
    </div>`;
    if (data.name) {
      html += `<p style="margin:12px 0 4px"><b style="font-size:1rem">${esc(data.name)}</b> · ${esc(data.cedula || '')}</p>
               <p class="mu" style="margin:0">${esc(data.phone || '')}</p>`;
      if (data.cancel_reason) html += `<p style="color:#fda4af;font-size:.9rem;margin:8px 0 0;font-weight:600">Motivo: ${esc(data.cancel_reason)}</p>`;
    }
    if (data.free && data.order_id) {
      html += `<div class="row" style="margin-top:14px">
        <button class="ok" id="reassign-one" data-permission="tickets.manage" style="flex:1;padding:12px;border-radius:12px">♻️ Regenerar #${fmtNum(n, r.total)}</button>
        <button class="ac" id="reassign-batch" data-permission="tickets.manage" style="flex:1;padding:12px;border-radius:12px">📦 Regenerar lote</button>
      </div>`;
    }
  }

  if (data.history && data.history.length) {
    html += `<h2 style="margin-top:20px;font-size:1.05rem">📜 Bitácora inmutable</h2>`;
    data.history.forEach(h => {
      html += `<div class="hist-item ${esc(h.status)}">
        <div class="row" style="justify-content:space-between"><b>${esc(h.name)}</b><span class="st ${esc(h.status)}">${esc(h.status)}</span></div>
        <div class="mu" style="margin-top:4px">${esc(h.cedula || '')} · ${esc(h.phone || '')} · ${new Date(h.created_at).toLocaleString('es-VE')}</div>
        ${h.cancel_reason ? `<div style="color:#fda4af;font-size:.85rem;font-weight:600;margin-top:4px">Motivo: ${esc(h.cancel_reason)}</div>` : ''}
        ${h.ref ? `<div class="mu" style="margin-top:2px">Ref: ${esc(h.ref)}</div>` : ''}
      </div>`;
    });
  }
  html += `</div>`;
  $('#wr').innerHTML = html;

  const rOne = $('#reassign-one');
  if (rOne) rOne.onclick = async () => {
    if (!confirm(`¿Reasignar el boleto #${fmtNum(n, r.total)} y aprobar este pedido?`)) return;
    rOne.disabled = true;
    const {data: res} = await sb.rpc('reassign_cancelled_order', {p_order_id: data.order_id, p_preferred_num: n});
    toast(res?.ok ? res.message : (res?.error || 'No se pudo regenerar'));
    if(res?.ok) { const rect = rOne.getBoundingClientRect(); burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2); }
    showTicketHistory(r);
    orders(r);
  };

  const rBatch = $('#reassign-batch');
  if (rBatch) rBatch.onclick = async () => {
    if (!confirm('¿Regenerar todos los boletos libres de este pedido cancelado?')) return;
    rBatch.disabled = true;
    const {data: res} = await sb.rpc('reassign_cancelled_order', {p_order_id: data.order_id, p_preferred_num: null});
    toast(res?.ok ? res.message : (res?.error || 'No se pudo regenerar'));
    showTicketHistory(r);
    orders(r);
  };
}

function form(r) {
  VIEW = 'form';
  const cr = (r?.currency_rates && typeof r.currency_rates === 'object') ? r.currency_rates : {};
  const v = r || {
    title: '', description: '', payment_info: '', price_usd: 1, rate: 1,
    total: 10000, min_qty: 1, max_qty: 100, pick_mode: 'random', status: 'activa',
    show_pct: true, show_winner: true, show_public_history: true,
    image_url: '', draw_at: null, popular_qtys: [5, 10, 20], currency_rates: {}
  };
  $('#ed').innerHTML = `
  <button class="back" id="back">← Volver</button>
  <h2>${r ? '✏️ Editando: ' + esc(r.title) : '✨ Nueva rifa'}</h2>
  <label>Título del sorteo</label>
  <input id="t" value="${esc(v.title || '')}" placeholder="Ej: Gran Rifa Toyota Corolla">
  <label>Descripción / premios</label>
  <textarea id="d" rows="3" placeholder="Premios, condiciones, lotería...">${esc(v.description || '')}</textarea>
  <label>Datos de pago de respaldo (opcional)</label>
  <textarea id="pi" rows="2">${esc(v.payment_info || '')}</textarea>
  <div class="g2">
    <div><label>Precio base USD</label><input id="pu" type="number" step="0.01" value="${v.price_usd}"></div>
    <div><label>Tasa VES (Bs por $)</label><input id="rt" type="number" step="0.01" value="${v.rate}"></div>
    <div><label>Total boletos</label><input id="tt" type="number" value="${v.total}" ${r ? 'disabled' : ''}></div>
    <div><label>Mínimo por compra</label><input id="mq" type="number" min="1" value="${v.min_qty}"></div>
    <div><label>Máximo por compra</label><input id="mxq" type="number" min="1" value="${v.max_qty || 100}"></div>
    <div><label>Tasa COP (por $1 USD)</label><input id="rcop" type="number" step="0.01" value="${cr.COP || ''}" placeholder="Ej: 4200"></div>
    <div><label>Tasa PEN (por $1 USD)</label><input id="rpen" type="number" step="0.01" value="${cr.PEN || ''}" placeholder="Ej: 3.75"></div>
    <div><label>Tasa MXN (por $1 USD)</label><input id="rmxn" type="number" step="0.01" value="${cr.MXN || ''}" placeholder="Ej: 19.5"></div>
  </div>
  <label>Asignación de boletos</label>
  <select id="pm" ${r ? 'disabled' : ''}>
    <option value="random" ${v.pick_mode == 'random' ? 'selected' : ''}>Al azar (automático)</option>
    <option value="choose" ${v.pick_mode == 'choose' ? 'selected' : ''}>El comprador escoge</option>
  </select>
  <label>Fecha y hora del sorteo</label>
  <input id="dt" type="datetime-local" value="${v.draw_at ? new Date(new Date(v.draw_at) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ''}">
  <label>Botones de cantidad rápida (separados por coma)</label>
  <input id="qp" inputmode="numeric" autocomplete="off" value="${esc((v.qty_presets || []).join(', '))}" placeholder="Ej: 5, 10, 20, 50, 100">
  <div class="mu" id="qp-prev" style="margin-bottom:8px"></div>
  <button type="button" class="mini-btn" id="qp-sug" style="margin-bottom:14px">✨ Sugerir según el tamaño de la rifa</button>
  <label>¿Cuáles llevan la etiqueta POPULAR? (coma)</label>
  <input id="pq" value="${esc((v.popular_qtys || [5, 10, 20]).join(', '))}" placeholder="5, 10, 20">
  <label class="chk-row"><input type="checkbox" id="sp" ${v.show_pct !== false ? 'checked' : ''}><span>Mostrar % de vendido en página pública</span></label>
  <label class="chk-row"><input type="checkbox" id="sw" ${v.show_winner !== false ? 'checked' : ''}><span>Mostrar ganador cuando se finalice</span></label>
  <label class="chk-row"><input type="checkbox" id="sh" ${v.show_public_history !== false ? 'checked' : ''}><span>Incluir en historial público al finalizar</span></label>
  <label>Foto o GIF del premio (máx 8 MB)</label>
  <input id="im" type="file" accept="image/*" style="padding:10px">
  <div class="row" style="margin-top:16px">
    <button class="ac" id="sv" data-permission="raffles.manage" style="flex:1;padding:16px;border-radius:14px">💾 Guardar rifa</button>
    ${r ? '<button id="cn" style="padding:16px;border-radius:14px">Cancelar</button>' : ''}
  </div>
  <p class="mu" id="er" style="color:#fda4af;font-weight:700"></p>`;

  const refreshDesignPreview = () => {
    const controls = readThemeControls();
    const cfg = {...SETTINGS,theme:$('#th').value,
      theme_library:{...themeLibrary,[editingThemeKey]:{...(themeLibrary[editingThemeKey]||{}),...controls}},
      ...controls};
    applyThemeAndFx(cfg);
    const tag=$('#prev-font-tag'); if(tag) tag.textContent=FONT_PRESETS[cfg.font_preset]?.label || 'Manrope';
    const title=$('#prev-title'); if(title) title.style.fontFamily=FONT_PRESETS[cfg.font_display||cfg.font_preset]?.display || "'Manrope',sans-serif";
  };
  const themeSelect=$('#th');
  if(themeSelect) themeSelect.addEventListener('change',()=>{
    const previousKey = editingThemeKey;
    themeLibrary[previousKey] = {...(themeLibrary[previousKey]||{}), ...readThemeControls()};
    const nextKey = themeSelect.value;
    editingThemeKey = nextKey;
    if (!themeLibrary[nextKey]) {
      const preset = window.RIFAS_THEME_CATALOG?.[nextKey] || {};
      themeLibrary[nextKey] = {...themeBase, ...preset, bundle_version:2};
    }
    applyThemeControls(nextKey);
  });
  ['vstyle','fontp','fontd','motionp','soundp','pc','sc','abg','sfx','vibfx','cfx','mqfx','soundvol','hapticstrength','particledensity','transitionspeed','buttonstyle','cardstyle','backgroundstyle','adminlayout','adminshell','publiclayout','publicraffle','iconpack','iconstyle','typescale','density','navstyle','tablest','chartstyle'].forEach(id=>{
    const el=$('#'+id);if(el)el.addEventListener('change',()=>{refreshDesignPreview();});
  });
  applyThemeControls(s.theme||'default');
  $('#bgf')?.addEventListener('change',()=>{if($('#bgf').files?.length){$('#backgroundstyle').value='custom';refreshDesignPreview();}});

  $('#back').onclick = () => {
  applyThemeAndFx();
  if (RID === 'ALL' || !RAFFLES_CACHE.some(x => x.id == RID)) {
    RID = (RAFFLES_CACHE[0] && RAFFLES_CACHE[0].id) || null;
  }
  home();
};
  $('#cn') && ($('#cn').onclick = () => { applyThemeAndFx(); home(); });

  const totalNow = () => r ? r.total : Math.floor(+$('#tt').value) || 0;
  const tokens = id => $(id).value.split(/[\s,;]+/).filter(Boolean);
  const rangeNow = () => { const mn = Math.floor(+$('#mq').value) || 1, mx = Math.floor(+$('#mxq').value) || 100; return [mn, Math.min(mx, totalNow() || mx)]; };
  const splitPresets = () => { const [mn, mx] = rangeNow(), t = tokens('#qp'); const good = [...new Set(t.filter(x => /^\d+$/.test(x) && +x > mn && +x <= mx).map(Number))].sort((a, b) => a - b); return {mn, mx, good, bad: t.filter(x => !(/^\d+$/.test(x) && +x > mn && +x <= mx))}; };
  const updPrev = () => {
    const {mn, mx, good, bad} = splitPresets();
    $('#qp-prev').innerHTML = (good.length ? `En la página verán: <span class="nums">${[mn, ...good.slice(0, 5)].map(x => `<span>${x.toLocaleString('es-VE')}</span>`).join('')}</span> <span class="mu">(el mínimo siempre aparece primero)</span>` : 'Vacío: se mostrarán cantidades sugeridas automáticamente.')
      + (good.length > 5 ? `<br><span style="color:#fde68a;font-weight:600">Solo se muestran 5 además del mínimo.</span>` : '')
      + (bad.length ? `<br><span style="color:#fda4af;font-weight:600">Fuera de rango (${mn.toLocaleString('es-VE')} a ${mx.toLocaleString('es-VE')}): ${esc(bad.join(', '))}</span>` : '');
  };
  ['#mq', '#mxq', '#tt', '#qp'].forEach(id => $(id) && ($(id).oninput = updPrev));
  $('#qp-sug').onclick = () => {
    const [mn, mx] = rangeNow(), t = totalNow();
    $('#qp').value = (t >= 1e6 ? [10, 50, 100, 500, 1000] : t >= 1e5 ? [5, 10, 50, 100, 500] : t >= 1e4 ? [5, 10, 20, 50, 100] : [2, 5, 10, 20, 50]).filter(x => x > mn && x <= mx).join(', ');
    updPrev();
  };
  updPrev();

  $('#sv').onclick = async (e) => {
    const er = $('#er'); er.textContent = '';
    const fail = t => { er.textContent = '⚠️ ' + t; er.scrollIntoView({behavior: 'smooth', block: 'center'}); };
    const total = totalNow(), minQ = Math.floor(+$('#mq').value), maxQ = Math.floor(+$('#mxq').value);
    if (!$('#t').value.trim()) return fail('Escribe un título.');
    if (!(+$('#pu').value > 0)) return fail('El precio en USD debe ser mayor que 0.');
    if (!(+$('#rt').value > 0)) return fail('La tasa en Bs debe ser mayor que 0.');
    if (!r && (!Number.isInteger(total) || total < 10 || total > 10000000)) return fail('El total de boletos debe estar entre 10 y 10.000.000.');
    if (!(minQ >= 1)) return fail('El mínimo por compra debe ser al menos 1.');
    if (!(maxQ >= minQ)) return fail(`El máximo por compra (${maxQ || 0}) no puede ser menor que el mínimo (${minQ}).`);
    if (maxQ > total) return fail(`El máximo por compra (${maxQ.toLocaleString('es-VE')}) no puede superar el total de boletos (${total.toLocaleString('es-VE')}).`);
// ESCUDO ANTI-COLAPSO EN EL PANEL
if (maxQ > 10000) return fail(`Por seguridad del servidor, el máximo de compra permitido por transacción es de 10.000 boletos.`);
    const sp = splitPresets();
    if (sp.bad.length) return fail(`Estos botones están fuera del rango permitido (${minQ.toLocaleString('es-VE')} a ${maxQ.toLocaleString('es-VE')}): ${sp.bad.join(', ')}.`);
    if (sp.good.length > 5) return fail('Pon máximo 5 botones además del mínimo.');
    $('#sv').disabled = true;
    let img = v.image_url, f = $('#im').files[0];
if (f) {
  if (f.type == 'image/gif' && f.size > 8e6) { $('#sv').disabled = false; return $('#er').textContent = 'El GIF pesa más de 8 MB.'; }
  if (f.type != 'image/gif') f = await shrink(f);
  
  // AQUÍ ESTÁ LA CORRECCIÓN:
  const ext = f.name.split('.').pop(); 
  const p = `${Date.now()}-premio.${ext}`; 
  
  const u = await sb.storage.from('rifas').upload(p, f);
  if (u.error) { $('#sv').disabled = false; return $('#er').textContent = 'Error subiendo imagen. Revisa tu señal e intenta de nuevo.'; }
  img = sb.storage.from('rifas').getPublicUrl(p).data.publicUrl;
}
    const pq = tokens('#pq').filter(x => /^\d+$/.test(x) && +x > 0).map(Number);
    const ratesObj = {...cr, VES: +$('#rt').value || 1, USD: 1, USDT: 1};
    if (+$('#rcop').value > 0) ratesObj.COP = +$('#rcop').value;
    if (+$('#rpen').value > 0) ratesObj.PEN = +$('#rpen').value;
    if (+$('#rmxn').value > 0) ratesObj.MXN = +$('#rmxn').value;

    const row = {
      title: $('#t').value.trim(),
      description: $('#d').value,
      payment_info: $('#pi').value,
      price_usd: +$('#pu').value,
      rate: +$('#rt').value,
      min_qty: minQ,
      max_qty: maxQ,
      currency_rates: ratesObj,
      show_pct: $('#sp').checked,
      show_winner: $('#sw').checked,
      show_public_history: $('#sh').checked,
      qty_presets: sp.good,
      popular_qtys: pq,
      image_url: img,
      draw_at: $('#dt').value ? new Date($('#dt').value).toISOString() : null
    };
    if (!r) { row.total = Math.min(10000000, +$('#tt').value); row.pick_mode = $('#pm').value; row.status = 'activa'; }
    const q = r ? sb.from('raffles').update(row).eq('id', r.id) : sb.from('raffles').insert(row).select();
    const {data, error} = await q;
    if (error) { $('#sv').disabled = false; return $('#er').textContent = error.message; }
    if (!r && data) RID = data[0].id;
    toast('Rifa guardada exitosamente');
    const rect = e.target.getBoundingClientRect(); burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2);
    await home();
    if (!r && data?.[0]) await offerRaffleReleaseNotification(data[0]);
  };
}

async function shrink(f) {
  try {
    const b = await createImageBitmap(f), k = Math.min(1, 1280 / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    const bl = await new Promise(r => c.toBlob(r, 'image/webp', .82));
    return bl && bl.size < f.size ? new File([bl], 'img.webp', {type: 'image/webp'}) : f;
  } catch (e) { return f; }
}

async function orders(r) {
  const host = $('#od');
  if (!host) return;
  host.innerHTML = '<div class="card"><p class="mu">Cargando pedidos…</p></div>';

  // Las tablas particionadas no tienen relación FK PostgREST para embed.
  // Recuperamos pedidos, boletos y rifas por separado.
  let query = sb.from('orders').select('*')
    .eq('status', FLT).order('created_at', {ascending:false}).limit(100);
  if (r && r.id) query = query.eq('raffle_id', r.id);
  const result = await query;
  if (result.error) {
    host.innerHTML = '<div class="card"><p style="color:#fda4af">' + esc(result.error.message) + '</p></div>';
    return;
  }
  const rows = result.data || [];
  const ids = rows.map(o => o.id);
  const raffleIds = [...new Set(rows.map(o => o.raffle_id))];
  const [tr, rr] = await Promise.all([
    ids.length ? sb.from('tickets').select('raffle_id,order_id,num').in('raffle_id', raffleIds).in('order_id', ids) : Promise.resolve({data:[],error:null}),
    raffleIds.length ? sb.from('raffles').select('id,title,total').in('id', raffleIds) : Promise.resolve({data:[],error:null})
  ]);
  if (tr.error || rr.error) {
    host.innerHTML = '<div class="card"><p style="color:#fda4af">' + esc(tr.error?.message || rr.error?.message) + '</p></div>';
    return;
  }
  const byOrder = new Map();
  (tr.data || []).forEach(t => {
    if (!byOrder.has(t.order_id)) byOrder.set(t.order_id, []);
    byOrder.get(t.order_id).push(t);
  });
  const byRaffle = new Map((rr.data || []).map(x => [x.id,x]));
  rows.forEach(o => {
    o.tickets = byOrder.get(o.id) || [];
    o._raffle = byRaffle.get(o.raffle_id) || r || {title:'Rifa',total:10000};
  });

  const methods = [...new Set(rows.map(o => o.method).filter(Boolean))];
  if (METHOD_FLT !== 'ALL' && !methods.includes(METHOD_FLT)) METHOD_FLT = 'ALL';
  const filtered = METHOD_FLT === 'ALL' ? rows : rows.filter(o => o.method === METHOD_FLT);

  let html = '<div class="row" style="margin:14px 0">' +
    ['pendiente','aprobado','cancelado'].map(s => '<button class="' + (s === FLT ? 'ac' : '') + '" style="flex:1;text-transform:capitalize;padding:12px;border-radius:12px;font-size:.95rem" data-s="' + s + '">' + s + '</button>').join('') + '</div>';
  if (methods.length > 1) {
    html += '<div class="row" style="margin-bottom:14px"><span class="mu" style="font-weight:700">Filtrar método:</span><select id="mflt" style="width:auto;flex:1;margin:0;padding:10px 14px;border-radius:12px"><option value="ALL">Todos (' + rows.length + ')</option>' +
      methods.map(m => '<option value="' + esc(m) + '" ' + (METHOD_FLT === m ? 'selected' : '') + '>' + esc(m) + '</option>').join('') + '</select></div>';
  }
  html += filtered.map(o => {
    const wa = (o.phone || '').replace(/\D/g, '').replace(/^0/, '58');
    const nums = o.tickets.map(t => fmtNum(t.num, o._raffle.total)).sort();
    const amount = (o.currency && o.currency !== 'VES' && Number(o.amount_currency) > 0)
      ? Number(o.amount_currency).toFixed(2) + ' ' + esc(o.currency) + ' (' + bs(o.amount_bs) + ')' : bs(o.amount_bs);
    const msg = o.status === 'aprobado'
      ? '¡Hola ' + o.name + '! Tu pago para *' + o._raffle.title + '* fue APROBADO. Tus números son: ' + nums.join(', ')
      : 'Hola ' + o.name + ', te escribimos sobre tu pedido en *' + o._raffle.title + '* (Ref: ' + (o.ref || 'sin referencia') + ').';
    return '<div class="card order-card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b style="font-size:1.05rem">' + esc(o.name) + ' · ' + esc(o.cedula) + '</b><span class="st ' + esc(o.status) + '">' + esc(o.status) + '</span></div>' +
      '<div class="mu" style="font-weight:600">' + esc(o._raffle.title) + ' · ' + esc(o.phone) + ' · ' + esc(o.method || '') + ' · ' + new Date(o.created_at).toLocaleString('es-VE') + '</div>' +
      '<div style="margin:10px 0;font-size:.95rem"><b>' + o.qty + ' boleto(s)</b> · ' + amount + ' · Ref: <b style="color:var(--ac)">' + esc(o.ref || '—') + '</b></div>' +
      (nums.length ? '<div class="nums">' + nums.map(n => '<span>' + n + '</span>').join('') + '</div>' : '') +
      (o.cancel_reason ? '<p class="mu" style="color:#fda4af;font-weight:600;margin:8px 0 0">Motivo: ' + esc(o.cancel_reason) + '</p>' : '') +
      '<div class="row" style="margin-top:14px">' +
      (o.proof_url ? '<button data-p="' + esc(o.proof_url) + '" data-ref="' + esc(o.ref || '') + '" data-amt="' + esc(amount) + '" style="border-radius:10px">🧾 Comprobante</button>' : '') +
      '<a href="https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener" style="text-decoration:none"><button type="button" style="border-radius:10px">💬 WhatsApp</button></a>' +
      (o.status !== 'aprobado' ? '<button class="ok" data-permission="payments.review" data-a="' + o.id + '" style="border-radius:10px">✓ Aprobar</button>' : '') +
      (o.status !== 'cancelado' ? '<button class="no" data-permission="payments.review" data-c="' + o.id + '" style="border-radius:10px">✕ Cancelar</button>' : '') +
      (o.status === 'cancelado' ? '<button class="ac" data-permission="tickets.manage" data-regen="' + o.id + '" style="border-radius:10px">♻️ Regenerar libres</button>' : '') +
      (o.email && ['aprobado','cancelado'].includes(o.status) ? '<button data-email-retry="' + o.id + '" style="border-radius:10px">✉️ Reintentar correo</button>' : '') +
      '</div></div>';
  }).join('') || '<div class="card"><p class="mu" style="margin:0;text-align:center;padding:20px">No hay pedidos en esta categoría.</p></div>';
  host.innerHTML = html;

  document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { FLT=b.dataset.s; orders(r); });
  $('#mflt') && ($('#mflt').onchange = e => { METHOD_FLT=e.target.value; orders(r); });
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => openProof(b.dataset.p,b.dataset.ref,b.dataset.amt));
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
    b.disabled=true;
    const {error}=await sb.rpc('set_order_status',{oid:b.dataset.a,st:'aprobado'});
    if(error){b.disabled=false;return alert(error.message);}
    dispatchOrderEmail(b.dataset.a);
    toast('Pedido aprobado correctamente.');
    home();
  });
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = async () => {
    if(!confirm('¿Cancelar este pedido? Sus boletos quedan libres y el comprador verá el motivo.')) return;
    const reason=prompt('Motivo de la cancelación (el comprador lo verá):');
    if(reason===null) return;
    b.disabled=true;
    const {error}=await sb.rpc('set_order_status',{oid:b.dataset.c,st:'cancelado',reason});
    if(error){b.disabled=false;return alert(error.message);}
    dispatchOrderEmail(b.dataset.c);
    toast('Pedido cancelado y boletos liberados.');
    home();
  });
  document.querySelectorAll('[data-email-retry]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const {data,error} = await sb.functions.invoke('email-order-notification',{body:{order_id:b.dataset.emailRetry,retry:true}});
    b.disabled = false;
    if(error || !data?.ok) return alert(error?.message || data?.error || data?.message || 'No se pudo reenviar el correo.');
    toast(data.already_sent ? 'El correo ya consta como enviado.' : '✉️ Correo reenviado correctamente');
  });
  document.querySelectorAll('[data-regen]').forEach(b => b.onclick = async () => {
    if(!confirm('¿Regenerar los boletos libres de este pedido cancelado?')) return;
    b.disabled=true;
    const {data:res,error}=await sb.rpc('reassign_cancelled_order',{p_order_id:b.dataset.regen,p_preferred_num:null});
    if(error){b.disabled=false;return alert(error.message);}
    toast(res?.ok?res.message:(res?.error||'No se pudo regenerar')); home();
  });
}

async function openProof(path, ref = '', amt = '') {
  const {data} = await sb.storage.from('comprobantes').createSignedUrl(path, 300);
  if (!data?.signedUrl) return alert('No se pudo cargar el comprobante');
  let rot = 0;
  const modal = document.createElement('div');
  modal.className = 'modal-bg';
  modal.innerHTML = `<div class="modal" style="text-align:center">
    <div class="row" style="justify-content:space-between;margin-bottom:14px">
      <div style="text-align:left"><b style="font-size:1.1rem">Comprobante</b><div class="mu" style="font-weight:600">Ref: <b>${esc(ref || '—')}</b> · ${esc(amt)}</div></div>
      <div class="row">
        <button type="button" class="mini-btn" id="rot" style="border-radius:10px">↻ Rotar</button>
        <button id="cx" style="border-radius:10px">Cerrar</button>
      </div>
    </div>
    <div class="viewer-wrap">
      <img src="${data.signedUrl}" class="viewer-img" id="vimg" alt="Comprobante">
    </div>
    <p class="mu" style="margin-top:12px;font-weight:600">Toca la imagen para acercar / alejar</p>
  </div>`;
  document.body.appendChild(modal);
  $('#cx').onclick = () => modal.remove();
  modal.onclick = e => { if (e.target === modal) $('#cx').click(); };
  $('#vimg').onclick = () => $('#vimg').classList.toggle('zoomed');
  $('#rot').onclick = () => {
    rot = (rot + 90) % 360;
    $('#vimg').style.transform = `rotate(${rot}deg)`;
  };
}

async function settingsView() {
  if (!ADMIN_PERMISSIONS.has('settings.manage')) {
    toast('No tienes permiso para administrar la configuración.', 'error');
    return;
  }
  VIEW = 'settings';
  await loadSettings();
  const s = SETTINGS;
  const engagement = (s.engagement_config && typeof s.engagement_config === 'object' && !Array.isArray(s.engagement_config)) ? s.engagement_config : {};
  const methods = Array.isArray(s.payment_methods) ? JSON.parse(JSON.stringify(s.payment_methods)) : [];
  const themeLibrary = (s.theme_library && typeof s.theme_library === 'object' && !Array.isArray(s.theme_library)) ? JSON.parse(JSON.stringify(s.theme_library)) : {};
  let editingThemeKey = s.theme || 'default';
  const themeFields = ['visual_style','font_preset','font_display','font_interface','motion_preset','sound_profile','sound_fx','vibration_fx','animated_bg','cursor_fx','marquee_fx','primary_color','secondary_color','custom_bg_url','sound_volume','haptic_strength','particle_density','transition_speed','button_style','card_style','background_style','admin_layout','admin_shell','public_layout','public_raffle_layout','icon_pack','icon_style','type_scale','dashboard_density','navigation_style','table_style','chart_style'];
  const themeBase = {
    bundle_version:2,
    visual_style:'glass',font_preset:'manrope',font_display:'manrope',font_interface:'manrope',motion_preset:'subtle',sound_profile:'soft',
    sound_fx:true,vibration_fx:true,animated_bg:true,cursor_fx:true,marquee_fx:true,
    primary_color:'#ffb703',secondary_color:'#fb8500',
    custom_bg_url:null,sound_volume:0.18,haptic_strength:'soft',particle_density:'medium',
    transition_speed:'normal',button_style:'theme',card_style:'theme',background_style:'ambient',
    admin_layout:'bento',admin_shell:'sidebar',public_layout:'product',public_raffle_layout:'grid',
    icon_pack:'lucide',icon_style:'outline',type_scale:'balanced',dashboard_density:'comfortable',
    navigation_style:'segmented',table_style:'clean',chart_style:'minimal'
  };
  if (!themeLibrary[s.theme]) {
    const legacyProfile = {};
    themeFields.forEach(key => { if (s[key] !== undefined && s[key] !== null) legacyProfile[key] = s[key]; });
    themeLibrary[s.theme] = {...themeBase, ...legacyProfile};
  }
  const readThemeControls = () => ({
    bundle_version:2,
    visual_style:$('#vstyle').value,font_preset:$('#fontp').value,font_interface:$('#fontp').value,font_display:$('#fontd')?.value||$('#fontp').value,motion_preset:$('#motionp').value,
    sound_profile:$('#soundp').value,sound_fx:$('#sfx').checked,vibration_fx:$('#vibfx').checked,
    animated_bg:$('#abg').checked,cursor_fx:$('#cfx').checked,marquee_fx:$('#mqfx').checked,
    primary_color:$('#pc').value,secondary_color:$('#sc').value,
    custom_bg_url:Number(themeLibrary[editingThemeKey]?.bundle_version)===2 ? (themeLibrary[editingThemeKey]?.custom_bg_url ?? null) : (editingThemeKey===s.theme ? (themeLibrary[editingThemeKey]?.custom_bg_url ?? s.custom_bg_url ?? null) : null),
    sound_volume:Number($('#soundvol')?.value||18)/100,
    haptic_strength:$('#hapticstrength')?.value||'soft',
    particle_density:$('#particledensity')?.value||'medium',
    transition_speed:$('#transitionspeed')?.value||'normal',
    button_style:$('#buttonstyle')?.value||'theme',card_style:$('#cardstyle')?.value||'theme',
    background_style:$('#backgroundstyle')?.value||'ambient',
    admin_layout:$('#adminlayout')?.value||'bento',admin_shell:$('#adminshell')?.value||'sidebar',
    public_layout:$('#publiclayout')?.value||'product',public_raffle_layout:$('#publicraffle')?.value||'grid',
    icon_pack:$('#iconpack')?.value||'lucide',icon_style:$('#iconstyle')?.value||'outline',
    type_scale:$('#typescale')?.value||'balanced',dashboard_density:$('#density')?.value||'comfortable',
    navigation_style:$('#navstyle')?.value||'segmented',table_style:$('#tablest')?.value||'clean',
    chart_style:$('#chartstyle')?.value||'minimal'
  });
  const applyThemeControls = (key) => {
    const preset=window.RIFAS_THEME_CATALOG?.[key]||{};
    const savedProfile=themeLibrary[key];
    const profile={...themeBase,...preset,...(savedProfile && Number(savedProfile.bundle_version)===2 ? savedProfile : (key===s.theme && savedProfile?.custom_bg_url ? {custom_bg_url:savedProfile.custom_bg_url} : {}))};
    $('#vstyle').value=profile.visual_style;$('#fontp').value=profile.font_interface||profile.font_preset;
    if($('#fontd'))$('#fontd').value=profile.font_display||profile.font_preset;
    $('#motionp').value=profile.motion_preset;$('#soundp').value=profile.sound_profile;
    $('#sfx').checked=profile.sound_fx!==false;$('#vibfx').checked=profile.vibration_fx!==false;
    $('#abg').checked=profile.animated_bg!==false;$('#cfx').checked=profile.cursor_fx!==false;
    $('#mqfx').checked=profile.marquee_fx!==false;$('#pc').value=profile.primary_color;
    $('#sc').value=profile.secondary_color;
    if($('#soundvol'))$('#soundvol').value=Math.round((profile.sound_volume??.18)*100);
    if($('#hapticstrength'))$('#hapticstrength').value=profile.haptic_strength||'soft';
    if($('#particledensity'))$('#particledensity').value=profile.particle_density||'medium';
    if($('#transitionspeed'))$('#transitionspeed').value=profile.transition_speed||'normal';
    if($('#buttonstyle'))$('#buttonstyle').value=profile.button_style||'theme';
    if($('#cardstyle'))$('#cardstyle').value=profile.card_style||'theme';
    if($('#backgroundstyle'))$('#backgroundstyle').value=profile.background_style||'ambient';
    if($('#adminlayout'))$('#adminlayout').value=profile.admin_layout||'bento';
    if($('#adminshell'))$('#adminshell').value=profile.admin_shell||'sidebar';
    if($('#publiclayout'))$('#publiclayout').value=profile.public_layout||'product';
    if($('#publicraffle'))$('#publicraffle').value=profile.public_raffle_layout||'grid';
    if($('#iconpack'))$('#iconpack').value=profile.icon_pack||'lucide';
    if($('#iconstyle'))$('#iconstyle').value=profile.icon_style||'outline';
    if($('#typescale'))$('#typescale').value=profile.type_scale||'balanced';
    if($('#density'))$('#density').value=profile.dashboard_density||'comfortable';
    if($('#navstyle'))$('#navstyle').value=profile.navigation_style||'segmented';
    if($('#tablest'))$('#tablest').value=profile.table_style||'clean';
    if($('#chartstyle'))$('#chartstyle').value=profile.chart_style||'minimal';
    refreshDesignPreview();
  };

  $('#app').innerHTML = `
  <button class="back" id="back">← Volver al panel</button>
  <h2>⚙️ Configuración de la plataforma</h2>

  <div class="card">
    <h2>🏷️ Marca y reglas</h2>
    <label>Nombre de la marca</label>
    <input id="bn" value="${esc(s.brand_name || '')}" placeholder="Ej: Rifas Imperio">
    <label>Tiempo de reserva automática (minutos sin adjuntar comprobante)</label>
    <input id="rmin" type="number" min="5" max="1440" value="${s.reservation_minutes || 30}">
    <label>Términos legales / condiciones del sorteo (pie de página)</label>
    <textarea id="trm" rows="2">${esc(s.terms_text || '')}</textarea>
    <label>Logo</label>
    <input id="logo" type="file" accept="image/*" style="padding:10px">
    ${s.logo_url ? `<img src="${esc(s.logo_url)}" style="max-height:48px;margin:8px 0;border-radius:10px">` : ''}
  </div>

  <div class="card">
    <h2>📱 Contacto y redes</h2>
    <label>WhatsApp (solo números, con código país: 58412...)</label>
    <input id="wa" value="${esc(s.whatsapp || '')}" placeholder="584121234567">
    <label>Correo electrónico</label>
    <input id="em" value="${esc(s.email || '')}" placeholder="contacto@tudominio.com">
    <div class="g2">
      <div><label>Instagram (sin @)</label><input id="ig" value="${esc(s.instagram || '')}"></div>
      <div><label>TikTok (sin @)</label><input id="tk" value="${esc(s.tiktok || '')}"></div>
    </div>
    <label>Facebook (URL o usuario)</label>
    <input id="fb" value="${esc(s.facebook || '')}">
    <label>Telegram (usuario sin @)</label>
<input id="tg" value="${esc(s.telegram || '')}" placeholder="Ej: tu_canal_rifas">
   <label>Texto del pie de página</label>
    <textarea id="ft" rows="2">${esc(s.footer_text || '')}</textarea>
  </div>

  <div class="card">
    <h2>💳 Métodos de pago estructurados</h2>
    <p class="mu" style="margin-bottom:14px">Crea, reordena, edita o elimina métodos. El comprador podrá copiar cada campo o todos juntos.</p>
    <div id="pays"></div>
    <button type="button" id="addpay" style="width:100%;margin-top:10px;padding:14px;border-radius:14px">+ Agregar método de pago</button>
  </div>

  <div class="card" id="theme-manager" data-permission="themes.manage">
    <h2>🎨 Apariencia de la plataforma</h2>
    <p class="mu">Cada tema guarda su propio diseño, tipografía, movimiento, sonido, vibración y atmósfera para la página pública y el panel privado.</p>
    <label>Tema activo</label>
    <select id="th">
      ${Object.entries(THEME_PRESETS).map(([key, val]) => `<option value="${key}" ${s.theme == key ? 'selected' : ''}>${val.label}</option>`).join('')}
      <option value="linear" ${s.theme === 'linear' ? 'selected' : ''}>Linear / Product Studio</option>
      <option value="forge" ${s.theme === 'forge' ? 'selected' : ''}>Forge / Industrial Tech</option>
      <option value="onda" ${s.theme === 'onda' ? 'selected' : ''}>Onda / Creative Coast</option>
      <option value="norrvik" ${s.theme === 'norrvik' ? 'selected' : ''}>Norrvik / Nordic Architecture</option>
      <option value="aerive" ${s.theme === 'aerive' ? 'selected' : ''}>Aerive / Luxury Travel</option>
      <option value="vaultic" ${s.theme === 'vaultic' ? 'selected' : ''}>Vaultic / Fintech</option>
      <option value="snapmotion" ${s.theme === 'snapmotion' ? 'selected' : ''}>SnapMotion / Motion Lab</option>
      <option value="ochre" ${s.theme === 'ochre' ? 'selected' : ''}>Ochre / Editorial Warmth</option>
      <option value="searchline" ${s.theme === 'searchline' ? 'selected' : ''}>Searchline / Precision SaaS</option>
      <option value="social-brand" ${s.theme === 'social-brand' ? 'selected' : ''}>Social Brand / Pop Creative</option>
      <option value="alder" ${s.theme === 'alder' ? 'selected' : ''}>Alder / Medical Clarity</option>
      <option value="rootline" ${s.theme === 'rootline' ? 'selected' : ''}>Rootline / Eco Organic</option>
      <option value="cosmic" ${s.theme === 'cosmic' ? 'selected' : ''}>CosmicLens / Deep Space</option>
      <option value="atelier" ${s.theme === 'atelier' ? 'selected' : ''}>Atelier / Portfolio Gallery</option>
      <option value="console" ${s.theme === 'console' ? 'selected' : ''}>Console / Developer Dark</option>
      <option value="metric" ${s.theme === 'metric' ? 'selected' : ''}>Metric / Data Dashboard</option>
      <option value="voyager" ${s.theme === 'voyager' ? 'selected' : ''}>Voyager / Travel Journal</option>
      <option value="marlow" ${s.theme === 'marlow' ? 'selected' : ''}>Marlow / Wellness Calm</option>
    </select>


    <details class="theme-advanced"><summary>⚙️ Personalizar este tema · Diseño, sonido y efectos</summary>
    <div class="theme-advanced-inner">
    <label>Tipografía de interfaz</label>
    <select id="fontp">
      ${Object.entries(FONT_PRESETS).map(([key,val]) => `<option value="${key}" ${(s.font_preset || 'manrope') === key ? 'selected' : ''}>${val.label}</option>`).join('')}
    </select>
    <label>Tipografía de titulares</label>
    <select id="fontd">
      ${Object.entries(FONT_PRESETS).map(([key,val]) => `<option value="${key}" ${(s.font_display || s.font_preset || 'manrope') === key ? 'selected' : ''}>${val.label}</option>`).join('')}
    </select>
    <label>Lenguaje de movimiento</label>
    <select id="motionp">
      <option value="off" ${s.motion_preset === 'off' ? 'selected' : ''}>Sin movimiento · Accesible</option>
      <option value="subtle" ${(s.motion_preset || 'subtle') === 'subtle' ? 'selected' : ''}>Sutil · Premium</option>
      <option value="cinematic" ${s.motion_preset === 'cinematic' ? 'selected' : ''}>Cinemático · Transiciones fluidas</option>
      <option value="playful" ${s.motion_preset === 'playful' ? 'selected' : ''}>Expresivo · Microinteracciones</option>
    </select>
    <label>Perfil de sonidos de interfaz</label>
    <select id="soundp">
      <option value="soft" ${(s.sound_profile || 'soft') === 'soft' ? 'selected' : ''}>Soft · Toques discretos</option>
      <option value="crystal" ${s.sound_profile === 'crystal' ? 'selected' : ''}>Crystal · Cristal y confirmaciones</option>
      <option value="tactile" ${s.sound_profile === 'tactile' ? 'selected' : ''}>Tactile · Respuesta física suave</option>
      <option value="off" ${s.sound_profile === 'off' ? 'selected' : ''}>Silencioso</option>
    </select>
    <label class="chk-row"><input type="checkbox" id="abg" ${s.animated_bg !== false ? 'checked' : ''}><span>Fondo animado, partículas y destellos</span></label>
        <label>Estilo visual Dopamine (11–20)</label>
    <select id="vstyle">
      <option value="glass" ${(s.visual_style || 'glass') === 'glass' ? 'selected' : ''}>🔮 Glassmorphism 2.0 (Cristal líquido)</option>
      <option value="clay" ${s.visual_style === 'clay' ? 'selected' : ''}>🧸 Claymorphism (Relieve 3D suave)</option>
      <option value="neo" ${s.visual_style === 'neo' ? 'selected' : ''}>📐 Neo-Brutalismo suave</option>
      <option value="chrome" ${s.visual_style === 'chrome' ? 'selected' : ''}>🪙 Y2K / Cromo metálico</option>

      <option value="oled" ${s.visual_style === 'oled' ? 'selected' : ''}>🌑 OLED Deep Dark</option>
      <option value="minimal" ${s.visual_style === 'minimal' ? 'selected' : ''}>◻️ Minimal · Limpio y preciso</option>
      <option value="editorial" ${s.visual_style === 'editorial' ? 'selected' : ''}>📰 Editorial · Tipografía protagonista</option>
      <option value="bento" ${s.visual_style === 'bento' ? 'selected' : ''}>▦ Bento · Composición modular</option>
      <option value="aurora" ${s.visual_style === 'aurora' ? 'selected' : ''}>🌌 Aurora · Gradientes ambientales</option>
      <option value="soft" ${s.visual_style === 'soft' ? 'selected' : ''}>☁️ Soft UI · Profundidad suave</option>
    </select>
    <h3 class="theme-subheading">Estructura y navegación</h3>
    <div class="g2">
      <div><label>Dashboard administrativo</label><select id="adminlayout">
        <option value="linear">Linear · Producto</option><option value="industrial">Industrial</option><option value="bento">Bento modular</option><option value="editorial">Editorial</option><option value="luxury">Lujo</option><option value="fintech">Fintech</option><option value="motion">Motion Lab</option><option value="clinical">Clínico</option><option value="organic">Orgánico</option><option value="immersive">Inmersivo</option><option value="gallery">Galería</option><option value="console">Consola</option><option value="calm">Sereno</option>
      </select></div>
      <div><label>Estructura de navegación</label><select id="adminshell">
        <option value="sidebar">Barra lateral</option><option value="sidebar-floating">Lateral flotante</option><option value="sidebar-compact">Lateral compacta</option><option value="topbar">Barra superior</option><option value="command">Consola de comandos</option>
      </select></div>
      <div><label>Diseño de página pública</label><select id="publiclayout">
        <option value="product">Producto moderno</option><option value="bold">Impacto</option><option value="immersive">Inmersivo</option><option value="editorial">Editorial</option><option value="cinematic">Cinemático</option><option value="trust">Confianza</option><option value="playful">Expresivo</option><option value="organic">Orgánico</option><option value="portfolio">Galería</option><option value="utility">Funcional</option><option value="calm">Sereno</option>
      </select></div>
      <div><label>Tarjetas de rifas públicas</label><select id="publicraffle">
        <option value="grid">Cuadrícula</option><option value="poster">Póster</option><option value="gallery">Galería</option><option value="catalog">Catálogo</option><option value="showcase">Protagonista</option><option value="data">Datos</option><option value="carousel">Carrusel</option><option value="cards">Tarjetas</option>
      </select></div>
      <div><label>Familia de iconos</label><select id="iconpack">
        <option value="lucide">Lucide</option><option value="tabler">Tabler</option><option value="phosphor">Phosphor</option><option value="solar">Solar</option>
      </select></div>
      <div><label>Tratamiento de iconos</label><select id="iconstyle">
        <option value="outline">Contorno</option><option value="duotone">Dúo tono</option><option value="rounded">Redondeado</option><option value="thin">Fino</option>
      </select></div>
      <div><label>Escala tipográfica</label><select id="typescale">
        <option value="compact">Compacta</option><option value="balanced">Equilibrada</option><option value="expressive">Expresiva</option><option value="editorial">Editorial</option><option value="relaxed">Amplia</option>
      </select></div>
      <div><label>Densidad del dashboard</label><select id="density">
        <option value="compact">Compacta</option><option value="comfortable">Cómoda</option><option value="relaxed">Espaciosa</option>
      </select></div>
      <div><label>Estilo de tablas</label><select id="tablest">
        <option value="clean">Limpias</option><option value="dense">Densas</option><option value="ruled">Con divisiones</option><option value="editorial">Editoriales</option><option value="cards">Filas en tarjetas</option>
      </select></div>
      <div><label>Estilo de gráficos</label><select id="chartstyle">
        <option value="minimal">Minimal</option><option value="line">Líneas</option><option value="bar">Barras</option><option value="area">Áreas</option>
      </select></div>
      <div><label>Estilo de navegación</label><select id="navstyle">
        <option value="segmented">Segmentada</option><option value="topbar">Superior</option><option value="sidebar">Lateral</option><option value="command">Comandos</option>
      </select></div>
    </div>
    <label class="chk-row"><input type="checkbox" id="sfx" ${s.sound_fx !== false ? 'checked' : ''}><span>🔊 Micro-sonidos de interfaz (ASMR digital)</span></label>
    <label class="chk-row"><input type="checkbox" id="vibfx" ${s.vibration_fx !== false ? 'checked' : ''}><span>📳 Vibraciones hápticas suaves en toques, selección y confirmaciones</span></label>
    <label class="chk-row"><input type="checkbox" id="cfx" ${s.cursor_fx !== false ? 'checked' : ''}><span>🖱️ Cursor reactivo y botones magnéticos (escritorio)</span></label>
    <label class="chk-row"><input type="checkbox" id="mqfx" ${s.marquee_fx !== false ? 'checked' : ''}><span>🎞️ Marquesina cinética superior</span></label>

    <label>Paleta rápida de color primario</label>
    <div class="swatches" id="sw-primary">
      ${PALETTE.map(hex => `<button type="button" class="swatch ${(s.primary_color || '#ffb703').toLowerCase() === hex ? 'active' : ''}" data-hex="${hex}" style="background:${hex}" title="${hex}"></button>`).join('')}
    </div>

    <div class="g2">
      <div><label>Color primario</label><input id="pc" type="color" value="${esc(s.primary_color || '#ffb703')}"></div>
      <div><label>Color secundario</label><input id="sc" type="color" value="${esc(s.secondary_color || '#fb8500')}"></div>
    </div>

    <div class="preview-banner" id="prev-box" style="padding:18px;margin-top:14px">
      <div class="row" style="justify-content:space-between;margin-bottom:8px">
        <span class="active-pill" style="border-color:var(--ac);color:var(--ac);background:color-mix(in srgb,var(--ac) 15%,transparent)">● VISTA PREVIA REAL</span>
        <span class="mu" id="prev-font-tag" style="font-size:.75rem;font-weight:700">Tipografía activa</span>
      </div>
      <div id="prev-title" style="font-family:var(--font-display);font-size:1.35rem;font-weight:900;line-height:1.15;margin-bottom:6px">Gran Sorteo Especial 2026</div>
      <div class="mu" style="font-weight:600;margin-bottom:12px">Así se verán los titulares, tarjetas y botones en la página pública.</div>
      <button type="button" class="ac" style="width:100%;padding:12px;border-radius:12px;pointer-events:none">Participar ahora →</button>
      </div>
      <div class="theme-live-previews" aria-label="Previsualizaciones de interfaz">
        <p class="mu">Las vistas de la página pública y del panel se representan en esta previsualización integrada, sin cargar páginas dentro del panel.</p>
      </div>
    </div>

    <div class="g2">
      <div><label>Volumen de micro-sonidos</label><input id="soundvol" type="range" min="0" max="35" value="${Math.round(((themeLibrary[s.theme]?.sound_volume ?? .18) * 100))}"></div>
      <div><label>Intensidad háptica</label><select id="hapticstrength"><option value="soft">Suave</option><option value="medium">Media</option><option value="strong">Firme</option></select></div>
      <div><label>Densidad de partículas</label><select id="particledensity"><option value="low">Baja</option><option value="medium" selected>Media</option><option value="high">Alta</option></select></div>
      <div><label>Velocidad de transición</label><select id="transitionspeed"><option value="slow">Lenta</option><option value="normal" selected>Normal</option><option value="fast">Rápida</option></select></div>
      <div><label>Estilo de botones</label><select id="buttonstyle"><option value="theme">Propio del tema</option><option value="gradient">Degradado</option><option value="soft">Suave</option><option value="solid">Sólido</option><option value="outline">Contorno</option></select></div>
      <div><label>Estilo de tarjetas</label><select id="cardstyle"><option value="theme">Propio del tema</option><option value="layered">Capas</option><option value="outlined">Contorno</option><option value="glass">Cristal</option><option value="flat">Plano</option><option value="elevated">Elevado</option></select></div>
      <div><label>Atmósfera de fondo</label><select id="backgroundstyle"><option value="ambient">Gradientes ambientales</option><option value="particles">Partículas</option><option value="aurora">Aurora</option><option value="static">Estático</option><option value="custom">Imagen o GIF propio</option></select></div>
    </div>
    <label style="margin-top:16px">Fondo personalizado (imagen o GIF)</label>
    <input id="bgf" type="file" accept="image/*" style="padding:10px">
    ${s.custom_bg_url ? `<p class="mu" style="font-weight:600">Actual: ${esc(s.custom_bg_url.slice(0, 64))}…</p>` : ''}
    </div></details>
  </div>

  <div class="card" data-permission="settings.manage">
    <h2>📣 Novedades y comunidad</h2>
    <p class="mu">Configura el carrusel superior y el acceso a tu comunidad. La actividad se muestra de forma agregada, sin nombres ni datos de compradores.</p>
    <label class="chk-row"><input id="ticker-enabled" type="checkbox" ${engagement.ticker_enabled !== false ? 'checked' : ''}><span>Mostrar carrusel animado superior</span></label>
    <label>Contenido de la franja</label>
    <select id="ticker-mode">
      <option value="activity" ${(engagement.ticker_mode || 'activity') === 'activity' ? 'selected' : ''}>Actividad general: boletos confirmados</option>
      <option value="payments" ${engagement.ticker_mode === 'payments' ? 'selected' : ''}>Métodos de pago disponibles</option>
      <option value="raffle" ${engagement.ticker_mode === 'raffle' ? 'selected' : ''}>Rifa destacada</option>
      <option value="custom" ${engagement.ticker_mode === 'custom' ? 'selected' : ''}>Texto personalizado</option>
    </select>
    <label>Texto personalizado</label>
    <input id="ticker-text" maxlength="180" value="${esc(engagement.ticker_text || '')}" placeholder="Ej: ¡Nueva rifa disponible! Participa hoy">
    <div style="height:1px;background:var(--line);margin:18px 0"></div>
    <label class="chk-row"><input id="community-enabled" type="checkbox" ${engagement.community_enabled !== false ? 'checked' : ''}><span>Mostrar bloque de comunidad cuando tenga enlace</span></label>
    <label>Nombre del bloque</label>
    <input id="community-title" maxlength="70" value="${esc(engagement.community_title || 'Únete a nuestra comunidad')}">
    <label>Descripción</label>
    <input id="community-text" maxlength="130" value="${esc(engagement.community_text || 'Recibe novedades y mantente al día con nuestras rifas.')}">
    <label>Enlace de WhatsApp, Telegram u otra comunidad</label>
    <input id="community-url" type="url" value="${esc(engagement.community_url || '')}" placeholder="https://chat.whatsapp.com/...">
    <p class="mu" style="font-size:.78rem">Si dejas el enlace vacío, el bloque no aparecerá en la página pública.</p>
  </div>

  <div class="card" data-permission="settings.manage">
    <h2>🔔 Enviar notificación push</h2>
    <p class="mu">Envía un aviso a los dispositivos que aceptaron recibir notificaciones. No se envían mensajes a quienes no se suscribieron.</p>
    <label>Título</label>
    <input id="push-title" maxlength="80" placeholder="¡Nueva rifa disponible!">
    <label>Mensaje</label>
    <textarea id="push-body" rows="3" maxlength="240" placeholder="Ya puedes participar. Entra y elige tus boletos."></textarea>
    <label>Enlace al abrir la notificación</label>
    <input id="push-url" type="url" placeholder="/">
    <button class="ac" id="push-send" type="button" style="width:100%;padding:15px;border-radius:14px;margin-top:12px">Enviar notificación</button>
    <p class="mu" id="push-result" role="status" aria-live="polite" style="margin-top:10px"></p>
    <p class="mu" style="font-size:.76rem">El envío requiere que las claves privadas VAPID estén configuradas en los secretos del servidor.</p>
  </div>
  <div class="card" data-permission="maintenance.manage">
    <h2>🚧 Operación</h2>
    <label class="chk-row" style="margin-top:12px;border-color:var(--warn); background:rgba(245,158,11,.1)">
      <input type="checkbox" id="maint" ${s.maintenance_mode ? 'checked' : ''}>
      <span style="color:#fde68a">Modo mantenimiento (cierra la página pública)</span>
    </label>
  </div>
  
  <button class="ac" id="save" style="width:100%;padding:18px;border-radius:16px;font-size:1.1rem">💾 Guardar toda la configuración</button>
  <p class="mu" id="msg" style="text-align:center;margin-top:12px;font-weight:700;color:var(--ok)"></p>`;

  $('#back').onclick = () => {
  if (RID === 'ALL' || !RAFFLES_CACHE.some(x => x.id == RID)) {
    RID = (RAFFLES_CACHE[0] && RAFFLES_CACHE[0].id) || null;
  }
  home();
};

  
  $('#push-send').onclick = async () => {
    const button = $('#push-send'), output = $('#push-result');
    const title = $('#push-title').value.trim(), body = $('#push-body').value.trim(), url = $('#push-url').value.trim() || '/';
    if (!title || !body) { output.textContent = 'Escribe el título y el mensaje antes de enviar.'; return; }
    if (!confirm('¿Enviar esta notificación a todos los dispositivos suscritos?')) return;
    button.disabled = true; output.textContent = 'Enviando notificaciones…';
    try {
      const { data, error } = await sb.functions.invoke('push-dispatch', { body: { action: 'send', title, body, url } });
      if (error || !data?.ok) throw new Error(data?.error || error?.message || 'No se pudo completar el envío.');
      output.textContent = `Envío procesado: ${Number(data.acceptedByPushServices || 0)} aceptadas por el servicio push y ${Number(data.failed || 0)} fallidas. Intentos: ${Number(data.attempted || 0)}.`;
      $('#push-title').value = ''; $('#push-body').value = '';
    } catch (error) {
      output.textContent = error?.message || 'Error al enviar.';
    } finally { button.disabled = false; }
  };

  renderPayMethods(methods);

  $('#addpay').onclick = () => {
    methods.push({
      id: Date.now().toString(36) + secureRandom().toString(36).slice(2, 5),
      type: 'pago_movil',
      name: 'Pago Móvil',
      currency: 'VES',
      account_name: '',
      fields: {bank: '', phone: '', id_doc: '', account: '', network: '', country: '', note: ''},
      details: ''
    });
    renderPayMethods(methods);
  };

  $('#save').onclick = async (e) => {
    if (!ADMIN_PERMISSIONS.has('settings.manage')) {
      toast('No tienes permiso para guardar la configuración.', 'error');
      return;
    }
    let logo = s.logo_url, bg = themeLibrary[editingThemeKey]?.custom_bg_url ?? (editingThemeKey === s.theme ? s.custom_bg_url : null);
const lf = $('#logo').files[0];
if (lf) {
  const ext = lf.name.split('.').pop(); // Obtenemos la extensión (.png, .jpg)
  const p = `logo-${Date.now()}.${ext}`; 
  const u = await sb.storage.from('rifas').upload(p, lf);
  if (!u.error) logo = sb.storage.from('rifas').getPublicUrl(p).data.publicUrl;
}
const bf = $('#bgf').files[0];
if (bf) {
  const ext = bf.name.split('.').pop();
  const p = `bg-${Date.now()}.${ext}`; 
  const u = await sb.storage.from('rifas').upload(p, bf);
  if (!u.error) bg = sb.storage.from('rifas').getPublicUrl(p).data.publicUrl;
}

    const newMethods = [];
    for (const card of document.querySelectorAll('.pay-card')) {
      const type = card.querySelector('[data-type]').value;
      const name = card.querySelector('[data-n]').value.trim() || (PAYMENT_TYPES.find(t => t.code === type)?.label || 'Método');
      const currency = card.querySelector('[data-c]').value;
      const account_name = card.querySelector('[data-a]').value.trim();
      const fields = {
        bank: card.querySelector('[data-f="bank"]')?.value.trim() || '',
        phone: card.querySelector('[data-f="phone"]')?.value.trim() || '',
        id_doc: card.querySelector('[data-f="id_doc"]')?.value.trim() || '',
        account: card.querySelector('[data-f="account"]')?.value.trim() || '',
        network: card.querySelector('[data-f="network"]')?.value.trim() || '',
        country: card.querySelector('[data-f="country"]')?.value.trim() || '',
        note: card.querySelector('[data-f="note"]')?.value.trim() || ''
      };
      let qr_url = methods.find(method => method.id === card.dataset.id)?.qr_url || '';
      if (card.querySelector('[data-qr-remove]')?.checked) qr_url = '';
      const qrFile = card.querySelector('[data-qr-file]')?.files?.[0];
      if (qrFile) {
        if (!['image/png','image/jpeg','image/webp'].includes(qrFile.type)) {
          $('#msg').textContent = 'El QR debe ser PNG, JPG o WebP.';
          return;
        }
        if (qrFile.size > 8 * 1024 * 1024) {
          $('#msg').textContent = 'La imagen del QR no puede superar 8 MB.';
          return;
        }
        const ext = qrFile.type === 'image/png' ? 'png' : qrFile.type === 'image/webp' ? 'webp' : 'jpg';
        const path = `payment-qr/${card.dataset.id || Date.now()}-${Date.now()}.${ext}`;
        const upload = await sb.storage.from('rifas').upload(path, qrFile, {contentType: qrFile.type, upsert: true});
        if (upload.error) {
          $('#msg').textContent = 'No se pudo subir el QR de ' + name + ': ' + upload.error.message;
          return;
        }
        qr_url = sb.storage.from('rifas').getPublicUrl(path).data.publicUrl;
      }
      newMethods.push({id: card.dataset.id, type, name, currency, account_name, fields, details: '', qr_url});
    }

    const row = {
      brand_name: $('#bn').value.trim() || 'Rifas',
      reservation_minutes: Math.max(5, Math.min(1440, Number.parseInt($('#rmin').value, 10) || 30)),
      terms_text: $('#trm').value,
      logo_url: logo,
      whatsapp: $('#wa').value.trim(),
      email: $('#em').value.trim(),
      instagram: $('#ig').value.trim(),
      facebook: $('#fb').value.trim(),
      tiktok: $('#tk').value.trim(),
       telegram: $('#tg').value.trim(),
      footer_text: $('#ft').value,
      theme: $('#th').value,
      animated_bg: $('#abg').checked,
      visual_style: $('#vstyle').value,
      font_preset: $('#fontp').value,
      motion_preset: $('#motionp').value,
      sound_profile: $('#soundp').value,
      theme_library: {...themeLibrary, [$('#th').value]: {...(themeLibrary[$('#th').value]||{}), ...readThemeControls(), custom_bg_url: bg}},
      sound_fx: $('#sfx').checked,
      vibration_fx: $('#vibfx').checked,
      cursor_fx: $('#cfx').checked,
      marquee_fx: $('#mqfx').checked,
      primary_color: $('#pc').value,
      maintenance_mode: $('#maint').checked,
      secondary_color: $('#sc').value,
      custom_bg_url: bg,
      payment_methods: newMethods,
      engagement_config: {
        ticker_enabled: $('#ticker-enabled').checked,
        ticker_mode: $('#ticker-mode').value,
        ticker_text: $('#ticker-text').value.trim().slice(0, 180),
        community_enabled: $('#community-enabled').checked,
        community_title: $('#community-title').value.trim().slice(0, 70),
        community_text: $('#community-text').value.trim().slice(0, 130),
        community_url: $('#community-url').value.trim()
      },
      updated_at: new Date().toISOString()
    };
    const {error} = await sb.from('app_settings').upsert({id: 1, ...row});
    $('#msg').textContent = error ? error.message : '✅ Configuración guardada';
    if (!error) { 
      const saveBtn = $('#save');
      if (saveBtn) {
        saveBtn.style.transform = 'scale(0.96)';
        setTimeout(() => { if (saveBtn.isConnected) saveBtn.style.transform = ''; }, 180);
      }
      playAdminUiSound('success');
      if (typeof toast === 'function') toast('Configuración guardada');
      SETTINGS = {...SETTINGS, ...row}; 
             try { localStorage.setItem('app_settings_cache', JSON.stringify(SETTINGS)); } catch (_) {}
      applyThemeAndFx(row);
      const rect = e.target.getBoundingClientRect(); burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2);
      setTimeout(() => home(), 1000); 
    }
  };
}

function renderMethodFieldsHtml(m) {
  const type = m.type || 'pago_movil';
  const f = m.fields || {};
  const legacyNote = (!f.note && !f.bank && !f.phone && !f.account && m.details) ? m.details : (f.note || '');

  if (type === 'pago_movil') {
    return `<div class="g2">
      <div><label>Banco</label><input data-f="bank" value="${esc(f.bank || '')}" placeholder="Ej: Banco de Venezuela"></div>
      <div><label>Teléfono</label><input data-f="phone" value="${esc(f.phone || '')}" placeholder="0412-1234567"></div>
      <div><label>Cédula / RIF</label><input data-f="id_doc" value="${esc(f.id_doc || '')}" placeholder="V-12345678"></div>
      <div><label>Observación (opcional)</label><input data-f="note" value="${esc(legacyNote)}" placeholder="Ej: Solo Pago Móvil"></div>
    </div>`;
  }
  if (type === 'transferencia') {
    return `<div class="g2">
      <div><label>Banco</label><input data-f="bank" value="${esc(f.bank || '')}" placeholder="Ej: Banesco / Mercantil"></div>
      <div><label>Cédula / RIF</label><input data-f="id_doc" value="${esc(f.id_doc || '')}" placeholder="V-12345678"></div>
    </div>
    <label>Número de cuenta / IBAN</label>
    <input data-f="account" value="${esc(f.account || '')}" placeholder="0134-0000-00-0000000000">
    <label>Nota adicional (opcional)</label>
    <input data-f="note" value="${esc(legacyNote)}" placeholder="Tipo de cuenta (corriente / ahorros)">`;
  }
  if (type === 'zelle') {
    return `<div class="g2">
      <div><label>Correo o teléfono Zelle</label><input data-f="account" value="${esc(f.account || '')}" placeholder="correo@ejemplo.com o +1..."></div>
      <div><label>Nota (opcional)</label><input data-f="note" value="${esc(legacyNote)}" placeholder="Enviar como friends/family"></div>
    </div>`;
  }
  if (type === 'binance') {
    return `<div class="g2">
      <div><label>Binance Pay ID o correo</label><input data-f="account" value="${esc(f.account || '')}" placeholder="ID 123456789 o correo"></div>
      <div><label>Red / Método</label><input data-f="network" value="${esc(f.network || '')}" placeholder="Binance Pay / TRC20 / BEP20"></div>
    </div>
    <label>Nota adicional (opcional)</label>
    <input data-f="note" value="${esc(legacyNote)}" placeholder="Sin comisión interna">`;
  }
  return `<div class="g2">
    <div><label>País / Moneda</label><input data-f="country" value="${esc(f.country || '')}" placeholder="Ej: Colombia (COP) / Perú (PEN)"></div>
    <div><label>Cuenta / Teléfono / Clave</label><input data-f="account" value="${esc(f.account || '')}" placeholder="Nequi / Yape / Transferencia"></div>
  </div>
  <label>Instrucciones adicionales</label>
  <input data-f="note" value="${esc(legacyNote)}" placeholder="Datos extra para el comprador">`;
}

function renderPayMethods(methods) {
  const box = $('#pays');
  if (!box) return;

  const snapshot = () => {
    document.querySelectorAll('.pay-card').forEach((card, idx) => {
      if (!methods[idx]) return;
      methods[idx].type = card.querySelector('[data-type]').value;
      methods[idx].name = card.querySelector('[data-n]').value;
      methods[idx].currency = card.querySelector('[data-c]').value;
      methods[idx].account_name = card.querySelector('[data-a]').value;
      methods[idx].qr_url = methods[idx].qr_url || '';
      methods[idx].fields = {
        bank: card.querySelector('[data-f="bank"]')?.value || '',
        phone: card.querySelector('[data-f="phone"]')?.value || '',
        id_doc: card.querySelector('[data-f="id_doc"]')?.value || '',
        account: card.querySelector('[data-f="account"]')?.value || '',
        network: card.querySelector('[data-f="network"]')?.value || '',
        country: card.querySelector('[data-f="country"]')?.value || '',
        note: card.querySelector('[data-f="note"]')?.value || ''
      };
    });
  };

  box.innerHTML = methods.map((m, i) => `
    <div class="pay-card" data-id="${esc(m.id)}" data-idx="${i}" style="background:rgba(0,0,0,.2)">
      <div class="row" style="justify-content:space-between;margin-bottom:10px">
        <b style="color:var(--ac);font-size:1.05rem">Método #${i + 1}</b>
        <div class="row" style="gap:6px">
          <button type="button" class="mini-btn" data-up="${i}" ${i === 0 ? 'disabled' : ''}>▲</button>
          <button type="button" class="mini-btn" data-dn="${i}" ${i === methods.length - 1 ? 'disabled' : ''}>▼</button>
          <button type="button" class="no mini-btn" data-rm="${i}">Eliminar</button>
        </div>
      </div>
      <div class="g2">
        <div><label>Tipo de método</label>
          <select data-type>
            ${PAYMENT_TYPES.map(pt => `<option value="${pt.code}" ${(m.type || 'pago_movil') === pt.code ? 'selected' : ''}>${pt.label}</option>`).join('')}
          </select>
        </div>
        <div><label>Moneda</label>
          <select data-c>
            <option value="VES" ${m.currency == 'VES' ? 'selected' : ''}>Bs (VES)</option>
            <option value="USD" ${m.currency == 'USD' ? 'selected' : ''}>USD</option>
            <option value="USDT" ${m.currency == 'USDT' ? 'selected' : ''}>USDT (Crypto)</option>
            <option value="COP" ${m.currency == 'COP' ? 'selected' : ''}>COP (Colombia)</option>
            <option value="PEN" ${m.currency == 'PEN' ? 'selected' : ''}>PEN (Perú)</option>
            <option value="MXN" ${m.currency == 'MXN' ? 'selected' : ''}>MXN (México)</option>
            <option value="EUR" ${m.currency == 'EUR' ? 'selected' : ''}>EUR</option>
            <option value="OTHER" ${m.currency == 'OTHER' ? 'selected' : ''}>Otra moneda</option>
          </select>
        </div>
      </div>
      <div class="g2">
        <div><label>Título visible al comprador</label><input data-n value="${esc(m.name || '')}" placeholder="Ej: Pago Móvil / Zelle / Binance"></div>
        <div><label>Titular / Nombre</label><input data-a value="${esc(m.account_name || '')}" placeholder="Nombre de quien recibe"></div>
      </div>
      <div class="dyn-fields">${renderMethodFieldsHtml(m)}</div>
      <div class="payment-qr-admin">
        <label>Código QR para este método (opcional)</label>
        <input data-qr-file type="file" accept="image/png,image/jpeg,image/webp" style="padding:10px">
        ${m.qr_url ? `<div class="payment-qr-admin-preview"><img src="${esc(m.qr_url)}" alt="QR actual de ${esc(m.name || 'este método')}"><span>QR actual · Se conservará si no seleccionas otra imagen.</span><label class="chk-row"><input data-qr-remove type="checkbox"><span>Eliminar este QR</span></label></div>` : '<p class="mu" style="font-size:.78rem;margin:6px 0 0">Sube una imagen PNG, JPG o WebP. Se mostrará al comprador al elegir este método.</p>'}
      </div>
    </div>`).join('') || '<p class="mu" style="text-align:center;padding:20px">Aún no hay métodos. Agrega Pago Móvil, Zelle, Binance, etc.</p>';

  box.querySelectorAll('[data-type]').forEach(sel => sel.onchange = () => {
    snapshot();
    const idx = +sel.closest('.pay-card').dataset.idx;
    const def = PAYMENT_TYPES.find(t => t.code === sel.value);
    if (def) {
      methods[idx].currency = def.currency;
      if (!methods[idx].name) methods[idx].name = def.label.split(' (')[0];
    }
    renderPayMethods(methods);
  });

  box.querySelectorAll('[data-up]').forEach(b => b.onclick = () => {
    snapshot();
    const i = +b.dataset.up;
    if (i > 0) { [methods[i - 1], methods[i]] = [methods[i], methods[i - 1]]; renderPayMethods(methods); }
  });

  box.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => {
    snapshot();
    const i = +b.dataset.dn;
    if (i < methods.length - 1) { [methods[i + 1], methods[i]] = [methods[i], methods[i + 1]]; renderPayMethods(methods); }
  });

  box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
    snapshot();
    methods.splice(+b.dataset.rm, 1);
    renderPayMethods(methods);
  });
}

/* Helpers defensivos */
function humanError(error, fallback='No se pudo completar la operación. Verifica tu conexión y permisos.'){
  const msg=String(error?.message||error||'');
  if(/acceso denegado|permission|not authorized|jwt|auth/i.test(msg)) return 'Tu sesión no tiene permisos para esta acción. Vuelve a iniciar sesión.';
  if(/network|fetch|timeout|failed to|offline/i.test(msg)) return 'No hay conexión estable. Revisa internet e inténtalo de nuevo.';
  if(/duplicate|unique/i.test(msg)) return 'El registro cambió mientras trabajabas. Actualiza la vista antes de repetir.';
  if(/not found|no encontrado/i.test(msg)) return 'Este registro ya no existe o fue modificado.';
  return fallback;
}
function safeCsvCell(value){
  let v=String(value??'');
  if(/^[\s\u0000-\u001f]*[=+\-@]/.test(v)) v="'"+v;
  return '"'+v.replace(/"/g,'""')+'"';
}
function copyText(value){
  const t=String(value??'');
  if(navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(()=>toast('Copiado')).catch(()=>toast('No se pudo copiar', 'error'));
  else {const x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();try{document.execCommand('copy');toast('Copiado')}catch(e){toast('No se pudo copiar')}x.remove();}
}
function setBusy(button,busy,label){
  if(!button)return;
  if(busy){button.dataset.oldText=button.textContent;button.innerHTML=label||'Procesando…';button.disabled=true;button.classList.add('action-busy')}
  else{button.textContent=button.dataset.oldText||button.textContent;button.disabled=false;button.classList.remove('action-busy')}
}

/* Se conserva el bootstrap RBAC principal: dashboard.view + admin_my_permissions.
   No volver a sustituirlo por la validación legacy basada únicamente en is_admin(). */
login = function(errMsg=''){
  $('#app').innerHTML=`<section class="card" style="max-width:440px;margin:clamp(28px,9vh,90px) auto" aria-labelledby="login-title">
    <h2 id="login-title" style="justify-content:center">🔐 Panel del organizador</h2><p class="mu" style="text-align:center;margin-bottom:20px">Acceso exclusivo para cuentas autorizadas.</p>
    <form id="login-form" autocomplete="on">
      <label for="em">Correo electrónico</label><input id="em" name="email" type="email" autocomplete="username" required>
      <label for="pw">Contraseña</label><input id="pw" name="password" type="password" autocomplete="current-password" required>
      <button class="ac" id="lg" type="submit" style="width:100%;margin-top:16px;padding:16px;border-radius:14px;font-size:1.05rem">Entrar al panel</button>
    </form><p class="mu" id="er" role="alert" style="color:#fda4af;text-align:center;margin-top:12px;font-weight:700">${esc(errMsg)}</p>
  </section>`;
  $('#login-form').onsubmit=async e=>{
    e.preventDefault();const b=$('#lg'),err=$('#er');setBusy(b,true,'Verificando…');err.textContent='';
    try{const {error}=await sb.auth.signInWithPassword({email:$('#em').value.trim(),password:$('#pw').value});if(error)throw error;await start();}
    catch(error){err.textContent=/invalid login|credentials/i.test(String(error.message))?'Correo o contraseña incorrectos.':humanError(error,'No se pudo iniciar sesión.');}
    finally{if(document.body.contains(b))setBusy(b,false);}
  };
};

/* Pedidos con filtros y acciones */
orders = async function(r){
  const host = $('#od'); if (!host) return;
  const allMode = !r;
  host.innerHTML = '<div class="card"><div class="skeleton" style="height:18px;width:40%;margin-bottom:14px;border-radius:10px"></div><div class="skeleton" style="height:72px;margin-bottom:10px;border-radius:16px"></div><div class="skeleton" style="height:72px;margin-bottom:10px;border-radius:16px"></div><div class="skeleton" style="height:72px;border-radius:16px"></div></div>';

  let q = sb.from('orders').select('id,raffle_id,status,name,cedula,phone,email,ref,method,currency,created_at,qty,amount_currency,amount_bs,cancel_reason,proof_url').eq('status', FLT).order('created_at', {ascending: false}).limit(250);
  if (!allMode) q = q.eq('raffle_id', r.id);

  const {data, error} = await q;
  if (error) {
    host.innerHTML = '<div class="card"><p class="mu" role="alert">' + esc(humanError(error,'No se pudieron cargar los pedidos.')) + '</p><button id="retry-orders">Reintentar</button></div>';
    $('#retry-orders').onclick = function(){ orders(r); };
    return;
  }
  if (!$('#od') || VIEW !== 'home') return;
  if (!allMode && RID !== r.id) return;
  if (allMode && RID !== 'ALL') return;

  const rows = data || [];
  const ids = rows.map(function(o){ return o.id; });
  const raffleIds = [...new Set(rows.map(function(o){ return o.raffle_id; }))];
  const [ticketResult, raffleResult] = await Promise.all([
    ids.length ? sb.from('tickets').select('raffle_id,order_id,num').in('raffle_id',raffleIds).in('order_id',ids) : Promise.resolve({data:[],error:null}),
    raffleIds.length ? sb.from('raffles').select('id,title,total,status').in('id',raffleIds) : Promise.resolve({data:[],error:null})
  ]);
  if (ticketResult.error || raffleResult.error) {
    host.innerHTML = '<div class="card"><p class="mu" role="alert">' + esc(humanError(ticketResult.error || raffleResult.error,'No se pudieron cargar los boletos del pedido.')) + '</p></div>';
    return;
  }
  const ticketsByOrder = new Map();
  (ticketResult.data || []).forEach(function(t){
    if (!ticketsByOrder.has(t.order_id)) ticketsByOrder.set(t.order_id, []);
    ticketsByOrder.get(t.order_id).push(t);
  });
  const raffleById = new Map((raffleResult.data || []).map(function(x){ return [x.id,x]; }));
  rows.forEach(function(o){
    o.tickets = ticketsByOrder.get(o.id) || [];
    o.raffles = raffleById.get(o.raffle_id) || null;
  });

  const methods = [...new Set(rows.map(x => x.method).filter(Boolean))].sort();
  const currencies = [...new Set(rows.map(x => x.currency || 'VES').filter(Boolean))].sort();
  const titleOf = function(o){ return (o.raffles && o.raffles.title) || (RAFFLES_CACHE.find(x => x.id === o.raffle_id) || {}).title || 'Rifa'; };
  const totalOf = function(o){ return (o.raffles && o.raffles.total) || (RAFFLES_CACHE.find(x => x.id === o.raffle_id) || {}).total || 1000; };

  host.innerHTML = '<section aria-label="Gestion de pedidos">' +
    '<div class="row" style="margin:14px 0">' +
    ['pendiente','aprobado','cancelado'].map(function(st){
      return '<button class="' + (st === FLT ? 'ac' : '') + '" style="flex:1;text-transform:capitalize;padding:12px;border-radius:12px;font-size:.95rem" data-s="' + st + '">' + st + '</button>';
    }).join('') +
    '</div>' +
    '<div class="order-tools">' +
      '<input id="order-q" type="search" placeholder="Buscar nombre, cedula, telefono o referencia…">' +
      '<select id="order-method"><option value="ALL">Todos los metodos</option>' + methods.map(function(x){ return '<option value="' + esc(x) + '">' + esc(x) + '</option>'; }).join('') + '</select>' +
      '<select id="order-currency"><option value="ALL">Todas las monedas</option>' + currencies.map(function(x){ return '<option value="' + esc(x) + '">' + esc(x) + '</option>'; }).join('') + '</select>' +
    '</div>' +
    '<p class="mu" id="order-count" style="font-weight:700;margin:14px 0">' + rows.length + ' pedidos · ' + (allMode ? 'todas las rifas' : esc(r.title)) + ' · max. 250</p>' +
    '<div id="order-list"></div></section>';

  const list = $('#order-list'), qEl = $('#order-q'), mf = $('#order-method'), cf = $('#order-currency');
  const render = function(){
    const term = qEl.value.trim().toLocaleLowerCase('es'), method = mf.value, currency = cf.value;
    const filtered = rows.filter(function(o){
      const hay = [o.name, o.cedula, o.phone, o.email, o.ref, o.method, o.currency, titleOf(o)].join(' ').toLocaleLowerCase('es');
      return (!term || hay.indexOf(term) >= 0) && (method === 'ALL' || o.method === method) && (currency === 'ALL' || (o.currency || 'VES') === currency);
    });
    $('#order-count').textContent = filtered.length + ' de ' + rows.length + ' · ' + (allMode ? 'todas las rifas' : 'esta rifa') + ' · orden por fecha';
    list.innerHTML = filtered.map(function(o){
      const total = totalOf(o);
      const nums = (o.tickets || []).map(function(t){ return fmtNum(t.num, total); }).sort();
      const amount = (o.currency && o.currency !== 'VES' && Number(o.amount_currency) > 0)
        ? Number(o.amount_currency).toLocaleString('es-VE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' ' + esc(o.currency) + ' (' + bs(o.amount_bs) + ')'
        : bs(o.amount_bs);
      const wa = (o.phone || '').replace(/\D/g, '').replace(/^0/, '58');
      const rTitle = titleOf(o);
      const msg = o.status === 'aprobado'
        ? 'Hola ' + o.name + '! Tu pago para *' + rTitle + '* fue APROBADO. Tus numeros: ' + nums.join(', ') + '. Mucha suerte!'
        : 'Hola ' + o.name + ', te contactamos por tu pedido de *' + rTitle + '* (ref. ' + (o.ref || 'sin referencia') + ').';
      return '<article class="card order-card" data-order="' + o.id + '">' +
        '<div class="row" style="justify-content:space-between;margin-bottom:6px"><b style="font-size:1.05rem">' + esc(o.name) + ' · ' + esc(o.cedula) + '</b><span class="st ' + esc(o.status) + '">' + esc(o.status) + '</span></div>' +
        (allMode ? '<div class="mu" style="margin-top:2px;font-weight:600"><b>' + esc(rTitle) + '</b></div>' : '') +
        '<div class="mu" style="font-weight:600">' + esc(o.phone) + ' · ' + esc(o.method || '') + ' · ' + new Date(o.created_at).toLocaleString('es-VE') + '</div>' +
        '<div style="margin:10px 0;font-size:.95rem"><b>' + Number(o.qty || 0).toLocaleString('es-VE') + ' boleto(s)</b> · ' + amount + ' · Ref: ' +
          '<button type="button" class="ref-copy" data-copy="' + esc(o.ref || '') + '">' + esc(o.ref || '—') + '</button></div>' +
        (nums.length ? '<div class="nums">' + nums.map(function(n){ return '<span>' + n + '</span>'; }).join('') + '</div>' : '') +
        (o.cancel_reason ? '<p class="mu" style="color:#fda4af;font-weight:600;margin:8px 0 0">Motivo: ' + esc(o.cancel_reason) + '</p>' : '') +
        '<div class="row" style="margin-top:14px">' +
          (o.proof_url ? '<button type="button" data-proof="' + esc(o.proof_url) + '" data-ref="' + esc(o.ref || '') + '" data-amt="' + esc(amount) + '" style="border-radius:10px">Comprobante</button>' : '') +
          (wa ? '<a href="https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener noreferrer"><button type="button" style="border-radius:10px">WhatsApp</button></a>' : '') +
          (o.status === 'pendiente' ? '<button type="button" class="ok" data-permission="payments.review" data-approve="' + o.id + '" style="border-radius:10px">Aprobar</button><button type="button" class="no" data-permission="payments.review" data-cancel="' + o.id + '" style="border-radius:10px">Cancelar</button>' : '') +
         (o.status === 'aprobado' ? '<button type="button" class="no" data-permission="payments.review" data-cancel="' + o.id + '" style="border-radius:10px">Cancelar</button>' : '') +
          (o.status === 'cancelado' ? '<button type="button" class="ac" data-permission="tickets.manage" data-regen="' + o.id + '" style="border-radius:10px">Regenerar</button>' : '') +
        '</div></article>';
    }).join('') || '<div class="card"><p class="mu" style="text-align:center;padding:20px">No hay pedidos que coincidan.</p></div>';

    list.querySelectorAll('[data-copy]').forEach(function(b){ b.onclick = function(){ copyText(b.dataset.copy); }; });
    list.querySelectorAll('[data-proof]').forEach(function(b){ b.onclick = function(){ openProof(b.dataset.proof, b.dataset.ref, b.dataset.amt); }; });
    list.querySelectorAll('[data-approve]').forEach(function(b){
      b.onclick = async function(e){
        if (!confirm('¿Confirmas aprobar este pedido?')) return;
        setBusy(b, true, 'Aprobando…');
        try {
          const res = await sb.rpc('set_order_status', {oid: b.dataset.approve, st: 'aprobado'});
          if (res.error) throw res.error;
          dispatchOrderEmail(b.dataset.approve);
          toast('Pedido aprobado correctamente.');
          const rect = b.getBoundingClientRect(); burstConfetti(rect.left + rect.width/2, rect.top + rect.height/2);
          await orders(r);
        } catch (e) {
          setBusy(b, false);
          toast(humanError(e, 'No se pudo aprobar.'), 'error');
        }
      };
    });
    list.querySelectorAll('[data-cancel]').forEach(function(b){
      b.onclick = function(){
        const row = rows.find(function(x){ return x.id === b.dataset.cancel; });
        const fakeR = r || {id: row && row.raffle_id, title: titleOf(row || {})};
        cancelOrder(b.dataset.cancel, fakeR, b);
      };
    });
    list.querySelectorAll('[data-regen]').forEach(function(b){
      b.onclick = async function(){
        if (!confirm('¿Regenerar boletos libres de este pedido?')) return;
        setBusy(b, true, 'Regenerando…');
        try {
          const res = await sb.rpc('reassign_cancelled_order', {p_order_id: b.dataset.regen, p_preferred_num: null});
          if (res.error) throw res.error;
          if (!res.data || !res.data.ok) throw new Error((res.data && res.data.error) || 'No se pudo regenerar');
          toast(res.data.message || 'Pedido regenerado');
          await orders(r);
        } catch (e) {
          setBusy(b, false);
          toast(humanError(e, 'No fue posible regenerar.'), 'error');
        }
      };
    });
  };

  qEl.oninput = render; mf.onchange = render; cf.onchange = render;
  host.querySelectorAll('[data-s]').forEach(function(b){ b.onclick = function(){ FLT = b.dataset.s; orders(r); }; });
  render();
};
async function cancelOrder(orderId,r,trigger){
  const modal=document.createElement('div');modal.className='modal-bg';
  modal.innerHTML=`<section class="modal" role="dialog" aria-modal="true" aria-labelledby="cancel-title">
    <h2 id="cancel-title" style="justify-content:center">Cancelar pedido</h2>
    <p class="mu" style="text-align:center;margin:12px 0">Los boletos se liberarán. El motivo quedará registrado y podrá ser visible para el comprador.</p>
    <label for="cancel-reason">Motivo claro de cancelación</label>
    <textarea id="cancel-reason" rows="3" maxlength="500" placeholder="Ej.: comprobante ilegible, monto incompleto o referencia no localizada." required></textarea>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button type="button" id="cancel-back" style="padding:14px;border-radius:14px">Volver</button><button type="button" class="no" id="cancel-confirm" style="padding:14px;border-radius:14px" disabled>Confirmar cancelación</button></div>
    <p class="mu" id="cancel-error" role="alert" style="color:#fda4af;font-weight:600;text-align:center"></p></section>`;
  document.body.appendChild(modal);const reason=modal.querySelector('#cancel-reason'),ok=modal.querySelector('#cancel-confirm');
  const close=()=>modal.remove();modal.querySelector('#cancel-back').onclick=close;modal.onclick=e=>{if(e.target===modal)close();};
  reason.oninput=()=>ok.disabled=reason.value.trim().length<4;reason.focus();
  ok.onclick=async()=>{if(reason.value.trim().length<4)return;setBusy(ok,true,'Cancelando…');
    try{const {error}=await sb.rpc('set_order_status',{oid:orderId,st:'cancelado',reason:reason.value.trim()});if(error)throw error;close();toast('Pedido cancelado y boletos liberados.');dispatchOrderEmail(orderId);await orders(r);await home();}
    catch(e){setBusy(ok,false);modal.querySelector('#cancel-error').textContent=humanError(e,'No se pudo cancelar: el pedido pudo cambiar en otra sesión.');}
  };
  modal.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
}

/* Exportación CSV */
exportCsv = async function(r){
  const btn=$('#expcsv');if(btn)setBusy(btn,true,'Preparando…');
  try{
    const all=[];let from=0;const batch=1000;
    while(true){
      const {data,error}=await sb.from('orders').select('*')
        .eq('raffle_id',r.id).order('created_at',{ascending:false}).order('id',{ascending:false})
        .range(from,from+batch-1);
      if(error)throw error;
      const part=data||[];all.push(...part);
      if(part.length<batch)break;
      from+=batch;
    }
    if(!all.length){toast('No hay pedidos para exportar.');return;}

    const ticketsByOrder=new Map();
    for(let offset=0;offset<all.length;offset+=200){
      const ids=all.slice(offset,offset+200).map(o=>o.id);
      let ticketFrom=0;
      while(true){
        const {data,error}=await sb.from('tickets').select('raffle_id,order_id,num')
          .eq('raffle_id',r.id).in('order_id',ids).order('num',{ascending:true})
          .range(ticketFrom,ticketFrom+batch-1);
        if(error)throw error;
        const part=data||[];
        part.forEach(t=>{
          if(!ticketsByOrder.has(t.order_id))ticketsByOrder.set(t.order_id,[]);
          ticketsByOrder.get(t.order_id).push(t);
        });
        if(part.length<batch)break;
        ticketFrom+=batch;
      }
    }

    const csv=[['Fecha','Estado','Nombre','Cedula','Telefono','Correo','Cantidad','Metodo','Moneda','Monto_Moneda','Monto_Bs','Referencia','Boletos'].map(safeCsvCell).join(',')];
    all.forEach(o=>csv.push([
      new Date(o.created_at).toISOString(),o.status,o.name,o.cedula,o.phone,o.email,o.qty,o.method,
      o.currency||'VES',o.amount_currency??'',o.amount_bs,o.ref,
      (ticketsByOrder.get(o.id)||[]).map(t=>fmtNum(t.num,r.total)).sort().join(' ')
    ].map(safeCsvCell).join(',')));
    const blob=new Blob(['\uFEFF'+csv.join('\r\n')],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=`rifa-${String(r.title).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'_').toLowerCase()}.csv`;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
    toast(`CSV exportado · ${all.length.toLocaleString('es-VE')} pedidos`);
  }catch(e){console.error('CSV export:',e);toast(humanError(e,'No se pudo generar el CSV.'),'error');}
  finally{if(btn&&document.body.contains(btn))setBusy(btn,false);}
};

/* Protección ante actualizaciones en tiempo real */
function hasUnsavedInteraction(){
  if(document.querySelector('.modal-bg'))return true;
  const active=document.activeElement;
  if(active&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName))return true;
  if(VIEW==='form'||VIEW==='settings')return true;
  return !!document.querySelector('form:focus-within');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { start(); });
} else {
  start();
}

