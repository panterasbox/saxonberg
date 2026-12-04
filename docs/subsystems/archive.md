# The Record — what outlives the night, and who answers for it

> ⚠ Code name **Archive** (`ArchiveApi`, `archive_events`, `lib/archive/`); "the Record" is player-facing. Not
> [record-layer.md](./record-layer.md), which is the per-player frame store and `recall`.

The Record is the **durable set** and its encrypted nightly copy. The **Archivist** keeps it, as an office independent
like the Central Bank, and every act on it is a row of `archive_events`. Anyone reads that log with `archive`.

*(This doc is completed by the durable-record build's W4; the sections below are the shape.)*

## The durable set

A collection is durable when its schema doc says `reset: { verb: durable, because, tally?, only? }`. A durable
collection is never wiped in any mode, and it is copied every night. See
[persistence.md § Schema docs](./persistence.md).

## The Archivist

See [governance.md](./governance.md) and record-integrity-slate § The Archivist.

## The nightly run

`ArchiveWarden` runs at `world.reset.hour`, which defaults to 4 in server-local time. It makes the copy, then runs the
reset in its mode.
