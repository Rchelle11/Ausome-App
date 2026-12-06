#!/usr/bin/env bash
# Applies all migrations + seed to a throwaway local PostgreSQL cluster and runs RLS tests.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
TMP="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
cleanup() { $RUNAS "$PGBIN/pg_ctl" -D "$TMP/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$TMP"; }
RUNAS=""
trap cleanup EXIT
RUNAS=""
if [ "$(id -u)" = "0" ]; then chown -R postgres "$TMP"; RUNAS="runuser -u postgres --"; fi
$RUNAS "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
$RUNAS "$PGBIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k $TMP" -l "$TMP/log" start >/dev/null
PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/supabase/tests/stubs.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "applying $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f "$ROOT/supabase/seed.sql"
set +e
OUT="$("${PSQL[@]}" -f "$ROOT/supabase/tests/rls_test.sql" 2>&1)"; CODE=$?
set -e
echo "$OUT" | grep -E "ok -|PASSED|ERROR|FAILED" | sed -E 's/^psql:[^ ]+ (NOTICE|ERROR): +/\1 /'
if [ $CODE -eq 0 ]; then
  "${PSQL[@]}" -f "$ROOT/supabase/seed_community_dev.sql"
  echo "dev sample community seed loads: $("${PSQL[@]}" -tA -c "select count(*) from public.community_posts where is_seed")" sample posts
  "${PSQL[@]}" -f "$ROOT/supabase/seed_specialists_dev.sql"
  echo "dev sample specialists load: $("${PSQL[@]}" -tA -c "select count(*) from public.specialists where is_seed and public.specialist_listed(id)")" listed samples
  # Account deletion (admin or self) removes listings and then auth users with the service role;
  # check nothing (foreign keys, triggers) blocks it once there is real data.
  "${PSQL[@]}" -c "delete from public.specialists; delete from auth.users;"
  echo "account purge: $("${PSQL[@]}" -tA -c "select count(*) from public.users")" users left, $("${PSQL[@]}" -tA -c "select count(*) from public.specialists") listings left
fi
exit $CODE
