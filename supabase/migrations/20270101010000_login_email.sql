begin;
create table public.photo_login_delivery (
  singleton boolean primary key default true check (singleton),
  sent_at timestamptz not null default now()
);
alter table public.photo_login_delivery enable row level security;
revoke all on public.photo_login_delivery from public, anon, authenticated;
grant select, insert, update on public.photo_login_delivery to service_role;

create function public.reserve_photo_login() returns boolean
language sql security invoker set search_path = '' as $$
  with reserved as (
    insert into public.photo_login_delivery(singleton) values(true)
    on conflict(singleton) do update set sent_at=now()
    where public.photo_login_delivery.sent_at <= now() - interval '60 seconds'
    returning singleton
  )
  select exists(select 1 from reserved);
$$;
revoke all on function public.reserve_photo_login() from public, anon, authenticated;
grant execute on function public.reserve_photo_login() to service_role;
notify pgrst, 'reload schema';
commit;
