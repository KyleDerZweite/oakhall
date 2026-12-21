# Architecture

The planned build explorer sends a loadout and seed to the Rust simulator
through WebAssembly. Keep damage calculations there so the CLI and website
agree on the same input. Preserve the seed and model revision with results.

Wiki entries should reference stable item IDs. Display names can change
with locale or game version. Keep observed values distinct from predictions.
