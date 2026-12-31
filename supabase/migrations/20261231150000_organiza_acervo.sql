begin;

-- O catálogo público referencia os arquivos estáticos já publicados.
create table public.portfolio_albums (
  slug text primary key,
  title text not null,
  category text not null,
  position integer not null
);

create table public.portfolio_photos (
  album_slug text not null references public.portfolio_albums(slug) on delete cascade,
  src text not null,
  alt text not null,
  instagram_post text,
  position integer not null,
  primary key (album_slug, position)
);

-- As fotos privadas continuam no bucket. Estas tabelas guardam seus metadados.
create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references public.galleries(id) on delete cascade,
  path text not null,
  name text not null,
  position bigint not null,
  created_at timestamptz not null default now(),
  unique (gallery_id, path),
  unique (gallery_id, id)
);
create index gallery_photos_order_idx on public.gallery_photos(gallery_id, position);

create table public.gallery_selections (
  gallery_id uuid not null references public.galleries(id) on delete cascade,
  photo_id uuid not null,
  selected_at timestamptz not null default now(),
  primary key (gallery_id, photo_id),
  foreign key (gallery_id, photo_id)
    references public.gallery_photos(gallery_id, id) on delete cascade
);

alter table public.portfolio_albums enable row level security;
alter table public.portfolio_photos enable row level security;
alter table public.gallery_photos enable row level security;
alter table public.gallery_selections enable row level security;
revoke all on public.portfolio_albums, public.portfolio_photos,
  public.gallery_photos, public.gallery_selections from public, anon, authenticated;
grant select on public.portfolio_albums, public.portfolio_photos to service_role;
grant select, insert, update, delete on public.gallery_photos, public.gallery_selections to service_role;

-- Mantém a versão anterior da API compatível durante a troca de deploy.
-- A escrita nos campos JSON da galeria atualiza os registros relacionados.
create function public.sync_gallery_contents() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  photos_changed boolean;
  selections_changed boolean;
begin
  if tg_op = 'INSERT' then
    photos_changed := true;
    selections_changed := true;
  else
    photos_changed := new.photos is distinct from old.photos;
    selections_changed := new.selected is distinct from old.selected;
  end if;

  if photos_changed then
    insert into public.gallery_photos (gallery_id, path, name, position)
    select new.id, p.item->>'path', coalesce(p.item->>'name', 'Foto'), p.ord - 1
    from jsonb_array_elements(new.photos) with ordinality as p(item, ord)
    where nullif(p.item->>'path', '') is not null
    on conflict (gallery_id, path) do update
      set name = excluded.name, position = excluded.position;

    delete from public.gallery_photos gp where gp.gallery_id = new.id
      and not exists (
        select 1 from jsonb_array_elements(new.photos) p(item)
        where p.item->>'path' = gp.path
      );
  end if;

  if selections_changed or photos_changed then
    delete from public.gallery_selections s where s.gallery_id = new.id
      and not exists (
        select 1 from jsonb_array_elements_text(new.selected) p(path)
        where p.path = (select gp.path from public.gallery_photos gp where gp.id = s.photo_id)
      );
    insert into public.gallery_selections (gallery_id, photo_id)
    select new.id, gp.id from public.gallery_photos gp
    join jsonb_array_elements_text(new.selected) p(path) on p.path = gp.path
    where gp.gallery_id = new.id
    on conflict (gallery_id, photo_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_gallery_contents() from public, anon, authenticated;
create trigger sync_gallery_contents
  after insert or update of photos, selected on public.galleries
  for each row execute function public.sync_gallery_contents();

-- Copia os dados existentes sem alterar os campos legados.
insert into public.gallery_photos (gallery_id, path, name, position)
select g.id, p.item->>'path', coalesce(p.item->>'name', 'Foto'), p.ord - 1
from public.galleries g
cross join lateral jsonb_array_elements(g.photos) with ordinality as p(item, ord)
where nullif(p.item->>'path', '') is not null
on conflict (gallery_id, path) do nothing;

insert into public.gallery_selections (gallery_id, photo_id)
select g.id, gp.id from public.galleries g
cross join lateral jsonb_array_elements_text(g.selected) p(path)
join public.gallery_photos gp on gp.gallery_id = g.id and gp.path = p.path
on conflict (gallery_id, photo_id) do nothing;

insert into public.portfolio_albums (slug, title, category, position) values
  ('musica', 'Som ao vivo', 'Música', 0),
  ('danca', 'Em movimento', 'Dança', 1),
  ('urbana', 'Blumenau', 'Urbana', 2),
  ('natureza', 'Jardim noturno', 'Natureza', 3);

insert into public.portfolio_photos (album_slug, src, alt, instagram_post, position) values
  ('musica', 'fotos/guitarra.jpg', 'Guitarrista de roupa clara com guitarra turquesa sob luzes coloridas', null, 0),
  ('musica', 'fotos/palco.jpg', 'Cantor de óculos ao microfone sob luz azul', 'DXh6E-hjhpt', 1),
  ('musica', 'fotos/box.webp', 'Instrumentista sob luz verde no palco', 'DOKOc9hjlCC', 2),
  ('danca', 'fotos/danca.jpg', 'Dançarina abre a saia estampada no palco', 'DQpRqtDjtmw', 0),
  ('urbana', 'fotos/blumenau.jpg', 'Escada metálica diante de uma parede azul em Blumenau', 'DXhv5kADzre', 0),
  ('natureza', 'fotos/flores.webp', 'Flores amarelas iluminadas à noite', 'DLkatP-OmEw', 0);

notify pgrst, 'reload schema';
commit;
