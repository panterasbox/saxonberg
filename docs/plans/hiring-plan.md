# Hiring — implementation plan

Executes [hiring-requirements](../requirements/hiring-requirements.md) (agreed 2026-11-30). **Kind:** feature ·
**lead end:** kernel (employment is the platform's), first consumer the Moderators' Guild. Six waves, one drive
(`packages/wire/tests/hiring.dirty.wire.test.ts`, 19 steps), one walk (`e2e/tests/hiring-walk.spec.ts`).
**Revised 2026-12-01** against requirements `818ae1a9f`: the owner answered G1–G10; the three location-graph
attachment kinds are gone, replaced by authored two-way references followed on use (D8); W6 is the front page's
hiring block. The revision opened G11–G17.
Reuse ledger: [moderation-slate § 28](../slates/society/moderation-slate.md),
[guild-slate § *The guild as an institution*, § *Ruled 2026-11-30*](../slates/society/guild-slate.md).

## Product gaps (P16) — all answered

### G11–G17 — answered by the owner, 2026-12-01 (the plan once-over; the owner ran `/build` on these readings)

| # | gap | ruling |
|---|---|---|
| G11 | an ad row lists its jobs | **accepted** — `jobs: [{organization, position}]`, counted only when the seat names the ad back |
| G12 | a guild names the employers that hire from it | **accepted** — `hiredBy` on the membership seat, counted only when that seat's `requires.member` names the guild back |
| G13 | an ad says it is read from anywhere | **accepted** — `realm: ooc` on the ad, honored only when `postedBy`'s row says the same |
| G14 | when an ad is open | **open while at least one of its agreed jobs has an opening** (a membership seat with no headcount always does) |
| G15 | the front page's link | **`job ad` also takes the ad's document path**; the link uses it |
| G16 | the screen's words | *a private guild* is **the guild row's own one-line `description`** (new optional authored field on an organization row — build decision B-D1); the seat's line is its **`label`**; *where* is the poster's name or *out of the fiction*; ALSO HIRING shows **three** — ⚠ the owner read *the newest*, but an ad carries no date and nothing stamps one, so the build lists **the first three by title** (B-D2); counts include people signed out |
| G17 | who reviews, for `founder` | the seat's own reviewer words: *the guild master* where the organization has a membership seat, else *the owner* — never *the founder* |

**Also accepted at the once-over:** the collection is named **`hires`** (record class `Hire`), not `job_applications`,
because a direct appointment writes a row too (D1) and an *application* would then name a row with no application
behind it. ⚠ *hire* also names rental in harbor's hire book (`HireBook`, `rent`'s *the hire*); kept, because
employment's player-facing words already own it (*hired by*, *hires members of*, `hireImpl`) — C4 look-alike, noted.
The player-facing word stays **application** (`job application`, `house applications`): a row with an `ad` is one.

### Answered by the owner, 2026-12-01 — closed

| # | gap | ruling | where |
|---|---|---|---|
| G1 | a row cannot name the founder's character as a private owner | **a new authority kind, `founder`** — the founder credential the moderation judge uses (`CompactApi.isFounder`). The guild's appointing authority and the company's owner use it — ⛔ replaced at review by the caretaker offices `guild-master` / `show-owner` | D13 |
| G2 | no tag says *out of the fiction* | **accepted** — an authored `realm: ooc` | D8 |
| G3 | an ad must say who posted it | **accepted** — `postedBy` on the ad row | D2 |
| G4 | absence vacates every seat | **membership seats do not vacate on absence** (they are not shifts); staff seats keep the 14-day rule | D14 |
| G5 | the opening advance moves the 500z balance | accepted as read — the drive checks the appropriation leg and a floor | W5 |
| G6 | `job withdraw <#>` | accepted — the application's own number, printed by `job application` | W2 |
| G7 | leaving the guild while holding a guild-hired seat | accepted — `requires` is asked at tick and at appointment, never afterwards | D3 |
| G8 | wording the transcript does not give | accepted — reason rows and one-line formats modeled on the nearest transcript line; pay reads *1z a game-hour* (the shipped `payPhrase()`); times are the game clock | W2–W4 |
| G9 | `help clock` | accepted — one clause added | W5 |
| G10 | the roster's *wants* with two choose-any-of questions | accepted — every answer, joined | W4 |

Also for the owner's eye (decisions the brief delegated, not gaps): **all 39 person-run houses (58 seats) are stamped
hires-on-the-spot** (D6 — no ad exists for any of them, players cannot write ads in this build, and placeholder
venues are preserved as found); **`house appoint`'s success line changes for every house** (noun + name, per the
transcript, replacing label + path); **`job apply hand`** (bare positional) now names an *ad* — three drive lines
change to `job apply for …`.

## Grounding

Verified by opening the file, 2026-11-30 (`0b361503a`) and 2026-12-01 (`818ae1a9f`), branch `build/hiring-mods`.
Paths under `packages/server/src/mud/` unless rooted.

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
`authority.kind === 'entity'` and `PlayerApi.isAvatarIdentityPath(path)` false ⇒ NPC. ⚠ The file's header says
*"there is deliberately no `author` kind … Five kinds, each with a consumer"* — D13 rewrites that paragraph.
**The founder credential:** `api/compact.ts:217` `CompactApi.isFounder(subject)` → `CompactLogic.isFounderImpl`,
which asks the office registry about the subject's **player id** — so every body of the founder's account passes;
the judge's use is `ModerationLogic.ts:403`.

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

**The location graph — not touched.** `platform/idea/LocationGraphRegistry.ts` derives `anchor → target →
AttachmentKind` (`house · structure · craft · institution · fixture`) from authored references; `noticesAt` reads
its shipped `house` kind and that is the whole of hiring's contact with it. The first cut of this plan added three
kinds there; an ad is not a place, and they are gone (D8).

**Finding a document.** `api/document.ts`: `read(path)`; `list(prefix)` — *a range over the unique path index*;
`listOfKind(kind)` — every document of a kind (the `{kind: 1}` index); `findByKey(kind, key, q)` — by one key of the
document's **catalogue card**, which the kind derives from the document's own `data` on every write and one
wildcard index serves ([document-store.md § The catalogue card](../subsystems/document-store.md)). A kind declares
a card key on a field (`fields: pinned: { type: boolean, index: pinned }` — `kinds/release.yaml`). The press's
newest-first read is `findByKey('release', 'date', …)`.

**Absence.** `platform/idea/api/PlayerLogic.ts:357` → `EmploymentApi.vacate(avatar)` →
`EmploymentLogic.vacateImpl` (`:766`), which ends **every** non-terminal employment through `endEmploymentImpl`.

