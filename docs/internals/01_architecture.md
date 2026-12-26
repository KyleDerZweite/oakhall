# Architecture

`packages/simulator` compiles the combat crate of oakentower-rs to WebAssembly
and runs it in a worker. Keep damage calculations in that crate so the CLI and
website agree on the same input. Show the seed with every simulated result.

The build also writes `packages/simulator/generated/rules.json`: shop odds, Luck per day,
slot values per day, known game quirks and which abilities the simulator covers. Pages read
it directly, so they do not wait for the worker. Do not copy such tables by hand.

`packages/data` imports item records and sprites from the same oakentower-rs commit as the
simulator. The recorded fights come from an older commit, `fightsRevision` in `import.ts`.
Later commits removed them because a lost fight is stored with 0 HP instead of the exact
negative value. We compare lost towers as 0 HP on both sides. Move to new recordings once
oakentower-rs has them.

`apps/web/src/core` holds the state, calculations and controls. `core/site.ts`
lists the sections and pages for menus and tabs. `sheet.tsx` lays out every page
and `sheet.css` themes the controls. Pages are static files. The app then
handles navigation in the browser, so towers and filters survive a page change.

Wiki entries reference stable item IDs. Display names can change with locale or
game version. Keep recorded values distinct from simulated ones.

Combat links store the build in the URL fragment (`#build=`) so the browser leaves
it out of HTTP requests. The editor also reads older `?build=` links and browser
saves. A recording ID is optional. Keep the towers when a recording disappears.
Use distinct IDs for replacement recordings so old links cannot point to unrelated fights.
