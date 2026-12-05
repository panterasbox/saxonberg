# The Record — what outlives the night, and who answers for it

> ⚠ The code name is **Archive** (`ArchiveApi`, `archive_events`, `lib/archive/`). "The Record" is player-facing text.
> This is not [record-layer.md](./record-layer.md), which is the per-player frame store and `recall`.

The Record is the **durable set** plus its encrypted nightly copy. The **Archivist** keeps it. That office is independent
in the way the Central Bank is: it works under a records rule, every act it takes is a row of `archive_events`, and anyone
reads those rows with `archive`. Built by the durable-record build (2026-12). The rulings are in
[record-integrity-slate § The Archivist](../slates/platform/record-integrity-slate.md).

## The durable set

These collections outlive the night. The nightly reset never wipes them in any mode, and every night they are copied.

| collection | why |
|---|---|
| `users`, `google_profiles`, `twitch_profiles`, `kick_profiles` | an account, and the logins that find it again. Login tokens stay sealed under `TOKEN_ENC_KEY` |
| `holder_snapshots`, **character records only** | a character's face: what char-gen chose, reduced in place (below) |
| `renown_events`, `participation_events`, `producer_events`, `positions` | accrued standing |
| `renown`, `participation`, `producer` | the folds of those logs, carried so that a restored figure is exact at the copy's moment |
| `office_holders` | an office that its own act would empty is no office at all, and the legislature rebuilds from its seats |
| `world_state` | the clock, so that a restored character's age is right |
| `archive_events` | the Record's own log |

Money is not durable (`bank_*`): it is world state and resets with the world, while standing endures.

**A collection joins the set by saying so in its own schema doc and nowhere else:**

```yaml
reset:
  verb: durable
  tally: standing          # optional: identities | standing — which count the dashboard shows it in
  because: |
    …
```

`durable` is one verb on purpose. It means both *never wiped* and *copied nightly*, so a collection cannot have one
without the other. Build 0b's capital ledger is the first to join this way.

### A character's record: reduced, not deleted

A character has no row of its own: its body is a `holder_snapshots` record. The reset deletes every record outside
`/platform/agent/Avatar/` and **reduces** each character record to `AVATAR_DURABLE_FIELDS` (`lib/character/Avatar.ts`):
`playerId`, name, surname, species, sex, birthday, pronouns, bio and look. That is what char-gen commits, and nothing more.
A test fails if char-gen commits a pick the list does not name.

The reduction drops the goods (carried and worn are inline slices), the place and the pin, and leaves no reference to
dangle. It keeps `writtenAt`, because that field is the last sign-out and the active-member count reads it. The record is
marked `shed: true`.

**A shed record's next sign-in is a first arrival** (`PrimaryAvatar.enter` → `issueArrival`). The body is handed the
starting outfit, the starting kit (the phone) and an Arrival Note, exactly as a new character is at char-gen, because
`EmbodyController.commit` calls the same method. Until it enters, a shed body captures nothing. This matters because the
character-select roster stands every character up to describe it, and a capture at that point would erase the mark. After
the arrival the next capture writes a whole record with `shed: false`.

⚠ The treasury pays every surviving character an Arrival Note at its first sign-in after each reset. That follows from
the ruling that a first arrival is a first arrival.

## The Archivist

The twelfth seat, `archivist`: executive, founder-established, held by the founder's Compact character by default
([governance.md](./governance.md)). Its rulings, from record-integrity-slate:

1. It is an office, so there is an accountability trail.
2. It runs on its own: the nightly copy needs nobody.
3. It is independent in the way the Central Bank is. The Prime Minister's `config` no longer sets the reset.
4. **The records rule:** a restore repairs a loss and never undoes a legitimate act. Before the first live mint a drill
   must pass, and after that a drill runs at least monthly.
5. It is appointed and removed in the same way as the Governor.
6. The Archivist holds the keys (today, the founder). Whoever holds the copy's key and the login-token key can read a
   copy.
7. Members verify the **acts**, on the log, not the copy.
8. The real pen, stated plainly: whoever holds the database and AWS credentials can do all of this regardless of the
   office. `help archive` says so.

## The surface

| command | what it does |
|---|---|
| `archive` | the dashboard, the same for everyone: the keeper; the last copy (when, its counts, its size, its fingerprint, both places or not); the last drill (with days since); the reset (its mode and next run); the newest acts. A failure is shown, not hidden |
| `archive log` | every act, newest first, with who and why |
| `archive reset <off\|dry-run\|enforce> "<reason>" [--at <hour>]` | **the Archivist's only in-game act** |

