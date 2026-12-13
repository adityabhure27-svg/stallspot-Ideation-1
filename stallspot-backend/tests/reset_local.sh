#!/usr/bin/env bash
# Recreate a clean local database: Supabase shim + all migrations in order.
set -euo pipefail
PSQL="psql -h /tmp -p 54322 -U postgres -v ON_ERROR_STOP=1 -q"
DB=${DB:-stallspot_test}
$PSQL -d postgres -c "drop database if exists $DB with (force);" -c "create database $DB;"
$PSQL -d $DB -f "$(dirname "$0")/_supabase_shim.sql"
for f in "$(dirname "$0")"/../supabase/migrations/*.sql; do
  echo "applying $(basename "$f")"
  $PSQL -d $DB -f "$f"
done
echo "OK: $DB ready"
