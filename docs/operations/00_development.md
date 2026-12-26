# Local development

Install the tools listed in the [README](../../README.md#run-locally). Then run
`bun install --frozen-lockfile` and `bun run dev`.

| Command | Purpose |
| --- | --- |
| `bun run generate` | Import the catalog and sprites, then build the WASM simulator, its catalog bundle and its rules |
| `bun run check` | Generate, then check types |
| `bun run test` | Generate, then test the catalog and compare the simulator with recorded fights |
| `bun run build` | Generate, then write the static site to `apps/web/dist/` |

## Update oakentower-rs

`revision` in `packages/data/source.ts` pins the simulator, its rules and the catalog.
Change it, then run `bun run test`. The build reads that commit from Git and ignores
working tree edits. Run `git fetch` in the oakentower-rs checkout if the commit
is missing.

`wasm-bindgen` must have the version in the `Cargo.lock` of oakentower-rs. If it changed,
update it in `.github/workflows/ci.yml` and the README too.
