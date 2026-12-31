begin;
alter table public.portfolio_page_edits add column order_only boolean not null default false;
grant usage on sequence public.photo_messages_id_seq to service_role;
create function public.check_photo_booking() returns trigger
language plpgsql set search_path = '' as $$
begin
 if new.status='pending' then
   if exists(select 1 from public.photo_bookings where day=new.day and status in ('blocked','confirmed')) then
     raise exception 'Data ocupada' using errcode='23505';
   end if;
   if (select count(*) from public.photo_bookings where created_at > now()-interval '1 hour'
       and (email=new.email or phone=new.phone))>=5 then
     raise exception 'Limite de pedidos' using errcode='P0001';
   end if;
 end if;
 return new;
end $$;
create trigger check_photo_booking before insert on public.photo_bookings for each row execute function public.check_photo_booking();
create function public.check_photo_message() returns trigger
language plpgsql set search_path = '' as $$
begin
 if new.sender='client' and (select count(*) from public.photo_messages where booking_id=new.booking_id
   and sender='client' and created_at>now()-interval '1 minute')>=12 then
   raise exception 'Limite de mensagens' using errcode='P0001';
 end if;
 return new;
end $$;
create trigger check_photo_message before insert on public.photo_messages for each row execute function public.check_photo_message();
notify pgrst, 'reload schema';
commit;
