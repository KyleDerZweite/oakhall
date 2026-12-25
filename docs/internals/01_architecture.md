# Architecture

`packages/simulator` compiles the combat crate of oakentower-rs to WebAssembly
and runs it in a worker. Keep damage calculations in that crate so the CLI and
website agree on the same input. Show the seed with every simulated result.

`packages/data` imports item records, sprites and recorded fights from the same
oakentower-rs commit as the simulator. The shop odds in `core/data.ts` are a copy of
the table in the shop crate, and a test compares them.

`apps/web/src/core` holds the state, calculations and controls. `core/site.ts`
lists the sections and pages for menus and tabs. `sheet.tsx` lays out every page
and `sheet.css` themes the controls. Pages are static files. The app then
handles navigation in the browser, so towers and filters survive a page change.

Wiki entries reference stable item IDs. Display names can change with locale or
game version. Keep recorded values distinct from simulated ones.
