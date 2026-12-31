begin;

alter table public.portfolio_page_edits
  add column deleted_at timestamptz;

notify pgrst, 'reload schema';
commit;
