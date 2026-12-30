#!/usr/bin/env bash
# Test a pushed digest, then point its version tag and :production at it.
# Usage: publish.sh IMAGE DIGEST VERSION APP
set -euo pipefail

image=$1 digest=$2 version=$3 app=$4
fail() { echo "FAIL: $*" >&2; exit 1; }
digest_of() { docker buildx imagetools inspect "$image:$1" --format '{{.Manifest.Digest}}'; }

[[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || fail "not a digest: $digest"

# A published version never changes. Only a missing tag may be created.
if found=$(digest_of "$version" 2>&1); then
  [ "$found" = "$digest" ] || fail "$version already exists as $found"
elif ! grep -qi 'not found' <<< "$found"; then
  fail "could not look up $version: $found"
fi

docker pull --platform linux/amd64 "$image@$digest"
"$(dirname "$0")/../apps/$app/container-test.sh" "$image@$digest"

# --prefer-index=false copies the tested manifest, so the digest stays the same.
# The version comes last: if a step fails before it, the job can run again.
for tag in production "$version"; do
  docker buildx imagetools create --prefer-index=false -t "$image:$tag" "$image@$digest"
  [ "$(digest_of "$tag")" = "$digest" ] || fail "$tag does not point to $digest"
done
echo "$image:$version and $image:production are $digest"
