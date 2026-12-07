# The archive — implementation plan

**Revision 2 · 2026-12-06** (the owner's rulings on revision 1 are folded in; see *Rulings*). Executes [archive-requirements](../requirements/archive-requirements.md). **Kind:** infra,
plus a refactor sweep of the office substrate. **Lead:** kernel. Design of record:
[data-and-backups-slate](../slates/platform/data-and-backups-slate.md) §§ 2, 6, 7, 8 and its *Reuse ledger for the plan*.

What is built: a nightly, encrypted, write-once copy of the whole database (on the box and in off-box storage), its
public log (`archive`, `archive log`), a box tool whose every opening act takes two key shares (the Prime Minister's
and the Archivist's), the Archivist as a statute office, offices with no founder default (executive seats the PM
appoints; elected seats nobody appoints), an office changing hands announced on the ticker, the jury pool by account
tenure, and the `/ops` tree with the archive's three documents. The nightly wipe is untouched; one wipe bug (banking's
stale mirrors) is fixed on its own in W0.

---

## ⛔ Product gaps

**None open.** Revision 1 listed eight; the owner ruled on all of them on 2026-12-06 and each is now a decision
(D25–D34, under *Rulings*). Revision 2 found no new one. A build that meets a perceivable thing this plan and the
requirements' surface do not name lists it here and holds the narrowest position; it never decides it.

## ⚠ For the owner's eye (engineering, not product)

