# Durable record — implementation plan

Makes a person's account, logins, characters and standing survive the nightly reset, a restart and a lost database;
copies exactly that set, encrypted, to the box and a private repo every night; adds the restore and its drill; and
seats the **Archivist**, whose acts are a log anyone reads with `archive`. Executes
[durable-record-requirements](../requirements/durable-record-requirements.md). **Kind:** infra. **Lead end:** kernel
(platform pack + the box's deployment). Rulings: [record-integrity-slate § The
Archivist](../slates/platform/record-integrity-slate.md) (1–8) and its *Reuse ledger for the plan*.

## ⛔ Product gaps — for the owner, before `/build`

Found by diffing what this plan must make perceivable against the requirements' surface (P16). None is decided here.
**G1 and G3 block the drive**; the rest block a wave's wording or one line of behavior.

- **G1 — two reset settings have no setter.** The requirements move "the reset settings" out of `config`, and
  `archive reset <off|dry-run|enforce> "<reason>"` sets only the mode. Two more exist: `world.resetPolicy` (the
  front door's notice — and the warden **refuses to arm `enforce` while it is unset**, so drive steps 6–7 cannot pass
  without a way to set it) and `world.reset.intervalMs` (the cadence; the transcript's *"next at 04:00"* and *"the
  reset's usual hour"* assume an hour, and today the reset runs every N ms **from boot**). Who sets each, and with
  what words?
- **G2 — the front door's sentence becomes false.** `StartScreen.tsx` prints, after the policy: *"Published news
  survives; everything else — characters, standing, what you built — starts over."* After this build characters and
  standing do not start over. The replacement sentence is not in the requirements.
- **G3 — what a surviving character arrives with, and how much of its record endures.** The requirements say name,
  species, Compact character and standing are the same and carried goods and money are gone. Not said: (a) does the
  first arrival after a reset or a restore re-issue the **starting outfit**, the **starting kit** (the bound phone)
  and the **Arrival Note's principal** that a new character gets at `embody confirm`? Without an answer the
  character arrives unclothed with only the born-with implant. (b) Beyond the char-gen picks, does anything else on
  the record endure — shell settings and aliases, contacts, the calendar, installed apps and licenses, wounds and
  hunger? This plan carries **only what char-gen committed** (D4), the floor the acceptance criteria require.
- **G4 — the calendar after a total loss.** A character's birthday (`bornAt`) is a game-clock instant, and the world
  clock's one row (`world_state`) is kept by the reset but is **not** in the durable set. After a total loss the
  calendar restarts at zero and every restored birthday is in the future. Either the clock row joins the set, or a
  birthday restarts at the restore.
- **G5 — changing the copy's hour.** *"The time is the grain, and the Archivist may change it"* — the command sheet
  has no command for it. The plan seeds 03:00 and ships no setter.
- **G6 — lines the transcript does not show.** The dashboard and the log need words for: no copy yet; no drill yet;
  the reset off; the reset in dry-run; a drill that failed; a copy that failed for a reason other than a refused
  push (the box could not write, the repo could not be reached); the *"days since the last drill passed"* the
  defaults promise (the transcript prints *"Sunday"*); and a world with no archive configured (every dev worktree).
- **G7 — a night the server was not running at 03:00.** Nothing in the requirements says whether the copy is made
  late at the next boot, or the night simply has no copy and no entry. The plan does neither on its own.

## Grounding

Verified by opening the files, 2026-12-04, on `build/durable-record` at `8875769409`.

**The reset.**
- Each collection's rule is `reset:` in `packages/server/src/schema/<collection>.yaml` (52 files). `SchemaDoc.#parseReset`
  (`src/mud/lib/persistence/SchemaDoc.ts:308`) accepts `wipe`, `keep` (+ `because`) and `wipe-except` (+ `keep:` naming
  a derivation). Its own `KEEP_DERIVATIONS` list still holds `declared-document-kinds`, while
  `scripts/gen-schema.ts:141`'s table of the same name is **empty** — no collection uses `wipe-except` today.
- `gen-schema.ts` `emitReset` (L293–350) emits `src/mud/lib/persistence/ResetPolicy.ts`: `RESET_DISPOSITIONS`, a total
  `Record<Collections, ResetDisposition>`. `scripts/check-schema-docs.ts --lint` is `lint:schema`.
- `RecordLogic.wipe` (`src/mud/platform/idea/api/RecordLogic.ts:599`) walks the table: `keep` skips, `wipe-except`
  deletes `{ $nor: [keep] }`, `wipe` deletes all; a dry run counts on the same predicate. `RecordApi.wipe`
  (`src/mud/api/record.ts:252`) then runs `AccessApi.reseedSystemGroups()` and `PackApi.reprovision()`.
- `ResetWarden` (`src/mud/platform/idea/ResetWarden.ts`) arms at boot only (`onCreate → arm()`), is a no-op once
  armed, captures the mode in its closure, and schedules `ScheduleApi.recurring(intervalMs)` — an interval from boot,
  not an hour. It refuses `enforce` while `world.resetPolicy` is unset. One boot entry:
  `packages/content/platform/pack.yaml:77`. `lint:boot-entries` holds the total at a ceiling (69).
- The three keys are `worldResetPolicy`, `worldResetMode`, `worldResetIntervalMs` in
  `src/mud/lib/config/AppSettings.ts` (L632, 666, 668), all tier `B` (L2947–2952). `world.resetPolicy` is read by
  `src/services/auth/AuthRoutes.ts:176` and printed by `packages/client/src/components/StartScreen.tsx:540`.
- **The tier mechanism already exists.** `SettingTier` is `B | C:minister-of-finance | C:central-bank-governor`;
  `SettingTierVerbs` names each seat's verb; `AppLogic.setSetting(key, value, seat)`
  (`src/mud/platform/idea/api/AppLogic.ts:103`) refuses `wrong-seat` or `not-seated`. `ConfigSetController` words
  the refusal inline: *"`<key>` is a Tier C dial: the <Office>'s — `<verb>`."*
- Readers of the table or the wipe: `RecordLogic`, `RecordApi`, `ResetWarden`, `gen-schema.ts`, `SchemaDoc`,
  `check-schema-docs.ts`, and three test files (`api/__tests__/record.reset.test.ts`,
  `backend/__tests__/PersistenceManager.documentKinds.test.ts`, `lib/document/__tests__/PaperKinds.test.ts`).

**Identity.**
- `users` (`lib/identity/User.ts`: three provider FKs, `playerIds[]`, `compactPlayerId`), `google_profiles`,
  `twitch_profiles`, `kick_profiles` — all `reset: wipe`. Token fields are sealed by `PersistApi.sealString`
  (AES-256-GCM under `TOKEN_ENC_KEY`); `crypto` lives on the Api tier because of the import boundary.
- A character has no row. Its body is one `holder_snapshots` row with `scope = owner =
  /platform/agent/Avatar/<playerId>` (`AVATAR_IDENTITY_PREFIX`, `lib/character/Estate.ts:24`). `state` is a map of
  mixin name → slice; a field is at `state[<mixin>].fields[<field>]` (`PersistableLogic.storedField`, L1706, already
  reads one that way — `PlayerLogic.storedNameOf`). Carried and worn goods are **inline** in the `ContainerMixin` /
  `SlottedMixin` slices; a carried keyed container is a `{ref, key}` entry pointing at another row.
- `holder_snapshots.writtenAt` is read by `BankingLogic` (the active-member count, the estate states) and
  `PlayerLogic.absentForDays`.
- `PrimaryAvatar.onCreate` (`src/mud/platform/agent/PrimaryAvatar.ts:114–157`): with a record it materializes, then
  re-runs `installDefaultLoadout()`; with none it installs the loadout and captures. A missing `place` is a no-op in
  `restorePlacement` (`PersistableLogic.ts:338`).
- What char-gen commits (`EmbodyController.commit`, `cmd/charactergen/EmbodyController.ts:642`): the overlay `name`,
  `surname`, `_speciesPath`, `pronouns`, `bio`, `longDescription`, `bornAt`, `startLocation`; then `setSex`; then
  the outfit (`wearGarments`), the kit (`receiveStartingKit`), the founding deed and the Arrival Note. The fields
  are declared on `Named` (`name`, `surname`), `Organism` (`_speciesPath`, `sex`, `bornAt` — `clock: 's'`),
  `Gendered` (`pronouns`), `Persona` (`bio`), `Visible` (`longDescription`) and `Avatar` (`playerId`).

**Standing.** `renown_events` → `renown`, `participation_events` → `participation`, `producer_events` → `producer`
(each cache "fully rebuildable", warmed at boot from the cache collection through `WarmedIndex`, refolded on a
real-time recurring recompute), and `positions` (an upsert; `target` is a bill or question id). All `wipe`. Decay
runs on `realAt`; `at` is a game-time witness only. Capital standing has no collection (build 0b).

**Offices.** `OFFICE_APPARATUS` in `src/mud/lib/governance/Office.ts` (eleven seats, L164–224). `office_holders` is
sparse and `wipe`; `holderId` is a playerId. `CompactApi.holdsOffice`, `officeHolderOf`, `publicFaceOfOffice`
(`src/mud/api/compact.ts`). `office` is afforded to every person from `Persona`'s self contributions
(`lib/character/Persona.ts:174`), as `title` is (L244). `reserve` (`content/platform/cmd/banking/reserve.yaml`) is
the institution-verb shape. Tier C sets land as a deed on the officer's chronicle
(`BankingControllerBase.setSeatDial`); `chronicles` is `wipe`.

**Deployment.** One systemd unit (`deploy/dev/saxonberg.service`), `tsx` from `/srv/saxonberg`, `.env` materialized
from SSM off-box; no timers, no IAM role on the box. `simple-git` is a dependency, used only by `GitLogic`, which is
bound to the live checkout and pushes with `GITLAB_PUSH_TOKEN` passed per push. Box scripts
(`scripts/record-sizes.ts`, `scripts/moderation-addresses.ts`) import `dotenv/config`,
`src/backend/PersistenceManager` and `Collections`, and read `MONGODB_URI` / `MONGODB_DATABASE`. Atlas caps at 500
collections cluster-wide; the rule is one database per worktree and never a feature database
(`docs/deployment.md § The Mongo environment policy`).

**Staging.** `testharness` (`content/platform/cmd/system/testharness.yaml`, test worlds only) is the staging verb
family. The wire harness (`packages/wire/src/harness/world.ts`) has `stopWorld`, `restartWorld`, `stage`,
`stageStandingHistory`; the runner's `serverEnv()` (`runner/boot.ts:110`) sets the test world's environment. Nothing
drops a database mid-drive, fires the reset on demand, or exists for a copy.

**In flight.** `origin/build/court` adds `court_cases`, `polls`, `poll_ballots` schema docs (kept; outside the set).
The only shared files are the three generated tables — regenerate after a merge.

## ⭐⭐ New substrate

Each line: the ledger row, then P10 (metadata is a document) · P11 (no caller branches on the destination) · P12
(no synonym) · P13 (on the host whose sentence it fits). No new event or broadcast exists, so P17 has no subject.

| # | item | ledger row | P10–P13 |
|---|---|---|---|
| 1 | reset verb **`durable`** (+ `tally`, + `only`) in `SchemaDoc` / `ResetDisposition` | row 1 — *"a reset rule, plus a marker saying it is copied"* | P10: it is a field of the collection's own schema document. P11: `wipe` walks one table; no caller asks what kind of collection it has. P12: not `keep` — `keep` survives the night and is not copied. P13: `SchemaDoc` is "one authored collection description". |
| 2 | derivation **`character-records`** | row 1; revives the `wipe-except` derivation slot | P10: named in the yaml, defined in the generator, as designed. P12: the only derivation. P13: n/a. |
| 3 | const **`AVATAR_DURABLE_FIELDS`** in `lib/character/Avatar.ts` | *genuinely new* — searched `fieldMeta` axes, `storedField`, `forkRuntimeState`, the commit overlay: nothing names what of a body endures | P10: seven pairs read by code that also writes; not authored content. P11/P12: n/a. P13: the family root is "a human's handle in the world"; what of it endures is its own fact (see Host placement — not a `fieldMeta` flag on `Named`). |
| 4 | **`PersistableApi.projectRecords` / `reduceRecords`** | *genuinely new*; beside `storedField` | P11: the caller passes a scope prefix and field list; no branch. P12: neither captures nor materializes — one reads rows narrowed, one rewrites them narrowed. P13: the spine is the only writer of `holder_snapshots` (schema invariant), so the rewrite must be its own. |
| 5 | collection **`archive_events`** + `ArchiveEvent` Document (`lib/archive/`) | row 4 — *"new unless an existing ledger fits"*: none does (D7) | P10: an append-only ledger with two writers is a collection record, the `*_events` family. P12/P13: one row per act; nothing else writes acts of the Record. |
| 6 | **`ArchiveApi`** + `ArchiveLogic` (`dashboard`, `log`, `setReset`, `copy`) | rows 3, 5, 8, 9 | P11: none. P12: `setReset` is not `AppApi.setSetting` — it sets, re-arms and records as one act. P13: four statics, one institution. Why not `RecordApi`: that Api is the per-player frame store and `recall` (record-layer.md); see C3. |
| 7 | **`ArchiveWarden`** — `ResetWarden` renamed, plus the copy's schedule, `rearm()`, `nextResetAt()` | row 5 (move) + row 8 (reuse) | P12: replaces, does not sit beside. P13: "arms the Record's two nightly jobs". No new boot entry (D9). |
| 8 | seat **`archivist`**; tier **`C:archivist`** → `archive reset` | row 2; the Tier C mechanism | P10: the apparatus is an authored constant by ruling (governance.md). P12/P13: one more row in each. |
| 9 | view **`archive`** + three controllers; reason rows | row 3 (the `reserve` shape) | P11/P12: n/a. P13: controllers render and refuse by row; the model decides. |
| 10 | backend class **`RecordCopy`** (`src/backend/RecordCopy.ts`) | row 6 (partial) — *genuinely new* for a whole-file export; searched `sealString`, `EncryptedStringMarshaller`, `GitLogic` | P10: code. P12: `sealString` seals one field under a symmetric deployment key; this seals a file to a public key. P13: the one format both the server and the box tool speak. |
| 11 | box tool **`scripts/archive.ts`** (`restore`, `drill`) | row 9 — *genuinely new* | scripts are outside the mud taxonomy (`record-sizes.ts` precedent). |
| 12 | `testharness archive-copy`, `archive-reset` + one controller; harness helpers | staging the build owes | test worlds only. |
| 13 | setting `archive.copy.hour`; env `ARCHIVE_DIR`, `ARCHIVE_REPO_URL`, `ARCHIVE_PUSH_TOKEN`, `ARCHIVE_RECIPIENT`; dependency `age-encryption` | row 8; deployment config | — |

Not built: no mixin, no hook, no registry, no catalogue, no document kind, no `Idea` with rows.

## ⭐⭐⭐ The surface, by kind

**Api statics**

| static | on | not P1 / P12 / P13 because |
|---|---|---|
| `ArchiveApi.dashboard(): Promise<ArchiveDashboard>` | new `ArchiveApi` | the read model of `archive`; assembling it in a controller would be a controller deciding |
| `ArchiveApi.log(limit?: number): Promise<ArchiveAct[]>` | `ArchiveApi` | the keyed, bounded read of the acts, newest first |
| `ArchiveApi.setReset(mode, reason): Promise<{ok:true} \| {ok:false, reason, facts}>` | `ArchiveApi` | the Archivist's one in-game act: `AppApi.setSetting(key, mode, 'archivist')`, `ArchiveWarden.rearm()`, one `reset` entry. Refuses `archive-not-archivist`, `archive-reason-required` |
| `ArchiveApi.copy(): Promise<ArchiveAct>` | `ArchiveApi` | gated `FromModule` to `ArchiveWarden` and the testharness controller; no player path |
| `PersistableApi.projectRecords(scopePrefix, fields): Promise<ProjectedRecord[]>` | `PersistableApi` | rows under a prefix, each narrowed to the listed `(mixin, field)` pairs, with `scope`, `owner`, `writtenAt` |
| `PersistableApi.reduceRecords(scopePrefix, fields): Promise<number>` | `PersistableApi` | the same narrowing written back; drops every other slice, `place`, `@riders`, `pinned`; **leaves `writtenAt` untouched** |

Gates: `ArchiveLogic` methods `FromModule('/api/archive#ArchiveApi')`; `projectRecords` / `reduceRecords` callable
only from `ArchiveLogic` and `RecordLogic`.

**Mixin methods / protocols / hooks** — none.

**Value classes** — `ArchiveEvent` (Document, below). `ArchiveDashboard` and `ArchiveAct` are `ArchiveApi`'s
call-shape types. `RecordCopy` (backend): `seal(collections, recipient) → { bytes, fingerprint, digest }`,
`open(bytes, identity) → { takenAt, collections, digest }`, `digestOf(collections)`.

**Documents, kinds and catalogues** — none new. The durable marker is three keys inside the existing schema
document's `reset:` mapping: `verb: durable`, optional `tally: identities | standing`, optional `only:
character-records`.

**Fields, per host**

| host | field | empty on |
|---|---|---|
| `archive_events` row | `at` (real ms), `kind` (`copy` · `drill` · `restore` · `reset`), `outcome` (`ok` · `failed`), `facts` (opaque JSON per kind — the `StoredDocument.data` precedent) | none |
| `archive_events` row | `by` (identity path), `byDefault` (the seat was the founder's by default), `reason` | **absent, not `''`**, on every `copy` row — the majority; present on `drill`, `restore`, `reset` |
| `ResetDisposition` | `tally`, `only` | absent on all but five collections and one collection |

No field is added to any existing row or class. (If G3(a) is answered "re-issue", one more: `shed: true` on a
reduced character record, absent elsewhere, cleared by the next capture.)

`facts` by kind — `copy`: `identities`, `standing`, `bytes`, `fingerprint`, `box`, `repo`, `failure?` (a closed
code); `drill`: `fingerprint`, `passed`; `restore`: `fingerprint`, `restored` (per collection), `skipped`; `reset`:
`mode`.

**Retired** — class and template `ResetWarden` (renamed); the `B` tier on the three `world.reset*` keys;
`declared-document-kinds` in `SchemaDoc`'s derivation list; record-layer.md's *"Accounts included"*.

**The command layer** (engineering of the requirements' sheet; nothing added to it)

| command | view | controller | args | afforded by |
|---|---|---|---|---|
| `archive` | `content/platform/cmd/governance/archive.yaml` (`category: governance`) | `/platform/idea/cmd/governance/ArchiveDashboardController` | — | `Persona` self contributions, beside `office` |
| `archive log` | same, `subcommands.log` | `…/ArchiveLogController` | — | same |
| `archive reset` | same, `subcommands.reset` | `…/ArchiveResetController` | `mode: enum [off, dry-run, enforce]` required; `reason: string`, `greedy`, **`required: false`** (the model refuses with the row, so the line is the transcript's and a missing arg cannot fail silent) | same; the gate is the model's |
| `office` | unchanged | unchanged | — | lists the twelfth seat from `OFFICE_APPARATUS` |
| `config world.reset.*` | unchanged | `ConfigSetController`: a `wrong-seat` answer that names a reason row is refused through it | — | — |

Transcript → row (`packages/content/platform/content/reasons/`):

| line | row |
|---|---|
| *Only the Archivist may arm or disarm the nightly reset.* | `archive-not-archivist` |
| *Say why: archive reset enforce "<reason>".* | `archive-reason-required` (fact `mode`) |
| *The nightly reset is the Archivist's: archive reset.* | `archive-owns-reset`, named by the `C:archivist` tier and returned in `setSetting`'s `wrong-seat` answer |

The dashboard and the log are composed by their controllers from `ArchiveDashboard` / `ArchiveAct` in the
transcript's layout; every state the transcript does not show waits on G6. `help archive` is the view's `help:` and
states the real pen (ruling 8) and who can read a copy (ruling 6).

**Names** — checked against the subsystem docs, the command categories and the Apis:
- `archive` — no view, verb or subcommand of that name; `log` and `reset` exist only as other verbs' subcommands
  (`conduct log`, `git log`, `client-style reset`) and neither is a flat verb, so `lint:subcommand-words` does not
  move.
- ⚠ **"the Record" vs `RecordApi`.** `RecordApi` / record-layer.md are the per-player frame store. The institution's
  code name is **Archive** throughout (`ArchiveApi`, `ArchiveEvent`, `archive_events`, `lib/archive/`); "the Record"
  appears only in player-facing text.
- `durable` — one word, one meaning: a collection's verb and the name of the field list.

## ⭐⭐ A shared mechanism changed — census its consumers

The nightly reset stops deleting people. Everything that read the reset, or assumed accounts vanish nightly:

| consumer | what changes for it | checked by |
|---|---|---|
| `RecordLogic.wipe` / `RecordApi.wipe` | a fourth verb; reduces character records after the delete | unit (both directions) + drive 7 |
| `ArchiveWarden` (was `ResetWarden`) | re-armed on a mode change, not only at boot | unit + drive 6, 11 |
| `gen-schema`, `SchemaDoc`, `lint:schema`, the collection help topics | the new verb and its two keys | `lint:schema`, `gen:schema --check` |
| `ConfigSetController` / `AppLogic.setSetting` | three keys change tier | unit + drive 5 |
| `AuthRoutes` → `StartScreen` reset notice | the sentence (G2) | client test + the walk |
| `Login` roster, `PrimaryAvatar.onCreate` | materializes a reduced record | unit + drive 7, 10 |
| `OfficeRegistry` founder default, `CompactApi.isFounder` | the founder's `User` now persists; the default is unchanged | drive 3 after 7 |
| `CompactLogic` — one Compact character per account | `compactPlayerId` survives | drive 7 |
| `BankingLogic` active-member count, estate states | characters persist while `bank_accounts` is wiped; `writtenAt` must not move | unit (count equal before and after a reset) + `reserve` read in drive 7 |
| `PlayerLogic.storedNameOf`, `absentForDays` | reads a reduced record | unit + `office` in drive 7 |
| moderation's account holds, `hires` (both kept) | the people they name no longer vanish | read in drive 7 (`conduct log`) |
| `WIZARD_PLAYER_IDS` (record-layer.md trap 2) | a playerId grant now outlives the night | doc correction only |
| `record.reset.test.ts`, `PersistenceManager.documentKinds.test.ts`, `PaperKinds.test.ts` | the table's shape | `test:near` |

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** A rule per collection → the schema doc's `reset:`. A seat → `OFFICE_APPARATUS`.
  A seat's dial through its own verb → Tier C. An institution's verb → `reserve`. A nightly schedule → the warden.
  A stored field read without standing the host up → `storedField`. A push → `simple-git`. A box script →
  `record-sizes.ts`.
- **C2 — unifying, or adding a head.** `ResetWarden` is renamed, not joined. The reset keys change tier in place.
  One survivor: `ConfigSetController`'s inline *"is a Tier C dial"* line stays for the two older tiers while the
  Archivist's tier refuses by row — retired when `treasury` and `reserve` name rows (api-normalization-slate Part 8).
- **C3 — generic names.** "Record" is taken (above). `archive_events` joins the `*_events` family.
- **C4 — look-alikes.** `RecordCopy` beside `PersistApi.sealString` (a file to a public key vs a field under a
  deployment key) — intended. `scripts/archive.ts` beside `record-sizes.ts` — intended.
- **C5 — deliberate divergence.** (a) A Tier C set is a deed on the officer's chronicle; `archive reset` writes the
  Record's log instead, because the log must also hold acts with no person (the copy) and acts made with the world
  down, and `chronicles` is wiped by the very reset being armed. (b) The archive push does not go through `GitApi`:
  that Api versions the engine's live checkout under author gates; this is a different repository with a different
  owner. Only the library is shared. (c) `RecordApi.wipe` stays where it is — it clears `RecordLogic`'s own frame
  buffer.
- **C6 — fault lines.** `RecordApi.wipe` belongs with `ArchiveApi` once Apis are normalized; `archive reset` has the
  model's gate only while `reserve` has a validator **and** `setSetting`'s check. Both go to api-normalization-slate
  Part 8 at the sweep.

## Plan-level decisions

- **D1 — durable is a reset verb.** `reset: { verb: durable, because, tally?, only? }`. One verb means both things
  the requirements ask ("never wiped in any mode" and "in the nightly copy"), so a collection cannot be one without
  the other, and build 0b's ledger joins by writing it. A second field beside `reset:` would allow `wipe` + copied.
- **D2 — the set, collection by collection (P6).**

  | collection | today | after | depends on a collection with another rule | rows affected |
  |---|---|---|---|---|
  | `users` | wipe | durable, `tally: identities` | no (profiles and characters are durable) | all |
  | `google_profiles`, `twitch_profiles`, `kick_profiles` | wipe | durable | no; sealed tokens need the same `TOKEN_ENC_KEY` (ruling 6) | all |
  | `holder_snapshots` | wipe | durable, `only: character-records` | after reduction, only `bornAt` → `world_state` (**G4**) | the rows under `/platform/agent/Avatar/` — measure with `records:sizes --scopes` in W0; every other row is wiped as today |
  | `renown_events`, `participation_events`, `producer_events` | wipe | durable, `tally: standing` | `groups` / `locality` / `zonePath` are labels; a label naming a wiped group is inert | all |
  | `renown`, `participation`, `producer` | wipe | durable | derived from their own events — same rule | all |
  | `positions` | wipe | durable, `tally: standing` | ⚠ `target` names a bill in a wiped collection; the stake is inert once the bill is gone (Risks) | all |
  | `archive_events` | — | durable | no | all |

  Unchanged: `app_settings` (keep — holds the reset's arming), `world_state` (keep — G4), `account_addresses`,
  `moderation_events`, `hires`, `documents` (keep; outside the set by the requirements' non-goals), `chronicles`,
  `transcripts`, `office_holders` (wipe).
- **D3 — a character's record is kept in place and reduced.** No new collection: the body keeps itself in
  `holder_snapshots` (persistence-model), and each new collection costs one per database against the cap. The
  reset deletes every row outside `/platform/agent/Avatar/`, then `reduceRecords` rewrites each remaining row to
  `AVATAR_DURABLE_FIELDS`. Nothing in a reduced record refers to another row, so **no reference can dangle**; the
  carried keyed containers it used to point at are wiped with the rest. The copy exports the same narrowing
  (`projectRecords`) so a copy never holds goods. `writtenAt` is preserved — it is last sign-out, and the
  active-member count reads it.
- **D4 — what endures is what char-gen committed.** `AVATAR_DURABLE_FIELDS` = `Avatar.playerId`, `Named.name`,
  `Named.surname`, `Organism._speciesPath`, `Organism.sex`, `Organism.bornAt`, `Gendered.pronouns`, `Persona.bio`,
  `Visible.longDescription`. A test asserts every key of the commit overlay except `startLocation` is on the list,
  so a new pick is classified or the build fails. Anything more is G3(b).
- **D5 — the caches are carried.** The three standing caches are durable like their logs. Restoring events alone
  moves no figure until a fold; carrying the cache makes a restored figure exact at the copy's moment with no
  boot-time recompute and no window reading zero, and the drill's read-back then proves the figures byte for byte.
  The recurring fold corrects any drift on its own cadence.
- **D6 — the copy runs inside the server; the restore and the drill are a box script.** The copy needs the class
  graph (D3's narrowing), writes its entry through the world, and needs no timer, IAM role or second process.
  Nothing writes the durable set while the server is down, so a server that is down has nothing new to copy. The
  restore must run with the world down and is a script that needs none of the world. ⚠ This reads the
  requirements' *"on the box, not in the game"* as *"not a verb"* — see the hand-off notes.
- **D7 — the Record's log is a new durable collection.** `chronicles` is per-person and wiped; `moderation_events`
  and `bank_ledger` are other institutions' own (ruling 2: the Archivist never authors another's entries);
  `documents` is kept whole and holds pack content, so it cannot be durable. `archive_events`, `sandbox: refuse`.
  The box tool writes its rows with the driver; a unit test reads a tool-written row back through `ArchiveEvent`.
- **D8 — who an act is by.** `by` is the identity path of the seat's holder and `byDefault` says the seat was the
  founder's by default. In-game it is the giver; the box tool reads `office_holders` for `archivist` (no row →
  default). A default act renders *"the founder"*, as the transcript does. The tool claims the act for the seat,
  which is ruling 8 stated in data: whoever holds the credentials acts as the Archivist.
- **D9 — one warden.** `ResetWarden` becomes `ArchiveWarden` (`/platform/idea/ArchiveWarden`, the same manifest
  line re-pointed): the reset is now an act on the Record, and a second warden would raise `lint:boot-entries`.
  `rearm()` cancels and re-arms from the settings; `nextResetAt()` is the arm time plus the interval; the copy is
  `ScheduleApi.schedule` to the next `archive.copy.hour` in the process's local time, re-scheduled after each run.
  Unarmed without `ARCHIVE_RECIPIENT` and `ARCHIVE_DIR` (one loud log line), as the reset is unarmed without a mode.
- **D10 — the copy's format.** `RecordCopy.seal`: `{ format: 1, takenAt, collections, digest }` as canonical EJSON
  (keys sorted, rows by `_id`), gzipped, then encrypted in the **age** format to `ARCHIVE_RECIPIENT`. The box holds
  only the public key and cannot read what it writes; the private key is the Archivist's, off the box. `digest` is
  SHA-256 of the canonical plaintext, inside the envelope, for the drill. The **fingerprint** `archive` prints is
  SHA-256 of the encrypted file, so anyone holding the file can check it without the key (ruling 7). The pure
  JavaScript `age-encryption` package writes it and the stock `age` CLI opens it, which is what a recovery ten
  years on will have.
- **D11 — two places.** `<ARCHIVE_DIR>/copies/record-<YYYY-MM-DD>.age`, pruned to the newest 14; and
  `<ARCHIVE_DIR>/repo`, a clone of `ARCHIVE_REPO_URL` where `record.age` is overwritten and committed (*"copy
  <date> <fingerprint>"*) and pushed with `ARCHIVE_PUSH_TOKEN` passed per push and stripped from every error
  (`GitLogic`'s pattern). `ARCHIVE_DIR` is outside the checkout so `git status` on the live tree never sees it. A
  failed push is caught; the entry says `repo: false` with its code; the box copy stands.
- **D12 — the restore inserts what is missing.** Per collection, a row is inserted only when neither its `_id` nor
  its unique key is present (a duplicate-key error is a counted skip). It never updates and never deletes, so it
  cannot overwrite a newer record or undo an act. It refuses while something answers on the server's port, requires
  a cause, and writes its `restore` entry last. A damaged row is removed by hand first; the tool does not judge
  validity.
- **D13 — the drill.** Restores the newest copy into the fixed scratch database `saxonberg_drill` (dropped at start
  if left over, dropped in `finally`), recomputes `digestOf` from what it reads back, compares it with the copy's
  `digest`, and writes a `drill` entry to the real database. Only the durable collections are created (13). It
  counts the cluster's collections first and refuses above 480. `saxonberg_drill` is the one named exception in
  deployment.md's database table.
- **D14 — the Archivist's tier refuses by row.** `SettingTier` gains `C:archivist`; a tier may name a reason row;
  `setSetting`'s `wrong-seat` answer carries it.
- **D15 — no validator on `archive reset`.** The model refuses (`setSetting`'s seat check inside
  `ArchiveApi.setReset`). One gate, one place (P5).

## ⭐⭐ Host placement

| item | host | what that claims about the host's other composers |
|---|---|---|
| `AVATAR_DURABLE_FIELDS` | the `Avatar` family root (a constant, not a static — `lint:lib-statics`) | nothing: only records under the Avatar identity namespace are ever narrowed. ⛔ Rejected: `durable: true` in `fieldMeta` on `Named.name`, `Organism._speciesPath`… — that would say a chest's name and a goat's species endure, with the derivation re-narrowing to avatars: the guard that means the host is wrong. |
| `projectRecords` / `reduceRecords` | `PersistableApi` | generic over a scope prefix and a field list; names no avatar |
| `ArchiveEvent` | `lib/archive/` (a new subsystem folder) | — |
| the copy's schedule, `rearm`, `nextResetAt` | `ArchiveWarden` | the one boot singleton that already owned the reset's schedule |
| seat `archivist` | `OFFICE_APPARATUS` | the twelfth founder-default seat; every roster reader gains a row |
| `tally`, `only` | the collection's schema doc | absent on 48 and 52 of the 53 docs — stored only where they mean something |
| `archive` | `Persona` self contributions | every person, as `office` is: the roster of an institution is public |

No mixin is added, so no host set widens.

## Convention conformance

- **Module categories:** Api (`api/archive.ts`), logic singleton (`platform/idea/api/ArchiveLogic.ts`, template
  `/platform/idea/api/archive`), controllers, command YAML, a Document in `lib/archive/`, a warden in
  `platform/idea/`. `RecordCopy` is a backend class and `archive.ts` a script — both outside `src/mud/`. No free
  helper, no new category.
- **Import boundary:** `zlib`, `crypto`, `bson`, `fs`, `simple-git`, `age-encryption` and `../backend/RecordCopy`
  are imported only by `ArchiveLogic` (`lint:imports`).
- **Verbs on objects / thin forwarders:** no Api static takes a world object.
- **P3:** not the Archivist → refusal by row; a failed push or box write → a `failed` entry, never a swallowed
  catch; no archive configured → the warden skips and says so once; an unknown derivation or tally → `SchemaDoc`
  throws at `gen:schema`; the tool on a bad key or a running world → exits non-zero with the reason.
- **P4:** no pack involved. **P5:** D15. **P6:** D2 and the fields table. **P7:** no new boot entry (D9); the
  dashboard reads `archive_events` by index on every call — no cache to warm, which is also what lets the box tool's
  rows show up.
- **P18:** no content line is deleted. **P19:** `archive` copies `reserve`'s shape for `reserve`'s reason (a
  dashboard plus recorded acts with a reason); the tier copies the Tier C shape for its reason (a seat's dial
  through the seat's verb).
- **Gates this build must pass:** `lint:schema`, `lint:boot-entries` (unchanged at 69), `lint:command-views`,
  `lint:view-keys`, `lint:one-word`, `lint:subcommand-words`, `lint:institution-verbs`, `lint:reason-rows`,
  `lint:controller-rows`, `lint:controller-decisions`, `lint:controller-gates`, `lint:self-contributions`,
  `lint:imports`, `lint:pm`, `lint:module-scope`, `lint:lib-statics`, `lint:person-keys`, `lint:thin-forwarder`,
  `lint:whole-table`, `lint:silent-catch`, `lint:floating-promises`, `lint:test-seams`, `lint:test-bootstrap`,
  `lint:wire-content`, `lint:drive-scripts`, `lint:wizard-axis` — run as `lint:family`.

## Waves

**W0 — the durable rule.** *(D1–D5)*
- `SchemaDoc.ts`: verb `durable`, `tally`, `only`; one derivation list shared with `gen-schema.ts`, whose table gains
  `character-records` (`{ scope: { $regex: '^/platform/agent/Avatar/' } }`; a test pins it to
  `AVATAR_IDENTITY_PREFIX`). `emitReset` emits the fourth arm. `check-schema-docs.ts`: the verb in the help topic;
  asserts `because`, a known `tally`, a known `only`.
- The twelve yaml docs of D2, each with its `because`; `pnpm gen:schema`.
- `Avatar.ts`: `AVATAR_DURABLE_FIELDS`. `persistable.ts` / `PersistableLogic.ts`: `projectRecords`, `reduceRecords`.
- `RecordLogic.wipe`: `durable` is never deleted; with `only`, delete `{ $nor: [filter] }` then `reduceRecords`; a
  dry run counts the same predicate and reports the rows it would reduce.
- Tests: both directions for every collection in the set; reduce → sign in → same name, surname, species, sex,
  pronouns, bio, look and birthday, nothing carried, placed at the default start; `writtenAt` unchanged; the
  overlay-coverage test (D4).
- **Acceptance:** `pnpm test:near`, `lint:schema`. **Commit:** `feat(record): the durable set — a reset verb, and a
  character's record reduced, not deleted`.

**W1 — the office, the log, the verb.** *(D7–D9, D14, D15)*
- `Office.ts`: `archivist`. `AppSettings.ts`: `C:archivist`, its verb, its row, the three keys re-tiered.
  `AppLogic.setSetting`: the row on `wrong-seat`. `ConfigSetController`: refuse by row when one is named.
- `src/schema/archive_events.yaml` (indexes `{ at: -1 }`, `{ kind: 1, at: -1 }`), `lib/archive/ArchiveEvent.ts`,
  `gen:schema`.
- `api/archive.ts`, `platform/idea/api/ArchiveLogic.ts`: `dashboard`, `log`, `setReset`.
- `ResetWarden.ts` → `ArchiveWarden.ts` (`rearm`, `nextResetAt`); `pack.yaml:77` re-pointed.
- `archive.yaml`, three controllers, three reason rows, the `Persona` contribution, `help:`.
- ⛔ Blocked on **G1** for the two remaining reset settings and on **G6** for the unshown lines.
- **Acceptance:** unit tests for each refusal and for re-arming without a restart; the lints above. **Commit:**
  `feat(archive): the Archivist, the Record's log, and archive reset`.

**W2 — the nightly copy.** *(D6, D9–D11)*
- `backend/RecordCopy.ts` + tests (seal → open round trip; the digest stable under row order; the stock `age` CLI
  opens a sealed file, skipped where the binary is absent).
- `ArchiveLogic.copy`; the warden's copy schedule; `content/settings/archive.yaml` (`archive.copy.hour: "3"`).
- `testharness archive-copy` and `archive-reset` (view + `TestHarnessArchiveController`).
- `packages/wire/src/runner/boot.ts` `serverEnv()`: `ARCHIVE_DIR=.wire/archive`, `ARCHIVE_REPO_URL` = a bare repo
  under `.wire/`, `ARCHIVE_RECIPIENT` = the test key in `packages/wire/fixtures/` (a test-only key pair, marked so).
- `deploy/materialize-env.sh` parameters; deployment.md § Configuration.
- **Acceptance:** in a test world `testharness archive-copy` writes the file, pushes, and `archive` shows it; with
  the bare repo moved away the entry says so and the box file exists. **Commit:** `feat(archive): the nightly copy`.

**W3 — the restore and the drill.** *(D12, D13)*
- `packages/server/scripts/archive.ts`; `package.json` script `archive` (`restore "<cause>" [--from <file>]`,
  `drill "<reason>"`); the key is read from `ARCHIVE_IDENTITY_FILE`.
- Harness: `dropWorldDatabase()`, `runArchiveTool(args)`, `breakArchiveRepo()` / `mendArchiveRepo()` in
  `packages/wire/src/harness/world.ts`.
- deployment.md: the total-loss runbook, the drill runbook, the `saxonberg_drill` row, the standup steps (create
  the private repo and its push token; generate the key pair; set the parameters).
- **Acceptance:** tool tests against the worktree database — insert-missing, skip-present, refuse-while-running,
  drill passes, a tampered copy fails the drill. **Commit:** `feat(archive): restore and drill`.

**W4 — the drive, the walk, the docs.**
- `packages/wire/tests/durable-record.dirty.wire.test.ts` (the twelve steps) and
  `durable-record.soak.dirty.wire.test.ts` (the span step); `e2e/tests/durable-record-walk.spec.ts`.
- Subsystem docs: record-layer.md § The nightly reset, persistence.md, governance.md, app-settings.md,
  deployment.md; a new `docs/subsystems/archive.md`.
- **Commit:** `test(archive): the drive and the walk`, then the drive record appended here.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `archive`, `archive log` | the view | `Persona` self contributions | `archive_events` by index | the view is a `command-view` document, served store-first | none |
| `archive reset` | subcommand | same | `app_settings` via `setSetting(…, 'archivist')` | `ArchiveWarden` is the booted singleton `rearm` reaches | `mode` enum; `reason` optional at the binder, required by the model |
| the copy | none (a schedule) | `ArchiveWarden.onCreate` | every `durable` row of `RESET_DISPOSITIONS` | the existing boot entry | `ARCHIVE_RECIPIENT` + `ARCHIVE_DIR` set |
| the seat | `office` | already universal | `OFFICE_APPARATUS` | a code constant | — |
| restore, drill | `pnpm -C packages/server archive …` | the operator on the box | the copy file, `MONGODB_URI`, the private key | none — runs with the world down | a cause or a reason; the port probe |
| a new durable collection (build 0b) | — | — | its own yaml: `reset: { verb: durable, tally: standing, because }` | `gen:schema` | `lint:schema` |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| account, logins, characters, Compact character and standing the same after reset, restart, total-loss restore | W0 (reset), W2 + W3 (restore), W4 steps 7, 10, 11 |
| an encrypted copy of just that set lands nightly in both places, and anyone can see it did or failed | W2; steps 4, 8 |
| a restore brings the player back to their own character with their standing, in a world rebuilt from git | W3; step 10 |
| only the Archivist arms the reset, with a reason, readable by anyone | W1; steps 5, 6 |
| the copy cannot be read without its key, and `archive` says who holds the keys | W2 (D10), W1 (the Archivist's line, `help`); step 4 |
| build 0b's ledger durable from its first entry | W0 (D1) — one yaml line in that build |
| it costs nothing | D6, D10, D11: no service, no tier; one free private repo |

Unmapped: nothing — but G1–G7 are surface the criteria imply and do not specify.

## Test & gate strategy

**Unit:** the schema parser and generator; the wipe in both directions; reduce and project; the tier refusal; the
warden re-arming; `RecordCopy`; the tool's insert-missing rule; a tool-written event read through `ArchiveEvent`;
the active-member count equal across a reset.

**Blocking drive** (the requirements' twelve steps; one dirty wire file):

| step | pace | staging |
|---|---|---|
| 1 | instant | a session through char-gen; `player compact` |
| 2 | instant · staged | `stage(…)` appends a renown event for the character (or `testharness standing-history`); `score` |
| 3 | instant | `archive`, `office` |
| 4 | short · staged | **`testharness archive-copy`** (owed, W2); read the file on disk and in the bare repo; assert it does not parse as JSON or gzip |
| 5 | instant | a second character; `config world.reset.mode enforce` |
| 6 | instant · staged | the test founder; ⛔ needs G1 to set the notice |
| 7 | short · staged | sign the player out, **`testharness archive-reset`** (owed, W2), sign in; plus the census reads (`office`, `reserve`, `conduct log`) |
| 8 | staged | **`breakArchiveRepo()`** (owed, W3), `testharness archive-copy`, `mendArchiveRepo()` |
| 9 | staged | **`runArchiveTool(['drill', …])`** (owed, W3) |
| 10 | staged | `stopWorld()`, **`dropWorldDatabase()`** (owed, W3), `runArchiveTool(['restore', …])`, `restartWorld()` |
| 11 | restart | `restartWorld()`; read identity, `score`, `archive log`, the reset mode |
| 12 | instant | ⚠ the **live** world — see Risks |

Every checkpoint is made to fail once (B2): a wrong name after the reset, a copy that parses, a drill against a
tampered file.

**Soak drive:** thirty nights — thirty `testharness archive-copy` runs across thirty staged days, thirty commits in
the bare repo, fourteen files on the box, one drill, one staged failed night. Its unit twin is the prune test.

**The walk** (`e2e/tests/durable-record-walk.spec.ts`, once, at code-complete): the front door's notice, `archive`,
`archive log`, a refused `archive reset`.

`pnpm test` runs at code-complete and at `/finalize` only; between, `test:near` and `lint:family`.

## Risks & opens

- **Step 12 needs the branch on the live box**, and the box needs the standup first (the private repo, its push
  token, the key pair, the SSM parameters, a manual deploy — auto-deploy is off). These are the owner's hands. The
  build prepares the runbook and stops at step 11 if they are not done, and says so in the drive record.
- **`age-encryption`** is a new dependency. W2's first act is the round trip against the stock `age` CLI. If it
  fails, the fallback is spawning the `age` binary from `ArchiveLogic` and the tool (the same format, one more
  package on the box) — re-plan W2 in place.
- **Materializing a reduced record** is assumed to tolerate missing slices and a missing `place`. W0's test proves
  it; if a mixin's restore throws on an absent slice, the fix is that mixin's, recorded as a finding.
- **A body online during the reset** keeps its goods in memory and writes them back at its next save. This is
  today's behavior and is not changed. The drive signs the player out first.
- **`office_holders` is wiped by the reset**, so an Archivist seated by `office assign` is unseated by the reset
  they armed and the seat returns to the founder. True of every seat today; outside the requirements' set.
- **`positions.target`** can name a bill the reset removed. The stake is inert, not wrong.
- **Never-wiped ledgers grow.** The three event logs were emptied nightly; now they are not, on a 512 MB free tier,
  and the repo gains one incompressible file version a night. W0 records sizes with `records:sizes` and the copy's
  entry carries its bytes; compaction is record-integrity-slate's open question 3.
- **The collection count.** `archive_events` adds one collection to every database. Re-measure the cluster before
  W1 lands (deployment.md's rule) and say the number in the MR.
- **A restore with the world up** would not be seen by the warmed standing indexes; D12's port probe refuses it.
- **Stop and ask** if any wave needs a `lint:boot-entries` or `lint:lib-statics` rise, or a second `eslint-disable
  no-restricted-syntax`.

## Deferred seams

- **Tamper-evidence** (hash chain, anchoring, the verifier): `archive_events` is append-only with a total order on
  `at`; a `prev` hash is one field → record-integrity-slate (the rest of it).
- **Key rotation** as a recorded act; **removal and election** of the Archivist → the deferred governance build
  (ruling 5).
- **Log compaction and repo retention** → record-integrity-slate, open question 3.
- **The court's docket and other kept records joining the set** → their own builds, one yaml line each.

## Critical files

- `docs/requirements/durable-record-requirements.md`; `docs/slates/platform/record-integrity-slate.md` § The Archivist
- `packages/server/src/mud/lib/persistence/SchemaDoc.ts`, `packages/server/scripts/gen-schema.ts`,
  `packages/server/scripts/check-schema-docs.ts`, `packages/server/src/schema/*.yaml`
- `packages/server/src/mud/platform/idea/api/RecordLogic.ts` (L596–670), `packages/server/src/mud/api/record.ts` (L228–280)
- `packages/server/src/mud/platform/idea/ResetWarden.ts`, `packages/content/platform/pack.yaml` (L77)
- `packages/server/src/mud/platform/idea/api/PersistableLogic.ts` (`storedField` L1706; `restorePlacement` L328),
  `packages/server/src/mud/api/persistable.ts`
- `packages/server/src/mud/platform/agent/PrimaryAvatar.ts` (L100–160), `packages/server/src/mud/lib/character/Avatar.ts`,
  `packages/server/src/mud/platform/idea/cmd/charactergen/EmbodyController.ts` (L642–760)
- `packages/server/src/mud/lib/config/AppSettings.ts` (L632–668, L2800–2952),
  `packages/server/src/mud/platform/idea/api/AppLogic.ts`, `…/cmd/system/ConfigSetController.ts`
- `packages/server/src/mud/lib/governance/Office.ts`, `packages/server/src/mud/lib/character/Persona.ts` (L160–250)
- `packages/content/platform/content/platform/cmd/banking/reserve.yaml`, `…/cmd/system/testharness.yaml`,
  `packages/content/platform/content/reasons/`
- `packages/server/src/mud/platform/idea/api/GitLogic.ts` (the push-token pattern), `packages/server/scripts/record-sizes.ts`
- `packages/wire/src/harness/world.ts`, `packages/wire/src/runner/boot.ts`; `docs/deployment.md`;
  `packages/client/src/components/StartScreen.tsx` (L536–545)

## Drive record

*(appended at build time)*
