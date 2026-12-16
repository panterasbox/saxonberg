# Standing — Make and Play — implementation plan

Executes [standing-make-play-requirements](../requirements/standing-make-play-requirements.md) (go-live build list #7).
**Kind:** feature. **Leads from:** kernel; first consumers are the alpha's own content (the lounge, Dave's Bar, Market
Street, Saxonberg) and its moderation roles. It makes Make and Play **earn**, as lines on the one standing ledger: Make by
a rate per unit of play (content and code on separate lines) and by awards the law writes down; Play by milestones, a
schedule of tropes written in law, and debt. It makes the law's numbers live, reads authorship of packs and code from
git, binds a **probe** of four clauses to code, gives the Labor House its double majority, rebalances zorkmids against
the bar, and renames the lounge.

> ⛔ **Read § Risks & opens first.** Eleven **product gaps** were found at plan time (P16). Three of them stop a drive
> step as the requirements wrote it (steps 4, 7, 9, 13). They are returned to the owner; nothing here decides them.

Seeding slates: labor-standing-slate § 9c · standing-mint-slate Part 14 · moderation-slate § 25a′ · tropes-slate § 6a ·
daves-bar-slate § *Prices, wages and ordering* · tech-tree-slate § 6b, § 6d (the `@law` palette and the receipt recorder).

---

## Grounding

