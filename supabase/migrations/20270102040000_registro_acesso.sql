begin;

create table public.photo_login_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  attempted_email text not null check (char_length(attempted_email) <= 254),
  kind text not null check (kind in ('password','code_request','code_verify')),
  outcome text not null check (outcome in (
    'denied','auth_unavailable','delivery_failed','rate_limited','account_mismatch','notification_failed'
  ))
);
alter table public.photo_login_events enable row level security;
revoke all on public.photo_login_events from public, anon, authenticated;
grant select, insert on public.photo_login_events to service_role;

create table public.photo_login_alert_delivery (
  singleton boolean primary key default true check (singleton),
  reserved_at timestamptz not null default now()
);
alter table public.photo_login_alert_delivery enable row level security;
revoke all on public.photo_login_alert_delivery from public, anon, authenticated;
grant select, insert, update on public.photo_login_alert_delivery to service_role;

-- Registra cada falha e reserva no máximo um aviso a cada cinco minutos.
create function public.record_photo_login_event(attempted_email text, kind text, outcome text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  should_notify boolean := false;
begin
  insert into public.photo_login_events(attempted_email, kind, outcome)
    values (left(coalesce(attempted_email, ''), 254), kind, outcome);
  if outcome = 'denied' then
    with reserved as (
      insert into public.photo_login_alert_delivery(singleton) values (true)
      on conflict(singleton) do update set reserved_at = now()
      where public.photo_login_alert_delivery.reserved_at <= now() - interval '5 minutes'
      returning singleton
    )
    select exists(select 1 from reserved) into should_notify;
  end if;
  return should_notify;
end;
$$;
revoke all on function public.record_photo_login_event(text,text,text) from public, anon, authenticated;
grant execute on function public.record_photo_login_event(text,text,text) to service_role;

notify pgrst, 'reload schema';
commit;
