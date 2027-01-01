# Collection survey — shape, owner, privacy, derivability

> **Maturity:** survey · 2026-12-05 — ⚠ a snapshot: build/standing (!890) since retired `consumer_events`, `consumer`,
> `labor` and the three profile collections (→ `account_links`); `labor_events` is reshaped and kept

This is the factual input to [data-and-backups-slate](./data-and-backups-slate.md) § 1 (the five shapes), § 8 (the
federated Record) and § 9 (collections to revisit). It covers all **55** collections: one schema doc each under
`packages/server/src/schema/`. For each one it records the shape, whose rows they are, what is public and where that is
enforced, what the rows point at, whether the state is explained by a ledgered act, who writes it and how often, how it
grows, and its reset rule today. **It reports facts and flags questions. It decides nothing.** Each claim was read from
the code; anything not traced is marked *(unverified)*. Paths are relative to `packages/server/src/mud/` unless they
start `packages/` or `docs/`.

## Summary

| collection | shape | whose | public / private (short) | growth | reset |
|---|---|---|---|---|---|
| account_addresses | **mixed**: state (signin) + ledger (ban) | `userId` | SECRET raw IPs; no Api returns a row | signin row overwritten; ban rows grow | keep |
| accountability_events | ledger (writes best-effort) | several per row: victim, killer, initiator, witnesses | institution view is public by name; no per-person read | unbounded | wipe |
| app_settings | state (one row) | collective; seat per key in code | `config` (PM only) | 1 row | keep |
| authoring_events | ledger | `author`, ⚠ a lineage templatePath | ungated reads | unbounded | wipe |
| ballots | state (upsert; deleted at close) | `voter` = `account:<userId>` | secret only in the projection; the row names voter + answer | bounded | keep |
| bank_accounts | **mixed**: fold (balance) + state (registry) | `owner` | `accountsOf` owner-scoped; by-id reads not | bounded | wipe |
| bank_ledger | ledger | `fromParty`/`toParty` | statement own-only in the verb; `entriesFor` ungated | unbounded | wipe |
| bank_supply | fold ✔ rebuildable | collective | public headline | bounded | wipe |
| beliefs | state, no ledger | `viewerId`, about `referent` | engine-only; rows *about* a person held by others | viewers × referents | wipe |
| blueprints | fold (cache of code + documents) | none | Studio | bounded | wipe |
| channels | state | none on row; via `subject` | audience-filtered listing; no message bodies stored | bounded | wipe |
| chattel | state (meant as fold; not fully) | `owner` | engine-only | live goods | wipe |
| chattel_events | ledger | `from`/`to`/`actor` | no production reader | unbounded, hot | wipe |
| chronicles | ledger (+ seeded `claim` rows) | `owner` | verb self-only; method doc says public | unbounded | wipe |
| content | **mixed by row**: content (`sourcePack`) + state | via `parcels` title over `path` | open read (`cat`/`ls`); title-gated writes | bounded by authoring | keep |
| contract_events | ledger | `actor`/`counterparty` | `eventsFor` ungated | unbounded | wipe |
| contracts | state (+ unledgered accruals) | `issuer`/`claimant`/`holder` | `contractById` ungated | unbounded | wipe |
| court_cases | state (mutated; partly mirrored to moderation) | `respondentKey` + moderator | projection only (G3/G4) | unbounded | keep |
| descriptor_banks | content | the arcana pack | via item appearance | fixed | keep |
| diagnostics | ephemeral (7-day TTL) | `author` / path / pack channel | extent-gated; compile rows open to all | TTL-bounded | wipe |
| disposition_events | ledger | `owner` | `traits` verb (self-only unverified) | unbounded | wipe |
| documents | **mixed by kind and row**: content + state + ledger-like | `owner` + title over `path` (`/home/<key>/`) | ⚠ `DocumentApi.read` ungated; `cat` reads any path | unbounded | keep |
| forum_boards | state | the subject's owner | subject audience | bounded | wipe |
| forum_entries | state (the record; not a fold) | `author` | audience checked on writes only | unbounded | wipe |
| forum_events | ledger | `actor` | gate unverified; keeps edited-away text | unbounded | wipe |
| forum_subjects | **mixed by row**: content (`sourcePack`) + state | `owner` | `groupRef` audience | bounded-ish | wipe |
| forum_votes | state (toggle-off deletes) | `voter` | counts only (unverified) | entries × voters | wipe |
| google_profiles | state | provider id, via `users` | SECRET email, `rawProfile`, encrypted token | 1 per identity | wipe |
| groups | state, no ledger | `owner`, `memberIds` | via GroupApi; holds wizard grants | bounded | wipe |
| hires | state (lifecycle in place) | `applicant` (+ `authorityKey`) | applicant + that job's authority, in queries | unbounded | keep |
| holder_snapshots | state | `owner` (avatar identity path, room/unit key) | engine-only; holds others' DMs, contacts | 1 per host, rewritten | wipe |
| kick_profiles | state | provider id, via `users` | SECRET email, `rawProfile`, encrypted tokens | 1 per identity | wipe |
| location_graph | fold (except `origin: copy` nodes) | none | ⛔ never to a client | bounded | keep |
| media_assets | state that behaves like content (not in git) | none | not reachable from play | 1 per image | keep |
| moderation_events | ledger | `subjectKey` + `playerId`; moderator | three reads: public log (no person), own, seat's reach | unbounded | keep |
| office_holders | state, ⚠ no ledger | `holderId` (bare playerId) | public roster | ≤ 1 per office | wipe |
| pack_installs | state (doc calls it a ledger) | collective; `principal` ⚠ templatePath | installer only | 1 per pack, large | keep |
| parcel_events | ledger (incomplete) | `from`/`to`; `actor` ⚠ templatePath | no production reader | unbounded, slow | wipe |
| parcels | **mixed**: content (pack titles) + state | `owner` + `grants[].holder` | engine-wide | bounded by extents | wipe (re-granted) |
| participation | fold (+ a setting) | `subject` | public read | bounded | wipe |
| consumer_events | ledger (bucket-deduped) | `subject` | `eventsFor` ungated | unbounded | wipe |
| parties | state, no ledger | founder/captain/members | no read gate seen (unverified) | bounded | wipe |
| player_frames | ephemeral (window of 2,000) | `owner` (playerId) | owner-only, by context; rows are others' speech | capped | wipe |
| positions | state, no ledger (dormant) | `subject` | ungated | bounded | wipe |
| producer | fold (+ a setting) | `subject` | public read | bounded | wipe |
| producer_events | ledger (deduped) | `author` + `actor` | `eventsFor` ungated: who visited whose zone | unbounded | wipe |
| renown | fold (+ settings + emote content) | `subject` × `scope` | public read | bounded | wipe |
| renown_events | ledger (+ seeded rows) | `subject` + `source` | `eventsFor` ungated: who heard whom | unbounded | wipe |
| transcripts | ledger (+ seeded `claim` rows) | `owner` | self-only in one verb; engine reads any | unbounded, hot | wipe |
| twitch_profiles | state | provider id, via `users` | SECRET email, `rawProfile`, encrypted tokens | 1 per identity | wipe |
| users | state | the row is the account | private; no play read | 1 per account | wipe |
| votes | state (totals written at close) | opener/host; `about` | tallies hidden while open per vote | unbounded | keep |
| wiki | state (pack pages unstamped) | `createdBy`/`updatedBy` | any signed-in player | grows | wipe |
| wiki_revisions | ledger (except `purgePage`) | `author` | gate unverified | unbounded, full body per row | wipe |
| world_state | state (one row) | collective | internal | 1 row | keep |

