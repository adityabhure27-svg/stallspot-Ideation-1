-- StallSpot · 2200 · new lead type 'interest': a vendor taps "I want a stall here" on a listed market.
-- On its own because Postgres can't use a new enum value in the same transaction that adds it; 2300 uses it.
alter type public.lead_type add value if not exists 'interest';
