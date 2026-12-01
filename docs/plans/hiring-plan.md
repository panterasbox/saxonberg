# Hiring — implementation plan

Executes [hiring-requirements](../requirements/hiring-requirements.md) (agreed 2026-11-30). **Kind:** feature ·
**lead end:** kernel (employment is the platform's), first consumer the Moderators' Guild. Five waves, one drive
(`packages/wire/tests/hiring.dirty.wire.test.ts`, 17 steps), one walk (`e2e/tests/hiring-walk.spec.ts`).
Reuse ledger: [moderation-slate § 28](../slates/society/moderation-slate.md),
[guild-slate § *The guild as an institution*, § *Ruled 2026-11-30*](../slates/society/guild-slate.md).

## ⛔ Product gaps (P16) — for the owner, before `/build`

The plan needs each of these and the requirements' surface does not have it. None is decided here; each names the
wave it blocks and the reading the plan is *written against* so the build is executable the moment it is confirmed.

| # | gap | blocks | the plan is written against |
|---|---|---|---|
| G1 | **A row cannot name "the founder's character" as a private owner.** The five authority kinds are entity (a path nobody can author for a player), office, seat, committee, owners (`lib/employment/Authority.ts`). "Guild master = the founder as caretaker" and "a Business owned by the owner's character" have no carrier. | W4, W5 rows | `{kind: office, office: prime-minister}` — the idiom most of the 25 office-authority rows use for "the operator runs it". ⚠ A Prime Minister handover would hand over the guild and the show's company. |
| G2 | **No tag says "out of fiction".** `realm` is the press's broadcast realm (`lib/press/Publisher.ts`); it *defaults* to `ooc` on every Business, and the Office of the Prime Minister authors `realm: world`. | W1 (`job ads` from anywhere) | an **authored** `realm: ooc` on the row (what the Constabulary's own comment says it means). The Compact's press, treasury and trade rows author it too and would read from anywhere if they ever had an opening. |
| G3 | **An ad row must say who posted it** (the transcript prints *by the Moderators' Guild*; a cross-employer ad has no single employer to derive it from). The author's surface lists title, lines, questions only. | W1 | `postedBy: <organization path>` on the ad row. |
| G4 | **Absence vacates.** Shipped (economic bootstrap D16, `PlayerLogic.ts:357`): a player away `employment.absenceVacatesAfterDays` (14 real days) loses *every* seat on return — guild membership and the constable seat included. | — (shipped behavior stands) | unchanged. |
| G5 | **Every business opens on the treasury's standing advance** (`EmploymentLogic.operatingAccountOfImpl`, a 0% loan repaid from inflows). Bobalu Smallberries Productions' balance after the appropriation will not read exactly 500z (drive step 14, AC 9). | W5 step 14 | the drive checks the 500z appropriation leg landed and the balance is at least 500z less the advance's repayment share. |
| G6 | **`job withdraw <#>`** — which number, and `job application` is not said to print one. | W2 | the application's own number (the one `house application <#>` uses), printed by `job application`. |
| G7 | **Leaving the guild while holding a guild-hired seat** (quit, dismissal, G4's vacancy). | — | `requires` is asked when a job is ticked or a person appointed, never afterwards (shipped semantics of `requires`). |
| G8 | **Wording the transcript does not give:** the pointer at a *reviewed* opening; the help-wanted card's full sentence; `house appoint` refused for gigs or a band; *who reviews* for an office / committee / owners authority; the layouts of `job application`, `house applications` and `job withdraw`'s replies; the applicant's decline line; Bea's roster refusal; whether *about 1z an hour* is literal or the shipped `payPhrase()` (*… a game-hour*); *4 minutes ago* / *since today* (the plan uses the game clock — standing rule). | W2–W4 reason rows | each is a reason row or a one-line format (table in § Command layer) modeled on the nearest transcript line. |
| G9 | **`help clock`** says *you must be somewhere the house operates*; a house with no premises now clocks on anywhere (a listed default). The sentence needs a clause. | W5 | one clause added. |
| G10 | **The roster's *wants*** when a membership ad has two choose-any-of questions. | W4 | every choose-any-of answer, joined. |

Also for the owner's eye (decisions the brief delegated, not gaps): **all 39 person-run houses (58 seats) are stamped
hires-on-the-spot** (D6 — no ad exists for any of them, players cannot write ads in this build, and placeholder
venues are preserved as found); **`house appoint`'s success line changes for every house** (noun + name, per the
transcript, replacing label + path); **`job apply hand`** (bare positional) now names an *ad* — three drive lines
change to `job apply for …`.

## Grounding

Verified by opening the file, 2026-11-30, branch `build/hiring-mods` at `0b361503a`. Paths under
`packages/server/src/mud/` unless rooted.

**The seat.** `lib/employment/Position.ts` — a value object; `POSITION_REQUIREMENT_KEYS = ['gigs','discipline','band']`,
`coerceRequires` **throws** on any other key. Seat grants are data on the seat (`purchases`, `fulfills`, `moderates`,
`exOfficio`), each coerced with a throw on a malformed value. `headcount` absent = advertises nothing.
`lib/employment/Opening.ts` — `wants()` and `describe()` (*HELP WANTED — …*), the sign's and the refusal's one wording.

**The organization.** `lib/employment/Organization.ts` — `OrganizationMixin`: `considerApplicant` (already-held →
no-opening → gigs → band), sealed `apply()` (consider + hire in one act), sealed `appoint()` → `EmploymentLogic.hire`
— ⚠ **`appoint` asks no `requires` at all** today. `openingsFor` = `max(headcount, rostered) − holdersOf`.
Concrete classes: `platform/idea/Organization.ts` (`PublisherMixin(OrganizationMixin(Idea))`), `platform/idea/Business.ts`,
`platform/idea/Company.ts`.

**⚠ Holders are live bodies only.** `EmploymentLogic.holdersByPositionImpl` unions the authored roster with the
`Employment` records of *registered* actors (`employeesOfImpl` → `StuffApi.findByTemplatePath`). A signed-out
player holds nothing the organization can see (stated in the file: *"the record lives on the avatar"*). So
`holdersOf`, `openingsFor` and `house roster` cannot list an absent member. D7 answers this for the guild roster.

**Authority.** `lib/employment/Authority.ts` — five kinds; `EmploymentLogic.holdsAuthorityImpl` dispatches on the
tag; only `office` carries the founder default. `closedSignImpl` already tells a person from an NPC proprietor:
`authority.kind === 'entity'` and `PlayerApi.isAvatarIdentityPath(path)` false ⇒ NPC.

**The verbs.** `platform/idea/cmd/work/JobApplyController.ts` — reads `EmploymentApi.noticesAt(here)`, names the
house and seat, calls `house.apply()`; wording by `this.fail(string)`. View
`packages/content/platform/content/platform/cmd/work/job.yaml`: `apply` takes `position` (`for`) and `organization`
(`at`) — ⚠ a **bare positional binds to `position`** today (`job apply hand`). `banking/HouseAppointController.ts`
(target scope `~reachable`,`~contacts`; gate = field validator `lib/command/validators/mustHoldAppointingAuthority.ts`;
prints `<label> at <organizationPath>`), `HouseDismissController.ts`, `HouseRosterController.ts` — ⚠ **`house roster`
takes no `at`**: it resolves `houseKept` (a Business where you stand or keep) and prints live holders.
A named organization resolves by path (`StuffApi.singleton`) or `EmploymentApi.findOrganization` — ⚠ **live
organizations only** (`StuffApi.findByMixin`).

**`clock on`.** `EmploymentLogic.clockImpl` keeps only employments whose house operates the room
(`operatorsAtImpl`) and requires `MixinApi.isBusiness` — ⚠ a seat at a house with no `operatingLocations` is refused
`not-on-premises` everywhere. `leaveShifts` ends a shift when the body leaves the world.

**The sign.** `EmploymentLogic.noticesAt(here)` → houses attached to the place (`NavigationApi.attachedTo(path,'house')`)
→ `business.openings()`; `perception/LookController.ts:472,537` prints `A notice here: ${opening.describe()}`.

**The one reverse index.** `platform/idea/LocationGraphRegistry.ts` `ensureAttachments` reads every row once (the one
sanctioned scan in `scripts/check-template-scans.ts`) and derives `anchor → target → AttachmentKind`
(`api/navigation.ts:42`: `house · structure · craft · institution · fixture`) from authored references
(`operatingLocations`, `rosterSlots`, `parentExtent`, `seatIn`, …); marked dirty by a CMS save or pack go-live.
`attachedAt` walks a path's ancestors.

**Notices at sign-in.** `lib/character/Avatar.ts:1051` — `for (const notice of await this.owedNotices())`;
`lib/moderation/Moderated.ts:256` derives them from the account's acts in force; `ModerationLogic.noticeNow` tells
every live body at once. Entry numbers: `ModerationLogic.append` seeds a counter from the top row and claims
synchronously. Record class `lib/moderation/ModerationEvent.ts` (a `Document`), schema
`packages/server/src/schema/moderation_events.yaml`.

**Persistence.** `lib/persistence/Document.ts` offers `find`, `findById`, `save()` — ⚠ **whole-row saves only, no
partial update.** [document-store.md § When a collection should be a document](../subsystems/document-store.md):
five tests, all must hold. Kinds are declarations at `packages/content/platform/content/kinds/<kind>.yaml`.

**Prompts.** `api/prompt.ts` — `choice`, `confirm`, `text`, `mqlObject`, `mqlMany`; ⚠ **no multi-choice kind**
([prompt.md § What ships unused](../subsystems/prompt.md)). `text` takes an async `validate` that keeps the prompt
alive with a message. Wire sessions answer prompts (`packages/wire/src/harness/session.ts` `awaitPrompt`).

**Refusals.** Reason rows at `packages/content/platform/content/reasons/<code>.yaml` (`facts`, `says`, `topic`);
`CommandController.refuse(context, refusal)`; the worded five-argument form is what `lint:reason-rows` counts down.

**Money.** `banking/TreasuryAppropriateController.ts` — integer **minor units**; payee by `PlayerApi.findAvatarByName`
or `EmploymentApi.findOrganization` (live only); ⚠ `BankingLogic.appropriateImpl` throws *has no account to receive
into* when the payee has no account, and a business's account is opened only by
`EmploymentLogic.operatingAccountOfImpl` (needs `banksAt`; issues the opening advance on a history-less account).
Press: `press post <headline> --as <publisher> --body …`, gated `requiresPublisher`; the Office of the Prime
Minister is `/compact/executive` (`publishingPositions: communications-director, press-secretary`).

**Content.** `packages/content/platform/content/compact/constabulary.yaml` — `constable` has no `headcount`, no
`requires`. `packages/content/terminus/pack.yaml` declares **the realm root** (*"Terminus the realm holds every piece
of 1.0 content"*, economic bootstrap D5) and already ships commons rows (`content/stuff/idea/Business/ship-company.yaml`).
`packages/content/test-fixtures/pack.yaml` — the testbed; a session is seated on a committee with
`committees: ['<extent>']`.

**In flight.** The requirements state agent-rows moves seat `duties`/`kit` rows; not re-verified here. Both builds
edit `Position.ts` and Business rows — a merge surface, never a gate.

## ⭐⭐ New substrate

No new mixin, Api, logic singleton, Idea class, hook, registry, event, setting or boot entry.

| new | what | ledger (§ 28) | P10 | P11 | P12 | P13 |
|---|---|---|---|---|---|---|
| document kind **`ad`** + value class `lib/employment/Ad.ts` | the form: title, lines, shared questions, `postedBy` | *the ad — genuinely new* (searched: kinds dir, `Opening`, `JobBoard`, forums, press) | a document: nothing writes it, read by path | n/a — no primitive | not `release` (dated, filed, one publisher) nor a gig (`job post`: escrowed work) | `lib/employment` — the form a seat is applied for through |
| value class `lib/employment/Question.ts` | one prompt: `text · yes-no · any-of`, `optional`; parses and checks an answer | *the questions — reuse the prompt* | data inside an ad / a seat, no rows of its own | n/a | not a dialogue node (`npc-dialogue.md` — a responder's tree, an engagement) | beside `Ad` |
| collection **`job_applications`** + record `lib/employment/JobApplication.ts` | one row per **ticked job** of a filed ad | *the application — genuinely new* (searched: `contracts`, `moderation_events`, `forum_entries`, every doc in `src/schema/`) | fails the document rubric (D1) | n/a | not a `contract` (no clauses, escrow or condition) | `lib/employment`, written only by `EmploymentLogic` |
| `Position` fields `hiring`, `ads`, `questions`, `membership`; `requires.member` | how the seat is filled | *a seat says reviewed or on the spot* / *`requires` may name membership* | data on a value object | n/a | `requires.member` is not `moderates` nor a group role (D3) | `Position` — *a job's terms* |
| three `AttachmentKind`s: `employer`, `advertiser`, `hires-from` | the reverse of three authored references | generalizes the graph's `house` attachment | derived, never authored | n/a | not `house` (that stands a house up on every `look`) | ⚠ the registry's sentence is *what is attached to a place* — an ad is not a place: fault line 1 |
| `EmploymentApi` statics (below) | filing, reading, deciding | extends `EmploymentApi`/`EmploymentLogic` | — | the organization decides inside `apply`/`appoint` | none duplicates `hire`/`apply` | employment's Api; ⚠ size: fault line 2 |

## ⭐⭐⭐ The surface, by kind

**Api statics** (`api/employment.ts` → `platform/idea/api/EmploymentLogic.ts`; the actor is context-derived, the
`ContractApi` precedent — no static takes a person):

| static | does |
|---|---|
| `boardAt(here)` → `{ ads: AdListing[], openings: Opening[] }` | `noticesAt(here)` plus the `employer` attachments; deterministic order (title, then poster path) — the numbers |
| `adNamed(here, text)` → `NameAnswer<AdListing>` | a number or a title among `boardAt(here)` |
| `considerAd(adPath, ticked)` → verdict | already applied · no such job · `requires` · no opening — asked before any question |
| `fileApplication({ ad, jobs, answers, supplements })` → `n` | re-asks `considerAd`, writes the rows, tells the authorities online |
| `applicationsMine()` · `withdraw({ n?, position? })` | the applicant's side |
| `applicationsAwaiting(organizationPath?)` · `applicationFor(n)` · `decline(n, { position?, note? })` | the authority's side; every read returns only rows the caller appoints for |
| `owedHiringNotices(identityPath)` → `Mml[]` | the sign-in notices; gated to the body whose identity it is (the `ModerationApi.activeSanctions` gate's shape) |
| `rosterOf(organizationPath)` → roster view or refusal | the chart, and for a membership seat the members |

**Mixin methods** — `OrganizationMixin` (hosts: every organization): `hiringModeOf(positionKey)`,
`requirementRefusal(applicant, positionKey)` (the `requires` half of `considerApplicant`, now shared with `appoint`),
`membershipSeat()`, `reviewerWords()`. `considerApplicant`/`apply` gain verdict kinds `reviewed`, `members`,
`membership`. `appoint` returns a verdict instead of `Employment | null` (five callers: `HouseAppointController`,
`Organization.apply`, `platform/idea/Ship.ts:1385`, `content/terminus/src/market/thing/MarketStalls.ts:292`,
`content/trade-drilling/src/idea/DrillingOutfit.ts:91`). Nothing new on `EmployedMixin` (on every Character).

**Value classes** — `Ad` (`fromData` throws on a malformed row; `questionsFor(seats)`; `validate(answers)`),
`Question`, `JobApplication` (record + `stateWords()`); `Opening` gains `via` (the ad titles, or the guild's name) and
its `describe()` clause.

**Documents** — kind `ad`: `shipped: { dir: ads }`, `titled: { field: title }`, `fields:` title · lines · questions ·
postedBy. No `catalogued` trait and no catalogue: nothing caches an ad (`DocumentApi.read` at each use), and its
meaning is checked by `Ad.fromData` and, before boot, `lint:openings`. A document, not an Idea: no mutable state,
nothing acts on it, not a query-chain link.

**Fields, and who leaves them empty** (P2 — ⚠ for the owner's eye, each is optional data on a value object, the
`exOfficio`/`moderates` precedent): `hiring` — stated on 58 + 4 of ~150 seats; `ads` — 4 seats (guild, three staged);
`questions` — 1 staged seat; `membership` — 1 seat; `requires.member` — 2 seats.

**Retired** — nothing. `Organization.apply()` stays the instant hire (C2).

**The command layer** (sheet → code; controllers bind, call one static, `refuse`):

| sheet row | view | controller |
|---|---|---|
| `job ads` | `job.yaml` subcommand `ads` | new `work/JobAdsController` |
| `job ad <#\|title>` | subcommand `ad`, arg `ad` (string, greedy) | new `work/JobAdController` |
| `job apply <#\|title> [--for]…` · legacy forms | `apply`: new first arg `ad` (string, greedy, optional — ends at `for`/`at`, the `job post` `condition` precedent); option `for` (`multiple: true`) | `work/JobApplyController` — asks the questions (`PromptApi.text`/`confirm`; any-of is a text prompt whose `validate` is `Question.accept`) |
| `job application` | subcommand `application` | new `work/JobApplicationController` |
| `job withdraw …` | subcommand `withdraw`, arg `application`, option `for` | new `work/JobWithdrawController` |
| `house applications [at]` · `house application <#>` · `house decline <#> [--for] [--note]` | `house.yaml` subcommands | new `banking/HouseApplicationsController`, `HouseApplicationController`, `HouseDeclineController` |
| `house appoint …` | unchanged view | `HouseAppointController` — words the verdict, prints noun + name |
| `house roster at <organization>` | `roster` gains arg `organization` (`at`) | `HouseRosterController` |

Reason rows (platform `content/reasons/`): `hiring-already-applied`, `hiring-through-ad`, `hiring-through-guild`,
`hiring-not-member`, `hiring-no-such-ad`, `hiring-ad-ambiguous`, `hiring-no-jobs-ticked`, `hiring-not-yours`,
`hiring-none-waiting`, `hiring-roster-closed`, `hiring-requires` — the transcript's words where it gives them (G8).

**Names** — `ad` vs `release`, `job post` (a gig), `Opening`: distinct. `application` collides with nothing in
`docs/subsystems/`. `member` is a seat key on one row, never an engine word (the engine's word is the field
`membership`). `lint:subcommand-words` must hold at its ceiling (the requirements assert no new pair).

## ⭐⭐ A shared mechanism changed — the census

Three shared mechanisms change: **`job apply`** (a person-run seat no longer hires on the spot), **`house appoint`**
(asks `requires`; new success line), **`job apply <positional>`** (now an ad).

**Every organization row with a seat that can open** (98 rows with `positions:`; a script over
`packages/content/*/content`): authority `entity` 42 — none can be a player (a row cannot author an avatar identity), **unchanged**; `office` 25,
`committee` 24, `owners` 5 — of these, **39 rows / 58 seats** can open (a `headcount`, or a rostered seat a hand can
walk off). Each of the 58 is stamped `hiring: on-the-spot` in W1 (D6), so no house and no drive changes behavior.
`lint:openings` then holds it: a person-run seat that can open states `hiring` or names an ad.

| drive | line | house (authority) | answer | touched by |
|---|---|---|---|---|
| agent-coordination | `job apply for bartender` | Dave's Bar (NPC) | unchanged | hiring step 13 (the bar) |
| cover, cover.soak, farmstead, field-population (+ soak), scan-sweep | `job apply for labourer` / bare | campus farm unit (office) | row stamped | W2 runs farmstead + scan-sweep |
| scan-sweep | `job apply for lookout` | the Hesper (owners) | row stamped | W2 runs scan-sweep |
| repair | `job apply for cobbler` | Mayfield cobbler (office) | row stamped | W2 runs repair's step |
| trades-and-labor, scaffold | `for hand` / `host` / `attendant`, bare | general store (NPC); testbed venue (committee) | venue stamped | W2 runs both |
| controller-liquidity | `job apply hand` | general store (NPC) | **line → `job apply for hand`** | W2 |
| carcass-chain | `job apply chandler`, `job apply tanner` | chandlery, tannery (NPC) | **lines → `job apply for …`** | W2 |

`house appoint` asking `requires`: seats with `requires` are the hearthworks kitchen-hand, the general store's hand,
the laundress, cobbler, tailor and the testbed's hand/attendant. W3 greps every `house appoint` in `packages/wire`
and the 13 test files that call `.appoint(` and runs each; `Ship.ts`, `MarketStalls.ts` and `DrillingOutfit.ts`
appoint to seats with no `requires` (verify at W3).

## ⭐⭐⭐ Convergence and divergence

- **C1** — beside: `Opening` (the derived vacancy — an ad *names* seats, an opening *counts* one), `considerApplicant`
  (reused as the gate at tick and at appoint), moderation's `owedNotices` (the shape, D5), `ModerationEvent` numbering
  (copied), the graph's attachments (extended), `Company`'s filed cap table (the precedent D7 declines).
- **C2** — *reviewed hiring replaces instant hire* is **not** a replacement: `apply()` stays, chosen per seat. One
  door per mode; the mode is the model's (`hiringModeOf`), so no caller picks. No survivor to retire.
- **C3** — `JobApplication` is specific. `Question` is generic on its face: dialogue nodes and `PromptApi` kinds
  carry prompt shapes; kept because it is *authored row data with answer checking*, which neither is.
- **C4** — look-alikes after this build: `job_applications` and `contracts` (both "someone asked to do work");
  `ad` and `release`; hiring's sign-in notice and moderation's. Intended — fault line 3 for the notices.
- **C5** — deliberate: no `Guild` class (guild-slate's `Guild` Idea waits for grants; this build's guild is an
  organization whose seat says `membership`); no group for membership (D3); no document for the application (D1).
- **C6** — logged in [api-normalization-slate § 8.6](../slates/tech-debt/api-normalization-slate.md).

## Plan-level decisions

**D1 — an application is a collection, one row per ticked job.** The rubric fails three ways: read by *who appoints*
and *who applied* (1), grows with acts and each job is decided separately (2), no titled owner — it is private to two
parties (5). `job_applications`: `n` (shared by one filing's rows), `ad`, `adTitle`, `applicant`, `applicantName`,
`organization`, `position`, `authority` (the `PrincipalRef` at filing) + `authorityKey` (its string), `state`
(`waiting · appointed · declined · withdrawn`), `filedAt`, `decidedAt`, `decidedBy`, `note`, `endedAt`, `answers`
(shared, copied onto each row, frozen with the question text), `supplement`, `toldApplicant`, `toldAuthority[]`.
**Why a row per job:** the row is exactly what one employer may read (never another's job — structural, not a
filter), and `Document.save()` is whole-row, so two employers deciding one filing never write the same row.
Schema doc `packages/server/src/schema/job_applications.yaml` (`sandbox: refuse`, `reset: keep`; indexes
`{n, organization, position}` unique · `{applicant, state}` · `{authorityKey, state}` · `{organization, position,
state}`), then `pnpm gen:schema`. Times are game seconds.

**D2 — an ad is a document kind**, read by path (P10). Paths: `<pack root>/ads/<leaf>`.

**D3 — the seat says how it is filled.** `hiring: reviewed | on-the-spot | members` (absent ⇒ D6's default);
`ads: [path]`; `questions: [Question]`; `requires.member: <organization path>` — passes when the person holds a
non-exited seat marked `membership: true` there (read off the person's own record; the person is live whenever it is
asked). `hiring: members` without `requires.member`, or `requires.member` naming an organization with no membership
seat, throws in `fromData`/fails `lint:openings`. `POSITION_REQUIREMENT_KEYS` gains `member`. **Not a group:** § 25c's
*the badge is a group* was superseded by § 25h/§ 28 (a seat, a roster, an appointing authority — the Office substrate
guild-slate asks for), and a group has no appointing authority, no application and no roster verb.
**"A guild" in the engine is an organization with a membership seat** — nothing names one.

**D4 — who decides, and how the list finds it.** The gate is always live: `holdsAuthority(caller,
organization.getAppointingAuthority())` on the loaded organization, at every read and decision. `authorityKey` is
only how the bare list finds candidates: `EmploymentLogic` keeps a memo of the distinct waiting keys (filled by one
query on first use, maintained by its own writes — the `employeeRosters` shape: *a memo, never a warm*), asks
`holdsAuthority` once per distinct key, then reads `{authorityKey ∈ mine, state: waiting}`. `at <organization>` reads
by organization instead, so a row whose authority was re-authored is still reachable. No boot entry, no scan.

**D5 — the notices.** Live: at filing, each ticked job's authority holders among `PlayerApi.connectedAvatars()` are
told (`MessageApi.scene(body).toSelf`) and recorded in `toldAuthority`; at a decision the applicant's live body is
told and `toldApplicant` set. Sign-in: `Avatar.enter` prints `EmploymentApi.owedHiringNotices(identity)` beside the
moderation loop — decided rows not yet told (each printed, then marked), and one count line for waiting rows the
person appoints for and has not been told of (then marked). Once each, persisted on the row. P17: no event, no
broadcast — every line is addressed to a holder. `hireImpl` also tells an appointee appointed by someone else
(*You've been appointed …* / *admitted to …*) — the transcript's constable line has no application behind it.

**D6 — reviewed by default.** `hiringModeOf`: the seat's `hiring` if stated; else `on-the-spot` when the authority is
unauthored or an `entity` that is not an avatar identity (the test `closedSignImpl` already uses); else `reviewed`.
Census answer: stamp the 58 seats (above).

**D7 — the roster.** `house roster at <organization>`: for a membership seat, the rows `{organization, position,
state: appointed, endedAt: null}` (name, `decidedAt`, the any-of answers) unioned with live holders who never
applied (no *wants*). `endEmploymentImpl` — the one exit funnel (quit, fired, vacated) — stamps `endedAt` on that
person's appointed rows at that organization. Who may read: the organization's authority, a holder of the
membership seat, or the authority of any organization attached `hires-from` it (loaded on use). ⚠ A member appointed
with no application is listed only while signed in — the shipped limit above, not widened here (fault line 4).
Declined: a filed roll document (`Company`'s cap-table shape) — one row with concurrent appends, rubric test 2.

**D8 — finding things without a search** (P7). Three `AttachmentKind`s derived in the graph's existing pass from raw
row data: `employer` at a world anchor for a row that authors `realm: ooc` and `positions` (G2); `advertiser` at an
ad's path for each row whose seat names it; `hires-from` at a guild's path for each row whose seat requires it.
⚠ Raw rows: a seat inherited through `extends:` is not seen (the shipped limit for `operatingLocations`) —
`lint:openings` requires `ads`/`requires.member` on the row itself.

**D9 — numbers are positions in a listing computed at the act**, never remembered (no hidden per-player state):
`job apply 1` recomputes `boardAt(here)`. Application numbers are the record's `n`.

**D10 — the realm's rows** ship in the **`terminus` pack** (it declares the realm root and already ships commons
rows), at commons paths: `/stuff/idea/Organization/the-moderators-guild`,
`/stuff/idea/Business/bobalu-smallberries-productions`, ad `/world/terminus/ads/moderators-guild` (the pack-root rule the platform's `reasons/` and `kinds/` follow —
confirm at W1). Commons, not
`/world/<place>`: neither is anywhere; and the platform's Constabulary row then cites a commons path, the normal
direction, rather than reaching into a locality. ⚠ These paths key employment records and a bank account — moving
them later is a data migration.

**D11 — a house with no premises clocks on anywhere.** `clockImpl` adds, to the houses operating the room, the
actor's employers that are Businesses with empty `operatingLocations` (loaded by the actor's own record). Two
candidates still refuse `ambiguous-house` and `clock on at <house>` answers.

**D12 — `treasury appropriate` to a business opens its account by the shipped door** (`operatingAccountOf`) before
the leg, instead of failing *no account* (G5 is the visible consequence).

## ⭐⭐ Host placement

| thing | host | what it claims about the rest |
|---|---|---|
| `hiring`, `ads`, `questions`, `membership`, `requires.member` | `Position` (value object) | every seat is filled *somehow*, so `hiring` is meant everywhere; the other four are the exception-as-data (shares above) |
| `hiringModeOf`, `requirementRefusal`, `membershipSeat`, `reviewerWords` | `OrganizationMixin` | every organization fills seats and has a reviewer; `membershipSeat` answers "none" on all but one row — it is a read over the seats, no field |
| filing, deciding, the memo, the counter | `EmploymentLogic` | the labor pipeline's singleton; no state on any body |
| the sign-in loop | `Avatar.enter` | only an Avatar signs in |
| nothing | `EmployedMixin` | on every Character — NPCs neither apply nor review |

No guard re-narrows a host. The quiet-no shares are listed for the owner, not accepted here.

## Convention conformance

American English. Rows under `<root>/<branch>/` (`/stuff/idea/<Class>/<key>`). No module-scope statements; no new
module category; value classes in `lib/employment/`; controllers under `platform/idea/cmd/{work,banking}/`.
**P3** — every failure is a reason-row refusal, an empty list line, or a `fromData` throw; a prompt cancelled
mid-application files nothing and says so. **P4** — the terminus and test-fixtures packs ship rows only. **P5** —
the mode, the gate and the verdict are `OrganizationMixin`/`EmploymentLogic`'s; controllers ask questions and print.
**P6** — applications are a collection, kept; rows are content; nothing new persists on a class. **P7** — D4, D8;
organizations load by `StuffApi.singleton` at the act. Gates: `lint:family` whole; watch `lint:openings` (extended),
`lint:schema`, `lint:document-kinds`, `lint:view-keys`, `lint:command-views`, `lint:subcommand-words`,
`lint:reason-rows`, `lint:object-verbs`, `lint:template-scans` (no rise), `lint:data-ideas`, `lint:lib-statics`.

## Waves

**W1 — the seat and the ad** (D2, D3, D6, D8; inert). `Position.ts` fields and coercions; `Ad.ts`, `Question.ts`;
kind `ad`; the three attachments (`LocationGraphRegistry.ts`, `api/navigation.ts`); `hiringModeOf`,
`requirementRefusal`, `membershipSeat`; `scripts/check-openings.ts` rules; stamp the 58 seats. Acceptance: unit
tests for each coercion, mode and attachment; `lint:openings` green and red on a fixture; nothing reachable changed.
Commit `feat(hiring): W1 — the seat says how it is filled`.

**W2 — applying** (D1, D9). Schema doc + `gen:schema`; `JobApplication.ts`; `boardAt`, `adNamed`, `considerAd`,
`fileApplication`, `applicationsMine`, `withdraw`; `job ads|ad|apply|application|withdraw`; `apply()`'s new verdicts;
`Opening.via` and the card; `job.yaml` help; test-fixtures: two staged shops, *Shop hands*, *Market Street hands*,
a second *Moderators' Guild* ad; the three drive lines. Drive steps 10, 13, 16 and the withdraw half of 9 (staged
shop). Runs: farmstead, scan-sweep, repair, trades-and-labor, scaffold, controller-liquidity, carcass-chain.
Commit `feat(hiring): W2 — an ad, an application`.

**W3 — deciding, and being told** (D4, D5). `applicationsAwaiting`, `applicationFor`, `decline`; `house
applications|application|decline`; `appoint` asks `requires`, closes the waiting row, tells the appointee, new
line; `owedHiringNotices` and the `Avatar.enter` loop; `endedAt` in `endEmploymentImpl`. Drive steps 11, 12.
Commit `feat(hiring): W3 — the employer decides`.

**W4 — the guild** (D7, D10). `rosterOf`, `house roster at`; terminus pack: the guild row, its ad (§ 25c's seven
questions); platform pack: the constable seat (`headcount: 5`, `hiring: members`, `requires.member`). Drive steps
1–9. Commit `feat(hiring): W4 — the Moderators' Guild`.

**W5 — the show's company** (D11, D12). The Business row (`show-moderator`: `headcount: 3`, `hiring: members`,
1z a game-hour in minor units — confirm against `Money.render`; `banksAt` as `/world/terminus/budget` authors it;
`realm: ooc`); `clockImpl`; the appropriation's account; steps 14, 15, 17; the walk; `employment.md`,
`moderation.md`, `document-store.md` (the kind), the collection's help topic. Commit `feat(hiring): W5 — Bobalu
Smallberries Productions`. Then the full drive, the walk, `pnpm test` once, the MR.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| read / apply through an ad | `job ads·ad·apply` | `Persona` already affords `job` | ad document; seat `ads` | `boardAt`: `noticesAt` + `employer` attachments → `StuffApi.singleton`; `advertiser` → each job's organization | `ad` optional, greedy; a number or title that names nothing refuses `hiring-no-such-ad` (never silent) |
| decide | `house applications·application·decline·appoint` | `Persona` affords `house` | `job_applications` | D4's memo; the organization loaded from the row | `organization` keeps `mustHoldAppointingAuthority`; `<#>` required |
| told | — | — | `toldApplicant`, `toldAuthority` | `Avatar.enter` | — |
| the roster | `house roster at` | as above | appointed rows; `hires-from` | the named organization by path, or by name among live ones | ⚠ a name resolves only a live organization — `job ads` stands the out-of-fiction ones up; the path always works |
| the show's wage | `clock on·off` | shipped | the Business row, `banksAt` | the actor's own employment | `at` optional |

## Acceptance-criteria coverage

AC 1–3 → W2 (steps 1, 2, 10, 11) · AC 4 → W3 (5, 8, 9, 12) · AC 5 → W3 (3) · AC 6 → W4 (5, 6) · AC 7 → W4 (6, 7, 8) ·
AC 8 → W2 (13) · AC 9 → W5 (14, 15; G5) · AC 10 → W5 (17). Nothing unmapped.

## Test & gate strategy

Unit: `Position` coercions and throws; `Ad`/`Question` parsing and answer checks; `hiringModeOf` over the five
authority kinds; the verdicts; the one-application-per-ad rule; that a reader gets only its own rows (two employers,
one filing); the told-once marks; the attachments. Wire: the drive, every step *instant* except 15 (*short* —
`advanceWorldClock('2 hours')`, Iffy connected throughout or `leaveShifts` ends the shift) and 17 (*staged* —
`restartWorld`). No span step, no soak drive. **B2:** each checkpoint is made to fail once — in particular the
prompt answers (assert the stored answer text, not that a prompt arrived) and the privacy steps (assert the other
employer's job is *absent*, not merely unlisted). Walk: `job ads` → apply → the founder's list → appoint → roster,
in the browser, prompts answered in the prompt strip.

## Risks & opens

- **Prompts in sequence.** A command sent while a prompt is open gets no response ([prompt.md](../subsystems/prompt.md));
  seven prompts in a row is the longest chain shipped. Cancel must file nothing.
- **The greedy `ad` arg** beside `for`/`at`, and an apostrophe in a title (`job apply moderators' guild`) — prove
  both in a view test first; if the binder cannot, stop and say so (it is the sheet's syntax, not the plan's).
- **`appoint`'s return type** changes under five callers.
- **A closed house.** `closedSignImpl` closes a house whose every person is 30 days away; the show's company has
  no NPC. Untouched here.
- **`PromptApi.text` and an empty answer** (the optional question's *press enter to skip*) — verify.
- G1–G10.

## Deferred seams

The client's web form reads `boardAt` and files through `fileApplication` (front-page-slate § 6). NPC employers
reviewing → moderation-slate § 28's gap line: `hiringModeOf` is the one place the default lives. Players writing
ads → an `ad` is already a document under a titled path. A durable holder index for every organization → fault
line 4. The rest of the guild → guild-slate.

## Critical files

`lib/employment/{Position,Organization,Opening,Authority}.ts` · `platform/idea/api/EmploymentLogic.ts` (holders
237–275, hire 501, clock 2058, notices 2221) · `api/employment.ts` · `platform/idea/cmd/work/JobApplyController.ts` ·
`platform/idea/cmd/banking/House{Appoint,Roster,ControllerBase}.ts` · `platform/idea/LocationGraphRegistry.ts`
(530–610) · `lib/character/Avatar.ts` (enter, 1000–1055) · `lib/moderation/{Moderated,ModerationEvent}.ts` ·
`packages/server/scripts/check-openings.ts` · `packages/content/platform/content/platform/cmd/{work/job,banking/house}.yaml` ·
`packages/content/platform/content/compact/constabulary.yaml` · `packages/wire/tests/moderation-go-live.dirty.wire.test.ts`
(the founder, Iffy, Bea, the restart).

## Drive record

*(appended at build time)*
