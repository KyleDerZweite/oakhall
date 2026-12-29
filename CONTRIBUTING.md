# Contributing

Start with the [README](README.md) and follow the [Code of Conduct](CODE_OF_CONDUCT.md).
For a security concern, use the [private reporting instructions](SECURITY.md).

## Where to report

Report problems with the site here. If a simulated fight differs from the game, or an item has
wrong data, open an issue in [oakentower-rs](https://github.com/KyleDerZweite/oakentower-rs/issues).
It owns the combat rules and the item data.

## One problem per pull request

Search existing issues and PRs first. Link the issue or provide the smallest
reproduction you can. Discuss new features and public API changes before
building them. Keep unrelated cleanup separate.

## Show the result

For UI changes, show before and after at the affected viewport. Include a
short recording for motion, keyboard behavior and a way to undo the change.
Run the relevant [development checks](docs/operations/00_development.md), report what you observed and
explain any skipped checks. Attach review-only evidence to the PR. Remove
secrets, private paths and identifying details from logs and attachments.
Keep the branch mergeable and respond to review feedback.

## AGENTS

You are responsible for the complete diff. Review generated work and verify
it yourself. Agents may open PRs and post comments only when authorized.

- Check for an existing PR and inspect the diff against the target branch.
  Default to a ready-for-review PR. Describe the problem, changed behavior
  and observed checks. Inspect text, quotes and attachments for private data.
- End agent-assisted PRs with `Created with <model> in <harness>.` Include
  all contributing models. Use the harness name alone if model names
  cannot be verified.
- Unless asked for verbatim text, start review replies and comments with
  the block below. Follow it with the conclusion and supporting evidence.
  Verify the posted URL before resolving a thread.

> [!NOTE]
> 🤖 **<model> responding on behalf of <GitHub login>**

## Vouch

The owner can add `github:username` to
[the trust list](.github/VOUCHED.td) on main to switch open PRs from
`vouch:unvouched` to `vouch:trusted`. Remove the entry to revoke trust.
Review entries when usernames change. A merge never grants trust.

Labels are advisory. Dependabot PRs get `vouch:trusted` without an entry.
PRs from the owner and other bots are skipped. Run **PR Vouch** manually
to refresh all open PRs.

## License

Contributions are submitted under the [project license](LICENSE) (AGPL-3.0-only).
