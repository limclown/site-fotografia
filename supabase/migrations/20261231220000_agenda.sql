begin;
create table public.photo_bookings (
 id uuid primary key default gen_random_uuid(), day date not null,
 status text not null default 'pending' check (status in ('pending','confirmed','cancelled','blocked')),
 name text, email text, phone text, details text, access_hash text unique,
 created_at timestamptz not null default now(),
 check(status='blocked' or (name is not null and access_hash is not null and (email is not null or phone is not null)))
);
create unique index photo_busy_day on public.photo_bookings(day) where status in ('blocked','confirmed');
create index photo_booking_inbox on public.photo_bookings(created_at desc);
create table public.photo_messages (
 id bigint generated always as identity primary key,
 booking_id uuid not null references public.photo_bookings(id),
 sender text not null check(sender in ('client','owner')),
 message text not null check(char_length(message) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index photo_thread on public.photo_messages(booking_id,id);
alter table public.photo_bookings enable row level security;
alter table public.photo_messages enable row level security;
revoke all on public.photo_bookings, public.photo_messages from public, anon, authenticated;
grant select,insert,update,delete on public.photo_bookings to service_role;
grant select,insert on public.photo_messages to service_role;
notify pgrst, 'reload schema';
commit;
