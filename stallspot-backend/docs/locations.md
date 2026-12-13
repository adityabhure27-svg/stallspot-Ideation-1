# Locations (countries, states, cities)

StallSpot keeps a read-only list of 250 countries, 5,327 states/provinces and 156,166 cities and towns
(India: 36 states and union territories, 4,335 cities and towns) in `public.geo_countries`, `public.geo_states`
and `public.geo_cities` (migration `20261206001100_geo_locations.sql`, about 22 MB).

- **Linking:** events (`geo_city_id`, `geo_state_id`) and organizer/vendor profiles (`geo_city_id`) are linked
  automatically from their typed city/state by triggers. Names match case-insensitively within the country;
  a named state wins, then the larger city. Profiles match within India.
- **Unlisted places:** a town that isn't in the list stays exactly as typed with `geo_city_id` null (the state is
  still linked when it matches). Admins list them with `admin_unlisted_places()`.
- **Loading / refreshing:** `scripts/load_geo.py` (admin sign-in, batches of 5,000 through `admin_load_geo`, then
  `admin_relink_geo`). Loads are upserts and audited (`geo.loaded`). Nothing else in the database is touched.
- **Access:** anyone can read the list; nobody can write it except through the admin RPC.

## Source and licence

Countries States Cities Database by dr5hn, npm package `@countrystatecity/countries` 3.0.1, licensed under the
Open Database License (ODbL-1.0): https://opendatacommons.org/licenses/odbl/1-0/ — the package's NOTICE files list
the upstream sources. StallSpot stores a reduced copy (no translations, native names or wiki ids).

**Attribution required wherever the list is shown to users** (pickers, filters): "Location data © Countries States
Cities Database contributors, ODbL." Add it to the site footer when the location screens ship.
