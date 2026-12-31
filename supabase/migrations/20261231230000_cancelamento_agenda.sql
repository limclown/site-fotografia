begin;
-- O bloqueio é independente do histórico. Liberá-lo não reabre a conversa.
create function public.block_cancelled_day() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.day >= (now() at time zone 'America/Sao_Paulo')::date then
    insert into public.photo_bookings(day,status) values (new.day,'blocked')
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger block_cancelled_day after update of status on public.photo_bookings
for each row when (new.status='cancelled' and old.status<>'cancelled')
execute function public.block_cancelled_day();

insert into public.photo_bookings(day,status)
select distinct day,'blocked' from public.photo_bookings
where status='cancelled' and day >= (now() at time zone 'America/Sao_Paulo')::date
on conflict do nothing;

create function public.require_open_booking() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.photo_bookings where id=new.booking_id and status in ('pending','confirmed') for share;
  if not found then
    raise exception 'Pedido encerrado' using errcode='23514';
  end if;
  return new;
end $$;
create trigger require_open_booking before insert on public.photo_messages
for each row execute function public.require_open_booking();
commit;
