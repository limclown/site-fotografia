begin;
alter table public.photo_bookings
  add column if not exists rules_accepted_at timestamptz,
  add column if not exists rules_version text;
alter table public.photo_bookings drop constraint if exists photo_entry_requires_acceptance;
alter table public.photo_bookings add constraint photo_entry_requires_acceptance
  check (entry_verified_at is null or quote_accepted_at is not null or (quote is not null and rules_accepted_at is not null));
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='public.photo_bookings'::regclass and conname='photo_rules_accept_pair') then
    alter table public.photo_bookings add constraint photo_rules_accept_pair
      check ((rules_accepted_at is null) = (rules_version is null));
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
