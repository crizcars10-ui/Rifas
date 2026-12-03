import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const successfulClaims = new Counter('successful_ticket_claims');
const expectedConflicts = new Counter('expected_ticket_conflicts');
const unexpectedResponses = new Rate('unexpected_ticket_responses');
const latency = new Trend('ticket_contention_latency', true);

const baseUrl = (__ENV.SUPABASE_URL || '').replace(/\/$/, '');
const anonKey = __ENV.SUPABASE_ANON_KEY || '';
const raffleId = __ENV.LOAD_TEST_RAFFLE_ID || '';
const ticketNum = Number(__ENV.LOAD_TEST_TICKET_NUM);
const environment = (__ENV.LOAD_TEST_ENV || '').toLowerCase();

if (__ENV.LOAD_TEST_CONFIRM !== 'YES' || environment !== 'staging') {
  throw new Error('Bloqueado: exige LOAD_TEST_ENV=staging y LOAD_TEST_CONFIRM=YES.');
}
if (!baseUrl || !anonKey || !raffleId || !Number.isInteger(ticketNum) || ticketNum < 0) {
  throw new Error('Faltan SUPABASE_URL, SUPABASE_ANON_KEY, LOAD_TEST_RAFFLE_ID o LOAD_TEST_TICKET_NUM válido.');
}
if (/rifas-aa-073e\.vercel\.app|dyzlprijwoxyxvynlkai/i.test(baseUrl)) {
  throw new Error('Bloqueado: el endpoint de producción conocido no puede usarse para carga.');
}

export const options = {
  scenarios: {
    same_ticket_race: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '15s', target: 50 },
        { duration: '30s', target: 150 },
        { duration: '45s', target: 500 },
        { duration: '15s', target: 0 },
      ],
      gracefulRampDown: '15s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<2000', 'p(99)<5000'],
    unexpected_ticket_responses: ['rate<0.01'],
    successful_ticket_claims: ['count==1'],
  },
};

export default function () {
  const unique = `${__VU}-${__ITER}-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const ced = 'V' + String((__VU * 100000 + __ITER) % 90000000 + 10000000);
  const payload = JSON.stringify({
    r: raffleId,
    ced,
    nm: 'USUARIO PRUEBA COLISION',
    ph: '556' + String(__VU).padStart(7, '0'),
    st: 'LOAD TEST',
    q: 1,
    mth: 'LOAD_TEST',
    pick: [ticketNum],
  });
  const response = http.post(baseUrl + '/rest/v1/rpc/create_order', payload, {
    headers: {
      apikey: anonKey,
      Authorization: 'Bearer ' + anonKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Client-Info': 'rifas-k6-contention-test',
    },
    tags: { endpoint: 'create_order_same_ticket' },
    timeout: '15s',
  });

  latency.add(response.timings.duration);
  const success = response.status >= 200 && response.status < 300;
  const expectedConflict = response.status >= 400 && response.status < 500;
  successfulClaims.add(success ? 1 : 0);
  expectedConflicts.add(expectedConflict ? 1 : 0);
  unexpectedResponses.add(!(success || expectedConflict));
  check(response, {
    'respuesta es éxito único o conflicto controlado': () => success || expectedConflict,
    'la reserva ganadora devuelve UUID': () => {
      if (!success) return true;
      try { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(response.json())); }
      catch (_) { return false; }
    },
  });
}
