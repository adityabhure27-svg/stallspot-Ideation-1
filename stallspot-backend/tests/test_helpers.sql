-- Test helpers: switch identity, assert, expect errors, stash ids.
create schema if not exists t;
create table if not exists t.ids (k text primary key, v uuid);
create table if not exists t.results (n serial, name text, passed boolean, detail text);
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant all on all sequences in schema t to anon, authenticated;

create or replace function t.login(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, false);
  perform set_config('role', 'authenticated', false);
end $$;
create or replace function t.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, false);
  perform set_config('role', 'anon', false);
end $$;
create or replace function t.get(key text) returns uuid language sql stable as $$ select v from t.ids where k = key $$;
create or replace function t.put(key text, val uuid) returns uuid language sql as $$
  insert into t.ids values (key, val) on conflict (k) do update set v = excluded.v returning v $$;
create or replace function t.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  insert into t.results (name, passed, detail) values (name, coalesce(cond, false), null);
  if not coalesce(cond, false) then raise exception 'FAIL: %', name; end if;
  raise notice 'ok  %', name;
end $$;
create or replace function t.throws(stmt text, expect text, name text) returns void language plpgsql as $$
declare msg text; st text;
begin
  begin
    execute stmt;
  exception when others then
    get stacked diagnostics msg = message_text, st = returned_sqlstate;
    if msg like expect || '%' or st = expect then
      insert into t.results (name, passed, detail) values (name, true, msg);
      raise notice 'ok  % (%)', name, left(msg, 90);
      return;
    end if;
    insert into t.results (name, passed, detail) values (name, false, msg);
    raise exception 'FAIL: % — expected %, got % / %', name, expect, st, msg;
  end;
  insert into t.results (name, passed, detail) values (name, false, 'no error');
  raise exception 'FAIL: % — expected error %, but statement succeeded', name, expect;
end $$;
grant execute on all functions in schema t to anon, authenticated;
