import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = (__ENV.SUPABASE_URL || '').replace(/\/$/, '');
const ANON_KEY = __ENV.SUPABASE_ANON_KEY || '';
const RAFFLE_ID = __ENV.RAFFLE_ID || '';
const QTY = Number(__ENV.QTY || 1);
const VUS = Number(__ENV.VUS || 25);
const DURATION = __ENV.DURATION || '2m';
const LOAD_TEST_ENV = (__ENV.LOAD_TEST_ENV || '').toLowerCase();
const LOAD_TEST_CONFIRM = __ENV.LOAD_TEST_CONFIRM === 'YES';

// Bloqueo preventivo: este test nunca debe generar tráfico contra producción.
if (LOAD_TEST_ENV !== 'staging' || !LOAD_TEST_CONFIRM) {
  throw new Error('Bloqueado: exige LOAD_TEST_ENV=staging y LOAD_TEST_CONFIRM=YES.');
}
if (/dyzlprijwoxyxvynlkai/i.test(BASE_URL)) {
  throw new Error('Bloqueado: el proyecto Supabase de producción no puede usarse para carga.');
}
if (!BASE_URL || !ANON_KEY || !RAFFLE_ID) {
  throw new Error('Faltan SUPABASE_URL, SUPABASE_ANON_KEY o RAFFLE_ID.');
}
if (!Number.isInteger(QTY) || QTY < 1 || QTY > 100) {
  throw new Error('QTY debe ser un entero entre 1 y 100.');
}
if (!Number.isInteger(VUS) || VUS < 1 || VUS > 500) {
  throw new Error('VUS debe ser un entero entre 1 y 500.');
}

export const options = {
  scenarios: {
    concurrent_ticket_reservations: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: Math.max(1, Math.floor(VUS / 4)) },
        { duration: '45s', target: Math.max(1, Math.floor(VUS / 2)) },
        { duration: DURATION, target: VUS },
        { duration: '20s', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  if (!BASE_URL || !ANON_KEY || !RAFFLE_ID) {
    throw new Error('Define SUPABASE_URL, SUPABASE_ANON_KEY y RAFFLE_ID.');
  }

  const unique = __VU + '-' + __ITER + '-' + Date.now();
  const payload = JSON.stringify({
    r: RAFFLE_ID,
    ced: 'LOAD-' + unique,
    nm: 'Prueba de carga',
    ph: '0000000000',
    st: 'LOAD TEST',
    q: QTY,
    mth: 'LOAD_TEST',
    pick: null,
  });

  const response = http.post(
    BASE_URL + '/rest/v1/rpc/create_order',
    payload,
    {
      headers: {
        apikey: ANON_KEY,
        Authorization: 'Bearer ' + ANON_KEY,
        'Content-Type': 'application/json',
      },
      tags: { rpc: 'create_order' },
      timeout: '15s',
    }
  );

  check(response, {
    'HTTP 200': (r) => r.status === 200,
    'devuelve UUID de pedido': (r) => {
      if (r.status !== 200) return false;
      try {
        const id = JSON.parse(r.body);
        return typeof id === 'string' && id.length === 36;
      } catch (_) {
        return false;
      }
    },
  });

  sleep(0.1);
}
