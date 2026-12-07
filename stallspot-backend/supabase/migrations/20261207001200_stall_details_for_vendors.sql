-- Stall board: vendors see each stall's note (e.g. "corner, near the entrance") and its category name.
-- Same access rule and same availability logic as before; two columns added to the result.
-- Return type changes, so the function is dropped and re-created with its grants.

drop function public.get_stall_availability(uuid);

create function public.get_stall_availability(p_event uuid)
returns table (stall_id uuid, code text, zone text, category_id uuid, price_amount numeric, has_power boolean, dimensions text,
               marker_x numeric, marker_y numeric, availability text, description text, category_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_public_event(p_event) or private.owns_event(p_event) or private.is_admin()
          or private.staff_has(p_event, 'allocate') or private.staff_has(p_event, 'assistance')) then
    perform private.fail('SS404', 'Event not found');
  end if;
  return query
  select s.id, s.code, s.zone, s.category_id, s.price_amount, s.has_power, s.dimensions, m.x, m.y,
    case
      when s.base_status = 'unavailable' then 'unavailable'
      when exists (select 1 from public.bookings b where b.stall_id = s.id and b.status = 'confirmed') then 'booked'
      when exists (select 1 from public.allocation_proposals a where a.stall_id = s.id and a.status in ('proposed', 'accepted')) then 'held'
      else 'available' end,
    s.description, c.name
  from public.event_stalls s
  left join public.event_stall_markers m on m.stall_id = s.id
  left join public.event_categories c on c.id = s.category_id
  where s.event_id = p_event order by s.sort_order, s.code;
end $$;

revoke execute on function public.get_stall_availability(uuid) from public;
grant execute on function public.get_stall_availability(uuid) to anon, authenticated;
