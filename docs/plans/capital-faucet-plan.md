# The capital faucet — implementation plan (build 0b)

Executes [capital-faucet-requirements](../requirements/capital-faucet-requirements.md). **Kind:** feature · **leads from:**
kernel. It reads the money on the stream's support events, writes an append-only capital ledger keyed on the giver's
platform identity, folds it into the capital standing `InfluenceApi` already answers (a zero today), and gives the
Receiver-General the three acts that switch it. Reuse-ledger rows cited as **L*n*** are in
[giving-slate § Reuse ledger for the capital faucet](../slates/society/giving-slate.md).

## ✅ Product gaps (P16) — ruled by the owner, 2026-12-10

All five are closed in the requirements (§ *Owner rulings* 9–13 and § *Words*); the build implements them as written:
- **G1 → ruling 9–10.** Channels: Twitch subs, gift subs, bits; YouTube Super Chats, Super Stickers (US dollars) and
  memberships at a posted **price row per level**; Kick subs and gifted subs at the sub price. Kick *kicks* earn nothing.
  ⭐ **Twitch Prime subs** record their net under the fixed holder **`twitch:prime`** — never attachable, counts for
  nobody (a holder key no account can link: D-line owed in W2), shown by `capital lines twitch:prime` with a total.
- **G2 → ruling 12.** Every line carries a short sequential id (`#1031`); `capital lines <who>` (Receiver-General) lists
  one holder's lines — `<who>` a character name (resolved to its account's linked identities) or a platform handle.
- **G3 → § Words.** Every line, the deed's sentence, the posted heading and each refusal are given verbatim.
- **G4 → ruling 13.** Offices Act **Schedule S.8 — the Receiver-General** (text in the requirements); the seat holds
  `/compact/capital` through the organization **the Receivership**.
- **G5 → ruling 11.** A held gift's match mints when the gift does; the founder's own gift is not matched (the match
  path skips a line whose holder is the charter beneficiary's linked identity); a reversal reverses its match (one
  reversing line per minting line, citing it); plus one is a single line, once, written with the first match.
- **P2 flags F1, F3, F5 accepted** by the owner (*"your recommendations are fine"*); **F2: the match is credited to the
  founder** as the charter writes it (`charterBeneficiary()` stays — a read of who receives, never a permission); **F4**
  stands (receiving channels are rows the owner fills; nothing records until then).
- **The live-mint gate** is now *the archive + a passed restore drill + the terms carrying six plain statements* (no
  hosting move: the owner, *"drill, not move"*; no lawyer for the beta: the owner 2026-12-11, go-live-slate § 8 item 9 —
  the terms draft's *What beta standing is not* carries all six).

**Requirements vs. what the platforms send (not a gap — a fact to price):** *no* platform sends a refund or chargeback
on the reads we hold (Twitch chat notifications, YouTube live chat, Kick webhooks — verified in the three readers and
their documented event lists). So *"a reversal the platform sends files … on its own"* has no source today: every
reversal is `capital reverse`. The seam is built (D14); nothing calls it.

## Grounding (verified 2026-12-10 at `990e6f5c77`)

- **The stock is a hard zero.** `mud/api/influence.ts`: `standingOf(subject,'capital')` and
  `standingForAccount(…,'capital')` both return `InfluenceStanding.zero`; `STOCK_LEVEL.capital = 'account'`;
  `standingForHost` answers an account-level stock only on the account's Compact character (`here` /
  `compact-character` / `unresolved`), from `Avatar.getAccountSubjects()` (`lib/character/Avatar.ts:891` — subject
  `account:<userId>`, members and the Compact subject are `/platform/agent/Avatar/<playerId>`). Both reads are **sync**.
- **The floor's read is sync and reaches offline subjects.** `ConvictionLogic.weightOf` (`platform/idea/api/ConvictionLogic.ts:213`)
  = `AccessApi.asWorld('tally', () => InfluenceApi.standingOf(subject, stock).scalar)`.
- **The per-stock precedent.** `api/producer.ts` → `platform/idea/api/ProducerLogic.ts`; log `producer_events` (reset
  wipe) + materialized `producer` rows; `platform/idea/standings/ProducerStandings.ts` is a boot singleton (platform
  `pack.yaml` `boot:`) whose `onCreate` warms the cache; each append pokes
  `SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, {durableSubject})`.
- **Other readers of account standing:** `StandingController` (prints *Fund (capital): not yet earnable*, bands only),
  `Login.accountFigures` (never sends `fund`; `AccountStandingPayload.fund` exists in `packages/types`), client
  `CharacterSelect.tsx` · `StartScreen.tsx` · `frame/Seal.tsx` · `front/Bands.tsx` · `store/index.ts`. `ProfileLogic:324`
  and `Avatar.ts:678` read `producer` only.
- **The intake.** `api/stream.ts` `NormalizedSupport {channelKey, kind, supporterId, supporterDisplay, count?, months?}`.
  `StreamLogic.dispatchSupport` **returns before delivery when no on-air host owns the channel** — off-air support is
  dropped today. `deliverSupport` raises alerts; `linkedAccountOf(service, id)` resolves Twitch/Kick/YouTube ids to a
  `User` id; `onAirHosts()` = online Rodney apps with phase ≠ `offline`.
- **What each reader holds and drops.** Twitch (`backend/TwitchRelayReader.ts`): `channel.chat.notification`
  (`sub`/`resub`/`sub_gift`/`community_sub_gift`, each with `sub_tier`, `is_prime`, `duration_months` — dropped) and a
  cheer's `bits` (kept as `count`); a renewal arrives **only if the viewer shares it in chat**. YouTube
  (`backend/YoutubeClient.ts` `supportOf`): `superChatDetails`/`superStickerDetails` `amountMicros` + `currency` not
  read; memberships carry no amount at all. Kick (`backend/KickRelayReader.ts`): sub/renewal/gifts, no amounts;
  `kicks.gifted` not subscribed. No reader passes the platform's event id.
- **Identity precedent.** `StreamLogic.arrivalKeysOf` hashes `google:|twitch:|kick:<id>` into `stream-arrival`
  documents — account → keys, one way.
- **Offices are rows.** `packages/content/platform/content/compact/offices/*.yaml` (kind `office`: `name`, `branch`,
  `origin`, `appointedBy`, `createdBy`), read by `OfficeCatalogue`; `CompactApi.holdsOffice(subject, key)` is true for
  the holder and, while vacant, for whoever may exercise the appointing office. The founder is recognized in exactly
  one place — `OfficeRegistry.founderAccount()` (private; env `FOUNDER_GOOGLE_EMAIL`/`FOUNDER_TWITCH_HANDLE`) — and
  only to seat the Prime Minister by rule. A seat holds title through an `Organization` whose `appointingAuthority`
  is the office (`content/compact/archive.yaml`, `treasury.yaml`; `pack.yaml` `title:` claims); pens outside the game
  are `pen` documents under `/ops`.
