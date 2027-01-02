begin;
-- Pedidos existentes e reservas confirmadas permanecem preservados.
alter table public.photo_bookings
  add column if not exists quote jsonb,
  add column if not exists quote_accepted_at timestamptz,
  add column if not exists entry_verified_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='public.photo_bookings'::regclass and conname='photo_quote_accept_requires_quote') then
    alter table public.photo_bookings add constraint photo_quote_accept_requires_quote check (quote_accepted_at is null or quote is not null);
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.photo_bookings'::regclass and conname='photo_entry_requires_acceptance') then
    alter table public.photo_bookings add constraint photo_entry_requires_acceptance check (entry_verified_at is null or quote_accepted_at is not null);
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
