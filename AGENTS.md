# oakhall

Start with the [docs index](docs/README.md) and [development checks](docs/operations/00_development.md).

Oakhall is a research project. Show how the simulator compares with recorded
fights, including where it is wrong.

Keep combat math in [oakentower-rs](https://github.com/KyleDerZweite/oakentower-rs). Use reviewed data and assets only. Make controls keyboard accessible and label simulated results separately from observed values.

Until the first stable release, keep all project-defined versions at 1, even for breaking changes. Update formats in place. Remove this rule after that release and before increasing any version.

## Terminology

- **You** are the agent reading this file.
- **We**, **us** and **maintainers** mean Kyle and the people maintaining oakhall.
- **User** means the person directing the agent. **Player** means someone playing Oaken Tower.
- **Agent** means a coding agent working on this repository.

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
