# The floor — implementation plan

Executes [floor-requirements](../requirements/floor-requirements.md) (agreed 2026-12-10). **Kind:** feature.
**Lead end:** kernel (the Compact's legislature), rows in the platform pack, the client's Govern screen last. It builds
the bill and its lifecycle, the per-house count that certifies itself, the PM's window, a house electing its Speaker,
the consumer grant with the other faucets off, and two shared-mechanism changes: **(a)** the vote substrate gains
continuous, standing-weighted counting and the conviction store folds into it; **(b)** subjects move into the document
tree at paths, and forums and chat ride them. Reuse ledger:
[separation-of-powers-slate § Reuse ledger for the plan](../slates/society/separation-of-powers-slate.md) (rows L1–L36).

Sibling in flight: **build-4, the capital faucet** (`origin/build/capital-faucet`). The shared seam is one read,
`InfluenceApi.standingOf(subject, 'capital')` (its plan's D18). This build never waits on that branch (D31).

---

## ⛔ Product gaps for the owner

Found by diffing everything a person would perceive against the requirements' surface (P16). **None is decided here.**
Where a wave cannot be written without an answer it is marked *pending G n*; where a path or a key is needed to write
code at all, the plan names a **stand-in** that is one row or one constant to change, and says so. The build does not
start the marked waves on an unanswered gap.

**Subjects at paths**

- **G1 — a law's subject cannot sit "at the law's path".** A path holds one document, and `/compact/law/<leaf>` holds
  the law. Where does a law's subject live? *Stand-in:* `/compact/subjects/<leaf>` (where the pack's files already
  are); a bill that amends the law is its child, `/compact/subjects/<leaf>/bill-<n>`.
- **G2 — paths the requirements do not give:** the floor's own subject (*stand-in* `/compact/legislature/floor`); Help
  (*stand-in* `/platform/subjects/help`); where `subject make` / `forum make` / `chat make` put a new subject
  (*stand-in* `/home/<you>/subjects/<name>`); where a party's chat and a committee's channel live (both are made by
  code today, bound to the party or the committee, with no path holder). The requirements name *gossip* as an existing
  subject; nothing ships one.
- **G3 — the `forum`, `chat` and `subject` verbs after the move.** The requirements say they *"read through the new
  model"* and give no sheet. Unanswered: how a person names a subject in a command (a path, its last word, both); what
  `--group` and `--public` mean once the audience is the path's readers; and the default — a home is private by rule,
  the requirements say *public unless its holder says otherwise*, and a player's own subject lands in their home.
- **G4 — two acts with no command.** *"Who may open children under a subject is its holder's setting"*: no command,
  no values, no default. *"A merge is closing a fork with a pointer to where it continues"*: no command.

**Counting and certification**

- **G5 — a weighted secret ballot names its voter.** Capital weights are public by name (`bill 12` prints *Ash
  (Capital 900)*), so a published ballot that carries its weight — which a recount needs — identifies whoever holds a
  distinct weight. What does a published ballot show? And **when** is a ballot's weight taken: when it is cast, or at
  the close? (Only the cast is possible without keeping the link to the voter.)
- **G6 — quorum's unit.** The placeholder table says a third of the house's total **weight**; the transcript prints
  members (*quorum met (9 members present of 6 needed)*, *no quorum (2 of 6)*, *Members: 14 · quorum 6 · present 9*).
  And *abstaining counts* — but the sheet has no way to abstain.
- **G7 — after a crossing.** If the count falls back inside the certification window, does it still certify? Is a
  house's certification final once made? When is a count certified *not carried*? If the third house certifies during
  the PM's window, before any veto, is the bill enacted at once (constitution III.3: the PM may veto a bill *only two
  chambers have passed*)?
- **G8 — "took a position".** Ever, or holding one now? On any version of the bill, or this one? What of a position
  taken before its holder became PM?
- **G9 — `bill amend`.** Does the new version keep the number (*bill 12, version 2*) or take a new one? Does the old
  version stay on the floor beside it?
- **G24 — "not a member of the house".** Everyone sits in all three houses (Question 1), and zero standing is
  arithmetic, not a gate — so when is this refusal given (to stand, to vote, to hold `election close`)?

**Words**

- **G10 — lines the transcript does not word.** The replies of `bill oppose`, `bill drop`, `bill amend`, `bill sign`,
  `bill veto` (when allowed), bare `chamber`, `chamber certify`, `chamber hold`, `chamber release`, `election withdraw`,
  `election keep`, `election drop`; a held count's line on `bill` and `chamber`; a runoff's and a reopened nomination's
  lines; the docket's lines for *passed*, *signed*, *enacted by silence*, *vetoed*, *overridden*. And the refusals
  listed as phrases, not sentences (*not your draft*, *already on the floor*, *not the PM*, *the window has closed*,
  *no quorum*, *not the house's Speaker*, *nominations are closed*, *not a candidate*, *the vote is not open*, *not
  the Clerk of the Courts*, *nothing to attest*).
- **G11 — the crawl's words.** One line each for a certified carriage, an enactment and a veto: the transcript words
  only the self-certified carriage. And the office-changed line for an **elected** seating — the two rows that exist
  say *appointed* and *vacant*.
- **G12 — notices.** *What others see* lists notices to a bill's author and to a candidate; E5 says the build adds no
  listener of its own for an election, and no notice is worded anywhere. Which notices exist, and their words?
- **G13 — the settings' names.** The PM types them into `config`. *Stand-ins* are in *The surface, by kind*.
- **G14 — the dates.** The transcript prints *2 Dec*, *17 Dec 20:00*. The windows run on the game clock (D12); which
  calendar words a deadline is printed in is not said.
- **G15 — `standing`.** What its Play and Make lines say with the faucets off and the grant in; whether *Make* becomes
  the labor word (the Offices Act's own note asks for it; the requirements rename only the house and the seat).
- **G19 — the disclosure.** *"The Speaker's page and the oath say the operator promises not to read sealed data"*:
  neither a page nor an oath is on the surface.
- **G20 — the front page.** *"The Fund chamber row"* is listed under *What others see* with nothing said of what it
  shows.

**Law and the record**

- **G16 — renown.** The requirements turn off *"participation, renown and authoring writers"*. Renown and authorship
  have readers that are not standing (NPC regard, `profile`, who authored a place). The plan stops what **mints
  standing** — the participation tap and the labor engagement tap — after which renown multiplies nothing (D28). Say
  if the renown and authoring writers themselves must stop.
- **G17 — the law's text.** The build makes several provisions' `state:` notes untrue and one provision false: Votes
  Act 1.2 (*yea and nay* against *support / oppose*), 2.1, 2.2 (*every vote is secret … the ballots are destroyed*
  against public positions); Standing Act 0.1, 1.1, 1.2, 1.4 (the faucets as written), 2.1, 4.1 (*never as a number*
  against Question 2), 5.1; Offices Act S.2. The law is not the plan's to word. Who rewrites it, and does the build
  touch only the `state:` notes?
- **G18 — the nightly wipe.** The requirements say positions are wiped nightly. Folded into the vote substrate they
  are `ballots`, which the reset **keeps**; bills and election records are documents, also kept; accounts and seats are
  wiped. So after a night a bill still lists positions and an author whose accounts are gone (they weigh nothing).
  Accept, or say what the wipe should take.
- **G22 — the grant's edge.** It is given at an account's first character's first arrival (the existing once-ever
  mark), wherever the start location is — the lounge in the shipped world. When the account changes its Compact
  character the grant moves with it (D29). Confirm both readings.

**Inconsistencies found in the requirements** (not edited): G1, G6, G12 and G24 above; *"MR !789, unmerged"* in the
header against Question 7 (*merged*); the cockpit falls back to `explore`, not *play*.

---

## Grounding

Verified 2026-12-10 at `eaabe71684` by opening the files named. Paths are under `packages/server/src/mud/` unless they
start with `packages/` or `docs/`.

