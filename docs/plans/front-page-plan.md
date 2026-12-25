# The front door, the front page and the public calendar — implementation plan

Executes [front-page-requirements](../requirements/front-page-requirements.md) (agreed; the owner ran `/plan`).
**Kind:** feature (client + server). **Lead end:** client — the accepted design
(`docs/design/front-page/accepted/*.dc.html`, `BuildNotes.dc.html` winning over the brief) is the screen; every
server piece below names the page (or the `calendar` verb) as its first consumer. Staged **A** (server: W1–W6) then
**B** (client: W7), W0 probes first, W8 the drive.

> ✅ **The product gaps are ruled** (below). G1–G6 were the owner's on 2026-12-23 and the plan is revised to them;
> G7–G11 ship the plan's literal reading. Nothing blocks `/build`.

## ✅ Owner rulings on the product gaps (2026-12-23)

- **G1** — *"can't we just stage everything we need from the get go? why do you need processes running its all just
  staged content"*: the bar's opening state is **staged content** — the stock below par on a few lines AND the open
  Market Street orders for those lines, installed with it when the bar starts with nothing. No process has to run for
  the first minute to be true. After that the economy runs it (the keeper posts while the stock seat is on shift; the
  gaps outside her and Dave's hours are accepted).
- **G2** — the orders are bounties: delivered, never claimed; step 11 is *a player delivers the top order*.
- **G3** — the legislature's calendar is named **the Compact** (an authored calendar name on the body row; the floor's
  lines keep *the legislature*).
- **G4** — the broadcast's program **ships as content**: *The weekly broadcast from the Acting PM*, its Saturday 10 a.m.
  Pacific weekly entry, and `stream.featuredProgram` set to it.
- **G5** — dated row = the calendar entry's label (*Speaker of the Capital House — the vote closes*); undated = *Elections
  for the Speakers of the …* naming the vacant houses; *Every seat is vacant.* only while all are.
- **G6** — the guild ad's *pays nothing* line becomes *The roles you're assigned to pay; the rate is agreed when you're
  hired.*, and the same clause goes on the apply-through-the-guild and appointment notices.
- G7–G11 — the plan's readings stand (the owner may still edit the policy drafts' two false lines, G10).

## Product gaps (P16) — what was found, and how each is now built

