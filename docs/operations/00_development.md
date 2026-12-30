# Local development

Install the tools listed in the [README](../../README.md#run-locally). Then run
`bun install --frozen-lockfile` and `bun run dev`.

| Command | Purpose |
| --- | --- |
| `bun run dev` | Generate, then start the site and the [Oakspire API](../internals/03_oakspire_api.md) on port 4322 |
| `bun run generate` | Import the catalog and sprites, then build the WASM simulator, its catalog bundle and its rules, then import recorded fight totals and check starting HP |
| `bun run check` | Generate, then check types |
| `bun run test` | Generate, then test the catalog and check the accuracy totals |
| `bun run build` | Generate, then write the static site to `apps/web/dist/` |

## Update oakentower-rs

`revision` in `packages/data/source.ts` pins the simulator, its rules and the catalog.
Change it, then run `bun run test`. The build reads that commit from Git and ignores
working tree edits. Run `git fetch` in the oakentower-rs checkout if the commit
is missing.

`wasm-bindgen` must have the version in the `Cargo.lock` of oakentower-rs. If it changed,
update `WASM_BINDGEN` in `.github/workflows/ci.yml` and the README too.

## CI

CI runs once per PR commit and once per merge to `main`. It caches
`packages/simulator/generated` by the pinned source and data trees, Cargo files, game version, build scripts, Bun, Rust and
`wasm-bindgen` version, and skips the Rust build when they match. A new pinned commit
reuses the Cargo packages and build output of an earlier one. PRs can only read caches
from their own branch and `main`.

After the builds, CI builds both container images and runs the `container-test.sh` of each app. Run the same steps locally with Docker:

```sh
docker build --platform linux/amd64 -t oakhall apps/web
apps/web/container-test.sh oakhall
bun run --filter @oakhall/api build
docker build --platform linux/amd64 -t oakhall-api apps/api
apps/api/container-test.sh oakhall-api
```

CI never publishes an image. See [Releases](01_releases.md).
