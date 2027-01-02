begin;
-- Os dados de identificação são cifrados no servidor antes de chegar ao banco.
alter table public.photo_bookings
  add column if not exists contractor_identity text,
  add column if not exists contractor_identity_at timestamptz,
  add column if not exists contractor_notice_version text;

alter table public.photo_bookings add constraint photo_contractor_identity_complete
  check ((contractor_identity is null and contractor_identity_at is null and contractor_notice_version is null)
    or (contractor_identity is not null and contractor_identity_at is not null and contractor_notice_version is not null));

notify pgrst, 'reload schema';
commit;
