# Local development

Install the tools listed in the [README](../../README.md#run-locally). Then run
`bun install --frozen-lockfile` and `bun run dev`.

| Command | Purpose |
| --- | --- |
| `bun run generate` | Import the catalog and sprites, then build the WASM simulator |
| `bun run check` | Generate, then check types |
| `bun run test` | Generate, then test the catalog and compare the simulator with recorded fights |
| `bun run build` | Generate, then write the static site to `apps/web/dist/` |

## Update oakentower-rs

`rev` in `packages/simulator/Cargo.toml` pins both the simulator and the catalog.
Change it in all three dependencies, run `cargo check` in `packages/simulator` to
update `Cargo.lock`, then run `bun run test`. The importer reads that commit from Git and ignores
working tree edits. Run `git fetch` in the oakentower-rs checkout if the commit
is missing.
