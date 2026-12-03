-- Cover the new raffle foreign keys and common ticket-event lookups.
-- Creating on the partitioned parent propagates indexes to existing partitions.
create index if not exists ticket_events_raffle_num_time_idx
  on public.ticket_events (raffle_id, num, created_at desc);
create index if not exists payment_reference_claims_raffle_idx
  on public.payment_reference_claims (raffle_id);
