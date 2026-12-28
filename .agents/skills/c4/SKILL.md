---
name: c4
description: Maintain and validate this repository's native LikeC4 architecture model in docs/architecture.c4.
---

Update `docs/architecture.c4` when pages, routes, worker boundaries, data flows, or build steps change.

- Compare current source files against `docs/architecture.c4` before editing.
- Keep the model self-contained and repo-only under `hall`, with no external nodes or local paths.
- Keep element IDs stable unless the underlying component is renamed or removed.
- Label edges with concrete data, contracts, or computations, and keep views focused.
- Run `likec4 validate docs` from the repo root, fix all errors, and do not commit generated exports.

## Oakhall views

- `webMap` shows the main components under `hall`.
- `webBuild` traces pinned inputs from `packages/data/source.ts` to the catalog, rules, WASM and accuracy report.
- `browser` follows combat requests to the worker. Check both IndexedDB hits and fresh placement searches on misses.
- `surfaces` connects Astro and React pages to the static catalog, rules and accuracy report.