`archive` is innate (`CitizenMixin`'s self contributions, beside `office` — on `Persona` until the court build moved the civic verbs) and works while you are asleep. `archive reset` has
no validator: the model refuses it (`ArchiveApi.setReset` → `archive-not-archivist`, `archive-reason-required`,
`archive-bad-hour`). The command writes `world.reset.mode`, `world.resetPolicy` (the reason, which is also the front door's
notice) and `world.reset.hour`, each as the seat's own Tier C dial (`C:archivist`). It then re-arms the warden and records
a `reset` act. `config` on those keys is refused by the row `archive-owns-reset`.

The front door prints *"Your characters and their standing are kept; everything else — what you carried, what you built —
starts over."* followed by the reason, and it does so **only while the mode is `enforce`**.

## The nightly run

`ArchiveWarden` (`platform/idea/`, the boot entry that `ResetWarden` used to have) schedules one run at `world.reset.hour`.
The hour defaults to 4 and is read on the **server's local wall clock**, not the game clock. Each run makes the **copy**,
every night whether or not the reset is armed, then runs the **reset** in its mode. A run is scheduled when copies are
configured (`ARCHIVE_RECIPIENT` and `ARCHIVE_DIR`) or the reset is armed.

At boot, a server that has copied before, and whose newest copy is older than the most recent scheduled hour, makes the
missed copy at once and marks it `late`. A boot never makes a missed reset, because that would wipe a world mid-session.
A fresh database has missed nothing.

### The copy

`ArchiveApi.copy` is callable only by the warden. It reads every durable collection, with the character records narrowed
(`PersistableApi.projectRecords`) so that a copy never holds goods. The format is `RecordCopy` (`backend/`): canonical
EJSON, gzipped, then encrypted with age to `ARCHIVE_RECIPIENT`, an X25519 public key.

- The box holds only the public key, so it cannot read what it writes.
- `digest` is SHA-256 of the plaintext, sealed inside the envelope. The drill checks it.
- The **fingerprint** is SHA-256 of the encrypted file, so anyone holding the file can check it without the key.
- The stock `age` CLI opens it: `age -d -i key.txt record.age | gunzip`.

Each copy goes to two places:

- **The box:** `<ARCHIVE_DIR>/copies/record-<date>.age`, keeping the newest 14.
- **The archive repo:** `<ARCHIVE_DIR>/repo`, a clone of `ARCHIVE_REPO_URL`. Each night `record.age` is overwritten,
  committed and pushed with `ARCHIVE_PUSH_TOKEN`. The token travels as a header, never in a URL, and is stripped from every
  error. The repo's history is the set of restore points.

A copy that does not land somewhere is a `failed` act with a closed code (`repo-refused`, `repo-unreachable`, `box-write`,
`not-configured`) and a record of where it did land. A copy that **throws** goes to the diagnostics.

## Restore and drill — the box tool

`pnpm -C packages/server archive restore "<cause>" | drill "<reason>" [--from <file>]` (`scripts/archive.ts`) runs with the
world down, using the private key from `ARCHIVE_IDENTITY_FILE`. The runbooks are in
[deployment.md § The Record's copies](../deployment.md).

- **Restore** inserts a row only when neither its `_id` nor any of its collection's unique keys is present. It reads those
  keys from the schema docs, because a dropped database has no indexes yet. It never updates and never deletes, so it
  cannot overwrite a newer record. It refuses while the world answers on its port and writes its `restore` entry last.
- **Drill** restores into the scratch database `saxonberg_drill`, dropping it before and after. It reads back what it
  restored, compares the result with the sealed digest, and writes a `drill` entry. It refuses above 480 collections across
  the cluster.

Both claim their act for the seat. If an Archivist is seated, `by` is that holder; otherwise `byDefault`, which renders
as "the founder".

## Pitfalls

- ⚠ **Not `RecordApi`.** That Api is the frame store. `RecordApi.wipe` still performs the reset itself. It belongs with
  `ArchiveApi` once the Apis are normalized (api-normalization-slate Part 8).
- ⚠ **The never-wiped logs grow** on the free tier's 512 MB, and the repo gains one incompressible version a night. Each
  copy's entry carries its byte count. Compaction is record-integrity-slate's open question 3.
- ⚠ **A body online during the reset** keeps its goods in memory and writes them back at its next save. This is the same
  as before the build, and it gets no second arrival.

## Deferred

- Tamper evidence (a hash chain, anchoring) belongs to record-integrity-slate. `archive_events` already has a total order
  on `at`.
- Key rotation as a recorded act, and the Archivist's election and removal, wait for the deferred governance build.
