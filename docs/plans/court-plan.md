# Court — implementation plan

Builds the realm's **court** for moderation cases (a case filed in the act that holds, pleaded or contested, decided by
the jury pool, lapsed when its hold ends undecided), the **poll** its advisory jury needs (and the show's ordinary
polls), the public log's **reversal rate**, and the overlay's **Court Day** panel and **verdict line**. It executes
[court-requirements](../requirements/court-requirements.md). **Kind:** feature. **Lead end:** kernel (first consumers:
moderation, and the show's polls). Reuse ledger: [courts-slate](../slates/society/courts-slate.md) § *Reuse ledger for
the plan (court build, 2026-12-03)*.

---

## Answered by the owner, 2026-12-03

Planning found seven places where the code must show a person something the requirements' surface did not settle, and
one gate at its ceiling. The owner ruled (*"your recommendations are fine"*); the requirements doc now carries each
ruling in its sheet, transcript, drive and criteria. Closed — nothing below is open.

| # | the question | the ruling | where it lands |
|---|---|---|---|
| **G1** | An eject lasts no time (`actImpl` sets `until = at`; `mod.yaml` § eject) — is it a hold? | **No.** `--propose` is on `mod mute` and `mod ban` only; an eject cannot be contested. Step 8 and the transcript's case 8 are a contested 1-day place ban the court lifts. | W0 (`file` refuses an eject's entry), W2 |
| **G2** | Who is "a show moderator", and of which show? | **At launch only the host asks a poll** (the program's pen). A seat that names its show is a later build (a non-goal now). Step 12 is the non-host's refusal. | W1 |
| **G3** | Is the accused named on a case nobody contested? | **No.** Until contested the public docket and `court case` read *a player*; a pleaded case never names them. The accused, the filing moderator and the jury pool always read the name. | W0 (the projection) |
| **G4** | Evidence on a public case | **Public lines only.** A private line is shown to the jury pool and the accused only (others read *(a private line — shown to the court only)*). A by-name act reads *no line cited*. An act that cites a line (`--msg`) or answers a report has its lines copied onto the case at filing — the report's own evidence, else `evidenceFrom` by the line, from the filer's delivered lines — because the act row stores only the line's id. Step 1 uses `--msg`. | W0 |
| **G5** | Where an open poll sits on the overlay, and on whose | **A lower-third row**, eligible while a poll is open, on **its host's own overlay only**; a jury's poll on the overlay of whoever holds the court — a host who is in the jury pool (today the founder's show). | W4 |
| **G6** | A closed ordinary poll could not be read | **`poll <#>`** reads one poll, open or closed, with totals once closed. | W1 |
| **G7** | Words the transcript did not give | Each is now **in the requirements' transcript**, modeled on its nearest line; the build's reason rows say exactly those. | W0–W2 |
| gate | `poll open` / `poll close` would take `lint:subcommand-words` from 49 to 51 | **Renamed: `poll ask`, `poll end`.** No flat verb `ask` or `end` exists (the `verbs:` census, 2026-12-03) and neither is a script builtin; the gate stays at 49 with no rise. | W1 |

---

## Grounding

Verified by opening the files on 2026-12-03 (`build/court` @ `9e655cdda5`).

**Moderation — `packages/server/src/mud/platform/idea/api/ModerationLogic.ts` (2,835 lines; module functions, then the
gated class at :2675).**

- `mayJudge` (:406) is one line over `CompactApi.inJuryPool`; `CompactLogic.inJuryPool` (:523) returns
  `isFounderImpl`. Nothing else in moderation asks who the founder is.
- `classify(at, span, level, judge)` (:1554): a non-judge is refused `moderation-needs-judge` for `permanent` or an
  account/network level, and otherwise gets a **hold** clamped to `moderation.holdBackstop`; the judge gets a
  **sentence** for permanent, wide, or over `moderation.sentenceOver`.
- `actImpl` (:1598): `once = delete | eject` → `{class:'hold', until: at}` — **an eject has no duration**, so it is not a hold (G1). The act
  row is written by `append` (:426), the record's one writer; numbers come from `ModerationRegistry.claimEntry()` seeded
  from the top row. After the row: `refreshSubject`, `holdAddresses` (a network ban), `noticeNow` (:1143), `enforce`
  (:1300 — the walk out, the channel untune, the session end).
- `amendImpl` (:1813) needs a **covering grant** (`coveringGrant`) — a seat that reaches the node — and lets only a
  judge set a permanent end. `--for` measures from **when the act was recorded** (`base = row.at`), `--extend` from its
  current end. An amendment's `change` is `{lift?, until?, rule?}` — it cannot change the class or the level.
- `Sanction` (`lib/moderation/Sanction.ts`) folds an act with its `amend` rows; `_class`, `_level`, `_node` are
  `readonly`, set from the act row (*"Hold or sentence — fixed when the act was recorded"*).
- `appealImpl` (:2289) writes an `appeal` row (one per act, only the account's own act, from a body **or** a `Login` via
  `subjectOfActor` :228); `resolveImpl` (:2403) refuses one (`moderation-appeal-awaits-review`); `queueRowOf` (:2343)
  labels it *awaiting a second reviewer*; `QUEUED` holds `report | flag | appeal`.
- The log: `historyImpl` (:2000) reads `LOGGED = act | mode | resolve | tune`, paged by an entry-number cursor;
  `logRowOf` (:1908) is the projection that never carries the person. `GET /api/moderation/log`
  (`backend/ModerationRoutes.ts:56`) re-projects onto `PublicModerationRow`; the web view is
  `packages/client/src/components/front/ModerationLog.tsx` (`?moderation`).
- Evidence: `evidenceFrom(commandId, subjectKey, reporterKey)` (:2195) cuts from `RecordApi.recent(300)` — the acting
  person's own delivered lines. Only a `report` row stores `evidence[]`; an act stores `line` (by `--msg`) and `refers`
  (its report).
- The clock: `now()` (:133) = wall clock + a test offset kept in `moderation.testClockOffset`;
  `testharness sanction-clock <dur>|clear` sets it and it survives a restart (moderation-go-live wire, step 24). **This
  stages a hold's end** — drive step 9 owes no new tool.
- A subject is `account:<userId>` (every character answers), `guest:<playerId>`, or `<service>:<id>`;
  `liveBodiesOf(subjectKey)` (:1120) finds an account's live bodies through `PlayerApi.findAvatarByUserId`.
- Settings `moderation.holdBackstop` 14d · `sentenceOver` 1d · `citeWindow` 10m:
  `packages/content/platform/content/settings/moderation.yaml`. Unchanged by this build.
- `api/moderation.ts`: statics take no person (the actor is the execution context); caller-restricted statics exist
  (`FromStreamLogic`, `FromLogin`, the two list controllers :431).

**Views and doors.** `packages/content/platform/content/platform/cmd/system/mod.yaml` (subcommands `queue`, `entry`,
`dismiss`, `dial`, `mute`, `eject`, `ban`, `delete`; one controller each under `platform/idea/cmd/system/`) and
`conduct.yaml` (`report`, `appeal`, `log`, `mine`). `Persona` affords both universally (`lib/character/Persona.ts:194`).
`Login.commandContributions.self` (`platform/idea/Login.ts:142`) carries `conduct.yaml` **only so an account ban can
appeal from the sign-in screen**; `Login.enter` (:194; the barred branch at :214) prints the door's notice and stands up no roster.

**Told later.** Moderation: `ModeratedMixin.owedNotices()` (`lib/moderation/Moderated.ts:256`) — derived from acts in
force, printed at every entry (`Avatar.enter`, `lib/character/Avatar.ts:1153`). Hiring:
`EmploymentApi.owedHiringNotices(identityPath)` (`EmploymentLogic.ts:3518`) — told-once marks on the `hires` row
(`toldApplicant`, `toldAuthority: string[]`), marked when read at entry (:1163–1171) or when delivered to a live body.
api-normalization-slate § 8.7 item 3 names the two (and the aether's held lines) as three *owed to this person* reads.

**Polls.** None: no `poll` view, class, collection or Api (`grep -rniE "\bpoll\b"` over `src/mud` finds only network and
clock polling). `forum vote` is a reaction. Governance's ballot is a deferred seam (governance.md:222). An account is
the `User` row; a body reads it with `getUser()` (`anonymous` for a guest).

**Who may open one.** The host: `StreamApi.programGate(host)` (`StreamLogic.ts:738`) — the body's stream runs a program
whose pen it holds (the `requiresProgram` validator's read). Nothing shipped ties a seat to a show (the `show-moderator` seat is a row at Bobalu Smallberries Productions with no
datum naming a program), which is why only the host asks a poll in this build (G2).

**The overlay** is `packages/rodney`. Lower-third rows are `lower-third-panel` documents
(`packages/content/platform/content/lower-third-panels/*.yaml`: `weight`, `seconds`, `when`, optional `title`/`body`),
validated by `lib/livestream/LowerThirdPanel.ts` against the closed `STREAM_PANEL_WHENS` (`packages/types/src/index.ts:3461`),
listed per socket by `StreamApi.lowerThirdPanels` and sent on `stream-state` (`backend/BroadcastFeed.ts:122`). Rodney
pairs each row with a bespoke renderer by key or renders title + body (`scenes/live/panels.tsx:1047`), and evaluates
`when` against its own `Show` (`WHEN` table). The ticker's one event is `stream-event kind:'new-player'`
(`BroadcastFeed.ts:216`, from `Events.PlayerFirstArrival`), sent to **every** overlay socket; Rodney turns it into a
crawl line (`hooks/useStreamState.ts:201`, `hooks/useShow.ts:253`). `StreamShow` = the streamer's own half + world
facts the feed adds (`playersOnline`, `build`, `panels`).

**Persistence.** A `Document` subclass with `static collectionName = Collections.X` and one schema doc per collection
(`packages/server/src/schema/<collection>.yaml` → `pnpm gen:schema`); `Hire` (`lib/employment/Hire.ts`,
`schema/hires.yaml`) is the nearest precedent — a decision record with states and told-once marks, numbered by a
counter its logic seeds from the top row (`claimHire`, :3220). `Document` offers `find`, `findById`, `save`, `delete` —
no count.

**Tests.** Wire: `packages/wire/tests/moderation-go-live.dirty.wire.test.ts` (uses `conduct appeal`, the sanction
clock, `restartWorld`), `hiring.dirty.wire.test.ts`, `broadcast-ready.wire.test.ts` (reads the overlay feed). Walks:
`e2e/tests/moderation-go-live-walk.spec.ts`, `broadcast-ready-walk.spec.ts` (Rodney behind `RODNEY_URL`).

---

## ⭐⭐ New substrate

| # | new | ledger row | P10 metadata is a Document | P11 no branch on destination | P12 no synonym | P13 right host |
|---|---|---|---|---|---|---|
| 1 | **`Case`** — `lib/court/Case.ts`, a `Document` record in a new collection `court_cases` | *the act a case is about* (the ledger leaves "own collection or rows in this record" to the plan) — **genuinely new**; searched: `moderation_events` kinds, `hires`, courts-slate Part 4 | a record that grows with acts and is found by state and party → fails the document rubric's tests 1 and 2, so a collection record, as `Hire` is; not an Idea | n/a (no primitive called) | not an `appeal` row renamed: it has a proposal, a plea, a statement, a verdict and a lapse | the court's own record; nothing of it sits on a moderation row |
| 2 | **`CourtApi` + `CourtLogic`** — `api/court.ts`, `platform/idea/api/CourtLogic.ts` (`/platform/idea/api/court`) | *the judge* (asks `CompactApi.inJuryPool`), *the fiction's court later* — **genuinely new**; searched every `api/*.ts` for case/docket/verdict | — | the caller never branches: `contest` takes a case **or** an entry and the logic resolves | `file`/`plead`/`contest`/`decide` have no existing call | not `ModerationApi` (a second matter must not import moderation) and not `CompactApi` (the fiction's courts are not the Compact's) |
| 3 | **`Poll`**, **`Ballot`** — `lib/poll/`, records in `polls`, `poll_ballots` | *one vote per account* — **genuinely new** (the ledger says so) | records (open polls are found by state; ballots grow with votes) | n/a | `forum vote` is a reaction on a post, not a ballot | a poll is neither the court's nor the stream's: two consumers at birth |
| 4 | **`PollApi` + `PollLogic`** — `api/poll.ts`, `platform/idea/api/PollLogic.ts` | *one vote per account*, *who may open a poll* — **genuinely new** | — | `ask` for a person and `askFor` the clerk are one path with the opener a field, not two primitives | none | see 3 |
| 5 | `moderation_events` entry kind **`court`**, and `change.class` / `change.level` on a row's change | *a hold, a sentence, the line between them* — **generalizes** the amendment (*"a verdict amends the act's entry as the judge would; never a second sanction path"*) | a row of the existing record | the fold reads one `change` shape from `amend` and `court` rows alike | not a synonym for `amend`: it is entered by the court (no seat, no reach), carries the case and outcome, and may move the class and level, which no seat may | the moderation record and `Sanction`, which already own *what the act is now* |
| 6 | `ModerationApi.holdFacts`, `ModerationApi.enterCourt` (gated to `CourtLogic`); `ActRequest.propose` | *the evidence*, *a hold, a sentence* — **reuse** (`evidenceFrom`, `classify`, `append`, `enforce`, `noticeNow`) | — | — | `enterCourt` is not `amend` reworded: `amend` asks a seat's grant and reach; a juror has neither | moderation owns its record's writes |
| 7 | `Events.CourtVerdict`, `Events.CourtDayChanged`, `Events.PollChanged` | *the overlay* — **reuse** of the `stream-event` / `stream-state` path | — | — | — | each owned and emitted only by the logic that produced the thing (P17 below) |
| 8 | wire: `stream-event kind:'verdict'`; `StreamShow.court`, `StreamShow.polls`; `STREAM_PANEL_WHENS` + `court`, `poll` | *the overlay* — **reuse**: two panel rows (Court Day, the poll — G5), one event kind | the panel is a `lower-third-panel` document | — | — | world facts the feed adds, beside `playersOnline` |
| 9 | `PlayerApi.avatarsOfUser(userId)` | — **folds** `ModerationLogic.liveBodiesOf`'s account leg (its second consumer is the court's notices) | — | — | replaces the private helper's body, not a second one | `PlayerApi` already answers `findAvatarByUserId` |

**Not created, on purpose:** no `Matter` protocol and no `court` row (one implementer each — P1: *promote at the third
consumer*); no `CourtRegistry` (the counter is the logic's own lazily seeded field, as `claimHire`); no mixin; no hook;
no document kind; no setting; no client card.

---

## ⭐⭐⭐ The surface, by kind

### Api statics

The acting person is always the execution context's actor (moderation's rule; `lint:object-verbs` stays at 0).

| static | on | does | not P1/P12/P13 because |
|---|---|---|---|
| `file(entry: number, proposal: Proposal \| null, by: 'moderator' \| 'accused'): Promise<{ case: number } \| Refusal>` | `CourtApi` — gated `FromModule` `ModerationLogic` **and** `CourtLogic` | opens a case on a moderation entry; one case per entry | filing is the court's act; moderation only asks for it |
| `docket(): Promise<DocketRow[]>` | `CourtApi` | open cases, soonest hold end first (reconciles lapses first) | a read of the court's own record |
| `caseOf(n: number): Promise<CaseView \| Refusal>` | `CourtApi` | one case, projected for the reader (G3, G4) | — |
| `plead(n: number): Promise<PleaAnswer \| Refusal>` | `CourtApi` | the accused accepts; the sentence is entered | — |
| `contest(ask: { words: string; entry?: number }): Promise<ContestAnswer \| Refusal>` | `CourtApi` | contests a case, or files-and-contests a plain hold; opens the jury's poll | one call, the logic resolves case vs entry (P11) |
| `decide(n: number, verdict: string, duration?: string): Promise<VerdictAnswer \| Refusal>` | `CourtApi` | the jury pool's verdict | asks `CompactApi.inJuryPool` and nothing else |
| `owedNotices(accountKey: string \| null, identityPath: string \| null): Promise<Mml[]>` | `CourtApi` | the told-once lines owed to this person; reading marks them | hiring's shape (`owedHiringNotices`) — the same marks-on-the-row, not a new one |
| `courtDay(): Promise<StreamCourtDay \| null>` | `CourtApi` | the overlay's contested cases | the feed's read; public projection only |
| `reversalRates(): Promise<SeatRate[]>` | `CourtApi` | per seat: acts taken to court · reversed or changed | derived from `court_cases`; the log is moderation's, the rate is the court's |
| `list(): Promise<PollRow[]>` · `one(n: number): Promise<PollRow \| Refusal>` · `ask(question: string, answers: string): Promise<{ poll: number } \| Refusal>` · `vote(n: number, answer: number): Promise<{ poll: number } \| Refusal>` · `end(n: number): Promise<PollTotals \| Refusal>` | `PollApi` | the five acts of the sheet | — |
| `askFor(question, answers, forCase: number): Promise<number>` · `endFor(n): Promise<PollTotals>` · `totalsOf(n): Promise<PollTotals \| null>` | `PollApi` — gated `FromModule` `CourtLogic` | the clerk's jury poll (tallies hidden until closed) | same writer as `ask`/`end` inside the logic; the gate is the difference |
| `onAir(hostPlayerId: string): Promise<StreamPoll[]>` | `PollApi` | the polls one overlay shows: that host's own, and the jury's when that host is in the jury pool (G5) | the feed's read |
| `holdFacts(entry: number): Promise<HoldFacts \| Refusal>` | `ModerationApi` — gated to `CourtLogic` | the act as the court reads it: act, where, rule, seat, the moderator's id, subject key, character, handle, `at`, `until`, in force?, class, level, recorded evidence, and `mine` (is the acting person its subject — `subjectOfActor`) | an account-keyed read, gated as D25 gated the others |
| `enterCourt(entry: number, outcome: CourtEntry): Promise<{ entry: number; until: number \| null; class: SanctionClass }>` | `ModerationApi` — gated to `CourtLogic` | appends the `court` row, re-folds, re-warms, `holdAddresses` for a network level, `noticeNow`, `enforce` | see substrate 6 |
| `report(request: FileRequest)` (**renamed** from `file('report' \| 'appeal', …)`) | `ModerationApi` | files a report | the `kind` argument has one value left — a parameter identical on every call (P2's mirror) |
| `avatarsOfUser(userId: string): Avatar[]` | `PlayerApi` | an account's live bodies | substrate 9 |

### Mixin methods — none new

`Avatar.enter` gains one call (`CourtApi.owedNotices`) beside hiring's; `Login.enter` gains the same call for the
account at the door. No mixin gains a member.

### Protocols / interfaces — none

### Value classes — none new

`Sanction` (existing) folds `court` rows: `_class`, `_level` and `_node` stop being `readonly`; a change to an account
or network level folds the node to `realm` (*"an account or network ban is realm-wide by what it is"*, `actImpl`).
`Proposal = { span: number | 'permanent'; level: BanLevel | null }` and the view types are call-shape types exported by
their Api.

### Documents, kinds and catalogues

| record | collection | found by | why a record, not a document or an Idea |
|---|---|---|---|
| `Case` | `court_cases` | `n` (unique) · `(matter, entry)` (unique — one case per entry) · `state` · `respondentKey` · `moderator` | rubric tests 1 and 2 fail (queries by state and party; grows with acts) |
| `Poll` | `polls` | `n` (unique) · `closedAt` (open ones) · `case` | open polls are a query |
| `Ballot` | `poll_ballots` | `(poll, voter)` unique | one row per vote — concurrent votes must not write one row (rubric: *concurrent appends to one row fork*) |

Each gets `packages/server/src/schema/<collection>.yaml` (`sandbox: refuse`, `reset: keep` — *the record is the realm's,
not the day's*), then `pnpm gen:schema`. Two `lower-third-panel` documents, `court-day` and `poll`; reason rows
(`packages/content/platform/content/reasons/`).

### Fields

**`Case`** — every field is written on every row: `n` · `court` (`/compact` — the jurisdiction path) · `matter`
(`moderation`) · `entry` · `respondentKey` · `respondentPlayerId` · `handle` · `moderator` (moderation's
`actorPlayerId` of the act) · `seat` (the act's `ModerationSeatRef`) · `rule` · `proposal` (null for a contested plain
hold) · `filedBy` · `filedAt` · `state` (`filed` · `contested` · `pleaded` · `decided` · `lapsed`) · `statement` ·
`contestedAt` · `poll` · `verdict` (`{ outcome: 'upheld' | 'lifted' | 'varied'; span; by; at; advice }`) · `closedAt` ·
`evidence` (cut at filing) · `fromAppeal` (the migrated appeal's entry, else null) · told marks `toldFiled: boolean`,
`toldOutcome: boolean` (the accused), `toldModerator: string[]` (the events told: `plea` · `contest` · `verdict` ·
`lapse`), `toldJury: string[]` (identity paths). Times are **moderation-clock ms** (`ModerationApi.now()`), because a
hold's end is.

**`Poll`** — `n` · `question` · `answers: string[]` · `jury: boolean` · `case` · `opener` (identity path; null = the
clerk) · `host` (the playerId whose overlay shows it; null = every overlay) · `openedAt` · `closedAt` · `totals`
(null until closed) · `salt`. **`Ballot`** — `poll` · `voter` · `answer`.

**`moderation_events` row** — `court: { case: number; outcome: 'pleaded' | 'upheld' | 'lifted' | 'varied' | 'lapsed' } | null`
(set only on `kind: 'court'` rows — the share of rows with it empty is every non-court row, as `setting` is empty on
every non-`tune` row: a discriminated record, the shipped shape); `change` gains `class?` and `level?`.
`ModerationSeatRef` gains `{ court: string }` (label *the court*).

### Retired

`conduct appeal` (the subcommand and `ConductAppealController`); `ModerationApi.file`'s `'appeal'` kind and
`appealImpl`; `resolveImpl`'s appeal refusal; `'appeal'` in `QUEUED`; `QueueRow.awaiting`, `.appealed`, `.refers`;
`ModQueueController`'s appeal rendering; reason rows `appeal-filed`, `appeal-already-filed`, `appeal-not-yours`,
`moderation-appeal-awaits-review`; the appeal paragraphs of `mod.yaml` and `conduct.yaml`. The **`'appeal'` entry kind
stays in the type** — old rows are in an append-only record — and nothing writes it (C2).

### The command layer

Controllers bind, call one static, word the answer by its reason row and `refuse` — none decides (P5).

| sheet row | view | controller | args / options |
|---|---|---|---|
| `mod mute \| ban … --propose <duration>` | `…/cmd/system/mod.yaml` — option `propose` (`type: string`, `field: propose`) on `mute` and `ban` | `ModMuteController`, `ModBanController` pass `propose` in the `ActRequest`; print the second line when `ActAnswer.case` is set | — |
| `court` | new `…/cmd/civics/court.yaml` (`verbs: [court]`, `category: civics`) | `platform/idea/cmd/civics/CourtDocketController` | — |
| `court case <#>` | sub `case` | `CourtCaseController` | `case` (string, required) |
| `court plead <#>` | sub `plead` | `CourtPleadController` | `case` (string, required) |
| `court contest <#> <statement>` · `--entry <#>` | sub `contest` | `CourtContestController` | `words` (string, `greedy: true`, required); option `entry`. The logic reads the first word as the case number unless `--entry` is given |
| `court decide <#> uphold \| lift \| vary <duration>` | sub `decide` | `CourtDecideController` | `case`, `verdict` (strings, required), `duration` (string, optional) |
| `poll` | new `…/cmd/stream/poll.yaml` (`verbs: [poll]`, `category: stream`) | `platform/idea/cmd/stream/PollListController` | — |
| `poll <#>` | the bare view's optional arg | `PollListController` (one static: `list` with no arg, `one` with) | `poll` (string, optional) |
| `poll ask "<question>" <answer>…` | sub `ask` | `PollAskController` | `question` (string, required), `answers` (string, `greedy: true`) — the logic tokenizes |
| `poll vote <#> <answer#>` | sub `vote`, validator `requiresAvatar` | `PollVoteController` | `poll`, `answer` (strings, required) |
| `poll end <#>` | sub `end` | `PollEndController` | `poll` (string, required) |
| `conduct appeal` — removed | `conduct.yaml` loses the subcommand | controller deleted | — |

`court.yaml` and `poll.yaml` are afforded universally on `Persona` beside `mod`/`conduct`; `court.yaml` also joins
`Login`'s allowlist (pleading and contesting from the sign-in screen, as an appeal could); `conduct.yaml` stays there
for the bare read of the code.

### ⚠ Names

Checked against the views, Apis and subsystem docs: no `court`, `poll`, `case`, `docket`, `plea`, `verdict` verb,
subcommand, Api, class or collection exists (`Collections.ts`, `ls packages/server/src/schema`, the `verbs:` census).
`Case` as a class name collides with nothing in `lib/`; `case` is not a script builtin (`lib/script/builtins.ts`).
`Poll` collides with nothing. `ask` and `end` are no flat verb and no builtin, so `lint:subcommand-words` stays at 49. `court` as an entry kind beside
`court` the verb is one concept in two records, not two concepts.

---

## ⭐⭐ A shared mechanism changed — census of consumers

| mechanism changed | who reads it (grep, 2026-12-03) | drive step that touches it |
|---|---|---|
| **the appeal** (retired) | `ModerationLogic` (`appealImpl`, `queueImpl`/`queueRowOf`, `resolveImpl`, `QUEUED`), `api/moderation.ts` (`file`, `QueueRow`), `ConductAppealController`, `ModQueueController`, `ModDismissController`, `Login.ts` (allowlist + comment), comments in `PlayController`, `Persona`, `Avatar`, `Sanction`; `ModerationEvent` kind; `schema/moderation_events.yaml`; `ResetPolicy.ts` text; `conduct.yaml`, `mod.yaml`, `conduct/current.yaml`; eight reason rows; tests `Login.verbs.test.ts`, `api/__tests__/moderation.test.ts`, `Sanction.test.ts`; **`moderation-go-live.dirty.wire.test.ts`** (files and reads an appeal, step 24) and `wire/src/harness/session.ts:477` | 10, 15 (gone from help); the moderation wire file is edited to contest instead and re-run |
| **the sentence path** — an act's class, level and node can now change after it is recorded | every reader of `Sanction`: `ModeratedMixin` (`expressionRefusal`, `placeBanAt`, `owedNotices`), `entryRefusal` (the door, account/network level), `holdsCharacter`, `holdAddresses`/`signupRefusal`, `ModerationRegistry`'s cache, `logRowOf`, `ActAnswer`, `PublicModerationRow.class`, `ModerationLog.tsx` | 5 (a mute varied), 7 (a ban entered by plea), 8 (a lift), 14 (the judge's direct sentence), 6 + 17 (the log). ⚠ A **level** change (a proposal with `--account`) is in no drive step — unit-tested in W0 (door refusal, every character) |
| **the public log's kinds and row** | `ConductLogController`, `ConductMineController`, `ModerationRoutes.projectRow`, `ModerationLog.tsx`, the projection's property test | 6, 17 |
| **`Avatar.enter`'s notices** | moderation's standing notices, hiring's told-once | 7 (Cal's sign-in), 16; `hiring.dirty.wire.test.ts` re-run in W2 |
| **`stream-state` / `stream-event` shapes, `STREAM_PANEL_WHENS`** | `BroadcastFeed` (+ tests), `LowerThirdPanel`, Rodney (`show/wire.ts`, `useStreamState`, `useShow`, `panels.tsx`), `broadcast-ready` and `stream-arrival` wire tests and walks | 6, 13; both wire files re-run in W4 |
| **`ModerationApi.file` → `report`** | `ConductReportController`, tests | the moderation wire file's report steps |

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** The case sits beside the **appeal** (replaced) and the **amendment** (generalized:
  the court enters its outcome through the same record and the same fold). Notices sit beside hiring's told-once
  marks (reused). The poll sits beside nothing. The overlay additions sit beside `new-player` and the panel rows
  (reused). The judge is `CompactApi.inJuryPool` (reused; asked in `CourtLogic.decide`, and still in `mayJudge`).
- **C2 — unifying or adding a head.** `conduct appeal` is **deleted in W2** with its controller, rows and Api path; no
  survivor. Open appeal rows are adopted as cases (D9). `ModerationApi.amend` survives, deliberately: it is a seat
  changing its own act; the court's entry is a different writer with a different gate, on the same row shape and fold —
  one record, one fold, two gates.
- **C3 — generic names.** `Case` is the slate's word and the sheet's; `holdFacts` says whose facts; no `State`,
  `Record` or `Entry` class is added.
- **C4 — look-alikes.** `court_cases` beside `hires` (two decision records with told marks — intended; each is its own
  institution's). Three *owed at entry* calls in `Avatar.enter` after this build (moderation, hiring, court): the
  second and third share one shape; the unification is api-normalization § 8.7 item 3, updated in W5. `CourtLogic` and
  `ModerationLogic` call each other through their Apis (file ↔ facts/enter) — the shipped shape between
  `ModerationLogic` and `StreamLogic`.
- **C5 — deliberate divergence.** (a) No `Matter` protocol: one matter exists; `Case.matter` is a plain field and
  `CourtLogic` calls `ModerationApi` directly — the second matter adds the protocol with two implementers. (b) No
  `court` row: `Case.court` carries the jurisdiction path (`/compact`); a second court adds the row that says its pool.
  (c) Moderation's standing notices stay repeated-while-in-force; the court's are told once — different facts.
  (d) Lapsing is reconciled on read, not scheduled (D6).
- **C6 — fault lines** (logged in api-normalization-slate Part 8 at W5): three owed-at-entry calls; `Document` has no
  count, so `reversalRates` and live tallies read rows; `CourtLogic`'s direct call into `ModerationApi` is where the
  `Matter` protocol will cut; a poll's `host` is a playerId because `BroadcastFeed` keys sockets by playerId.

---

## Plan-level decisions

- **D1 — The case is its own record (`court_cases`), keyed to a moderation entry by number.** A second matter must not
  live in `moderation_events`; the entry stays the subject (`Case.entry`), and one case per entry is a unique index.
- **D2 — The court's outcome is entered in the moderation record as a `court` row**, folded by `Sanction` exactly as an
  amendment, written by `ModerationApi.enterCourt` (gated to `CourtLogic`). A juror needs no moderation grant — the
  verdict is the court's, labeled *the court*. Class is computed by `classify(…, judge = true)`; *uphold* of a plain
  hold keeps its end and sets `class: 'sentence'`.
- **D3 — A sentence's length counts from when the act was recorded**, as `--for` on an amendment already does
  (`amendImpl`: `base = row.at`): time held counts toward the sentence. (*Varied to 7 days* on a mute recorded a minute
  ago ends in 7 days, as the transcript reads.)
- **D4 — With `--propose`, `--account` / `--network` belong to the proposal; the hold is a character-level act** at
  the node the moderator names, clamped as any hold. (The sheet: *"`--account`/`--network` ride the proposal"*.) So a
  non-judge's `mod ban bea --realm --for 3d --account --propose permanent` is a 3-day realm hold on the character and a
  proposed permanent account ban; no confirm prompt (the hold is character-level). On uphold or plea the `court` row's
  change carries `level`, the fold moves the node to the realm, and `enterCourt` runs `holdAddresses` and `enforce`.
  `--propose` with `--everyone` or `--entry` is refused (`moderation-flags-conflict`, shipped).
- **D5 — `court contest --entry <#>` on an entry that already has a case contests that case.** One case per entry; the
  answer names the case either way.
- **D6 — Lapsing is reconcile-on-read; nothing is scheduled** (moderation's own rule: *nothing is scheduled to lift
  anything*). Every court read (`docket`, `caseOf`, `owedNotices`, `courtDay`, `plead`/`contest`/`decide` on that case)
  first closes any `filed`/`contested` case whose hold is no longer in force: state `lapsed`, `closedAt` = the hold's
  end, a `court` row (`outcome: 'lapsed'`, no change), the jury poll closed, notices told or owed. ⚠ Consequence: with
  nobody reading, a lapse is *recorded* at the next read (stamped with the true end), and "told at once" means at that
  read. A timer would not survive a restart and would not see the test clock; it is not added.
- **D7 — Notices reuse hiring's told-once shape**: marks on the `Case` row, delivered to live bodies when the event
  happens (and marked), else read by `CourtApi.owedNotices` at `Avatar.enter` / `Login.enter` (and marked). The
  accused is keyed by the act's subject key (any character of the account); the moderator by moderation's actor id; the
  jury pool by identity path, asked `CompactApi.inJuryPool` of each connected body at a contest
  (`PlayerApi.connectedAvatars`) and of the entering body at entry.
- **D8 — One vote per account is a unique `(poll, voter)` ballot, and the voter is a salted hash.** ⚠ *The hash is
  superseded by D29 (the ballot stores the account; secrecy is the projection's).*
  `voter = sha256(poll.salt + ':' + userId)`; a second vote replaces the row. No static returns a ballot or a voter;
  totals are derived from ballots while open (shown only for an ordinary poll) and **written to `Poll.totals` at close,
  when the ballots are deleted** (*only totals are recorded*). A guest has no account and is refused. The hash keeps a
  casual database read from naming a voter; it is not a defense against the operator, and the plan does not claim one.
- **D9 — Open appeals are adopted on the court's first use, not at boot.** `CourtLogic` runs `adoptAppeals()` once per
  process before any read: for each `appeal` row with no case (`fromAppeal`), a case is filed on its act — `contested`
  with the appeal's note as the statement when the act is still in force (a judge's own sentence included: the person
  asked before the door changed), `lapsed` when it is not. Idempotent by the `(matter, entry)` index. No boot entry, no
  deploy script to forget.
  ⚠ Withdrawn at finalize (with D20, D21): dropped at finalize: the platform was not live; adopting appeals as contested cases would have published people who filed under the seats-only appeal. `adoptAppeals`, `ModerationApi.appeals` and `Case.fromAppeal` are
  deleted; old appeal rows stay in the record, unread.
- **D10 — Who may open a poll is decided in `PollLogic`**, never by a validator on the view: the sheet admits two kinds
  of opener and a validator can state only one. The host is `StreamApi.programGate(actor) === 'ok'`, and at launch nobody else asks
  (G2); the gate stays in the logic so the later seat is one more leg there, not a second validator.
- **D11 — The overlay learns of the court by three events at the mud→backend boundary** (P17 below): the verdict line
  is `stream-event kind:'verdict'` carrying a line the server worded from a reason row; Court Day and polls are world
  facts on `stream-state`, pulled by the feed at connect and re-pulled on a *changed* poke.
- **D12 — The reversal rate is derived on read from `court_cases`**: per seat label, *acts taken to court* = every case
  on that seat's acts (any state), *reversed or changed* = decided `lifted` or `varied`. The log's outcome lines are the
  `court` rows in the moderation log's own cursor; the rates are a second anonymous read
  (`GET /api/moderation/rates`), so the frozen `PublicModerationRow[]` response keeps its shape.
- **D13 — Categories**: `court` is `civics` (courts-slate Part 5 rules it: the fiction's court later is the same verb);
  `poll` is `stream` (go-live § 12; its openers are the show's). ⚠ **Revised at review (2026-12-04):** `poll` is
  `social` — a general-purpose feature the show uses, not the show's; `poll ask` stays host-only until votes become a
  surface on a Subject (separation-of-powers-slate § 7u). `poll ask` now asks moderation's admission question of the
  question and answers (D19 — durable text others read), which it had missed.
- **D14 — The drive is written per wave and run once, at code-complete (W5)** (the orchestrator, W0): a cold boot here
  costs 15–27 minutes, so each wave adds its steps to `court.dirty.wire.test.ts` and typechecks it, and W5 runs the
  whole file once (B2: every checkpoint made to fail once then). A wave's acceptance line below is therefore *written
  and typechecked*, not *green*, until W5.
- **D15 — A ballot is a keyed upsert; a poll's end is stamped before it is counted** (W1). The `(poll, voter)` write is
  `PersistApi.saveMany` keyed on both fields, so a second vote updates the row; two racing first votes both try to
  insert and the unique index refuses one (`E11000`), which `PollLogic` retries once as the update — the race resolves
  to one row, and any other error is thrown. `end` saves `closedAt` first, then counts and deletes the ballots; a vote
  that re-reads the poll closed after writing deletes its own ballot and is refused.
- **D16 — A notice is told at once only to a body someone is signed in to read** (W2). The court's at-once delivery
  (filed, plea, contest, verdict, lapse, jury) intersects the account's bodies with `PlayerApi.connectedAvatars()` —
  hiring's rule (`liveBodyOf`). W0 used every body in the world, so a body held after its connection dropped was
  *told* and marked, and the person never read it (step 7's *signed out first* would have failed).
- **D17 — `owedNotices(accountKey, playerId)`, not `(accountKey, identityPath)`** (W2): the moderator of record is
  moderation's `actorPlayerId`, a playerId; the jury mark is the body's identity path, read off the body that
  playerId names. Gated to a moderated avatar asking for its own account and character, or the `Login`.
  `Login.enter` reads it only in the barred branch (an account ban): any other sign-in reaches `Avatar.enter`, which
  reads it there.
- **D18 — The court words lengths in days at most** (W2): the transcript reads *14 days* and *varied to 7 days* where
  moderation's own lines say *2 weeks*, so `CourtLogic.spanWords` is the court's wording and keeps no `week` unit — not
  a copy of `Sanction`'s (W0 follow-up 3: none reachable through the Api says days).
- **D19 — Every court-entered length is a `sentence`** (W2): a plea, an uphold and a vary write `change.class:
  'sentence'` without `classify` — the court entered it, which is what a sentence is. A vary keeps the act's own
  level; only an uphold or a plea carries a proposal's `--account`/`--network` level.
- **D20 — An adopted appeal cuts no evidence and tells nobody of an old lapse** (W2, D9): adoption runs as whoever
  first read the court, whose delivered lines are not the case's; an appeal of an act that has ended is recorded
  `lapsed` with its marks set (history, not news). `ModerationApi.appeals()` (gated to `CourtLogic`) is the read
  adoption needs — the one static beyond the plan's surface table.

- **D21 — The rate is a pure read, but adopts the old appeals first** (W3). `reversalRates` lapses nothing (a lapse
  moves no count: every case is *taken to court* in any state), so the anonymous web read writes no lapse. It does run
  `adoptAppeals` (D9, once per process): an adopted appeal is an act taken to court, and a rate read before the court's
  first use would leave it out. Each case's seat words come from `ModerationApi.holdFacts` — the folded act's
  `seatLabel()`, the same words the log's court row uses — one read per case.
- **D22 — The web words the rate itself** (W3): `/rates` serves the seat and two counts (a frozen projection), and
  `ModerationLog.tsx` writes *a constable — 12 acts taken to court · 3 reversed or changed* with the row's plural rule
  (*1 act*). The rates list has no heading — the surface gives none.- **D23 — The ticker names the accused only once contested** (W4, G3): a filed case decided on the record reads
  *a player* on the ticker (`COURT · case 9 · a player · …`) — the overlay is public, and nobody contested.
- **D24 — Court Day's statement is the statement's first line, whole** (W4): the server sends it uncut; the overlay's
  row ends in an ellipsis where the lower third runs out (the screen's *"…him…"*), never a server-side cut. A
  verdict's poke is sent on every verdict; the feed re-pushes only when Court Day moved. A vote on a jury's poll emits
  nothing (its tally is hidden — nothing anyone sees moved).
- **D25 — The two panels show at most three rows each** (W4): the lower third is one fixed height; a fourth contested
  case or open poll waits for a row to leave. Weights and turns follow the neighbors (Court Day 2 · 20 s, poll 2 · 18 s).
- **D26 — The walk reads Rodney on a real feed, and Rodney carries test hooks** (W5): `court-day`, `court-day-case`,
  `poll-panel`, `poll-row` and `crawl` are `data-testid`s on Rodney's renderers; the walk pins each panel with `?pin=`.
  Rodney takes its broadcast token from the environment only, so the walk needs `RODNEY_URL` served with
  `VITE_BROADCAST_TOKEN` issued to the founder beforehand (`rodney token` would replace it, so the walk never issues
  one); without `RODNEY_URL` the overlay half is skipped and said.
- **D27 — Court Day and the polls are told locally; only the verdict is an event** (review, 2026-12-04; the owner:
  *"anytime you add global events I question it … We generally favor local notification over global"*, and *"leave
  court verdict that was actually the one I thought would be global"*). `Events.CourtDayChanged` and
  `Events.PollChanged` are removed: the court and the poll logic ask the host's body to `republishShow()` (a new
  `BroadcastMixin` member — the body owns its show), which re-emits the existing `StreamShowChanged` with
  `factsMoved: true`; the feed then re-reads `CourtApi.courtDay(host)` and `PollApi.onAir(host)` for that host alone.
  Court Day moved from every overlay to **the overlay of a host who holds the court** (in the jury pool), as the
  jury's poll already was (G5). Supersedes D11's two pokes and the P17 table's last two rows.
- **D28 — `CitizenMixin`: membership in the Compact, on the agent** (review, 2026-12-04; the owner: *"citizenmixin"*,
  *"move it all"*, *"I almost feel like citizen and moderated could be one mixin"*). `ModeratedMixin` is merged into
  and renamed `CitizenMixin` (`lib/governance/Citizen.ts`; `isModerated` → `isCitizen`, `Mixins.Moderated` →
  `Mixins.Citizen`): one host (`Avatar`), one reason — the account's duties under the realm's moderation and its
  rights to the realm's institutions. The verbs `court`, `office`, `committee`, `mod`, `conduct` and `government`
  moved onto it from `PersonaMixin` (the claimed self-narrative; and on every `Character`, NPCs included). Membership
  is the agent's, not the place's: it holds in a cell, at the sign-in screen, in any epoch. The fiction's
  jurisdictions are slated to reach players through each locality's app (locality-app-slate).
- **D29 — One substrate for every vote: `Vote` and `Ballot`, secret or public** (review, 2026-12-04; the owner: *"I
  just want one solution for everything … as long as we have room for both secret and not secret ballots"*). The
  show's polls, the court's advisory jury, and later the legislature's one-per-member votes and floor votes are one
  record: `lib/poll/` → `lib/vote/` (`Poll` → `Vote`, `Ballot`), `polls` → `votes`, `poll_ballots` → `ballots`
  (still 55 collections), `PollApi`/`PollLogic` → `VoteApi`/`VoteLogic` (`/platform/idea/api/vote`). *Poll* stays
  the player's word only: the `poll` verb, its view, controllers, `poll-*` rows and the projection types (`PollRow`,
  `PollTotals`, `StreamPoll`) are unchanged, and no output line moved. **The ballot stores the voter's identity**
  (`account:<userId>`, as moderation writes it; `(vote, voter)` unique) and **secrecy is enforced by the
  projection**: a new `Vote.secret` (true on every vote today) means no static, return value, log line or projection
  ever names a voter — supersedes D8's salted hash (salt and hashing dropped; `crypto` left the logic). `jury` +
  `case` became `about` (the key of what owns the vote, `court:case:<n>`; non-null → its owner ends it, `poll end`
  refuses with the same row, the case derived from `about`) and `tallyWhileOpen` (false for a jury); `PollRow.jury`
  / `StreamPoll.jury` are derived from `about` being a court case. The retention rule (totals at close, ballots
  deleted) is the rule for a vote **closed by an act**. **Attach points, not fields** (each would hold one value on
  every row — P2's mirror): who may vote (any account · Compact members · a standing floor), how a ballot weighs (one
  each · standing × conviction — `ConvictionApi`'s `positions`, the second vote store, folded in by the legislature
  build), when it ends (by an act · continuous, which keeps its ballots); and a read of who voted how on a vote
  that is not secret. See votes.md.

---

## ⭐⭐ Host placement

| new thing | host | what that claims | the two tests |
|---|---|---|---|
| `Case` fields | the `Case` record only | nothing about any world object | no guard; no field is empty on most rows except `proposal`/`statement`/`poll`/`verdict`, each null exactly while its stage has not happened — a lifecycle, not a quiet no |
| `court` on a moderation row; `change.class`/`.level` | `ModerationEvent` | a row may be the court's entry | discriminated by `kind`, as `setting`/`held`/`resolution` already are |
| mutable class, level, node | `Sanction` | every act's class may be re-read after a court entry | every reader already calls `classOf()`/`level()`/`node()`; none caches across a fold (the registry re-warms on `refreshSubject`) |
| the owed-notice call | `Avatar.enter`, `Login.enter` | every signing-in player is asked once | most answer *nothing owed* — as hiring's and moderation's do; it is a read at a door, not a capability on a class. **No mixin and no class gains a member**, so nothing is claimed for NPCs, things or places |
| the jury-pool question | `CourtLogic.decide`, the contest notice | — | asked of the actor; no host carries a *juror* flag |
| the opener gate | `PollLogic.open` | — | not on `EmployedMixin` or `BroadcastHost` (every Character composes the first; one seat would answer yes — the !755 `moderationGrants()` lesson) |
| `host`, `jury`, `case` | `Poll` | a poll may be the court's | `case` is null on ordinary polls and `host` null on jury polls: two kinds of one record, told apart by `jury` |

⛔ For the owner's eye (never the plan's to accept): none of the above puts a default-*no* on a population of world
objects. The one population-wide act is the entry read, three per sign-in after this build (C4).

---

## Convention conformance

Checked against `CLAUDE.md` and the gate scripts on 2026-12-03.

- **`props:`/`cast:`, Locations, the five axes** — no world content, no place, no cast. Everything is `/platform`
  (kernel classes, views, reasons, the panel rows); the realm's court is the jurisdiction path `/compact`.
- **Module categories** — Api (`api/court.ts`, `api/poll.ts`), logic singleton (`platform/idea/api/CourtLogic.ts`,
  `PollLogic.ts`, `extends ApiLogic`, methods gated `FromModule('/api/court#CourtApi')` etc.), record classes
  (`lib/court/Case.ts`, `lib/poll/Poll.ts`, `lib/poll/Ballot.ts` — the `Hire` category), controllers, command YAML.
  ⚠ **Two new subsystem folders, `lib/court/` and `lib/poll/`** — the convention's *propose a new subsystem folder*;
  registered here for the owner. No free helper, no new category, no `eslint-disable`.
- **Module scope declares** — both Apis end with `SecurityApi.decorateApiClass`; counters and the adopt-once flag are
  the logic singletons' own fields, seeded on first use.
- **Imports** — `crypto` is imported only in `PollLogic` (`platform/idea/api/**` may import outside the mud).
- **Verbs on objects / Api orchestrates** — no `XApi.verb(host, …)`; statics take numbers and words.
- **Member privacy** — `#` in the two Apis' statics where needed; TypeScript modifiers in the logic and records
  (persistent fields are public).
- **Person keys** — a person is `getIdentityPath()` (`toldJury`, `Poll.opener`); an account is the `User` id
  (`account:<userId>` as moderation writes it; the ballot's hash input). Never `getTemplatePath()`.
- **P3 refuse / skip / throw** — every *no* is a `Refusal` with a reason row; a missing record connection throws (as
  `requireRecord`); a poll or case not found is a refusal, never an empty success; `owedNotices` that cannot read
  logs and leaves the marks unset (told at the next entry), as hiring's.
- **P4 no duck typing** — kernel only; `MixinApi.isModerated`, `PlayerApi.isAvatarStuff`; no `?.()`, no structural cast.
- **P5 the logic decides** — the opener gate, the accused check, the case-or-entry parse, the answer count, the
  lapse: all in the logic. Controllers hold no `if` on a domain fact.
- **P6 persistence per content** — three records, each `keep` across the reset by a stated purpose; the counters are
  caches of the top row; no `Map` is the truth of anything (a live-tally cache, if the build adds one, is rebuilt from
  ballots).
- **P7 load on use** — no boot entry; nothing is warmed; appeals are adopted on first court use; the feed pulls Court
  Day and polls at an overlay's connect.
- **P17** — below, per event.
- **P18** — no content line is deleted for equaling a default.
- **P19** — `Case` copies `Hire`'s shape (one mutable row with states and told marks) because the reason holds: a
  decision record read by two parties with once-told notices. `Poll`/`Ballot` split because votes are concurrent
  (the rubric's test 2), not because anything else splits.

**P17, per event**

| event | who listens | who could hold the thing | scope |
|---|---|---|---|
| `Events.CourtVerdict` (emitted only by `CourtLogic.decide`) | `BroadcastFeed` | the realm — a verdict of the realm's court is public | every overlay socket, exactly as `new-player`; no game client, no room, no channel is sent anything (the parties are told by their own notices) |
| `Events.CourtDayChanged` (only `CourtLogic`: contest, verdict, lapse) | `BroadcastFeed` | the realm | a payload-less poke; the feed re-reads `CourtApi.courtDay()` and re-pushes |
| `Events.PollChanged { host }` (only `PollLogic`: ask, vote, end) | `BroadcastFeed` | an ordinary poll: its host's overlays; a jury poll: the overlays of hosts in the jury pool | the feed re-pushes only that host's sockets when `host` is set, and for a jury poll (`host` null) only the sockets whose player `CompactApi.inJuryPool` answers for (G5) |

No pleaded case and no filing emits anything: a plea *"stays in the unnamed log"* and reaches no overlay.

**Lint gates this build must pass:** `lint:subcommand-words` (49, unchanged), `lint:one-word`, `lint:command-views`,
`lint:view-keys`, `lint:verb-collisions`, `lint:institution-verbs`, `lint:controller-decisions`,
`lint:controller-mutations`, `lint:controller-functions`, `lint:controller-gates`, `lint:reason-rows`,
`lint:schema`, `lint:object-verbs`, `lint:thin-forwarder`, `lint:whole-table`, `lint:person-keys`, `lint:boot-entries`,
`lint:module-scope`, `lint:imports`, `lint:silent-catch`, `lint:floating-promises`, `lint:duck-typing`,
`lint:data-ideas`, `lint:document-kinds`, `lint:drive-scripts`, `lint:test-bootstrap`, `lint:envelope`,
`lint:closed-vocabularies` — and the whole family at code-complete.

---

## Waves

Each ends at a commit and leaves the game working. The wire drive file is born in W0 and grows a wave at a time
(the moderation build's *"landed so far"* header).

### W0 — the case and the record (file · docket · case · lapse)

**Goal:** a moderator files a case in the act that holds; anyone reads the docket and a case; a case whose hold ends
lapses on the record. Implements D1–D6 and rulings G1, G3, G4.

- `lib/court/Case.ts`, `schema/court_cases.yaml`, `pnpm gen:schema`.
- `api/court.ts` + `platform/idea/api/CourtLogic.ts`: `file`, `docket`, `caseOf`, the reconcile (D6), the projection
  (G3: *a player* until contested, the name always to the accused, the filing moderator and the jury pool; G4:
  private lines to the accused and the jury pool only; *no line cited* when the act recorded none).
- Moderation: `ModerationEventKind` + `'court'`, the `court` field, `change.class`/`.level`, `{ court }` seat ref;
  `Sanction` folds `court` rows and a wide level; `ModerationApi.holdFacts`, `.enterCourt`; `ActRequest.propose` →
  `actImpl` parses it (`parseDurationImpl`), applies D4, records the hold, calls `CourtApi.file`, returns
  `ActAnswer.case`; `LOGGED` + `'court'` and the log's line for one.
- `PlayerApi.avatarsOfUser`; `liveBodiesOf` uses it.
- Content: `mod.yaml` (`--propose` on `mute`, `ban`; help), `civics/court.yaml` (bare + `case`),
  `CourtDocketController`, `CourtCaseController`; `Persona` affords `court.yaml`; reason rows (`court-filed`,
  `court-no-cases`, `court-no-such-case`, the docket and case lines, `court-lapsed-log`).
- Tests: `Sanction` fold (class, level → realm node, lift, lapse row changes nothing); `enterCourt` (door refusal after
  an account-level entry; addresses held after a network one); `classify` unchanged for a judge's direct act; `file`
  (one case per entry; a mode, a delete, an eject, another account's entry refused); the non-party projection;
  reconcile under the sanction clock.
- **Acceptance:** drive steps 1, 2, 14 and the lapse half of 9 pass in `court.dirty.wire.test.ts`.
- **Commit:** `feat(court): the case — filed in the act that holds, read on the docket, lapsed on the record`.

**✅ done (W0).** The case record, `CourtApi.file`/`docket`/`caseOf`, the lapse on read, `--propose` on `mod mute|ban`,
the court's `court` row folded by `Sanction` (class, level → realm node), `holdFacts`/`enterCourt`, `avatarsOfUser`;
drive steps 1, 2, 14 and 9's lapse half written (D14), not run. Beyond the plan: `holdFacts(entry, { evidence })` cuts
evidence only at filing; `caseOf` takes the typed word (a non-number is refused in the logic); `file` on an entry that
has a case answers that case (D5's rule), and refuses anything but a hold in force with `court-not-your-hold` (its row
landed here, not W2); `file` returns the proposal's words for the seat's second line, and `CourtLogic` keeps a private
copy of `Sanction`'s span words (a static on `Sanction` would raise `lint:lib-statics`); the filed and lapsed notices
are delivered **at once** to live bodies here (step 2 needs it) — the owed-at-sign-in read stays W2's; `court` joins
`SLEEP_MIND_VERBS` (civics is not sleep-exempt; `office`/`government`/`title` are there); a `CourtControllerBase`
words a multi-line answer row by row. Unknown case → the shipped `no-such-name` row (*There is no case called '9'.*)
— the transcript has no line for it.

### W1 — polls

**Goal:** the sheet's four `poll` acts for ordinary polls; one vote per account; a secret ballot. Implements D8, D10,
D13 and rulings G2, G6, and the rename.

- `lib/poll/Poll.ts`, `lib/poll/Ballot.ts`, two schema docs, `gen:schema`.
- `api/poll.ts` + `PollLogic.ts`: `list`, `one`, `ask` (2–6 answers; the host gate), `vote` (an account; replace
  until it ends), `end` (who asked it; totals written, ballots deleted), `askFor`/`endFor`/`totalsOf` for the clerk.
- `stream/poll.yaml` (bare with an optional number, `ask`, `vote`, `end`), the four controllers, `Persona` affordance, reason rows (`poll-voted`, `poll-closed`,
  `poll-needs-two-answers`, `poll-none-open`, and the rest of the requirements' transcript: asked, ended, one poll
  open and closed, not the host, seven answers, no such answer, a guest, not yours to end, the court's poll, no such
  poll). `check-subcommand-words.ts` is not touched.
- Tests: one vote per account across two characters of one account; a changed vote; a guest refused; hidden tallies
  never leave `PollLogic` for an open jury poll (a property test over `list`, `onAir`, `totalsOf`); ballots gone after
  close; a duplicate-key race resolves to one ballot.
- **Acceptance:** drive steps 11 and 12, and the poll refusal of step 10.
- **Commit:** `feat(poll): polls — one vote per account, a secret ballot, the host opens`.

**✅ done (W1).** `Poll`/`Ballot` (`polls`, `poll_ballots`), `PollApi`/`PollLogic` (`list`, `one`, `ask`, `vote`, `end`;
`askFor`/`endFor`/`totalsOf` gated to `CourtLogic`), `stream/poll.yaml` (bare + `fallthrough` for `poll <#>`), four
controllers, 16 reason rows each asserted against the transcript; drive steps 11, 12 and step 10's poll half written
(D14), not run. Beyond the plan: a vote is a **keyed upsert** (`toBatchWrite({ key: ['poll','voter'] })` +
`PersistApi.saveMany`), and a duplicate key from two racing first votes is retried once as the update (any other error
thrown); `end` stamps `closedAt` before counting, and a vote that lands after the stamp deletes its own ballot and is
refused `poll-closed` (D15). `PollRow` carries words (`choices`, `tally`, `numbered`) and `state`, as `DocketRow` does;
the logic tokenizes the greedy `answers` with `CommandLineApi.parsePipeline` so `"new mill"` is one answer.
`CourtControllerBase.sayLines` moved up to `CommandController.sayRows` (+ `ReasonLine`), the base deleted. Reused
lines, no new words: `poll end` on a closed poll and `poll vote` on one both say *Poll N is closed.*; a closed jury
poll reads the closed shape. `onAir` and `Events.PollChanged` are W4's.

### W2 — plead, contest, decide; the jury; the notices; the appeal retires

**Goal:** the accused accepts or contests; the jury pool decides; everyone owed a word is told once; `conduct appeal`
is gone. Implements D2, D3, D5, D7, D9; C2.

- `CourtLogic`: `plead`, `contest` (case or `--entry`; files a plain hold's case; opens the jury poll through
  `PollApi.askFor`), `decide` (`CompactApi.inJuryPool`; `uphold` · `lift` · `vary <duration>`;
  `ModerationApi.enterCourt`; closes the jury poll; advice on the verdict), `owedNotices`, the at-once delivery,
  `adoptAppeals`.
- `court.yaml` gains `plead`, `contest`, `decide`; three controllers; `court.yaml` on `Login`'s allowlist;
  `Avatar.enter` and `Login.enter` print `CourtApi.owedNotices`.
- Retire the appeal (the *Retired* list); `ModerationApi.file` → `report`; `mod.yaml`/`conduct.yaml` help; the four
  hold-notice rows' last sentence and the conduct code's (G7); the moderation wire file's appeal steps become a contest.
- Reason rows: the transcript's lines verbatim (`court-contested`, `court-contested-entry`, `court-pleaded`,
  `court-decided`, `court-notice-filed`, `court-notice-decided`, `court-notice-lapsed`, `court-only-jury`,
  `court-not-yours`, `court-already-contested`, `court-already-decided`, `court-not-your-hold`) and the rest of the
  requirements' transcript (the moderator's three notices, the jury pool's, no statement, vary with no duration).
- Tests: each refusal; plea enters the proposal with no poll; vary/uphold/lift through the fold; a no-show decided on
  the record (a `filed` case decided); told-once marks (online, offline, at the door); adoption (in force → contested;
  ended → lapsed; twice → once).
- **Acceptance:** drive steps 3, 4, 5, 7, 8, 9, 10, 15's court half; `hiring.dirty` and
  `moderation-go-live.dirty` wire files green.
- **Commit:** `feat(court): plead, contest, decide — and the appeal retires into the court`.

**✅ done (W2 — `55d797e1b2` + `fb720c60cd`; the first carried only the deletions).** `CourtApi.plead`/`contest`/`decide`/`owedNotices`, the jury poll opened at contest and closed at a
verdict or a lapse, the at-once delivery (to signed-in bodies — D16), `adoptAppeals` on first use; `court plead |
contest | decide` + three controllers; `court.yaml` on `Login`'s allowlist; `Avatar.enter` + `Login.enter` (barred
branch) read the notices. The appeal is gone (`ModerationApi.file` → `report`, the queue's appeal fields, the
controller, four rows); the hold notices and the conduct code say *contest it in the court*. Beyond the plan: D16–D20;
`<your statement>` in a row must be `&lt;…&gt;` (W0's filed notice lost it to the MML parser — fixed); the verdict word
goes through `GrammarApi.nameAmong` (`lint:hand-matchers`). Drive steps 3, 4, 5, 7, 8, 10, 15 (court half) written and
step 9 made contested (D14); `hiring.dirty`/`moderation-go-live.dirty` typechecked, not run.

### W3 — the public log: outcomes and reversal rates

**Goal:** `conduct log` and the web log show the court's outcomes by seat and each seat's reversal rate, never the
accused. Implements D12.

- `CourtApi.reversalRates`; `ConductLogController` prints the rates under the log; `GET /api/moderation/rates`
  (anonymous, unknown query keys a 400, frozen projection) in `backend/ModerationRoutes.ts`; `PublicSeatRate` and
  `PublicModerationRow.act` gaining `court` in `packages/types`; `ModerationLog.tsx` renders both.
- Tests: the projection property test extended to `court` rows and the rates (no `subjectKey`, `playerId`, handle or
  statement can appear); route tests.
- **Acceptance:** drive steps 6 (log half), 17.
- **Commit:** `feat(court): the public log shows the court's outcomes and each seat's reversal rate`.

**✅ done (W3 — `1e156402f3`).** `CourtApi.reversalRates()` → `SeatRate[]` (`{seat, taken, reversed}`, busiest seat
first); `conduct log` words it under the log by the `court-seat-rate` row (`conduct mine` shows none);
`GET /api/moderation/rates` (any query key a 400); `LogRow.court` / `PublicModerationRow.court` = `{case, outcome}`
on a court row, null elsewhere; `PublicSeatRate`; `ModerationLog.tsx` lists the rates under the log. Drive step 6's
log half and step 17 written (D14), not run — the rate is a running total, so the drive reads a baseline in
`beforeAll`. Beyond the plan: D21, D22; `CommandController.sayRows` takes an optional `lead`.

### W4 — the overlay: Court Day, the poll, the verdict line

**Goal:** contested cases and open polls show on the stream; each verdict reaches the ticker by handle. Implements D11;
Ruling G5.

- `lib/events.ts` (three events); `CourtLogic`/`PollLogic` emit; `CourtApi.courtDay`, `PollApi.onAir`.
- `packages/types`: `StreamEventEnvelope` a union by `kind` (`verdict` carries `line`); `StreamCourtDay`, `StreamPoll`;
  `StreamShow.court`, `.polls`; `STREAM_PANEL_WHENS` + `court`, `poll`.
- `BroadcastFeed`: pull at `addConnection`, re-pull on the pokes, the verdict fan-out; tests.
- Content: `lower-third-panels/court-day.yaml` (`when: court`), `poll.yaml` (`when: poll`); reason row
  `court-verdict-ticker`.
- Rodney: `show/wire.ts`, `useStreamState` (verdict → crawl), `useShow` (`court`, `polls` on `Show`), `panels.tsx`
  (`court-day` and `poll` renderers, `WHEN.court`, `WHEN.poll`), `?mock` data.
- **Acceptance:** drive steps 6 (ticker half) and 13 on the feed in the wire file; `broadcast-ready` and
  `stream-arrival` wire files green.
- **Commit:** `feat(court): Court Day and polls on the overlay, the verdict on the ticker`.

**✅ done (W4 — `b5b5623187`).** `Events.CourtVerdict`/`CourtDayChanged` (only `CourtLogic`) and `PollChanged { host }`
(only `PollLogic`), each gated by module id (`<module>#<Class>` — a named export); `CourtApi.courtDay()`,
`PollApi.onAir(host)`; the union `StreamEventEnvelope`, `StreamCourtDay`/`StreamCourtCase`, `StreamPoll`,
`StreamShow.court`/`.polls`; the feed pulls both at connect and re-pulls on the pokes; Rodney's `feedWith` fold, the
`court-day`/`poll` renderers. Step 13 and step 6's ticker half written (D14), not run. Beyond the plan: D23–D25;
Rodney had no test runner — it gained `vitest` + `jsdom` (devDependencies) and `vitest.config.ts` (the
`virtual:repo-stats` module stubbed). ⚠ In this shell `NODE_OPTIONS` carries VS Code's js-debug bootloader, which
hangs every `tsx` script (`lint:*`, `test:near`) at 0% CPU: run them with `NODE_OPTIONS=`.

### W5 — the drive, the walk, help and docs

- Complete `packages/wire/tests/court.dirty.wire.test.ts` (steps 15, 16; every checkpoint made to fail once — B2).
- `e2e/tests/court-walk.spec.ts`: a contested case in the client; Rodney's Court Day panel; a poll vote; a verdict on
  the ticker.
- Help: `court`, `poll`, `mod`, `conduct` read end to end against the sheet (R7).
- Docs: new `docs/subsystems/court.md` and `polls.md` (now `votes.md`, D29); `moderation.md` (the appeal, the queue, *Not built*),
  `governance.md` (the pool's second asker), `livestream.md`/`streaming.md` (the two rows, the event), api-normalization
  Part 8 (C6). The `CLAUDE.md` map lines are the sweep's.
- **Commit:** `test(court): the drive and the walk` — then the full suite, once, and the MR.

**✅ done (W5 — `99ff2b062c`).** All 17 blocking steps are driven in `court.dirty.wire.test.ts` (each `it` named by its
step), typechecked, not run (D14 — the orchestrator runs it). Step 16 sets up its own open contested case (Dee), a
lapsed case with the clock left moved, and a notice owed to a signed-out Eve, and proves the secret votes survived by
the verdict's advice after the restart. B2 tightening: Dee linked; step 7's *no verdict line* checked against step 8's
lift arriving on the ticker; `mod eject --propose` must be refused as an unknown option; the no-statement,
vary-with-no-duration and court's-poll lines driven on open cases. The walk (`e2e/tests/court-walk.spec.ts`) needs
Rodney started with a broadcast token the founder issued (D26). Docs: `court.md`, `polls.md` (now `votes.md`), moderation, connection,
governance, livestream, api-normalization § 8.8; `streaming.md` untouched (it owns watch/tune, not panels).

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| file a case | `mod mute\|ban --propose` | `mod.yaml` already on `Persona` | `court_cases` row; the act row | `CourtLogic` singleton on first call | `propose` is an optional string — absent means no case (no silent default) |
| docket / case | `court`, `court case` | `civics/court.yaml` added to `Persona.commandContributions` **and** `Login`'s | `Case.find` by state / `n` | on use | `case` required string; a non-number is `court-no-such-case` |
| plead / contest | `court plead`, `court contest` | same view; works for a `Login` (no `requiresAvatar`) | `holdFacts.mine` | on use | `words` required greedy; an empty statement is refused (the requirements' line) |
| decide | `court decide` | same view | `CompactApi.inJuryPool` | `OfficeRegistry` (manifest-warmed, shipped) | `verdict` a closed word; `vary` without a duration refused (`moderation-needs-duration`, shipped) |
| told once | — | `Avatar.enter`, `Login.enter` | told marks | the two indexes on `respondentKey`, `moderator` | — |
| polls | `poll …` | `stream/poll.yaml` on `Persona` | `polls`, `poll_ballots` | on use | `vote` carries `requiresAvatar`; answers counted in the logic |
| jury poll | — (the clerk) | `PollApi.askFor`, gated to `CourtLogic` | `Poll.case` ↔ `Case.poll` (authored both ways at the contest) | on use | — |
| log + rates | `conduct log`; `?moderation` | shipped | `court` rows; `court_cases` | on use | route: unknown query key → 400 |
| Court Day / poll panel | — | the two `lower-third-panel` rows (**installed by the platform pack** — a missing row is a panel that never shows) | `StreamShow.court` / `.polls` | pulled at overlay connect | `when:` must be in `STREAM_PANEL_WHENS` or the installer fails the pack |
| verdict line | — | `Events.CourtVerdict` → `BroadcastFeed.ensureSubscribed` | reason row `court-verdict-ticker` | — | Rodney ignores a `stream-event` kind it does not know — W4 adds the branch **and** a test that fails without it |

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| a moderator asks for a sentence in the act that holds; the accused is told and can accept or contest | W0, W2 |
| an accepted proposal becomes the sentence with no hearing; a contested one waits for the jury pool, which upholds, lifts or varies | W2 |
| anyone held can contest the hold; no appeal that nobody can decide | W2 (an eject is not a hold — G1) |
| a case whose hold ends undecided lapses, on the record | W0 (W2 for the poll and the notices) |
| each seat's reversal rate is public; the accused never named in the log; a contested case named by handle on the docket | W3, W0 |
| every contested case has an advisory jury poll — one vote per account, secret, hidden until close — shown beside the verdict | W1, W2 |
| the host runs ordinary polls with live tallies, and anyone reads a poll's totals after it ends | W1 |
| a public case shows only public evidence; private lines are read by the accused and the jury pool alone | W0 |
| Court Day shows on the stream while cases are contested; every verdict reaches the ticker | W4 |
| after a restart, cases, statements, verdicts, lapses, polls, votes and owed notices are as they were | W0–W2 by construction; proved W5 step 16 |

Unmapped: nothing.

---

## Test & gate strategy

**Unit** (vitest, beside the source, `test-bootstrap` imported): the fold; `classify` + `enterCourt`; every refusal;
the projections (non-party, public log, rates, overlay) as property tests that no person-identifying field escapes;
ballot uniqueness and deletion; told-once marks; adoption; the feed's fan-out.

**The blocking drive** — `packages/wire/tests/court.dirty.wire.test.ts` (*dirty*: it writes the record). All 17 steps
are blocking; there is no soak drive.

| step | pace | note |
|---|---|---|
| 1–8, 10–15, 17 | instant | step 12 is the non-host's refusals; step 13 needs a second host's overlay socket (it shows neither poll);
 step 13 and the ticker half of 6 read the overlay feed as `broadcast-ready.wire.test.ts` does; step 17 is an anonymous `fetch` of the two routes |
| 9 | **staged** | twin of *a hold's natural end*: `testharness sanction-clock <dur>` (shipped; kept across a restart), then `court` — the read reconciles. `clear` in `afterAll`, as the moderation file does |
| 16 | **staged** | `restartWorld()`. Budget the step at **40 minutes** (cold boots here ran 15–27 minutes under load; a shutdown's saves near 300 s) and run with `WIRE_BOOT_TIMEOUT` raised to match. Set up every fact first — an open contested case, a decided one, a lapsed one (the clock offset still applied), an open poll with votes, a closed jury poll, one notice owed to a signed-out accused |

Prompts: none are added. The shipped ban confirm sends `prompt-dismissed` frames the helper must not read as lines.

**The walk** — `e2e/tests/court-walk.spec.ts`, once at code-complete: vite on **5173** (CORS), Rodney behind
`RODNEY_URL`, waits on `data-testid` hooks (`prompt-question` for the ban confirm if the walk bans at account level).

**Gates per wave:** `pnpm test:near`, the touched packages' vitest, and the gates the wave moved (listed above).
`pnpm test` runs at code-complete and at `/finalize` only.

---

## Risks & opens

- **The fold now changes class, level and node.** Every `Sanction` reader is in the census; the level change has no
  drive step. If a reader turns out to cache a level (the registry's per-subject cache is re-warmed by
  `refreshSubject`; the *door* reads the record), stop and re-plan W0 rather than patch the reader.
- **Reconcile-on-read (D6)** leaves the Court Day panel showing a case whose hold just ended until the next court read
  or push. The feed re-reads on every poke and at every connect; if the walk shows a stale row for long, the fix is a
  read on the feed's existing re-push (login/logout), not a timer.
- **The mutual call between `CourtLogic` and `ModerationLogic`** rides Api modules that import their logic classes; the
  `Moderation ↔ Stream` pair shows the cycle loads. If module order bites, `api/court.ts` resolves its logic lazily
  exactly as `api/moderation.ts:441` does — do not merge the two logics.
- **A duplicate-key save.** `Document.save` on a unique `(poll, voter)` clash must surface as an error the logic turns
  into an update; verify what `save` throws before writing `vote`.
- **Twitch.** A hold entered `--twitch` timed the chatter out on Twitch for the hold's length; a verdict does not touch
  Twitch. Named, not built.
- **An unlinked relay chatter** can be the accused of a `--propose` case and can neither plead nor contest (no
  account); the case lapses. Left as it falls.
- **Stop and ask, do not guess:** any output line the requirements' transcript does not give; any wish to add a setting; a second ceiling rise.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| the pool beyond one, panels, recusal | `CompactApi.inJuryPool`'s body; `Case.verdict.by` is already one juror's identity | courts-slate |
| a second matter, the fiction's courts, filing at a courthouse | `Case.matter`, `Case.court`; `CourtLogic`'s calls into `ModerationApi` are the `Matter` protocol's future cut | courts-slate |
| appeal from a verdict | a `decided` case is terminal | courts-slate § appeal |
| a binding jury | `Case.verdict.advice` beside the verdict | moderation-slate § 14a |
| voting from chat; the ticker in general | `PollApi.vote` keyed by account; `stream-event` union | go-live-slate §§ 2, 3 |
| one *owed to this person* read | the three calls in `Avatar.enter` | api-normalization-slate § 8.7 |
| a timer for lapses | D6 | not slated — only if the owner wants "at once" to mean the second the hold ends |

---

## Critical files

Read first, in this order:

1. `docs/requirements/court-requirements.md` — the surface; this plan's gaps table.
2. `packages/server/src/mud/platform/idea/api/ModerationLogic.ts` — `append` :426, `mayJudge` :406, `classify` :1554,
   `actImpl` :1598, `amendImpl` :1813, `logOf`/`historyImpl` :1981–2030, `evidenceFrom` :2195, `appealImpl` :2289,
   `queueImpl` :2372, `resolveImpl` :2403.
3. `packages/server/src/mud/lib/moderation/Sanction.ts`, `ModerationEvent.ts`, `Moderated.ts`;
   `packages/server/src/mud/api/moderation.ts`; `packages/server/src/schema/moderation_events.yaml`.
4. `packages/server/src/mud/lib/employment/Hire.ts`, `packages/server/src/schema/hires.yaml`,
   `EmploymentLogic.ts:3220` (`claimHire`) and `:3518` (`owedHiringNotices`); `lib/character/Avatar.ts:1140–1175`;
   `platform/idea/Login.ts:140–235`.
5. `packages/content/platform/content/platform/cmd/system/mod.yaml`, `conduct.yaml`;
   `platform/idea/cmd/system/Mod*Controller.ts`, `Conduct*Controller.ts`; `lib/character/Persona.ts:185–200`.
6. `packages/server/src/backend/BroadcastFeed.ts`, `ModerationRoutes.ts`; `packages/server/src/mud/lib/events.ts`;
   `lib/livestream/LowerThirdPanel.ts`; `StreamLogic.ts:738` (`programGate`); `packages/types/src/index.ts:3440–3670`.
7. `packages/rodney/src/scenes/live/panels.tsx`, `hooks/useStreamState.ts`, `hooks/useShow.ts`, `show/wire.ts`.
8. `packages/server/scripts/check-subcommand-words.ts`; `packages/server/src/mud/api/compact.ts` (`inJuryPool`).
9. `packages/wire/tests/moderation-go-live.dirty.wire.test.ts`, `hiring.dirty.wire.test.ts`,
   `broadcast-ready.wire.test.ts`; `e2e/tests/moderation-go-live-walk.spec.ts`, `broadcast-ready-walk.spec.ts`.
10. `docs/subsystems/moderation.md`, `governance.md` § Offices, not the founder, `livestream.md`, `document-store.md`
    § The rubric, `docs/review-questions.md`.

## Drive record

**Blocking drive — `packages/wire/tests/court.dirty.wire.test.ts`: 17 of 17 steps green** (18 tests) at `70ef816b47`
(2026-12-03, a kept world on 2019; `WIRE_FRAME_TIMEOUT=120000` for the first reads after step 16's restart). Four runs:

1. **First run — 14/18.** It found a **real leak** (step 2): an uncontested case's evidence line named the accused as
   its speaker (`[Help] Bea: …`) to a non-party, against G3; the unit test had asserted the leaky line. Fixed in
   `6cbae76325` (the handle reads *a player* in the evidence wherever the reader reads *a player*). Steps 8, 9: the
   drive compared raw MML (`&lt;your statement&gt;`, which the client decodes) — the drive now decodes as hiring's does.
   Step 17 followed from step 9.
2. A combined run with the sibling files was confounded by their restarts (below).
3. **Court alone — 16/18.** Step 9 asserted step 1's case still open on the docket, but step 5 decides it first (the
   docket rightly read *no open cases*) — a drive bug, fixed in `70ef816b47`. Step 16's first read after the restart
   missed the 30 s frame timeout under load (the boot took 2207 s).
4. **Warm rerun — 18/18.**

**Sibling wire files (the census):** `hiring.dirty` green. `moderation-go-live.dirty` green except step 1 (its frozen
public-row keys lacked W3's `court` — fixed `f060f9dd91`) and steps 3 and 24 (*Messages isn't on your line* —
pre-existing since the Exchange, #206); its contest steps (18, 24 — the appeal's replacement) are green.
`broadcast-ready` green except steps 4–5 (`stream-only` vs `rodney-only`, pre-existing since 2026-11-23, #204).
`stream-arrival`: its restart steps had 15 minutes against a ~29-minute boot here (raised to 40, `31d01bacbe`); on the
rerun both restarts passed and six steps failed on world state these runs left in the shared database — the founder
now carries the broadcast app (the court drive and the walk install it; court is a dirty file for it) and a prior
aborted run's featured program. The court diff touches no arrival or featured-program path (only the barred branch of
`Login.enter`). **Not verified on a clean world** — owed at /finalize, which drops the worktree database first.

**The walk — `e2e/tests/court-walk.spec.ts`: green** (client and Rodney, `RODNEY_URL` set) on its third run; the first
two failed on the walk's own waits (the guild line's real words; `house appoint` reaches only the introduced) — each
proved the waits can fail (B2).

**Full suite:** the first run (63 min) had one failure — the field audit's snapshot listing `Case`, `Poll` and `Ballot`
fields, answered level 0 in its review log (`bc2a7ec381`). Re-run after the fixes: see the MR.

**Soak drive:** none.
