-- StallSpot · 2400 · photo credit for event covers. Listed markets use licensed Unsplash photos (loaded from
-- images.unsplash.com, as Unsplash's API terms require) with the photographer credited on the event page.
-- Organizers' own uploads have no credit. Additive.
alter table public.events add column cover_credit text check (char_length(cover_credit) <= 200);
