# Releases

A pushed tag of the form `vMAJOR.MINOR.PATCH` publishes two container images, the site and the
[Oakspire API](../internals/03_oakspire_api.md). Merges to `main`,
prerelease tags such as `v1.2.3-rc.1` and versions with leading zeros publish nothing.

## Publish a version

The first release is `v0.0.1`. Each release raises only the last number, even for breaking
changes, until Kyle decides otherwise.

Tag a commit on `main` that passed CI:

```sh
git fetch origin
git tag -a v0.0.1 -m v0.0.1 origin/main
git push origin v0.0.1
```

`release.yml` then does the following:

1. It runs all CI checks on the tagged commit.
2. It packages the tested API and pushes the image without a tag.
3. It pulls that digest and runs `apps/api/container-test.sh` against it.
4. It points `:production` and then the version tag at that digest.
5. It does the same for the site in `apps/web`.

If a step before the version tag fails, run the failed jobs again. Once a version exists, the
workflow refuses to replace it with another digest. Fix a bad release with a new patch version.
`:production` follows the last tag that was released, even if its version is lower.

## Image contract

### Site

| Property | Value |
| --- | --- |
| Image | `ghcr.io/kylederzweite/oakhall` |
| Tags | `:vMAJOR.MINOR.PATCH` never changes. `:production` moves with each release. |
| Platform | `linux/amd64` |
| Port | HTTP on 80. The image has no TLS and no admin endpoint. |
| Files | `/srv` |
| API | Forwards `GET /api/*` to `oakhall-api:4322`, and answers 502 while that is missing |
| Unknown address | Status 404 with `/404.html` |
| Health check | `wget -q -O /dev/null http://127.0.0.1:80/` |
| Headers | On every response, including errors: `X-Robots-Tag: noindex,nofollow`, `X-Content-Type-Options`, `Referrer-Policy` and a `Content-Security-Policy` that forbids framing. It does not restrict scripts. |
| Compression | zstd or gzip, as the client accepts |

The image needs no environment variables or volumes.

### API

| Property | Value |
| --- | --- |
| Image | `ghcr.io/kylederzweite/oakhall-api`, with the same tags and platform |
| Port | HTTP on 4322, only for the site container |
| User | `bun`, not root |
| Data | Volume on `/data`. Its content is described [here](../internals/03_oakspire_api.md#data) |
| Health check | `wget -q -O /dev/null http://127.0.0.1:4322/api/oakspire` |

Each package has its own visibility setting on GitHub, and a new one starts private. If it is private, a host needs a token with `read:packages` to pull it.
