begin;

-- As edições são independentes das galerias privadas e do acervo de origem.
create table public.portfolio_page_edits (
  page_key text primary key check (page_key ~ '^(curated:[a-z0-9-]+|gallery:[0-9a-f-]{36}|custom:[0-9a-f-]{36})$'),
  title text not null check (char_length(title) between 1 and 60),
  category text not null check (char_length(category) between 1 and 30),
  description text not null default '' check (char_length(description) <= 1000),
  photos jsonb not null check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 500),
  position integer not null check (position between 0 and 9999),
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.portfolio_page_edits enable row level security;
revoke all on public.portfolio_page_edits from public, anon, authenticated;
grant select, insert, update, delete on public.portfolio_page_edits to service_role;

notify pgrst, 'reload schema';
commit;
