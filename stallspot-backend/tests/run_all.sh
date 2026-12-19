#!/usr/bin/env bash
# Fresh DB → migrations → helpers → flow/security tests → concurrency test.
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL="psql -h /tmp -p 54322 -U postgres -d stallspot_test -v ON_ERROR_STOP=1 -q"
./tests/reset_local.sh >/dev/null
$PSQL -f tests/test_helpers.sql
$PSQL -f tests/test_flows_and_security.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|passed|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_discovery.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_cancellation.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_geo.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_stall_board.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_brand_alerts.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_plans.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_compliance.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_family.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_listings.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_vendor_brands.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_brand_census.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_partner_census.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_listings_no_org.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_team_ids.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_support_sales.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_hosted_listed.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
$PSQL -f tests/test_hardening.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'
./tests/test_concurrency.sh
$PSQL -f tests/test_event_edges.sql 2>&1 | grep -E 'NOTICE:  ok|FAIL|ERROR|^ +[0-9]+ \|' | sed 's/^psql:[^:]*:[0-9]*: //'  # last: it cancels the shared test event