**Shape counts** (primary shape; the slate's first pass is § 1): **ledger 15** · **fold 6** · **state 25** · **mixed 6**
(`account_addresses`, `bank_accounts`, `content`, `documents`, `forum_subjects`, `parcels`) · **content 1**
(`descriptor_banks`) · **ephemeral 2**. Reset today: 14 `keep`, 41 `wipe`.

## Identity and accounts

### users
- **Shape:** state. Created in `backend/Application.ts:598`. Mutated by `playerIds.push` at enroll
  (`platform/idea/cmd/charactergen/EmbodyController.ts:717`), `setCompactCharacter` (`platform/idea/api/CompactLogic.ts:230`)
  and provider linking (`Application.ts:732,779`).
- **Whose:** the row is the account (`_id`); `playerIds[]`, `compactPlayerId`, three `*ProfileId`s (`lib/identity/User.ts:39-109`).
- **Public/private:** private; no game read returns it. No secrets of its own, but it is the key to the profile rows.
- **References:** → the three profile collections; `playerIds` → `holder_snapshots` owners. Pointed at by
  `moderation_events.subjectKey`, `account_addresses.userId`, `ballots.voter`, `court_cases.respondentKey`.
- **Derivability:** ⚠ choosing the Compact character (the account's one vote) is logged only by `console.info`
  (`CompactLogic.ts:230-236`).
- **Writers:** signup, link, enroll, Compact choice; one indexed read per sign-in. **Growth:** per account. **Reset:** wipe.

### google_profiles · twitch_profiles · kick_profiles
- **Shape:** state, upserted at every login (`Application.ts:476-567`); tokens rewritten on refresh
  (`lib/identity/TwitchProfile.ts:118`, `KickProfile.ts:122`).
- **Whose:** the provider's stable id (`googleId`, `twitchUserId`, `kickUserId`), reached from `users`.
- **Public/private:** ⚠ **secrets**: email on all three; `rawProfile` (the provider's full profile JSON, stored as
  received, `Application.ts:491,530,561`); OAuth tokens encrypted AES-256-GCM under `TOKEN_ENC_KEY` from SSM
  (`EncryptedStringMarshaller.ts:12`; `docs/deployment.md:105`). Readers: the auth code, `StreamLogic`, `ModerationLogic`,
  `OfficeRegistry`, the Twitch relay. No play read.
- **References:** none outward. **Derivability:** n/a (provider data).
- **Writers:** one upsert per sign-in plus each token refresh. **Growth:** per identity. **Reset:** wipe.

### account_addresses
- **Shape:** **mixed.** `signup` written once; `signin` overwritten every login; `ban` rows appended by a network ban
  and never edited (`platform/idea/api/ModerationLogic.ts:1400-1432`).
- **Whose:** `userId`; a ban row's `entry` → `moderation_events.n` (`lib/moderation/AccountAddress.ts:27-41`).
- **Public/private:** ⚠ **raw IP addresses in plain text.** Schema: *"No seat holder ever sees an address… nothing in
  the game returns a row."* True only because no read path exists; the sole reader is `signupRefusalImpl`
  (`ModerationLogic.ts:1441`).
- **Derivability:** each ban row is explained by its moderation act.
- **Writers:** a find + save per sign-in and signup (`Application.ts:301,600`). **Growth:** ≤ 2 per account + bans. **Reset:** keep.

### moderation_events
- **Shape:** ledger. The single writer `append` inserts only (`ModerationLogic.ts:429-437`); a correction is an
  `amend` row with `refers`. Live restrictions are a fold rebuilt from it (`warmImpl`, `:460-465`) — ✔ rebuildable alone.
- **Whose:** `subjectKey` (`account:<users._id>` or a guest principal, `:226-245`, `:1177`), `playerId`; moderator
  `actorPlayerId`; place `node`.
- **Public/private:** three reads in code: the public log (`logRowOf`/`logOf`, `:2050-2140`) emits seat, rule, node,
  act, duration — never `subjectKey`, `playerId`, `actorPlayerId`, `note`, `evidence`; the person's own entries; a seat's
  reach. ⚠ **Shared data:** `evidence[].body` copies reported lines, usually other people's speech
  (`lib/moderation/ModerationEvent.ts:74-79`); `held.commandText`; `note` is moderator free text.
- **References:** `users._id` (inside `subjectKey`), playerIds, node paths, `refers` → `n`, `court.case` →
  `court_cases`, `line.commandId`/`relayId` → `player_frames`.
- **Writers:** one row per act, report or automod flag. **Growth:** unbounded, no retention. **Reset:** keep — while
  `users` is wiped (Finding 1).

## Platform singletons and operations

### app_settings
- **Shape:** state, one row `values: Record<string,string>` (`lib/config/AppSettings.ts:3572-3640`).
- **Whose:** collective; per key a tier in code (710 keys `B` = Prime Minister's `config`; 9 `C:<seat>`: 6 Minister of
  Finance, 3 Central Bank Governor).
- **Public/private:** `config` list/show gated by `requiresPrimeMinister`. Holds automod thresholds.
- **Derivability:** ⚠ gap. `AppLogic.setSetting` (`platform/idea/api/AppLogic.ts:102-133`) writes no ledger row. Tier B
  `config` leaves no record (`ConfigSetController.ts:25-51`); Tier C leaves a prose chronicle deed only if the actor is a
  Persona (`BankingControllerBase.ts:99-105`); `mod dial` writes a `tune` row in `moderation_events`; packs write settings
  silently (`PackLogic.ts:2902,4368`). `config` also saves unknown keys (`ConfigSetController.ts:46-48`), against the
  schema's rule.
- **Writers:** rare; reads through a warm copy. **Growth:** 1 row. **Reset:** keep.

### world_state
- **Shape:** state; one-row clock checkpoint (`lib/time/WorldClockState.ts:29-42`).
- **Derivability:** `setScale` (`WorldClockRegistry.ts:193`) changes a dial with no recorded act (callers unverified).
- **Writers:** every 5 min and at shutdown (`WorldClockRegistry.ts:644-663`). **Growth:** 1 row. **Reset:** keep.

### diagnostics
- **Shape:** ephemeral; TTL index of 7 days (`platform/idea/api/DiagnosticLogic.ts:46`); a compile replaces the prior
  row for `{path, versionId}` (`:147`).
- **Whose:** `author` (via `ProvenanceApi.authorOf`), `path`, or `pack.<id>` channel.
- **Public/private:** `list` (`:397-443`): rows under an extent you hold, pack channels you maintain, and compile rows
  open to every signed-in avatar (`:414`, deliberate per wizard-axis D14).
- **Writers:** per runtime error, compile, reconcile; bursty. **Reset:** wipe.

### player_frames
- **Shape:** ephemeral rolling window. Buffered in `RecordLogic`, flushed by `saveMany` every 1,000 ms
  (`platform/idea/api/RecordLogic.ts:37,303-330,363`); lazily evicted to 2,000 per owner (`:34,341-355`). `retract`
  rewrites `body` across every owner's copy (`:99-120`).
- **Whose:** `owner` (playerId; `lib/character/Avatar.ts:1841`); guests skipped.
- **Public/private:** owner-only — *"There is no read on this face that takes an owner"* (`api/record.ts:21-22`).
  ⚠ **Shared data by nature:** each row is something said *to* this player, often by someone else, copied per recipient.
- **References:** `commandId`/`relayId` link a line's copies and `moderation_events.line`.
- **Writers:** the highest-volume collection, one row per delivered frame per recipient, batched. **Growth:** ≤ ~2,000
  per player (~0.6 MB). **Reset:** wipe.

### pack_installs
- **Shape:** state, though its schema doc says "ledger": one row per `packId`, rewritten by `saveRecord`
  (`platform/idea/api/PackLogic.ts:2416-2423`). `rows` holds a hash **and the full text** of every row the pack installed
  (`api/pack.ts:243-272`).
- **Whose:** collective. `principal` = `principalOf()` → `getTemplatePath()` (`PackLogic.ts:2426-2431`) — the
  shared-lineage antipattern for a person key.
- **References:** every pack row's path in `content` / `documents` / `wiki` / forums.
- **Derivability:** mostly from git; operator divergence history is not recoverable.
- **Writers:** boot reconcile and pack apply. **Growth:** 1 per pack, large (unmeasured). **Reset:** keep.

## Money

### bank_ledger
- **Shape:** ledger. Only `BankingApi.postTransaction` writes, one `save()` per leg
  (`platform/idea/api/BankingLogic.ts:~2440-2475`); schema: *"a correction is a new pair of legs, never an edit."*
- **Whose:** `fromParty`/`toParty` per leg, stamped by `partyOf()` (`:168`) from the account index's `owner` (identity
  path for a person, `:155`); `''` for sentinel/escrow.
- **Public/private:** `bank statement` shows only your own account (banking.md:448). `BankingApi.entriesFor(accountId)`
  (`api/banking.ts:422`) has no owner check (class default `PUBLIC_FALLBACK`, `api/security.ts:549`). `memo` is caller
  text; `heldBefore` exposes the payer's balance at each posting.
- **References:** `bank_accounts.accountId`, party paths, `contract:<id>` escrow → `contracts`, `actId`/`causeId`, `txId`.
- **Derivability:** source. ⚠ Physical cash is outside it: a logged-out player's coin lives in `holder_snapshots`
  (banking.md ~444).
- **Writers:** synchronous; each leg adds a `bank_accounts` find + save (`applyDelta`, `~:2515`). db-performance-slate
  § 4 hot callers: payroll/roster (`EmploymentLogic`) and consignment (`ShelfConsignController`).
- **Growth:** unbounded, no retention. **Reset:** wipe (sandbox: stamp).

### bank_accounts
- **Shape:** **mixed.** `balance` is a fold; the row is also the account registry (`owner`, `bank`, `corpoKey`,
  `isPrimary`, `isActive`, `currency`; `lib/banking/AccountBalance.ts:51-59`). Accounts are created at 0 with no ledger
  leg (`BankingLogic.ts:264-296`, `403-414`, escrow `1755-1764`); a boot migration rewrites `bank` in place (`:1922-1960`).
- **Public/private:** `accountsOf()` scoped to the acting owner; by-id lookups not.
- **Derivability:** only per account: `rebuildBalanceImpl(accountId)` (`:2628`). No whole-collection refold; registry
  fields and never-used accounts leave no ledger trace.
- **Writers:** find + save per leg; warmed whole at boot; escrow rows deleted at contract close. **Growth:** bounded. **Reset:** wipe.

### bank_supply
- **Shape:** fold. ✔ `recomputeSupplyImpl` (`BankingLogic.ts:2639-2678`) rebuilds from mint/drain legs alone.
- **Whose:** collective. **Public/private:** `moneySupply` public; `reserve supply` governor-gated.
- **Writers:** per mint/drain. **Growth:** bounded — schema says one row, code keeps one per currency (`:2575,2643`). **Reset:** wipe.

### contracts
- **Shape:** state, plus counters with no event behind them. The watch sweep writes `watchSeenSec`/`watchedSec` on every
  claimed contract every 30 s (`platform/idea/api/ContractLogic.ts:285-301`; `WatchWarden.ts:45`); loan interest
  compounds into `owedMinor`/`owedStampS` on every touch (`ContractLogic.ts:1205-1213`).
- **Whose:** `issuer`, `claimant`, `holder`; accounts `issuerAccountId`, `escrowAccountId` (`lib/employment/ContractRecord.ts:66-90`).
  Kinds: gig, loan, note, unclaimed, arrears.
- **Public/private:** gig board public. `ContractApi.contractById` / `eventsFor` carry no `@CallSecurity`
  (`api/contract.ts:231-240`); only arrears methods are gated (`:310-330`). Whether verbs filter by reader is unverified.
- **References:** `bank_accounts`, `bank_ledger` (via events' `txId`), `contract_events`, place paths; mirrored as
  `instrument` documents in `documents`.
- **Derivability:** transitions explained by `contract_events`; `watchedSec` and `owedMinor` are not.
- **Writers:** ContractLogic; the sweep writes every claimed row every 30 s; read by trade-haulage. **Growth:** unbounded. **Reset:** wipe.

### contract_events
- **Shape:** ledger, insert-only via `appendEvent` (`ContractLogic.ts:146-167`), with `actId`/`causeId`.
- **Whose:** `actor`, `counterparty`. **Public/private:** `eventsFor` ungated (`api/contract.ts:238`).
- **References:** `contracts`, `bank_ledger` (`txId`). **Writers:** one per lifecycle transition. **Growth:** unbounded. **Reset:** wipe.

## Standing

### renown_events
- **Shape:** ledger (inserts only, `platform/idea/api/RenownLogic.ts:108,544`), **plus seeded rows from content**:
  authored NPC reputations via `Cast.ts:241` → `seedToImpl` (`:501-547`, `signal:{seeded:true}`); the test harness also
  appends (`TestHarnessLogic.ts:488`).
- **Whose:** `subject` (about) and `source` (for reception rows, the listener).
- **Public/private:** ⚠ a reception row records which listener heard which act. The code calls the live signal *"a
  who-heard-what snooping channel"* and locks the bus (`:747-752`), but the rows are readable through ungated
  `RenownApi.eventsFor` (`api/renown.ts:74`). Reaction rows keep free-text `customText`.
- **References:** subject/source ids — ⚠ falls back to a per-connection `stuffId` with no identity (`:84`); group refs, locality.
- **Writers:** per emote reaction; per comm receipt per (speaker, listener) per 300 game-s (`:208`) — a `say` in a crowd
  writes up to one row per listener. **Growth:** unbounded. **Reset:** wipe.

### renown
- **Shape:** fold via `recomputeImpl` (`RenownLogic.ts:573-631`), 60 s pass, chunked `saveMany`.
- **Derivability:** ⚠ **not from the ledger alone**: *"Reads ONLY the renown log + AppSettings + the emote catalogue"*
  (`:567-569`) — half-lives and weights from `app_settings` (`:311-346`), emote valence from content (`:358`), decayed to now.
- **Public/private:** `renownOf` public (`api/renown.ts:123`). **Growth:** subjects × scopes. **Reset:** wipe.

### consumer_events / participation
- **Events:** ledger, deduped per `{subject, bucket}` (10-min) by find-or-skip (`platform/idea/api/ConsumerLogic.ts:160-191`);
  `subject` = identity path. Fires on private commands too (DMs, whispers), storing only the bucket (consumer.md:45).
  `ConsumerApi.eventsFor` ungated (`api/consumer.ts:93`) — an activity timeline. Unbounded; wipe.
- **Fold:** `consumer` (`ConsumerLogic.ts:240-280`), 60 s pass; needs the ledger + `participationDecayHalfLife`
  (`:135`) + the clock. Public read. Bounded; wipe.

### producer_events / producer
- **Events:** ledger, deduped per (author, actor, bucket) (`platform/idea/api/ProducerLogic.ts:133-163`). `author` comes
  from `ProvenanceApi.authorOf(zonePath)` via `lib/standing/CreditRouting.ts:56-64`, so it inherits `authoring_events`'
  lineage key. `ProducerApi.eventsFor` ungated (`api/producer.ts:113`): who was in whose zone, when. Per command: a
  zone resolve, an `authoring_events` find and a dedup find. Unbounded; reset wipe (sandbox refuse).
- **Fold:** `producer` (`ProducerLogic.ts:232-270`); ledger + `producerDecayHalfLife` + clock (weights are on the events,
  so `authoring_events` is not needed). Public read. Bounded; wipe.

### positions
- **Shape:** state, no ledger. hold/abstain/flip upsert; drop deletes; a flip resets `realSince`
  (`platform/idea/api/ConvictionLogic.ts:71-144`).
- **Public/private:** `positionsOf`, `tally` ungated. **References:** `target` (a bill id; home unverified).
- **Writers:** ⚠ **no production caller** of hold/flip/drop/abstain; only reader `CompactLogic.ts:163`. Dormant. **Reset:** wipe.

### authoring_events
- **Shape:** ledger, inserts only (`platform/idea/api/ProvenanceLogic.ts:58`).
- **Whose:** ⚠ `author` = `getActingAuthor()…getTemplatePath()` (`ProvenanceLogic.ts:30-35`) — the lineage key every
  player body shares, so player authorship likely collapses into one author (inferred from code; no live row checked).
- **Public/private:** `authorOf`, `eventsFor` ungated (`api/provenance.ts:111,116`). Personal documents produce rows too
  (calendar, `DocumentLogic.ts:435-448`).
- **Writers:** one row per template/document/studio save; pack installs record nothing. Read once per command by producer
  credit. **Growth:** unbounded. **Reset:** wipe.

## Character records

### chronicles
- **Shape:** ledger, insert-only via `buildAndSave` (`lib/character/Persona.ts:103-125`). ⚠ Also holds NPC dossiers as
  `claim` rows from `Cast.seedPrologue` (`lib/npc/Cast.ts:213`) — content-derived rows in a ledger.
- **Whose:** `owner` = identity path (`Persona.ts:92-94`); `who[]` names others (shared data).
- **Public/private:** method doc: *"the public, contestable record (ungated read)"* (`Persona.ts:376`); the verb refuses
  another player's (`ChronicleController.ts:112-117`). ⚠ trade-medicine's `custodyTrail` queries every owner by `where`
  and prints others' deed text (`packages/content/trade-medicine/source/idea/reading/BankReading.ts:97`; unindexed scan).
- **Writers:** once per deed, awaited. `recordChronicleOnce` is find-then-save (`Persona.ts:370`; race unverified).
  **Growth:** unbounded. **Reset:** wipe.

### accountability_events
- **Shape:** ledger, but ⚠ **best-effort**: `void appendRow(...).catch(() => { /* the ledger is best-effort */ })`
  (`platform/idea/api/AccountabilityLogic.ts:209-211`). Rows can be lost silently.
- **Whose:** no single owner — `initiator`, `opponent`, `victim`, `killer`, `killerFor`/`victimFor`, `directedBy`,
  `witnesses[]` (`lib/accountability/AccountabilityEvent.ts:285-306`).
- **Public/private:** `chronicle <institution>` prints its losses and wrongs naming victims and killers
  (`ChronicleController.ts:175-240`); no per-person read. Blame derived on read.
- **Writers:** Combat, Condition, Magic, Vitals, Metabolic, Hazard — per harm event. **Growth:** unbounded. **Reset:** wipe.

### disposition_events
- **Shape:** ledger (`lib/trait/Dispositioned.ts:163-182`). **Whose:** `owner`; `counterparty` names the other person.
- **Public/private:** `traits` verb (self-only unverified); deliberately off the standing dashboard (`:180`).
- **Growth:** unbounded. **Reset:** wipe.

### transcripts
- **Shape:** ledger (`lib/advancement/Advancement.ts:103`) + ⚠ Cast-seeded `claim` rows (`:676-690`).
- **Whose:** `owner`; `counterparty`/`definition`/`beat` can name another person (`TranscriptEntry.ts:81-87`).
- **Public/private:** "private unless presented" is a slate decision (`docs/slates/society/classroom-and-credential-slate.md`
  § 5), **not built**: enforced in one verb (`CompetenceController.ts:70-76`, bands only). No "present" act exists. Engine
  reads any owner (≈ 62 band call sites; `NarrativeLogic.ts:119`).
- **Writers:** one row per sub-check attempt; db-performance-slate § 4 hot caller (`bandsFor`, ~0.49 finds/command).
  **Growth:** unbounded, likely fastest per player (unverified). **Reset:** wipe.

### beliefs
- **Shape:** state, no ledger. One row per (viewerId, realm, referent) (`lib/belief/BeliefStore.ts:425-453`); realms
  recognition, regard, discovery. Regard is read-modify-write with a clamp.
- **Whose:** `viewerId` (Avatars and singleton Casts). ⚠ `referent` is another person: NPCs hold regard and `knownAs`
  for players. Reverse index `{realm, referent}` exists; schema: *"no consumer reads it yet"*.
- **Public/private:** no player read; feeds `RecognitionApi.describe`.
- **Writers:** ⚠ write-through fire-and-forget, errors swallowed (`BeliefStore.ts:760-762`); flush at logout.
  db-performance-slate: `find beliefs` 154 / `save beliefs` 124 per drive. **Growth:** ~ population². **Reset:** wipe.

### holder_snapshots
- **Shape:** state; one row per (scope, owner), rewritten per capture, written only by `PersistableLogic.ts:1284`.
- **Whose:** `owner` = `/platform/agent/Avatar/<pid>` (`platform/agent/PrimaryAvatar.ts:135-144`) or a room/unit key
  (`FloorplanWarren.ts:532-537`, `LettingWarren.ts:279-280`).
- **Public/private:** engine-only. A character's row carries: contacts (`lib/social/Contacts.ts:163`); ⚠ **held DMs**
  — `heldInbound` (others' undelivered messages) and `heldOutbound` (`lib/comms/Comms.ts:235-247`); in-game credentials
  (bank account ids, keyways; `lib/credential/CredentialWallet.ts:87`); apps, calendar, notify rules, aliases, shell
  environment, bio; inventory, worn gear; coin. No email or OAuth tokens seen.
- **References:** template paths, chattel ids, place path, contacts' identity paths, `bank_accounts` ids, parcel keyways.
- **Derivability:** none; the base state others point at.
- **Writers:** logout/drop, residency sweep, 5-min autosave (`lib/character/Avatar.ts:787-789`), shutdown;
  db-performance-slate § 5: serial shutdown captures 1.6–2.0 s each (issue #127). **Growth:** 15–30 KB per character. **Reset:** wipe.
- ⚠ The `owner` index cites an account-deletion cascade; no production code calls `deleteAllFor` with an avatar path.

## Title (property)

### chattel
- **Shape:** state presented as a fold (schema: *"derivable from this log"*). `ChattelRegistry.upsert` writes directly
  (`saveMany`, `platform/idea/ChattelRegistry.ts:143-162`); `release` deletes (`:124`).
- **Whose:** `owner: ChattelOwner` (`lib/chattel/ChattelRecord.ts:39-42`). **Public/private:** engine-only.
- **Derivability:** ⚠ not fully: `bound` is on the row (`:155-160`) but not on `ChattelEvent` (`ChattelEvent.ts:42-51`);
  row and event are two writes, no transaction.
- **Writers:** per mint/sale/consignment; db-performance-slate § 4 hot caller. ⚠ `indexes: []` though the upsert keys on
  `chattelId`. **Growth:** live goods. **Reset:** wipe.

### chattel_events
- **Shape:** ledger (`ChattelRegistry.ts:166-188`): kind, `basis` (sale carries `txId`), `actId`/`causeId`, `actor` =
  identity path (`:195-198`) — keyed correctly.
- **Public/private:** ⚠ **no production reader**; `findByChattelId` uncalled; nothing rebuilds from it.
- **Writers:** one per title change (H4: kept by owner ruling). `indexes: []`. **Growth:** unbounded. **Reset:** wipe.

### parcels
- **Shape:** **mixed.** Pack-declared titles are effectively content, re-granted nightly by `PackApi.reprovision()`
  (`docs/subsystems/record-layer.md:316-326`); player titles, leases (`grants[]`), `keyway`, water/power citations and
  `published` are state. No row marker separates them (unverified that none exists).
- **Whose:** `owner: ParcelOwner` + `grants[].holder` (`lib/parcel/ParcelRecord.ts:60-63,121-126`). ⭐ **Every
  `AccessApi.canAtPath` check and all document/content ownership resolve here** — longest-prefix explicit parcel, then the
  self-home rule for `/home/<key>/`, else nobody and every check fails closed (parcel.md:300-312). A vault that follows
  grants would key off this row.
- **References:** extents → content paths; `parentParcel`; watercourse/grid paths; group refs; `published` → `location_graph`.
- **Derivability:** ⚠ schema's *"Rebuildable from parcel_events"* is false: `grantUse`/`revokeUse`
  (`ParcelRegistry.ts:709-741`), `setKeyway` (`:773-777`), `citeReach`/`citeFeeder`/`citeWaterSource` (`:586-641`),
  `grant`'s fill-ins (`:476-515`) and `retire` (deletes, `:845-849`) write no event.
- **Writers:** ParcelRegistry, low frequency. **Growth:** bounded. **Reset:** wipe, then re-granted.

### parcel_events
- **Shape:** ledger (`ParcelRegistry.ts:972-986`); kinds subdivide, transfer, grant, publish, offline.
- **Whose:** `from`/`to`. ⚠ `actor` = `getActingAuthor()…getTemplatePath()` (`:989-992`) — cannot tell players apart;
  no `actId`.
- **Public/private:** ⚠ no production reader (`findByExtent` uncalled).
- **Growth:** unbounded, slow; nightly re-grant may append `grant` rows each night (inferred). **Reset:** wipe.

## Governance and civic

### office_holders
- **Shape:** state, ⚠ **no ledger.** Upsert on `assign`, delete on `vacate` (`platform/idea/OfficeRegistry.ts:228-275`),
  called from `CompactLogic.ts:269,580` via `office assign|vacate`. No event, chronicle or moderation row; the prior holder
  is overwritten. No row = the founder holds it.
- **Whose:** `holderId` = bare playerId (`lib/governance/OfficeHolder.ts:38-42`), unlike every ledger's identity path.
- **Public/private:** public roster (`OfficeRegistry.ts:193`).
- **Growth:** ≤ 1 per office; doc says `officeKey` unique but `indexes: []`. **Reset:** wipe — every seat reverts to the
  founder nightly.

### court_cases
- **Shape:** state; one row re-saved at each step filed → contested / pleaded / decided / lapsed
  (`platform/idea/api/CourtLogic.ts:246-257,364-376,571-580,640-669`); told-flags at sign-in. Verdict and plea are mirrored
  into `moderation_events` (`ModerationApi.enterCourt`, `:244,359`); the contest statement, `contestedAt`, lapse and jury
  link exist only here.
- **Whose:** `respondentKey` (`account:<userId>`), `respondentPlayerId`, `handle`; `moderator`, `seat` (`lib/court/Case.ts:96-118`).
- **Public/private:** only in CourtLogic's projection (`:180-196,756-758`): accused unnamed until they contest; private
  evidence to the accused and jury pool; `reversalRates` an unauthenticated web read (`:395-416`). ⚠ `evidence` copies
  other people's lines, private ones included.
- **References:** `moderation_events`, `users`, character, `votes` (`poll`). **Growth:** unbounded. **Reset:** keep.

### votes
- **Shape:** state; opened (`platform/idea/api/VoteLogic.ts:251-257`), then `closedAt` and `totals` written in place (`:283-287`).
- **Whose:** `opener`, `host` (playerIds); `about` (e.g. `court:case:7`). **Public/private:** tallies hidden while open
  per `tallyWhileOpen`; `secret = true` on every row.
- **Derivability:** `totals` folds ballots that are deleted at close — the row is the only record of the outcome.
- **Growth:** unbounded; `closedAt` in real ms. **Reset:** keep.

### ballots
- **Shape:** state; upserted on `(vote, voter)` via keyed `saveMany` (`VoteLogic.ts:302-311`); all deleted at close
  after counting (`:281-288`).
- **Whose:** `voter` = `account:<userId>` (`lib/vote/Ballot.ts:34-41`).
- **Public/private:** schema: *"Secrecy is the projection's, not the row's."* `countOf` drops voters (`:358-367`);
  errors sanitized (`:316-320`). ⚠ The row stores voter and answer in clear.
- **Growth:** bounded. **Reset:** keep.

### hires
- **Shape:** state with lifecycle: waiting/appointed → appointed/declined/withdrawn, `endedAt`, `decidedBy`, `note`
  mutated in place (`platform/idea/api/EmploymentLogic.ts:2540-2568,3135-3196,3308-3311,3503-3508`).
- **Whose:** `applicant` (identity path; players only) + the job's `authorityKey`.
- **Public/private:** applicant and that job's authority only, structural in queries (`:3238-3260,3382`). `answers`,
  `supplement`: applicant free text; `note`: employer's text about a person.
- **References:** `organization`/`position` (`positions` is wiped nightly), `ad` (document path).
- **Derivability:** the row is the only record of an appointment. **Growth:** unbounded. **Reset:** keep.

### groups
- **Shape:** state; `memberIds`/`memberRoles` rewritten (`lib/social/Group.ts:65-70`).
- **Whose:** `owner`; members are identity paths. Holds authorization: `wizards`, `archwizards`, `streamers`.
- **Derivability:** ⚠ none. `wizard grant|revoke` (`AccessRegistry.setWizardMembership`, `platform/idea/AccessRegistry.ts:332-355`)
  writes with no recorded act; `group add` records nothing. The env seed `WIZARD_PLAYER_IDS` re-adds at boot (`:633-645`).
- **Growth:** bounded. **Reset:** wipe — a verb-granted wizard appears to lose the grant nightly (inferred).

### parties
- **Shape:** state; a mirror of the durable Party Idea written whole (`Party.ts:329-348`). **Whose:** founder, captain,
  members. **Derivability:** joins/leaves/captaincy unrecorded. **Reset:** wipe.

### channels
- **Shape:** state (name, kind, subject, procedure, anonymity, archived; `lib/social/Channel.ts:84-89`).
- **Whose:** none on the row; owner and audience are on `subject` → `forum_subjects`.
- **Public/private:** listing filtered by audience (`ChannelCatalogue.ts:269-298`). **No message bodies stored** —
  history is an in-memory ring (`chat.historyCap`); durable trace only in recipients' `player_frames`.
- ⚠ Schema drift: the doc claims members and indexes `{memberIds: 1}`; the class persists neither. **Reset:** wipe.

## Content and documents

### content
- **Shape:** **mixed by row.** The installer stamps `sourcePack` (`PackLogic.ts:1772`); CMS and shell rows get none
  (schema: *"there is no other discriminator"*); `PackApi.orphans()` lists them (`:4544-4551`). ⚠ A stamped row edited
  live keeps its stamp — only the baseline hash in `pack_installs` shows divergence (content-packs.md:48-50). ⚠ A player
  act writes unstamped rows: `title subdivide` saves a FolderZone (`TitleSubdivideController.ts:85`).
- **Whose:** no owner field; `ParcelApi.ownerOf(path)` over `parcels`.
- **Public/private:** reading is open by doctrine (`platform/idea/cmd/shell/CatController.ts:88`, wizard-axis D14);
  writes gated by `can`/`canMutateZone` + `DomainHook`.
- **References:** `extends`, `class`, cited paths. **Growth:** bounded by authoring. **Reset:** keep.

### documents
- **Shape:** **the most mixed collection.** Content (pack kinds, stamped, `PackLogic.ts:1894`); state (filed kinds
  rewritten in place: map, calendar, program, ship, berth-roll, cap-table, herd, water-right, fishery, bore…);
  ledger-like (`ledger: immutable` edition, rate-card; `instrument` with `{grows: [history]}`, still deletable via
  `DocumentApi.delete`); per-transaction rows (a warehouse receipt per sale, `Store.ts:1224-1229`; bills of lading).
- **Whose:** `owner` stamped from context (document-store.md:430) and the path: `/home/<key>/…` is the player
  (parcel.md:306) — maps at `/home/<key>/map/<locality>`, instruments under each party's `papers/`; `/compact`,
  `/corpo/<key>`, `/world/<loc>`, `/trade/<x>` belong to their title holder. This tree maps rows to owners almost directly.
- **Public/private:** ⚠ `DocumentApi.read`/`list` are gated only by caller module, never by reader
  (`platform/idea/api/DocumentLogic.ts:1126-1136`). `cat` falls through to `DocumentApi.read(path)` for any path
  (`CatController.ts:110`; `cat.yaml` `requires: any`), `ls` lists any prefix (`LsController.ts:143`). So another player's
  map, papers (debts), calendar and receipts are readable by path (verified to the controller; not driven live).
  `readMaps` is properly gated; the CMS filters reads (`CmsLogic.ts:242-262`). The only `secret` kind is `stream-token`
  (hash + `playerId`; hidden from listings, readable by exact path).
- **References:** owner/business paths, `contractId` → `contracts`, ships, berths, localities.
- **Derivability:** maps are appended perception claims; cap tables and water ledgers are histories stored as documents;
  instruments mirror `contracts`. None rebuilt from a collection ledger.
- **Writers:** maps ~one write per walk, batched (`NavigationLogic.ts:1079-1120`); receipts per sale; db-performance-slate
  names `documents` a hot read. **Growth:** unbounded. **Reset:** keep.

### descriptor_banks
- **Shape:** content (arcana pack, stamped, `PackLogic.ts:1819-1834`; never written at runtime). **Reset:** keep.

### media_assets
- **Shape:** state that behaves like content: written only by the offline `tools/illustrate.ts:214`; bytes in S3
  (`:185`). Neither rows nor bytes in git; no `sourcePack`. **Derivability:** none; regenerating costs money. **Reset:** keep.

### blueprints
- **Shape:** fold/cache: `BlueprintCatalogue.rebuild()` regenerates per class at boot — *"the `blueprints` collection is a
  cache"* (`BlueprintCatalogue.ts:110-128`). Curated truth is `documents` kind `blueprint` (`StudioLogic.ts:955-965`);
  `warm` writes a "blessed" flag back (`:178-182`). ✔ Rebuildable from code + documents. **Reset:** wipe (rebuilt only at boot).

### location_graph
- **Shape:** fold, except ⚠ `origin: copy` nodes (dorm units, houses, ship decks) written when each copy wakes
  (`ZoneMinting.ts`, `FloorplanWarren.ts`) — a rebuild restores them only at the copy's next wake, so it rebuilds from
  content + `parcels` + `holder_snapshots`, not content alone.
- **Public/private:** ⛔ must never reach a client (import gate). A witness must exclude it. **Reset:** keep.

## Wiki and forums

### wiki
- **Shape:** state; soft delete (`deletedAt`). ⚠ Pack pages enter via `WikiRegistry` as editor `pack:<id>`
  (`WikiRegistry.ts:117`; `PackLogic.ts:1969-1990`) with **no `sourcePack`**.
- **Whose:** `createdBy`/`updatedBy`; namespace group sets edit rights (`WikiPage.ts:71-82`).
- **Public/private:** any signed-in player; spoilers gated at render; `recall --scope wiki` returns raw excerpts
  (`RecordLogic.ts:529-560`; spoiler bypass unverified). **Reset:** wipe — pack pages too.

### wiki_revisions
- **Shape:** ledger, except `purgePage` deletes a page's revisions and leaves a tombstone (`WikiRegistry.ts:846-863`);
  drafts are `published: false` rows. **Whose:** `author`. **Growth:** unbounded, full body per row. **Reset:** wipe.

### forum_subjects · forum_boards
- **Subjects:** mixed by row — pack subjects stamped `sourcePack`, `owner: pack:<id>` (`PackLogic.ts:2218-2232`); player
  ones state. `groupRef` is the audience → `groups`. **Boards:** thin state rows, pack boards unstamped (`:2291`). Both wipe.

### forum_entries
- **Shape:** state and **the real record, not a fold** — *"the CRUD docs stay the queryable truth (not event-sourced)"*
  (`ForumEvent.ts`). Create events record the title only (`ForumsLogic.ts:204-212`); edit events the old body, not the new
  (`:327-340`); `up`/`down` recomputed from `forum_votes`.
- **Public/private:** ⚠ audience checked on writes only (`:608-619`); `readBoard`/`readThread` take no reader
  (`:421-436`); `recall --scope forums` searches every entry (`RecordLogic.ts:562-595`) (not traced end to end).
- **Growth:** unbounded. **Reset:** wipe.

### forum_events
- **Shape:** ledger (*"never mutated or deleted in normal operation"*; `ForumsLogic.ts:558-572`). Keeps `priorBody`:
  text an author edited away. Gate unverified. **Reset:** wipe.

### forum_votes
- **Shape:** state; toggle-off deletes, direction change updates (`ForumsLogic.ts:368-382`); `vote-cast` events keep the
  act (direction unverified). **Reset:** wipe.

## Findings

1. **Kept collections are keyed to wiped ones.** `moderation_events`, `court_cases`, `ballots`, `account_addresses` (all
   `keep`) key people by `account:<users._id>` / `userId`, while `users` and the profiles are `wipe`
   (`ModerationLogic.ts:243,1177`). After a wipe the person returns with a new `_id`; account bans and mutes no longer
   apply. `hires` points at wiped `positions`.
2. **A seat handoff has no recorded act.** `office assign|vacate` upserts or deletes `office_holders` and overwrites the
   prior holder (`OfficeRegistry.ts:245-275`, `CompactLogic.ts:269,580`). The slate's example gap, confirmed.
3. **Wizard (code-write) grants have no recorded act** and live in a wiped collection (`AccessRegistry.ts:332-355`;
   `groups` reset `wipe`); only env-seeded wizards return at boot (`:633-645`).
4. **Settings dials are not derivable.** Tier B `config` writes nothing; Tier C a prose deed only; packs silently
   (`AppLogic.ts:102-133`, `ConfigSetController.ts:25-51`, `PackLogic.ts:2902,4368`). The clock's `scale` likewise
   (`WorldClockRegistry.ts:193`). The Compact-character choice is a `console.info` (`CompactLogic.ts:230-236`).
5. **`parcels` cannot be rebuilt from `parcel_events`**, contrary to both schema docs: leases, keyways, citations,
   fill-ins and `retire` write no event (`ParcelRegistry.ts:476-515,586-641,709-777,845-849`).
6. **The lineage key is used as a person key in three places**: `authoring_events.author` (`ProvenanceLogic.ts:30-35`),
   `parcel_events.actor` (`ParcelRegistry.ts:989-992`), `pack_installs.principal` (`PackLogic.ts:2426-2431`) — all
   `getTemplatePath()`, which every player shares. `producer_events.author` inherits it, so the self-credit check
   (`ProducerLogic.ts:190`) cannot match a player.
7. ✅ *(fixed by privacy-holes, !792 — see document-store.md, access.md, votes.md)* **Any player can read another player's documents by path.** `cat`/`ls` reach ungated `DocumentApi.read`/`list`
   (`CatController.ts:110`, `LsController.ts:143`, `DocumentLogic.ts:1126-1136`): maps, instruments (debts), calendars,
   receipts. The CMS filters; the shell does not.
8. ✅ *(fixed by privacy-holes, !792 — see document-store.md, access.md, votes.md)* **Read privacy across the ledgers is enforced in verbs, not Apis.** Under `PUBLIC_FALLBACK` (`api/security.ts:549`)
   with no owner check: `BankingApi.entriesFor`, `RenownApi.eventsFor` (who heard whom), `ConsumerApi.eventsFor`,
   `ProducerApi.eventsFor` (who visited whose zone), `ProvenanceApi.eventsFor`, `ContractApi.contractById`/`eventsFor`
   (loans, arrears), `ConvictionApi.positionsOf`. Transcripts' "private unless presented" is one verb's check
   (`CompetenceController.ts:70-76`) with no present act; chronicle's self-only is one verb while its method says public.
9. ✅ *(fixed by privacy-holes, !792 — see document-store.md, access.md, votes.md)* **Ballot secrecy is projection-only.** Rows store `voter` + `answer` in clear (`Ballot.ts:34-41`); any copy taken
   during an open vote de-anonymizes it. At close ballots are deleted, so a jury cannot be recounted (`VoteLogic.ts:281-288`).
10. **Two ledger-ish writers swallow failures**: `accountability_events` (`AccountabilityLogic.ts:209-211`) and `beliefs`
    (`BeliefStore.ts:760-762`). A silent gap defeats a hash chain and a signed receipt.
11. **Folds that need more than their ledger.** `renown` reads `app_settings` and the emote content
    (`RenownLogic.ts:311-360,567-569`); `consumer`/`producer` each need a half-life setting; `bank_accounts` refolds
    only per account and its registry fields are state (`BankingLogic.ts:264-296,2628`); `location_graph` needs
    `holder_snapshots` for copy nodes; `chattel` loses `bound` (`ChattelRegistry.ts:155-160`). Only `bank_supply` and
    `blueprints` rebuild cleanly.
12. **Ledgers contain non-act rows.** Cast dossiers seed `claim` rows into `chronicles`, `transcripts` and `renown_events`
    (`Cast.ts:132-241`); the test harness appends synthetic standing history (`TestHarnessLogic.ts:483-497`).
13. **Secrets a full copy carries**: raw IPs (`account_addresses`); emails and full `rawProfile` JSON (three profile
    tables); OAuth token ciphertext whose key `TOKEN_ENC_KEY` lives on the same box. Private today only because no Api
    reads them.
14. **Shared data, one row about two people**: `player_frames` (others' speech per recipient), `holder_snapshots`
    (`heldInbound` DMs, contacts; `Comms.ts:235-247`), `moderation_events.evidence` and `court_cases.evidence` (others'
    lines), `beliefs` (an NPC's regard *about* a player), `accountability_events` (victim + killer + witnesses),
    `renown_events` reception (who heard whom), `hires.note` (employer about applicant).
15. **"Content by `sourcePack`" has holes.** A stamped row edited live keeps its stamp (content-packs.md:48-50); pack wiki
    pages and forum boards carry no stamp (`WikiRegistry.ts:117`, `PackLogic.ts:2291`); parcels have no marker; a player
    act writes unstamped `content` rows (`TitleSubdivideController.ts:85`).
16. **The wipe empties pack-installed rows** in `wiki`, `forum_subjects`, `forum_boards` (and `parcels`, which is
    re-granted); nothing in the reset reinstalls the first three until the next boot (grep found no pack call in
    `RecordLogic.wipe`).
17. **Two title logs have no reader**: `parcel_events` and `chattel_events` — their finders are uncalled and nothing
    rebuilds from them, so their integrity claims are untested.
18. **State with in-place lifecycle and no event trail**: `court_cases` (contest, lapse), `hires` (appointment is only
    here), `contracts` (`watchedSec` every 30 s, `owedMinor` compounding), `positions`, `parties`, `groups`.
19. **Removed text persists in logs**: `forum_events.priorBody`, unpublished drafts in `wiki_revisions`; `wiki_revisions`'
    `purgePage` is the one designed erasure inside a ledger (`WikiRegistry.ts:846-863`) — a precedent for erasure vs
    permanence.
20. **Irreplaceable and outside git**: `media_assets` (paid provenance; bytes in S3) and live-edited or unstamped content.
21. **Cash is outside the money ledger** (coin in `holder_snapshots`; banking.md ~444), so a carry-over from
    `bank_ledger` alone misses it.
22. **No account-deletion cascade in production** though schema docs cite one; the only per-player purge is
    `TestHarnessLogic.ts:111-117`.
23. **Person keys are inconsistent**: identity path (most ledgers), bare playerId (`office_holders`, `player_frames`,
    `votes`), `account:<userId>` (moderation, ballots, court), lineage templatePath (Finding 6), and a per-connection
    `stuffId` fallback in `renown_events` (`RenownLogic.ts:84`). A vault join needs all of them. Three clocks too:
    real ms (votes), moderation ms (cases), game seconds (hires, contracts).
24. **Schema-doc drift**: `channels` (members/index not persisted), `bank_supply` (one row vs per currency),
    `pack_installs` ("ledger" vs state), `office_holders` (unique key, `indexes: []`), `chattel`/`chattel_events` (no
    index on the hot key).

## Open questions for the owner

1. **Documents by path:** should a player's map, papers (debts), calendar and receipts be readable only by them and
   whoever they show, or by anyone who knows the path, as the shell allows today?
2. **Standing figures:** who may see renown, participation and producer standing — everyone, members, or the person?
   And the raw logs behind them: who heard whom, who visited whose content?
3. **Ballots:** must a secret ballot be secret *where stored* (no voter on the row), given that copies carry rows? After a
   verdict, should a jury be auditable ballot by ballot, or totals only?
4. **Money:** who may read a person's ledger legs (with `heldBefore` and `memo`), loans, notes and arrears — the person,
   the counterparty, any lender, the public?
5. **Transcripts and chronicle:** "private unless presented" or "the public, contestable record"? Does the answer differ
   for a witness versus a vault?
6. **Other people's words:** may a member's vault hold frames, held DMs, and moderation or court evidence that quote other
   people, or only what that member said and did? May such evidence ever reach a public witness?
7. **Data about a person held by others:** is an NPC's regard for a player the player's data (vault, erasure) or the
   world's? Likewise an employer's decline note.
8. **Bans across a fresh start:** should a ban follow the person (by provider id) or only the account row, as today?
9. **Network addresses:** should raw IPs be in the Compact's backups at all, or hashed?
10. **Public acts:** are these acts on the public Record — a seat handoff, a wizard grant, the Prime Minister's Tier B
    `config` changes, the choice of Compact character?
11. **Removed text:** when an author edits a post or a page is purged, may the removed text live on in logs, witnesses or
    vaults, or does deleted mean deleted everywhere?
12. **Business books:** receipts, bills of lading, cap tables — public records, the business's private books, or visible
    only to the parties named?
13. **Seeded rows:** do NPC dossier `claim` rows and seeded reputations belong to the Record, or are they content
    reinstalled from git?
14. **Accountability:** is the whole harm ledger public by law for witnesses, or only the institution view shown today?
