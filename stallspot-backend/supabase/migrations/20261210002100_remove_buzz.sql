-- StallSpot · 2100 · Buzz (Adhi's separate flea-market tracker) leaves StallSpot Dev.
-- Buzz's tables were added to Dev directly on 3 Dec (never part of this repo) because of the free-plan project limit.
-- On 10 Dec they were copied to the Smashers project (227 rows, verified identical), the daily Buzz sweep was repointed
-- there, and they were dropped here. StallSpot never used them. "if exists" keeps this harmless on a fresh database.
drop function if exists public.buzz_upsert(text, jsonb), public.buzz_delete(text, text), public.buzz_change_pin(text, text),
  public.buzz_set_pin(text), public.buzz_check(text), public.buzz_pin_is_set(), public._buzz_ok(text);
drop table if exists public.buzz_events, public.buzz_settings;