- **P23 residue** (D18): a readers setting the PM files on the Archivist's share document **while the seat is vacant**
  stays in force after an appointment (it is the seat's setting; the new holder clears it). And `/ops` is titled to the
  executive organization, whose **staff** hold its title for writes and transfers like every other executive extent;
  only **reading** under `/ops` is narrowed to the seat. **Owner, 2026-12-06: "leave /ops as is for now."**
- **The one rule, "the founder holds the PM's seat", lives in one function** (D2, `OfficeRegistry.founderSeatHolder`
  and its private lookups). Nothing else in the code asks who the founder is. A seated row for the PM's seat comes
  first when one exists: production cannot write one (`office assign` refuses an elected seat), six tests write one
  through the `@TestOnly` twin, and a later election will certify one. **What still carries the word after W1, and
  why none of it is a rule:** the deploy contract `FOUNDER_GOOGLE_EMAIL` / `FOUNDER_TWITCH_HANDLE` (read only in
  `OfficeRegistry.onCreate`; set by `e2e/playwright*.config.ts`, `packages/wire/src/runner/boot.ts` and the unit tests
  that seat a PM); and **names** in the test harness — the account handle `founder` (`NEVER_PURGE`, about two hundred
  wire tests), `openWorldAsFounder` (`e2e/tests/helpers.ts`), `dressFounder` (`packages/wire/src/harness/world.ts`),
  `scripts/purge-test-characters.ts`. They name the account the credential recognizes and branch on nothing. Renaming
  them (`pm`, `openWorldAsPrimeMinister`) is a mechanical sweep this plan does **not** include. **Owner, 2026-12-06:
  "sweep the founder names later"** — a later sweep, not this build.
- **No `ArchiveWarden` class** (D12): the owner ruled no boot-entry rise, and with the schedule armed from the world
  clock's system schedules there is nothing left for a warden to hold. The ledger row *the nightly copy warden* is
  therefore **not reused**; its job is two statics on `ArchiveApi`.
- **A scratch database** (`<database>_drill`) is the one exception to *one worktree, one database* (D23).
- **Real S3 Object Lock is proven by hand once** at standup (the runbook's check), never by an automated test (D10).
- **Commit trailer:** this plan was authored by the planner agent on Fable.

---

## Grounding

Verified by opening files on 2026-12-06 (`build/archive` at `6664922669`). Revision 2 merged `origin/master`
(`35716c3769`): two files, both docs (`.claude/skills/merge/SKILL.md`, `docs/orchestration.md`); **no source moved**, so
every fact below stands. The requirements gained one bullet (`cd8b95fd82`): the wipe empties accounts and seats while
it runs, accepted.

### The salvage source — `origin/build/durable-record` (MR !778, closed)

`git log origin/master..origin/build/durable-record` is 27 commits. The four build commits each mix kept and dropped
work: `53655ac56f` (W0) is entirely the dropped durable set; `b1a4fb7d37` (W1) carries the Archivist seat,
`ArchiveEvent` and the views **with** `archive reset`; `21787d9ee2` (W2) carries the copy **with** the durable slice
and the repo push; `2656d33506` (W3) the tool. The two `fix(...)` commits carry D27, D28 and reset-arming fixes
together. **So nothing is cherry-picked** (D1).

| file on the branch | what it is | this build |
|---|---|---|
| `packages/server/src/backend/RecordCopy.ts` (134 lines) | `seal` / `open` / `digestOf` / `sha256`; canonical EJSON, gzip, `age-encryption` 0.3.1; `ordered()` holds the `_id` string→ObjectId fix (D28) | taken whole; the D28 branch stays only as a guard (D8 reads raw) |
| `packages/server/scripts/archive.ts` (298 lines) | `restore`, `drill`, `restoreInto` (insert-only, `_id` or any unique key from `gen-schema`'s `loadDocs()`), `readBack`, `worldIsUp` (fetch `/auth/status` on `PORT`), `clusterCollections`, `DRILL_COLLECTION_LIMIT = 480`, `actor()` (founder by default) | rewritten around two shares (W6); `restoreInto`, `readBack`, `worldIsUp`, `clusterCollections` kept |
| `packages/server/src/mud/platform/idea/ArchiveWarden.ts` | replaced `ResetWarden`; ran copy **then** the reset | **not brought over** (D12); its late-copy rule (*a fresh database has missed nothing*) is kept in `ArchiveLogic` |
| `packages/server/src/mud/lib/archive/ArchiveEvent.ts`, `src/schema/archive_events.yaml` | the log's row + schema doc (`reset: durable`) | kept; kinds and facts changed (D13) |
| `packages/server/src/mud/api/archive.ts`, `platform/idea/api/ArchiveLogic.ts` | the Api shell + logic: `dashboard`, `log`, `setReset`, `copy` (durable set, box, **git push**), words helpers | kept: shell, `dashboard`, `log`, `copy`, the words helpers. Dropped: `setReset`, `readDurableSet`, `pushToRepo`, `resetSchedule` |
| `platform/idea/cmd/governance/Archive{ControllerBase,DashboardController,LogController}.ts`, `ArchiveResetController.ts` | the views' controllers | first three kept and re-worded; `ArchiveResetController` dropped |
| `packages/content/platform/content/platform/cmd/governance/archive.yaml` | the view (with `reset`) | kept without `reset`; help rewritten |
| `content/reasons/archive-*.yaml` (11 rows) | wording rows | kept: `copy-box-write`, `drill-digest-mismatch`, `drill-too-many-collections`, `drill-unreadable`. Dropped: `bad-hour`, `not-archivist`, `owns-reset`, `reason-required`, `copy-repo-*`, `copy-not-configured` |
| `lib/governance/Citizen.ts` (+4), `scripts/check-command-views.ts` (+1) | `archive` innate beside `office`; the views gate's aether allowance | kept |
| `TestHarnessArchiveNightController.ts`, `TestHarnessLogic.stageArchiveNight`, `testharness.yaml` | `testharness archive-night` | kept |
| `packages/wire/src/harness/world.ts` (`runArchiveTool`, `ArchiveToolRun`), `runner/boot.ts` | the wire harness running the box tool and booting a world with archive env | kept; `breakArchiveRepo`/`mendArchiveRepo` replaced by the off-box stand-in helpers |
| `BankingApi.rewarm` / `BankingLogic.rewarm` (D27) | re-warms `AccountBalance` + `SupplyAggregate`; called from the wipe | carried alone in W0 |
| `docs/subsystems/archive.md`, `docs/deployment.md` § *The Record's copies* | the subsystem doc and runbooks | rewritten (W7) |
| dropped outright | `ResetPolicy` `durable` verb, `gen-schema` changes, `AVATAR_DURABLE_FIELDS`, `PersistableApi.projectRecords`, `PrimaryAvatar` shed arrival, `EmbodyController` issuance move, `StartScreen` sentence, `simple-git` use, the 12 schema docs' `reset:` edits | not brought over |

### Offices today (master)

- `packages/server/src/mud/lib/governance/Office.ts` — `OFFICE_APPARATUS`, **eleven** seats; `OfficeBranch =
  'executive' | 'legislative'`; `OfficeOrigin = 'constituted' | 'founder-established'`; `OfficeHolderResult` kinds
  `explicit · founder · unknown`; `OfficeRosterRow.isFounderDefault`; `OfficeAssignResult`. Keys:
  `prime-minister`, `speaker-producer-house`, `speaker-capital-house`, `speaker-consumer-house`,
  `central-bank-governor`, `minister-of-finance`, `minister-of-trade`, `registrar-of-corporations`, `high-constable`,
  `guild-master`, `show-owner`. No `archivist`.
- `platform/idea/OfficeRegistry.ts` — `holderOf` (row, else `kind: 'founder'`), `holdsOffice` (row match, else the
  founder's Compact character), `officesOf`, `roster`, `assign`, `vacate` (deletes the row), `isFounder`. The founder
  is found from `FOUNDER_GOOGLE_EMAIL` / `FOUNDER_TWITCH_HANDLE` through `GoogleProfile`/`TwitchProfile` → `User` →
  `User.compactCharacterId()` (`founderSeatHolder()`). Every public method is gated to `CompactApi`.
- `api/compact.ts` + `platform/idea/api/CompactLogic.ts` — `officeHolderOf`, `holdsOffice`, `officesOf`, `isFounder`,
  `inJuryPool` (= `isFounderImpl`), `officeRoster`, `publicFaceOfOffice` (`acting: held.kind === 'founder'`),
  `assignOffice` / `vacateOffice` (gated to their controllers by `FromModule`), `assignOfficeForTest` /
  `vacateOfficeForTest` (`@TestOnly`). `assignOfficeImpl` refuses a character that is not its account's Compact
  character. `compactLockOf` locks a designation on `held.kind === 'explicit'`.
- `lib/command/validators/requiresFoundingAuthority.ts` — `CompactApi.isFounder(giver)`; the subcommand validator on
  `office assign` and `office vacate` (`content/platform/cmd/governance/office.yaml`). Subcommand validators run
  **before** arguments bind (`CommandLogic.ts` ~2222), so today's refusal cannot name the office.
- `platform/idea/cmd/governance/Office{List,Assign,Vacate}Controller.ts` — the roster line `  <name>  [<branch>/<origin>]
  — <holder>` with *(by default — the founder)*; *"…, replacing the founder"*; *"Vacated X; it reverts to the founder."*
- Every reader of "does this person hold office X" is in the census below.
- `lib/employment/Authority.ts` — the `PrincipalRef` kinds; its header table has a *founder passes?* column.
  `EmploymentLogic.holdsAuthorityImpl` `office` arm → `CompactApi.holdsOffice`. `isProprietorOfImpl` adds the **PM
  override** (`holdsOffice(subject, 'prime-minister')`) on top of any organization's authority.
- `backend/FrontRoutes.ts` ~261 (`faceRow`: `acting`), `packages/client/src/components/StartScreen.tsx` ~446
  (`masthead.acting ? \`Acting ${masthead.seat}\``), `@saxonberg/types` `FrontHost`.
- Tests seat offices through the wire login option `offices:` (`backend/TestHooks.ts` ~245–293 →
  `assignOfficeForTest`). **Six seat `prime-minister` for a non-founder account**: wire `stream-arrival`,
  `nutrition-fitness`, `front-page-sources`; e2e `stream-arrival-walk`, `front-page-sources-walk`; plus
  `wizard-axis` (as `founder`). `TestHarnessLogic.purgeTestLitter` (~1127) vacates test-held seats by
  `!row.isFounderDefault`.

### The jury

`CompactLogic.inJuryPool` returns `isFounderImpl(subject)`. Callers: `CourtLogic.ts` lines 316, 428, 456, 531, 664,
748; `ModerationLogic.ts` 412; `VoteLogic.ts` 116. An account's creation time is `Document.createdAt`
(`lib/persistence/Document.ts` 114, set at construction, persisted) on `lib/identity/User.ts`; `users` has **no index
on it** and is `reset: wipe` (D25). A guest session's `User` is `anonymous` and has no row.

### Events and the ticker

- `lib/events.ts` — the `Events` table and `EventPayloads`; `api/event.ts` ~385–430 holds each event's emit policy
  (`#emittableByModule('<module>#<Class>')` for `CourtVerdict` and `RelayRetracted`).
- **Two things are called the ticker.** The **stream overlays'** ticker: `backend/BroadcastFeed.ts` ~258–283 listens
  for `PlayerFirstArrival` and `CourtVerdict` and sends a `stream-event` to overlay sockets only. The **press ticker**
  in the game client: `platform/idea/PressBoard.ts` (the window of `Release`s) and `platform/idea/PressFeedSource.ts`
  (a `SubscriptionSourceMixin(Idea)`; `pokeSubscriptions` pushes `{ op: 'replace' | 'remove' }` over `ReleaseRow`s to
  every open session subscription `SESSION_SUBSCRIPTIONS.pressFeed`). The client applies them in
  `packages/client/src/services/websocket.ts` ~1287 (`applyReleaseUpsert` / `applyReleaseRemove`). Nothing today puts
  a non-release line on the press ticker (D27).
- No lint gate reads `EventApi.emit` sites (`pnpm -C packages/server lint:family --list` has none); P17 is answered in
  prose (below).

### Title, readers, documents

- `lib/parcel/ParcelRecord.ts` — `ParcelOwner = group | player | organization`. A **seat** holds title through an
  **organization whose appointing authority is the office**: `/compact/executive` (authority `office: prime-minister`,
  two press positions), `/compact/trade`, `/compact/treasury`, `/compact/constabulary`. The platform pack's manifest
  (`packages/content/platform/pack.yaml`) claims `/platform`, `/blueprints`, `/compact`, `/studio`, `/home`, `/world`
  for its maintainers `{ organization: /compact/executive }`; a claim's `holder:` is `{ group }` or `{ organization }`
  (`PackLogic.ts` ~472, ~3430). No `/ops` extent exists.
- The **title** gate for an organization is `AccessRegistry.subjectHoldsOrganization` (~588): `org.employs(subject)`
  or `EmploymentApi.holdsAuthority(subject, org.getAppointingAuthority())`. **No PM override.**
- The **read** gate is `platform/idea/api/AccessLogic.ts`: `readersOfImpl` (the nearest readers setting at or above,
  else private under `/home/<key>`, else public), `mayReadImpl`, `holderReads` (an organization →
  `org.opensBooksTo(actor)` = `employs || hasProprietor`, and `hasProprietor` **includes the PM override**),
  `holderAt`, `maySetReaders`, `setReadersImpl`. A refused read is the row `document-read-denied`: *"You hold no title
  over {{ path }}, and it is not public."*
- Readers settings are documents of kind `readers` (`filed: readers`, not `shipped`) under `/platform/readers<path>`,
  written only by the access registry's transport. **A pack cannot ship one.**
- Document kinds are declarations (`content/kinds/<kind>.yaml`; `lib/document/DocumentKind.ts`). A kind ships by
  `{ dir }` (stored at `<pack root>/<dir>/<rel>`) or by `{ in-tree: <name> }`: any file under a directory of that name
  anywhere in a pack's `content/`, stored at its **content-relative path** (`PackLogic.readDocumentKind` ~1009–1040,
  `isInTreePath` ~173). `in-tree` is generic; only `cmd` uses it. `find packages/content -type d -name ops` is empty.
- `DocumentApi.pagesOf(path)` renders a kind's `paper.template` over the document's data plus `title`, `date`, `path`,
  `owner`, `owner_leaf`. `platform/idea/cmd/shell/CatController.ts` ~110–124 prints a document as `path:`, `kind:`,
  `data:` lines, with one kind branch (`instrument`).

### Settings

`lib/config/AppSettings.ts` — `AppSettingKeys` (~632–668 hold the wipe's `world.reset.*`), `AppSettingTiers` (total by
the compiler). `AppLogic.setSetting` (~100) owns the tier rule. `ConfigSetController` prints *"`<key>` set to
`<value>`."* for every key.

### The wipe, the box, the cluster

- `platform/idea/ResetWarden.ts` is on master and on the platform pack's `boot:` list; it arms `RecordApi.wipe` on
  `world.reset.*`. Reset rules that matter here: `users` wipe, `office_holders` wipe, `parcels` wipe (titles are
  re-seeded from pack manifests), `groups` wipe, `documents` **keep**, `app_settings` **keep**, `content` **keep**.
- `lint:boot-entries` reads **69/69** today, and stays there (D12).
- `platform/idea/WorldClockRegistry.ts` — `registerSystemSchedules()` (~666) is where a subsystem's recurring job is
  armed with no boot entry of its own: weather's two (`WeatherApi.onBoundary`, `onStormTick`) and street lighting's
  (`AddressApi.settleStreetLighting`, with a short-delay `this.after(60 s, …)` at ~747 because the function runs
  during the clock's restore, **before the packs install**). `every` / `after` there are **game-time**.
- `deploy/materialize-env.sh` renders the box's `.env` from SSM **in CI**; the box holds no AWS credentials and the
  server never calls AWS (`docs/deployment.md` § *Where SSM is read*). An SSM change is live only after a deploy.
- The dev Atlas cluster caps at **500 collections cluster-wide** (`docs/deployment.md` ~137–192). `packages/server/src/schema/` holds 55
  collection docs; a full-copy drill creates one scratch collection per copied collection.
- `lint:pm` (`scripts/check-pm-access.ts`) allows `PersistenceManager.get()` only under `backend/`, in
  `api/persist.ts` and in tests. `PersistenceManager.getDatabase()` returns the driver's `Db`.

---

## ⭐⭐ New substrate

| # | item | ledger row | P10 · P11 · P12 · P13 (· P17) |
|---|---|---|---|
| 1 | `Office.appointedBy` (a field on the value object) and the origin word `statute`; `founder-established` → `established` | *office holders, the roster…* — **generalize** | P10 the apparatus is authored code already, no new metadata · P11 n/a · P12 no existing "who appoints" read · P13 `Office`'s header: a named seat with its branch and origin |
| 2 | the `archivist` entry in `OFFICE_APPARATUS` | *the Archivist seat* — **reuse, re-cast** | a row of an existing table |
| 3 | `CompactApi.seatWords(officeKey)` | *`archive` … the dashboard words computed by the model* — **generalize** (three callers: the dashboard, a document's `holder`, `group`'s owner line) | P11 none · P12 `officeHolderOf` returns ids, nothing returns the words · P13 the Compact's office face |
| 4 | `Events.OfficeChanged` | *a world-wide announcement* — **reuse, one new event** | P17 below |
| 5 | `AppSettingKeys.courtJuryTenure`, `archiveCopyHour` | *the jury pool* — **replaced**; the hour: *the nightly copy warden* | settings rows of an existing table |
| 6 | document kind `pen` (`in-tree: ops`) | *a document kind for a pen* — **new kind** | P10 it **is** a document (nothing acts on one, MQL should not find one) · P13 n/a |
| 7 | organization row `/compact/archive` (content) | *title, extents, readers* — **reuse** | P19: the shape copies `/compact/trade` (a seat holds title through an organization answering to its office); the reason holds here (D17) |
| 8 | `ArchiveApi` + `ArchiveLogic` | *`archive` / `archive log`* — **reuse** | P12 not `RecordApi` (the per-player frame store and the wipe) · P13 one institution: its dashboard, log and nightly copy |
| 9 | `ArchiveEvent` + collection `archive_events` | *the archive's log* — **reuse** | a collection record, `ModerationEvent`'s shape |
| 10 | ~~`ArchiveWarden`~~ — **not built** (D12, the owner's ruling) | *the nightly copy warden* — **not reused**: its job is `ArchiveApi.armNightly` + `copyIfMissed`, armed from `WorldClockRegistry.registerSystemSchedules` | — |
| 11 | `backend/RecordCopy` | *the encrypted copy* — **reuse** | outside the mudlib |
| 12 | `backend/ArchiveStore` | *off-box storage* — **genuinely new** (searched: no S3 client, bucket or AWS credential anywhere in `packages/server`; !778 pushed to git) | outside the mudlib; one class holds the whole-database read and both landings so the server and the tool share them |
| 13 | `backend/KeyShares` | **genuinely new** (searched `packages/server` for `share`, `shamir`, `split`: nothing) | a value class: one key, two halves |
| 14 | `Archive{Dashboard,Log}Controller` + base, `TestHarnessArchiveNightController` | *`archive` / `archive log`*, *the harness night* — **reuse** | IO only |
| 15 | wording and refusal rows (D24) | *reason rows* — reuse of the mechanism | documents |
| 16 | `BankingApi.rewarm` | *the banking re-warm after the wipe* — **carried** | W0 alone |
| 17 | the `/ops` read rule in `AccessLogic` (no new class, no new static) | *title, extents, readers* — **generalize** | D18; P23 below |
| 18 | `holder` in the paper template's context (`DocumentLogic.pagesOf`) | genuinely new, one variable beside `owner` | P12 `owner` is the stored owner string, not the title holder's seat in words |
| 19 | wire login option `accountAgeDays` (`backend/TestHooks.ts`) | staging tool (test-only) | beside `offices:` |

**P17 — `Events.OfficeChanged`.** Who listens: the press ticker's source (`PressFeedSource`), and later anything else.
Who could hold the thing it is about: nobody narrower exists — the ruling is that an office changing hands goes to
everyone (*"this is something I actually don't mind using our global Event Api for … this is something that should go
out far and wide"*, slate § 2). No existing channel is scoped to "every session": `StreamShowChanged` is per streamer,
`CourtVerdict` is the court's own and reaches overlays only. It is emitted by `CompactLogic` alone (policy by module
id), from the appointment act, never from the registry write (D5).

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | on | why it is not P1 / P12 / P13 |
|---|---|---|
| `seatWords(officeKey: string): Promise<string>` | `CompactApi` | new words, three callers; the Compact already owns every office read |
| `inJuryPool(subject)` — **body replaced**, signature kept | `CompactApi` | no caller changes |
| `assignOffice(playerId, officeKey)` / `vacateOffice(officeKey)` — now return a refusal for the appointer, an elected seat and the two-hands rule | `CompactApi` | the same two narrow entries; the decision moves from a validator into the model (P5) |
| `dashboard(): Promise<ArchiveDashboard>`, `log(limit?): Promise<ArchiveAct[]>`, `copy(opts?: { late?: boolean; at?: number }): Promise<ArchiveAct \| null>` (gated to `ArchiveLogic`'s own schedule and `TestHarnessLogic`), `armNightly(): void` and `copyIfMissed(): Promise<void>` (both gated to `/platform/idea/WorldClockRegistry`), `copiesConfigured(): boolean`, `copyHour(): number` | `ArchiveApi` (new) | the institution's own Api; nothing existing owns it |
| `rewarm(): Promise<void>` (gated to `RecordApi`) | `BankingApi` | the wipe's fix |
| `stageArchiveNight(daysAhead?: number)` | `TestHarnessApi` | test-only |

**Retired:** `CompactApi.isFounder`, `OfficeRegistry.isFounder` (public), `ArchiveApi.setReset` / `resetSchedule`
(never land).

### Mixin methods

None. `CitizenMixin` (`lib/governance/Citizen.ts`) gains one line in its existing `commandContributions`
(`platform/cmd/governance/archive.yaml`). Its hosts are every character; every one of them may read the archive,
which is the requirement.

### Protocols / interfaces

None.

### Value classes

| class | concept | built where |
|---|---|---|
| `Office` (changed) | gains `getAppointedBy(): string \| null` and `isElected()` | `OFFICE_APPARATUS` |
| `RecordCopy` (backend) | one sealed copy | the server's copy, the box tool |
| `KeyShares` (backend) | one age identity as two halves; `split`, `combine`, `read`, `write` | the box tool only |

### Documents, kinds and catalogues

| thing | why a document |
|---|---|
| kind `pen` — `shipped: { in-tree: ops }`, `paper: { template }`, fields `what`, `unlocks`, `kept`, `checks` (all strings, `checks` optional) | authored metadata nothing writes at runtime and nothing acts on (P10); **no catalogue, no service** |
| `/ops/archive/bucket`, `/ops/archive/share-pm`, `/ops/archive/share-archivist` | the three pens, files under `packages/content/platform/content/ops/archive/` |
| `/compact/archive` | a template row (`class: /platform/idea/Organization`), like its four siblings |
| rows under `content/reasons/` (D24) | wording rows, as `court-verdict-ticker` is |

### Fields, per host

| field | host | empty on |
|---|---|---|
| `appointedBy: string \| null` | `Office` (code constant) | null on the four elected seats (PM and three Speakers); set on the eight executive seats |
| `ArchiveEvent.at · kind · outcome · facts · reason?` | `archive_events` rows | `reason` only on `restore` and a re-key with one |
| `court.juryTenure`, `archive.copyHour` | `app_settings` | unset until set |

**P6, the four things, for the one new collection:** `archive_events`; **`reset: keep`** (*the archive's own log; a
wipe that erased it would erase the evidence the archive exists to give*); it names an Archivist by player id, and
`users` / `holder_snapshots` are wiped, so every event that names a person **also stores the name as it was** (D13) —
the id is used only to compare against the present seat; `reason` is absent, not empty, where there is none.

### Retired

`requiresFoundingAuthority.ts` and its test · `CompactApi.isFounder` · `OfficeRegistry.isFounder` ·
`OfficeRosterRow.isFounderDefault` · `OfficeHolderResult` kinds `explicit` and `founder` (→ `seated` · `vacant`) ·
`OfficeOrigin` `founder-established` · `CompactPublicFace.acting`, `FrontHost.acting`, `FrontRoutes.faceRow`'s
`acting` line, `StartScreen`'s `Acting` branch · every *"by default — the founder"* / *"reverts to the founder"* string
· the *founder passes?* column of `Authority.ts`.

### The command layer

| command (the sheet's) | view | controller | notes |
|---|---|---|---|
| `archive` | `content/platform/cmd/governance/archive.yaml` (category `governance`) | `ArchiveDashboardController` | no args; innate through `CitizenMixin`; lays out `ArchiveApi.dashboard()` |
| `archive log` | same view, subcommand `log` | `ArchiveLogController` | lays out `ArchiveApi.log()` |
| `office` | `office.yaml` (exists) | `OfficeListController` | the roster line re-worded; `office list` stays as shipped |
| `office assign <name> <office>` | subcommand `assign` | `OfficeAssignController` | the `requiresFoundingAuthority` validator is **removed**; the controller calls `CompactApi.assignOffice` and passes a refusal on with `this.refuse` |
| `office vacate <office>` | subcommand `vacate` | `OfficeVacateController` | the same |
| `config court.juryTenure <days>` | `config-set.yaml` (exists) | `ConfigSetController` | prints the key's own confirmation row when one exists (D15) |
| `testharness archive-night` (test worlds only) | `testharness.yaml` | `TestHarnessArchiveNightController` | staging tool |

No view gains an option. The box tool is not a verb: `pnpm -C packages/server archive <act>`.

### Names

`archive` (verb, Api, collection) — no collision: `RecordApi` is the frame store, and "the Record" is no longer this
institution's player-facing name (the requirements call it **the archive**). `pen` — no kind, class or verb of that
name (`grep -rn "kind: pen\|/pen\b" packages/content` is empty; a writing pen in content would be a thing row, not a
kind). `seatWords` — no existing `seat*` static on `CompactApi`; `GovernmentApi.holdsSeat` is the fiction's seats, a
different Api. `share` — the client has a *shelf* and ships have *shares* (`title transfer … shares`); here a share
exists only in the box tool, the log's words and two document names.

---

## ⭐⭐ A shared mechanism changed — census its consumers

Three mechanisms change. Every consumer gets a drive step or a named unit test.

### 1. Who holds an office (`holdsOffice`, `officeHolderOf`, `officeRoster`, `officesOf`)

`holdsOffice` keeps its name and its meaning — *may this person exercise this office* — with the founder default
replaced by the vacancy rule (D3). So its readers change behavior only for elected seats.

| consumer | file | proof |
|---|---|---|
| `office` roster | `OfficeListController` | **drive 1, 6, 9, 14** |
| `office assign` / `vacate` | their controllers, `CompactLogic` | **drive 5, 6, 9** |
| the PM's `config` (and `requiresPackInstaller`) | `validators/requiresPrimeMinister.ts`, `AppLogic.setSetting` | **drive 12** (`config court.juryTenure 0`) |
| the Governor's `reserve` | `validators/requiresGovernor.ts`, `AppLogic` Tier C `[PM, GOVERNOR]` | unit `office.vacancy.test.ts`: *a vacant Governor's `reserve set` passes for the PM and for nobody else* |
| the Minister's `treasury` | `validators/requiresFinanceMinister.ts`, `AppLogic` Tier C | same test, second case |
| code trust (wizard, archwizard) | `AccessRegistry.holdsPrimeMinister` | existing `AccessRegistry.test.ts` (PM floor), re-run |
| organization-held title | `AccessRegistry.subjectHoldsOrganization` → `EmploymentApi.holdsAuthority` | **drive 7** (the Archivist's share) |
| appointing authority, `office` kind | `EmploymentLogic.holdsAuthorityImpl`, `isProprietorOfImpl`, `lib/employment/Authority.ts` | `Authority.test.ts` + `hiring-apply/decide.test.ts` updated: *a vacant executive office's authority passes for the PM; a vacant Speaker's for nobody* |
| group owned by an office | `GroupRegistry.ts` ~141; `GroupControllerBase.describeOwner` | `group.office-owner.test.ts`, `GroupRegistry.owner.test.ts` updated (the owner line, D29(j)) |
| the world read | `CompactApi.readWorldAs` | `sandbox.jurisdiction.test.ts` / world-read tests re-run |
| diagnostics for the PM | `DiagnosticLogic.ts` ~478 | existing test re-run |
| the front page masthead | `CompactLogic.publicFaceOfOfficeImpl`, `FrontRoutes`, `StartScreen` | **drive 1**; `FrontRoutes.test.ts`, `FrontBlocks.test.tsx`, `StartScreen` tests updated |
| the Compact-character lock | `CompactLogic.compactLockOf` | `CompactLogic.test.ts`: *seated in an appointed office locks; holding the PM's seat by rule does not* |
| the moderation seats | `ModerationLogic` (the High Constable's grant; ~874 in `api/moderation.ts`) | `moderation.test.ts` re-run; one case added: *a vacant High Constable's acts pass for the PM* |
| the fiction's government seats | `GovernmentApi.holdsSeat` and `terminus-city.yaml`'s comments | read at W1; a seat whose authority is an `office` goes through `holdsAuthority` and is covered above |
| the harness | `TestHooks` `offices:`, `TestHarnessLogic.purgeTestLitter` ~1127, `resetKeptCompactCharacters` ~1200 (its comment) | `TestHarnessLogic.purge.test.ts`, `TestHooks.hand.test.ts` updated; the six PM-seating tests re-run in W1's acceptance |
| the registry itself | `OfficeRegistry.test.ts`, `office.test.ts`, `OfficeController.test.ts`, `compact-organizations.test.ts`, `stuff-singleton-establishes.test.ts` | rewritten to the new result kinds |
| capability packs | `grep -rn "holdsOffice\|officeHolderOf\|isFounder" packages/content/*/src` — **none** | — |

**Help texts and comments that say "the founder"** (reworded in W1, B4 grep before the commit): `office.yaml`,
`reserve.yaml`, `treasury.yaml`, `house.yaml` (line 102), `content/compact/press.yaml`, `platform/pack.yaml` (lines 10,
65), `terminus/…/Government/terminus-city.yaml`, `…/Organization/the-moderators-guild.yaml`,
`…/Business/bobalu-smallberries-productions.yaml`, `…/mayfield-row/idea/agency.yaml`, the five
`corpo-*/pack.yaml` + `corpo/*.yaml`, `eternal-university/pack.yaml` + `college.yaml`, `tpa/…/teleport-authority.yaml`,
`test-fixtures/…/tannery.yaml` + `market.yaml`, `wiki-starter/…/the-court.md`; the schema docs `office_holders.yaml`
and `groups.yaml`; `Collections.ts`'s summary line (regenerated). ⚠ *founder* also means a **metal founder** and a
**party's or company's founder** across the tree (`rejection/…`, `trade-smelting`, `Party.founderId`, `Ship`'s
`mintCompany`) — those are not touched. The harness account named `founder` keeps its name: it is the account the
credential recognizes.

### 2. The jury pool (`inJuryPool`)

| consumer | proof |
|---|---|
| `CourtLogic` (decide 316, hold 428, republish 456, 531, the jury list 664, the reader 748) | **drive 12**; `court.test.ts` updated (jurors are staged by account age, not by the founder stub) |
| `ModerationLogic` 412 (the verdict's writer) | `moderation.test.ts` re-run |
| `VoteLogic` 116 (who holds the court's poll) | `vote.test.ts` re-run |
| wire `court.dirty.wire.test.ts`, `moderation-go-live.dirty.wire.test.ts`, e2e `court-walk.spec.ts` | re-run in W3's acceptance; each logs its juror in with `accountAgeDays` |
| prose: `wiki-starter/…/the-court.md`, `docs/subsystems/court.md` | reworded |

### 3. The read rule for documents (`mayRead`, `readersOf`, `setReaders`) and `pagesOf`

The rule gains one branch for paths at or under `/ops` (D18). Everything else must read exactly as before.

| consumer | proof |
|---|---|
| homes (private by default, the member's alone) | `privacy-holes` unit tests re-run unchanged; wire `privacy-holes.dirty.wire.test.ts` re-run in W4's acceptance |
| public documents everywhere else | same |
| `cat`, `ls`, the CMS document backend, `DocumentApi.read` | **drive 7** |
| `title readers` | unit `access.ops.test.ts` (the P23 cases, D18) |
| every `paper` kind's page (`release`, `conduct-code`, `edition`, …) | `pagesOf` gains a variable no existing template names; one unit test renders a release before and after |

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** A seat holding title: the four seat organizations under `/compact`. A public log
  of an institution's acts: `moderation_events` and its public read. An innate transparency verb: `office`. A wording
  row for a ticker line: `court-verdict-ticker`. A subsystem's job armed from the world clock's system schedules: weather and street lighting. A box-side script:
  `scripts/record-sizes.ts`. A test-only seat write: `assignOfficeForTest`. Each is reused in its own shape.
- **C2 — unifying, or adding a head.** *Replaces the founder default:* every founder read is deleted in W1 (the
  retired list); the survivor is one private function (`founderSeatHolder`, the PM's seat). *Replaces the founder
  jury:* deleted in W3. *The copy's schedule beside `ResetWarden`:* two jobs armed in two places, by ruling 1 — neither reads the other.
  *`RecordApi.wipe` and `ArchiveApi.copy`:* never call each other.
- **C3 — generic names.** `ArchiveEvent` is the fourteenth `*_events` collection and has their shape. `ArchiveStore`
  could be read as a store of the game's; it is the off-box and on-box file landing, in `backend/`.
- **C4 — look-alikes.** `RecordCopy` (backend) vs `RecordApi` (mud): different things under one word, kept because
  the format's name is salvaged; the subsystem doc says so in its first paragraph. `PressFeedSource` will carry a row
  that is not a release (D27, accepted) — a known look-alike; C6 logs it.
- **C5 — deliberate divergence.** No `office` kind of `ParcelOwner`: about forty files switch on the owner kind (the
  type is shared with chattel), and the tree already says "a seat holds title" with an organization (D17). The copy
  runs on the **wall clock**, like the wipe, not the game clock: it protects real data on a real night.
- **C6 — fault lines** (to api-normalization-slate Part 8 at the sweep): `CatController` branches on a document's
  kind (`instrument`, now `pen`) — the general rule is "a kind with paper prints its page", a product call for the
  other kinds; the press ticker's subscription is typed as releases only; `isProprietorOf`'s PM override is silent
  doctrine that `/ops` has to step around.

---

## Plan-level decisions

**Salvage**

- **D1 — Salvage by file, not by commit.** `git show origin/build/durable-record:<path> > <path>` for each kept file
  in the grounding table, then edit. Every kept commit on that branch also carries dropped work, and a cherry-pick
  would have to be half-reverted by hand. Each wave's commit message names the source branch.

**Offices**

- **D2 — One rule, "the founder holds the PM's seat", in one function.** `OfficeRegistry.holderOf('prime-minister')` is the seated row if one
  exists, else the founder account's Compact character (`founderSeatHolder()`, kept private). No other office reads
  the founder. Production cannot write the PM's row (`office assign` refuses an elected seat); the `@TestOnly` twin
  can, and a later certification will.
- **D3 — `appointedBy` is the whole vacancy rule.** `Office` gains `appointedBy: string | null` — the key of the
  office that seats it. It is `'prime-minister'` on the eight executive seats (the seven shipped ones and the
  Archivist) and `null` on the PM and the three Speakers. *Elected* means `appointedBy === null`. A vacant seat's
  duties rest with the holder of `appointedBy`; with `null` there is nobody. No second "vacancy kind" field: it would
  always equal this one (P2's mirror).
  - `holderOf(key)` → `{ kind: 'seated', officeKey, holderPlayerId } | { kind: 'vacant', officeKey, dutiesWith: string
    | null } | { kind: 'unknown', officeKey }`.
  - `holdsOffice(playerId, key)` → seated: the holder; vacant: `holdsOffice(playerId, appointedBy)` (bounded by the
    apparatus's length); elected and vacant: false.
  - `officesOf(playerId)` → the seats held; **not** the vacant seats whose duties fall to the PM (the roster prints
    those as *vacant · duties with the Prime Minister*).
  - `roster()` rows: `holderPlayerId: string | null`, `dutiesWith: string | null`; `isFounderDefault` is deleted.
- **D4 — Origins.** `OfficeOrigin = 'constituted' | 'established' | 'statute'`. The seven `founder-established`
  entries become `established`; the Archivist is `{ key: 'archivist', displayName: 'Archivist', branch: 'executive',
  origin: 'statute', appointedBy: 'prime-minister' }`.
- **D5 — The model decides who may seat.** `CompactLogic.assignOffice` / `vacateOffice` (the verb's narrow entries)
  read the acting principal (`ExecutionContextApi.getActingAuthor()`) and refuse, in this order: unknown office
  (`no-such-name`, shipped) → an elected seat (`office-elected`) → the actor does not hold `appointedBy`
  (`office-not-appointer`) → on assign, the target is not its account's Compact character (shipped) → the two-hands
  rule (`office-two-hands`: the target holds the PM's seat and the office is `archivist`). Then the registry write,
  then **the announcement** (D6). The `@TestOnly` twins keep only the Compact-character check and announce nothing:
  the announcement belongs to the appointment act, and a wire run seats dozens of offices.
- **D6 — One event.** `Events.OfficeChanged = 'office.changed'`, payload `{ officeKey: string; holderPlayerId: string
  | null; line: string; at: number }`. `line` is worded in `CompactLogic` from the rows `office-ticker-appointed`
  (*"The {{ appointer }} appointed {{ name }} as {{ office }}."*) and `office-ticker-vacant` (*"The {{ office }}'s seat
  is vacant."*), tags stripped, as `CourtLogic` does. Emit policy: `#emittableByModule('/platform/idea/api/CompactLogic#CompactLogic')`.
- ~~**D7 — The press ticker listens** (D27).~~ **Superseded by D37.** `PressFeedSource.onCreate` registers `EventApi.on(Events.OfficeChanged,
  …)` and pushes one `replace` change to its open subscriptions: a `ReleaseRow` with `releaseId: 'office:<at>:<key>'`,
  `publisher: '/compact/press'`, `realm: 'ooc'`, the kind the Compact's notices use (read `ReleaseKind`), `headline:
  line`, empty `body`, `pinned: false`, `publishedAt` / `publishedOn` from the world clock. It is **not** put in
  `PressBoard`, so a new session's snapshot does not carry it. `BroadcastFeed` is not touched.
- **D8 — `seatWords(officeKey)`** returns, for a seated office, *"the Archivist (Wren)"*; vacant and appointed, *"the
  Archivist (vacant — duties with the Prime Minister)"*; vacant and elected, *"the Speaker of the Capital House
  (vacant)"*; unknown, the key. The name is `characterName()` (CompactLogic's own).

**The jury**

- **D14 — Tenure.** `inJuryPool(subject)`: the subject's account (`accountOf`, shipped) must exist and not be
  anonymous. With `court.juryTenure` unset, the account is in the pool when its `createdAt` is no later than the
  oldest account's (`User.find({}, { sort: { createdAt: 1 }, limit: 1 })`; `users.yaml` gains the index `{ createdAt:
  1 }` with its *why*). Set to `N`, when `now − createdAt ≥ N` days (real time: an account's age is not game time).
  A value that does not parse as a whole number ≥ 0 never reaches the store (D15).
- **D15 — The setting's own sentence.** `ConfigSetController` asks `CommandApi.wordReason('config-set-' + key, {
  value })` and prints that line when the row exists, else the shipped generic line. Row `config-set-court.juryTenure`:
  *"court.juryTenure is now {{ value }} days: a member whose account is at least {{ value }} days old may sit on a
  jury."* `AppLogic.setSetting` validates the two new keys' shape (a whole number ≥ 0; the hour 0–23) and returns a
  typed `{ ok: false, reason: 'bad-value' }`, worded by `config-bad-value` (*"{{ key }} takes a whole number."*, D31).

**The copy**

- **D9 — Everything, read raw.** `ArchiveStore.readAll(db: Db): Promise<CopiedCollections>` lists the database's
  collections with the driver (`db.listCollections`, skipping `system.*`) and reads every row of each. No list, no
  schema lookup: a collection added next month is copied with no change (lens 5). Raw reads keep `_id`'s stored type,
  which is what !778's D28 was repairing.
- **D10 — Two landings behind one class.** `ArchiveStore.land(bytes, at, opts)` writes
  `<ARCHIVE_DIR>/copies/archive-<YYYY-MM-DD>.age`, keeps the newest 14 on the box, then puts the same file off the
  box at `ARCHIVE_OFFBOX_URL`:
  - `s3://<bucket>[/<prefix>]` → `PutObject` with `@aws-sdk/client-s3` (new dependency of `packages/server`), using
    `ARCHIVE_AWS_ACCESS_KEY_ID` / `ARCHIVE_AWS_SECRET_ACCESS_KEY` / `ARCHIVE_AWS_REGION`. The bucket's **default
    retention** (Object Lock, compliance mode, 30 days) and its lifecycle rule do the keeping and the expiry; the
    code sets neither. The IAM user may `s3:PutObject` on that bucket and nothing else.
  - `file://<dir>` → the **stand-in** for dev, tests and the drive: a directory that refuses to overwrite an existing
    name (`wx`), and whose `expire(now)` removes only files older than `ARCHIVE_OFFBOX_DAYS` (default 30) — the soak
    drive's arithmetic. It exists so the drive runs with no AWS account.
  A landing returns `{ box: boolean; offBox: boolean; failure?: 'box-write' | 'off-box-refused' |
  'off-box-unreachable' }`. A failed landing is a `copy` event with `outcome: 'failed'`, never a throw.
- **D11 — Configured means four things.** `copiesConfigured()` is true when `ARCHIVE_RECIPIENT`, `ARCHIVE_DIR` and
  `ARCHIVE_OFFBOX_URL` are set **and** the log holds a re-key whose key fingerprint equals `ARCHIVE_RECIPIENT`'s.
  Otherwise the dashboard says *"Copies are not configured on this server."* and no copy is attempted — except when a
  key is configured but is **not the log's newest** (a deploy that reverted the box's env after a re-key): that night
  is a `copy` event with `outcome: 'failed'`, `failure: 'key-mismatch'`, and nothing is written, because a copy sealed
  to a key whose shares were lost can never be opened.
- **D12 — The nightly schedule is armed from the world clock's system schedules; there is no warden** (the owner,
  2026-12-06: no `lint:boot-entries` rise; the ceiling stays 69). `WorldClockRegistry.registerSystemSchedules` gains
  two lines, beside weather's and street lighting's:
  - `ArchiveApi.armNightly()` — one `ScheduleApi.schedule` (**wall clock**, not the registry's game-time `every`) to
    the next `archive.copyHour` on the server's local time. Its callback runs the copy and arms the next night from
    the setting again, so a changed hour takes effect the following night. The handle is a `static #nightly` on
    `ArchiveApi` (an Api's static may be `#`-private); a second `armNightly` cancels the first, so a registry reload
    never leaves two.
  - `this.after(Quantity.of(60, 's'), () => void ArchiveApi.copyIfMissed())` — the late copy, on the same short delay
    street lighting uses, because this function runs before the packs install. `copyIfMissed` copies with `late:
    true` when the newest `copy` event is older than the last copy hour, and never on a database with no copy yet (a
    fresh database has missed nothing).
  With copies not configured (D11) both do nothing but log one line. Neither reads a `world.reset.*` dial and
  `ResetWarden` is not touched. `testharness archive-night [days-ahead]` calls `ArchiveApi.copy({ at })` directly.
  No class, no template row, no `boot:` entry: `check-boot-entries.ts` is not edited.
- **D13 — The log.** `ArchiveEventKind = 'copy' | 'drill' | 'restore' | 're-key' | 're-split'`. Facts:
  - `copy`: `{ collections: number; bytes: number; fingerprint: string; key: string; box: boolean; offBox: boolean;
    failure?; late?: true }` (`key` = the first 16 hex of SHA-256 of the recipient).
  - `drill`: `{ fingerprint; copyAt: number; passed: boolean; failure?; archivist: string | null; archivistName:
    string | null }`.
  - `restore`: `{ fingerprint; copyAt; added: number; perCollection: Record<string, number>; skipped: number;
    archivist; archivistName }` + `reason` (the cause).
  - `re-key`: `{ key: string; recipient: string; archivist; archivistName }` + optional `reason`. `recipient` is the
    whole **public** key: it is not a share and opens nothing.
  - `re-split`: `{ key; archivist; archivistName }`.
  `archivist` is the Archivist seat's holder (player id) **when the act ran**, null when the seat was vacant and the
  PM held both shares. `by` and `byDefault` are gone. No row ever holds a share, a private key or a copy's contents.
- **D16 — The gap is a comparison, not a timestamp.** The newest `re-key` or `re-split` event says who really took
  the Archivist's share (`archivist`). The seat says who holds it by title. The key line:

  | the log's `archivist` | the seat now | the line |
  |---|---|---|
  | (no key event) | any | D11's not-configured line |
  | null | vacant | *split in two · the Prime Minister holds both shares while the Archivist's seat is vacant* |
  | null | W | the transcript's gap line (*…is Wren's by title, but the key has not been re-split since Wren was appointed…*) |
  | W | W | *split in two · the Prime Minister and the Archivist (Wren) each hold one* |
  | W | vacant, or X | D24's two lines (dismissed; replaced) |

  Comparing holders is truthful where a timestamp is not: a seat emptied and given back to the same person shows no
  gap, because that person still holds the real share. The PM's own share is not compared (the PM's seat changing
  hands is the elections build's). The seat is read through the **title** of `/ops/archive/share-archivist`
  (`ParcelApi.ownerOf` → its organization's appointing-authority office → `officeHolderOf`), so the line follows
  title, as the requirement words it.

**`/ops`**

- **D17 — Seats hold title through organizations.** `/ops` is claimed in the platform pack's manifest for its
  maintainers (`/compact/executive`: the PM's office). `/ops/archive/share-archivist` is claimed for `{ organization:
  /compact/archive }`, a new row with `appointingAuthority: { kind: office, office: archivist }`, **no positions**, and
  `name: "the Archive"` (D32). `share-pm` and `bucket` inherit `/ops`. Appointing an Archivist moves the share's title
  with no write: the title gate asks the office. *P19:* `/compact/trade` has this shape because a seat, not a
  committee, must hold the commons; the same reason holds — a seat, not a person, holds the share.
- **D18 — Under `/ops`, a document is read by its seat.** In `AccessLogic`:
  - **Default:** a path at or under `/ops` with no governing setting is **private**; its holder is its title's
    (`ParcelApi.ownerOf(path)`), never an ancestor organization's path.
  - **Who reads a private `/ops` path:** when the holder is an organization, whoever holds its **appointing
    authority** (`EmploymentApi.holdsAuthority(actor, org.getAppointingAuthority())`) — the seat. Not its staff and
    not `hasProprietor`, which carries the PM override. Other holder kinds read by their shipped rule. Then the
    `allow` list. (The mirror of the home rule, which never asks title because title would admit the executive's
    staff.)
  - **Which setting governs:** a readers setting governs an `/ops` path only when it is filed **at or under the
    extent of the title that covers the path**. A setting at `/ops` or `/ops/archive` never governs
    `/ops/archive/share-archivist`.
  - **Who sets:** the same seat test as reading.
  - `ls` is unchanged (it lists names; drive 7 checks it).
- **D19 — The pen's page.** Kind `pen`'s `paper.template`:
  `{{ what }} Held by: {{ holder }}.` / `Unlocks: {{ unlocks }}` / `Kept: {{ kept }}` (+ `Checked by: {{ checks }}`
  when present). `DocumentLogic.pagesOf` adds `holder` to every paper context: the path's title holder in words —
  `CompactApi.seatWords(office)` when the holder is an organization whose authority is an office, else the name
  `AccessLogic`'s `holderTold` already gives. `CatController`'s document branch prints `path:  <path>` and the page
  for kind `pen` (beside its `instrument` branch; C6).

**The box tool**

- **D20 — XOR, two of two.** The key is one age X25519 identity (`AGE-SECRET-KEY-1…`). `KeyShares.split(identity)`
  draws a random pad of the identity's byte length; one half is the pad, the other is `identity XOR pad`. Either half
  alone is uniformly random; both recover the identity exactly. Shamir buys nothing at two of two, and nested age
  encryption to two recipients would leave old copies behind a former Archivist's own key, which a re-split is meant
  to avoid. A share file (mode 0600) is text:

  ```
  # saxonberg archive share — keep it secret; alone it opens nothing
  # seat: archivist
  # key: 3f9a61c2d04e7b18
  # split: 7c21e0aa
  SAXONBERG-ARCHIVE-SHARE-1 <hex>
  ```

  `key` is the public key's fingerprint; `split` is random and the same in both halves. `combine` refuses halves
  whose `key` or `split` differ, then derives the public key from the result and refuses unless it matches. The
  identity exists only in the tool's memory; it is never written, logged or passed to a child process. The runbook
  gives the ten-line recombination by hand, so a recovery needs only the stock `age` CLI.
- **D21 — The public key's home.** `keygen` and `rekey` write `ARCHIVE_RECIPIENT=<age1…>` into the box's env file
  (`--env <file>`, default `./.env`) and print the one `aws ssm put-parameter` line to run from the trusted machine,
  because the box holds no SSM credentials and the next deploy renders `.env` from SSM. The server reads the env at
  start, so the runbook restarts it after a re-key; `rekey` itself makes the immediate fresh copy (below), so safety
  never waits on the restart, and D11's `key-mismatch` is what a forgotten step looks like.
- **D22 — The five acts** (`packages/server/scripts/archive.ts`; `MONGODB_URI`, `MONGODB_DATABASE`, `ARCHIVE_DIR`,
  `ARCHIVE_OFFBOX_URL` from the env):
  - `keygen` — refuses when the log holds a re-key; makes the identity, splits it, writes `./pm.share` and
    `./archivist.share`, writes the env line, logs `re-key`.
  - `drill --shares <a> <b> [--from <copy>]` — combine → open the newest box copy → restore into the scratch
    database → read back → compare with the sealed digest → drop the scratch → log `drill`. One share: *"Opening a
    copy takes both shares."*
  - `restore "<cause>" --shares <a> <b> [--from <copy>]` — refuses while anything answers on `PORT` (*"The world
    must be stopped first."*); `restoreInto` (insert-only; `_id` or any unique key); logs `restore` **last**, after
    `office_holders` is back.
  - `resplit --shares <a> <b>` — combine, split afresh, write both new files (written beside the old as `.new`, then
    renamed, so a failure leaves the old pair whole), log `re-split`.
  - `rekey "<reason>"` — no shares; a new identity and split, the env line, `re-key` logged, then **one copy made by
    the tool itself** (`ArchiveStore.readAll` + `RecordCopy.seal` + `ArchiveStore.land`, logged as a `copy`).
  The Archivist's name for *"hand it to Wren"* and for the events is read raw from `office_holders` and the holder's
  stored name (mirror `PlayerApi.storedNameOf`'s read; fall back to the id).
- **D23 — The scratch database** is `<MONGODB_DATABASE>_drill`: derived, so two worktrees' drills never meet and no
  test touches a shared name. Dropped before and, in `finally`, after. The drill refuses when the cluster's
  collections plus the copy's would pass 490 of the 500 (`archive-drill-too-many-collections`). `docs/deployment.md`'s
  database table names it as the one exception.

**Rulings** (the owner, 2026-12-06, on revision 1's gaps: G1 and G2 *"yeah accept it, the wipe is temporary anyway"*;
the rest *"yes to all"*)

- **D25 — Tenure is read as stored; the wipe is unchanged** (was G1). `users` is `reset: wipe`, so while the nightly
  wipe runs "the oldest account" is whoever signed in first that day. Requirements `cd8b95fd82`.
- **D26 — The wipe empties seats and announces nothing** (was G2). `office_holders` is `reset: wipe`; an appointed
  Archivist is unseated nightly and `archive` shows the gap line each morning. The PM's seat is held by rule and the
  shares live off the game, so neither is touched. Requirements `cd8b95fd82`.
- **D27 — A ticker line is a passing line** (was G3; its *press ticker* and *not sent to stream overlays* reversed by D37): pushed to open sessions on the press ticker, not stored, not on
  the front page, not in the `press` archive, gone on reconnect; labeled as the Compact's (`/compact/press`); not sent
  to stream overlays. D7 builds it.
- **D28 — No rename** (was G4). *Speaker of the Producer House*, *Governor of the Central Bank* and
  `speaker-capital-house` stay; the transcript's other spellings are illustrative. Origins read `constituted` ·
  `established` · `statute`.
- **D29 — The unworded lines are worded from the surface's Names** (was G5 a–k); the lines are D24's.
- **D30 — The copy hour is `archive.copyHour`** (was G6): Tier B, default `4`.
- **D31 — `court.juryTenure` has no way back to unset in this build**, and a value that is not a whole number ≥ 0 is
  refused (was G7; D15).
- **D32 — The Archivist's title-holding organization is named *the Archive*** (was G8; D17).
- **D33 — `/ops` is private by rule, not by a shipped readers setting** (D18): a pack cannot ship one.
- **D34 — The tool writes the public key to the box's env file and prints the one SSM command** (D21): the box holds
  no SSM credentials.

**Decided in the build** (W1–W3; recorded here and on the MR)

- **D35 — The appointer is the acting character** (`ExecutionContextApi.getActor()`), not `getActingAuthor()`:
  authorship is the labor plane; who may seat is the character typing the Compact act. And the two-hands check runs
  **before** the Compact-character check (the plan's D5 had it after): a Prime Minister is always an account's
  Compact character, so the two orders refuse the same people, and asking two hands first keeps the refusal on the
  rule that matters.
- **D36 — A test-only login option `vacate: [<office>]`** (wire `SessionOptions`, `TestAuthRoutes`, `TestCast` in
  `TestHooks`) empties offices at sign-in before `offices:` are seated. No verb vacates an elected seat any more, so a
  drive that certified a Prime Minister with `offices:` hands the seat back to its holder by rule this way
  (`nutrition-fitness`, `world-scan` step 14, `front-page-sources`). Not player surface.
- **D38 — The office line's time is game seconds** (`OfficeChangedEvent.at`), because the press ticker's rows are
  in-world time (`ReleaseRow.publishedAt`); its id is `office:<at>:<key>`, and its kind is `notice`.
- **D39 — No `accountAgeDays` option: the harness already has `accountAgeS`** (moderation-go-live W6: `TestCast`,
  `TestAuthRoutes`, wire `SessionOptions`), which backdates the account row's `createdAt` — exactly the staging the
  plan asked for. A second option in days would be a synonym (P12). e2e's `mintSession` gained the same pass-through.
- **D40 — `archive.copyHour` is seeded, not defaulted in code** (`content/settings/archive.yaml`, `"4"`): app-settings'
  rule is *values in YAML, keys in code*. `court.juryTenure` ships unseeded, because unset is its meaning.
- **D37 — The ticker is the livestream overlay ticker** (owner, 2026-12-06: *"this is for the livestream ticker that
  rodney renders I assumed"*), reversing D7 and D27's *not sent to stream overlays*. `BroadcastFeed` listens for
  `Events.OfficeChanged` and sends a `stream-event` of kind `office` (`StreamOfficeEnvelope`, `@saxonberg/types` and
  Rodney's `show/wire.ts`) to every overlay socket, exactly as `CourtVerdict`; Rodney folds it into the crawl in
  event order (`StreamFeed.offices`). `PressFeedSource` is untouched; no game client is sent anything.
- **D41 — The test vacate twin keeps only the write.** `CompactApi.assignOfficeForTest` / `vacateOfficeForTest`
  now forward to their own logic twins (`CompactLogic.assignOfficeForTest`: the Compact-character check and the write;
  `vacateOfficeForTest`: the write) — the logic cannot tell which Api static called it, so the verb path and the
  harness path are two logic methods, not a flag.

- **D42 — A copy's file is named to the minute, UTC** (`archive-<YYYY-MM-DD>T<hhmm>Z.age`), not to the day: a re-key's
  immediate copy and that night's copy fall on one day, and the off-box stand-in (like the bucket's write-once
  intent) must never be asked to overwrite a name. The box keeps the newest 14 by name, which sorts by time.
- **D43 — `copiesConfigured` is the logic's, not an Api static** (the plan listed `copiesConfigured(): boolean`): it
  reads the log, so it is async, and its only readers are the dashboard and the copy.
- **D44 — The lints' kind-dir reader counts an in-tree kind's top dir** (`pack-roots.shippedKindDirs`), the installer's
  own rule (`PackLogic.nonTemplateDirs`); without it `lint:instanceable` read `content/ops/**` as template rows.
- **D45 — The tool refuses to replace share files** (`keygen`, `rekey`): older copies still need the old shares, so
  the holders move them away first (the runbook says so). `resplit` writes beside and renames, as planned.
- **D46 — No schedule unit test.** `armNightly` and `copyIfMissed` are gated to `WorldClockRegistry`, and a unit test
  cannot call from that module; the drive's step 10b boots a world whose newest copy is older than the hour and reads
  the late copy. `ArchiveApi.copy` is gated to `TestHarnessLogic`; unit tests go through the harness night.
- **D47 — `ArchiveStore.readWorld()`** is the server's whole-database read: the persistence manager loaded on use
  inside `backend/` (`lint:pm`), so the box tool, which brings its own driver, never loads it.
- **D48 — `archive log` with nothing in it says *"The archive has done nothing yet."*** — the empty case the
  transcript did not show; approved by the owner (2026-12-06: *"the empty log line is fine"*).
- **D49 — The drive's order is adapted** (its header says how): a restart after `rekey` (the runbook's), steps 10b and
  11 share one stop, step 14 runs before step 13 (the wipe empties accounts and seats), step 12 asks the pool through
  `court decide`, and step 11's staged loss is the archive's own drill rows, read back with `archive log`.
- **D55 — A night that cannot read or seal records a failed copy** (`failure: 'read-failed'`, worded *"the database
  could not be read; no copy was made"*), so `archive` never goes on showing the last good copy (the /finalize audit,
  #9). The late copy compares with the newest copy that LANDED somewhere, not any copy row (#8).
- **D56 — Only the key in force is re-split.** `resplit` refuses shares whose key is not the newest re-key's, and the
  key line counts only a re-split of that key (#4). Drill and restore may open an older copy and do not refuse.
- **D57 — `office_holders` is unique on `officeKey`**, as its owner class always claimed: one holder per office, and
  the box tool's insert-only restore can never seat a former holder beside the current one (#1). A restore is for loss,
  not undo (archive.md § Pitfalls).
- **D58 — A name, never an id, on every line everyone reads** (#6); `RecordCopy` keeps every stored `_id` type (its
  string→ObjectId guard removed, #10); a Google login is matched lower-cased like the credential (#16); the drill fills
  its empty scratch with one `insertMany` per collection (#19); `*.share` is git-ignored (#5).


- **D52 — The Compact's offices are its own** (owner, 2026-12-06: *"you put all these offices under compact/ but
  they're not all answerable to the compact. the moderators guild master is totally independent"*; *"Bobalu
  Smallberries Productions should be headed by Bobalu Smallberries"*; *"I actually think it might make more sense
  for the court clerk to be the moderators guild caretaker the same way they are caretaker for the courts"*;
  *"judicial branch is fine"*). The list is eleven seats: `guild-master` and `show-owner` are gone, and the
  **Clerk of the Courts** is added (`constitution/V.5`, `constituted`, appointed by the PM until the chambers sit,
  branch **`judicial`**, a new member of the closed `OFFICE_BRANCHES` with its reason at
  `lint:closed-vocabularies`). The Moderators' Guild keeps `hiring: reviewed`; its caretaker until it elects a
  Guild Master is the Clerk (`{kind: office, office: clerk-of-the-courts}`). Bobalu Smallberries Productions is
  headed by `{kind: account, twitch: Bobalu_Smallberries}` — his public handle only; never an email in the repo.
- **D53 — One login → account read.** `PlayerApi.accountOfLogin({ twitch?, google? })` (gated to
  `OfficeRegistry` and `EmploymentLogic`) is the lookup the founder seat already did; the founder rule now calls
  it with the deploy credential, and the new `account` principal kind calls it with the row's login. Test worlds
  sign in as that account with the harness's existing `linked: { twitch }` login option, so no new option.
- **D50/D51 follow-up — one door.** Only `OfficeRegistry` reads `OfficeCatalogue` (`office(key)`, `offices()`, the
  roster order); `CompactLogic` asks the registry. The catalogue is `pathOf` + `parse`, and tests seed it by
  `remember`, as the shapes are.


- **D50 — Offices are rows that cite law** (owner, 2026-12-06, in review: *"offices as law rows"*; then, of two shapes,
  *"Office rows that cite law"* — not a typed clause in the Offices Act, because the law pack is unmerged in !789).
  Creating an office is a legislative act, so a code table (`OFFICE_APPARATUS`) put the pen in the wrong hand: only
  kernel code could create a seat. Each office is now an `office` document at `/compact/offices/<key>` (shipped from
  the platform pack's `content/compact/offices/`), with `name`, `branch`, `origin`, `appointedBy` (absent = elected)
  and `createdBy`, the citation of the provision that creates or schedules it. `OfficeCatalogue` (a
  `DocumentCatalogue`) parses, loads a seat on first ask and reads the whole kind once for the roster;
  `CompactApi.office` / `offices` are the readers; `OFFICE_APPARATUS`, `Office.byKey` and `Office.from` are deleted.
  The roster's order is derived (elected first, the PM leading, then by key) instead of the old list's. Two rows cite
  the Schedule as a whole (the Guild Master and the Show Owner, which the Act says leave the list) and the Archivist
  cites constitution VI.5 until the Archive statute is written. `test-bootstrap` seeds the catalogue from the shipped
  rows, so no suite can drift from content.
- **D51 — A directory named for any in-tree kind holds documents, wherever it sits** (unless its parent is `idea`).
  The installer's template walk (`PackLogic.walkFiles`) and three lints (`pack-roots.isTemplateRelPath`,
  `check-untitled-paths`, `check-template-census`) hard-coded `cmd`; they now read the in-tree names from the kinds'
  declarations (`cmd`, `ops`, `offices`). D44 was the first half of this.


**Words**

- **D24 — The lines.** Transcript lines are used verbatim. The lines D29 accepted, each a row or a model string:
  `office-elected` *"The {{ office }} is elected, not appointed."* (assign **and** vacate) · `office-not-appointer`
  *"Only the {{ appointer }} seats that office."* · `office-two-hands` *"The Prime Minister cannot also hold the
  Archivist's seat."* · `office-already-vacant` *"The {{ office }}'s seat is already vacant."* · seating over a holder:
  the transcript's seating line, one `appointed` ticker line · key line, dismissed: *"split in two · the Archivist's
  seat is vacant, but the key has not been re-keyed since {{ name }} left it — {{ name }} still holds a share"* · key
  line, replaced: the transcript's gap line with *"— {{ former }} still holds a share"* · *"Last copy: never"*, *"Last
  drill: never"* · *"Last drill: {{ when }} · FAILED — {{ reason }}"* · copy failures `archive-copy-box-write` *"the
  box would not take the file"*, `archive-copy-off-box-unreachable` *"off-box storage could not be reached; kept on
  the box"*, `archive-copy-key-mismatch` *"this server's key is not the archive's newest; no copy was made"* · log
  `restore`: *"{{ added }} rows added, 0 overwritten · from {{ copy }}'s copy · \"{{ cause }}\""* · log re-key with a
  reason: the transcript's re-key line + *" · \"{{ reason }}\""* · the tool's errors, one line each, no stack.

---

## ⭐⭐ Host placement

| new thing | host | what composing it claims about the host's other members |
|---|---|---|
| `appointedBy` | `Office` (all twelve seats) | every seat answers it: eight name the PM, four are elected. No "no" by default; null **is** an answer (elected) |
| `seatWords` | `CompactApi` | the office face already speaks for every seat |
| the tenure read | `CompactLogic.inJuryPool` | per account; an NPC and a guest have no account and are not in the pool, as today |
| the `archive` contribution | `CitizenMixin` | every character reads it. An NPC composing `CitizenMixin` gets a verb it will never type, exactly as it gets `office` |
| the ticker listener | `PressFeedSource` | the press ticker's one source; it stands only while somebody is subscribed, which is exactly the audience |
| the `/ops` rule | `AccessLogic` (free functions, as its home rule) | it narrows by **path**, as the home rule does. That is a re-narrowing guard in form; it is placed here because the read rule is the one place every document read passes, and the alternative (a `ParcelOwner` kind) claims it for chattel too |
| `holder` in paper | `DocumentLogic.pagesOf` | every paper kind may name it; computed only when the template does |
| the copy, the landings | `backend/` | not Stuff; the box tool needs them with no world standing |
| the schedule | `ArchiveApi` (`armNightly`, `copyIfMissed`), called from `WorldClockRegistry.registerSystemSchedules` | the registry already arms every subsystem's system schedule and holds none of their state |
| the copy hour, the jury tenure | `app_settings` | Tier B, the PM's `config` |

Nothing here is a state of a body or a person (the requirements' *Who carries it: none*), so P13's person test does
not apply.

## Convention conformance

- **props:/cast:, Locations, the five axes:** no place, thing or agent is added. `/ops` is a written-down root
  (documents; no classes), claimed by the platform pack; `/compact/archive` is a row under the platform's `/compact`.
- **Module scope declares:** `PressFeedSource`'s `EventApi.on` goes in `onCreate`; the nightly schedule is armed from `WorldClockRegistry`'s restore (a lifecycle), never at module scope;
  `ArchiveApi` ends with `SecurityApi.decorateApiClass(ArchiveApi)`.
- **Import boundary:** only `platform/idea/api/ArchiveLogic.ts` imports `backend/` and `node:*` (allowed for logic
  singletons); `ArchiveEvent` and the controllers import neither. `lint:pm`: the raw read is in
  `backend/ArchiveStore`.
- **No new module category, no exported helper:** `backend/` classes export a class and types; the script is a
  script (`record-sizes.ts`'s category).
- **Verbs on objects / controllers are IO (P5):** the three office decisions move into `CompactLogic`; the archive
  controllers lay out a read model; `ConfigSetController` gains one wording lookup.
- **P3 refuse · skip · throw:** every refusal in D5 and D15 is a row; a failed landing is a recorded event; a missing
  wording row throws (`CourtLogic`'s precedent); the tool exits 1 with one line. No `catch {}`: `lint:silent-catch`.
- **P4:** no pack is touched in code. **P7:** nothing is searched for; the oldest account is one indexed read; the
  organization stands up at the act (`StuffApi.singleton`), not at boot.
- **P18 / P20:** no value moves off a row. **P22:** no shim: `office_holders` rows keep their shape; a stale
  `founder-established` string lives nowhere stored (origins are code).
- **P23:** answered in D18; the residue is on the owner's-eye list.
- **Gates this build must pass:** `lint:family` whole, and by name `lint:schema` (the new schema doc, the generated
  tables, `archive.md` must exist), `lint:boot-entries` (**69, unchanged**), `lint:command-views`, `lint:one-word`,
  `lint:subcommand-words`, `lint:institution-verbs`, `lint:view-keys`, `lint:reason-rows`, `lint:document-kinds`,
  `lint:untitled`, `lint:controller-mutations`, `lint:controller-decisions`, `lint:imports`, `lint:pm`,
  `lint:module-scope`, `lint:silent-catch`, `lint:floating-promises`, `lint:test-seams`, `lint:wizard-axis`,
  `lint:world-reads`, `lint:test-bootstrap`; ESLint's export rules. Run `pnpm gen:schema` after the schema doc.

---

## Waves

Each wave ends green on `pnpm test:near`, the touched tests named below, `pnpm -C packages/server lint:family`, and a
commit staged **by name**. Rebuild `packages/types` before reading a type error in a file the wave did not touch.

### W0 — The wipe re-warms banking (the carried fix)

- **Does:** `BankingApi.rewarm()` (gated `FromModule('/api/record#RecordApi')`) → `BankingLogic.rewarm()`
  (`AccountBalance.warm()`, `SupplyAggregate.warm()`); `RecordLogic`'s wipe calls it after the collections are
  emptied. Bring the method bodies and the test case from the branch (`record.reset.test.ts`'s rewarm case only).
- **Files:** `api/banking.ts`, `platform/idea/api/BankingLogic.ts`, `platform/idea/api/RecordLogic.ts`,
  `api/__tests__/record.reset.test.ts`.
- **Acceptance:** the test *after a wipe the treasury pays an Arrival Note* passes; nothing about the archive exists.
- **Commit:** `fix(wipe): re-warm banking's mirrors after the nightly wipe`

- ✅ **Done** (W0, `4c7c853f71`). Salvaged by file; the reset test asserts the call and its absence on a dry run.

### W1 — Offices without a founder default (D2–D5, D8, D24)

- **Does:** `Office` (`appointedBy`, origins, the Archivist, result types); `OfficeRegistry` (`holderOf`,
  `holdsOffice`, `officesOf`, `roster`, `vacate`; `isFounder` deleted); `CompactLogic` / `CompactApi` (the D5 order,
  `seatWords`, `isFounder` deleted, `publicFaceOfOffice` without `acting`, `compactLockOf` on *seated in an appointed
  office*); delete `requiresFoundingAuthority` and its two lines in `office.yaml`; the three office controllers
  (roster line `  <name> [<branch>/<origin>] — <holder | vacant | vacant · duties with the Prime Minister>`; the
  transcript's seating and vacating lines); `GroupControllerBase.describeOwner` → `seatWords`; `FrontRoutes.faceRow`,
  `FrontHost` (types), `StartScreen`; `TestHarnessLogic` (purge by `holderPlayerId`; `resetKeptCompactCharacters`' comment);
  `Authority.ts`'s header; the reason rows; every help text and comment in the census; `office_holders.yaml` prose.
- **Tests:** rewrite `OfficeRegistry.test.ts`, `office.test.ts`, `OfficeController.test.ts`, `CompactLogic.test.ts`
  (office cases); new `api/__tests__/office.vacancy.test.ts` (the Governor's and the Minister's dials, the High
  Constable, a Speaker passing for nobody, the two-hands rule, the appointer refusal, elected assign and vacate);
  update `Authority.test.ts`, `hiring-*.test.ts`, `group.office-owner.test.ts`, `GroupRegistry.owner.test.ts`,
  `AccessRegistry*.test.ts`, `FrontRoutes.test.ts`, `FrontBlocks.test.tsx`, `StartScreen` tests,
  `TestHarnessLogic.purge.test.ts`, `TestHooks.hand.test.ts`.
- **Acceptance:** `grep -rniE "founder default|by default — the founder|isFounder\b|isFounderDefault|Acting " packages/server/src packages/client/src packages/content`
  returns only the private founder resolver in `OfficeRegistry` and unrelated senses; **the one-rule check:**
  `grep -rn "FOUNDER_\|founderSeat\|founderAccount\|founderUser" packages/server/src --include='*.ts' | grep -v __tests__`
  names `OfficeRegistry.ts` and nothing else, and no non-test file under `packages/server/src/mud` contains
  `isFounder`; the comments that say *founder* in `ModerationLogic.ts` (~528), `StreamLogic.ts` (~900),
  `AccessRegistry.ts` (~409), `GroupRegistry.ts` (~127) and `schema/groups.yaml` are reworded to *the Prime Minister's
  seat* or *the deploy credential*; the six PM-seating wire and
  walk tests' server-side unit equivalents pass; `office` in a dev world reads as drive step 1.
- **Commit:** `refactor(offices): no founder default — executive seats the PM appoints, elected seats nobody does`
- ✅ **Done** (W1). `OfficeHolderResult` is `seated · vacant(dutiesWith) · unknown`; `holdsOffice` walks
  `appointedBy` while vacant (bounded); `OfficeRegistry.vacate` returns the emptied holder; `CompactApi.vacateOffice`
  returns `OfficeVacateResult` (`office-already-vacant`). The lock (`compactLockOf`) skips elected seats, so tests that
  staged the lock on the PM's seat now stage it on the Archivist's. `GroupControllerBase.describeOwner` is now
  `seatWords` alone (its `presentHolder` went). `lint:wizard-axis`'s allowlist fell by one (OfficeRegistry). The
  harness needed D36 — surprise: six wire/e2e files vacated the PM's seat **by verb**, which is now refused. The
  `requiresFoundingAuthority` deletions landed in W6's commit `2bbd61b84b` (they were staged when it was made).

### W2 — An office changing hands is announced (D6, D7)

- **Does:** `Events.OfficeChanged` + payload type + policy; `CompactLogic` emits after a successful verb-path assign
  or vacate; rows `office-ticker-appointed`, `office-ticker-vacant`; `PressFeedSource.onCreate` listener and push.
- **Tests:** `CompactLogic.test.ts`: the verb path emits one event with the worded line, the test twin emits none, a
  refused assign emits none; `PressFeedSource` test: an event becomes one `replace` change to each open subscription
  and nothing enters `PressBoard`.
- **Acceptance:** two sessions in a dev world; one seats the other's friend; both tickers show the line.
- **Commit:** `feat(offices): an office changing hands goes out on the event bus and the press ticker`
- ✅ **Done** (W2). `Events.OfficeChanged` (payload `at` in game seconds, the ticker's time); `CompactLogic.announce`
  words the row and emits after a verb assign that changed the seat and after a verb vacate; the test twins are
  silent. `PressFeedSource.onCreate` holds the bus listener (unsubscribed in `onDestruct`) and pushes one passing
  `notice` row labeled `/compact/press` (superseded by D37, below). Tested: the real emit policy admits `CompactLogic`
  and refuses a forged emit (`OfficeController.test`).
  ⛔ Revised the same day (D37): the line goes to the **stream overlays' ticker**, not the press feed — the press
  feed has no client renderer, and the owner had meant Rodney's ticker all along. Tested: `BroadcastFeed.test`
  (both overlays get the `office` event; a forged emit and the court's are refused) and Rodney's `feed.test` (the
  crawl in order).

### W3 — The jury by tenure (D14, D15)

- **Does:** `AppSettingKeys.courtJuryTenure` (+ tier B, + the settings doc line in `docs/subsystems/app-settings.md`);
  `inJuryPool`; the `users` index; `AppLogic.setSetting`'s value check; `ConfigSetController`'s wording lookup; rows
  `config-set-court.juryTenure`, `config-bad-value`; the wire login option `accountAgeDays` in `backend/TestHooks.ts`
  (backdates the account row's `createdAt`; test-only, beside `offices:`); `the-court.md` and `court.md` prose.
- **Tests:** `api/__tests__/jury.tenure.test.ts` (unset: only the oldest; two equal-oldest both in; set 30: by age;
  set 0: every account; a guest and an NPC never); `court.test.ts`, `moderation.test.ts`, `vote.test.ts` updated;
  `ConfigController.test.ts` (the sentence; a bad value).
- **Acceptance:** `court.dirty.wire.test.ts` and `moderation-go-live.dirty.wire.test.ts` pass with jurors staged by
  `accountAgeDays`.
- **Commit:** `feat(court): the jury pool is account tenure — court.juryTenure, unset means the oldest account`
- ✅ **Done** (W3). `inJuryPool` reads the subject's account (`accountOf`, shipped) and its stored `createdAt` (real
  time); unset compares with the oldest account (one sorted, limited read on the new `{ createdAt: 1 }` index).
  `AppLogic.setSetting` refuses a value a whole-number key does not take (`config-bad-value`, a typed refusal on
  `SettingWrite`); `ConfigSetController` words a key's own row (`config-set-<key>`) when one ships, else the shipped
  line. Also added here: `archive.copyHour` (Tier B, seeded `"4"` in `content/settings/archive.yaml`, 0–23) — W5 reads
  it. The court and moderation drives and the court walk log the founder in with `accountAgeS` at the harness's
  ten-year limit (D39). The unit `court` / `moderation` / `vote` tests already mock `inJuryPool`, so they were left;
  the rule itself is `jury.tenure.test.ts`.

### W4 — `/ops`: pens as titled documents (D17–D19)

- **Does:** `content/kinds/pen.yaml`; `content/ops/archive/{bucket,share-pm,share-archivist}.yaml`;
  `content/compact/archive.yaml`; the manifest's two title claims (`/ops`; `/ops/archive/share-archivist` for
  `/compact/archive`); `AccessLogic`'s `/ops` branch in `readersOfImpl`, `mayReadImpl`, `holderAt`, `maySetReaders`,
  `setReadersImpl`; `DocumentLogic.pagesOf`'s `holder`; `CatController`'s `pen` branch; `lib/paths.ts` constants for
  `/ops` and the two share paths.
- **Tests:** `api/__tests__/access.ops.test.ts` — **the P23 cases, by name:** *the seated Archivist reads her share
  and the PM does not* · *with the seat vacant the PM reads it* · *a stranger is refused with `document-read-denied`*
  · *the PM's `title readers /ops public` does not open the share* · *the PM's `--allow` at `/ops/archive` does not
  open it* · *the PM cannot set readers on the share once the seat is filled* · *the PM cannot `title transfer` the
  share's extent once the seat is filled* · *the executive's press staff do not read `/ops/archive/share-pm`* · *a
  home still reads as before*. Plus `pagesOf` for a pen (held-by follows the seat) and for a release (unchanged), and
  the installer test that `content/ops/**` lands at `/ops/**`.
- **Acceptance:** `privacy-holes.dirty.wire.test.ts` still passes; `lint:untitled` and `lint:document-kinds` pass.
- **Commit:** `feat(ops): the /ops tree — a pen is a titled document read by its seat; the archive's three`

- ✅ **Done** (W4, `f953a76c68`). `pen` ships in-tree under `content/ops/`; the installer already skips a top-level dir named for an in-tree kind (`nonTemplateDirs`), so risk 9 did not bite — only the lints' shared reader (`pack-roots.shippedKindDirs`) had to learn the same rule (D44). The `/ops` rule is four small branches in `AccessLogic` (`opsReadersOf`, `seatHolds`, and the `/ops` legs of `mayRead`, `holderAt`, `maySetReaders`); `AccessRegistry.ops.test.ts` holds the P23 cases (the title-transfer case is the title gate's, unchanged by W4: the Archive's authority is the Archivist's office, so `subjectHoldsOrganization` refuses the PM once the seat is filled — driven, not unit-tested). `pagesOf` computes `holder` only when a template names it.

### W5 — The archive in the world (D9–D13, D16)

- **Does:** `age-encryption` and `@aws-sdk/client-s3` in `packages/server/package.json`; `backend/RecordCopy.ts` +
  test; `backend/ArchiveStore.ts` (`readAll`, `land`, the two off-box forms, `expire`) + test;
  `schema/archive_events.yaml` (`reset: keep`) and `pnpm gen:schema`; `lib/archive/ArchiveEvent.ts`; `api/archive.ts`
  + `platform/idea/api/ArchiveLogic.ts` (`dashboard` with the key line and the gap, `log`, `copy`, `copiesConfigured`,
  `copyHour`, the words helpers from the branch re-worded to the transcript); `armNightly` / `copyIfMissed` and their two
  lines in `WorldClockRegistry.registerSystemSchedules` (D12); `AppSettingKeys.archiveCopyHour`; the view, the three controllers, the
  `Citizen` line, `check-command-views`' allowance; the wording rows; `testharness archive-night [days-ahead]`
  (controller, logic, view line); `docs/subsystems/archive.md` (required by `lint:schema`; the full rewrite, with the
  first paragraph saying what `RecordCopy` is and is not).
- **Tests:** `RecordCopy.test.ts` (round trip, an `ObjectId` and a `Date` survive, the digest is order-free, a wrong
  identity fails); `ArchiveStore.test.ts` (reads every collection including one the schema does not know; keeps 14;
  the stand-in refuses an overwrite; `expire` removes only the 31st day); `archive.test.ts` (each row of D16's table;
  not configured; key mismatch records a failed copy and writes nothing; FAILED with *kept on the box*; late);
  `archive.schedule.test.ts` (arms to the setting on the wall clock; arming twice leaves one handle; a run re-arms
  from a changed hour; a fresh database has missed nothing; a missed hour copies late; nothing in it calls
  `RecordApi`); `record.reset.test.ts`: *a wipe leaves `archive_events` whole and the armed night where it was*.
- **Acceptance:** in a dev world with the stand-in configured, `testharness archive-night` then `archive` reads as
  the transcript; `ResetWarden.ts` and `scripts/check-boot-entries.ts` are byte-identical to master (`git diff
  origin/master -- <path>` empty) and `lint:boot-entries` still reads 69/69; a world restarted after its copy hour
  logs one late copy about five real seconds after boot.
- **Commit:** `feat(archive): the nightly copy of everything, on the box and off it, and its public log`

- ✅ **Done** (W5, `33ae8728b8`; its backend half in `2bbd61b84b`). The copy, the dashboard and the log are worded in the logic; controllers lay out lines. The night's handle is `ArchiveApi.#nightly` (D12) with the logic answering `msToNextNight` / `night`. Unit tests copy through `TestHarnessApi.stageArchiveNight`, the gate's real caller; the arming and the boot-time late copy are proved by drive step 10b, not a unit test (D46).

### W6 — The box tool and the two shares (D20–D23)

- **Does:** `backend/KeyShares.ts` + test; `scripts/archive.ts` rewritten to the five acts; the `archive` package
  script; the wire harness helpers (`runArchiveTool(args, env)`, `stageLoss(collection, filter)` — a raw delete with
  the world stopped, `offBoxDir()`, `refuseTonight()` — pre-places tonight's name in the stand-in so the landing is
  refused) in `packages/wire/src/harness/world.ts` and `runner/boot.ts`.
- **Tests:** `KeyShares.test.ts` (split and combine are exact; one half is refused; halves of two splits are
  refused; the derived public key must match); `scripts/__tests__/archive-tool.test.ts` (keygen logs a re-key and
  writes two 0600 files; keygen twice is refused; drill passes and drops the scratch; drill with one share; restore
  adds only what is missing and overwrites nothing; restore refuses a world that answers; resplit leaves the old pair
  whole on failure; rekey makes a copy under the new key and old copies still open with old shares; no event row ever
  contains a share's hex).
- **Acceptance:** the tool's five transcripts read as the requirements' on a test database.
- **Commit:** `feat(archive): the box tool — keygen, drill, restore, resplit, rekey, every opening with both shares`

- ✅ **Done** (W6, `2bbd61b84b`, landed before W5's mudlib half because it shares only `backend/`). ⚠ That commit also carried W1's two staged deletions (`requiresFoundingAuthority` and its test): the fork had `git rm`'d them and an index entry rides any commit. No loss; W1's message says so. The tool is tested over an in-memory driver stand-in (`scripts/__tests__/archive-tool.test.ts`, 13 cases) through a `connect` seam on its context.

### W7 — The drive, the soak drive, the walk, the docs

- **Does:** `packages/wire/tests/archive.dirty.wire.test.ts` (the fourteen steps; B2: break each checkpoint once);
  `packages/wire/tests/archive.soak.dirty.wire.test.ts`; `e2e/tests/archive-walk.spec.ts` (the front page has no
  *Acting*; `office`, `archive`, `archive log` in the browser; the ticker line appears in a second browser);
  `docs/subsystems/governance.md`, `court.md`, `access.md`, `document-store.md`, `press.md`, `employment.md` (the
  authority table), `persistence.md` (the collection), `deployment.md` (**standup:** the bucket with versioning,
  Object Lock in compliance mode, default retention 30 days, the lifecycle rule, the put-only IAM user, the six
  parameters, `keygen`, the delete-is-refused check done by hand and recorded on the MR; **runbooks:** drill, total
  loss, appointment → `resplit`, dismissal or a lost share → `rekey` + SSM + restart, recombining shares by hand); the
  drive record appended here.
- **Then:** `pnpm test` once (code-complete), the MR.
- **Commit:** `test(archive): the drive, the soak drive, the walk; the docs`

---

- 🔶 **In progress** (W7, `1d8e90d48a`): the drive and the soak drive are written; the harness gives a test world the archive's box and a local off-box stand-in and runs the tool in a separate hands directory (never the server's `.env`). `docs/subsystems/archive.md` is written (W5, for `lint:schema`). Owed: the drive run, the walk, the other docs.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `archive`, `archive log` | view `archive.yaml`, one word, `log` a subcommand | `CitizenMixin.commandContributions` (innate, as `office`) | `archive_events` | `ArchiveLogic` by `StuffApi.singletonSync` on first call | none; `requiresAnimate` only |
| `office assign` / `vacate` | shipped | shipped (`CitizenMixin`) | `office_holders` | `OfficeRegistry` is booted | `target` binds `scope: [~peers, ~contacts]`, `requires: class:Agent`; `office` is a string named by `GrammarApi.nameAmong`. ⚠ the validator's removal must not leave `assign` reachable with no gate: the model's refusal is the gate, and `office.vacancy.test.ts` has the stranger case |
| the ticker line | — | automatic | the event | `PressFeedSource` stands when a session subscribes (session entry) | — |
| the jury | `config` (shipped) | the PM's | `app_settings`, `users.createdAt` | on read | `value` is one token; D15 checks its shape |
| the pens | `cat`, `ls` (shipped) | shipped | `documents` (kind `pen`), installed by the pack | by path; the organization by `StuffApi.singleton` at the read | `mayRead` |
| the nightly copy | — | automatic | the whole database | armed by `WorldClockRegistry.registerSystemSchedules` (itself on the boot list) → `ArchiveApi.armNightly`; `ArchiveLogic` stands on that first call | env: D11 |
| the box tool | `pnpm -C packages/server archive …` | the box's shell | share files | — | both shares |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| a full copy every night, on the box and off it, write-once | W5 (copy, landings), W7 (standup, the by-hand Object Lock check) |
| no copy opens with one share; a drill passes; a restore adds only what is missing | W6 |
| only the PM restores, with the Archivist's share; everything on `archive log`; never a share or contents | W6 (two shares are the gate; the log), W5 (the log's read) |
| `archive` tells the truth about the key and any gap | W5 (D16) |
| no office held by default; the founder holds the PM's seat and nothing else | W1 |
| executive seats by the PM only; a vacant one's duties the PM's; elected seats unappointable, no duties | W1 |
| an office changing hands is announced to everyone online | W2 |
| the jury pool by account age; unset means the oldest account | W3 (D25) |
| the archive's pens under `/ops`, titled to their offices, read only by their holders | W4 |
| the wipe and the archive never touch each other | W5 (the byte-identical check, the reset test), W0 |
| after a restart, all of it holds | W7 (step 14) |

Nothing is unmapped. D25 and D26 qualify two criteria while the nightly wipe runs, as the requirements now say.

## Test & gate strategy

**Unit** proves the rules (the vacancy rule, the tenure arithmetic, D16's table, the format, the split, insert-only
restore, the 14 and the 30). **The drive** proves the flow against a running world. **The soak drive** proves thirty
nights. `pnpm test` runs once at code-complete and once at `/finalize`; between, `test:near`, the named tests, the
lints.

### The blocking drive — fourteen steps

On a fresh test world (`reset:db`), the off-box stand-in configured, people **P** (logged in first with
`accountAgeDays` large, the credential's account), **W**, **B**.

| # | step | pace | staged by |
|---|---|---|---|
| 1 | `office` reads vacant / duties with the PM; no founder; the front page has no *Acting* | instant | — |
| 2 | `archive keygen`; `archive` shows the split, the PM holding both | staged | `runArchiveTool`; the world restarted with the env |
| 3 | the nightly copy; both places; off-box refuses overwrite and delete | staged | `testharness archive-night`; the stand-in's own refusal |
| 4 | drill with both shares; refused with one | staged | `runArchiveTool` |
| 5 | B refused as not the PM; P refused on a Speaker | instant | — |
| 6 | P seats W; W and B see the ticker line; the gap line | instant | the harness reads `subscription-delta` on `session:press-feed` |
| 7 | W reads her share; B is refused; anyone lists the three | instant | — |
| 8 | `archive resplit`; the gap clears | staged | `runArchiveTool` |
| 9 | P vacates; ticker; gap until `archive rekey` | instant + staged | `runArchiveTool` |
| 10 | a refused landing shows FAILED, kept on the box; a late copy at boot | staged | `refuseTonight()`; stop the world, backdate the newest `copy` event past the hour, start it |
| 11 | restore: refused with the world up; adds what was missing; restart; read back by player verbs; logged with its cause | staged | `stageLoss`; world stop/start |
| 12 | only P is in the pool; `config court.juryTenure 0` admits B | instant | `accountAgeDays` |
| 13 | the wipe runs; the log, the copies and the share titles untouched; the copy hour unaffected | staged | the wipe's own shipped dials, nothing new: `config world.resetPolicy …`, `world.reset.mode enforce`, `world.reset.intervalMs 5000`, restart the world, wait one interval, then set the mode back to `off` and restart. `ResetWarden` gains no method |
| 14 | restart; `office`, `archive`, `archive log`, the titles and the gap read the same | restart | world stop/start |

### The soak drive

| step | pace | staged twin |
|---|---|---|
| thirty nights: the 31st-oldest leaves off-box storage, the box keeps 14, no copy is altered | span | `testharness archive-night <days-ahead>` thirty-one times + the stand-in's `expire`; the arithmetic is `ArchiveStore.test.ts`'s. Real S3 expiry is the bucket's lifecycle rule, checked in the lane against the bucket's listing |

### Staging tools this build owes

`testharness archive-night [days-ahead]` · the wire login option `accountAgeDays` · `runArchiveTool(args, env)` ·
`stageLoss(collection, filter)` · the `file://` off-box stand-in with `refuseTonight()` and `expire` · no tool for the wipe (step 13 uses its shipped dials) · a harness read
of the press ticker's subscription deltas (`packages/wire/src/harness/nav.ts` reads `where`'s the same way).

## Risks & opens

1. **The office refactor is the widest change** (every `holdsOffice` reader, six PM-seating tests, the purge). It
   lands first, alone, so a break is attributable.
2. **While the nightly wipe runs** (D25, D26, accepted), the jury rule and an Archivist's appointment are true only
   between wipes; `archive` says so each morning with the gap line.
3. **The ticker line is a passing row in a subscription typed for releases** (D27): the client may treat it as a
   release in places the plan did not read (the `press` card). W2's acceptance checks both.
4. **Real Object Lock is never automated.** The stand-in proves our code refuses; the bucket's refusal is proved by
   hand once.
5. **Env drift after a re-key** (D21): the failure is loud (`key-mismatch`), not silent, but it is a failed night.
6. **Copy size and time on a live database**: the whole database is read into memory and sealed at 04:00 (about 14 MB
   today). At a few hundred MB this needs streaming; the format has a version number for that day. Not built now.
7. **The 500-collection cap**: a drill needs about 58 free collections on a dev cluster that has held 185–230.
8. **`sessions` and other non-schema collections** are copied and restored like any other (D9). A restored stale
   session is inert; say so in `archive.md`.
9. **Stop and ask rather than guess:** if `in-tree: ops` collides with the template walk in a way the installer test
   shows; if `PressFeedSource` cannot carry a row outside `PressBoard` without the client dropping it; if arming
   from `registerSystemSchedules` closes an import cycle (`WorldClockRegistry` → `ArchiveApi` → `ArchiveLogic` →
   `backend/`), in which case the lazy `await import` idiom `AppLogic` uses for `CompactApi` is the route, not a boot
   entry.

## Deferred seams

- **Elections and certification** → separation-of-powers-slate: the seat row is the attach point (D2); nothing here
  appoints an elected seat.
- **The ops office, the other `/ops` pens, reconciling against GitLab and AWS** → data-and-backups-slate § 2: rows
  under `content/ops/`, a `title transfer`, no code.
- **Integrity, carry-over, the federated Record, the public git mirror, the drill's cadence, the shape declarations**
  → data-and-backups-slate §§ 1, 3, 4, 8.
- **Streaming copies** (risk 6) → db-performance-slate.
- **What the nightly wipe keeps** (accounts, seats) → nothing to build: the wipe is temporary (ruling 2; D25, D26).

## Critical files

Read first, in this order:

1. `docs/requirements/archive-requirements.md`; `docs/slates/platform/data-and-backups-slate.md` § 2.
2. `packages/server/src/mud/lib/governance/Office.ts`, `platform/idea/OfficeRegistry.ts`,
   `platform/idea/api/CompactLogic.ts`, `api/compact.ts`.
3. `platform/idea/api/AccessLogic.ts` (lines 96–236), `platform/idea/AccessRegistry.ts` (~570–620),
   `platform/idea/api/EmploymentLogic.ts` (~140–470), `lib/employment/Authority.ts`.
4. `platform/idea/PressFeedSource.ts`, `lib/events.ts`, `api/event.ts` (~385–430), `platform/idea/api/CourtLogic.ts`
   (~370–390).
5. `platform/idea/api/PackLogic.ts` (~165–245, ~996–1060), `lib/document/DocumentKind.ts`,
   `platform/idea/cmd/shell/CatController.ts`, `packages/content/platform/pack.yaml`,
   `packages/content/platform/content/compact/trade.yaml`.
6. On the branch: `git show origin/build/durable-record:<path>` for every row of the salvage table, and its
   `docs/subsystems/archive.md` and `docs/plans/durable-record-plan.md` (D10–D13, D24, D27, D28) for what its drives
   found.
7. `platform/idea/WorldClockRegistry.ts` (~660–760), `api/schedule.ts`, `platform/idea/ResetWarden.ts` (read, never edited), `lib/config/AppSettings.ts` (~2805–2960),
   `platform/idea/api/AppLogic.ts` (~95–135), `platform/idea/cmd/system/ConfigSetController.ts`.
8. `backend/TestHooks.ts` (~240–300), `platform/idea/api/TestHarnessLogic.ts` (~1095–1200),
   `packages/wire/src/harness/world.ts`, `packages/wire/tests/privacy-holes.dirty.wire.test.ts` (the nearest drive).
9. `docs/deployment.md` (§ *Configuration & secrets*, the database table), `deploy/materialize-env.sh`.

## Drive record

*(appended at build time)*
