# The archive

The archive is the polity's safety copy of its record (constitution Art. VI): **every night at `archive.copyHour`
(04:00 server time by default) the server copies the whole database, encrypts it, and lands it on the box (the newest
14) and in off-box storage (S3 with Object Lock, write-once for 30 days)**. The copy key is split in two, the Prime
Minister's share and the Archivist's, held by their holders outside the game, so **no one opens, restores or erases the
record alone** (VI.5). Everyone can read what the archive has done: `archive` and `archive log`.

⚠ **Not `RecordApi`.** `RecordApi` is the per-player frame store and the nightly wipe ([record-layer.md](record-layer.md)).
`RecordCopy` (the archive's file format, in `backend/`) shares the word and nothing else. **The archive and the wipe
never call each other**: the copy runs on its own hour, reads no `world.reset.*` dial, and `archive_events` is
`reset: keep`.

## Who does what

| who | holds | does |
|---|---|---|
| the server | the **public** key (`ARCHIVE_RECIPIENT`) only | makes the nightly copy; cannot read what it wrote |
| the **Archivist** (a statute office the PM appoints; custody only) | one share | keeps the copies; runs drills — **monthly, and after every re-key** (owner, 2026-12-10); never restores |
| the **Prime Minister** | the other share — and the Archivist's while that seat is vacant | restores, at the box tool, with both shares |
| everyone | — | reads `archive` and `archive log` |

The shares live with their holders (a password manager and a USB key), never in the database, on the box or in AWS.
The game knows which seat holds a share — through the title of `/ops/archive/share-archivist` — never the share.

## The copy

- **Everything, read raw** (`ArchiveStore.readAll`): every collection the database lists (`system.*` skipped), every
  row, with the driver. No list and no schema lookup, so a collection added later is copied with no change, and `_id`
  keeps its stored type. A restored stale `sessions` row is inert.
- **The format** (`RecordCopy`): `{ format: 1, takenAt, collections, digest }` as canonical EJSON (keys sorted, rows in
  `_id` order), gzipped, encrypted with **age** to the public key. `digest` is SHA-256 of the plaintext (the drill
  re-derives it); the **fingerprint** `archive` prints is SHA-256 of the encrypted file, checkable without the key. The
  stock `age` CLI opens it.
- **Two landings** (`ArchiveStore.land`): `<ARCHIVE_DIR>/copies/archive-<YYYY-MM-DD>T<hhmmss>Z.age`, never over a name
  already there (`wx`, #255); a copy the box tool makes (`copy`, `rekey`) is `…Z-hand.age` and is kept under its own
  count, so the box keeps the newest 14 nightly copies and the newest 14 hand-made ones. Copies named to the minute
  (`…T<hhmm>Z.age`, before live-ops) are still read. Then `ARCHIVE_OFFBOX_URL`:
  - `s3://bucket[/prefix]` — a `PutObject` with write-only credentials (`ARCHIVE_AWS_*`). The bucket's Object Lock
    default retention (compliance, 30 days) and its lifecycle rule keep and expire; the code sets neither.
  - `file://<dir>` — the stand-in for dev, tests and the drive: refuses to overwrite a name, and drops a copy only
    once it is older than `ARCHIVE_OFFBOX_DAYS` (default 30).
  A failed landing is a `copy` event with `outcome: 'failed'` and a closed code, never a throw.
- **Configured means four things**: `ARCHIVE_RECIPIENT`, `ARCHIVE_DIR`, `ARCHIVE_OFFBOX_URL`, and a re-key on the log.
  A server whose key is set but is not the log's newest re-key records a failed copy (`key-mismatch`) and writes
  nothing: a copy sealed to a key whose shares were lost could never open.
- **The schedule** is armed from `WorldClockRegistry.registerSystemSchedules` (no boot entry, no warden class):
  `ArchiveApi.armNightly` schedules the next copy hour on the **wall clock** and each night re-arms from the setting;
  `ArchiveApi.copyIfMissed`, a game-minute after boot, copies late when the newest copy is older than the last copy
  hour. A database with no copy yet has missed nothing. The armed handle is a static of `ArchiveApi` (never
  hot-reloaded), so a logic reload never leaves two nights armed.

## The log — `archive_events`

One row per act, append-only ([schema](../../packages/server/src/schema/archive_events.yaml)): `copy`, `drill`,
`restore` (with its cause), `re-key` (a new key and split; holds the whole **public** key) and `re-split` (the same key
split afresh). A row that names the Archivist stores the id **and the name as it was**, because accounts are wiped
while the nightly wipe runs. No row ever holds a share, a private key or a copy's contents.

## `archive` — the key line

The key line compares, it does not time: the newest `re-key` or `re-split` says who really took the Archivist's share;
the title of `/ops/archive/share-archivist` says who holds it now.

| the log's Archivist | the seat now | the line |
|---|---|---|
| nobody | vacant | *the Prime Minister holds both shares while the Archivist's seat is vacant* |
| nobody | Wren | *the Archivist's share is Wren's by title, but the key has not been re-split since Wren was appointed — the Prime Minister still holds both* |
| Wren | Wren | *the Prime Minister and the Archivist (Wren) each hold one* |
| Wren | vacant | *the Archivist's seat is vacant, but the key has not been re-keyed since Wren left it — Wren still holds a share* |
| Wren | Ash | *the Archivist's share is Ash's by title, but the key has not been re-split since Ash was appointed — Wren still holds a share* |

A seat emptied and given back to the same person shows no gap: that person still holds the real share.

## The box tool

`pnpm -C packages/server archive <act>` (`scripts/archive.ts`), on the box, outside the game:

| act | does |
|---|---|
| `keygen [--env <file>]` | once: makes the key, splits it, writes `./pm.share` and `./archivist.share` (0600), writes `ARCHIVE_RECIPIENT` into the env file, prints the one SSM command, logs `re-key` |
| `drill --shares <a> <b> [--from <copy>]` | opens the newest copy into the scratch database `<MONGODB_DATABASE>_drill`, reads it back, compares the digest, drops the scratch, logs `drill`. Refuses when the cluster would pass 490 collections |
| `restore "<cause>" --shares <a> <b> [--from <copy>]` | refuses while the world answers on `PORT`; inserts a row only when neither its `_id` nor any unique key of its collection is present — never an update, never a delete; logs `restore` last |
| `copy` | the nightly copy on demand (data-capacity D10): reads everything, seals to the public key, lands on the box and off it, logs `copy`. Takes no share. Refuses without `ARCHIVE_RECIPIENT`/`ARCHIVE_DIR`/`ARCHIVE_OFFBOX_URL`, and refuses a key that is not the log's newest re-key; a refused landing is a logged failed `copy` and exit 1. `rekey`'s immediate copy is the same function |
| `resplit --shares <a> <b>` | splits the same key afresh (after an appointment); writes the new pair beside the old, then renames |
| `rekey "<reason>" [--env <file>]` | a new key and split (after a dismissal or a lost share), the env line and the SSM command, `re-key` logged, then **one copy at once** under the new key. Refuses to replace existing share files: older copies still need the old shares |

**The shares** (`KeyShares`): XOR two-of-two over the age identity's text. Either half alone is uniformly random. A
share file carries its seat, the public key's fingerprint and the split's id; `combine` refuses one seat twice, halves
of two splits or two keys, and a result whose public key is not the shares' own. Recombining by hand needs only `xxd`
(deployment.md's runbook).

## Pitfalls

- **A restore is for loss, not undo.** Over a LIVE database it re-adds every copied row missing now, including rows
  deleted on purpose since the copy — a seat vacated since then comes back. It never overwrites a row that is present,
  and a seat whose office already has a holder is never doubled (`office_holders` is unique on the office's `path` — paths D10). Restore
  over a database that lost data, not one that changed its mind.
- **Only the key in force is re-split.** `resplit` refuses a pair that is not the newest re-key's (*"These shares
  are not the archive's current key."*), and the key line counts a re-split only of that key, so a former holder's
  old pair can never make `archive` say both shares are where they should be.
- **The Prime Minister's own share is not compared.** When the PM's seat changes hands, the former PM still holds a
  share and `archive` does not say so: the elections build owes that line (and a `rekey` is the remedy today).
- **A name, never an id.** A holder whose name is gone (a wiped night) is *the Archivist* or *the former Archivist*
  on every line everyone reads.

- **A re-key needs a restart** (and the SSM line run): the server reads `ARCHIVE_RECIPIENT` at start. Until then its
  nightly copy is a loud `key-mismatch` failure; the tool's own immediate copy is what keeps the night safe.
- **The 500-collection cap** on the dev cluster: a drill creates one scratch collection per copied collection.
- **The whole database is read into memory** at the copy hour. At a few hundred MB this needs streaming; the format's
  version number is for that day (db-performance-slate).
