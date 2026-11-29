/* ============================================================================
 * RIFAS — CONFIGURACIÓN CENTRAL DEL CLIENTE
 * Versión: 2.0.0
 * Compatible con los consumidores actuales: window.CFG, SB_URL, SB_KEY,
 * BRAND, ADMIN_PATH y ADMIN_FALLBACK.
 *
 * IMPORTANTE:
 * - SB_KEY debe ser una clave PUBLICABLE de Supabase (publishable/anon).
 * - Nunca colocar aquí service_role, sb_secret ni credenciales privadas.
 * - La clave publicable es visible desde el navegador: la seguridad real
 *   depende de RLS, grants y validaciones/autorización dentro de RPC/SQL.
 * - ADMIN_PATH es una ruta de navegación, no un mecanismo de autorización.
 * ========================================================================== */
(function initRifasConfig(global) {
  'use strict';

  const VERSION = '2.0.0';

  // --------------------------------------------------------------------------
  // 1. CONFIGURACIÓN DEL PROYECTO
  // --------------------------------------------------------------------------
  // Mantener estos valores sincronizados con el proyecto de Supabase y los
  // nombres reales de los archivos publicados en el mismo sitio.
  const RAW = {
    SB_URL: 'https://dyzlprijwoxyxvynlkai.supabase.co',
    SB_KEY: 'sb_publishable_4OpNmHNYMaWWCJOO_kVHyw__khB6weR',
    BRAND: 'Rifas',
    DOPAMINE_SUITE: true,
    ADMIN_PATH: 'x7k9m2p4q8w1n5v3.html',
    ADMIN_FALLBACK: 'x7k9m2p4q8w1n5v3.html'
  };

  // --------------------------------------------------------------------------
  // 2. UTILIDADES DE NORMALIZACIÓN Y VALIDACIÓN
  // --------------------------------------------------------------------------
  const text = (value, fallback = '') =>
    typeof value === 'string' ? value.trim() : fallback;

  function validateSupabaseUrl(value) {
    const candidate = text(value);
    if (!candidate || /^(PEGA|TU_|YOUR_)/i.test(candidate)) {
      return { value: '', error: 'SB_URL está vacío o conserva un valor de ejemplo.' };
    }

    try {
      const url = new URL(candidate);
      const host = url.hostname.toLowerCase();
      const allowedHost =
        host.endsWith('.supabase.co') ||
        host === 'localhost' ||
        host === '127.0.0.1';

      const local = host === 'localhost' || host === '127.0.0.1';
      if (!allowedHost || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
        return { value: '', error: 'SB_URL debe ser un endpoint HTTPS válido de Supabase.' };
      }
      if (url.username || url.password || url.search || url.hash) {
        return { value: '', error: 'SB_URL no debe contener credenciales, query ni fragmentos.' };
      }

      return { value: url.origin.replace(/\/+$/, ''), error: '' };
    } catch (_) {
      return { value: '', error: 'SB_URL no es una URL válida.' };
    }
  }

  function validateSupabasePublicKey(value) {
    const candidate = text(value);
    if (!candidate || /^(PEGA|TU_|YOUR_)/i.test(candidate)) {
      return { value: '', error: 'SB_KEY está vacío o conserva un valor de ejemplo.' };
    }
    if (/^(sb_secret_|service_role)/i.test(candidate)) {
      return { value: '', error: 'No se permite una clave secreta o service_role en el frontend.' };
    }

    // Formatos admitidos: nueva clave publishable y JWT anon heredado.
    const isPublishable = /^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(candidate);
    const isLegacyAnonJwt =
      candidate.split('.').length === 3 &&
      /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(candidate);

    if (!isPublishable && !isLegacyAnonJwt) {
      return {
        value: '',
        error: 'SB_KEY no parece una clave publicable/anon válida de Supabase.'
      };
    }
    return { value: candidate, error: '' };
  }

  function validateRelativePage(value, fallback) {
    const candidate = text(value, fallback);
    // Solo rutas relativas del mismo sitio. Bloquea esquemas, traversal,
    // barras invertidas, query strings y fragmentos.
    if (
      !candidate ||
      candidate.startsWith('/') ||
      candidate.startsWith('//') ||
      /[\\?#:%]/.test(candidate) ||
      !/^[A-Za-z0-9._/-]+$/.test(candidate) ||
      candidate.split('/').some(part => !part || part === '.' || part === '..')
    ) {
      return { value: fallback, error: `Ruta inválida: se aplicó ${fallback}.` };
    }
    return { value: candidate, error: '' };
  }

  function deepFreeze(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.freeze(value);
    Object.keys(value).forEach(key => deepFreeze(value[key]));
    return value;
  }

  // --------------------------------------------------------------------------
  // 3. ENTORNO Y PARÁMETROS CRÍTICOS
  // --------------------------------------------------------------------------
  const urlResult = validateSupabaseUrl(RAW.SB_URL);
  const keyResult = validateSupabasePublicKey(RAW.SB_KEY);
  const adminResult = validateRelativePage(RAW.ADMIN_PATH, 'x7k9m2p4q8w1n5v3.html');
  const fallbackResult = validateRelativePage(RAW.ADMIN_FALLBACK, 'admin.html');

  const errors = [
    urlResult.error,
    keyResult.error,
    adminResult.error,
    fallbackResult.error
  ].filter(Boolean);

  const hostname = global.location && global.location.hostname
    ? global.location.hostname.toLowerCase()
    : '';
  const isRFC1918 = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})$/;
  const isLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.local') ||
    isRFC1918.test(hostname);
  const isProduction = !!hostname && !isLocal;

  // --------------------------------------------------------------------------
  // 4. MONEDAS Y MÉTODOS DE PAGO
  // --------------------------------------------------------------------------
  // Catálogo auxiliar/documental. El flujo actual continúa usando los campos
  // y valores guardados en app_settings.payment_methods y en cada pedido.
  // No se inventan tasas de cambio: la tasa efectiva debe venir del sistema.
  const CURRENCIES = {
    VES:  { code: 'VES', name: 'Bolívar venezolano', locale: 'es-VE', decimals: 2 },
    USD:  { code: 'USD', name: 'Dólar estadounidense', locale: 'en-US', decimals: 2 },
    USDT: { code: 'USDT', name: 'Tether', locale: 'en-US', decimals: 2, suffix: 'USDT' },
    COP:  { code: 'COP', name: 'Peso colombiano', locale: 'es-CO', decimals: 0 },
    PEN:  { code: 'PEN', name: 'Sol peruano', locale: 'es-PE', decimals: 2 },
    MXN:  { code: 'MXN', name: 'Peso mexicano', locale: 'es-MX', decimals: 2 },
    EUR:  { code: 'EUR', name: 'Euro', locale: 'es-ES', decimals: 2 }
  };

  const PAYMENT_METHODS = [
    { code: 'pago_movil', label: 'Pago Móvil (Venezuela)', currency: 'VES' },
    { code: 'transferencia', label: 'Transferencia bancaria', currency: 'VES' },
    { code: 'zelle', label: 'Zelle', currency: 'USD' },
    { code: 'binance', label: 'Binance / USDT', currency: 'USDT' },
    { code: 'internacional', label: 'Otro país / moneda', currency: 'OTHER' }
  ];

  function normalizeCurrency(value, fallback = 'VES') {
    const code = text(value).toUpperCase();
    return Object.prototype.hasOwnProperty.call(CURRENCIES, code) ? code : fallback;
  }

  function formatMoney(amount, currency = 'VES', options = {}) {
    const code = normalizeCurrency(currency);
    const meta = CURRENCIES[code];
    const numeric = Number(amount);
    const safeAmount = Number.isFinite(numeric) ? numeric : 0;
    const min = Number.isInteger(options.minimumFractionDigits)
      ? options.minimumFractionDigits
      : meta.decimals;
    const max = Number.isInteger(options.maximumFractionDigits)
      ? options.maximumFractionDigits
      : meta.decimals;

    try {
      const formatted = new Intl.NumberFormat(options.locale || meta.locale, {
        minimumFractionDigits: min,
        maximumFractionDigits: Math.max(min, max)
      }).format(safeAmount);

      if (meta.suffix) return `${formatted} ${meta.suffix}`;
      try {
        return new Intl.NumberFormat(options.locale || meta.locale, {
          style: 'currency',
          currency: code,
          minimumFractionDigits: min,
          maximumFractionDigits: Math.max(min, max)
        }).format(safeAmount);
      } catch (_) {
        return `${formatted} ${code}`;
      }
    } catch (_) {
      return `${safeAmount.toFixed(meta.decimals)} ${code}`;
    }
  }

  // --------------------------------------------------------------------------
  // 5. POLÍTICA OPERATIVA / BAJA CONECTIVIDAD
  // --------------------------------------------------------------------------
  // Política orientativa para futuras operaciones de LECTURA. No se ejecutan
  // reintentos automáticos desde este archivo. Las escrituras de compra,
  // aprobación, cancelación o asignación NO deben reintentarse a ciegas:
  // podrían duplicar operaciones si el primer intento sí llegó al servidor.
  const NETWORK = {
    onlineHintEnabled: true,
    readRetry: {
      maxAttempts: 3,
      baseDelayMs: 700,
      maxDelayMs: 4000,
      jitter: true
    },
    writeRetry: {
      maxAttempts: 1,
      automaticRetry: false
    },
    respectReducedMotion: true
  };

  const FEATURES = {
    currencyHelpers: true,
    paymentMethodCatalog: true,
    networkHints: true,
    persistentOfflinePurchases: false
  };

  // --------------------------------------------------------------------------
  // 6. CONFIGURACIÓN PÚBLICA Y COMPATIBILIDAD LEGACY
  // --------------------------------------------------------------------------
  const CFG = {
    VERSION,
    SB_URL: urlResult.value,
    SB_KEY: keyResult.value,
    BRAND: text(RAW.BRAND, 'Rifas') || 'Rifas',
    ADMIN_PATH: adminResult.value,
    ADMIN_FALLBACK: fallbackResult.value,

    // Diagnóstico no sensible: nunca incluir la clave en logs ni mensajes.
    IS_VALID: !!(urlResult.value && keyResult.value),
    CONFIG_ERRORS: errors,
    ENV: {
      hostname,
      isLocal,
      isProduction
    },

    DEFAULT_CURRENCY: 'VES',
    CURRENCIES,
    PAYMENT_METHODS,
    NETWORK,
    FEATURES,

    normalizeCurrency,
    formatMoney
  };

  deepFreeze(CFG);

  // Mantiene el contrato que esperan index.html y los paneles administrativos.
  // Definición no escribible para evitar mutaciones accidentales en runtime.
  try {
    Object.defineProperty(global, 'CFG', {
      value: CFG,
      enumerable: true,
      configurable: false,
      writable: false
    });
  } catch (_) {
    global.CFG = CFG;
  }

  // Diagnóstico seguro: no imprimir URL completa ni clave.
  if (errors.length && global.console && typeof global.console.error === 'function') {
    global.console.error('[Rifas CFG] Configuración inválida:', errors);
  }
})(window);
