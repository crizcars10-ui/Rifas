-- Enforce raffle ownership on partitioned operational tables.
-- ON DELETE CASCADE preserves the existing delete_raffle_complete() behavior.
alter table public.orders
  add constraint orders_raffle_fk
  foreign key (raffle_id) references public.raffles(id) on delete cascade;
alter table public.tickets
  add constraint tickets_raffle_fk
  foreign key (raffle_id) references public.raffles(id) on delete cascade;
alter table public.ticket_events
  add constraint ticket_events_raffle_fk
  foreign key (raffle_id) references public.raffles(id) on delete cascade;
alter table public.ticket_history
  add constraint ticket_history_raffle_fk
  foreign key (raffle_id) references public.raffles(id) on delete cascade;
alter table public.payment_reference_claims
  add constraint payment_reference_claims_raffle_fk
  foreign key (raffle_id) references public.raffles(id) on delete cascade;