- **Chronicle.** `PersonaMixin.recordChronicleOnce(key, fields)` / `hasDone(key)` — a method on a **loaded** body
  (`ChronicleApi` was retired); `chronicles` is `reset: wipe`. `Events.PlayerLoggedIn {playerId, userId}` is emitted by
  `Avatar.announceSessionPresence`.
- **Frozen text exists.** `DocumentApi.freezeEdition` writes an immutable `edition` at `<source>/editions/<hash>`;
  `DocumentApi.pagesOf(path)` renders a `paper` kind. Anonymous web reads: `backend/FrontRoutes.ts` (`/api/front`),
  `ModerationRoutes` (`/api/conduct`); the client opens them as `/?conduct` views in `StartScreen.tsx`.
- **Reset.** `users`, every profile collection, `chronicles`, `office_holders`, `holder_snapshots` are `wipe`;
  `documents`, `archive_events`, `votes`, `ballots` are `keep`. A collection's rule is its `schema/<name>.yaml`
  `reset:`; `RecordApi.wipe` re-seeds groups and re-provisions packs after a wipe. `scripts/check-record-reads.ts`
  keeps a hand list `PRIVATE_RECORD_MODULES`.
- **Staging tools.** `TestHooks.stageTwitch('support', …)` (tier fixed at `1000`), `TestHooks.stageSupport('kick'|'youtube', 'event', …)`,
  the streamer cast (`#stageProgram`). **No hook forces the nightly wipe.**
- **Linking.** `backend/Application.ts` `linkProvider` / `unlinkProvider`, and the YouTube step-up at `:690`.
- **In flight.** build-1 (`build/floor`) edits `StandingController` too (the Play/Make lines).

## ⭐⭐ New substrate

