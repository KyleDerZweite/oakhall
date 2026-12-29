---
name: c4
description: Maintain and validate this repository's LikeC4 model in docs/architecture.c4.
---

Use this skill when updating `docs/architecture.c4` or after changes that add, remove, rename, or rewire modules, interfaces, or data flows.

## Rules

- **Repo scope only:** Model only elements and edges owned by this repository. No undeclared external elements, cross-repo edges, local paths, or unverified claims.
- **Stable IDs:** Keep element identifiers stable; only rename or remove an ID when the component itself changes.
- **Concrete labels:** Name edges after the actual data, contract, or computation flowing across them.
- **Focused views:** Keep a top-level map plus targeted flow views rather than one cluttered diagram.
- **No generated exports:** Never commit LikeC4 HTML/JSON exports unless explicitly tracked.

## Workflow

1. Compare changed source files against `docs/architecture.c4`.
2. Update `specification`, `model`, and `views` to match the current code.
3. Validate from the repository root and fix all errors/warnings:
   ```sh
   likec4 validate docs
   ```

## Repository guide

Keep all Oakhall elements scoped under `hall` and update the relevant views when pages, routes, worker boundaries, data sources, or static build steps change:

- `webMap`: Top-level overview of the main Oakhall components under `hall` (`build`, `runtime`, `combat`, `pages`, and `dist`).
- `webBuild`: Build pipeline under `hall.build` tracing pinned Git archive inputs through catalog import, simulator rules and WASM output, health checks, build code examples, and the accuracy artifact.
- `release`: Container release under `hall.release` from the built site to the tested and tagged image.
- `browser`: Browser combat and runtime flow connecting `hall.combat`, `hall.runtime`, and `hall.pages.combat`, including saved builds, IndexedDB cache hits and misses, placement searches, and worker calls to the WASM simulator.
- `surfaces`: Web pages and shared presentation under `hall.pages` connected to their static build inputs (`hall.build.data`, `hall.build.rules`, and `hall.build.totals`).
