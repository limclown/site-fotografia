begin;
-- O cancelamento deixa de criar bloqueios. Reservas confirmadas e bloqueios manuais continuam ocupando a data.
drop trigger if exists block_cancelled_day on public.photo_bookings;
-- Remove somente bloqueios técnicos criados na mesma transação do cancelamento.
-- O histórico do pedido cancelado permanece intacto.
delete from public.photo_bookings b
where b.status='blocked' and b.name is null and b.access_hash is null
  and b.day >= (now() at time zone 'America/Sao_Paulo')::date
  and exists (select 1 from public.photo_bookings c
    where c.day=b.day and c.status='cancelled' and c.xmin::text=b.xmin::text)
  and not exists (select 1 from public.photo_bookings a where a.day=b.day and a.status='confirmed')
  and not exists (select 1 from public.photo_messages m where m.booking_id=b.id);
drop function if exists public.block_cancelled_day();
notify pgrst, 'reload schema';
commit;
