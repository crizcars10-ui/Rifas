import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const created = new Counter('orders_created');
const rejected = new Counter('orders_rejected');
const successRate = new Rate('order_creation_success');
const createLatency = new Trend('create_order_latency', true);

const baseUrl = (__ENV.SUPABASE_URL || '').replace(/\/$/, '');
const anonKey = __ENV.SUPABASE_ANON_KEY || '';
const raffleId = __ENV.LOAD_TEST_RAFFLE_ID || '';
const testQty = Number(__ENV.LOAD_TEST_QTY || 1);
const environment = (__ENV.LOAD_TEST_ENV || '').toLowerCase();
const confirmed = __ENV.LOAD_TEST_CONFIRM === 'YES';

if (!confirmed || environment !== 'staging') {
  throw new Error('Bloqueado: exige LOAD_TEST_ENV=staging y LOAD_TEST_CONFIRM=YES.');
}
if (!baseUrl || !anonKey || !raffleId) {
  throw new Error('Faltan SUPABASE_URL, SUPABASE_ANON_KEY o LOAD_TEST_RAFFLE_ID.');
}
if (/rifas-aa-073e\.vercel\.app|dyzlprijwoxyxvynlkai/i.test(baseUrl)) {
  throw new Error('Bloqueado: el endpoint de producción conocido no puede usarse para carga.');
}
if (!Number.isInteger(testQty) || testQty < 1 || testQty > 100) {
  throw new Error('LOAD_TEST_QTY debe ser un entero entre 1 y 100.');
}

export const options = {
  scenarios: {
    purchase_burst: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: 10 },
        { duration: '1m', target: 50 },
        { duration: '2m', target: 100 },
        { duration: '2m', target: 250 },
        { duration: '1m', target: 500 },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<2000', 'p(99)<5000'],
    order_creation_success: ['rate>0.98'],
  },
  discardResponseBodies: false,
};

export default function () {
  const unique = `${__VU}-${__ITER}-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const ced = 'V' + String((__VU * 100000 + __ITER) % 90000000 + 10000000);
  const payload = JSON.stringify({
    r: raffleId,
    ced,
    nm: 'USUARIO PRUEBA CARGA',
    ph: '555' + String(__VU).padStart(7, '0'),
    st: 'LOAD-' + unique.slice(0, 48),
    q: testQty,
    mth: 'LOAD_TEST',
    pick: null,
  });
  const response = http.post(baseUrl + '/rest/v1/rpc/create_order', payload, {
    headers: {
      apikey: anonKey,
      Authorization: 'Bearer ' + anonKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Client-Info': 'rifas-k6-load-test',
    },
    tags: { endpoint: 'create_order' },
    timeout: '15s',
  });

  createLatency.add(response.timings.duration);
  const ok = check(response, {
    'create_order responde 2xx': r => r.status >= 200 && r.status < 300,
    'create_order devuelve UUID': r => {
      try { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(r.json())); }
      catch (_) { return false; }
    },
  });
  successRate.add(ok);
  if (ok) created.add(1);
  else rejected.add(1);
  sleep(0.2);
}
