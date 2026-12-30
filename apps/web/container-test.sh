#!/usr/bin/env bash
# Start an image and check what a deployment relies on. Usage: container-test.sh IMAGE
set -euo pipefail

image=$1
dist=$(dirname "$0")/dist
fail() { echo "FAIL: $*" >&2; exit 1; }

id=$(docker run -d --platform linux/amd64 -p 127.0.0.1::80 "$image")
trap 'docker rm -f "$id" > /dev/null' EXIT

platform=$(docker image inspect -f '{{.Os}}/{{.Architecture}}' "$image")
[ "$platform" = linux/amd64 ] || fail "platform is $platform"

healthy=
for _ in {1..20}; do
  if docker exec "$id" wget -q -O /dev/null http://127.0.0.1:80/; then healthy=yes; break; fi
  sleep 0.5
done
[ -n "$healthy" ] || { docker logs "$id" >&2; fail 'wget health check'; }

url=http://$(docker port "$id" 80/tcp | head -n 1)
wasm=$(cd "$dist" && find . -name '*.wasm' -print -quit)
[ -n "$wasm" ] || fail 'dist has no WASM file'

# PATH STATUS FILE: the response must have the status, the robots header and the content of the file.
check() {
  local headers
  headers=$(curl -sS -D - -o /dev/null "$url$1" | tr -d '\r')
  grep -q "^HTTP/1.1 $2 " <<< "$headers" || fail "$1 is not $2: $headers"
  grep -qix 'x-robots-tag: noindex,nofollow' <<< "$headers" || fail "$1 has no robots header"
  grep -qix 'x-content-type-options: nosniff' <<< "$headers" || fail "$1 has no nosniff header"
  grep -qi "^content-security-policy: .*frame-ancestors 'none'" <<< "$headers" || fail "$1 can be framed"
  [ -z "${3-}" ] || curl -sS "$url$1" | cmp - "$dist/$3" || fail "$1 differs from $3"
}
check / 200 index.html
check /sim/combat/ 200 sim/combat/index.html
check "/${wasm#./}" 200 "$wasm"
check /missing-page 404 404.html
check /wiki/item/missing/ 404 404.html
# The API is another container. Without it, only its own requests fail.
check /api/oakspire 502

for path in / "/${wasm#./}"; do
  for encoding in gzip zstd; do
    curl -sS -D - -o /dev/null -H "Accept-Encoding: $encoding" "$url$path" | tr -d '\r' |
      grep -ix "content-encoding: $encoding" > /dev/null || fail "$path is not compressed with $encoding"
  done
done
echo "$image: all checks passed"