Verified 2026-12-16 on `build/standing` at `c527584422` (merged with `origin/master` `9fec6d9886`). Paths are under
`packages/server/src/mud/` (**S/**) or `packages/content/` (**C/**) unless written in full.

### Standing today

- **`S/api/standing.ts`** (`StandingApi`, 681 lines) forwards to three logic singletons: `StandingLogic`
  (`/platform/idea/api/standing`, the ledger, 1,106 lines), `ConsumerLogic` (`…/consumer`), `LaborLogic` (`…/labor`).
  `STOCK_LEVEL` (:85) is `{consumer:'character', labor:'account', capital:'account'}`. `standingOf` (:294) reads consumer
  from `ConsumerLogic`, labor as `withAwards(LaborLogic.standingOf)`, capital from the ledger. `rollOf(stock)` (:446,
  gated to `VoteLogic`) scans `User` and reads each account's Compact character. `append`, `recompute`,
  `stageStandingForTest` are `@TestOnly`. `award`, `reverse`, `lines`, `terms`, `post`, `withdraw`, `ledger` carry **no
  gate at the Api**; the office check is inside `StandingLogic` (`seatKeeping` :239, `keeps` :249 —
  `CompactApi.holdsOffice`; the `keeps:` list is on the office rows `C/platform/content/compact/offices/{receiver-general,prime-minister}.yaml`).
- **`S/lib/standing/StandingLine.ts`** — kinds `gift|award|match|plus-one|reversal|post|withdraw` (:41); `stock` defaults
  `'capital'`; fields `stock n day at kind holder display source money split broadcast terms era units outcome cites
  reference reason words label by edition version rate`. No rule, act, week or parts. A line's reference is the
  ledger-wide integer `n`, printed `#0001` by `refOf` (`StandingLogic.ts:561`), parsed by `lineNumberOf` (:702,
  `/^#?0*(\d+)$/`). `n` is allocated in `writeLine` (:268) inside the `serially` queue. An award's holder is the
  character identity path (`StandingLogic.ts:797`).
- **`S/platform/idea/standings/LedgerStandings.ts`** — `LedgerFold`: `units` (`<stock>|<holder>` → era → centi),
  `answers` (holder → Compact subject), `eraWeight`, `reversedBy`, `holderOf`. **No decay anywhere in the fold.**
  `Decay.byHalfLife` is used only by the event logs (`LaborLogic.ts:177,245`; `ConsumerLogic.ts:248,351`).
- **`standing_ledger`** (`packages/server/src/schema/standing_ledger.yaml`): `reset: keep`, `sandbox: refuse`; indexes
  `{n}` unique, `{source.service, source.eventId}` unique partial, `{holder, at}`, `{kind, at}`, `{stock, holder}`.
  ⚠ `users` is wiped by the nightly reset when it is on, so a line held by a character identity can answer to nobody
  after a wipe (true of shipped merit awards today).
- **Bands** — `S/lib/standing/Band.ts:20–44`: five words (`dormant nascent familiar established pillar`),
  `DEFAULT_BAND_THRESHOLDS` 0/1/5/20/100. The setting `influence.bandThresholds`
  (`C/platform/content/settings/social/influence.yaml:7`) is read by four private `bandThresholds()` copies:
  `LaborLogic.ts:103`, `ConsumerLogic.ts:117`, `StandingLogic.ts:77`, `RenownLogic.ts:~612`. `StandingLogic.ts:628`
  has `BAND_ORDER`. Unconfigured `fromScalar` callers: `api/standing.ts:297`, `InfluenceStanding.zero`,
  `ProfileLogic.ts:257,461` (renown). The client holds no thresholds; it shows band names the server sends.
- **The labor tap is deleted, not flagged off** (floor W0, `09a66926cb`): `LaborLogic.ts:313–316`. The same commit
  removed `locationTemplatePath` and `actorIdentityPath` from `CommandDispatchedPayload`
  (`S/lib/events/CommandDispatchedEvent.ts:26` is `{subjectId, commandId, at, realAt}`; emitted at
  `S/lib/command/CommandGiver.ts:1373`). `LaborEvent` (`S/lib/standing/LaborEvent.ts`, `labor_events`, `reset: wipe`)
  is one row per **(author, actor, bucket)**. `LaborStanding` (`labor` collection) is its materialized aggregate.
  `CreditRouting.resolve` (`S/lib/standing/CreditRouting.ts:55`) has **no production caller**.
- **Consumer** — `ConsumerLogic.ts`: `GRANT_WEIGHT = 1` (:40); `grantImpl` (:193) writes a `consumer_events` grant row,
  called from `Avatar.recordFirstArrival` (`S/lib/character/Avatar.ts:1359`, the grant at :1379); `regrant` from
  `CompactLogic.ts:252`. Play is `grant + max(0, renown) × participation` (:370–383). `lockDispatchEvent` (:436) only
  holds the `restrictSubscribe` claim on `CommandDispatchedEvent`; the one listener is `Ship.ts:890`.
- **The `standing` view** — `C/platform/content/platform/cmd/social/people/standing.yaml` (options `ledger`, `held`;
  subcommands `terms post withdraw award lines reverse`); controllers `S/platform/idea/cmd/social/people/StandingController.ts`
  and `…/people/standing/Standing{Terms,Post,Withdraw,Award,Lines,Reverse}Controller.ts` over `StandingActControllerBase.ts`.
  Reason rows at `C/platform/content/reasons/standing/standing-*.yaml`, plus `reasons/compact/standing-{make-none,play-grant}.yaml`
  and `reasons/privacy/standing-{kept-private,not-yours}.yaml`. ⚠ `linesImpl`'s header always says *"Capital lines
  under …"* (`StandingLogic.ts:876`) and a reversal always says *"filed by the Receiver-General"* (:607).

### The law today

- **`C/compact-law/content/kinds/law.yaml`** already states the design this build implements (:101–109): *"THE LAW IS
  THE RECORD OF TRUTH for a legal parameter; settings is its PROJECTION… The installer projects `value`; `config`
  refuses a key a law names."* **Neither half exists**: no code parses `articles`/`provisions`/`parameter`; there is no
  `LawCatalogue`; the only runtime reader of `law` documents is `FloorLogic` (`LAW_KIND` :107, drafts and enactment,
  `DocumentApi.enactLaw` :1799, `getLawsRoot()` per body). `OfficeCatalogue.ts:57` checks a citation's syntax only.
- A provision's citation is `<leaf>/<id>` (`standing-act/S.1`); ids are never reused. `parameter` has two shapes: scalar
  `{key, value}` and **parallel arrays** `{key: [a,b], value: [x,y]}`. ⚠ `standing-act/S.3`'s value
  (`[[dormant,0],…]`) does not match the setting's JSON (`[{"name","min"}]`), and its text restates the numbers.
- **`standing-act.yaml`** arts. 0–5 describe the retired model (participation, `play = max(0, renown) × participation`,
  *"shown only as a band, never as a number"* 4.1). **`votes-act.yaml`** art. 4 (:101–123) is written, `state: uncodified`;
  4.2 names `votes.labor.headFloor` = 100, a key in no settings file and not in `AppSettingKeys`.
  **`constabulary-charter.yaml`** § 5 + S.3 (`constabulary.constableWage` 0). **`money-act.yaml`** 2.1 (conservation,
  citing `conservation-of-money/1.1`), 2.3 (every movement recorded). `C/compact-law/content/law/rules/conservation-of-money.yaml`
  and `…/law/nature/newton-cooling.yaml` exist. ⚠ **The Public Channels Act is not a law row anywhere** (docs only).
- **Settings** — `S/lib/config/AppSettings.ts` (`AppSettingKeys`, `AppSettingTiers` total over the keys, `SettingTier`
  :2979); `S/api/app.ts` (`setting` :126, `setSetting` :146, `tierOf`/`seatFor`/`whoSets` :160–176) →
  `S/platform/idea/api/AppLogic.ts` (`setSetting` :121–155: tier → `holdsOffice` → `valueFits` → write). `config`:
  `C/platform/content/platform/cmd/system/config{,-show,-set}.yaml` → `S/platform/idea/cmd/system/config/ConfigSetController.ts`.
  The `settings` content kind is **merge-missing** (`PackLogic.ts` `settingsStrategy` :1957, `planMergeMissing` :2641):
  a reinstall never overwrites a live value, so the law's projection cannot ride it.

### Tropes, beats, the records

- **`S/lib/narrative/Trope.ts`** — no version field. `repeat` diminishes over the trope's own **trait rows**
  (`NarrativeLogic.ts:189`, `DispositionEntry.find({owner, trope})`), so a trope that writes no trait never diminishes.
  **`S/lib/narrative/Beat.ts`** — `BEAT_VOCABULARY_VERSION = 1` (:27), 14 detected beats. **`TropeCatalogue.ts:23`** —
  `LOOK_BACK_BEATS = {attempt, aid, promise, harm, yield}`: an earlier plot step may not name `give`. `bindStep`
  (`NarrativeLogic.ts:80`) lets two cast roles bind one person. **`fire`** (:223–289) holds the binding, the factor and
  the act id, and writes trait/regard/renown only. Matches queue per chooser (`matching` :359). No collection records a
  match as such.
- **Durable beat sources** (`afterSave` → `NarrativeApi.recorded`): `LedgerEntry` (`bank_ledger`: a `transfer` leg
  between two parties → `give {what:'money'}`), `ContractEvent` (`claimed`→`promise`, `fulfilled`→`keep`,
  `breached`→`break`), `AccountabilityEvent`, `TranscriptEntry`, `ChattelEvent` (unrequited transfer → `give
  {what:'goods'}`). `NarrativeApi.occurred` (`S/api/narrative.ts:91`) admits three mixin seats (`Bonded`, `BeliefStore`,
  `DonationBank`); `lint:characterization` counts them.
- ⚠ **`give` of coin writes no row and fires no beat** (`GiveController.ts:99` moves the item; coin is unstamped).
  **`pay <who> <amount>`** (`PayController.ts:120` → `postTransaction`) is what produces the `give` beat; `pay --cash`
  does not.
- ⚠ **`job quit` is the employment exit and emits nothing** (`JobQuitController` → `EmploymentLogic.quit` :2731). The
  `break` beat comes from **`job abandon`** (`ContractLogic.abandonImpl` :764 → `breachClaim` :455) and from lazy claim
  expiry (`expireStale` :509).
- **Rows** — `C/morality-commons/content/tropes/` holds 20; the seven the schedule names exist; `standing-a-round` does
  not. `lint:tropes` rule 3 forbids only a **manifest** dependency on the roster (`scripts/check-tropes.ts`).
- **Moderation** — `S/lib/moderation/ModerationEvent.ts`: kinds `act amend report flag appeal resolve mode tune court`;
  every row carries `seat: {organization, position, label}` and `actorPlayerId`; a `resolve` row carries `resolution`
  and `refers`; a court outcome is a `court` row with `refers` and `court: {case, outcome}` written by `enterCourtImpl`
  (`ModerationLogic.ts:1966`). One writer, `append` (:433); no `afterSave`, no event. `moderation_events` is `reset:
  keep`. **There is no challenge window of any kind in code or settings.** A court case exists only over a **hold**
  (`CourtLogic.isHold`), so a dismissal has no route to the court. Grants: `Position.moderates` read by `grantsOf`
  (:295); reach by `reachOf` (:361). Only the Constabulary's two positions carry a grant
  (`C/platform/content/compact/constabulary.yaml:36,56`). ⚠ **The Post's moderator seat and the studio's show-moderator
  seat carry no `moderates:` grant** (`C/saxonberg/content/world/saxonberg/post/idea/saxonberg-post.yaml:13`,
  `…/studio/idea/panteras-box-studios.yaml`); the **Sergeant at Arms has no organization or seat**.
- **The first walk** — `S/lib/place/Cartographer.ts` `recordArrival` (:423–446) writes a `walked` place claim through
  `NavigationApi.recordPlace`; `growMap` (`NavigationLogic.ts:1267`) knows whether the claim is new and tells nobody.
  The map is **per character** (`/home/<playerId>/map/<locality>`).
- **Contracts** — `S/api/contract.ts`, `S/platform/idea/api/ContractLogic.ts`, `S/lib/employment/{ContractRecord,ContractEvent,Condition}.ts`.
  `CONDITION_TEMPLATES = [delivery, supply, watch, clean]` (`Condition.ts:79`) — a closed vocabulary. `resolveIssuer`
  (:547) admits a player or, with `--business`, a **Business**. `/compact/executive` and `/compact/treasury` are
  `/platform/idea/Organization` rows: **neither can post a gig.** Settle is `completeImpl` (:835–962); the issuer's
  `onContractSettled` hook (:950) fires only for a Business. `BankingApi.appropriate` (`S/api/banking.ts:315`) and
  `treasury appropriate` ship.
- **Accounts** — `S/lib/identity/User.ts` (`playerIds`, `compactPlayerId`, `compactCharacterId()` :142,
  `twitchProfileId`/`kickProfileId`/`googleProfileId`); `accountOf` in `CompactLogic.ts:100` is module-private.
  Linking: `packages/server/src/services/auth/PassportConfig.ts` (`twitch-link` :305, `kick-link` :459),
  `AuthRoutes.ts:173` `setupLinkRoutes`, `Application.linkProvider` (`packages/server/src/backend/Application.ts:751`),
  which ends in `capitalAccountChanged`. Client: `packages/client/src/components/settings/SettingsPanel.tsx:286–294`.
- **Real time** — `S/lib/time/WallTime.ts` is IANA-zone aware (`weekday`, `plusDays`, `atTime`); `Program.nextShowAt`
  already computes *Saturdays at 10:00 America/Los_Angeles*. No job arms a timer from it. The nightly archive
  (`ArchiveApi.armNightly`, `S/api/archive.ts:106`) is the one self-re-arming wall-clock job, registered in
  `WorldClockRegistry.registerSystemSchedules` (:666). `testharness` (`C/platform/content/platform/cmd/system/testharness.yaml`,
  `requiresTestWorld`) has `archive-night`, `clock-advance`, `sanction-clock`.

### Authorship, the proxy, the build

- **`authoring_events`** (`S/lib/standing/AuthoringEvent.ts`): `path author kind at realAt agent?`; four writer modules
  (`TemplateLogic`, `DocumentLogic`, `SourceTreeLogic`, `EvalController`). `authorOf` is an exact-path match, earliest
  row. Pack installs write none; `PackLogic.principalOf` (:2276) reads `getTemplatePath` (lineage). There is **no
  path → pack resolver** and no `sourcePack` accessor on `Template`. `GitLogic` commits in-game work as
  `"<Name> <playerId@saxonberg.local>"` under committer `box@saxonberg.local`.
- **Git** — 11,158 commits: 11,117 by `bobalu@panterasbox.com`, 41 by a second address. No `.mailmap`, no
  `.git-blame-ignore-revs`. 6,395 YAML files under `packages/content`.
- **The proxy** — `S/api/proxy.ts` (`#runPipeline`, `registerInterceptor` :156); the gate's success path is
  `SecurityApi.#proceed` (`S/api/security.ts` ~:1746, already calls `target.touch()` per call); statics go through
  `#wrapStaticDescriptor` (:637). Metadata-only decorators exist (`@Final`, `@Shadowing`). `ExecutionContextApi`
  (`S/api/execution-context.ts`): `FrameToken.root` is O(1); **there is no per-root scratch**. A plain value class
  (`HouseCount`) is not proxied — a binding must sit on a Stuff method or an Api static.
- **Generation and deploy** — `pnpm gen:schema` (`packages/server/scripts/gen-schema.ts`) writes committed, bannered
  files checked by `lint:schema`. The dev box runs from a writable git checkout at `/srv/saxonberg`; `deploy/dev/update.sh:33`
  stamps `SAXONBERG_BUILD_SHA`. A prod image would have no `.git` (not built yet). No `*.law.test.ts` exists.

### The money and rename censuses

- Every site in the requirements' rebalance table is verified at its line (bar-menu.yaml :44–69, 26 priced lines;
  lounge business.yaml :47/:149/:294–295; carrier.yaml :25; outfit.yaml :56; `Tariff.ts:76`; `restocks.ts:100`;
  `cellars.ts:124`; `farms.ts:73`; `delves.ts:51`; `consigns.ts:94`). No law row prints a changing number. Tests that
  move: `S/world/lounge/__tests__/bar-content.test.ts:131` (`reward: 30`) and
  `S/platform/thing/__tests__/Tariff.labour.test.ts:56–76` (wage 6). `eternal-city.dirty.wire` and
  `market-street-rows.test.ts` assert only unchanged values. 12 stale *"(minor units)"* comments (list in W9).
- `saxonberg-lounge`: 130 hits in 86 files (docs 61, wire tests 31, server 21, content 11, root 6), plus the live
  `pack_installs.packId` and every row's `sourcePack` stamp. *The Lounge* as a display string is one value:
  `C/saxonberg-lounge/content/stuff/idea/Locality/the-lounge.yaml` `name: The Lounge`; the client's crumb reads it.

### Siblings in flight

`build/species` (touches `NarrativeLogic.fire`'s trait writes), `build/money-sweep` (the matcher queue → `SerialQueue`),
`reqs/live-ops`. Merge risks only; none builds standing.

---

## ⭐⭐ New substrate

### The reuse ledger (the slates had none — written here)

| concept this build needs | what already does it | verdict |
|---|---|---|
| a credit a person can open and a court can reverse | `StandingLine` + `StandingLogic.writeLine`/`reverse` | **reuse** — every credit is a line; no second ledger |
| standing that fades | `Decay.byHalfLife` (event logs) | **reuse**, applied in the fold |
| an office-kept chamber | office rows' `keeps:` | **reuse**; Play has no row, which is the refusal |
| a number the polity sets | `AppSettings` + tiers + `whoSets` | **generalize** — a law-named key is a third answer |
| a law's text | `law` documents, `FloorLogic` enactment | **reuse**; a reader of provisions is missing |
| a catalogue of rows citing law | `OfficeCatalogue` | the shape for `LawCatalogue` |
| a fact that pays | the moderation record, the map's `walked` channel, `contract_events`, the arrival | **reuse** each as a trigger; no new record |
| a moral reading of conduct | the trope matcher | **reuse**; one more write, declared in law |
| who a player is with | `User.playerIds`, `AccountSubjects` | **reuse** through one predicate |
| who wrote a path | `authoring_events` + `ProvenanceApi.authorOf` | **generalize** to shares; git fills packs |
| who gets Make for a place | `CreditRouting` | **replace** (deleted, C2) |
| one row per player per bucket | `LaborEvent` | **reshape** (it has no production rows) |
| who is acting, and the act | `ExecutionContextApi` roots and continuations | **generalize** — a presence set on the root |
| seeing every call | the call-security proxy | **reuse** — one flag check |
| a wall-clock week | `WallTime`, `Program.nextShowAt` | **reuse** |
| a job that re-arms itself on the wall clock | `ArchiveApi.armNightly` | the shape |
| a wizard tool that forces a job | `testharness archive-night` | the shape |
| linking an outside account | `twitch-link`, `Application.linkProvider` | the shape |
| a held credit under an unlinked identity | Fund's `twitch:<id>` holders and `--held` | **reuse** (`git:<email>`) |
| counting a house | `HouseCount` + `HouseRule` | **generalize** the rule argument (floor.md's deferred seam) |
| generated, committed, lint-checked data | `gen:schema` + `lint:schema` | the shape |
| posting paid work | the gig board (`ContractApi`) | **reuse**; an Organization issuer is missing |

### What is new (P1), with P10–P13 per item

| # | item | ledger / *genuinely new* | P10 metadata a document | P11 no caller branches | P12 no synonym | P13 right host |
|---|---|---|---|---|---|---|
| N1 | **`Law`** value class (`S/lib/governance/Law.ts`) — a `law` document read as provisions: parameters, award clauses, schedule entries, clause weights | *genuinely new*; searched `LawCatalogue`, `parameter`, `articles` — no reader | ✓ a value class over a document | n/a | no — nothing parses provisions | `lib/governance/` holds `Body`, `Office` |
| N2 | **`LawCatalogue`** (`S/platform/idea/catalogue/LawCatalogue.ts`) | `OfficeCatalogue` shape | ✓ reads documents | ✓ one index | no | `catalogue/` role folder |
| N3 | **`law()` decorator + `Clause` ids** (`S/lib/security/Law.ts`) | *genuinely new*; designed tech-tree § 6b | n/a (annotation) | ✓ | no — `@hook` is a TSDoc tag, `@Final` gates | the Decorator category's home (sign-off S1) |
| N4 | **the root's presence set** — `ExecutionContextApi.notePresence` / the root sink | *genuinely new*; nearest are frame metadata (top frame, allowlisted) and `CommandContext` notes (per command, not per root) | n/a | ✓ one sink | no | the root is the execution |
| N5 | **`StandingWeek`** value class (`S/lib/standing/StandingWeek.ts`) | over `WallTime` | n/a | ✓ | no — `WallTime` has no "week closing at" | `lib/standing/` |
| N6 | **`AuthorshipProjection`** (`S/platform/idea/catalogue/AuthorshipProjection.ts`) — the generated shares, read at boot | *genuinely new* | the data is a generated JSON file, never an Idea with rows | ✓ `ProvenanceApi.sharesOf` | replaces `CreditRouting` | catalogue singleton behind `ProvenanceApi` |
| N7 | **`GitlabProfile`** (`S/lib/identity/GitlabProfile.ts`, collection `gitlab_profiles`) | the `TwitchProfile`/`KickProfile` family (P19 below) | ✓ a Document | ✓ | no | identity |
| N8 | **StandingLine kinds** `draw`, `trope`, `close`; fields `rule act week parts debt debtPaid fades` | generalizes the line | ✓ | ✓ one `writeLine` | no | the ledger's record |
| N9 | **the fold's decay, debt and once-set** (`LedgerFold`) | generalizes | n/a | ✓ | no | the fold |
| N10 | **the play bucket** — `LaborEvent` reshaped: one row per (account, bucket) with presence | reuse | ✓ | ✓ | no | the labor log |
| N11 | **beat `resolve`** (vocabulary v2) | *genuinely new* beat; searched the 14 — none reads a resolved report | ✓ `Beat.ts` vocabulary | ✓ | no | the beat vocabulary |
| N12 | **trope `digest`**, cast test `distinctFrom`, `give` look-back | generalizes the matcher grammar | ✓ row fields | ✓ | no | `Trope` / `TropeCatalogue` |
| N13 | **`HouseRule.heads`**, a house row's `heads:`, a seconded bill's stamped method | floor.md's *a house's own counting method* seam | ✓ body document data | ✓ `HouseCount` decides | no | the count's rule |
| N14 | scripts **`gen-authorship.ts`**, **`gen-laws.ts`**, **`check-laws.ts`** (`lint:laws`) | `gen-schema` / `check-*` shapes | — | — | — | `packages/server/scripts/` |
| N15 | **`lawTest`** (test helper, `S/lib/security/__tests__/lawTest.ts`) | *genuinely new* | — | — | — | tests |
| N16 | `testharness close-week`; `ContractRecord.standing`; an Organization as gig issuer | `archive-night` shape; reuse | ✓ | ✓ `resolveIssuer` decides | no | the harness; the contract |

**No new Api, no new logic singleton, no new mixin, no new hook, no new event.** Every static lands on `StandingApi`,
`ProvenanceApi`, `AppApi`, `ExecutionContextApi`, `ModerationApi` or `ContractApi`. One new collection (`gitlab_profiles`).

**P17 (events):** none added. The first walk, a stood resolution, a court reversal and a settled bounty each reach
`StandingApi` by a direct, gated call from the one object whose state moved. `CommandDispatchedEvent` is not
re-subscribed (D6).

---

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | on | gate | not P1/P12/P13 because |
|---|---|---|---|
| `fact(fact: StandingFact): Promise<void>` — a recorded fact that may pay (`first-arrival`, `first-walk`, `report-stood`, `contract-settled`) | `StandingApi` | `AnyOf(FromModule Avatar ∧ own account, FromModule NavigationLogic, FromModule ModerationLogic, FromModule ContractLogic)` | replaces `grant` (deleted); one door for every statutory trigger |
| `undo(act: string): Promise<void>` — reverse every line whose `act` is this reference | `StandingApi` | `FromModule ModerationLogic` | `reverse` is an office's act by line number; this is a source record undone |
| `tropeMatched(match: TropeMatch): Promise<void>` | `StandingApi` | `FromModule NarrativeLogic` | the fourth write of `fire`, declared in law |
| `played(account, actor, presence): void` — the root sink | `StandingApi` | `FromModule ExecutionContextApi` (the sink's installer) | the draw's one input |
| `closeWeek(week?: string): Promise<StandingAnswer>` | `StandingApi` | `AnyOf(system schedule, FromModule TestHarnessLogic)` | the weekly pass |
| `receipt(line: string): Promise<StandingAnswer>`, `awards(opts)`, `debtOf(subject)` | `StandingApi` | none at the Api; the logic checks holder/public (as `ledger` does) | reads |
| `terms(chamber)`, `ledger(which, chamber?)`, `lines(who, chamber?)` | `StandingApi` | unchanged | widened, same statics |
| `sharesOf(path): CreditShare[]` | `ProvenanceApi` | none (authorship is public) | replaces `CreditRouting.resolve` |
| `stageSharesForTest(path, shares)` | `ProvenanceApi` | `@TestOnly` | the drive's step 12 |
| `notePresence(kind: 'place'\|'thing'\|'text'\|'clause', key: string): void`; `installRootSink(fn)` | `ExecutionContextApi` | `notePresence`: framework frame-mutator allowlist + `CommandGiver`, `SecurityApi`, `ReadController`, `WikiReadController`; `installRootSink`: `BootstrapManager` | no per-root accumulator exists |
| `lawFor(key): string \| null` (the citation of the provision that sets a key) | `AppApi` | none | `whoSets`'s third answer |
| `stoodSince(sinceMs, untilMs)` | `ModerationApi` | `FromModule StandingLogic` | a derived read of the record's own rows |

`grant`, `regrant`, `participationOf`, `laborOf`, `append`, `recompute`, `eventsFor`, `fundLine` leave `StandingApi`
(§ Retired). ⚠ `lint:lib-statics` / `lint:object-verbs`: `played` takes strings, not a world object.

### Mixin methods

**None.** Nothing is added to `Avatar`, `Character`, `Persona`, `Citizen` or `Employed`. A milestone's announcement
and a debt's are sent by `StandingLogic` through `MessageApi.scene(body).toSelf(…)` to the acting body when it is in
the world. `Avatar.recordFirstArrival` changes one call (`StandingApi.grant` → `StandingApi.fact`).

### Protocols

None new. `BeatSource` gains no implementer (D12).

### Value classes

| class | concept | built by |
|---|---|---|
| `Law` + its provision types (`LawParameter`, `AwardClause`, `ScheduleEntry`) | a law document read as provisions | `LawCatalogue.parse` |
| `StandingWeek` | a real-time week closing at a zoned weekday and hour: `of(ms, closes)`, `key`, `startMs`, `endMs`, `next()` | `StandingLogic` |
| `Band` (existing) | gains the four new words in `BandName`; thresholds passed per chamber | unchanged |
| `HouseCount` (existing) | `headsFor`, `headsAgainst`, `carriesByStanding()`, `carriesByHead()` | unchanged constructors |

### Documents, kinds and catalogues

- **`law` kind** gains typed provision blocks (the *"typed clauses arrive with the first statute that needs one"* of
  `law.yaml:36`): `award:` and `trope:` beside `parameter:`, and `weight:` on a provision a binding cites. Documents,
  not Ideas (P10): nothing writes them at runtime but enactment.
- **`LawCatalogue`** reads **only** the Compact body's laws root (`/compact/law/**`), resolved through the body
  document, never any body's (P29).
- **`trope` kind**: `cast.<role>.distinctFrom`; the derived `digest` is not a field.
- **`body` kind**: a house may carry `heads: { floor: <setting key> }`.

### Fields, per host — and how many rows leave them empty (P2's quiet form, P6)

| field | host | collection · reset | empty on |
|---|---|---|---|
| `rule` (citation + law version), `act`, `week` | `StandingLine` | `standing_ledger` · keep | every Fund gift/match/post line (all of today's rows); set on every line this build writes |
| `parts` | `StandingLine` | same | all but `draw` lines (two per author per week) |
| `debt`, `debtPaid` | `StandingLine` | same | all but Play `trope` lines that record or pay debt |
| `fades` | `StandingLine` | same | absent = by stock; stated `false` only on the membership line (one per account) |
| `places things texts clauses account` | `LaborEvent` | `labor_events` · **wipe** | none — every row has a place |
| `standing: {stock, units}` | `ContractRecord` | `contracts` | every contract but an executive bounty (**P2 flag F3**) |
| `methods` | a bill's `SecondedEvent` (`S/lib/governance/BillLedger.ts:58`) | the bill's document | bills of bodies with no `heads` house |
| `heads` | a house in a `body` document | content | 3 of the 4 shipped houses (**P2 flag F2**) |
| `gitlabProfileId` | `User` | `users` · wiped with accounts | every account that never links GitLab (**P2 flag F1**) |
| `gitlabId username emails linkedAt` | `GitlabProfile` | `gitlab_profiles` · as `twitch_profiles` | none |

⚠ **P6 dependency:** `standing_ledger` (keep) holds lines keyed on character identity paths, and `users` is wiped when
the nightly reset is on — the shipped merit award's exposure, now every Play and award line's. Draw lines for a linked
author are keyed the same way. See R3.

### Retired (C2 — deleted in this build)

- `ConsumerEvent`, `ConsumerStanding`, `LaborStanding`; collections `consumer_events`, `consumer`, `labor` (schema docs
  removed, `gen:schema` rerun); `ConsumerLogic` except the dispatch lock, which moves to `LaborLogic` (the file is
  deleted); `S/platform/idea/standings/{ConsumerStandings,LaborStandings}.ts`.
- `CreditRouting` and its test; `GRANT_WEIGHT`; the `engagement × renown` projection; `STOCK_LEVEL.consumer:'character'`.
- `StandingApi.grant`, `regrant`, `participationOf`, `laborOf`, `append`, `recompute`, `eventsFor`, `fundLine`;
  `StandingLogic.withAwards*`; `TestHarnessLogic`'s labor/consumer append (:572, :590).
- Settings `participation.bucketSeconds`, `participation.decayHalfLife` (file `participation.yaml`); their
  `AppSettingKeys`; the three chamber readers of `influence.bandThresholds` (**the key stays, renown's alone** — C5).
- Reason rows `standing-play-grant`, `standing-make-none`.
- Standing Act arts. 1.1–1.4, 3.1's participation half, 4.1; S.1's participation key, S.3.

### The command layer

| sheet row | view | controller | code |
|---|---|---|---|
| `standing` | `standing.yaml` (bare) | `StandingController` | three `standingForHost` reads + `debtOf`; one reason row per line |
| `standing --ledger [--chamber]` | option `chamber` (string) | `StandingController` | `StandingApi.ledger('ledger', chamber)` |
| `standing --held` | unchanged | same | the fold's `git:<email>` holders join the held list |
| `standing receipt <#line>` | new subcommand `receipt`, arg `line` | `standing/StandingReceiptController` | `StandingApi.receipt`; pushes the `receipt` card |
| `standing awards [--chamber] [--week]` | new subcommand `awards` | `standing/StandingAwardsController` | `StandingApi.awards` |
| `standing terms [make\|fund\|play]` | existing subcommand | `StandingTermsController` | `StandingApi.terms` widened |
| `standing award make …` | unchanged | unchanged | `awardImpl` reads the allowance cap first |
| `standing lines <who…>` · `reverse` | `lines` gains option `chamber` (the transcript uses it) | unchanged | Play refused by `keeps('play')` finding no office |
| `config` | unchanged | `ConfigSetController` | `AppLogic.setSetting`'s chain gains the law check first |
| the account page | — | — | `SettingsPanel.tsx` + `/auth/gitlab/link` |
| a bill's count line | — | — | `HouseFigures` + `floorWords.ts` |

Controllers stay IO (P5): every refusal is `{ok:false, reason, facts}` from `StandingLogic`, worded by a reason row.
`lint:view-keys`, `lint:command-views`, `lint:subcommand-words`, `lint:reason-rows` apply.

### Names — checked

`receipt` collides with `S/lib/storage/Receipt.ts` (a storage charge) and the *physics receipt* (tech-tree § 6d): the
subcommand word is the requirements'; in code the read is `StandingLogic.receiptOf` and no class is named `Receipt`.
`draw` (Make) vs `house draw` (banking): the line kind is `draw`, never a verb. `awards` vs `award`: sibling
subcommands by design. `Clause` (the binding ids) vs `S/lib/employment/Clause.ts` (a contract clause): the new const is
**`LawClause`**. `resolve` (beat) vs moderation's `resolve` kind: the same act, deliberately the same word.

---

## ⭐⭐ A shared mechanism changed — the consumer census

**1. The standing ledger and `StandingApi`** (grep, 2026-12-16):

| consumer | reads | touched by | drive step |
|---|---|---|---|
| `StandingController` + six subcommand controllers | everything | W1, W7 | 1, 14, 15, 17 |
| `ProfileLogic.selfDigest` (`score`) :455, :463 | labor host standing, consumer band | W1 | 1 (`score` beside `standing`) |
| `Avatar.ts:659,683` subscribable `playStanding`/`makeStanding` → `Shelf.tsx:303,311` | bands | W1 | the walk |
| `Login.ts:629,709,714,732` roster → `CharacterSelect.tsx:595–640` | account standing | W1 | 18 (restart, character select) |
| `VoteLogic.readRoll` :476 → `rollOf` — **all three houses** | scalars | W1, W8 | 16 |
| `FloorLogic.weighsSomewhere` :2236, `revision()` :1552 | any stock | W1 | 16 |
| `StreamLogic.ts:2099,2533` (`recordGift`, ticker) | Fund | untouched; fold changes under it | regression test, no drive step (Fund's own drive is `capital-faucet`'s — the fold change touches what it exercises: **re-run its wire file once**) |
| `FrontRoutes.ts:131` + `Terms.tsx` | `terms('fund')` | W1 (signature kept) | 15 |
| `CompactLogic.ts:252,255`, `Application.ts:712` | `regrant`, `accountChanged` | W1, W5 | 18 |
| `api/record.ts:278` `refoldLedger` | the fold | W1 | 18 |
| `TestHooks.ts:862,1111`, `TestAuthRoutes`, wire `stageStanding` | staged figures | kept | 16 |
| `packages/rodney/src/scenes/live/panels.tsx`; e2e `floor-walk`, `selfview`, `first-hour-walk` | words | W1 | the walk + those specs at the sweep |

**2. The Labor House count** — `HouseCount` constructors: `VoteLogic.houseCount` :443, `FloorLogic.countOf` ~:1692;
`ruleOf` :2465; `housesOf` :2069 → `HouseFigures` (`packages/types/src/index.ts` ~:3215) → `floorWords.ts`
(`docketHouseLine` :152, `billHouseLine` :215), `GovernPage.tsx:134`, `BillPanel.tsx:130`, `BillListController.ts:175`.
The Moderators' Guild's one house counts by heads through the same class and must be unchanged (unit test + drive 16
reads a guild bill's line once).

**3. P28 — every producer of "a body has Play standing".** Today: the grant, and `renown × participation`. After: the
membership line, milestones, schedule lines. `regrant` (the Compact character changed) is deleted because lines are
held by the **account's Compact identity at write time**: W1 must show what a changed Compact character does — the
fold's `answers` re-derive at `accountChanged`, as Fund's do.

**4. The mixin/walk rule:** no host gains a composition. **5. P20:** no value moves off a row.

**6. P26 — tests that build paths from pieces under a moved folder** (W10): grep `saxonberg-lounge` literal (130 hits,
listed above) **and** the segments `"lounge", "thing"` / `join(CONTENT, …"lounge"` — the server tests under
`S/world/lounge/__tests__/` (six files) and `scripts/check-location-classes.ts:501` compose the pack directory; each is
read and rewritten in W10.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** In the reuse ledger above, by reading standing-ledger.md, influence.md,
  provenance.md, narrative.md, votes.md, floor.md, moderation.md, contract.md, app-settings.md.
- **C2 — unifying, or adding a head.** Three earning stores (`consumer_events`, `labor_events`+`labor`, the ledger)
  become **one ledger and one input log**; the two aggregates and `CreditRouting` are deleted in this build.
  **Survivors:** (a) `labor_events` as the bucket log — an input, not a standing; it is the only thing `closeWeek`
  reads. (b) `influence.bandThresholds` — renown's bands only; renown is a public reputation, not standing (Part 14
  ruling 2). (c) The `Twitch/Kick/Google/GitlabProfile` family — a one-per-provider family of four. Asked: should it
  be one? Each is keyed by its provider's id with provider-specific fields (tokens, scopes; GitLab's verified emails),
  and `User.profileFieldFor` already treats them uniformly. Folding four collections is an identity refactor outside
  this build → logged C6. (d) Settings yaml values for keys a law names: the law overwrites them; the yaml stays as the
  platform's value in a world with no law pack for the **pre-existing** keys only — every key this build adds lives in
  law alone.
- **C3 — generic names.** `fact`, `undo`, `parts`, `act`: each is the ledger's own vocabulary (the requirements'
  *source · rule · act · reason*). `AuthorshipProjection` is named for what it is.
- **C4 — look-alikes after this build.** `LawCatalogue` beside `OfficeCatalogue`, `TropeCatalogue`: one per kind,
  intended. `AuthorshipProjection` beside `authoring_events`: two sources of one answer behind `ProvenanceApi.sharesOf`
  — intended (git for packs, the ledger for runtime content).
- **C5 — deliberate divergence.** (1) The Play schedule's pay does not go through `StandingApi.fact`: a trope match
  has a binding, a factor and debt; a fact does not. (2) Renown keeps the five old band words. (3) The law's projection
  does not use the `settings` pack kind (merge-missing is the opposite policy).
- **C6 — fault lines** (api-normalization-slate Part 8): `StandingApi`'s office acts carry no Api-level gate (inherited);
  the provider-profile family; `PackLogic.principalOf` reads lineage, not identity; `CompactLogic.accountOf` is
  module-private while four callers want it (this build adds `CompactApi.sameAccount`).

---

## Plan-level decisions

**Law**

- **D1 — one reader of law.** `LawCatalogue` parses every `law` document under the Compact body's laws root into `Law`
  values and four indexes: `parameters` (key → `{value, citation, version}`), `awards` (trigger → clauses),
  `schedule` (trope key → entries), `weights` (citation → number, default 1). Built on first use, dropped on any save
  of a `law` document under that root (`DocumentLogic`'s law write calls `LawCatalogue.changed()`), re-read on next
  use (P7). Both parameter shapes parse; a malformed provision is a boot diagnostic naming its citation, never a
  silent skip (P3).
- **D2 — projection is a write, at two moments.** After the pack install completes at boot, and after `enactLaw`,
  `AppLogic.projectLaw()` writes every indexed parameter into `app_settings` (JSON-stringified when not a scalar) and
  re-warms. It is the only writer that overwrites. Gate: `FromModule` `PackLogic` and `FloorLogic`. ⚠ P29: the
  projection reads only the Compact's laws root, re-checked at the write — a guild body enacting into its own laws
  moves no setting.
- **D3 — `config` refuses first.** `AppLogic.setSetting` asks `LawCatalogue` before the tier check: a law-named key →
  `{ok:false, reason:'set-by-law', facts:{key, citation, title}}`; `treasury set` and `reserve set` reach the same
  refusal through the same method. `AppApi.whoSets` answers *the law*. Derived, never tagged (`law.yaml:107`).
  ⚠ A provision carrying `setBy` + `range` delegates a dial (money-act S.1–S.4): those keys stay settable by their seat
  inside the range — the check admits them, and the range check is added (`config-bad-value`).
- **D4 — absent law, the faucet does not run.** Every number this build adds is read through
  `LawCatalogue.parameter(key)`; absent → the pass skips with one diagnostic per boot (*no Standing Act: draw mints
  nothing*). No code default, no settings-yaml twin. A polity without a Standing Act mints nothing, which is the
  requirements' *its numbers are the polity's own law*.
- **D5 — the Standing Act is rewritten in place** (received law, a new `version`): art. 1 (the three kinds, as lines),
  art. 2 (the account's, shown on the Compact character — consumer included), art. 3 (decay; membership never fades),
  art. 4 (band **and units** shown), art. 5 (conviction, unchanged), **Schedule A** (the week; draw's two rates),
  **Schedule B** (award clauses), **Schedule C** (tropes and debt), **Schedule S** (periods, half-lives, per-chamber
  bands, caps, ceilings). Retired provisions keep their ids, marked `repealed`. Votes Act 4.1–4.2 lose `state:
  uncodified`; 4.3 keeps it (R-G6). The constitution's clarification is recorded in the Act's deliberation as owed.

**Recording play**

- **D6 — the input is the root, not the event.** `ExecutionContextApi` keeps a lazily allocated presence set on the
  root frame (four `Set<string>`: place, thing, text, clause). At root exit, if the set is non-empty **and** the root
  was a genuine player command or a continuation of one, it is handed to the installed sink
  (`BootstrapManager.installFrameworkWiring` → `StandingApi.played`). *Genuine* is the condition under which
  `CommandGiver.ts:1373` emits `CommandDispatchedEvent` today; that site marks the root, and `ContinuationClaim`
  carries the mark. `CommandDispatchedEvent` keeps its lock and its one listener.
- **D7 — what is noted.** `CommandGiver`, after binding: the actor's Location template path (`place`) and each bound
  Stuff argument's template path (`thing`). `ReadController` and `WikiReadController`: the document path (`text`) — a
  release, a wiki page, a paper; never a chat or forum line (surface decision 3). The proxy: a flagged method's clause
  id (`clause`) — D20.
- **D8 — the bucket.** `LaborLogic` holds, per **account**, the open bucket: `{bucket, actor (first to act),
  executions, places: Map<path, n>, things: Map<path, n>, texts: Map<path, n>, clauses: Map<id, n>}` where `n` is the
  number of the bucket's executions whose set held the key (*laws-per-execution*, labor-standing § 9c *Share
  derivation*). It is written as **one** `LaborEvent` row when the bucket rolls (the next execution in a later bucket),
  at logout, at `closeWeek`, and at graceful shutdown. Two characters of one account in one bucket are one row (Part
  13). A crash loses at most one open bucket per account (R5).
- **D9 — the split of a player-bucket.** Content: the rate (`standing.make.draw.content`) splits across the bucket's
  place, thing and text paths in proportion to `n`. Code: the rate (`standing.make.draw.code`) splits across the
  **verified** clauses in proportion to `weight × n`; a bucket that ran none mints no code units. ⚠ The content split
  applies the slate's stated rule for clauses to content, where the slate is silent — flagged for the owner's eye (R-E1).
- **D10 — the week.** `standing.week.closes` = `{day: saturday, hour: 10, zone: America/Los_Angeles}` (Schedule A.1).
  `StandingWeek` derives the key (the opening instant's local date, `2026-12-12`) from `WallTime`. `StandingApi.closeWeek`
  is armed like `ArchiveApi.armNightly` (one `ScheduleApi.schedule` to the next close, re-armed after each) from
  `WorldClockRegistry.registerSystemSchedules`, and **reconciles at boot**: every week that ended with no `close`
  line is closed, oldest first. The `close` line (kind `close`, `week`, no holder) is the idempotence key. Inside
  `serially`.
- **D11 — what a close does.** (1) flush open buckets; (2) read the week's `LaborEvent` rows; (3) per row, resolve
  each path to shares (`ProvenanceApi.sharesOf`) and each clause to its bindings' shares; drop a share whose account is
  the row's own (*never your own content*); (4) accumulate per holder; write at most two `draw` lines each, `rule`
  `standing-act/A.2` or `A.3`, with `parts`; an unlinked git identity gets its line under `git:<email>` with `outcome:
  'unlinked'` and **no units** (the amount it would have been is in `parts`); (5) `ModerationApi.stoodSince` → the
  award and trope facts of D13; (6) the `close` line. Nothing is scaled; nothing lapsed is redistributed.

**Awards and the schedule**

- **D12 — a fact is one call.** `StandingApi.fact({kind, subject, act, at, …})`. `StandingLogic` asks `LawCatalogue`
  for the award clauses with that trigger, resolves the subject to an account (no account, or an NPC → nothing), and
  writes one `award` line per matching clause: `rule`, `act`, `units`, and `outcome: 'capped'` with zero units past the
  clause's weekly cap. A clause's `once` is enforced by the fold's `paid` set (`<holder>|<rule>|<act>`), rebuilt from
  the ledger at warm, checked inside `serially`. The trigger kinds are a closed list in code (`StandingFactKind`) —
  the engine's own vocabulary (the engine must produce the fact; labor-standing § 9c item 1).
- **D13 — a resolution that stands.** `ModerationLogic.stoodSince(since, until)` reads the record: a resolution is an
  `act` row answering a report, or a `resolve` row; it **stands** at `at + window` (`standing.make.bounty.windowSeconds`
  — **R-G3: no value exists**) unless a `court` row with outcome `lifted` or `varied` refers to its act first. For each,
  `StandingLogic` asks whether an award clause with trigger `report-stood` **names the seat's organization** (Schedule
  B.1 lists `/compact/constabulary`; a second state body is a row — P25). If yes → `fact` (Make). If no →
  `NarrativeApi.occurred` with a `resolve` beat `{roles: {resolver}, params: {own: <the resolver holds title to the
  node>, reporter: 'player'|'other'}}` — the beat carries no reporter identity (moderation.md: *no read ever returns the
  reporter*). One act, one chamber, by construction. ⚠ `occurred` gains a fourth seat (`ModerationLogic`): a
  `lint:characterization` ceiling move — **sign-off S2**.
- **D14 — a reversal follows its record.** `enterCourtImpl`, on `lifted`/`varied`, calls `StandingApi.undo('moderation:<entry>')`;
  `StandingLogic` writes a `reversal` citing each line with that `act` (Make or Play), in `serially`. The same door
  serves a breached-after-kept contract if one ever exists; no shipped ledger emits a refund row for a `give`, so a
  refunded gift's reversal is a deferred seam.
- **D15 — the schedule's write.** `fire` (after `castHolds` and the factor) calls `StandingApi.tropeMatched({key,
  digest, binding, factor, actId, at})`. `StandingLogic`: entries for the key whose pinned `version` equals the digest
  (else nothing — an unadopted edit pays nothing); the `role`'s filler must be a played character of an account; every
  other bound role must resolve to a **different** account (an institution resolves to its proprietor through
  `EmploymentApi`; no player → nothing); `pays` (`every` · `once` · `once-per-other`, the last two through the `paid`
  set); `units = amount × factor`, cut to what the entry's weekly cap and the all-tropes cap leave (zero → an
  `outcome: 'capped'` line). One `trope` line per match (D17).
- **D16 — debt.** A `debt: true` entry writes a `trope` line with `debt` = the amount cut to what the ceiling leaves,
  and announces it to the body (once per incurrence). An earning Play line written while debt is outstanding stamps
  `debtPaid = min(units, debtNow)` and credits the rest. Debt at a moment is `Σ debt − Σ debtPaid`, each decayed from
  its line's `at` — both fade at one half-life, so the fold keeps it as a second decayed sum. The membership line
  (`fades: false`) never pays debt. Replay from the ledger is exact: every figure is stamped at the write.
- **D17 — one line per match; the week is a view.** The ledger stays append-only. `--ledger` and `receipt` group a
  holder's `trope` lines by (`rule`, `week`) and a holder's `report-stood` awards by (`rule`, `week`); the group is
  named by its **first line's number**, and a receipt opened on any member shows the group. A court reversal cites the
  one line it reverses. (An in-place weekly line would break append-only and make a reversal imprecise.)
- **D18 — the fold.** Per `<stock>|<holder>`: a fading sum kept as `Σ units × 2^((at − T0)/H)` (read as `× 2^(−(now −
  T0)/H)`, O(1), exact), a non-fading sum, the debt sum, and the `paid` set. `H` is `standing.halfLifeSeconds` (S.2);
  capital never fades. A law change that moves `H` refolds. `standingOf` stays synchronous. `rollOf` is unchanged.
- **D19 — bands.** `standing.bands.play|make|fund` (S.3), each the nine `{name, min}` pairs of the requirements'
  table; `StandingLogic.bandFor(stock, scalar)` is the one reader. `BandName` gains `emerging regular prominent
  luminary`.

**The probe**

- **D20 — the binding.** `@law(LawClause.X, { coverage?, credits? })` in `S/lib/security/Law.ts` calls
  `SecurityApi._markLawMethod(ctor, name, id)` — a write-once metadata map, the `_markFinalMethod` shape — and returns
  the descriptor unchanged. `SecurityApi.#proceed` and `#wrapStaticDescriptor` check the precomputed flag on the
  already-resolved method record; a flagged call does `ExecutionContextApi.notePresence('clause', id)`. Unflagged calls
  do nothing more. Nothing reads an annotation at runtime; no outcome depends on one (`lint:laws` asserts
  `Law.ts` imports nothing but `SecurityApi` and is imported by no reader on the simulation path).
- **D21 — the ids.** `LawClause` is a hand-written `as const` object beside the decorator for the probe's four
  citations; `lint:laws` fails an id that resolves to no provision. (Generating the whole vocabulary from the law rows
  belongs to the full binding build.)
- **D22 — a clause test names its clause.** `*.law.test.ts`, written with `lawTest(LawClause.X, name, body)`: the
  helper runs `body` in a root, reads the root's clause set, and on a pass appends `{clause, test, bindings}` to
  `.law/run.json`. **Verification is derived:** `pnpm gen:laws` runs `vitest run` over `**/*.law.test.ts`, then writes
  the committed `packages/server/src/schema/law-verification.json` — per binding `{clause, module, member, test,
  bindingDigest, testDigest}` (sha1 of the member's source text and of the test file). `lint:laws` recomputes the
  digests: a stale record fails the gate, so a binding or its test cannot change without re-running the test. A
  failing clause test fails the suite like any test.
- **D23 — the candidates.** (1) `money-act/2.1` on `BankingLogic.postTransaction` — exercised by the bar's `order`;
  (2) `newton-cooling/<id>` on `ThermalMixin`'s cooling step — a poured drink cooling; (3) `votes-act/4.1` on
  `VoteLogic.houseCount` (a Stuff method; `HouseCount` itself is not proxied); (4) `moderation/<id>` on the logic read
  that finds a hold ended (the `Sanction.isActiveAt` caller in `ModerationLogic`). The build tests each and may swap any
  that does not run inside a player's root; the swap and its reason are recorded in § Drive record.

**Authorship**

- **D24 — the git pass is a deploy-time script.** `pnpm gen:authorship` (`packages/server/scripts/gen-authorship.ts`)
  writes the **uncommitted** `packages/server/.generated/authorship.json`: `{commit, rows: {templatePath: [{id,
  lines}]}, bindings: {citation: [{module, member, coverage, credits, verified, verifiedAt, test, shares: [{id,
  lines}]}]}}`. Rows: `git blame -M -C -w --line-porcelain --ignore-revs-file` per pack row file, the row's template
  path from `pack-roots.ts`' reader. Bindings: found with the TypeScript compiler API (decorators named `law`),
  `blame -L` over the member's span. A blob-hash cache (`.generated/blame-cache.json`) re-blames only changed files.
  Run by `deploy/dev/update.sh` after the checkout, by `tools/` wire-world setup, and on demand. `id` is the commit
  author's email, lowercased. `verified` is the verification record's digest check; `verifiedAt` the last commit to
  touch the binding's file or its test.
- **D25 — three corrections.** *Mechanical commits:* a commit carrying the trailer `Mechanical: <what>` is ignored
  (the script collects them with `git log --grep`), plus the committed `.git-blame-ignore-revs` for history — W5 does a
  light census (subjects matching rename/format/sweep/move with a large file count), reviewed in the MR. *Agents:* the
  credited identity is the commit **author**; if the author is on the committed agent-identity list
  (`tools/authorship/agents.txt`), the human `Co-Authored-By` trailers share the commit equally. In-game commits
  (`<playerId>@saxonberg.local`) map straight to that player. *Deletion* earns nothing (blame).
- **D26 — the running game reads the file, once.** `AuthorshipProjection` loads the JSON through
  `SourceTreeApi.readJsonResource` at first use; absent → every pack path has no shares and one boot diagnostic says
  so (P3). `ProvenanceApi.sharesOf(path)`: the projection's row, else `authorOf(path)` at weight 1 (runtime content —
  field-level shares are a deferred seam), else `[]`; `/home/…` is still unreleased. A share's `id` resolves to an
  account by `GitlabProfile.emails` (or the `@saxonberg.local` form), then to its Compact identity.
- **D27 — the link.** `gitlab-link` (an `OAuth2Strategy`, `read_user`) + `setupLinkRoutes(app, 'gitlab', 'gitlab-link')`;
  the verify callback fetches `GET /user/emails` and keeps those with `confirmed_at`. `Application.linkProvider`
  writes `GitlabProfile` and calls `StandingApi.accountChanged` (standing-ledger.md's pitfall). Env `GITLAB_CLIENT_ID`,
  `GITLAB_CLIENT_SECRET`, `GITLAB_CALLBACK_URL` (docs/deployment.md, SSM). Link only — no GitLab login. The drive
  stages the link through `TestAuthRoutes` (the OAuth application is the owner's to register).
- **D28 — recency and the creator's floor are not built.** Shares are surviving lines, unweighted. Both are legal
  parameters with no value in the requirements (R-G9).

**The floor**

- **D29 — the double majority is the count's rule.** `HouseRule.heads?: { floor: number }`. With it, `carries()` also
  requires `headsFor > headsAgainst`, a head being a counted position whose `scalar ≥ floor` (no ramp — a head is a
  head). The head test does not move with time, so `nextCrossingS` returns null when it fails. `FloorLogic.ruleOf`
  reads the house's `heads.floor` key; the legislature's labor house row gains `heads: { floor: votes.labor.headFloor }`.
- **D30 — a bill keeps the method it opened under.** At second, the bill's `SecondedEvent` stamps `methods: {
  <houseKey>: { headFloor } }` for each house with `heads`; `countOf` reads the stamp, never the live rule. A bill
  seconded before this build has no stamp and counts by standing alone.
- **D31 — the stake is shown; recusal is not built.** For a bill whose target diff changes a provision carrying
  `award`, `trope`, `weight` or a `standing.make.*` parameter, each ballot row's `stake` is the holder's share of the
  units paid under that provision's citation in the last closed week (a ledger sum by `rule`). `HouseFigures` carries
  it; the bill card prints it. Counting a recused ballot toward neither test waits on R-G6.

**Bounties, money, names**

- **D32 — an executive bounty is a gig with a Make amount.** `ContractRecord.standing?: {stock: 'labor', units}`;
  `ContractLogic.resolveIssuer` admits an **Organization** an award clause's `issuer` list names (Schedule B.2:
  `/compact/executive`), posting from its operating account (opened by `treasury appropriate` — employment.md D12).
  At `completeImpl`, after the state flip, `StandingApi.fact({kind: 'contract-settled', …})`; the clause supplies the
  per-task and per-week caps. Zorkmids ride the shipped escrow. ⚠ The posting's syntax and how a free-form task
  settles are R-G4; W3 builds the engine side only and step 13 cannot run until they close.
- **D33 — the rebalance is values.** The requirements' table, plus the code defaults scaled by the bartender's ratio
  (¼): `restocks.ts` `DEFAULT_REWARD` 24 → 3 (the row's own new value), `cellars.ts` 10 → 2.5, `farms.ts` 5 → 1.25,
  `delves.ts` 8 → 2, `consigns.ts` 10 → 2.5. ⚠ `positiveInt(…)` readers must accept hundredths
  (`BankingApi.money` does); the keg's 0.05 a litre is the proof case.
- **D34 — the rename has no shim** (P22). `C/saxonberg-lounge` → `C/panterasbox-lounge` (`git mv`), the pack id, the
  workspace package name, the lockfile; `/world/lounge` stays. `content` is `reset: keep`, so the MR notes **reset
  `content` and `pack_installs` at deploy**.
- **D35 — line ids.** A line is still its ledger-wide `n`. The requirements' `#m-0007` is `refOf` gaining the
  chamber's letter (`m`/`p`/`f`); `lineNumberOf` accepts `#m-0007`, `#0007` and `7`.

---

## ⭐⭐ Host placement

| what | host | what composing it claims | hosts answering yes |
|---|---|---|---|
| the presence set | the root frame of an execution | *every execution may have touched content* — allocated only on the first note | every player command root; no NPC brain root, no system root |
| `law` flag | a method's security record | *this method computes a law* | 4 methods of ~1,900 gated ones — a per-method annotation, not a host field |
| line fields | `StandingLine` | see the fields table | — |
| the open bucket | `LaborLogic` (in memory), per account | *an account is playing now* | accounts online |
| `standing` on a contract — **F3** | `ContractRecord` | *a contract may pay Make* | executive bounties only: **well under 1 % of contracts** |
| `heads` on a house — **F2** | a house in a `body` document | *a house may count heads beside its weight* | **1 of 4** shipped houses |
| `gitlabProfileId` — **F1** | `User` | *an account may be a git author* | **authors only — one account at alpha** |
| `methods` | a bill's seconded event | *this bill opened under a stated method* | every bill of a body with a `heads` house |
| milestones, seats that earn Make, issuers that may post bounties | **law rows** (Schedule B) | nothing on `Location`, `Position` or `Organization` | — |

- **No guard re-narrows a host.** The one candidate was a `worksFor: state` field on every organization — rejected:
  the law lists the bodies it pays (P25, second instance: a second city's watch is one more path in B.1).
- **P13 / P21.** Nothing lands on a body. `StandingLogic` grows by roughly 600 lines for five concerns (facts, the
  schedule, debt, the close, receipts): the close and the receipt read are split into `LaborLogic` (the close's
  arithmetic — it owns the bucket log) and kept `FromModule StandingApi`; the ledger writer stays one.
- **P19 — `GitlabProfile` copies `TwitchProfile`.** The precedent's reason: a provider record looked up by the
  provider's id, separate from `User` so a link can exist before and after an account. It holds: `git:<email>` holders
  must resolve to an account by email, and a wiped account relinks to the same record.
- ⛔ **F1–F3 are questions for the owner before `/build`** (review-questions P2).

---

## Convention conformance

- **P3** — a law-named key refused (`set-by-law`); no office keeps Play (`standing-play-no-office`); the allowance cap
  (`standing-award-cap`); a receipt not yours (`standing-receipt-not-yours`); absent law → skip + diagnostic; an
  unlinked author → an `unlinked` line, never silence; a malformed provision → a boot diagnostic.
- **P4** — no pack code changes but the rebalanced defaults; no cross-pack call.
- **P5** — controllers render `StandingAnswer`s.
- **P6** — the fields table; staged-or-live is not in play (no content row persists state).
- **P7** — `LawCatalogue` and `AuthorshipProjection` load on first use; no boot entry is added. `closeWeek` is armed
  from the existing system-schedules site.
- **P22** — no shim for the retired collections, the old line shapes or the pack id.
- **P23** — Play lines are private: `receiptOf`/`ledger` check the reader's account answers for the holder **at the
  read**, and no office row can `keeps: [play]` its way in — `keeps('play')` is refused in code whatever a row says
  (the Compact's office rows are the PM's pen).
- **P24** — every ledger write is one line inside `serially`; `projectLaw` writes named keys only; the bucket write is
  one row; `GitlabProfile` is written whole by its one writer, in `linkProvider`'s turn.
- **P25** — second instances: a second moderation body (a path in B.1), a second milestone (a provision), a second
  trope (a schedule entry), a second bounty issuer (a path in B.2), a second counted-by-heads house (a `heads:` key).
- **P27** — GitLab's API shape (emails, `confirmed_at`) stays in the auth service; standing receives verified emails.
- **P29** — law is authorable by any body in its own laws root: only the Compact's root projects settings, pays awards
  or schedules tropes, checked at each act.
- **P30** — a receipt is sent to the asking connection's card, not to the body; the milestone and debt lines are the
  body's (they are not secrets).
- Module scope, `lint:imports` (the scripts use `fs`/`child_process`; the mudlib reads the JSON through
  `SourceTreeApi`), American English, no `.js` imports, `Collections.GitlabProfiles` via `gen:schema`.
- **Gates this build moves or must satisfy:** `lint:schema`, `lint:tropes` (gains: a shipped schedule pin matches a
  shipped trope's digest), `lint:characterization` (S2), `lint:reason-rows`, `lint:view-keys`, `lint:command-views`,
  `lint:subcommand-words`, `lint:lib-statics`, `lint:object-verbs`, `lint:person-keys`, `lint:lineage-keys`,
  `lint:record-reads` (`check-record-reads.ts:49` names the ledger), `lint:data-ideas`, `lint:document-kinds`,
  `lint:bills`, `lint:pm`, `lint:folders`, `lint:row-repeats`, `lint:test-seams`, `lint:closed-vocabularies`,
  `lint:no-authored-faucet`, `lint:wire-content`, and the new `lint:laws`.

**Sign-off items** (constraints with a compliant path taken; listed so nobody discovers them in review):

- **S1** — the `law` decorator lives at `S/lib/security/Law.ts`, the Decorator category's own home. tech-tree § 6b asks
  for *"its own module, apart from the security decorators"*; a folder of its own would be a new home for an exported
  function. The plan takes the compliant path; moving it is the full binding build's call.
- **S2** — `NarrativeApi.occurred`'s seat list 3 → 4 (`ModerationLogic`), a `lint:characterization` ceiling move. Caller
  audit: the seat writes no trait, regard or renown; the beat derives from a durable record whose durability is a
  function of time, so no row's save can carry it.
- **S3** — one new collection, `gitlab_profiles`.

---

## Waves

Each ends at one commit, `build(standing W<n>): …`, with `pnpm test:near`, the touched packs' vitest and the gates the
wave moved. Estimates are agent hours **with no measured basis** — this build has no prior runs.

### W0 — the law made live · ~4 h · D1–D5

`Law.ts`, `LawCatalogue.ts`; `AppLogic.projectLaw` + the `set-by-law` refusal + range check; `AppApi.lawFor`,
`whoSets`; `PackLogic` and `FloorLogic` call the projection; `law.yaml` documents `award`, `trope`, `weight`; the
Standing Act rewritten (D5) with every number of the requirements' defaults table; Votes Act 4.1–4.2 codified; reason
row `C/platform/content/reasons/command/set-by-law.yaml`. `AppSettingKeys` gains the new keys (tier `B`; the law check
runs first). **Accept:** unit — both parameter shapes project; `config set labor.bucketSeconds 300` refused citing
`standing-act/S.1`; a guild body's law moves nothing; a `setBy` key still moves inside its range. Drive 15 (first half).

### W1 — one ledger for three chambers · ~6 h · D12 (shape), D17–D19, D35

`StandingLine` kinds and fields; the fold (decay, non-fading, debt, `paid`); `standingOf` for consumer and labor reads
the ledger; `STOCK_LEVEL.consumer: 'account'`; `StandingApi.fact` with the `first-arrival` trigger (membership 10,
`fades: false`); the allowance cap on `awardImpl`; `keeps('play')` refused; everything in § Retired; bare `standing`
(band, units, debt, the Compact-character line), `--ledger --chamber`, `terms [chamber]`, `lines --chamber`; the two
`StandingLogic` wordings fixed; `score`, the shelf, the roster. **Accept:** the consumer census's unit tests green;
`Band` nine words; a fold replayed from the ledger equals the live fold; `capital-faucet`'s wire file re-run once.
Drive 1, 14, 15 (second half).

### W2 — Play earns · ~5 h · D13 (beat), D15, D16

`NavigationLogic.growAndSave` → `StandingApi.fact({kind:'first-walk', place})` on a new `walked` place claim (the
milestone clause matches a path prefix; the announcement is `reasons/standing/standing-milestone.yaml`);
`CompactApi.sameAccount`; `Trope.digest`; `distinctFrom`; `give` look-back (`LedgerEntry` and `ChattelEvent` by giver
within `within`); `fire` → `tropeMatched`; debt and its announcement; `C/morality-commons/content/tropes/standing-a-round.yaml`
and `keeping-the-peace.yaml` (the latter writes no trait); Schedule C's pins; `lint:tropes`' pin check. **Accept:** unit
— same account pays nothing; an NPC counterparty pays nothing; caps cut and say so; debt is paid first and never
touches membership; an edited trope stops paying. Drive 2, 3, 4, 5, 6, 7 (4 and 7 as R-G1/R-G2 resolve).

### W3 — Make's awards · ~5 h · D13, D14, D32

`ModerationLogic.stoodSince`; the `resolve` beat (`BEAT_VOCABULARY_VERSION = 2`, its pin test); the fourth `occurred`
seat; `enterCourtImpl` → `StandingApi.undo`; `ContractRecord.standing`, the Organization issuer, the settle fact;
Schedule B. **Accept:** unit — a Constabulary resolution pays Make and no Play; another seat's fires the beat and no
Make; a `lifted` court row writes a reversal citing the bounty; the weekly cap at 400. Drive 8, 9, 10 (9 as R-G5
resolves), 13 (as R-G4 resolves).

### W4 — draw · ~5 h · D6–D11

The root presence set and sink; `CommandGiver`, `ReadController`, `WikiReadController` notes; the reshaped `LaborEvent`
(schema doc, indexes `{bucket}`, `{account, bucket}` unique); the bucket accumulator and its four flushes;
`StandingWeek`; `closeWeek` armed and reconciled; `testharness close-week`; the dispatch lock moved. Shares come from
`ProvenanceApi.sharesOf` over the authoring ledger and staged shares only (the projection is W5). **Accept:** unit —
the split arithmetic; own content excluded; two characters, one row; a week closes once however often asked; a missed
week closes at boot. Drive 11 (content line).

### W5 — authorship from git · ~6 h · D24–D28

`gen-authorship.ts` + cache; `.git-blame-ignore-revs` + the `Mechanical:` trailer (documented in CLAUDE.md § Worktrees
by the sweep, not here — index files are swept); `tools/authorship/agents.txt`; `AuthorshipProjection`;
`GitlabProfile` + `gen:schema`; the strategy, routes, `linkProvider`; *Link GitLab* in `SettingsPanel.tsx`;
`TestAuthRoutes` staging; `git:<email>` holders in the fold's `answers` and in `--held`; `deploy/dev/update.sh`.
**Accept:** the script's output on this worktree names one identity for the lounge rows; a staged unlinked share writes
an `unlinked` line that `--held` shows after a link. Drive 11 (the backfill line), 12.

### W6 — the probe · ~5 h · D20–D23

`Law.ts` + `SecurityApi._markLawMethod` + the two flag checks; `lawTest`; four `*.law.test.ts`; `gen-laws.ts`,
`law-verification.json`, `check-laws.ts` (`lint:laws`); the bindings pass in `gen-authorship.ts`; code draw in
`closeWeek`. ⚠ Bench the proxy before and after (`pnpm bench`, the ±6 % floor): the flag check is on the hottest path
in the server. **Accept:** each clause test passes and names its binding; an edited binding fails `lint:laws`; an
unverified clause mints nothing. Drive 11 (the developer line).

### W7 — receipts and the award log · ~4 h

`StandingLogic.receiptOf` (parts, acts, arithmetic: decay, caps, debt, reversals, era, the backfill mark with its
commits; counts only — never a player, never a moment); `awards`; the two controllers; the `receipt` card
(`card-surface.md`'s one birth path); reason rows. **Accept:** unit — a Play receipt opened by another account is
refused; a Make award receipt is public; no receipt payload carries an identity path but the holder's. Drive 11, 17.

### W8 — the Labor House · ~3 h · D29–D31

`HouseCount`; `ruleOf`; the stamp; `housesOf` → `HouseFigures` (`byHead`, `headsFor`, `headsAgainst`, `stakes`);
`floorWords.ts`, `BillPanel.tsx`, `BillListController`; the legislature's house row. **Accept:** unit — yea by
standing, nay by head, fails and says which; a guild's heads house unchanged; an unstamped bill counts as before.
Drive 16.

### W9 — the zorkmid rebalance · ~2 h · D33

The table's rows; the five defaults; `REFERENCE_WAGE`; the twelve comments (`settings/economy/{banking.yaml:34,63,
treasury.yaml:6,19, reserve.yaml:15,44}`, lounge `business.yaml:26`, `bar-menu.yaml:39` and its *"24 lines"* at :8,
`panteras-box-studios.yaml:36`, `generic-objects` `Coin.yaml:4`, `farms.ts:43`, `consigns.ts:58`);
`bar-content.test.ts:131`, `Tariff.labour.test.ts`. **Accept:** `order pint` charges 3; a keg run pays 3; the two tests.

### W10 — Pantera's Box Lounge · ~2 h · D34

`the-lounge.yaml` `name`, the mana main's line, the house rules' title; the directory, id, package and lockfile; the
86 files. ⚠ After **every** later master merge: `ls packages/content/saxonberg-lounge` must not exist. **Accept:** drive
1; `pnpm install` clean; `PackLogic.discover.test.ts`.

### W11 — the drive and the walk · ~3 h plus fixes

`packages/wire/tests/standing-make-play.dirty.wire.test.ts`; `e2e/tests/standing-make-play-walk.spec.ts` (the receipt
card, the bill row, *Link GitLab*); `standing-make-play.soak.dirty.wire.test.ts` named for the lane.

**≈ 50 agent hours to code-complete.** The requirements estimated 8 waves; the honest count is 12.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `standing receipt` / `awards` | subcommands of the shipped view | `standing` is innate and global | the ledger | `StandingApi`'s declared need warms the fold | `line` is a string; no `requires:` |
| a milestone | none — `go` | — | Schedule B provisions | `LawCatalogue` on first `fact` | — |
| a scheduled trope | none — `pay`, `job …` | — | Schedule C + the trope rows | `TropeCatalogue.closingOn`; `LawCatalogue` | — |
| the bounty | none — `mod …` | the seat's grant | B.1 | at `closeWeek` | — |
| draw | none — any command | — | A.2, A.3; `authorship.json` | `AuthorshipProjection` on first `sharesOf` | — |
| the close | `testharness close-week` | `requiresTestWorld` | — | armed at `registerSystemSchedules` | — |
| the law refusal | `config` | the PM's seat | every `parameter` | `LawCatalogue` on first `setSetting` | — |
| the link | the account page | signed in | env vars | `PassportConfig` at boot (skips, with a warning, when unset) | — |
| the double majority | `bill support\|oppose` | the Compact character | the house's `heads:` | the body document | — |

⚠ Fail-closed-and-silent risks to check by hand in W11: a schedule entry whose pin drifted (pays nothing — `lint:tropes`
holds it); a projection file missing on the box (the diagnostic); a clause id with no provision (`lint:laws`).

---

## Acceptance-criteria coverage

| AC | waves | proved by |
|---|---|---|
| 1 a player in the bar credits its author weekly | W4, W5 | drive 11; soak S1, S3 |
| 2 the bounty; reversed; a private seat earns Play | W3 | drive 8, 9, 10 |
| 3 gifts, a round, a kept job, a tended stranger; nothing in one account or for an NPC | W2 | drive 4, 5, 6; unit (the tended stranger and the kept job are unit-proved — no drive step asks them) |
| 4 a debt, said once; earnings clear it; the floor untouched | W2 | drive 7 |
| 5 every line opens as a receipt; no player, no trait | W7 | drive 11, 17; unit |
| 6 a number changes only in law | W0 | drive 15 |
| 7 the Labor House fails either test and says which | W8 | drive 16 |
| 8 nobody is told when a repeated deed pays | W2 | drive 4 |
| 9 restart | W1–W5 | drive 18 |
| 10 the lounge's name | W10 | drive 1 |

Unmapped: none. **Blocked by a product gap as written:** AC 2's private-seat half (R-G5), and drive steps 4, 7, 13.

---

## Test & gate strategy

**Unit** (colocated `__tests__/`, `test-bootstrap` where the runtime is wired): `Law` parsing; projection; the fold's
decay/debt/replay; `StandingWeek` across a DST change; the split arithmetic; the schedule's every guard; `HouseCount`'s
head test and `nextCrossingS`; `stoodSince`; `gen-authorship` against a fixture repo built in a temp directory.
**Arithmetic proved here, never in the blocking drive:** a 14-day half-life over two weeks; a week boundary.

**The blocking drive** — the requirements' 18 steps:

| # | pace | staged twin / tool |
|---|---|---|
| 1–6, 14, 15, 17 | instant | — |
| 7, 13 | short | — |
| 8, 9, 10 | staged | `testharness sanction-clock` runs the moderation clock past the window; `close-week` |
| 11 | staged | players typed through buckets with the test clock's real-time seam; `testharness close-week` |
| 12 | staged | `ProvenanceApi.stageSharesForTest`; a staged link |
| 16 | staged | wire `stageStanding` for the roll |
| 18 | short (a restart) | — |

The real-time bucket is the one state nothing stages today: the drive needs **`testharness bucket-roll`** (close every
open bucket now) — a tool this build owes, in W4. Target wall time: under 25 minutes.

**The soak drive** (the lane, after merge): S1 a real week closes itself; S2 two weeks of fading; S3 a second close.
Their staged twins are steps 11 and the fold's unit test.

**B2:** each checkpoint is made to fail once (a schedule amount zeroed; the window not yet passed; the projection
removed) before the record is trusted.

**Suite:** `pnpm test` at the sweep only (`tools/suite`). Mid-build: `test:near`, the packs touched
(`morality-commons` has no tests; `saxonberg`, `trade-hospitality`, `trade-farming`, `trade-mining`,
`trade-shopkeeping`, `trade-drilling`, `eternal-city`), and the gates each wave names.

---

## Risks & opens

### Product gaps — back to the owner (P16; none is decided here)

- **R-G1 — `give 2z to mara` fires nothing.** Handing coin with `give` moves an unstamped object: no ledger row, no
  beat, so *the Gift* cannot read it (`GiveController.ts:99`). `pay mara 2` is what writes the `transfer` leg the beat
  comes from. The transcript's command and its line *"You give Mara 2z."* do not exist as written. Drive steps 4–6
  run on `pay` until ruled; whether a hand-to-hand coin gift should count is the product question.
- **R-G2 — `job quit 12` is the wrong verb.** `job quit` leaves an employer and emits nothing (and *Walking Off the
  Job never creates debt*). The broken promise is **`job abandon`**. The transcript's line *"You walk away from the
  run for Dave."* needs its real command; step 7 runs on `job abandon`.
- **R-G3 — the challenge window has no length.** *"Past its challenge window"* names a number that is in no law,
  setting or table. The mechanism reads `standing.make.bounty.windowSeconds`; the Act cannot be written without a
  value and a provision. A dismissal, which no court can hear, needs it most.
- **R-G4 — the executive bounty has no surface.** The command sheet lists no way to post one: no option for a Make
  amount, no statement of who in the executive may post. And the board accepts only four engine-verified conditions
  (`delivery`, `supply`, `watch`, `clean`); *"count the lounge's chairs"* is a free-form task with no way to settle.
  The engine side (D32) is built; step 13 cannot run.
- **R-G5 — the Post's moderators cannot moderate.** The Post's seat and the studio's show-moderator seat carry no
  moderation grant, so step 9 (*P resolves a report in Help from the Post's seat*) has no path. Which acts and levels
  a private paper's moderator holds is not in the requirements. Also: the show's moderator seats are the **studio's**
  today, not the office's, so the PM's stream earns nothing under § 25a′ until they move; and the Sergeant at Arms has
  no seat at all.
- **R-G6 — there is no way to recuse.** Recusal before ratification is each member's choice, and no command makes
  that choice. The stake is shown (D31); the count's exclusion is unbuilt until a verb or option exists.
- **R-G7 — which date names a week.** The week runs Saturday 10:00 to Saturday 10:00 Pacific; the transcript's *"week
  of 12-14"* is a Monday. The build labels a week by its opening date until told otherwise.
- **R-G8 — a Play receipt's reason.** The slate says the reason is the trope's telling (*"you gave Mara something…"*);
  AC 5 says no receipt names another player. The build shows the schedule provision's own text.
- **R-G9 — recency and the creator's floor.** Both are legal parameters in the slate with no value in the
  requirements; shares are surviving lines, unweighted (D28).
- **R-G10 — *Standing a Round*'s sitting.** *"In one sitting"* needs a length on the trope row, and a rule for the
  fourth and fifth person. The row ships with `within: 3600` (a game hour) and the trope's own `repeat`; both are the
  roster author's to change.
- **R-G11 — the Public Channels Act** is named in the law's notes and exists as no row: there is no grant to retire.

### For the owner's eye (engineering choices that show)

- **R-E1 — how a player-bucket's 10 splits** between the place and the things used (D9): by how many of the bucket's
  executions touched each. The slate gives this rule for clauses only.
- **R-E2 — the P2 flags F1–F3**, and sign-offs S1–S3.
- **R-E3 — the receipt's `verified at 4f2a…`** is the last commit touching the binding or its test, not a suite run.
- **R-E4 — 12 waves, not 8.**

### Engineering risks

- **R1 — the proxy's hot path** (W6). One boolean on a record already in hand; benched before and after. If it costs
  more than the noise floor, the fallback is `ProxyApi.registerInterceptor` for flagged classes only.
- **R2 — the fold warms from the whole ledger.** Play writes up to ~35 lines an account a week. Fine at alpha; a
  compaction of fully decayed lines is a deferred seam.
- **R3 — kept ledger, wiped accounts.** With the nightly reset on, identity-keyed lines orphan. Unchanged from merit
  awards; the alpha box's reset mode decides whether it matters. Not fixed here.
- **R4 — the projection off the box's checkout.** `update.sh` must run `gen:authorship` before the server restarts; a
  first run blames ~6,400 files (minutes; cached after). A prod image has no `.git` — the image build runs it.
- **R5 — an open bucket lost to a crash** (at most 10 minutes an account).
- **R6 — merge risk in `NarrativeLogic.fire`** with `build/species` and `build/money-sweep`: W2's change is one call
  after `repetitionFactor`; merge master before W2 and again before W11.
- **R7 — the Standing Act's rewrite is a large diff of received law.** It is the MR's most reviewable file; W0 lands
  it whole so later waves cite stable ids.
- **R8 — `content` reset at deploy** (D34) and the wipe of `labor_events`, `consumer_events`, `labor`, `consumer`.

### Stop and ask, rather than guess

A worktree hazard; the GitLab OAuth application's credentials (staged in the drive; not a stop); any gap above that a
wave reaches before it is ruled — build the engine side, leave the surface, record it.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| binding code to law in full; the generated clause vocabulary; maintainer overrides; the ratchet | `LawClause`, `lint:laws` | labor-standing-slate § 9c |
| recency weighting, the creator's floor | `gen-authorship.ts` (it has every line's commit time) | labor-standing-slate § 9c *Share derivation* |
| field-level shares for content authored in the game | `ProvenanceApi.sharesOf` | provenance-slate |
| recusal's count; the backtest | `HouseBallot`, D31's stake | labor-standing-slate § 9c *Conflict rules*; standing-mint-slate Part 14 |
| a refunded gift's reversal; a sham challenge in court | `StandingApi.undo` | standing-mint-slate Part 14 |
| the thanks beat, *Answering the Question* | the beat vocabulary, Schedule C | build #8 |
| per-case pay for juries and clerks; codification and fix bounties | `StandingFactKind` | labor-standing-slate § 9c *The statutory award vocabulary* |
| ledger compaction | the fold's warm | standing-ledger.md § Pitfalls at the sweep |
| the provider-profile family as one | `User.profileFieldFor` | api-normalization-slate Part 8 |
| the prod image's projection | the Dockerfile | deployment.md |

---

## Critical files

Read first, in this order:

1. `docs/requirements/standing-make-play-requirements.md`, then this plan's § Risks & opens.
2. `docs/subsystems/standing-ledger.md`, `influence.md`, `narrative.md`, `provenance.md`, `votes.md`, `app-settings.md`.
3. `packages/server/src/mud/platform/idea/api/StandingLogic.ts`, `…/standings/LedgerStandings.ts`, `lib/standing/StandingLine.ts`, `api/standing.ts`.
4. `packages/content/compact-law/content/kinds/law.yaml`, `…/law/standing-act.yaml`, `…/law/votes-act.yaml`.
5. `packages/server/src/mud/platform/idea/api/NarrativeLogic.ts`, `lib/narrative/{Trope,Beat}.ts`, `platform/idea/catalogue/TropeCatalogue.ts`.
6. `packages/server/src/mud/api/{execution-context,security,proxy}.ts`; `lib/command/CommandGiver.ts` near :1373.
7. `packages/server/src/mud/platform/idea/api/{LaborLogic,ConsumerLogic,AppLogic,ModerationLogic,ContractLogic,FloorLogic,VoteLogic}.ts`; `lib/vote/HouseCount.ts`.
8. `packages/server/scripts/{gen-schema,pack-roots,check-tropes}.ts`; `deploy/dev/update.sh`.
9. `packages/server/src/services/auth/{PassportConfig,AuthRoutes}.ts`; `packages/server/src/backend/Application.ts` near :751.

---

## Time to merge (updated 2026-12-16, plan time)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| owner rules R-G1…R-G5, F1–F3, S1–S3 | — | — | blocks `/build` (P2) and four drive steps |
| W0–W10 | the rulings | ≈ 47 h | none measured — first build of this shape |
| W11 drive + walk | code-complete | ≈ 3 h + fixes | none measured |
| review | MR open at code-complete | owner's | — |
| `lint:family` · suite · sweep | review done | 10 · 45 min · 2 h | other builds' recent runs |

→ ≈ 50 agent hours to the MR, then review · risks: each unruled gap adds a wave's rework (2–4 h); the proxy bench
failing adds ~3 h; a sibling landing in `NarrativeLogic` adds a merge.

## Drive record

*(appended at build time)*
