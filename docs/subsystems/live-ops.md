# Live ops

> ⚠ Being built on `build/live-ops`; this doc is written in full at `/finalize`. Until then the design is
> [the plan](../plans/live-ops-plan.md) and [the requirements](../requirements/live-ops-requirements.md).

One box follows master: a merge the engine can reload goes live in place, a merge it cannot waits for the Prime
Minister's `reboot`, and the game shows the version it runs.

## What ships so far

- **The version** — `BuildVersion` (`lib/update/`): *Saxonberg 2026.51 · alpha*, the ISO week of the running
  build's commit told in Pacific time, with the phase (`version.phase`) beside it. Read from the checkout
  (`GitApi.head()`) by `MasterFollower.build()` at boot, held by `AppApi` (`AppApi.version()`); the null build — no
  checkout, no image stamp — names nothing, and every surface omits the line.
- **The ledger** — `update_events` (`UpdateEvent`): one row per boot (`tookMs`, `crash` — the newest row before it
  was not a `stop`), per stop (`saved`, `saveMs`, `planned`), and per applied merge. `.N` in `2026.51.N` is the
  week's earlier `boot` rows.
