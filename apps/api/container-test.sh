#!/usr/bin/env bash
# Start an image and check what a deployment relies on. Usage: container-test.sh IMAGE
set -euo pipefail

image=$1
fail() { echo "FAIL: $*" >&2; exit 1; }

id=$(docker run -d --platform linux/amd64 -p 127.0.0.1::4322 "$image")
trap 'docker rm -f -v "$id" > /dev/null' EXIT

healthy=
for _ in {1..20}; do
  if docker exec "$id" wget -q -O /dev/null http://127.0.0.1:4322/api/oakspire; then healthy=yes; break; fi
  sleep 0.5
done
[ -n "$healthy" ] || { docker logs "$id" >&2; fail 'wget health check'; }

[ "$(docker exec "$id" id -u)" != 0 ] || fail 'the server runs as root'
url=http://$(docker port "$id" 4322/tcp | head -n 1)/api/oakspire
answer=$(curl -sS "$url")
grep -q '^{"mock":true,"stats":{' <<< "$answer" || fail "no mock data: ${answer:0:200}"
status=$(curl -sS -o /dev/null -w '%{http_code}' -X POST "$url/runs")
[ "$status" = 503 ] || fail "uploads are not off: $status"
echo "$image: all checks passed"