**The vote substrate.** `lib/vote/Vote.ts` (collection `votes`, `reset: keep`), `lib/vote/Ballot.ts` (`ballots`,
`reset: keep`), `api/vote.ts` ↔ `platform/idea/api/VoteLogic.ts` (737 lines). A vote has `n`, `question`, `answers`
(2–6), `about`, `tallyWhileOpen`, `secrecy` (`public` · `secret-final` · `secret-changeable`), `opener`, `host`,
`openedAt`, `closedAt`, `totals`. The voter is `account:<userId>` (`voterOfActor`). `countOf` counts rows, one each.
Every vote ends by an act (`end`, `endFor`); none ends at a time. No read names a voter. Callers of `VoteApi`: the four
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
`/platform/agent/Avatar/<playerId>`. There is no roll: nothing enumerates the members of a stock.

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
`packages/content/platform/pack.yaml` (`title:`; `/compact` is the executive's). The precedent row is
`content/compact/archive.yaml` with the claim `{ extent: /ops/archive/share-archivist, holder: { organization:
/compact/archive } }`. The law pack claims no title.

**The document store.** `api/document.ts` ↔ `platform/idea/api/DocumentLogic.ts`; `lib/document/DocumentKind.ts`
(kinds are declared documents; `FILING_TRANSPORTS` is a closed list; traits `shipped`, `catalogued`, `keyworded`,
`titled`, `dated`, `filed`, `paper`, `ledger`, `tree`, `secret`); `lib/document/Registrar.ts` (the register
transport). `documents` is `reset: keep`. The `law` kind (`packages/content/compact-law/content/kinds/law.yaml`) is
plain: `status` and `version` are fields of one document per instrument; no code reads them; there is no versions
store. Readers: `AccessApi.mayRead` / `readersOf` / `setReaders` (`api/access.ts:266-295`), stored as `readers`
documents; `allow` takes a person or a managed group by name; `title readers` is
`platform/idea/cmd/civics/TitleReadersController.ts`.

**Subjects today.** `lib/forum/Subject.ts` (`forum_subjects`, keyed by `_id`, addressed by a flat unique `title`,
`owner` the creator, `groupRef` the audience, `manifestations` the lit surfaces), `platform/idea/catalogue/
SubjectCatalogue.ts`, `api/subject.ts` ↔ `SubjectLogic`. `lib/forum/Board.ts` (`forum_boards`: subject, organizer,
name, description), `Entry.ts` (`forum_entries`: a thread is a root entry), `ForumEvent.ts`, `Vote.ts` (`forum_votes`),
`api/forums.ts` ↔ `ForumsLogic`. `lib/social/Channel.ts` (`channels`: name, kind, subject, procedure, anonymity,
archived), `platform/idea/catalogue/ChannelCatalogue.ts` (the history ring is in memory), `api/chat.ts` ↔ `ChatLogic`.
All six collections are `reset: wipe`. Subject ids are stored by `forum_boards.subject`, `channels.subject`,
`forum_entries.subject`, `forum_events.subject`, `forum_subjects.parentSubject`, and the keys of
`Avatar._subjectSubscriptions` (`lib/forum/SubjectSubscriber.ts`). Packs ship subjects through `PackLogic`'s `subject`
contribution (`PackLogic.ts:2213-2392`, matched by title): `packages/content/platform/content/subjects/help.yaml` and
seventeen in `packages/content/compact-law/content/subjects/`. The `forum` source is
`platform/idea/registry/ForumSubscriptionRegistry.ts`.

**The crawl and notices.** `Broadcast.offerCrawlLine(line, nowMs)` (`lib/livestream/Broadcast.ts:540`, gated to
`StreamLogic`); sources are a closed union in `packages/types/src/index.ts:3796`. Notices: `CourtLogic.tell` tells
connected bodies, and `CourtApi.owedNotices` is read in `Avatar.enter` (`Avatar.ts:1206`) for the rest.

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

**What the code survey changed about the requirements' picture:** a law has no stored versions (a bill cannot be "a
draft version" inside the law's own document); a law's path is taken (G1); `ballots` is kept by the reset and
`positions` is not (G18); the audience of a subject is a group reference today, not readers; `Channel` and `Board`
hold nothing a subject document cannot (D21).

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
| S18 | reason rows `floor-*`; the views `bill`, `chamber`, `election`; their controllers | L31, L32 |
| S19 | the client's Govern stage | L30 |

No new mixin, hook, protocol or event. **Retired:** see *The surface, by kind*.

**Per item — P10 · P11 · P12 · P13 (P17 below the table).**

| # | P10 metadata is a document | P11 no caller branches on the destination | P12 no synonym | P13 right host |
|---|---|---|---|---|
| S1 | n/a — an Api | one door per act; the logic decides by the record's state | not `CompactApi.*` (offices), not `VoteApi.*` (ballots): the bill, the house and the election are its own nouns | the Api↔Logic split, as every institution's |
| S2 S3 | yes — documents; mutable state is their growing `events`, which is what `ledger: grows` and `filed` mean (document-store.md's test, limb 1) | — | not `law` (the text), not `vote` (the ballots) | the legislature's own branch, `/compact/legislature` |
| S4 | n/a — it has a gate and files | `saveToRegister` derives kind and prefix from the register | the existing transport, no new one | *a register lives on the branch of the institution that keeps it* |
| S5 S6 | n/a — pure value classes | the vote's `counting` picks the class inside `VoteLogic`; no caller chooses | `HouseCount` replaces `ConvictionTally`, which is deleted | `lib/vote/` — the vote's counting rules |
| S7 | n/a | `vote.counting` / `vote.method` decide inside `castIn` and the count | `cast` / `drop` are the continuous vote's words; `vote` stays the poll's one-shot | `VoteLogic`: *one substrate for every vote* |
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

**P17 — events and broadcasts.** The build adds **no event**. A Speaker's seating uses the existing
`Events.OfficeChanged`, emitted by `CompactLogic` as now (E5). A bill's crawl lines are a **call** on `StreamApi`
(S15), which offers them to the hosts on air — the narrower audience that exists. The Govern screen is told by a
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
| `owedNotices(identityPath)` | `Promise<Mml[]>` | the owed themselves — *pending G12* |

`FloorAnswer` is `{ ok: true, reason, facts } | { ok: false, reason, facts }`; both arms are worded by a reason row.
Not P1: no Api owns a bill, a house's count or an election. Not P12: each is the one door for its act.

**`VoteApi`** (existing; all new statics gated `FromModule` to `FloorLogic`, as `askFor` is to `CourtLogic`):

| static | does |
|---|---|
| `askOwned(spec: OwnedVoteSpec): Promise<number>` | opens a vote its owner ends or that ends itself: `{ question, answers, about, secrecy, counting, electorate, method, weighs?, closesAt? }`. Generalizes `askFor`, which becomes a call to it |
| `cast(n, answer: number \| readonly number[]): Promise<Refusal \| null>` | the actor's ballot on an owned vote (a position; a ranking) |
| `drop(n): Promise<boolean>` | removes the actor's ballot from a continuous vote |
| `houseCount(n, stock, atS?): Promise<HouseCount>` | one house's count of a standing-counted vote |
| `positionsOf(n): Promise<VotePosition[]>` | who holds which answer — **public votes only** (the read votes.md left as a seam) |
| `rankedResult(n): Promise<RankedResult \| null>` | the sealed ballots and the rounds of a closed ranked vote |
| `holdsOpenPosition(accountKey): Promise<boolean>` | the Compact-character lock's question (replaces `ConvictionApi.positionsOf`) |
| `everCast(n, accountKey): Promise<boolean>` | did this account ever hold a ballot on this vote — *pending G8* |

**`InfluenceApi`**: `rollOf(stock): Promise<RollMember[]>` — every account's Compact subject with its scalar in that
stock, read as the world; `stageStandingForTest(subject, stock, scalar | null)` (`@TestOnly`).
**`ConsumerApi`**: `grant(subject, accountKey): Promise<boolean>`; `regrant(accountKey, subject): Promise<void>`
(gated to `CompactLogic`). **`CompactApi`**: `seatElected(officeKey, playerId): Promise<OfficeAssignResult>` (gated to
`FloorLogic`). **`DocumentApi`**: `enactLaw(billPath): Promise<string>`, `diffOf(a, b): Promise<DocumentDiff>`.
**`StreamApi`**: `offerRealmLine(line: CrawlCandidate): void` (gated to `FloorLogic`).
**`SubjectApi`** (reshaped, D19): `subjectAt(path)`, `resolve(actor, word)`, `make(actor, path, data)`,
`childrenOf(path)`, `light(path, surface, opts)`, `close(path)`; `makeFor(path, data)` (gated: `FloorLogic`,
`PartyLogic`, `CompactLogic`).

### Mixin methods

None added. `CitizenMixin.commandContributions` gains three views (its hosts: every `Avatar` — and every citizen
means it). `SubjectSubscriberMixin` keeps its methods; its keys become paths. `Avatar.recordFirstArrival` gains one
call (S10) and `Avatar.enter` one owed-notice read (*pending G12*) — see *Host placement*.

### Protocols / interfaces

None new. `FloorRegister` implements the existing `Registrar`.

### Value classes

| class | concept | built |
|---|---|---|
| `HouseCount` | one house, one vote, one moment: `total`, `present`, `support`, `oppose`, `quorumMet`, `carries`, `rows[]`, and `nextCrossingS()` | by `VoteLogic.houseCount` from the ballots, the roll and the rule's two shares |
| `RankedCount` | the rounds of a weighted ranked count: who is dropped, each round's shares, the winner, a tie's members | by `VoteLogic` from the sealed ballots; pure, so anyone's recount is the same function |

### Documents, kinds and catalogues

| kind | where | traits | why a document |
|---|---|---|---|
| `bill` | `/compact/legislature/bills/<n>` | `filed: register`, `titled: { field: title }`, `dated: { field: filedAtS }`, `ledger: { grows: [events] }` | read by number (a path), grows with bills, a titled owner; its only mutation is appended events |
| `election` | `/compact/legislature/elections/<house>/<n>` | `filed: register`, `ledger: { grows: [events] }` | the same |
| `subject` | any path (D18) | `titled: { field: title }`, `keyworded: { leaf: true }`, `tree: { parent: folder }`, `catalogued: { by: /platform/idea/catalogue/SubjectCatalogue, load: per-path }` | the requirement |

No Idea class is added. `SubjectCatalogue` becomes a `DocumentCatalogue` (per-path, on use).

### Fields

| field | on | empty on |
|---|---|---|
| `Vote.counting: 'heads' \| 'standing'` | `votes` | absent on every poll and jury (read as `heads`) |
| `Vote.electorate: 'account' \| 'compact'` | `votes` | absent (= `account`) on every poll and jury |
| `Vote.method: 'plurality' \| 'ranked'` | `votes` | absent on all but election votes |
| `Vote.weighs: Stock` | `votes` | absent on all but election votes |
| `Vote.closesAtS: number` | `votes` | absent on all but election votes |
| `Ballot.sinceS`, `Ballot.subject` | `ballots` | kept only on a standing-counted public ballot (the existing rule: *a field the mode does not keep is left off the row*) |
| `Ballot.ranking: number[]`, `Ballot.weight: number` | `ballots` | kept only on a ranked vote's rows |
| `ParticipationEvent.kind: 'grant'`, `.account` | `participation_events` | `account` only on grant rows |
| subject document data | `documents` | `{ title, description?, surfaces: { 'open-forum'?, 'ordered-forum'?, 'open-chat'?: { anonymity }, 'ordered-chat'? }, closed?: { continuesAt } }` |
| `Entry.subject: string` (a path), `Entry.organizer` | `forum_entries` | on every row (replaces `board`) |

These five `Vote` fields are the four attach points votes.md kept unbuilt *until the legislature build gives it a second
value* — this is that build.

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
  `PackLogic.writeSubject`'s three-collection writes.

### The command layer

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
string arg states `required: true` and has a `floor-*-usage` refusal — *those rows' words are part of G10*.
⚠ `lint:subcommand-words`: `close`, `drop`, `hold`, `release`, `stand`, `sign`, `file`, `second` are new subcommand
words; check each against the gate's census in W4–W6 and raise nothing without the caller audit CLAUDE.md asks for
(`open`/`close` are the door's words there — `election close` is the sheet's, decided by E7).

### Settings (names *pending G13*; the values are the requirements' placeholders)

| stand-in key | value |
|---|---|
| `floor.carryShare` | `0.3333` — support must reach this share of the house's total weight, and exceed oppose |
| `floor.quorumShare` | `0.3333` |
| `floor.secondLapseSeconds` | `1209600` |
| `floor.floorLapseSeconds` | `5184000` |
| `floor.vetoWindowSeconds` | `604800` |
| `floor.certifyWindowSeconds` | `259200` |
| `floor.speakerVoteSeconds` | `604800` |
| `conviction.buildPeriodSeconds` | exists (`604800`) |

Declared in `AppSettingKeys`, valued in `packages/content/platform/content/settings/social/floor.yaml`, read on use
(never cached across a command). *The second's requirement* and *the threshold's basis* have one value each and are
code, not keys.

### Names

Checked against the command categories, the Apis and the subsystem docs: `bill` (free — `bill-of-lading` is a kind,
not a verb), `chamber` (free; spatial.md's *chambers* are a container's interior — a different layer, no code name
shared: the classes are `ChamberView` here and `Chambered…` there; the build greps `Chamber` before naming a type and
uses `HouseView` if any collides), `election` (free), `floor` (collides in prose with ground.md's floor and
`ground.floor.*` settings — the settings prefix is *pending G13* for that reason), `HouseCount` (banking's `house` is
a verb and `House…` classes exist there: grep in W1, fall back to `ChamberCount`), `roll` (berth roll, `rollOf` free
on `InfluenceApi`), `register` (the Registrar's own word).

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
| `ballots` schema's stated invariants | the rows' shape | unit: the property test extended to the two new shapes |

Existing suites that must stay green untouched: `packages/wire/tests/court.dirty.wire.test.ts`,
`broadcast.dirty.wire.test.ts`, `VoteLogic`'s tests, `privacy-reads.test.ts` (its conviction block is rewritten onto
`VoteApi`), `PlayerCompactController.test.ts`.

### (b) Subjects at paths

| consumer | files | drive step |
|---|---|---|
| `forum` (12 controllers) | `platform/idea/cmd/social/gathering/forum/*` | **C-b1**: make, post, reply, read, vote, promote (a child path) |
| `chat` (11 controllers) | `…/gathering/chat/*` | **C-b2**: make, join, post, history, anonymity, rename, disband |
| `subject` | `…/gathering/subject/*` | **C-b1** (`subject make`, `subject list`) |
| Help | `packages/content/platform/content/subjects/help.yaml`; `mod … --in help` (`api/moderation.ts:78`) | **C-b3**: a new player posts on Help; a moderator's act names it |
| the law's Act subjects | `packages/content/compact-law/content/subjects/*` (17) | step 2 (a bill's subject is a child of one) and **C-b4**: `forum` reads an Act's board |
| party chat | `PartyLogic.ts:378, 514` | **C-b5**: a party forms, its chat carries a line to both members only |
| committee channels | `CompactLogic.ts:641, 795-801` | **C-b6**: `committee` channel made and read by a member — *path pending G2* |
| moderation | `ModerationLogic.ts:1000-1002, 1024, 1107, 1166` (channel nodes, retraction) | **C-b3**; `moderation-go-live.dirty.wire.test.ts` |
| `recall`'s forums corpus | `RecordLogic.ts:562-590` | **C-b1**: `recall` finds the post |
| the terminal's privacy read | `platform/idea/registry/CardRegistry.ts:869` | **C-b2** on a private subject |
| `group list` | `GroupListController.ts:19` (filters backing groups — retired with them) | unit |
| the `forum` source | `ForumSubscriptionRegistry.ts`; types `ForumSubjectRecord`, `FORUM_SCOPE_KINDS` | **C-b1** subscribes and takes a delta; the walk |
| follow / mute | `SubjectSubscriber.ts` on `Avatar` | **C-b2** (mute, unfollow), and step 18 (the keys survive a restart) |
| the pack installer | `PackLogic.ts:2132-2392, 3962` | boot of the wire world; `PackLogic.subject.test.ts` rewritten |
| the client | `SubjectRail`, `SubjectHeader`, `TunedRail`, `surfaces.ts`, `ForumView`, `forumActions`, `store/index.ts`, `websocket.ts`, chat-line templates | the walk |

**Walks over the old home** (the 2026-12-04 lesson): anything that listed subjects by `Subject.find({})` or
`visibleSubjects` now lists by path prefix and readers — `SubjectListController`, `ForumListController`,
`ChatListController`, the `subjects` scope of the forum source, `ChannelCatalogue.visibleChannels`. Each is in C-b1 or
C-b2.

**Tests that build these from pieces (P26):** the suites listed in the census — `mud/api/__tests__/forums*.test.ts`
(5), `chat.test.ts`, `mud/platform/__tests__/SubjectCatalogue.test.ts`, `ChannelCatalogue.*.test.ts` (2),
`Catalogues.archived.test.ts`, `ForumSubscriptionRegistry.test.ts`, `mud/lib/forum/__tests__/*`,
`PackLogic.subject.test.ts`, `CompactLogic.test.ts`, `PartyLogic.test.ts`, `RecallController.test.ts`,
`backend/__tests__/PersistenceManager.schema.test.ts` (counts collections), client `forumStore.test.ts`,
`TunedRail.test.tsx`; wire `controller-liquidity.dirty`, `moderation-go-live.dirty`, `presentation`, `court.dirty`,
`broadcast.dirty`, `platform-smoke`, `climate-and-water.dirty`, `controllers-are-io.dirty`; e2e `sandbox.spec.ts`,
`court-walk.spec.ts`, `mobile-chrome.spec.ts`, `row-folders-walk.spec.ts`. Each is rewritten in W2/W3, not at the
suite. Tests that read a pack's `content/subjects/` by a joined path: grep `'subjects'` under `packages/*/src/**/
__tests__` in W2.

**The Labor House rename (B4):** the row file, `office.yaml`'s help line, the two tests, the law pack's note, the
Rodney comment, the docs listed in Grounding. `grep -ri 'producer.house\|speaker-producer' .` is empty at W0's commit.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** A position → a ballot (L1). Conviction → the vote's counting rule (L2). A bill's
  text → a `law` document (L11). A bill's and an election's record → the register transport (L12, L13). A subject → a
  document (L21). An audience → readers (L20). A seat's pen → organization-held title (L19). A deadline → reconcile on
  read (L10). A notice → the court's told-once (L33).
- **C2 — Unifying, or adding a head?** Unifying, and each old head is deleted in the wave that replaces it: the
  conviction store (W1); `Subject` / `Board` / `Channel` records and three collections (W2); a subject's group audience
  (W2, into readers). **Survivors, named:** (1) `forum_votes` — an entry's up/down — beside `votes`/`ballots`: a
  different thing (a toggle on a post, not a question put to an electorate); not folded, logged in C6. (2) `askFor`
  stays as a one-line forward so `CourtLogic` is untouched; delete it when the court next changes. (3) The `subject`
  pack contribution stays a strategy of its own in `PackLogic` beside the generic document install (D20) — retired
  when a shipped document may state its own path. No second vote store, no second subject store survives.
- **C3 — Generic names.** None of `State`, `Record`, `Activity`. `FloorAnswer` is the `CapitalAnswer` /
  `OfficeAssignResult` shape; `HouseCount` names its noun.
- **C4 — Look-alikes after this build.** `bill` and `election` documents (two kinds, one register class — intended:
  two records with different events). `HouseCount` and `RankedCount` (two counting rules of one substrate —
  intended). `FloorSource` and the `forum` source (the floor's numbers; a subject's posts — intended; the Govern
  screen opens both). `CompactApi` and `FloorApi` (offices; the legislature) — a fault line, C6.
- **C5 — Deliberate divergence.** The Speaker election is **not** counted by `HouseCount`: it is a fixed-window,
  secret, ranked vote (E2), while the closing-nominations count **is** a bill's count (E1). Elections do not reuse the
  court's case process for disputes — that is the court's shipped process, untouched. Floor times are **game seconds**
  where a poll's are wall clock (owner doctrine: never real time; D12).
- **C6 — Fault lines for the Api pass** (api-normalization-slate Part 8, added in W8): `FloorApi` beside `CompactApi`;
  `forum_votes` beside `votes`; `InfluenceApi.rollOf` scanning accounts (a per-stock roll belongs to each stock's own
  aggregate once capital lands); the kernel naming the pack's `law` kind (D8); `enactLaw` as a transport for a kind
  that is not `filed`.

---

## Plan-level decisions

**Shape**

- **D1 — One Api for the legislature.** `FloorApi` ↔ `FloorLogic` holds bills, the houses' counts and certification,
  and the elections of the houses' Speakers. One institution, one facade; `CompactApi` is not grown (it is already the
  largest facade, and the floor's acts are not office acts). Three Apis would be three for one concept each.
- **D2 — The floor keeps no state of its own in memory.** Everything is the `bill` / `election` documents, the
  votes and ballots, and the seat. `FloorLogic` is stateless but for a bill-number counter seeded lazily from the
  highest filed number (the `VoteLogic` precedent) and a per-record promise chain for writes (D11).
- **D3 — State is derived from events.** A bill's stage (seeking a second · on the floor · passed · signed · enacted
  by silence · vetoed · overridden · enacted · lapsed) is a pure function of its `events` and the clock. No `state`
  field. The same for an election's phase.

**Bills**

- **D4 — A draft is a `law` document in the author's home**, `/home/<key>/bills/<slug>`, written by the plain `save`
  as the author (their own home; no new gate). `--amends <law>` copies the law at `/compact/law/**/<leaf>` (resolved
  by leaf — the law pack's rule that a leaf is unique) with `status: draft`; without it, a skeleton with the title.
  The author edits it as any document.
- **D5 — Filing freezes the text into the bill.** `file` reads the draft, checks it is a `law` document that passes
  the kind's fields, and files a `bill` document: `{ n, title, version, parent?, amends?, target, body (the frozen law
  data), author (identity path), filedAtS, events: [] }`. The draft is left where it is. `target` is the law path it
  amends, or `/compact/law/<slug>` for a new law.
- **D6 — One vote per bill, opened at the second.** `VoteApi.askOwned({ about: 'floor:bill:<n>', answers: ['support',
  'oppose'], secrecy: 'public', counting: 'standing', electorate: 'compact' })`. Its number is on the bill's `seconded`
  event. `bill support|oppose` is `VoteApi.cast`; `bill drop` is `VoteApi.drop`. One ballot holds the member in all
  three houses (the count is asked per stock).
- **D7 — `bill amend`** copies the bill's frozen body into a new draft in the actor's home with `parent: <n>`; filing
  it is `file` as ever. Whether it keeps the number is *pending G9*; the record carries `version` and `parent` either
  way, and a new filing always opens its own vote (positions never carry).
- **D8 — Enacting writes the law.** `DocumentApi.enactLaw(billPath)` — gated to `FloorLogic`, the path pinned to a
  `bill` document whose stage `FloorLogic` has just made *enacted* — writes the bill's `body` to its `target` through
  the one write funnel with `by: 'enactment'`, setting `status: in-force`, the next `version`, and `enactment: {
  process: 'enacted', body: 'the legislature', when, deliberation: [the bill's path] }`. The funnel's rule 2 gains one
  clause: *`enactment` writes only the kind of the bill's frozen body.* The kernel names the kind `law` in one
  constant in `FloorLogic`; with the law pack absent `bill draft` is refused (`document-kind-undeclared` is already a
  refusal).
- **D9 — The diff** is `DocumentApi.diffOf(target, billPath-as-pages)`: both documents rendered by `pagesOf`, compared
  line by line (a longest-common-subsequence over lines; a new law diffs against nothing). Pure text, as the
  requirements' non-goals leave typed clauses out.

**Counting**

- **D10 — The count is one pure function.** `HouseCount.of(ballots, roll, { carryShare, quorumShare, buildPeriodS,
  atS })`: for each ballot whose subject is on the roll, `weight = scalar × clamp01((atS − sinceS) / buildPeriodS)`;
  `support` and `oppose` sum weights by answer; `present` sums the scalars of everyone holding a ballot (no ramp);
  `total` sums the roll. `quorumMet = present ≥ quorumShare × total`; `carries = quorumMet ∧ support > oppose ∧
  support ≥ carryShare × total`. Changing the answer restarts `sinceS`; casting the same answer again keeps it (the
  shipped rule). `nextCrossingS()` solves the earliest time `carries` becomes true with the ballots as they stand: the
  weights are piecewise linear in time with a breakpoint where each ramp ends, so it evaluates the breakpoints and
  interpolates. The unit in which quorum is **printed** is *pending G6*; the arithmetic is the table's.
- **D11 — Reconcile on read; wake in process.** Every `FloorApi` call first runs `reconcile()`: for each open bill
  and each open election it appends the events whose time has come, **stamped with their true time** — a crossing
  (`nextCrossingS() ≤ now`), a self-certification (crossing + the certify window, unless certified or held), passage
  (two houses certified), silence (passage + the veto window), an override (the third house certified after a veto), a
  lapse, nominations closing, a vote's close and its count, a seating, a runoff. One write at a time per record (a
  promise chain per path, re-reading inside it — the `VoteLogic.inVote` shape). After any write, `FloorLogic` arms
  one `WorldClockApi.at` wake at the record's next deadline (tagged, replaced on each arm); the wake calls
  `reconcile()`. **Nothing is persisted but the events**; after a restart the first floor read re-arms. No boot entry
  (P7). What a fall-back inside the window does is *pending G7*; until answered the build writes a `fell` event that
  cancels the pending certification, and a certification once made stands.
- **D12 — The floor's clock is the game clock.** Every stored time is game seconds (`WorldClockApi.getNow()`), every
  window a number of game seconds, every wake `WorldClockApi.at`. So `advanceWorldClock` stages all of it. `ScheduleApi`
  (Node timers) is not used. How a time is printed is *pending G14*.
- **D13 — The roll.** `InfluenceApi.rollOf(stock)` lists every account (`User` rows), takes each one's Compact
  subject (`Avatar.getTemplatePath(user.compactCharacterId())`) and its `standingOf(subject, stock).scalar` as the
  world, and keeps the non-zero. Memoized for the length of one `reconcile()`. A scan of accounts, not a search of the
  world: the accounts **are** the roll's domain (logged in C6 for when each stock can answer its own).
- **D14 — Who may cast.** `electorate: 'compact'` is checked in `VoteLogic.cast`: the actor must be an account's
  Compact character (`getAccountSubjects().compact.subject === actor.getIdentityPath()`); a guest, an NPC and any
  other character are refused. The ballot stores `voter: account:<userId>` (one per account, the shipped key) and
  `subject: <identity path>` (whose standing weighs, and whose name `positionsOf` resolves). The Compact-character
  lock keeps a held ballot's `subject` true.

**Certification and the PM**

- **D15 — Certification is an event on the bill**, `{ kind: 'certified', house, atS, by: 'itself' | <identity path>,
  count: <snapshot> }`, with the snapshot the record keeps. `chamber certify` (the Speaker, inside the window),
  `chamber hold` (`{ kind: 'held', house, reason, by }`) and `chamber release` are refused unless
  `CompactApi.holdsOffice(actor, speaker-<house>-house)`. With the seat vacant `holdsOffice` is false for everyone, so
  no one certifies early or holds — the seat's own rule, no extra check. No code path lets the PM stand in.
- **D16 — The PM's acts.** `sign` and `veto` ask `CompactApi.holdsOffice(actor, 'prime-minister')` and the window;
  `veto` also asks `VoteApi.everCast` for the PM's account (*the reading is pending G8*). A vetoed bill's stage is
  *vetoed*; its vote stays open; a third certification makes it *overridden*, then enacted.
- **D17 — A second** is refused for the author's own account, and for an account whose Compact subject has zero
  standing in all three stocks.

**Subjects**

- **D18 — A subject is a document of kind `subject` at a path.** Its identity is the path. Its holder is the path's
  titleholder; making one is `DocumentApi.save` — the existing title gate **is** *creating one needs the pen*. Its
  audience is the path's readers. Its surfaces are fields of the document.
- **D19 — `SubjectCatalogue` becomes a `DocumentCatalogue`** (per path, loaded on use, forgotten on a write).
  `SubjectApi.resolve(actor, word)` takes a path, else finds by the leaf word through the kind's card
  (`DocumentApi.findByKey`) and `GrammarApi.nameAmong` among those the actor may read; a tie resolves nothing. Listing
  is `DocumentApi.list(prefix)` filtered to the kind. *How a command names a subject is pending G3; both forms work.*
- **D20 — Packs keep shipping `content/subjects/*.yaml`**, and each file gains `path:`. `PackLogic`'s subject strategy
  writes one `subject` document at that path (matched by path, stamped `sourcePack`), nothing else. Why not the
  generic `shipped` trait: it lands a file at `<root>/<dir>/<leaf>` or under a directory of the kind's name, and the
  requirements put the Capital House's room at `/compact/legislature/capital`. The paths in the seventeen law files,
  `help.yaml` and the two new files are *pending G1, G2*.
- **D21 — `Board` and the `Channel` record retire into the subject document.** A board was one per (subject,
  organizer) holding a name and a description; a channel row held a name, a kind, a procedure and an anonymity — all a
  subject's own facts. So `surfaces` on the document is the truth, kept by `documents`' rule, and no wiped row mirrors
  it (P6). Entries are keyed `{ subject: <path>, organizer }`; forum events carry `subject`, `thread`, `entry`.
  `ChannelCatalogue` builds its channel objects from subject documents with a chat surface (ad-hoc channels stay in
  memory, unchanged); a channel's name is the subject's leaf; a moderation node is `channel:<path>`.
- **D22 — The audience is the readers.** Who is told a chat line, who may post, who sees a board: `AccessApi.mayRead`
  on the subject's path, asked per person. `setReaders`' `allow` is generalized from *a person or a managed group* to
  any group reference `GroupApi` resolves (`party:`, `guild:`, `contacts:`, `mql:`), so a party's chat is a private
  path that allows its party. `SubjectCatalogue.makeSubject` no longer mints a managed group.
- **D23 — A fork is a child path.** `forum promote` writes a `subject` document at `<parent path>/<name>`, needing
  the pen there (D18), and stamps the thread's root entry with it. A closed fork is `closed: { continuesAt }` on its
  document. *Who else may open a child, and the command that closes a fork, are pending G4 — neither is built until
  answered.*
- **D24 — A bill's subject** is made by `FloorLogic` at filing through `SubjectApi.makeFor`: the child `bill-<n>` of
  the amended law's subject, or of the floor's, with the ordered forum lit. (`forum bill-12` resolves by leaf.)
- **D25 — The Capital House's room** is a `subject` file in the platform pack at `/compact/legislature/capital`, both
  forum and chat lit, no readers setting (public). The pen: an `Organization` row `/compact/legislature/capital-house`
  with `appointingAuthority: { kind: office, office: speaker-capital-house }` and no positions, and the claim
  `{ extent: /compact/legislature/capital, holder: { organization: /compact/legislature/capital-house } }` in
  `pack.yaml`. While the seat is vacant nobody holds it. ⚠ P23: the ancestors `/compact/legislature` and `/compact`
  are the executive's; `AccessLogic.setReadersImpl` admits *the nearest ancestor that is an organization's own path* —
  W6 adds the test that a readers setting filed at `/compact` or `/compact/legislature` by the PM does not govern
  `/compact/legislature/capital` once a Speaker has set one, and that the PM cannot set one **at** it. The executive
  can still change the code and the claim; nothing here locks that (owner doctrine).

**The world outside**

- **D26 — Crawl lines are a call, not an event.** `StreamApi.offerRealmLine({ key, source: 'floor', text })` offers a
  worded line to each host on air, exactly as `heardOffice` does with its own. `'floor'` joins `StreamCrawlSource`.
  The lines' words are *pending G11*; the one the transcript words (a count certifying itself) ships.
- **D27 — Seating.** At an election's close `FloorLogic` calls `CompactApi.seatElected`: the Compact-character check
  and the write (`seatImpl`), then `announce` — the one emitter of `Events.OfficeChanged`. The row it words is
  *pending G11*. No listener is added.
- **D28 — The faucets.** The two taps and their arming calls are deleted (W0). `ConsumerApi.append` and
  `ProducerApi.append` stay (the grant uses the first; the test harness both). Consumer standing becomes
  `grant(subject) + max(0, renown) × participation`: with no played bucket written the second term is zero, so renown
  keeps every other reader it has and mints nothing (*G16*).
- **D29 — The grant.** `ConsumerApi.grant(subject, accountKey)` appends one `ParticipationEvent { kind: 'grant',
  subject, account }` unless a grant row for that account exists; a grant contributes a constant 1, undecayed.
  Called from `Avatar.recordFirstArrival` (once ever per character; the dedupe makes it once per account) with the
  account's Compact subject. `regrant(accountKey, subject)` re-keys that one row when
  `CompactLogic.designateCompactCharacter` moves the designation — one entry, inside the consumer log's own queue,
  callable only by `CompactLogic` for the account it is designating (P24). The standing cache is poked as `append`
  pokes it.
- **D30 — Elections.** One `election` document per vacancy: `{ house, n, events }` with events `stood { subject,
  statement }`, `withdrew`, `closing-opened { vote }`, `closed`, `vote-opened { vote, closesAtS, candidates }`,
  `counted { rounds, winner | tied }`, `runoff-opened`, `reopened`, `seated`, `attested { by }`. The current election
  of a house is derived: while the seat is vacant, the latest document with no `seated` event — made on the first act
  that needs one (`stand`, `close`); while it is held, the latest with one. The closing count is a bill-shaped vote
  (`about: 'floor:election:<house>:<n>:closing'`, answers `close` / `keep`) counted by `HouseCount` in the house's one
  stock, certified by D11 with the seat vacant. The vote is `askOwned({ secrecy: 'secret-changeable', method:
  'ranked', counting: 'standing', weighs: <stock>, electorate: 'compact', closesAtS })`; a ballot stores `ranking` and
  the caster's `weight` at the cast (*G5*); at the close `VoteLogic` seals as it does today and `RankedCount` counts.
  A tie opens a runoff vote among the tied; a runoff with no ballots appends `reopened`. `attest` is refused unless
  `CompactApi.officeHolderOf('clerk-of-the-courts')` is **seated** and is the actor — never `holdsOffice`, whose
  vacancy walk would pass the duty to the PM (E3).
- **D31 — The capital seam.** The floor reads `InfluenceApi.standingOf(subject, 'capital')` and nothing else of
  capital. On this branch that is zero; the drive stages it through `InfluenceApi.stageStandingForTest` — an override
  map held in a `#` static of the Api, consulted first by `standingOf`, settable only in a test world. It stages any
  stock (labor has no faucet at all after W0, and the override step needs three houses). It is lost at a restart, so
  the drive restages after step 18's restart. When build-4 merges, its `standingOf` branch and this override compose
  without a conflict of meaning (the override wins in a test world only).

---

## ⭐⭐ Host placement

| thing | host | what composing it claims · share that answers yes |
|---|---|---|
| a position, its age, its holder | a `Ballot` row | a person who never takes one holds nothing — no field on `Avatar`, `User` or `Character` |
| candidacy, statements, the result, the attestation | the `election` document | the same |
| a bill's author, seconder, certifications, the PM's act | the `bill` document | the same |
| the grant | a `participation_events` row | one per account |
| the Speaker's pen | an `Organization` row + a title claim | one seat; the other two Speakers get none in this build (the requirements name only the Capital House's room) |
| `bill`, `chamber`, `election` afforded | `CitizenMixin` (every `Avatar`) | **⚑ P2 flag 1** — 100% of hosts may read all three; acts are refused by the model. Innate by the requirements |
| the grant's trigger (`ConsumerApi.grant` in `recordFirstArrival`) | `Avatar` | **⚑ P2 flag 2** — a call, no field. Every account's **first** character answers yes once; every later character and every re-entry is a no-op by the dedupe (at go-live roughly one call in each account's life). The alternative is the enroll controller, which misses a guest who later claims an account |
| the owed-notice read in `Avatar.enter` | `Avatar` | **⚑ P2 flag 3** — *pending G12*. If built: every enter asks; only a bill's author or a candidate ever has one (a handful of accounts). The court's and hiring's reads sit in the same place for the same reason |
| five optional fields | `Vote` rows | **⚑ P2 flag 4** — absent on every poll and jury; present on floor votes only (at go-live, a few dozen rows against every poll the show runs). Absent, never stored null |
| four optional fields | `Ballot` rows | kept only by the mode that needs them (the collection's existing rule) |
| `surfaces` | the `subject` document | every subject has at least one |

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
  in-tree by the platform pack beside `/compact/archive`. Documents: `/compact/legislature/…`, the subjects' paths.
  No new root.
- **Module scope · import boundary · categories:** one Api (tail `SecurityApi.decorateApiClass(FloorApi)`), one logic
  singleton, one registry-role class, one source, two value classes in `lib/vote/`, controllers, views, rows. No new
  category, no free helper, no exception marker.
- **Verbs on objects:** `FloorApi` statics take no world object first (`lint:object-verbs` stays 0).
- **P3 — refuse, skip, throw.** A refused act is `{ ok: false, reason, facts }`; a count skips a ballot whose subject
  is not on the roll; a reason row that does not word throws (the `CompactLogic.announce` precedent); an event whose
  kind `FloorLogic` does not know throws at read.
- **P4 — no duck typing.** `Avatar`'s account read is asked through the existing `AccountScoped` interface
  (`lib/standing/AccountScoped.ts`); the register through `Registrar`; nothing is probed by name.
- **P5 — the mixin decides.** Here the logic decides; the nineteen controllers render.
- **P6 — persistence, per piece:**

  | piece | collection | reset | depends on a collection with another rule | empty on |
  |---|---|---|---|---|
  | a bill, an election | `documents` | keep | names people (`users`, wipe) — *G18* | n/a |
  | a position, a ballot | `ballots` (+ `votes`) | keep | weighs standing of accounts that are wiped (they then weigh nothing) — *G18* | the new fields: every other mode's rows |
  | a seat | `office_holders` | wipe | an `election` document (kept) may say *seated* of a seat the wipe emptied — D30 derives the current election from the seat, so a wiped seat opens a new one | n/a |
  | the grant | `participation_events` | wipe | with `users` (wiped together) | `account`: every non-grant row |
  | a subject | `documents` | keep | its posts (`forum_entries`, wipe) empty nightly; nothing mirrors | n/a |
  | posts, their events, their votes | `forum_entries`, `forum_events`, `forum_votes` | wipe | — | — |
  | follows and mutes | `holder_snapshots` (the Avatar) | wipe | keyed by a kept path: fine | — |
  | staged standing | none (memory, test world) | — | — | — |

  **No collection is added; four are deleted** (`positions`, `forum_subjects`, `forum_boards`, `channels`). `pnpm
  gen:schema` runs in W1 and W2; `ballots.yaml`, `votes.yaml`, `forum_entries.yaml`, `forum_events.yaml` and
  `participation_events.yaml` are edited by hand first.
- **P7 — load on use.** Subjects per path; bills and elections by path or by a prefix list; the roll by reading
  accounts; the registers by `StuffApi.singleton` on first filing. **No `boot:` entry is added**, and the three
  `*Standings` entries stay as they are.
- **P18, P20.** No value moves off a row.
- **P19 — copied shapes.** The register (its reason — the filer is not the branch's owner — holds: a member files a
  bill, the legislature keeps the book). The organization-held title (its reason — the pen follows the seat with no
  write — is exactly the Speaker's case). The court's reconcile-on-read (its reason — a timer does not survive a
  restart or see the test clock — holds). The told-once notice (holds if G12 says notices exist).
- **P22 — no shim.** Nothing reads an old `forum_subjects` row, an old `positions` row or the old seat key. Stale
  `documents` rows: none are created by a rename here. `office_holders` and the forum collections are wiped nightly;
  ⚠ the retired collections are dropped by a **data reset at deploy**, noted on the MR.
- **P23** — D25. **P24** — D29 (`regrant`), D8 (`enactLaw`), S9 (test world only). **P25** — no code table of
  offices, houses' rooms or laws is added; the three houses are the three `Stock` values, the engine's own
  vocabulary, each mapped to its seat key and its word in one place in `FloorLogic`. **P26** — the census above.
- **Lint gates every wave passes:** `pnpm -C packages/server lint:family` whole. Named because this build leans on
  them: `lint:schema`, `lint:imports`, `lint:module-scope`, `lint:instanceable`, `lint:object-verbs`,
  `lint:command-views`, `lint:one-word`, `lint:subcommand-words`, `lint:folders` (reason rows in
  `content/reasons/floor/{bill,chamber,election}/`, 25 a folder), `lint:document-kinds`, `lint:untitled` (every new
  document path is under a claimed extent), `lint:data-ideas`, `lint:wizard-axis`, `lint:wire-content`,
  `lint:test-bootstrap`, `lint:row-repeats`, `lint:boundary-roles`. Plus ESLint and `tsc` in server, client, types,
  wire.

---

## Waves

Each wave ends at a commit, passes `pnpm test:near` + the lint family, and leaves the game working without the next.

**W0 — The Labor House, the faucets, the grant, staged standing.** *(D28, D29, D31; S9, S10)*
Rename `speaker-producer-house.yaml` → `speaker-labor-house.yaml` (name *Speaker of the Labor House*), the help line
in `office.yaml`, the two tests, the law pack's owed-rename note, the Rodney comment, governance.md's table. Delete
the two taps and their arming calls; rewrite `ConsumerLogic.standingOf` (grant + play term) and its tests; delete the
tap tests. Add `ConsumerApi.grant` / `regrant`, the call in `Avatar.recordFirstArrival`, the call in
`CompactLogic.designateCompactCharacter`. Add `InfluenceApi.stageStandingForTest`, `TestHooks.stageStanding`, the
`/auth/test-standing` route, the harness function `stageStanding(handle, stock, scalar)`. `StandingController` is
**not** edited (*G15*; build-4 edits its Fund line).
*Acceptance:* a fresh account's first character has consumer scalar 1 and a second character adds nothing; acting in
the world writes no `participation_events` or `producer_events` row; `office` lists the Speaker of the Labor House;
`grep -ri 'producer.house\|speaker-producer'` is empty outside the labor-code-sweep slate. Commit `feat(floor): W0`.

**W1 — The vote substrate: continuous, standing-weighted, ranked; conviction folded in.** *(D10, D13, D14; S5–S8)*
`Vote` and `Ballot` fields; `VoteLogic.askOwned`, `cast`, `drop`, `houseCount`, `positionsOf`, `rankedResult`,
`holdsOpenPosition`, `everCast`, a vote closing on read at `closesAtS`; `HouseCount`, `RankedCount`;
`InfluenceApi.rollOf`. `CompactLogic`'s lock asks `VoteApi.holdsOpenPosition`. Delete the conviction store whole
(*Retired*). Schema docs, `pnpm gen:schema`. votes.md's *four settings* and *second vote store* sections rewritten;
influence.md § Conviction points at votes.md.
*Unit:* the ramp, a flip restarting it, quorum, the carry rule at its edges, `nextCrossingS` against a brute-force
scan, ranked rounds, a tie, an empty ballot box, an exhausted ballot; the secrecy property test over the ranked
shape (no stored row pairs an account with a ranking, open or closed); a non-Compact character refused.
*Acceptance:* C-a1, C-a2 and C-a3 pass as wire steps in `floor.census.wire.test.ts`; `grep -r 'Conviction\|positions'
packages/server/src` finds only the setting key. Commit `feat(floor): W1`.

**W2 — Subjects at paths, server.** *(D18–D23; S14)* — *paths pending G1, G2; verb surface pending G3; G4 unbuilt.*
The `subject` kind; `SubjectCatalogue` as a `DocumentCatalogue`; `SubjectApi` reshaped; `ForumsLogic`,
`ChannelCatalogue`, `ChatLogic`, `ForumSubscriptionRegistry`, `SubjectSubscriber`, `ModerationLogic`'s channel nodes,
`RecordLogic.recallForums`, `CardRegistry`, `PartyLogic`, `CompactLogic.ensureCommitteeChannel`, `GroupListController`
moved onto paths; `Board`, the `Channel` record and `Subject` deleted with their collections; `AccessLogic`'s `allow`
generalized; `PackLogic`'s subject strategy rewritten; `path:` added to the eighteen pack files; the wire types
(`ForumSubjectRecord`, scopes) carry paths. Every test in the census rewritten here. forums.md § The Subject layer and
chat.md rewritten; document-store.md gains the kind.
*Acceptance:* C-b1 … C-b6 pass in `floor.census.wire.test.ts`; the three collections are gone from `Collections`;
`moderation-go-live.dirty`, `controller-liquidity.dirty`, `presentation` wire files pass. Commit `feat(floor): W2`.

**W3 — Subjects at paths, client.** `SubjectRail` (a tree by path), `SubjectHeader`, `TunedRail`, `surfaces.ts`,
`ForumView`, `forumActions`, the store, `websocket.ts`, the chat-line templates' channel keys. Client tests rewritten.
*Acceptance:* the existing e2e specs that touch chat and forum pass; the chat mode shows Help and a law's board.
Commit `feat(floor): W3`.

**W4 — The bill.** *(D1–D7, D9, D17, D24; S1, S2, S4, S13)* — *reply words pending G10; numbering pending G9.*
`FloorApi` ↔ `FloorLogic` (docket, bill, draft, file, second, hold, drop, amend); the `bill` kind; `FloorRegister`
and its bill row; `DocumentApi.diffOf`; the floor's subject file; the bill's child subject; the `bill` view and its
controllers; `CitizenMixin` gains the view; the reason rows the transcript words. `FloorSource` is **not** here.
*Acceptance:* drive steps 1 (bill half), 2, 3, 11. Commit `feat(floor): W4`.

**W5 — The houses, certification, the PM.** *(D11, D12, D15, D16, D8, D26; S12, S15)* — *G6, G7, G8, G10, G11.*
`reconcile()` and the wake; the settings; `chambers`, `chamber`, `certify`, `holdCount`, `releaseCount`; passage, the
window, `sign`, `veto`, silence, override, `DocumentApi.enactLaw`, lapse; the crawl call; the `chamber` view. The
author's notices only if G12 says so.
*Unit:* every stage transition as a pure function of events and the clock; a hold stops self-certification and a
release restarts nothing but lets it run; two houses pass, one does not; a veto then a third house; silence; both
lapses; the PM refused after a position.
*Acceptance:* drive steps 1 (chamber half), 4–8, 10; step 9 with the Speaker seated by the test seam. Commit
`feat(floor): W5`.

**W6 — The election, the room, the pen.** *(D25, D27, D30; S3, S11, S17)* — *G5, G10, G11, G24.*
The `election` kind and its register row; `elections`, `election`, `stand`, `withdraw`, `closing`, `ballot`, `attest`;
`CompactApi.seatElected`; the room's subject file, the organization row, the title claim; the `election` view.
*Unit:* phases as a pure function; standing refused once nominations close; a ballot refused while they are open; the
count, the tie, the empty runoff; attestation refused for the PM with the Clerk's seat vacant; P23's two tests.
*Acceptance:* drive steps 1 (election half), 9 (with the elected Speaker), 12–17. Commit `feat(floor): W6`.

**W7 — The Govern screen.** *(S16, S19)* `FloorSource` (scopes `docket`, `bill`, `chamber`, `election`; poked by
`FloorLogic` after every write and every reconcile that appended); `MODE_REGISTRY.govern`; `GovernStage` (rail: the
tree; stage: docket · house · elections · a law or a room through the existing forum and chat views; panel: the
opened bill) in `packages/client/src/layouts/` and `components/govern/`; the phone's stage-alone layout; every button
sends the sheet's command. client-shell.md gains the screen.
*Acceptance:* the mode no longer falls back; the walk's Govern steps. Commit `feat(floor): W7`.

**W8 — The drive, the walk, the docs.** `packages/wire/tests/floor.dirty.wire.test.ts` (steps 1–18, with a restart),
`floor.census.wire.test.ts` finished, `floor.soak.dirty.wire.test.ts` (the two span steps),
`e2e/tests/floor-walk.spec.ts`. B2: each checkpoint made to fail once. Subsystem doc `docs/subsystems/floor.md`
(new); votes.md, influence.md, forums.md, chat.md, governance.md, document-store.md, access.md, participation.md
brought current; api-normalization-slate Part 8 gains C6; the law pack's `state:` notes only if G17 says so. The MR
opens here; `pnpm test` runs once, beside it. Commit `feat(floor): W8 — the drive`.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| bills | `bill.yaml` + 8 controllers | `CitizenMixin.commandContributions` | `bill` documents; the `bill` kind declared in the platform pack; the `law` kind from the law pack (the wire world installs both — assert it in step 1) | the register by `StuffApi.singleton` at first filing; the kind roster stands with `DocumentApi` | `which`, `draft`, `title`, `reason` required, each with a usage row |
| houses | `chamber.yaml` + 4 | the same | the settings file; the roll from accounts | settings read on use | `which`, `reason` required; `house` optional on the bare form |
| elections | `election.yaml` + 6 | the same | `election` documents; the three Speaker rows; the Clerk's row | offices by `OfficeCatalogue` on first ask | `house` required on every act; `names` at least one |
| the room and the pen | — | — | the subject file, the organization row, the claim in `pack.yaml` | the organization stood up by `AccessRegistry.subjectHoldsOrganization` on use (as `/compact/archive`) | — |
| subjects | `forum`, `chat`, `subject` (existing) | `ForumsMixin`, as now | `subject` documents; the kind in the platform pack | per path, on use | existing |
| the grant | — | `Avatar.recordFirstArrival` | one row | — | — |
| the Govern screen | the sheet's commands | the rail's Govern entry (exists) | `FloorSource` | the source's row in the platform pack, opened by the client's subscribe | — |
| crawl lines | — | — | reason rows | — | — |

Silent-failure checks the drive carries: a view nothing affords (step 1 runs all three bare); a kind not declared
(step 2 files); a register whose row is missing (step 2); a setting with no value (step 4 reads every one); a claim
the title walk does not reach (step 17 writes in the room as the Speaker and is refused as the PM).

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| a member takes a bill from draft to the floor; anyone sees every house's count and the positions by name | W1, W4 |
| no count counts until certified; none is sat on past its deadlines | W5 (D11, D15) |
| two certified houses → the PM; silence enacts; a veto needs all three; no veto after a position | W5 |
| nothing passes while two houses lack a quorum | W1 (the rule), W5 |
| the Capital House has a public room under its Speaker's pen | W2, W6 |
| a vacant seat is filled by its own house …; the Clerk attests; seating never waits | W1, W6 |
| after a restart, all of it holds | W8 (step 18); D2, D11 |
| *(goals)* every discussion has a home in the one tree | W2, W3 |
| *(goals)* the Govern screen shows the floor | W7 |
| *(standing at go-live)* two faucets only; the grant | W0 |

Unmapped: none. **Not built until answered:** G4 (children's setting, closing a fork), G12 (notices), G19 (the
disclosure), G20 (the front-page row).

---

## Test & gate strategy

**Unit** (colocated `__tests__/`, importing `test-bootstrap` where they touch the runtime): the two value classes
exhaustively; `VoteLogic`'s new paths and the secrecy property test; `FloorLogic`'s stage and phase functions over
event lists; every refusal; `ConsumerLogic`'s grant; the subject catalogue, forums and chat suites rewritten; the
readers `allow` generalization; P23's tests.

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
| 3 positions; the live count by name; other houses no quorum | instant · player | `stageStanding` (capital), the bystanders | W4 |
| 4 conviction builds; the count crosses; waiting certification | staged | `config conviction.buildPeriodSeconds`, `advanceWorldClock` | W5 |
| 5 the window ends; self-certified; not passed | staged | `advanceWorldClock` | W5 |
| 6 the Consumer House reaches quorum, crosses, certifies; passed | staged | bystanders `bill support`; `advanceWorldClock` | W5 |
| 7 P's veto refused; P vetoes an untouched bill | instant · player | a second bill carried as in 3–6 | W5 |
| 8 silence enacts; the law's version in force; the crawl line | staged | `advanceWorldClock`; the streamer cast for the crawl | W5 |
| 9 the Speaker certifies early, holds, releases | instant · player | after 16–17; crossings staged as in 4 | W5, W6 |
| 10 an unseconded bill lapses | staged | `advanceWorldClock` | W5 |
| 11 `bill amend`; positions do not carry | instant · player | — | W4 |
| 12 the room is public | instant · player | — | W6 |
| 13 W and A stand; a ballot refused | instant · player | — | W6 |
| 14 the closing count carries and certifies; the vote opens; standing refused | staged | `advanceWorldClock` | W6 |
| 15 ranked ballots; one changed | instant · player | — | W6 |
| 16 the close: seated, `office`, the event, ballots published and recomputed, unattested | staged | `advanceWorldClock`; the test recomputes with `RankedCount`'s published inputs. **Twins:** a tie (equal `stageStanding`) runs off; a runoff nobody votes in reopens nominations | W6 |
| 17 K attests; W holds the pen | instant · player | — | W6 |
| 18 restart | staged | `restartWorld`; `stageStanding` again (D31); every earlier read repeated | W8 |
| C-a1 … C-a3, C-b1 … C-b6 | instant | — (`floor.census.wire.test.ts`) | W1, W2 |

**The soak drive** — `floor.soak.dirty.wire.test.ts`, the soak lane, after merge: *a week of held positions* (span;
staged twin = step 4, and the ramp's arithmetic in `HouseCount`'s unit test); *lapse times and the PM's window on the
real clock* (span; staged twins = steps 8 and 10). ⚠ *"A held position's weight decays as its holder stays away"*:
after W0 no stock at go-live decays (the grant does not; capital's beta has none), so the soak asserts the ramp and
states the decay as not exercisable — said here so the lane does not file it as a failure.

**Tools owed:** one — staged standing (S9, in W0). Nothing else: time, seats, restart and the windows are staged by
what ships.

**The walk** — `e2e/tests/floor-walk.spec.ts`, once, at code-complete: the Govern mode opens without the fallback
notice; the docket lists a bill; a bill's card shows text, diff, houses, positions; *support* sends `bill support`;
a house's page; the election page with a statement and a ballot; a law's board and the room from the rail; the phone
layout. Beside it, the existing chat and forum e2e specs.

**The suite:** `pnpm test` at code-complete and at `/finalize`, nowhere else. Between: `pnpm test:near`, the lint
family, `pnpm -C packages/wire wire floor`.

---

## Risks & opens

1. **Subjects at paths is the largest change in the build and the least specified** (G1–G4): it deletes three
   collections and re-keys forums, chat, moderation's channel nodes, party chat and the client's rail in two waves,
   with no command sheet for the verbs it changes. The census has fifteen consumers. If G3 is answered late, W2 lands
   with today's verb syntax over paths and the syntax changes in a review round.
2. **The secret ballot's weights** (G5): as specified, the published ballots can name voters in a house whose weights
   are public and distinct. The build cannot fix this by engineering.
3. **Reconcile-on-read under concurrency and restart** (D11): self-certification, seating and enactment all happen in
   `reconcile()`. A missed wake is harmless (the next read reconciles, stamped with the true time), but a reconcile
   that appends twice is a double enactment — the per-record chain and the events' idempotence (an event is appended
   only if its kind is absent for that house or phase) are the guard, and each has a unit test.
4. **`enactLaw` is a system write to law** (D8). Its gate is one module and one bill; the audit should try to reach
   it with a bill that is not enacted.
5. **The roll scans accounts** on each reconcile (D13). Fine at go-live's size; the memo is per reconcile only.
6. **build-4 edits `api/influence.ts` and `StandingController`.** This build adds two statics to the first and does
   not touch the second. Merge master before W1 and before the MR.
7. **`lint:subcommand-words`** may count the new words; no ceiling rises without the caller audit.
8. **Stop and ask, do not guess:** any gap above when its wave is reached unanswered; a name collision the greps in
   *Names* find; a consumer the census missed.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| a suit against a hold | the `held` event's `by` and `reason` | separation-of-powers-slate § 7j |
| seals' encryption | readers on the Speaker's extent | § 7q rule D |
| verifiable voting | `Ballot`'s sealed rows | voting-slate § 2 |
| the secret-ballot list for bills | `askOwned`'s `secrecy` (a bill always asks `public` today) | § 7b |
| committees, bylaws, a house's own counting method | `HouseCount`'s rule argument; an `Organization` under the Speaker's extent | § 7d, § 7l |
| typed clauses, the derived reports, watches | the `bill` document's `body` | § 7a, § 7b |
| the Labor and Consumer Speakers' namespaces | one organization row and one claim each | § 7q |
| decay and the rolls | `InfluenceApi.rollOf` | § 7q item 3 |
| each stock answering its own roll | `rollOf`'s dispatch | api-normalization-slate Part 8 |
| the producer → labor code rename | untouched here | labor-code-sweep-slate |
| a shipped document stating its own path | `PackLogic`'s subject strategy | content-packs' next installer change |

## Critical files

Read first, in this order:

1. `docs/requirements/floor-requirements.md`; this plan's gaps.
2. `packages/server/src/mud/platform/idea/api/VoteLogic.ts`, `lib/vote/Vote.ts`, `lib/vote/Ballot.ts`,
   `packages/server/src/schema/{votes,ballots}.yaml`, `docs/subsystems/votes.md`.
3. `platform/idea/api/ConvictionLogic.ts` (what is folded), `api/influence.ts`, `platform/idea/api/ConsumerLogic.ts`,
   `platform/idea/standings/{Participation,Producer}Standings.ts`.
4. `platform/idea/api/CompactLogic.ts` (`seatImpl`, `announce`, `designateCompactCharacter`), `api/compact.ts`,
   `platform/idea/registry/OfficeRegistry.ts`, `lib/governance/Citizen.ts`.
5. `platform/idea/api/DocumentLogic.ts` (the write funnel, `saveToRegister`), `lib/document/DocumentKind.ts`,
   `lib/document/Registrar.ts`, a shipped register for shape (`packages/content/trade-ranching/` `HerdRegistry`).
6. `lib/forum/*`, `platform/idea/catalogue/{Subject,Channel}Catalogue.ts`, `platform/idea/api/{Forums,Chat,Subject}
   Logic.ts`, `platform/idea/registry/ForumSubscriptionRegistry.ts`, `platform/idea/api/PackLogic.ts:2132-2392`.
7. `platform/idea/api/AccessLogic.ts` (readers), `platform/idea/registry/AccessRegistry.ts`,
   `packages/content/platform/pack.yaml`, `packages/content/platform/content/compact/archive.yaml`.
8. `platform/idea/api/CourtLogic.ts` (reconcile on read, told once), `platform/idea/api/StreamLogic.ts:800-845`.
9. `packages/client/src/layouts/{modes.ts,ModeStage.tsx}`, `components/social/SubjectRail.tsx`.
10. `packages/wire/src/harness/{session,world,scaffold}.ts`, `packages/wire/tests/court.dirty.wire.test.ts`,
    `e2e/tests/court-walk.spec.ts`, `packages/server/src/backend/TestHooks.ts`.
11. `packages/content/compact-law/content/kinds/law.yaml`, `content/law/{constitution,votes-act,standing-act,
    offices-act}.yaml`, `content/subjects/`.

## Drive record

*(appended at build time)*
