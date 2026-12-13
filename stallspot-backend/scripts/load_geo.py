"""Load countries, states and cities into StallSpot (public.geo_* tables) through the admin-only RPC.

Source: Countries States Cities Database by dr5hn, npm package @countrystatecity/countries (ODbL-1.0).
Download and unpack it first (any folder), then point this script at its dist/data directory:

  python3 scripts/load_geo.py <dist/data dir> --emit <out dir>             # write lean JSON + CSV only
  python3 scripts/load_geo.py <dist/data dir> --url <SUPABASE_URL> --anon <publishable key> \
          --admin-email <admin email>                                       # password read from $ADMIN_PASSWORD

Only reference data is sent; it never touches events, bookings or users (admin_relink_geo re-links them afterwards).
"""
import argparse, csv, glob, json, os, sys, urllib.request

BATCH = 5000


def num(v, cast=float):
    try:
        return cast(v) if v not in (None, '') else None
    except (TypeError, ValueError):
        return None


def build(data_dir):
    countries, states, cities = [], [], []
    for meta_path in sorted(glob.glob(os.path.join(data_dir, '*', 'meta.json'))):
        cdir = os.path.dirname(meta_path)
        m = json.load(open(meta_path, encoding='utf-8'))
        tzs = m.get('timezones') or []
        countries.append({'code': m['iso2'], 'name': m['name'], 'phone_code': m.get('phonecode') or None,
                          'currency': m.get('currency') or None, 'emoji': m.get('emoji') or None,
                          'timezone': (tzs[0].get('zoneName') if tzs and isinstance(tzs[0], dict) else None)})
        st_path = os.path.join(cdir, 'states.json')
        st_tz = {}
        for s in (json.load(open(st_path, encoding='utf-8')) if os.path.exists(st_path) else []):
            st_tz[s['id']] = s.get('timezone') or None
            states.append({'id': s['id'], 'country_code': m['iso2'], 'code': s.get('iso2') or None, 'name': s['name'],
                           'kind': s.get('type') or None, 'lat': num(s.get('latitude')), 'lng': num(s.get('longitude')),
                           'timezone': s.get('timezone') or None})
        for cpath in glob.glob(os.path.join(cdir, '*', 'cities.json')):
            for c in json.load(open(cpath, encoding='utf-8')):
                if c.get('state_id') not in st_tz:
                    continue  # city without a known state: skip rather than guess
                tz = c.get('timezone') or None
                cities.append({'id': c['id'], 'state_id': c['state_id'], 'country_code': m['iso2'], 'name': c['name'],
                               'lat': num(c.get('latitude')), 'lng': num(c.get('longitude')),
                               'population': num(c.get('population'), int),
                               'timezone': tz if tz and tz != st_tz.get(c['state_id']) else None})
    cities.sort(key=lambda r: r['id'])
    return countries, states, cities


def call(url, anon, token, path, body):
    req = urllib.request.Request(url + path, data=json.dumps(body).encode(), method='POST', headers={
        'apikey': anon, 'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read() or 'null')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('data_dir'); ap.add_argument('--emit'); ap.add_argument('--url'); ap.add_argument('--anon')
    ap.add_argument('--admin-email')
    a = ap.parse_args()
    countries, states, cities = build(a.data_dir)
    print(f'{len(countries)} countries, {len(states)} states, {len(cities)} cities')
    if a.emit:
        os.makedirs(a.emit, exist_ok=True)
        for name, rows in (('countries', countries), ('states', states), ('cities', cities)):
            with open(os.path.join(a.emit, f'{name}.csv'), 'w', newline='', encoding='utf-8') as f:
                w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
        return
    if not (a.url and a.anon and a.admin_email and os.environ.get('ADMIN_PASSWORD')):
        sys.exit('need --url, --anon, --admin-email and $ADMIN_PASSWORD (or --emit)')
    url = a.url.rstrip('/')
    token = call(url, a.anon, a.anon, '/auth/v1/token?grant_type=password',
                 {'email': a.admin_email, 'password': os.environ['ADMIN_PASSWORD']})['access_token']
    for kind, rows in (('countries', countries), ('states', states), ('cities', cities)):
        done = 0
        for i in range(0, len(rows), BATCH):
            done += call(url, a.anon, token, '/rest/v1/rpc/admin_load_geo', {'p_kind': kind, 'p_rows': rows[i:i + BATCH]})
        print(f'{kind}: {done} rows')
    print('re-linked records:', call(url, a.anon, token, '/rest/v1/rpc/admin_relink_geo', {}))


if __name__ == '__main__':
    main()
