#!/usr/bin/env bash
# Smaller development stack for Cloud machines where the Supabase CLI image cannot fit.
set -euo pipefail
cd "$(dirname "$(realpath "$0")")/.."
stack_dir=/workspace/.gigworker-cache/local-stack
umask 077
mkdir -p "$stack_dir"
export npm_config_cache=/workspace/.gigworker-cache/npm DENO_DIR=/workspace/.gigworker-cache/deno

if [ "${1:-}" = '--install' ]; then
  docker pull postgres:17-alpine
  docker pull supabase/gotrue:v2.186.0
  docker pull supabase/storage-api:v1.35.3
  docker pull postgrest/postgrest:v14.3
  npm exec --yes --package=deno@2.9.6 -- deno --version
  npm exec --yes --package=deno@2.9.6 -- deno cache --frozen --node-modules-dir=none \
    supabase/functions/delete-account/index.ts supabase/functions/assistant-intent/index.ts
  exit
fi

if [ ! -f "$stack_dir/stack.env" ]; then
  node --input-type=module > "$stack_dir/stack.env" <<'JS'
import { createHmac, randomBytes } from 'node:crypto'
const secret = randomBytes(48).toString('hex')
console.log('SMOKE_JWT=' + secret)
console.log('SMOKE_DB_PASSWORD=' + randomBytes(24).toString('hex'))
for (const [name, role] of [['SMOKE_ANON', 'anon'], ['SMOKE_SERVICE', 'service_role']]) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const claims = Buffer.from(JSON.stringify({ role, iss: 'supabase' })).toString('base64url')
  const token = header + '.' + claims
  console.log(name + '=' + token + '.' + createHmac('sha256', secret).update(token).digest('base64url'))
}
JS
fi
source "$stack_dir/stack.env"

start_container() {
  local name=$1
  shift
  if docker container inspect "$name" >/dev/null 2>&1; then
    docker start "$name" >/dev/null
  else
    docker run -d --name "$name" --network gigworker-smoke "$@" >/dev/null
  fi
}

wait_for() {
  for attempt in $(seq 1 45); do
    if "$@" >/dev/null 2>&1; then return; fi
    sleep 1
  done
  printf 'Timed out waiting for %s\n' "$*" >&2
  return 1
}

if ! docker network inspect gigworker-smoke >/dev/null 2>&1; then docker network create gigworker-smoke >/dev/null; fi
start_container gigworker-smoke-db -e POSTGRES_PASSWORD="$SMOKE_DB_PASSWORD" postgres:17-alpine
wait_for docker exec gigworker-smoke-db pg_isready -U postgres -h 127.0.0.1
sql() { docker exec -i gigworker-smoke-db psql -X -q -v ON_ERROR_STOP=1 -U postgres "$@"; }
sql <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
grant anon, authenticated, service_role to postgres;
create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
create schema if not exists gigworker_local;
create table if not exists gigworker_local.migrations (name text primary key);
create extension if not exists pgcrypto with schema extensions;
grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
create or replace function auth.uid() returns uuid language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
create or replace function auth.role() returns text language sql stable as
$$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') $$;
SQL

dburl="postgres://postgres:$SMOKE_DB_PASSWORD@gigworker-smoke-db:5432/postgres"
start_container gigworker-smoke-auth -p 127.0.0.1:54325:9999 \
  -e API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="$dburl?search_path=auth,public,extensions" -e DB_NAMESPACE=auth \
  -e GOTRUE_SITE_URL=http://127.0.0.1:3000 -e GOTRUE_JWT_SECRET="$SMOKE_JWT" -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_EXTERNAL_PHONE_ENABLED=true -e GOTRUE_SMS_AUTOCONFIRM=false -e GOTRUE_SMS_PROVIDER=twilio \
  -e GOTRUE_SMS_TWILIO_ACCOUNT_SID=local-test-only -e GOTRUE_SMS_TWILIO_AUTH_TOKEN=local-test-only \
  -e GOTRUE_SMS_TWILIO_MESSAGE_SERVICE_SID=local-test-only -e GOTRUE_SMS_MAX_FREQUENCY=1s \
  -e GOTRUE_SMS_TEST_OTP=919000000001:135790,919000000002:246802 supabase/gotrue:v2.186.0

start_container gigworker-smoke-storage -p 127.0.0.1:54327:5000 \
  -e DATABASE_URL="$dburl" -e DATABASE_SEARCH_PATH=storage,public,extensions \
  -e ANON_KEY="$SMOKE_ANON" -e SERVICE_KEY="$SMOKE_SERVICE" -e AUTH_JWT_SECRET="$SMOKE_JWT" \
  -e STORAGE_PUBLIC_URL=http://127.0.0.1:54321 -e REQUEST_ALLOW_X_FORWARDED_PATH=true \
  -e FILE_SIZE_LIMIT=5242880 -e STORAGE_BACKEND=file -e FILE_STORAGE_BACKEND_PATH=/var/lib/storage \
  -e TENANT_ID=local -e REGION=local -e ENABLE_IMAGE_TRANSFORMATION=false supabase/storage-api:v1.35.3

wait_for curl -fsS http://127.0.0.1:54325/health
wait_for curl -fsS http://127.0.0.1:54327/status
for path in supabase/migrations/*.sql; do
  name=${path##*/}
  [[ $name =~ ^[A-Za-z0-9_]+\.sql$ ]] || exit 1
  applied=$(sql -Atc "select 1 from gigworker_local.migrations where name = '$name'")
  if [ "$applied" != '1' ]; then
    { printf 'begin;\n'; cat "$path"; printf "\ninsert into gigworker_local.migrations values ('%s');\ncommit;\n" "$name"; } | sql
  fi
done

start_container gigworker-smoke-rest -p 127.0.0.1:54326:3000 \
  -e PGRST_DB_URI="$dburl" -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET="$SMOKE_JWT" -e PGRST_DB_MAX_ROWS=1000 postgrest/postgrest:v14.3
sql -c "notify pgrst, 'reload schema'"

if [ ! -f .env.local ]; then
  printf 'EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321\nEXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=%s\n' "$SMOKE_ANON" > .env.local
fi

export SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY="$SMOKE_ANON" SUPABASE_SERVICE_ROLE_KEY="$SMOKE_SERVICE"
exec node scripts/cloud-gateway.mjs
