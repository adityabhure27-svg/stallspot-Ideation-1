#!/usr/bin/env bash
# Concurrency: N organizer sessions race to propose the SAME stall to N different vendors at the same instant.
# Expectation: exactly one proposal succeeds; every other session gets SS409; the stall has one active allocation.
set -euo pipefail
PSQL="psql -h /tmp -p 54322 -U postgres -d stallspot_test -v ON_ERROR_STOP=1 -qAt"
N=${N:-10}
OUT=$(mktemp -d)

# Setup: N fresh vendors, each with an open request at the mela. Uses stall B-12 (still available after the flow tests).
$PSQL <<SQL >/dev/null
select t.root();
insert into auth.users (id, email)
  select ('c0000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, 'racer' || i || '@test.in' from generate_series(1, $N) i;
do \$\$ declare i int; begin
  for i in 1..$N loop
    perform t.login(('c0000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid);
    perform public.become_vendor('Racer ' || i);
    perform t.put('race_req_' || i, public.submit_booking_request(t.get('mela')));
  end loop;
  perform t.root();
end \$\$;
SQL

# Race: all sessions wait for the same wall-clock instant, then propose B-12.
START=$(( $(date +%s) + 2 ))
for i in $(seq 1 $N); do
  (
    $PSQL >"$OUT/$i.out" 2>&1 <<SQL || true
select pg_sleep(greatest(0, $START - extract(epoch from clock_timestamp())));
select t.login(t.get('rohan'));
select 'WON ' || public.propose_allocation(t.get('race_req_$i'), t.get('stall_B12'));
SQL
  ) &
done
wait

WON=$(grep -l '^WON ' "$OUT"/*.out | wc -l)
LOST=$(grep -l 'SS409' "$OUT"/*.out | wc -l)
ACTIVE=$($PSQL -c "select count(*) from public.allocation_proposals where stall_id = t.get('stall_B12') and status in ('proposed','accepted')")
echo "concurrency: sessions=$N won=$WON rejected_SS409=$LOST active_allocations_on_B12=$ACTIVE"
if [ "$WON" -eq 1 ] && [ "$LOST" -eq $((N - 1)) ] && [ "$ACTIVE" -eq 1 ]; then
  echo "NOTICE:  ok  concurrent proposals for one stall: exactly one wins"
else
  echo "FAIL: concurrency"; cat "$OUT"/*.out; exit 1
fi

# Belt and braces: bypass the RPC lock entirely and insert directly as a privileged role — the unique index must still refuse.
if $PSQL -c "insert into public.allocation_proposals (request_id, event_id, stall_id, vendor_user_id, status)
             select r.id, r.event_id, t.get('stall_B12'), r.vendor_user_id, 'proposed' from public.booking_requests r where r.id = t.get('race_req_1')" 2>"$OUT/direct.err"; then
  echo "FAIL: direct duplicate insert succeeded"; exit 1
elif grep -q 'one_active_allocation_per_stall\|one_live_proposal_per_request' "$OUT/direct.err"; then
  echo "NOTICE:  ok  database unique index blocks a duplicate even without the RPC"
else
  echo "FAIL: unexpected error"; cat "$OUT/direct.err"; exit 1
fi
rm -rf "$OUT"
