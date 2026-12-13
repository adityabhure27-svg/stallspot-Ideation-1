-- One-off (owner, 13 Dec 2026): delete the empty "StallSpot" placeholder organizer that used to hold listed markets.
-- Run after migration 3200 (which moves every listing off it). Does nothing if any event still belongs to it.
-- Also removes its private details and the organizer role it gave the owner's second account (cascade).
do $$
declare org uuid := 'a9c91092-6228-4642-85f5-6f6e2db8f253';
begin
  if not exists (select 1 from public.organizer_profiles where id = org) then raise notice 'placeholder already gone'; return; end if;
  if exists (select 1 from public.events where organizer_id = org) then raise notice 'placeholder still has events: not deleted'; return; end if;
  insert into public.audit_logs (actor_role, action, entity_type, entity_id, organizer_id, reason)
  values ('service', 'organizer.deleted', 'organizer', org, null, 'Owner, 13 Dec 2026: empty placeholder that held listed markets before they became organizer-less');
  delete from public.organizer_profiles where id = org;
  raise notice 'placeholder organizer deleted';
end $$;
