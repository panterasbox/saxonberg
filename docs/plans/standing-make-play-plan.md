# Standing — Make and Play — implementation plan

Executes [standing-make-play-requirements](../requirements/standing-make-play-requirements.md) **as revised 2026-12-16**
(`a65deea885`; go-live build list #7). **Kind:** feature. **Leads from:** kernel; first consumers are the alpha's own
content (Pantera's Box Lounge, Dave's Bar, Market Street, Saxonberg) and its moderation roles. It makes Make and Play
**earn**, as lines on the one standing ledger: Make by a rate per unit of play (content and code on separate lines, a
provisional meter) and by moderation pay; promised Make is **pledged** before it is minted, under a ceiling; Play by
milestones, a schedule of tropes written in law, and debt. It makes the law's numbers live, reads authorship of packs
and code from git through **account links**, binds a **probe** of four clauses to code, has each house count by a
method cited from law — with the double majority, recusal and liquid delegation — gives the four moderation roles
their powers, makes a missed deadline lapse, rebalances zorkmids, and renames the lounge.

> **Revision 2 (2026-12-16).** The first plan (`635f9f8f99`) found eleven product gaps; the owner ruled on each and the
> requirements were rewritten. This revision drops executive bounties, the Organization-as-issuer change, *the Gift*
> and *Standing a Round*, the fourth `occurred` seat, `gitlab_profiles` and the `heads:` house key; and adds pledges,
> the moderation record as a beat source, account links, counting methods cited from law, `bill recuse`, delegation,
> the roles' powers and the lapse rule. ⛔ **§ Risks & opens lists what is still open**: two product gaps and one
> place where the requirements contradict standing repo policy.

Seeding slates: labor-standing-slate § 9c (incl. *Pledged standing*) · standing-mint-slate Part 14 · moderation-slate
§§ 25a′–25a″ · delegation-slate · account-links-slate · agreement-slate (the lapse rule only) · metering-slate (parked)
· tropes-slate § 6a · daves-bar-slate § *Prices, wages and ordering* · tech-tree-slate § 6b, § 6d · releases-slate
(the open item).

---

## Grounding

Verified 2026-12-16 on `build/standing` (`a65deea885`; `origin/master` `9fec6d9886` merged, not moved since). Two surveys: the first plan's, and a second for revision 2 (below). Paths are under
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
  keep`. There is no challenge window of any kind in code or settings (the requirements no longer use one). A court case exists only over a **hold**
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
  `market-street-rows.test.ts` assert only unchanged values. 12 stale *"(minor units)"* comments (list in W11).
- `saxonberg-lounge`: 130 hits in 86 files (docs 61, wire tests 31, server 21, content 11, root 6), plus the live
  `pack_installs.packId` and every row's `sourcePack` stamp. *The Lounge* as a display string is one value:
  `C/saxonberg-lounge/content/stuff/idea/Locality/the-lounge.yaml` `name: The Lounge`; the client's crumb reads it.

### The second survey (revision 2)

- **Account links** — the three profile classes are `Document`s: `S/lib/identity/{GoogleProfile,TwitchProfile,KickProfile}.ts`
  (schema docs `packages/server/src/schema/{google,twitch,kick}_profiles.yaml`, each `sandbox: refuse`, **`reset:
  wipe`**; `users.yaml` is `reset: wipe` too). Tokens are sealed by `EncryptedStringMarshaller` (AES-256-GCM,
  `TOKEN_ENC_KEY`) only when saved **through the Document**; Google profiles are written by raw `PersistenceManager`
  save (`Application.ts:537,547`). YouTube is not a provider: its refresh token and channel id sit on `GoogleProfile`
  (`storeYoutubeStepUp`, `Application.ts:724`). `User.ts:40–46` holds the three foreign keys (string ObjectIds),
  `profileFieldFor` (:55), `hasAnyProvider` (:169, uncalled). Login: `PassportConfig` verify →
  `Backend.handleProviderAuth` (:378) → `Application.findOrCreateUserFromProvider` (:465) → `findOrCreate<P>Profile`
  (:517/:561/:591) → `findOrCreateUser` (:617, `User.find({[fk]: id})`). `AUTH_MODE=test` always mints through Google
  (`TestHooks.authenticate` :176, `#linkAccounts` :329).
  **Readers (≈33 source files):** `AuthRoutes.ts` (granted scopes :71, link :315, YouTube step-up :403, reauth :462,
  unlink :530; `/auth/status` :189 returns configured providers only — **no payload tells the client what is linked**);
  `backend/TwitchClient.ts:597` (`tokenFor`, refresh); `backend/TwitchRelayReader.ts:184,225,310`;
  `backend/TwitchStaging.ts`; `StreamLogic.ts` (:312 post, :1192 `resolveCharacter`, :1439 `provenChannel`, :1666
  `linkedYoutubeLive`, :1936 `linkedAccountOf`, :2245 `followerGrantOf`, :2293 `arrivalKeysOf`); `StandingLogic.ts`
  (:128 `accountOfIdentity`, :153 `identitiesOf`, :172 `answerOf`, :827 `holdersNamed`); `ModerationLogic.ts` (:2390
  `resolveSubjectImpl`, :2866 `twitchIdOf`, :2883 `twitchProfileOf`, :2920 `twitchPlan`); `PlayerLogic.ts:324`
  `accountOfLogin` (→ `OfficeRegistry.ts:376`, `EmploymentLogic.ts:182`, `Authority.ts:129` `kind: account`);
  `HasInteractive.ts:214` (portrait); `Login.ts:777` (names); `TestHarnessLogic.ts:1414,1517`;
  `scripts/purge-test-characters.ts`, `wire-world-census.ts:45`; `scripts/__fixtures__/field-meta-golden.json`;
  the wire baselines `db-performance.baseline.json`, `audience-writes.baseline.json`; `packages/types/src/index.ts:4420–4632`.
  **Tests:** 22 server unit files (largest `backend/__tests__/Application.providers.test.ts`), 13 wire files that stage
  links through `test-login linked:{…}`, four e2e files, `SettingsPanel.test.tsx`. No provider catalogue, `provider`
  kind or `account_links` exists.
  ⚠ **Repo policy says nothing is ever migrated** (`docs/deployment.md:201–204`, `:381–387`; commit `65a400e375`
  deleted every migration), and accounts are wiped by the reset — the account-links slate's *"accounts are not wiped
  nightly"* is false against `ResetPolicy.ts:154–212`. See R-D1.
  ⚠ A plain Twitch sign-in overwrites the stored tokens **and scopes** with the identity-only grant
  (`findOrCreateTwitchProfile` :561) — a pre-existing defect the move must not carry over.
- **The floor** — view `C/platform/content/platform/cmd/governance/bill.yaml` (option `in` at the verb, :64;
  subcommands `draft file second support oppose drop amend sign veto`), controllers
  `S/platform/idea/cmd/governance/bill/*.ts` with rows under `C/platform/content/platform/idea/cmd/governance/bill/`.
  `FloorApi.hold`/`drop` (`S/api/floor.ts:189,194`) → `FloorLogic.hold` (:693) / `drop` (:721) → `VoteApi.cast`/`drop`;
  a dropped position keeps an answerless `Ballot` row; `veto` (:799) refuses on `VoteApi.everCast` (:817). `countOf`
  (:1692) builds `HouseCount(positions, roll, rule)`; `housesOf` (:2069) builds `HouseFigures`. `Body.ts:53`
  `BodyHouse = {key, name, short, roll, weighs, seat}`; `BodyCatalogue.parse` (:52) accepts exactly those house keys
  (:40) and defaults `weighs` from the roll. Bodies: `C/platform/content/bodies/legislature.yaml`,
  `C/saxonberg/content/bodies/moderators.yaml`. Elections are a separate verb (`election.yaml`; the ranked cast at
  `FloorLogic.ballot` :1068) — a bill's position comes only through `hold`. The Prime Minister is not elected in code.
  The Votes Act has articles 0–4; no delegation article, no by-standing or by-heads provision.
- **Moderation reach** — `reachOf` (`ModerationLogic.ts:360–368`) returns `realm` for the realm organization and
  `place:<extent>` nodes otherwise; a channel's node is `channel:<subject path>` and `ModerationNode.covers`
  (`S/lib/moderation/ModerationNode.ts:92–104`) lets **a place never cover a channel or a relay**. So only the realm
  grant reaches Help, the floor or a relayed chat today; a relay node is already inside a constable's reach. Help is
  `C/platform/content/subjects/help.yaml` (`path: /platform/help`, held by the platform pack's `/platform` claim);
  **no other public chat subject exists** (the floor, the Capital House room and the law subjects are the
  legislature's). `/platform/help` is a literal in 41 places across 18 files (one content row, 14 server-test lines,
  3 wire, 13 client-test, 3 e2e, 4 doc); 39 more name it by the word `help`, which resolves by the path's last segment.
  The Post's organization (`/world/saxonberg/post/idea/saxonberg-post`) holds title to two rooms only
  (`C/saxonberg/pack.yaml:35–36`).
- **The studio's seat** — `show-moderator` is cited in `C/saxonberg/content/guild/moderators.yaml:30,62`,
  `C/saxonberg/content/ads/moderators-guild.yaml:21`, `C/compact-law/content/law/moderators-guild-charter.yaml:60`,
  the studio's wiki page, `C/saxonberg/src/__tests__/moderators-guild.test.ts`, five server test files
  (`FrontRoutes.test.ts`, `apply-clock.test.ts`, `hiring-apply.test.ts`, `hiring-seat.test.ts`,
  `hiring-decide.test.ts`), **`packages/wire/tests/hiring.dirty.wire.test.ts`** (step 15, :725–773, appoints, clocks
  on and is paid there), **`alpha-places.dirty.wire.test.ts`** (step 10, :730–780), `e2e/tests/hiring-walk.spec.ts`,
  `FrontBlocks.test.tsx:263` and four docs. It is the only live waged seat that hires guild members.
- **Offices** — rows `C/platform/content/compact/offices/*.yaml` (12); `OfficeCatalogue.ts:46–78` requires `name`,
  `branch`, `origin`, a `createdBy` containing `/`; `appointedBy` and `electedIn` are exclusive. The Offices Act's
  Schedule (`offices-act.yaml:93–148`) ends at S.8. The only legislature organization row is
  `C/platform/content/compact/legislature/organization/capital-house.yaml`. `lint:openings` holds `hiredBy` ↔
  `requires.member`.
- **A claim past its deadline** — `expireStale` (`ContractLogic.ts:509–542`) calls `breachClaim(record, "claim
  expired", true)` (:455–491): a `breached` row (so a `break` beat and *the Broken Promise*) and a `released-back`
  row; **nobody is told**. `ContractEvent` has 17 event kinds and no `lapsed`. No term says a deadline binds.
  `contract-lifecycle.test.ts:305–321` asserts the breach.
- **The moderation record as a beat source** — `ModerationEvent` carries no `actId`/`causeId` and its `at` is
  moderation-clock **milliseconds**; every beat source's `at` is game seconds and each stamps the act in its writer
  from `ExecutionContextApi.getCurrentAct()` (`ContractLogic.ts:158`, `BankingLogic.ts:2504`). `append`
  (`ModerationLogic.ts:433`) saves through `Document.save()`, so an `afterSave` override fires. ⚠ The class header
  (:16–19) says *"Nothing in the world reads this record."* — the owner's ruling changes that sentence; measurement.md's
  A15 (kernel omniscience never becomes diegetic evidence) is untouched, since the beat writes no belief, regard,
  renown or trait.
- **The merit award** — `awardImpl` (`StandingLogic.ts:786–821`) writes an `award` line that counts at once; nothing
  vests.

### Siblings in flight

`build/species` (touches `NarrativeLogic.fire`'s trait writes), `build/money-sweep` (the matcher queue → `SerialQueue`),
`reqs/live-ops` on build-2 (the deploy pipeline — releases-slate's open item). Merge risks only; none builds standing.
The **agreements build** follows this one and owns gifts, the `job` rework, boards and executive bounties.

---

## ⭐⭐ New substrate

### The reuse ledger (the slates carry none — written here)

| concept this build needs | what already does it | verdict |
|---|---|---|
| a credit a person can open and a court can reverse | `StandingLine` + `StandingLogic.writeLine`/`reverse` | **reuse** — every credit, pledge and release is a line |
| a promise recorded before it is paid | nothing (searched *pledge · escrow · obligation · vest · pending* in `S/`) | *genuinely new*, as two line kinds |
| standing that fades | `Decay.byHalfLife` | **reuse**, in the fold |
| an office-kept chamber | office rows' `keeps:` | **reuse**; Play has no row |
| a number the polity sets | `AppSettings` + tiers + `whoSets` | **generalize** — a law-named key |
| a law's text | `law` documents, `FloorLogic` enactment | **reuse**; a reader of provisions is missing |
| a catalogue of rows citing law | `OfficeCatalogue` | the shape for `LawCatalogue` |
| a fact that pays | the map's `walked` channel, the moderation record, the arrival | **reuse** each as a trigger |
| a moral reading of conduct | the trope matcher | **reuse**; one more write, declared in law |
| a ledger whose saved rows are beats | `BeatSource` (five ledgers) | **reuse** — the moderation record is the sixth |
| finality of a moderation act | `Sanction.isActiveAt`, the court's case states | **reuse**, as one derived read |
| who a player is with | `User.playerIds`, `AccountSubjects` | **reuse** through one predicate |
| an outside account | three profile collections + three `User` keys | **replace** with `account_links` (C2) |
| a vocabulary nothing writes at runtime | documents + a catalogue (P10) | the shape for providers |
| who wrote a path | `authoring_events` + `ProvenanceApi.authorOf` | **generalize** to shares; git fills packs |
| who gets Make for a place | `CreditRouting` | **replace** (deleted) |
| one row per player per bucket | `LaborEvent` | **reshape** |
| who is acting, and the act | `ExecutionContextApi` roots and continuations | **generalize** — a presence record on the root |
| seeing every call | the call-security proxy | **reuse** — one flag check |
| a wall-clock week | `WallTime`, `Program.nextShowAt` | **reuse** |
| a self-re-arming wall-clock job; a tool that forces it | `ArchiveApi.armNightly`; `testharness archive-night` | the shapes |
| a held credit under an unlinked identity | Fund's `twitch:<id>` holders and `--held` | **reuse** (`git:<email>`) |
| how a house counts | `HouseCount` + `HouseRule`; a house's `weighs` | **generalize**; `weighs` is replaced by a cited method |
| a position on a bill | `Ballot` rows through `VoteApi` | **reuse**; a recusal and a delegation are not ballots |
| an event on a bill's own record | `BillLedger` events | **reuse** for `recused` |
| a contract that ends without fault | posting expiry (`reverted`) | the shape for a lapsed claim |
| who a seat may moderate | `Position.moderates` + `reachOf` | **generalize** `reachOf` to channels under a held extent |
| generated, committed, lint-checked data | `gen:schema` + `lint:schema` | the shape |

### What is new (P1), with P10–P13 per item

| # | item | ledger / *genuinely new* | P10 | P11 | P12 | P13 |
|---|---|---|---|---|---|---|
| N1 | **`Law`** value class (`S/lib/governance/Law.ts`) — a `law` document read as provisions: parameters, award clauses, schedule entries, counting methods, clause weights | *genuinely new*; no reader of provisions exists | ✓ over a document | n/a | none | `lib/governance/` holds `Body`, `Office` |
| N2 | **`LawCatalogue`** (`S/platform/idea/catalogue/LawCatalogue.ts`) | `OfficeCatalogue` shape | ✓ | ✓ | none | `catalogue/` |
| N3 | **`law()` decorator + `LawClause` ids** (`S/lib/governance/LawBinding.ts`) | *genuinely new*; tech-tree § 6b; **the new module category the owner signed off** | n/a | ✓ | not `@hook`, not `@Final` | the category's one file |
| N4 | **the root's presence record** — `ExecutionContextApi.notePresence` + a root sink | *genuinely new*; frame metadata is top-frame and allowlisted, `CommandContext` notes are per command | n/a | ✓ one sink | none | the root is the execution |
| N5 | **`StandingWeek`** (`S/lib/standing/StandingWeek.ts`) | over `WallTime` | n/a | ✓ | `WallTime` has no "week opening at" | `lib/standing/` |
| N6 | **`AuthorshipProjection`** (`S/platform/idea/catalogue/AuthorshipProjection.ts`) | *genuinely new*; replaces `CreditRouting` | a generated file, never an Idea with rows | ✓ `ProvenanceApi.sharesOf` | none | behind `ProvenanceApi` |
| N7 | **`AccountLink`** (`S/lib/identity/AccountLink.ts`, collection `account_links`) | replaces three classes and three collections | ✓ a Document | ✓ login resolves one way for every provider | none | identity |
| N8 | **`provider` document kind + `ProviderCatalogue`** | *genuinely new*; account-links § 3 | ✓ documents — **not** Idea rows at `/platform/idea/provider/…` as the slate sketched (P10, `lint:data-ideas`) | ✓ | none | `catalogue/` |
| N9 | **StandingLine kinds** `draw`, `trope`, `pledge`, `release`, `close`; fields `rule act week body parts debt debtPaid fades` | generalizes the line | ✓ | ✓ one `writeLine` | none | the ledger's record |
| N10 | **the fold's decay, debt, paid-once set and pledge book** (`LedgerFold`) | generalizes | n/a | ✓ | none | the fold |
| N11 | **the play bucket** — `LaborEvent` reshaped: one row per (account, bucket), holding each act's raw facts | reuse | ✓ | ✓ | none | the labor log |
| N12 | **beat `resolve`** (vocabulary v2); **`ModerationEvent` as a `BeatSource`** with `actId`, `causeId`, `gameAt` | the `BeatSource` family | ✓ | ✓ | none | the record's own row |
| N13 | **trope `digest`** (derived, for the schedule's pin) | generalizes `TropeCatalogue.parse` | derived, not a field | ✓ | none | `Trope` |
| N14 | **a house's `counts:`**; `HouseRule.method`; a seconded bill's stamped method | floor.md's *a house's own counting method* seam; **replaces `weighs`** | ✓ body data citing law | ✓ `HouseCount` decides | none | the count's rule |
| N15 | **`Delegations`** value class (`S/lib/governance/Delegations.ts`) + the `delegations` document kind (one per body) | *genuinely new*; searched *delegat · proxy · follow* — nothing in code or law | ✓ a document | ✓ the count asks one resolver | not a ballot | governance |
| N16 | BillLedger event **`recused`**; ContractEvent **`lapsed`** | reuse of each record's event list | ✓ | ✓ | `lapsed` is not `breached` — that is the point | each record |
| N17 | scripts **`gen-authorship.ts`**, **`gen-laws.ts`**, **`check-laws.ts`** (`lint:laws`), **`move-account-links.ts`** | `gen-schema` / `check-*` shapes | — | — | — | `packages/server/scripts/` |
| N18 | **`lawTest`** test helper; `testharness close-week`, `bucket-roll` | *genuinely new*; `archive-night` shape | — | — | — | tests; the harness |

**No new Api, no new logic singleton, no new mixin, no new hook, no new event.** New statics land on `StandingApi`,
`ProvenanceApi`, `AppApi`, `ExecutionContextApi`, `ModerationApi` and `FloorApi`. One new collection
(`account_links`, replacing three). One new module category (`lib/governance/` decorators), signed off.

**P17 (events):** none added. The first walk, a resolution, a court outcome and a link each reach their consumer by a
direct, gated call or by the row's own save. `CommandDispatchedEvent` is not re-subscribed.

---

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | on | gate | not P1/P12/P13 because |
|---|---|---|---|
| `fact(fact: StandingFact): Promise<void>` — `first-arrival`, `first-walk`, `report-resolved` | `StandingApi` | `AnyOf(FromModule Avatar ∧ its own account, FromModule NavigationLogic, FromModule ModerationLogic)` | replaces `grant`; one door for every statutory trigger |
| `settled(act: string, outcome: 'stands' \| 'lifted'): Promise<void>` | `StandingApi` | `FromModule ModerationLogic` | mints or releases a pledge, or reverses a Play line, by the act that caused it; `reverse` is an office's act by line number |
| `tropeMatched(match: TropeMatch): Promise<void>` | `StandingApi` | `FromModule NarrativeLogic` | the fourth write of `fire`, declared in law |
| `played(account, actor, facts): void` | `StandingApi` | the root sink's installer only | draw's one input |
| `closeWeek(week?: string)` | `StandingApi` | `AnyOf(system schedule, FromModule TestHarnessLogic)` | the weekly pass |
| `receipt(line)`, `awards(opts)`, `pledges(body?)`, `debtOf(subject)` | `StandingApi` | none at the Api; the logic checks holder/public, as `ledger` does | reads |
| `terms(chamber)`, `ledger(which, chamber?)`, `lines(who, chamber?)`, `award(…)` | `StandingApi` | unchanged | widened |
| `sharesOf(path): CreditShare[]`; `stageSharesForTest` (`@TestOnly`) | `ProvenanceApi` | none (authorship is public) | replaces `CreditRouting.resolve` |
| `notePresence(kind, key)`; `installRootSink(fn)` | `ExecutionContextApi` | the frame-mutator allowlist + `CommandGiver`, `SecurityApi`, `ReadController`, `WikiReadController`; `BootstrapManager` | no per-root accumulator exists |
| `lawFor(key): string \| null` | `AppApi` | none | `whoSets`'s third answer |
| `finalityOf(entries: number[])` → `'stands' \| 'lifted' \| 'pending'` each | `ModerationApi` | `FromModule StandingLogic` | a derived read of the record and the docket |
| `recuse(which, houses, inBody?)`, `delegate(who, houses, inBody?)`, `undelegate(houses, inBody?)`, `delegations(inBody?)` | `FloorApi` | as `hold` (the actor is the execution context's; the Compact-character lock) | new acts beside `hold`/`drop` |
| `sameAccount(a, b): Promise<boolean>` | `CompactApi` | `FromModule StandingLogic` | `accountOf` is module-private (C6) |

`grant`, `regrant`, `participationOf`, `laborOf`, `append`, `recompute`, `eventsFor`, `fundLine` leave `StandingApi`;
`PlayerApi.accountOfLogin` keeps its signature over `AccountLink`.

### Mixin methods

**None.** Nothing is added to `Avatar`, `Character`, `Persona`, `Citizen` or `Employed`. A milestone's line, a debt's
and a lapse's are sent by the logic that found them through `MessageApi.scene(body).toSelf(…)` when the body is in
the world. `Avatar.recordFirstArrival` changes one call.

### Protocols

`BeatSource` gains one implementer (`ModerationEvent`). Nothing new.

### Value classes

| class | concept | built by |
|---|---|---|
| `Law` + `LawParameter`, `AwardClause`, `ScheduleEntry`, `CountingMethod` | a law document read as provisions | `LawCatalogue.parse` |
| `StandingWeek` | a real-time week opening at a zoned weekday and hour, named by its opening date | `StandingLogic` |
| `Delegations` | one body's delegation rows; `resolve(positions, recused, roll, cap)` → the ballots that count, who carries whom, what counted for nothing | `FloorLogic.countOf` |
| `Band` | four new words; thresholds passed per chamber | unchanged |
| `HouseCount` | `headsFor`, `headsAgainst`, `carriesByStanding()`, `carriesByHead()`, `failedBy()` | unchanged constructors |

### Documents, kinds and catalogues

- **`law` kind** — typed provision blocks (the *"typed clauses arrive with the first statute that needs one"* of
  `law.yaml:36`): `award:`, `trope:`, `counting:` beside `parameter:`, and `weight:` on a provision a binding cites.
- **`LawCatalogue`** reads the Compact body's laws root for parameters, awards and the schedule (P29). A counting
  method resolves in the **citing body's own** laws root, then the Compact's — it governs only that body's count.
- **`provider` kind** (platform pack, `content/providers/{google,twitch,kick,youtube,gitlab}.yaml`): `name`, `proofs`,
  `oauth` (endpoints, id field, an optional verified-emails endpoint), `purposes`. Documents, not Ideas (P10).
- **`delegations` kind** — one document per body at `<body path>/delegations`.
- **`body` kind** — every house carries `counts: <leaf>/<id>`; `weighs` is retired.
- **`subject`** — Help moves packs and path (D41).

### Fields, per host — and how many rows leave them empty (P2's quiet form, P6)

| field | host | collection · reset | empty on |
|---|---|---|---|
| `rule`, `act`, `week` | `StandingLine` | `standing_ledger` · keep | every Fund gift/match/post line; set on every line this build writes |
| `body` | `StandingLine` | same | all but `pledge` lines |
| `parts` | `StandingLine` | same | all but `draw` lines |
| `debt`, `debtPaid` | `StandingLine` | same | all but Play `trope` lines that record or pay debt |
| `fades` | `StandingLine` | same | absent = by stock; `false` only on the membership line |
| `account`, `paths`, `acts` | `LaborEvent` | `labor_events` · **keep** (was wipe — the raw facts must outlive the night; D8) | none |
| `actId`, `causeId`, `gameAt` | `ModerationEvent` | `moderation_events` · keep | none on rows written from now; absent on old rows (read as no beat) |
| `userId provider externalId handle displayName profileUrl avatarUrl proof purposes grants status` | `AccountLink` | `account_links` · wipe (as `users`) | `grants` empty on a link no purpose needs a token for |
| `counts` | a house in a `body` document | content | **none — every house states it** |
| `methods` | a bill's `seconded` event | the bill's document | none on bills seconded from now |
| `recused` events | a bill's ledger | the bill's document | bills nobody recuses from |
| `rows` | a body's `delegations` document | documents | — |

`User` **loses** `googleProfileId`, `twitchProfileId`, `kickProfileId` and gains nothing. `ContractRecord` and
`Ballot` are untouched. ⚠ **P6 dependencies:** `standing_ledger` and `labor_events` (keep) hold account-derived keys
while `users` and `account_links` are wiped when the nightly reset is on (R3); a body's `delegations` document
outlives the accounts in it — the count ignores a row whose account is off the roll.

### Retired (C2 — deleted in this build)

- `GoogleProfile`, `TwitchProfile`, `KickProfile`; collections `google_profiles`, `twitch_profiles`, `kick_profiles`;
  `User`'s three foreign keys, `profileFieldFor`, `hasAnyProvider`; the wire types' profile interfaces.
- `ConsumerEvent`, `ConsumerStanding`, `LaborStanding`; collections `consumer_events`, `consumer`, `labor`;
  `ConsumerLogic` (its dispatch lock moves to `LaborLogic`); `S/platform/idea/standings/{ConsumerStandings,LaborStandings}.ts`.
- `CreditRouting`; `GRANT_WEIGHT`; the `engagement × renown` projection; `STOCK_LEVEL.consumer: 'character'`.
- `StandingApi.grant`, `regrant`, `participationOf`, `laborOf`, `append`, `recompute`, `eventsFor`, `fundLine`;
  `StandingLogic.withAwards*`; `TestHarnessLogic`'s labor/consumer append.
- Settings `participation.*` and their keys; the three chamber readers of `influence.bandThresholds` (the key stays,
  renown's alone).
- `BodyHouse.weighs` and its `BodyCatalogue` default.
- The studio's `show-moderator` position; the guild's `hiredBy` line for it; the ad's choice; the charter's mention.
- `C/platform/content/subjects/help.yaml` (moved).
- Reason rows `standing-play-grant`, `standing-make-none`; `ModerationEvent`'s *"nothing in the world reads this
  record"* sentence.
- Standing Act arts. 1.1–1.4, 3.1's participation half, 4.1; S.1's participation key, S.3.
- The breach on a claim's expiry (`breachClaim`'s `lapsed` parameter).

### The command layer

| sheet row | view | controller | code |
|---|---|---|---|
| `standing` | `standing.yaml` (bare) | `StandingController` | three host reads + `debtOf`; one reason row per line |
| `--ledger [--chamber]` | option `chamber` | same | `StandingApi.ledger` |
| `--held` | unchanged | same | `git:<email>` holders join the held list |
| `standing receipt <#line>` | subcommand `receipt` | `standing/StandingReceiptController` | `StandingApi.receipt`; the `receipt` card |
| `standing awards [--week]` | subcommand `awards` | `standing/StandingAwardsController` | `StandingApi.awards` |
| `standing pledges [<body>]` | subcommand `pledges` | `standing/StandingPledgesController` | `StandingApi.pledges` |
| `standing terms [chamber]` | existing | `StandingTermsController` | widened |
| `standing award make …` | unchanged | unchanged | `awardImpl` writes a `pledge`, or refuses with what is left |
| `standing lines` · `reverse` | `lines` gains option `chamber` | unchanged | Play refused; a `pledge` reverses as a `release` |
| `bill recuse <n> [<house>…]` | subcommand `recuse` (`agents: refused`, as `support`) | `bill/BillRecuseController` | `FloorApi.recuse` |
| `bill delegate <who> [<house>…]` · `--clear` | subcommand `delegate`, option `clear` | `bill/BillDelegateController` | `FloorApi.delegate` / `undelegate` |
| `bill delegates` | subcommand `delegates` | `bill/BillDelegatesController` | `FloorApi.delegations` |
| `bill <n>` | unchanged | `BillListController` | `HouseFigures` widened |
| `config` | unchanged | `ConfigSetController` | the law check runs first in `AppLogic.setSetting` |
| `job abandon` | unchanged | unchanged | — |
| the account page | — | — | `SettingsPanel.tsx`, one list from `/auth/status` |

Controllers stay IO (P5). `lint:view-keys`, `lint:command-views`, `lint:subcommand-words`, `lint:one-word`,
`lint:reason-rows`, `lint:controller-rows` apply. `--in` is already in scope for every `bill` subcommand.

### Names — checked

`receipt` vs `S/lib/storage/Receipt.ts`: no class is named `Receipt`; the read is `StandingLogic.receiptOf`.
`pledge` — free (grep). `draw` vs `house draw`: a line kind, never a verb. `LawClause` (the binding ids) vs
`S/lib/employment/Clause.ts`. `Law.ts` (the value class) vs the decorator: the decorator's file is `LawBinding.ts`.
`Delegations` vs `EmploymentApi`'s `reportsTo` — unrelated. `lapsed` — also a court case state (`Case.ts:39`) and a
`CourtOutcome`; here it is a `ContractEvent` kind, the same word for the same idea. `provider` — also
`GroupProvider`; the kind's catalogue is `ProviderCatalogue`, and no class is named `Provider`.

---

## ⭐⭐ A shared mechanism changed — the consumer census

Five mechanisms change; each consumer has a drive step or a named regression run.

**1. The standing ledger and `StandingApi`**

| consumer | touched by | drive step |
|---|---|---|
| `StandingController` + subcommand controllers | W1, W3, W9 | 1, 11, 15, 20 |
| `ProfileLogic.selfDigest` (`score`) :455, :463 | W1 | 1 |
| `Avatar.ts:659,683` → `Shelf.tsx:303,311` | W1 | the walk |
| `Login.ts:629,709,714,732` → `CharacterSelect.tsx:595–640` | W1 | 22 |
| `VoteLogic.readRoll` :476 → `rollOf` — all three houses | W1, W10 | 16 |
| `FloorLogic.weighsSomewhere` :2236, `revision()` :1552 | W1 | 16 |
| `StreamLogic.ts:2099,2533` (`recordGift`, the ticker) | the fold and `answerOf` change under it (W1, W6) | **re-run `capital-faucet.dirty.wire` once after W6** |
| `FrontRoutes.ts:131` + `Terms.tsx` | W1 | 15 |
| `CompactLogic.ts:252,255`, `Application.ts:712` | W1, W6 | 14, 22 |
| `api/record.ts:278` `refoldLedger` | W1 | 22 |
| `TestHooks`, `TestAuthRoutes`, wire `stageStanding` | kept | 16 |
| `packages/rodney/…/panels.tsx`; e2e `floor-walk`, `selfview`, `first-hour-walk` | W1 | the walk; those specs at the sweep |

**2. How a house counts** — `HouseCount` constructors (`VoteLogic.houseCount` :443, `FloorLogic.countOf` :1692);
`ruleOf` :2469; `housesOf` :2069 → `HouseFigures` (`packages/types/src/index.ts:3216`) → `floorWords.ts`
(`docketHouseLine` :152, `billHouseLine` :215), `GovernPage.tsx:134`, `BillPanel.tsx:130`, `BillListController.ts:175`;
`BodyCatalogue.parse` and both shipped body rows; `bindTitle` :2405. The Moderators' Guild's heads house must count
exactly as before (unit test; `floor.dirty.wire`'s guild steps **re-run once after W10**). `veto`'s `everCast` (:817)
— step 17 (a recusal keeps it) and a unit test (a delegation costs it).

**3. How login resolves an account** — the ≈33 files in § Grounding. Drive step 14; the 13 wire files that stage
links go through the one harness seam (`packages/wire/src/harness/session.ts`, `TestHooks.#linkAccounts`), which W6
rewrites — **re-run `capital-faucet`, `moderation-go-live`, `hiring`, `broadcast`, `stream-arrival`, `court`,
`alpha-places` once after W6** (each stages a link; that is the overlap).

**4. The moderation record** — its readers: the queue, the public log (`conduct log`, `PublicModerationRow`), the
sanction fold (`foldActs` :450), the court (`CourtLogic`), `ModerationApi`'s reversal rates. New fields are additive;
no entry number is consumed (no new row kind). Drive 8–10; `moderation-go-live.dirty.wire` re-run under 3.
**`reachOf`'s new leg** — every organization holding title now also reaches channels whose subject path lies under an
extent it holds. Census of subjects under a non-Compact extent today: **none** (grep `C/*/content/subjects`), so the
leg changes nobody but the Post.

**5. How a claim's deadline ends** — `expireStale`'s callers (`openGigsOn`, `claim`, `abandon`, `fulfill`,
`complete`, `contractById`); `restocks`/`cellars` brains that post and re-post; `contract-lifecycle.test.ts:305`;
`tropes.dirty.wire` (abandon — unchanged). Drive 7. **P28 — every producer of a `breached` row** after this build:
`abandonImpl` only (plus a defaulted loan's own events, which are `defaulted`, not `breached`).

**P28 — every producer of "a body has Play standing":** the membership line, milestones, schedule lines.
**The walk rule:** no host gains a composition. **P20:** `weighs` leaves the house row — its one row-level reader is
`BodyCatalogue.parse`. **P26 — tests that build moved paths from pieces:** the lounge pack's directory
(`S/world/lounge/__tests__/` six files, `scripts/check-location-classes.ts:501`) in W12; `/platform/help` (41
literals, listed above) in W4.

---

## ⭐⭐⭐ Convergence and divergence

- **C1** — the reuse ledger, from standing-ledger.md, influence.md, provenance.md, narrative.md, votes.md, floor.md,
  moderation.md, court.md, contract.md, connection.md, app-settings.md.
- **C2 — unifying, or adding a head.** Three earning stores become one ledger and one input log. Three profile
  collections and three foreign keys become one collection. A house's `weighs` and a would-be `heads:` become one
  cited method. **Survivors:** (a) `labor_events`, an input log; (b) `influence.bandThresholds`, renown's only;
  (c) Google, Twitch and Kick keep bespoke strategy code where each truly differs (Google's library, Kick's PKCE,
  Twitch's Helix profile) — the catalogue row carries what is generic, and GitLab is a row with no code; (d) settings
  yaml values for **pre-existing** keys a law now names (the law overwrites; the yaml is the value in a world with no
  law pack).
- **C3 — generic names.** `fact`, `settled`, `parts`, `act`, `body`: the ledger's own vocabulary.
- **C4 — look-alikes.** `LawCatalogue`, `ProviderCatalogue` beside 38 catalogues: one per kind, intended. A `pledge`
  beside banking's escrow: deliberately not escrow — nothing is held, a promise is recorded. `recused` on the bill and
  an answerless `Ballot`: different facts (one never took a position; one took and dropped it), and the veto rule
  reads them apart.
- **C5 — deliberate divergence.** The schedule's pay does not go through `fact` (a match has a binding, a factor and
  debt). Renown keeps the old five words. The law's projection does not use the `settings` pack kind. Delegation is
  not a ballot (a ballot is per bill; a delegation is standing instruction per house).
- **C6 — fault lines** (api-normalization-slate Part 8): `StandingApi`'s office acts carry no Api-level gate;
  `PackLogic.principalOf` reads lineage; `CompactLogic.accountOf` is private while several callers want it;
  `FloorLogic` is 2,600 lines and grows by delegation.

---

## Plan-level decisions

**Law**

- **D1 — one reader of law.** `LawCatalogue` parses every `law` document under the Compact's laws root into `Law`
  values and indexes: `parameters` (key → value, citation, version), `awards` (trigger → clauses), `schedule` (trope
  key → entries), `weights`, `methods` (citation → `CountingMethod`). Built on first use, dropped on any save of a
  `law` document, re-read on next use. Both parameter shapes parse. A malformed provision is a boot diagnostic naming
  its citation.
- **D2 — projection is a write, at two moments.** After the pack install at boot and after `enactLaw`,
  `AppLogic.projectLaw()` writes every indexed parameter into `app_settings` and re-warms. Gate: `PackLogic` and
  `FloorLogic`. P29: only the Compact's root projects, checked at the write.
- **D3 — `config` refuses first.** `AppLogic.setSetting` asks `LawCatalogue` before the tier check: `{ok: false,
  reason: 'set-by-law', facts: {key, citation, title}}`; `treasury set` and `reserve set` reach the same refusal. A
  provision with `setBy` + `range` still delegates its dial, inside the range.
- **D4 — absent law, the faucet does not run.** Every number this build adds is read from the law; absent → the pass
  skips with one diagnostic a boot. No code default, no settings twin.
- **D5 — the statutes.** *Standing Act*, rewritten in place (a new `version`; retired provisions keep their ids,
  marked `repealed`): the three kinds as lines; the account's, shown on the Compact character; decay, membership
  never fading; band **and units**; **Schedule A** (the week; the two draw rates; the meter, marked provisional);
  **Schedule B** (B.1 moderation pay — 20, 400 a week, the bodies whose seats earn it; B.2 milestones; B.3 the merit
  award and the executive's ceiling of 2,000); **Schedule C** (five paying tropes, two debts, the weekly cap, the debt
  ceiling); **Schedule S** (periods, the half-life, per-chamber bands). *Votes Act*: 4.1–4.3 codified, each with its
  `counting:` block; a by-standing provision (**4.4**) and a by-heads provision (**4.5**) for the houses that cite
  them; a new **article 5, Delegation** (the model; the cap as a schedule parameter `votes.delegation.cap`). *Offices
  Act*: **S.10** (renumbered from S.9 at the 12-17 master merge — master took S.9 for the Minister of Engineering), the Sergeant at Arms. The moderators' guild charter loses its show-moderator mention. The
  constitution's clarification is recorded in the Standing Act's deliberation as owed.

**Recording play**

- **D6 — the input is the root.** `ExecutionContextApi` keeps a lazily allocated presence record on the root frame.
  At root exit, if it is non-empty and the root was a genuine player command or a continuation of one, it goes to the
  installed sink (`BootstrapManager.installFrameworkWiring` → `StandingApi.played`). *Genuine* is the condition under
  which `CommandGiver.ts:1373` emits `CommandDispatchedEvent`; that site marks the root and `ContinuationClaim`
  carries the mark.
- **D7 — what is noted.** `CommandGiver`, after binding: the actor's Location template path (`place`) and each bound
  Stuff argument's template path (`thing`). `ReadController`, `WikiReadController`: the document path (`text`). The
  proxy: a flagged method's clause id (`clause`).
- **D8 — the bucket keeps the raw facts.** `LaborLogic` holds, per **account**, the open bucket. It is written as one
  `LaborEvent` row — `{account, actor, bucket, paths: string[], acts: [{place, things, texts, clauses}]}` with each
  act's entries as indexes into `paths` — when the bucket rolls, at logout, at `closeWeek` and at graceful shutdown.
  Any later meter can be recomputed from these rows, so `labor_events` becomes `reset: keep`. Two characters of one
  account in one bucket are one row.
- **D9 — the provisional meter.** Content: the rate splits across the bucket's place, thing and text paths in
  proportion to how many of its acts touched each. Code: the rate splits across the **verified** clauses in
  proportion to `weight ×` the acts that ran each; a bucket that ran none mints no code units. The rule's name
  (`meter: provisional`) is a Schedule A parameter stamped on every draw line and printed on its receipt.
- **D10 — the week.** `standing.week.opens` = `{day: saturday, hour: 10, zone: America/Los_Angeles}`. `StandingWeek`
  names a week by its opening Saturday (`2026-12-19`). `closeWeek` is armed like `ArchiveApi.armNightly` from
  `WorldClockRegistry.registerSystemSchedules` and **reconciles at boot**: every ended week with no `close` line is
  closed, oldest first. The `close` line is the idempotence key.
- **D11 — what a close does**, inside `serially`: flush open buckets; read the week's rows; resolve each path to
  shares and each clause to its bindings' shares; drop a share whose account is the row's own; write at most two
  `draw` lines per holder with `parts`; an unlinked git identity gets its line under `git:<email>` with `outcome:
  'unlinked'` and no units; reconcile pledges (D14); **mint every executive pledge made before the close**; write the
  `close` line.

**Awards, pledges, the schedule**

- **D12 — a fact is one call.** `StandingApi.fact({kind, subject, act, at, …})`: award clauses with that trigger; the
  subject resolved to an account (none, or an NPC → nothing); one `award` line per clause (`rule`, `act`, `units`),
  `outcome: 'capped'` with zero units past the clause's weekly cap. `once` is the fold's `paid` set, checked inside
  `serially`. `StandingFactKind` is a closed list in code — the engine's own vocabulary (the engine must produce the
  fact).
- **D13 — a pledge is two line kinds.** `pledge` (`body`, `holder`, `units`, `rule`, `act`) counts toward nobody. It
  closes by an `award` line or a `release` line whose `cites` is the pledge. The fold's pledge book is every pledge
  with no closing line, by body. A clause's `ceiling` is checked against the body's outstanding sum inside `serially`;
  past it → `{ok: false, reason: 'standing-pledge-ceiling', facts: {ceiling, outstanding, left}}`. Play is never
  pledged.
- **D14 — moderation pay.** When a seat an award clause names resolves a report, `ModerationLogic` calls
  `fact({kind: 'report-resolved', act: 'moderation:<entry>', final})`. A dismissal, release, false-positive or an act
  with no hold is final at once → an `award` line. A hold → a `pledge` (body: the seat's organization).
  `ModerationApi.finalityOf` derives the rest from the record and the docket: **stands** when the case over the act
  is `pleaded` or decided `upheld` or `varied`, or the hold has ended with no open case; **lifted** when decided
  `lifted`. `enterCourtImpl` calls `StandingApi.settled` as it writes its row; a hold that simply ends is found by
  **reconcile on read** — `pledges`, the holder's `ledger`, `closeWeek`. The weekly cap applies in the week of the
  mint. No window, no number.
- **D15 — the merit award.** `awardImpl` writes a `pledge` (body `/compact/executive`, `rule` `standing-act/B.3`),
  refused past the ceiling. `closeWeek` mints it. `standing reverse` on an unminted pledge writes a `release`.
- **D16 — the moderation record is a beat source.** `append` stamps `actId`, `causeId` (from `getCurrentAct()`) and
  `gameAt` (game seconds). `ModerationEvent.afterSave` hands the row to `NarrativeApi.recorded`; `occurrences()`
  returns one `resolve` beat for a `resolve` row or an `act` row answering a report: `{roles: {resolver}, params:
  {entry, seat: <organization path>}, at: gameAt, durable: true}` — **no reporter, no subject** (moderation.md: no
  read ever returns the reporter). `Beat.ts` gains `resolve: [resolver]`, durable; `BEAT_VOCABULARY_VERSION = 2`.
  No `NarrativeApi.occurred` caller is added. *Keeping the Peace* is one plot step on `resolve`, with no writes and
  no telling.
- **D17 — one act, one chamber, and not your own space.** In `tropeMatched`, a `resolve` match pays nothing when an
  award clause with trigger `report-resolved` names its `seat` (that act earned Make), or when the resolver holds
  title to the node's path themselves (`ParcelApi.ownerOf`). A lifted act reverses its Play line through the same
  `settled` call that releases a Make pledge.
- **D18 — the schedule's write.** `fire` (after `castHolds` and the factor) calls `StandingApi.tropeMatched({key,
  digest, binding, params, factor, actId, at})`. Entries for the key whose pinned `version` equals the trope's
  `digest` (a hash of its cast, plot and repeat — an unadopted edit pays nothing); the `role`'s filler must be a
  played character of an account; every other bound role must resolve to a **different** account (an institution
  resolves to its proprietor through `EmploymentApi`; no player → nothing); `pays` (`every` · `once` ·
  `once-per-other`); `units = amount × factor`, cut to what the entry's weekly cap and the all-tropes cap leave. One
  `trope` line per match.
- **D19 — debt.** A `debt: true` entry writes a `trope` line with `debt` = the amount cut to what the ceiling leaves,
  and tells the body once. An earning Play line written while debt is outstanding stamps `debtPaid = min(units,
  debtNow)` and credits the rest. Debt at a moment is `Σ debt − Σ debtPaid`, each decayed from its line's `at`. The
  membership line never pays debt.
- **D20 — one line per match; the week is a view.** `--ledger` and `receipt` group a holder's `trope` lines and
  moderation-pay awards by (`rule`, `week`), named by the group's first line. A reversal cites the one line it
  reverses.
- **D21 — the fold.** Per `<stock>|<holder>`: a fading sum kept as `Σ units × 2^((at − T0)/H)`, a non-fading sum, the
  debt sum, the `paid` set; per body, the pledge book. `H` is `standing.halfLifeSeconds`; capital never fades.
  `standingOf` stays synchronous.
- **D22 — bands and ids.** `standing.bands.play|make|fund` (S.3); `StandingLogic.bandFor(stock, scalar)` is the one
  reader; `BandName` gains `emerging regular prominent luminary`. A line is still its ledger-wide `n`; `refOf` adds
  the chamber's letter and `lineNumberOf` accepts `#m-0007`, `#0007` and `7`.
- **D23 — a missed deadline lapses.** `expireStale` calls a new `lapseClaim`: revert the escrow, append `lapsed`
  (no beat) and `released-back`, reopen. The claimant is told the requirements' line if their body is in the world
  when the lapse is found; the record carries it either way. No term makes a deadline bind in this build — the
  agreements build adds one, and `lapseClaim` is where it will be read.

**The probe**

- **D24 — the binding.** `@law(LawClause.X, {coverage?, credits?})` calls `SecurityApi._markLawMethod` — a write-once
  metadata map — and returns the descriptor unchanged. `SecurityApi.#proceed` and `#wrapStaticDescriptor` check the
  precomputed flag on the method record already in hand; a flagged call does one `notePresence('clause', id)`.
  `lint:laws` asserts `LawBinding.ts` imports nothing but `SecurityApi` and that nothing on the simulation path reads
  the map.
- **D25 — the ids.** `LawClause` is a hand-written `as const` object beside the decorator for the probe's citations;
  `lint:laws` fails an id that resolves to no provision.
- **D26 — a clause test names its clause.** `*.law.test.ts` with `lawTest(LawClause.X, name, body)`: the helper runs
  `body` in a root, reads the root's clause set, and on a pass appends `{clause, test, bindings}` to `.law/run.json`.
  `pnpm gen:laws` runs those tests and writes the committed `packages/server/src/schema/law-verification.json` — per
  binding `{clause, module, member, test, bindingDigest, testDigest}`. `lint:laws` recomputes the digests, so a
  binding or its test cannot change without the test re-running. The receipt's wording is the requirements': *"its
  clause test passed in the suite at <commit>"* — the commit is the last to touch the binding or its test.
- **D27 — the candidates.** `money-act/2.1` on `BankingLogic.postTransaction`; `newton-cooling/<id>` on
  `ThermalMixin`'s cooling step; `votes-act/4.1` on `VoteLogic.houseCount` (`HouseCount` itself is not proxied); a
  `moderation/<id>` provision on the `ModerationLogic` read that finds a hold ended. The build tests each and may swap
  any that does not run inside a player's root, recording the swap in § Drive record.

**Authorship and account links**

- **D28 — the git pass.** `pnpm gen:authorship` writes the uncommitted `packages/server/.generated/authorship.json`:
  `{commit, rows: {templatePath: [{id, lines}]}, bindings: {citation: [{module, member, coverage, credits, verified,
  verifiedAt, test, shares}]}}`. Rows: `git blame -M -C -w --line-porcelain --ignore-revs-file` per pack row file.
  Bindings: found with the TypeScript compiler API, blamed over the member's span. A blob-hash cache re-blames only
  changed files. Shares are surviving lines, **unweighted** (recency and the creator's floor are off at alpha).
- **D29 — three corrections.** A commit carrying the trailer `Mechanical: <what>` is ignored, with a committed
  `.git-blame-ignore-revs` for history (a light census, reviewed in the MR). The credited identity is the commit
  **author**; an author on `tools/authorship/agents.txt` hands the commit to its human `Co-Authored-By` trailers
  equally. In-game commits (`<playerId>@saxonberg.local`) map to that player. Deletion earns nothing.
- **D30 — the running game reads the file, once.** `AuthorshipProjection` loads it through
  `SourceTreeApi.readJsonResource`; absent → no shares and one boot diagnostic. `ProvenanceApi.sharesOf(path)`: the
  projection's row, else `authorOf(path)` at weight 1, else `[]`; `/home/…` stays unreleased. An email resolves to
  an account by an active `AccountLink` with purpose `contribution` holding it as a verified email, then to the
  account's Compact identity.
- **D31 — one record per link.** `AccountLink` (`userId provider externalId handle displayName profileUrl avatarUrl
  proof purposes grants status`), unique on `(provider, externalId)`, indexed on `userId` and on
  `grants.contribution.emails`. Token fields keep `EncryptedStringMarshaller`, and **every write goes through the
  Document** (the raw-save path for Google is removed). **YouTube becomes its own link** (`provider: youtube`,
  `externalId` the channel id, purpose `broadcast`), so `youtube:<channel>` holders resolve like every other. Login
  resolves `(provider, externalId)` → link → `User.findById(userId)`. A re-login **merges** scopes into the link's
  grant, never replaces them. `proof: claim`, per-character `display` and the presence and support purposes are not
  built (not in the requirements' surface).
- **D32 — providers are rows; code only where a site differs.** `ProviderCatalogue` reads the `provider` documents.
  `PassportConfig` registers a generic `OAuth2Strategy` (login and link) for any row with an `oauth` block and
  credentials in `<PROVIDER>_CLIENT_ID` / `_SECRET` / `_CALLBACK_URL`; Google, Twitch and Kick keep their bespoke
  strategies and are named by their rows. GitLab is a row: `read_user`, userinfo `/api/v4/user`, verified emails from
  `/api/v4/user/emails` (`confirmed_at`), purposes `contribution` (link only at alpha — no GitLab sign-in button is on
  the surface). ⚠ The catalogue must be readable when the strategies are registered — W6 verifies boot order and, if
  the packs install later, registers generic strategies after `AppBootstrap` (R6).
- **D33 — every reader moves in one wave.** The ≈33 files read `AccountLink` statics (`of(provider, externalId)`,
  `forUser(userId, provider?)`, `byHandle(provider, handle)`, `byEmail(email)`) — Document statics, as
  `TwitchProfile.findByTwitchUserId` is today; no Api is added. `/auth/status` gains the signed-in account's own
  links (`provider`, `handle`) so the account page can show one list.
- **D34 — the one-time move.** `packages/server/scripts/move-account-links.ts`: reads the three old collections and
  the `users` foreign keys by their literal names through the driver, writes `account_links` (re-sealing tokens),
  unsets the keys; idempotent; run once at deploy. ⚠ This contradicts `docs/deployment.md` — see R-D1.

**The floor**

- **D35 — a house cites its method.** `counts: votes-act/4.1` on the Labor House, `votes-act/4.4` on the Capital and
  Consumer Houses, `votes-act/4.5` on the guild's. `CountingMethod` is `{kind: 'standing' | 'double-majority' |
  'heads', headFloor?: <key>, delegationCap?: <key>}`; the kinds are a closed list in code (what `HouseCount` can
  compute). `BodyCatalogue.parse` requires `counts`, checks it resolves, and checks the method fits the roll (only a
  stock roll weighs by standing). `FloorLogic.ruleOf` resolves the method and its parameters.
- **D36 — the double majority.** With `double-majority`, `carries()` also requires `headsFor > headsAgainst`, a head
  being a counted position whose `scalar ≥ headFloor` (no ramp). `failedBy()` answers `'standing' | 'head' |
  'quorum' | null` for the count line. The head test does not move with time, so `nextCrossingS` is null when it
  fails.
- **D37 — a bill keeps the method it opened under.** At second, the `seconded` event stamps `methods: {<houseKey>:
  {citation, version, kind, headFloor, delegationCap}}`; `countOf` reads the stamp. A bill seconded before this build
  has none and counts by standing alone, with no delegation.
- **D38 — recusal is the bill's.** `FloorApi.recuse` appends a `recused {by, houses}` event to the bill's ledger (all
  the body's houses when none is named); `hold` in a recused house and `drop` both clear it. `countOf` excludes a
  recused account from that house's positions, quorum and both tests, and lists it. No ballot is written, so
  `everCast` is false and the veto survives. The 20 % threshold is not enforced (it binds from ratification).
- **D39 — the stake.** For a bill whose target diff changes a provision carrying `award`, `trope`, `weight` or a
  `standing.make.*` parameter, each listed account's `stake` is its share of the units paid under that provision's
  citation in the last closed week (a ledger sum by `rule`). Shown on every such bill, recused or not.
- **D40 — delegation.** One `delegations` document per body, written inside that body's floor turn: rows `{from:
  account, to: account, house, sinceS}`. `Delegations.resolve` runs in `countOf`, per house: a roll member with no
  own position and no recusal follows the chain to the first account with a position; a cycle, a dead end or a
  recused delegate gives no position. The followed ballot weighs the **delegator's** scalar, and each delegator at or
  over the head floor is a head. A delegate's carried standing past `delegationCap × total` counts for no position,
  and the count line says how much. `veto` also refuses when the Prime Minister's delegation yields a position on
  the bill. Elections never call the resolver. ⚠ Two readings the slate does not state, flagged R-E2: a followed
  position ramps from the later of the delegate's `sinceS` and the delegation's; past the cap, the **earliest**
  delegations count.

**The roles, money, names**

- **D41 — the Post reaches its channels.** `reachOf` gains one leg: an organization also reaches `channel:` nodes
  whose subject path lies under an extent it holds. Help ships from the saxonberg pack at
  `/world/saxonberg/post/channels/help`; the pack claims `/world/saxonberg/post/channels` for the Post. The Post's
  `moderator` position gains `moderates: {acts: [delete, mute, eject], levels: [character]}`. The platform's
  `help.yaml` is deleted and the 41 literals move. (*"The public channels"* beyond Help: none exists to move.)
- **D42 — the studio and the Sergeant.** The `show-moderator` position and its citations are deleted; the wire steps
  that prove a waged, members-only seat (`hiring` step 15, `alpha-places` step 10, `hiring-walk`) move to a
  test-fixtures business with the same shape. The office row `sergeant-at-arms` (`branch: legislative`, `createdBy:
  offices-act/S.10`) and an organization row `C/platform/content/compact/legislature/organization/sergeant-at-arms.yaml`
  with a `floor-deputy` position (`requires: {member: /guild/moderators}`, `wageRate: 0`) are added, vacant; the
  guild's `hiredBy` gains it; B.1 names the organization. ⚠ Four values on those rows are not in the requirements —
  R-G1.
- **D43 — the rebalance is values.** The requirements' table, plus the code defaults scaled by the bartender's ratio
  (¼): `restocks.ts` 24 → 3, `cellars.ts` 10 → 2.5, `farms.ts` 5 → 1.25, `delves.ts` 8 → 2, `consigns.ts` 10 → 2.5.
  `positiveInt(…)` readers must accept hundredths (`BankingApi.money` does).
- **D44 — the rename has no shim.** `C/saxonberg-lounge` → `C/panterasbox-lounge` (`git mv`), the pack id, the
  workspace package name, the lockfile; `/world/lounge` stays.

**Build decisions (W0)**

- **Build decision W0-1 — the `law` kind stays uncatalogued.** A catalogued kind is served whatever its branch's
  readers (`DocumentLogic.readsRegardless`), and a member's private floor draft is a `law` document — declaring
  `catalogued.by` would have opened every draft by exact path. `LawCatalogue` is stood up by `AppLogic`; its index is
  forgotten by `AppApi.projectLaw`, which every writer of `/compact/law` calls (the installer's `install` and `sync`,
  `FloorLogic`'s enactment). The index reads `/compact/law` by path range (`DocumentApi.list`), never a `{kind}`
  scan — the install read window allows one read per kind. A malformed law is skipped with a `DiagnosticApi` row
  naming its citation (D1). A projection with no law (a platform-only install) writes and warms nothing.
- **Build decision W0-2 — what SETS a key.** A parameter sets its key when its instrument is in force (not `model`,
  `repealed`, `superseded`, `suspended`), the provision carries no `repealed:` and no `state` beginning `uncodified`,
  and its value is not `null`. That keeps the Court Act's `unset` jury tenure, Moderation S.11's `TBD` and the Model
  Guild Charter out — `config court.juryTenure` still works.
- **Build decision W0-3 — a value written with its unit projects its magnitude** (`247 K` → `247`, `55°` → `55`,
  `0.5 m/s` → `0.5`); a word glued to a number (`1d`) is a value of its own; lists and maps project as JSON. Measured:
  with this rule every one of the ~330 shipped parameters already equals its seeded setting, except Moderation S.10.
- **Build decision W0-4 — Moderation S.10 rewritten with full keys** (v1): the law's bounds map used short keys
  (`flood.burst`) where the setting and `tune` read `moderation.automod.flood.burst`; projecting the law would have
  broken `tune`.
- **Build decision W0-5 — a delegated dial (`setBy`, with or without `range`) is not refused by `set-by-law`.** The
  seat's own tier rule decides, so `treasury set`/`reserve set` keep their shipped dials; the projection writes a
  delegated key only where the row lacks it (the seat's order stands). `setBy` is not resolved to an office — the
  tier table already names the seat.
- **Build decision W0-6 — ranges parse, the range CHECK is not built** (per-key ranges, `null` = none, word ends
  `[close, far]` all parse). Its refusal line is not on the surface — **product gap, returned** (see the W0 note).
- **Build decision W0-7 — the Compact's root is the constant `/compact/law`**, held equal to `legislature.yaml`'s
  `laws:` by a test; a body's own laws (`/guild/moderators/rules`) are never read for parameters, awards or the
  schedule (P29).
- **Build decision W0-8 — the Standing Act's ids** (v1): 0.1, 1.1–1.4, 4.1, S.5 repealed (text kept); new 0.3,
  1.6–1.10, 2.3, 4.2; **A.1–A.4** (`standing.week.opens`, `standing.make.contentRate` 10, `standing.make.codeRate` 3,
  `standing.make.meter` provisional); **B.1** moderation pay (`bodies`: the Constabulary and the Sergeant at Arms'
  organization), **B.2** the three milestones (`at`: `/world/lounge/place/bar`, `/world/eternal-city`,
  `/world/saxonberg` — W2 may refine the match), **B.3** the merit award (`pledgedBy /compact/executive`, ceiling
  2,000), **B.4** membership (10, once, `fades: false`); **C.1** `standing.play.weeklyCap` 35, **C.2**
  `standing.play.debtCeiling` 35, **C.3–C.9** the entries (C.3 the Word Kept, C.7 Keeping the Peace — the transcript's
  numbers); **S.1** `labor.bucketSeconds` only, **S.2** `standing.halfLifeSeconds`, **S.3** the three ladders in the
  settings' `[{name,min}]` shape. Every Schedule C entry `pays: every` (the requirements give amount and cap only);
  no `version` pin yet — W2 pins.
- **Build decision W0-9 — the Votes Act** (v1): 4.1 (double majority, `counting`), 4.2, 4.3 (recusal; the 20 %
  threshold a parameter `votes.recusal.threshold`, marked uncodified in part — it binds from ratification, so it
  projects nothing), 4.4 (by standing), 4.5 (by head), article 5 (delegation, scaled evenly — R-E2), S.1
  `votes.delegation.cap` 0.1. Offices Act S.10 (v1) with `legislature.floorDeputySeats` 3 (R-G1).
- **Build decision W0-10 — `AppApi.lawFor` is async** (`Promise<string | null>`): the index loads on use (P7).
- **Build decision W0-11 — `LawCatalogue` declares no `boundaryRole`**: nothing sandboxed reads it in W0, and the
  commons ceiling stays 46.

**Build decisions (W1)**

- **Build decision W1-1 — the dispatch lock stays on a boot-list singleton.** `ConsumerStandings` is deleted, but
  `LaborStandings` is kept (stripped to `LaborLogic.lockDispatchEvent`): the lock needs the event registry, which
  stands in the manifest AFTER the Apis' declared needs, so `StandingApi`'s need cannot claim it.
- **Build decision W1-2 — `once` is keyed by the fact's act, `<kind>:<account>`** (`first-arrival:account:<id>`), held
  in the fold's paid set `<rule>|<act>` and rebuilt by a refold. Keying on the holder would pay a re-designated Compact
  character a second membership. The line's holder is the account's Compact character at the time; every chamber's
  account figure sums ALL the account's characters' lines, so nothing moves on a re-designation (`regrant` retired).
- **Build decision W1-3 — the fading sum** keeps `Σ centi × 2^((at − T0)/H)` per `<stock>|<holder>` with each line's
  `[at, centi]` beside it, re-summed if the law changes `H`. A reversal fades from the line it reverses (they cancel
  exactly). Absent `standing.halfLifeSeconds`, nothing fades; absent a chamber's `standing.bands.*`, every figure
  reads `dormant` (D4: no code default).
- **Build decision W1-4 — `standing` reads through one Api read, `StandingApi.readout()`** (self-only, built on
  `standingForHost` ×3, so `standing`, `score` and the shelf cannot disagree), replacing `fundLine` — the logic lays the
  columns out and splits Play into membership and places; the controller only words rows (`standing-play`,
  `standing-chamber`, `standing-shown-on`, `standing-unresolved`). Make/Play print whole units, Fund to the cent.
- **Build decision W1-5 — `standing --ledger`** lists every chamber newest first: Make and Play in the transcript's
  columns (`#p-1101  12-21  membership  +10  Standing Act — first arrival · never fades`), Fund in its shipped words
  with the new `#f-` reference; the capital heading prints only for `--chamber fund`. Refs carry the chamber letter
  everywhere (`#f-0002`, `#m-0002`); `lineNumberOf` takes `#m-0007`, `#0007`, `7`.
- **Build decision W1-6 — `standing terms make|play`** prints the Compact law's own provisions for that chamber
  (parameters keyed `standing.<chamber>.*`, its band ladder, the half-life, Make's week; awards in that chamber; Play's
  Schedule C), placeholders filled from the law, each as `<text> (Standing Act <id>)`; `TermsPage.state` gains `law`.
  `ProvisionRef` carries the provision's `text`; `LawParameter.getRef()`.
- **Build decision W1-7 — the subcommands' chamber argument is named `which`** (`terms`, `post`, `withdraw`, `award`):
  a verb option `--chamber` and a subcommand arg `chamber` collide in the view loader. The typed words are unchanged.
- **Build decision W1-8 — Play on the shelf and the roster follows Make**: `playStanding` is `{elsewhere: true}` on a
  non-Compact body; the roster carries `playStanding` on the Compact character's entry only (the client says where it
  is shown on the others). `score` omits Play there and says *"Play, Make and Fund are your account's — …"*.
- **Build decision W1-9 — `labor.decayHalfLife` retired** with `participation.*` (the half-life is the law's
  `standing.halfLifeSeconds`); `labor.bucketSeconds` stays (S.1). `StandingApi.rollOf` reads each account's roll-up
  (a staged figure first).

**Build decisions (W2)**

- **Build decision W2-1 — a milestone's `act` names its place** (`first-walk:account:<id>@/world/lounge/place/bar`):
  B.2's three clauses share one citation, so the W1-2 key alone would have paid only the first place. A milestone
  line carries the place's name in `label`; the ledger reads it (`Dave's Bar found · Standing Act — first walked into
  Dave's Bar`). The prefix matches whole segments (`/world/lounge/place/barn` is not the bar).
- **Build decision W2-2 — `CompactApi.sameAccount` is not built** (P12/B1): every party to a match is resolved to its
  account by `StandingLogic` anyway (to key the caps and find the Compact character), so "same account" is a compare
  of two keys it already holds. An institution resolves through `Organization.getProprietor()` on the live body; an
  unloaded or unowned one is nobody (pays nothing).
- **Build decision W2-3 — `StandingWeek` lands in W2, not W5**: Schedule C's weekly caps need the week. A value class
  over `WallTime` built from the projected `standing.week.opens`; absent law → no week → the schedule pays nothing
  (D4). A trope line carries `week`.
- **Build decision W2-4 — a trope line's `units` is the gross pay; `debtPaid` is the part that paid debt** and the
  fold credits `units − debtPaid`. Debt is its own fading sum per holder (`LedgerFold.debts`), `+debt − debtPaid`, each
  from its own line's instant. Any fading Play line pays debt first — a milestone too; membership never (`fades:
  false`). Debt does not reduce the Play figure (*"never shrinks your voice"*); `standing` shows it beside Play
  (`PlayParts.debt` — read through `readout`, not a separate `debtOf` static).
- **Build decision W2-5 — "caps cut and say so" = the line says so**: a match cut by a weekly cap (the entry's or
  C.1's) writes its line with the cut units — zero past the cap — and `outcome: 'capped'` (`LineOutcome`, also on a
  debt cut by the ceiling). Wording a capped line is the receipt's (W9); the ledger row sums and counts matches.
- **Build decision W2-6 — a trope's pays-once keys**: `every` → the beat's act (one act pays one match once);
  `once` → `once:<account>`; `once-per-other` → `once:<account>|<other accounts>`. All shipped entries are `every`.
- **Build decision W2-7 — the digest** is FNV-1a + a murmur mix (`Seeded`) over canonical (key-sorted) JSON of cast,
  plot and repeat — 16 hex digits; writes and telling do not move it. Schedule C's seven entries pin it;
  `lint:tropes` rule 4 fails a pin that is not its trope's current digest (or a trope no roster ships).
- **Build decision W2-8 — the debt is told by a row named for the closing BEAT** (`standing-debt-<beat>`): the
  surface gives only the broken word's line, so `standing-debt-break` ships and a debt on any other beat (the
  Slight) is recorded and told nothing — the kernel names no trope. `debt` in the line is what the account owes after
  it.
- **Build decision W2-9 — D17's two checks are generic over the match's params**: a `seat` an award clause with
  trigger `report-resolved` names pays no Play; a `node` (`place:` or a path `channel:`) whose title the resolver's
  account holds (`ParcelApi.ownerOf`, a player owner among its characters) pays no Play. The `resolve` beat carries
  `node` beside `entry` and `seat` for the second check (no reporter, no subject).
- **Build decision W2-10 — the lapse notice is always owed, never said on the spot**: `ContractRecord.lapsesOwed`
  holds one claimant key per lapse; `Avatar.enter` reads `ContractApi.owedNotices(identity)` (gated as the floor's —
  the citizen asking for itself), words `contract-lapsed-notice` and removes the mark. A lapse found while the claimant
  is in the world is told at their next sign-in too (the surface gives no present-tense line — product gap, below).
  "The run for <issuer>" is the surface's word for every gig.
- **Build decision W2-11 — ModerationEvent's beat is read on save only** (`afterSave` when `occurrences()` is
  non-empty); `append` stamps `actId`, `causeId` and `gameAt`. An `act` row answers a report iff `refers` is set (the
  `--report` way in is its only writer). An automod or court seat is no beat.

**Build decisions (W3)**

- **Build decision W3-1 — the pledge book's rows.** B.1's bodies read as one row, `moderation` (the transcript's word;
  B.1 has no body ceiling); a pledging body (`pledgedBy`) reads by its path's last segment (`executive`). Every
  pledging clause in law has a row, at zero when nothing is outstanding. `standing pledges <body>` names a row by the
  one naming rule (`GrammarApi.nameAmong` over the row's word and its bodies' last segments — `constabulary` finds
  `moderation`); a name that finds none prints the heading and the week's mint with no rows (product gap, below).
- **Build decision W3-2 — a seat's own `--lift` of a hold is `lifted`**, not only the court's: the requirements say *"a
  lifted act releases its pledge"*, and otherwise a seat could hold and lift for pay. D14 named only the court.
- **Build decision W3-3 — `finalityOf` reads the record alone, no docket.** An ended hold stands whether or not a case
  is still open: no court decides after its hold ends (the clerk lapses it), so the answer is the same. A `lapsed`
  court row settles `stands` too. A row the record does not hold is `pending`.
- **Build decision W3-4 — `settled(act, outcome, beatAct?)`**: the moderation row's `actId` is the `resolve` beat's act
  and so an `every` trope line's `act`; a lift reverses each such Play line by its credited part (`units − debtPaid`) —
  what paid debt stays paid.
- **Build decision W3-5 — what resolves a report**: an act taken `--report` (any act — a hold is pledged, a delete, an
  eject or a sentence stands at once), a mode answering a report (stands — no court hears a mode), and `mod dismiss` /
  `--false-positive` / `--release` (stand). Flags count with reports (both are queue rows). One resolution pays once —
  a pledge or a paid line on (rule, act) blocks a second.
- **Build decision W3-6 — absent B.3, `standing award make` is refused** `standing-award-not-seat` (D4: no code
  ceiling). The success line is the shipped *"Awarded: …"*, unchanged (its ref is the pledge's line).
- **Build decision W3-7 — `StandingApi.closeWeek()` lands now as the pledge half** (reconcile, then mint every merit
  pledge made before now), gated to `TestHarnessLogic`; `testharness close-week` calls it. W5 adds the draw, the
  `close` line, its idempotence and the schedule.
- **Build decision W3-8 — the ledger**: `pledge` and `release` lines are the pledge book's, not `--ledger`'s; moderation
  pay's award lines group by (provision, week) as D20 (`… moderation pay  +60  Standing Act Sched. B.1 · 3 reports
  resolved and standing`). *"Minted this week"* is every Make `award` and `draw` line written in the standing week's
  span, a capped line at its cut units.
- **Build decision W3-9 — the weekly cap is the mint week's**, summed over the account's lines under the clause with
  that `week`; absent the law's week a capped clause mints nothing (D4), and its pledge waits.
- **Build decision W3-10 — `reverse` on an unminted pledge** writes a `release` citing it and answers in the shipped
  reversal line (*"Reversed: −50.00 units from Wren's line #m-0012 of … (the platform reference …)."*); a minted
  award reverses as any award.

**Build decisions (W4)**

- **Build decision W4-1 — the channels leg is a REACH node, `channels:<path>`** (a fifth `ModerationNode` kind,
  covering every `channel:` whose subject path is at or beneath it), returned by `reachOf` beside each held extent's
  `place:` node. Not an enumeration of the subjects under an extent (a document read per reach) and not a widening of
  `place:` coverage (a place sanction would have started covering the party chats under `/home/<leader>`). A line
  never lands on one; nothing writes it to a row.
- **Build decision W4-2 — the place leg stays**: Moderation Act 1.1 gives a private holder's moderators the places of
  its extent (the House Rules Act's latitude), so a Post moderator also reaches the Post's two rooms. "Help and
  nowhere else" is read as *nowhere the Post does not hold*: not the realm, not another holder's channel, not a
  relay. 1.1's text gains *"and the channels"*.
- **Build decision W4-3 — "seated by the Speakers" = `appointedBy` may be a list** (any one of them may seat), and
  the vacant-office rule's residual: when none of an office's appointers can carry its duties (every one an elected
  seat standing vacant), they rest with the Prime Minister. `OfficeRegistry.appointersNow` is the one read
  (`dutiesWith` is its first; `office assign` asks it; `office vacate` reports it). Behavior-preserving for every
  shipped single-appointer office (all the Prime Minister's). The `office` kind's field is `type: any`; the
  catalogue checks the shape.
- **Build decision W4-4 — the floor's title is held through the Sergeant at Arms' organization**
  (`/compact/legislature/organization/sergeant-at-arms`, the Capital House's precedent) — the one row that can make
  the deputies' reach the floor's channels. A legislative seat's organization is out of the executive's proprietor
  override (`EmploymentLogic.isProprietorOf`), so the pen is the Sergeant's — the Speakers' while vacant, the Prime
  Minister's only while there are none. ⚠ Floor deputies are staff of the title holder, so they hold the pen at
  `/compact/legislature/floor` (lighting, closing, making subjects) as the Post's moderators do at the Post's.
- **Build decision W4-5 — the floor-deputy headcount is the row's `3`, held equal to Offices Act S.10's
  `legislature.floorDeputySeats` by a test** (`LawCatalogue.test`) — a `Position.headcount` read from a setting is a
  kernel seam this wave does not need. The noun is `floor-deputy` (`lint:presentation`: one word).
- **Build decision W4-6 — the waged, members-only seat moves to a staged PAIR in test-fixtures**: the Criers' Guild
  (`/world/testbed/idea/criers-guild`, no ad) and the testbed newsroom (`crier`, 1z a game-hour, three seats,
  office-appointed, no premises). A test business alone could not require the Moderators' Guild: `lint:openings`
  needs the guild row (the saxonberg pack's) to name it back, and a shipped row may not cite test content.
  `hiring` steps 14–15 run on it (Iffy admitted to the Criers' Guild, then appointed); `hiring-walk` and `hiring`
  step 18 assert the Post's and the Sergeant's unpaid seats instead (a paid employer's line stays the client's
  `FrontBlocks` test). `alpha-places` step 10 keeps the studio's door and its ON AIR sign and drops the payroll —
  that drive does not install test-fixtures, and the pay is `hiring`'s proof.
- **Build decision W4-7 — kernel and client unit tests take `/test/help`**, not the new path: they used Help's path
  as a sample subject, and naming `/world/saxonberg/…` would add `lint:test-content` offenders. Wire and e2e (the
  real world) take the Post's path; the two wire drives assert it by its tail (`…/post/channels/help`) so
  `lint:wire-content` does not rise.
- **Build decision W4-8 — the guild's ad drops *show moderator*** from *What would you like to do?* (now
  *constable, the Post, the floor*); the studio's wiki page loses *Who works here*; the guild's page names the
  Sergeant at Arms among its employers.

**Build decisions (W5)**

- **Build decision W5-1 — no root-exit hook; the record is handed out on the act's FIRST note.** Roots share no exit
  seam (`runRoot` is a hot no-catch primitive; a detached body and every continuation plant their own root), so the
  sink is asked once per marked frame for the act's note (cached in a module-private `WeakMap` — the record is a
  capability, never frame metadata) and each note goes straight into the account's open bucket. A continuation is
  the same act: its notes merge into the act by its id while the bucket is open.
- **Build decision W5-2 — `StandingApi`'s declared need installs the sink**, not `BootstrapManager` (a backend class
  is no recognized caller of a gated static). `installRootSink(owner, sink)` is file-gated to `api/standing.ts`; the
  sink runs in a frame whose target is its owner, so `LaborLogic.played`'s `FromModule StandingApi` gate admits it.
- **Build decision W5-3 — play is the giver's only while they are the one acting.** The walk from the top finds the
  mark; a frame naming somebody else acting first (an NPC's `runAsSelf` turn, an NPC's forced Command frame, a system)
  means nothing is noted. `markRootPlayed()` is the D6 marking site's static (a frame mutator; not in the surface
  table), called where `CommandDispatchedEvent` fires and re-planted on a detached body's root.
  `ContinuationClaim.played` carries it; `ScheduleApi` drops it when the act is severed or a system is named.
- **Build decision W5-4 — the bucket is on the grid, keyed by its opening instant (ms), its length stored per row
  (`seconds`).** A sign-out or a restart does not make a second bucket in the same slot — the next flush finds the kept
  row and merges (`{account, bucket}` unique) — so signing out and in cannot multiply buckets. Only a test-world roll
  or the week's close ENDS a bucket early; the next then opens where it ended.
- **Build decision W5-5 — the row:** `account, bucket, seconds, actors, paths, clauses, acts[{place?, things, texts,
  clauses}]` (indexes). The plan's `actor` is `actors` (two characters, one row); no act id, no instant, no text.
- **Build decision W5-6 — what a read notes:** `ReadController` notes the read thing's template path as a `text` (a
  read has no document path; the authored text is the row's); `WikiReadController` notes `/wiki/<namespace>/<slug>`.
  Within one act a path counts once, whatever kinds noted it.
- **Build decision W5-7 — `closeWeek(week?)` answers `WeekClose {closed, minted, drawn}`.** A named week (the harness:
  the current one) closes now, ended or not; none → every ended week owed since the newest `close` line (or since the
  oldest bucket, or the last ended week alone), oldest first, at most 520. Merit pledges mint when made before
  `min(now, the week's end)`. A week with a `close` line is never closed again (checked before and inside the writer).
- **Build decision W5-8 — a draw line:** holder the account's Compact character; `rule` A.2's citation; `act`
  `draw:content:<week>:<account>` (the paid-once key); `week`; `parts` `{key, units, count (buckets), players}` largest
  first; `meter` — a new `StandingLine` field, the A.4 stamp. `StandingLinePart` gains `players`. Parts are rounded to
  centi-units and the line is their sum. `StandingLogic.weekDraw(week)` recomputes it from the rows alone.
- **Build decision W5-9 — `sharesOf(path)`:** staged → `authorOf` at weight 1 → `[]`; `/home/…` credits nobody; the
  exact path an act touched, no zone walk. A share's holder resolves to its account; a share on the bucket's own
  account is dropped, never redistributed; a share nobody's account answers for credits nobody (W7 adds `git:<email>`).
- **Build decision W5-10 — the schedule:** `StandingApi.armWeekly()` (gated `WorldClockRegistry`), 60 game-seconds after
  `registerSystemSchedules` (the week is law, read after the packs install): close every owed week, then arm the next
  close a second past the week's end on the wall clock; each close re-arms; absent law, look again in an hour.
- **Build decision W5-11 — the flushes' doors:** `StandingApi.flushPlay()` (ungated — keeping a bucket changes no
  span; `AppBootstrap.shutdown` calls it); `rollPlay()` gated to `TestHarnessLogic` (an early roll multiplies
  buckets, so no author may call it); the sign-out flush rides `PlayerLoggedOut`, armed beside the login listener.
- **Build decision W5-12 — `testharness setting <key> <value>`** over `AppApi.stageSetting` (gated `TestHarnessLogic`;
  no law check, no seat). Six wire files switched — `agent-rows` too, which the W0 note missed. ⚠ A projection (an
  install, an enactment) writes the law's value back.
- **Build decision W5-13 — the dispatch lock** already moved to `LaborLogic` in W1 (W1-1); nothing more to move.
- **Build decision W5-14 — `db-performance.wire` reworked onto the raw facts (written, not run):** the scoring set is
  renown + `labor_events` + `standing_ledger`; H1 is the bucket's `find|save labor_events`; 2b claims no bucket op
  while acting, one row on `testharness bucket-roll`, no Make from acting; step 4 stages `labor.bucketSeconds` and
  reads Make. ⚠ Its login-screen claim reads the database side only; that a roster giver opens no bucket is the unit
  test's.

**Build decisions (W6)**

- **Build decision W6-1 — one grant per link, flat on the row** (`accessToken` · `refreshToken` · `expiresAt` ·
  `scopes`), not D31's `grants` map per purpose: the field marshaller seals a string field, a provider issues one
  token per OAuth grant (Twitch's login and broadcast share it), and a sealed map would want a new marshaller.
  Verified emails are a top-level `emails` (indexed), not `grants.contribution.emails`.
- **Build decision W6-2 — `proof` and `status` are not fields yet.** Only OAuth proof is built and nothing writes
  `needs-reauth` or `revoked` (R-D5); each arrives with the feature that writes it. Unlink deletes the row.
- **Build decision W6-3 — a link also carries `givenName` and `channelId`** beyond D31's list: `Login`'s name
  suggester reads Google's given name, and Kick's broadcaster id is not its user id.
- **Build decision W6-4 — a re-sign-in never narrows a grant** (`AccountLink.takeGrant`): a new token replaces the
  stored one only when it carries every stored scope; otherwise the stored tokens stay. Merging scope lists onto a
  narrower token (D31's words) would have lied about what the token can do.
- **Build decision W6-5 — the provider rows live at `/platform/providers/<key>`** (`content/platform/providers/`,
  `shipped: { in-tree: providers }`), under the platform pack's `/platform` claim — not a new `/providers` root.
  No `oauth` block on Google, Twitch, Kick or YouTube (their code is bespoke or a step-up); GitLab's is the generic
  strategy's whole configuration, including the verified-emails endpoint (`confirmed_at`).
- **Build decision W6-6 — `purposes` are open words** (`ProviderCatalogue.parse` takes any slug list): a closed
  `LINK_PURPOSES` list was a new content-facing kernel vocabulary (`lint:closed-vocabularies`); the code reads
  `login`, `broadcast`, `contribution` through the `LinkPurpose` type, and a word nothing reads is carried.
- **Build decision W6-7 — the catalogue is read through `ConnectionApi.provider(key)` / `providers()`** (connection.md
  owns the auth spine) forwarding to `ConnectionLogic`; `services/` reads it through `Backend.linkProviders()` under a
  root of its own. `ProviderCatalogue` declares no `boundaryRole` (nothing sandboxed reads it; `lint:boundary-roles`).
- **Build decision W6-8 — the generic strategies register after the bespoke ones, asynchronously** (R6): the server
  is built after `AppBootstrap`, so the rows are readable; `PassportConfig.configureGeneric` reads them and registers
  `<key>-link` for each row with an `oauth` block and `<KEY>_CLIENT_ID` / `_SECRET` / `_CALLBACK_URL`. A request
  before that, or for a site with no strategy, redirects `?link=unavailable` (`PassportConfig.isLinkable`). Generic
  routes are `/auth/:provider/link[/callback]`, registered after the three bespoke sites' own.
- **Build decision W6-9 — what reads which purpose:** sign-in resolves any link; arrival keys hash the `login` links;
  standing's held identities (`accountOfIdentity`, `identitiesOf`) are the `broadcast` links; the at-least-one rule
  refuses unlinking the last `login` link. A provider no document names refuses the sign-in (no fallback purposes).
- **Build decision W6-10 — the YouTube step-up with no channel stores nothing** (`?youtube=no-channel`): a YouTube
  link is keyed by its channel, and with none there is nothing to broadcast from. A channel another account holds is
  refused `not-linked`. The client renders none of these codes (unchanged).
- **Build decision W6-11 — the account page** (`SettingsPanel`, section **Account links**): the four *Link* actions
  (YouTube, Twitch, Kick, GitLab) in that order, each followed by the handle the account is linked as; a linked
  sign-in site with no *Link* action here (Google) shows as its name and handle. The client keeps the four labels and
  routes; `/auth/status`'s `links` (`provider`, `handle` — the asker's own only) fills the handles at boot.
- **Build decision W6-12 — the staged GitLab link is `test-login linked: { gitlab: <verified email> }`**: a
  contribution link holding that email (handle = its local part), as GitLab's own would — drive step 14's "OAuth
  staged". No test route fakes the OAuth round trip.
- **Build decision W6-13 — the field-meta golden is hand-edited, not regenerated**: `check-field-meta --snapshot` /
  `--verify` refuse on 14 extractor gaps already in the tree; the three profile entries became `AccountLink`'s and
  `User` lost its three keys. ⚠ The two wire baselines (`db-performance`, `audience-writes`) are RECORDED
  measurements of W0's code — they cannot be regenerated without a world run, and naming collections that no longer
  exist is what they already do for `consumer`/`producer`. Owed to W13's run.

**Build decisions (W7)**

- **Build decision W7-1 — a row file is keyed `/<content-relative path>`**, the installer's template-path rule
  (`fileToTemplatePath`), for every tracked `packages/content/<pack>/content/**.yaml` at HEAD. A document shipped by
  dir gets the same key, which no act ever notes — inert. ⚠ A wiki text (`/wiki/<ns>/<slug>`, W5-6) is not a
  `/<rel>` key, so it falls back to `authorOf`; owed to whichever build pays wiki authorship.
- **Build decision W7-2 — `--porcelain`, not `--line-porcelain`**: the same per-line commit header, a fraction of the
  output. Authors and trailers come from one batched `git show -s` per 200 commits, cached (a commit never changes).
- **Build decision W7-3 — the cache is keyed by blob id and by a digest of the ignored commits** (a change to
  `.git-blame-ignore-revs` or a new `Mechanical:` commit drops every file's blame); `agents.txt` is applied after
  the cache, so editing it costs nothing. Measured here: 6,345 rows, 137 s cold (8 blames at once), 0.4 s warm.
- **Build decision W7-4 — the ignore-revs census is four commits** (the two `/domain/ → /world/` moves, the
  hydration content sweep, the `/location/ → /place/` rename); `c9ca578cef` (the place rename, B52) stays credited —
  it changed code as well as names. One commit already carries `Mechanical:` (`6431eda354`). The census found two
  authors in 11,189 commits and every agent only as a `Co-Authored-By` trailer; `agents.txt` names
  `noreply@anthropic.com`. An agent-authored commit with no human co-author credits nobody.
- **Build decision W7-5 — `sharesOf`: staged → `/home/` (nobody) → the projection's row → `authorOf` → `[]`.** A pack
  row's git shares win over the in-game authoring ledger. Two identities resolving to one holder are summed.
- **Build decision W7-6 — an email resolves in `ProvenanceLogic`**, by any `contribution` link holding it verified
  (`AccountLink.byEmail`) → that account's Compact character; an in-game commit (`<playerId>@saxonberg.local`) → that
  player; else `git:<email>`. A linked account with no Compact character stays `git:<email>`.
- **Build decision W7-7 — the unlinked line:** kind `draw`, holder `git:<email>`, `outcome: 'unlinked'` (a new
  `LineOutcome`), its `parts` (what it was), **no units**; act `draw:content:<week>:unlinked:<sha256(holder)[:16]>` so
  the act names no email; not counted in `WeekClose.drawn`; never listed by `--ledger`.
- **Build decision W7-8 — `git:<email>` joins the held identities**: `identitiesOf(user)` adds `git:<email>` for every
  verified email of the account's `contribution` links, and `answerOf` resolves a `git:` holder through the same
  link. So `--held` lists a week's held draw once the account links the email, and nothing counts backward.
- **Build decision W7-9 — the `--held` row is the ledger's generic row plus the surface's phrase:**
  `#m-0012  2026-12-26  draw  held for an unlinked author`. No figure — see the product gap in the W7 note.
- **Build decision W7-10 — `POST /auth/test-shares`** (`{path, shares: [{handle | holder, weight}]}`, over
  `TestHooks.stageShares` → `ProvenanceApi.stageSharesForTest`) is drive 13's stage; the staged GitLab link is W6's
  `test-login linked.gitlab`.
- **Build decision W7-11 — deploy:** `deploy/dev/update.sh` runs `gen:authorship` after the types build and before
  the restart, and a failure stops the update (loud). CI's new `authorship` job (tags; `GIT_DEPTH: 0`; the blame cache
  on the CI cache) hands `authorship.json` to `build-image` as an artifact the build context carries in (the
  `Dockerfile` notes it). `packages/server/.generated/` is gitignored. Nothing was deployed.
- **Build decision W7-12 — the ESLint fixes (logic modules import only their facade):** `LedgerStandings.warm()`
  refolds through `StandingApi.refoldLedger()` (dynamic import), and the Api's need folds through its own logic
  (`ledgerLogic().recompute()`); `recompute`'s gate is the Api's alone. `StandingLogic` reaches the play log through
  `StandingApi`: `rollPlay(end?)` (gate widened to `StandingLogic`), and two new statics `playUses(start, end)` and
  `earliestPlay()`, each gated `FromModule StandingLogic`. `BucketUse` moved to `api/standing.ts`; `LaborLogic`'s
  door narrowed to `StandingApi`.

**Build decisions (W8)**

- **Build decision W8-1 — the noted key is `<clause>#<member>`, never the class name.** The build renames classes at
  run time (`ThermalMixin2`, `_VoteLogic` — esbuild de-duplication and the decorator transform), so a key built from
  `constructor.name` never matched the static read. One clause's bindings are told apart by member name, which
  `lint:laws` checks; `law-verification.json` and the projection still carry `<Class>.<member>` for people.
- **Build decision W8-2 — the flag rides the policy cache entry.** Each class's cache entry gains `law` (method →
  binding, folded from the chain once per generation, `null` for nearly every class), so an unmarked call pays one
  null check; `_markLawMethod` bumps the generation. A mark holds only while the marked method is the one the
  instance runs — a closer override (marked or not) binds nothing it does not declare; a static's mark is its
  defining class's. A getter read is never noted.
- **Build decision W8-3 — one note per binding per root.** The gate keeps a `WeakMap<root frame, Set<binding>>`, so a
  loop over a bound method costs one `notePresence` per act (the slate's *flat list per execution*) and its stack
  check once; the bucket's act set dedups again.
- **Build decision W8-4 — the four bindings (two swapped, D27):** `money-act/2.1` on `BankingLogic.settle` (the
  conservation chokepoint `postTransaction` is a module function the proxy never sees; `settle` is the primitive a
  sale runs through); `newton-cooling/1.1` on `ThermalMixin.getTemperature` (the law's own deliberation names it);
  **`votes-act/4.4`** (by standing) on `VoteLogic.houseCount` — the double majority (4.1) is not counted until W10, so
  its test cannot pass here; W10 binds 4.1 where it counts heads; **`standing-act/B.1`** on `ModerationLogic.finalityOf`
  — no Moderation Act provision says when a hold is final, B.1 is the clause that read enforces.
- **Build decision W8-5 — `lawTest` lives at `lib/governance/__tests__/law-test.ts`** and runs a test's acts through
  `play.as(actor, fn, via?)`: a marked root with the player acting (`via` the caller a gate wants — the floor's logic,
  the standing ledger). It installs its own root sink, keeps the clause notes, and fails a passing body that ran no
  binding of its clause. Two narrow allowlist lines (frame mutators, root-sink installer) name that one test file.
- **Build decision W8-6 — `.law/run.jsonl`, not `run.json`**: each passing clause test appends one line from its own
  worker (`SAXONBERG_LAW_RUN`); `gen:laws` reads and deletes it. `packages/server/.law/` is gitignored.
- **Build decision W8-7 — the digests:** `bindingDigest` = sha256 of the member's source text, decorators included
  (its doc comment is outside the span); `testDigest` = sha256 of the whole test file. `lint:laws` recomputes both;
  a binding, its test, a stale record or a record no code binds all fail with *run `pnpm gen:laws`*.
- **Build decision W8-8 — the bindings pass reads HEAD**, as the rows pass does: `LawBinding.ts`, every file `git grep`
  finds `@law(` in, and the test file, each by `git show HEAD:`; a binding is blamed with `-M -w` over its span (the
  ignore-revs apply); `verifiedAt` is the newest, **by history** (`rev-list --topo-order`, not the clock), of the
  span's commits and the test's last commit. An unverified binding is written with `verified: false`, no `test`.
- **Build decision W8-9 — `ProvenanceApi.bindingsOf(clause)` → `ClauseBinding[]`** (ungated — authorship is public), over
  `AuthorshipProjection.bindingsOf`; its git identities resolve exactly as a row's (`gitSharesOf`). Not folded into
  `sharesOf(path)`: a clause is not a path, and the reader needs the verdict beside the shares.
- **Build decision W8-10 — the code draw (A.3):** `BucketUse` gains `runs` (each act's bindings). Per bucket: only
  bindings the projection calls verified count; a clause's score is `weight × acts that ran a verified binding of it`,
  **weight 1 where its law states none** (the slate's default — no shipped provision carries `weight:` yet); a
  clause's part splits across its bindings that ran by `coverage (default 1) × acts`, and a binding's across its
  shares by lines (`DrawCredit`, shared with the content draw: own account dropped, `git:` held, else nobody). One
  line per holder, `rule` A.3's citation, act `draw:code:<week>:<account>`, parts keyed by clause citation, the A.4
  meter stamp. A bucket that ran no verified binding mints no code units; absent A.3's rate, no code lines (D4).
- **Build decision W8-11 — the bench is `bench-gate`, not `pnpm bench`**: `pnpm bench` runs the whole suite (refused
  in a wave); `scripts/bench-gate-preload.js` measures one proxied call layer by layer. It had been broken since
  `test-bootstrap` began registering `beforeAll`/`beforeEach` at its module tail — the vitest stub now runs those two
  setup hooks once instead of refusing them.

**Build decisions (W9)**

- **Build decision W9-1 — a receipt's heading is the line's own ledger row** (Make and Play: `columnsOf`, a group's
  `tropeRows`/`payRows` row; Fund: its `wordLine`); a draw's is the transcript's (*Draw as content author, week of 12-19
  · provisional (alpha meter)*). No heading vocabulary is new.
- **Build decision W9-2 — who opens what:** a Make `award` line is public (the award log's — moderation pay, merit
  awards); any other line opens only for the account that holds it. A Play line is refused `standing-receipt-not-yours`
  (the transcript's line); any other private line `standing-not-yours` (the shipped privacy row). A public receipt names
  nobody: *the Constabulary seat* where its holder reads *your*.
- **Build decision W9-3 — a receipt groups as `--ledger` does (D20):** a trope or moderation-pay line opens its
  (provision, week) group across the holder's account, whichever member's number is asked.
- **Build decision W9-4 — moderation pay's award line carries `body`** (the seat's organization) — minted at once and
  minted from a pledge — so the receipt names the seat (`D` fields table: `body` is no longer pledge-only). A line from
  before names none and reads *N reports resolved and standing* (the ledger's words).
- **Build decision W9-5 — a draw's bucket count is read from the raw facts** (`playUses` over the line's week): the
  buckets that touched a part's path (content) or ran a binding of a part's clause (code). `=` when count × rate is the
  line, else the ledger's own `→` (a bucket shares its rate with other authors and paths). The rate is the law's now —
  a draw line keeps none.
- **Build decision W9-6 — content parts:** a path with a `/place/` segment, or a `/wiki/` text, is its own row, named by
  its row (`TemplateApi.presentationOf`) else its leaf; every other path folds into *the things used*, naming two and
  `…`.
- **Build decision W9-7 — the commits:** `CreditShare.commit` — the projection's commit rides every git share
  (`ProvenanceLogic.gitSharesOf`); the developer receipt adds each verified binding's `verifiedAt`. The card lists them
  (`ReceiptFrame.commits`); the prose says *commits on the line's card*. ⚠ The projection records no per-row commit
  list, so a content line's card names the commit its credit was READ at, not the commits that wrote it — owed to
  `gen:authorship` if the owner wants the latter.
- **Build decision W9-8 — `LawCatalogue.titleOf(citation)`** names a clause's law on the developer receipt (*Money Act
  2.1*). A provision has no heading, so the transcript's *§ sale conserves* is not derivable (gap below).
- **Build decision W9-9 — the award log:** the current standing week by default; `--week <date>` the week the date falls
  in (`StandingWeek.containing`, or the opening date itself). Make `award` lines by `at` within the week; moderation pay
  one row per recipient (the Compact character's public name), a merit award one row per line (the name the office
  typed, its reason, `seatWords`); the provision cited on the first row under it; an empty week prints its heading
  (the W3-1 precedent). Reversals are not netted out of the log.
- **Build decision W9-10 — the ledger's draw rows:** `#m-0007  week of 12-19  draw as content author  +12720  Standing
  Act Sched. A.2` (the requirements' names, B.1's citation form); `--held`'s `… week of 12-19  draw as content author
  held for an unlinked author`, still no figure (W7's gap).
- **Build decision W9-11 — the `receipt` card:** payload `receipt` (`ReceiptFrame` in `@saxonberg/types` — ref,
  heading, lines, commits; no path of any kind), unpinned, static, stacking (not a singleton). `standing.yaml` declares
  `opens_card: receipt` (verb-level); the controller opens the card before the frame and marks the frame `carded`.
  `StandingAnswer`'s refusal half is now the logic's `refused` type, shared with `ReceiptAnswer`.
- **Build decision W9-12 — `lint:template-scans` was red at HEAD (`b7f4627a3e`, W8):** `scripts/check-laws.ts` parses
  content YAML without the row reader; it reads `law` documents, not template rows, so it joins `NON_ROW_READERS`
  (`DOCS("law")`). And `CreditShare.commit` moved `ProvenanceLogic.test`'s exact expectation (updated).
- **Build decision W9-13 — moderation pay's receipt splits by how each resolution stood** (fix batch, 12-17): a new
  record read `ModerationApi.howStoodOf(entries)` (gated to `StandingLogic`, as `finalityOf`) derives, per entry,
  `unchallenged` · `pleaded` · `upheld` · `varied` · `lapsed` · `dismissed` · `false-positive` · `released` · `mode` ·
  `at-once` · `lifted` · `pending`; `finalityOf` now reads it (same answers — the law test and `lint:laws` pass). The
  seat line prints the transcript's three words only (*N reports resolved from your Constabulary seat: 5 holds ended
  unchallenged, 2 pleaded, 1 dismissal.*); counts only. ⚠ **Product gap:** upheld, varied and lapsed cases, a false
  positive, a release, a mode and an act that stood at once (delete, eject, sentence) are in the total and named
  nowhere — none is identical in meaning to a transcript word (a lapsed case was challenged; an upheld one is not
  pleaded). The board label is *Pantera's Box Lounge* (the requirements' name), no leading *The*.


**Build decisions (W10)**

- **Build decision W10-1 — `counts:` is checked in two places.** `BodyCatalogue.parse` (synchronous) requires a
  `<leaf>/<id>` citation on every house and refuses the retired `weighs`; the floor resolves it when it reads the body
  (`FloorLogic.bindMethods`, beside `bindTitle`) — the body's own laws root by the citation's leaf first, then the
  Compact's `LawCatalogue` — and refuses, as a defect said aloud, a citation that names no counting method or a method
  by standing over a seat's or a group's roll. Not a boot diagnostic: no body is read at boot (P7).
- **Build decision W10-2 — the head floor and the cap are the numbers the DEFINING law sets** (`getSetting()`, a body's
  own law first, then the Compact's); a key no law sets is a defect (D4: no code default).
- **Build decision W10-3 — a roll's weighing follows from the method**: `heads` (4.5) weighs one each, anything else by
  standing; a holder roll is always heads (`bindTitle`). `BodyHouse.weighs` and `BodyWeighs` are gone (C2).
- **Build decision W10-4 — the stamp carries numbers, not keys** (`{citation, version, kind, headFloor,
  delegationCap}`), so a bill keeps the head floor and cap it opened under, not only the method's name.
- **Build decision W10-5 — recusal is `recused {by, houses, atS}`, the latest per member wins**; a second recusal
  unions its houses; `hold` (the same answer included — it is no longer refused while recused) files one with no houses
  (a position is held in every house at once). ⚠ Revised at the finalize fix batch: `drop` no longer ends a recusal —
  the Votes Act 4.3 says only holding a position again in that house does, and the code follows the law (`bill`'s
  help says so). A recusal applies to an unstamped bill too — it is the member's own act; the head
  test and delegation need the stamp (D37).
- **Build decision W10-6 — the delegation record is kind `delegation`** (`filed: body`, a growth-only ledger of
  `delegated`/`cleared` events, `wipedWithAccounts: true`) filed through `DocumentApi.fileInBody` at
  `<body>/delegations/1` — singular because the body's books pluralize the folder; no kernel change to `fileInBody`.
- **Build decision W10-7 — rows key accounts (`account:<id>`); the resolver maps them through each house's roll**, so a
  delegate off that roll is a dead end; a followed ballot ramps from the latest of the position and every delegation on
  its chain (R-E2 for chains); past the cap every delegation a delegate carries gets the same `share` (R-E2).
- **Build decision W10-8 — the delegate is named among the named houses' roll members** (never the member's own
  account) by `GrammarApi.nameAmong`.
- **Build decision W10-9 — the Votes Act 4.1 is bound on `FloorLogic.doubleMajority`**, a private member the floor's
  count calls only for a house counted by 4.1 (`HouseCount` is not proxied); its clause test sits beside 4.4's in
  `votes-act.law.test.ts` and calls it through the proxy; `law-verification.json` regenerated (5 of 5 verified).
- **Build decision W10-10 — the stake is `StandingApi.stakes(citations, subjects)`** (gated `FloorLogic`; B1: no
  existing read sums the ledger by `rule` over a week), each subject's share of the last closed week's units under the
  provisions a bill's version changes against the law it amends (compared provision by provision; one carrying
  `award`, `trope`, `weight` or a `standing.make.*` parameter, before or after). No paying provision changed → no
  stake shown.
- **Build decision W10-11 — veto's second rule reads the version on the floor** (a delegation of the Prime Minister's
  that yields a position in any house), after the window check; `everCast` still answers for their own ballots.
- **Build decision W10-12 — the count lines print after the houses' own lines**, one block per house of a stamped bill
  (method · tests · recused · delegates); a failed quorum is left to the shipped quorumless line. New rows live in
  `reasons/floor/count/` and `reasons/floor/delegation/` (`bill/` was at the folder cap); the floor golden gains 7 rows,
  additions only.
- **Build decision W10-13 — `bill delegate` is `agents: refused` as well as `recuse`** (the plan named only `recuse`):
  a delegation yields positions on bills, the act D16's table refuses an agent (`agents-views.test` updated).
- **Build decision W11-1 — the ask readers keep the hundredth.** `cellars`, `consigns`, `farms` and `delves` read an
  authored ask through a local `positiveAmount` (rounded to 0.01, never floored); `shelf consign --ask` parses a
  decimal (`Number(…).toFixed(2)`) where it took `parseInt` — so `--ask 2.5` lists at 2.5, not 2. The refusal line
  is unchanged; the controller's decision-token count is unchanged (489).
- **Build decision W11-2 — a per-unit reward keeps the hundredth and multiplies in minor.** `ParLine.fromData`
  accepted only an integer `rewardPerUnit` — a 0.05 keg line would have read 0 and been paid the flat run reward;
  it keeps the hundredth now. And `restocks` multiplies in minor: `60 × 0.05` is `3.0000000000000004` in floating
  point and ceiled to 4; the keg line posts 3 (unit test added).
- **Build decision W11-3 — the drilling `Bailer`'s fallback seat follows the outfit row** (wage 4 → 1), and
  `Bank.ts`'s `CashLike` comment (a 13th stale *"minor units"*) is corrected; test-fixture wages are left alone.

**Build decisions (W12)**

- **Build decision W12-1 — what is history.** Retired/other builds' plans, `slate-compaction/`, and the sentences that
  *describe the rename itself* (requirements § Placement, releases-slate, go-live-slate, pack-seams' cut note) keep
  `saxonberg-lounge`; every live doc names `panterasbox-lounge`. Test fixtures that author their own "The Lounge"
  (`destination-naming`, `tpa-cascade`, the client's `fillAndSections`) are fixture data, not the pack, and stay.
- **Build decision W12-2 — the mana main's "line" is its header comment.** The row states no player-read string naming
  the lounge (its words are inherited), so only the header changed; the player reads the name through the Locality.

---

## ⭐⭐ Host placement

| what | host | what composing it claims | hosts answering yes |
|---|---|---|---|
| the presence record | the root frame | *an execution may have touched content* — allocated on the first note | every player command root; no NPC or system root |
| `law` flag | a method's security record | *this method computes a law* | four methods; an annotation, not a host field |
| ledger fields | `StandingLine` | the fields table | — |
| the open bucket | `LaborLogic`, per account, in memory | *an account is playing now* | accounts online |
| a link | **its own row**, never the account's | *an account may have outside accounts* | `User` holds nothing; a link exists only where one was made |
| `counts` | every house of every body | *a house counts by a method its law sets* | **all** — required |
| `methods` | a bill's `seconded` event | *this bill opened under stated methods* | every bill seconded from now |
| `recused` | a bill's ledger | *a member stood aside on this bill* | only where someone did — an event, not a field |
| delegation rows | one document per body | *a body's members may delegate* | a row exists only where someone delegated |
| `actId causeId gameAt` | `ModerationEvent` | *a moderation row belongs to an act, as every ledger row does* | all |
| milestones, the seats that earn Make, ceilings, the schedule | **law rows** | nothing on `Location`, `Position`, `Organization` | — |

- **No guard re-narrows a host, and no field answers "no" on most hosts.** The first plan's three flags are gone:
  `gitlabProfileId` on `User` (links are rows), `heads:` on a house (every house cites a method), `standing` on a
  contract (bounties left; a promise is a pledge line).
- **P13 / P21.** Nothing lands on a body. `StandingLogic` grows by roughly 700 lines across facts, pledges, the
  schedule, debt and receipts; the close's arithmetic lives in `LaborLogic` (it owns the bucket log), and delegation's
  arithmetic in the `Delegations` value class, not in `FloorLogic`.
- **P19 — `ProviderCatalogue` copies `OfficeCatalogue`.** The precedent's reason: rows a pack ships, read by key,
  validated at parse. It holds — and a second polity adds a provider with a row.
- **P2 flags still open: none.**

---

## Convention conformance

- **P3** — `set-by-law`; `standing-play-no-office`; `standing-pledge-ceiling` (with what is left);
  `standing-receipt-not-yours`; `floor-delegate-self`, `floor-delegate-no-such-member`, `floor-not-compact`; absent law
  → skip + diagnostic; an unlinked author → an `unlinked` line; a malformed provision or an unresolved `counts:` → a
  boot diagnostic naming it; a lapse told, never silent.
- **P4** — no cross-pack call; the saxonberg pack ships rows only.
- **P5** — controllers render answers.
- **P6** — the fields table.
- **P7** — `LawCatalogue`, `ProviderCatalogue`, `AuthorshipProjection` load on first use; a body's delegations load
  with its floor state. No boot entry is added.
- **P22** — no shim for the retired collections, line shapes, `weighs`, the pack id or `/platform/help`. The one
  exception the requirements ask for is D34 (R-D1).
- **P23** — Play lines are private at the read; `keeps('play')` is refused in code whatever an office row says.
- **P24** — every ledger write is one line inside `serially`; the bucket write is one row; a link's token refresh
  stamps the grant's own fields through the Document (never a whole-record rewrite from a stale read — MCP !886's
  lesson); the delegations document is rewritten only inside its body's turn; `projectLaw` writes named keys.
- **P25** — second instances: a second moderation body (a path in B.1), a second milestone (a provision), a second
  trope (an entry), a second pledging body (a clause with its ceiling), a second provider (a row), a second counted
  house (a `counts:` line), a guild that wants the double majority (it cites 4.1).
- **P27** — a provider's API shape stays in the auth service and its row; standing receives verified emails.
- **P29** — any body may enact into its own laws: only the Compact's root projects settings, pays awards or schedules
  tropes; a body's cited method governs only its own count; a delegation is re-resolved at every count, never trusted
  as stored.
- **P30** — a receipt goes to the asking connection's card; milestone, debt and lapse lines are the body's.
- Module scope; `lint:imports` (scripts use `fs`/`child_process`; the mudlib reads JSON through `SourceTreeApi`);
  American English; `Collections.AccountLinks` via `gen:schema`; CLAUDE.md's Module Categories table gains the
  `lib/governance/` decorator row **in W8** (an index file — one line, in the wave that creates the file, as the
  owner directed).
- **Gates:** `lint:schema`, `lint:tropes` (gains: a shipped schedule pin matches a shipped trope's digest),
  `lint:characterization` (**unmoved**), `lint:reason-rows`, `lint:view-keys`, `lint:command-views`,
  `lint:subcommand-words`, `lint:one-word`, `lint:controller-rows`, `lint:lib-statics`, `lint:object-verbs`,
  `lint:person-keys`, `lint:lineage-keys`, `lint:record-reads`, `lint:data-ideas`, `lint:document-kinds`,
  `lint:bills`, `lint:openings`, `lint:folders`, `lint:row-repeats`, `lint:test-seams`, `lint:closed-vocabularies`,
  `lint:no-authored-faucet`, `lint:wire-content`, `lint:field-meta` (the golden fixture), and the new `lint:laws`.

**Noted for review** (each inside a ruling already made, listed so nobody discovers it): `labor_events` moves from
`wipe` to `keep`; two new document kinds (`provider`, `delegations`); one new `ContractEvent` kind and one new
`BillLedger` event kind; `BEAT_VOCABULARY_VERSION` 1 → 2; `reachOf`'s channel leg; `/auth/status` carries the
account's own links.

---

## Waves

Each ends at one commit, `build(standing W<n>): …`, with `pnpm test:near`, the touched packs' vitest and the gates the
wave moved. Estimates are agent hours **with no measured basis**.

### W0 — the law made live · ~5 h · D1–D5

`Law.ts`, `LawCatalogue.ts`; `AppLogic.projectLaw`, the `set-by-law` refusal, the range check; `AppApi.lawFor`;
`law.yaml` documents `award`, `trope`, `counting`, `weight`; the Standing Act rewritten; the Votes Act's 4.1–4.5 and
article 5; Offices Act S.10; `AppSettingKeys` for the new keys. **Accept:** both parameter shapes project; `config set
labor.bucketSeconds 300` refused citing `standing-act/S.1`; a guild's law moves nothing. Drive 15.

> ✅ **W0 done (2026-12-16).** `Law.ts`, `LawCatalogue.ts`, `AppApi.projectLaw`/`lawFor`, the `set-by-law` refusal and
> its row, projection after every install, sync and enactment; the three statutes and `law.yaml`'s typed blocks
> (Build decisions W0-1…11). Surprised by: the `law` kind cannot be catalogued (drafts), shipped values carry units and
> placeholders, and S.10's keys did not match the setting. ⚠ **Product gap:** the range check's refusal line is not on
> the surface — not built. ⚠ **Owed (W5 or W13):** five wire files stage law-set dials through `config`
> (`economic-bootstrap`, `agent-rows-content`, `sugar.soak`, `moderation-go-live`, `moderation-go-live.soak` —
> `employment.*`, `estate.*`, `moderation.automod.breaker.*`, `moderation.default.network`, `moderation.holdBackstop`)
> and will now be refused; they need a test-world staging path (a `testharness` subcommand, beside W5's tools).
> ✅ **W0b (2026-12-16) — the range check, the owner's ruling on the gap.** A seat setting a delegated dial outside
> its law's `range` is refused by `AppLogic.setSetting` (`law-range`): *"<key> must be between <A> and <B> — <the law's
> title>, <provision>."*, the ends as the law writes them. Numeric ends bound a number, inclusive; word ends
> (`[close, far]`) admit any word — the vocabulary's order is its reader's, so only a non-word is outside. One-sided
> ranges are not parsed yet (none ships; `LawCatalogue.parse` was mid-edit by W1).

### W1 — one ledger for three chambers · ~6 h · D12 (shape), D20–D22

`StandingLine` kinds and fields; the fold; consumer and labor read the ledger; `STOCK_LEVEL.consumer: 'account'`;
`fact` with `first-arrival` (membership 10, never fading); `keeps('play')` refused; the standing half of § Retired;
bare `standing`, `--ledger --chamber`, `terms [chamber]`, `lines --chamber`; `score`, the shelf, the roster.
**Accept:** a fold replayed from the ledger equals the live fold; nine band words. Drive 1.

> ✅ **W1 done (2026-12-16).** Make and Play are standing-ledger lines folded with Fund's (fading at S.2, membership and
> Fund never); `StandingApi.fact` pays membership (B.4) once per account on first arrival; `STOCK_LEVEL` is `account`
> for all three; `keeps('play')` is refused (`standing-play-no-office`); the consumer/labor aggregates, `CreditRouting`,
> `participation.*` and the grant are gone (their deletions landed early, swept into `05ea9ef8ec`). Bare `standing`,
> `--ledger [--chamber]`, `terms [chamber]`, `lines --chamber`, `score`, the shelf and the roster read the one fold
> (Build decisions W1-1…9). Proved: a replayed fold equals the live one; nine band words. Surprised by: the lock could
> not ride the Api's need (boot order), and `--chamber` collided with the subcommands' `chamber` arg. ⚠ **Product
> gaps (not invented, worded minimally and flagged):** the empty `--ledger --chamber play` line, the unresolved-body
> `standing` line, and the line form/heading of `standing terms make|play` are not in the transcript. ⚠ **Owed:**
> `db-performance.wire` still measures the retired participation log (W5's bucket reshapes it); `capital-faucet`,
> `capital-month`, `front-page-sources`, `privacy-holes`, `selfview` and `db-performance-walk` were edited for the new
> lines, not run.

### W2 — Play earns · ~6 h · D16–D19, D23

`NavigationLogic.growAndSave` → `fact({kind: 'first-walk'})` on a new `walked` place claim (the clause matches a path
prefix; `reasons/standing/standing-milestone.yaml`); `CompactApi.sameAccount`; `Trope.digest`; `fire` →
`tropeMatched`; debt; `ModerationEvent` as a beat source, the `resolve` beat, `Beat.ts`'s version pin;
`C/morality-commons/content/tropes/keeping-the-peace.yaml`; Schedule C's pins and `lint:tropes`' check; `lapseClaim`
and the `lapsed` event. **Accept:** same account pays nothing; an NPC counterparty pays nothing; caps cut and say so;
debt is paid first and never touches membership; an edited trope stops paying; a constable's resolution fires the beat
and pays no Play; an expired claim writes no `breached` row. Drive 2–7, 8 (after W4).

> ✅ **W2 done (2026-12-16).** A new `walked` place claim reports `first-walk`; B.2 pays once per account by path
> prefix and says *"You've found Dave's Bar."* once. `fire` hands every match to `StandingApi.tropeMatched`: Schedule C
> pays only the adopted digest, only between two accounts (an institution through its proprietor; an NPC pays
> nothing), cut by the entry's and C.1's weekly caps (`capped` on the line); debt is recorded to the C.2 ceiling, said
> once (`standing-debt-break`), paid first by later Play, shown on `standing`'s Play line; the ledger groups trope lines
> by provision and week. The moderation record is the sixth beat source (`resolve`, vocabulary v2); *Keeping the Peace*
> ships; a seat B.1 pays Make for, or the resolver's own place, pays no Play. A missed deadline LAPSES (`lapsed`, no
> `breached`, no beat) and the claimant is told at the next sign-in. Build decisions W2-1…11. Surprised by: B.2's three
> clauses share a citation (the once-key needed the place), and the week had to land before W5 for the caps.
> ⚠ **Product gaps (not worded):** a debt on any beat but `break` (the Slight) has no line — recorded silently; a
> pure debt line has no `--ledger` wording — not listed; a lapse found while the claimant is present has no
> present-tense line — owed to the next sign-in like any other. ⚠ **Not built here:** `CompactApi.sameAccount`
> (W2-2). Drive 8's Post half waits on W4 (the Post's grant and Help's move).

### W3 — pledges and moderation pay · ~5 h · D13–D15

The pledge book in the fold; `finalityOf`; `settled`; the `report-resolved` fact from `ModerationLogic`;
`enterCourtImpl`'s call; `awardImpl` as a pledge with the ceiling; `closeWeek`'s mint of executive pledges (the close
itself lands in W5 — until then `testharness` calls the mint directly); `standing pledges`. **Accept:** a hold's
pledge mints when the hold ends with no case, when the case is pleaded, upheld or varied; releases when lifted; a
dismissal pays at once; the cap at 400; an award past 2,000 is refused with what is left. Drive 9, 10, 11.

> ✅ **W3 done (2026-12-16).** A report resolved from a B.1 seat pays its resolver's account 20 Make — at once when it
> stands (a dismissal, an act with no hold), else a `pledge` by the seat's organization; `ModerationApi.finalityOf`
> derives stands/lifted/pending from the record at the moderation clock; the court's entry calls
> `StandingApi.settled` (mint, or release + reverse the beat's Play), and an unchallenged hold settles on the next read
> of `standing pledges`, the holder's `--ledger` or the close — no timer. The weekly cap (400) is the mint week's. The
> PM's merit award is a pledge by the executive, refused past 2,000 with what is left, minted by `closeWeek` (its
> pledge half; `testharness close-week` until W5). `standing pledges [<body>]` reads the transcript's book. Build
> decisions W3-1…10. Surprised by: no docket read is needed (an ended hold's case can only lapse), and a seat's own
> lift had to count as lifted. ⚠ **Product gaps (minimal wording, flagged):** the singular resolution row (*"1
> resolution awaiting its case or hold"* — the transcript gives only the plural); a `<body>` that names no row (prints
> the heading and the mint, no rows); the award's success line does not say *pledged* (shipped line kept). ⚠ **Owed
> (W13):** `capital-faucet.dirty.wire` expects an award on `--ledger` at once (now a pledge until the close) and a bare
> `#\d{4}` ref (stale since W1).

### W4 — the roles' powers · ~5 h · D41, D42

`reachOf`'s leg; Help's move and its 41 literals; the Post's grant and title claim; the studio's seat and every
citation deleted; the fixture business and the three rewritten test flows; the Sergeant's office and organization
rows. **Accept:** a Post moderator acts in Help and nowhere else; a constable still acts everywhere, a relayed chat
included; `lint:openings`. Drive 8. ⚠ The largest test rework in the build (five server test files, two wire files,
one e2e spec).

> ✅ **W4 done (2026-12-16).** A seat's reach is its organization's places AND the channels under them (`channels:`
> reach nodes); the Post's moderator is granted delete · mute · eject at the character level and holds
> `/world/saxonberg/post/channels`, where Help now lives (the platform's `help.yaml` deleted; no `/platform/help`
> literal left in `packages/` or `e2e/`). The studio's show-moderator seat and every citation are gone. The Sergeant
> at Arms ships as an office seated by the Speakers (`appointedBy` a list; the Prime Minister while none sits) and
> an organization with three vacant floor-deputy seats that holds the floor's title. Drive 8's Post half: a Post
> moderator dismisses a Help report — the ledger is told from the Post's seat (no Make, no pledge) and the row's
> `resolve` beat names it (Keeping the Peace pays Play). Build decisions W4-1…8. Surprised by: `lint:openings` made
> a lone fixture business impossible (it became a fixture guild + business pair), and the floor deputies get the
> floor's pen as staff of its title holder. ⚠ **For the owner:** with its seats deleted, nobody passes the studio's
> green-room door (it admits the studio's seat holders) — a consequence, not built around. ⚠ **Owed (W13):** the
> rewritten `hiring` steps 1, 14, 15, 17, 18, `alpha-places` step 10 and `hiring-walk` step 1 are written, not run.

### W5 — draw · ~5 h · D6–D11

The root presence record and sink; the three noting sites; the reshaped `LaborEvent` (schema doc, `reset: keep`,
indexes `{bucket}`, `{account, bucket}` unique); the accumulator and its four flushes; `StandingWeek`; `closeWeek`
armed and reconciled; `testharness close-week`, `bucket-roll`; the dispatch lock moved. Shares from the authoring
ledger and staged shares only. **Accept:** the split arithmetic; own content excluded; two characters, one row; a week
closes once; a missed week closes at boot; the raw facts recompute the same line. Drive 12 (content line).

> ✅ **W5 done (2026-12-16).** A genuine player command marks its root; `CommandGiver` (place, bound things),
> `ReadController` and `WikiReadController` (texts) note what each act touched into the ACCOUNT's open bucket, kept as
> one `labor_events` row of raw facts (`reset: keep`) on a roll, a sign-out, the week's close and shutdown. The week's
> close (`closeWeek`, armed on the wall clock, missed weeks first at boot) writes each author's content `draw` line by
> the provisional meter over `ProvenanceApi.sharesOf` (own content dropped) and the `close` line — once per week.
> `testharness bucket-roll`, `close-week` (now the whole close) and `setting` (the W0-owed staging path; six wire files
> switched); `db-performance.wire` reworked. Build decisions W5-1…14. Surprised by: there is no root-exit seam, so the
> record is the bucket's from the first note; an NPC acting inside a player's root had to be ruled out by the walk.
> ⚠ **Product gap (not worded):** a `draw` line's `standing --ledger` row is not in the transcript (only its receipt,
> W9) — it prints the generic `#m-…  <date>  draw  +N` row W1's ledger gives any unworded kind. ⚠ **Owed (W13):** the
> six switched wire files and `db-performance.wire` are written, not run; drive 12's content line.

### W6 — account links · ~8 h · D31–D34

`AccountLink` and its schema doc; the `provider` kind, five rows, `ProviderCatalogue`; the generic strategy;
`Application`'s find-or-create, link, unlink and YouTube step-up over links; every reader in the census; `User`'s keys
removed; the wire types; `/auth/status`; `SettingsPanel.tsx` as one list with *Link GitLab*; `TestHooks`,
`TestAuthRoutes`, `TestHarnessLogic`, the two scripts; the golden fixture and the two wire baselines regenerated;
`move-account-links.ts`. **Accept:** the 22 unit files green over links; a Twitch re-login keeps a streamer's scopes;
a moved account signs in as itself. Drive 14, and the seven wire files of census 3 re-run once.

> ✅ **W6 done (2026-12-16).** One `account_links` collection (`AccountLink`) replaces the three profile collections
> and `User`'s three keys; login resolves `(provider, externalId)` → link → account for Google, Twitch, Kick and any
> generic provider. Five `provider` documents at `/platform/providers/` (`ProviderCatalogue`, read through
> `ConnectionApi`); GitLab is a row and no code (generic `<key>-link` strategy, verified emails). YouTube is its own
> link. A re-sign-in never narrows a grant. `/auth/status` carries the account's own links; the account page's
> **Account links** is one list with *Link GitLab*. Every census reader moved (StreamLogic, StandingLogic,
> ModerationLogic, PlayerLogic, HasInteractive, Login, the Twitch backend, the harness, both scripts). No migration
> (R-D1). Build decisions W6-1…13. Surprised by: D31's per-purpose `grants` cannot be sealed by a field marshaller,
> and merging scopes onto a narrower token would lie — the grant is replaced only by a wider one. ⚠ **Owed (W13):**
> the seven census-3 wire files and drive step 14 are not run; the two wire baselines are W0's recorded measurements
> (not regenerable without a world run); CLAUDE.md's auth-flow line still names
> `GoogleProfile` — an index file, left to the sweep.

### W7 — authorship from git · ~5 h · D28–D30

`gen-authorship.ts` and its cache; `.git-blame-ignore-revs`; `tools/authorship/agents.txt`; `AuthorshipProjection`;
`sharesOf` over it; `git:<email>` holders in the fold's `answers` and in `--held`; the staged GitLab link.
**Accept:** the script names one identity for the lounge's rows; a staged unlinked share writes an `unlinked` line
that `--held` shows after a link. Drive 12 (the *from git* line), 13.

> ✅ **W7 done (2026-12-16).** `pnpm gen:authorship` blames every pack row through a blob cache into the uncommitted
> `.generated/authorship.json` (`Mechanical:` commits and `.git-blame-ignore-revs` passed over; an agent author hands
> its lines to its human co-authors); `AuthorshipProjection` reads it once; `sharesOf` resolves each email by a
> verified GitLab link to a Compact character, else holds it as `git:<email>`, whose week's draw is an `unlinked` line
> with no units that `--held` shows once an account links the email. Wired into `update.sh` and a CI `authorship` job
> ahead of `build-image`. `--pack saxonberg-lounge` names one identity across 28 rows. Also fixed the three
> `no-restricted-imports` errors (W7-12). Build decisions W7-1…12. Surprised by: the cold run is minutes, not hours
> (137 s here). ⚠ **Product gap (not worded):** the `--held` row's figure — the surface gives *"held for an unlinked
> author"* and no row; it prints the ledger's generic row plus that phrase, with no amount. ⚠ **Owed:** drive 12's
> *from git* line is the receipt's (W9); drive 13 (`/auth/test-shares` + `test-login linked.gitlab`) to W13; wiki
> texts are not in the projection (W7-1).

### W8 — the probe · ~5 h · D24–D27

`LawBinding.ts`, `SecurityApi._markLawMethod`, the two flag checks; `lawTest`; four `*.law.test.ts`; `gen-laws.ts`,
`law-verification.json`, `check-laws.ts`; the bindings pass in `gen-authorship.ts`; code draw in `closeWeek`;
CLAUDE.md's category row. ⚠ Bench the proxy before and after (`pnpm bench`, the ±6 % floor). **Accept:** each clause
test passes and names its binding; an edited binding fails `lint:laws`; an unverified clause mints nothing. Drive 12
(the developer line).

> ✅ **W8 done (2026-12-16).** `@law(LawClause.X)` (`lib/governance/LawBinding.ts`, inert, imports `SecurityApi` alone)
> marks a method; the gate folds the marks into its policy cache entry and notes a bound call's `<clause>#<member>` once
> per act into the play bucket. Four clause tests (`lawTest`) — the Money Act 2.1 on `BankingLogic.settle`, Newton 1.1
> on `ThermalMixin.getTemperature`, the Votes Act **4.4** on `VoteLogic.houseCount`, the Standing Act **B.1** on
> `ModerationLogic.finalityOf` (two swaps, W8-4); `pnpm gen:laws` writes `law-verification.json`; `lint:laws` fails an
> edited binding or test; `gen:authorship` blames each binding into the projection with its verdict;
> `closeWeek` writes the developer line by clause weight, and an unverified clause mints nothing. CLAUDE.md's
> category row. Build decisions W8-1…11. Surprised by: the run-time class name is the bundler's (`_VoteLogic`), so the
> key is the member's; and the four forwarding members are a few lines each — blame over a member span credits
> whoever wrote the forwarder, not the rule it forwards to (`settleImpl`, `postTransaction`): a finding for the probe.
> ⚠ **Owed (W9):** the developer receipt's wording; **(W13)** drive 12's developer line (the projection must carry
> verified bindings — a box runs `gen:authorship` after `gen:laws`' record is committed).

### W9 — receipts and the award log · ~4 h

`StandingLogic.receiptOf` (parts, acts, arithmetic: decay, caps, debt, reversals, era, the meter's *provisional*, the
git mark with its commits; a Play receipt shows the trope's name and provision, never its telling; counts only);
`awards`; the controllers; the `receipt` card; reason rows. **Accept:** a Play receipt opened by another account is
refused; no receipt payload carries an identity path but the holder's. Drive 12, 20.

> ✅ **W9 done (2026-12-16).** `standing receipt <#line>` (`StandingApi.receipt` → `receiptImpl`) and `standing awards
> [--week <date>]` (`awardsImpl`), two controllers, the `receipt` card (`ReceiptFrame`, client `ReceiptBody`), two
> reason rows under `reasons/standing/receipt/`; the ledger's draw rows and `--held`'s in the surface's words. A
> receipt's heading is the line's own ledger row, so the only new words are the arithmetic's. Build decisions
> W9-1…11. Surprised by: moderation pay's split (*5 holds ended unchallenged, 2 pleaded, 1 dismissal*) is not on the
> ledger — it is the moderation record's, per entry; and the projection keeps no commit per row. ⚠ **Product gaps (not
> worded beyond the minimum):** the split above; *your* vs *the* seat for a public reader; the arithmetic's own
> phrasings (`N × 20 = 160`, `10 − 3 debt = 7`, `debt 3`, `era alpha · weight 1`, `; 140 under the weekly cap`); the
> heading-only receipts of membership, milestones, merit awards, Fund, pledges and releases; `standing-no-line`'s
> *capital line* for a missing Make/Play number; `standing-awards-no-week`'s words; *§ sale conserves* (no provision
> heading exists); a Make/Play row's units unseparated (`+12720`, as every row). ⚠ **Owed (W13):** drive 12's receipts
> and 20's refusal on the running game.

### W10 — the floor · ~8 h · D35–D40

`counts:` on both body rows, `BodyCatalogue`, `ruleOf`; `HouseCount`'s head test; the stamp; `recuse`; the stake;
the `delegations` kind, `Delegations`, `delegate`/`undelegate`/`delegations`; `veto`'s two rules; three controllers
and their rows; `HouseFigures` (`method`, `byHead`, `failedBy`, `recused`, `delegates`, `uncounted`); `floorWords.ts`,
`BillPanel.tsx`, `BillListController`. **Accept:** yea by standing, nay by head, fails and says which; a recused
ballot counts in neither test and keeps the veto; a delegation follows until the member speaks; a chain follows
through; a cycle counts nothing; the cap's excess counts for no position and is said; the guild's house unchanged; an
unstamped bill counts as before. Drive 16–19.

> ✅ **W10 done (2026-12-16).** Every house cites its method (`counts:` on the legislature, the guild and the test
> assembly; `weighs` retired) and the floor binds it from law at each read; a bill is stamped with its houses' methods
> at its second; `HouseCount` gains the method, the head test (4.1, `headsFor`/`headsAgainst`, `failedBy`) and a
> ballot's `share`/`via`; `Delegations` (value class) resolves own positions, recusals, liquid chains, cycles and the
> even cap; `bill recuse` and `bill delegate` with the transcript's lines; `veto` refused by a delegated position;
> `HouseFigures` widened and `bill <n>` / the bill card print the method, both tests, the recused with their stake and
> each delegate. Build decisions W10-1…12. Surprised by: the parse cannot resolve a citation (the law loads on use),
> and `bill/`'s reason folder was full. ⚠ **Product gaps (stopped, not worded):** `bill delegate --clear` (no line —
> not in the view; a delegation can be replaced or overridden per bill, not ended), `bill delegates` (no wording — not
> in the view; `FloorApi` carries no statics for either), the cap's excess on the count line (drive 19 — computed as
> `HouseFigures.uncounted` and per delegate, printed nowhere), how a chain reads on the count line (the carrier lists
> every delegator; no *through* wording), and the refusal for an unknown or own delegate name (the shipped
> `moderation-no-such-person` row is reused, *"No one called 'x' can be found to act on."*). ⚠ **Owed (W13):** drive
> 16–19 and `floor.dirty.wire`'s guild steps re-run once.

### W11 — the zorkmid rebalance · ~2 h · D43

The table's rows; the five defaults; `REFERENCE_WAGE`; the twelve stale comments (`settings/economy/{banking.yaml:34,63,
treasury.yaml:6,19, reserve.yaml:15,44}`, lounge `business.yaml:26`, `bar-menu.yaml:39` and its *"24 lines"* at :8,
`generic-objects` `Coin.yaml:4`, `farms.ts:43`, `consigns.ts:58`; the studio's comment went with its seat);
`bar-content.test.ts:131`, `Tariff.labour.test.ts`. Drive 21.

> ✅ **W11 done (2026-12-16).** The bar's 26 lines at 3z (coffee and soft drink 1z), the bartender 1z/h, the restock
> run 3, keg carriage 0.05/L, the state carter 1.25, the roustabout 1, `REFERENCE_WAGE` 1.5; the five defaults
> (restocks 3, cellars 2.5, farms 1.25, delves 2, consigns 2.5); the twelve comments plus `Bank.ts`. Build decisions
> W11-1…3. ⚠ **Product gap (applied as written, flagged):** the restock reward is **goods plus carriage** (the hauler
> fronts the purchase and is reimbursed by it), so 3z a run and 0.05/L no longer cover the goods — a 20 L keg is 30z
> at the merchant and now pays 1z; a 6 L gin line is ~80z of bottles for 3z. The bar's restock is a loss for any
> hauler until the owner rules whether the reward becomes carriage only. Surprised by: `shelf consign` floored a
> fractional ask, so the planned 2.5 defaults would have listed at 2, and `ParLine` dropped a fractional per-unit
> rate. W10's `moderators-guild.test.ts` (saxonberg pack) was red at HEAD — the guild's house gained `counts:` — and
> is corrected here (test only).

### W12 — Pantera's Box Lounge · ~2 h · D44

`the-lounge.yaml` `name`, the mana main's line, the house rules' title; the directory, id, package, lockfile; the 86
files. ⚠ After every later master merge: `ls packages/content/saxonberg-lounge` must not exist. Drive 1.

> ✅ **W12 done (2026-12-17).** `git mv` to `packages/content/panterasbox-lounge`; pack id, package name, root
> `package.json` + test-fixtures' dependency, the lockfile (`pnpm install`); every code/test/wire reference (31 wire
> pack lists, 11 server tests/comments, `check-location-classes.ts`, the saxonberg pack's `guild-agency.test.ts`, two
> settings comments). The Locality's `name` → *Pantera's Box Lounge* (the crumb and the board read it), the house
> rules' title → *House Rules of Pantera's Box Lounge and Dave's Bar*, the mana main's header line. `/world/lounge`
> unchanged; no alias for the old id. Live docs (subsystems, slates, design specimens) updated; history (retired
> plans, slate-compaction, the rename's own sentences in requirements / releases / go-live / pack-seams) keeps the
> old name. Build decisions W12-1…2. Surprised by: the terminal's `boardLabel` already read *"The Pantera's Box
> Lounge"* (left as authored — not in the plan's list).

### W13 — the drive and the walk · ~4 h plus fixes

`packages/wire/tests/standing-make-play.dirty.wire.test.ts` (22 steps); `e2e/tests/standing-make-play-walk.spec.ts`
(the receipt card, the bill's house rows, the account page's list); `standing-make-play.soak.dirty.wire.test.ts`.

> ✅ **W13 done (2026-12-17).** The blocking drive (one `it` per step, 22 + `19b` skipped as the gap below), the soak
> drive (S1 a real week's close inside a wait window, S2 the half-life across runs by a seed file, S3 a hold ending on
> its own — written, not run) and the walk (3 stations). **Drive 21/22** on the final source (`79ec85e67a`+, run 7:
> 22 passed, 1 skipped); **walk 3/3**. Four product defects found and fixed, plus the stale assertions of the drives earlier waves edited (the Drive record). Build decisions
> W13-1…6. Surprised by: **the world had not booted since W7** — every wave after W6 was verified by unit tests alone,
> and the first boot died on the fold's need; and a reason row's fact kind (`string`) passes `lint:reason-rows` and
> the unit suite and stops the platform pack from installing. ⚠ **Product gap (stopped, not worded):** step 19's
> *"said on the count line"* — the cap's scaling is counted (proved by the numbers) and printed nowhere (W10's gap).
> ⚠ **Found, not this build's (proof in the Drive record):** a restart that dies on a negative thermal clock stamp;
> `test-capital-count` refused by `AccessApi.asWorld`'s gate; eternal-city's and economic-bootstrap's newcomer money.

**Build decisions (W13)**

- **Build decision W13-1 — "Dave's run" is a run B posts on the testbed's board** (steps 4–7): the bar's own restock
  gig is posted by an NPC keeper with a merchant's purchase riding it, and step 5 needs an alt on the POSTER's
  account. Schedule C's rule under test (two accounts; one account pays nothing) is the same.
- **Build decision W13-2 — `config labor.bucketSeconds 300`**, not the transcript's `config set …` (a shape error on
  the shipped verb); the refusal line is the transcript's.
- **Build decision W13-3 — step 6 asserts "paid first" by the figures, not "debt 0"**: a second word kept to the same
  poster in a week earns the trope's repetition factor (D18's `amount × factor`, 2.1 not 3), so the debt shrinks and
  Play stays put; step 7 asserts no NEW debt (what step 6 left, fading).
- **Build decision W13-4 — step 10's lift is the court's** (`court decide <n> lift` by a juror-aged PM): a contested
  hold is before the court and its seat may not lift it (*"Entry 6 is before the court"*).
- **Build decision W13-5 — step 19 asserts the scaling by its numbers** (yea below the unscaled sum, above B's own),
  and `19b` (the line that SAYS it) is `it.skip`, named a product gap.
- **Build decision W13-6 — `lint:wire-content` 133 → 134** (test-only): the drive's milestones, Help and prices are
  the alpha's places; its runs and floor stand in the testbed.

**Build decisions (review — the lounge is "The <game.name> Lounge", owner 12-17)**

- **Build decision R-L1 — `game.name` is a Tier B app setting** (`AppSettingKeys.gameName`), beside the front page's
  `front.*` keys: a fact about the deployment, set by whoever ships it through `config`, not by law. The deployment's
  world pack ships the value (`panterasbox-lounge`'s `settings/lounge.yaml`: *Pantera's Box*), as it ships the landing.
- **Build decision R-L2 — the lounge PLACE: an override.** `Lounge.getShortDescription()` (the kernel's existing
  `/world/lounge/place/Lounge` class — no pack `src/` was needed) returns *"The <game.name> Lounge"* off
  `AppApi.setting`, else the row's own `shortDescription`, now *The Lounge*. Register stays `proper`, so no article is
  added (`look` prints *The Pantera's Box Lounge*, never *the The*). ⚠ Readers that name a place from its ROW
  (`TemplateApi.presentationOf` — the content receipt, `Login.storedPlaceName` when the room is not standing) read
  *The Lounge*; the receipt line is *The Lounge*.
- **Build decision R-L3 — the Locality's `name`: literal *The Lounge*.** The override would need a lounge-only subclass
  of the kernel's `Locality` (a data Idea) for one row; the area is not the place.
- **Build decision R-L4 — the terminal's `boardLabel`: literal *The Lounge*.** TPA reform P6 retired the
  `LoungeTerminal` subclass (*a bespoke string is authored content, not a class*), and the location-graph projection
  reads the row's `boardLabel` directly, which no override reaches. Tickets read *The Lounge → Market Street*.
- **Build decision R-L5 — the house rules' title: literal *House Rules of the Lounge and Dave's Bar*.** A law is a
  document; there is no class to override.
- **Build decision R-L6 — the override reads the warmed settings cache**, so a unit test that names the lounge's
  description stubs `AppApi.setting` (`LoungeWarren.test.ts` proves both branches: empty → the row's text, set →
  *The Pantera's Box Lounge*). Drive re-run on a reset DB: 22 passed, 1 skipped (19b); `look` reads
  *The Pantera's Box Lounge*, the content receipt *The Lounge*.

**Build decisions (review — floor lines, the restock reward, receipt names; owner 2026-12-17)**

- **Build decision R-F1 — `bill delegate --clear [<house>…]` is an option on `delegate`**, not a new subcommand: `who`
  is no longer parser-required (with `--clear` the first word is a house); without `--clear` and no name, the floor
  answers the binder's own `shape-fall-through` (the view's usage). `FloorApi.undelegate` appends one `cleared` event
  per house the member follows someone in (none named = every such house) and answers the houses cleared; nothing
  followed there prints nothing (no wording for it — see the gap below).
- **Build decision R-F2 — `bill delegates` is a read subcommand** (`FloorApi.delegations`): whom you follow grouped by
  delegate with the houses (*Mara (Labor and Consumer Houses)*), who follows you grouped by house, the groups joined
  by `; `. Members are named through the body's rolls (a delegation row keys an account); one on no house's roll is
  not named. Nothing either way prints nothing.
- **Build decision R-F3 — a chain's delegator names the member they named themselves** (`Delegations` records the
  first hop; *Juno (through Wren)* when Juno → Wren → Mara), and **the cap line prints after its delegate's line**
  only past the cap, the 10% from the stamped method's `delegationCap`, the scale from the even share
  (`HouseFigures.delegates[].counts`, null under the cap so the controller decides nothing). The name is repeated,
  never a pronoun.
- **Build decision R-F4 — the house line says a failed test in the count line's words**: `floor-bill-house` takes
  `failed` and prints *· fails by head* (or *standing*) in place of *· not yet carried*; the card's
  `billHouseLine` the same. No new words.
- **Build decision R-R1 — the restock reward is the goods at the supplier's posted prices plus the carriage**
  (option 1): at posting, the pieces of the line's exemplar on the supplier's counter (else its cheapest piece of the
  category by what one holds — a piece's contents count, so a bag of ten limes is ten) that cover the shortfall, at
  the counter's `priceFor` (else a consignor's ask), plus the duty's `reward` (3). `ParLine.rewardPerUnit` is
  retired (the lounge's keg lines and the sugar house's two lines lose it; no shim). A line the counter sells nothing
  of is not posted; every line orders only what the till funds. ⚠ **The fare is not in it** — no code ever added
  one (W11 posted 3 flat); the requirements' *"plus the fare"* has no implementation to keep "as before".
- **Build decision R-R2 — the opening advance stays 170** (owner): it funds one full restock's carriage (46 × 3 =
  138) and a day's wages (26), not the goods — a full restock from an empty rail at cost+3 is ≈ 1,146 escrowed
  (a keg run 93, a gin run 83, at Market Street's posted prices). `bar-content.test` now pins 170 ≥ carriage +
  wages and says so.
- **Build decision R-R3 — option 2 is recorded** in [markets-slate](../slates/society/markets-slate.md) § *The
  supplier paid directly* (a purchase credential on the house's account, the reward carriage only).
- **Build decision R-N1 — a receipt names a PLACE standing now by its own phrase** (`StandingLogic.pathName`:
  `findByTemplatePath` → a `Place` → `presentationPhrase().definite()`), else its row as before — so the content
  receipt reads *The Pantera's Box Lounge* while the lounge is loaded. Three lines; a place not loaded keeps the
  row's *The Lounge*.
- **Build decision F-1 (finalize fix batch) — a report pays its resolver once**: only the report's FIRST answer (the
  lowest-numbered act, mode or resolution referring to it) tells the ledger; a report the resolver filed pays nothing.
  The fact keeps the resolving entry's number as its act, because finality (a hold, its case) is that entry's.
- **Build decision F-2 — a lift found on read reverses the act's Play** as the court's word does: `reconcile` reads the
  lifted entries' `actId` off the moderation record and runs `reversePlayOf`.
- **Build decision F-3 — an access-token act is never marked played** (`markRootPlayed` asks `getActingAgent()`), so it
  notes no presence and no clause; a law clause is counted noted for its root only once `notePresence` recorded it.
- **Build decision F-4 — `ProvenanceApi.sharesOf`/`bindingsOf` are gated to the standing ledger**
  (`FromTemplate('/platform/idea/api/standing')`); `flushPlay` to the shutdown root (`SystemRootOf('shutdown')`, run by
  `AppBootstrap.shutdown` through `runAsSystem`); unlinking is one route, `POST /auth/:provider/unlink`, for every
  provider name (the last login link still refused).
- **Build decision F-5 — the restock carriage is the duty row's** (`reward:`); the brain has no figure, and a duty
  naming none posts nothing. The sugar house's row states the 3 it used to get from the code.
- **Build decision F-7 — `/studio/` is unreleased, as `/home/` is** (owner, 2026-12-17: *"/studio/ is just /home/ but
  for groups"*): `ProvenanceLogic.sharesOf` credits nobody under either root; published work earns at its released path,
  with no new publish mechanism.
- **Build decision F-8 — the account page never shows an email** (owner, 2026-12-17): `accountLinksOf` sends a Google
  link's `displayName`, else `givenName`, else nothing (the row reads just *Google*), and drops any handle shaped like an
  address; `/auth/status`'s `links` read it.
- **Build decision F-6 — `whoSets` answers the law** (*"the law's — the Standing Act, S.1"*) for a key the law sets and
  delegates to no seat.

**≈ 70 agent hours to code-complete, 14 waves** (the requirements estimated ~13).

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `standing receipt`/`awards`/`pledges` | subcommands of the shipped view | innate, global | the ledger | `StandingApi`'s declared need | strings; no `requires:` |
| a milestone | `go` | — | B.2 | `LawCatalogue` on first `fact` | — |
| a scheduled trope | `job complete`, `job abandon`, `mod resolve`, … | — | Schedule C + the trope rows | `TropeCatalogue.closingOn`; `LawCatalogue` | — |
| moderation pay | `mod …` | the seat's grant | B.1 | on the resolution; on read | — |
| the Post's reach | `mod …` | the Post's `moderates:` | the pack's title claim; Help's path | `reachOf` at the act | — |
| draw | any command | — | A.2, A.3; `authorship.json` | `AuthorshipProjection` on first `sharesOf` | — |
| the close | `testharness close-week` | `requiresTestWorld` | — | `registerSystemSchedules` | — |
| the law refusal | `config` | the PM's seat | every `parameter` | `LawCatalogue` on first `setSetting` | — |
| a link | the account page | signed in | the provider's row; env credentials | `PassportConfig` (skips, with a warning, when a row's credentials are unset) | — |
| `bill recuse`/`delegate`/`delegates` | subcommands of the shipped view | `CitizenMixin` (as `bill`) | the body's `counts:`; its delegations | the body's floor state | `which` a string; `who` resolved in `FloorLogic` |
| a lapse | none | — | — | `expireStale` on every touch | — |

⚠ Fail-closed-and-silent risks to check by hand in W13: a schedule pin that drifted; a missing projection file; a
clause id with no provision; a `counts:` that resolves in no law; a provider row with no credentials.

---

## Acceptance-criteria coverage

| AC | waves | proved by |
|---|---|---|
| 1 the bar's author, weekly, two lines | W5, W7, W8 | drive 12; soak S1 |
| 2 moderation pay; nothing when lifted; a private seat earns Play | W2, W3, W4 | drive 8, 9, 10 |
| 3 the four tropes; nothing in one account or for an NPC | W2 | drive 4, 5; unit (a tended stranger, a task seen through and an acquaintance are unit-proved — no step asks them) |
| 4 a chosen abandon; a missed deadline; debt first; the floor untouched | W2 | drive 6, 7 |
| 5 the pledge book; no body past its ceiling | W3 | drive 9, 11 |
| 6 every line a receipt; no player, no trait | W9 | drive 12, 20 |
| 7 a number changes only in law | W0 | drive 15 |
| 8 either test fails and says which; recusal; delegation | W10 | drive 16–19 |
| 9 signing in as before; a GitLab link credits authorship | W6, W7 | drive 14, 12, 13 |
| 10 nothing said for a repeated deed | W2 | drive 4 |
| 11 restart | all | drive 22 |
| 12 the lounge's name; the bar's prices | W11, W12 | drive 1, 21 |

Unmapped: none.

---

## Test & gate strategy

**Unit:** `Law` parsing and projection; the fold's decay, debt, pledge book and replay; `StandingWeek` across a DST
change; the meter's arithmetic and its recomputation from raw facts; the schedule's every guard; `finalityOf`'s five
outcomes; `HouseCount`'s head test; `Delegations` (chains, cycles, the cap, recusal); `AccountLink`'s login and
scope merge; `gen-authorship` against a fixture repo built in a temp directory. **Arithmetic proved here, never in
the blocking drive:** a 14-day half-life over two weeks; a week boundary.

**The blocking drive** — the requirements' 22 steps:

| # | pace | staged twin / tool |
|---|---|---|
| 1–3, 11, 15, 17, 18, 20 | instant | — |
| 4, 5, 6, 21 | short | — |
| 7 | short, staged | `testharness clock-advance` past the 48-game-hour claim |
| 8 | instant, staged | a report filed in Help by a second session |
| 9, 10 | staged | `testharness sanction-clock` ends the hold; the court's verbs lift the second |
| 12 | staged | `testharness bucket-roll` then `close-week` |
| 13 | staged | `ProvenanceApi.stageSharesForTest`; a staged link |
| 14 | instant, staged | old-shape rows seeded by the harness, `move-account-links` run, then a sign-in |
| 16, 19 | staged | wire `stageStanding` for the roll |
| 22 | short (a restart) | — |

Tools this build owes: `testharness close-week`, `testharness bucket-roll`, the harness's old-shape seed for step 14.
Target wall time: under 30 minutes.

**The soak drive:** S1 a real week closes itself; S2 two weeks of fading; S3 a hold ends on its own and its pledge
mints at the next read. Staged twins: steps 12 and 9, and the fold's unit test.

**B2:** each checkpoint is made to fail once (a schedule amount zeroed; a hold still running; the projection removed;
a delegation cleared) before the record is trusted.

**Suite:** `pnpm test` at the sweep only (`tools/suite`). Mid-build: `test:near`, the packs touched (`saxonberg`,
`trade-hospitality`, `trade-farming`, `trade-mining`, `trade-shopkeeping`, `trade-drilling`, `test-fixtures`), and
each wave's gates. Other features' wire files are re-run **once**, where census 1–4 names the overlap.

---

## ⭐ Owner rulings on the revision (2026-12-16) — these override the text below where they differ

- **R-D1 → no migration.** `move-account-links.ts` and D34 are **dropped**; accounts are wiped at deploy, as
  deployment.md requires (*"nothing is ever migrated"*). Drive step 14 is now *O links GitLab on the account page (OAuth
  staged); the link shows in the one list; O's git authorship credits O* — the harness's old-shape seed is not built.
- **R-G1 → the Sergeant at Arms:** seated by **the Speakers** (the PM while there are none — the vacant-office rule); **3**
  floor-deputy seats; grant **delete, mute, eject at the character level**; reach **the floor's channels**, whose title
  moves from the executive's `/compact` claim to the legislature (a small key move, like Help's). All seats vacant.
- **R-G2 → an owed notice:** a lapse found while the claimant is away is told at their next sign-in (the court's
  owed-notice pattern): *"The run for Dave lapsed while you were away; the escrow went back to him. No harm done."*
- **R-E2 / D40 → even scaling:** past the 10% cap **every delegation is scaled down evenly** (not earliest-first); a
  followed position's conviction ramp starts at the later of the delegate's position and the delegation (accepted).
- Accepted as written: R-D2 (only Help exists), R-D4 (providers are documents), R-D5 (account links built only as far as
  this surface), 14 waves, D14 (mint on read), `labor_events` kept across the wipe, D17.

## Risks & opens

### Product gaps — back to the owner (P16; not decided here)

- **R-G1 — the Sergeant at Arms' rows need four values the requirements do not give:** who seats the Sergeant (an
  office row names `appointedBy` or `electedIn`); how many floor-deputy seats; which acts and levels a deputy's grant
  carries; and what a deputy reaches (the floor's channel `/compact/legislature/floor` is the legislature's, held by
  the executive's `/compact` claim — a deputy's organization holds no extent, so its reach is empty until one is
  named). The rows ship vacant either way; W4 cannot write them without these.
- **R-G2 — a lapse nobody is there to hear.** The transcript shows the lapse line; a claim usually lapses with the
  claimant away, and a lapse is found lazily on the next touch. Whether an absent claimant is told later (and where)
  is not on the surface. The build tells a body that is in the world and leaves the record otherwise.

### Where the plan disagrees with the requirements

- **R-D1 — the account-links migration contradicts standing repo policy.** The requirements ask that *"a player who
  signed in before the migration signs in as the same account"* (step 14, AC 9), and the slate justifies a one-time
  migration because *"accounts are not wiped nightly"*. In the code, `users` and all three profile collections are
  `reset: wipe`; `docs/deployment.md:201–204` says *"Nothing is ever migrated … no migration code of any shape"*
  and `:381–387` that in pre-alpha a reset is the whole database; commit `65a400e375` deleted every migration script.
  The plan builds D34 as the requirements ask — one idempotent script, no boot code, deleted at the sweep after the
  deploy — and step 14 as written. If the deploy drops the database anyway, D34 and step 14 are dead work (~2 h) and
  AC 9's first half is met by construction. **The owner's call; W6 is otherwise unaffected.**
- **R-D2 — *"Help and the public channels move"*:** only Help exists. The floor, the Capital House room and the law
  subjects are the legislature's; no other public chat subject ships.
- **R-D3 — 14 waves and ≈ 70 agent hours**, against *~13 waves*.
- **R-D4 — providers are documents**, not Idea rows at `/platform/idea/provider/<key>` as the account-links slate
  sketched (P10; `lint:data-ideas`).
- **R-D5 — the account-links slate is built in part:** the collection, the catalogue, generic OAuth, the move and
  GitLab. Claim proofs, per-character display, the presence and support purposes, unlink's hashed ban ids and a
  GitLab sign-in button are not on the requirements' surface and are not built.

### For the owner's eye (engineering choices that show)

- **R-E1 — the provisional meter's split** (D9), printed *provisional* on every receipt.
- **R-E2 — two delegation readings the slate does not state** (D40): a followed position's conviction ramp starts at
  the later of the delegate's position and the delegation; past the cap, the earliest delegations are the ones that
  count.
- **R-E3 — pay for a hold that simply ends is minted when somebody next reads** the pledge book, the holder's ledger
  or the week's close — never by a timer (soak S3).
- **R-E4 — `labor_events` is kept** from now on, so the raw facts survive the nightly reset.
- **R-E5 — the hiring tests' subject moves to a fixture business**: after the studio's seat is deleted no live seat
  is both waged and members-only.

### Engineering risks

- **R1 — the proxy's hot path** (W8): one boolean on a record already in hand; benched. Fallback:
  `ProxyApi.registerInterceptor` for flagged classes only.
- **R2 — the fold warms from the whole ledger**; Play writes up to ~35 lines an account a week. A compaction of fully
  decayed lines is a deferred seam.
- **R3 — kept records, wiped accounts.** With the nightly reset on, identity-keyed lines, bucket rows and delegation
  rows outlive their accounts. Unchanged in kind from shipped merit awards; releases-slate's open item 4.
- **R4 — W6 is the widest change in the build** (≈33 source files, 22 unit files, the test seam under 13 wire files).
  It lands in one wave on purpose (two shapes at once would be a shim); its regression is seven wire files.
- **R5 — an open bucket lost to a crash** (at most 10 minutes an account).
- **R6 — boot order of the provider catalogue against strategy registration** (D32).
- **R7 — merge risk in `NarrativeLogic.fire`** with `build/species` and `build/money-sweep`: W2's change is one call
  after `repetitionFactor`; merge master before W2 and before W13.
- **R8 — `FloorLogic`** (2,606 lines) takes recusal, the stamp and delegation; the arithmetic stays in value classes
  so the logic gains orchestration only.
- **R9 — the Standing and Votes Acts are a large diff of received law**; W0 lands them whole so later waves cite
  stable ids.

### Deploy notes (recorded for releases-slate's open item; the pipeline is live-ops')

1. Run `pnpm gen:authorship` at every update, before the restart (first run ≈ 6,400 files; cached after). An image
   build runs it where there is no `.git`.
2. Key moves need the installed content and pack records reset once: the lounge's pack id, Help's path and pack.
3. `move-account-links.ts`, once — or nothing, if the database is dropped (R-D1).
4. New environment: `GITLAB_CLIENT_ID`, `GITLAB_CLIENT_SECRET`, `GITLAB_CALLBACK_URL`.
5. Dropped collections: `consumer_events`, `consumer`, `labor`, the three profile collections. `labor_events` changes
   shape and reset rule.
6. A law change is a content change: the law's numbers go live with the law.

### Stop and ask, rather than guess

A worktree hazard; R-G1's four values when W4 reaches them (build the Post and the studio first; leave the Sergeant's
rows for last); the GitLab OAuth application's credentials are staged in the drive and are not a stop.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| a term that makes a deadline bind; gifts, the `job` rework, boards, executive bounties (their Make a pledge) | `lapseClaim`; `fact`'s trigger list; a pledging body's clause | agreement-slate — the agreements build |
| *the Gift*, *Standing a Round* on the schedule | Schedule C; the matcher grammar | agreement-slate; tropes-slate § 6a |
| the meter in full | the bucket's raw facts; `meter:` in Schedule A | metering-slate |
| recency weighting, the creator's floor | `gen-authorship.ts` | metering-slate |
| binding code to law in full | `LawClause`, `lint:laws` | labor-standing-slate § 9c |
| field-level shares for content authored in the game | `ProvenanceApi.sharesOf` | provenance-slate |
| the recusal threshold from ratification; the backtest | D39's stake | labor-standing-slate § 9c *Conflict rules* |
| bill types narrowing a delegation | a delegation row's `house` | delegation-slate |
| claim proofs, per-character display, presence and support links, account merge | `AccountLink.proof`, the provider rows | account-links-slate |
| the thanks beat | the beat vocabulary, Schedule C | build #8 |
| pay for juries and clerks; codification and fix bounties | `StandingFactKind` | labor-standing-slate § 9c |
| ledger compaction | the fold's warm | standing-ledger.md § Pitfalls at the sweep |

---

## Critical files

1. `docs/requirements/standing-make-play-requirements.md`, then this plan's § Risks & opens.
2. `docs/subsystems/standing-ledger.md`, `influence.md`, `narrative.md`, `provenance.md`, `votes.md`, `floor.md`,
   `moderation.md`, `court.md`, `contract.md`, `connection.md`, `app-settings.md`.
3. `packages/server/src/mud/platform/idea/api/StandingLogic.ts`, `…/standings/LedgerStandings.ts`,
   `lib/standing/StandingLine.ts`, `api/standing.ts`.
4. `packages/content/compact-law/content/kinds/law.yaml`, `…/law/{standing-act,votes-act,offices-act}.yaml`.
5. `packages/server/src/mud/platform/idea/api/NarrativeLogic.ts`, `lib/narrative/{Trope,Beat}.ts`,
   `lib/moderation/{ModerationEvent,ModerationNode}.ts`.
6. `packages/server/src/mud/api/{execution-context,security,proxy}.ts`; `lib/command/CommandGiver.ts` near :1373.
7. `packages/server/src/mud/platform/idea/api/{LaborLogic,ConsumerLogic,AppLogic,ModerationLogic,CourtLogic,ContractLogic,FloorLogic,VoteLogic}.ts`;
   `lib/vote/HouseCount.ts`; `lib/governance/{Body,BillLedger}.ts`; `platform/idea/catalogue/BodyCatalogue.ts`.
8. `packages/server/src/backend/Application.ts` (:465–855), `packages/server/src/services/auth/{PassportConfig,AuthRoutes,TestAuthRoutes}.ts`,
   `backend/TestHooks.ts`, `lib/identity/*.ts`.
9. `packages/server/scripts/{gen-schema,pack-roots,check-tropes}.ts`; `deploy/dev/update.sh`; `docs/deployment.md` :195–210, :365–390.

---

## Time to merge (updated 2026-12-16, revision 2)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| the owner's read: R-G1, R-G2, R-D1 | — | — | R-G1 blocks one part of W4 only; nothing blocks W0–W3 |
| W0–W12 | — | ≈ 66 h | none measured — first build of this shape |
| W13 drive + walk | code-complete | ≈ 4 h + fixes | none measured |
| review | MR open at code-complete | owner's | — |
| `lint:family` · suite · sweep | review done | 10 · 45 min · 2 h | other builds' recent runs |

→ ≈ 70 agent hours to the MR · risks: W6's regression finding a missed reader (+2–4 h); the proxy bench failing
(+3 h); a sibling landing in `NarrativeLogic` or `FloorLogic` (a merge).

- `master 9fec6d9886..efee4bb974`: brings the money sweep !887 (per-house opening advance, one coin `CashMixin` at ⊙0.01, `settle … any`, payroll to the roster, the contract's order D3, `PersistableApi.retire`) · 12 conflicts, the contract lapse kept on master's claim-before-move order; Dave's Bar's advance re-derived on the rebalance (1700 → 170) · drive: 22/22 green (19b skipped), 803 s, fresh DB, port 2019 · suite: re-runs at /finalize
- `master efee4bb974..86db7d5e61`: brings the #352 hotfix (inbound commands queue per socket, never per account —
  `ConnectionLogic`), the public-calendar design, the money-sweep retro, the go-live path audit and the mixin-order
  measure (docs) · 1 conflict (go-live-slate's build list: this build's #7 kept, master's settings-by-path and #247
  added to it; master's #8–#10 with #7's moved *Help read by the helped*) · drive: touched (every wire command rides
  the inbound queue) — re-run on this merge, below · suite: re-runs at /finalize
- `master 86db7d5e61..3461139770`: brings the Ministry of Engineering (Offices Act S.9) and the decision to move the six
  flat executive organizations under `/compact/executive/` (design only — the move rides build-3's paths build) · 1 conflict
  (`offices-act.yaml`: master took S.9, so the Sergeant at Arms is renumbered **S.10** — the office row's `createdBy`, the
  organization row comment, the LawCatalogue/OfficeRegistry/moderators-guild tests and the subsystem docs follow);
  `gen:laws` 5/5 unchanged · no path moved yet, so this branch's `/compact/constabulary`·`/compact/treasury` references
  stay and go with the paths build's sweep · drive: re-run at the finalize fix batch · suite: re-runs at /finalize

## Drive record

*(appended at build time)*

- **W8 — the probe's candidates (D27).** Kept: `money-act/2.1` (on `BankingLogic.settle`) and `newton-cooling/1.1` (on
  `ThermalMixin.getTemperature`). **Swapped:** `votes-act/4.1` → `votes-act/4.4` (the double majority is W10's; its
  test could not pass at W8 — W10 should add a 4.1 binding where heads are counted, and its clause test); a
  `moderation/<id>` provision → `standing-act/B.1` (no Moderation Act provision says when a hold is final). Each clause
  test passes and names its binding (`law-verification.json`); each was made to fail once — a binding edited
  (`lint:laws`: *the binding changed since its test last passed*) and a decorator removed (the clause test: *ran none
  of its bindings*).

- **W13 — the drive (2026-12-17, `packages/wire/tests/standing-make-play.dirty.wire.test.ts`, `WIRE_PORT=2019`, a
  dropped database before every full run).** Seven full runs; **21/22 requirement steps green** on the final source
  (run 7: 22 tests passed, 19b skipped — 464 s with the boot; the drive alone ≈ 7 min). Step 19 is partial: the cap's
  scaling is proved by the count (yea 1,468 against an unscaled 2,800), the *saying* is the W10 product gap.
  **Walk 3/3** (`e2e/tests/standing-make-play-walk.spec.ts`, Chromium, 16 s): account links one list with *Link
  GitLab*, the receipt card, the bill card's Labor House rows.
- **Defects found and fixed:** (1) the world did not boot — `StandingApi`'s need called the logic's `recompute` from
  `StuffApi.ready`'s frame, which W7's gate refuses (`d6a14dac6b`); (2) `look` read *"the Pantera's Box Lounge"* — the
  row was `register: definite` (AC 12; two wiki guides too) (`459fa45e99`); (3) every recusal's stake read 0% — the
  close writes its lines a second into the NEXT calendar week, and the stake summed the calendar's previous one
  (`85e1791be0`); (4) the reversal refusals printed bare numbers
  (*"Line #7 … by #26"*) where the ledger prints `#f-0007` (`8861156ae1`), whose row then used fact kind `string`
  and stopped the platform pack installing — caught by the next boot (`a51d81c603`); test-side:
  harness: `lint:wire-content` and the drives earlier waves edited but never ran (`79ec85e67a`, `2f0d2df9d4`).
- **B2 — every checkpoint made to fail.** Two broken runs: lounge `register: definite` (step 1 red), Dave's Bar
  milestone 2 → 3 (step 2), the Word Kept 3 → 1 (step 4), Keeping the Peace 3 → 2 (step 8), B.1 20 → 21 (step 9),
  the merit ceiling 2000 → 1900 (step 11), `authorship.json` removed (step 12, and 14's credit), the Votes Act 4.1
  method → by standing (step 16), a pint 3 → 4 (step 21); 15 (terms), 17 (stake) and 20 went red with them.
  ⚠ A milestone's `once: false` could NOT make step 2's *"out and in again — nothing"* red: a milestone fires on a
  NEW `walked` claim, so the flag is structurally redundant there. Steps 5, 13, 18, 22 were not broken on purpose
  (5 and 22 compare figures before/after; 13 and 18 assert sentences the product composes from the staged state).
- **Other wire files re-run (each alone, on a dropped database):** green — `agent-rows` 11/11,
  `agent-rows-content` 6/6, `db-performance` 9/9 (+3 skipped; 2b's bound fixed: a roll keeps every open bucket),
  `moderation-go-live` 24/24, `alpha-places` 12/12, `hiring` 19/19, `privacy-holes` 14/14, `court` 18/18 (each of
  the last three after test-side fixes committed here). **Red, not this build's:** `capital-faucet` 14/15 — step 12's
  `/auth/test-capital-count` is refused by `AccessApi.asWorld`'s ApiOnly gate (neither `TestHooks.capitalCount` nor
  `access.ts` is touched by this branch, which is 0 behind master); `front-page-sources` 9/11 — steps 5–6: the
  founder's FIRST character is not the PM once the Compact character moved (W4 kept the appointer predicate's
  semantics; the ordering assertion predates it); `floor-bodies` 12/13 and the first batch — a restart dies in boot on
  `ThermalMixin.setThermalClockStamp: … got -19.38` (a cash-and-carry's stored stamp ahead of the restored world
  clock; nothing thermal or clock is touched by this branch); `eternal-city` 10/19 and `economic-bootstrap` 3/14 —
  a newcomer with no account cannot pay, the bar keeper's restock posts *"There's no job board here"*, and Dave's
  run's flakes (unproven as pre-existing: W11 changed the restock's numbers, not its posting); `broadcast` 20/22
  (OBS / ticker lines) and `stream-arrival` 8/9 (`apps install rodney on phone`) — not standing surfaces.
  **Not run:** `capital-month.soak`, `sugar.soak`, `moderation-go-live.soak` (soak lane).
- **No `.suite/drive-green`**: step 19 is not fully green.
- **Review — the floor lines, the restock reward, receipt names (2026-12-17, after the `efee4bb974..86db7d5e61`
  merge; `WIRE_PORT=2019`, a dropped database before every run).** Four runs. Run 1: 20/23 — the content receipt
  died on `StuffApi.findByTemplatePath` (a singleton read; a kind's path such as an exit row has hundreds — fixed:
  `findAllByTemplatePath`, one and a `Place`), and 19b's house-line check read the Consumer House's count as
  Labor's (test-side, fixed: each house against its own block). Run 2: the test file did not transform (a
  shadowed name; fixed). Run 3: 22/23 — step 6's broken word wrote no debt line at all (the ledger has none for A;
  nothing in this batch touches the abandon path, and run 1 and run 4 wrote it on the same code) — intermittent,
  not diagnosed here. **Run 4: 23/23 — all 22 steps and 19b green** (794 s with the boot): the cap line (*… carries
  more than 10% of the house's standing, so each delegation … carries counts at 19%.*), `bill delegates` both ways,
  `--clear`, the unknown name, the Consumer House's line *· fails by standing* matching its count, and the content
  receipt naming *The Pantera's Box Lounge*. **Walk 3/3** (Chromium, 50 s, test world on 2010 + vite 5173).
  test:near beside it: 9,659 passed, 2 failed — `mql-subscription.wake-matrix` (a 10 s `waitFor` on thirty room
  cards; red alone too, on a box at load 8+; no file of this batch is near it — not proved on the merge base).
- **The three red re-runs, diagnosed (2026-12-17) — none is this branch's; no code changed.**
  `eternal-city` (clean run 15/19; the 10/19 run lost 12a to a dialogue flake, *"Remy is busy with someone else"*,
  and cascaded) and `economic-bootstrap` (3/14: 4a, 4b, 5 green) match **master `aff2e211bf` step for step** —
  measured by money-sweep W9 on fresh worlds (eternal-city 15/19, the same four red: 10, 11, 12c, 12d;
  economic-bootstrap 3/14, the same steps) and filed as #343: NPCs who are cold do not work (the farm hand at the
  baths → economic-bootstrap 2, cascading 3, 6–12; the Market Street carter shivering → eternal-city 10, 11),
  `put keg in truck` declined (12c, 12d follows). Step 1's *"no coin"* is a stale read: the Note IS issued and
  disbursed on this branch (`bank_ledger`: `arrival` withdraw of 20 after the `perpetual` mint) — the test's
  `[keyword.coin]` read is what !887 replaces with a read by value. !887 (build/money-sweep) fixes the money and
  test-side halves and is unmerged. The branch touches none of those paths (`fends`, `hauls`, the truck, char-gen,
  `issueNote`/`disburse`); W11's restock and ParLine changes are amounts, not posting. *"There's no job board
  here"* is not from these files at all: it is Dave's own restock in this drive's testbed world (no board in its
  bar), which W13-1 routes around. `front-page-sources` 9/11 is a stale drive since archive W1 (`3640522853`,
  2026-12-06): step 5 has the founder's FIRST character assign the Archivist after step 3 made the SECOND the
  Compact character (and so the Prime Minister); master's `appointerRefusal` already answered `office-not-appointer`
  before the Compact-character check — the run's received reason, exactly. W4 kept that order; step 6 cascades.
  Test-side fix for its owner: step 5–6's `office assign`/`vacate` from `founder1`.

- **Finalize fix batch (2026-12-17, `81a1538cd9`, `WIRE_PORT=2019`, a dropped database).** One run: **22/22 requirement
  steps green** (23 tests incl. 19b, 9 min 19 s with the boot). **Walk 3/3** (one spec, 1.5 min). The restock fare ruling
  (reward + the TPA round trip) is NOT in this run — returned to the orchestrator as a design gap.
