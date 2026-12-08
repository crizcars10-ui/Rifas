import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  new URL('../supabase/migrations/20261203150000_idempotent_purchase_and_outbox.sql', import.meta.url),
  'utf8'
);
const frontend = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../x7k9m2p4q8w1n5v3.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const adminApp = readFileSync(new URL('../admin-app.js', import.meta.url), 'utf8');
const deployWorkflow = readFileSync(new URL('../.github/workflows/deploy-cloudflare.yml', import.meta.url), 'utf8');
const sharding = readFileSync(
  new URL('../supabase/migrations/20261203151000_repartition_ticket_inventory_256.sql', import.meta.url),
  'utf8'
);

test('purchase idempotency is serialized and bound to a canonical payload', () => {
  assert.match(migration, /purchase_idempotency/);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /request_hash/);
  assert.match(migration, /create schema if not exists private/i);
  assert.match(migration, /function private\.create_order_idempotent_impl/i);
  assert.match(migration, /function public\.create_order_idempotent/i);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /extensions\.digest\(jsonb_build_object/);
  assert.match(migration, /'sha256'/);
  assert.doesNotMatch(migration, /md5\(/i);
  assert.match(migration, /set search_path = pg_catalog/i);
  assert.match(migration, /v_existing_hash <> v_hash/);
  assert.match(migration, /return v_existing_order/);
  assert.match(migration, /public\.create_order\(r,ced,nm,ph,st,q,mth,pick\)/);
});

test('purchase event is written in the same database transaction', () => {
  assert.match(migration, /insert into public\.purchase_outbox/);
  assert.match(migration, /'purchase\.reserved'/);
  assert.match(migration, /for update skip locked/i);
  assert.match(migration, /claim_purchase_outbox/);
  assert.match(migration, /ack_purchase_outbox/);
  assert.match(migration, /retry_purchase_outbox/);
  assert.match(migration, /status=case when attempts>=12 then 'dead' else 'pending' end/);
});

test('repeating the same proof attachment does not duplicate history', () => {
  assert.match(migration, /v_order\.ref = btrim\(rf\) and v_order\.proof_url = url/);
  assert.match(migration, /if v_order\.ref = btrim\(rf\) and v_order\.proof_url = url then\s+return;/);
});

test('browser keeps a stable idempotency key for the same checkout payload', () => {
  assert.match(app, /rifas:purchase-idempotency:v1/);
  assert.match(app, /getPurchaseRequestKey\(signature\)/);
  assert.match(app, /fingerprint/);
  assert.match(app, /crypto\.subtle\.digest\('SHA-256'/);
  assert.doesNotMatch(app, /JSON\.stringify\(\{signature, key\}\)/);
  assert.match(app, /sb\.rpc\('create_order_idempotent'/);
  assert.match(app, /sb\.rpc\('raffle_reserved'/);
  assert.match(app, /p_idempotency_key: idempotencyKey/);
  assert.match(app, /clearPurchaseRequestKey\(\)/);
  assert.match(app, /result\.error && result\.error\.code === 'PGRST202'/);
});

test('ambiguous proof RPC errors do not cancel a potentially completed order', () => {
  const start = app.indexOf("const ap = await sb.rpc('attach_proof'");
  assert.notEqual(start, -1);
  const end = app.indexOf('\n\n        const code =', start);
  assert.notEqual(end, -1);
  const block = app.slice(start, end);
  assert.match(block, /No cancelar ante un error de red/);
  assert.doesNotMatch(block, /set_order_status/);
});

test('256-way inventory migration preserves uniqueness and validates the cutover', () => {
  assert.match(sharding, /partition by hash \(raffle_id,num\)/i);
  assert.match(sharding, /for i in 0\.\.255 loop/i);
  assert.match(sharding, /primary key \(raffle_id,num\)/i);
  assert.match(sharding, /raffle_inventory_shards/);
  assert.match(sharding, /raffles_initialize_inventory_shards/);
  assert.match(sharding, /initialize_raffle_inventory_shards/);
  assert.match(sharding, /inventory_shard smallint not null default 0/);
  assert.match(sharding, /raffle_reserved\(r uuid\)/);
  assert.match(sharding, /secure_random_integer/);
  assert.doesNotMatch(sharding, /\brandom\(\)/i);
  assert.match(sharding, /v_available > greatest\(q::bigint\*200/);
  assert.match(sharding, /generate_series\(v_start,v_raffle\.total-1\)/);
  assert.match(sharding, /generate_series\(v_start,v_r\.total-1\)/);
  assert.match(sharding, /No hay suficientes boletos disponibles para regenerar/);
  assert.match(sharding, /set reserved_count = reserved_count \+ q, updated_at=clock_timestamp\(\)/);
  assert.match(sharding, /sold_count\s*=\s*sold_count\+v_order\.qty/);
  assert.match(sharding, /set sold_count=sold_count\+v_o\.qty/);
  assert.match(sharding, /lock table public\.raffles in access exclusive mode/i);
  assert.match(sharding, /lock table public\.orders in access exclusive mode/i);
  assert.match(sharding, /lock table public\.tickets in access exclusive mode/i);
  assert.doesNotMatch(sharding, /update public\.raffles\s+set (?:reserved_count|sold_count|sold)/i);
  assert.match(sharding, /if v_old <> v_new then/i);
  assert.match(sharding, /tickets_legacy_20261204/);
  assert.match(sharding, /create policy tickets_staff_read/);
  assert.match(sharding, /create or replace function public\.my_orders/);
  assert.match(sharding, /create or replace function public\.get_taken_tickets/);
  assert.match(sharding, /create or replace function public\.raffle_sold/);
  assert.match(sharding, /create or replace function public\.ticket_owner_public/);
  assert.match(sharding, /create or replace function public\.tickets_available/);
  assert.doesNotMatch(sharding, /drop table public\.tickets_legacy_20261204/i);
  assert.equal((sharding.match(/\$function\$/g) || []).length % 2, 0);
  assert.match(sharding, /function private\.create_order_impl/i);
  assert.match(sharding, /function public\.create_order\(/i);
  assert.match(sharding, /function private\.raffle_reserved_impl/i);
  assert.match(sharding, /function public\.raffle_reserved\(/i);
});

test('public and admin pages contain no inline scripts or HTML event handlers', () => {
  for (const [filename, html] of [['index.html', frontend], ['x7k9m2p4q8w1n5v3.html', admin]]) {
    const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    const inline = blocks.filter(match => !/\bsrc\s*=/i.test(match[1] || '') && (match[2] || '').trim());
    assert.equal(inline.length, 0, filename + ' contains inline scripts');
    assert.doesNotMatch(html, /\son(?:click|load|error)\s*=/i, filename + ' contains inline event handlers');
  }
  assert.match(frontend, /src="\/app\.js"/);
  assert.match(admin, /src="\/admin-app\.js"/);
  assert.doesNotMatch(app, /\son(?:click|error)\s*=/i);
  assert.match(app, /data-fallback="reveal"/);
  assert.match(app, /document\.addEventListener\('error'/);
  assert.doesNotMatch(app, /Math\.random\(\)/);
  assert.doesNotMatch(adminApp, /Math\.random\(\)/);
  assert.match(app, /crypto\.getRandomValues/);
  assert.match(adminApp, /crypto\.getRandomValues/);
});

test('production deploy uses the Wrangler version validated by CI', () => {
  assert.match(deployWorkflow, /cloudflare\/wrangler-action@v4/);
  assert.match(deployWorkflow, /wranglerVersion: ["']4\.171\.0["']/);
});
