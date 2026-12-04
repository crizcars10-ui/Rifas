-- Minimal PostgreSQL 17 fixture for compiling and smoke-testing the production migrations.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create or replace function auth.uid() returns uuid
language sql stable as $$ select null::uuid $$;
create or replace function auth.role() returns text
language sql stable as $$ select current_setting('request.jwt.claim.role',true) $$;

create or replace function public.has_admin_permission(text) returns boolean
language sql stable as $function$ select true $function$;
create or replace function public.is_admin() returns boolean
language sql stable as $function$ select true $function$;

create table public.raffles (
  id uuid primary key,
  title text not null,
  total integer not null,
  min_qty integer not null default 1,
  max_qty integer not null default 100,
  price_usd numeric not null default 1,
  rate numeric not null default 1,
  status text not null default 'activa',
  paused boolean not null default false,
  pick_mode text not null default 'random',
  reserved_count integer not null default 0,
  sold_count integer not null default 0,
  sold integer not null default 0
);

create table public.orders (
  id uuid not null,
  raffle_id uuid not null references public.raffles(id),
  cedula text not null,
  name text not null,
  phone text not null,
  state text,
  qty integer not null,
  method text not null,
  status text not null,
  amount_bs numeric,
  amount_currency numeric,
  currency text,
  fx_rate_snapshot numeric,
  requested_nums integer[],
  expires_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz,
  approved_at timestamptz,
  approved_by uuid,
  cancel_reason text,
  ref text,
  proof_url text,
  primary key (created_at,id)
) partition by range (created_at);
create table public.orders_default partition of public.orders default;

create table public.tickets (
  id uuid not null default gen_random_uuid(),
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  order_id uuid not null,
  num integer not null,
  created_at timestamptz default now(),
  primary key (raffle_id,id),
  unique (raffle_id,num)
) partition by hash (raffle_id);
do $$
begin
  for i in 0..3 loop
    execute format(
      'create table public.tickets_fixture_%s partition of public.tickets for values with (modulus 4,remainder %s)',
      i,i
    );
  end loop;
end;
$$;

create table public.ticket_history (
  raffle_id uuid not null,
  ticket_num integer not null,
  action text not null,
  order_id uuid,
  buyer_name text,
  buyer_cedula text,
  buyer_phone text,
  buyer_email text,
  metadata jsonb,
  created_at timestamptz not null default now()
);
create table public.ticket_events (
  raffle_id uuid not null,
  num integer not null,
  order_id uuid,
  buyer_name text,
  buyer_cedula text,
  buyer_phone text,
  event_type text not null,
  reason text,
  ref text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create table public.payment_reference_claims (
  ref_key text primary key,
  order_id uuid not null,
  raffle_id uuid not null
);

create or replace function public.create_order(
  r uuid, ced text, nm text, ph text, st text, q integer, mth text, pick integer[] default null
) returns uuid
language sql security definer
set search_path=pg_catalog,public
as $$ select gen_random_uuid() $$;

create or replace function public.raffle_sold(r uuid)
returns integer language sql stable security definer
set search_path=pg_catalog,public
as $$ select 0 $$;

insert into public.raffles(id,title,total,min_qty,max_qty,price_usd,rate,status,paused,pick_mode)
values
('11111111-1111-4111-8111-111111111111','Fixture existing',10000,1,100,1,1,'activa',false,'random');
