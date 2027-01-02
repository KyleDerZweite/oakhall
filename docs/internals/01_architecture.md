# Architecture

`packages/simulator` has no rules of its own. Its build takes one commit of oakentower-rs,
compiles the [JavaScript bindings](https://github.com/KyleDerZweite/oakentower-rs/blob/main/docs/internals/14_wasm.md)
to WebAssembly and writes two files next to them:

- `bundle.json` holds the catalog for the simulator. Only the worker loads it.
- `rules.json` holds the static rules: shop odds, Luck per day, slot values per day, game quirks,
  which abilities the simulator covers and how sure each rule is. Pages read it directly, so they
  do not wait for the worker. Do not copy such tables by hand.

`client.ts` types the [API](https://github.com/KyleDerZweite/oakentower-rs/blob/main/docs/internals/12_api.md)
and passes calls to the worker. The worker runs one call after another. Split long work into blocks, so
that a click never waits long. The shop search splits its blocks over up to four more workers (`helpers`),
which start with the first search. Use `placement.compare` for one finalist at a time, then pass only
the winner to `placement.finish` for the two complete layouts. Against the Oak, use `placement.oak_score`,
`placement.oak_compare` and `placement.oak_finish` the same way, but pass the winners of both goals. Each
`oak_score` call lists all layouts again, so the page picks block sizes by time. Errors keep the `code` of the API. Check that code, not the message.
Show the seed with every simulated result.

`packages/data` imports item records and sprites from the same commit, which `source.ts`
pins. The build reads the aggregate accuracy report from that commit and checks starting
HP against the site's rewards. Rust owns replay selection, scoring and the classification
of fights by whether randomness can affect their outcome.
Old Combat links include both towers, so the reader ignores the optional fight ID.

`apps/web/src/core/fight.ts` translates between the towers of the site and those of the API.
A build code from the game describes one tower without the day of the run, so it cannot
replace the links below.

`apps/web/src/core` holds the state, calculations and controls. `core/site.ts`
lists the sections and pages for menus and tabs. `sheet.tsx` lays out every page
and `sheet.css` themes the controls. Pages are static files. The app then
handles navigation in the browser, so towers and filters survive a page change.

Wiki entries reference stable item IDs. Display names can change with locale or
game version. Keep recorded values distinct from simulated ones.

Combat links store the build in the URL fragment (`#build=`) so the browser leaves
it out of HTTP requests. The editor also reads older `?build=` links and browser
saves. `core/order-cache.ts` caches completed placement search results in IndexedDB
and validates hits by revision, code hash and setup. A recording ID is optional. Keep the towers when a recording disappears.
Use distinct IDs for replacement recordings so old links cannot point to unrelated fights.