| # | gap | what was found | what the plan builds |
|---|---|---|---|
| **G1** | **The bar orders only while its purchasing seat is on shift.** | `restocks` returns unless the host is `on-shift` (`lib/behavior/restocks.ts:134,168`). The head-bartender seat is Mara, weekdays 06–14; Dave covers while he is on (weekdays 10–24/22, Sat 10–24, Sun 14–20) (`lounge/idea/business.yaml` `rosterSlots`). `world_state` is `reset: keep`, so a reset lands on whatever game hour it is. Uncovered: weekdays 00/01–06, Sat 01–10, Sun 01–14 — up to 13 game hours ≈ 3 real hours with no order posted. *"On the board from the first minute"* cannot hold at those hours. The owner's 11-28 ruling (*one person doing inventory, the head bartender, or dave*) is what a fix would change. | **Ruled: staged content.** The opening stock and the open orders for its short lines are installed together when the house starts with nothing (D28–D31). No room is booted and no shift has to be running; the keeper's gaps are accepted after that. |
| **G2** | **Drive step 11 cannot happen as written.** | The orders are posted `--bounty`; `job claim` on a bounty is refused (*a bounty needs no claim — just deliver*, `ContractLogic.claimImpl` :1088). An order leaves the board when it is **delivered**. | **Ruled:** step 11 is *a player delivers the top order; it leaves Play; the next moves up*. |
| **G3** | **Nothing produces "the Compact".** | The body row is `name: legislature` (`platform/content/bodies/legislature.yaml`); every floor line says *the legislature*. The transcript says *the Compact's calendar* / *You follow: the Compact*. Renaming the body rewords every floor line; a calendar name of its own is a new authored word. | **Ruled:** an authored `calendarName` on the body row (*the Compact*); the floor's lines keep *the legislature* (D8). |
| **G4** | **The broadcast's name, and who makes its program.** | A program is a runtime document (`/platform/programs/<name>`), no content row ships one, and `stream.featuredProgram` ships empty. The transcript names the same holder two ways (*— the broadcast* on a row, *the weekly broadcast* in *You follow:*). *"The broadcast always fills one row"* is false on a fresh world until somebody creates the program and its weekly entry. | **Ruled:** the program ships as content — *The weekly broadcast from the Acting PM*, its Saturday 10:00 America/Los_Angeles weekly entry, `stream.featuredProgram` set to it (D33). Its one name everywhere is the program's title (the requirements' transcript was made consistent, 2026-12-23). |
| **G5** | **Coming up's election words past the first state.** | Given: the all-vacant undated row, and that a dated vote gets *its own dated row* while the undated row *names the other two houses*. Not given: the dated row's words; the undated row's words for two houses or one; whether *Every seat is vacant.* stays once a Speaker sits. | **Ruled** as recommended: dated = the calendar entry's label; undated = *Elections for the Speakers of the …* naming the vacant houses (*all three houses* while all are); *Every seat is vacant.* only while all are (D26). |
| **G6** | **Where and how the roles say they pay.** | `job ad` prints only the ad's authored lines (the shipped ad says *"The guild itself pays nothing."*); `job apply for constable` is refused through the guild (`hiring-through-guild`); no line anywhere prints pay for an appointed seat. Given: the phrase *the rate is agreed when you're hired*. Not given: the sentences, which lines carry them, what replaces the ad's *pays nothing* line. | **Ruled:** the ad's *pays nothing* line becomes *The roles you're assigned to pay; the rate is agreed when you're hired.*; the clause *the rate is agreed when you're hired* goes on `hiring-through-guild` and `hiring-appointed-notice` (D19). |
| G7 | **The conviction build period becomes 7 real days.** | A count's ramp (`sinceS`, `conviction.buildPeriodSeconds`, Standing Act S.4 — *"seconds"*, unqualified) shares one time axis with the windows; a count cannot ramp on one clock and certify on another. Moving the floor to wall time moves the ramp: full weight after 7 real days, was 7 game days (≈ 40 real hours). | Ships at the same value, by the requirements' own rule (*the settings keep their values and now mean real seconds*). |
| G8 | **Three things on the shipped sign-in panel the design does not draw.** | The reset-policy sentence (rendered when `world.resetPolicy` is armed; `RecordApi.boot` refuses to arm without it), the came-from line (*You came from Twitch.*), and the greyed provider's tip. | Kept as shipped (*"the shipped buttons and their behavior stay"*): the reset sentence under the alpha line, the came-from line above the buttons. |
| G9 | **Unclaimed standing: format, and Prime.** | The ledger prints Fund to the cent; the design draws `0`. Twitch Prime subs sit on `twitch:prime`, an identity nobody can ever link. | Whole units, no decimals; `twitch:prime` **excluded** (it is not *"until the person who gave signs in"*). |
| G10 | **The policy drafts contradict the box in two places.** | Terms: *"Your sign-in account is not cleared by a reset"* — `users` and `account_links` are `reset: wipe`. Privacy: *"We sign you in with Google"* — Twitch and Kick sign-in ship. Both carry *"Draft — 2026-12-11. Takes effect when posted"*. | Posted as they stand plus the alpha sentence (surface decision 3); the contradictions and the Draft banner are the owner's words to change. |
| G11 | **Fund's row at the edges.** | *"$0 of about $244"* is drawn with *estimated*; step 16 says only *estimated goes* when booked. The month is *"the last complete month"*, and the books start December 2026. | Booked reads the same sentence without *estimated* (the *about* stays, whole dollars). Before the journal has an estimate or a booking for the last complete month, the costs row is absent. |

Also for the owner's eye, engineering but visible: the **fallback zone** for a real date where the reader's zone is
unknown (a wire test, an MCP agent, the record) is Pacific, from the shipped `PACIFIC_ZONE` constant the version and
the reboot lines already use (D4); and the weekly notes are capped at `press.bodyMaxLength` = 4000 characters.

## Grounding

Verified 2026-12-23 on `build/front-page` (merge base `da9035234e`). Paths under `packages/` unless rooted.

**The page today.** `client/src/components/StartScreen.tsx` (671 lines, no props, the `unauthenticated` phase in
`App.tsx:732`) renders host bar · identity + masthead · fold (chambers, `SignInPanel`, `ShowTile`) · news band · footer;
it routes `?archive|?conduct|?moderation|?terms` itself (lines 379–386, 474–478). `components/front/`: `Archive`,
`Bands` (styled parts + `FRONT_CHAMBERS` :583 and a dead `CHAMBERS` :201), `ComingUp`, `Conduct`, `Hiring`, `Latest`
(`NOTICE_LIMIT=3`), `ModerationLog`, `ShowTile`, `Terms`. `useFrontAnswer()` polls `GET /api/front` every 60 s with
`credentials: "omit"`. `/auth/status` is read **once** on mount (`App.tsx:512`); its `online` is
`ConnectionApi.getConnectionCount()` = `interactivesBySocketId.size` (every live socket, guests and character select
included). `PresenceLine` (StartScreen :307) prints it. The client has **no markdown renderer**; rich text is
`components/MmlRenderer.tsx`. The seal is inlined in `components/frame/Seal.tsx` from
`docs/design/brand/saxonberg-seal.svg`. Fonts are self-hosted (`public/fonts/`: Spectral 500/600, Public Sans, Plex
Mono) through `styles/GlobalFonts.ts`; no runtime font request may be added (`globalFonts.test.tsx`).

**The front read.** `server/src/backend/FrontRoutes.ts`: `GET /api/front` fans out to `masthead`
(`CompactApi.publicFaceOfOffice`, carries `acting`), `show`, `events` (`PressApi.comingUp` + `StreamApi.comingUp`,
`EVENTS_LIMIT = 4`), `links`, `hiring` (`EmploymentApi.frontHiring`), `capitalHouse` (`FloorApi.houseFigures('capital')`,
which scans every `User`). Each slice has a 4000 ms budget and a 15 s memo and is absent alone; every row is projected
onto a frozen wire type (`types/src/index.ts:4195–4303`). `FrontRoutes.answer(query, { nowMs, memo })` takes its
instant; `GET /auth/test-front?now=<ms>` stages it. `GET /api/front/terms` serves the capital terms.

**Sign-in.** Providers are `<a href={SERVER_URL + p.href}>` — a full navigation (StartScreen :527–543).
`services/auth/AuthRoutes.ts`: `/auth/{google,twitch,kick}` and callbacks; `finishSignIn` (:89) redirects to
`${CLIENT_URL}/?auth=success&via=<provider>`. `backend/Application.ts:468 findOrCreateUserFromProvider` mints the
account at :490 (`new User(); await user.save()`). `mud/lib/identity/User.ts` persists `playerIds` and
`compactPlayerId` only. The guest door is `POST /auth/guest` (`GuestAuthRoutes.ts:40`) — an `anon:<id>` session, **no
`User` row**. `Login.enter` (`mud/platform/idea/Login.ts:207`) branches ban → char-gen → roster after :261.
`client/src/services/arrival.ts` keeps `?ad=` in `sessionStorage` through the round trip and sends `job ad <path>` on
first entry; `?watch=` already rides `play … --watch` / `embody confirm --watch`. One carrier iframe
(`embed/StreamPlayer.tsx`) is mounted above the phase switch, so it survives a phase change but not a navigation.
Test sign-in: `POST /auth/test-login` (`TestAuthRoutes.ts:97` → `TestHooks.authenticate` → the same
`findOrCreateUserFromProvider`).

**No account-deletion path ships.** The only code that removes an account is
`TestHarnessLogic.purgeTestLitter` (`mud/platform/idea/api/TestHarnessLogic.ts:1605–1692`), test-scoped: vacate
offices and group seats, return titles, `EmploymentApi.vacate`, destruct each body and what it carries, retire every
balance to the reserve, `PersistApi.whenQuiet`, delete `PER_PLAYER_ROWS`, the `User`, its `account_links`. The
append-only ledgers are never touched.

**The floor's clock.** One private `FloorLogic.nowS()` (`platform/idea/api/FloorLogic.ts:3108`,
`WorldClockApi.getNow().value`), one `VoteLogic.nowS()` (:665, used at :397 `sinceS`, :458 the count's `atS`, :622
`isDue`), one wake `FloorLogic.arm()` (:1991, `WorldClockApi.at`, tag `floor-wake:<body>`), one formatter
`dateWords(atS, withHour)` (:3099, the game calendar) with 22 callers. `BillLedger`, `ElectionLedger`, `HouseCount`
and `Delegations` are pure over a caller's `nowS`. Only `FloorLogic` asks `VoteApi` for a timed or standing-counted
vote (the court and the show's polls end by an act). Every floor time leaves the server as **words**: the view types
(`DocketBill.filed/pmUntil`, `BillVersionLine.filed`, `HouseCertificationView`, `PrimeMinisterView`,
`ChamberView`, `ClosingFigures.certifies`, `ElectionView` `closed/until/seated/seatedDay/attested.at`) are `string`,
pushed unchanged to the Govern screen (`platform/idea/source/FloorSource.ts`) and interpolated into 17 reason rows
under `content/platform/content/reasons/floor/{chamber,election,pm}/`. The `told` notices and the crawl rows carry no
date. `packages/mcp` has no floor read. Windows: `content/platform/content/settings/social/legislature.yaml`
(second lapse 14 d, floor lapse 60 d, veto 7 d, certify 3 d, speaker vote 7 d) and per-body `rule:` overrides
(`lib/governance/Body.ts` `BodyRuleData`). No `compact-law` text names a floor window in game days; Interpretation
Act 4.1 already reads *"a day, unqualified, is a day of the real world"*. Tests that stage the floor by the game
clock: `wire/tests/floor.dirty.wire.test.ts` (12 jumps), `floor-bodies.dirty` (6), `floor.soak.dirty` (4),
`standing-make-play.dirty` (2); four unit files spy on `nowS`.

**No wall-clock seam exists** (no `wallNow`, no wrapper). `ScheduleApi.schedule(delayMs, fn, opts)` is the
sanctioned Node timer (chains past 24.8 days); `AppLogic.ts:863` (the reboot) already fires at a wall instant
through it. `WorldClockApi.toRealSeconds` / `toGameSeconds` convert spans. The only wall formatters are private
(`AppLogic.clockWords/momentWords`, Pacific via `lib/update/BuildVersion.PACIFIC_ZONE`;
`CalendarEntry.wallInWords`). The client never sends its time zone; it formats instants itself
(`lib/stream/showTime.ts`). MML has a closed tag set (`mud/api/mml/tags.ts`); `quantity` is the tag whose children
are the server's own words (flatten emits children verbatim) and whose attribute the client may re-render.

**Calendar.** `lib/calendar/{Agenda,Calendar,CalendarEntry}.ts`; `CalendarMixin` composes on `Avatar` only, persists
`calendarEntries` on the body's snapshot, and has **no fork slice**. `--as` resolves in
`cmd/social/gathering/calendar/CalendarControllerBase.ts:58`: under `/platform/programs/` → a program
(`StreamApi.programCalendar`), else an organization (`PressApi.calendarOf`, `calendar-no-holder`). Rows:
`content/platform/content/reasons/calendar/`. `FloorApi.elections(inBody?)` is Public and answers every seat's
`ElectionView`; reads pass `AccessApi.mayRead(body path)`. Bodies: `/compact/legislature` (three houses) and
`/guild/moderators` (one). `forum follow` on this branch stores a bit on `SubjectSubscriberMixin`; on
`origin/build/forums` (!916, unmerged) it files a `follow` document per follower and prints *"You follow {{ board }}."*.

**Fund.** A minted gift is a `standing_ledger` line keyed on the platform identity
(`StandingLogic.recordImpl` :529); minting never asks whether the identity is linked. Ownership is
`LedgerFold.answers: Map<holder, subject | null>` (`platform/idea/standings/LedgerStandings.ts:72–110`), set at four
sites (`writeLine` :336, `recomputeImpl` :2775, `accountChangedImpl` :2797, `stakesImpl` :2587); a link or unlink
calls `StandingApi.accountChanged` (`Application.ts:636`). **Nothing totals the null-answered holders.** A held gift
carries no units. Staging: `POST /auth/test-twitch {op:'support'}` and `test-login`'s `linked:`.

**Books.** Nothing exists. The precedent for a generated file the game reads once is
`platform/idea/catalogue/AuthorshipProjection.ts` (`SourceTreeApi.readJsonResource(import.meta.url, …)`, a
diagnostic when absent); for authored-source → generated → lint, `gen:schema` / `lint:schema`
(`server/scripts/gen-schema.ts`, `check-schema-docs.ts`). `.dockerignore` excludes `docs`. `DeployNeed` reads any
path outside its table as **restart**.

**Play.** `ContractApi.openGigsOn(boardPath)` → `ContractRecord.findLiveByBoard` (two indexed `{boardPath}` finds,
open + claimed). A category supply gig stores `clause.condition = { item: { kind: 'category', category, unit }, count,
destinationPath }`, `rewardMinor`, `origin` (the supplier's room), the issuer business — **no exemplar, no piece
count**. ⚠ **A board's identity is its template path, and the bar's board is the haulage kind's own row**
(`/trade/haulage/thing/works-board`), shared with the Eternal City carrier and every test-fixture yard; the receiving
bench likewise. `restocks.order()` (:470–545) prices `pieces × price + carriage`; `pieceAt` is private to the brain.
⚠ **Suspected defect (read, not run):** a count line whose exemplar is a non-stackable package (limes by the bag)
posts `supply <shortfall-in-limes> <bag row>` — 48 bags asked, 5 paid for.

**The bar.** `class: /world/lounge/place/Bar` (`server/src/mud/world/lounge/place/Bar.ts`, `extends Hall` — not
persistable), `extends: /trade/hospitality/place/bar`. The back-bar is `BarStation extends Station`
(`trade-hospitality/src/thing/BarStation.ts`), the ice bin a `Flask`; neither is persistable. ⚠ **So the rail is NOT
kept across a restart** — `Container.isKept()` needs a Persistable host in the chain; the row's header comment
(*"persists as chattel of the business across a reboot"*) is false. The pack boots only the Business
(`panterasbox-lounge/pack.yaml:21`); the bar room loads only when the lounge Warren designates a host or somebody
walks in, so with nobody inside the head bartender is not live and the roster tick logs *"is not live"*
(`EmploymentLogic.tickBusiness` :2880 fetches a hand only when its station is already standing). That, with the shift gaps (G1), is
why a fresh boot posted nothing. The house's **opening advance** is the shipped shape for *content installed once
when a house starts with nothing*: `ContractLogic` :1986–2030, lent from `operatingAccountOfImpl`
(`EmploymentLogic.ts:2109`) when the account has no ledger rows, idempotent on the open `opening` rung. `lint:boot-entries` allows 68 entries; **67 are used**. `restoreOrSeed`
(`PersistableLogic.ts:1949`) is the shipped *seed once when there is no record* shape, applied automatically to a
`props:` entry that is Persistable + Container and not a singleton (`Template.ts:809`). A prop cannot state its
contents inline; a stocked shelf is a row with `props:` of its own. A drink needs every input on the rail
(`CraftingLogic` :3477: `insufficient-input`, `no-glass`); the glass rack reseeds 64 glasses each boot.

**Make.** `EmploymentLogic.frontHiring` (:4540) — `paid: wageRate > 0`. The three seats (`constable`,
`moderator`, `floor-deputy`) are `wageRate: 0`, `hiring: members`, in
`platform/content/compact/executive/organization/constabulary.yaml`,
`saxonberg/content/world/saxonberg/post/idea/saxonberg-post.yaml`,
`platform/content/compact/legislature/organization/sergeant-at-arms.yaml`. `Position` has `wageRate` (absent = 0)
and `compensation?: { basis: time | per-settlement | share-of-flow, rate?, share? }`
(`lib/employment/Compensation.ts:27`); `payPhrase()` is `''` for an unpaid seat. No per-holder rate exists anywhere;
`settleShiftWageImpl` pays only a `time` basis on a `Business`.

**Press.** `backend/PressRoutes.ts`: anonymous `GET /api/press/releases?limit=` (`PressApi.pressRoom`, max 50) and
`/api/press/public`. **No single-release read**; `releaseId` is a stable uuid. `press post --kind changelog --as
<org>` ships; `tools/release-notes <week>` drafts; `docs/releases/` does not exist. Programs and declared documents
survive the nightly reset.

**Resets (P6).** `holder_snapshots`, `contracts`, `users`, `account_links`, `office_holders`: wipe.
`standing_ledger`, `world_state`, `app_settings`: keep. `documents`: wipe-except rows without `wipedWithAccounts`.

**In flight.** build-1 forums !916 (press row rendering, `forum follow`, `Avatar.enter`); build-4 sanitation !918
(two par lines and a seat in the bar's `business.yaml`, `Avatar.enter`). Merge master before W5 and W7 if either has
landed.

## ⭐⭐ New substrate

Every entry: its ledger row or *genuinely new* · P10 metadata-is-a-document · P11 no caller branches on the
destination · P12 no synonym · P13 on the host whose sentence it fits.

| # | item | ledger / search | P10 | P11 | P12 | P13 |
|---|---|---|---|---|---|---|
| S1 | `WorldClockApi.wallNowMs()` + test-only `advanceWall(ms)` | *genuinely new* — grepped `wallNow\|WallClock\|setWallNow`, none; 40+ bare `Date.now()` | n/a | n/a | not `getNow` (game) | the Api that already converts game ↔ real spans; logged C6 |
| S2 | MML tag `when` + `Mml.when(atMs, form, words)` | generalizes `quantity` (a server fact the client re-renders; children are the failsafe) | n/a | the client decides, inside the renderer | no time tag exists | `api/mml` |
| S3 | wire type `FloorWhen { at: number; words: string }` | replaces `string` on the floor views' time fields | n/a | n/a | n/a | `@saxonberg/types`, beside the views |
| S4 | `FloorApi.calendarOf(bodyPath)` | slate row *an event's date*; derived from the shipped election record | derived, nothing stored | n/a | not `elections()` — dated rows for calendars, no candidates | the floor owns elections (P34) |
| S5 | `CalendarMixin`: `followCalendar` · `unfollowCalendar` · `calendarFollows(defaults)`; fields `calendarFollowed`, `calendarUnfollowed`; a fork slice | personal-calendar-slate § *The public calendar* 3 | fields on the body's record | n/a | n/a | *"how a body holds its calendar"* |
| S6 | `ContractApi.frontOrders(boardPath, limit)` → **D81**: `ContractApi.frontGoods(limit)` (every house) + `EmploymentApi.frontGigs(limit)` | slate row *open gigs world-wide* → narrowed to one board | n/a | n/a | not `openGigsOn` (records, any reader) — a ranked, worded, public projection | the contract logic owns the board's gigs |
| S7 | `StandingApi.unclaimedFund()` + `LedgerFold.setAnswer()` / `unclaimed` | *genuinely new* (grounding) | derived in the fold | n/a | n/a | the fold owns ownership |
| S8 | `BooksProjection` (catalogue singleton) + `AppApi.books(nowMs)` | budget-slate architecture; `AuthorshipProjection` shape | generated data read by path, not an Idea with rows | n/a | n/a | `AppApi` already answers the instance's own facts (`version`) |
| S9 | `books/` journal + `gen:books` / `lint:books` scripts; skills `books`, `notes`; `docs/releases/` | budget-slate; `gen:schema` precedent | n/a | n/a | n/a | scripts + skills |
| S10 | `User.over13`; `PlayerApi.closeAccounts(…)` (the purge's per-account core, moved) | slate row *which character speaks for an account* (a field on the account's record) | a field on the account's own row | n/a | the purge calls it — one closing sequence | accounts are `User`'s; closing is `PlayerLogic`'s |
| S11 | `PressApi.publicRelease(id)`; routes `GET /api/press/release/:id`, `GET /api/front/policy/:name`, `POST /auth/age` | slate rows *the archive*, *the anonymous front read* | n/a | n/a | not `pressRoom` (a list) | press / front / auth routes |
| S12 | `Compensation` basis `negotiated` | reuses `Position.compensation` | authored data | n/a | n/a | the seat's own pay field |
| S13 | `KeptBarStation`, `KeptIceBin` (trade-hospitality); lounge rows: its own board, bench, stocked back-bar, ice bin. **No boot entry** (the list stays at 67) | `Kept<Base>` naming (`KeptGardenBed`); `restoreOrSeed` | rows | n/a | n/a | the pack whose stations they are |
| S16 | `Business.openingOrders` (authored) + `ContractLogic`'s opening-orders install beside the opening advance; `ConsignmentShelf.pieceFor(line)` and `Business.supplyCounter()` (the brain's private pricing, moved onto the objects that own it) | generalizes the **opening advance** (same trigger, same once-test); slate row *goods a house wants* | authored on the house's row | the counter answers its own price | not a second `job post` — the same gig, the same escrow, posted by the house instead of a hand | the house owns its opening state; the counter owns its prices |
| S17 | `Body` `calendarName` (authored, optional) | G3 ruling | a field on the body document | n/a | n/a | the body row |
| S18 | the broadcast's `program` document shipped by the saxonberg pack; `stream.featuredProgram` set | G4 ruling; content-packs' document contribution | a document | n/a | n/a | the instance's pack |
| S14 | front wire types `FrontPlay`, `FrontFund`, `FrontNotice`; `FrontResponse.inside/play/fund`; `FrontEvent.undated` | slate row *the anonymous front read* | n/a | n/a | n/a | `@saxonberg/types` |
| S15 | ~~setting `front.playBoard`~~ (retired, D81) | requirements § Defaults | settings row | n/a | n/a | `front.*` |

No new Api class, logic singleton, mixin, hook, registry, document kind, collection, module category or event (P17:
none added — the page polls, the Govern screen's existing poke carries the floor).

**Reuse ledger rows this build adds** (to be appended to front-page-slate § Reuse ledger at the sweep):

| concept | what already does it | reuse / generalize |
|---|---|---|
| a real instant a reader sees in their own zone | the client's `formatShowTime`; MML `quantity` | generalize: the `when` tag |
| the floor's "now" | `FloorLogic.nowS` / `VoteLogic.nowS` on the game clock | replace the source; ledgers untouched |
| a body's dated events | the floor's election record | derive on read (`calendarOf`) |
| following something | `forum follow` (`SubjectSubscriberMixin`; a `follow` kind on !916) | deliberate divergence (C5) |
| one board's open orders | `ContractApi.openGigsOn`; the crawl's `ticker-work` | new projection beside it |
| Fund standing nobody owns | `LedgerFold.answers` null entries | new total in the fold |
| removing an account | `TestHarnessLogic.purgeTestLitter` | move the per-account core to `PlayerLogic` |
| goods a place keeps | `restoreOrSeed`, `Kept<Base>` | reuse: a kept shelf row |
| a generated file the game reads | `AuthorshipProjection`, `gen:schema`/`lint:schema` | reuse both shapes |
| a seat's pay | `Position.compensation` | one more basis |

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | gate | P34 whose state | P35 what keeps it current | P36 cost |
|---|---|---|---|---|
| `WorldClockApi.wallNowMs(): number` | Public (a clock) | the process clock | n/a | O(1) |
| `WorldClockApi.advanceWall(ms)` | `@TestOnly` as `advance` is; reached by `TestHarnessApi.advanceWallClock` | — | — | — |
| `FloorApi.calendarOf(bodyPath): Promise<BodyCalendarRow[] \| Refusal>` | Public. ⚠ B6: returns seat names, a phase word and instants only — never a candidate, a count or a member; answered for any reader **without** `mayRead` (requirements: anyone may follow any body's calendar), `no-such-body` for a path that is not a body | the body's elections — the floor's | the floor's own reconcile (every `FloorApi` call reconciles first); an election event is the write | one body's open elections (≤ its houses) |
| `ContractApi.frontOrders(boardPath, limit): Promise<FrontPlay \| null>` | Public; `null` for a board with an `audience` (B6: members-only gigs never leave) | the board's gigs — contract logic | the gig's own state write (post, settle, expire); read through the indexed `{boardPath}` finds | the board's live gigs, not the world |
| `StandingApi.unclaimedFund(): number` | Public: one number, no holder | the fold's ownership map | `LedgerFold.setAnswer` — a minted line folding, a link/unlink re-answering, a refold | the unclaimed holders only |
| `AppApi.books(nowMs): FrontFundCosts \| null` | Public | the journal's export | a merged journal → restart (DeployNeed's fail-closed row) | O(months), read once |
| `PressApi.publicRelease(releaseId): Promise<PublicReleaseRow \| null>` | Public; **public-reach releases only**, decided in `PressLogic` exactly as `publicArchive` decides it (B6) | the release's feed | the release document | one document read by id |
| `PlayerApi.closeAccounts(accounts, reason)` | `AnyOf(FromModule TestHarnessLogic, NetworkBoundary)` — never authored code | — (a write) | — | per account |
| `EmploymentApi.frontHiring()` | unchanged | — | — | — (its `paid` rule changes, D19) |

P24 (narrowest write): `User.over13` is set by one setter on the account in hand, saved with the account; the age
route writes one field of the **session's own** account. `closeAccounts` is callable only from the boundary and
the test harness.

### Mixin methods — `CalendarMixin` (hosts: `Avatar` and its family; every one means it)

`followCalendar(path)`, `unfollowCalendar(path)` (each `@Final`, the body's own act, returning whether anything
changed), `calendarFollows(defaults: readonly string[]): string[]` (defaults − unfollowed ∪ followed, in that
order), `forkSlice_Calendar()` / `mergeSlice_Calendar()` carrying the two follow lists only (not entries — the
slate's open question stays open). Six members and two fields for one concern on a mixin that already owns it: no
new mixin (P21 not reached).

### Protocols / interfaces

None new. `CalendarKeeping` gains the three methods.

### Value classes

`BodyCalendarRow` (call-shape type on `FloorApi`): `{ label, phase: 'nominations' | 'vote', openedAtMs?, closesAtMs?
}`. `FloorWhen` (wire). `Compensation` gains a basis. No new class.

### Documents, kinds and catalogues

None. `BooksProjection` is a catalogue-folder singleton over one generated file (the `AuthorshipProjection`
precedent — generated data read by path, P10).

### Fields

| field | host | collection · reset | empty on |
|---|---|---|---|
| `over13: boolean` | `User` | `users` · wipe | no row made after the build |
| `calendarFollowed: string[]`, `calendarUnfollowed: string[]` | `CalendarMixin` (the body) | `holder_snapshots` · wipe (a reset returns everyone to the defaults — the same night their account goes) | most bodies (deviations only) — authored-by-the-player data, not a capability |
| `compensation.basis: negotiated` | three seat rows | content | every other seat (authored data, P2's carve-out) |
| `openingOrders: [{ category, pieces }]` | the `Business` row | content | every house but Dave's Bar (authored data, beside `openingAdvance`, which is also this house's alone) |
| `calendarName` | the body row | content | bodies that take *the <name>* (the Guild) |
| `closesAtS`, `sinceS`, every event `atS` | votes, ballots, floor events | `documents`, `ballots` | unchanged names, **new meaning: wall seconds** (D2) |

No field depends on a collection with a different reset rule: follows name paths, not records; `over13` dies with
its account.

### Retired

`FrontCapitalHouse`, `FrontResponse.capitalHouse`, the `capitalHouse` slice, `capitalHouseLine` (+ its test);
`FrontLinks.privacy`, `AppSettingKeys.frontPrivacyUrl`, the `front.privacyUrl` row; `AuthStatusResponse.online`
(the count moves to the anonymous read — one door, D21); `FRONT_CHAMBERS`, the dead `CHAMBERS`, `front/Hiring.tsx`,
`front/ShowTile.tsx`'s offline tile, `PresenceLine`'s zero and "kept" copy; `FloorLogic.dateWords`' game-calendar
body; `EVENTS_LIMIT = 4`; the bar row's false header sentence; `restocks.ts`'s private `pieceAt` / `counterOf` / `pieceHolds` (moved, S16). `FloorApi.houseFigures` stays (the Govern screen).

### The command layer

| sheet row | view | controller | notes |
|---|---|---|---|
| `calendar follow <path>` | `calendar.yaml` + subcommand `follow` (arg `path`) | `CalendarFollowController` | resolves the holder through the base's one resolver; the mixin decides *already* |
| `calendar unfollow <path>` | subcommand `unfollow` | `CalendarUnfollowController` | the mixin decides *don't follow* |
| `calendar` | unchanged view | `CalendarController` | merges followed holders' next occurrences; rows pick the words |
| `calendar --as <body>` | unchanged option | `CalendarControllerBase.holderOf` gains the body kind; `CalendarAddController` / `Delete` refuse it with the body's own reason | |

New rows under `reasons/calendar/`: `calendar-followed`, `calendar-already-followed`, `calendar-not-followable`,
`calendar-unfollowed`, `calendar-not-following`, `calendar-follows`, `calendar-holder-head`, `calendar-body-vote`,
`calendar-body-nominations`, `calendar-derived` — each the transcript's line **word for word** (B5), the holder's
name a fact. `calendar-entry-in` gains the `— whose` suffix fact. The help text in `calendar.yaml` gains the two
subcommands (`lint:view-keys`, `lint:command-views`, `lint:one-word` apply).

`testharness wall-advance <dur>` — a test-world tool (the `clock-advance` precedent), not on the command sheet
because it exists only in a test world; it is the staged tool steps 26–28 owe.

### Names

`when` (no MML tag, no verb of that name) · `wall-advance` (beside `clock-advance`) · `calendarOf` (matches
`PressApi.calendarOf`) · `frontOrders` (beside `frontHiring`, `frontListing`) · `unclaimedFund` (the banking
"unclaimed property" is `EstateState`, no collision in `StandingApi`) · `books` (no `books` verb, Api or kind;
`house`'s "books" is prose) · `negotiated` · `KeptBarStation` / `KeptIceBin` (`Kept<Base>`) · American spelling
throughout.

## ⭐⭐ A shared mechanism changed — the census

**1. The floor's clock (game → wall).** Every reader, each with a drive step:

| consumer | reads | step |
|---|---|---|
| `election`, `election vote` lines | `until`, `closed` | 26 |
| `bill`, `docket` — the PM's window, lapses, `filed` | `pmUntil`, `filed`, `days` | 28 |
| `chamber` — carried, deadline, held since, Speaker since | `ChamberView` | 28 (the certify window on the way) |
| the count's ramp (`sinceS`, the build period) | `HouseCount` | 26 (a staged position certifies after a wall jump, not a game jump) |
| the Govern screen | `FloorSnapshot` strings → `FloorWhen` | the walk (W8) |
| the crawl's elected / certified lines, the `told` notices | dateless — fire at the wall instant | 27 (the seating's crawl line) |
| the body's calendar, followers' `calendar`, Coming up | `calendarOf` | 25, 26, 29 |
| the Moderators' Guild (second body, own `rule:`) | same code | 29 |
| `standing-make-play.dirty` (2 game jumps for a floor count) | the ramp | its own file, converted in W1 |
| the soak file `floor.soak.dirty` | real windows | S1 (rewritten to wall days) |
| the court, the show's polls | **do not read it** (no `closesAtS`, no standing count) | none — stated, not driven |

**2. Sign-in** (popup + the age flag): every door that mints or resumes a session — Google, Twitch, Kick, the link
routes (unchanged), the guest door, `test-login`, `test-return`, an access token's socket (no account minted) —
steps 4–8, 14, 22; `e2e/tests/{auth,guest,arrival,stream-arrival-walk}.spec.ts` are re-run in W7.

**3. The bar's back-bar changes where things live** (a kept row replacing the hospitality kind's prop): the walks
over the old home — `restocks` (`fixtureKeyword(home, shelfPath)` matches by template path → the duty's `shelf:`
names the lounge row), `Business.stockSheetFor` (perception over the room: unchanged), `CommerceMenu.orderPlanFor`
(reachable inputs: unchanged), the room's `props:` that place things **on** the back-bar every boot (the dressings,
the tablet, the menu, the mugs → they move into the kept row's own `props:`, or each restart duplicates them),
`lint:shopfronts`, `lint:counters`. Steps 10, 10a.

**3a. Posting a supply order gains a second caller** (the house's opening install beside the keeper's beat): both
price through `counter.pieceFor`; `restocks`' `pendingKinds` must see a staged order as already on the board (same
board, same bench, same category) or the keeper's first beat doubles it. Steps 10, 10a.

**4. The bar's own board and bench** (identity change): `restocks` config, the crawl (`gatherCrawl` walks Warren
members and never saw this board — unchanged), `job` verbs bound to the board in reach. Steps 10–12.

**5. `FrontResponse`**: `StartScreen`, `front/*`, `FrontRoutes.test.ts`, `front-page-sources.dirty.wire.test.ts`,
`capital-faucet.dirty`, `stream-arrival.wire`, five e2e specs. All rewritten or re-run in W4/W7.

**P20** (a value moved off a row): none. **P26** (moved files): the lounge's board/bench/back-bar paths — grep
`works-board`, `receiving-bench`, `back-bar` across `packages/content`, `packages/wire/tests`, `e2e/` before W5
commits; tests that build those paths from pieces are read through the row, not the literal.

**P28** (producers of a state): *an account exists unmarked* — producers are `findOrCreateUserFromProvider`
(every provider and `test-login`) and nothing else; each is covered by D13.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Wall instants: the client's `formatShowTime`, `WallTime`, three private server
  formatters. Follows: forum follow. A projection of one board: the crawl's work line. A generated table: schema,
  authorship, laws. Account removal: the test purge. Kept goods: the persistence spine.
- **C2 — unifying or adding a head.** *Replaces*, deleted in this build: `capitalHouse` slice, `front.privacyUrl`,
  `/auth/status.online`, the game-calendar `dateWords`, `FRONT_CHAMBERS`, `Hiring.tsx`. Survivors: the three private
  wall formatters in `AppLogic` / `ProgramControllerBase` — W1 routes all through the one formatter the `when` tag
  uses, or lists the one that cannot move. The purge's own closing code is **moved**, not copied. The `gen:*` family
  gains a fourth member (`gen:books`): the family is one pattern with different sources, not four heads of one
  concept — no fold.
- **C3 — generic names.** `books` is the owner's word (budget-slate). Nothing named *state / record / data*.
- **C4 — look-alikes.** (a) `ContractApi.frontOrders` and the crawl's `ticker-work` both word a gig — different
  approved sentences; logged C6. (b) `calendar follow` and `forum follow`. (c) `BooksProjection` beside
  `AuthorshipProjection` — intended twins.
- **C5 — deliberate divergence.** Calendar follows are two lists on the follower, not !916's `follow` document:
  nothing ever asks *who follows this calendar* (no ping, no push), a default must be un-followable (a negative the
  document does not model), and depending on an unmerged kind is a collision.
- **C6 — fault lines** (api-normalization-slate Part 8, appended at the sweep): one follow substrate once !916
  lands; a public *calendar by path* resolver (three holders, resolved in a controller base today); `wallNowMs` on
  `WorldClockApi` (a real-time read on the game clock's Api); one gig-wording function; `/trade/haulage/thing/
  works-board` shared as an identity by every other venue.

## Plan-level decisions

**The floor in wall time**

- **D1 — one wall-now door.** `WorldClockApi.wallNowMs()` = `Date.now()` + a test-only offset, memory only.
  `FloorLogic.nowS()` and `VoteLogic.nowS()` return `wallNowMs() / 1000`. Nothing else in those files changes its
  arithmetic: the ledgers were always clock-agnostic. *Why here:* the Api already owns game ↔ real conversion and
  the test-only jump; a new Api for one read fails P1.
- **D2 — field names stay, meaning changes, no shim (P22).** `closesAtS`, `sinceS`, `atS` now hold wall seconds.
  Stored floor documents and ballots written in game seconds would read as 1970 and lapse at once: the deploy
  **clears the bodies' `bills/`, `elections/` and their votes** (`deploy/needs/build-front-page.yaml`, `need: reset`,
  and a line on the MR). Vote `openedAt`/`closedAt` were already wall.
- **D3 — the wake is a hint; the read is the truth.** `arm()` replaces `WorldClockApi.at` with
  `ScheduleApi.schedule((nextS × 1000) − wallNowMs(), reconcile, { system: 'floor' })`, one handle per body, replaced
  on each arm, lost at a restart (the first read re-arms, as today — P32: nothing else is in memory). This is not the
  wall-clock scheduler calendar.md forbids: nothing is persisted, nothing pings, and a deadline that passes with the
  server down acts at the first read (the requirements' own words). Precedent: the reboot (`AppLogic.ts:863`). The
  game-clock alternative (`WorldClockApi.at` at a converted instant) was rejected: it fires late whenever the world
  clock is paused and early on any jump. ⚠ A staged wall jump does not move a Node timer — the drive reads after it.
- **D4 — one formatter, the reader's zone by tag.** `Mml.when(atMs, form, words)` emits
  `<when at="…" form="civic|entry">words</when>`; `words` are the server's rendering in the fallback zone
  (`PACIFIC_ZONE`), so flatten, the record, MCP and wire read plain text. `MmlRenderer` re-renders `at` in the
  browser's zone. Forms: `civic` — *Tue Jan 12, 6:00 PM* (the floor); `entry` — *Tue 2027-01-12 18:00
  America/Los_Angeles* (calendar lines). The server never learns a reader's zone. `when` is **not** an inert tag (a
  player may not write one — it is a claim on the server's authority, as `quantity` is). The server-side formatter
  is a static on `Mml` beside the builder; the client's is `lib/stream/showTime.ts`'s neighbor.
- **D5 — views carry `FloorWhen`.** Each floor view's time `string` becomes `{ at, words }`; rows receive
  `Mml.when(...)` built from it; `floorWords.ts` formats `at`. The compiler finds every site. `days` (relative)
  stays a number of **real** days.
- **D6 — the windows' rows.** `legislature.yaml`'s comments (*"14 days of game time"*) and `conviction.yaml`'s say
  real time; values unchanged. No law text changes (grounding). Standing Act S.4 is the owner's (G7).
- **D7 — the staged tool.** `TestHarnessApi.advanceWallClock(seconds)` (+ `testharness wall-advance <dur>`, and
  `POST /auth/test-clock { wall }`), refused outside a test world exactly as `advanceClock` is; **no day cap** — a
  wall jump replays nothing. `advanceWorldClock` stays for step 27's first half.

**The public calendar**

- **D8 — a body's calendar is `FloorApi.calendarOf`,** built from the same election phases `elections()` reads:
  `nominations` → an undated row; `voting` → a row with `openedAtMs`/`closesAtMs`; `seated`/`held` → nothing. Three
  consumers (the verb's `--as`, a follower's merged view, Coming up) read the one projection. A calendar is named by
  `body.getCalendarName()` — the authored `calendarName` (*the Compact*), else *the <name>* (G3); every floor line
  keeps `getName()`.
- **D9 — follows are deviations.** Effective follows = defaults − `calendarUnfollowed` ∪ `calendarFollowed`,
  computed at the read; the defaults are `press.frontPage`'s publishers, `/compact/legislature` (`DEFAULT_BODY`) and
  `stream.featuredProgram` — the same three reads Coming up makes. So *applied at the first read* and *a newly
  stocked publisher is followed unless unfollowed before* need no event and no migration.
- **D10 — P13.** `CalendarMixin` is Avatar-only by shipped design; the requirements' *Who carries it* rules that an
  NPC follows nothing. A shade and a wire body read the body's follows through the new fork slice (not merged back).
- **D11 — a followed row is never copied.** The merged view asks each followed holder for its next occurrences at
  read time (≤ the follow count, each a keyed read); the body's dated rows become entries with label
  *<seat> — the vote closes*.

**The age question, the account, the popup**

- **D12 — the client gate is local.** `services/age.ts` (pure): months = (y_now − y) × 12 + m_now − m; **13 or
  older iff months > 156** (the design's arithmetic — born this month 13 years ago is 156, refused). Under 13 writes
  `localStorage` `saxonberg.age = "under"` and nothing is sent; 13+ writes `"ok"` so a return is not asked again
  (step 7). The refusal state has no control that leaves it.
- **D13 — no account is minted unmarked.** The provider start route accepts `?over13=1[&popup=1]` and keeps both on
  the session; the callback passes `over13` to `findOrCreateUserFromProvider`, which sets `user.over13 = true`
  before the first `save()`. With no flag and no existing link it mints **nothing** and returns
  `?auth=age` — the page asks, then starts the provider again. An existing unmarked account signing in with the flag
  is marked then. `test-login` marks by default; `{ over13: false }` stages step 8's older account.
- **D14 — the older account.** `/auth/status` gains `ageAsked: boolean` for a signed-in session. The client shows
  the age panel before connecting the socket when it is false. 13+ → `POST /auth/age` (marks the session's own
  account). Under 13 → `POST /auth/age { under: true }` → `PlayerApi.closeAccounts([account], 'under-13')`, the
  session destroyed, the browser's refusal set. `Login.enter` also refuses to present a roster for an unmarked
  account (the server-side half; a typed `Refusal`, P3).
- **D15 — closing an account is the purge's own sequence, moved.** `PlayerLogic.closeAccounts` takes the phases
  verbatim (offices, group seats, titles, bodies and what they carry, balances retired, per-player rows, the `User`,
  its links; ledgers untouched); `purgeTestLitter` keeps only its selection and its scaffold sweep and calls it. A
  connected body is disconnected first rather than skipped.
- **D16 — popup.** `window.open(start URL + popup=1, "sx-signin", …)`; `finishSignIn` keeps the same redirect plus
  `&popup=1`; the client, loaded in the popup with that flag and an `opener`, posts `{ type: "sx-auth", result, via }`
  to the opener (same origin, origin checked) and closes. The opener re-reads `/auth/status` on the message or on
  the popup closing, and moves phase without a navigation — the one mounted player keeps playing. `window.open`
  returning `null` falls back to today's redirect.
- **D17 — follow-ups.** `arrival.ts` gains one intent slot beside the ad: *Apply inside* stores the guild ad's path
  (shipped), *Continue watching inside* sets the arrival's `watch` to the playing program (the shipped `--watch`
  path then plays it inside). *Claim yours* and *Take an order* land normally.

**The reads behind the page**

- **D18 — Play.** `front.playBoard` names a board path. `frontOrders` reads its live gigs, keeps open supply
  orders, ranks by `rewardMinor` descending, returns the top `limit` with `total`, and `buyer` (the issuer's name
  when every shown order shares one). **The words** (*Ale, a keg*): the category capitalized, then the count of
  pieces in words — pieces = ⌈count ÷ what one piece of the issuer's par line's exemplar holds⌉, the piece's noun
  from the exemplar row's presentation. The piece arithmetic moves out of the brain onto `ParLine`
  (`piecesFor(shortfall, holds)`), so the brain and the page compute it once the same way. The carriage figure in
  Play's sentence (*3z a run*) is the issuer's purchasing duty's `reward`, read from the Business — never a literal.
  P36: cost is the board's live gigs plus three row reads.
- **D19 — Make.** `paid` = `wageRate > 0 ∨ compensation` set. The three seats gain
  `compensation: { basis: negotiated }`; `payPhrase()` answers the negotiated words from a reason row. `negotiated`
  settles nothing automatically (`settleShiftWageImpl` already returns for any basis but `time`). The page shows
  open = `of − filled` and no pay. **Words (G6, verbatim):** the guild ad's line *"The guild itself pays nothing."*
  becomes *The roles you're assigned to pay; the rate is agreed when you're hired.*; `hiring-through-guild` and
  `hiring-appointed-notice` each gain the clause *the rate is agreed when you're hired*, printed only when the seat's
  basis is `negotiated` (a fact the row tests).
- **D20 — Fund.** `unclaimedFund()` sums the weighted Fund units of `fold.unclaimed` — the holders `setAnswer` saw
  answered `null` whose service is a platform a person can link (not `twitch:prime`, `charter:match`, `git:`). All
  four `answers.set` sites go through `setAnswer`. Costs: D22–D24.
- **D21 — people inside** rides `/api/front` as `inside` (unmemoized; `ConnectionApi.getConnectionCount()`), read
  by the page's existing 60 s poll — no push, no anonymous socket. Absent slice → neither line; 0 → the next
  broadcast line from `show.nextShowAt`; ≥ 1 → the count.
- **D22 — the books' files.** `books/saxonberg.beancount` (authored, valid beancount, Fava-readable) and
  `books/books.json` (generated, do-not-edit banner key), both at the repo root; the runtime reads the JSON by
  relative path as `AuthorshipProjection` reads its file. A journal merge is a **restart** by `DeployNeed`'s
  fail-closed row — that is how Fund follows a merged journal; no table change.
- **D23 — the exporter is TypeScript.** `server/scripts/gen-books.ts` parses the subset the journal uses (`open`,
  transactions with explicit amounts, `custom`), refuses anything else by line number, and writes per month:
  `costsCents` (Σ `Expenses:*`), `supportCents` (−Σ `Income:Support:*`; `Equity:Founder` never), `estimateCents`,
  `booked`. `lint:books` (`check-books.ts`) regenerates in memory and fails on any difference — no Python in CI or
  on the box. `bean-check` is the owner's local tool; the skill runs it when installed.
- **D24 — the estimate and the booking are journal lines.** `2026-12-01 custom "estimate" "2026-12" 244.00 USD`
  and `2026-12-31 custom "booked" "2026-12"`. `AppApi.books(nowMs)` answers the last complete calendar month (UTC):
  booked → its costs; else estimated → the estimate with `estimated: true`; else `null` (the row is absent).
- **D25 — skills.** `.claude/skills/books/SKILL.md` (the chart, the three directives, *book an invoice*, *set an
  estimate*, *close a month*, then `pnpm gen:books` and `lint:books`) and `.claude/skills/notes/SKILL.md` (draft
  with `tools/release-notes` → the owner edits → `press post … --kind changelog --as
  /compact/executive/organization/prime-minister` → commit `docs/releases/<week>.md`).
- **D26 — notices.** Latest takes five (`limit=6`, the sixth only proves *Every notice*). A notice's page is
  `?notice=<releaseId>` → `GET /api/press/release/:id`. Coming up: five rows — the calendars merged soonest first,
  the body's dated rows among them, the undated row last; `EVENTS_LIMIT = 5`. **Words (G5):** a dated row is the
  calendar entry's label (*Speaker of the Capital House — the vote closes*); the undated row is *Elections for the
  Speakers of all three houses. Every seat is vacant.* while all are vacant and undated, else *Elections for the
  Speakers of the Labor and Consumer Houses.* naming the houses still vacant and undated (one house: *Election for the
  Speaker of the Consumer House.*), and no row when none is. Only the default body reaches the page.
- **D27 — policies.** `GET /api/front/policy/{terms|privacy}` reads `docs/policies/<file>.md`, converts with the
  shipped long-form `Mml.markdownToMml`, memoizes 60 s; `.dockerignore` gains `!docs/policies`. The client renders
  with `MmlRenderer`. The terms file gains the alpha sentence.

**The bar — staged content (G1)**

- **D28 — the opening state is two authored facts installed by two shipped mechanisms, and no process.** The
  owner: *"why do you need processes running its all just staged content"*. (a) **The stock** is the kept back-bar
  row's own `props:` (D29, D30). (b) **The orders** are `openingOrders` on the Business row (D31). Both are laid
  down only when the house starts with nothing, and a reset wipes what each keys on in the same night.
- **D29 — the rail is kept, by a kept shelf (P6).** The lounge bar's back-bar and ice bin become lounge rows
  (`/world/lounge/thing/back-bar`, `…/ice-bin`) of class `KeptBarStation` / `KeptIceBin`
  (`PersistableMixin(BarStation | IceBin)`, trade-hospitality), replacing the kind's props by `as:`. Purpose, named:
  *the bar's stock survives a restart*. `restoreOrSeed` is the rule: a record → restored; no record (a fresh or
  reset world — `holder_snapshots` is `reset: wipe`) → the row's own `props:` laid down once. **"Starts with nothing"
  for the stock keys on: no snapshot for the shelf.** It is seeded when the room first loads — the first person to
  walk in finds it stocked; nothing needs it sooner. Every other bar on the hospitality bundle is untouched.
  Rejected: `Bar extends PersistentHall` (it would keep the cast, the stools and every dropped thing, and let the
  room evict). **W0 — the handle:** the record is scope `/world/lounge/thing/back-bar`, key
  `/world/lounge/place/bar/back-bar` (`<room>/<as>`; the `bar.yaml` entry must carry `as: back-bar`, else the key is
  the row path appended), the same shape as the testbed lockers that `persistence-model.dirty` restarts.
- **D30 — the opening stock is that row's `props:`.** Every par line at its level except the lines
  `openingOrders` names, each short by exactly what its order asks (ale one keg, gin two bottles, limes two bags —
  the design's three), with ice in the bin. What the room's `props:` used to place on the back-bar (the dressings,
  the tablet, the menu, the mugs) moves into the row.
- **D31 — the opening orders are installed with the opening advance.** `openingOrders: [{ category, pieces }]` on
  the Business row, beside `openingAdvance`. `ContractLogic`'s opening routine, immediately after it lends the
  advance, posts one bounty per entry **as the house**: the same gig a `job post supply … --bounty --business --from
  <supplier>` makes — the par line's category, unit and supplier; count = pieces × what one piece holds; destination,
  board and carriage from the purchasing seat's duty config; reward = pieces × the supplier counter's posted price +
  the carriage (`counter.pieceFor(line)`, the keeper's own arithmetic, moved onto the counter).
  - **Escrow** is ordinary: each bounty escrows its reward from the house's account, which the advance has just
    funded (170 lent; the three orders escrow 33 + 23 + 7 = 63). No new money door, no mint — the conservation
    chokepoint sees a loan and three escrows, as it does when the keeper posts. An order the account cannot fund is
    not posted and is logged (P3), exactly as the keeper *orders only as far as the house can fund*.
  - **"Starts with nothing" for the orders keys on: the house's account has no ledger rows** — the advance's own
    first-test, and the install is idempotent on the advance's own once-test (the open `opening` rung), so a restart
    posts nothing. `bank_ledger`, `bank_accounts` and `contracts` are all `reset: wipe`; `holder_snapshots` too — the
    two halves cannot come apart across a reset or a restart.
  - **The trigger** is the booted Business's own stand-up (it is already one of the pack's boot entries): the first
    roster pass over a house that authors `openingOrders` reads its operating account, which is what lends the
    advance today. W0 confirms whether a fresh boot already opens the account; if not, that one read is added to the
    house's first pass. No new schedule, no new boot entry.
    **W0 answer:** a fresh boot **does** open the account (the first pass reads it) — but the advance is refused
    `treasury-short`, because a fresh or reset world's treasury is empty until its first active member (the
    perpetual rule mints per active member; nobody has signed in). It is asked again at every later touch and lent
    at the first touch after somebody has signed in. So the install, hooked after the advance, posts the orders at
    **the first roster pass after the first sign-in since the reset**, not at boot. ⚠ **Product gap for the owner
    (reported, not decided):** *"on the board from the first minute"* / W5's *"boot, nobody inside, any game hour →
    the three orders are on the board at once"* cannot hold on a world nobody has entered since its reset — the
    house has nothing to escrow the orders with. (Escrow from the advance was the plan's; posting them unfunded,
    or a treasury that holds money before anybody signs in, are product changes.)
  - **Pricing reads the supplier's live counter**, loaded on use by the authored reference the par line holds (the
    keeper's `counterOf`, moved to `Business.supplyCounter()`): two Market Street rooms load once per reset and
    evict when cold. A line whose supplier sells nothing of it is skipped and logged.
  - The keeper's first beat must not double a staged order: `pendingKinds` already skips a line on the board for
    that bench — the staged gigs are ordinary gigs on that board (census 3a).
  - ✅ **Owner ruling 2026-12-23 on the W0 gap: "Seed the treasury."** A reset world's treasury starts with a staged
    float — enough to lend the bar's 170z opening advance — written into the alpha faucets beside the per-member rule
    (a law-bound, logged mint at staging, not a new door), so the advance and the three orders exist from the first
    minute with nobody signed in. W5 builds it; the alpha-faucets law text names it.
- **D32 — ⛔ no boot entry for the bar room; the boot list stays at 67.** Nothing needs the room loaded at boot:
  the orders exist as contracts (the page reads them by the board's path), the stock is seeded when the room first
  loads, and with nobody inside nothing is drunk, so nothing changes. After the first visit the room stays resident
  by the shipped contents veto and the keeper restocks on her shifts; the gaps outside her and Dave's hours are
  accepted (G1).
- **D34 — the bar's own board and bench.** `/world/lounge/thing/works-board` and `…/receiving-bench` (rows
  extending the haulage kinds), named in `bar.yaml`'s `props:` and the duty's config. `front.playBoard` ships as that
  board's path. Gigs key on the path, so the staged orders need no board instance to exist.
- **D35 — the package-count defect** (W0 confirms first): a count line bought by the package posts **pieces**;
  the fix lives in the moved pricing, so the staged limes order and the keeper's agree.
  **W0 answer: confirmed by reading** (`restocks.order`, bare rail → `byKind` true for the non-stackable bag →
  `supply 48 <produce-bag/limes row>` with a reward for 5 bags). The live post could not be staged: a fresh house's
  first beat spends 163 of its 170 on gin, vodka and soda-water (batch 3), so limes are never reached.

**The broadcast (G4)**

- **D33 — the program is content.** The saxonberg pack ships a `program` document
  (`/platform/programs/weekly-broadcast`): title *The weekly broadcast from the Acting PM*, one weekly wall entry
  (Saturdays 10:00 `America/Los_Angeles`), and a settings row `stream.featuredProgram: weekly-broadcast`. Its feeds
  are proven at runtime by its pen as today; W0 reads content-packs' document policy and picks the one under which
  a reinstall does not overwrite runtime-proven feeds (else the calendar entry alone is the pack's and the build
  says so). So Coming up's broadcast row and the default follow are true on a fresh world.
  **W0 answer:** the three-way reconcile already is that policy — a shipped document the runtime changed (feeds,
  runner) and the file did not is **kept** on every reinstall, and both changed is a conflict, never an overwrite;
  a runtime save reuses the stored row and keeps its `sourcePack`. So **the whole program document is the pack's**.
  One kernel change it needs: the `program` kind is runtime-only today (no `shipped` trait), so W2 adds
  `shipped: { dir: programs }` (landing at `/platform/programs/<name>`). ⚠ A box that already holds a runtime
  `/platform/programs/weekly-broadcast` would fail the pack at reconcile (*a row this pack did not stamp*);
  `documents` resets wipe-except programs, so the deploy checks the name is free.

**Decided in the build**

- **D36 — one civic form, with the hour, everywhere on the floor (W1).** Every floor time — `filed`, `since`,
  `seated`, `closed`, `at`, the deadlines — is the `civic` form *Tue Jan 12, 6:00 PM*; the game calendar's
  date-only form (`2 Teliminus`) has no wall twin, and the transcript's *nominations closed Mon Jan 5, 6:00 PM*
  (formerly a date alone) carries the hour. So `ElectionView.seatedDay` retired (P22: no shim). No year is printed
  (the approved form has none). The rows' words are unchanged — a date fact is a `<when>` now
  (`FloorRows.golden` re-recorded; only the sample dates moved).
- **D37 — a restart carries a staged wall jump (W1).** The wall offset is memory only (D7), but real time never
  runs backwards across a restart, so the harness's `restartWorld` reads the wall clock before the stop and jumps
  again after the boot. Without it every drive that restarts mid-floor (`floor.dirty` 18, `floor-bodies.dirty` 12,
  the soak's S1, front-page step 30) would read its records from the past.
- **D38 — "no `WorldClockApi` import but span conversion" read as "no game-clock read" (W1).** D1 puts
  `wallNowMs` on `WorldClockApi`, so `FloorLogic` and `VoteLogic` keep the import for that one read; neither reads
  `getNow`, `at` or `cancelByTag` any more (the wake is `ScheduleApi`, D3).
- **Fault lines found (C6, for the sweep):** moderation's `testharness sanction-clock` is a second, *persisted*
  wall offset (`AppSettings`) beside `advanceWall` — left as it is; the three private wall formatters cannot move
  onto `Mml.whenWords` without rewording approved lines (`AppLogic.clockWords` *3:00 p.m.* and `momentWords`
  *Sat 19 Dec 18:02* — the reboot's and the version's; `CalendarEntry.wallInWords` renders a civil time in the
  entry's own zone, not an instant).
- **D39 — a drive that jumps the wall clock reads where a wake would have (W1).** A wall jump fires no wake (D3),
  so one jump across several deadlines lets the next read walk them all at one instant, with the settings of that
  instant. That bit `floor.dirty` step 8: bill 2's silence ENACTS a law, `AppApi.projectLaw` puts the Standing
  Act's 7-day build period back over the drive's staged hour, and the third house's certification ten minutes
  later was measured on a week and voided. The drive now walks that step in ten-minute jumps with a read and a
  restage between, restages the short windows after the step and after its restart (the boot's install projects
  the law too), and lets every ramp reach full weight before its restart's before/after compare (real time runs).
  Production is unaffected: its wakes fire at each deadline in turn.

- **D40 — the merged `calendar` (W2).** The followed calendars' coming entries lead *Your entries:*, soonest first,
  then your own in their shipped reading order — the transcript's order (the broadcast and the vote, then *stitches
  out*). A followed row carries no `[id]`, and its *— whose* is dropped when its label already names its holder (the
  broadcast's row reads *The weekly broadcast from the Acting PM*, not *… — the weekly broadcast from the Acting PM*).
  *You follow:* is said only when something is followed. A follow whose holder keeps no calendar any more is skipped,
  never named; `calendar unfollow` still drops it (named by its path).
- **D41 — who names a holder (W2).** `PressApi.calendarOf` answers `{ name, agenda }` (the publisher's masthead —
  *the Office of the Prime Minister*): the follow lines name the holder and a controller may not resolve a Stuff
  (`lint:controller-resolution`). `FloorApi.calendarOf(bodyPath?)` follows the floor's every-static rule (no path =
  the Compact) and answers `{ path, name, rows }`, so the default follow is read off the floor, never a path literal
  in a controller. A program is named by its title said mid-sentence (*The* → *the*). `followCalendar` /
  `unfollowCalendar` take `(path, defaults)` (the plan's `(path)` cannot answer *already* for a default).
- **D42 — a body's `--as` rows are plain words (W2).** *the vote opened Mon 2027-01-04 18:00; closes Tue 2027-01-12
  18:00 (America/Los_Angeles)* names the zone once, which a client re-render of a `<when>` would contradict; so the
  body's listing is told in the fallback zone, as an organization's entries are told in their own. The follower's
  dated row is a `<when form="entry">` (re-rendered in the reader's zone).
- **D43 — `FollowedCalendars` (W2, B1: genuinely new).** A value object in `lib/calendar/` holding D40's one rule
  (merge, order, *whose*, the real span): `lint:controller-decisions` refused it in the controller. Searched: `Agenda`
  (one holder's entries), `CalendarOccurrence` (one occurrence), `PressLogic.comingUpImpl`'s private merge (one
  consumer). W4's Coming up merges the same calendars and may read it.
- **D44 — the shipped program (W2, D33).** The `program` kind ships `{ dir: programs, at: path }` — `at: path`
  because a dir-shipped document otherwise lands under the shipping pack's root (`/world/saxonberg/programs/…`); the
  file names `/platform/programs/weekly-broadcast`. `stream.featuredProgram` moved from the platform pack's settings to
  the saxonberg pack's (a settings key is claimed by one pack; a missing key reads `''`, so a world without the
  saxonberg pack features nothing, as before). **Deploy** (`deploy/needs/build-front-page.yaml`): programs survive the
  nightly reset, so a box holding a runtime `/platform/programs/weekly-broadcast` deletes it before boot (the pack
  would fail at install — no shim), and `config stream.featuredProgram weekly-broadcast` (merge-missing keeps the
  box's empty value).

- **D45 — the export lives at `packages/server/books.json` (W3, B1: a re-placement).** `SourceTreeApi`'s resource
  reads refuse anything outside `packages/` (the sandbox root), so D22's repo-root `books/books.json` could not be
  read by the game. The journal stays at the root (`books/saxonberg.beancount` — the owner's file, Fava-readable);
  the export sits beside `src/` and `dist/` so one relative path reaches it from both (the `AuthorshipProjection`
  depth). `DeployNeed` reads both paths as restart (its fail-closed row), so D22's *a merged journal is a restart*
  holds unchanged.
- **D46 — the journal subset, exactly (W3).** `gen-books` reads `open … USD`, `*` transactions (optional payee,
  narration, every amount explicit, USD, ≤ 2 decimals, balancing), and the two customs; it refuses by line: `!`,
  tags/links, posting metadata, elided amounts, another currency, an unopened or not-yet-open account, a second
  estimate or booking for a month, an estimate of nothing, a booking dated before its month begins, any other
  directive (`option`, `balance`, `custom "proposal"` …). Support's counter-posting is `Equity:Founder` (the
  founder holds the payout); the chart has no asset account and the skill does not invent one. A month the export
  names with costs but neither an estimate nor a booking answers null (absent), not its loose costs.
- **D47 — Coming up's body rows are the floor's words (W4).** A `vote` row carries its `entry` (*Speaker of the
  Capital House — the vote closes*) and the `BodyCalendar` its one `undated` sentence (G5), both composed in
  `FloorLogic` — so the follower's `calendar` and the page print one string, and `FrontRoutes` stays a projection.
  The page gets `FrontEvent { date: '', undated: true }` after every dated row; a dated body row's `date` is its
  Pacific civil date (D4's fallback). ⭐ `/api/front` sends up to **six** events: the page shows five and a sixth only
  proves *The full calendar* (D26's notices trick, applied to the calendar — the requirements give the link, no
  count).
- **D48 — Play's words (W4).** Only open `supply` gigs a **house** posted for a category are Play's. *What one piece
  holds* is read off the exemplar's **row** (`extends:` resolved; nothing is stood up for a page read): litres = its
  `interiorAmount`, kilos = those litres at its `interiorMaterial`'s `density`, a count = its `props:` counts (a bag
  of ten limes) else 1. The piece's noun is the head of the exemplar's name (*keg* of *keg of ale*); the category is
  said with its hyphens as spaces, capitalized (*Soda water*). An order this cannot word is left off and logged,
  and `total` counts the worded orders. The carriage is the `reward` of the purchasing seat's duty whose `board` is
  the page's board.
- **D49 — the policy route's shape (W4).** `FrontPolicy { name, body }` (MML) is the wire type; the plan's
  `FrontNotice` was not added — a notice's page reads the shipped `PublicReleaseRow`. The name is one of two words
  (any other is a 404, never a path); the checkout root is four levels above the route's file, so `src` and
  `dist` both reach `docs/policies/` — ⚠ not `$SAXONBERG_ROOT`, which names the runtime's state root (a test world
  puts it outside the checkout; the boot check found it).
- **D50 — the unclaimed rule (W4).** A holder is claimable when it is `<platform>:<id>` and not Prime, the founder's
  match or a git author (`git:` is Make's); `unclaimedFund` floors the weighted Fund units to whole units (G9).
- **D51 — `front.playBoard` ships in the lounge pack's settings (W4)** — a settings key is claimed by one pack
  (D44) and the board is the deployment's (`/world/lounge/thing/works-board`, D34). The row is W5's, so until W5
  the slice is absent. `AuthStatusResponse.online` is left for W7: the client still reads it.

- **D52 — the bar ROOM keeps, not a kept back-bar and ice bin (W5, re-planned in place).** `lint:instanceable`
  invariant 15 — *only containers and bodies keep* (persistence-model N19) — refuses `PersistableMixin(BarStation)`
  and `PersistableMixin(IceBin)`: a bottle on the back-bar is the ROOM's content (the auxiliary pair), and the ice
  is the bin's own state, so a kept surface would be a thing keeping things it does not contain and a kept bin a
  thing keeping itself — the retired rule. So `/world/lounge/place/Bar` extends `PersistentHall`: one record keyed
  by its path; a reset world (no record) lays the row's `props:` once — the opening rail among them — and every
  restart restores the record instead. The plan's three objections: *the cast* — false, a `Behaved` body is never
  captured and the cast re-seeds from `cast:`; *the room evicts* — a persistable host is retired (captured, then
  culled), and eviction ships in observe mode; *every dropped thing is kept* — true, and **perceivable: a product
  gap for the owner** — `look` in the bar now reads *Kept: what is left in this place stays as it was left.*, and a
  thing a patron leaves in the bar is there after a restart. No `KeptBarStation`/`KeptIceBin`, no lounge back-bar or
  ice-bin row, no `as:` on the hospitality bundle; `Template._stageEntries` is unchanged.
- **D53 — the staged float (W5; owner, 2026-12-23: "Seed the treasury.").** `reserve.stagedFloat` (whole zorkmids,
  170 — the bar's advance; tier B beside `moneyPerActiveMember`) is a term of the perpetual rule: target =
  `stagedFloat + moneyPerActiveMember × active members`, the one door (`reconcilePerpetualImpl`, a `perpetual`
  mint through the conservation chokepoint, memo and log citing Money Act 3.1). Bought at the first treasury
  touch — the bar's stand-up asking for its advance; a restart finds the lane's outstanding (the ledger's) at the
  target and buys nothing; a reset buys it again. The law: Money Act 3.1's list of how money is created now reads
  *up to the staged float plus the money per active member times the active members*, and Schedule S.1 names the
  float — two lines, not one, because 3.1 is the closed list and a float it did not name would be unlawful.
- **D54 — the stand-up opens the account (W5).** W0's *"the first roster pass already opens the account"* did not
  hold on the W5 boots (the account opened at the first sign-in). D31's fallback is built: the roster pass
  (`EmploymentLogic.runTick` → `standUpHouse`) opens the account of a house whose row names an opening advance, once
  per process — no new schedule, no boot entry; the advance's once-test makes a restart's stand-up a no-op.
- **D55 — a produce bag holds its fruit (W5, a content defect found by the boot).** The produce bag and the preserve
  jar were `Package` kinds — a BULK receptacle that stages nothing — so every bag of limes and jar of cherries on
  Market Street shipped empty: no counter could price a count line by them (the house's lime order was refused
  *"sells nothing of it"*) and the par sheet counted no fruit in one. Both kinds are staged `Vessel`s now (open, so
  the sheet reads into them). With that, D35's fix: a count line is ordered by its kind only when one piece holds
  one unit (a glass); a packaged line (a bag of ten) by its category, priced by `counter.pieceFor`.
- **D56 — the carter watches the bar's own board (W5, P26).** The Market Street carter's `hauls` duty listed only
  the haulage kind's board path; the bar posts on `/world/lounge/thing/works-board` now, so the carrier's row lists
  it too.
- **D57 — the negotiated clause (W5, G6).** It rides the two hiring lines as *; the rate is agreed when you're
  hired*, only when the seat's basis is `negotiated` (fact `negotiated`): *You've been appointed constable at the
  Constabulary; the rate is agreed when you're hired.* and *Constable at the Constabulary hires members of the
  Moderators' Guild; the rate is agreed when you're hired — apply to join: …*. `Position.payPhrase()` answers the
  same clause for a negotiated seat, so `job ads` lists *· the rate is agreed when you're hired* after the three
  seats (D19 said `payPhrase` answers the negotiated words). **For the owner's eye:** the clause's placement in both
  lines, and the `job ads` addition, are the wave's rendering of G6.
- **D58 — the opening rail's ice is three bags (W5).** Two of Market Street's ice bags hold 10.9 L = 9.995 kg, a
  hair under the 10 kg par, and the keeper's first beat ordered the 5 g. The rail stages three (15 kg).
- **D59 — follow by name (W5b; owner, 2026-12-24).** `calendar follow` / `unfollow` take a calendar's NAME as well
  as its path — *the Compact* (`calendarName`), a program's title, an organization's masthead — so the usage line's
  *calendar follow the Compact* works as written. One rule: a name only picks a path, by the platform's naming rule
  (`GrammarApi.nameAmong` — article dropped, case ignored, every word answered; a tie is asked through
  `CommandController.named`), among the calendars the reader already sees named (the defaults and what they follow —
  a keyed read per follow, never a search); the path is then read by `followable` as a typed one is. A name matching
  none keeps `calendar-not-followable`. The `path` arg is `greedy`; the two subcommands' descriptions and `follow`'s
  help say *by its path or its name*.
- **D60 — Play's countable goods are plural (W5b; owner).** *Limes, two bags*, never *Lime, two bags*: a good is
  countable when its par line counts it (`unit: count`) and the category names the things counted — the exemplar
  holds them (a bag of limes) or is one (a coupe); its category's last word takes `GrammarApi.pluralWord`. Volume and
  weight lines are mass (*Ale*, *Gin*, *Soda water*), and so is a count of a measure of a mass good (an exemplar named
  *X of Y* holding nothing: *bar of soap*, *sheet of toilet paper*). ⚠ Found, not fixed: the toilet paper line's
  piece reads *sheet* and holds 1 (its exemplar is a 200-sheet stack, `quantity:` not `props:`), so an order for it
  would say *Toilet paper, six hundred sheets* — the piece rule's, not the plural's.
- **D61 — accepted as shipped (W5b; owner).** The bar room is kept and `look` says so (D52); the pay clause on the
  guild ad, both hiring notices, `job ads` and `clock on` (D57).
- **D62 — `lint:laws` was stale from W1, not pre-existing (W5b).** The gate's check 5 fails a binding whose clause
  test changed since `gen:laws` last ran it; W1 (664e68e369) edited `votes-act.law.test.ts` (the floor on wall time),
  the only commit on this branch to touch it, and the binding digests were unchanged. `pnpm gen:laws` re-ran the five
  clause tests (10/10) and rewrote the two test digests.
- **D63 — no door mints an unmarked account (W6).** `findOrCreateUserFromProvider(provider, profile, ip, over13)`
  returns `null` and writes nothing for a new identity with no answer; with one, `User.markOver13()` runs before the
  first save; an existing account signs in either way and is marked when the answer comes with it. The start routes
  keep `?over13=1&popup=1` on the session (`AuthRoutes.beginSignIn`), the verify reads it (`PassportConfig.over13Of`),
  and one `AuthRoutes.callback(provider)` (passport's custom callback) answers `?auth=age` for `Backend.AGE_UNASKED`,
  `?auth=failure` otherwise, success through `finishSignIn(res, provider, popup)` — the popup's `&popup=1` rides every
  answer. `findOrCreateUserFromGoogle` (a test-only delegate) is deleted. The guest door mints no account and is
  unchanged (its answer is the browser's, W7). `test-login` answers 13+; `{ over13: false }` mints then unmarks.
- **D64 — closing an account (W6, D15).** `PlayerApi.closeAccounts(userIds, memo)` (gate: `NetworkBoundary` or
  `TestHarnessLogic`) holds the purge's phases; the purge keeps its selection, the connected skip, the scaffold's
  own title rule (a scaffold title back to its claim, before the close) and the scaffold sweep. Titles otherwise pass
  UP THE TREE by the escheat's own rule, now one private `passTitles` both share (the purge used to skip a title
  outside the scaffold). Compact seats go through a new `CompactApi.vacateSeatsOf(playerIds)` (gate: `PlayerLogic`) —
  `vacateOfficeForTest` is `@TestOnly`, so it could not serve a production close. A connected session is closed with
  no notice (`Application.closeInteractive`). Gates moved, not widened in kind: `GroupApi`'s roll writers swap
  `TestHarnessLogic` for `PlayerLogic`, its readers add `PlayerLogic` and drop `TestHarnessLogic`; `BankingApi.retire`
  adds `PlayerLogic`. ⭐ **Privacy (B6, P33):** the under-13 close retires balances with the memo *account closed*
  (the fact, never why); the only log line is *closed N account(s)*; no row records the answer.
- **D65 — the older account (W6, D14).** `/auth/status`'s `ageAsked` (never for a guest); `POST /auth/age`
  (`requireAuthApi`; a guest is 400) marks, or closes and ends the session (`{ closed: true }`). `Login.enter` refuses
  an unmarked account BEFORE the token branch too (a token is no way around the question): the notice and the close,
  worded by the new row `account-age-unasked`. **Product gap:** that row's words — *"Answer the age question on the
  front page before you come in."* — are not on the requirements' surface; the owner's to set.

- **D66 — the page's palette is a theme module (W7).** The design's inline colors are the spec, and the client's
  `noHexLiterals` gate allows colors only under `lib/style/themes/`; so they live in `themes/front.ts`
  (`FRONT_PALETTE`), its header saying why: the front page is outside the fiction and shown before anybody has a
  theme, so it does not repaint — a decision, not a missed migration — and its seal red, white and the panel's blue
  are the invariant ground's own.
- **D67 — the broadcast plays for every visitor (W7, D17).** The design shows the player whenever the featured
  program is live; the shipped dock played only on the arrival's carrier. `playingCarrier` (arrival.ts) answers the
  arrival's carrier when the program has a feed there, else its first proven feed, and the dock reads it; entering
  still arrives watching only on the arrival's own carrier, and *Continue watching inside* sets it
  (`continueWatching`). *Apply inside* keeps the guild's ad (`keepAdIntent`) as a `?ad=` link would.
- **D68 — who is asked the age question (W7, D12/D14).** A button pressed is asked unless this browser already
  answered 13 or older (step 7: *no question*); an account `/auth/status` reports `ageAsked: false` is asked before
  anything else whatever the browser remembers, and no socket opens until it answers (the app does not take the
  session up). An under-13 answer is never overwritten.
- **D69 — *Acting* comes back to the masthead (W7).** The grounding said `publicFaceOfOffice` carried `acting`; it
  did not (front-page-sources had stripped it, *"never acting"*). The requirements' masthead is *Acting Prime
  Minister* while the seat rests on the founder default, so `OfficeHolderResult`'s seated arm gains `byDefault`
  (no hand-off row), the face carries `acting`, and `FrontRoutes.faceRow` passes it.
- **D70 — `AuthStatusResponse.online` and `kept` retire (W7).** People inside ride `/api/front`'s `inside` (D21);
  *kept*'s one reader was the retired *Your characters and what they own are kept.* — the alpha line replaced it.
- **D71 — the two new views (W7).** `?policy=terms|privacy` (the footer and the age question link them; *Back*) and
  `?notice=<releaseId>` (the notices' links; *Every notice* to `?archive`), shown in place of the page's body like
  the archive. *The full calendar* has no public page and links to the sign-in panel (a gap, reported).
- **D72 — a stack row is one piece of its quantity (W6b).** Play's piece rule read only a row's packed `props:`, so
  the toilet paper (the sheet row as a 200-sheet stack, `quantity:`) read one sheet a piece. A stack is now one piece
  of its quantity — whole rolls, as the keeper's counter counts a stack — and is said as the game says a stack, in
  its units (*Toilet paper, six hundred sheets*): no row names a stack (the ream's rule).
- **D73 — what rests on the drop delivers what it holds (W8, found by the drive).** A count line orders the fruit
  (D35/D55: *Limes, two bags* is `supply 20 lime`), and the fruit comes in the bag it is sold in; the turn-in counted
  only what was ON the bench and what was in its contents, never inside a thing resting on it, so the bar's opening
  lime order could not be met by the bags Market Street sells (*the delivery isn't done*). `Condition.holdsFor`'s
  ancestor walk now accepts an ancestor whose placement host is the destination, and `countDeliveredItemsAt` counts
  inside what is placed on it — one walk, the chest-in-the-bar rule extended to the bag-on-the-bench (unit test made
  red by reverting it). Not new substrate: the same two functions.
- **D74 — the masthead after a reset (W8).** Accounts wipe with the reset, the founder's included, so a fresh world's
  `/api/front` has no masthead until the founder's account exists again — the requirements' *no holder: absent*. The
  drive asserts both states; the walk mints the founder's account first.
- **D75 — a bounty is turned in at the board alone (W8, G2).** `job fulfill` refuses an open bounty (*You hold no claim*);
  the carrier sets the goods on the bench and `job complete` checks the bench then. The drive hands the carrier the
  goods by their Market Street rows (`hand`): buying them is the economy's, not the page's.
- **D76 — `lint:wire-content` 141 → 143 (W8; the owner's to confirm).** Both front-page drives name Dave's Bar and
  Market Street's goods — the bar's restocking IS Play (steps 10–12, S2), and the scaffold has no house that buys. The
  sanitation precedent (140, 141); a ceiling rise, so on the MR for the owner's eye.
- **D77 — a seat's `summary` (W8b; owner, 2026-12-24; B1: genuinely new).** The roles read an authored phrase on the
  seat — `Position.summary`: *keeps the peace* · *keeps the channels* · *keeps order on the floor* (the requirements'
  and design's words; the ruling's message wrote *keeps the Post's channels*, the design's *keeps the channels* won) —
  never its `label` (the gerund the job lines read). Searched: `PositionData` (`label`, `noun`, `onShiftStatus`,
  `duties`), the guild ad, the help-wanted sign — nothing says what a seat does as a listing does. Absent → the role
  names its employer only.
- **D78 — Fund's month (W8b; owner, 2026-12-24).** Until any month is booked, the CURRENT month's estimate; once one
  is, the latest booked month up to now (a booked month after now is not read). Supersedes D24's *last complete
  month* and G11's edges; the requirements' Fund row, its acceptance line and drive step 16 say the same.
- **D79 — a stack's own noun (W8b; owner, 2026-12-24; B1: genuinely new).** `StackableMixin.stackNoun` (authored,
  empty by default): a stack row that names itself is ordered in those — the commons toilet paper is a `roll`, so
  Play reads *Toilet paper, three rolls*; a stack that names nothing keeps D72's units (*six hundred sheets*).
  Searched: `Stackable`, `stacks.md`, `Sheet`, presentation, every `*Noun`/`stack*` field — none. Read off the row by
  Play (D48's rule), as `interiorAmount` and `props` are.
- **D80 — a settled supply order is a sale (W8b, the W8 drive's defect).** Stew carried a delivered keg off the
  bench because its title was still the hauler's — the house had paid goods and carriage and held no title, so the
  cleaner's `collect` read a player's thing left on a floor. `completeImpl` now passes the title of the delivered
  pieces the completer held (and what of theirs they hold — a bag and its limes) to the issuer, `{ kind: 'sale',
  txId }`, up to the order's count; another's goods on the bench stay theirs. The cleaner is unchanged: it never
  takes a house's good. Unit test (`contract-lifecycle`) red with the pass removed. Not new substrate: the
  chokepoint's `transferChattel`, the same walk as `countDeliveredItemsAt`.
- **D81 — Play is goods and gigs from any house (R1; the owner's review, 2026-12-24).** *"Dave's bar — it's getting
  real special treatment here … I'm expecting to see a list of goods and gigs."* Ruling: *goods and gigs, any house*.
  Supersedes D18's one board, D34's `front.playBoard`, D51 and the carriage sentence. **Goods** —
  `ContractApi.frontGoods(limit)`: every open supply order a house posted, on ANY board, read by
  `ContractRecord.findOpenHouseSupply()` (the `{ kind, state }` index, narrowed in the query by `issuer.kind` and the
  clause's template — P36: cost is the open orders, not the world); a board kept for a group is checked once per
  board and its orders left off (B6); each row `{ words, buyer, pay }` — D48/D60/D72/D79's words unchanged, the buyer
  the house's public name (`organizationLabel`). **Gigs** — `EmploymentApi.frontGigs(limit)`: every LIVE house's
  open paid seats, read off the help-wanted sign's own `openings()` (B1: no new derivation); a seat hired from a guild
  is Make's and one reviewed with no ad naming it has no way in, so neither is Play's; each row `{ words, house, pay }`
  with `pay` the seat's own `payPhrase()` verbatim (*1 zorkmid a game-hour*, *the rate is agreed when you're hired*) —
  the game's words, not a new short form; highest figure first (a wage or a piece rate), a rate agreed at hire after.
  `FrontPlay` is `{ goods, gigs, total }`; the route reads both (three each) and sends no slice when both are empty;
  the client draws two labeled lists, *Goods* and *Gigs*, in the Make rows' typography, the gloss *(z is zorkmids, the
  game's money.)* once under Goods, *All N goods and jobs* when more are open, and *Take an order inside* always (both
  empty: the link alone). Retired and deleted: `front.playBoard` (the key, its tier, the lounge pack's row, the
  app-settings row), `carriageOf`, `buyer`/`carriage`/`orders` on the wire, the *is buying supplies* heading and the
  Market Street sentence. ⚠ For the owner's eye: (1) live houses only — a house nobody has stood up (no boot entry,
  nobody arrived) is not listed until it is (P7: load on use, never search); (2) the bar's own bartender and cleaner
  openings now show as gigs while open — the requirements' non-goal *Openings at the bar → nowhere* is marked
  superseded by this ruling; (3) Goods say *7z* and Gigs say *1 zorkmid a game-hour* (the seat's phrase).
- **D82 — No player seats at the bar; Gigs and the courier wait for a separate round (R2; the owner's review, 2026-12-25).**
  The owner: *"I don't think we need a cleaner for the bar, Stew will take care of that. I just don't want any of the
  NPCs leaving the lounge area, so that's why we made a job for the runner"* — then *"no bartender gig either. just
  the runner — that's the only player-filled job we're launching with, and it doesn't pay by the hour, it pays by the
  run."* Ruling: **every seat at Dave's Bar is held by its NPC staff; no seat has a player opening.** The cleaner's
  `headcount` 2 → 1 (Stew alone; `hiring: on-the-spot` dropped — with no opening it states nothing, and the
  bar's other seats state none); the bartender's to one place per rostered barkeep (five since the !923 merge: Tolla, Ambrose, Wren, Bev, Jory; master's sixth, open seat is closed by this ruling, so the bar shows no HELP WANTED sign); the head bartender (2, Tolla and Bev) and the
  owner (no headcount, Dave) already had none. Retired and deleted: sanitation's drive step 14 (a player takes the
  cleaner seat) and the player-keeper halves of steps 21 and 23 (*the cleaner on shift is doing the job*, *heavier for
  staff* — no player can be on shift at the bar; the beats' `onShift` reading stays unit-tested in `Commons.test`);
  agent-coordination's checkpoint 8 (*a player can apply for the bar's place*). The client fixtures' seat gigs name fixture houses, never the bar; the
  drive (steps A, E) and the walk (step 1) assert that no bartender or cleaner gig is Dave's Bar's. ⏸ **Gigs and the
  courier — a separate round.** *"The runner is the labor market, not goods"*; the job is a **Courier** (*"courier is
  fine"*); *"we need a courier as soon as there's goods that need to be stocked … those goods have to come from
  somewhere."* A derived *Courier · Dave's Bar · 3z a run* line was proposed and withdrawn before it shipped (*"'3z a
  run' is assuming a lot"*); the model is being settled with the owner, and this round leaves Play's Gigs code as it
  stood.
- **D83 — A goods order and a courier gig: two postings, both on the page as posted (R3; the owner, 2026-12-25).**
  *"it's all one thing. the goods demand create the demand for the courier … before players can provide the goods
  themselves, they have to come from the market and that requires a courier"*; *"we need a courier as soon as there's
  goods that need to be stocked … those goods have to come from somewhere"*; asked, **two postings**; then, correcting
  the per-order courier before it was built: *"you dont need to list twice that the bar needs limes … there's a
  standing need for any amount of needed goods to hire a runner to go to market street and get them, if they dont come
  in any other way. that's a gig, and it's not for limes, it's for 'whatever needs to be stocked' and if that is nothing
  then the gig goes away until something needs stocking."* Ruling, built:
  - **The goods order** pays the goods alone: the keeper's `restocks` order and the opening orders post `pieces × the
    supplier counter's posted price` (the carriage left out — the opening orders now escrow 30 · 20 · 4). Anyone fills
    it; the shipped `supply` clause and turn-in are unchanged. The keeper's beat still keeps the carriage in the till
    (`affordable = (funds − carriage) ÷ price`), so the run beside the orders can be funded; an opening order is posted
    only while the carriage stays funded beside it (P3: skipped and said otherwise).
  - **The courier run — ONE per house.** A new member of the closed clause vocabulary, `courier` (the vocabulary is the
    documented extension seam — B1: genuinely new as a template; no new collection, kind or Api pair): `item` is the
    house's identity, `destinationPath` its purchasing seat's bench, no good named. `ContractLogic.reconcileCourierRunOf`
    keeps it: a house with any open goods order whose par line names a supplier has exactly one open run on its
    purchasing seat's board — an open bounty, reward the seat's duty's `reward` (the carriage, 3z for the bar),
    escrowed from the house at post (`writeGig`, reused); a house with none has no run, and an open one is closed
    `expired` with its stake reverted (`reverted`, *nothing left to fetch*). Asked after every goods order a house posts
    (`postImpl`, the opening orders) or settles, and lazily of an open run at every touch (`expireStale`) — so an order
    that closes any other way closes the run. Serialized per house (`courierRuns`, outer to the contract's section and
    the board's). P3: no duty naming a board, a bench and a carriage, an unbanked house, an unfundable run — not posted,
    said.
  - **Filled — precisely.** A run never holds at a bench (`conditionHoldsAt` answers no; `job complete <run>` gets the
    shipped *the delivery isn't done*). It is paid when one of its house's goods orders settles and the pieces that
    settled it (the pieces whose title passed to the house — D80's walk, which now answers them) include a **kind the
    order's supplier posts a price for on its counter** (`priceFor`, the supplier loaded on use by the par line's
    authored reference) — the goods came from the supplier. Then the run settles to the same completer, its stake
    released to the same payee (`claimRecord` CAS + `escrowRelease`, as `completeImpl`), and a new run goes up while
    anything still needs stocking. So each delivery made as the courier pays the carriage once; goods that came some
    other way (a farmer's own limes — another row) settle the order alone, and with nothing left to fetch the run
    closes and its escrow returns to the house. ⚠ A good bought from the supplier earlier and kept is still the
    supplier's kind and earns the fee (how you sourced it is your business — contract.md); a consigned good on a
    supplier's shelf is not a priced kind and earns none.
  - **Settlement and the turn-in.** `job complete` on the goods order pays the goods and, when it was a run, the
    carriage — one `paidMinor`, the shipped line unchanged (*pays out — 33 zorkmids, released from escrow to your
    account*). Money moves only through the chokepoint (`escrowHold`/`escrowRelease`/`escrowRevert`); unit tests
    (`contract-lifecycle` — the courier path pays 500 + 300 and the house plus the courier hold exactly what was minted;
    the other path pays 500 and the run's 300 returns; reconcile balanced in both).
  - **The words — worded once, where posted.** The run carries its title on the record (`ContractRecord.title`, B1:
    genuinely new field — searched `origin`, `actPhrase`, `namedActPhrase`, the gig paper: a run names no good, so its
    clause has no phrase): *Courier: whatever needs stocking, from Market Street* — the house's public name,
    and each supplier counter's locality by name (else the supplier's public name), joined. The board's line and the
    gig paper say it (`namedActPhrase`/`actPhrase` answer the title when set).
  - **The page.** `ContractApi.frontCouriers(limit)` (Public; B6: a run on a group's board is left off; a title, a
    house's public name and a whole-zorkmid sum only; a run with no title or no house is left off and said; P36: the
    open runs, `ContractRecord.findOpenCouriers`) → `{ words: title, house, pay: "3z" }` — the Goods rows' money style
    for a fixed sum. **Gigs order (decided):** the runs first, highest sum first, then the seats in their own order —
    a run's sum and a seat's hourly rate are not one figure, so the two are never interleaved; three in all, `total`
    counts every run, seat and order. Goods are unchanged in shape (*Limes, two bags · Dave's Bar · 4z*).
  - **Also fixed.** The banking test harness's `find` now reads Mongo's dotted paths (`"issuer.kind"`), which the
    contract finders have always used; `logistics-forcing-function`'s Lounge assertion still named the haulage board
    and bench the bar left at D34 (it failed on the branch before this round).
  - ⚠ **Product gaps for the owner (B5/P16 — listed, not decided):** (1) the board's line for the run, *[4] Courier:
    whatever needs stocking, from Market Street — 3 zorkmids (open bounty — reward held in escrow)*; (2) the
    page row's words, *Courier: whatever needs stocking, from Market Street · Dave's Bar · 3z*; (3) the
    turn-in names one sum for goods and run together (*pays out — 33 zorkmids …*) — no line names the run; (4) turning
    the run in on its own answers *Nothing pays out: the delivery isn't done.*; (5) with Gigs alone on the page, *3z*
    has no *(z is zorkmids …)* gloss (it sits under Goods); (6) one run per house however many places its suppliers
    are — a house buying from two streets has one run *from Market Street and Rejection*; (7) a run's title is fixed
    when it is posted. Dave's *"Looking for work?"* still fits: it hands a ticket to Market Street and says *"You're on
    the list. The board's by the door."* — the run is on that board; the list's record is named *runners*, the gig
    *Courier*.
- **D84 — the courier line shortened, the money gloss dropped (R4, owner 2026-12-25).** The run's title is *Courier:
  whatever needs stocking, from Market Street* (the house is named beside it on the page and by its board), and its pay
  stays *3z* with no unit. *(z is zorkmids, the game's money.)* is gone — *"very heavy handed. our players are smart they
  can figure these things out"*; a small *Pays (zorkmids)* heads the figures of the first list shown. *z* stays the mark:
  it is easy to type in dialogue, so no glyph.
- **D85 — sign in first, then ask only new accounts (R5, owner 2026-12-25; reverses D12's order for a provider).** The
  owner: *"shouldn't we be asking age after the person signs in? How do you know not to ask again and again."* Asked
  first, the page could remember only by browser, so an account that had answered was asked again on every new device.
  Now a provider's button starts the sign-in with no answer; an account signs in; a new identity comes back `?auth=age`
  (D13's rule already mints nothing and writes nothing), answers in place, and the sign-in runs again with `over13=1`.
  Nothing is held between the two, in the session or anywhere, at the cost of the provider's window opening twice for a
  new person. A browser that answered before still carries it (`over13=1`), and an `under` browser is D86's.
  A guest is still asked first. `/auth/test-return` follows the same rule, so a walk cannot skip the question.
- **D86 — a refused browser still signs accounts in (R6, owner 2026-12-25).** A child refused on a shared computer locked
  a parent's account out of it. The refusal stays (and stays remembered), with the providers' buttons under it and no
  guest button: an account signs in; a new identity comes back `age` and meets the refusal, never the question.

## ⭐⭐ Host placement

| item | host | what composing it claims | share that means it |
|---|---|---|---|
| follows (2 fields, 3 methods) | `CalendarMixin` | every played person may follow | 100 % of hosts (Avatar family); NPCs excluded by the requirements |
| `over13` | `User` | every account answers the age question | 100 % of rows made after the build |
| `compensation.basis: negotiated` | the seat row | authored data | 3 seats — data, not a capability |
| kept rail | two lounge rows of two `Kept*` classes | this bar keeps its rail | 1 bar of 1 that names them |
| `openingOrders` | the `Business` row | authored data: this house opens with orders | 1 house (as `openingAdvance`) |
| `calendarName` | the body row | authored data | 1 of 2 bodies |
| `calendarOf` | the floor | every body with an elected seat has a calendar | 2 of 2 shipped bodies (+ the test assembly) |
| `unclaimed` | `LedgerFold` | one fold | 1 |

No guard re-narrows a host; no default answers *no* on most hosts. **No P2 flag blocks the build.** P13: nothing is
added to `Avatar`, `Stuff` or `Creature`; the age mark is the account's, not a body's.

## Convention conformance

- **P3** — every new failure is a typed refusal with a row (`calendar-*`, `no-such-body`, the unmarked-account
  door) or an absent slice with a logged reason; the exporter throws by line. No `catch` that swallows.
- **P4** — `MixinApi.isCalendarKeeping`, `isBusiness`, `isPersistable`; no `?.()`, no structural cast. Packs import
  the kernel by package specifier; `KeptBarStation` imports only its own pack and the kernel.
- **P5** — controllers resolve the holder and pick rows; the mixin decides *already / not following*, the floor
  decides *derived*, `PressLogic` decides *public*.
- **P6** — above (D29, the fields table).
- **P7** — **no boot entry is added** (D32); every read follows an authored reference (the setting's board, the
  par line's supplier and exemplar, the follow's path).
- `props:` / `cast:`; no `container:`; rows state only their own (`lint:row-repeats`); folders ≤ 25
  (`lint:folders`); American English; module scope declares; no new exported helper; `ScheduleApi`, never a bare
  timer.
- **Gates this build must pass:** `lint:family` whole, and by name — `lint:books` (new), `lint:schema` (if `users`'
  doc gains the field), `lint:boot-entries` (unchanged, 67/68), `lint:instanceable`, `lint:view-keys`, `lint:command-views`,
  `lint:one-word`, `lint:openings`, `lint:presentation`, `lint:row-repeats`, `lint:folders`, `lint:imports`,
  `lint:module-scope`, `lint:object-verbs`, `lint:lib-statics`, `lint:whole-table`, `lint:duck-typing`,
  `lint:mixin-order`, `lint:host-escapes`, `lint:deploy-needs`, `lint:test-bootstrap`, `lint:shopfronts`. ⛔ No
  ceiling rises; a red gate is the wave's own work.

## Waves

Every wave ends at one commit `build(front-page W<n>): …`, with `pnpm test:near`, the touched packs' vitest and the
named gates green. **A delegated wave's brief carries, inline:** the surface rows and transcript lines it touches
verbatim; the boundary (anything perceivable not listed is a gap — stop and report; approved lines ship word for
word); P10–P13, P16, P34–P36 and B1–B7 as questions; the P4 recipe (never `typeof x.m`, `x.m?.()`, `"m" in x`; use
`MixinApi.isX`, a protocol mixin or an interface); *a falling count is not the deliverable, the reason is*; one agent
per worktree, wait on a PID; stage files by name, never `add -A`. **Fix, fix, fix — then verify:** batch fixes
before any check over ten minutes.

**W0 — probes, no product code.** ✅ (1) Fresh world, nobody inside: read `bank_accounts` / `bank_ledger` /
`contracts` — is the bar's account opened and the advance lent at boot, or only on first use (decides D31's
trigger)? (1a) Read content-packs' document policies for a shipped `program` (D33). (2) Confirm
D35 by posting from a bare rail and reading the limes gig. (3) Confirm a `props:` Persistable in a plain `Hall`
restores (the `Locker` precedent) and what its handle is. (4) `git fetch`; merge master if !916 or !918 landed.
(5) Check the box's checkout carries `docs/policies` and `books/`. (6) Record each result in this plan.
*Commit:* `plan(front-page): W0 probes`.

  ✅ **W0 results (2026-12-23, fresh world: `reset:db`, boot on 2093 in 7 min 16 s, nobody signed in).**
  - **(1)** The bar's house account **is opened at boot** (`bank_accounts` row for `/world/lounge/idea/business`,
    balance 0, created at boot) — the booted Business's first roster pass already calls `operatingAccountOf`. But
    the **advance is not lent**: the log reads *"/world/lounge/idea/business opened with no advance — treasury-short
    170 zorkmids (asked again at the next touch)"*, and `bank_ledger` is empty. The treasury on a fresh world holds
    **nothing**: its only alpha funding at that moment is the perpetual rule (`reserve.moneyPerActiveMember × active
    members`), and with nobody signed in since the reset there are **zero active members** (`holder_snapshots` and
    `users` both wipe nightly). The first sign-in made it lend at the next touch (the loan contract, 17000 minor,
    `rung: opening`). ⚠ **So D31's "any game hour, nobody inside" cannot hold as written** — see D31.
  - **(1a)** Documents reconcile three-way (content-packs.md § The three-way reconcile): a shipped document whose DB
    copy changed (feeds proven, a runner) and whose file did not is **kept**; both changed is a conflict, never an
    overwrite. A runtime save reuses the stored row (`writeDocument` keeps `sourcePack`). ⚠ But the `program` kind
    ships **no `shipped` trait** (`content/kinds/stream/program.yaml`: runtime-only) — see D33.
  - **(2)** D35 confirmed **by reading, not by a post**: on a bare rail `exemplarFor` is null, the limes bag row is a
    non-stackable container, so `byKind` is true and the phrase is `supply 48 /world/eternal-city/greengrocer/thing/
    produce-bag/limes` (a kind-bound gig counting 48 **bags**) while the reward prices ⌈48 ÷ 10⌉ = 5 bags. The run
    could not reach the limes line: with one player signed in, Mara on shift and `fireBeat('/lib/behavior/restocks')`
    twice, the first beat posted three gigs (the default batch) — gin 6 L for 83, vodka 5.25 L for 73 (cut to what the
    house could fund), soda-water 2 L for 7 — leaving 7 of the 170, so the limes line is never funded on a fresh
    house; and `forceCommand` is not reachable from `eval` (*"Nobody can make Mara do that"*). Category lines post as
    `{ kind: 'category', category, unit }` with a fractional `count` (5.25 L).
  - **(3)** A kept container as a `props:` entry in a plain room restores by the shipped rule: record `scope` = the
    prop row's own path, key (`owner` field) = `<room's template path>/<as>` — e.g. the testbed lockers
    `/world/testbed/thing/lockers` @ `/world/testbed/building/place/hall/lockers`; with no `as:` the part name is the
    row path (`…/place/greengrocer/world/eternal-city/greengrocer/thing/greengrocer-counter`). Restart restore is
    driven by `persistence-model.dirty` (lockers). So the bar's back-bar is `/world/lounge/thing/back-bar` @
    `/world/lounge/place/bar/back-bar` given `as: back-bar`.
  - **(4)** `git fetch`: master has not moved (0 behind); !916 and !918 have not landed.
  - **(5)** The alpha box runs a **full writable git checkout** (`/srv/saxonberg`, deployment.md; no sparse checkout
    in `deploy/`), so `docs/policies/` (tracked today: terms, privacy, running-your-own) and `books/` (once
    committed) are on it. Prod's image excludes `docs` (`.dockerignore`), hence D27's `!docs/policies`. `books/**`
    at the root reads **restart** in `DeployNeed` (anything else → fail closed), as D22 says.

**W1 — the floor on wall time** ✅ (D1–D7). `api/worldclock.ts` (+ logic), `api/mml.ts` + `mml/tags.ts` +
flatten test, `FloorLogic` (`nowS`, `arm`, `dateWords` → `when`), `VoteLogic.nowS`, `types` (`FloorWhen`),
`FloorSource` unchanged, the 17 reason rows (facts become `when`), `client/components/govern/floorWords.ts` +
`MmlRenderer` + the client formatter, `TestHarnessApi`/`testharness.yaml`/`TestAuthRoutes` (`wall-advance`), the
settings comments, `deploy/needs/build-front-page.yaml`. Convert `floor.dirty`, `floor-bodies.dirty`,
`standing-make-play.dirty` and the four unit files to wall jumps; rewrite `floor.soak.dirty` to real days.
*Acceptance:* a vote opened with a 7-day window survives a 30-game-day jump and closes on the first read after a
7-day wall jump; every floor wire file green on a fresh world; no `WorldClockApi` import left in `FloorLogic` or
`VoteLogic` except span conversion, if any.
  ✅ *Done (664e68e369).* The acceptance unit test is `vote.owned.test.ts` (*a 7-day vote survives a 30-game-day jump
  and closes on the first read after a 7-day WALL jump*); `floor.dirty` 18/18 (979 s) and `floor-bodies.dirty` 13/13
  (780 s) green on fresh worlds; `floor.dirty` step 16 also asserts a game-day jump leaves the vote open (B2).
  Decided in the wave: D36–D39. Surprises: the census missed `paths.dirty` (a Speaker election on game jumps —
  converted); `standing-make-play.dirty`'s two game jumps are not floor counts (a TPA ticket's hour, a claim's lapse)
  and were left; `floor.dirty` had drifted from paths !905 (a vote is named by its path) and from the law projection
  (D39); MCP's `plain()` turns `</when>` into a space, so a plain-text reader sees *6:00 PM .* (the drives allow it;
  the browser and the record read the words exactly). The 17 reason rows needed no edit — their date facts are
  `text` and a `<when>` is `Mml`.

**W2 — the public calendar** ✅ (D8–D11, D33). `FloorApi.calendarOf` + logic; `CalendarMixin` (methods,
fields, fork slice, `Mixins` unchanged); the two controllers, the base's resolver, the view, the rows; the merged
`calendar` view; `Body.calendarName` + the legislature's row; the saxonberg pack's program document and the
`stream.featuredProgram` row. *Acceptance:* the transcript, line for line, in a wire test; restart keeps follows; a shade reads
them.
  ✅ *Done (44417f11d2).* `public-calendar.dirty` 5/5 on a fresh world (1057 s, the world up in 541 s): every transcript
  line word for word with the world's dates, a restart keeps the follows, a shade holds them. Decided in the wave:
  D40–D44. Surprises: a shade cannot run `calendar` at all — the calendar is an app on a carried tuner and a shade
  carries nothing — so the drive reads the shade's follows by eval; `lint:controller-decisions` refused the merged
  view's ordering in the controller (→ `FollowedCalendars`, D43); `lint:mixin-clusters` reads the follows and the
  entries as two clusters on `CalendarMixin` (43 > 42) — not raised, the owner's call.
  ✅ *W2b — the owner's rulings on W2's gaps (2026-12-23).* (1) **Shade: accepted** — the calendar is a tuner app, so
  a shade gets the shipped refusal; its follows are kept and return with a body (the requirements' *Who carries it*
  line narrowed; drive step 5 already asserts the follows at the data level). (2) **Bare `calendar follow`** is a
  usage line, row `calendar-follow-what`: *Follow what? calendar follow <program, body or organization> — e.g.
  calendar follow the Compact.* (3) **`calendar add|delete --as <body>`** — one neutral line for both, the body's
  calendar name substituted: *The Compact's calendar is kept by its elections; nobody writes on it.* (the
  requirements' transcript and `public-calendar.dirty` step 2 carry the new words). (4) **`lint:mixin-clusters`
  42 → 43, owner-approved** — `CalendarMixin`'s follows and entries; every host carries both, so a split would be two
  mixins on identical hosts. Also: `lint:hand-matchers` (W2's red at `FollowedCalendars.ts:59`) — the merged view
  decided *its label already names its holder* by a lower-cased compare of the label with the holder's sentence
  name; now a program's calendar carries its authored `title` and an entry is the holder's own airing when its label
  IS that title (identity, no name match).

**W3 — the books** ✅ (D22–D25). `books/`, `gen-books.ts`, `check-books.ts`, `package.json` scripts,
`BooksProjection`, `AppApi.books`, the two skills, `docs/releases/README.md`. The first journal: the chart from
budget-slate § *The first books*, December's estimate, no bookings (the owner books real invoices through the
skill). *Acceptance:* unit tests for the parser's refusals and the month rule; `lint:books` fails on a hand-edited
export (step 17).
  ✅ *Done (e114c3f8db).* The journal (`books/saxonberg.beancount`: the chart, December's 244.00 estimate, no bookings), the export
  (`packages/server/books.json`, D45), `gen:books` / `lint:books` (server + root scripts), `BooksProjection.costsAt`
  behind `AppApi.books` (Public), `FrontFundCosts` in `@saxonberg/types`, the `books` and `notes` skills,
  `docs/releases/README.md`. `lint:books` was made red once on a hand-edited export (exit 1) and green again.
  Decided in the wave: D45–D46. Surprise: the game's resource reader is sandboxed to `packages/`, so the plan's
  repo-root export was unreadable (D45). `test:near` (611 files): the only reds are W2's (`lint:hand-matchers` at
  `FollowedCalendars.ts:59`, `lint:mixin-clusters` 43 > 42) and W8's still-unwritten `front-page.soak` drive.

**W4 — the page's reads** ✅ (D18–D21, D26, D27). `ContractApi.frontOrders` + `ParLine.piecesFor`;
`LedgerFold.setAnswer` + `StandingApi.unclaimedFund`; `frontHiring`'s `paid`; `PressApi.publicRelease` and both
routes; `FrontRoutes` slices `inside`, `play`, `fund`, `events` (5, with the body's rows and the undated row),
retiring `capitalHouse` and `links.privacy`; the types; `front.playBoard`; `.dockerignore`. *Acceptance:*
`FrontRoutes.test.ts` per slice — present, absent alone, frozen projection; B6 table re-checked for each new
anonymous read.
  ✅ *Done (cabecaabb1).* `ContractApi.frontOrders` (+ `ParLine.piecesFor`, which `restocks` now calls),
  `LedgerFold.setAnswer`/`unclaimed` (all six `answers.set` sites) + `StandingApi.unclaimedFund`, `Position.isPaid`
  behind `frontHiring`'s `paid`, `PressApi.publicRelease` + `GET /api/press/release/:id`, `GET /api/front/policy/:name`,
  `FrontRoutes` slices `inside` · `play` · `fund` · `events` (the body's rows, the undated row last, six sent),
  `capitalHouse` and `links.privacy` / `front.privacyUrl` retired (the client's two readers removed), the wire types,
  `front.playBoard`, `.dockerignore`'s `!docs/policies`, the terms' alpha sentence. **B6, each new anonymous read:**
  `frontOrders` — words and whole numbers, null for an audience board (no claimant, id, path or poster);
  `unclaimedFund` — one number, no holder; `publicRelease` — the public archive's rule in `PressLogic`, one 404 for
  absent and not-public alike; the policy route — two files by word; `inside` — a count; `fund` — dollars, never who.
  Decided in the wave: D47–D51. Surprise: W2b's new row pushed `/platform/reasons/calendar` to 26 files
  (`lint:folders`) — the follow rows moved to `reasons/calendar/follow/`.
  Checks: `test:near` 666/668 files green (the one red is `check-soak-drives`, W8's unwritten soak drive, as at W3);
  one world booted (front read, sign-in, `look`) — it found the policy route reading `$SAXONBERG_ROOT` (D49).

**W5 — the bar, staged, and the roles** ✅ (D28–D32, D34, D35, D19; D52–D58).
1. *Kernel:* `ConsignmentShelf.pieceFor(line)` and `Business.supplyCounter()` (moved from `restocks.ts`, which now
   calls them; D35's fix inside); `Business.openingOrders` (field, setter, `fieldMeta`); `ContractLogic`'s opening
   routine posts them after the advance (D31), with the trigger W0 decided; unit tests — installed once, not on a
   second stand-up, skipped and logged when unfunded or unpriced, escrow equals the rewards.
2. *trade-hospitality:* `KeptBarStation`, `KeptIceBin` + tests (restore, seed once).
3. *Lounge pack:* the four rows (board, bench, stocked back-bar, ice bin); `bar.yaml` (props by `as:`, the moved
   on-shelf props, the false header fixed); `business.yaml` (`openingOrders`, the duty's `shelf`/`board`/`bench`
   paths; merge with !918's lines). **`pack.yaml` is not touched.**
4. *The roles:* `Compensation` basis `negotiated`; the three seat rows; the guild ad's line; the clause on
   `hiring-through-guild` and `hiring-appointed-notice` (D19, verbatim).
*Acceptance:* `reset:db`, boot, nobody inside, **any game hour** → the three orders are on the board at once, pay
33 · 23 · 7, escrowed from the advance; walk in → the rail is stocked short on exactly those lines and a drink is
served; the keeper's next on-shift beat posts no duplicate; restart → same rail (a poured bottle at its level), same
orders, nothing restaged; `lint:boot-entries` still 67.
  ✅ *Done (b78cf5e571).* Master had not moved (0 behind) — no merge, so !916/!918's lines on `business.yaml` are still
  to meet (risk 4). The acceptance boot passed on a `reset:db` world (the narrowed live pack set): nobody inside,
  `/api/front`'s `play` read *Ale, a keg · 33 · Gin, two bottles · 23 · Lime, two bags · 7* within 36 s of the
  boot, escrowed 33 + 23 + 7 from the 170 advance, the float minted once (17,000 minor, memo citing Money Act 3.1);
  the rail stood short on exactly those lines and `order gin-tonic` was served; Mara's on-shift beat posted no
  duplicate (one new line, tonic, which the drink had used); a graceful restart (`killed: false`) kept the rail (the
  poured gin bottle at 0.7 L), the orders and the float, minted nothing, and the boot audit read *in balance*.
  Decided in the wave: D52–D58. Surprises: the kept back-bar the plan specified is refused by `lint:instanceable`
  invariant 15 (D52); W0's *"a fresh boot opens the account"* did not hold (D54); every produce bag and jar on
  Market Street shipped EMPTY (D55).

**W5b — owner rulings: follow by name, plural order words, laws** ✅ (D59–D62).
  ✅ *Done.* **Master merge 3443373b96** (7d7e0513a4, sanitation !918): *impact* — its removals (`Vacating`/`showOut`,
  `Exit.amenity`, `Location.amenities/norms/amenityAnswer/onEntered/onExited`, `lib/place/Norm.ts`,
  `MixinApi.isSupplied`) are named nowhere on this branch (`PersistentHall`, `Bar.ts` and W5's rows grepped clean);
  `business.yaml` and `bar.yaml` merged clean beside the cleaner seat, Stew, the lost-and-found box and the pocket's
  biome; ⚠ the restroom's two new par lines (toilet paper 600, soap 4) would have made the keeper's first beat post two
  more orders, so the opening rail now stages three rolls and four bars and stays short of exactly the three opening
  orders; `lint:row-repeats`' thing ceiling met at 845 (master's 846 − this branch's 1). `ActorSubject` touches no
  call here. Then D59 (follow/unfollow by name), D60 (plural countable goods), D61 (accepted as shipped), D62
  (`gen:laws`).

**W6 — the age mark, closing an account, the popup's server half** ✅ (D13–D16, D63–D65). `User`, `users.yaml`,
`Application.findOrCreateUserFromProvider`, `AuthRoutes` (flags, `?auth=age`, `POST /auth/age`, `ageAsked`),
`TestAuthRoutes`/`TestHooks` (`over13`), `PlayerApi`/`PlayerLogic.closeAccounts`, `TestHarnessLogic` (calls it),
`Login.enter`. *Acceptance:* no path mints an unmarked account (a test per door); closing leaves no `users`,
`account_links` or per-player row and touches no ledger line.

  ✅ *Done.* As D63–D65. A test per door: each provider (no answer → `null`, nothing written; with one, every save of
  the new account carries the mark), the older account (signs in unmarked, marked when the answer comes), the
  callback (`?auth=age` / `failure` / `success`, `&popup=1` riding each), `test-login` (`over13: false` stages the
  older account; the bench refuses the key), and the guest door (mints no account — unchanged). The boot (`reset:db`,
  test auth): a marked login's `ageAsked` true; `{ over13: false }` false, its socket given the notice and closed,
  `POST /auth/age {}` → `{ ageAsked: true }`, then `play` + `look` in the lounge; `{ under: true }` → `{ closed: true }`,
  signed out, no link, user or snapshot left, the log saying only *closed 1 account(s)*, the boot audit in balance.
  Surprise: `vacateOfficeForTest` is `@TestOnly`, so the purge's office phase could not move as written (D64).
  Checks: server `tsc` green; `test:near` 706/709 files (the reds: `check-soak-drives`, W8's unwritten drive, and
  `User.test`'s field list, fixed for `over13`); the named gates green at their ceilings.

**W7 — the page** ✅ (the design; D12, D16, D17; D66–D72). Rebuild `StartScreen` to `Home.dc.html` and the panel to
`SignIn.dc.html` — the inline styles are the spec (container-query grid at 960 px, the sticky panel, the phone
order by source order, the live section first when live); `services/age.ts`, `services/popup.ts`, `arrival.ts`;
new `front/{Houses,SignInPanel,AgeQuestion,Policy,Notice}.tsx`; `Latest` (5), `ComingUp` (5, undated last); the
footer's links; the real `Seal`; no `@` glow; the copy word for word. Remove the retired components and tests;
rewrite `StartScreen.front.test.tsx`, `FrontBlocks.test.tsx`. *Acceptance:* each of the six drawn states rendered
from a fixture `FrontResponse` in a unit test; the e2e front specs re-run.
  ✅ *W6b done (47d187c589):* the toilet paper's piece (D72). *Master merge 996f7ac324* (b69ba52e2a): five soak wire
  files only (assembly, ceramics-b, cover, river-a, river-d) — nothing this build's drive exercises.
  ✅ *Done.* `StartScreen` rebuilt to the design (`front/{Bands,Houses,SignInPanel,AgeQuestion,Policy,Notice}`,
  `Latest` 5, `ComingUp` 5), `services/{age,popup}.ts`, `arrival.ts`'s two follow-ups, the popup's answer in
  `main.tsx`; `ShowTile`, `Hiring` and the persistence-copy test removed. Each drawn state renders from a fixture
  `FrontResponse` (`StartScreen.front.test.tsx`: launch, busy, full, quiet, the phone's source order, the panel's
  age question and refusal, the two views). Decided: D66–D71. Surprises: the masthead had lost *acting* (D69); the
  client's color gate (D66); the old e2e specs already asserted retired copy (*nothing you make is kept*).
  Not on the surface and reported: the roles' lines read their seats' own labels (*keeping the peace as a
  constable, for the Constabulary*, not the design's *keeps the peace*); *The full calendar* has no public page.

**W8 — the drive, the walk, code-complete.** `packages/wire/tests/front-page.dirty.wire.test.ts` (every blocking
step that has no browser), `e2e/tests/front-page-walk.spec.ts` (the browser steps and the Govern screen's dates),
`floor.soak.dirty` and a `front-page.soak` file named for the lane. `lint:family`. Push, open the MR **ready**,
report its number; then the blocking drive once and the record below. `pnpm test` runs at `/finalize`, not here.
  ✅ *W8a done (753b8b8725) — the files; the MR, `lint:family` and the drive record are the parent's.*
  `front-page.dirty` (steps A–I, 9/9 on a fresh world, 789 s with its boot and one restart) maps every requirements
  step to a test, a sibling drive (`public-calendar`, `floor`, `hiring`, `aether-devices`) or the walk, in its header;
  `front-page.soak.dirty` is S2 (S1 stays `floor.soak.dirty`) and clears `check-soak-drives`; `front-page-walk.spec`
  is the browser steps and the Govern screen's dates in two zones. `hiring-walk` keeps only its application steps and
  `front-page-sources-walk` only its character-select step (the page they read is gone); `hiring.dirty` and
  `front-page-sources.dirty` read paid seats and the *Acting* masthead (not re-run). D73–D76. Surprises: the drive
  found the lime order undeliverable (D73); the masthead is absent on a reset world until the founder signs in (D74);
  Stew carried a delivered keg from the receiving bench to the lost-and-found (reported, not fixed).
  The walk: all seven tests green in one pass on a fresh world (5.0 min, three walks together), the Govern screen's
  vote read in New York and Tokyo; `hiring-walk` green after its founder vacates the Prime Minister's seat a sibling
  walk takes (order-safe now, as `front-page-sources-walk` puts the Compact character back), and `enterWorld` picks the
  first card when an account opens on the list. `arrival.spec`'s two reds (the *since you left* copy, the human
  species button) are not this branch's: neither the spec's tests nor `CharacterSelect`/`CharGenStage` changed here.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `calendar follow/unfollow` | subcommands of `calendar` | `CalendarApp` on every person (shipped loadout) | the two lists on the body | the holder is read by the typed path | `path` required — the view gives the bare form a usage line, never a silent miss |
| `calendar --as <body>` | shipped option | same | the body document + its elections | `FloorApi` loads the body by path | `no-such-body` falls through to the organization resolver |
| floor dates | unchanged verbs | unchanged | wall seconds on votes/events | reconcile on read | — |
| `testharness wall-advance` | subcommand | test world only (`testharness`' own gate) | the offset | — | `<dur>` required |
| Play's orders | none (the page) | — | `front.playBoard` → the bar's own board path; `openingOrders` on the house | the gigs are contracts, read by the board's path — **no room loaded**; the booted Business's stand-up installs them | an unset or audience-bound board → slice absent |
| the bar's stock | none | — | the kept row's `props:` | the room's `props:` → `restoreOrSeed`, when the room first loads (a visitor, or the Warren designating a host) | — |
| the roles' pay words | `job ad`, `job apply` (shipped) | shipped | the seat's `compensation` | shipped | — |
| Fund | none | — | `books/books.json`; the fold | first read loads the projection; the fold is warmed at boot (shipped) | no export → row absent + one diagnostic |
| the age mark | none | — | `User.over13` | the session's account | a missing flag mints nothing |
| a notice's page | none | `?notice=<id>` | the release | one keyed read | an unknown or non-public id → 404, the page says so |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| the page matches every drawn state, real or absent | W4, W7 |
| under 13: one line, nothing created, remembered; this month refused | W7 (D12), W6 |
| every new account marked; every older one asked once | W6, W7 |
| Terms and Privacy readable; the alpha sentence | W4, W7 |
| the bar serves at once; orders within minutes unvisited; a restart keeps both | W0, W5 — staged: true at any game hour, with no room loaded |
| Make: applications, open seats; paid, rate agreed | W4, W5 |
| Fund: costs (estimated until booked), unclaimed incl. 0, claiming moves it | W3, W4 |
| every notice has a page; the weekly notes posted by the Office | W4, W7, W3 (the skill) |
| Coming up: the next broadcast; Speakers undated then dated; no other office | W2 (the shipped program), W4 |
| every floor deadline real; none ends on a game jump | W1 |
| default follows; follow/unfollow; survive a restart | W2 |
| popup sign-in; the broadcast keeps playing | W6, W7 |

Nothing is unmapped.

## Test & gate strategy

**Unit:** the MML tag (parse, flatten, not inert); the server formatter at DST edges; `FloorLogic` reconcile on a
stubbed `wallNowMs`; `calendarOf` per phase; the follow arithmetic (defaults, unfollow a default, a new default);
the books parser and month rule; `piecesFor`; `setAnswer`/`unclaimed` through gift → link → unlink → refold;
`services/age.ts` at 155/156/157 months and across a year end; `closeAccounts`; each `FrontRoutes` slice. **Only the
drive proves:** the bar from a fresh boot, a restart, the popup, the page's states.

**Blocking drive** (the exit criterion) — the requirements' 32 steps, paces as written there (all `instant`; none
is a span). The staged ones and their tools:

| steps | staged with |
|---|---|
| 8 | `test-login { over13: false }` |
| 10, 10a, 12 | `reset:db` + a fresh boot at whatever hour the kept clock holds (no clock staging — and once at an uncovered hour, to prove no shift is needed); restart by PID; deliver every order to empty the board |
| 16, 17 | a fixture journal through `gen:books`; a hand-edited export |
| 18 | `POST /auth/test-twitch {op:'support'}` with an unlinked chatter; `test-login linked:` |
| 22 | the shipped program gone live (`/auth/test-platform`), `GET /auth/test-front?now=` |
| 26–28 | `POST /auth/test-standing` for the count; **`testharness wall-advance`** (new, W1); `testharness setting` only where a window must be shortened |
| 30 | restart by PID |
| 2, 21, 31, 32 | the walk (a browser); `test-front?now=` for dates |

**Steps 10, 10a, 11 as built:** 10 — after the reset and with nobody visiting, Play shows *Dave's Bar is buying
supplies* and the three staged orders at once; a player walks in and is served. 10a — after a restart the rail and
the orders read back as they were, and no order was posted twice. 11 — a player **delivers** the top order (buys
at Market Street, sets it on the bench): it leaves Play and the next moves up (G2). **B2:** each checkpoint is made to fail once before it is trusted — in
particular 5 (assert the guest count did not move *and* no request left the page), 10 (assert the
keeper is **not live** when the orders are first read — otherwise a lucky shift passes it), 10a (a restaged rail would
also pass a naive *has stock* check: compare a poured-from bottle's level; count the orders, not their presence), 27 (assert the vote is still open after the
game jump before the wall jump).

**Soak drive** (the lane, after merge, never blocking): S1 `floor.soak.dirty.wire.test.ts` — a Speaker election on
real days across a nightly restart; its staged twin is steps 26–27. S2 `front-page.soak.wire.test.ts` — a week of
restocking; its staged twin is steps 10–12.

`pnpm test` runs once, at `/finalize`. Between: `test:near`, the packs' vitest, the gates.

## Risks & opens

1. **The two halves of the bar's opening state are authored separately** (the shelf's `props:` and
   `openingOrders`): if they disagree, the keeper's first beat posts the difference. Step 10 asserts she posts
   nothing new; nothing static checks it.
2. **Stored floor records in game seconds** (D2) — if the live box holds any bill or election, the deploy's clear
   is mandatory; the MR says so in its first line.
3. **The opening install prices from live counters**, so it loads two Market Street rooms once per reset; if
   W0 finds that a load at stand-up is unsafe (boot order), the install runs on the roster's first tick instead.
4. **`business.yaml` and `Avatar.enter` are touched by !916 and !918.** Merge master before W5/W7; never resolve by
   `checkout origin/master -- <file>` (worktree rule 7).
5. **The kept shelf** is the build's one persistence change: duplicated props on restart (the things the room
   placed on the old back-bar) and a poured bottle's restore are the two failure shapes; step 10a checks both.
6. **The popup** depends on the session cookie set in the popup being sent on the opener's next fetch (same site in
   production and in dev); a browser that partitions it falls back to the redirect only if the client notices — the
   client treats *popup closed and still unauthenticated* as *retry by redirect*.
7. **`docs/policies` in the image** — `.dockerignore` un-ignores it; W0 confirms the box.
8. **The weekly notes** may exceed `press.bodyMaxLength` (4000); it is a setting the Prime Minister may raise.
   The broadcast has one name everywhere, the program's title (the transcript was made consistent).
9. **`inside` counts sockets**, so one person in two tabs is two — shipped behavior, now more visible.
10. **Stop and ask** rather than guess: any transcript line that cannot ship word for word; any gate that only a
    ceiling rise or an `@internal` would satisfy; any wave that wants a boot entry.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| a per-instance civic zone | the one fallback-zone read behind `Mml.when` | personal-calendar-slate (a setting) |
| the calendar's entries crossing to other bodies | `forkSlice_Calendar` (follows only today) | personal-calendar-slate § *does not cross* |
| one follow substrate | `calendarFollowed` / !916's `follow` kind | api-normalization-slate Part 8 |
| the bar's demand trace, a runners' list | `ContractApi.frontOrders` | demand-slate § 6 (build list #4) |
| the crawl never sees the bar's board | `StreamLogic.arrivalPlace` walks Warren members | a `deferred` issue, named in the MR |
| a negotiated rate recorded per holder | the `hire` document | livelihood / agreements slate |
| a player-facing account deletion | `PlayerApi.closeAccounts` | front-page-slate § Compliance |
| the books by office, accrual, the inference write path | the journal's chart | budget-slate opens |
| the keeper's uncovered hours (accepted, G1) | the head-bartender seat's roster | lounge-slate |
| a static check that a house's opening stock and opening orders agree | `lint:openings` | a `deferred` issue |
| the haulage board's shared identity elsewhere | every other venue's `works-board` prop | a `deferred` issue |

## Critical files

Read first, in this order: the requirements; `docs/design/front-page/accepted/{BuildNotes,Home,SignIn}.dc.html`;
`packages/server/src/backend/FrontRoutes.ts`; `packages/client/src/components/StartScreen.tsx` and `front/`;
`packages/server/src/mud/platform/idea/api/FloorLogic.ts` (`nowS` :3108, `arm` :1991, `dateWords` :3099) and
`VoteLogic.ts` :665; `packages/server/src/mud/api/worldclock.ts`, `api/mml.ts`, `api/mml/tags.ts`;
`packages/server/src/mud/lib/calendar/Calendar.ts` and `platform/idea/cmd/social/gathering/calendar/`;
`platform/idea/standings/LedgerStandings.ts`; `platform/idea/catalogue/AuthorshipProjection.ts`;
`packages/server/src/mud/lib/behavior/restocks.ts`; `packages/content/panterasbox-lounge/{pack.yaml,
content/world/lounge/place/bar.yaml, content/world/lounge/idea/business.yaml}`;
`packages/content/trade-hospitality/src/thing/BarStation.ts`; `packages/server/src/services/auth/AuthRoutes.ts`,
`backend/Application.ts` :468, `mud/platform/idea/Login.ts` :207,
`mud/platform/idea/api/TestHarnessLogic.ts` :1605; `packages/client/src/services/arrival.ts`;
docs: `client-shell.md § The front door`, `floor.md § Reconcile on read`, `calendar.md`, `standing-ledger.md`,
`residency.md § Keepers that run with nobody online`, `persistence.md`, `budget-slate`, `docs/testing.md § The soak
lane`.

## Drive record

*(appended at build time)*
