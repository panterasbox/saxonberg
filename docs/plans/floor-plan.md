# The floor — implementation plan

Executes [floor-requirements](../requirements/floor-requirements.md) (agreed 2026-12-10; every planner gap ruled at
`f8b637e9d7`). **Kind:** feature. **Lead end:** kernel (the Compact's legislature), rows in the platform pack, the
client's Govern screen last. It builds the bill and its lifecycle, the per-house count that certifies itself, the PM's
window, a house electing its Speaker, the consumer grant with the other faucets off, and two shared-mechanism changes:
**(a)** the vote substrate gains continuous, standing-weighted counting and the conviction store folds into it;
**(b)** subjects move into the document tree at paths, and forums and chat ride them. Reuse ledger:
[separation-of-powers-slate § Reuse ledger for the plan](../slates/society/separation-of-powers-slate.md) (rows L1–L36).

Sibling in flight: **build-4, the capital faucet** (`origin/build/capital-faucet`). The shared seam is one read,
`InfluenceApi.standingOf(subject, 'capital')` (its plan's D18). This build never waits on that branch (D31).

---

## Product gaps for the owner

**None open from the first pass**: G1–G24 are ruled and recorded in the requirements (*Questions the planner raised*,
*Subjects at paths*, the command sheet's subjects table), and folded in below, each cited where it lands.

**The words are a pre-build deliverable** (G10 · G11 · G14). Every reply, refusal, crawl line and notice the
transcript does not word, and the words a deadline's date prints in, are drafted in one pass and read by the owner
before `/build`. The build writes **no line of its own**: every reason row's text is the transcript's, verbatim, or
that draft's. The lines that need words are listed in the [appendix](#appendix--the-lines-that-need-words), by command
and situation, with no wording.

**Opened by the rulings** — four small ones, listed, not decided; each names the reading the wave is written against,
which is one branch in `FloorLogic` or one row to change:

- **N1 — a crossing that does not hold (G7).** A count certifies at the window's end *only if it still carries then*.
  When it does not: the plan drops that crossing, and the next time the count carries a **new** three-day window
  starts. Say if the window should instead keep running from the first crossing.
- **N2 — three houses before a veto (G7).** *A third house certifying while the bill is with the PM changes nothing.*
  Certification is final, so if the PM then vetoes, all three houses have already carried it. The plan reads that as
  overridden at once. Say if the third house must certify **after** the veto.
- **N3 — when the old version leaves the floor (G9).** `bill amend` is open to any member and a new version needs a
  second like any filing. If the old version left the floor when the new one is **filed**, one member could take any
  bill off the floor. The plan has the old version leave when the new one is **seconded**. Confirm.
- **N4 — a party's chat when its leader changes (G2).** It lives at `/home/<leader>/party`. The plan leaves it where
  it was made until the party disbands. Say if it should move.

Also noted, not a gap: `chat promote` puts the new subject in the promoter's home, which is private by default; the
plan lets the group DM's members read it (D23), since otherwise only the promoter could.

---

## Grounding

Verified 2026-12-10 at `eaabe71684` by opening the files named. Paths are under `packages/server/src/mud/` unless they
start with `packages/` or `docs/`.

**The vote substrate.** `lib/vote/Vote.ts` (collection `votes`, `reset: keep`), `lib/vote/Ballot.ts` (`ballots`,
`reset: keep`), `api/vote.ts` ↔ `platform/idea/api/VoteLogic.ts` (737 lines). A vote has `n`, `question`, `answers`
(2–6), `about`, `tallyWhileOpen`, `secrecy` (`public` · `secret-final` · `secret-changeable`), `opener`, `host`,
`openedAt`, `closedAt`, `totals`. The voter is `account:<userId>` (`voterOfActor`). `countOf` counts rows, one each.
A secret, changeable ballot is keyed by a slip, `slipOf(n, voter)` (`VoteLogic.ts:500`), and sealed at close. Every
vote ends by an act (`end`, `endFor`); none ends at a time. No read names a voter. Callers of `VoteApi`: the four
`poll` controllers (`platform/idea/cmd/social/gathering/poll/`), `CourtLogic` (`askFor` / `endFor` / `totalsOf`),
`StreamLogic` and `backend/BroadcastFeed.ts` (`onAir`), `backend/TestHooks.ts` and `services/auth/TestAuthRoutes.ts`
(the test seams).

**The conviction store.** `api/conviction.ts` ↔ `platform/idea/api/ConvictionLogic.ts`, `lib/standing/Position.ts`
(collection `positions`, `reset: wipe`), `lib/standing/ConvictionTally.ts`. The ramp is real-time
(`clamp01((now − realSince) / buildPeriod)`); `weightOf` is `AccessApi.asWorld('tally', () =>
InfluenceApi.standingOf(subject, stock).scalar)`. **One production caller:** `CompactLogic.ts:181`, the
`compact-vote-open` lock on changing the Compact character. Tests: `ConvictionLogic.test.ts`,
`privacy-reads.test.ts:240-262`, `PlayerCompactController.test.ts:279-283`, `durable-write.escape.test.ts:189`. No
verb, controller, client file or wire test uses it.

**Standing.** `api/influence.ts`: `standingOf(subject, stock)` — `consumer` → `ConsumerApi`, `producer` →
`ProducerApi`, anything else `InfluenceStanding.zero`; sync. `Stock = 'consumer' | 'capital' | 'producer'`
(`lib/standing/InfluenceStanding.ts:27`). Standings are keyed on the identity path
`/platform/agent/Avatar/<playerId>`. There is no roll: nothing enumerates the members of a stock. The `standing` verb
is `platform/idea/cmd/social/people/StandingController.ts` (Play at `:94`, Make at `:78`, Fund at `:79`).

**Every standing faucet today** (grep of every writer, not memory):

| ledger | row writer | reached from |
|---|---|---|
| `participation_events` | `ConsumerLogic.appendImpl` | the dispatch tap `installDispatchTap` (armed by `platform/idea/standings/ParticipationStandings.ts:58`), fed by `CommandGiverMixin._emitInputEcho` (`lib/command/CommandGiver.ts:1338`); `ConsumerApi.append` from `TestHarnessLogic.stageStandingHistory` only |
| `producer_events` | `ProducerLogic.appendImpl` | the engagement tap `installEngagementTap` (armed by `ProducerStandings.ts:58`), on the same event, routed by `CreditRouting`; `ProducerApi.append` from the test harness only |
| `renown_events` | `RenownLogic.appendImpl`, `seedToImpl` | the reaction tap; the reception tap (`lib/message/Sensor.ts:68`); trope beats (`NarrativeLogic.ts:268`; one row, `morality-commons/content/tropes/the-gift-blood.yaml`); authored NPC seeding (`lib/npc/Cast.ts:242`); the test harness |
| `authoring_events` | `ProvenanceLogic` via `ProvenanceApi.recordAuthoring` | `TemplateLogic.ts:267`, `DocumentLogic.ts` (four saves), `StudioLogic.ts:1193`, `EvalController.ts:243` — the authorship record; labor standing reads it only to route credit |

Consumer standing is `max(0, renown) × participation` (`ConsumerLogic.ts:314-328`). No pack `src/` writes any of them.
No setting turns a faucet on or off. ⚠ Read in passing, not this build's: `ProvenanceLogic.actingAuthorPath` keys an
author on `getTemplatePath()`, which every player body shares.

**Char-gen and first arrival.** `platform/idea/cmd/charactergen/EmbodyController.ts:624-786` commits and calls
`avatar.enter(interactive, { firstArrival: true })`. `Avatar.recordFirstArrival` (`lib/character/Avatar.ts:1334`)
mints the once-ever `first-arrival` deed, per character. The account's Compact character: `User.compactCharacterId()`
(`lib/identity/User.ts:120`), `CompactApi.compactCharacterOf`, `Avatar.getAccountSubjects()` (`Avatar.ts:891`).

**Offices.** Rows of kind `office` at `/compact/offices/<key>`
(`packages/content/platform/content/compact/offices/`, eleven rows; `speaker-producer-house.yaml` among them).
`platform/idea/catalogue/OfficeCatalogue.ts`, `platform/idea/registry/OfficeRegistry.ts` (`office_holders`,
`reset: wipe`), the office face of `api/compact.ts` ↔ `platform/idea/api/CompactLogic.ts`. An elected seat has no
`appointedBy`; `appointerRefusal` (`CompactLogic.ts:305`) refuses it `office-elected`; `holdsOffice` is false for
everyone while it is vacant. The test seam `CompactApi.assignOfficeForTest` (`compact.ts:307`) seats any office and
announces nothing; wire tests reach it as `Session.open(handle, { offices: [...] })`. `Events.OfficeChanged`
(`lib/events.ts:63`) may be emitted only by `CompactLogic` (`api/event.ts:454`), is emitted only in `announce`
(`CompactLogic.ts:368`), and has one listener, `StreamLogic.heardOffice` (`StreamLogic.ts:835`), which offers a crawl
line. The `office` verb is afforded by `CitizenMixin.commandContributions` (`lib/governance/Citizen.ts:171`), composed
on `Avatar` only.

**"Producer House" — every hit.** The row `speaker-producer-house.yaml`; `office.yaml:8` (the verb's help);
`compact-law/content/law/offices-act.yaml:5-6` (the owed-rename note); `platform/__tests__/OfficeRegistry.test.ts:185,
224, 230`; `api/__tests__/office.vacancy.test.ts:140`; a comment at `packages/rodney/src/scenes/live/panels.tsx:835`;
`docs/subsystems/governance.md:109`; `docs/compact/governance/legal-census.md:53, 176, 225`;
`docs/slates/tech-debt/labor-code-sweep-slate.md:18, 34`. No hit in server or client source.

**Seat-held title.** `AccessRegistry.canAtPath` → `ParcelApi.ownerOf` → for an organization, its staff or whoever
holds its appointing authority (`EmploymentApi.holdsAuthority`, an office → `CompactApi.holdsOffice`). Claims are in
`packages/content/platform/pack.yaml` (`title:`; `/compact` and `/platform` are the executive's). The precedent row is
`content/compact/archive.yaml` with the claim `{ extent: /ops/archive/share-archivist, holder: { organization:
/compact/archive } }`. The law pack claims no title.

**The document store.** `api/document.ts` ↔ `platform/idea/api/DocumentLogic.ts`; `lib/document/DocumentKind.ts`
(kinds are declared documents; `FILING_TRANSPORTS` is a closed list; traits `shipped`, `catalogued`, `keyworded`,
`titled`, `dated`, `filed`, `paper`, `ledger`, `tree`, `secret`); `lib/document/Registrar.ts` (the register
transport; a shipped one is `packages/content/trade-ranching/src/idea/HerdRegistry.ts`). The `law` kind
(`packages/content/compact-law/content/kinds/law.yaml`) is plain: `status` and `version` are fields of one document
per instrument; no code reads them; there is no versions store. Readers: `AccessApi.mayRead` / `readersOf` /
`setReaders` (`api/access.ts:266-295`), stored as `readers` documents; `allow` takes a person or a managed group by
name; `title readers` is `platform/idea/cmd/civics/TitleReadersController.ts`. Nothing sits at `/platform/help`.

**The nightly reset.** `RecordLogic.wipe` (`platform/idea/api/RecordLogic.ts:599`) walks `RESET_DISPOSITIONS`
(generated, `lib/persistence/ResetPolicy.ts`, from each schema doc's `reset:`). Three verbs exist: `wipe`, `keep`, and
**`wipe-except`** with an equality filter `keep` (the job deletes `{ $nor: [keep] }`); no collection uses the third
today. `documents`, `votes` and `ballots` are `keep`; `users`, `office_holders`, `participation_events` and every
`forum_*` collection are `wipe`. Nothing forces a wipe in a test world (build-4's plan owes `TestHooks.forceReset`).

**Subjects today.** `lib/forum/Subject.ts` (`forum_subjects`, keyed by `_id`, addressed by a flat unique `title`,
`owner` the creator, `groupRef` the audience, `manifestations` the lit surfaces), `platform/idea/catalogue/
SubjectCatalogue.ts`, `api/subject.ts` ↔ `SubjectLogic`. `lib/forum/Board.ts` (`forum_boards`: subject, organizer,
name, description), `Entry.ts` (`forum_entries`: a thread is a root entry), `ForumEvent.ts`, `Vote.ts` (`forum_votes`),
`api/forums.ts` ↔ `ForumsLogic`. `lib/social/Channel.ts` (`channels`: name, kind, subject, procedure, anonymity,
archived), `platform/idea/catalogue/ChannelCatalogue.ts` (the history ring is in memory; ad-hoc channels are runtime
only), `api/chat.ts` ↔ `ChatLogic`. Subject ids are stored by `forum_boards.subject`, `channels.subject`,
`forum_entries.subject`, `forum_events.subject`, `forum_subjects.parentSubject`, and the keys of
`Avatar._subjectSubscriptions` (`lib/forum/SubjectSubscriber.ts`). Packs ship subjects through `PackLogic`'s `subject`
contribution (`PackLogic.ts:2213-2392`, matched by title): `packages/content/platform/content/subjects/help.yaml` and
seventeen in `packages/content/compact-law/content/subjects/`. Code makes two more: a party's chat
(`PartyLogic.ts:378`) and a committee's channel (`CompactLogic.ts:795-801`). The `forum` source is
`platform/idea/registry/ForumSubscriptionRegistry.ts`. The views are
`packages/content/platform/content/platform/cmd/social/gathering/{subject,forum,chat}.yaml`.

**The crawl, notices, the front page.** `Broadcast.offerCrawlLine(line, nowMs)` (`lib/livestream/Broadcast.ts:540`,
gated to `StreamLogic`); sources are a closed union in `packages/types/src/index.ts:3796`. Notices: `CourtLogic.tell`
tells connected bodies, and `CourtApi.owedNotices` is read in `Avatar.enter` (`Avatar.ts:1206`) for the rest. The
front page is served by `backend/FrontRoutes.ts` and drawn by `packages/client/src/components/front/Bands.tsx`
(`FRONT_CHAMBERS`, `:584`) and `StartScreen.tsx:481`.

**Time.** `WorldClockApi.after / at` are game-time and in memory; `WorldClockApi.advance` is `@TestOnly`
(`api/worldclock.ts:202`); `ScheduleApi` wraps Node timers (real time). docs/subsystems/time.md: *persist state, not
schedules*. The court lapses on read and schedules nothing.

**Settings.** `lib/config/AppSettings.ts` (`AppSettingKeys`), values in `packages/content/platform/content/settings/`,
read as `AppApi.setting(key): string`. `conviction.buildPeriodSeconds` exists (604800).

**The client.** `CockpitMode` includes `govern` (`packages/types/src/index.ts:4742`); `MODE_REGISTRY`
(`packages/client/src/layouts/modes.ts:51`) has no entry, so `resolveMode` falls back to `explore` with a notice.
Stages are in `packages/client/src/layouts/ModeStage.tsx`. Subject readers: `components/social/SubjectRail.tsx`,
`SubjectHeader.tsx`, `TunedRail.tsx`, `surfaces.ts`, `components/ForumView.tsx`, `store/forumActions.ts`,
`store/index.ts`, `services/websocket.ts`.

**The wire harness.** `packages/wire/src/harness/`: `Session.open` (options `offices`, `vacate`, …), `session.cmd`,
`advanceWorldClock` (a day at a time outside soak), `restartWorld`. Nothing stages standing for one named player.

---

## ⭐⭐ New substrate

| # | item | ledger |
|---|---|---|
| S1 | `FloorApi` ↔ `FloorLogic` (`api/floor.ts`, `platform/idea/api/FloorLogic.ts`, `/platform/idea/api/floor`) | *genuinely new* — searched `api/` for a legislature, bill or election Api: none; `CompactApi` fronts offices and the Compact character and is not grown (D1) |
| S2 | document kind `bill` | L12 |
| S3 | document kind `election` | L13 |
| S4 | `FloorRegister` (`platform/idea/registry/FloorRegister.ts`) — the `Registrar` that files S2 and S3; two rows | L12 |
| S5 | `HouseCount` (`lib/vote/HouseCount.ts`) — one house's count of one vote at one moment, and its next crossing | L1, L2 (replaces `ConvictionTally`) |
| S6 | `RankedCount` (`lib/vote/RankedCount.ts`) — the rounds of a weighted ranked count | *genuinely new* — searched for `ranked`, `instant`, `runoff`: none |
| S7 | `VoteApi` statics for owned continuous and ranked votes (below) | L1, L8, L9 |
| S8 | `InfluenceApi.rollOf(stock)` | L6 — *genuinely new* read |
| S9 | `InfluenceApi.stageStandingForTest` (`@TestOnly`) + `TestHooks.stageStanding` + its route | L36 — the tool the drive owes |
| S10 | `ConsumerApi.grant` / `regrant` — the consumer grant, a kind of participation event | L34 |
| S11 | `CompactApi.seatElected(officeKey, playerId)` | L17 |
| S12 | `DocumentApi.enactLaw(billPath)` and the transport name `enactment` | L14 |
| S13 | `DocumentApi.diffOf(pathA, pathB)` | L15 — *genuinely new* |
| S14 | document kind `subject` | L21 |
| S15 | `StreamApi.offerRealmLine(candidate)` and the crawl source `floor` | L33 |
| S16 | `FloorSource` (`platform/idea/source/FloorSource.ts`) — the subscription source | L29 |
| S17 | organization row `/compact/legislature/capital-house` and its title claim | L19 |
| S18 | reason rows `floor-*` and `subject-*`; the views `bill`, `chamber`, `election`; their controllers; `SubjectChildrenController`, `SubjectCloseController` | L31, L32 |
| S19 | the client's Govern stage | L30 |
| S20 | `AccessApi.setReadersFor(path, change)` — a subject made by code gets its readers (a party's chat, a committee's channel) | L20 — a second door on the existing setter |
| S21 | the marker `wipedWithAccounts` on floor rows, and `wipe-except` on `votes`, `ballots`, `documents` | *the existing third reset verb*, first use (G18) |

No new mixin, hook, protocol, event or collection. **Retired:** see *The surface, by kind*.

**Per item — P10 · P11 · P12 · P13 (P17 below the table).**

| # | P10 metadata is a document | P11 no caller branches on the destination | P12 no synonym | P13 right host |
|---|---|---|---|---|
| S1 | n/a — an Api | one door per act; the logic decides by the record's state | not `CompactApi.*` (offices), not `VoteApi.*` (ballots): the bill, the house and the election are its own nouns | the Api↔Logic split, as every institution's |
| S2 S3 | yes — documents; mutable state is their growing lists, which is what `ledger: grows` and `filed` mean (document-store.md's test, limb 1) | — | not `law` (the text), not `vote` (the ballots) | the legislature's own branch, `/compact/legislature` |
| S4 | n/a — it has a gate and files | `saveToRegister` derives kind and prefix from the register | the existing transport, no new one | *a register lives on the branch of the institution that keeps it* |
| S5 S6 | n/a — pure value classes | the vote's `counting` / `method` pick the class inside `VoteLogic`; no caller chooses | `HouseCount` replaces `ConvictionTally`, which is deleted | `lib/vote/` — the vote's counting rules |
| S7 | n/a | `vote.counting` / `vote.method` decide inside `cast` and the count | `cast` / `drop` are the continuous vote's words; `vote` stays the poll's one-shot | `VoteLogic`: *one substrate for every vote* |
| S8 | n/a | dispatches by stock as `standingOf` does | not `standingForAccount` (one account's sum) | `InfluenceApi`: *the thin cross-stock dispatcher* |
| S9 | n/a | — | — | the seam it stages |
| S10 | n/a | — | `grant` is not `append` (a played bucket): it is undecayed and once per account | `ConsumerApi`: *the consumer faucet* |
| S11 | n/a | — | not `assignOffice` (an appointer's act, refused for an elected seat) | `CompactApi`'s office face |
| S12 | n/a | the bill's record names its target; the caller passes only the bill | not `save` (a titleholder's write) | `DocumentApi`, beside the other named transports |
| S13 | n/a | — | not `pagesOf` | `DocumentApi`: it reads two documents as paper |
| S14 | yes | — | — | the document tree (the requirement) |
| S15 | n/a | — | generalizes nothing away: the two listeners stay events (D26) | `StreamApi` owns the crawl |
| S16 | n/a | — | not the `forum` source (subjects) | `platform/idea/source/` |
| S17 | a template row and a claim | — | — | the platform pack's `/compact` rows |
| S20 | n/a | — | not `setReaders` (the holder's own act in their own frame): the same change, made by the code that made the subject | `AccessApi`: readers are its rule |
| S21 | n/a — a field the reset job reads | the job's one filter | — | the row that must die with its accounts |

**P17 — events and broadcasts.** The build adds **no event**. A Speaker's seating uses the existing
`Events.OfficeChanged`, emitted by `CompactLogic` as now (E5). A bill's crawl lines are a **call** on `StreamApi`
(S15), which offers them to the hosts on air — the narrower audience that exists. A bill author's notice is told to
that author's connected bodies, else owed at their next entry (the court's shape). The Govern screen is told by a
`SubscriptionApi.poke` on S16 (the standing witness's shape: one known consumer, a method call).

---

## ⭐⭐⭐ The surface, by kind

### Api statics

**`FloorApi`** (new; every act reads its actor from the execution context, never a parameter):

| static | answers | gate |
|---|---|---|
| `docket(): Promise<FloorDocket>` | the four lists | public |
| `bill(which: string): Promise<BillView \| Refusal>` | one bill in full | public |
| `draft(title: string, amends?: string): Promise<FloorAnswer>` | makes the draft document | `requireActor` |
| `file(draft: string)`, `second(which)`, `amend(which)` | `Promise<FloorAnswer>` | `requireActor` |
| `hold(which, side: 'support' \| 'oppose')`, `drop(which)` | `Promise<FloorAnswer>` | `requireActor` |
| `sign(which)`, `veto(which, reason)` | `Promise<FloorAnswer>` | `requireActor`; the logic asks the office |
| `chambers()`, `chamber(house)` | `Promise<ChamberView[] \| ChamberView \| Refusal>` | public |
| `certify(which)`, `holdCount(which, reason)`, `releaseCount(which)` | `Promise<FloorAnswer>` | `requireActor`; the logic asks the office |
| `elections()`, `election(house)` | `Promise<ElectionView[] \| ElectionView \| Refusal>` | public |
| `stand(house, statement)`, `withdraw(house)` | `Promise<FloorAnswer>` | `requireActor` |
| `closing(house, side: 'close' \| 'keep' \| 'drop')` | `Promise<FloorAnswer>` | `requireActor` |
| `ballot(house, names: readonly string[])` | `Promise<FloorAnswer>` | `requireActor` |
| `attest(house)` | `Promise<FloorAnswer>` | `requireActor`; the logic asks the office |
| `owedNotices(identityPath): Promise<Mml[]>` | a bill author's untold notices (G12) | the owed themselves (the court's `FromTheOwedThemselves` shape) |
| `capitalHouseFigures(): Promise<{ total: number; members: number }>` | the front page's Fund row (G20) | public |

`FloorAnswer` is `{ ok: true, reason, facts } | { ok: false, reason, facts }`; both arms are worded by a reason row.
Not P1: no Api owns a bill, a house's count or an election. Not P12: each is the one door for its act.

**`VoteApi`** (existing; all new statics gated `FromModule` to `FloorLogic`, as `askFor` is to `CourtLogic`):

| static | does |
|---|---|
| `askOwned(spec: OwnedVoteSpec): Promise<number>` | opens a vote its owner ends or that ends itself: `{ question, answers, about, secrecy, counting, electorate, method, weighs?, closesAtS?, wipedWithAccounts }`. Generalizes `askFor`, which becomes a call to it |
| `cast(n, answer: number \| readonly number[]): Promise<Refusal \| null>` | the actor's ballot on an owned vote (a position; a ranking) |
| `drop(n): Promise<boolean>` | the actor stops holding their position on a continuous vote (the row stays, answerless — D16) |
| `closeOwned(n): Promise<void>` | ends an owned vote (a bill's old version leaving the floor; a bill enacted or lapsed) |
| `houseCount(n, stock, atS?): Promise<HouseCount>` | one house's count of a standing-counted vote |
| `positionsOf(n): Promise<VotePosition[]>` | who holds which answer — **public votes only** (the read votes.md left as a seam) |
| `rankedResult(n): Promise<RankedResult \| null>` | a closed ranked vote: each round's totals and the rankings — no names, no weights (G5) |
| `holdsOpenPosition(accountKey): Promise<boolean>` | the Compact-character lock's question (replaces `ConvictionApi.positionsOf`) |
| `everCast(ns: readonly number[], accountKey): Promise<boolean>` | did this account ever hold a ballot on any of these votes (G8) |

**`InfluenceApi`**: `rollOf(stock): Promise<RollMember[]>` — every account's `{ accountKey, subject, scalar }` in that
stock (the Compact subject), read as the world; `stageStandingForTest(subject, stock, scalar | null)` (`@TestOnly`).
**`ConsumerApi`**: `grant(subject, accountKey): Promise<boolean>`; `regrant(accountKey, subject): Promise<void>`
(gated to `CompactLogic`). **`CompactApi`**: `seatElected(officeKey, playerId): Promise<OfficeAssignResult>` (gated to
`FloorLogic`). **`DocumentApi`**: `enactLaw(billPath): Promise<string>`, `diffOf(a, b): Promise<DocumentDiff>`.
**`StreamApi`**: `offerRealmLine(line: CrawlCandidate): void` (gated to `FloorLogic`).
**`AccessApi`**: `setReadersFor(path, change): Promise<void>` (gated to `SubjectLogic`).
**`SubjectApi`** (reshaped, D19): `subjectAt(path)`, `resolve(actor, word)`, `make(actor, nameOrPath)`,
`childrenOf(path)`, `light(actor, path, surface, opts)`, `setChildren(actor, path, who)`, `close(actor, path,
continuesAt?)`, `fork(actor, parentPath, name, from)`; `makeFor(path, data, readers?)` and `closeFor(path)` (gated:
`FloorLogic`, `PartyLogic`, `CompactLogic`).

### Mixin methods

None added. `CitizenMixin.commandContributions` gains three views (its hosts: every `Avatar` — and every citizen
means it). `SubjectSubscriberMixin` keeps its methods; its keys become paths. `Avatar.recordFirstArrival` gains one
call (S10) and `Avatar.enter` one owed-notice read (G12) — see *Host placement*.

### Protocols / interfaces

None new. `FloorRegister` implements the existing `Registrar`.

### Value classes

| class | concept | built |
|---|---|---|
| `HouseCount` | one house, one vote, one moment: `total`, `present`, `support`, `oppose`, `quorumMet`, `carries`, `rows[]`, and `nextCrossingS()` | by `VoteLogic.houseCount` from the ballots, the roll and the rule's two shares |
| `RankedCount` | the rounds of a weighted ranked count: who is dropped, each round's totals, the winner, a tie's members | by `VoteLogic` at a ranked vote's close, from the rankings and the weights it measures then; pure |

### Documents, kinds and catalogues

| kind | where | traits | why a document |
|---|---|---|---|
| `bill` | `/compact/legislature/bills/<n>` | `filed: register`, `titled: { field: title }`, `dated: { field: filedAtS }`, `ledger: { grows: [versions, events] }`; `author` indexed on its card | read by number (a path), grows with bills, a titled owner; its only mutation is appended versions and events |
| `election` | `/compact/legislature/elections/<house>/<n>` | `filed: register`, `ledger: { grows: [events] }` | the same |
| `subject` | any path (D18) | `titled: { field: title }`, `keyworded: { leaf: true }`, `tree: { parent: folder }`, `catalogued: { by: /platform/idea/catalogue/SubjectCatalogue, load: per-path }` | the requirement |

No Idea class is added. `SubjectCatalogue` becomes a `DocumentCatalogue` (per-path, on use).

### Where each subject lives (G1–G2, ruled)

| subject | path | made by |
|---|---|---|
| the floor | `/compact/legislature/floor` | the platform pack's `content/subjects/floor.yaml` |
| each law's subject | `/compact/legislature/floor/<leaf>` (the law stays at `/compact/law/<leaf>`) | the law pack's seventeen `content/subjects/*.yaml` |
| a bill | `/compact/legislature/floor/<leaf>/bill-<n>` (amends that law), or `/compact/legislature/floor/bill-<n>` (a new law); the ordered forum lit | `FloorLogic` at filing |
| the Capital House's room | `/compact/legislature/capital` | the platform pack's `content/subjects/capital.yaml` |
| Help | `/platform/help` | the platform pack's `content/subjects/help.yaml` |
| a subject a person makes | `/home/<you>/<name>` for a bare name; any path they hold the pen at | `subject make` |
| a committee's channel | `/compact/committees/<name>` | `CompactLogic.ensureCommitteeChannel` |
| a party's chat | `/home/<leader>/party`, read by the party, closed when it disbands | `PartyLogic` |
| a promoted thread | `<its subject>/<name>` | `forum promote` |
| a promoted group DM | `/home/<you>/<name>`, chat lit | `chat promote` |

### Fields

| field | on | empty on |
|---|---|---|
| `Vote.counting: 'heads' \| 'standing'` | `votes` | absent on every poll and jury (read as `heads`) |
| `Vote.electorate: 'account' \| 'compact'` | `votes` | absent (= `account`) on every poll and jury |
| `Vote.method: 'plurality' \| 'ranked'` | `votes` | absent on all but election votes |
| `Vote.weighs: Stock` | `votes` | absent on all but election votes |
| `Vote.closesAtS: number` | `votes` | absent on all but election votes |
| `Vote.rounds` | `votes` | written at a ranked vote's close; absent elsewhere |
| `Vote.wipedWithAccounts: true`, `Ballot.wipedWithAccounts: true` | `votes`, `ballots` | absent on every poll and jury — which is what the reset keeps |
| `Ballot.sinceS`, `Ballot.subject` | `ballots` | kept only on a standing-counted public ballot (the existing rule: *a field the mode does not keep is left off the row*) |
| `Ballot.ranking: number[]` | `ballots` | kept only on a ranked vote's rows. **No weight is stored on any ballot** (G5) |
| `ParticipationEvent.kind: 'grant'`, `.account` | `participation_events` | `account` only on grant rows |
| `bill` data | `documents` | `{ n, title, target, amends?, author, filedAtS, versions: [{ version, body, author, filedAtS, vote? }], events, wipedWithAccounts: true }` |
| `election` data | `documents` | `{ house, n, events, wipedWithAccounts: true }` |
| `subject` data | `documents` | `{ title, description?, surfaces: { 'open-forum'?, 'ordered-forum'?, 'open-chat'?: { anonymity }, 'ordered-chat'? }, children?: 'holder', closed?: { continuesAt? }, wipedWithAccounts?: true }` — `children` absent means anyone who can read it (the ruled default); `wipedWithAccounts` only on a bill's subject |
| `Entry.subject: string` (a path), `Entry.organizer` | `forum_entries` | on every row (replaces `board`) |

The `Vote` fields are the attach points votes.md kept unbuilt *until the legislature build gives it a second value* —
this is that build.

### Retired (each deleted in the wave named)

- **W1:** `ConvictionApi`, `ConvictionLogic`, `Position`, `ConvictionTally`, the collection `positions`, its schema
  doc, its `Collections`, `CollectionPolicy` and `ResetPolicy` entries, `ConvictionLogic.test.ts`; `VoteApi.askFor`'s
  body (it forwards to `askOwned`).
- **W0:** `ConsumerLogic.installDispatchTap`, `ProducerLogic.installEngagementTap`, their `restrictSubscribe` pair,
  their two calls in the `*Standings` singletons, and the tap tests.
- **W2:** the `Subject` record, `Board`, the `Channel` record, the collections `forum_subjects`, `forum_boards`,
  `channels` with their schema docs and policy entries; `Subject.owner`, `groupRef`, `manifestations`, `grain`,
  `parentSubject`, `boardScopedName`, `lifecycleClass`; `SubjectCatalogue.makeThreadSubject`, `resolveBoardScoped`,
  `backedGroupIds` and `getBackingGroupIds` (a subject mints no group); `migrateLegacySubscription`;
  `PackLogic.writeSubject`'s three-collection writes; **the subcommands `forum make`, `chat make`, `chat disband`,
  `chat rename`** with `ForumMakeController`, `ChatMakeController`, `ChatDisbandController`, `ChatRenameController`,
  `ForumsApi.makeForum`, `ChatApi.createPlayerChannel` / `disbandPlayerChannel` / `renamePlayerChannel`; **the options
  `--group` and `--public`** on `subject make`; the reason rows only those used.

### The command layer — the floor

All three views are `category: governance`, at
`packages/content/platform/content/platform/cmd/governance/{bill,chamber,election}.yaml`, one word each, afforded by
`CitizenMixin`. Controllers in `platform/idea/cmd/governance/{bill,chamber,election}/`, one per subcommand, each a
call to `FloorApi` and a `this.refuse` or a worded reply. No controller decides anything (P5).

| the sheet's command | view · subcommand | controller | args |
|---|---|---|---|
| `bill` · `bill <n>` | `bill` bare + `fallthrough` | `BillListController` | `which?: string` |
| `bill draft "<title>" [--amends <law>]` | `draft` | `BillDraftController` | `title: string`; option `amends: string` |
| `bill file <draft>` | `file` | `BillFileController` | `draft: string` |
| `bill second <n>` | `second` | `BillSecondController` | `which: string` |
| `bill support` · `oppose` · `drop <n>` | `support`, `oppose`, `drop` | `BillPositionController` (one class, the subcommand word is the side) | `which: string` |
| `bill amend <n>` | `amend` | `BillAmendController` | `which: string` |
| `bill sign <n>` · `bill veto <n> "<reason>"` | `sign`, `veto` | `BillSignController`, `BillVetoController` | `which`; `reason: string` |
| `chamber` · `chamber <house>` | `chamber` bare + `fallthrough` | `ChamberListController` | `house?: string` |
| `chamber certify <n>` | `certify` | `ChamberCertifyController` | `which` |
| `chamber hold <n> "<reason>"` · `release <n>` | `hold`, `release` | `ChamberHoldController`, `ChamberReleaseController` | `which`; `reason` |
| `election` · `election <house>` | `election` bare + `fallthrough` | `ElectionListController` | `house?: string` |
| `election stand <house> "<statement>"` · `withdraw <house>` | `stand`, `withdraw` | `ElectionStandController`, `ElectionWithdrawController` | `house`; `statement` |
| `election close` · `keep` · `drop <house>` | `close`, `keep`, `drop` | `ElectionClosingController` | `house` |
| `election vote <house> <name> [<name> …]` | `vote` | `ElectionVoteController` | `house`; `names: string…` (rest) |
| `election attest <house>` | `attest` | `ElectionAttestController` | `house` |

Every argument is a plain string resolved in `FloorLogic` (a bill number, a house word, a candidate's name by
`GrammarApi.nameAmong` over the candidates) — none is MQL, since none names runtime Stuff. ⚠ Arg gate: every required
string arg states `required: true` and has a usage refusal row (words: the appendix).
⚠ `lint:subcommand-words`: `close`, `drop`, `hold`, `release`, `stand`, `sign`, `file`, `second`, `children` are new
subcommand words; check each against the gate's census and raise nothing without the caller audit CLAUDE.md asks for.

### The command layer — subjects (G3–G4, ruled)

A subject is named in any command by its path, or by its last word when that is unambiguous among the subjects the
actor may read — one resolution, `SubjectApi.resolve`, used by every controller below.

| the sheet's command | view · subcommand | controller | what changes |
|---|---|---|---|
| `subject make <name \| path>` | `subject.yaml` · `make` | `SubjectMakeController` | arg `where: string`; a bare name → `/home/<you>/<name>`; the options `group` and `open` are **deleted** from the view |
| `subject children <subject> anyone\|holder` | `subject.yaml` · `children` (new) | `SubjectChildrenController` (new) | args `subject: string`, `who: string` (`anyone` · `holder`) |
| `subject close <subject> [<where it continues>]` | `subject.yaml` · `close` (new) | `SubjectCloseController` (new) | args `subject`, `continuesAt?: string` |
| `subject list` | unchanged | `SubjectListController` | lists by path and readers (D19) |
| `forum promote <board> <thread> <name>` | `forum.yaml` · `promote` | `ForumPromoteController` | forks to `<subject>/<name>` (`SubjectApi.fork`) |
| `chat promote <handle> <name>` | `chat.yaml` · `promote` | `ChatPromoteController` | makes `/home/<you>/<name>`, chat lit |
| `forum on`, `chat on` | unchanged syntax | `ForumOnController`, `ChatOnController` | the gate is the pen at the subject's path, asked in `SubjectLogic` (the controller's `ownsSubject` check is deleted — P5) |
| `forum list\|post\|reply\|edit\|read\|vote\|mature\|follow`, `chat list\|join\|leave\|mute\|unmute\|who\|history\|anonymity`, bare `chat <channel> <message>` | unchanged | unchanged classes | each resolves its subject through `SubjectApi.resolve` |
| **retired** | `forum make`, `chat make`, `chat disband`, `chat rename` | four controllers deleted | the views lose the subcommands; `chat.yaml`'s description and help lose the words |

`RESERVED_NAMES` (a subject's leaf must not be a subcommand word) gains `children` and `close` and loses `make`'s
retired siblings only where no view still uses them.

### Settings (G13: under `legislature.*`; the values are the requirements' placeholders)

| key | value |
|---|---|
| `legislature.carryShare` | `0.3333` — support must reach this share of the house's total weight, and exceed oppose |
| `legislature.quorumShare` | `0.3333` — of the house's total weight, holding support or oppose |
| `legislature.secondLapseSeconds` | `1209600` |
| `legislature.floorLapseSeconds` | `5184000` |
| `legislature.vetoWindowSeconds` | `604800` |
| `legislature.certifyWindowSeconds` | `259200` |
| `legislature.speakerVoteSeconds` | `604800` |
| `conviction.buildPeriodSeconds` | exists (`604800`; Standing Act S.4) |

Declared in `AppSettingKeys`, valued in `packages/content/platform/content/settings/social/legislature.yaml`, read on
use (never cached across a command). *The second's requirement* and *the threshold's basis* have one value each and
are code, not keys.

### Names

Checked against the command categories, the Apis and the subsystem docs: `bill` (free — `bill-of-lading` is a kind,
not a verb), `chamber` (free; spatial.md's *chambers* are a container's interior — a different layer: grep `Chamber`
before naming a type and use `HouseView` if any collides), `election` (free), `legislature.*` (no existing settings
prefix), `HouseCount` (banking has `House…` classes: grep in W1, fall back to `ChamberCount`), `roll` (`rollOf` is
free on `InfluenceApi`; the berth roll is a document kind), `register` (the Registrar's own word), `Floor…` class names
(ground.md's floor is `GroundFloor…`/`ground.floor.*`; no class is named `Floor…` — grep in W4).

---

## ⭐⭐ A shared mechanism changed — the consumer census

### (a) The vote substrate, and the conviction store folded into it

Every reader (grep `VoteApi\.|ConvictionApi\.` over `packages/server/src` and `packages/content/*/src`, tests aside):

| consumer | reads | drive step that touches it |
|---|---|---|
| `poll` — `PollList/Ask/Vote/EndController` | `list`, `one`, `ask`, `vote`, `end` | **C-a1**: a host asks a poll, two accounts vote, it ends, totals read |
| the court's advisory jury — `CourtLogic` | `askFor`, `endFor`, `totalsOf` | **C-a2**: a contested case opens its jury, a juror votes, the verdict closes it |
| the overlay — `StreamLogic`, `backend/BroadcastFeed.ts` | `onAir` | **C-a1** asserts the host's `StreamShow.polls` |
| the Compact-character lock — `CompactLogic.designateCompactCharacter` | `ConvictionApi.positionsOf` → `VoteApi.holdsOpenPosition` | **C-a3**: `player compact` is refused while the account holds a bill position, allowed after `bill drop` |
| the test seams — `TestHooks`, `TestAuthRoutes` | `askForTest`, `storedBallotsForTest` | the stored-rows assertions in steps 15–16 |
| **the nightly reset** — `RecordLogic.wipe` | `votes` and `ballots` go from `keep` to `wipe-except` | **C-a4** (server test, below): a poll, a jury and their ballots survive a wipe; a bill's vote and its ballots do not |
| `ballots` schema's stated invariants | the rows' shape | unit: the property test extended to the two new shapes |

Existing suites that must stay green untouched: `packages/wire/tests/court.dirty.wire.test.ts`,
`broadcast.dirty.wire.test.ts`, `VoteLogic`'s tests, `privacy-reads.test.ts` (its conviction block is rewritten onto
`VoteApi`), `PlayerCompactController.test.ts`.

### (b) Subjects at paths

| consumer | files | drive step |
|---|---|---|
| `forum` (11 controllers after the retirement) | `platform/idea/cmd/social/gathering/forum/*` | **C-b1**: `subject make`, `forum on`, post, reply, read, vote, promote (a child path) |
| `chat` (8 controllers after) | `…/gathering/chat/*` | **C-b2**: `subject make`, `chat on`, join, post, history, anonymity, mute; `chat promote` |
| `subject` | `…/gathering/subject/*` | **C-b1** (`subject make` by name and by path, `subject list`, `subject children`, `subject close`) |
| Help | `packages/content/platform/content/subjects/help.yaml`; `mod … --in help` (`api/moderation.ts:78`) | **C-b3**: a new player posts on Help; a moderator's act names it |
| the law's Act subjects | `packages/content/compact-law/content/subjects/*` (17) | step 2 (a bill's subject is a child of one) and **C-b4**: `forum read standing-act` |
| party chat | `PartyLogic.ts:378, 514` | **C-b5**: a party forms, its chat at `/home/<leader>/party` carries a line to both members only, and closes at disband |
| committee channels | `CompactLogic.ts:641, 795-801` | **C-b6**: a committee's channel at `/compact/committees/<name>` is made and read by a member, refused to a stranger |
| moderation | `ModerationLogic.ts:1000-1002, 1024, 1107, 1166` (channel nodes, retraction) | **C-b3**; `moderation-go-live.dirty.wire.test.ts` |
| `recall`'s forums corpus | `RecordLogic.ts:562-590` | **C-b1**: `recall` finds the post |
| the terminal's privacy read | `platform/idea/registry/CardRegistry.ts:869` | **C-b2** on a private subject |
| `group list` | `GroupListController.ts:19` (filters backing groups — retired with them) | unit |
| readers | `AccessLogic` (`allow` generalized; `setReadersFor`), `TitleReadersController` | **C-b2**: `title readers <path> public` opens a home subject to a second player |
| the `forum` source | `ForumSubscriptionRegistry.ts`; types `ForumSubjectRecord`, `FORUM_SCOPE_KINDS` | **C-b1** subscribes and takes a delta; the walk |
| follow / mute | `SubjectSubscriber.ts` on `Avatar` | **C-b2** (mute, leave), and step 18 (the keys survive a restart) |
| the pack installer | `PackLogic.ts:2132-2392, 3962` | boot of the wire world; `PackLogic.subject.test.ts` rewritten |
| **the nightly reset** | `documents` goes from `keep` to `wipe-except` | **C-a4**: a law, a press release, a command view, Help and a player's subject survive; a bill, an election and a bill's subject do not |
| the client | `SubjectRail`, `SubjectHeader`, `TunedRail`, `surfaces.ts`, `ForumView`, `forumActions`, `store/index.ts`, `websocket.ts`, chat-line templates; any button that sends a retired subcommand (grep `forum make\|chat make\|chat disband\|chat rename` in `packages/client/src`) | the walk |

**Walks over the old home** (the 2026-12-04 lesson): anything that listed subjects by `Subject.find({})` or
`visibleSubjects` now lists by path prefix and readers — `SubjectListController`, `ForumListController`,
`ChatListController`, the `subjects` scope of the forum source, `ChannelCatalogue.visibleChannels`. Each is in C-b1 or
C-b2.

**Tests that build these from pieces, or drive a retired subcommand (P26):** `mud/api/__tests__/forums*.test.ts` (5),
`chat.test.ts`, `mud/platform/__tests__/SubjectCatalogue.test.ts`, `ChannelCatalogue.*.test.ts` (2),
`Catalogues.archived.test.ts`, `ForumSubscriptionRegistry.test.ts`, `mud/lib/forum/__tests__/*`,
`PackLogic.subject.test.ts`, `CompactLogic.test.ts`, `PartyLogic.test.ts`, `RecallController.test.ts`,
`backend/__tests__/PersistenceManager.schema.test.ts` (counts collections), client `forumStore.test.ts`,
`TunedRail.test.tsx`; wire `controller-liquidity.dirty` (forum make/post, chat make/join),
`moderation-go-live.dirty` (forum make/post), `presentation` (chat make, anonymity), `climate-and-water.dirty` (chat
make), `court.dirty`, `broadcast.dirty`, `platform-smoke`, `controllers-are-io.dirty`; e2e `sandbox.spec.ts`,
`court-walk.spec.ts`, `mobile-chrome.spec.ts`, `row-folders-walk.spec.ts`. Each is rewritten in W2/W3, not at the
suite. Tests that read a pack's `content/subjects/` by a joined path: grep `'subjects'` under `packages/*/src/**/
__tests__` in W2.

**The Labor House rename (B4):** the row file, `office.yaml`'s help line, the two tests, the law pack's note, the
Rodney comment, the docs listed in Grounding. `grep -ri 'producer.house\|speaker-producer' .` is empty at W0's commit
outside the labor-code-sweep slate.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** A position → a ballot (L1). Conviction → the vote's counting rule (L2). A bill's
  text → a `law` document (L11). A bill's and an election's record → the register transport (L12, L13). A subject → a
  document (L21). An audience → readers (L20). A seat's pen → organization-held title (L19). A deadline → reconcile on
  read (L10). A notice → the court's told-once (L33). Dying with the accounts → the reset's own `wipe-except`.
- **C2 — Unifying, or adding a head?** Unifying, and each old head is deleted in the wave that replaces it: the
  conviction store (W1); `Subject` / `Board` / `Channel` records and three collections (W2); a subject's group audience
  and the `--group` / `--public` options (W2, into readers); four make-and-manage subcommands (W2, into `subject make`,
  `forum on` / `chat on`, `subject close`). **Survivors, named:** (1) `forum_votes` — an entry's up/down — beside
  `votes`/`ballots`: a different thing (a toggle on a post, not a question put to an electorate); not folded, logged
  in C6. (2) `askFor` stays as a one-line forward so `CourtLogic` is untouched; delete it when the court next changes.
  (3) The `subject` pack contribution stays a strategy of its own in `PackLogic` beside the generic document install
  (D20) — retired when a shipped document may state its own path. No second vote store, no second subject store
  survives.
- **C3 — Generic names.** None of `State`, `Record`, `Activity`. `FloorAnswer` is the `OfficeAssignResult` shape;
  `HouseCount` names its noun; `wipedWithAccounts` says what it does.
- **C4 — Look-alikes after this build.** `bill` and `election` documents (two kinds, one register class — intended).
  `HouseCount` and `RankedCount` (two counting rules of one substrate — intended). `FloorSource` and the `forum`
  source (the floor's numbers; a subject's posts — intended; the Govern screen opens both). `setReaders` and
  `setReadersFor` (the holder's act; the making code's — one rule underneath). `CompactApi` and `FloorApi` — a fault
  line, C6.
- **C5 — Deliberate divergence.** The Speaker election is **not** counted by `HouseCount`: it is a fixed-window,
  secret, ranked vote (E2), while the closing-nominations count **is** a bill's count (E1). The ranked count is not
  recomputable by members (G5), where every house count is. Floor times are **game seconds** where a poll's are wall
  clock (owner doctrine: never real time; D12).
- **C6 — Fault lines for the Api pass** (api-normalization-slate Part 8, added in W8): `FloorApi` beside `CompactApi`;
  `forum_votes` beside `votes`; `InfluenceApi.rollOf` scanning accounts (a per-stock roll belongs to each stock's own
  aggregate once capital lands); the kernel naming the pack's `law` kind (D8); `enactLaw` as a transport for a kind
  that is not `filed`; a marker field as the reset's discriminator (a kind-level reset rule would be the general
  answer).

---

## Plan-level decisions

**Shape**

- **D1 — One Api for the legislature.** `FloorApi` ↔ `FloorLogic` holds bills, the houses' counts and certification,
  and the elections of the houses' Speakers. One institution, one facade; `CompactApi` is not grown.
- **D2 — The floor keeps no state of its own in memory.** Everything is the `bill` / `election` documents, the
  votes and ballots, and the seat. `FloorLogic` is stateless but for a bill-number counter seeded lazily from the
  highest filed number (the `VoteLogic` precedent; after a wipe it starts again at 1) and a per-record promise chain
  for writes (D11).
- **D3 — State is derived from events.** A bill's stage (seeking a second · on the floor · passed · signed · enacted
  by silence · vetoed · overridden · enacted · lapsed) is a pure function of its `versions`, its `events` and the
  clock. No `state` field. The same for an election's phase.

**Bills**

- **D4 — A draft is a `law` document in the author's home**, `/home/<key>/bills/<slug>`, written by the plain `save`
  as the author (their own home; no new gate). `--amends <law>` copies the law at `/compact/law/**/<leaf>` (resolved
  by leaf — the law pack's rule that a leaf is unique) with `status: draft`; without it, a skeleton with the title.
  The author edits it as any document.
- **D5 — Filing freezes the text into the bill.** `file` reads the draft, checks it is a `law` document that passes
  the kind's fields, and files a `bill` document with `versions: [{ version: 1, body (the frozen law data), author,
  filedAtS }]`. The draft is left where it is. `target` is the law path it amends, or `/compact/law/<slug>` for a new
  law.
- **D6 — One vote per version, opened at its second.** `VoteApi.askOwned({ about: 'floor:bill:<n>:<version>',
  answers: ['support', 'oppose'], secrecy: 'public', counting: 'standing', electorate: 'compact',
  wipedWithAccounts: true })`. Its number is written on the version by the `seconded` event. `bill support|oppose` is
  `VoteApi.cast` on the version on the floor; `bill drop` is `VoteApi.drop`. One ballot holds the member in all three
  houses (the count is asked per stock).
- **D7 — `bill amend` (G9): the same number, a new version.** `amend` copies the current version's frozen body into a
  new draft in the actor's home, marked with the bill's number; filing it appends `versions[k]` to the **same** bill
  document, seeking a second. When it is seconded, its vote opens and the old version's vote is ended
  (`VoteApi.closeOwned`) — the old version has left the floor, and no position carries (*N3: the moment is the
  second*). Certifications belong to a version and do not carry either. The bill's subject is one, `bill-<n>`, across
  versions.
- **D8 — Enacting writes the law.** `DocumentApi.enactLaw(billPath)` — gated to `FloorLogic`, the path pinned to a
  `bill` document whose stage `FloorLogic` has just made *enacted* — writes the current version's `body` to the bill's
  `target` through the one write funnel with `by: 'enactment'`, setting `status: in-force`, the next `version`, and
  `enactment: { process: 'enacted', body: 'the legislature', when, deliberation: [the bill's path] }`. The funnel's
  rule 2 gains one clause: *`enactment` writes only the kind of the bill's frozen body.* The kernel names the kind
  `law` in one constant in `FloorLogic`; with the law pack absent `bill draft` is refused. The enacted law is a `law`
  document without the wipe marker: an enacted law outlives the night its bill does not.
- **D9 — The diff** is `DocumentApi.diffOf(target, the version's body as pages)`: both rendered by `pagesOf`, compared
  line by line (a longest-common-subsequence over lines; a new law diffs against nothing).

**Counting**

- **D10 — The count is one pure function.** `HouseCount.of(ballots, roll, { carryShare, quorumShare, buildPeriodS,
  atS })`: for each ballot with an answer whose subject is on the roll, `weight = scalar × clamp01((atS − sinceS) /
  buildPeriodS)`; `support` and `oppose` sum weights by answer; `present` sums the scalars of everyone holding
  support or oppose (no ramp; G6 — there is no abstention); `total` sums the roll. `quorumMet = present ≥ quorumShare
  × total`; `carries = quorumMet ∧ support > oppose ∧ support ≥ carryShare × total`. Changing the answer restarts
  `sinceS`; casting the same answer again keeps it. `nextCrossingS()` solves the earliest time `carries` becomes true
  with the ballots as they stand: the weights are piecewise linear in time with a breakpoint where each ramp ends, so
  it evaluates the breakpoints and interpolates. Quorum is printed in weight (*2,520 of 3,000 has taken a position;
  1,000 needed*).
- **D11 — Reconcile on read; wake in process.** Every `FloorApi` call first runs `reconcile()`: for each open bill
  and each open election it appends the events whose time has come, **stamped with their true time**. One write at a
  time per record (a promise chain per path, re-reading inside it — the `VoteLogic.inVote` shape); an event is
  appended only if its kind is absent for that version, house or phase. After any write, `FloorLogic` arms one
  `WorldClockApi.at` wake at the record's next deadline (tagged, replaced on each arm); the wake calls `reconcile()`.
  **Nothing is persisted but the events**; after a restart the first floor read re-arms. No boot entry (P7).
- **D12 — The floor's clock is the game clock.** Every stored time is game seconds (`WorldClockApi.getNow()`), every
  window a number of game seconds, every wake `WorldClockApi.at`. So `advanceWorldClock` stages all of it.
  `ScheduleApi` (Node timers) is not used. The words a time prints in are the words draft's (G14); one formatter in
  `FloorLogic` produces them for every line.
- **D13 — The roll.** `InfluenceApi.rollOf(stock)` lists every account (`User` rows), takes each one's Compact
  subject (`Avatar.getTemplatePath(user.compactCharacterId())`) and its `standingOf(subject, stock).scalar` as the
  world, and keeps the non-zero. Memoized for the length of one `reconcile()`. A scan of accounts, not a search of the
  world: the accounts **are** the roll's domain (C6).
- **D14 — Who may cast.** `electorate: 'compact'` is checked in `VoteLogic.cast`: the actor must be an account's
  Compact character; a guest, an NPC and any other character are refused. A public ballot stores `voter:
  account:<userId>` (one per account, the shipped key) and `subject: <identity path>` (whose standing weighs, and
  whose name `positionsOf` resolves). The Compact-character lock keeps a held ballot's `subject` true.

**Certification and the PM** (G7, G8)

- **D15 — A crossing, its window, its certification.** `reconcile()` appends `crossed { house, atS }` at
  `nextCrossingS()`. At `atS + legislature.certifyWindowSeconds` it counts again: if the house **still carries**, it
  appends `certified { house, atS, by: 'itself', count }`; if not, the crossing is void and the next time the count
  carries a new `crossed` starts a new window (*N1*). What the count does in between does not matter. **A
  certification is final** for that version. A bill is never certified *not carried*: a version that does not pass
  lapses at `legislature.floorLapseSeconds`. `chamber certify` (inside a window, while the count carries), `chamber
  hold` (`held { house, reason, by }` — no self-certification while held) and `chamber release` are refused unless
  `CompactApi.holdsOffice(actor, speaker-<house>-house)`. With the seat vacant `holdsOffice` is false for everyone, so
  no one certifies early or holds. No code path lets the PM stand in.
- **D16 — The PM's acts.** Two houses certified → `passed`, and the window opens. A third house certifying while the
  bill is with the PM is recorded and changes nothing. `sign` and `veto` ask `CompactApi.holdsOffice(actor,
  'prime-minister')` and the window; `veto` is refused when `VoteApi.everCast(<every version's vote>, <the PM's
  account>)` — **ever**, on any version, including before they were PM. For that, `drop` keeps the ballot row with no
  answer (it weighs and counts nothing) instead of deleting it, and a closed version's ballots stay until the wipe.
  Silence at the window's end → `enacted-by-silence`. After a veto the version's vote stays open and the bill needs
  all three houses certified → `overridden` (at once, if the third already is — *N2*). `signed`, `enacted-by-silence`
  and `overridden` each call D8.
- **D17 — A second** is refused for the author's own account, and for an account whose Compact subject has zero
  standing in all three stocks.

**Subjects** (G1–G4)

- **D18 — A subject is a document of kind `subject` at a path.** Its identity is the path. Its holder is the path's
  titleholder; making one is `DocumentApi.save` in the maker's frame — the existing title gate **is** *anyone with
  the pen there*. `subject make` with a bare name writes `/home/<you>/<name>`; with a path, that path. Who reads it is
  the path's readers: a home is private by default (the reply says so and names `title readers`), everything else
  public until its holder says otherwise.
- **D19 — `SubjectCatalogue` becomes a `DocumentCatalogue`** (per path, loaded on use, forgotten on a write).
  `SubjectApi.resolve(actor, word)`: a word starting `/` is a path; else the subjects whose leaf is that word are found
  through the kind's card (`DocumentApi.findByKey`), filtered to those the actor may read, and one match resolves —
  two or more is the ambiguity refusal, none the not-found one. Listing is `DocumentApi.list(prefix)` filtered to the
  kind.
- **D20 — Packs keep shipping `content/subjects/*.yaml`, and each file gains `path:`.** `PackLogic`'s subject strategy
  writes one `subject` document at that path (matched by path, stamped `sourcePack`), nothing else. Why not the
  generic `shipped` trait: it lands a file at `<root>/<dir>/<leaf>` or under a directory of the kind's name, and the
  ruled paths (`/compact/legislature/capital`, `/platform/help`, `/compact/legislature/floor/<leaf>`) are neither.
- **D21 — `Board` and the `Channel` record retire into the subject document.** A board was one per (subject,
  organizer) holding a name and a description; a channel row held a name, a kind, a procedure and an anonymity — all a
  subject's own facts. So `surfaces` on the document is the truth and no second row mirrors it (P6). Entries are keyed
  `{ subject: <path>, organizer }`; forum events carry `subject`, `thread`, `entry`. `ChannelCatalogue` builds its
  channel objects from subject documents with a chat surface (ad-hoc channels stay in memory, unchanged); a channel is
  named in `chat` commands as its subject is (D19); a moderation node is `channel:<path>`. `forum on` / `chat on`
  write the surface, needing the pen.
- **D22 — The audience is the readers.** Who is told a chat line, who may post, who sees a board: `AccessApi.mayRead`
  on the subject's path, asked per person. `allow` is generalized from *a person or a managed group* to any group
  reference `GroupApi` resolves (`party:`, `guild:`, `contacts:`, `mql:`). A subject made by code gets its readers
  through `AccessApi.setReadersFor` — gated to `SubjectLogic`, which calls it only from `makeFor` for the path it has
  just written: a party's chat is `/home/<leader>/party`, private, allowing its party; a committee's channel is
  `/compact/committees/<name>`, private, allowing the committee's group. `PartyLogic` closes its subject at disband
  (`closeFor`).
- **D23 — A fork is a child path.** `forum promote <board> <thread> <name>` → `SubjectApi.fork`: a `subject` document
  at `<subject>/<name>`, the thread's root entry stamped with it. Who may: the parent's `children` — absent, anyone
  who can read the parent; `holder`, only whoever holds the pen there (`subject children`, the holder's act). A reader
  without the pen forks through `SubjectLogic`'s own write (the child is then kept by whoever holds that path, as
  every subject is). `chat promote <handle> <name>` makes `/home/<you>/<name>` with the chat lit and, in the
  promoter's own frame, allows the group DM's members to read it. `subject close` (the holder) writes `closed: {
  continuesAt? }`: posting and new children are refused, reads go on, and the pointer is shown.
- **D24 — A bill's subject** is made by `FloorLogic` at filing through `SubjectApi.makeFor`, at the ruled path, the
  ordered forum lit, marked `wipedWithAccounts` (`forum read bill-12` resolves by leaf).
- **D25 — The Capital House's room** is the platform pack's subject file at `/compact/legislature/capital`, forum and
  chat lit, no readers setting (public). The pen: an `Organization` row `/compact/legislature/capital-house` with
  `appointingAuthority: { kind: office, office: speaker-capital-house }` and no positions, and the claim
  `{ extent: /compact/legislature/capital, holder: { organization: /compact/legislature/capital-house } }` in
  `pack.yaml`. While the seat is vacant nobody holds it. ⚠ P23: the ancestors `/compact/legislature` and `/compact`
  are the executive's — W6 adds the tests that a readers setting filed at either does not govern
  `/compact/legislature/capital` once a Speaker has set one, and that the PM cannot set one **at** it. The executive
  can still change the code and the claim; nothing here locks that (owner doctrine).

**The world outside**

- **D26 — Crawl lines are a call, not an event.** `StreamApi.offerRealmLine({ key, source: 'floor', text })` offers a
  worded line to each host on air, as `heardOffice` does with its own. `'floor'` joins `StreamCrawlSource`. Three
  lines: a certified carriage, an enactment, a veto — worded by rows from the words draft (the self-certified
  carriage is the transcript's).
- **D27 — Seating.** At an election's close `FloorLogic` calls `CompactApi.seatElected`: the Compact-character check
  and the write (`seatImpl`), then `announce` with a new row for an elected seating (its words: the draft) — the one
  emitter of `Events.OfficeChanged`. No listener is added.
- **D28 — The faucets (G16).** Only the two taps that mint consumer and labor standing, with their arming calls, are
  deleted (W0). Renown and authorship keep every writer and reader. `ConsumerApi.append` and `ProducerApi.append`
  stay (the grant uses the first; the test harness both). Consumer standing becomes `grant(subject) + max(0, renown) ×
  participation`: with no played bucket written the second term is zero. `standing` (G15) says *Play: the grant only*
  and *Make: none yet* (rows; exact words in the appendix) — `StandingController`'s Play and Make lines are this
  build's, its Fund line build-4's.
- **D29 — The grant (G22).** `ConsumerApi.grant(subject, accountKey)` appends one `ParticipationEvent { kind:
  'grant', subject, account }` unless a grant row for that account exists; a grant contributes a constant 1,
  undecayed. Called from `Avatar.recordFirstArrival` — first arrival, wherever the start location is — with the
  account's Compact subject. `regrant(accountKey, subject)` re-keys that one row when
  `CompactLogic.designateCompactCharacter` moves the designation — one entry, inside the consumer log's own queue,
  callable only by `CompactLogic` for the account it is designating (P24).
- **D30 — Elections.** One `election` document per vacancy, events `stood { subject, statement }`, `withdrew`,
  `closing-opened { vote }`, `crossed`, `closed`, `vote-opened { vote, closesAtS, candidates }`, `counted { winner |
  tied }`, `runoff-opened`, `reopened`, `seated`, `attested { by }`. The current election of a house is derived:
  while the seat is vacant, the latest document with no `seated` event — made on the first act that needs one
  (`stand`, `close`); while it is held, the latest with one. The closing count is a bill-shaped vote (`about:
  'floor:election:<house>:<n>:closing'`, answers `close` / `keep`) counted by `HouseCount` in the house's one stock
  and certified by D15's rule with the seat vacant. The vote is `askOwned({ secrecy: 'secret-changeable', method:
  'ranked', counting: 'standing', weighs: <stock>, electorate: 'compact', closesAtS, wipedWithAccounts: true })`.
  **At the close (G5)**, inside the vote's write turn and before sealing, `VoteLogic` walks `rollOf(weighs)`,
  recomputes each member's slip (`slipOf`), pairs it in memory with that member's scalar **as it stands then**, runs
  `RankedCount`, writes each round's totals to `Vote.rounds`, then seals as today — the rankings re-inserted shuffled,
  slips deleted. No weight and no name is ever stored on a ballot or published. A tie opens a runoff among the tied;
  a runoff with no ballots appends `reopened`. `attest` is refused unless
  `CompactApi.officeHolderOf('clerk-of-the-courts')` is **seated** and is the actor — never `holdsOffice`, whose
  vacancy walk would pass the duty to the PM (E3).
- **D31 — The capital seam.** The floor reads `InfluenceApi.standingOf(subject, 'capital')` and nothing else of
  capital. On this branch that is zero; the drive stages it through `InfluenceApi.stageStandingForTest` — an override
  map held in a `#` static of the Api, consulted first by `standingOf`, settable only in a test world. It stages any
  stock (labor has no faucet at all after W0, and the override step needs three houses). It is lost at a restart, so
  the drive restages after step 18's restart.
- **D32 — Dying with the accounts (G18).** Every floor row carries `wipedWithAccounts: true`: a bill's and an
  election's document, a bill's subject, every floor vote and each of its ballots. Three schema docs change their
  `reset:` to `wipe-except` — `votes` and `ballots` with `keep: { wipedWithAccounts: null }`, `documents` with
  `keep: { 'data.wipedWithAccounts': null }` (an equality on a missing field: every other row, exactly today's kept
  set) — each with its `because`. No code is added to the reset job. Drafts in a home and enacted laws carry no
  marker. Why not two new wiped collections: the records are path-addressed papers of the legislature's branch (the
  document rubric holds), a bill's subject must be a document either way, and the reset already has the verb.
- **D33 — Notices (G12).** The bill's author is told when it is seconded, carried (a house certified), enacted,
  vetoed or lapsed: at the event, `FloorLogic` words the row and tells the author's connected bodies, appending
  `told { what }` to the bill; untold ones are returned by `FloorApi.owedNotices` at the author's next entry
  (`Avatar.enter`, beside the court's read), found by the `author` key on the bill kind's card. No candidate notice
  exists.
- **D34 — The front page (G20).** `backend/FrontRoutes.ts` adds the Capital House's total capital and member count
  (`FloorApi.capitalHouseFigures` — the roll's sum and size) to the front payload; `Bands.tsx`'s Fund row shows them
  in place of its unwired figure. The row's label words: the appendix.
- **D35 — The dispatch event keeps its lock (W0).** `CommandDispatchedEvent` still fires and has one listener the
  plan's census missed: a settling `Ship` counts the acts aboard her. Deleting the taps' `restrictSubscribe` pair
  outright would have left the event open-subscribe — a snooping channel on private commands — so the lock stays,
  claimed at boot exactly as before: `ConsumerLogic.lockDispatchEvent` (was `installDispatchTap`, minus the
  subscription) holds the claim and admits the ship. The payload loses `locationTemplatePath` and
  `actorIdentityPath`, which only the labor tap read. `CreditRouting` is left in place with no production caller
  (authorship's reader for labor credit, for when labor has a faucet).
- **D36 — The grant's storage (W0).** A grant row is `{ kind: 'grant', subject, account, bucket: 0 }`;
  `participation_events` gains a unique partial index on `account` (only grant rows carry it). The scoring pass
  writes the grant beside the played figure as a second `participation` row under scope `grant`, read flat (never
  decayed); a pass also writes a figure down to zero for a subject that still reads one with no rows behind it (a
  grant moved away). `grant` and `regrant` run through one in-process queue and score at once, so the first read
  after arrival already counts 1. The grant gate is tighter than "the Avatar": the arriving body, for its own
  account and its own Compact subject.
- **D37 — `standing` keeps its presence/regard line (W0).** G15 rules the Play and Make lines only; the line under
  Play (*You have not yet shown up* / *You show up and take part*, and regard) is left as it was. ⚠ With no played
  bucket written it now says *You have not yet shown up* to everyone — a product question for the owner, not
  decided here.
- **D38 — The tap's tests (W0).** `ProducerLogic.engagement.test.ts` is deleted; the dispatch half of
  `ConsumerLogic.durability.test.ts` becomes *a dispatch writes no row in either ledger, and the event stays
  locked*. `db-performance.wire.test.ts` steps 2b and 4 and `db-performance-walk.spec.ts` asserted participation
  from acts; they now assert none is minted (the band read through `InfluenceApi.bandOf`, since `standing` prints
  none). Unrun in W0 — W8's drive runs them.
- **D39 — The census file is `.dirty.` (W1).** C-a2 hires a constable, mutes a player and files a case — rows the
  nightly reset keeps — so the harness's own rule (`declareFile`) names it
  `packages/wire/tests/floor.census.dirty.wire.test.ts`, not the plan's `floor.census.wire.test.ts`. W2 and W8 add
  their steps there.
- **D40 — `FloorLogic` lands empty in W1.** The vote substrate's floor statics are gated
  `FromModule('/platform/idea/api/FloorLogic#FloorLogic')`, and `lint:gates` refuses a gate naming a module that does
  not exist; the class (S1's file) is an empty `ApiLogic` until W4 fills it and puts `FloorApi` in front.
- **D41 — The roll is gated.** `InfluenceApi.rollOf` reads every account's standing as the world, private ones
  included, so it is gated to `VoteLogic` and `FloorLogic` (P24) — the only callers that weigh a house.
- **D42 — A schema doc's `reset.keep` may be an equality filter written out** (`{ wipedWithAccounts: null }`), beside
  the named derivations: `SchemaDoc` parses it (fields to scalars or null, no operator) and `gen:schema` emits it as it
  stands. The reset job is unchanged. The record-test fake now matches Mongo's `{ f: null }` on a missing field.
- **D43 — The poll surfaces never see a floor vote.** `list`, `one`, `vote`, `end` and `onAir` read only votes
  counted one each; a floor vote's number is `poll-no-such-poll` there. Owned votes are `tallyWhileOpen: false`, with
  no opener or host. `openedAt`/`closedAt` stay wall clock on every vote; `closesAtS` and `sinceS` are game seconds.
- **D44 — Two refusals from the substrate, worded by § The words:** `floor-not-compact` (*Only your Compact character
  takes part in the Compact.*) and `floor-vote-not-open` (*The vote is not open.*), in
  `content/reasons/floor/`. A ranking that repeats or names an answer the vote lacks, or a number on a ranked vote, is
  a defect `cast` throws: the floor resolves names and words *You ranked ‹name› twice.* before it casts (W6).
- **D45 — The count's arguments and reads.** `houseCount(n, stock, { carryShare, quorumShare, buildPeriodS }, atS?)`
  — the rule passed in (the settings are W5's). `positionsOf` answers `{ subject, answer, sinceS }`; the name is
  `FloorLogic`'s to resolve (W4). `nextCrossingS` is the first **whole** game second the count carries (checked
  against a brute-force scan). `drop` deletes the ballot and writes it again without its answer (a keyed write only
  ever sets fields), in the vote's turn.
- **D46 — The ranked count's edges.** More than half of the weight still standing wins; every answer tied at the
  bottom drops together; answers left all level are tied; an exhausted ballot counts for no one and is out of the
  majority's base; no weight at all — an empty ballot box — is no rounds. A ranked vote takes two answers or more
  (the 2–6 cap is the poll's). Its `totals` are first preferences, one each. ⚠ For the owner: a round's total behind an
  answer only one member ranked equals that member's weight — G5 publishes totals as ruled; noted, not changed.
- **D47 — The subject write's second door (W2, B1).** S20 gave code-made subjects their readers but no write:
  a party's chat, a committee's channel and a bill's subject are written with no titleholder acting. So
  `DocumentApi.saveSubjectFor(path, data)` — the plain write's funnel pinned to the `subject` kind, gated to
  `SubjectLogic` — writes them, and a reader's fork under a parent whose children are anyone's. `makeFor` calls it
  then `setReadersFor`; `closeFor` calls it.
- **D48 — `SubjectApi`'s reads beyond the plan's list (W2, B1).** `readableBy(actor)` (the list), `readableFor(person)`
  (gated to the forum source — it names somebody else's private subjects), `mayPost` (readers, then a closed subject),
  `audienceOf` (a chat's audience), `readersWord` (the list lines), `allowReader` (`chat promote`'s members, in the
  promoter's own frame), and `AccessApi.mayReadAs(person, path)` — the one read rule asked for somebody not acting
  (the chat fan-out and the forum source run when the viewer is not the actor). All are the subject's own questions;
  none is a second rule.
- **D49 — No channel class survives.** A chat channel is the `Subject` value itself (its `open-chat` surface carries
  `anonymity`); a board is `BoardView { subject, organizer }`; `Entry.board` → `subject` (path) + `organizer`, and the
  promoted thread's stamp is `promotedTo`. The forum source keys board subscriptions by path, the wire's
  `ForumSubjectRecord` is `{ id: path, path, title, parent, audience: public|private, surfaces, closed,
  openObjections }` (no `grain`, `handle`, `surfaceRefs`), a board scope is `{ id: path, organizer? }`, and
  `ForumEntryRecord` carries `subject` (path) and `promotedTo`. `SUBJECT_SURFACES` is declared closed by design.
- **D50 — Words.** Every new line is a `content/reasons/subject/` row with § The words' text. `subject-made-private`
  ("a private branch") takes the home case's tail (*`title readers ‹path› public` opens it*) — § The words gives
  only the middle (⚑ owner to confirm). Four existing hard-coded lines became rows with their old words
  (`forum-no-board`, `forum-not-ordered`, `no-such-channel`, `not-channel-member`); `forum on`, `chat on` and
  `chat anonymity` keep their replies but name the subject's path. `subject list`, `forum list` and `chat list` print
  `‹path›  [public|private]` (D19). The DM over-cap line said `chat make <name>`; it says `subject make <name>`, then
  `chat on <name>` (⚑ the requirements' own replacement, worded here).
  ✅ The owner confirmed both composed wordings (2026-12-11: *"the other two are fine"*).
- **D51 — A fork lights nothing** (as `forum promote` did before): the child subject is made with no surface, and
  whoever holds its path lights it. The fork's chat line in the old reply is gone with its words.
- **D52 — `recall`'s forum hits are the subject's readers'.** `recallForums` skips a post on a subject the asker may
  not read; its command was `forum thread <id>` (no such subcommand) and is `forum read <path> <id>`.
- **D53 — Packs.** A subject file needs `path:`; `audience:` is refused (readers are the path's); `ordered: true`
  lights the ordered forum. A vanished file closes its subject (`closed: {}`) — archive-never-reap. The dead
  `loadStamped` / `write` strategy hooks are deleted (the subject strategy was their only user); `isArchived` is
  the strategy's say.
- **D54 — Places.** A committee's channel is `/compact/committees/<slug of the committee's name>`, titled
  `<name>-committee`; the party chat is titled with the party's name. `SubjectCatalogue`'s boot entry is deleted
  (per path, on use); `ChannelCatalogue` keeps its entry (the history rings).
- **D55 — `standing` drops its presence/regard line** (owner, 2026-12-11: drop the presence line). It printed *You
  have not yet shown up.* under Play to everyone, since nothing writes played buckets. The Play and Make lines stay;
  the Fund line is untouched. Supersedes D37. `selfview.spec.ts` reads *Play: the grant only* instead.
- **D56 — A chat frame carries its subject's PATH beside its title (W3).** The client's `Frame` gains `channelId`
  (`payload.channelId`, the path); `channelName` stays the title a line shows. The terminal's channel filter, the
  line menu's Reply (`chat <path> `) and the phone's `#` suggestions use the path, never the title (a title like
  *The Standing Act* is not a word a command can name). Nearest pattern: the `channel:<path>` tag W2 already sends.
- **D57 — The forum's navigation is (subject path, organizer) (W3).** `forumNav` is `{ subject, organizer,
  threadId }` (was `boardHandle`, `boardId`); the board scope sends `{ id: path, organizer? }` (D49). The landing
  list keys and opens a row by path + organizer (a subject lighting both forums sends two rows with one id).
- **D58 — The rail and header show the path (W3).** The rail is a tree by the record's `parent` (roots and siblings
  by path; a subject whose parent the viewer cannot read is a root), each row its title over its path (a nested
  row: the part below its parent). The header's grain tag and handle line are gone; it shows the path, and a closed
  subject shows § The words' closed line (*‹path› is closed. It continues at ‹pointer›.*). The rail's footnote is
  the requirements' one sentence; its empty note and the forum landing name `subject make` / `forum on` instead of
  `forum make`. No client button sent a retired subcommand (grep empty), so none was rewired.
- **D59 — The bill register's row sits in its class's folder (W4; owner ruling 2026-12-11).** The row is
  `/compact/legislature/floor-register/bill` (was the plan's `/compact/legislature/idea/BillRegister`): `lint:folders`
  counts every folder named for no class as a subject folder, and the plan's path cost two (`/compact/legislature`,
  `…/idea`); this costs one, raised 841 → 842 by ruling. It still files `/compact/legislature/bills/<n>`, owner
  `/compact/legislature`. W6's election register is `…/floor-register/election`.
- **D60 — `lint:subcommand-words` 53 → 55 (W4; owner ruling 2026-12-11).** `bill drop` (flat `drop`) and `bill draft`
  (ranching's flat `draft`) — `bill draft` added to the floor's sheet words; the ruled maximum is now 58.
- **D61 — Three settings now, not one (W4).** The live count in step 3 prints quorum and "not yet carried", so
  `legislature.carryShare` and `legislature.quorumShare` are declared beside `legislature.secondLapseSeconds`, valued
  as the Settings table says (`settings/social/legislature.yaml`). The other four are W5's.
- **D62 — A house with no weight has no quorum (W4).** `HouseCount.quorumMet` is `total > 0 ∧ present ≥ share ×
  total`; before, an empty house (the Labor House at go-live) read *quorum met* with nothing present.
- **D63 — A draft carries the floor's markers beside the law (W4).** `--amends` keeps the law's own `title` and
  text and adds `amends: <law path>` and `billTitle`; `bill amend` adds `bill: <n>` (D7). `file` strips all three
  before freezing, so a version's `body` is the law alone (D8's write stays clean). A new law's skeleton is
  `instrument: directive`, `status: draft`, `version: v0`, no articles. A draft's name is its title's words,
  hyphenated (the transcript's shorter `capture-labor-standing` is not a derivable rule); an amendment's is
  `bill-<n>-amendment`.
- **D64 — `bill amend` needs a version on the floor (W4).** § The words word the new version's reply as *version
  ‹v−1› stays on the floor until then*, true only beside a version on the floor, so a bill still seeking its first
  second is refused *Bill ‹n› is not on the floor.*; a lapsed one *… is lapsed; it cannot be amended.* `bill second`
  seconds the newest version waiting; with none waiting and one on the floor it is *already on the floor*.
- **D65 — The W4 stages derive, nothing is appended for them (W4).** *Seeking a second*, *on the floor* and the
  unseconded lapse are read off the versions, the `seconded` events and the clock (D3); the lapse appends no event
  (W5's reconcile adds `lapsed` when the notice needs it). An event kind the stage function does not know throws.
  One write turn for the whole floor (D11's chain, not per record — the floor's writes are few).
- **D66 — `file`, `second`, `support`/`oppose`/`drop` need the Compact character; `draft` and `amend` do not (W4).**
  A draft is a private paper in a home; putting anything before the Compact is a Compact act (*Only your Compact
  character takes part in the Compact.*). The own-account check of D17 reads the account's `playerIds`, so no
  character of the filer's account seconds its version.
- **D67 — How the text and diff print (W4).** The law kind gained a `paper` template (title, preamble, each article
  and provision by id, a provision to a line): `bill <n>` prints the version's text from it, then — for a bill that
  amends a law — *Diff against ‹law›:* and the changed lines marked `+`/`-` (unchanged lines are not repeated). A new
  law has no diff section. `DocumentApi.diffOf(path | null, kind, data)` takes the frozen body as data (it is at no
  path) and returns its lines with the diff (`DocumentDiff`, in `lib/document/Edition.ts` beside `DocumentPages`).
  ⚠ The template also changes what `read` shows of any law (its text, where it showed a title line).
- **D68 — The docket's empty lists (W4).** *Seeking a second: none.* and *On the floor: none.* follow the transcript's
  *Awaiting the Prime Minister: none.*; *Recently:* is omitted when empty, and lists every closed bill, newest first
  (bills die nightly with the accounts, so the list is the day's). ⚑ Both are readings of the transcript, for the
  owner to confirm.
- **D69 — `BillLedger`, a value class (W5, B1).** D3's stage function and everything the clock makes due live in
  `lib/governance/BillLedger.ts` — pure, built from the bill's record, the windows and each house's `HouseCount`
  (moved in time with `HouseCount.at`), never reading the store or the clock: the `HouseCount` precedent, and what
  makes *every stage transition as a pure function* unit-testable. `FloorLogic` appends what it says is due and does
  what each event entails. Genuinely new beside S5/S6: neither counts a bill's stages.
- **D70 — The events (W5).** `crossed`, `voided`, `certified { by: itself | the Speaker, support%, oppose% }`,
  `held { reason }`, `released`, `vetoed { reason }`, `enacted { how: signed | silence | overridden }`, `lapsed { how:
  unseconded | floor }`, `told { what }` — each per version and house where it has one. *Passed* is derived (the
  version's second certification), never appended.
- **D71 — The floor lapse (W5).** Counted from the bill's **first** second, so an amendment does not reset it; it
  applies only to a bill that has not passed (*"60 days on the floor without passing"*) — a vetoed bill has passed, so
  it stays on the floor until the houses override it (or the nightly wipe).
- **D72 — A hold over the window's end (W5).** A held count does not certify itself; released after its window's end,
  it is decided **at the release** — certified if it still carries then, else void (N1's rule at the moment the hold
  lifts). `chamber certify` on a held count certifies it.
- **D73 — Whose house a Speaker acts in (W5).** `certify`/`hold`/`release` act in the house whose Speaker seat the
  actor holds (`holdsOffice`; the first, in the houses' order, for a test seam that seats two). Every refusal checks
  the seat first; the PM holds no Speaker seat, so cannot stand in.
- **D74 — ⚠ The roll is read now (W5, risk 3's neighbor).** A crossing is found from the count *as the ballots and
  standings stand at the reading*, moved back in time; a standing that changes between readings is therefore applied
  to the past it was not there for (a house crossing only because of standing granted later is stamped before the
  grant). The wake and every read keep the gap short; the drive stages the third house's labor with a **fresh**
  position, after the veto. For the owner/W8: a standing change could poke a reconcile (the faucet's write is the
  natural moment), or a crossing be floored at the latest reading — neither built here.
- **D75 — `chamber`'s lines (W5).** § The words govern where they differ from the transcript: quorum in weight
  (`Members: 14 · quorum 1,000 of 3,000`, no *present*); *carried at* and *deadline* print the full time words; the
  list line omits *waiting certification* when nothing waits; a held count is listed under *Held*, not waiting; the
  room line prints only when the room's subject exists (W6 ships it); a Speaker's *(since …)* prints only when the
  record has one — W6's election records it; a seat filled by the test seam has none.
- **D76 — A missing reason is the logic's refusal (W5).** `bill veto`'s and `chamber hold`'s `reason` are not required
  by the parser, so the words' *A veto needs a reason.* / *A hold needs a reason.* answer, not the usage line.
- **D77 — `DocumentApi.enactLaw(billPath, kind)` (W5).** It takes the kind (the kernel names `law` only in
  `FloorLogic`, D8) and refuses a target holding another; `enactment` is a write beside `save` in the funnel, refused
  for a filed kind. It writes the enacted version's body with `status: in-force`, `version` the next `vN` (`v1` for a
  new law), `enactment.when` the game date, `deliberation: [the bill's path]`. The `enacted` event is filed first and
  `enactLaw` reads it — the pin.
- **D78 — *Recently* lists a veto (W5).** § The words' `12 vetoed: "‹reason›".` is shown while the vetoed bill also
  stays in *On the floor*; once overridden it reads `12 overridden — enacted.` A passed bill is under *Awaiting the
  Prime Minister* only.
- **D79 — The crawl's lines (W5).** The self-certified carriage is the transcript's line; a Speaker's, an enactment
  and a veto are § Elsewhere's. Offered through `StreamApi.offerRealmLine` to hosts on air; the drive casts no
  streamer, so no step reads them yet (W8).
- **D80 — An empty Capital House sends no Fund row (W5).** The front route drops the slice when no member holds
  capital (the hiring block's *an empty slice is not sent*); otherwise `capitalHouse: { capital, members }`.
- **D81 — The drive's clock (W5).** A blocking drive's jump is a game day at most (`test clock … SPAN step`), so P
  shortens `conviction.buildPeriodSeconds` and the windows with `config` to an hour or two each; the Capital Speaker
  is seated by the test seam from step 1 (so step 1's `chamber` reads a Speaker for Capital until W6 elects one).
- **D82 — `ElectionLedger`, a value class, and `HouseCount.walk` (W6, B1).** An election's phases, what the clock
  makes due and every act's refusal are pure in `lib/governance/ElectionLedger.ts` (the `BillLedger` precedent, D69);
  `FloorLogic` appends and does what it asks (open the vote, count it, seat, run off, reopen). D15's chain — crossing,
  window, certify-or-void — moved onto `HouseCount.walk`, so a bill's houses and an election's closing count walk one
  rule (BillLedger keeps only the hold).
- **D83 — D74 fixed: no crossing before the last reading (W6).** `HouseCount.walk` floors a new crossing at
  `notBeforeS` — the floor's last reconcile in this process, or after a restart the record's newest event (each was
  appended at a reading). With standings unchanged it moves nothing true; a standing changed between readings no
  longer reaches back past the reading before it. Nothing new is persisted. Unit: BillLedger (3) and ElectionLedger.
- **D84 — The house's organization row is `/compact/legislature/organization/capital-house` (W6).** The folder rule
  (a family folder named for its class, no new subject folder) moved it from the plan's `…/capital-house`; the claim in
  `pack.yaml` names that path.
- **D85 — The executive override does not reach an organization an elected seat heads (W6, P23).** The proprietor test
  (`EmploymentLogic.isProprietorOf`) carried the Prime Minister's override over every organization, so the PM could set
  readers AT `/compact/legislature/capital`. An organization whose appointing authority is an office with no
  `appointedBy` (a Speaker's) now answers to its seat alone; every other organization is unchanged. Tests:
  `AccessRegistry.house-pen.test.ts` (an ancestor's setting does not govern once the Speaker set one; the PM refused
  at it, seated or vacant) — the PM case fails without the change (B2).
- **D86 — `CompactApi.seatElected(officeKey, playerId, electedBy)` (W6).** The third argument is the electing body
  (*Capital House*) for the elected-seating row `office-ticker-elected`, which the office row cannot supply. An
  appointed seat reaching it throws.
- **D87 — Elections are filed at `/compact/legislature/elections/<stock>/<n>` (W6).** The folder is the house's stock
  (`capital`, `producer`, `consumer` — the engine's word, P25), so the Labor House's is `producer/`;
  `FloorRegister.file` takes the folder. Numbered per house; one per vacancy, made by the first `stand`/`close`/`keep`.
- **D88 — Few candidates and empty votes (W6, ⚑ P16).** A ranked vote may now have ONE answer (a sole candidate still
  needs a ballot to win). Nominations closing with nobody standing, a first vote nobody cast in, and a winner no longer
  their account's Compact character each reopen nominations (`reopened { why }`); only the empty runoff is worded
  (*Nobody voted in the runoff…*), the others print nothing beyond nominations open again — for the owner.
  ✅ **Resolved (owner, 2026-12-11; W8, D103):** each reopen has its words — *Nominations closed with nobody standing.
  They are open again.* · *Nobody voted. Nominations are open again.* · *‹name› can no longer take the seat. Nominations
  are open again.* — shown where the runoff's line is.
- **D89 — Reopened nominations keep their candidates (W6).** Those who stood still stand (they never withdrew); the
  closing count starts afresh with a new vote.
- **D90 — Composed lines (W6, ⚑ owner to confirm).** `election <house>` with nominations open heads with the list's
  own line unindented (no head is worded for it); the list's closing part says *certifies itself ‹time›* once it
  carries (the transcript words only *not carried*); a round's share is of the weight behind a candidate in that round;
  the transcript's *Rankings: …* prints each ballot as its reply does (`1. Wren, 2. Ash`), ballots joined by `; `; a
  seat filled with no election on record shows only its holder. `withdraw` with the seat held says *You are not
  standing.*
  ✅ **Resolved (owner, 2026-12-11):** kept as built — the open-nominations head reusing the list's line, rankings
  joined by `; `, and *certifies itself ‹time›* on a carried closing count.
- **D91 — The drive's cast (W6).** The Capital seat starts vacant; K is Clerk by the seam (`offices:
  ['clerk-of-the-courts']`); SP is an ordinary member (step 8's labor). Step 9 runs LAST, with W — elected in step 16 —
  as the Speaker. Step 16's twins run in the Consumer House at once: two bystanders with equal staged standing, one
  ballot each, tie → runoff → nobody votes → reopened. The office-changed event is asserted through `office` (no
  streamer is cast to read the crawl; W8).
- **D92 — Owner rulings 2026-12-11 (W6).** `chamber release` is a ruled sheet word: `lint:subcommand-words` 55 → 59
  with `election stand|close|drop` (the ruled maximum); `election vote|withdraw|keep|attest` collide with nothing.
  `chamber <house>` shows the roll as a count only, as built. W4's D63, D67, D68 and the unmentioned waiting version
  are confirmed as built.
- **D93 — The floor's view types live in `@saxonberg/types` (W7).** `HouseFigures` … `ElectionView`, `FloorDocket`,
  `BillView`, `ChamberView` moved there (with `FloorDiffLine`, the server's `DocumentDiffLine` by shape) so the client
  and the source speak one shape; `api/floor.ts` re-exports them (the `press.ts` precedent), so no server importer
  moved. The source's params and snapshot are `FloorSubscriptionParams` / `FloorSnapshot`; the change key is the
  scope's word, always `replace`, the whole read (`WhichSource`'s shape).
- **D94 — The pokes (W7, P17).** `FloorLogic.pokeScreen()` after every filing (`refile`, `fileElection` — which covers
  each reconcile that appended, since an append is a filing; the first filing now goes through `refile` too) and
  every position cast or dropped (`hold`, `drop`, `closing`). A secret ballot changes no read, so `ballot` pokes
  nothing. `null` holder: every read is public.
- **D95 — One walk of the floor for the reads queued behind it (W7).** Every read reconciles first and the screen asks
  three or four scopes at once; measured on the dev world (10 bills, 14 accounts, Atlas) each read took 6–18 s and
  they queued in the write turn, so a page took ~25 s to answer. `FloorLogic.reconcile` now joins a reconcile
  already queued and not yet started (never one that has started — it may have read the clock first), and the
  source asks every distinct scope at once. ⚠ The cost underneath is not fixed: `VoteLogic.houseCount` calls
  `InfluenceApi.rollOf`, which reads every `users` row, per house per open bill per read — for the owner / W8.
- **D96 — The screen never decides who may act (W7, P5).** A button shows by the STAGE the record is at (`second`
  on a bill seeking one, `certify`/`hold` on a count waiting, `sign`/`veto` in the PM's window, `attest` on an
  unattested seat), never by the viewer's seat or position; the law refuses, worded by its row, in the terminal.
- **D97 — The panel is the client's, from the `bill` scope (W7).** Not a server card: the card surface's one birth
  path is a command, and no command opens a bill card; the panel is a page of the screen. On the phone it is full
  screen (`bill-sheet`).
- **D98 — Free text and the ballot (W7).** A veto's or hold's reason and a statement are a field named by the sheet's
  argument (`reason`, `statement`) beside the word — the forum composer's pattern (`ForumView`'s ComposeBox); an
  empty field still sends, and the law's refusal words it. A ranked ballot is composed by picking candidates in
  order (a pick again takes it off), the command shown as it is built, then `vote`.
- **D99 — The fallback tests (W7).** Every mode has a stage now, so the visible-fallback tests ask for a saved
  arrangement the client cannot draw (`watch: mine`) instead of `govern`.
- **D100 — `bill draft`'s title is one word or a quoted phrase (W7, found by the walk).** It was `greedy`, which keeps
  the quotes literally, so `bill draft "Walk"` titled the bill `"Walk"` — quotes and all — on the docket, the card and
  `Filed bill 14, ""Walk""` (hidden in the drive, whose author rewrites the title). Now as `veto`/`hold`'s reason
  (W5): the quotes are the phrase's edges. ⚠ **Unwalked**: the fix landed after W7's walk and no walk has run since.
- **D101 — The floor settles: a read with nothing due does not walk it (W8).** D95 coalesced the reads; the cost
  underneath was every read walking every bill. `FloorLogic` keeps what the last walk left — the earliest moment anything
  falls due (or none), the write count, and the settings it was walked at (the windows, the rule, the Speaker vote's
  window) — and a reconcile that finds the game clock short of that moment, nothing written and the settings the same
  returns at once. A write is what pokes the Govern screen (D94: every filing, every position cast or dropped), so the
  poke became `written()`, which also counts. A walk that something wrote during — its own appends included — does not
  settle the floor; the next read walks again and finds it so. D83 holds: a skipped read is still a reading
  (`lastReadingS`), so no crossing is stamped before it; D11's true times and append-if-absent are the walk's, unchanged.
  ⚠ **A standing change wakes nothing**: a roll's figures and any crossing a standing change makes move at the next
  write, deadline or restart. Nothing in the kernel says *standing changed* (no event, no revision), and a fingerprint
  would need a new `asWorld` site (`lint:world-reads`). For the owner / the capital faucet: its write could unsettle
  the floor. Unit: `FloorLogic.reconcile.test.ts` (6 new cases — no roll read on a second read, a write and a deadline
  and a changed window each make the next walk; each fails with the skip disabled, B2).
- **D102 — One roll per stock per walk; positions and names once (W8).** The walk reads the three rolls at once and
  keeps them; every count in it and in the reads while settled uses them. `VoteApi.houseCount` re-read the vote, its
  ballots and the roll per house per bill, so `FloorLogic` now builds `HouseCount` itself from `VoteApi.positionsOf`
  (read once per vote until the next walk or write) and the kept roll — the same count; `houseCount` is unchanged
  (its callers are the unit tests). The names a docket prints (`PlayerApi.storedNameOf`) are read once per walk.
  `InfluenceApi.rollOf` is untouched (the capital-faucet merge moves it to `StandingApi`). **Measured** on a wire world
  (fresh database, ten bills on the floor, fourteen accounts, Atlas; scratch file, not committed): before — `bill`
  13.2–17.3 s, `chamber` 5.5–9.3 s, `chamber capital` 5.7 s, `election` 5.7 s, `bill <n>` 7.9–11.3 s; after the skip
  and the roll alone — `bill` 4.9–5.4 s, `chamber` 0.42–0.46 s, `election` 0.53 s, `bill <n>` 2.0–2.4 s (the positions
  and the vote re-read per house); after the positions and names (a fresh world, the final code) — a
  settled read: `bill` 0.33–0.41 s, `bill <n>` 0.26–0.73 s, `chamber` 0.46 s, `chamber capital` 0.53 s, `election`
  0.56 s; the first read after a write walks the floor: `bill` 3.1 s (ten bills, three houses each).
- **D103 — Why nominations reopened, worded (W8; owner 2026-12-11).** `ElectionView`'s `reopened` is `{ why, name }
  | null` (was a boolean for the empty runoff only); a `reopened` event for an ineligible winner carries the winner's
  `subject`, so the line can name them. Three rows beside the runoff's in `reasons/floor/election/lines/`
  (`floor-election-reopened-nobody-standing`, `-empty-vote`, `-ineligible`; the runoff keeps `floor-election-reopened`);
  the Govern screen words the four in `floorWords.ts`, where it already worded the runoff's.
- **D104 — Step 18 reads every earlier read again, as text (W8).** Before the restart the drive reads `bill`, each of
  the six bills, the three houses, `chamber` and the three elections, and the enacted law's and the Capital election's
  documents; after it (standing restaged, the Prime Minister, the Clerk and the Speaker NOT re-seated) each must read
  the same, then the seat in `office`, the Speaker's pen and the Prime Minister's refusal. Step 16's stored-ballot
  check moved to the step's end, so a failure there stops nothing later steps stand on (B2 grouping).
- **D105 — The soak drive (W8).** `floor.soak.dirty.wire.test.ts`: two `[span]` steps on the real windows, nothing
  shortened — a week of held positions (daily, support only grows; the Capital count crosses and certifies itself;
  each position weighs its full standing at the week's end) and the lapse/the Prime Minister's window (14 days
  unseconded lapses; a bill two houses pass is enacted by silence). The decay is stated not exercisable in the file's
  header and the first step's name. Consumer standing staged large so the cast alone makes the Consumer quorum in a
  world of any size. Not run (the soak lane's, after merge).
- **D106 — The law pack's notes (W8, G17).** Notes only, no provision's `text`: the Votes Act's header (the
  legislature's votes shipped), 0.3's state (only the floor's votes are `compact`), 1.2's state (codified with
  different words — support and oppose), 2.1's state removed and its deliberation names the electorate check; the
  Standing Act's header (ConvictionLogic and ParticipationLogic gone; the faucets off and the grant), 2.1's state
  (codified in part — the Compact character's own standing), 5.1's state removed and its deliberation names
  `HouseCount`; the Offices Act's header (offices are rows; the Clerk is in code) and S.2's state (contradicted in code
  — the Capital Speaker holds a pen). **Provisions whose TEXT the build contradicts** (for the owner's law
  conversation): Votes 0.1 (*every vote asked today is secret and changeable* — bill votes are public); Votes 1.1 (*at
  least two answers* — a ranked Speaker vote may have one, D88); Votes 1.2 (*yea and nay* — support and oppose); Votes
  2.2 (every vote secret, ballots destroyed at close — bill positions are public by name and kept); Standing 0.1, 1.2,
  1.4 (records written on every command — both faucets are off); Standing 1.1 (the formula gains the grant); Standing
  2.1 (labor and capital summed across an account's characters — the roll weighs the Compact character's own); Standing
  3.1 (participation halves — the grant never decays); Offices S.2 (the Speakers hold no pen — the Capital Speaker
  holds one); Constitution III.4 (no law changes a chamber's method unless it passes it — the shares and windows are the
  PM's `config` settings today). And a gap, not a contradiction: Constitution III.5 (a chamber may remove its Speaker —
  no removal is built).
- **D107 — Owner confirmations recorded (W8).** W4's D63, D67, D68 and the unmentioned waiting version were confirmed
  as built (2026-12-11, D92); D88's and D90's ⚑ are resolved above; D100's fix is unwalked.
- **D108 — A standing change unsettles the floor (master merge; D101's follow-up).** `StandingApi.revision()` — a
  process counter bumped after every standing write lands (append, `grant`, `regrant`, a scoring pass, `refoldLedger`,
  `accountChanged`, a gift, an award, a reversal, the login's re-answer, a staged figure; a write that throws still
  counts), gated to `FloorLogic` (it says only that *something* changed). `FloorLogic.settled` keeps it beside the write
  count: a moved revision makes the next read walk and re-read the rolls; a walk a standing changed during does not
  settle. No `asWorld`, no event, no listener (decided by the coordinator's brief: the cheapest counter on the side that
  writes). ⚠ Decay is not a write — a fading figure reaches the floor at its next walk. Units: FloorLogic.reconcile
  (+2), StandingApi (+2). floor.md's pitfall *a standing change does not wake the floor* is gone.
- **D109 — `standing`'s Make line once labor can be nonzero (master merge; G15, D55).** Master's labor merit awards are
  ledger lines folded into Make, so Make can be nonzero with the faucets off: Make prints its row *Make: none yet* only
  while the account's labor is zero, else master's own *Make (creation): <band>.*. The zero test is
  `InfluenceStanding.isNone()` — a guard on the value class, not a threshold in the controller
  (`lint:controller-decisions` 493 holds; the first cut put `scalar > 0` in the controller and rose it to 494). Play
  keeps *the grant only*; the presence line stays dropped; the Fund line and `--ledger`/`--held` are master's.
- **D110 — The floor's standing seams on `StandingApi` (master merge, the owner's "standing is standing").** S8–S10 moved
  off the deleted `InfluenceApi`/`ConsumerApi`: `StandingApi.rollOf(stock)` (gate unchanged: VoteLogic, FloorLogic),
  `StandingApi.stageStandingForTest` (the `#staged` map still answers `standingOf` first; InfluenceApi.test's two cases
  ported to StandingApi.test), `StandingApi.grant('consumer', subject, account)` /
  `regrant('consumer', account, subject)` (gates unchanged; the stock is the first argument per the ruling). The taps
  stay deleted on the merged code: master's `installDispatchTap`, `installEngagementTap`, `appendFromEngagement` and
  `LaborLogic.engagement.test.ts` were dropped again; `lockDispatchEvent` (D35) keeps the event's receive lock.
- **D111 — The stock word is `labor` everywhere the floor wrote `producer` (master merge; supersedes D87's folder).**
  FloorLogic's `HOUSES`, BillLedger's `STOCKS`, the `/auth/test-standing` route, the wire harness, `floor.dirty`,
  `floor-walk`, and the unit tests; elections are filed at `/compact/legislature/elections/labor/<n>` (the folder is
  the stock, D87's rule). No content row named the old folder.
- **D112 — Master's `TestHooks.capitalCount` re-based off the conviction store (master merge).** It held a scratch
  conviction position (the store the floor deleted in W1) to read the Capital House's quorum weight; it now reads each
  named account's Compact character's capital standing exactly as the roll does (`AccessApi.asWorld` +
  `StandingApi.standingOf(subject, 'capital')`) and sums — same `{ total, each }` for `capital-faucet.dirty`.
- **D113 — `CapitalSplit.parse` became its constructor (master merge, a ratchet).** The merge would have raised
  `lint:lib-statics` to 334: master's new `CapitalSplit.parse` had been offset on master by a conviction static the floor
  had already deleted. Caller audit: StreamLogic only (plus two tests) — construction, so it belongs on the value class
  (CLAUDE.md, the 2026-12-11 audit: never `@internal`): `new CapitalSplit(data)`. 333 holds.
- **D114 — Your own position and ballot, marked (W8b; the owner's ruling 1, 2026-12-11).** A fifth floor scope, `mine`
  (`FloorMine` in `@saxonberg/types`: positions · ballots · `speakerOf` · `primeMinister`), the only scope that is not
  everyone's. Chosen as the narrowest correct path: a subscription already names its session's own body
  (`sub.holder()`), so `FloorSource` reads `mine` per subscription — never coalesced, never pushed to another — by
  asking that body to read ITSELF: `Citizen.ownFloor()` (gated `FromModule(FloorSource)`) →
  `ExecutionContextApi.runAsSelf` → `FloorApi.mine()` (gated `FromMixin(Citizen)` where the caller IS the actor, by a
  non-null identity path) → `FloorLogic.mine()`. A command was rejected: it would print to the terminal (a P16 line the
  sheet does not have) and the screen would still have to be told. The ballot is `VoteApi.ownRanking(n)` (gated to
  FloorLogic): the actor's own slip, `slipOf(n, account)`, through `castingVoter` — so only the face that may cast
  reads it back, nothing is written, a closed vote answers null (its slips are gone), and no argument can name anyone.
  The G5 property test now reads every voter's own ranking back mid-run and checks the stored rows unchanged. Pokes: a
  floor write (`null`) re-reads every `mine`; a ballot pokes its voter's BODY (`SubscriptionApi.poke(floor, body)`),
  which re-reads only that body's `mine` and no public scope (D94's *a ballot pokes nothing* is now *its voter's own
  screen only*). The card marks the position (`aria-pressed` on `support`/`oppose`); the elections page prints *Your
  ballot: 1. Wren, 2. Ash* (the owner's words — no *You can change it until …*; that stays the terminal's reply).
  ⚠ A non-Compact character of the account sees no position and no ballot (it cannot hold one — `castingVoter`);
  a seat changed outside the floor (`office`) reaches an open screen at the next floor write or a re-opened page.
  B1: `FloorApi.mine`, `VoteApi.ownRanking`, `Citizen.ownFloor` and the `FloorMine` type are new surface the plan's
  table did not list — each the narrowest seam the ruling needs (no new mixin, Api, class or kind).
- **D115 — A seat's buttons to its holder alone (W8b; the owner's ruling 2).** `certify`/`hold`/`release` show only
  when `mine.speakerOf` holds the house; `sign`/`veto` only when `mine.primeMinister`. The seats are asked as the law
  asks them — `CompactApi.holdsOffice`, the check `certify` and `sign` make — so the screen never shows a button the
  law refuses nor hides one it admits (the Speaker and PM rows carry no `appointedBy`, so `holdsOffice` is the seated
  holder exactly). D96 stands for every other button (by stage); the server still refuses everyone else (P5). `attest`
  (the Clerk's) is unruled and stays by stage.
- **D116 — Labels kept; Fund's singular (W8b; the owner's ruling 3).** *Houses*, *Positions*, *Text*, *Speakers*, a
  house page titled with its word, the phone's *‹ ‹page›*, *Room:* as a link — kept as built until the Govern design
  session. Fund's row is `capitalHouseLine` in `floorWords.ts` (*1 member*, *members* otherwise), the front page's
  one printer of it; the walk's pattern accepts both.
- **D117 — `check-object-verbs`'s stale `ConvictionApi` exemption removed (W8b; the coordinator's brief).** The store
  was deleted in W1; the exemption list is 56 now and the census holds at 0.
---

## ⭐⭐ Host placement

| thing | host | what composing it claims · share that answers yes |
|---|---|---|
| a position, its age, its holder | a `Ballot` row | a person who never takes one holds nothing — no field on `Avatar`, `User` or `Character` |
| candidacy, statements, the result, the attestation | the `election` document | the same |
| a bill's author, seconder, certifications, the PM's act, told notices | the `bill` document | the same |
| the grant | a `participation_events` row | one per account |
| the Speaker's pen | an `Organization` row + a title claim | one seat; the other two Speakers get none in this build |
| `bill`, `chamber`, `election` afforded | `CitizenMixin` (every `Avatar`) | **⚑ P2 flag 1** — 100% of hosts may read all three; acts are refused by the model. Innate by the requirements |
| the grant's trigger (`ConsumerApi.grant` in `recordFirstArrival`) | `Avatar` | **⚑ P2 flag 2** — a call, no field. Every account's **first** character answers yes once; every later character and every re-entry is a no-op by the dedupe |
| the owed-notice read in `Avatar.enter` | `Avatar` | **⚑ P2 flag 3** — every entry asks; only a bill's author ever has one (a handful of accounts at go-live). The court's and hiring's reads sit in the same place for the same reason. Ruled in by G12; the placement is still the owner's to accept |
| six optional fields + the marker | `Vote` rows | **⚑ P2 flag 4** — absent on every poll and jury; present on floor votes only. Absent, never stored null |
| three optional fields + the marker | `Ballot` rows | kept only by the mode that needs them (the collection's existing rule) |
| `surfaces` | the `subject` document | every subject has at least one once lit; `children`, `closed`, the marker: absent on almost all |

**P13, a person and an NPC.** Nothing here is a state of a body. Voting is a Compact character's (an account's), which
an NPC cannot be by arithmetic; no NPC host gains anything. **P21.** No class gains a cluster: the floor's rules are
in `FloorLogic` and two value classes.

**The guard test.** No guard re-narrows a host: who may act is asked of the seat, the account or the record, never
of a class.

---

## Convention conformance

- **`props:` / `cast:`**, **Locations**: no places, things or agents are added.
- **Namespace:** the build's template rows are `/compact/legislature/capital-house` (an `Organization`),
  `/compact/legislature/idea/BillRegister` and `/compact/legislature/idea/ElectionRegister` (class
  `/platform/idea/registry/FloorRegister` — a register's template path must sit under the branch it owns), shipped
  in-tree by the platform pack beside `/compact/archive`. Documents: `/compact/legislature/…`, `/compact/committees/…`,
  `/platform/help`, homes. No new root.
- **Module scope · import boundary · categories:** one Api (tail `SecurityApi.decorateApiClass(FloorApi)`), one logic
  singleton, one registry-role class, one source, two value classes in `lib/vote/`, controllers, views, rows. No new
  category, no free helper, no exception marker.
- **Verbs on objects:** `FloorApi` statics take no world object first (`lint:object-verbs` stays 0).
- **P3 — refuse, skip, throw.** A refused act is `{ ok: false, reason, facts }`; a count skips a ballot whose subject
  is not on the roll; a reason row that does not word throws (the `CompactLogic.announce` precedent); an event whose
  kind `FloorLogic` does not know throws at read.
- **P4 — no duck typing.** `Avatar`'s account read is asked through the existing `AccountScoped` interface
  (`lib/standing/AccountScoped.ts`); the register through `Registrar`; nothing is probed by name.
- **P5 — the logic decides.** The controllers render; `ForumOnController`'s `ownsSubject` check moves into
  `SubjectLogic`.
- **P6 — persistence, per piece:**

  | piece | collection | reset | depends on a collection with another rule | empty on |
  |---|---|---|---|---|
  | a bill, an election, a bill's subject | `documents` | **wiped** (the marker; `wipe-except`) | names people (`users`, wipe) — wiped the same night | n/a |
  | a position, a ballot, a floor vote | `ballots`, `votes` | **wiped** (the marker) | standing of accounts wiped the same night | the new fields: every other mode's rows |
  | a poll, a jury, their ballots | `ballots`, `votes` | kept, as today | — | — |
  | a seat | `office_holders` | wipe | elections are wiped with it; a fresh vacancy opens fresh nominations | n/a |
  | the grant | `participation_events` | wipe | with `users` | `account`: every non-grant row |
  | an enacted law; a draft in a home | `documents` | kept | an enacted law cites its bill's path in `enactment.deliberation`, which is wiped — a dead pointer by the next morning, while the wipe runs (accepted with G18; said on the MR) | n/a |
  | any other subject | `documents` | kept | its posts (`forum_entries`, wipe) empty nightly; nothing mirrors. A party's chat subject outlives its (wiped) party — the next party at that path overwrites it | n/a |
  | posts, their events, their votes | `forum_entries`, `forum_events`, `forum_votes` | wipe | — | — |
  | follows and mutes | `holder_snapshots` (the Avatar) | wipe | keyed by a path | — |
  | staged standing | none (memory, test world) | — | — | — |

  **No collection is added; four are deleted** (`positions`, `forum_subjects`, `forum_boards`, `channels`). `pnpm
  gen:schema` runs in W1 and W2; `ballots.yaml`, `votes.yaml`, `documents.yaml`, `forum_entries.yaml`,
  `forum_events.yaml` and `participation_events.yaml` are edited by hand first.
- **P7 — load on use.** Subjects per path; bills and elections by path or by a prefix list; the roll by reading
  accounts; the registers by `StuffApi.singleton` on first filing. **No `boot:` entry is added.**
- **P18, P20.** No value moves off a row.
- **P19 — copied shapes.** The register (its reason — the filer is not the branch's owner — holds: a member files a
  bill, the legislature keeps the book). The organization-held title (the pen follows the seat with no write —
  exactly the Speaker's case). The court's reconcile-on-read (a timer does not survive a restart or see the test
  clock). The told-once notice (the author may be offline when their bill is seconded).
- **P22 — no shim.** Nothing reads an old `forum_subjects` row, an old `positions` row, the old seat key, or a
  retired subcommand. ⚠ The retired collections are dropped by a **data reset at deploy**, noted on the MR.
- **P23** — D25. **P24** — D29 (`regrant`), D8 (`enactLaw`), D22 (`setReadersFor`: one path, the one just made, one
  caller), S9 (test world only). **P25** — no code table of offices, rooms or laws is added; the three houses are the
  three `Stock` values, the engine's own vocabulary, each mapped to its seat key and its word in one place in
  `FloorLogic`. **P26** — the census above.
- **Lint gates every wave passes:** `pnpm -C packages/server lint:family` whole. Named because this build leans on
  them: `lint:schema`, `lint:imports`, `lint:module-scope`, `lint:instanceable`, `lint:object-verbs`,
  `lint:command-views`, `lint:one-word`, `lint:subcommand-words`, `lint:folders` (reason rows in
  `content/reasons/floor/{bill,chamber,election}/` and `content/reasons/subject/`, 25 a folder),
  `lint:document-kinds`, `lint:untitled` (every new document path is under a claimed extent), `lint:data-ideas`,
  `lint:wizard-axis`, `lint:wire-content`, `lint:test-bootstrap`, `lint:row-repeats`, `lint:boundary-roles`. Plus
  ESLint and `tsc` in server, client, types, wire.

---

## Waves

Each wave ends at a commit, passes `pnpm test:near` + the lint family, and leaves the game working without the next.
**Before W0:** done — the words are approved (requirements § *The words*); help text is drafted at build. A row whose
words are in neither the transcript nor that section is a product gap: stop and ask.

**W0 — The Labor House, the faucets, the grant, `standing`, staged standing.** *(D28, D29, D31; S9, S10)*
Rename `speaker-producer-house.yaml` → `speaker-labor-house.yaml` (name *Speaker of the Labor House*), the help line
in `office.yaml`, the two tests, the law pack's owed-rename note, the Rodney comment, governance.md's table. Delete
the two taps and their arming calls; rewrite `ConsumerLogic.standingOf` (grant + play term) and its tests; delete the
tap tests. Add `ConsumerApi.grant` / `regrant`, the call in `Avatar.recordFirstArrival`, the call in
`CompactLogic.designateCompactCharacter`. `StandingController`'s Play and Make lines (G15) from rows. Add
`InfluenceApi.stageStandingForTest`, `TestHooks.stageStanding`, the `/auth/test-standing` route, the harness function
`stageStanding(handle, stock, scalar)`.
*Acceptance:* a fresh account's first character has consumer scalar 1, a second character adds nothing, and the grant
follows `player compact`; acting in the world writes no `participation_events` or `producer_events` row while renown
still writes; `standing` prints the two ruled lines; `office` lists the Speaker of the Labor House. *Lands alone:* no
later wave is needed for any of it. Commit `feat(floor): W0`.
✅ **Done** (`09a66926cb`, ~1h). Landed as planned, with D35–D38. Surprises: the dispatch event had a third
subscriber the plan did not list — a settling ship — so its receive lock stays (D35); and the db-performance wire
drive and walk asserted the tap, so they now assert that acting mints nothing (D38; not run in this wave).

**W1 — The vote substrate: continuous, standing-weighted, ranked; conviction folded in.** *(D10, D13, D14, D32's
`votes`/`ballots` half; S5–S8)*
`Vote` and `Ballot` fields; `VoteLogic.askOwned`, `cast`, `drop` (the answerless row), `closeOwned`, `houseCount`,
`positionsOf`, `rankedResult`, `holdsOpenPosition`, `everCast`, a vote closing on read at `closesAtS`, the weighted
close of a ranked vote (D30's G5 walk); `HouseCount`, `RankedCount`; `InfluenceApi.rollOf`. `CompactLogic`'s lock asks
`VoteApi.holdsOpenPosition`. Delete the conviction store whole. `votes.yaml` / `ballots.yaml` → `wipe-except`; `pnpm
gen:schema`. votes.md's *four settings* and *second vote store* sections rewritten; influence.md § Conviction points
at votes.md.
*Unit:* the ramp, a flip restarting it, quorum by weight, the carry rule at its edges, `nextCrossingS` against a
brute-force scan, ranked rounds, a tie, an empty ballot box, an exhausted ballot; the weight measured at the close,
not the cast (a member's standing staged between the two); the secrecy property test over the ranked shape — **no
stored row, open or closed, holds a weight or pairs an account with a ranking**, and `rankedResult` carries neither;
a non-Compact character refused; `everCast` true after a `drop`; **C-a4's vote half** (a seeded poll and jury survive
`RecordApi.wipe`, a marked vote and its ballots do not, and a dry run reads the same predicate).
*Acceptance:* C-a1, C-a2 pass as wire steps in `floor.census.wire.test.ts` (C-a3 needs `bill`, so it is a unit test
here and a wire step in W4); `grep -r 'Conviction\|positions' packages/server/src` finds only the setting key.
*Lands alone:* nothing asks the new statics yet; polls and juries are untouched. Commit `feat(floor): W1`.
✅ **Done** (`2adf753b2f`, ~2.5h). Landed as planned, with D39–D46. ⚠ The wire steps (C-a1, C-a2 in
`floor.census.dirty`) and the court/broadcast dirty drives are **unrun**: the box sat at load 20–130 and every owned
world timed out or answered as another's — W2 runs them first. Surprises: `lint:gates` needs the gated
module to exist (D40); a private instance helper called through the logic's proxy cost the poll reads ~2s per
property run, so the poll filter is a static; the conviction store's deletion let four ratchets fall
(`silent-catch`, `world-reads`, `lib-statics`, `unconsumed-seams`), each re-pinned.

**W2 — Subjects at paths, server.** *(D18–D23, D32's `documents` half; S14, S20)*
The `subject` kind; `SubjectCatalogue` as a `DocumentCatalogue`; `SubjectApi` reshaped with `resolve`, `make`,
`setChildren`, `close`, `fork`, `makeFor`, `closeFor`; `AccessApi.setReadersFor` and the generalized `allow`;
`ForumsLogic`, `ChannelCatalogue`, `ChatLogic`, `ForumSubscriptionRegistry`, `SubjectSubscriber`, `ModerationLogic`'s
channel nodes, `RecordLogic.recallForums`, `CardRegistry`, `PartyLogic` (`/home/<leader>/party`, closed at disband),
`CompactLogic.ensureCommitteeChannel` (`/compact/committees/<name>`), `GroupListController` moved onto paths; `Board`,
the `Channel` record and `Subject` deleted with their collections. **The views:** `subject.yaml` (`make` takes a name
or a path and loses its two options; `children` and `close` added), `forum.yaml` (`make` removed; `promote` forks),
`chat.yaml` (`make`, `disband`, `rename` removed; `promote` to the home); the four controllers deleted, two added.
`PackLogic`'s subject strategy rewritten; `path:` added to the pack files — `help.yaml` → `/platform/help`, the
seventeen law files → `/compact/legislature/floor/<leaf>`, and the new `floor.yaml` → `/compact/legislature/floor`
(the room's file is W6's). `documents.yaml` → `wipe-except`. The wire types (`ForumSubjectRecord`, scopes) carry
paths. Every test in the census rewritten here, including the four wire files that drove `forum make` / `chat make`.
forums.md § The Subject layer and chat.md rewritten; document-store.md gains the kind and the reset change.
*Acceptance:* C-b1 … C-b6 pass in `floor.census.wire.test.ts`; **C-a4's document half**; the three collections are
gone from `Collections`; `moderation-go-live.dirty`, `controller-liquidity.dirty`, `presentation`,
`climate-and-water.dirty` pass. *Lands alone, with W3:* the server speaks paths on the wire from this commit, so the
client's rail is stale until W3 — **W2 and W3 are pushed together** (two commits, one landing); the terminal works
after W2 alone. Commit `feat(floor): W2`.
✅ **Done** (`cfa546c597`, ~4.5h incl. a session restore and the wire runs). Landed as planned, with D47–D54. ⚠ **Pushed alone**: the client is stale against the
new wire shapes until W3 (tsc: `SubjectRail`, `SubjectHeader`, `ModeStage`, `PhoneShell`, `forumStore.test`).
Surprises: the plan's S20 had no write door (D47); the chat fan-out and the forum source run as nobody, so the
readers rule needed a person-named read (D48); `subject close` raises `lint:subcommand-words` 52 → 53 against
the flat `close` (the requirements' word; ceiling left for the coordinator — W5/W6 add `hold`, `close` again).
Wire (WIRE_PORT=2112, owned worlds): `floor.census.dirty` 8/8 (C-a1, C-a2, C-b1…C-b6; 13 min),
`moderation-go-live.dirty` 24/24 (16 min); `presentation`'s anonymity steps 5/5 alone — the file's other 8 fail on
`look bar` / the bartender at Dave's Bar (content, not W2; a prompt then wedges the shared session);
`controller-liquidity.dirty` 17/104 — its W2 steps (3a, 3g) pass, the 87 red are the before-record (step 1, 13) and
the eat / duration / notify / introduce forms, none a subject; `climate-and-water.dirty` 6/13 — the snow and ice
days (the pass reads blocked on day 0), which time out before the one W2 step (`subject make` + `chat on`) runs.
Not proven pre-existing (no second database to run the parent on); none touches a W2 file.

**W3 — Subjects at paths, client.** `SubjectRail` (a tree by path), `SubjectHeader`, `TunedRail`, `surfaces.ts`,
`ForumView`, `forumActions`, the store, `websocket.ts`, the chat-line templates' channel keys; any button that sent a
retired subcommand now sends `subject make` then `forum on` / `chat on`, or `subject close`. Client tests rewritten.
*Acceptance:* the existing e2e specs that touch chat and forum pass; the chat mode shows Help and a law's board.
Commit `feat(floor): W3`.
✅ **Done** (`c9a14f55de`, ~1h). Landed as planned with D55–D58: the rail is a tree by `parent`, the header and
every composed command name the path, `forumNav` is (path, organizer), chat frames carry `channelId` (the path)
beside the title. No client button sent a retired subcommand — only hint text named `forum make`. Surprises: a
channel view filters out `cockpit terminal`'s own reply, so the new chat-mode e2e step reads the view chooser; the
chat template keys on `<chan id>`, which chat lines do not carry (only `broadcast` does) — the theme's
`channelDefaults` (`gossip`/`trade`/`newbie`) match nothing, before and after W3; left. The client's vitest needs
`--minWorkers=1` beside `--maxWorkers=2` (else tinypool refuses).
✅ The composed hint lines (D58's empty note and forum landing naming `subject make` / `forum on`) are confirmed by the
owner (2026-12-11: *"the hint lines are fine"*).

**W4 — The bill.** *(D1–D7, D9, D17, D24; S1, S2, S4, S13)*
`FloorApi` ↔ `FloorLogic` (docket, bill, draft, file, second, hold, drop, amend with versions); the `bill` kind;
`FloorRegister` and its bill row; `DocumentApi.diffOf`; the bill's subject under its law or the floor; the `bill`
view and its controllers; `CitizenMixin` gains the view; the bill rows (the transcript's and the draft's). The stage
function knows every stage; only *seeking a second*, *on the floor* and the unseconded lapse are reachable until W5.
*Acceptance:* drive steps 1 (bill half), 2, 3, 11 (a new version keeps the number; the old leaves at the second;
positions do not carry); C-a3 as a wire step. *Lands alone:* a bill can be drafted, filed, seconded, argued and
counted live; nothing certifies yet, which is the same as every house lacking a quorum. Commit `feat(floor): W4`.
✅ **Done** (`85c674c4f1`, ~1h35). Landed as planned with D59–D68; `bill sign|veto` left to W5 (their controllers and
words are W5's, and `sign` may be a flat verb — no subcommand without its controller). Surprises: the law kind had no
paper, so a bill had no text to show or diff (D67); the empty Labor House read *quorum met* (D62); the register's
plan path cost two subject folders (D59). Also fixed in passing: W2's `not-board-member` row lacked its `path` fact,
`PaperKinds.test` still asserted `documents` is `keep` (D32 made it `wipe-except`), two ratchets re-pinned down.
Wire (WIRE_PORT=2112, owned worlds, reset first): `floor.dirty` 4/4 (steps 1 bill half, 2, 3, 11; 20 min, 17 of them
the fresh-world boot — 900 s is not enough for a fresh database now, `WIRE_BOOT_TIMEOUT` raised for the run);
`floor.census.dirty` 9/9 (C-a1, C-a2, C-a3, C-b1…C-b6). Step 2's no-standing check failed once for real — every
account holds the consumer grant, so a second with *no* standing needs a staged zero (B2).

**W5 — The houses, certification, the PM, the notices, the front page.** *(D8, D11, D12, D15, D16, D26, D33, D34;
S12, S15)*
`reconcile()` and the wake; the `legislature.*` settings; `chambers`, `chamber`, `certify`, `holdCount`,
`releaseCount`; passage, the window, `sign`, `veto`, silence, override, `DocumentApi.enactLaw`, the floor lapse; the
three crawl lines; the author's notices and the `Avatar.enter` read; `capitalHouseFigures`, the front route and the
Fund row; the `chamber` view and its controllers; `CitizenMixin` gains it.
*Unit:* every stage transition as a pure function of versions, events and the clock; a crossing that still carries at
the window's end certifies and one that does not is void (N1's reading); certification final; a hold stops
self-certification and a release lets it run; two houses pass, one does not; a third house during the PM's window
changes nothing; a veto then a third house, and a veto with three already certified (N2's reading); silence; both
lapses; the PM refused after a position, after a dropped position, and after a position on an earlier version; a
notice told once, and owed when the author is away.
*Acceptance:* drive steps 1 (chamber half), 4–8, 10; step 9 with the Speaker seated by the test seam. *Lands alone:*
with no Speaker, counts certify themselves — the law's own vacant-seat case. Commit `feat(floor): W5`.
✅ **Done** (`a59710a7ab` + the drive's fixes, ~2h10 incl. three ~17-min fresh-world boots). Landed as planned, with
D69–D81: the rules are a pure `BillLedger` (19 unit tests), `FloorLogic` appends what it says is due and acts on it.
Wire (WIRE_PORT=2112, owned world, reset first): `floor.dirty` **11/11** (steps 1–11; 27 min, 17 of them the boot).
Surprises: a blocking drive may not move the clock past a game day, so the PM shortens the build period and windows
(D81); a `greedy` arg keeps its quotes, so a veto's or hold's reason is one quoted word; the roll is read now, so a
standing granted later reaches back (D74, for the owner); an empty Capital House sent `0 · 0` (D80). ⚠ Not raised:
`lint:subcommand-words` 56 / 55 — `chamber release` against fishing's flat `release` (not one of the ruled words);
`hold` and `certify` collide with nothing. Also fixed: `lint:test-content`'s nine W2 tests (one more than counted)
name `/test/**`; `chamber` is a mind verb in `check-command-views` like `bill`. The crawl is wired, not driven (D79).

**W6 — The election, the room, the pen.** *(D25, D27, D30; S3, S11, S17)*
The `election` kind and its register row; `elections`, `election`, `stand`, `withdraw`, `closing`, `ballot`, `attest`;
`CompactApi.seatElected` and the elected-seating row; the room's subject file, the organization row, the title claim;
the `election` view and its controllers; `CitizenMixin` gains it.
*Unit:* phases as a pure function; standing refused once nominations close; a ballot refused while they are open; the
count, the tie, the empty runoff; attestation refused for the PM with the Clerk's seat vacant; P23's two tests.
*Acceptance:* drive steps 1 (election half), 9 (with the elected Speaker), 12–17. Commit `feat(floor): W6`.
✅ **Done** (`a3357a62a8`, ~2h30 incl. a ~17-min fresh-world boot). Landed as planned, with D82–D92: the rules are a
pure `ElectionLedger` (12 unit tests) and D15's chain moved onto `HouseCount.walk`; D74 fixed (no crossing before the
last reading, 3 BillLedger tests). Surprises: the proprietor test gave the PM every organization's readers, so P23's
second test needed D85; the organization row moved for the folder rule (D84); one or no candidate, and an empty first
vote, have no words (D88, ⚑ owner). Wire (WIRE_PORT=2112, owned world, reset first): `floor.dirty` **17/17** (steps
1–17 with step 9 last and the Consumer twins; 30 min, 17 of them the boot); `test:near` 674 files green (16 min).

**W7 — The Govern screen.** *(S16, S19)* `FloorSource` (scopes `docket`, `bill`, `chamber`, `election`; poked by
`FloorLogic` after every write and every reconcile that appended); `MODE_REGISTRY.govern`; `GovernStage` (rail: the
tree — the floor, the houses, the election, the laws under `/compact/legislature/floor`, the rooms the viewer may
read; stage: docket · house · elections · a law or a room through the existing forum and chat views; panel: the
opened bill) in `packages/client/src/layouts/` and `components/govern/`; the phone's stage-alone layout; every button
sends the sheet's command. client-shell.md gains the screen.
*Acceptance:* the mode no longer falls back to explore; the walk's Govern steps. Commit `feat(floor): W7`.
✅ **Done** (`307b75aa4c`, ~2h40 incl. two ~8-min server boots and six walk runs). Landed as planned with D93–D100: `FloorSource` (one `replace` per
scope, `WhichSource`'s shape) poked by `FloorLogic.pokeScreen()`; `GovernStage` (rail · page over the terminal · bill
panel) and `GovernPhone`; client-shell.md § *Govern*. The walk (`e2e/tests/floor-walk.spec.ts`, written here at the
brief's word, W8 keeps it) passed once, all nine steps, 8.4 min on port 2112. Surprises: every floor read took 6–18 s
on the dev world (each reconciles every bill, and `houseCount` reads every account per house — D95, coalesced here,
the cost underneath left for W8); `bill draft`'s greedy title kept its quotes (D100 — fixed after the walk, not walked).
`test:near` 675/676 files green (16 min; the one red, `TestAuthRoutes` 403, timed out at load 22 and passes alone).

**W8 — The drive, the walk, the docs.** `packages/wire/tests/floor.dirty.wire.test.ts` (steps 1–18, with a restart),
`floor.census.wire.test.ts` finished, `floor.soak.dirty.wire.test.ts` (the two span steps),
`e2e/tests/floor-walk.spec.ts`. B2: each checkpoint made to fail once. Subsystem doc `docs/subsystems/floor.md`
(new); votes.md, influence.md, forums.md, chat.md, governance.md, document-store.md, access.md, participation.md,
persistence.md (the reset verb's first use) brought current; api-normalization-slate Part 8 gains C6. **The law pack
(G17): provisions' `state:` notes only** — Votes Act 1.2, 2.1; Standing Act 2.1, 5.1 and the notes the faucets and
the grant make untrue; the Offices Act's owed-rename comment and S.2's note — no provision's `text` is touched; the
provisions whose text the build contradicts are listed on the MR for the law conversation. The MR opens here; `pnpm
test` runs once, beside it. Commit `feat(floor): W8 — the drive`.
🟡 **Code and docs done; the drive pending the master merge** (`1882daa46d` speed fix · `98f4996bff` election words ·
`ffa4489485` step 18, soak, speed file · `e6f5af8180` docs and law notes; ~1h20). With D101–D107: a settled floor is
not walked again and a walk reads each roll, each vote's positions and each name once — measured 5–17 s a read before,
0.3–0.7 s settled after (≈3 s for the first read after a write); the owner's three reopen lines; `floor.md` and nine docs
current; the law pack's notes. ⏸ **Pending the capital-faucet master merge (coordinator, 2026-12-11):** the full
blocking drive from a fresh database (steps 1–18), `floor.census.dirty`, B2 and the speed re-measure on the merged code
— they run once, after it (the merge renames `InfluenceApi` → `StandingApi`, `producer` → `labor`; D101/D102 move with
it). Surprise: the first cut (the roll passed into `VoteApi.houseCount`) still read 2–5 s — the vote, its ballots and
the names were re-read per house per bill (D102).

**W8b — The owner's Govern-screen rulings (2026-12-11).** ✅ **Done** (`b92e0ff446`, ~45 min). D114–D117: the `mine`
scope (your position marked, your ballot read back by your own slip, your seats), a seat's buttons to its holder, Fund's
*1 member*, the stale exemption gone. Surprise: the first gate on `FloorApi.mine` compared identity paths and admitted a
cross-actor call in the unit world (both null) — it now requires a non-null path, and the test proves both a refusal and
an admission. The walk gains a check that the screen reads the ballot back; drive/walk not run here (the coordinator's).

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| bills | `bill.yaml` + 8 controllers | `CitizenMixin.commandContributions` | `bill` documents; the `bill` kind declared in the platform pack; the `law` kind from the law pack (the wire world installs both — assert it in step 1) | the register by `StuffApi.singleton` at first filing; the kind roster stands with `DocumentApi` | `which`, `draft`, `title`, `reason` required, each with a usage row |
| houses | `chamber.yaml` + 4 | the same | `settings/social/legislature.yaml`; the roll from accounts | settings read on use | `which`, `reason` required; `house` optional on the bare form |
| elections | `election.yaml` + 6 | the same | `election` documents; the three Speaker rows; the Clerk's row | offices by `OfficeCatalogue` on first ask | `house` required on every act; `names` at least one |
| the room and the pen | — | — | the subject file, the organization row, the claim in `pack.yaml` | the organization stood up by `AccessRegistry.subjectHoldsOrganization` on use (as `/compact/archive`) | — |
| subjects | `subject` (`make`, `children`, `close`, `list`), `forum`, `chat` | `ForumsMixin`, as now — check `subject.yaml` is afforded by the same list | `subject` documents; the kind in the platform pack | per path, on use | `where` required on `make`; `subject` and `who` on `children` (a `who` outside the two words is a refusal, not a default); `subject` on `close` |
| the grant | — | `Avatar.recordFirstArrival` | one row | — | — |
| notices | — | `Avatar.enter` | `told` events; the bill card's `author` key | `findByKey` | — |
| the front page | — | `FrontRoutes` | the roll | — | — |
| the Govern screen | the sheet's commands | the rail's Govern entry (exists) | `FloorSource` | the source's row in the platform pack, opened by the client's subscribe | — |
| crawl lines | — | — | reason rows | — | — |

Silent-failure checks the drive carries: a view nothing affords (step 1 runs all three bare); a kind not declared
(step 2 files); a register whose row is missing (step 2); a setting with no value (step 4 reads every one); a claim
the title walk does not reach (step 17 writes in the room as the Speaker and is refused as the PM); a subject a
shipped `path:` did not land (C-b3, C-b4 read Help and a law's board by their ruled paths).

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| a member takes a bill from draft to the floor; anyone sees every house's count and the positions by name | W1, W4 |
| no count counts until certified; none is sat on past its deadlines | W5 (D11, D15) |
| two certified houses → the PM; silence enacts; a veto needs all three; no veto after a position | W5 |
| nothing passes while two houses lack a quorum | W1 (the rule), W5 |
| the Capital House has a public room under its Speaker's pen | W2, W6 |
| a vacant seat is filled by its own house …; rounds and rankings published without names or weights; the Clerk attests; seating never waits | W1, W6 |
| after a restart, all of it holds | W8 (step 18); D2, D11 |
| *(goals)* every discussion has a home in the one tree | W2, W3 |
| *(goals)* the Govern screen shows the floor | W7 |
| *(standing at go-live)* two faucets only; the grant; `standing`'s lines | W0 |
| *(rulings)* wiped with accounts and seats (G18) | W1, W2 (C-a4) |
| *(rulings)* the author's notices (G12); the front page's Fund row (G20) | W5 |

Unmapped: none.

---

## Test & gate strategy

**Unit** (colocated `__tests__/`, importing `test-bootstrap` where they touch the runtime): the two value classes
exhaustively; `VoteLogic`'s new paths and the secrecy property test; `FloorLogic`'s stage and phase functions over
event lists; every refusal; `ConsumerLogic`'s grant; the subject catalogue, forums and chat suites rewritten; the
readers `allow` generalization and `setReadersFor`'s gate; P23's tests; **C-a4** — the reset's three `wipe-except`
filters against seeded rows through `RecordApi.wipe`, dry run and enforced.

**Only the drive proves:** the views afforded and worded; the registers filing; self-certification by a wake under a
staged clock; seating reaching `office`; the restart.

**The blocking drive** — `packages/wire/tests/floor.dirty.wire.test.ts`. Cast: P (`offices: ['prime-minister']`), K
(`offices: ['clerk-of-the-courts']`), W, A, B, C, and nine bystanders so the Consumer House lacks a quorum until step
6. Capital staged by `stageStanding`. P shortens the windows with `config` (they are settings) so a staged day is a
window; the clock moves by `advanceWorldClock`.

| step | pace | staged by | wave |
|---|---|---|---|
| 1 empty `bill`, `chamber`, `election` | instant · player | — | W4–W6 |
| 2 draft, write, file; own second refused; B seconds | instant · player | `write` on the draft | W4 |
| 3 positions; the live count by name, quorum in weight; other houses no quorum | instant · player | `stageStanding` (capital), the bystanders | W4 |
| 4 conviction builds; the count crosses; waiting certification | staged | `config conviction.buildPeriodSeconds`, `advanceWorldClock` | W5 |
| 5 the window ends; self-certified (it still carries); not passed | staged | `advanceWorldClock` | W5 |
| 6 the Consumer House reaches quorum, crosses, certifies; passed | staged | bystanders `bill support`; `advanceWorldClock` | W5 |
| 7 P's veto refused; P vetoes an untouched bill | instant · player | a second bill carried as in 3–6 | W5 |
| 8 silence enacts; the law's version in force; the crawl line | staged | `advanceWorldClock`; the streamer cast for the crawl | W5 |
| 9 the Speaker certifies early, holds, releases | instant · player | after 16–17; crossings staged as in 4 | W5, W6 |
| 10 an unseconded bill lapses | staged | `advanceWorldClock` | W5 |
| 11 `bill amend`: the same number, version 2; the old leaves the floor; positions do not carry | instant · player | — | W4 |
| 12 the room is public | instant · player | — | W6 |
| 13 W and A stand; a ballot refused | instant · player | — | W6 |
| 14 the closing count carries and certifies; the vote opens; standing refused | staged | `advanceWorldClock` | W6 |
| 15 ranked ballots; one changed | instant · player | — | W6 |
| 16 the close: seated, `office`, the event, each round's totals and the rankings published with no names and no weights, unattested | staged | `advanceWorldClock`; the test asserts the published shape and, through `storedBallotsForTest`, that no stored row holds a weight or a voter. **Twins:** a tie (equal `stageStanding`) runs off; a runoff nobody votes in reopens nominations | W6 |
| 17 K attests; W holds the pen | instant · player | — | W6 |
| 18 restart | staged | `restartWorld`; `stageStanding` again (D31); every earlier read repeated | W8 |
| C-a1 … C-a3, C-b1 … C-b6 | instant | — (`floor.census.wire.test.ts`) | W1, W2, W4 |

G18 has no drive step (the requirements' drive has none, and nothing forces a wipe in a test world): it is proved by
C-a4. If build-4's `TestHooks.forceReset` has merged by W8, the drive gains one staged step after 18; it does not wait
for it.

**The soak drive** — `floor.soak.dirty.wire.test.ts`, the soak lane, after merge: *a week of held positions* (span;
staged twin = step 4, and the ramp's arithmetic in `HouseCount`'s unit test); *lapse times and the PM's window on the
real clock* (span; staged twins = steps 8 and 10). ⚠ *"A held position's weight decays as its holder stays away"*:
after W0 no stock at go-live decays (the grant does not; capital's beta has none), so the soak asserts the ramp and
states the decay as not exercisable — said here so the lane does not file it as a failure.

**Tools owed:** one — staged standing (S9, in W0). Nothing else: time, seats, restart and the windows are staged by
what ships.

**The walk** — `e2e/tests/floor-walk.spec.ts`, once, at code-complete: the Govern mode opens without the fallback
notice; the docket lists a bill; a bill's card shows text, diff, houses, positions; *support* sends `bill support`;
a house's page; the election page with a statement and a ballot; a law's board and the room from the rail; `subject
make` then `forum on` from the chat mode; the front page's Fund row; the phone layout. Beside it, the existing chat
and forum e2e specs.

**The suite:** `pnpm test` at code-complete and at `/finalize`, nowhere else. Between: `pnpm test:near`, the lint
family, `pnpm -C packages/wire wire floor`.

---

## Risks & opens

1. **Subjects at paths is the largest change in the build.** It deletes three collections, retires four subcommands
   and two options, and re-keys forums, chat, moderation's channel nodes, party chat, committee channels and the
   client's rail across W2 and W3, which land together. Seventeen consumers are in the census; four existing wire
   files are rewritten.
2. **Three collections change their reset rule** (D32), `documents` among them. A wrong filter wipes the world's
   documents. The filter keeps every row **lacking** the marker; C-a4 seeds one row of each kept kind and runs the
   job dry and enforced; the audit should read the generated `ResetPolicy.ts` by eye.
3. **Reconcile-on-read does everything "on its own"** (D11): self-certification, seating and enactment. A missed wake
   is harmless (the next read reconciles, stamped with the true time); a double append would be a double enactment —
   the per-record chain and the append-if-absent rule are the guard, each with a unit test.
4. **The weighted close of a secret vote** (D30) pairs slips with accounts in memory for the length of one count. It
   must leave nothing behind: no log line, no stored weight, no error that names a slip. The property test reads
   every stored row; the audit should read the function.
5. **`enactLaw` and `setReadersFor` are writes with no titleholder acting.** Each is gated to one module and pinned
   to one path it has just produced; the audit should try to reach each with another path.
6. **The roll scans accounts** on each reconcile (D13). Fine at go-live's size; the memo is per reconcile only.
7. **build-4 edits `api/influence.ts` and `StandingController`.** This build adds two statics to the first and edits
   the second's Play and Make lines; build-4 edits its Fund line. Merge master before W0 and before the MR.
8. **`lint:subcommand-words`** may count the new words; no ceiling rises without the caller audit.
9. **Stop and ask, do not guess:** a row with no words in the transcript or the draft; N1–N4 if a wave reaches one
   unanswered; a name collision the greps in *Names* find; a consumer the census missed.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| a suit against a hold | the `held` event's `by` and `reason` | separation-of-powers-slate § 7j |
| seals' encryption and the disclosure (G19) | readers on the Speaker's extent | § 7q rule D |
| verifiable voting | `Ballot`'s sealed rows | voting-slate § 2 |
| the secret-ballot list for bills | `askOwned`'s `secrecy` (a bill always asks `public` today) | § 7b |
| committees, bylaws, a house's own counting method | `HouseCount`'s rule argument; an `Organization` under the Speaker's extent | § 7d, § 7l |
| typed clauses, the derived reports, watches | the bill version's `body` | § 7a, § 7b |
| the Labor and Consumer Speakers' namespaces | one organization row and one claim each | § 7q |
| decay and the rolls | `InfluenceApi.rollOf` | § 7q item 3 |
| each stock answering its own roll | `rollOf`'s dispatch | api-normalization-slate Part 8 |
| a true merge of subjects | `closed.continuesAt` | the librarian's, later (requirements) |
| the producer → labor code rename | untouched here | labor-code-sweep-slate |
| a shipped document stating its own path; a reset rule by kind | `PackLogic`'s subject strategy; the marker | content-packs' next installer change; data-and-backups-slate |

## Critical files

Read first, in this order:

1. `docs/requirements/floor-requirements.md` (with *Questions the planner raised* and the subjects table); this
   plan's N1–N4 and appendix; the owner-read words draft.
2. `packages/server/src/mud/platform/idea/api/VoteLogic.ts`, `lib/vote/Vote.ts`, `lib/vote/Ballot.ts`,
   `packages/server/src/schema/{votes,ballots,documents}.yaml`, `docs/subsystems/votes.md`.
3. `platform/idea/api/ConvictionLogic.ts` (what is folded), `api/influence.ts`, `platform/idea/api/ConsumerLogic.ts`,
   `platform/idea/standings/{Participation,Producer}Standings.ts`,
   `platform/idea/cmd/social/people/StandingController.ts`.
4. `platform/idea/api/CompactLogic.ts` (`seatImpl`, `announce`, `designateCompactCharacter`,
   `ensureCommitteeChannel`), `api/compact.ts`, `platform/idea/registry/OfficeRegistry.ts`,
   `lib/governance/Citizen.ts`.
5. `platform/idea/api/DocumentLogic.ts` (the write funnel, `saveToRegister`), `lib/document/DocumentKind.ts`,
   `lib/document/Registrar.ts`, `packages/content/trade-ranching/src/idea/HerdRegistry.ts`.
6. `lib/forum/*`, `platform/idea/catalogue/{Subject,Channel}Catalogue.ts`, `platform/idea/api/{Forums,Chat,Subject,
   Party}Logic.ts`, `platform/idea/registry/ForumSubscriptionRegistry.ts`, `platform/idea/api/PackLogic.ts:2132-2392`,
   the three views in `packages/content/platform/content/platform/cmd/social/gathering/`.
7. `platform/idea/api/AccessLogic.ts` (readers), `platform/idea/registry/AccessRegistry.ts`,
   `packages/content/platform/pack.yaml`, `packages/content/platform/content/compact/archive.yaml`.
8. `platform/idea/api/RecordLogic.ts:599-660` and `lib/persistence/ResetPolicy.ts` (the reset job and its verbs).
9. `platform/idea/api/CourtLogic.ts` (reconcile on read, told once), `platform/idea/api/StreamLogic.ts:800-845`,
   `backend/FrontRoutes.ts`.
10. `packages/client/src/layouts/{modes.ts,ModeStage.tsx}`, `components/social/SubjectRail.tsx`,
    `components/front/Bands.tsx`.
11. `packages/wire/src/harness/{session,world,scaffold}.ts`, `packages/wire/tests/court.dirty.wire.test.ts`,
    `e2e/tests/court-walk.spec.ts`, `packages/server/src/backend/TestHooks.ts`.
12. `packages/content/compact-law/content/kinds/law.yaml`, `content/law/{constitution,votes-act,standing-act,
    offices-act}.yaml`, `content/subjects/`.

## Appendix — the lines that need words

Every line below is a reason row whose words are **not** in the requirements' transcript. ⭐ **Worded and approved**
(the owner, 2026-12-10): the requirements' *The words* section is the source for each row; the views' help text is
drafted at build from the command sheet's *what it does* column. Lines the transcript already words are
not listed.

**The date words (G14)** — one decision, used by every line that prints a time: a filing date (*filed …*), a
deadline (*deadline …*), a window's end (*until …*), a seating time, a lapse.

**`bill`**

| command | situation |
|---|---|
| `bill` | the docket's line for a bill passed and awaiting the PM (with its window) |
| `bill` | *recently*: signed · enacted by silence · vetoed · overridden · lapsed from the floor (only *lapsed, no second* is worded) |
| `bill` · `bill <n>` | a house's count that is held (with the Speaker's reason) |
| `bill <n>` | a house: carried and waiting certification · certified (by itself; by its Speaker) |
| `bill <n>` | the PM's window, open; the PM's act once made (signed; vetoed, with the reason; silence) |
| `bill <n>` | a bill with more than one version (which is on the floor; earlier ones) |
| `bill <n>` | no such bill |
| `bill draft` | the draft's name is already taken in your home · `--amends` names no law |
| `bill file` | no such draft · not your draft (a phrase only) · the draft is not a law document that can be filed |
| `bill second` | seconded by a member with no standing of any kind · already on the floor (a phrase only) · the bill has lapsed |
| `bill support` | already supporting |
| `bill oppose` | the reply · already opposing |
| `bill drop` | the reply · you hold no position |
| `bill support/oppose/drop` | the bill is not on the floor · the actor is not their account's Compact character |
| `bill amend` | the reply (the new draft, and how to file it) · a bill that cannot be amended (enacted, lapsed) |
| `bill file` (a new version) | the reply for a version filed beside an existing bill |
| `bill sign` | the reply · not the PM (a phrase only) · nothing awaiting the PM · the window has closed (a phrase only) |
| `bill veto` | the reply · not the PM · nothing awaiting the PM · the window has closed · no reason given |
| every `bill` subcommand | the usage line when an argument is missing |

**`chamber`**

| command | situation |
|---|---|
| `chamber` | the three houses' lines (Speaker, members, quorum, counts waiting certification) |
| `chamber <house>` | a seated Speaker (the transcript words the vacant case) · no counts waiting · a held count, with its reason · no such house |
| `chamber certify` | the reply · not the house's Speaker (a phrase only) · nothing to certify (no crossing, or it no longer carries) · already certified |
| `chamber hold` | the reply · not the house's Speaker · nothing to hold · already held · no reason given |
| `chamber release` | the reply · not the house's Speaker · not held |
| every `chamber` subcommand | the usage line |

**`election`**

| command | situation |
|---|---|
| `election` | a seat that is held (who, since when, attested or not) · a seat whose vote is open · a seat in a runoff |
| `election <house>` | the closing count's line (its shares, quorum, waiting certification) · a runoff (who, until when) · nominations reopened after an empty runoff · attested (by whom, when) · no such house |
| `election stand` | already standing · nominations are closed (a phrase only) · the seat is held · no statement given |
| `election withdraw` | the reply · not a candidate (a phrase only) · nominations are closed |
| `election close` | already holding that position · nominations are closed · the seat is held |
| `election keep` | the reply · the same refusals |
| `election drop` | the reply · you hold no position |
| `election vote` | a name that is not a candidate · a name given twice · the vote is not open (a phrase only; the transcript words only *nominations are still open*) · the actor is not their account's Compact character |
| `election attest` | not the Clerk of the Courts (a phrase only) · nothing to attest (a phrase only) · already attested |
| every `election` subcommand | the usage line |

**`subject`, `forum`, `chat`**

| command | situation |
|---|---|
| `subject make` | made at a path outside your home (the transcript words the home case) · no pen there · a subject is already there · the name is a reserved word |
| `subject children` | the reply for `anyone` · the reply for `holder` · not its holder · a word that is neither |
| `subject close` | the reply, with and without a pointer · not its holder · already closed |
| any command naming a subject | the word names more than one subject you may read · it names none |
| `forum post/reply`, `chat <channel> <message>` | the subject is closed (with its pointer) |
| `forum on`, `chat on` | no pen at the subject's path |
| `forum promote` | the reply (the child's path) · children are the holder's only · a child of that name exists |
| `chat promote` | the reply (the new subject's path, and that it is private like your home) |
| `forum make`, `chat make`, `chat disband`, `chat rename` | nothing — the subcommands are gone, and the views' help text for what replaces them is the draft's |

**`standing`** — the Play line with the grant only · the Make line with none yet (G15 gives the sense, not the row).

**The crawl (G11)** — a house's count certified by its Speaker · a bill enacted (signed; by silence; by override) · a
bill vetoed · a Speaker seated by election (the office-changed line; the existing rows say *appointed* and *vacant*).

**Notices to a bill's author (G12)** — seconded · carried (a house certified) · enacted · vetoed · lapsed.

**The front page (G20)** — the Fund row's label for the Capital House's total capital and its member count.

**Help text** — the `bill`, `chamber` and `election` views' descriptions and help; the changed help of `subject`,
`forum`, `chat`; `office.yaml`'s line naming the three Speakers.

## Time to merge (updated 2026-12-10 19:30)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| W0 · W1 | — | 1h · 1h30 | no measured basis yet (wave agents, sequential) |
| W2 + W3 (pushed together) | W1 | 3h | the largest wave; four wire files rewritten |
| W4 · W5 · W6 | W3 | 1h30 · 2h · 2h | no basis |
| W7 (Govern screen) | W6 | 1h30 | no basis |
| W8 drive files, the whole lint family, MR | W7 | 1h30 | the lint family ~10 min |
| drive + walk (alongside review) | MR | 1h | the table in /build |
| /finalize full suite | review | 15–45 min | the suite runner |
master ee40859574..147ce667de (after W0): brings the House Rules Act law row in saxonberg-lounge, its package.json
  and lockfile, the source-fingerprint tool · drive/walk: untouched (no floor, vote, subject or standing flow reads a
  lounge law row) · suite: at its moment · cost: 0.

W8 (2026-12-11 21:00): code and docs done in ~1h20 of agent time (two 17-min fresh-world boots for the measurement).
Remaining: the capital-faucet master merge (coordinator) · the blocking drive + census from fresh (~35 min: a 17-min
boot) · B2, three fresh runs (~1h45) · the speed re-measure (~20 min) · the walk (D100, ~10 min) · `pnpm test` at
code-complete (~15 min).

→ ≈ 14h of agent time to the MR's code-complete · risks: W2's census (seventeen consumers) and the client rail.

master 379c9b528a..2a90e11462 (2026-12-11, `901772fbff`, after W8): brings the capital faucet (!822) — `StandingApi`
  in place of `InfluenceApi`/`ConsumerApi`/`ProducerApi`/`CapitalApi`, `producer` → `labor` (classes, collections,
  settings), the standing ledger and `standing terms|post|withdraw|award|lines|reverse`, era alpha, the first-hour
  register/profile retirements, the Saxonberg room designs · touched: the drive's standing staging (stock word
  `labor`, `StandingApi.stageStandingForTest`), the grant (`StandingApi.grant`), the counts (`StandingApi.rollOf`,
  the revision, D108), `standing`'s Make line (D109) · 34 conflicts resolved (D110–D113) · checks: tsc server/client/
  wire clean; the floor + standing units 274/274 + 2 new; the merge's near set 7739 passed, 4 failed — all four the
  D108/D109 work in progress during the run, green on rerun · drive/walk: **re-run in full next** (coordinator) ·
  suite: at its moment.

Drive baseline (2026-12-11 23:55): the blocking drive 18/18 and the census 9/9 on the merged code (one test fix,
`f23f5c7647`); ~1h35 wall clock, ~50 min of it three fresh boots. Remaining, all **after the bodies refactor
(W9–W13)**: the drive + census again on its code (~35 min + ~18 min, a fresh boot each) · B2 in two fresh runs
(~70 min) · the walk (~15 min) · the speed re-measure (~20 min) · `pnpm test` at code-complete (~15 min).

## Drive record

✅ **The baseline, on the merged code (2026-12-11, after master !822 and W8b)** — the drive and the census green from
a fresh database each, on port 2112. This is what the bodies refactor (W9–W13) must preserve. B2, the walk and the
speed re-measure were moved after the refactor (coordinator, 2026-12-11) and are not run here.

Runs (each from `reset:db`, its own world; the fresh boot is 16–17 min of each):
1. `floor.dirty` at `987d0c3a91` — **17/18**, 34 min. Steps 1–17 green; **step 18 red at its first line**:
   `stageStanding(…) failed (500): no resident character named …`. The test's, not the product's: the standing hook
   stages a RESIDENT character (`PlayerApi.findAvatarByName`), and after `restartWorld()` nobody is — step 18
   restaged before anyone re-entered. Fix `f23f5c7647` *fix(floor): step 18 re-enters the staged characters before
   restaging*: each staged character enters first, then the standing is staged, then the reads. Entering walks the
   floor once with nothing staged (the author's owed notices reconcile) — nothing is due then (every certification
   final, bill 1's version 2 holds no position), and the before/after reads are what prove it changed nothing.
2. `floor.dirty` at `f23f5c7647` — **18/18**, 33 min (boot 16.3 min; tests 17.8 min; step 18 alone 9.9 min, two
   boots of a kept database inside it). Step 18: 14 reads (bills 1–6, the houses, the elections) identical after the
   restart; the law, the election record, the seat and its pen held; the PM's window still closed.
3. `floor.census.dirty` at `f23f5c7647` — **9/9**, 18 min (boot 17.2 min; tests 2.1 min).

| what | state |
|---|---|
| blocking drive `floor.dirty.wire.test.ts`, steps 1–18 from a fresh database | ✅ **18/18** (run 2; driven 18 of the script's 18) — one test fix, `f23f5c7647` |
| `floor.census.dirty.wire.test.ts` | ✅ **9/9** (run 3) |
| B2 (each checkpoint made to fail once) | ✅ **done after the refactor (2026-12-13)**, two fresh runs on `961b62bf5a`: every planned break went red at its own step (table below). B2 done for the unit tests: with the skip disabled, 4 of the 8 reconcile tests go red |
| the speed measurement (`floor-speed.dirty.wire.test.ts`, D102) | **run** before the merge: before 5.5–17.3 s; after 0.26–0.73 s settled, 3.1 s the first read after a write (fresh database, ten bills, fourteen accounts; 17-min boot each). Re-measure **after the refactor** (`FLOOR_SPEED_ONCE=1`, a fresh database) |
| the soak drive `floor.soak.dirty.wire.test.ts` (D105) | written; the soak lane's, after merge — not run |
| the walk `e2e/tests/floor-walk.spec.ts` | 9/9 at W7; D100 (`bill draft`'s title) and W8b's ballot read-back unwalked — **after the refactor** |

**B2 on the Compact's drive (2026-12-13, at `961b62bf5a`).** Two runs, each from `reset:db` on local Mongo, port
2112; each break restored by `git checkout` with `git status` clean and `git diff` empty before the next run.
Never committed. The breaks moved to where the code is now: the bills come from the body's books
(`FloorLogic.allBills`), and the seat is checked in `FloorLogic`'s count close.

| run | break (where) | checkpoint | red? |
|---|---|---|---|
| 1 | `needed` + 1 (`BillListController`, the house line) | step 3, the count's printed figure (`834 needed`) | ✅ red at its line |
| 1 | `false &&` before `everCast` (`FloorLogic.veto`) | step 7, the Prime Minister's veto refusal (`You veto bill 2.`) | ✅ red at its line |
| 1 | the seal's final slip-row delete skipped (`VoteLogic.seal`) | step 16's end, the stored-row secrecy (a sealed row keeps its `slip`) | ✅ red at its line; the rest of step 16 green |
| 1 | `allBills` keeps only bills this process filed (a process-memory set filled in `refile`) | step 18, the restart read (`bill`: the docket empty after the restart) | ✅ red at its first read |
| 2 | `certified` filtered from `reconcileBill`'s append | step 5, the count certifies itself (`certifies itself … unless its Speaker acts` stays) | ✅ red at its first line |
| 2 | `CompactApi.seatElected` replaced by a refusal (`FloorLogic`'s count close) | step 16, the seating (`vacant … can no longer take the seat`) | ✅ red at its first line |

No blind checkpoint. Cascades as expected: run 1 had steps 8 and 10 red after step 7, because a vetoed `carried` never
enacts. Run 2 had steps 6–9, 17 and 18 red after steps 5 and 16. ⚠ **Step 10 was red in BOTH runs** at the same
line: `Your bill <n> lapsed.` was missing from W's entry frames, while the docket's lapse line was green. Neither
run broke anything aimed at step 10. Both runs did break the bill flow before it, so this may be a cascade. A red on
the unbroken code is not ruled out, and only a clean run can tell them apart. Wall clock: run 1 13.4 min, run 2
10.6 min (boot included), about 26 min end to end.

**The clean drive after the refactor (2026-12-13).** Each run from `reset:db` on local Mongo, port 2112.
1. `floor.dirty` at `40c295614c`: **16/18**. The bill flow was green, so B2's step-10 red was not a cascade. Two
   reds, both in the test, not the product:
   - **Step 10.** The owed notice *was* told at entry. Bill 4's stored record carries `told: lapsed` stamped about
     100 game seconds after the lapse, which is W's re-entry, not the lapse, and owedNotices is the only path that
     marks it then. The drive read only the frames after the harness's `look` probe, and the notice can land before
     the probe, in the arrival. W12's green was the race going the other way. Fix `137f2f730e`: read `arrival()` plus
     the frames (the hiring drive's `atTheDoor`); "told once" is still asserted. No product code changed, so there
     is no unit test: nothing in the server was wrong.
   - **Step 18.** `bill 4` after the restart was prefixed by `You're shivering.`, a thermal cue on `self.body`. Fix
     `5ab745735a`: the before and after reads both compare the command's reply less `self.body` frames. Every other
     frame is still compared whole.
2. `floor.dirty` at the fixes: 17/18, 10.7 min. Steps 1–17 green, step 10 included. **Step 18's restart boot died**,
   outside the floor: `BootstrapManager: failed to clone '/world/terminus/city/counting-houses/cash-and-carry':
   ThermalMixin.setThermalClockStamp: expected a finite number >= 0, got -172.668`. A `clock: 's'` stamp was
   persisted negative (a signed `shiftOwnClocks`/`shiftHeldClocks` shift, a candidate) and the setter refuses it at
   restore. It is intermittent (runs 1 and 3 restarted cleanly). Not this build's; it goes to the soak lane or an
   issue.
3. `floor-bodies.dirty` (the guild drive, W13's reads): ✅ **13/13**, 8.1 min.
4. `floor.dirty` at the fixes: ✅ **18/18**, 12.4 min (boot 3.5 min).