**The front door.** `backend/FrontRoutes.ts` — `GET /api/front`, anonymous by construction (no session, no cookie);
`answer()` fans out to slices, each under `SLICE_BUDGET_MS` (4000) and absent alone, the non-show ones memoized
15 s (`memoSlice`, keyed by `MemoSlices`); every row is **projected onto a frozen wire type** by a `*Row` function
so a field an Api adds later cannot reach the open internet; any unknown query key is a 400. The staged twin is
`GET /auth/test-front?now=` (`TestAuthRoutes`, no memo). Wire types: `packages/types/src/index.ts:3532`
`FrontResponse { masthead?, show?, events?, links? }`. Client: `packages/client/src/components/StartScreen.tsx:473–490`
maps `FRONT_CHAMBERS` (`front/Bands.tsx:583`) into `ChamberRow`s whose `ChamberBody` holds a comment where the
blocks will go — *"no source yet … real or absent"*; sibling blocks `front/ShowTile.tsx`, `front/ComingUp.tsx`.
`services/arrival.ts` keeps the came-from fact in `sessionStorage` *so it survives the provider's round trip*.
Commands leave the client by `websocketClient.sendCommand(text)`. Tests: `backend/__tests__/FrontRoutes.test.ts`;
`backend/__tests__/ModerationRoutes.test.ts:68` (*"each row on its frozen keys — never the person"* — the property
test's shape); `front/__tests__/FrontBlocks.test.tsx`; `e2e/tests/front-page-sources-walk.spec.ts`;
`packages/wire/tests/front-page-sources.dirty.wire.test.ts` reads the route from a drive.
[client-shell.md § The front door](../subsystems/client-shell.md) lists Make's hiring block as *still absent*.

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

No new mixin, Api, logic singleton, Idea class, hook, registry, attachment kind, event, setting or boot entry.

| new | what | ledger (§ 28) | P10 | P11 | P12 | P13 |
|---|---|---|---|---|---|---|
| document kind **`ad`** + value class `lib/employment/Ad.ts` | the form: title, lines, shared questions, `postedBy`, `jobs` (G11), `realm` (G13) | *the ad — genuinely new* (searched: kinds dir, `Opening`, `JobBoard`, forums, press) | a document: nothing writes it, read by path | n/a — no primitive | not `release` (dated, filed, one publisher) nor a gig (`job post`: escrowed work) | `lib/employment` — the form a seat is applied for through |
| value class `lib/employment/Question.ts` | one prompt: `text · yes-no · any-of`, `optional`; parses and checks an answer | *the questions — reuse the prompt* | data inside an ad / a seat, no rows of its own | n/a | not a dialogue node (`npc-dialogue.md` — a responder's tree, an engagement) | beside `Ad` |
| collection **`hires`** + record `lib/employment/Hire.ts` | one row per **ticked job** of a filed ad | *the application — genuinely new* (searched: `contracts`, `moderation_events`, `forum_entries`, every doc in `src/schema/`) | fails the document rubric (D1) | n/a | not a `contract` (no clauses, escrow or condition) | `lib/employment`, written only by `EmploymentLogic` |
| `Position` fields `hiring`, `ads`, `questions`, `membership`, `hiredBy` (G12); `requires.member` | how the seat is filled | *a seat says reviewed or on the spot* / *`requires` may name membership* | data on a value object | n/a | `requires.member` is not `moderates` nor a group role (D3) | `Position` — *a job's terms* |
| ⛔ ~~**`PrincipalRef` kind `founder`**~~ (deleted at review, 2026-12-02 — three offices instead; *Owner rulings at review*) (`lib/employment/Authority.ts`) | *the founder appoints* — `{kind: founder}`, no other field | genuinely new (searched: the five kinds; `isProprietorOf`'s office arm; guild-slate) — G1, the owner | data on a row | the resolver's one `switch` in `holdsAuthorityImpl`; no caller asks the kind | not `office: prime-minister` (that moves with the seat; the credential does not) nor `entity` (a path no row can author for a player) | `Authority.ts` — *who may fill this position, as data*; its *no `author` kind* paragraph is rewritten: this names a private owner, it is not an operator override |
| wire types **`FrontHiring`**, `FrontGuild`, `FrontEmployer`, `FrontAd` (`packages/types/src/index.ts`) + `FrontResponse.hiring?` | the front page's hiring block, frozen | extends `FrontResponse` (front-page-sources D28) | a projection, stored nowhere | n/a | not `AdListing` (a reader's board, numbered where they stand) | beside `FrontShow`/`FrontEvent` |
| client `front/Hiring.tsx`; an ad intent in `services/arrival.ts` | the block; the link kept across sign-in | `front/ShowTile.tsx`, `front/ComingUp.tsx`; arrival's `sessionStorage` fact | — | — | not a second storage service — arrival already keeps what a visitor came for | `arrival.ts` — *what survives the provider's round trip* |
| `EmploymentApi` statics (below) | filing, reading, deciding | extends `EmploymentApi`/`EmploymentLogic` | — | the organization decides inside `apply`/`appoint` | none duplicates `hire`/`apply` | employment's Api; ⚠ size: fault line 2 |

## ⭐⭐⭐ The surface, by kind

**Api statics** (`api/employment.ts` → `platform/idea/api/EmploymentLogic.ts`; the actor is context-derived, the
`ContractApi` precedent — no static takes a person):

| static | does |
|---|---|
| `boardAt(here)` → `{ ads: AdListing[], openings: Opening[] }` | the ads named by the seats of `noticesAt(here)`'s houses, plus the read-from-anywhere ads (D8); deterministic order (title, then poster path) — the numbers |
| `jobsOf(adPath)` → the ad's agreed jobs | follows the ad's `jobs`, loads each organization, keeps a job whose seat names the ad back (D8) |
| `frontHiring()` → `FrontHiring \| null` | W6's public read (D15): takes no actor, returns counts and authored words only |
| `adNamed(here, text)` → `NameAnswer<AdListing>` | a number or a title among `boardAt(here)` |
| `considerAd(adPath, ticked)` → verdict | already applied · no such job · `requires` · no opening — asked before any question |
| `fileApplication({ ad, jobs, answers, supplements })` → `n` | re-asks `considerAd`, writes the rows, tells the authorities online |
| `applicationsMine()` · `withdraw({ n?, position? })` | the applicant's side |
| `applicationsAwaiting(organizationPath?)` · `applicationFor(n)` · `decline(n, { position?, note? })` | the authority's side; every read returns only rows the caller appoints for |
| `owedHiringNotices(identityPath)` → `Mml[]` | the sign-in notices; gated to the body whose identity it is (the `ModerationApi.activeSanctions` gate's shape) |
| `rosterOf(organizationPath)` → roster view or refusal | the chart, and for a membership seat the members (D7's durable read, which `frontHiring` counts with) |

**Mixin methods** — `OrganizationMixin` (hosts: every organization): `hiringModeOf(positionKey)`,
`requirementRefusal(applicant, positionKey)` (the `requires` half of `considerApplicant`, now shared with `appoint`),
`membershipSeat()`, `reviewerWords()`, `hiringEmployers()` (the membership seat's `hiredBy`, as authored — the
agreement check is `EmploymentLogic`'s, which can load the other row). `considerApplicant`/`apply` gain verdict kinds `reviewed`, `members`,
`membership`. `appoint` returns a verdict instead of `Employment | null` (five callers: `HouseAppointController`,
`Organization.apply`, `platform/idea/Ship.ts:1385`, `content/terminus/src/market/thing/MarketStalls.ts:292`,
`content/trade-drilling/src/idea/DrillingOutfit.ts:91`). Nothing new on `EmployedMixin` (on every Character).

**Value classes** — `Ad` (`fromData` throws on a malformed row; `jobs()`, `readFromAnywhere()`;
`questionsFor(seats)`; `validate(answers)`),
`Question`, `Hire` (record + `stateWords()`); `Opening` gains `via` (the ad titles, or the guild's name) and
its `describe()` clause.

**Documents** — kind `ad`: `shipped: { dir: ads }`, `titled: { field: title }`, `fields:` title · lines · questions ·
postedBy · jobs · realm (`index: realm` — the kind's one card key, D8). No `catalogued` trait and no catalogue: nothing caches an ad (`DocumentApi.read` at each use), and its
meaning is checked by `Ad.fromData` and, before boot, `lint:openings`. A document, not an Idea: no mutable state,
nothing acts on it, not a query-chain link.

**Fields, and who leaves them empty** (P2 — ⚠ for the owner's eye, each is optional data on a value object, the
`exOfficio`/`moderates` precedent): `hiring` — stated on 58 + 4 of ~150 seats; `ads` — 4 seats (guild, three staged);
`questions` — 1 staged seat; `membership` — 1 seat (+1 staged); `hiredBy` — the same seats, and it throws without
`membership`; `requires.member` — 2 seats. The `founder` authority — 2 rows of 100.

**Retired** — nothing. `Organization.apply()` stays the instant hire (C2).

**The command layer** (sheet → code; controllers bind, call one static, `refuse`):

| sheet row | view | controller |
|---|---|---|
| `job ads` | `job.yaml` subcommand `ads` | new `work/JobAdsController` |
| `job ad <#\|title>` | subcommand `ad`, arg `ad` (string, greedy; a `/`-leading value is a document path — G15) | new `work/JobAdController` |
| `job apply <#\|title> [--for]…` · legacy forms | `apply`: new first arg `ad` (string, greedy, optional — ends at `for`/`at`, the `job post` `condition` precedent); option `for` (`multiple: true`) | `work/JobApplyController` — asks the questions (`PromptApi.text`/`confirm`; any-of is a text prompt whose `validate` is `Question.accept`) |
| `job application` | subcommand `application` | new `work/JobApplicationController` |
| `job withdraw …` | subcommand `withdraw`, arg `application`, option `for` | new `work/JobWithdrawController` |
| `house applications [at]` · `house application <#>` · `house decline <#> [--for] [--note]` | `house.yaml` subcommands | new `banking/HouseApplicationsController`, `HouseApplicationController`, `HouseDeclineController` |
| `house appoint …` | unchanged view | `HouseAppointController` — words the verdict, prints noun + name |
| `house roster at <organization>` | `roster` gains arg `organization` (`at`) | `HouseRosterController` |

Reason rows (platform `content/reasons/`): `hiring-already-applied`, `hiring-through-ad`, `hiring-through-guild`,
`hiring-not-member`, `hiring-no-such-ad`, `hiring-ad-ambiguous`, `hiring-no-jobs-ticked`, `hiring-not-yours`,
`hiring-none-waiting`, `hiring-roster-closed`, `hiring-requires` — the transcript's words where it gives them (G8).

**The screen** (requirements § The screen → code): the slice `hiring` on `GET /api/front`; `front/Hiring.tsx` in
Make's `ChamberBody`; the link `?ad=<path>` (D16). No setting, no query key on `/api/front` (an unknown key stays a
400).

**Names** — `ad` vs `release`, `job post` (a gig), `Opening`: distinct. `application` collides with nothing in
`docs/subsystems/`. `member` is a seat key on one row, never an engine word (the engine's word is the field
`membership`). `lint:subcommand-words` must hold at its ceiling (the requirements assert no new pair).

## ⭐⭐ A shared mechanism changed — the census

Five shared mechanisms change: **`job apply`** (a person-run seat no longer hires on the spot), **`house appoint`**
(asks `requires`; new success line), **`job apply <positional>`** (now an ad), **the absence rule** (D14) and
**the front page's read** (W6).

**Every organization row with a seat that can open** (98 rows with `positions:`; a script over
`packages/content/*/content`): authority `entity` 42 — none can be a player (a row cannot author an avatar identity), **unchanged**; `office` 25,
`committee` 24, `owners` 5 (and, new in W4–W5, `founder` 2 — both reviewed or member-hired by their own rows) — of these, **39 rows / 58 seats** can open (a `headcount`, or a rostered seat a hand can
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

**The absence rule** (`vacateImpl`): its one caller is `PlayerLogic`'s return-from-absence (and the estate sweep
beside it, `EmploymentLogic.ts:741`). No shipped seat is `membership`, so no shipped behavior moves; W4 greps
`absenceVacates` and `vacate(` under `__tests__` and `packages/wire` and runs each, and adds the membership case.

**The front page's read**: `FrontRoutes.test.ts` asserts the body's key set; `FrontBlocks.test.tsx`,
`StartScreen.persistence-copy.test.tsx` and `e2e/tests/front-page-sources-walk.spec.ts` touch the `chambers` list —
W6 reads each for an assertion that Make has no block, and runs `front-page-sources.dirty` and `stream-arrival`
(the two drives that read `/api/front`). A realm with no guild ad reads exactly as today: the slice is absent.

## ⭐⭐⭐ Convergence and divergence

- **C1** — beside: `Opening` (the derived vacancy — an ad *names* seats, an opening *counts* one), `considerApplicant`
  (reused as the gate at tick and at appoint), moderation's `owedNotices` (the shape, D5), `ModerationEvent` numbering
  (copied), `Company`'s filed cap table (the precedent D7 declines), the front page's slices and frozen rows
  (extended by one), `services/arrival.ts` (extended by one fact). The location graph is **not** beside this build.
- **C2** — *reviewed hiring replaces instant hire* is **not** a replacement: `apply()` stays, chosen per seat. One
  door per mode; the mode is the model's (`hiringModeOf`), so no caller picks. No survivor to retire.
- **C3** — `Hire` is specific. `Question` is generic on its face: dialogue nodes and `PromptApi` kinds
  carry prompt shapes; kept because it is *authored row data with answer checking*, which neither is.
- **C4** — look-alikes after this build: `hires` and `contracts` (both "someone asked to do work");
  `ad` and `release`; hiring's sign-in notice and moderation's; `boardAt` (a reader's board) and `frontHiring` (the
  public projection). Intended — fault line 3 for the notices.
- **C5** — deliberate: no `Guild` class (guild-slate's `Guild` Idea waits for grants; this build's guild is an
  organization whose seat says `membership`); no group for membership (D3); no document for the application (D1).
- **C6** — logged in [api-normalization-slate § 8.6](../slates/tech-debt/api-normalization-slate.md).

## Plan-level decisions

**D1 — an application is a collection, one row per ticked job.** The rubric fails three ways: read by *who appoints*
and *who applied* (1), grows with acts and each job is decided separately (2), no titled owner — it is private to two
parties (5). `hires`: `n` (shared by one filing's rows), `ad`, `adTitle`, `applicant`, `applicantName`,
`organization`, `position`, `authority` (the `PrincipalRef` at filing) + `authorityKey` (its string; `founder` for
that kind), `state`
(`waiting · appointed · declined · withdrawn`), `filedAt`, `decidedAt`, `decidedBy`, `note`, `endedAt`, `answers`
(shared, copied onto each row, frozen with the question text), `supplement`, `toldApplicant`, `toldAuthority[]`.
**Why a row per job:** the row is exactly what one employer may read (never another's job — structural, not a
filter), and `Document.save()` is whole-row, so two employers deciding one filing never write the same row.
Schema doc `packages/server/src/schema/hires.yaml` (`sandbox: refuse`, `reset: keep`; indexes
`{n, organization, position}` unique · `{applicant, state}` · `{authorityKey, state}` · `{organization, position,
state}`), then `pnpm gen:schema`. Times are game seconds. ⭐ **A direct appointment writes a row too**
(`ad: null`, no answers, born `appointed`): when `appoint` fills a reviewed or member-hired seat and no waiting
row exists — the founder appointing a constable from the roster — so every seat filled by a person's decision has
a durable record an absent holder still appears in (D7, D15). ⚠ The record's name then covers an appointment with
no application behind it — fault line 4.

**D2 — an ad is a document kind**, read by path (P10). Paths: `<pack root>/ads/<leaf>`. It names who posted it
(`postedBy`, G3), its jobs (`jobs`, G11) and, when it is read from anywhere, `realm: ooc` (G13).

**D3 — the seat says how it is filled.** `hiring: reviewed | on-the-spot | members` (absent ⇒ D6's default);
`ads: [path]`; `questions: [Question]`; `requires.member: <organization path>` — passes when the person holds a
non-exited seat marked `membership: true` there (read off the person's own record; the person is live whenever it is
asked). `hiring: members` without `requires.member`, or `requires.member` naming an organization with no membership
seat, throws in `fromData`/fails `lint:openings`. `POSITION_REQUIREMENT_KEYS` gains `member`. ⭐ **A `membership`
seat with no `headcount` has no cap**: `considerAd` never answers *no opening* for it (today an absent `headcount`
means *advertises nothing* — true of every other seat, and still true of this one on a help-wanted card).
`hiredBy: [{organization, position}]` rides the membership seat (G12) and throws without `membership`. **Not a group:** § 25c's
*the badge is a group* was superseded by § 25h/§ 28 (a seat, a roster, an appointing authority — the Office substrate
guild-slate asks for), and a group has no appointing authority, no application and no roster verb.
**"A guild" in the engine is an organization with a membership seat** — nothing names one.

**D4 — who decides, and how the list finds it.** The gate is always live: `holdsAuthority(caller,
organization.getAppointingAuthority())` on the loaded organization, at every read and decision. `authorityKey` is
only how the bare list finds candidates: `EmploymentLogic` keeps a memo of the distinct waiting keys (filled by one
query on first use, maintained by its own writes — the `employeeRosters` shape: *a memo, never a warm*), asks
`holdsAuthority` once per distinct key, then reads `{authorityKey ∈ mine, state: waiting}` (the `founder` kind is one key). `at <organization>` reads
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

**D7 — the roster, and the one durable count.** `house roster at <organization>`: for a membership seat, the rows
`{organization, position, state: appointed, endedAt: null}` (name, `decidedAt`, the any-of answers; a direct
appointment's row has no *wants*) unioned with live holders who have no row (members from before this build — none
ship). `endEmploymentImpl` — the one exit funnel (quit, fired, vacated) — stamps `endedAt` on that person's
appointed rows at that organization. The same read, counted, is the front page's *members* and *filled* (D15), so a
signed-out constable still fills a seat on the page. Who may read the roster: the organization's authority, a
holder of the membership seat, or the authority of an employer the guild's `hiredBy` names **and** whose seat
requires the guild back (each loaded by path at the act — at most the entries one seat authors). ⚠ `openingsFor`
and `holdersOf` themselves still read live bodies (fault line 4) — not widened here. Declined: a filed roll
document (`Company`'s cap-table shape) — one row with concurrent appends, rubric test 2.

**D8 — authored references, both ways, followed on use** (P7). No reverse index and nothing derived: each
direction of each relation is *authored on the row that is asked the question*, and a pair counts only when both
rows agree.

| relation | forward (shipped in D3) | back (new) | read when | agreement |
|---|---|---|---|---|
| job ↔ ad | the seat's `ads: [ad path]` — the employer's consent | the ad's `jobs: [{organization, position}]` | an ad is read or applied through: `jobsOf(ad)` loads each named organization by `StuffApi.singleton` | a job the seat does not name back is **not on the ad** — nobody advertises someone else's job |
| employer ↔ guild | the employer seat's `requires.member: <guild path>` | the guild's membership seat's `hiredBy: [{organization, position}]` | the roster's reader check (D7), `job ads`' *hires members of …* line, the front page | an entry whose seat does not require the guild back is dropped |
| ad ↔ *anywhere* | the poster's authored `realm: ooc` (G2) | the ad's `realm: ooc` (G13) | `boardAt` | an ad claiming it over an in-fiction poster is not listed from anywhere |

A disagreement is silent at the act by design (an unanswered claim is not an error in the fiction) and **loud
before boot**: `lint:openings` fails on any one-sided pair, in either direction, and on `realm` mismatch.

*From anywhere* has no thing to hang a reference on — there is no place, and nothing names "every out-of-fiction
body". `boardAt` therefore reads `DocumentApi.findByKey('ad', 'realm', { eq: 'ooc' })`: the document store's own
finder over a key the kind declares, served by the shipped wildcard index, asked at the act. ⚠ **Whether that is a
search under P7 — recorded, not hidden:** it is a find-by-declared-key, the call the press makes for its newest
releases; it is not a row scan, not a boot entry, not a cache, and adds no index. It is *not* a followed reference
either. Declined: a known directory read by `DocumentApi.list(prefix)` (the path decides whose pen writes there —
a private guild's ad under `/compact/` would hand the Compact its pen); a setting listing the ads (a list an author
of a second guild must also edit); `listOfKind('ad')` filtered by each poster's realm (loads every poster on every
`job ads`).

In-fiction ads are found as before, by reference from where you stand: `noticesAt(here)` → the houses → their
seats' `ads`. A seat inherited through `extends:` is read off the loaded organization, so the first cut's raw-row
limit is gone.

**D9 — numbers are positions in a listing computed at the act**, never remembered (no hidden per-player state):
`job apply 1` recomputes `boardAt(here)`. Application numbers are the record's `n`.

**D10 — the realm's rows** ship in the **`terminus` pack** (it declares the realm root and already ships commons
rows), at commons paths: `/stuff/idea/Organization/the-moderators-guild`,
`/stuff/idea/Business/bobalu-smallberries-productions` (both `appointingAuthority: {kind: founder}`, D13 — now the caretaker offices `guild-master` / `show-owner`, see *Owner rulings at review*), ad
`/world/terminus/ads/moderators-guild` (the pack-root rule the platform's `reasons/` and `kinds/` follow —
confirm at W1). Commons, not
`/world/<place>`: neither is anywhere; and the platform's Constabulary row then cites a commons path, the normal
direction, rather than reaching into a locality. ⚠ These paths key employment records and a bank account — moving
them later is a data migration.

**D11 — a house with no premises clocks on anywhere.** `clockImpl` adds, to the houses operating the room, the
actor's employers that are Businesses with empty `operatingLocations` (loaded by the actor's own record). Two
candidates still refuse `ambiguous-house` and `clock on at <house>` answers.

**D12 — `treasury appropriate` to a business opens its account by the shipped door** (`operatingAccountOf`) before
the leg, instead of failing *no account* (G5 is the visible consequence).

**D13 — the `founder` authority kind** (G1, the owner). ⛔ **REPLACED at review (2026-12-02)** — see *Owner rulings at review* below; the kind is gone, as built: `{kind: founder}`; `PRINCIPAL_REF_KINDS` and the coercion
gain it; `holdsAuthorityImpl`'s `founder` arm is `CompactApi.isFounder(subject)` — the account's credential, so any
of the founder's bodies appoints (the judge's reading). `hiringModeOf` treats it as a person (reviewed by default);
`closedSignImpl` is untouched; `reviewerWords` per G17. The header table in `Authority.ts` becomes six rows
(*founder passes: yes — it is the founder*) and its *no `author` kind* paragraph is rewritten to say what this is
not: an operator override. ⚠ It names exactly one person, by credential, with no handover — a private owner who
is anyone else still has no kind (fault line 7).

**D14 — a membership seat does not vacate on absence** (G4, the owner). `vacateImpl` loads each employment's
organization by path (`StuffApi.singleton` — load on use) and skips a record whose seat says `membership: true`;
every other seat keeps the 14-day rule. The seat's own `membership` field is the whole test — no list of guilds,
no flag on the person, and an organization that fails to load is treated as staff (it vacates, as today).

**D15 — the front page's read.** `EmploymentApi.frontHiring()` (no actor; nothing private is reachable from it):

1. `DocumentApi.listOfKind('ad')`, ordered by title then path. ⚠ *Every open ad, wherever it is* is the question
   the screen asks, so this is a listing of a kind, not a followed reference — the same P7 note as D8, and the
   same answer: an indexed read at the act, bounded by the number of ad documents (4 ship). The route memoizes it
   15 s, so it runs per quarter-minute, never per visitor.
2. For each ad: `jobsOf(ad)` (D8) and *open* (G14).
3. **A guild box** for an open ad whose poster has a membership seat that names the ad: the guild's name, the
   member count (D7's read, counted), *membership is unpaid* or *paid* from the seat's wage, the ad's path; and
   **each employer** from that seat's `hiredBy` that agrees (D8): its name, the seat's noun, filled (D7's read for
   that seat) of `headcount`, the seat's `label` (G16), *paid by the hour* or *unpaid* from `wageRate`.
4. **ALSO HIRING**: the other open ads, first three — title, the poster's name or *out of the fiction* (G16), path.
   Loading stops at the third.
5. Nothing to show → `null` → the slice is absent.

`FrontRoutes.answer` adds `memoSlice('hiring', …)` and a `hiringRow` projection onto the frozen `FrontHiring`
types — **counts, authored labels, titles and document paths; no person's name, no answer, no application
number**. The types have no field a name could ride in. Organizations loaded for the read are ordinary
singletons and evict as any cold Idea does.

**D16 — the block and its link.** `front/Hiring.tsx` renders the slice inside Make's `ChamberBody`: a box per
guild, its employers as *hired by* rows, the ALSO HIRING line; nothing on an absent slice, no explaining prose;
one column under the phone breakpoint `Bands.tsx` already uses (guild, then employers, then ALSO HIRING).
*apply to join →* and each ALSO HIRING line are links to `?ad=<document path>`. `services/arrival.ts` reads `ad`
beside `from`, checks it against a path pattern (a link can only ever name an ad path — `job ad` then refuses one
that names nothing), and keeps it in `sessionStorage` through the provider's round trip, character select and
enrollment. On the first entry into the game the client sends `job ad <path>` once (`websocketClient.sendCommand`)
and clears the fact; a visitor already signed in arrives at the same code with no round trip. The page links to
`#fp-signin` when signed out — it does not start a provider on its own.

## Build decisions (made during `/build`, recorded here and in the MR)

- **B-D1 — an organization row may author a one-line `description`** (G16, the owner's reading): the guild box's
  *a private guild* is the Moderators' Guild row's own words, so a rival guild says its own. Optional; absent → the
  box shows no line. Host: the organization (every organization can describe itself; most leave it empty — the
  `label` precedent). Decided by the owner's G16 answer; the field is the smallest carrier of it.
- **B-D2 — ALSO HIRING lists the first three open ads by title**, not *the newest*: an ad has no date and the document
  store stamps none, so *newest* is not derivable without a new authored field the surface does not list (P16).
  Lens 2 (an author controls order by title) chose the plan's reading.

## ⭐⭐ Host placement

| thing | host | what it claims about the rest |
|---|---|---|
| `hiring`, `ads`, `questions`, `membership`, `hiredBy`, `requires.member` | `Position` (value object) | every seat is filled *somehow*, so `hiring` is meant everywhere; the other five are the exception-as-data (shares above). `hiredBy` on the seat, not the organization: it is the membership seat that is hired from |
| `jobs`, `realm`, `postedBy` | the `ad` document | every ad has a poster and jobs; `realm` is stated by the out-of-fiction few |
| the `founder` kind | `PrincipalRef` | one more arm of a closed union every organization already carries; claims nothing about rows that name another kind |
| `frontHiring` | `EmploymentLogic` | a read over rows and documents; no state |
| the ad intent | the client's `arrival` service | every visitor has an arrival; most carry no ad |
| `hiringModeOf`, `requirementRefusal`, `membershipSeat`, `hiringEmployers`, `reviewerWords` | `OrganizationMixin` | every organization fills seats and has a reviewer; `membershipSeat` and `hiringEmployers` answer "none" on all but one row — reads over the seats, no field |
| filing, deciding, the memo, the counter, `jobsOf` | `EmploymentLogic` | the labor pipeline's singleton; no state on any body |
| the sign-in loop | `Avatar.enter` | only an Avatar signs in |
| nothing | `EmployedMixin` | on every Character — NPCs neither apply nor review |

No guard re-narrows a host. The quiet-no shares are listed for the owner, not accepted here.

## Convention conformance

American English. Rows under `<root>/<branch>/` (`/stuff/idea/<Class>/<key>`). No module-scope statements; no new
module category; value classes in `lib/employment/`; controllers under `platform/idea/cmd/{work,banking}/`.
**P3** — every failure is a reason-row refusal, an empty list line, or a `fromData` throw; a prompt cancelled
mid-application files nothing and says so. **P4** — the terminus and test-fixtures packs ship rows only. **P5** —
the mode, the gate and the verdict are `OrganizationMixin`/`EmploymentLogic`'s; controllers ask questions and print.
**P6** — applications are a collection, kept; rows are content; nothing new persists on a class. **P7** — D4, D8, D15: authored references followed at the act; two indexed document reads, each flagged where it
is made; no row scan, no boot entry, no graph kind; organizations load by `StuffApi.singleton` at the act. Gates: `lint:family` whole; watch `lint:openings` (extended),
`lint:schema`, `lint:document-kinds`, `lint:view-keys`, `lint:command-views`, `lint:subcommand-words`,
`lint:reason-rows`, `lint:object-verbs`, `lint:template-scans` (no rise — and now nothing to tempt one), `lint:data-ideas`,
`lint:lib-statics`; the client's `lint` and the no-native-title gate for W6.

## Waves

**W1 — the seat, the ad, the founder** (D2, D3, D6, D8, D13; inert). `Position.ts` fields and coercions
(`hiredBy` included); `Authority.ts` (`founder`) and `holdsAuthorityImpl`'s arm; `Ad.ts` (`jobs`, `realm`),
`Question.ts`; kind `ad` with its `realm` card key; `hiringModeOf`, `requirementRefusal`, `membershipSeat`,
`hiringEmployers`; `jobsOf`; `scripts/check-openings.ts` rules (the three agreements of D8, both directions);
stamp the 58 seats. No file under `LocationGraphRegistry.ts` or `api/navigation.ts` changes. Acceptance: unit
tests for each coercion, mode, the founder arm and each one-sided pair (dropped at the act); `lint:openings` green
and red on a fixture per agreement; nothing reachable changed. Commit `feat(hiring): W1 — the seat says how it is
filled`.

✅ **done (`863975db0`).** As planned, plus: `Ad`/`Question` validate in a public **constructor**, not `fromData`
(`lint:lib-statics` ratchet — the `Opening` precedent); an ad's `realm` accepts only `ooc` (absent = in the fiction),
because refusing against `RELEASE_REALMS` rose `lint:closed-vocabularies`; any-of answers name a choice through
`GrammarApi.nameAmong` (`lint:hand-matchers` refused a hand compare). `Question` data is `{ask, kind?, choices?,
optional?}`; `accept()` returns a structured failure (`empty · not-yes-no · not-a-choice`) and **no words** — W2
words them (G8). `requirementRefusal` adds verdict kind `member` (`JobApplyController`'s `default` arm words it until
W2). `lint:openings` also refuses two membership seats on one row and reads every seat/ad through the runtime
classes; `check-openings.ts` now exports `hiringFindings` and runs `main()` only as a script. Ad paths confirmed:
`<pack root>/ads/<leaf>` (`PackLogic`: `root + /ads/…`), so terminus ships `/world/terminus/ads/…`. Census
re-derived by script: 58 seats / 39 rows, all stamped. No drive steps (inert); the drive file starts in W2.

**W2 — applying** (D1, D9). Schema doc + `gen:schema`; `Hire.ts`; `boardAt`, `adNamed`, `considerAd`,
`fileApplication`, `applicationsMine`, `withdraw`; `job ads|ad|apply|application|withdraw`; `apply()`'s new verdicts;
`Opening.via` and the card; `job.yaml` help; test-fixtures: two staged shops, *Shop hands*, *Market Street hands*,
a second *Moderators' Guild* ad; the three drive lines. Drive steps 10, 13, 16 and the withdraw half of 9 (staged
shop). Runs: farmstead, scan-sweep, repair, trades-and-labor, scaffold, controller-liquidity, carcass-chain.
Commit `feat(hiring): W2 — an ad, an application`.

✅ **done (`326118923`).** As planned, plus: `apply()`'s two verdicts are ActRefusal-shaped (`kind` + `reason` +
`facts`) so the controller passes them to `refuse` unworded; the org face reaches them through a new OrgCallers-gated
`EmploymentLogic.throughVerdict` (P5). `requires.member`'s refusal carries the guild's name and has its own row
(`hiring-not-member`, the transcript's appoint line, `who` = *You* now, the person's name for W3); gigs/band through an
ad are `hiring-requires`. `OpeningVia` is a tagged union (`lint:duck-typing` refused `'x' in`). `boardAt.openings`
is every opening here plus the guild-hired seats anywhere; `job ads` hides the ones reached through an ad
(`Opening.isThroughAd`). Bare `job apply` still reads only the openings here (`noticesAt`) — with guild seats on the
board it would turn ambiguous at the bar (step 13); a named seat or house reads the board, so `job apply for
constable at /compact/constabulary` (a path is matched exactly) points to the guild. `fileApplication` takes the
ticked words and one flat answer list (shared, then supplements, as `Ad.questionsFor` orders them), not
`{answers, supplements}`. D5's live notice is in (`hiring-applied-notice`, `toldAuthority`); the sign-in half is W3.
G8 lines modeled here (record for the MR): `job ads`' *noun at employer* for a job not the poster's, *There's
nothing to apply to from here.*, *hires on the spot* on an opening line; `job ad`'s *Jobs:* list and *Questions:
none.* / *N, optional.*; *Which jobs? (any of: …)*; *Applying for: hand and porter (the testbed chandlery).*;
*Applied for … at …* for a shop; `job application`'s *Your applications:* / *You have no applications.*; *Withdrew
your application through <ad>: <jobs>.*; the 18 rows' words. ⚠ **Found:** the client never sends an empty text
answer (`CommandBar.tsx` `if (!draft) return;`), so *Press enter to skip* works over the wire (unit-tested) but not
in the browser — a client change for W6/the walk. The binder takes the greedy `ad` beside `for`/`at` and an
apostrophe (view test). Staged: the market street west of the hut, the chandlery (testbed committee) and tannery
(founder). `lint:act-nulls` read 171 at W1's commit; two `@nothing` marks bring it to 169. `lint:wire-content`
119 → 120 (test-only: step 13 is the bar's). Drive steps written, not run (no world boots). Runs: unit and
controller tests only (`hiring-apply`, `job-apply-view`, `apply-clock`, `help-wanted`, `work-verbs`); the census's
drives were not booted. The branch is 3 behind `origin/master` — not merged in this wave.

**W3 — deciding, and being told** (D4, D5). `applicationsAwaiting`, `applicationFor`, `decline`; `house
applications|application|decline`; `appoint` asks `requires`, closes the waiting row — or writes the direct
appointment's row (D1) — tells the appointee, new line; `owedHiringNotices` and the `Avatar.enter` loop; `endedAt` in `endEmploymentImpl`. Drive steps 11, 12.
Commit `feat(hiring): W3 — the employer decides`.

✅ **done (`103024c00`).** As planned: the authority's three reads/acts, `appoint` → `AppointVerdict` (five callers;
Ship/MarketStalls/DrillingOutfit seats have no `requires`, and the latter two now warn on a refusal rather than drop it),
`owedHiringNotices` at `Avatar.enter` (topic `session.notice`; a records outage is logged and the notices wait —
sign-in never fails on it), `endedAt`. Decided here: **records are players' only, and only at reviewed/members seats** —
an on-the-spot seat reads and writes nothing (load on use; it is also what keeps the census's unit tests off the store),
though anyone appointed by someone else is told whatever the seat (D5); the appointee's line lives in the logic's
`appoint`, beside the record, not in `hireImpl`. A direct row takes its `n` from the application counter (the unique
index needs one) — numbers people see may skip. An application with none of the reader's jobs refuses exactly as a
missing one (privacy). *No applications are waiting for you.* is an empty-list line, so `hiring-none-waiting` was not
needed. G8 lines (record for the MR): *Applications waiting for you:* / `  3  Iffy, through Moderators' Guild — member at
the Moderators' Guild, 4 minutes ago`; a decided job on `house application`'s *For:* gains *(declined)* etc.; an
unanswered optional question is omitted; *Your application through X was declined for J. The note: "…"*; *Application
N is no longer waiting[ for X].*; *Their application is closed.* on any seat whose waiting row an appointment closed;
*1 application is waiting…* singular; time as *just now · N minutes/hours/days ago*. ⚠ **Surprise:** unawaited
`.appoint(` in unit tests leaks the record's DB work past the test once the seat is person-run — Publisher and
corpo-organizations now install `installRecordTestDb()` and await. ⚠ **For W4:** `moderation-go-live.dirty` (line 753)
and its soak (line 122) appoint constables who are not guild members — once the constable seat `requires.member`,
those drives refuse unless they admit the person first; and the hiring drive's guild steps need `terminus` in `packs`,
W4's steps 1–2 filling `guildRun` (`iffyApp`, `founderHeard`). Runs: `hiring-decide` (20, each privacy/endedAt check made
to fail once), `house-hiring-view` (the quoted `--note`), the 26-file `.appoint(` census (336 tests, no unhandled
errors), terminus (191), trade-drilling (93), trade-distilling, trade-farming, `test:near` (560 files, green — started
before the last edit, which the census rerun covers), tsc, 60+ lint gates (none rose). Drive steps written, not run.

**W4 — the guild** (D7, D10, D14). `rosterOf`, `house roster at`; `vacateImpl`'s membership skip; terminus pack:
the guild row (`founder` authority; `member` with `membership`, `ads`, `hiredBy` naming the constable — the show
moderator entry lands with its row in W5), its ad (§ 25c's seven questions; `jobs`, `realm: ooc`); platform pack:
the constable seat (`headcount: 5`, `hiring: members`, `requires.member`). Drive steps 1–9. Commit `feat(hiring): W4 — the Moderators' Guild`.

✅ **done (`1c6bd11c4`).** As planned: `rosterOf` + `house roster at` (members from the appointed rows with `endedAt:
null`, unioned with live holders; *wants* = every any-of answer, deduped and joined, G10), `vacateImpl`'s membership
skip, the guild row + ad (terminus) and the constable seat. Decided here: **a choose-any-of answer keeps `kind: any-of`
on the `hires` row** (the record is frozen at filing, so *wants* never re-reads an edited ad); **`rosterOf` takes a
path or a name** and resolves it itself (`no-such-name` when it names nothing) — resolving in the controller tipped
`lint:controller-resolution` 73→74; **the bare `house roster` routes through `rosterOf` too**, its readers = the
shipped proprietor rule (`isProprietorOf`, which keeps the PM override) or any seat holder, plus for a guild the
agreed employers' authorities; *since* is *today · yesterday · {month} {day}* on the game calendar (G8; the
transcript gives *today*); the refusal reads *You can't read the roster of the Moderators' Guild.* (G8); a guild with
other seats shows its members, then the shipped chart. **P4:** the platform's constable row naming a terminus row is a
data reference followed at the act — precedent `Government/terminus-city` (`treasury: /world/terminus/budget`) and
`Locality/terminus` (commons) — the platform imports nothing from terminus; a world without terminus appoints no
constable (fail closed). ⚠ Drives that appoint constables must declare `terminus` and admit the person first:
`moderation-go-live` (+ soak) now do. The shipped-rows test lives in terminus (`moderators-guild.test.ts`) because
`lint:test-content` refuses a kernel test naming `/world/terminus`. **For W5/W6:** the guild seat's `hiredBy` needs
the show-moderator entry; the constable seat's `label` is *keeping the peace as a constable* but the screen's line is
*keeps the peace between players* (G16 reads the label — W6 must change the label or note it). Runs: `hiring-decide`
(33, the four new logics each made to fail once), `house-hiring-view`, the employment/moderation/banking/work suites
(43 files, 524), terminus (31 files incl. the new one), `test:near` (560 files green), tsc (server, wire), 60+ lint
gates (none rose; `lint:openings` red on a one-sided `hiredBy`, then green). Drive steps 1, 2, 4, 6, 7 written, not run.

**W5 — the show's company** (D11, D12). The Business row (`founder` authority; `show-moderator`: `headcount: 3`,
`hiring: members`, 1z a game-hour in minor units — confirm against `Money.render`; `banksAt` as
`/world/terminus/budget` authors it; `realm: ooc`) and its entry in the guild seat's `hiredBy`; `clockImpl`; the
appropriation's account; steps 14, 15, 17; `employment.md`, `moderation.md`, `document-store.md` (the kind), the
collection's help topic. Commit `feat(hiring): W5 — Bobalu Smallberries Productions`.

✅ **done (`525bb5704`).** As planned: the company row (terminus; `label`, `founder`, `realm: ooc`, `banksAt: goodkin`
as the city budget authors it, no premises; `show-moderator` with `wageRate: 1` — minor units are whole zorkmids, so
`payPhrase()` reads *1 zorkmid a game-hour*, G8) and its `hiredBy` entry; D11 in `clockImpl`; D12 in
`BankingLogic.appropriateImpl` (P5 — the logic, not the controller; it loads the payee by identity path and opens
by `EmploymentApi.operatingAccountOf`), which also widens **`Locality`'s street-lighting appropriation** (the one other
caller) to a supplier that never traded — the same door, intended. The seat has **no `label`**: the screen shows no
line under the company (G16 reads the label), so W6 renders none. The `hires` help topic is harvested from
`schema/hires.yaml` (W2) — nothing to add. ⚠ **P16 gap:** no player read shows a premises-less business's balance
(`house pnl`/`book` resolve the house where you stand; `wallet use house` is ambiguous for the founder), so step 14
proves the leg by the treasury's fall (500 + advances) and step 15 by Iffy's wage, read at the Goodkin hall; a name
resolves only a live organization, so step 14 runs `job ads` first. Runs: `apply-clock` (24; the four D11 tests fail
without the change), `bootstrap.reserve` (15; the D12 test fails without it), terminus (31 files, 195),
`test:near` (561 files green), tsc (server, wire), 25 lint gates (none rose; `lint:openings` red on a one-sided
`requires.member`, then green). Drive steps 1's line, 14, 15, 16's `help clock`, 17 written, not run.

**W6 — the front page's hiring block** (D15, D16). Server: `frontHiring`; the `FrontHiring` types;
`FrontRoutes`' slice and `hiringRow`; `job ad`'s path form (G15). Client: `front/Hiring.tsx` in Make's
`ChamberBody`; the `ad` fact in `services/arrival.ts` and the one send on entry. test-fixtures: a staged second
guild whose `member` seat has `headcount: 1` (step 19's closed ad). Docs: `client-shell.md § The front door` (the
block, the slice, the link; Make's block leaves the *still absent* list), `front-page-slate § 4b` (built).
Acceptance: the property test; drive steps 18, 19; the walk. Commit `feat(hiring): W6 — the front page shows the
hiring hall`. Then the full drive, the walk, `pnpm test` once, the MR.

✅ **done (`7c9c8ca1a`).** As planned: `frontHiring` (posters loaded per ad; jobs loaded only for a guild's ad or
until ALSO HIRING has three — D15's *loading stops at the third*), the four wire types, the `hiring` memo slice +
`hiringRow`, `job ad <path>`, `front/Hiring.tsx`, the `ad` fact in `arrival.ts` + the one send on `in-world`, the
Lamplighters' Guild (test-fixtures: `headcount: 1`, an unscheduled roster line fills it — an organization's roster
moves nobody). Decided here: **G15 rides `adNamed(here, text, { reading })`** — a path on your board is its listing,
off it only when reading, so `job apply <path>` still needs the board (one option on an existing static, no new
one); **ALSO HIRING's *out of the fiction*** = the ad is `realm: ooc` AND its poster agrees (G13's test) — a bare
publisher defaults to `ooc`, so the poster's realm alone would have called the chandlery out of the fiction;
**the link is `?ad=<path>#fp-signin`** (the page reloads with the ad and lands on sign-in; the client strips `ad`
from the bar after keeping it); **an employer seat with no `headcount`** shows its noun with no *filled of* clause
(G8 — the screen gives only the *n of m* form); **the prompt fix** is the `text` kind only (an empty Enter sends
`''`; the server's validate re-asks a required question; `compose` unchanged). ⚠ The constable's `label` is
*keeping the peace as a constable*, not the sketch's *keeps the peace between players* — rendered as authored (G16:
the line IS the label); changing the row's label is the owner's call. Census: no "Make has no block" assertion in
`FrontRoutes.test.ts`, `StartScreen.persistence-copy.test.tsx` or `front-page-sources-walk.spec.ts`; the old
key-set tests now mock `frontHiring` to null. `lint:test-content` refused `/world/...` paths in kernel/client tests
— synthetic `/test/...` paths instead. Runs: `FrontRoutes` (26, the property test made to fail once on a live-only
count), `hiring-apply` (38), `job-apply-view` (10), client `FrontBlocks`/`CommandBar`/`arrival`/`App` (68 + 4),
`test:near` (603 files green), tsc (server, client, wire, e2e), client eslint, 30 lint gates (none rose).
Drive steps 18–19 and `e2e/tests/hiring-walk.spec.ts` written, not run.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| read / apply through an ad | `job ads·ad·apply` | `Persona` already affords `job` | ad document (`jobs`, `realm`); seat `ads` | `boardAt`: `noticesAt` → seats' `ads`, plus `findByKey('ad','realm')`; `jobsOf` → each named organization by `StuffApi.singleton` | `ad` optional, greedy; a number, title or path that names nothing refuses `hiring-no-such-ad` (never silent) |
| decide | `house applications·application·decline·appoint` | `Persona` affords `house` | `hires` | D4's memo; the organization loaded from the row | `organization` keeps `mustHoldAppointingAuthority`; `<#>` required |
| told | — | — | `toldApplicant`, `toldAuthority` | `Avatar.enter` | — |
| the roster | `house roster at` | as above | appointed rows; the membership seat's `hiredBy` | the named organization by path, or by name among live ones; each `hiredBy` employer by path | ⚠ a name resolves only a live organization — `job ads` stands the out-of-fiction ones up; the path always works |
| the show's wage | `clock on·off` | shipped | the Business row, `banksAt` | the actor's own employment | `at` optional |
| the front page's block | — (`GET /api/front`) | the page itself, signed out | ad documents; seats; appointed rows | `listOfKind('ad')` → `jobsOf` → `hiredBy` employers, at the read, memoized 15 s | no query key; a slice that throws or overruns is absent and logged, never a 500 |
| apply from the page | `job ad <path>` | the block's links | the `ad` fact in `sessionStorage` | sent once on entering the game | ⚠ a malformed `?ad=` is dropped by the pattern; a well-formed path naming nothing gets `hiring-no-such-ad` in the game — the two silent ends are each tested |

## Acceptance-criteria coverage

AC 1–3 → W2 (steps 1, 2, 10, 11) · AC 4 → W3 (5, 8, 9, 12) · AC 5 → W3 (3) · AC 6 → W4 (5, 6) · AC 7 → W4 (6, 7, 8) ·
AC 8 → W2 (13) · AC 9 → W5 (14, 15; G5) · AC 10 → W5 (17) · AC 11 (the front page) → W6 (18, 19; the property
test). The goal *the front page shows how hiring works before anyone signs in* → W6. Nothing unmapped.

## Test & gate strategy

Unit: `Position` coercions and throws; `Ad`/`Question` parsing and answer checks; `hiringModeOf` over the five
authority kinds; the verdicts; the one-application-per-ad rule; that a reader gets only its own rows (two employers,
one filing); the told-once marks; the three two-way agreements, each one-sided both ways; the `founder` arm; the
membership seat surviving an absence that vacates a staff seat held by the same person. Wire: the drive, every step *instant* except 15 (*short* —
`advanceWorldClock('2 hours')`, Iffy connected throughout or `leaveShifts` ends the shift) and 17 (*staged* —
`restartWorld`). No span step, no soak drive. **B2:** each checkpoint is made to fail once — in particular the
prompt answers (assert the stored answer text, not that a prompt arrived) and the privacy steps (assert the other
employer's job is *absent*, not merely unlisted). Walk: `job ads` → apply → the founder's list → appoint → roster,
in the browser, prompts answered in the prompt strip.

**W6.** *The property test* (`FrontRoutes.test.ts`, the shape of `ModerationRoutes.test.ts:68`): with a waiting
applicant, a declined one with a note, an admitted member and a seated constable — each with a distinctive name
and answer text — the body's `hiring` has exactly the frozen keys at every depth, and its serialized text contains
none of those names, answers, notes or application numbers; the counts are right with every one of them signed
out. Also: no guild ad → no `hiring` key; `frontHiring` throwing → the other slices still answer. Client
(`FrontBlocks.test.tsx`): the block from a fixture slice; nothing from an absent one; the stacked order at phone
width. Drive step 18 reads the staged route signed out and asserts the guild, its member count, both employers
with filled of total and pay, *Shop hands* under ALSO HIRING, and the absence of every participant's name; step 19
the link's two paths (the session harness for the signed-in half, the walk for the round trip) and the staged
full guild's box absent. The walk (`hiring-walk.spec.ts`) adds: signed out, the block as drawn at desktop and at
phone width; *apply to join →* through sign-in to the ad in the command line; signed in, straight there.

## Risks & opens

- **Prompts in sequence.** A command sent while a prompt is open gets no response ([prompt.md](../subsystems/prompt.md));
  seven prompts in a row is the longest chain shipped. Cancel must file nothing.
- **The greedy `ad` arg** beside `for`/`at`, and an apostrophe in a title (`job apply moderators' guild`) — prove
  both in a view test first; if the binder cannot, stop and say so (it is the sheet's syntax, not the plan's).
- **`appoint`'s return type** changes under five callers.
- **A closed house.** `closedSignImpl` closes a house whose every person is 30 days away; the show's company has
  no NPC. Untouched here.
- **`PromptApi.text` and an empty answer** (the optional question's *press enter to skip*) — verify.
- **The front read loads organizations nobody is standing in** — every ad's poster and employers, each quarter
  minute while the page is polled. Four ads today. When players write ads this wants an authored or stamped
  *open* on the ad so the read stops at documents (fault line 1).
- **The slice's budget.** A cold first read loads several rows inside 4000 ms; over budget is absent, and the
  block blinks. Measure at W6 on a cold world before trusting it.
- **`job ad <path>` from the page** types a path into the command line (G15) — paths are hidden by default
  elsewhere in the client.
- **The ad intent across enrollment** — a brand-new visitor passes through intake before the game; the fact must
  survive it and fire once. Walk it.


## Deferred seams

The client's web form reads `boardAt` and files through `fileApplication` (front-page-slate § 6); the front
page's link then opens the form instead of sending `job ad`. The monthly jobs report headlines `frontHiring`.
The Post and the floor appear on the page as rows whose seats require the guild — no code. NPC employers
reviewing → moderation-slate § 28's gap line: `hiringModeOf` is the one place the default lives. Players writing
ads → an `ad` is already a document under a titled path. A durable holder index for every organization → fault
line 4. The rest of the guild → guild-slate.

## Critical files

`lib/employment/{Position,Organization,Opening,Authority}.ts` · `platform/idea/api/EmploymentLogic.ts` (holders
237–275, hire 501, vacate 766, clock 2058, notices 2221) · `api/employment.ts` · `platform/idea/cmd/work/JobApplyController.ts` ·
`platform/idea/cmd/banking/House{Appoint,Roster,ControllerBase}.ts` · `api/{compact,document}.ts` ·
`backend/FrontRoutes.ts` · `packages/types/src/index.ts` (3505–3538) ·
`packages/client/src/components/{StartScreen.tsx,front/Bands.tsx,front/ComingUp.tsx}` ·
`packages/client/src/services/arrival.ts` · `lib/character/Avatar.ts` (enter, 1000–1055) · `lib/moderation/{Moderated,ModerationEvent}.ts` ·
`packages/server/scripts/check-openings.ts` · `packages/content/platform/content/platform/cmd/{work/job,banking/house}.yaml` ·
`packages/content/platform/content/compact/constabulary.yaml` · `packages/wire/tests/moderation-go-live.dirty.wire.test.ts`
(the founder, Iffy, Bea, the restart).

## Drive record

*(appended at build time)*

**2026-12-01 — the blocking drive** (`packages/wire/tests/hiring.dirty.wire.test.ts`, port 2019, fresh world each run).

| run | sha | passed |
|---|---|---|
| 1 | ea1c9abe5b | 4/19 (1, 9-withdraw, 13, 14) |
| 2 | eb8b907fd2 | 13/19 |
| 3 | 5c3138a77d | 15/19 — red: 10, and 11, 12, 17 behind it |

Findings and fixes — every one was the drive's or the staging's; **no product code changed**:

1. *`job apply` → `prompt-validation-failed`* (steps 2, 4, 8, 19). The prompt queue carries each answered question's
   `prompt-dismissed` frame, and `applyWith` read it as the next question, so answers slid one late and the optional
   handle's `''` landed on a required question. `applyWith` skips dismissals and FAILS on a re-ask, cancelling the prompt
   so nothing cascades (eb8b907fd2).
2. *`house appoint` → `no-target`* (5, 7, 12, 15). The target is `~reachable,~contacts`, and by name only a person you
   know (identity.md): the drive's people `introduce` themselves on the street, as the moderation drive does. Step 5
   now names the guild by its key, as the transcript does — it resolves (eb8b907fd2).
3. *The staged market pitch dark* (10). A lamp lights it (R5), test-fixtures (eb8b907fd2).
4. *`shape-fall-through`, not `hiring-not-yours`* (11). Not a refusal bug: `house application ` with an empty number,
   because step 10 never set it. Step 11 now asserts the number first.
5. *`help job apply`* (16). Not a line: `help <verb>` is one word; the `job apply` help is its section of `help job`,
   asserted there. The words match step 16 (ads, reviewed hiring, guild-hired seats, no instant-hire promise).
6. *Step 18* was the cascade (no member); green at run 2. 3, 6, 17 likewise.
7. Run 2's: `look`'s notices carry `"` as MML's `&quot;` (the client decodes; the harness's `plain` does not) — `squash`
   decodes; a sign-in notice can land during the harness's `look` probe — the door is read from every frame, and a
   sign-out waits for the leaving to land before the employer decides; a player's wage is paid into their OWN account
   at the employer's bank — Iffy opens hers at the Goodkin branch, and the balance read now fails when `bank` names no
   balance (it read 0 on both sides before, silently — B2) (5c3138a77d).
8. Run 3's: `job apply for hand at the testbed chandlery` failed to BIND — a name with a space is quoted (`help`'s own
   rule). The drive types `at "the testbed chandlery"`; `job-apply-view.test.ts` pins quoted-binds / bare-does-not
   (d35d4fc081). ⚠ **Not re-run** — the round's run budget was spent; steps 10, 11, 12, 17 are UNVERIFIED on a live world.

Gaps for the owner (P16):

- **`house appoint` "from anywhere".** The sheet and transcript have the founder `house appoint iffy …` with Iffy
  elsewhere; as shipped the person must be reachable or in your contacts, and named only once you know them. The drive
  stands them together. Widening who `house appoint` can name (e.g. anyone with an application waiting on a job you
  appoint for) is a product decision, not taken.
- **`clock off` with no account.** It says *"The wage settles to your account — `bank` reads it"* when the worker has
  no account at the employer's bank, and the wage is forfeited with only a server warning — a silent skip (P3), shipped
  before this build. The drive opens Iffy's account; the line is unchanged.
  Filed as #193 (`deferred`) — outside hiring's scope.

**Run 4** (`d35d4fc081`, 2026-12-01, the build session): **15/19**. Steps 10 and 12 green (run 3's fixes hold).
- Step 11 — a real defect: an application's jobs printed in store order (rows shared `n`, sorted by `n` alone). Every
  `hires` read now sorts `{ n, _id }`, the ticking order (`6e1e0b3535`).
- Step 17 timed out (600 s) waiting for the restarted world under load average ~8 (four worlds up), and steps 18–19
  failed on the dead connection — no finding; re-run in a quiet window (build-1 asked for one, granted).

**Owner rulings at review (2026-12-01):** the company seat's noun is **`show-moderator`** (one hyphenated word passes
`lint:presentation`); everything else stays as built — `house appoint` keeps the shipped reach (nearby or in your
contacts), the constable's front-page line is its label, and drive step 14 checks the 500z by the treasury's fall.

**Owner rulings at review (2026-12-02) — offices, not the founder; D13 replaced.** The owner: *"generally things
should only check real offices and institutions and those get filled by the founder tentatively until there's a
userbase. but besides seating those offices nothing should be looking at whether someone is founder or not."* —
*"caretaker office for both, fix the judge here too."* So: the `founder` `PrincipalRef` kind is **deleted** (the
type, the coercion — `{kind: founder}` now coerces to `null` and fails closed — the resolver and waiting-list key
arms, the tests). Two `founder-established` offices join `OFFICE_APPARATUS` (nine → eleven), each the founder's by
default until `office assign` hands it off: **`guild-master`** (*Guild Master of the Moderators' Guild*, executive —
the guild's appointing authority) and **`show-owner`** (*Owner of Bobalu Smallberries Productions*, executive — the
company's); `executive` because it is the branch that administers. **The judge is the jury pool's founding pool of
one** (courts-slate; Art. VI sortition — the pool is the anti-office, never a seat): `mayJudge` is
`CompactApi.inJuryPool(actor)`, whose body today is the founder (the pool has no members yet, as an empty office
defaults to the founder); the Courts build replaces that body and nothing else. The sentence lines say *a jury*
where they said *the operator* (*Only a jury may enter …*, *reviewed by a jury*). ⛔ A `magistrate` office in a new
`judiciary` branch was built first (`33aa943c59`) and **rejected by the owner** — the designed judiciary has no
judge office. The test-fixtures tannery names
`minister-of-trade` (a trade shop; the drive's founder still decides it). G17's reviewer words are untouched
(`reviewerWords` reads the membership seat, not the authority). `isFounder` is left only where it SEATS: the
`requiresFoundingAuthority` gate on `office assign`/`vacate`, the registry's founder-default resolution, and
`inJuryPool`'s founding pool of one.

**Runs 5–8** (the build session, 2026-12-01):
- Run 5 (`6e1e0b3535`): 16/19 — step 11's ordering fix holds; step 17 timed out again. Cause: a cold boot here takes
  470–930 s, and step 17 (stop + boot) had 600 s → given the moderation drive's 1,500 s (`d8945930d4`).
- Run 6: no tests — the harness's own 900 s boot budget expired (boot 900+ s under load). Re-run with
  `WIRE_BOOT_TIMEOUT=1500000`.
- Run 7: 18/19 — the restart reads everything back; step 17 expected a decline with no note where `job application`
  correctly prints *declined — "We filled the mornings."* (requirements: *declined* + note) → the drive's expectation
  (`bd8298d258`).
- **Run 8 (`bd8298d258`): 19/19 green.** ✅

**The walk** (`e2e/tests/hiring-walk.spec.ts`, against run 8's kept world; vite on 5173 — the server's CORS allows only
that origin): 6/6 stations, **2/2 runs green with no retries** (`867f0fcc89`). It found nothing in the product; its own
fixes: answers now wait for their question (`data-testid="prompt-question"` on the prompt strip — a fixed pause sent an
answer to the previous question under load), a retrying check for the stripped `?ad=`, padded columns, the
`show-moderator` noun, and Iffy's introduction before the founder names her (the shipped reach). Noted, not ours: the
shared `enterWorld` helper can send a second `play <id>` after entry (*I don't understand 'play'*).
