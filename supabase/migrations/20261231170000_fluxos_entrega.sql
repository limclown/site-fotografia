begin;

alter table public.galleries
  add column mode text not null default 'selection' check (mode in ('selection','delivery')),
  add column confirmed_at timestamptz;
-- Entregas anteriores já liberavam todos os originais.
update public.galleries set mode='delivery' where delivered and deleting_at is null;
alter table public.galleries add constraint gallery_selection_delivery_confirmed
  check (mode<>'selection' or not delivered or confirmed_at is not null);

create table public.gallery_finals (
  gallery_id uuid not null references public.galleries(id) on delete cascade,
  source_path text not null,
  path text not null unique,
  name text not null,
  created_at timestamptz not null default now(),
  primary key (gallery_id,source_path),
  foreign key (gallery_id,source_path) references public.gallery_photos(gallery_id,path) on delete cascade
);
alter table public.gallery_finals enable row level security;
revoke all on public.gallery_finals from public, anon, authenticated;
grant select, insert, update, delete on public.gallery_finals to service_role;

create function public.confirm_gallery_selection(album uuid, expected jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare g public.galleries;
begin
  select * into g from public.galleries where id=album for update;
  if not found or g.deleting_at is not null or g.mode<>'selection' or g.delivered
    or g.confirmed_at is not null or jsonb_array_length(g.selected)=0
    or not (g.selected @> expected and expected @> g.selected) then
    raise exception 'A seleção mudou ou não está disponível';
  end if;
  update public.galleries set confirmed_at=now() where id=album;
end;
$$;

create function public.attach_gallery_final(album uuid, source text, final_path text, final_name text) returns void
language plpgsql security invoker set search_path = '' as $$
declare g public.galleries;
begin
  select * into g from public.galleries where id=album for update;
  if not found or g.deleting_at is not null or g.mode<>'selection' or g.confirmed_at is null
    or g.delivered or not (g.selected ? source)
    or split_part(final_path,'/',1)<>album::text
    or substring(final_path from 38) !~ '^[0-9a-f-]{36}[.](jpeg|png|webp)$'
    or length(final_name)>255 then
    raise exception 'Foto final indisponível';
  end if;
  insert into public.gallery_finals(gallery_id,source_path,path,name)
  values(album,source,final_path,final_name)
  on conflict (gallery_id,source_path) do update set path=excluded.path,name=excluded.name;
end;
$$;

create function public.validate_gallery_delivery() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (old.confirmed_at is not null or old.delivered) and
    (new.photos is distinct from old.photos or new.selected is distinct from old.selected) then
    raise exception 'A seleção ou entrega já foi encerrada';
  end if;
  if new.mode='selection' and new.delivered and not old.delivered then
    if new.confirmed_at is null or jsonb_array_length(new.selected)=0 or exists (
      select 1 from jsonb_array_elements_text(new.selected) s(path)
      left join public.gallery_finals f on f.gallery_id=new.id and f.source_path=s.path
      where f.path is null
    ) then raise exception 'Confirme e prepare todas as fotos selecionadas'; end if;
  end if;
  return new;
end;
$$;
create trigger validate_gallery_delivery before update on public.galleries
  for each row execute function public.validate_gallery_delivery();

create function public.gallery_delivery_files(album uuid)
returns table(path text,name text,sort_order bigint)
language sql stable security invoker set search_path = '' as $$
  select p.path,p.name,p.position from public.galleries g
    join public.gallery_photos p on p.gallery_id=g.id
    where g.id=album and g.mode='delivery' and g.delivered and g.deleting_at is null
  union all
  select f.path,f.name,p.position from public.galleries g
    join public.gallery_photos p on p.gallery_id=g.id
    join public.gallery_finals f on f.gallery_id=g.id and f.source_path=p.path
    where g.id=album and g.mode='selection' and g.delivered and g.deleting_at is null
      and g.selected ? p.path;
$$;
revoke all on function public.confirm_gallery_selection(uuid,jsonb),
  public.attach_gallery_final(uuid,text,text,text), public.validate_gallery_delivery(),
  public.gallery_delivery_files(uuid) from public, anon, authenticated;
grant execute on function public.confirm_gallery_selection(uuid,jsonb),
  public.attach_gallery_final(uuid,text,text,text), public.gallery_delivery_files(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
