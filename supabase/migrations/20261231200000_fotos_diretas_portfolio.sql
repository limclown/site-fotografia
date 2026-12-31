begin;

-- Arquivos enviados diretamente ao portfólio, independentes das galerias.
create table public.portfolio_assets (
  path text primary key check (path ~ '^portfolio/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpeg|png|webp)$'),
  created_at timestamptz not null default now()
);
alter table public.portfolio_assets enable row level security;
revoke all on public.portfolio_assets from public, anon, authenticated;
grant select, insert, update, delete on public.portfolio_assets to service_role;

notify pgrst, 'reload schema';
commit;
