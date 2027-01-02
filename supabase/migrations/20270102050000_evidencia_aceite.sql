begin;
-- Aceites anteriores permanecem válidos com a evidência técnica ausente.
alter table public.photo_bookings add column if not exists rules_acceptance_evidence jsonb;
alter table public.photo_bookings add constraint photo_rules_evidence_object
  check (rules_acceptance_evidence is null or (
    jsonb_typeof(rules_acceptance_evidence) = 'object'
    and rules_acceptance_evidence ? 'id'
    and rules_acceptance_evidence ? 'acceptedAt'
    and rules_acceptance_evidence ? 'version'
    and rules_accepted_at is not null
    and rules_version is not null
    and rules_acceptance_evidence->>'version' = rules_version
  ));
create unique index photo_rules_evidence_id on public.photo_bookings
  ((rules_acceptance_evidence->>'id')) where rules_acceptance_evidence is not null;
notify pgrst, 'reload schema';
commit;
