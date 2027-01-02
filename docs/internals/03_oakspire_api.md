# Oakspire API

`apps/api` stores the runs of Oakspire in SQLite and answers with totals for the pages. It is a Bun server
without other dependencies. SQLite runs inside the server, so there is no database service to operate.

| Request | Answer |
| --- | --- |
| `GET /api/oakspire` | `Answer` in `apps/web/src/core/oakspire.ts`: `mock` and all numbers of the pages, or `stats: null` without runs in the current game version |
| `POST /api/oakspire/runs?version=<player>&rating=<after the run>` | Takes one OTRR file with `Authorization: Bearer <token>`. `rating` is required for Ranked and not allowed for Casual |

Uploads answer `201` for a new run and `200` if the same file is already there, so a client can always send again.
Another file with a known ID gets `409`, an unusable file `422`. Errors are `{ "error": "..." }`.

## Data

`OAKSPIRE_DATA` is the data directory, by default `apps/api/data`. It is not in Git.

| File | Content |
| --- | --- |
| `originals/<id>.otrr` | Every upload, unchanged. Private, and no request returns it |
| `oakspire.db` | The real runs. The first accepted upload creates it |
| `mock.oakspire.db` | Fake runs from `mock.ts`. Used while `oakspire.db` does not exist, and written again on every start |

The originals are the source and the database is derived from them. Offers, encounters and other details stay
in the originals until a page needs them. Back up the whole directory.

[schema.sql](../../apps/api/schema.sql) has one table for runs and one each for packs, items and days.
`stats.ts` calculates the numbers for each request. Every query starts from the live runs of the
current game version, so simulated runs are never added to them.

## Uploads are off

Uploads answer `503`, and the web container forwards only `GET` requests to the API. `apps/api/otrr.ts` provides an
offline-tested `Decode` adapter backed by `oakentower-wasm` (`decodeOtrr` and `validateOtrr` via
`@oakhall/simulator/records`), enforcing complete, live, `standard`-cohort Casual/Ranked eligibility, but
`apps/api/server.ts` does not wire it in yet. Turning production uploads on is tracked in `#79` and needs:

- wiring `decodeOtrrRun` into `apps/api/server.ts`
- `OAKSPIRE_TOKEN` in the environment of the server
- a route for the upload in `apps/web/Caddyfile`

## Container

`bun run --filter @oakhall/api build` bundles the server into one file, and `apps/api/Dockerfile` packages it.
The web container forwards `/api/` to `oakhall-api:4322` on their shared network. Without the API, the site still
works and the Oakspire pages say that the runs could not be loaded. See the [image contract](../operations/01_releases.md#image-contract).
