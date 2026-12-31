create table public.galleries (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  code uuid unique not null default gen_random_uuid(),
  photos jsonb not null default '[]',
  selected jsonb not null default '[]',
  delivered boolean not null default false,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.galleries enable row level security;
revoke all on public.galleries from public, anon, authenticated;
grant select, insert, update on public.galleries to service_role;

create function public.append_photo(album uuid, photo jsonb)
returns void language sql security invoker set search_path = '' as $$
  update public.galleries set photos = photos || jsonb_build_array(photo)
  where id = album and not photos @> jsonb_build_array(photo);
$$;
revoke all on function public.append_photo(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.append_photo(uuid,jsonb) to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('pics','pics',false,52428800,array['image/jpeg','image/png','image/webp']);
