-- StallSpot · 1800 · new lead type 'rsvp' for meetups (StallSpot Gather).
-- On its own because Postgres can't use a new enum value in the same transaction that adds it; 1900 uses it.
alter type public.lead_type add value if not exists 'rsvp';
