begin;

alter table public.galleries add column deleting_at timestamptz;
alter table public.galleries add constraint galleries_deleting_private
  check (deleting_at is null or not published);

-- Desativa o link antes de remover os arquivos. A operação pode ser repetida.
create function public.begin_gallery_deletion(album uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.galleries set deleting_at=now(), published=false, code=gen_random_uuid()
  where id=album and deleting_at is null;
  if not found and not exists (select 1 from public.galleries where id=album and deleting_at is not null) then
    raise exception 'Galeria indisponível';
  end if;
end;
$$;
revoke all on function public.begin_gallery_deletion(uuid) from public, anon, authenticated;
grant execute on function public.begin_gallery_deletion(uuid) to service_role;
grant delete on public.galleries to service_role;

create function public.block_deleted_gallery_updates() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.deleting_at is not null then
    raise exception 'Galeria em processo de exclusão';
  end if;
  return new;
end;
$$;
revoke all on function public.block_deleted_gallery_updates() from public, anon, authenticated;
create trigger block_deleted_gallery_updates before update on public.galleries
  for each row execute function public.block_deleted_gallery_updates();

notify pgrst, 'reload schema';
commit;
