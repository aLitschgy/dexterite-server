#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-only
# Starts the app image next to PostgreSQL (the official image, DB_IMAGE to override) and
# checks that the server migrates the database, serves the webapp and answers the API.
#   scripts/smoke-image.sh alitschgy/dexterite:dev [expected version]
set -eu
APP_IMAGE=$1
VERSION=${2:-}
DB_IMAGE=${DB_IMAGE:-postgres:18-alpine}
NAME=dexterite-smoke-$$
PORT=${SMOKE_PORT:-3999}

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then docker logs "$NAME-app" 2>&1 | tail -30 || true; fi
  docker rm -f "$NAME-app" "$NAME-db" >/dev/null 2>&1 || true
  docker network rm "$NAME" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

fail() {
  echo "smoke test failed: $1" >&2
  exit 1
}

docker network create "$NAME" >/dev/null
docker run -d --name "$NAME-db" --network "$NAME" \
  -e POSTGRES_USER=dexterite -e POSTGRES_PASSWORD=smoke -e POSTGRES_DB=dexterite \
  "$DB_IMAGE" >/dev/null
i=0
# Over TCP: during its first initialisation the database answers on its socket only.
until docker exec "$NAME-db" pg_isready -h 127.0.0.1 -U dexterite -d dexterite >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -lt 60 ] || fail "the database did not start"
  sleep 1
done

docker run -d --name "$NAME-app" --network "$NAME" -p "127.0.0.1:$PORT:3000" \
  -e DATABASE_URL="postgres://dexterite:smoke@$NAME-db:5432/dexterite" \
  "$APP_IMAGE" >/dev/null
i=0
until curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -lt 60 ] || fail "the server did not answer"
  sleep 1
done

instance=$(curl -fsS "http://127.0.0.1:$PORT/api/v1/instance")
echo "$instance" | grep -q '"setupRequired":true' || fail "unexpected instance: $instance"
if [ -n "$VERSION" ]; then
  echo "$instance" | grep -q "\"version\":\"$VERSION\"" || fail "not version $VERSION: $instance"
fi
curl -fsS "http://127.0.0.1:$PORT/species/1" | grep -q '<div id="root">' ||
  fail "the webapp is not served on its routes"
docker exec "$NAME-app" import-reference >/dev/null 2>&1 &&
  fail "import-reference without a bundle should fail"
echo "smoke test passed: $APP_IMAGE"
