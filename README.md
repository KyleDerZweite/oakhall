<p align="center"><img src="logo.png" width="160" alt="" /></p>
<h1 align="center">oakhall</h1>
<p align="center">Research tools for Oaken Tower</p>
<p align="center"><a href="LICENSE">AGPL v3</a> · <a href="CONTRIBUTING.md">Contributing</a> · <a href="docs/README.md">Docs</a></p>

Oakhall runs the combat simulator from [oakentower-rs](https://github.com/KyleDerZweite/oakentower-rs)
in the browser. When the site is built, Oakhall compares the simulator with all recorded fights. It also has a
wiki with every item at each star level and the odds behind shops, chests and presents.

The [user guide](docs/user/README.md) explains every page.

## Run locally

You need Bun 1.5.0, Node 24 (for the Astro CLI), Git, tar, [rustup](https://rustup.rs) and
`wasm-bindgen` 0.2.131. The build uses the Rust version that oakentower-rs pins. Clone
oakentower-rs next to this repository, or set `OAKENTOWER_RS` to its path.

```sh
cargo install wasm-bindgen-cli --version 0.2.131 --locked
just dev
```

Without [just](https://just.systems/), run `bun install --frozen-lockfile` and `bun run dev`.
In T3 Code, use the **Dev** action.

Open [localhost:4321](http://localhost:4321/). See [development checks](docs/operations/00_development.md)
for tests and static builds.

## Credits and license

Oakhall code is licensed under [AGPL-3.0-only](LICENSE).
Item records, recorded fights and the simulator come from [oakentower-rs](https://github.com/KyleDerZweite/oakentower-rs).
Its original catalog contributions are licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
Game sprites and other in-game assets © Bocary. See the [source notices](https://github.com/KyleDerZweite/oakentower-rs#licensing) before redistributing assets.
