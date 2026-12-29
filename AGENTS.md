# oakhall

Start with the [docs index](docs/README.md) and [development checks](docs/operations/00_development.md).

Oakhall is a research project. Show how the simulator compares with recorded
fights, including where it is wrong.

Keep combat math in [oakentower-rs](https://github.com/KyleDerZweite/oakentower-rs). Use reviewed data and assets only. Make controls keyboard accessible and label simulated results separately from observed values.

Until the first stable release, keep all project-defined versions at 1, even for breaking changes. Update formats in place. Remove this rule after that release and before increasing any version.

Release tags are separate. They start at `v0.0.1`, and each release raises only the last number,
even for breaking changes. Raise the major or minor number only when Kyle asks for it.

## Terminology

- **You** are the agent reading this file.
- **We**, **us** and **maintainers** mean Kyle and the people maintaining oakhall.
- **User** means the person directing the agent. **Player** means someone playing Oaken Tower.
- **Agent** means a coding agent working on this repository.

## UI development

For a UI change, trace the affected page to its data source and reproduce
the behavior with a fixed input. Test the changed flow and a neighboring
flow that should stay unchanged. Distinguish static pages, worker calls,
browser saves and cached search results. Only aggregate comparisons belong
on the site.

## Copy review

Unless the user directly requests a review, look for an open issue covering the copy before requesting a review. If none exists, create one with "copy review" in the title.

## Pull requests

Read [CONTRIBUTING.md § AGENTS](CONTRIBUTING.md#agents) before opening a PR
or replying to a review. Open PRs and post comments only when authorized.

## Documentation

Keep task instructions in `docs/user/`, cross-component decisions in
`docs/internals/` and maintainer procedures in `docs/operations/`.
Update affected guidance with behavior changes. Link new guides from
the index and keep temporary plans out of permanent docs.

## Project directory

| Repository | Role | Owns |
| --- | --- | --- |
| `oakentower-rs` | Simulator | Game catalog, record formats, combat and run rules, CLI, WASM |
| `oakentower-re` | Private research | Gameplay research, OTFR recording, video analysis, fixture preparation |
| `oakhall` | Web application | Wiki, simulator UI, statistics, static site build |
| `oakentower-cloud` | Private operations | Hosting and deployment |

Use this directory to identify the owner of a change. If a local architecture
MCP is available, use it to trace consumers and verify the result against
the relevant checkout. Work from local contracts when it is unavailable.
Keep private findings, paths and diagrams out of shared changes. The names
and roles of private repositories are cleared for this table only.

## Keep docs/architecture.c4 up to date

Update [docs/architecture.c4](docs/architecture.c4) whenever a change alters
pages, routes, worker boundaries, data sources, static build steps or
external integrations. Follow [the C4 skill](.agents/skills/c4/SKILL.md)
for modeling conventions and validation.