| # | thing | ledger | note |
|---|---|---|---|
| S1 | collection `capital_ledger` + record `lib/standing/CapitalLine.ts` | L1 · *genuinely new* | searched: `bank_ledger` (zorkmids, sealed — never touched), `producer_events`, `archive_events`, `stream-arrival`; none holds a dollar fact |
| S2 | `api/capital.ts` `CapitalApi` → `platform/idea/api/CapitalLogic.ts` | L2 | the third per-stock Api (Consumer, Producer) |
| S3 | `platform/idea/standings/CapitalStandings.ts` + its row + `boot:` entry | L3 | the fourth `*Standings` warm singleton |
| S4 | value class `lib/standing/CapitalSplit.ts` | L6 · *genuinely new* | a platform's dated split and price list, and the arithmetic of one gift |
| S5 | document kinds `capital-terms`, `capital-split`, `era` | L5, L6, L7 | the posted snapshot is an `edition` (L4) — no posting kind |
| S6 | rows: office `receiver-general`, organization `/compact/capital`, pens `/ops/capital/*`, title claims | L8 | rows only (G4) |
| S7 | `CompactApi.charterBeneficiary()` (+ the registry's gated twin) | L9 | the one founder recognizer, read a second way — **owner's eye F2** |
| S8 | `NormalizedSupport.money?` and `.eventId?` | L10 | raw facts from the readers; no valuation in `backend/` |
| S9 | `StreamCrawlSource` value `terms` | L11 | one standing crawl line |
| S10 | route `GET /api/front/terms`; client `front/Terms.tsx` (`/?terms`) | L12 | the `Conduct` shape |
| S11 | reason rows `capital-*` | L13 | `<root>/reasons/<code>.yaml` |
| S12 | `TestHooks.forceReset` | *genuinely new* | the tool drive step 14 owes; test-mode only |

No new mixin, hook, protocol, registry, event or filing transport.

**Per item — P10 · P11 · P12 · P13 (P17: no new event or broadcast anywhere; the build *listens* to one existing event).**

| item | P10 metadata is a Document | P11 no caller branches | P12 no synonym | P13 right host |
|---|---|---|---|---|
| S1 | n/a — written at runtime, ledger-shaped, fails the document rubric (unbounded, queried by index) | one `record` door | not `bank_ledger`: different unit, different law | a standing log beside `ProducerEvent` |
| S2 | n/a | `InfluenceApi` dispatches by stock, as today | `standingOf`/`standingForAccount` mirror Producer's names | *"a stock's faucet and formula stay in its own Api"* (influence.ts header) |
| S3 | n/a — it has `onCreate` and holds the fold | — | — | the `*Standings` sentence: *warms the aggregate at boot* |
| S4 | the data is the `capital-split` document; the class only parses and computes | the row decides how a product is valued; the logic never switches on platform | — | one concept: a split |
| S5 | yes — three declared kinds, no Idea | — | `edition` reused rather than a `posting` kind | terms/splits under the seat's extent; `era` outside it (D9) |
| S6 | rows | — | — | the seat's own tree |
| S7 | n/a | — | not `holdsOffice` (the match outlives an election) | `CompactApi` already fronts `OfficeRegistry` |
| S8 | n/a | readers fill what they hold; `CapitalSplit` decides | — | the support event's own shape |
| S9–S12 | n/a | — | — | — |

## ⭐⭐⭐ The surface, by kind

**Api statics — all on the new `CapitalApi`** (why new: no Api owns dollars-to-standing; `StreamApi` owns the show,
`InfluenceApi` only dispatches).

| static | signature | gate |
|---|---|---|
| `standingOf` | `(subject: string): InfluenceStanding` — sync, from the fold | public (as Producer's) |
| `standingForAccount` | `(subject: string, members: readonly string[]): InfluenceStanding` — sync | public |
| `record` | `(entry: CapitalEntry): Promise<void>` — one money fact from a source | `FromModule` StreamLogic |
| `accountChanged` | `(userId: string): Promise<void>` — re-answer one account | `FromModule` Application · CompactLogic · CapitalLogic |
| `terms` | `(): Promise<CapitalTermsPage>` — `{state: draft\|posted\|withdrawn, version?, at?, rate?, short, tickerLine, pages}` | public |
| `post` / `withdraw` | `(actor: Stuff): Promise<CapitalAnswer>` | `requireActor`; the logic asks the office |
| `reverse` | `(actor: Stuff, line: string, reference: string, reason: string, by?: 'platform'): Promise<CapitalAnswer>` | same |
| `ledgerOf` / `heldOf` | `(actor: Stuff): Promise<CapitalLedgerView>` — self-only | `requireActor` |
| `recompute` | `(): Promise<void>` — the whole fold, from the ledger | `FromModule` CapitalStandings · RecordLogic |

Plus `CompactApi.charterBeneficiary(): Promise<{userId: string} | null>` — gated `FromModule('/platform/idea/api/CapitalLogic')`.
`InfluenceApi` gains no static: its two zero branches forward to `CapitalApi`.

**Mixin methods:** none. **Protocols:** none.

**Value classes:** `CapitalSplit` — `parse(row)`, `at(ms)` (the effective entry), `valueOf(money): {paidCents?, keptCents?, netCents, currency, words} | 'unpriced' | 'not-usd'`.

**Documents and kinds** (documents, not Ideas: nothing but an author writes them, read by path — P10):

| kind | path | shipped from | fields |
|---|---|---|---|
| `capital-terms` (`paper`) | `/compact/capital/terms/beta` | platform pack, in-tree dir `terms` | `title`, `short`, `tickerLine`, `rate`, `era`, `body` |
| `capital-split` | `/compact/capital/splits/<service>` | platform pack, in-tree dir `splits` | `service`, `channel`, `effective: [{from, products: {<product>: {price?, kept?, netEach?, words}}}]` |
| `era` | `/compact/law/eras/beta` (D9) | compact-law pack, in-tree dir `eras` | `name`, `weight` |
| `edition` *(existing)* | `/compact/capital/terms/beta/editions/<hash>` | `freezeEdition` at `post` | — |

**Fields on `CapitalLine`** (P6 — collection `capital_ledger`, `reset: keep`, `sandbox: refuse`; depends on **no** wiped
collection: it stores no account id and no character id; an office act stores the holder's name as it was beside the
id, the `archive_events` precedent):

| field | on | empty share |
|---|---|---|
| `day`, `n` (the line's reference `day#n`), `at` (real ms), `kind` (`gift`·`reversal`·`match`·`plus-one`·`post`·`withdraw`) | every line | 0 |
| `holder` (`<service>:<id>` · `charter:match` · absent = anonymous), `display` | gift, reversal, match, plus-one | absent on the two terms acts |
| `source {service, channel, product, eventId, count?}`, `money {paid?, kept?, net?, currency}`, `split` (row path + `from`) | gift | absent elsewhere |
| `broadcast {title, startedAt}` | gift made on air | absent off air |
| `terms {version, rate}`, `era`, `units` (centi-units, signed) | gift · match · plus-one · reversal | — |
| `outcome` (`minted`·`off-air`·`no-terms`·`not-usd`·`unpriced`·`anonymous`) | gift | — |
| `cites` (the line reversed or matched), `reference`, `reason` | reversal · match | absent elsewhere |
| `by {seat, name, playerId}`, `edition`, `version`, `rate` | post · withdraw (and `by` on a filed reversal) | absent elsewhere |

Indexes: `{day:1,n:1}` unique (the reference); `{'source.service':1,'source.eventId':1}` unique sparse (a redelivered
event is one line); `{holder:1, at:-1}` (a person's ledger); `{kind:1, at:-1}` (the terms' state at boot).

**Retired:** `InfluenceApi`'s two capital zero branches and the *concave($)* header comment; `StandingController`'s
*not yet earnable* lines; `Login.accountFigures`' *Fund is deliberately never sent*; client-shell's *Fund — unwired* row;
`standing.yaml`'s *not yet earnable* help paragraph.

**The command layer** (the sheet decides; this maps it):

| sheet | view | controller | args |
|---|---|---|---|
| `standing`, `--ledger`, `--held` | `cmd/social/people/standing.yaml` (+ two boolean options) | `StandingController` (existing; prints `standingForHost(actor,'capital')`, `ledgerOf`, `heldOf`) | — |
| `capital terms` | `cmd/governance/capital.yaml`, subcommand | `idea/cmd/governance/capital/CapitalTermsController` | — |
| `capital post` · `withdraw` | same view | `CapitalPostController` · `CapitalWithdrawController` | — |
| `capital reverse` | same view | `CapitalReverseController` | `line: string`, `reference: string`, `reason: text` (rest) |

Affordance: both verbs innate (platform views). Controllers are IO: each calls one `CapitalApi` static and prints the
answer or `this.refuse(context, answer)`; the office is asked in `CapitalLogic`, never by a validator *and* the logic.

**Names** checked: `capital` (no verb, Api, kind or category of that name; the *Capital House* is the chamber),
`CapitalLine` (not `LedgerEntry` — banking's), `era` (no kind or class), `terms` crawl source (banking's *Terms* is a
class, not a crawl source or a directory — `find packages/content -type d -name terms|splits|eras` is empty today),
`receiver-general` (no office, position or group).

## A shared mechanism changed — the census

| mechanism | readers (grep, 2026-12-10) | drive step |
|---|---|---|
| `InfluenceApi` capital | `StandingController`, `Login.accountFigures`, `ConvictionLogic.weightOf` (tally, quorum), client Fund chip | 3, 12, 13 |
| `NormalizedSupport` / `dispatchSupport` | the three readers, `deliverSupport` (alerts, the broadcast tally), `TestHooks` + `PlatformStaging` | 3, 6 (the alert still shows; the tally still counts) |
| `StreamCrawlSource` | `CRAWL_ORDER`, `passCrawl`, `rodney ticker`, client `LowerThird` | 2 |
| `Events.PlayerLoggedIn` | every `EventApi.restrictSubscribe` list for that kind (add `CapitalLogic` where one exists) | 5 |
| the office roster | `OfficeCatalogue`, `office list`, governance.md's table, **tests that count eleven seats** | 1 |
| `RecordApi.wipe`'s after-steps | groups re-seed, `PackApi.reprovision` (+ `CapitalApi.recompute`) | 14 |
| `standing` view | `help standing`, `lint:view-keys` | 3 |

No class gains a mixin; no value moves off a row (P20 n/a); no file moves (P26 n/a).

## Convergence and divergence

- **C1.** Ledger ↔ `producer_events`/`archive_events`; Api ↔ `ProducerApi`; boot fold ↔ `ProducerStandings`; posted
  snapshot ↔ `edition`; office + organization + pens ↔ the Archive; unlinked identity ↔ `stream-arrival`; web page ↔
  `Conduct`; deed ↔ `first-arrival`.
- **C2.** Nothing is replaced that survives: the two zero branches are deleted in W0.
- **C3.** `CapitalLine` is a ledger line and says so; `CapitalEntry` is the inbound fact (one type, the `record` door's).
- **C4.** Four `*Standings` singletons and three per-stock Apis now look alike — intended (one per stock); the
  api-normalization pass may fold the warm singletons.
- **C5. Deliberate divergences.** (a) No materialized `capital` collection: the ledger is small and kept, a persisted
  projection keyed by character would be kept-mirrors-wiped (P6). (b) Plain `<service>:<id>` holders, not hashes: the
  fold must go line → account, which a hash cannot (P19 — the arrival key only ever goes account → key). (c) Not a
  `filed` document: lines are indexed, unbounded and never read by path.
- **C6.** `STOCK_LEVEL`'s account roll-up now has two shapes (producer sums members; capital answers the Compact
  subject) — logged for api-normalization-slate Part 8 at the sweep.

## Plan-level decisions

- **D1 — Storage.** A new collection `capital_ledger`, `reset: keep` (*real-money record; the wipe and it never touch*),
  append-only, one `CapitalLine` per fact. Reversals, matches and the two terms acts are lines of their own kind.
- **D2 — The holder is the platform identity, always.** A gift's line is keyed `<service>:<platformId>` whether or not
  an account is linked. **Attaching is derived, never written**: an account answers for the lines of the identities it
  has linked. So a held gift, a wipe, and a fresh start are the same case, and no line ever names an account.
- **D3 — The fold.** `CapitalStandings` holds, in memory: units per holder, the Compact subject each holder answers to,
  units per subject, the terms' state, and each era's weight. Warmed at boot from the whole ledger (`recompute`), moved
  by `record`/`reverse`, re-answered per account by `accountChanged`. `standingOf(subject)` = that subject's units ×
  era weight, banded by the shared thresholds; `standingForAccount` sums it over `members` (only the Compact subject is
  non-zero) — both sync, both the same map, so the floor's read and `standing` cannot disagree.
- **D4 — Where an account changes.** `accountChanged(userId)` is called from `Application.linkProvider`,
  `unlinkProvider`, the YouTube step-up, `CompactLogic.designateCompactCharacter`, and `CapitalLogic`'s own
  `PlayerLoggedIn` listener; `recompute` at boot and after `RecordApi.wipe`. One unit test per site.
- **D5 — Valuation is the row's.** Readers pass raw facts (`money: {tier?, prime?, bits?, amountMicros?, currency?,
  level?, months?}`, `eventId`); `CapitalSplit.valueOf` turns them into cents with the row in effect at the event's
  time. Integer cents and centi-units throughout; `kept` rounds half up, `net = paid − kept` (so $4.99 → $2.50 / $2.49,
  the transcript's figures); units = net × rate, rounded half even. Shipped rows: Twitch `sub` (tiers 4.99 / 9.99 /
  24.99, kept 0.5), `gift` (per sub × count), `bits` (`netEach` 0.01); YouTube `superchat` (kept 0.3); Kick `sub`
  (4.99, kept 0.05). Each product's `words` is the line's Liquid template, so a line is worded by its row.
- **D6 — What a gift becomes.** `record` writes exactly one gift line with an `outcome`: `off-air` (no receiving host
  on air), `no-terms` (none posted, or withdrawn), `not-usd`, `unpriced`, `anonymous` — each zero units — else
  `minted`, with the posted version and rate. Only `minted` lines carry units. `--ledger` lists `minted` lines and
  their reversals; `--held` lists the rest under the asker's linked identities.
- **D7 — The receiving side is data.** A `capital-split` row names the **one channel** on its service whose money is the
  project's (`channel:`). An event on any other channel is not a capital fact and is not recorded; *on air* means a
  host whose own channel is that one has phase ≠ `offline`. `dispatchSupport` calls `CapitalApi.record` **before** its
  no-host return, so an off-air event on a receiving channel is recorded. Shipped with `channel: ''` (F4).
- **D8 — Posting is a line.** `post`: ask the office → `freezeEdition` of the draft → a `post` line (`version` = posts
  so far + 1, `rate` and `era` from the draft, `by`). `withdraw`: a `withdraw` line. The terms' state is the newest of
  the two kinds; minting asks the fold's state at the event's arrival. No flag, no setting, no deploy step: an install
  with no `post` line mints nothing.
- **D9 — The era's weight is not the Receiver-General's.** `era` rows ship in the **compact-law** pack under
  `/compact/law/` (installer-only writes, like law); the fold reads `weight` at warm. W0 proves (P23) that neither the
  Receiver-General's title nor the `/compact` holder can write it at runtime, and records who can.
- **D10 — The office is asked in one place.** `CapitalLogic` asks `CompactApi.holdsOffice(actor, 'receiver-general')`
  for `post`/`withdraw`/`reverse` and answers a refusal row otherwise. The row: `branch: executive`,
  `origin: established`, `appointedBy: prime-minister`, `createdBy:` G4's provision. Organization `/compact/capital`
  (`appointingAuthority: {kind: office, office: receiver-general}`) holds title to `/compact/capital` and
  `/ops/capital`, so the draft and the split rows are edited by the seat with no bypass.
- **D11 — Matched-plus-one.** `CompactApi.charterBeneficiary()` is the founder recognizer read as *who receives*; the
  match's holder is the fixed key `charter:match`, which the fold answers to that account's Compact subject. One
  `match` line per `minted` line (same units, `cites` it), one `plus-one` line at the first `post` ever. No mint-path
  branch asks who anyone is. (G5 may move the call site or add a fold rule.)
- **D12 — The deed is derived from the ledger.** A person is a founding supporter when an identity they have linked has
  ever had a `minted` line (a later reversal does not undo it). `CapitalLogic` writes
  `recordChronicleOnce('founding-supporter', …)` on the **Compact character's loaded body**: at once if it is in the
  world, otherwise from the `PlayerLoggedIn` listener when that body next enters. `chronicles` is wiped; the deed
  returns the same way after a wipe, once the account links again. Nothing is added to `Avatar`.
- **D13 — One writer at a time.** Every ledger write runs through one promise queue in `CapitalLogic`: the duplicate
  check, the `day#n` allocation, the line, its match, the fold, then the poke (`durableSubject` = the Compact subject).
- **D14 — Reversal.** `reverse` writes a `reversal` line (`cites`, `reference`, `reason`, negative units, the original's
  rate and era) and, per G5, its match's. A line reverses once. `by: 'platform'` is the seam for a platform-sent
  refund; no reader calls it.
- **D15 — Dates.** Lines store real milliseconds (real money, real broadcasts); `day` and printed times use the
  broadcast's zone (`getBroadcastZone()`), UTC off air.
- **D16 — The web.** `GET /api/front/terms` returns `CapitalApi.terms()`; `Terms.tsx` renders it at `/?terms`.
  `panterasbox.com/terms` is a redirect at the host (deployment), not a client router.
- **D17 — The crawl line** is the posted edition's `tickerLine`, offered as source `terms` (before `door`) **only to a
  host on a receiving channel** — another streamer's ticker never promises standing for their own channel.
- **D18 — The floor seam** is exactly `InfluenceApi.standingOf(subject,'capital')` / `standingForHost(host,'capital')`.
  No other read is exported for the floor.

## ⭐⭐ Host placement

| thing | host | what that claims about the rest |
|---|---|---|
| all capital state | the ledger, by platform identity | a person who never gave holds nothing — no field on `Avatar`, `User` or any app |
| the fold | `CapitalStandings` (one singleton) | — |
| `money`, `eventId` | `NormalizedSupport` | optional; raids and follows never carry them (F1) |
| `channel` | each `capital-split` row | 3 of 3 rows mean it |
| `rate`, `era`, `short`, `tickerLine` | the one `capital-terms` row | — |
| the three office acts | `CapitalLogic`, asked of the seat | no validator, no mixin on Character |
| the deed | the Compact character's chronicle, via the existing `PersonaMixin` method | — |
| `fund` | `AccountStandingPayload` | sent for every account (F3) |

**For the owner's eye (P2) — each needs an answer before `/build`:**

- **F1.** `NormalizedSupport` gains `money`/`eventId` for all seven kinds; five can carry money (sub, gift, bits,
  member, superchat), two never do (raid, follow). Optional and absent, not a "no".
- **F2.** `charterBeneficiary()` is a second read of the founder recognizer, with one caller. It asks *who receives*,
  never *may this person* — but it is the first founder read outside seating the Prime Minister.
- **F3.** The Fund band is sent for every account; at go-live a handful are above the lowest band. The chip stops
  being hatched for everyone (the requirements' screen line).
- **F4.** The receiving channels are data the owner fills in before posting. Empty, nothing is recorded and
  `capital post` still succeeds (a warning in the log only — a reply line would be a product addition).
- **F5.** The terms crawl line reaches only hosts on a receiving channel: one host today.

## Convention conformance

- Rows: kinds at `<root>/kinds/`; in-tree dirs `terms`, `splits`, `eras`; the office/organization/pen rows beside their
  precedents; `lint:row-repeats`, `lint:document-kinds`, `lint:instanceable`.
- Module scope declares; `CapitalApi` ends with `SecurityApi.decorateApiClass`; `CapitalLogic extends ApiLogic`,
  `@internal`, gated `FromModule('/api/capital#CapitalApi')`; `Collections.CapitalLedger` (no literal).
- **P3** every non-minting outcome is a recorded line; a malformed split row is a typed throw at parse and the event is
  recorded `unpriced` with a warning; a duplicate event is a skip. **P4** no pack boundary crossed (kernel + platform
  rows + one compact-law row). **P5** controllers print; `CapitalLogic` decides; readers do not value. **P6** above.
  **P7** split and terms rows are read by path on use; the fold stands at boot as the other three standings do.
  **P18/P20** no row line is deleted or moved. **P21** no class gains a cluster. **P22** no shim. **P23** D9 + W0's
  proof for `/compact/capital` (its ancestor `/compact` is the executive's: the sub-extent claim must win at the
  write *and* the read). **P24** `record`: one line, inside the queue, callable by StreamLogic only; `accountChanged`
  writes nothing stored. **P25** no code table: offices, splits, eras and channels are rows; the `outcome` and line
  `kind` vocabularies are the engine's own. **P1** table above; nothing generalized, so nothing left standing beside it.
- Gates: `lint:family` whole; by name `lint:schema` (+ `pnpm gen:schema`), `lint:record-reads` (add
  `/lib/standing/CapitalLine`), `lint:view-keys`, `lint:command-views`, `lint:one-word`, `lint:imports`,
  `lint:module-scope`, `lint:object-verbs`, `lint:lib-statics`, `lint:data-ideas`, `lint:wizard-axis`.

## Waves

- **W0 ✅ — the ledger and the seat (rows and skeleton).** D1, D3 (empty fold), D9, D10. `schema/capital_ledger.yaml` +
  `gen:schema`; `CapitalLine`; `CapitalApi`/`CapitalLogic`/`CapitalStandings` with `recompute` and the two sync reads;
  `InfluenceApi` forwards; the three kinds; the draft terms row (from the compact-law branch's revision with the
  2026-12-10 rulings applied: rate 1, the decay and Patreon lines struck, the two-parties paragraph), split rows, the
  `beta` era row; the Offices Act's **Schedule S.8** text (ruling 13) and the office, the Receivership organization, pens, title claims; the P23 proof; the line-id sequence on `CapitalLine` (ruling 12). *Accept:* capital is still zero
  everywhere; `office list` shows the seat vacant; gates green. Commit `feat(capital): the ledger, the fold and the seat`.
- **W1 ✅ — the terms, posted.** D8, D16, D17. `capital terms|post|withdraw`; reason rows; `/api/front/terms` + `Terms.tsx`
  + a footer link; the crawl source. *Accept:* drive 1, 2 and the page half of 11. Commit `feat(capital): posting the terms is the switch`.
- **W2 ✅ — money in, lines out.** D2, D5, D6, D7, D11, D13. `money`/`eventId` in the three readers (+ staging widened:
  tier, prime, a Super Chat's amount and currency); `dispatchSupport` → `record`; `CapitalSplit` (rows for every ruling-9 channel; a membership price row per level); the **`twitch:prime`** holder for Prime subs (ruling 10 — a holder key no account can link; record the D-line); match and plus-one per ruling 11 (held gifts matched, the founder's own not, reversal reverses its match, plus one once).
  *Accept:* unit tests for every outcome, both rates, a redelivered event, the invariant (*supporters + 1 ≤ founder*
  after every write); drive 4, 6, 8, 10, 11. Commit `feat(capital): gifts become lines`.
- **W3 ✅ — what a supporter sees.** D4. `standing`'s Fund line and its two options; `Login` sends `fund`; the client chip;
  the `accountChanged` sites; help. *Accept:* drive 3, 7. Commit `feat(capital): standing reads the ledger`.
- **W4 ✅ — the deed and the reversal.** D12, D14. The `PlayerLoggedIn` listener; `capital reverse` and **`capital lines <who>`** (ruling 12); every refusal and line in the requirements' § Words verbatim. *Accept:* drive 5, 9.
  Commit `feat(capital): the founding supporter deed; reversals`.
- **W5 — survival and the seam.** D18. `TestHooks.forceReset`; `recompute` after a wipe; the restart and reset reads;
  a tally over capital positions through the existing conviction count; the wire flow; `docs/subsystems/capital.md`
  (new file — index lines are the sweep's). *Accept:* drive 12, 13, 14, then the whole blocking drive in order.
  Commit `feat(capital): survives a restart and the reset`.

Each wave lands alone: W0 changes no figure; W1 posts terms nothing reads; W2 mints lines nothing prints; W3–W5 add reads.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| read the terms | `capital terms` | innate platform view | the draft row; the posted edition | by path on use | none |
| post · withdraw | `capital post` · `withdraw` | innate; the seat is asked in the logic | the draft; the ledger | the fold's state, at boot | none |
| reverse | `capital reverse` | same | the cited line | `{day,n}` index | three required args — ⚠ a required arg with no default fails closed and silent: the view gives each a usage line |
| my ledger · held | `standing --ledger` · `--held` | innate | lines by holder | `arrivalKeys`-style: the asker's linked identities → `{holder}` index | two boolean options, pinned in `lint:view-keys` |
| a gift mints | — (an event) | — | the split row with a `channel`; a `post` line | `CapitalStandings` in `boot:` — **without the boot entry every read is zero and nothing says so** (a boot test asserts the singleton stands) | `FromModule` StreamLogic |
| the deed | — | — | a `minted` line | the listener armed in `CapitalStandings.warm` | — |
| the web page | — | footer link | `terms()` | route registered in `FrontRoutes` | none (anonymous) |

## Acceptance-criteria coverage

| criterion | waves | drive |
|---|---|---|
| a linked viewer sees the line and the standing at once | W2, W3 | 3, 6 |
| an unlinked viewer's gift counts the moment they link | W2, W3 (D2, D4) | 7 |
| off-air never mints; a reversal is its own line | W2, W4 | 8, 9 |
| the founder's majority holds on every mint | W2 (D11, the invariant test) | 4, 12 |
| terms readable in game and on the web before the first mint; nothing mints unposted | W1, W2 (D8) | 1, 2, 11 |
| survives a restart, the reset, a fresh start's carry-over | W5 (D1, D2 — carry-over needs no code: no line names an account) | 13, 14 |
| ships off | W0–W2 (D8: no `post` line at install) | 1 |

## Test & gate strategy

Unit: `CapitalSplit` arithmetic (every shipped product, rounding, a dated second entry); `CapitalLogic` outcomes, the
queue, idempotency, the invariant; the fold against a hand ledger; each `accountChanged` site; the office refusal;
the deed (online, offline-then-login, second gift). Wire (`packages/wire`): steps 3 and 5. The drive proves the rest.

| step | pace | staged by | wave |
|---|---|---|---|
| 1 draft shown · on-air gift mints nothing · `post` refused | instant | a second cast member; `stageTwitch support` | W1/W2 |
| 2 `post` by the vacant seat's default holder | instant | a cast member seated Prime Minister (the `office` cast option) | W1 |
| 3 live, linked tier-1 sub → line, band | instant (player, wire) | streamer cast + `stageTwitch` | W3 |
| 4 the match line | instant | — | W2 |
| 5 the deed once; none on the second gift | instant (player, wire) | — | W4 |
| 6 bits · gift sub · USD Super Chat · Kick sub · yen Super Chat | instant | `stageTwitch`, `stageSupport` | W2 |
| 7 unlinked bits → link → attached, `--held` empty | instant | `#linkAccounts` after the event | W3 |
| 8 off-air gift | instant | `rodney` offline | W2 |
| 9 `capital reverse` | instant | — | W4 |
| 10 rate 2 mid-broadcast | instant | edit the draft, `post` | W2 |
| 11 `withdraw` | instant | — | W1/W2 |
| 12 the Capital House count | instant | positions on a capital target | W5 |
| 13 restart | staged | the harness restart | W5 |
| 14 the nightly reset, forced | staged | **`TestHooks.forceReset` (owed, S12)** | W5 |

All fourteen are the **blocking drive**; none is a span step. **Soak drive:** `capital-month` — a month of broadcasts,
lines across months (the requirements' decay clause is struck with decay; the lane runs it when a rate is set).
`pnpm test` at code-complete and `/finalize` only; `test:near` + `lint:family` between.

## Risks & opens

1. **A missed `accountChanged` is a silent wrong vote** (a link or a Compact-character change the fold never heard).
   Mitigated by the per-site tests and the login refresh; the audit should grep every writer of `User.*ProfileId` and
   `compactCharacterId`.
2. **Twitch renewals are seen only when shared in chat**, and list price is the US price whatever the viewer paid
   (ruling 5). Both are what the read can know; the terms should not promise more.
3. **No platform sends refunds** (top of plan). **Off-air recording exists only where a read is up**: YouTube's chat read
   ends with the stream, so off-air YouTube money never arrives at all.
4. **`StandingController` is edited by build-1 too.** This build touches only the Fund line and the two options; merge
   master before W3 and again before the MR.
5. **The deed after a wipe or a Compact-character change** comes back only when the account links again, and lands on
   the Compact character of the moment (an earlier one keeps its own row).
6. **Band thresholds are one shared setting** tuned for the other stocks; capital's band for a given unit count is
   whatever they say. Stop and ask rather than add a capital threshold.
7. **`freezeEdition` / `pagesOf` on a new `paper` kind** — paper.md still says *closed kind table*; verify in W0.
8. **The redirect for `/terms`** is hosting's (build-2). **The first live mint stays gated** on the archive, a passed
   restore drill and the terms carrying the six statements — nothing in this build posts terms.
9. Stop and ask on: a `createdBy` the catalogue refuses (S.8 must exist first); a refusal the P23 proof finds.

## Deferred seams

- Platform-sent reversals → `reverse(..., by: 'platform')`; Patreon and any later source → `record` (a new `service`
  and split row) — [giving-slate](../slates/society/giving-slate.md).
- The 1.0 era weight and a second era → the `era` row; transfer → the Capital Standing Act (compact-law).
- Hash-chaining the ledger → data-and-backups-slate. A public funders list → giving-slate open question 3.
- Consumer standing from stream events → go-live-slate § 14.3.

## Critical files

`packages/server/src/mud/api/influence.ts` · `api/producer.ts` · `platform/idea/api/ProducerLogic.ts` ·
`platform/idea/standings/ProducerStandings.ts` · `platform/idea/api/StreamLogic.ts` (`dispatchSupport`,
`deliverSupport`, `linkedAccountOf`, `gatherCrawl`) · `api/stream.ts` · `backend/{Twitch,Youtube,Kick}RelayReader.ts`,
`YoutubeClient.ts`, `TestHooks.ts`, `Application.ts`, `FrontRoutes.ts` · `platform/idea/registry/OfficeRegistry.ts` ·
`api/compact.ts` · `lib/character/Persona.ts` · `platform/idea/cmd/social/people/StandingController.ts` ·
`platform/idea/Login.ts` · `schema/archive_events.yaml`, `schema/producer_events.yaml` ·
`packages/content/platform/pack.yaml`, `content/compact/{archive.yaml,offices/}`, `content/ops/archive/`,
`content/kinds/{office,pen}.yaml`, `content/kinds/paper/edition.yaml` · `packages/content/compact-law/content/law/offices-act.yaml` ·
`docs/subsystems/{influence,governance,chronicle,livestream,document-store,record-layer,paper}.md` ·
`origin/design/2026-12-05-compact-law:docs/compact/governance/beta-standing-terms.md`.

## Build log

- **W0 ✅ (13fd4d5647).** Ledger, fold, seat. Decided in the build:
  - **B1 — eras ship by `dir: eras` at `/compact/eras/<key>`**, not `/compact/law/eras/`: an in-tree kind lands at its
    content-relative path (so `law/eras/` would have landed at `/law/eras/`, outside `/compact`), and the law kind ships
    everything under `law/`, so an `eras` dir there would also be read as law. The P23 proof
    (`AccessRegistry.capital.test.ts`): the Receiver-General writes `/compact/capital/**` and cannot write
    `/compact/eras/**`; who can is the holder of `/compact` — the Prime Minister's seat, as with `/compact/law` today.
  - **B2 — the line reference is `n` alone** (unique, ledger-wide — `#1031`), `day` the printed date; the plan's
    `{day,n}` unique index became `{n}` (the transcript's ids are ledger-wide).
  - **B3 — the fold lives on `CapitalStandings`** (`getFold()`, gated to `CapitalLogic#CapitalLogic`); with no singleton
    every read is zero (tests, pre-boot). A fourth copy of the shared band-threshold reader sits in `CapitalLogic`
    (the three stock logics each have one — C4).
  - **B4 — a split's `channel` is the receiving channel's HANDLE** (the login, as the streamer's program names it — what
    `channelHosts` compares), optional; absent = nothing recorded. A required empty string failed the pack's install.
  - **B5 — product keys:** a split product is the support kind, refined by two money flags (`prime` → `prime`,
    `sticker` → `supersticker`); a product names `netEach`, or `price`/`prices` (by tier)/`levels` (by membership level)
    with `kept`, or only `kept` when the platform sends the amount. Each has `label`, `words` and an optional `held`
    template (the held line's own wording, *500 bits on Twitch*).
  - Gates: `accountChanged` admits the link routes through `SecurityPolicies.NetworkBoundary` (backend callers have no
    module id).
- **W1 ✅ (3851001968).** Terms, post, withdraw, the web page, the crawl line.
  - **B6 — the fold stands as `CapitalApi`'s declared `needs`**, not a `boot:` entry: `lint:boot-entries` is a ceiling
    that may never rise (69), and an Api's `static needs` is the sanctioned way an Api stands what its sync reads need.
  - **B7 — `capital` is `requiresAwake`** (`lint:command-views`: a body verb must say how it behaves asleep).
  - **B8 — `CapitalApi.crawlLineFor(channels)`** is the crawl's question (gated to StreamLogic), offered as source
    `terms` before `door` only to a host whose own channel a split row names.
  - **B9 — printed times** use the zone of the last broadcast a line was dated in (the fold keeps it), else UTC.
- **W2 ✅ (927d8ed723).** Money in, lines out.
  - **B10 — the Receiver-General's acts read the acting person** (`ExecutionContextApi.getActor()`), not a `Stuff`
    parameter: `lint:object-verbs` refuses a subject-first static on a non-orchestrator Api. Same for `ledger`.
  - **B11 — `valueOf` answers `{ok}`**: an `'outcome' in value` discriminant counted as a duck probe.
  - **B12 — Prime subs are not matched** (ruling 11 matches *supporter* units; Prime is held by Twitch and counts for
    nobody, so the majority needs no match for it).
  - **B13 — `BroadcastRecorder.currentBroadcast()`** (the open log's title, start and zone) is what a gift line cites;
    one method on the mixin whose header is the broadcast's record.
- **W3 ✅ (686a88bfab).** `standing` reads the ledger.
  - **B14 — the Fund line shows its beta units** (the transcript's *beta — 37.50 units*), a deliberate exception to
    register D6's bands-only rule that the requirements' transcript makes; the standing test pins it. Its wording is
    `CapitalApi.fundLine` (controller-decisions/functions ceilings held).
  - The login listener (D4) arms at the standings' warm; `TestHooks.#linkAccounts` calls `accountChanged` too, so a
    staged link is the real one.
- **W4 ✅ (7a10910768).** The deed, `capital reverse`, `capital lines`.
  - **B15 — `capital lines <who>` resolves an online character, or a platform handle** (`twitch:name` — an unlinked
    giver by the name they gave under, or the account that has it linked), or `twitch:prime`: no offline lookup of a
    character by name exists. ⚠ **Product gap (P16), drafted:** three refusals and two lines are not in § Words —
    *"Line #N carries no standing to reverse."*, *"There are no drafted terms to post."*, *"Nobody called X — name a
    character, or a platform handle like twitch:name."*, the `capital lines` heading *"Capital lines under X, newest
    first:"* / *"Total: N units."*, and the terms page's draft/withdrawn headings. Put to the owner in the MR.
- **W5 (this commit).** `TestHooks.forceReset` (+ `/auth/test-force-reset`, harness `forceReset()`);
  `TestHooks.capitalCount` (the Capital House count's staged twin — the floor's verbs are build-1's — holding real
  capital positions and reading `ConvictionApi.quorumWeight`); `recompute` after `RecordApi.wipe`; the drive
  `packages/wire/tests/capital-faucet.dirty.wire.test.ts`; `docs/subsystems/capital.md`.

**master 990e6f5c77..(merge 4529c0b7f8):** brings the House Rules Act, law-kind and interpretation-act edits in
compact-law, the lounge's house rules, `tools/source-fingerprint` · drive: untouched (no capital, stream or standing
path) · suite: re-runs at the next suite moment · cost: 0.

## Drive record

`packages/wire/tests/capital-faucet.dirty.wire.test.ts`, `reset:db` before each full run, port 2019.

- **Run 1 — 10/14.** Failed 2, 9, 11, 14. Found: the login listener ran in the emitter's frame, where `getFold` refused
  it (every login logged an error); the deed was granted only at login, while a fresh character after the reset
  attaches through its Compact designation; `capital lines <handle>` called the gated `PlayerApi.accountOfLogin`
  (whose account a handle is stays private — it reads the platform profile's id now); the drive's own text folding
  kept newlines (2, 11). Fixed in `888a260bfd`.
- **Run 2 — 13/14.** Step 14: the same class one call deeper — the listener's `CompactApi.charterBeneficiary()` was
  refused too. A logic may not open a root, so the listener moved to `CapitalApi` (its need arms it; any capital
  call re-arms it once the event bus stands) and runs the answer under the Api's root, into the gated
  `CapitalLogic.answerLogin`.
- **Run 3 — 14/14**, no capital errors in either world's log (boot, and after the restart).
- **Run 4 — 14/15** (after one standing, the labor rename and alpha; the script grew step 12½, a merit award). Step 14
  failed on its own check: the ledger compared across the reset included the Make award, which goes with the wiped
  character. The check now compares Fund's lines (`bfa6aba0a6`).
- **Run 5 — 15/15.**
- **The walk** (`e2e/tests/capital-faucet-walk.spec.ts`) — 6/6 stations, on a fresh `reset:db`; it assumes no terms
  have been posted yet, so it fails at station 1 on the database a drive just used.

Soak drive: `capital-month`.

## Time to merge (updated at run 3)
| remaining step | est. | basis |
|---|---|---|
| owner review (+ the P16 words in the MR) | — | — |
| `/finalize`: merge master, audit, `lint:family`, the suite, re-drive | ~1h30 | this build: family ~15 min, drive ~35 min (run 3), suite ~45 min |


## Review: one standing (owner, 2026-12-11)

**The owner's ruling so far:** fold capital's standing reads into the standing Api and rename `InfluenceApi` →
**`StandingApi`**; slate the rest. And the open question: *"I'm not sure what it is we're encapsulating here but its not
capital … standing is standing and that would all just go in standingApi … the PM is going to also need similar tooling
for labor standing awards that are merit based. consumer standing … may also want similar controls"* — and *"take a
real look"* at fixing the Consumer/Producer Apis now rather than slating them.

**What the look found (2026-12-11):**
- `ConsumerApi` / `ProducerApi` have **three callers outside the standing code**: `StandingController`
  (`ConsumerApi.participationOf`, the Play line's words) and `TestHarnessLogic` (one `append` each, staging). Every
  other mention is the stock's own logic, its event/standing classes (doc comments), `InfluenceApi`, and ~21 test files.
  Folding them is **small and mechanical**, not the api-normalization pass it looked like.
- `CapitalApi`'s 13 statics are three things, not one:
  1. **standing reads** (`standingOf`, `standingForAccount`, `fundLine`) — standing;
  2. **a ledger of awards with office-held acts** (`record`, `reverse`, `lines`, `ledger`, `post`/`withdraw`/`terms`,
     `accountChanged`, `recompute`) — the owner's point: these are not capital's. A merit-based labor award by the Prime
     Minister is the same shape: a line awarding a chamber's standing to a holder, citing a reason, reversible, listed,
     under posted terms, filed by an office;
  3. **payment integration** (valuing a platform's money from its split row, the on-air gate, the event id) — backend
     wiring that feeds the ledger; it is the stream intake's, not standing's.

**Proposal — converge on one standing:**
- **`StandingApi`** (renamed from `InfluenceApi`): the only standing surface. Reads for every chamber (`standingOf`,
  `standingForAccount`, `standingForHost`, `bandOf`, the line `standing` prints), and **the standing ledger**: an award
  line in a chamber (`award` — the intake's door for Fund now, an office's for merit awards later), `reverse`, `lines`, a
  holder's own ledger, and per-chamber **posted terms** (`post` / `withdraw` / `terms`) — each act asked of the office
  the chamber's row names (Fund → the Receiver-General; Make → the Prime Minister, when merit awards ship).
- **Earning sources, not Apis:** Play's command tap, Make's engagement tap, Fund's support intake. Internal logic behind
  `StandingApi`; `ConsumerApi` and `ProducerApi` are deleted (their two outside callers move to `StandingApi`).
- **Payment integration** stays where the money arrives: the readers and the stream intake value a gift
  (`CapitalSplit`, the receiving channel, on air) and hand `StandingApi` an award line for the Fund chamber.
- **Storage:** `capital_ledger` becomes the **standing ledger** (a `stock` field on every line). Holders stay durable
  keys — a platform identity for Fund (so held gifts still attach on link), a character or account for an office award.

**Product questions this opens (the requirements' surface — the owner's):**
1. **The verbs.** `capital terms|post|withdraw|lines|reverse` → `standing` subcommands naming the chamber (`standing
   terms fund`, `standing post fund`, `standing reverse #1031 …`, `standing lines <who>`)? Or keep `capital` as Fund's
   noun and add the others' later?
2. **Who acts per chamber** — Fund: the Receiver-General (as built); Make: the Prime Minister; Play: none yet?
3. **Merit awards themselves** (an office awarding Make standing) — the shape only in this build, or the verb too?

**Cost (estimated):** the rename + Consumer/Producer fold-in: ~2–3 h, mechanical (≈30 files, mostly tests). The
standing ledger (generalizing capital's ledger, terms and acts by chamber; `CapitalApi` deleted): ~a day, a schema
change, the surface rulings above, the drive re-written, and a re-drive. Together they push `/merge` by about a day.

### Re-plan in review — one standing (owner rulings 14–16, 2026-12-11)

The owner: verbs → `standing` subcommands; Fund's office the Receiver-General, Make's the Prime Minister; merit awards
ship now. Waves, each landable, each ending at typecheck + touched tests + the gates it moves:

- **R1 — one standing Api.** `InfluenceApi` → **`StandingApi`** (`api/standing.ts`); `ConsumerApi` and `ProducerApi`
  deleted — their outside callers (`StandingController`'s `participationOf`, `TestHarnessLogic`'s two staging appends)
  and their logic singletons' gates move to `StandingApi`. `ConsumerLogic`/`ProducerLogic` stay: the Play and Make
  earning sources, internal.
- **R2 — the standing ledger.** `capital_ledger` → **`standing_ledger`** (every line carries `stock`); `CapitalLine` →
  `StandingLine`; `CapitalLogic` → `StandingLogic` (`/platform/idea/api/standing`); `CapitalStandings` → the ledger's
  fold, `LedgerStandings`, folding every chamber (a Make award adds to Make's figure, beside the engagement tap's).
  `CapitalApi` deleted: its acts are `StandingApi`'s, each asked of the office that **keeps** the chamber — a new
  optional field on the office row, `keeps: fund` (receiver-general) / `keeps: make` (prime-minister).
- **R3 — the verbs.** `standing terms|post|withdraw|award|lines|reverse` on the `standing` view; the `capital` view,
  its CitizenMixin entry and `governance/capital/` controllers deleted; reason rows `capital-*` → `standing-*`. The
  award: `standing award make <who> <units> <reason…>` — `<who>` a character (its account's Compact character is the
  holder), units > 0.
- **R4 — payment integration out of standing.** Valuing a platform's money (the split row, the receiving channel, US
  dollars, the event id's dedupe) is the stream intake's: `StreamLogic` values the gift and hands `StandingApi.record` a
  valued Fund gift; `CapitalSplit` moves to `lib/livestream/`. Standing decides only the standing facts (on air → minted
  or off-air, posted terms, the rate, the match).
**Landed (2026-12-11):** R1–R2 `7576e50301` · R3 `da3d91a364` · R4 `e32954e795` · R5 (this commit). Notes:
- `standing lines` and `standing reverse` refuse a non-keeper BEFORE looking a line up (nothing about the ledger is told
  to someone with no seat over it). Two refusal wordings now name the chamber's office instead of the Receiver-General
  (*"Reversing a line is the act of the office that keeps its chamber."*, *"Listing someone's lines is the act of a
  chamber's office."*) — for the owner.
- The need is idempotent (`LedgerStandings.isWarm`): in tests a function need runs on every call.
- `ConsumerApi`/`ProducerApi`'s test seams became `StandingApi.append|recompute|eventsFor(stock, …)`.
- A re-drive is owed once after R1–R5 (the drive's verbs changed; step 12½ is the merit award).

- **R5 — the drive and the docs.** The drive's verbs change (`capital …` → `standing …`), plus a step for the merit
  award; `docs/subsystems/capital.md` → `standing-ledger.md`; re-drive once after the batch.

## Master merges in the sweep

- master 576a…→cb8efe1428 (`dc6a2ff4d5`): brings the Carrying pocket-merge fix · drive/walk: untouched (no carrying in
  either) · suite: re-ran.
- master cb8efe1428→origin at `7cc212da8d`: brings first-hour (`profile` → `score`, coin on hand and a settlement quote
  in BankingLogic, the bare `teleport`), data-capacity (TestAuthRoutes, the wire harness's crowd/session/world, bench) ·
  drive/walk: untouched — StandingController changed in a comment only, the drive touches no bank, profile or
  teleport; the harness and test-login changes are how the runs log in, not what they prove · conflicts: `influence.ts`
  stays deleted (master had renamed a comment in it), ProfileLogic.test spies `StandingApi` · suite + lint:family +
  typecheck: re-run.
