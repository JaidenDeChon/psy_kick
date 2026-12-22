#!/usr/bin/env bash
# Replays the 2026-12-22 audit's database attacks against a throwaway Postgres.
# Needs a Postgres server you can create databases on; never point it at Supabase.
#   PGHOST=localhost PGUSER=postgres supabase/tests/security/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db="${PSY_TEST_DB:-psy_kick_security_test}"
psql_q() { psql -v ON_ERROR_STOP=1 -q "$@"; }
dropdb --if-exists "$db"
createdb "$db"
psql_q -d "$db" -f "$here/00_supabase_stub.sql"
for f in "$here"/../../migrations/*.sql; do
  psql_q -d "$db" -f "$f" 2> >(grep -v NOTICE >&2)
done
psql_q -d "$db" -f "$here/10_fixture.sql"
psql_q -d "$db" -f "$here/20_attacks.sql"
dropdb "$db"
