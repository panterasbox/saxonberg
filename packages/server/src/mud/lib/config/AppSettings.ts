/**
 * AppSettings — the singleton application-config record.
 *
 * A `Document` (plain MongoDB row, NOT Stuff) holding a single open
 * key/value bag of application-wide, operator-managed settings. The fourth
 * config category beyond per-player `settings` (`EnvironmentMixin`),
 * per-Stuff `Propertied`, and client-UI-state; distinct from infra/secrets
 * (`.env` / Parameter Store).
 *
 * The persisted state is a SINGLE generic `values` bag, never a field per
 * setting — `persistentFields = ['values']` never grows; adding a setting
 * is a YAML entry (`mud/config/app-settings.yaml`) plus a consumer.
 *
 * **The values live in the DB, seeded from YAML — there are no code-side
 * defaults.** The `platform` content pack's `settings` kind (merge-missing)
 * populates the row from `app-settings.yaml`; this Document is pure
 * persistence + an in-memory cache. `warm()` loads the seeded row into the
 * cache at boot so the synchronous read surface (`AppApi`) never awaits.
 */

import { Document } from "../persistence/Document";
import { Collections } from "../persistence/Collections";
import { SecurityApi } from "../../api/security";
import type { FieldMeta } from "../mixin";
import { BankingApi } from '../../api/banking';

/**
 * The blessed application-setting keys. Consumers reference these constants
 * (typo → compile error) instead of bare strings. The values themselves
 * live in `mud/config/app-settings.yaml`; this is just the typed key
 * vocabulary the engine reads.
 */
/**
 * The ONE code-side fallback: a world where no pack ships
 * `defaultStartLocation` (a platform-only boot) lands a new avatar in the
 * void rather than nowhere. Every other key has no default — the packs'
 * `settings` kind is the source of values.
 */
export const AppSettingFallbacks: Readonly<Record<string, string>> = {
  defaultStartLocation: "/platform/place/void",
};

export const AppSettingKeys = {
  /**
   * Where a brand-new avatar's `startLocation` is initialized at mint time
   * — the post-char-gen / guest / signup spawn default, and nothing else.
   */
  defaultStartLocation: "defaultStartLocation",

  /**
   * Where an orphaned `HasInteractive` evacuates when its container
   * destructs with no outer (`Container.cleanupOnDestruct`).
   */
  evacuationFallback: "evacuationFallback",

  /**
   * Reactions — at/above this many reactions on one act, the per-emote
   * fan-out line is suppressed in favour of the batched counter. See
   * docs/subsystems/reactions.md.
   */
  reactionsThreshold: "reactions.threshold",

  /** Reactions — the fixed-cadence flush window in ms (clamped 150–250). */
  reactionsCadenceMs: "reactions.cadenceMs",

  /** Reactions — cap on the per-recipient familiar-biased sample. */
  reactionsSampleCap: "reactions.sampleCap",

  /**
   * Forums anti-snowball (display-only) — the displayed vote score is
   * suppressed until an entry has at least this many votes OR has aged
   * `forums.antiSnowball.minMinutes`. Server ranking always uses true
   * scores; this gates only the rendered number. See
   * docs/subsystems/forums.md.
   */
  forumsAntiSnowballMinVotes: "forums.antiSnowball.minVotes",

  /** Forums anti-snowball — minutes-since-creation that reveals the score. */
  forumsAntiSnowballMinMinutes: "forums.antiSnowball.minMinutes",

  /**
   * Renown — the value-function parameters (GOVERNANCE-OWNED ordinary law,
   * not deployment config). The engine ships the scoring algorithm; these
   * numbers are the polity's *declared values*, applied at recompute time
   * so re-legislating them re-scores history without rewriting the log.
   * The entrenched invariants (notoriety→zero governance weight, the
   * `engagement × renown` form, `renown × no-participation = nothing`) are
   * CODE, never keys. See docs/requirements/renown-requirements.md.
   */
  /** Renown — JSON `{esteem, notoriety}` decay half-lives in game-seconds. */
  renownDecayHalfLives: "renown.decayHalfLives",
  /** Renown — JSON `{tag: multiplier}` context/act weighting (default 1). */
  renownContextMultipliers: "renown.contextMultipliers",
  /** Renown — scalar quality weight applied to the standing. */
  renownQualityWeight: "renown.qualityWeight",
  /**
   * Renown — the per-listener worth of *being heard* (a passive
   * reception). Small and positive; far below a reaction. The reception
   * contribution to a scope is `receptionValence × log(1 + Σ decayed
   * receptions)` — log-saturating, so the first public messages matter far
   * more than the thousandth.
   */
  renownReceptionValence: "renown.receptionValence",
  /**
   * Renown — the per-`(speaker, listener)` dedup window in GAME-seconds:
   * hearing the same speaker again within the window mints no new
   * reception signal (reward reaching *new* people, not repetition / spam).
   */
  renownReceptionWindowS: "renown.receptionWindowS",

  /**
   * The play bucket — the width, in REAL seconds, of one player's activity
   * that draw counts once (Standing Act S.1; set by law).
   */
  laborBucketSeconds: "labor.bucketSeconds",
  /**
   * Renown's band cutoffs — JSON `[{name, min}]` mapping a renown scalar to
   * its tier. The chambers band on their own ladders (Standing Act S.3,
   * `standing.bands.*`); this key is renown's alone.
   */
  influenceBandThresholds: "influence.bandThresholds",
  /**
   * Conviction — the linear build-up period, in GAME seconds (Standing Act
   * S.4; floor D10, D12). A position on a standing-counted vote weighs
   * `scalar × clamp01((now − sinceS) / buildPeriod)`: full after one period
   * held unbroken; a changed answer restarts it. Read by the floor's count
   * (`VoteApi.houseCount` takes it as an argument).
   */
  convictionBuildPeriodSeconds: "conviction.buildPeriodSeconds",
  /**
   * ⭐ The Standing Act's numbers (the standing build, D4–D5) — every one
   * SET BY LAW: the settings row holds the law's projection
   * (`AppApi.projectLaw`), no settings file seeds them, and `config`
   * refuses them (`set-by-law`). Absent law, the reader skips (D4).
   *
   * The week (Schedule A.1): JSON `{day, hour, zone}` — the zoned weekday
   * and hour a standing week opens.
   */
  standingWeekOpens: "standing.week.opens",
  /** Draw as content author (A.2): Make per player-bucket that touched the author's content. */
  standingMakeContentRate: "standing.make.contentRate",
  /** Draw as developer (A.3): Make per player-bucket that ran a verified clause, by weight. */
  standingMakeCodeRate: "standing.make.codeRate",
  /** The meter's name (A.4), stamped on every draw line — `provisional` at alpha. */
  standingMakeMeter: "standing.make.meter",
  /** Play's weekly cap across every scheduled trope (C.1). */
  standingPlayWeeklyCap: "standing.play.weeklyCap",
  /** The most debt an account may carry (C.2). */
  standingPlayDebtCeiling: "standing.play.debtCeiling",
  /** The half-life of Make and Play, in REAL seconds (S.2). */
  standingHalfLifeSeconds: "standing.halfLifeSeconds",
  /** Play's band ladder (S.3): JSON `[{name, min}]`. */
  standingBandsPlay: "standing.bands.play",
  /** Make's band ladder (S.3): JSON `[{name, min}]`. */
  standingBandsMake: "standing.bands.make",
  /** Fund's band ladder (S.3): JSON `[{name, min}]`. */
  standingBandsFund: "standing.bands.fund",
  /**
   * The head floor (Votes Act 4.2): the standing a ballot's account needs
   * to count as a head under the double majority — set by law.
   */
  votesLaborHeadFloor: "votes.labor.headFloor",
  /**
   * The delegation cap (Votes Act S.1): the share of a house's standing one
   * delegate may carry before every delegation is scaled down — set by law.
   */
  votesDelegationCap: "votes.delegation.cap",
  /**
   * The legislature (floor D10; requirements Questions 3 — placeholders
   * until the Rules of the Floor are law). `carryShare`: a house carries a
   * bill when support exceeds oppose AND reaches this share of the house's
   * total weight. `quorumShare`: this share of the house's total weight must
   * hold support or oppose.
   */
  legislatureCarryShare: "legislature.carryShare",
  legislatureQuorumShare: "legislature.quorumShare",
  /**
   * A filed bill (or a filed version) with no second lapses after this many
   * GAME seconds (14 days; floor D12 — the game clock, never the wall).
   */
  legislatureSecondLapseSeconds: "legislature.secondLapseSeconds",
  /**
   * A bill on the floor that has not passed lapses this many GAME seconds
   * after it first went on the floor (60 days).
   */
  legislatureFloorLapseSeconds: "legislature.floorLapseSeconds",
  /** The Prime Minister's window on a passed bill, in GAME seconds (7 days); silence enacts at its end. */
  legislatureVetoWindowSeconds: "legislature.vetoWindowSeconds",
  /**
   * A house's count that crosses certifies itself this many GAME seconds
   * later (3 days) if it still carries then, unless its Speaker certified
   * it earlier or holds it.
   */
  legislatureCertifyWindowSeconds: "legislature.certifyWindowSeconds",
  /** A Speaker election's vote is open this many GAME seconds from nominations closing (7 days). */
  legislatureSpeakerVoteSeconds: "legislature.speakerVoteSeconds",

  /**
   * Traits — the disposition estimator dials (the personality layer). The
   * engine ships the derive-on-read accumulator + the form→define→entrench
   * lifecycle; these are the tunable numbers. The entrenched invariants
   * (derive-don't-track, game-time decay, the clamped-sum position) are
   * CODE, never keys. See docs/subsystems/trait.md.
   */
  /** Traits — evidence-weight decay half-life in GAME days. */
  traitsDecayHalfLifeDays: "traits.decayHalfLifeDays",
  /** Traits — evidence mass at or above which an axis is `defined`. */
  traitsDefinedThreshold: "traits.definedThreshold",
  /** Traits — evidence mass at or above which an axis is `entrenched`. */
  traitsEntrenchedThreshold: "traits.entrenchedThreshold",
  /** Traits — |position| at or above which an axis counts as "defining". */
  traitsPronouncedThreshold: "traits.pronouncedThreshold",
  /** Traits — scalar mapping raw compatibility into the regard range. */
  traitsCompatibilityScale: "traits.compatibilityScale",

  /**
   * Operator policy knobs lifted out of scattered module constants (the
   * pre-app-settings sweep). Each is a single-source limit an operator may
   * want to tune live; consumers read with a try/catch fallback to the
   * historical literal so a pre-warm/test read is still safe.
   */
  /** Chat — per-channel in-memory history ring cap (`ChannelCatalogue`). */
  chatHistoryCap: "chat.historyCap",
  /** Char-gen — minimum length (chars) of a chosen character name token. */
  chargenNameMinLength: "chargen.nameMinLength",
  /** Char-gen — maximum length (chars) of a chosen character name token. */
  chargenNameMaxLength: "chargen.nameMaxLength",
  /** Status — max rendered length (chars) of a Character's status one-liner. */
  statusMaxLength: "status.maxLength",

  /**
   * Behavior — the global **ambient-chatter pacing** dial. Multiplies
   * every *ambient* cadence brain's authored interval before jitter (a
   * stoic NPC stays relatively quieter, a chatty one relatively louder;
   * this dials the whole world's talkativeness at once during playtest).
   * `1.0` = author cadences as written; `2.0` = everything half as often.
   * Only `ambient` cadence brains are scaled — functional pollers
   * (`shifts`, `covers`) are exempt. See docs/subsystems/behavior.md
   * § Ambient pacing budget.
   */
  behaviorAmbientCadenceScale: "behavior.ambientCadenceScale",
  /**
   * Behavior — hard floor (ms) under which an *ambient* cadence brain's
   * effective interval may not fall, no matter what an author sets. The
   * anti-spam backstop ("nothing unprompted more often than this"). `0`
   * disables the floor (the code default when app-settings is unwarmed,
   * so unit tests keep their fast cadences).
   */
  behaviorAmbientCadenceFloorMs: "behavior.ambientCadenceFloorMs",

  /**
   * Behavior — ⭐⭐ **the deliberation beat.** How often (ms) a Behaved
   * host with `candidate` specs asks every candidate brain how much it
   * wants the next beat, and runs the one winner. ONE timer per agent,
   * whatever it has to choose between — which is what replaced N timers
   * per agent deciding N times.
   */
  behaviorBeatMs: "behavior.beatMs",
  /**
   * Behavior — the beat period (ms) when **nobody is watching**. Only
   * candidates whose brain declares `presenceGated = false` are consulted
   * then, and an agent with none skips the beat's body entirely, so this
   * is the realm's idle cost per deliberating agent. See
   * `lint:idle-cadence`, which meters exactly this.
   */
  behaviorBeatNightlyMs: "behavior.beatNightlyMs",
  /**
   * Behavior — the debounce floor (ms) on an early wake. A perceived
   * fight or a call can wake an agent before its next beat;
   * ⚠ without a floor, a noisy room is an unbounded deliberation loop.
   */
  behaviorBeatMinGapMs: "behavior.beatMinGapMs",

  /**
   * Scripting — resource governance. The interpreter is non-blocking by
   * construction (every engaged/`wait` step suspends and yields); these
   * bound the one pathological shape — a no-suspension tight loop — plus
   * runaway fan-out. The *values* are operator knobs; the **tier**
   * selection (player-home/inline = tight, released `/platform/` + `/stuff/` + `/world/`
   * = large) is mechanical (authorship), not a key. See
   * docs/subsystems/scripting.md § Resource governance.
   */
  /** Scripting — preemption slice: yield the event loop every K steps. */
  scriptSliceSteps: "script.sliceSteps",
  /** Scripting — lifetime step ceiling, player/inline-authored (tight). */
  scriptMaxStepsPlayer: "script.maxSteps.player",
  /** Scripting — lifetime step ceiling, platform-authored (large). */
  scriptMaxStepsPlatform: "script.maxSteps.platform",
  /** Scripting — lifetime dispatch-count ceiling, player/inline (tight). */
  scriptMaxDispatchPlayer: "script.maxDispatch.player",
  /** Scripting — lifetime dispatch-count ceiling, platform (large). */
  scriptMaxDispatchPlatform: "script.maxDispatch.platform",
  /** Scripting — recursion-depth ceiling, player/inline (tight). */
  scriptMaxDepthPlayer: "script.maxDepth.player",
  /** Scripting — recursion-depth ceiling, platform (large). */
  scriptMaxDepthPlatform: "script.maxDepth.platform",
  /**
   * Banking — **the currency the Compact transacts and denominates its
   * obligations in.** Policy data, not a property of the money: this is
   * where the zorkmid's "specialness" lives, so no code path compares a
   * currency to a literal (reserve status is functional, never decreed).
   * Read only through `BankingApi.compactCurrency()`. See docs/subsystems/banking.md.
   */
  bankingCompactCurrency: "banking.compactCurrency",
  /**
   * Banking — the **demo** sales-tax rate, a fraction of a purchase remitted
   * to the placeholder treasury via the remittance-split seam. Authored and
   * **inert** (recorded, not governed — the corpo-affiliation-edge
   * precedent); live/legislated taxation is the Compact-governance build. See
   * docs/subsystems/banking.md.
   */
  bankingSalesTaxRate: "banking.salesTaxRate",
  /**
   * Banking — the fraction of the demo sales tax that goes to the sale's
   * **covering locality** (its own treasury) rather than the realm, when the
   * locality holds a treasury of its own; the remainder goes to the realm.
   * A `config` dial the polity can move (governance tier C). `0` (or unset)
   * sends the whole tax to the realm — envelope's behaviour. See
   * docs/subsystems/banking.md.
   */
  bankingLocalTaxShare: "banking.localTaxShare",
  /**
   * Energy — the watts a connected premises draws at each power band. The
   * kernel closes the band vocabulary (`PowerBand`); these price it. The energy
   * pack retunes them; a feeder is `overdrawn` when the Σ of its connected
   * premises' ceilings exceeds its source's generation. Read try/catch → the
   * pack's call-site literal like the water dials. See docs/subsystems/energy.md.
   */
  energyBandDomesticW: "energy.band.domesticW",
  energyBandCommercialW: "energy.band.commercialW",
  energyBandIndustrialW: "energy.band.industrialW",
  /**
   * Energy — the chance an overhead line faults when a storm is over the scope
   * it stands in (energy build D13). Presence-gated like every weather
   * consequence; buried lines are storm-safe and roll nothing.
   */
  energyStormFaultRate: "energy.stormFaultRate",
  /**
   * Banking — the per-account **cash-withdrawal cap per game-day** (minor
   * units), the common-pool till guard: over the cap → refuse + push onto the
   * ledger (card/transfer). Derive-on-read over the ledger (no counter, no
   * scheduler — Law-2 clean). Per-account, never collective (a bank run is a
   * feature). `0` disables the cap. See docs/subsystems/banking.md.
   */
  bankingWithdrawalDailyCap: "banking.withdrawalDailyCap",
  /**
   * Banking — the raised withdrawal cap (whole zorkmids; the reader converts to minor) for a **Circle** member
   * (recognized standing → higher cash quota; the status perk that ties
   * Relationship to the common-pool guard).
   */
  bankingWithdrawalDailyCapCircle: "banking.withdrawalDailyCapCircle",
  /**
   * Banking — the **corpo royalty** rate: the fraction of every collected fee
   * split off the top to the affiliated corpo's treasury (the rest to the
   * branch operating account). Event-driven, conserved — corpo income begins
   * from the first fee. `0` disables. See docs/subsystems/banking.md.
   */
  bankingCorpoRoyaltyRate: "banking.corpoRoyaltyRate",
  /**
   * Banking — the **default custodian bank** (an institution key, e.g.
   * `goodkin`) — the boot restamp's LAST RESORT for legacy rows with no
   * derivable custodian relationship (a business banks at its authored
   * `banksAt`; a worker at the payer's bank; escrow at the issuer's).
   * Only the state (`treasury`) banks at the CB. See
   * docs/subsystems/banking.md.
   */
  bankingDefaultCustodianBank: "banking.defaultCustodianBank",
  /**
   * Banking — does a house pay its posted **cover** for a thing it ruined
   * (1) or not (0)? The indemnity is shut for the alpha (money-sweep W10;
   * owner, 2026-12-16: insurance payouts off). Unset reads shut.
   */
  bankingIndemnityOpen: "banking.indemnityOpen",
  /**
   * Banking — the round sum a branch orders into its till from its own
   * reserves when a withdrawal finds the till short (whole zorkmids; the reader converts to minor). The
   * float is supply-neutral (a `disburse` from the branch's or its corpo's
   * own balance); this is only its grain.
   */
  bankingTillFloatQuantum: "banking.tillFloatQuantum",

  // ── The Schedule of Parameters: the reserve's rows (the Governor's, via
  // `reserve set`) and the treasury's (economic bootstrap D4). ──
  /**
   * Reserve — the perpetual rule's denominator: **money per active member**
   * (whole zorkmids; the reader converts to minor). The reserve buys the state's perpetual up to this ×
   * the active member count and never redeems. See docs/subsystems/banking.md.
   */
  reserveMoneyPerActiveMember: "reserve.moneyPerActiveMember",
  /**
   * Reserve — the perpetual rule's **staged float** (whole zorkmids; the
   * reader converts to minor): what the reserve buys of the state's
   * perpetual BEFORE any member is active, beside the per-member rule, so a
   * reset world's treasury can lend the opening advance with nobody signed
   * in (front-page D31; owner, 2026-12-23: *"Seed the treasury."*). Bought
   * once per world — the lane's outstanding is the ledger's, so a restart
   * buys nothing. Money Act 3.1 · Schedule S.1.
   */
  reserveStagedFloat: "reserve.stagedFloat",
  /**
   * Reserve — the **window rate** per game-year (a fraction): what a
   * chartered bank pays on a window advance. Set ABOVE the bank rate so the
   * window is used in need rather than for profit.
   */
  reserveWindowRatePerYear: "reserve.windowRatePerYear",
  /** Reserve — the window **haircut** (a fraction): the advance is `(1 − h) × principal`. */
  reserveHaircut: "reserve.haircut",
  /**
   * Reserve — is the **window** open (1) or shut (0)? Shut, a chartered
   * bank is refused inventory finance (rung 1) and the window advances
   * nothing (money-sweep W10; owner, 2026-12-16: bank credit off for the
   * alpha). Unset reads shut.
   */
  reserveWindowOpen: "reserve.windowOpen",
  /** Reserve — the ladder's rung-1 gate: completed supplier terms required (N). */
  reserveLadderTermsRequired: "reserve.ladder.termsRequired",
  /** Reserve — the ladder's rung-2 gate: inventory loans repaid required (M). */
  reserveLadderLoansRequired: "reserve.ladder.loansRequired",
  /** Reserve — the rung-2 working-capital line's cap (whole zorkmids; the reader converts to minor) per borrower. */
  reserveLadderWorkingCapitalCap: "reserve.ladder.workingCapitalCap",
  /** Reserve — the lower bound on a bank's posted repayment share (a fraction of each inflow). */
  reserveRepaymentShareMin: "reserve.repaymentShareMin",
  /** Reserve — the upper bound on a bank's posted repayment share. */
  reserveRepaymentShareMax: "reserve.repaymentShareMax",
  /**
   * Reserve — the **default horizon** in game-days: a loan whose borrower
   * has had no inflows for this long while a balance is outstanding is in
   * default (revealed on read, never scheduled).
   */
  reserveDefaultHorizonGameDays: "reserve.defaultHorizonGameDays",
  /**
   * Reserve — the **index basket**: the Stock counters (template paths,
   * comma-separated) whose stocking asks the price index is read over.
   */
  reserveIndexBasket: "reserve.indexBasket",
  /**
   * Retail — the stocking rule's elasticity (economic bootstrap D14): a
   * `stocking` line asks `base × (1 + e × (1 − onHand/par))` — an empty
   * shelf asks base × (1 + e), a shelf at par asks base.
   */
  retailStockingElasticity: "retail.stockingElasticity",
  /** Retail — the days of supply at which a store-fed `stocking` line asks
   * its base price (storage-and-ice D8): fewer days left in the store, a
   * dearer counter; at or past the horizon, base. */
  retailStockingHorizonDays: "retail.stockingHorizonDays",
  /**
   * Retail — the margin a shop asks over a supplier's price on a terms
   * good it has not priced itself (a fraction).
   */
  retailTermsMargin: "retail.termsMargin",
  /** Treasury — the Arrival Note's principal (whole zorkmids; the reader converts to minor): what a newcomer is advanced against their note. */
  treasuryArrivalPrincipal: "treasury.arrivalPrincipal",
  /** Treasury — the Note's discharge without a wage, in game-days active. */
  treasuryNoteDischargeGameDays: "treasury.noteDischargeGameDays",
  /** Press — game hours between two printings of the price index (the Gazette's edition window). */
  pressIndexEditionGameHours: "press.indexEditionGameHours",
  /** Estate — real days of absence after which a member is dormant (frozen, vacant, closed, asleep). */
  estateDormantAfterDays: "estate.dormantAfterDays",
  /** Estate — real days of absence after which a member's estate escheats on the next touch. */
  estateEscheatAfterDays: "estate.escheatAfterDays",
  /** Employment — real days of absence after which a member's seat is vacated. */
  employmentAbsenceVacatesAfterDays: "employment.absenceVacatesAfterDays",
  /** Employment — game days a hired NPC works on with wages unpaid before walking off. */
  employmentUnpaidStandGameDays: "employment.unpaidStandGameDays",

  /**
   * Contracts — how long an exclusive claim holds before it lapses back to
   * open (game-hours). Squatting cannot block a board; enforcement is lazy
   * (derive-on-read at every touchpoint — no sweep, no counter).
   */
  contractClaimExpiryGameHours: "contract.claimExpiryGameHours",
  /**
   * Contracts — the default posting lifetime (game-hours) when a post
   * names none. `0` = postings never lapse unless the post specifies.
   */
  contractPostingExpiryDefaultGameHours:
    "contract.postingExpiryDefaultGameHours",

  /**
   * Transport — game minutes for one baseline (unloaded, walk-mode)
   * traverse of an edge whose `Exit.edgeMinutes` is null. ⚠ Nothing in
   * the kernel reads it: ordinary movement stays instantaneous, and only
   * the transport pack's Journey spends it.
   */
  transportDefaultEdgeMinutes: "transport.defaultEdgeMinutes",
  /**
   * ⭐ How many places an ATTENDED search may enter — a person typing
   * `route` or `journey`. A PERFORMANCE bound, never a knowledge one:
   * what a character knows of the world is its author's to declare.
   */
  navigationAttendedSearchBudget: "navigation.attendedSearchBudget",
  /**
   * Transport — the beat-interval multiplier for a rig loaded to
   * capacity (1.0 empty, interpolated on the load fraction). The one
   * dial that makes a heavy wagon genuinely slower.
   */
  transportLoadFactorAtCapacity: "transport.loadFactorAtCapacity",

  /**
   * ⭐⭐ Haulage — **the NPC hauler's rate**, in minor units per kilogram
   * carried. The RESERVATION WAGE of the realm's first labor market: the
   * NPC carter is the reserve supply, so a player cannot charge more
   * than he costs and need not accept less. The values are authored in
   * the haulage pack's own settings file, with the reasoning beside
   * them.
   */
  haulageNpcRatePerKgMinor: "haulage.npcRatePerKgMinor",
  /** Haulage — the flat handling charge on any carriage, however small. */
  haulageNpcMinimumMinor: "haulage.npcMinimumMinor",
  /**
   * ⭐ Haulage — how long a posted supply gig waits for a player before
   * the NPC covers it, in GAME HOURS. **The window IS the labor market**:
   * too short and nobody ever sees a job, too long and a bar runs dry
   * waiting for somebody who was never coming.
   */
  haulageGigWindowGameHours: "haulage.gigWindowGameHours",

  /**
   * Attendant — the lease anti-grief sweep cadence (real-time ms). Griefing
   * is a real-time act, so the watchdog is real-time (the residency sweep
   * pattern), not game-time. See docs/subsystems/attendant.md.
   */
  attendantLeaseSweepIntervalMs: "attendant.lease.sweepIntervalMs",
  /**
   * Attendant — the idle threshold (real-time ms): a service lease with no
   * service act for this long is revoked (`service-idle`) and the next
   * customer pulled up. The venue's generosity dial (a legit-slow customer is
   * distinguished from a griefer by each act resetting the counter).
   */
  attendantLeaseIdleThresholdMs: "attendant.lease.idleThresholdMs",
  /**
   * Attendant — a take-a-number ticket / queue place idle-expiry (real-time
   * ms): a waiting place held idle blocks others as much as the front, so the
   * idle-drop applies to the whole queue.
   */
  attendantQueueIdleThresholdMs: "attendant.queue.idleThresholdMs",

  /**
   * Fast-travel — the tunable TPA **network-fee percentage** levied on every
   * paid ride into the TPA operating budget (the payment-processor share).
   * Read try/catch → 0-fallback like `banking.salesTaxRate`. See
   * docs/subsystems/fasttravel.md.
   */
  fasttravelNetworkFeeRate: "fasttravel.networkFeeRate",
  /**
   * Fast-travel — the **flat base** component (whole zorkmids; the reader converts to minor) of the TPA
   * network fee, guaranteeing non-zero TPA income on any paid ride (a pure
   * percentage floors to zero on micro-fares). `min(fee, base + floor(fee ×
   * rate))`.
   */
  fasttravelNetworkFeeBase: "fasttravel.networkFeeBase",
  /**
   * Fast-travel — the Teleport Authority **Business** (templatePath): the
   * network operator the per-ride network fee accrues to, resolved as a
   * Business (its operating account, custodied at its authored `banksAt`)
   * — never a bare well-known account id (every account names a real
   * custodian, and the TPA is a business, not the state).
   */
  fasttravelTpaBusinessPath: "fasttravel.tpaBusinessPath",
  /**
   * ⭐ The Exchange's works (the Exchange build) — the `AppWorks` that
   * refuses and settles a sale of an app, by templatePath. Unset (no
   * exchange pack): the free apps still install and nothing is sold.
   */
  exchangeWorksPath: "exchange.worksPath",
  /** The flat base (whole zorkmids; the reader converts to minor) of the Exchange's cut of a paid app: `min(price, base + floor(price × rate))`. */
  exchangeCutBase: "exchange.cutBase",
  /** The percentage of the Exchange's cut of a paid app. */
  exchangeCutRate: "exchange.cutRate",
  /** The share of the Exchange's cut paid on to the makers of the carriers a sale reached the buyer through. */
  exchangeRoyaltyRate: "exchange.royaltyRate",
  /**
   * Fast-travel — the **born-with registration floor**: a comma-separated
   * list of node template paths every fresh travel credential starts
   * registered for, so a realm's interchange and social hub are
   * universally reachable by design.
   *
   * ⭐ Data, not a code constant (TPA reform D12/AC22). It used to be
   * `BORN_WITH_TRAVEL_NODES` in `lib/credential/`, three `/world/**`
   * paths hard-coded into the kernel — which of a realm's stops are
   * universally reachable is a REALM decision, and the paths are
   * authored in a realm pack (`panterasbox-lounge`'s settings name the
   * lounge terminal). The seeded literal is empty, so a kernel
   * with no teleport pack has an empty floor and is *correct*.
   */
  fasttravelBornWithNodes: "fasttravel.bornWithNodes",
  /**
   * TPA — what a gate on the CITY LINE charges per τ it supplies.
   *
   * ⭐ The rate is not authored per terminal: it DERIVES from where the
   * gate's mana came from, because the operator resells its own supply
   * at its cost basis. A line-fed gate is cheap; a frontier post
   * running on bought cells is dear (`tpa.manaRate.cell`), and the
   * traveller can see which is which by looking at the terminal.
   * *Calibrate at launch.*
   */
  tpaManaRateMains: "tpa.manaRate.mains",
  /**
   * TPA — what a gate running on BOUGHT CELLS charges per τ. Dearer
   * than the line by construction, which is what makes two
   * otherwise-identical gates quote different prices for the same ride.
   * *Calibrate at launch.*
   */
  tpaManaRateCell: "tpa.manaRate.cell",
  /**
   * TPA — the nominal mass of a PERSON's place on the plate, in kg
   * (#283, eternal-city D11): the lift a person's fare pays for,
   * whatever they weigh. Nobody is weighed for a fare.
   */
  tpaPlacePersonKg: "tpa.place.personKg",
  /**
   * TPA — the freight bands, in kg, as a JSON list ascending (#283): a
   * hitched cart's place pays the lift of the first band at or above its
   * real load; a load above the last band will not ride.
   */
  tpaPlaceFreightBandsKg: "tpa.place.freightBandsKg",

  /**
   * Social-graph (attention management) — the reserved-baseline notify
   * rules' default fields (deployment defaults, NOT code constants). JSON
   * map keyed by reserved id (`foes`/`friends`/`everyone-else`/`strangers`)
   * → the rule's display + notification + color fields. The engine ships
   * the strict-ordered-first-match resolution; these are the seeded
   * defaults the virtual baseline resolves to. See
   * docs/subsystems/social-graph.md.
   */
  socialBaselineRules: "social.baselineRules",
  /** Social-graph — the neutral palette token a fresh custom rule inherits. */
  socialDefaultColor: "social.defaultColor",
  /**
   * Social inspection — seconds of input inactivity after which a connected
   * session is *derived* as idle (vs active) in `who`/`score`. An operator
   * knob, not a code constant; idle is computed on read, never stored. See
   * docs/subsystems/social-graph.md (the inspection surface).
   */
  socialIdleAfter: "social.idleAfter",

  /**
   * Press (news ticker) — the server-owned ticker semantics. The engine
   * ships the pins-first/recency window + soft-retract/expiry; these are the
   * operator-tunable limits, read with a try/catch fallback so a pre-warm /
   * test read is still safe. See docs/subsystems/press.md.
   */
  /** Press — max releases in the live ticker window. */
  pressTickerWindow: "press.tickerWindow",
  /** Press — max pinned releases held at the top of the window. */
  pressMaxPins: "press.maxPins",
  /** Press — max rendered length (chars) of a headline. */
  pressHeadlineMaxLength: "press.headlineMaxLength",
  /** Press — max rendered length (chars) of a body. */
  pressBodyMaxLength: "press.bodyMaxLength",
  /**
   * Press — which publisher organizations the **anonymous** start-screen
   * press room shows, as a comma-separated list of organization paths.
   *
   * ⚠ **Placement, not permission.** Being on this list puts a publisher
   * on the app's front door; it says nothing about who may read a given
   * release, which is the visibility clamp's job. A publisher can be
   * public and off the list; a listed publisher can still have a
   * members-only release. Collapsing the two would make placement imply
   * permission.
   *
   * ⚠ A comma-separated string because `AppApi.setting()` returns a
   * `string` — there is no array type. An entry that does not resolve is
   * **skipped and logged**: a typo would otherwise empty the front page
   * with no signal, and "looking deliberate while empty" is precisely
   * this surface's failure mode.
   */
  pressFrontPage: "press.frontPage",

  /**
   * Residency — scheduled object self-maintenance (see
   * docs/subsystems/residency.md). Keys are namespaced per sweep:
   * `residency.eviction.*` is the real-time cold-tail garbage-culler
   * (ships in observe mode — logs candidates, culls nothing; enforcement
   * is a flip, re-read each sweep, no restart). The deferred game-time
   * reset sweep will namespace under `residency.reset.*`.
   */
  /**
   * Sandbox (holodeck) — the orphan sweeper: scoped-row discard for any
   * circle scope with no live session (docs/subsystems/sandbox.md).
   */
  /** Sandbox sweeper — real-time cadence in ms (the residency pattern). */
  sandboxSweeperIntervalMs: "sandbox.sweeper.intervalMs",
  /** Sandbox — linkdead reconnect grace inside a circle, in ms. */
  sandboxSessionGraceMs: "sandbox.session.graceMs",
  /** ⭐ Connection — how long a dropped connection's body is held, real ms,
   * before the drop becomes a sign-out (sleep D13). Two hours: a livestream. */
  connectionDropGraceMs: "connection.dropGraceMs",
  /** Eviction — `observe` (log only) | `enforce` (actually cull). */
  residencyEvictionMode: "residency.eviction.mode",
  /**
   * How often the world is reset, in words — e.g. `"nightly"`.
   *
   * ⚠⚠ **Unset by default, and unset means the front door says
   * NOTHING about resets.** Do not set this as ambience: it is a
   * promise about whether a player's work survives the night, and the
   * server that sets it should be the server that actually does the
   * resetting. Surfaced on `/auth/status` as `resetPolicy`.
   */
  worldResetPolicy: "world.resetPolicy",

  /**
   * The record layer (docs/subsystems/record-layer.md).
   *
   * `record.frames.window` — how many frames the server retains per
   * player. A **rolling window**, not an archive: the oldest are evicted
   * first, because a frame's value decays fast and its volume does not.
   *
   * `record.frames.flushMs` — how often the buffered writer drains to
   * Mongo. ⚠ The write must never sit on the render hot path; this is
   * the cadence that keeps it off.
   *
   * `record.recall.limit` — how many hits one `recall` returns per
   * scope.
   */
  recordFrameWindow: "record.frames.window",
  recordFrameFlushMs: "record.frames.flushMs",
  recordRecallLimit: "record.recall.limit",

  /**
   * The nightly reset job (docs/subsystems/record-layer.md § The wipe).
   *
   * ⚠⚠ **Destructive by design, and off unless explicitly armed.**
   * `world.reset.mode` follows the residency-sweep precedent — `dry-run`
   * (default: log what it WOULD remove, remove nothing) vs `enforce`.
   * There is no reflog; a wipe that quietly takes one category too many
   * is indistinguishable from a data-loss bug.
   *
   * ⚠ `world.resetPolicy` (above) is the PROSE the front door prints.
   * Setting it without arming the job is a claim the server does not
   * keep; arming the job without setting it is a reset nobody was told
   * about. The job's installer sets both together.
   */
  worldResetMode: "world.reset.mode",
  /** Real-time cadence in ms between reset runs. */
  worldResetIntervalMs: "world.reset.intervalMs",
  /** Eviction — sweep cadence in ms. */
  residencyEvictionIntervalMs: "residency.eviction.intervalMs",
  /** Eviction — idle grace window (ms) before an object is a candidate. */
  residencyEvictionIdleThresholdMs: "residency.eviction.idleThresholdMs",
  /** Reset — `observe` (log only) | `enforce` (actually repop). */
  residencyResetMode: "residency.reset.mode",
  /** Reset — game-time sweep cadence in game-seconds. */
  residencyResetIntervalS: "residency.reset.intervalS",
  /** Residency — the SPAWN sweep's mode: `observe` (default) | `enforce`.
   * The third self-maintenance sweep, alongside eviction and reset, and
   * observe-first for the same reason: watch the algorithm in production
   * before it places anything. */
  residencySpawnMode: "residency.spawn.mode",
  /** Residency — spawn-sweep cadence, game-seconds. *Calibrate at launch.* */
  residencySpawnIntervalS: "residency.spawn.intervalS",
  /** Residency — how much a region's declared `favours` material tag
   * multiplies a candidate's draw weight. Shifts WHICH item fills a
   * region's stock, never how much of it there is (that is the item's
   * `regionTarget`, overridden by the zone's `stocks`).
   * *Calibrate at launch.* */
  residencySpawnAffinityBoost: "residency.spawn.affinityBoost",
  /** Residency — how many placements one sweep may make in ONE region
   * before it stops drawing there (the draw-until-decline loop's cap, so a
   * mis-authored target can never turn a sweep into a flood). Default 64.
   * *Calibrate at launch.* */
  residencySpawnPerRegionCap: "residency.spawn.perRegionCap",

  /**
   * Retail — the general store. `listingCap` is the per-consignor active-
   * listing cap (the withdrawal-quota sibling anti-grief guard on the shared
   * consignment shelf; `0` disables). `commissionRate` is the store's cut of
   * a consignment sale (0..1) — the remainder settles to the consignor's
   * primary account. See docs/subsystems/retail.md.
   */
  retailConsignmentListingCap: "retail.consignment.listingCap",
  retailConsignmentCommissionRate: "retail.consignment.commissionRate",

  /**
   * YouTube relay (read-only) dials. The Twitch relay's hardcoded constants
   * are grandfathered; new YouTube code reads these operator knobs instead:
   * per-channel history-ring cap, per-stream reconnect backoff, and the
   * `liveChatMessages.list` poll interval (the `streamList` fallback + the
   * overlay-owner light live-status poll). See docs/subsystems/streaming.md.
   */
  youtubePollIntervalMs: "youtube.pollIntervalMs",
  /**
   * YouTube overlay-owner live-status poll interval — how often the overlay
   * forwarding re-resolves the runner's program YouTube feed to catch a
   * stream restart. A `search.list` costs ~100 quota units, so this is a
   * conservative default (a slow restart-catch is fine — it's a single
   * channel and a nicety, distinct from the deferred N-channel viewer
   * auto-rebind). See docs/subsystems/streaming.md.
   */
  youtubeOverlayPollIntervalMs: "youtube.overlayPollIntervalMs",

  /**
   * The stream's outro (broadcast-ready D3) — how long `rodney end` holds
   * the Ending scene before the stream goes offline on its own. Wall-time
   * milliseconds: the stream is interface tier, outside the fiction.
   */
  streamOutroMs: "stream.outroMs",
  /**
   * How often the streamer's own numbers (viewer counts, uptime) are
   * re-read while on air (broadcast-ready D16). Wall-time milliseconds.
   */
  streamStatsPollMs: "stream.statsPollMs",
  /**
   * ⭐ The broadcast's signals (broadcast D5) — grain values the drive
   * pins. A signal fires when the last window's count (chat lines, or the
   * rise in reactions) is at least `signalFactor ×` the broadcast's running
   * per-window rate and at least `signalFloor`; none lands within
   * `signalGapMs` of another signal or a human mark. Wall-time
   * milliseconds: the stream is interface tier, outside the fiction.
   */
  streamSignalFactor: "stream.signalFactor",
  streamSignalWindowMs: "stream.signalWindowMs",
  streamSignalGapMs: "stream.signalGapMs",
  streamSignalFloor: "stream.signalFloor",
  /**
   * The mark window (broadcast — `rodney mark` / `rodney cut`): how far
   * before and after the press a mark's clip reaches. Wall-time ms.
   */
  streamMarkBackMs: "stream.markBackMs",
  streamMarkForwardMs: "stream.markForwardMs",
  /**
   * The crawl's no-repeat window (broadcast D6): a line that has shown
   * does not return inside it — the door line and the streamer's own and
   * preset lines excepted. Wall-time ms.
   */
  streamTickerWindowMs: "stream.tickerWindowMs",
  /**
   * The alert burst (broadcast D9): gift subs from one gifter inside this
   * window, counted from the first, leave as one alert. Wall-time ms.
   */
  streamAlertBurstMs: "stream.alertBurstMs",
  /**
   * ⭐ The program the front page features (stream arrival D14) — a
   * program's short name, or empty for none. It is the Compact's choice,
   * not a fact about any program; unset, the page has no show band.
   */
  streamFeaturedProgram: "stream.featuredProgram",

  /**
   * ⭐ The front page's footer links (front-page-sources D29) — an
   * operator's Discord invite, the public record. Each
   * is an `https:` URL or empty; shipped EMPTY, and an empty key is no
   * link at all (never a placeholder). A set value that is not an
   * `https:` URL is logged by `/api/front` and left off the page.
   */
  frontDiscordUrl: "front.discordUrl",
  frontPublicRecordUrl: "front.publicRecordUrl",
  /**
   * ⭐ The game's own name — Saxonberg is the PLATFORM, and a deployment
   * runs a game that needs a name of its own ("Pantera's Box"). Shipped by
   * the deployment's world pack (here `panterasbox-lounge`), read where the
   * fiction names the game: the lounge reads "The <game.name> Lounge"
   * (`Lounge.getShortDescription`). Empty means unnamed, and a reader
   * falls back to the plain noun. Tier B, beside the front page's keys: a
   * fact about the deployment, set by whoever ships it, not by law.
   */
  gameName: "game.name",

  /**
   * Kick relay (read-only, webhook transport) dials. `replayWindowSec` is
   * the accept window around a webhook delivery's signed timestamp;
   * `dedupTtlSec`/`dedupMaxSize` bound the message-id idempotency ring
   * (Kick delivers at-least-once); `resolveCacheTtlMs` is the slug →
   * broadcaster-id resolution cache. See docs/subsystems/streaming.md.
   */
  kickReplayWindowSec: "kick.replayWindowSec",
  kickDedupTtlSec: "kick.dedupTtlSec",
  kickDedupMaxSize: "kick.dedupMaxSize",
  kickResolveCacheTtlMs: "kick.resolveCacheTtlMs",

  /**
   * Materials-response — the response function's tuning coefficients (the
   * "magnitude" half of the shape-vs-magnitude split). The engine ships the
   * qualitative per-channel grid on `Construction` (the *shape* of the
   * curve, in code) and the algorithm; these keys are the numeric heights
   * each qualitative token resolves to (the *magnitudes*), plus the
   * reference material magnitudes and the tissue-tail thresholds. No magic
   * balance number is a code invariant — consumers read with a fallback to
   * the seeded literal so a pre-warm / test read is safe. See
   * docs/subsystems/materials-response.md.
   */
  /** Response — per-token base attenuation fraction (0..1). */
  responseAttenuationDeflect: "response.attenuation.deflect",
  responseAttenuationResist: "response.attenuation.resist",
  responseAttenuationAbsorb: "response.attenuation.absorb",
  responseAttenuationModerate: "response.attenuation.moderate",
  responseAttenuationPoor: "response.attenuation.poor",
  responseAttenuationTransmit: "response.attenuation.transmit",
  responseAttenuationFail: "response.attenuation.fail",
  /** Response — reference material magnitudes the height ratio scales against. */
  responseMaterialHardnessRef: "response.material.hardnessRef",
  responseMaterialToughnessRef: "response.material.toughnessRef",
  /** Response — clamp ceiling on the normalized material height. */
  responseMaterialScaleMax: "response.material.scaleMax",
  /** Response — the structural floor of a material's scale on any channel.
   * A construction's response is largely structural (a hide jerkin's give, a
   * plate's rigidity), so the token sets the protection ceiling and the
   * material modulates within `[floor, 1]` rather than gating from zero — a
   * soft absorber still absorbs, a boot still turns a shallow cut. */
  responseMaterialScaleFloor: "response.material.scaleFloor",
  /** Response — grade height-scale bounds (poor..masterful → min..max). */
  responseGradeMin: "response.grade.min",
  responseGradeMax: "response.grade.max",
  /** Response — condition height-scale floor (a wrecked item at 0 condition). */
  responseConditionMin: "response.condition.min",
  /** Response — residual energy at/above which a blunt blow to a boned part
   * fractures (vs contuses). */
  responseBluntFractureThreshold: "response.blunt.fractureThreshold",
  /**
   * The edge ladder's upper rung — residual at or above this tears rather
   * than cuts. The sibling of the blunt channel's fracture threshold, and
   * the reason `avulsion` is reachable from a weapon at all.
   */
  responseEdgeAvulsionThreshold: "response.edge.avulsionThreshold",
  /**
   * ⭐ The depth ladder — how deep a blow has to go before it reaches what
   * is under the site, how much of it each organ absorbs, and how hard a
   * blunt blow must be inside you before it tears rather than bruises.
   */
  responseDepthReachThreshold: "response.depth.reachThreshold",
  responseDepthStepPerOrgan: "response.depth.stepPerOrgan",
  responseBluntRuptureThreshold: "response.blunt.ruptureThreshold",
  /**
   * ⭐ What fills a part, for a `point` insult (organism-biology D12): the
   * share of a thrust's residual a SPARSE part (a wing, a fin) and a
   * HOLLOW one (a swim bladder) delivers to tissue — a blade through a
   * wing mostly finds air.
   */
  responseFillSparse: "response.fill.sparse",
  responseFillHollow: "response.fill.hollow",
  /**
   * Cold's residual→severity tail. ⚠ Its own key and NOT its own
   * insulation dials: `response.heat.*` describes the COVERING, not the
   * direction of flow, so heat and cold share the fold and differ only
   * here.
   */
  responseColdSeverityPerResidual: "response.cold.severityPerResidual",
  /**
   * The corrosion ladder — a layer the agent attacks is CONSUMED (passes
   * everything, and wears for it); one it does not attack either WICKS
   * (absorbent) or SHEDS. No hardness, no thickness.
   */
  responseCorrosionWearPerContact: "response.corrosion.wearPerContact",
  responseCorrosionShedAbsorptionMax: "response.corrosion.shedAbsorptionMax",
  responseCorrosionWickAttenuation: "response.corrosion.wickAttenuation",
  responseCorrosionShedAttenuation: "response.corrosion.shedAttenuation",
  /** The reference agent the legibility preview shows a corrosion column for. */
  responseCorrosionPreviewCorrosiveTo:
    "response.corrosion.previewCorrosiveTo",
  /**
   * ⭐ The pressure (J/m²) an ordinary blow arrives at — what a
   * `penetration` of 1 means. A firearm round is several times it, which
   * is why mail that turns a thrust fails against one.
   */
  responsePenetrationReferenceJPerM2: "response.penetration.referenceJPerM2",
  /** Response — residual energy below which no meaningful wound lands
   * (deflected). */
  responseNoWoundThreshold: "response.noWoundThreshold",
  /** Response — residual-energy → trauma-severity scalar (the tissue tail). */
  responseSeverityPerResidual: "response.severityPerResidual",
  /** Response — the canonical incident energy the legibility preview uses. */
  responsePreviewReferenceEnergy: "response.preview.referenceEnergy",
  /** Response — energy factor for a weapon's secondary delivery channel. */
  responseDeliverySecondaryFactor: "response.delivery.secondaryFactor",
  /** Response — outcome-band cutoffs (severity < grazeMax → grazes; <
   * biteMax → bites; ≥ → bites-deep). */
  responseBandGrazeMax: "response.band.grazeMax",
  responseBandBiteMax: "response.band.biteMax",
  /**
   * ⭐ The thermal fold reads a covering's REAL insulation (`getClo()` —
   * thickness over conductivity). A layer with no derived clo — a held
   * shield, a preview from material alone — is scored as a slab of its
   * material at this thickness (m). The one dial the thermal fold has
   * left: the three that shaped the old conductivity heuristic
   * (`baseAttenuation`, `insulationRefConductivity`, `depthFactor`) are
   * retired with it.
   */
  responseHeatReferenceThicknessM: "response.heat.referenceThicknessM",
  /**
   * ⭐ The clo at which a layer stops `1 − 1/e` ≈ 63 % of a thermal blow.
   * A pulse, not steady-state loss: `1 − exp(−clo / ref)`, so a thin layer
   * stops a flash disproportionately (why firefighters wear layers). 0.1
   * clo — a t-shirt — is the reference, and a hide jerkin at ~0.23 stops
   * nine-tenths.
   */
  responseHeatReferenceClo: "response.heat.referenceClo",

  /* ────────────────────────── electricity ────────────────────────── */
  /**
   * Electricity — the Ohm's-law shock model's magnitudes (the "magnitude"
   * half of the shape-vs-magnitude split; the physics SHAPE — `I = V/R`,
   * conductance-to-ground current division, the covering stack as series
   * resistance — is in code). Seeded literals are **real-world-grounded**
   * (dry-skin ≈ 100 kΩ, wet ≈ 100× lower, let-go ≈ 10 mA, fibrillation ≈
   * 100 mA) so a student's multimeter reads coursework values, and every
   * magnitude reads with a fallback to the literal so a pre-warm / test
   * read is safe. See docs/subsystems/electricity.md.
   */
  /** Electricity — a body's dry contact-to-contact resistance (Ω), the
   * fallback when a body carries no flesh-conductivity material. */
  electricityBodyDryResistanceOhms: "electricity.body.dryResistanceOhms",
  /** Electricity — the factor a wet body's resistance drops by (~100×). */
  electricityBodyWetFactor: "electricity.body.wetFactor",
  /** Electricity — nominal body path geometry L/A (per metre); with flesh
   * conductivity (~0.2 S/m) → the ~100 kΩ dry-skin anchor. */
  electricityBodyGeometryFactor: "electricity.body.geometryFactor",
  /** Electricity — nominal contact/edge path geometry L/A (per metre), the
   * series resistance a material's conductivity resolves to at a node. */
  electricityContactGeometryFactor: "electricity.contact.geometryFactor",
  /** Electricity — ceiling clamp on a contact/series resistance (Ω), so an
   * insulator reads a large-but-finite resistance (an open break). */
  electricityContactMaxOhms: "electricity.contact.maxOhms",
  /** Electricity — floor clamp on any resistance (Ω), the R→0 guard for
   * `I = V/R`. */
  electricityResistanceFloorOhms: "electricity.resistanceFloorOhms",
  /** Electricity — let-go current (A): at/above this a shock's muscle
   * tetany prevents voluntary release (~0.01 A = 10 mA). */
  electricityLetGoAmps: "electricity.letGoAmps",
  /** Electricity — tetanic current (A): sustained whole-muscle contraction
   * (~0.02 A). */
  electricityTetanicAmps: "electricity.tetanicAmps",
  /** Electricity — the discrete-pulse tetany window (game-seconds): how
   * long a broken-circuit contact (a stun-baton tap) holds a body rigid
   * after the current stops. A live circuit ignores this (it re-probes as
   * closed and self-sustains); the window only governs the after-grip of a
   * one-shot contact. The taser's control payoff. */
  electricityTetanyPulseSeconds: "electricity.tetanyPulseSeconds",
  /** Electricity — fibrillation current (A): disrupts heart rhythm → arrest
   * (~0.1 A = 100 mA), the electrocution death threshold. */
  electricityFibrillationAmps: "electricity.fibrillationAmps",
  /** Electricity — current (A) below which a shock leaves no contact burn
   * (perception/tingle only). */
  electricityBurnThresholdAmps: "electricity.burnThresholdAmps",
  /** Electricity — contact-burn severity per amp above the burn threshold. */
  electricityBurnSeverityPerAmp: "electricity.burnSeverityPerAmp",
  /** Electricity — the conductivity (S/m) at/above which a surface pool
   * bridges the conduction graph (salt water yes, dry-ish floors no). The
   * topology gate — separate from the resistance magnitudes. */
  electricityPoolMinConductivity: "electricity.pool.minConductivity",
  /** Electricity — the conductivity (S/m) at/below which a material
   * insulates a contact (footwear / a step / a floor breaks the path to
   * ground). Rubber / leather / wool / dry wood insulate; flesh / water
   * / metal do not. */
  electricityInsulatorMaxConductivity: "electricity.insulator.maxConductivity",
  /** Electricity — the factor a **conductive** worn covering multiplies the
   * body's skin-contact resistance by (<1): metal armor spreads the current
   * over the whole body and bypasses the high-resistance skin contact, so a
   * plate-armored body takes MORE current than a bare one. The armor
   * inversion's magnitude (insulating coverings instead ADD series R). */
  electricityArmorConductiveSkinFactor: "electricity.armor.conductiveSkinFactor",
  /** Electricity — contact-burn severity accrued per amp-second while a
   * being-shocked circuit stays closed (the reconcile-on-read sustain). */
  electricitySustainBurnPerAmpSec: "electricity.sustain.burnSeverityPerAmpSec",
  /** Electricity — bpm the heart rate is driven toward arrest per game-second
   * while a fibrillating current flows (the electrocution death drive). */
  electricityArrestDrivePerSec: "electricity.heartRate.arrestDrivePerSec",

  /* ─────────────────────────── combat ─────────────────────────── */
  /**
   * Combat — the narration-beat / tempo tick, in game-seconds. The
   * session resolves finely and narrates coarsely once per beat. See
   * docs/subsystems/combat.md.
   */
  combatTickSeconds: "combat.tickSeconds",
  /** Combat — poise band thresholds (fractions of the 0..1 gauge). */
  combatPoisePressedBelow: "combat.poise.pressedBelow",
  combatPoiseReelingBelow: "combat.poise.reelingBelow",
  combatPoiseBrokenAt: "combat.poise.brokenAt",
  /** Combat — ticks an unexploited opening window stays live. */
  combatPoiseOpeningTicks: "combat.poise.openingTicks",
  /** Combat — base poise eroded on both sides per exchange. */
  combatPoiseErodePerExchange: "combat.poise.erodePerExchange",
  /** Combat — poise the actor spends committing a gambit (overextend). */
  combatPoiseOverextendCost: "combat.poise.overextendCost",
  /** Combat — poise restored by a defensive/reactive beat. */
  combatPoiseRestorePerDefense: "combat.poise.restorePerDefense",
  /** Combat — extra poise a whiff/parry self-opens the actor. */
  combatPoiseWhiffPenalty: "combat.poise.whiffPenalty",
  /**
   * ⭐⭐ Combat — **how far a landed wound caps the recovery** of the
   * fighter it lands on, by the blow's outcome band. Staying cut keeps you
   * losing: a wound does not take footing away, it takes away how much of
   * it you can buy back.
   *
   * A `grazes` only shoves — it never caps — so trading light blows stays a
   * contest of pressure and armour buys a margin in that contest rather
   * than immunity. `ceilingFloor` bounds a body full of wounds, so a long
   * fight cannot arithmetically reach zero recovery.
   *
   * ⚠ There is deliberately **no `combat.wound.spend.*`**: the exchange
   * that delivers a wound has already eroded the target, and a second
   * wound-sized erosion double-counts one event. Measured — it compressed
   * fights below the length at which formation policy can act. See
   * `applyWoundToPoise`.
   */
  combatWoundCeilingBites: "combat.wound.ceiling.bites",
  combatWoundCeilingBitesDeep: "combat.wound.ceiling.bitesDeep",
  combatWoundCeilingFloor: "combat.wound.ceilingFloor",
  /**
   * ⭐⭐ Combat — **the break points for the morale read.** Pressure
   * accumulates from poise band and trend, wounds already taken, being
   * outnumbered, allies down, who is standing there watching, and — for a
   * sentient only — whether the terms authorize a kill. Three bands,
   * because a fourth would be a gauge. Nothing is stored; the read is a
   * pure function of live state.
   */
  /**
   * ⭐⭐ Contract — how often the **watch reconcile** samples, in REAL ms.
   * A guard is paid for presence, so the engine looks rather than asking:
   * every claimed `watch` gig is checked for a claimant standing at the
   * post with their hands free, and credited the elapsed game-time since
   * the last look (capped, so a downtime gap pays nothing absurd).
   */
  contractWatchSweepMs: "contract.watchSweepMs",
  combatMoraleShakenAt: "combat.morale.shakenAt",
  combatMoraleBreakingAt: "combat.morale.breakingAt",
  combatMoraleLethalWeight: "combat.morale.lethalWeight",
  /**
   * ⭐⭐ Combat — **what being watched is worth.** A fight in front of
   * people is a fight somebody is about to stop, and both sides know it,
   * so onlookers push both ends toward wanting out. Two steps, not a
   * count: half weight when one or two are watching, full at `crowdAt`.
   * Sentient only — a beast does not care who is looking.
   */
  combatMoraleOnlookerWeight: "combat.morale.onlookerWeight",
  combatMoraleCrowdAt: "combat.morale.crowdAt",
  /**
   * Combat — the poise an **ambush** strips from an unaware defender at the
   * opening (a struck-from-concealment surprise). Large enough to cross
   * `combat.poise.brokenAt` from full poise, arming the aggressor's free
   * first exchange — surprise DENIES the opening poise contest (not a damage
   * multiplier). Read with a seeded-literal fallback. See
   * docs/subsystems/stealth.md.
   */
  combatAmbushPoisePenalty: "combat.ambush.poisePenalty",
  /** Combat — tempo rate shape. */
  combatTempoBase: "combat.tempo.base",
  combatTempoEncumbrancePenalty: "combat.tempo.encumbrancePenalty",
  combatTempoEnduranceFloor: "combat.tempo.enduranceFloor",
  combatTempoMinRate: "combat.tempo.minRate",
  combatTempoMaxRate: "combat.tempo.maxRate",
  /** Combat — inflict energy by the target's poise band at the moment of
   * the blow (an open window earns the hardest hit). */
  combatEnergySteady: "combat.energy.steady",
  combatEnergyPressed: "combat.energy.pressed",
  combatEnergyReeling: "combat.energy.reeling",
  combatEnergyBroken: "combat.energy.broken",
  combatEnergyOpen: "combat.energy.open",
  /** Combat — max narration beats per session (bounded-beats backstop). */
  combatMaxBeats: "combat.maxBeats",
  /** Combat (Build 2) — coup de grâce window, game-time seconds. */
  combatCoupSeconds: "combat.coupSeconds",
  /** Combat (cycle 2) — extra target poise erosion per additional attacker
   * pressing them (focus-fire: ganging up erodes faster). */
  combatFocusFireErosionPerEdge: "combat.focusFire.erosionPerEdge",
  /** Combat (cycle 2) — incoming-attacker count at/above which a defender's
   * recover/defend beat is suppressed (a pinned turtle can't catch breath). */
  combatFocusFireSuppressRecoveryAt: "combat.focusFire.suppressRecoveryAt",
  /** Combat (cycle 2) — inflict energy of a foe's parting shot when a
   * combatant disengages (flees) past them. */
  combatFleePartingShotEnergy: "combat.flee.partingShotEnergy",

  /** Combat (experience) — poise the feinter spends to present the bait
   * (cheap; aggression is rewarded against a turtle). */
  combatPoiseFeintCost: "combat.poise.feintCost",
  /** Combat (experience) — poise a baited (committed, un-reading) defender
   * loses when they bite a feint — large enough to crack a steady guard,
   * arming their opening for the feinter's next strike. */
  combatPoiseFeintBitPenalty: "combat.poise.feintBitPenalty",
  /** Combat (experience) — sharpness at/above which a defender *reads* a
   * feint (won't bite; sees the tell). The fog and the bite decision share
   * this gate so they never contradict. */
  combatFogReadSharpness: "combat.fog.readSharpness",
  /** Combat (experience) — sharpness at/above which ordinary band fog
   * clears (you perceive the opponent's true poise band). */
  combatFogClearSharpness: "combat.fog.clearSharpness",
  /** Combat (experience) — sharpness at the `untrained` band (the
   * competence→sharpness curve floor). */
  combatSharpnessMin: "combat.sharpness.min",
  /** Combat (experience) — sharpness at the top (`expert`) band (the
   * competence→sharpness curve ceiling). */
  combatSharpnessMax: "combat.sharpness.max",

  /* ── weapon playstyle — the derived WeaponProfile curves (all shape ×
   * magnitude split; a bare weapon still works off these seeded fallbacks).
   * See docs/subsystems/combat.md (WeaponProfile). ── */
  /** Weapon mass (kg) that maps to a neutral 1.0 balance. */
  combatWeaponBalanceRefMass: "combat.weapon.balanceRefMass",
  /** Tempo curve exponent (light↔heavy spread) + clamp. */
  combatWeaponTempoExponent: "combat.weapon.tempoExponent",
  combatWeaponTempoMin: "combat.weapon.tempoMin",
  combatWeaponTempoMax: "combat.weapon.tempoMax",
  /** Poise-damage curve exponent (heavier → more per blow) + clamp. */
  combatWeaponPoiseDamageExponent: "combat.weapon.poiseDamageExponent",
  combatWeaponPoiseDamageMin: "combat.weapon.poiseDamageMin",
  combatWeaponPoiseDamageMax: "combat.weapon.poiseDamageMax",
  /** Overextend curve exponent (heavier → costlier to commit) + clamp. */
  combatWeaponOverextendExponent: "combat.weapon.overextendExponent",
  combatWeaponOverextendMin: "combat.weapon.overextendMin",
  combatWeaponOverextendMax: "combat.weapon.overextendMax",
  /** Balance-class band edges on the tempo factor. */
  combatWeaponBalanceHeavyBelow: "combat.weapon.balanceHeavyBelow",
  combatWeaponBalanceLightAbove: "combat.weapon.balanceLightAbove",
  /** Reach-class length thresholds (m). */
  combatWeaponReachShortBelow: "combat.weapon.reachShortBelow",
  combatWeaponReachLongAbove: "combat.weapon.reachLongAbove",
  /** Material hardness (MPa) reference for the guard nudge. */
  combatWeaponGuardHardnessRef: "combat.weapon.guardHardnessRef",

  /* ── reach range tier (the per-edge reach|close state). ── */
  /** Poise the closer spends attempting to close the gap. */
  combatReachCloseCost: "combat.reach.closeCost",
  /** Poise/energy edge the longer weapon strikes with while the foe is at
   * `reach` (and the shorter weapon is penalised). */
  combatReachAdvantageEnergy: "combat.reach.advantageEnergy",
  /** The reach-holder's contest strength when a foe tries to close. */
  combatReachContestStrength: "combat.reach.contestStrength",

  /* ── the engagement band ladder (close|reach|near|far). ── */
  /** Room linear extent (m) at/above which the `near` band is affordable. */
  combatRangeNearMetres: "combat.range.nearMetres",
  /** Room linear extent (m) at/above which the `far` band is affordable. */
  combatRangeFarMetres: "combat.range.farMetres",
  /** Poise spent opening one band of distance (withdrawal costs more than
   * an advance — leaving under pressure is the harder act). */
  combatRangeWithdrawCost: "combat.range.withdrawCost",
  /** The band a working reaches by default. `far` keeps every shipped
   * spell inert against the band gate; a carrier declares its own. */
  magicSpellEnvelope: "magic.spellEnvelope",
  /** The band a thrown carrier reaches. */
  combatRangeThrownEnvelope: "combat.range.thrownEnvelope",
  /** Launch speed (m/s) of a thrown object — the ½mv² input. */
  combatRangeThrowSpeed: "combat.range.throwSpeedMs",
  /** Fraction of a broken vessel that lands on the primary target, by
   * placement class. The remainder splashes and spills. */
  combatRangeSplashPrecise: "combat.range.splash.preciseFraction",
  combatRangeSplashPrimary: "combat.range.splash.primaryFraction",
  combatRangeSplashGraze: "combat.range.splash.grazeFraction",
  /** Fraction each clinched bystander catches. */
  combatRangeSplashBystander: "combat.range.splash.bystanderFraction",

  /* ── hand-slot economy. ── */
  /** Weapon-switch vulnerable-beat window (game-time seconds). */
  combatSwitchSeconds: "combat.switch.seconds",
  /** Fast sidearm-draw window (game-time seconds) — the disarm answer. */
  combatDrawSeconds: "combat.draw.seconds",
  /** Readying from an open pocket, an unshaped pouch or a hung tool — one half of a readying (size and carrying D16). */
  combatReachSeconds: "combat.reach.seconds",
  /** What undoing a buttoned pocket or a flapped pouch adds to that half (D16). */
  combatUnfastenSeconds: "combat.unfasten.seconds",
  /** Guard/parry bonus a wielded shield or a dual-wield off-hand adds. */
  combatOffhandGuardBonus: "combat.offhand.guardBonus",
  /** Competence band rank at/below which dual-wield is a net penalty
   * (novice fumbles the off-hand; you grow into it). */
  combatDualWieldMasteryRank: "combat.dualWield.masteryRank",
  /** Off-hand guard bonus a *below-mastery* dual-wielder actually gets
   * (a novice's off-hand hurts more than it helps). */
  combatDualWieldNoviceGuardBonus: "combat.dualWield.noviceGuardBonus",
  /** Formations — an interceptor already pressed by this many incoming
   * edges is ineligible to take a redirect (the pressure ceiling). */
  combatFormationInterceptMaxIncoming: "combat.formation.intercept.maxIncoming",
  /** Formations — Master-Apprentice's `high-threat` trigger: intercept
   * when the protected role's incoming edge count reaches this. */
  combatFormationHighThreatEdges: "combat.formation.ma.highThreatEdges",
  /** Formations — real seconds a captain-call coup is held awaiting
   * `fight finish` before the fallen is spared (mercy by default). */
  combatFormationCoupDirectiveWindowSeconds:
    "combat.formation.coup.directiveWindowSeconds",
  /** Combat hooks — `CombatApi.influence` `stagger`: poise eroded by a
   * `light` instruction (focus-fire-scaled like exchange erosion). */
  combatInfluenceStaggerLightErode: "combat.influence.staggerLightErode",
  /** Combat hooks — `CombatApi.influence` `stagger`: poise eroded by a
   * `heavy` instruction (a crossing arms the normal ownerless opening). */
  combatInfluenceStaggerHeavyErode: "combat.influence.staggerHeavyErode",
  /** Combat hooks — `CombatApi.influence` `steady`: poise restored
   * (endurance-capped; suppressed under the focus-fire recovery pin). */
  combatInfluenceSteadyRestore: "combat.influence.steadyRestore",
  /** The species combat vocabulary — body mass (kg) at/above which a
   * HINT-LESS natural attack derives large-body reach (one rank) +
   * heavy balance ("an ogre punches at ogre reach"). Below it the
   * derivation is exactly the neutral `(1, 1, 1, 0)` — the byte-parity
   * band every currently-seeded body sits in; a body seed crossing this
   * changes its combat feel by design. */
  combatNaturalLargeBodyMassKg: "combat.natural.largeBodyMassKg",
  /** The species combat vocabulary — the reference body mass (kg) at
   * which a `massScaled` natural attack's inflict energy is neutral (×1);
   * a heavier striker's fist hits harder, a lighter one softer, clamped
   * to [energyScaleMin, energyScaleMax]. Only attacks that opt in
   * (`massScaled: true`, the humanoid fist) read it — no shipped beast
   * does, so every existing innate is byte-identical. */
  combatNaturalEnergyRefMassKg: "combat.natural.energyRefMassKg",
  /** The lower clamp on a `massScaled` attack's mass-energy factor. */
  combatNaturalEnergyScaleMin: "combat.natural.energyScaleMin",
  /** The upper clamp on a `massScaled` attack's mass-energy factor. */
  combatNaturalEnergyScaleMax: "combat.natural.energyScaleMax",

  /* ───────────────────────── concealment ───────────────────────── */
  /**
   * Concealment — the effective-perception a viewer must muster to notice
   * a thing at each concealed band (the "magnitude" half of the
   * shape-vs-magnitude split; the band *names* + monotone ordering are code
   * — `lib/concealment/ConcealmentLevel.ts`). `obvious` is a hardcoded 0
   * (no key); these four are monotone increasing. Read with a fallback to
   * the seeded literal so a pre-warm / test read is safe. See
   * docs/subsystems/concealment.md.
   */
  /** Concealment — the requirement for the band BELOW obvious. ⭐
   * Negative on purpose: a conspicuous thing resolves for a viewer who
   * would miss an ordinary one. */
  concealmentLevelConspicuous: "concealment.level.conspicuous",
  concealmentLevelSubtle: "concealment.level.subtle",
  concealmentLevelHidden: "concealment.level.hidden",
  concealmentLevelDeep: "concealment.level.deep",
  concealmentLevelBuried: "concealment.level.buried",
  /**
   * Concealment — the band a legacy `Exit.hidden: true` migrates to (D1 —
   * `Exit.hidden` is subsumed by the concealment vocabulary). A level word
   * (`subtle`|`hidden`|`deep`|`buried`), never `obvious`; defaults to
   * `hidden`.
   */
  concealmentHiddenDefaultLevel: "concealment.hiddenDefaultLevel",
  /**
   * Detection — the passive attention a viewer brings to bear on a
   * concealed thing without actively searching (the `attention` baseline
   * folded into effective perception). Active search / care↔speed
   * modifiers layer on top in later phases. Read with a seeded-literal
   * fallback. See docs/subsystems/concealment.md.
   */
  concealmentPassiveBaseline: "concealment.passiveBaseline",
  /**
   * Detection — perception "points" conferred per `awareness` competence
   * band rank (untrained = rank 0 … expert = rank 4). `capacity = rank ×
   * this`, the competence half of effective perception. Degrades to a
   * floor capacity when the `awareness` Discipline is unseeded (a viewer
   * with no evidence reads as rank 0). Read with a seeded-literal
   * fallback. See docs/subsystems/concealment.md.
   */
  detectionCapacityPerBand: "detection.capacityPerBand",
  /**
   * Detection — the weight of the WATCHED SHARE (organism-biology D11):
   * `(watchDeg/360 − 190/360) × this` perception points, so a cow's eyes
   * (330°) watch for what a wolf's (250°) miss; a person's are the
   * reference and add nothing.
   */
  detectionWatchWeight: "detection.watchWeight",
  /**
   * Identification — how many GAME DAYS a viewer must see a kind closely
   * before they know it by sight (species W5, D14; G4: three). Encounters
   * count once a game day, so a long stare is one. Read with a fallback.
   */
  identificationFamiliarAfter: "identification.familiarAfter",
  /**
   * Detection — the active-attention bonus a broad `search` folds into
   * effective perception (on top of the passive baseline). A rank-0 seeker
   * reaches the `hidden` band by searching. Read with a seeded-literal
   * fallback. See docs/subsystems/concealment.md.
   */
  concealmentSearchBonus: "concealment.searchBonus",
  /**
   * Detection — the extra bonus a **narrow** `search <container>` adds on
   * top of {@link concealmentSearchBonus} (narrow-deep beats broad-shallow).
   * Read with a seeded-literal fallback.
   */
  concealmentSearchDepthBonus: "concealment.searchDepthBonus",
  /**
   * Detection — the game-time window (seconds) a `search` occupies the
   * seeker's `hands` slot before it resolves. Interruptible: an abort
   * mid-search finds nothing. Read with a seeded-literal fallback.
   */
  concealmentSearchSeconds: "concealment.searchSeconds",
  /**
   * Detection — the passive-hint cutoff: a concealed-and-undiscovered thing
   * whose `requirement − effectivePerception ≤ this` surfaces a *hint* (the
   * "something sits oddly" nudge) without revealing. Read with a
   * seeded-literal fallback.
   */
  concealmentHintCutoff: "concealment.hintCutoff",
  /**
   * Detection — the smaller active-attention bonus the instantaneous
   * close `look <target>` folds in (a cheap close look, weaker than a full
   * `search`). Read with a seeded-literal fallback.
   */
  concealmentExamineBonus: "concealment.examineBonus",
  /* ─────────────── stealth — the hider's derived level ─────────────── */
  /**
   * Stealth (hide) — perception "cover" conferred per `stealth` competence
   * band rank (untrained 0 … expert 4) when an actor enters `hide`. The
   * competence half of `PerceptionApi.hideLevelFor`'s derived score (the
   * opposed sibling of {@link detectionCapacityPerBand}). Read with a
   * seeded-literal fallback. See docs/subsystems/stealth.md.
   */
  stealthHideCompetencePerBand: "stealth.hide.competencePerBand",
  /** Stealth (hide) — score per unit of available room cover (each
   * non-creature object in the room the hider can duck behind, capped).
   * Read with a seeded-literal fallback. */
  stealthHideCoverWeight: "stealth.hide.coverWeight",
  /** Stealth — how many concealment band-ranks a fully conspicuous (or
   * fully quiet) worn covering is worth. ⭐ A person in a hi-vis vest
   * who hides gets a worse FLOOR than a person in grey. */
  stealthHideCoveringWeight: "stealth.hide.coveringWeight",
  /** Stealth (hide) — score per band of darkness below neutral light (a
   * dark corner hides better). Read with a seeded-literal fallback. */
  stealthHideLightWeight: "stealth.hide.lightWeight",
  /** Stealth (hide) — flat bonus for hiding from a low, still posture
   * (crouched/sitting/lying, not standing). Read with a seeded-literal
   * fallback. */
  stealthHideStillnessBonus: "stealth.hide.stillnessBonus",
  /**
   * Stealth (hide) — the derived-score thresholds mapping to each
   * {@link ConcealmentLevel} band the hider reaches. Monotone increasing; a
   * score below `band.subtle` fails to conceal at all (`obvious`). Read with
   * seeded-literal fallbacks.
   */
  stealthHideBandSubtle: "stealth.hide.band.subtle",
  /** Stealth — the hide score BELOW which a failed hide bottoms out one
   * band worse than obvious. ⭐ The floor is no longer flat: a person in
   * a hi-vis vest who hides is easier to see than one in grey. */
  stealthHideBandConspicuous: "stealth.hide.band.conspicuous",
  stealthHideBandHidden: "stealth.hide.band.hidden",
  stealthHideBandDeep: "stealth.hide.band.deep",
  stealthHideBandBuried: "stealth.hide.band.buried",
  /* ───────────────────────── hazards / traps ───────────────────────── */
  /**
   * Hazard — the game-time window (seconds) a `pin` traverse-consequence
   * (a snare) holds the sprung mover's `body` slot before releasing. The
   * global consequence constant; a trap's *wound energy* stays authored
   * content data (a trap's bite is authored like a weapon's, not a dial).
   * Read with a seeded-literal fallback. See docs/subsystems/concealment.md.
   */
  hazardPinSeconds: "hazard.pinSeconds",
  /**
   * Hazard — the blunt fall energy a `drop` traverse-consequence (a pit)
   * inflicts on landing, on top of the trap's own delivery (the spikes).
   * Read with a seeded-literal fallback.
   */
  hazardDropFallEnergy: "hazard.dropFallEnergy",
  /**
   * Hazard — the game-time window (seconds) the `disarm` act occupies the
   * disarmer's `hands` before the trap is defused. Interruptible: an abort
   * mid-disarm defuses nothing. Read with a seeded-literal fallback.
   */
  hazardDisarmSeconds: "hazard.disarmSeconds",
  /* ─────────────────────────── footing ─────────────────────────── */
  /**
   * Footing — what a step's care loses and gains (`Footing.stepClears`), where
   * `1` is a sober walk by day in shoes that fit and a hazard's `difficulty`
   * is the care it takes to clear it. Per unit of a shoe's looseness (a share
   * of the foot).
   */
  footingLooseCost: "footing.looseCost",
  /** Footing — care lost per unit of pace above a walk (a run is one). */
  footingPaceCost: "footing.paceCost",
  /** Footing — care gained per unit of pace below a walk (a sneak is half). */
  footingSlowGain: "footing.slowGain",
  /** Footing — care lost in pitch black; a share of it in lesser dark. */
  footingDarkCost: "footing.darkCost",
  /** Footing — care lost per g/dL of blood alcohol. */
  footingDrinkCostPerBac: "footing.drinkCostPerBac",
  /** Footing — care lost under the heaviest load; a share of it under less. */
  footingLoadCost: "footing.loadCost",
  /** Footing — care gained for a hazard seen coming. */
  footingSeenGain: "footing.seenGain",
  /** Footing — how hard (MPa) a whole sole must be to turn broken glass. */
  footingSoleTurnsHardness: "footing.soleTurnsHardness",
  /** Footing — a fall's energy at a walk; a run doubles it. */
  footingFallEnergy: "footing.fallEnergy",
  /** Footing — the fall energy from which the ankle turns instead of bruising. */
  footingSprainAtEnergy: "footing.sprainAtEnergy",
  /** Footing — the share of what lies on a filthy floor a bare foot takes up. */
  footingFilthShare: "footing.filthShare",
  /** Footing — metres walked in shoes a tenth too tight before a heel blisters. */
  footingBlisterM: "footing.blisterM",
  /** Footing — metres of the roughest ground that take the skin off a soft bare sole. */
  footingRawSoleM: "footing.rawSoleM",
  /** Footing — metres barefoot over ice or snow before a foot is frostbitten. */
  footingChillM: "footing.chillM",
  /** Footing — how bad a blister, a raw sole or a frozen foot is when it comes. */
  footingFootWoundEnergy: "footing.footWoundEnergy",
  /** Footing — game hours in which half of what a foot has been rubbed is over. */
  footingRubHalfLifeHours: "footing.rubHalfLifeHours",
  /** Footing — metres barefoot over the roughest ground that make a sole as hard as it gets. */
  footingCallusM: "footing.callusM",
  /** Footing — game days in shoes in which half a callus is gone. */
  footingCallusHalfLifeDays: "footing.callusHalfLifeDays",
  /** Footing — how far toward that a sole takes any ground, and is said to be hard as leather, %. */
  footingCallusHardAt: "footing.callusHardAt",
  /** Footing — how hard (MPa) a foot's own outside must be to be a sole already. */
  footingNaturalSoleHardness: "footing.naturalSoleHardness",
  /** Footing — metres of the roughest ground a shoe's sole lasts, per MPa of its hardness. */
  footingSoleLifeM: "footing.soleLifeM",
  /** Footing — metres of the roughest ground that wear a whole unshod hoof to nothing. */
  footingHornM: "footing.hornM",
  /** Footing — game days in which half of what a hoof has lost grows back. */
  footingHornHalfLifeDays: "footing.hornHalfLifeDays",
  /** Footing — how much of a hoof is left, %, when it is worn short and bruises. */
  footingHornShortAt: "footing.hornShortAt",
  /** Footing — how bad the bruise is that a thrown shoe or a short hoof leaves. */
  footingHoofBruiseEnergy: "footing.hoofBruiseEnergy",
  /** Footing — metres of the roughest ground in which a horseshoe works off its nails. */
  footingShoeSeatM: "footing.shoeSeatM",
  /* ─────────────────── care↔speed movement axis ─────────────────── */
  /**
   * Movement — the detection attention modifier a `sneak` crossing folds
   * in on top of the passive baseline. Positive: moving carefully notices
   * more, so a sneaker raises their traverse-time perception over a
   * concealed trap (sneak avoids where walk springs). `walk` (and every
   * other mode) is an implicit 0 — no key. Read with a seeded-literal
   * fallback. See docs/subsystems/concealment.md.
   */
  movementAttentionSneak: "movement.attention.sneak",
  /**
   * Movement — the detection attention modifier a `run` crossing folds in.
   * Negative: barreling along notices less, so a runner drops their
   * traverse-time perception below a concealed trap (run springs where
   * walk avoids). Read with a seeded-literal fallback.
   */
  movementAttentionRun: "movement.attention.run",
  /**
   * Movement — the **observer-side** of the care↔speed axis (the mirror of
   * {@link movementAttentionSneak}/{@link movementAttentionRun}): the number
   * of concealment bands a move at each mode strips from a *hiding* mover.
   * `sneak` holds (0), `walk` degrades one band, `run` clears hiding (a
   * large count). Read by `PerceptionApi.motionExposure`, applied at
   * `Mobile.traverse`. Read with seeded-literal fallbacks. See
   * docs/subsystems/stealth.md.
   */
  movementConcealmentSneak: "movement.concealment.sneak",
  movementConcealmentWalk: "movement.concealment.walk",
  movementConcealmentRun: "movement.concealment.run",
  /* ────────────────────────── wetness (weather Wave 2) ────────────────────────── */
  /**
   * Wetness — the per-object saturation gauge's magnitudes (weather
   * Wave 2). Saturation is 0..1; drainage is reconcile-on-read
   * (presence-frozen), accrual is pushed by rain-exposure / immersion.
   * "Shelter dries faster" emerges (no accrual push when sheltered);
   * warmth accelerates the drain. See docs/subsystems/weather.md.
   */
  /** Wetness — water evaporated per game-hour, in % of the object's dry
   * mass (the fixed-mass evaporation rate). The dry rate in *saturation* is
   * `evaporationRatePct / Material.waterAbsorptionCapacity`, so a thirsty
   * material loses saturation slower. */
  wetnessEvaporationRatePct: "wetness.evaporationRatePct",
  /** Wetness — the water-absorption-capacity (%) a materialless object (or
   * a gauge whose host carries no material) reads as its neutral fallback. */
  wetnessAbsorptionCapacityDefaultPct: "wetness.absorptionCapacityDefaultPct",
  /** Wetness — the relative humidity (%) of the REFERENCE air: still
   * indoor air at 20 °C, where a thing dries at its material's own rate.
   * The air it is actually in (humidity deficit, wind, the matter's heat —
   * `Evaporation.evaporationFactor`) scales the rate against this (B56). */
  wetnessReferenceHumidityPct: "wetness.referenceHumidityPct",
  /** Wetness — the share of the water a rub with a cloth takes (`Wet.soakUp`):
   * never the last film (B56). */
  wetnessBlotTakes: "wetness.blotTakes",
  /** Wetness — kg of water a soaked body carries per m² of skin (the film a
   * towel takes; the area by Meeh's law, B56). */
  wetnessSkinFilmKgPerM2: "wetness.skinFilmKgPerM2",
  /** Wetness — saturation gained per game-hour of standing in rain. */
  wetnessRainAccrualPerHour: "wetness.rainAccrualPerHour",
  /** Wetness — the share of the rain landing on a SEALED outside face (a
   * glaze) that runs off rather than wetting it (`Wet.takeRain`, D19). The
   * film only; a sealed face soaks nothing into its body at all. */
  wetnessShedShare: "wetness.shedShare",
  /** Wetness — saturation an immersion event drives toward (full soak). */
  wetnessImmersionSaturation: "wetness.immersionSaturation",
  /** Wetness — ⭐ the ONE wet law's cutoff (`Material.permeability()`): a
   * material whose `waterAbsorptionCapacity` (%) is at or below this takes
   * no water into its pores at all — rubber, glass, oiled leather. Above
   * it, permeability is `min(1, wAC / textiles.clo.absorptionReference)`.
   * Shared with the rubber build (its D12.1); one key, one default. */
  wetnessImpermeableBelowPct: "wetness.impermeableBelowPct",
  /** Wetness — saturation at/above which the band reads `damp`. */
  wetnessBandDampAt: "wetness.band.dampAt",
  /** Wetness — saturation at/above which the band reads `wet`. */
  wetnessBandWetAt: "wetness.band.wetAt",
  /** Wetness — saturation at/above which the band reads `soaked`. */
  wetnessBandSoakedAt: "wetness.band.soakedAt",

  /* ────────────────────────── thermal dose (doneness) ────────────────────────── */
  /**
   * ⭐⭐ Doneness — how much cooking a thing has had, integrated over time
   * and temperature (`ThermalDoseMixin` + `BulkPayload.dose`). The F-value
   * form: `dose += 10^((T - Tref)/z) dt` above the floor.
   *
   * ⚠ The BROWNING curve, not the kill's — see `freshness.kill*`, which is
   * an Arrhenius with a far steeper effective z. Two different physics on
   * purpose; re-basing them onto one integrator would make one a lie.
   *
   * ⚠⚠ Deliberately NOT under `freshness.dose.*`, which already exists and
   * means the ptomaine dose a spoiled serving carries.
   */
  /** Doneness — the reference temperature (K) the dose is denominated in
   * (water's boiling point: one dose-second = one second of simmering). */
  thermalDoseReferenceK: "thermal.dose.referenceK",
  /** Doneness — the decade interval (K): every `z` above the reference
   * multiplies the browning rate tenfold. */
  thermalDoseZK: "thermal.dose.zK",
  /** Doneness — below this temperature (K) nothing cooks at all. */
  thermalDoseFloorK: "thermal.dose.floorK",
  /** Doneness — the char point (K) for matter whose working states no
   * ceiling of its own (`Recipe.maxHeatK: 0`). */
  thermalDoseDefaultCeilingK: "thermal.dose.defaultCeilingK",
  /** Doneness — seconds above the ceiling that read as scorched. */
  thermalDoseScorchedAtS: "thermal.dose.scorchedAtS",
  /** ⭐ The hold (game-seconds) a recipe that authors none is taken to
   * have. `holdS: 0` means "the author did not say", never
   * "instantaneously" — the zero used to short-circuit the kill. */
  thermalDoseDefaultHoldS: "thermal.dose.defaultHoldS",

  /* ────────────────────────── freshness (spoilage) ────────────────────────── */
  /**
   * Spoilage — the per-object microbial-load gauge's magnitudes
   * (`FreshnessMixin`). Growth is logistic from an inoculum, reconcile-on-
   * read over game-time with NO far-past guard (food rots over the whole
   * absence) and no linkdead freeze. The rate is
   * `μ_max · f_T(T) · f_aw(a_w)`; the per-material half (activation energy,
   * water activity) is tabulated on the `Material`, never dialled here.
   * See docs/subsystems/spoilage.md.
   */
  /** Spoilage — the maximum specific growth rate (per game-hour) at the
   * reference temperature, before the temperature and water-activity terms. */
  freshnessMuMaxPerHour: "freshness.muMaxPerHour",
  /** Spoilage — the Arrhenius reference temperature (K), where `f_T = 1`. */
  freshnessReferenceK: "freshness.referenceK",
  /** Spoilage — at/below this temperature (K) the water is ice and growth
   * PAUSES (it does not reset — a thawed thing resumes where it left off). */
  freshnessFreezingK: "freshness.freezingK",
  /** Spoilage — at/above this temperature (K) the flora dies exponentially
   * instead of growing. This is the temperature cooking has to reach. */
  freshnessKillK: "freshness.killK",
  /** Spoilage — the exponential death rate (per game-hour) AT the kill
   * temperature; it climbs from there (see below). */
  freshnessKillRatePerHour: "freshness.killRatePerHour",
  /** Spoilage — activation energy (J/mol) of the DEATH curve: what makes
   * the kill a rate rather than a threshold, so a long hold at a lower heat
   * and a brief moment at a higher one do the same work. */
  freshnessKillActivationEnergy: "freshness.killActivationEnergy",
  /** Spoilage — the water activity (a_w) below which nothing grows at all:
   * why salt, sugar, honey and spirits keep, with no shelf-stable flag. */
  freshnessAwFloor: "freshness.awFloor",
  /** Spoilage — ⭐ acid: at or below this pH nothing that sickens anybody grows,
   * and only molds and yeasts ({@link freshnessMoldShare}) go on. */
  freshnessPhFloor: "freshness.phFloor",
  /** Spoilage — the pH at and above which acid slows nothing. */
  freshnessPhFull: "freshness.phFull",
  /** Spoilage — the share of the rate the molds and yeasts keep however sour
   * the food is: why a lemon goes off in weeks, and does. */
  freshnessMoldShare: "freshness.moldShare",
  /** Spoilage — the a_w assumed for a perishable Material that tabulates none. */
  freshnessAwDefault: "freshness.awDefault",
  /** Spoilage — the seed population (fraction of carrying capacity) a
   * perishable host starts its logistic growth from. */
  freshnessInoculum: "freshness.inoculum",
  /** Spoilage — the ambient temperature (K) a gauge on a non-Thermal host reads. */
  freshnessAmbientK: "freshness.ambientK",
  /** Spoilage — light-strike (glass build D8): the photochemical spoilage
   * rate per hour a `light-sensitive` material accrues at the reference
   * illuminance through a fully blue-transparent holder. */
  freshnessLightStrikeRatePerHour: "freshness.lightStrike.ratePerHour",
  /** Spoilage — light-strike: the illuminance (lux) at which the rate above
   * is reached; brighter is clamped to it. */
  freshnessLightStrikeReferenceLux: "freshness.lightStrike.referenceLux",
  /** Spoilage — load at/above which the band reads `tainted`. */
  freshnessBandTaintedAt: "freshness.band.taintedAt",
  /** Spoilage — load at/above which the band reads `spoiled`. */
  freshnessBandSpoiledAt: "freshness.band.spoiledAt",
  /** Spoilage — load at/above which the band reads `rotten`. */
  freshnessBandRottenAt: "freshness.band.rottenAt",
  /** Freshness — game-seconds food lies ROTTEN, loose in a room, before it
   * rots away into crumbs on the floor (cleanliness). */
  freshnessRotAwayAfterS: "freshness.rotAwayAfterS",
  /** Spoilage — load at/below which an ingest carries NO ptomaine dose. */
  freshnessDoseOnsetLoad: "freshness.dose.onsetLoad",
  /** Spoilage — the ptomaine dose (mg) a fully rotten serving carries; the
   * curve between the onset and here is superlinear, never a step. */
  freshnessDoseScaleMg: "freshness.dose.scaleMg",

  /* ────────────────────────── cure (water state) ────────────────────────── */
  /**
   * Curing — the per-instance water state (`MoistureMixin`): `moisture` and
   * `solute`, which multiply the Material's tabulated `a_w` into the
   * effective one the growth law reads. Drying reverses toward the ambient
   * equilibrium; curing never does. The bands below are PRESENTATION
   * cutoffs for the cured-state line — never a number a player sees.
   * See docs/subsystems/spoilage.md.
   */
  /** Curing — fraction of the moisture gap a dried thing closes per game-hour. */
  cureRehydrationPerHour: "cure.rehydrationPerHour",
  /**
   * Curing — fraction of the moisture gap an EXPOSED thing closes per
   * game-hour, before the air's evaporation factor and the support's
   * exposure scale it. The drying half of the two-way arm.
   */
  cureDryingPerHour: "cure.dryingPerHour",
  /**
   * Curing — how much of a thing lying on **bare ground** the air reaches,
   * as a fraction of what a rack reaches. One face to the air and nothing
   * underneath, which is why turf is stacked in an openwork lattice and
   * not heaped.
   */
  cureGroundExposure: "cure.groundExposure",
  /**
   * Curing — a solid that dries faster than it stands CHECKS: dryness
   * gained per game-hour × the host's drying crack risk past this leaves a
   * drying crack. One rule for green clay and for timber.
   */
  cureCrackRate: "cure.crackRate",
  /**
   * Curing — fresh water a thing in the open takes back per mm of rain, as
   * a fraction of its moisture, before its exposure scales it.
   */
  cureRewetPerMm: "cure.rewetPerMm",
  /**
   * Curing — how much faster a porous body takes up rain that lands on it
   * than it dries: the soak runs at the body's drying rate × this toward
   * full, capped by what landed (`Moist.reconcileWater`, D19).
   */
  cureSoakFactor: "cure.soakFactor",
  /** Curing — the relative humidity (%) assumed where nothing authors one. */
  cureAmbientHumidity: "cure.ambientHumidity",
  /** Curing — moisture at/below which a thing reads thoroughly dried. */
  cureBandDriedAt: "cure.band.driedAt",
  /** Curing — moisture below which a thing reads partly dried. */
  cureBandDryingAt: "cure.band.dryingAt",
  /** Curing — solute at/above which a thing reads heavily salted. */
  cureBandCuredAt: "cure.band.curedAt",
  /** Curing — solute above which a thing reads lightly salted. */
  cureBandCuringAt: "cure.band.curingAt",

  /* ────────────────────────── husbandry (living world phase 1) ────────────────────────── */
  /**
   * Husbandry — the growth model's dials (GrowingMixin). Growth is
   * reconcile-on-read over game-time with NO far-past guard (an owned
   * thing lives the full absence — the family clock); long gaps are
   * bounded by the step cap, never a time cap. All literals are
   * placeholders for a running game. See docs/subsystems/husbandry.md.
   */
  /** Husbandry — game-seconds per reconcile integration step. */
  husbandryStepSec: "husbandry.stepSec",
  /** Husbandry — the step cap a long absence is integrated within (dt
   * grows to compensate — a step cap, never a time cap). */
  husbandryMaxSteps: "husbandry.maxSteps",
  /** Husbandry — square metres one bare-handed `harvest` or `sow` works
   * on an area crop, when no tool says otherwise (cover build D3). The
   * tool's `swathM2` replaces it. */
  husbandryHandSwathM2: "husbandry.handSwathM2",
  /** Husbandry — square metres one `sow` act broadcasts by hand. */
  husbandrySowHandM2: "husbandry.sowHandM2",
  /** Husbandry — vigor relaxation time constant (game-seconds): the e-fold
   * toward the limiting satisfaction. Sets the neglect fuse's slope. */
  husbandryVigorTauSec: "husbandry.vigorTauSec",
  /** Husbandry — limiting satisfaction at/above which maturity accrues
   * ("good time"). The root floor sits below it, so a pot-bound plant
   * stalls. */
  husbandryGoodAt: "husbandry.goodAt",
  /** Husbandry — vigor below which the plant dies (terminal latch). */
  husbandryDeathAt: "husbandry.deathAt",
  /** Husbandry — the root-satisfaction floor: a pot-bound plant holds at a
   * visible band and never dies of root binding alone. */
  husbandryRootFloor: "husbandry.rootFloor",
  /** Husbandry — vigor at/above which the band reads `thriving` (also the
   * flowering latch threshold). */
  husbandryBandThrivingAt: "husbandry.band.thrivingAt",
  /** Husbandry — vigor at/above which the band reads `healthy`. */
  husbandryBandHealthyAt: "husbandry.band.healthyAt",
  /** Husbandry — vigor at/above which the band reads `stressed` (below it,
   * `failing`). */
  husbandryBandStressedAt: "husbandry.band.stressedAt",
  /** Husbandry — extra fractional transpiration per K above the warmth
   * reference. */
  husbandryWarmthFactor: "husbandry.warmthFactor",
  /** Husbandry — the reference temperature (K) above which warmth
   * accelerates transpiration. */
  husbandryWarmthReferenceK: "husbandry.warmthReferenceK",

  /* ─────────────── husbandry — soil state (living world phase 2) ─────────────── */
  /** Husbandry — nutrient fraction at/above which nutrient satisfaction is
   * 1 (well-fed soil). */
  husbandryNutrientHappyAt: "husbandry.nutrientHappyAt",
  /** Husbandry — nutrient fraction at/below which nutrient satisfaction is
   * 0 (spent soil). */
  husbandryNutrientSpentAt: "husbandry.nutrientSpentAt",
  /**
   * Husbandry — the harvest grade ladder. A crop's band is read off the
   * plant's WORST limiting satisfaction, not its average or its final
   * condition, so farming rewards your worst moment. Each dial is the
   * floor for that band; below the lowest, the crop is `poor`.
   */
  husbandryGradeFairAt: "husbandry.grade.fairAt",
  husbandryGradeFineAt: "husbandry.grade.fineAt",
  husbandryGradeExceptionalAt: "husbandry.grade.exceptionalAt",
  husbandryGradeMasterfulAt: "husbandry.grade.masterfulAt",

  /* ────────────────────────── storm (weather Wave 2) ────────────────────────── */
  /** Storm — Floor surface-bulk puddle litres accrued per rain segment. */
  stormPuddleAccrualLitersPerSegment: "storm.puddle.accrualLitersPerSegment",
  /** Storm — fraction of a puddle that evaporates per non-rain segment
   * (scaled by resolved warmth / dryness). */
  stormPuddleEvaporationFactor: "storm.puddle.evaporationFactor",
  /** Storm — the fresh-water material path a new rain puddle fills with. */
  stormPuddleFreshWaterMaterialPath: "storm.puddle.freshWaterMaterialPath",

  // ── Ground: what a floor is made of when nobody said ───────────────
  /**
   * Ground — the material an INDOOR floor defaults to when the ladder
   * reaches rung 4 or 5. Seeded `/stuff/idea/material/wood/oak`: *boards*
   * is the census's most-claimed material by a wide margin (10 rooms), so
   * a plain floor is a board floor.
   */
  groundFloorIndoorMaterialPath: "ground.floor.indoorMaterialPath",
  /**
   * Ground — the material an OUTDOOR (on-grade) floor defaults to when no
   * `GroundSource` answers. Seeded `/stuff/idea/material/earth/loam`.
   */
  groundFloorOutdoorMaterialPath: "ground.floor.outdoorMaterialPath",
  /**
   * Ground — a `GroundSource` asked as the last rung-3 resort, after the
   * zone's own `groundCharacter` and `deposit` citations. ⚠ `null` until
   * the `/system/ground` pack seeds it; with the pack absent rung 3 simply
   * yields nothing and the floor falls through to its room default, which
   * is the honest degradation rather than an error.
   */
  groundDefaultSourcePath: "ground.defaultSourcePath",
  /**
   * Water — the `WaterSource` a shore asks for a cited water that is not
   * itself a path (a river reach, `kestrel:confluence`). ⚠ `null` until the
   * water pack seeds it; with the pack absent a shore's water reads as
   * nothing here can read it (maritime revision 3).
   */
  waterSourcePath: "water.sourcePath",
  /**
   * Ways — the `WayIndex` that knows the realm's ways (controller-liquidity
   * W21): what `analyze rooms` asks for the places along the way a
   * `roomsScope: corridor` archetype reports over. ⚠ Unset until the
   * transport pack seeds it; with no pack naming one the realm has no ways
   * and no corridor archetype is reported.
   */
  waysIndexPath: "ways.indexPath",
  /**
   * Bulk — one draught, L: what `drink` with no amount takes from a
   * source that never runs dry (a river, a tap). Seeded literal 0.25 at
   * the call site (maritime revision 3).
   */
  bulkDraughtL: "bulk.draughtL",
  /** Storm — per-storm-scope probability of a lightning strike per strike
   * tick (0..1). */
  stormStrikeRate: "storm.strikeRate",
  /** Storm — the strike-tick interval, in game-seconds. */
  stormStrikeIntervalS: "storm.strikeIntervalS",
  /** Storm — the potential (V) a lightning strike source imposes. */
  stormStrikeVoltage: "storm.strikeVoltage",
  /** Storm — the relative weight bias a tall / conductive attractor adds to
   * being the struck node. */
  stormAttractorBias: "storm.attractorBias",

  /* ────────────────────────── the envelope (D3) ────────────────────────── */
  /**
   * Enclosure — the Material a place is bounded by when neither its row
   * nor its class says. ⭐ A material, never a U-value: *you cannot
   * author "well-insulated"; you author granite and the physics
   * decides*.
   */
  /**
   * ⭐ Plumbing — the run a plumbed place stands up when its row says
   * nothing (water-supply review): a word naming
   * `/stuff/thing/fixture/<word>-run`. A tap implies its pipe; the author
   * writes `plumbing:` only to say something else.
   */
  plumbingDefaultRun: "plumbing.defaultRun",
  /** Enclosure — how thick it is, in metres, when unauthored. */
  enclosureDefaultThicknessM: "enclosure.defaultThicknessM",
  /**
   * ⭐ Envelope — the still-air films clinging to both faces of a wall,
   * in m²K/W, IN SERIES with the fabric's own conduction. Without this
   * term a high-conductivity fabric is absurd rather than merely bad:
   * an iron sheet computes to 16 000 W/K, which is not a number about
   * anything.
   */
  envelopeSurfaceResistanceM2KPerW: "envelope.surfaceResistanceM2KPerW",
  /**
   * Envelope — air exchange through one open exterior opening, in
   * `W/K` per m³ of room. ⚠ A universe dial and not a per-room knob: an
   * open doorway is a FLOW constant, not a property of the wall, so a
   * room has nothing honest to say about it.
   */
  envelopeOpeningUPerM3: "envelope.openingUPerM3",
  /**
   * Envelope — how deep into the fabric answers within the hour, in
   * metres. The thermal skin: a stone hall holds the day because of
   * this term, and it is the one playtest dial in the heat half.
   */
  envelopeActiveDepthM: "envelope.activeDepthM",

  /**
   * Light — how much a wall face counts against the roof when the sky
   * lights a place through its construction (and, for heat, the solar
   * gain through it). A quarter: a wall sees half the sky, and only part
   * of that is the bright half.
   */
  lightSolarSideWeight: "light.solar.sideWeight",
  /**
   * ⭐ Light — the sun's irradiance on a horizontal surface at a clear
   * noon, W/m² (rubber build). The ONE calibration constant of solar
   * gain: the lux scale is a MUD scale (`light.sky.noonLux` is 80), so
   * heat has its own number and shares only the sky factor and the dim.
   */
  lightSolarNoonIrradianceWm2: "light.solar.noonIrradianceWm2",
  /**
   * Envelope — the most pieces one reconcile splits a gap into to follow
   * the sun through a transparent face (each at most a game hour). A room
   * with no transmitting exterior face never splits.
   */
  envelopeSolarSegmentsMax: "envelope.solarSegmentsMax",

  /* ────────────────────────── light (the sky, envelope D1/D2/D4) ────────────────────────── */
  /** Light — degrees of sun depression per factor-of-ten twilight falloff
   * in the sky illuminance curve. Larger = a longer, gentler dusk. */
  lightSkyTwilightDecadeDeg: "light.sky.twilightDecadeDeg",
  /** Light — the illuminance factor a full moon at the zenith contributes,
   * as a fraction of a clear noon sun. The moonlight floor (S1). */
  lightSkyMoonMax: "light.sky.moonMax",
  /** Light — the moonless, cloudless illuminance floor: starlight and
   * airglow. Pitch-black to a human; the only thing a night-sighted
   * species has to read by (S9). */
  lightSkyStarlight: "light.sky.starlight",
  /** Light — the sky factor below which a town's lamps are lit (dusk).
   * Read by `PublicLightingMixin` and the `civic:lighting` schedule. */
  lightSkyLampDuskFactor: "light.sky.lampDuskFactor",
  /** Light — the lux a sky-lit room reads at a clear noon overhead sun,
   * when its row authors no `ambientIntensity`. The DERIVED sky (D4): a
   * room's noon flux is this times its own floor area, so a row that
   * authors nothing is lit correctly for its size. */
  lightSkyNoonLux: "light.sky.noonLux",
  /** Light — the color of daylight, Kelvin (place-rows build). ONE value
   * for the realm: every place lit by the sky — a yard, a window-lit
   * room — answers this, and no row states its own. 5800 reads "cold and
   * blue, the colour of a north window" in `analyze light`. */
  lightSkyColorK: "light.sky.colorK",
  /** Light — the minimum colour DEPTH (0..1) at which `look` says a room's
   * light is tinted. Below this a faint cast is not worth a sentence; a
   * stained pane clears it easily. Read by `LookController`. */
  lightTintLegibleAt: "light.tintLegibleAt",

  /* ────────────────────────── weather (Wave 2 light / sky) ────────────────────────── */
  /** Weather — the maximum ambient-light dimming at full cloud (cloud=1);
   * the resolved cloud coverage scales the SkyExposed ambient by
   * `1 - cloudDimFactor * cloud`. */
  weatherCloudDimFactor: "weather.cloudDimFactor",
  /** Weather — how many upcoming segments the `look up` sky-read scans to
   * pick a presaging cloud form (the deterministic forecast tell). */
  weatherSkyForecastSegments: "weather.skyForecastSegments",
  /**
   * Weather — the DIURNAL temperature swing, in K either side of the
   * day's mean. Lagged three hours, so the coldest hour is near dawn.
   * (Its annual sibling, `weather.solarAnnualSwingK`, retired with the
   * climate build: the season is DERIVED from latitude now — see the
   * `climate.*` keys.)
   */
  weatherSolarDiurnalSwingK: "weather.solarDiurnalSwingK",

  /* ────────────────────────── climate (one temperature from four levers) ────────────────────────── */
  /** Climate — the equilibrium temperature (K) of a place that gets NO
   * sun: the polar night's floor, and the low end of the insolation
   * scale. Read by `WeatherLogic`'s climate expression. */
  climatePoleMeanK: "climate.poleMeanK",
  /** Climate — the equilibrium temperature (K) under the equator's
   * equinox sun: the high end of the insolation scale. */
  climateEquatorMeanK: "climate.equatorMeanK",
  /** Climate — the land's thermal memory (game-days) at continentality
   * 1. The season LAGS the sun by about this much; a continent's coldest
   * month comes about four weeks after the solstice. */
  climateTauContinentalDays: "climate.tauContinentalDays",
  /** Climate — the same memory at continentality 0: the sea remembers
   * longer, so a coast's winter comes later. */
  climateTauMaritimeDays: "climate.tauMaritimeDays",
  /** Climate — how strongly a fully maritime place (continentality 0) is
   * pulled toward its annual mean: the DAMPING that makes a coast's
   * winter mild and its summer cool. Scaled by `1 − continentality`. */
  climateMaritimeMixing: "climate.maritimeMixing",
  /** Climate — the air temperature (K) at or below which precipitation
   * falls as SNOW, whatever the weather type is called. A degree and a
   * half above freezing: wet snow falls through air a little above 0 °C. */
  climateSnowThresholdK: "climate.snowThresholdK",
  /** Climate — the latitude (°) up to which an unauthored Locality's
   * precipitation intensity is 1; poleward of it the default falls. */
  climatePrecipDryAboveDeg: "climate.precipDryAboveDeg",
  /** Climate — the unauthored precipitation intensity at 80° and beyond:
   * polar air holds little water, so the high Arctic is a desert. */
  climatePrecipPolarFactor: "climate.precipPolarFactor",
  /** Climate — fresh snow's depth per depth of water it holds: 10 cm of
   * snow is about a centimetre of rain. */
  climateSnowDensityRatio: "climate.snowDensityRatio",
  /** Climate — the snow depths (m) at which a floor's snow reads a
   * dusting, ankle-deep, knee-deep and deep. Knee-deep and over masks
   * the ground's own sentence. */
  climateSnowBandDustingM: "climate.snow.bandM.dusting",
  climateSnowBandAnkleM: "climate.snow.bandM.ankle",
  climateSnowBandKneeM: "climate.snow.bandM.knee",
  climateSnowBandDeepM: "climate.snow.bandM.deep",
  /** Climate — the most water-equivalent (mm) a pack holds: the cap a
   * snow walk starts from and reports as PERENNIAL. Older than that is
   * a glacier's business. */
  climateSnowPerennialMaxMm: "climate.snow.perennialMaxMm",
  /** Climate — how far back (game-days) a snow or ice walk first looks
   * for the last melt-out. Doubled until it finds one, up to the max. */
  climateWalkbackWindowDays: "climate.walkback.windowDays",
  /** Climate — the walk-back's bound (game-days). No melt-out inside it
   * and the pack, or the sheet, is perennial. */
  climateWalkbackMaxDays: "climate.walkback.maxDays",

  /* ────────────────────────── thermal (Wave 2 wet coupling) ────────────────────────── */
  /** Thermal — how strongly a wet body loses heat faster: at full
   * saturation the cold-side wind-chill / immersion term is scaled by
   * `1 + wetHeatLossFactor`. */
  thermalWetHeatLossFactor: "thermal.wetHeatLossFactor",
  /** Thermal — ⭐ the water temperature (K) an active swimmer is comfortable
   * in (storage-and-ice D10a): water at or above it costs nothing, and
   * water below it pulls a body's effective ambient down by the gap AGAIN
   * — water conducts ~23× better than air, so a near-freezing pool reads
   * far colder than near-freezing air, and a summer swim reads warm. */
  thermalWaterNeutralK: "thermal.waterNeutralK",
  /** Thermal — ⭐ the share of a body's metabolic heat lost by breathing and
   * through the skin by diffusion, never available against the cold
   * (cast-in-winter D1/D4): fitted so the budget reproduces ISO 11079's
   * required insulation and the clo's own definition. */
  thermalInsensibleShare: "thermal.insensibleShare",
  /** Thermal — the tissue insulation of a vasodilated body, clo: the
   * least a warm body can put between its core and its skin, which caps
   * what it sheds for free before it must sweat (cast-in-winter D1). */
  thermalTissueCloMin: "thermal.tissueCloMin",
  /** Thermal — ⭐ a beast's resting heat, W per kg^0.75 (Kleiber's 3.4), for
   * a housed herd's warmth in its byre (cast-in-winter D6). */
  thermalHerdWPerKg075: "thermal.herdWPerKg075",
  /** Thermal — how many times its resting heat a beast at maintenance gives
   * off (fed, standing, digesting), cast-in-winter D6. */
  thermalHerdMaintenance: "thermal.herdMaintenance",
  /** Employment — ⭐ how hard a seat works its holder when its row says
   * nothing, as a multiple of rest added to rest (cast-in-winter D3). */
  employmentShiftEffort: "employment.shiftEffort",

  /* ────────────────────────── fire (combustion) ────────────────────────── */
  /** Fire — fuel consumed per game-minute while burning (`%`-points of the
   * fuel `Reserve`; the Campfire precedent). */
  fireBurnRatePerMin: "fire.burnRatePerMin",
  /** Fire — the temperature (K) a burning object holds while aflame
   * (complete combustion). Incomplete/starved fires run cooler — Phase 5. */
  fireFlameTemperatureK: "fire.flameTemperatureK",
  /** Fire — the latent heat of vaporization of water (J/kg) the ignition
   * energy balance must out-supply to boil a fuel's held water off before it
   * can catch (the wet-firewood term). */
  fireIgnitionWaterLatentHeatJPerKg: "fire.ignition.waterLatentHeatJPerKg",
  /** Fire — the maximum wetness-elevated ignition headroom (K) a deliberate
   * hand-flame (`light` verb) can dry through. A fuel whose water penalty
   * exceeds this is "too wet to catch" until it dries. */
  fireIgnitionMaxManualDryingK: "fire.ignition.maxManualDryingK",
  /** Fire — the presence-gated fire-tick interval, in game-seconds (the
   * spread + advance cadence over occupied scopes). */
  fireTickIntervalSeconds: "fire.tickIntervalSeconds",
  /** Fire — the heat (joules) a burning object radiates into each co-located
   * combustible per tick; thermal inertia + wetness gate whether it ignites. */
  fireRadiantJoulesPerTick: "fire.radiantJoulesPerTick",
  /** Fire — the fraction of radiant heat that crosses an OPEN boundary into
   * the adjacent scope (a closed / locked door is a firebreak → 0). */
  fireCrossBoundaryFraction: "fire.crossBoundaryFraction",
  /** Fire — the temperature (K) an air-starved (incomplete) fire holds;
   * cooler than complete combustion (the ventilation lesson). */
  fireFlameTemperatureIncompleteK: "fire.flameTemperatureIncompleteK",
  /* ── the burner: fuel, draught, power, heat, light (the fire build) ── */
  /** Fire — watts a kilogram of fuel can deliver. ⭐ The DURATION term: a
   * small charge in a big forge burns at the charge's rate, so a heavy log
   * outlasts kindling of the same wood with no "fire size" field anywhere. */
  firePowerPerKgW: "fire.power.perKgW",
  /** Fire — the flame-temperature intercept (K) at zero heat of combustion. */
  fireFlameBaseK: "fire.flame.baseK",
  /** Fire — K of flame temperature per MJ/kg of the fuel's heat of
   * combustion. ⭐ This is what makes `heatOfCombustion` — authored on 26
   * material rows and read by NOTHING before the fire build — decide
   * whether a fuel reaches a vessel's ceiling. */
  fireFlameKPerMJkg: "fire.flame.kPerMJkg",
  /** Fire — the fraction of its reachable temperature a fully starved fire
   * holds. The 1000 K / 750 K pair, made continuous. */
  fireIncompleteTemperatureFactor: "fire.incompleteTemperatureFactor",
  /** Fire — how luminous a GAS flame (or a worked one, which has no matter
   * in it at all) is at its cleanest. ⭐⭐ Small, because luminosity IS
   * incandescent soot: a clean flame is nearly invisible, which is why a
   * gas lamp is a disappointment until somebody invents a mantle. */
  fireLightCleanFloor: "fire.light.cleanFloor",
  /** Fire — the same for a SOLID or LIQUID fuel, whose flame is a cloud of
   * particles and is luminous even burning well. A wood fire is always
   * yellow; only how yellow is up to the draught. */
  fireLightSootyFloor: "fire.light.sootyFloor",
  /** Fire — the fraction of a vessel's maximum power at which it is
   * throwing its full authored light. ⭐ Below it a fire is EMBERS: how
   * much light there is depends on how much fire there is. */
  fireLightFullSizeFraction: "fire.light.fullSizeFraction",
  /** Fire — the draught floor. ⭐⭐ BANKING IS THIS NUMBER: you can shut a
   * fire down but not off, so *bank it, leave, come back to it still in* is
   * arithmetic rather than a mechanism. */
  fireDraughtBanked: "fire.draught.banked",
  /** Fire — the ash share of a burner's capacity at which its grate
   * begins to choke the draught (cleanliness). */
  fireAshChokeStartShare: "fire.ash.chokeStartShare",
  /** Fire — the ash share of capacity at which the grate is fully choked. */
  fireAshChokeFullShare: "fire.ash.chokeFullShare",
  /** Fire — the draught multiplier a fully choked grate leaves. */
  fireAshChokedDraught: "fire.ash.chokedDraught",
  /** Fire — the mass (kg) of one raked heap of ash (potash D4): a grate's
   * ash comes out as countable heaps, the last one the remainder. */
  fireAshHeapKg: "fire.ash.heapKg",
  /** Fire — the material a heap's alkali is counted as, a composition key
   * on the raked ash (potash D1): potassium carbonate. */
  fireAshAlkaliMaterial: "fire.ash.alkaliMaterial",
  /** Fire — the power ceiling (W) a burner row that authors none falls back
   * to. */
  fireBurnerDefaultMaxPowerW: "fire.burner.defaultMaxPowerW",
  /** Fire — the fuel-bed capacity (kg) a burner row that authors none falls
   * back to. */
  fireBurnerDefaultCapacityKg: "fire.burner.defaultCapacityKg",
  /** Fire — the fraction of a scope's medium at which a flammable gas in
   * it is an explosive mixture. ⭐ Below it a naked flame is merely a
   * naked flame; at or above it the air itself is fuel. */
  fireFlammableIgnitesAt: "fire.flammable.ignitesAt",
  /** Fire — joules a flash delivers to everything in the scope at exactly
   * the ignition fraction; it scales with how rich the mixture was. ⭐ Into
   * the one HEAT channel, so armour inversion applies and a mail shirt is
   * no help. */
  fireFlammableFlashEnergy: "fire.flammable.flashEnergy",
  /** Fire — the fraction at which a lit flame visibly wears a cap in a
   * flammable atmosphere. ⚠ Well BELOW the ignition fraction: the tell
   * has to arrive before the flash or it is not a warning. */
  fireFlammableCapAt: "fire.flammable.capAt",
  /** Fire — the energy density (MJ/kg) a WORKED flame's exhaust is priced
   * at. It burns no matter, but its power still comes out of the room's
   * air, so conservation needs a figure and this is the one it uses. */
  fireWorkedFlameMJPerKg: "fire.workedFlame.mjPerKg",

  /** Fire — the share of a scope's medium that must still be plain air for
   * combustion to be complete (hot, clean); below it the fire starves to
   * incomplete (cooler, soot + CO). ⭐ Replaced the `'air'` Reserve's
   * `%` threshold: air is DERIVED from the enclosure now, not authored. */
  fireAirCompleteAirShare: "fire.air.completeAirShare",
  /** Fire — the air share at/below which a fire smothers itself. Strictly
   * BELOW {@link fireAirCompleteAirShare} and below
   * {@link atmosphereBreathableAirShare}, so a person in the room is warned
   * before the fire goes out. */
  fireAirSmotherAirShare: "fire.air.smotherAirShare",
  /** Fire — ⭐ the burner completeness at or above which a FLAME can burn
   * in a chamber (ceramics R3, "a flame needs air"). Below it a combustible
   * shut in that chamber cannot catch, and a material whose transition is
   * pyrolysis (`requiresStarvedAir`) chars instead. One dial, two readers:
   * `FireLogic.mediumBurns` and the heat-work reconcile. */
  fireAirFlamingCompleteness: "fire.air.flamingCompleteness",
  /** Thermal — the dose-weighted completeness below which a firing was
   * REDUCING (ceramics D3): a rung takes its `reducing` twin. */
  thermalHeatWorkReducingBelow: "thermal.heatWork.reducingBelow",
  /** Thermal — ⭐ how much of the wet-bulb gap a wet body's evaporation
   * carries away (ceramics M8): the weeping jar, the wet shirt. */
  thermalEvaporationEfficiency: "thermal.evaporation.efficiency",
  /** Thermal — litres per hour per litre held that a porous unglazed
   * vessel weeps through its body, per unit of porosity (ceramics D6). */
  thermalEvaporationSeepLPerHourPerL: "thermal.evaporation.seepLPerHourPerL",
  /** Cordage — a rope fiber's tenacity, MPa per MJ·m⁻³ of its material's toughness (D6). */
  cordageTenacityMPaPerToughness: "cordage.tenacityMPaPerToughness",
  /** Cordage — a climber's borne burden at which a reef knot spills, kg (D7). */
  cordageUnevenLoadKg: "cordage.unevenLoadKg",
  /** Cordage — chafe a rope takes at the lip per climb at full load (D11). */
  cordageChafePerUse: "cordage.chafePerUse",
  /** Cordage — rot an untarred rope takes per game day fully wet (D13). */
  cordageRotPerWetDay: "cordage.rotPerWetDay",
  /** Cordage — the shortest rope that hangs down a drop, m (D11). */
  cordageMinHangM: "cordage.minHangM",
  /** Cordage — a caught fall's shock, as a multiple of the climber's weight (D12). */
  cordageFallFactor: "cordage.fallFactor",
  /** Metabolism — the lead a bare grind of a lead-tagged stock raises into the grinder (paint D14). */
  metabolismLeadDustDose: "metabolism.leadDustDose",
  /** Metabolism — the lead per litre of lead paint brushed on, through the hands (paint D14). */
  metabolismLeadSkinDosePerL: "metabolism.leadSkinDosePerL",
  /** Crafting — relative humidity at or over which a glue line takes the damp (paint D11). */
  craftingGlueDampRh: "crafting.glueDampRh",
  /** Crafting — litres of glue one glued joint takes (paint D11). */
  craftingGlueLitresPerJoint: "crafting.glueLitresPerJoint",
  /** Structure — game-days a bare building's fabric takes from sound to worn (paint D5; was residence's). */
  structureWeatherDaysToWorn: "structure.weather.daysToWorn",
  /** Structure — the wet film one brushed coat of paint lays, m (paint D9). */
  structurePaintCoatThicknessM: "structure.paint.coatThicknessM",
  /** Structure — an outside coat thinner than this reads as going, m (paint D5). */
  structureCoatThinM: "structure.coat.thinM",
  /** Faces — the thickness a dipped coat is laid at, m (ceramics D5). */
  facesDipThicknessM: "faces.dipThicknessM",
  /** Faces — a coat shrinking this much more than its body (1/K) crazes. */
  facesCrazeMismatch: "faces.crazeMismatch",
  /** Faces — a face this soiled when a coat is laid crawls at the fuse. */
  facesCrawlDirt: "faces.crawlDirt",
  /** Faces — a body at or under this open porosity holds water bare. */
  facesHoldsWaterBelow: "faces.holdsWaterBelow",
  /** Faces — the share of a fill's aromas a porous inside face keeps. */
  facesAromaRetained: "faces.aromaRetained",
  /** Faces — game-days of contact over which a wall gives its full
   * `imparts` (matter-model-overlaps D11): the shipped whiskey cask's
   * length, so a first fill at maturity reads as it always did. */
  facesWallGiveDays: "faces.wallGiveDays",
  /** Faces — the share of a wall's own give each fill after the first
   * spends (a third: a fourth fill gives nothing). */
  facesWallSpentPerFill: "faces.wallSpentPerFill",
  /** Faces — the most of what a wall has absorbed one wash clears. */
  facesWashClears: "faces.washClears",
  /** Faces — liters per hour per liter held, per unit of porosity, that
   * run THROUGH a porous body into a vessel it stands on or in — the
   * ceramic water filter (ceramics S9, W8). A free flow, not a weep. */
  facesFilterLPerHourPerL: "faces.filterLPerHourPerL",
  /** Faces — ⭐ a vessel that loses more than this share of what it holds
   * an hour, full (its pores, flaws and joints together), is not
   * liquid-tight: a pour into it runs through (matter-model-overlaps D4). */
  facesHoldsLiquidBelowSharePerHour: "faces.holdsLiquidBelowSharePerHour",
  /** Flaws — ⭐ L/h an open crack lets through at a meter of head and a
   * scale of one (the one hole rule, matter-model-overlaps D4). */
  flawsLeakCrackLPerHour: "flaws.leak.crackLPerHour",
  /** Flaws — ⭐ L/h a hole lets through at a meter of head and a meter of
   * hull: a vessel's scale is one, a hull's her length (D4). */
  flawsLeakHoledLPerHour: "flaws.leak.holedLPerHour",
  /** Flaws — the litres a leaking vessel is down to when it is EMPTY: the
   * dregs it runs out at, and the moment its one wake is armed for (D9). */
  flawsLeakDregsL: "flaws.leak.dregsL",
  /** Impact — ⭐ the share of a brittle body's toughness × volume that a
   * blow must exceed to break it, with volume weighted by itself again
   * (a thicker wall is disproportionately stronger) (ceramics M5). */
  impactFractureShare: "impact.fractureShare",
  /** Impact — the reference volume (m³) the wall-thickness weighting is
   * taken against. */
  impactReferenceVolumeM3: "impact.referenceVolumeM3",
  /** Impact — a drop's fall height, m (`drop` delivers m·g·h). */
  impactDropHeightM: "impact.dropHeightM",
  /** Impact — the hardness (MPa) at or above which a body RINGS when it is
   * sound; softer reads dead (a place brick). */
  impactRingsAboveHardness: "impact.ringsAboveHardness",
  /** Thermal shock — the strain a body takes before it cracks, as the
   * product α·ΔT (ceramics D9): ΔT_tolerated = this ÷ α. */
  impactShockStrain: "impact.shockStrain",
  /** Impact — the thermal conductivity, W/(m·K), at which a brittle wall stands the bare shock strain; a better conductor stands proportionally more (cordage D29). */
  impactShockConductivityRef: "impact.shockConductivityRef",
  /** Thermal shock — the wall's own response time, s: the rate a body
   * tolerates is ΔT_tolerated ÷ this. */
  impactShockWallS: "impact.shockWallS",
  /** Green ware — the dryness (0 just thrown … 1 as dry as the air allows)
   * at which a green piece is leather-hard: trim, join, stamp (ceramics M4). */
  greenLeatherAt: "green.leatherAt",
  /** Green ware — the dryness at which it is bone-dry: ready for the kiln. */
  greenBoneDryAt: "green.boneDryAt",
  /** Green ware — a rise in wetness this large between looks slumps it. */
  greenSlumpWetting: "green.slumpWetting",
  /** Fire — ⭐ a lining's wear per hour of firing at its own refractory
   * limit, in bricks' worth (ceramics D19); it scales as (held ÷ limit)³. */
  fireLiningWearPerHour: "fire.lining.wearPerHour",
  /** Fire — a lining whose health has fallen to this is burnt through: the
   * chamber refuses to light until it is relined. */
  fireLiningBurntBelow: "fire.lining.burntBelow",
  /** Green ware — two pieces joined with slip whose dryness differs by more
   * than this crack where they meet as they dry (ceramics W4). */
  greenJoinMismatch: "green.joinMismatch",
  /** Mould — ⭐ Chvorinov's misrun (ceramics S14): the superheat (K) a
   * pour needs per unit of the cast's area-to-volume, in K·cm, against a
   * sand mould; a mould that draws heat faster (its effusivity ÷ sand's)
   * needs proportionally more. */
  mouldMisrunKcm: "mould.misrunKcm",
  /** Mould — the thermal effusivity √(kρc) of moulding sand, the
   * reference a mould's own chill is taken against. */
  mouldSandEffusivity: "mould.sandEffusivity",
  /** Mould — a mould wetter than this BLOWS under a hot pour: the steam
   * ruins the cast and throws metal at the pourer (ceramics S12). */
  mouldBlowWetness: "mould.blowWetness",
  /** Mould — what a blown mould throws at the pourer's hands, on the heat
   * channel's contact scale (`Touch.contactBurnEnergy`, 0.5 … 1; the key
   * keeps its historical `J`). */
  mouldBlowBurnJ: "mould.blowBurnJ",
  /** Mould — wetness a freshly rammed sand mould holds (green sand). */
  mouldRammedWetness: "mould.rammedWetness",
  /** Mould — newtons per kg a dry plastic charge resists pressing with;
   * scaled by (1 − moisture)², so wet clay gives easily (ceramics S16). */
  mouldPressNPerKg: "mould.pressNPerKg",
  /** Mould — beyond the drain set's reference load, moisture falls as
   * load^(−this): a screw press makes a firmer cheese than a stone. */
  mouldOverpressExponent: "mould.overpressExponent",

  /** Fire — air changes per hour a scope gets per open EXTERIOR opening (a
   * doorway onto the outside). */
  fireAirAchPerOpening: "fire.air.achPerOpening",
  /** Fire — air changes per hour per open INTERIOR opening (a doorway into
   * another room). Smaller: the next room's air is not fresh air. */
  fireAirAchInterior: "fire.air.achInterior",
  /** Fire — air changes per hour a shut scope leaks anyway. Nothing is
   * airtight; a cellar with the trapdoor down still breathes, slowly. */
  fireAirAchLeak: "fire.air.achLeak",
  /** Fire — litres of carbon dioxide a fire puts into its scope per kg of
   * fuel burnt (every fire, complete or not — this is the conservation leg). */
  /** Fire — the share of a vapor offered to a lit chamber that escapes into
   * the room at once rather than staying as the chamber's air (D16). */
  fireChamberLeakShare: "fire.chamber.leakShare",
  fireExhaustLitresPerKg: "fire.exhaust.litresPerKg",
  /** Fire — litres of SMOKE per kg burnt, additionally, while combustion is
   * incomplete. ⭐ Soot is what an air-starved fire makes instead of heat. */
  fireExhaustSmokeLitresPerKg: "fire.exhaust.smokeLitresPerKg",
  /** Fire — the Material a fire's soot is made of. */
  fireExhaustSmokeMaterial: "fire.exhaust.smokeMaterial",
  /** Fire — the Material a fire's clean exhaust is made of. */
  fireExhaustCarbonDioxideMaterial: "fire.exhaust.carbonDioxideMaterial",
  /** Respiration — carbon-monoxide (contaminant) toxin burden a breather
   * takes on per reassess while in a contaminated (smoke) medium. */
  respirationContaminantBurdenPerBreath: "respiration.contaminantBurdenPerBreath",

  /* ────────────────────────── the water place (underwater) ────────────────────────── */
  /** Water — how deep an adult stands in water before it is over their
   * head, m. Shallower is `wading` (the floor bears you); deeper is
   * `swimming`, and a deep enough water grows a column under it. */
  waterColumnWadeM: "water.column.wadeM",
  /** Water — the thinnest a band of a column may be, m. */
  waterColumnMinBandM: "water.column.minBandM",
  /** Water — about how thick one dark band of a column is, m (an
   * atmosphere, 10): deep water has one place to stop per step. */
  waterColumnDarkBandM: "water.column.darkBandM",
  /** Water — the most dark bands one column has; past it they thicken
   * (a trench is a long swim, not a hundred rooms). */
  waterColumnMaxDarkBands: "water.column.maxDarkBands",

  /* ────────────────────────── atmosphere (what the medium carries) ────────────────────────── */
  /** Atmosphere — the share of a scope's medium that must still be plain
   * medium for a body to go on exchanging gas. Above the fire's smother
   * share on purpose: ⭐ **the person is warned before the fire dies.** */
  atmosphereBreathableAirShare: "atmosphere.breathableAirShare",
  /** Atmosphere — standard ambient (K). A material whose boiling point is at
   * or below this is a GAS, which is how phase stays derived rather than
   * authored. */
  atmosphereStandardK: "atmosphere.standardK",
  /** Atmosphere — how long (game-seconds) a DERIVED standing amount takes to
   * ramp back after it has been drawn off (the drained firedamp heading). */
  atmosphereStandingRebuildS: "atmosphere.standingRebuildS",
  /** Atmosphere — the fraction of the medium below which a content is not
   * worth mentioning in a reading. */
  atmosphereNoticeableFraction: "atmosphere.noticeableFraction",

  /* ────────────────────────── magic (casting core) ────────────────────────── */
  /** Magic — default cast time (game-seconds) when a spell seed omits one. */
  magicCastSecondsDefault: "magic.castSecondsDefault",
  /** Magic — default mana cost (pt) when a spell seed omits one. */
  magicCostDefault: "magic.costDefault",
  /** Magic — fraction of a spell's cost spent on an aborted cast (0 =
   * abort is free; the tuning seam if cast-cancel spam needs teeth). */
  magicAbortCostFraction: "magic.abortCostFraction",
  /** Magic — mana pool capacity (pt) a `low`-depth faculty derives. */
  magicDepthCapacityLow: "magic.depthCapacity.low",
  /** Magic — mana pool capacity (pt) a `mid`-depth faculty derives. */
  magicDepthCapacityMid: "magic.depthCapacity.mid",
  /** Magic — mana pool capacity (pt) a `high`-depth faculty derives. */
  magicDepthCapacityHigh: "magic.depthCapacity.high",
  /** Magic — base mana recovery (pt per game-minute) at rest, before the
   * serenity factor and the metabolism-shaped rest-quality scaling. */
  magicRecoveryPerMinBase: "magic.recoveryPerMinBase",
  /** Magic — τ delivered into an item's tank per point of the
   * recharging caster's own reserve spent. The exchange rate of the
   * recharging SERVICE: what is scarce is caster-hours, not shells.
   * *Calibrate at launch.* */
  magicRechargeKJPerManaPt: "magic.recharge.kJPerManaPt",
  /** Magic — pattern integrity (0..1) restored per point spent
   * re-impressing a focus. Deliberately DEARER per point of usefulness
   * than filling a tank: a focus is cheap to own and expensive to
   * maintain, which is the counterweight to having no tank to run dry.
   * *Calibrate at launch.* */
  magicRefreshPatternPerManaPt: "magic.recharge.patternPerManaPt",
  /** Magic — τ of stored charge a charged item spends per point of a
   * spell's authored cost. ⓘ **Vestigial since the TPA reform (P1):**
   * the caster-facing pool and the item-facing tank are now the SAME
   * denominator (both `'pt'`, both spoken as τ), so the honest value is
   * the identity `1` and the conversion is a no-op. The KEY is kept —
   * an operator may have set it, and `1 τ ≡ 1 kJ` makes the old value
   * mean the same thing — but nothing in the code names kJ any more.
   * *Calibrate at launch.* */
  magicChargeKJPerCostPt: "magic.charge.kJPerCostPt",
  /** Magic — fraction of an item's committed energy that becomes WASTE
   * HEAT in the item rather than effect. No process is perfectly
   * efficient, and on a charged item the endpoint is the shell — which
   * is what lets a cooling wand crack and makes a spark wand safer than
   * the equivalent cast. *Calibrate at launch.* */
  magicWasteHeatFraction: "magic.wasteHeatFraction",
  /**
   * ⭐ How close a caster's heat pump gets to the Carnot bound. A real
   * device manages ~40 % of it; the science's worked examples assume the
   * same, which is what makes cooling *cheap near ambient and divergent
   * at depth* rather than free.
   */
  magicHeatPumpCarnotFraction: "magic.heatPump.carnotFraction",
  /** Magic — a charged item's idle self-discharge, per GAME second. The
   * `d` in `S* = inflow/d`: with no decay, stock grows without bound at
   * any inflow throttle and no dial can save it. HALF the answer — the
   * ratio to inflow is what settles the world's charged stock.
   * *Calibrate at launch.* */
  magicChargeDecayPerGameSec: "magic.charge.decayPerGameSec",
  /** Magic — what an always-on charged item draws just staying on
   * (watts). Two orders of magnitude above the leak, which is what makes
   * always-on the EXPENSIVE mode rather than a rounding difference — a
   * worn ring flattens in days where a stowed wand lasts months.
   * *Calibrate at launch.* */
  magicChargeStandbyWatts: "magic.charge.standbyWatts",
  /** Magic — the lowest `attentionFactor` any garment can produce.
   * ⚠ Bounded well above zero on purpose: a hood makes a binding
   * CHEAPER to hold, never free. Faculty is capacity, never access. */
  magicAttentionFloor: "magic.attention.floor",
  /** Magic — a focus's pattern rot, per GAME second. Much slower than
   * charge decay: a binding is a state held away from equilibrium and a
   * pattern that does work cannot BE at equilibrium, so it relaxes — but
   * it has no energy to leak, only order to lose. The canon line is
   * "magic perishes, matter doesn't". *Calibrate at launch.* */
  magicPatternRotPerGameSec: "magic.pattern.rotPerGameSec",
  /** Magic — satiation (%) spent per mana point recovered. Mana is the
   * SECOND consumer of metabolism's coupled-recovery keystone: a caster
   * refilling from nothing was a live first-law violation, and
   * `arcane-science.md` prices recovery at ~300 W of metabolic work.
   * *Calibrate at launch.* */
  magicRecoverySatiationCost: "magic.recovery.satiationCost",
  /** Magic — hydration (%) spent per mana point recovered. The tighter
   * leash of the two, as it is for endurance. *Calibrate at launch.* */
  magicRecoveryHydrationCost: "magic.recovery.hydrationCost",
  /** Magic — recovery multiplier for a `low`-serenity faculty. */
  magicSerenityFactorLow: "magic.serenityFactor.low",
  /** Magic — recovery multiplier for a `mid`-serenity faculty. */
  magicSerenityFactorMid: "magic.serenityFactor.mid",
  /** Magic — recovery multiplier for a `high`-serenity faculty. */
  magicSerenityFactorHigh: "magic.serenityFactor.high",
  /** Magic — the mental-resist substrate base for a `low` composure band. */
  magicComposureBaseLow: "magic.composureBase.low",
  /** Magic — the mental-resist substrate base for a `mid` composure band. */
  magicComposureBaseMid: "magic.composureBase.mid",
  /** Magic — the mental-resist substrate base for a `high` composure band. */
  magicComposureBaseHigh: "magic.composureBase.high",
  /** Magic — the floor of the live composure read: factor = base ×
   * (floor + (1−floor) × manaFraction), so a fully drained mage keeps
   * this fraction of their composure base. */
  magicComposureFloorFactor: "magic.composure.floorFactor",
  /** Magic — per-competence-band potency multiplier step (how much a
   * higher casting band scales an effect's authored intensity). */
  magicPotencyCompetenceFactor: "magic.potency.competenceFactor",
  /** Magic — overchannel-strain stages per pt of mana deficit when a
   * cast completes past empty. */
  magicOverchannelSeverityPerDeficit: "magic.overchannel.severityPerDeficit",
  /** Magic — mana fraction (0..1) recovery must clear to relieve
   * overchannel strain (the metabolism hysteresis-clear precedent). */
  magicOverchannelClearThreshold: "magic.overchannel.clearThreshold",
  /** Magic — dread's timed decay: stages lost per game-second. */
  magicDreadDecayPerSec: "magic.dread.decayPerSec",
  /** Magic — emitted flux (lumens) of the glowlight bound orb. */
  magicGlowlightLumens: "magic.glowlight.lumens",
  /** Magic — litres of water the conjure-water effect transfers when the
   * spell seed omits an amount. */
  magicConjureWaterLitres: "magic.conjure.waterLitres",

  /* ──────────────────────── instrumentation ──────────────────────── */
  /**
   * Instrumentation — condition worn off an instrument each time it takes
   * a reading (Law 2 again: wear on USE, never the clock). An instrument
   * is a `Tool`, so a worn-out one stops offering its capability and
   * the reading refuses naming it — which is how a dial that has been
   * read ten thousand times becomes a thing you have to replace.
   */
  instrumentWearPerReading: "instrument.wearPerReading",

  /* ────────────────────────── crafting ────────────────────────── */
  /** Crafting — condition at/below which a durable good is broken (a
   * broken tool offers no capabilities; a broken weapon's delivery is
   * floored). */
  craftingBrokenThreshold: "crafting.brokenThreshold",
  /** Crafting — the delivery-scale floor a broken weapon is clamped to. */
  craftingBrokenDeliveryFloor: "crafting.brokenDeliveryFloor",
  /** Crafting — condition worn off a weapon per landed strike (Law 2:
   * wear on use, never the clock). */
  craftingWearWeaponPerStrike: "crafting.wear.weaponPerStrike",
  /** Crafting — condition worn off each covering layer that attenuates a
   * mechanical blow. */
  craftingWearArmorPerBlow: "crafting.wear.armorPerBlow",
  /** Crafting — keenness lost by an edge/point weapon per landed strike
   * (the fast-cycling working-surface axis; sharpen restores). */
  craftingKeennessWearPerUse: "crafting.keenness.wearPerUse",
  /** Crafting — the delivery-factor floor a fully blunted edge lerps to
   * (factor = lerp(floor, 1, keenness) on edge/point delivery). */
  craftingKeennessDeliveryFloor: "crafting.keenness.deliveryFloor",
  /** Crafting — duration (ms) of the engaged sharpen activity. */
  craftingKeennessSharpenDurationMs: "crafting.keenness.sharpenDurationMs",
  /** Crafting — the lossy salvage fraction: each constituent material
   * returns `mass × fraction × salvageRate`; the rest is dross. */
  craftingSalvageRate: "crafting.salvageRate",
  /** Assembly — a joint's tension below which it is SLACK: the cask weeps,
   * the head rocks on its haft, and `repair` tightens it before anything
   * else (assembly D6). */
  craftingJointSlackThreshold: "crafting.joint.slackThreshold",
  /** Assembly — ⭐ the share of what a vessel holds an hour that runs out
   * through each SLACK joint (matter-model-overlaps D4). */
  craftingJointSlackSharePerHour: "crafting.joint.slackSharePerHour",
  /** Assembly — ⭐ the share of what a vessel holds an hour that runs out
   * past each FAILED structural member — a sprung stave (D4). */
  craftingJointFailedSharePerHour: "crafting.joint.failedSharePerHour",
  /** Assembly — how much faster a part worked GREEN wears than a seasoned
   * one (assembly D2: green wood warps and gives). */
  craftingGreenWearFactor: "crafting.greenWearFactor",
  /** Seasoning — the seasoned fraction (0..1) at or above which wood may
   * be worked without warping (assembly D2). */
  woodSeasonedThreshold: "wood.seasonedThreshold",
  /** Assembly — the heat (K) a cooper's re-fire wants reachable: enough to
   * char the inside of a shaved cask. */
  craftingRefireHeatK: "crafting.refireHeatK",
  /** Assembly — the share of a lamp's light a CRACKED pane lets out
   * (assembly AC 11: a part's condition moves the room's light). */
  lampCrackedGlassFlux: "lamp.crackedGlassFlux",
  /** Assembly — game-days an assembled cask may stand empty before it
   * dries out and its hoops ride loose (drive 8). */
  caskDryOutDays: "cask.dryOutDays",
  /** Assembly — the rest a bare frame gives, as a share of the seat's,
   * when its cushion has failed. */
  chairBareFrameRest: "chair.bareFrameRest",
  /** Crafting — repair material cost factor: cost mass = item mass ×
   * (1 − condition) × costFactor. */
  craftingRepairCostFactor: "crafting.repair.costFactor",
  /** Crafting — the material-cost multiplier when repairing a broken good. */
  craftingRepairBrokenFactor: "crafting.repair.brokenFactor",
  /** Crafting — reachable heat (K) metal repair requires (forge-grade). */
  craftingRepairMetalHeatK: "crafting.repair.metalHeatK",
  /** Crafting — ⭐ kilograms of the hull's own material a patch over one
   * hole draws (matter-model-overlaps D8). */
  craftingRepairPatchKg: "crafting.repair.patchKg",
  /** Crafting — kilograms of ice an iced drink takes from the reachable
   * ice bin at the fill (the bar's scoop). */
  craftingIceKg: "crafting.iceKg",
  /** Crafting — the furthest any one bulk slot's mass fraction may sit
   * from the recipe's and the build still BE that recipe (ceramics re-plan
   * R1-D2); a third of it is free, two thirds cost a band, the rest two. */
  craftingProportionTolerance: "crafting.proportion.tolerance",
  /** Crafting — the smallest share of a recipe's measured mass a build may
   * hold and still be that recipe: a half measure is a martini, a thimble
   * is a taste (ceramics re-plan R1-D2). */
  craftingProportionMinScale: "crafting.proportion.minScale",
  /** Nutrition — litres of a material that make one serving when its row
   * authors no `servingKg` (at the material's density). The unit every
   * toxin dose is per (ceramics re-plan R1-D1); read through
   * `Material.servingKgOf`. */
  nutritionServingLitres: "nutrition.servingLitres",
  /** Eating — the most one `eat` takes off a solid food, kg. */
  eatingPortionKg: "eating.portionKg",
  /** Eating — what `taste` takes of anything, kg. */
  eatingTasteKg: "eating.tasteKg",
  /** Eating — the temperature (K) at which food is scalding, and burns the
   * tongue of somebody who hurries it. */
  eatingScaldingK: "eating.scaldingK",
  /** Eating — the temperature (K) under which a dish meant to be hot is stone
   * cold. */
  eatingStoneColdK: "eating.stoneColdK",
  /** Eating — how long a burnt tongue stays sore, game seconds. */
  eatingSoreTongueS: "eating.soreTongueS",
  /** The points of its salt a liter of sweat costs a person. */
  bodySweatSaltPerL: "body.sweatSaltPerL",
  /** Eating — the shortest and the longest a full helping takes somebody who
   * sits down to it, game seconds. */
  eatingMealMinS: "eating.mealMinS",
  eatingMealMaxS: "eating.mealMaxS",

  /*
   * Wiki — the render budget (docs/subsystems/wiki.md).
   *
   * A page is community-authored input that runs a resolver: snippets
   * expand to fixpoint and components reach live sources, and both are
   * written by players. Every bound below fails with an inline error
   * rather than a hang, because the failure mode this guards against is
   * not a wrong answer but a request that never returns.
   */
  /** Wiki — how deep snippet expansion may nest (catches self-inclusion). */
  wikiRenderSnippetDepth: "wiki.render.snippetDepth",
  /** Wiki — total snippet expansions per render (catches the mutually
   *  -including PAIR, which alternates and so never gets deep). */
  wikiRenderMaxSnippets: "wiki.render.maxSnippets",
  /** Wiki — how many components one render may resolve. */
  wikiRenderMaxComponents: "wiki.render.maxComponents",
  /** Wiki — per-component timeout; one slow source stalls a widget, never
   *  the page. */
  wikiRenderComponentTimeoutMs: "wiki.render.componentTimeoutMs",
  /** Wiki — the emitted-body ceiling, in characters (expansion bombs). */
  wikiRenderMaxOutputChars: "wiki.render.maxOutputChars",

  /*
   * Water — the watershed (docs/subsystems/watershed.md).
   *
   * One authored file, `water.yaml`, rather than dials scattered across
   * weather / husbandry / conduit files, because the numbers only make
   * sense read against each other: how hard it rains decides how much a
   * bed gets, which decides how much a reach carries, which decides
   * whether a right binds.
   *
   * ⚠ Every key here has a seeded literal at its call site, so the
   * kernel behaves correctly with the `water` pack absent. A dial that
   * only works when a pack is installed is a dial that fails silently.
   */
  /** Water — mm/h of liquid water a `rain` segment delivers. */
  waterRainRateMmPerHour: "water.rate.rain",
  /** Water — mm/h a `storm` segment delivers. */
  waterStormRateMmPerHour: "water.rate.storm",
  /** Water — mm/h water-equivalent a `snow` segment banks as pack. */
  waterSnowRateMmPerHour: "water.rate.snow",

  /** Water — fraction of precipitation that reaches a channel rather
   * than evaporating or soaking away. The rest is not modelled: this
   * build's non-goal is mass conservation at watershed scale — the sky
   * supplies and the sea absorbs. */
  waterRunoffCoefficient: "water.runoffCoefficient",
  /** Water — the catchment's response window, in game-days. Flow is the
   * MEAN precipitation over it, which is what gives a river a lagged,
   * damped hydrograph instead of a channel that empties in a dry week. */
  waterBaseflowWindowDays: "water.baseflowWindowDays",

  /** Water — atmospheric lapse rate (K per kilometre of altitude). What
   * makes ALTITUDE the thing that banks snow. */
  waterSnowLapseRateKPerKm: "water.snow.lapseRateKPerKm",
  /** Water — degree-day melt factor: mm of water-equivalent released
   * per Kelvin above freezing per game-day. */
  waterSnowMeltMmPerKPerDay: "water.snow.meltMmPerKPerDay",

  /** Water — flow (m³/s) at or above which a reach carries a boat. */
  waterNavigableMinFlowM3S: "water.navigable.minFlowM3S",
  /** Water — channel width (m) at or above which a reach carries a
   * boat. BOTH conditions hold: a torrent through a gorge is not
   * navigable, and neither is a wide trickle. */
  waterNavigableMinWidthM: "water.navigable.minWidthM",

  /** Water — pump efficiency (0..1): the fraction of the electrical
   * draw that becomes lift. `ρ·g·Δh·Q / η` is the pump's bill, and it
   * is hydro generation's own equation read the other way. */
  waterPumpEfficiency: "water.pumpEfficiency",
  /** Water — turbine efficiency (0..1) for `ρ·g·Δh·Q` at a control. */
  waterTurbineEfficiency: "water.turbineEfficiency",
  /** Water — the temperature (K) at or below which a line reads
   * `frozen`. Its own key rather than a shared freezing point, because
   * a buried main survives an air temperature a puddle does not. */
  waterFreezeK: "water.freezeK",
  /** Water — the arriving contaminant concentration at or above which a
   * supply reads `fouled`. Measured AFTER the conduit's own treatment,
   * so investing in treatment moves the threshold rather than the
   * river. */
  waterFouledAt: "water.fouledAt",
  /** Water supply — below this head (m of water over the outlet) a tap runs
   * WEAK: a draw gives at most {@link waterWeakDrawL}. The top floor of a
   * house on a low tank. Arithmetic, not a band of feeling. */
  waterWeakHeadM: "water.weakHeadM",
  /** Water supply — the pressure a PUMPED main holds its line at, as metres
   * of head over the ground it serves (a gravity main gives its source's
   * elevation instead). Twenty metres is two bar: three storeys. */
  waterMainPressureHeadM: "water.mainPressureHeadM",
  /** Water supply — the most a weak tap gives in one draw, litres. */
  waterWeakDrawL: "water.weakDrawL",
  /** Construction — the height of one storey, metres: a tap on the loft
   * stands this much higher than one on the ground floor per storey. */
  constructionStoreyHeightM: "construction.storeyHeightM",

  /* ─────────────────────────── textiles ─────────────────────────── */
  /**
   * Textiles — the `clo` derivation's three reference constants. ⚠ The
   * PHYSICS is not dialable and is not here: `R_CLO = 0.155 m²·K/W` is
   * the unit's definition, and the conductivities of air and water are
   * facts. What operators may move is the reference BODY these numbers
   * are stated against.
   */
  /** Textiles — reference whole-body surface area (m²) a garment's
   * covered area is a share of. */
  textilesCloReferenceSurfaceM2: "textiles.clo.referenceSurfaceM2",
  /** Textiles — surface share assumed for a garment whose `slotClaims`
   * resolve to no body plan (a fixture, a stock row). */
  textilesCloDefaultCoveredFraction: "textiles.clo.defaultCoveredFraction",
  /** Textiles — the still air one worn layer holds against the body,
   * in local clo (the soak lane, 2026-11-26): most of what clothing is
   * worth, and the fabric-only `t / k` left it out. */
  textilesCloEnclosedAir: "textiles.clo.enclosedAir",
  /** Textiles — the `waterAbsorptionCapacity` (%) at which a soaked
   * material's loft counts as fully flooded. Wool sits at 33 and linen
   * at 20, so this is what decides how far apart wet wool and wet linen
   * end up. */
  textilesCloAbsorptionReference: "textiles.clo.absorptionReference",
  /** Textiles — how much of a covered part's insulation an air gap
   * costs at maximum looseness (`0..1`). The fit consequence. */
  textilesFitLoosenessCloPenalty: "textiles.fit.loosenessCloPenalty",
  /** Textiles — the outermost layer's weave density scales a wind
   * term; this is its weight against the still-air baseline. */
  textilesWindproofWeight: "textiles.windproofWeight",
  /** Textiles — extra placement coupling per unit of a worn garment's
   * tightness. Clothes that bind are a real load. */
  textilesFitTightnessBurden: "textiles.fit.tightnessBurden",
  /** Textiles — extra seam wear per unit of tightness, as a multiplier
   * on the EXISTING per-blow decrement. ⚠ Not a clock: wear stays
   * act-driven. */
  textilesFitTightnessWear: "textiles.fit.tightnessWear",
  /** Textiles — the fit distance above which a garment simply will not
   * go on. A halfling's coat on a dragonborn fails on a NUMBER. */
  textilesFitRefuseAbove: "textiles.fit.refuseAbove",
  /** Textiles — the share of a material's spring-back strain a garment
   * is WORN at (rubber build): the give that fit takes up is
   * `elasticity × this × the form's stretch`. */
  textilesFitStretchWornFraction: "textiles.fit.stretchWornFraction",
  /** Textiles — how much a kilogram of sock adds to the foot in a shoe, as
   * a share of the foot. */
  textilesFitSockTakeUpPerKg: "textiles.fit.sockTakeUpPerKg",

  /*
   * ⭐⭐ Dressing DIALS. Getting a garment on is an engaged act whose
   * duration is DERIVED from the thing itself — the `clo` doctrine, not
   * a `donSeconds` on every row: a linen shirt is seconds because it
   * weighs nothing and a mail hauberk is minutes because it weighs ten
   * kilos, and that falls out of what they ARE. These two scale the
   * whole ladder rather than editing garments one at a time.
   */
  equipBaseMs: "equip.baseMs",
  equipMsPerKg: "equip.msPerKg",
  /** Textiles — fraction of remaining colour a FULLY UNBOUND dye loses
   * per wash. Scaled by `1 − fastness`, so a well-mordanted piece keeps
   * nearly all of it and an un-mordanted one washes straight out. */
  textilesDyeWashLoss: "textiles.dye.washLoss",
  /** Textiles — how much the BOND itself weakens per wash. Why even
   * good work eventually needs redoing. */
  textilesDyeBondLoss: "textiles.dye.bondLoss",
  /** Textiles — application strength below which a colour no longer
   * reads at all, and the thing is undyed again. */
  textilesDyeLegibleAt: "textiles.dye.legibleAt",
  /** Textiles — the water temperature (K) at or above which a fibre
   * garment shrinks in the wash (cleanliness D10). */
  textilesWashShrinkAboveK: "textiles.wash.shrinkAboveK",
  /** Textiles — the cut a hot wash shrinks a fibre garment to (× each). */
  textilesWashHotShrink: "textiles.wash.hotShrink",
  /** Textiles — the cut a FELTED garment shrinks to (× each): boiled wool
   * does not come back. */
  textilesWashFeltShrink: "textiles.wash.feltShrink",
  /** Textiles — the share of the colour an unfast dye loses in a wash that
   * goes onto whatever else is in the water with it. */
  textilesWashBleedFraction: "textiles.wash.bleedFraction",
  /** Textiles — wear done by a wash the cleanser's chemistry eats the
   * fibre in (a harsh bleach on linen, lye on wool, vitriol on cotton). */
  textilesWashRotDose: "textiles.wash.rotDose",

  /* ────────────────────────── body (the stocks) ────────────────────────── */
  /**
   * The body's slow stocks — muscle (`lean`), the amino pool (`protein`),
   * conditioning (`wind`), the years clock (`vitamin-c`) and
   * `alcohol-tolerance` — and the rates they move at. Every one is a
   * per-read dial (`Metabolic.ts` / `Exerting.ts` read `AppApi.setting`
   * on each use) so a wizard can turn a season up inside one session
   * with `config` and turn it back. Values ship in
   * `platform/content/settings/body/body.yaml`; the rates are playtest, the
   * STRUCTURE is the deliverable. See the nutrition-and-fitness plan.
   */
  /** Body — muscle gained (`%`-points) per hour of exertion at the
   * overload ceiling; scaled down by how far under the ceiling the work is. */
  bodyLeanGainPerHour: "body.leanGainPerHour",
  /** Body — the time constant (active game-days) muscle relaxes back
   * toward its seed with no overload. Idleness detrains; absence does not. */
  bodyLeanDetrainDays: "body.leanDetrainDays",
  /** Body — muscle catabolised (`%`-points per active game-day) while
   * satiation sits at or below the flesh-deficit line: a starving body
   * burns its lean too. */
  bodyLeanCatabolismPerDay: "body.leanCatabolismPerDay",
  /** Body — protein (`%`-points) spent per `%`-point of muscle gained.
   * No protein, no muscle, however hard the work. */
  bodyProteinPerLeanPct: "body.proteinPerLeanPct",
  /** Body — the amino pool's basal turnover (`%`-points per active game-day). */
  bodyProteinTurnoverPerDay: "body.proteinTurnoverPerDay",
  /** Body — the fraction of the body's peak power an act must reach to
   * train muscle at all. Below it the work tires you and builds nothing:
   * the mill stops making you stronger once you have outgrown the sack. */
  bodyOverloadFraction: "body.overloadFraction",
  /** Body — peak metabolic power (W per kg of body mass) a body of
   * ordinary muscle can put out; the `lean` margin scales it. */
  bodyPeakWPerKg: "body.peakWPerKg",
  /** Body — wind gained (`%`-points) per hour of work at a sustainable pace. */
  bodyWindGainPerHour: "body.windGainPerHour",
  /** Body — wind's half-life (active game-days). Fades while you play
   * and not while you are away. */
  bodyWindHalfLifeDays: "body.windHalfLifeDays",
  /** Body — how much a full wind raises the sustainable power: at 1.5, a
   * body at wind 100 sustains 2.5× the base. */
  bodyWindSustainGain: "body.windSustainGain",
  /** Body — the fraction of sustainable power an act must reach to count
   * toward wind. A stroll is not training. */
  bodyWindFloorFraction: "body.windFloorFraction",
  /** Body — active game-days for a full vitamin C store to empty on a
   * diet with none. The expedition timescale; scurvy at the floor. */
  bodyVitaminCDrainDays: "body.vitaminCDrainDays",
  /** Body — tolerance gained (`%`-points) per gram of alcohol absorbed. */
  bodyToleranceGainPerGram: "body.toleranceGainPerGram",
  /** Body — alcohol tolerance's half-life (active game-days). */
  bodyToleranceHalfLifeDays: "body.toleranceHalfLifeDays",
  /** Body — kg of body mass per `%`-point of `flesh` above or below its
   * seed. The stocks reach `getMass()`, so the tailor's tape moves. */
  bodyMassPerFleshPct: "body.massPerFleshPct",
  /** Body — kg of body mass per `%`-point of `lean` above or below its seed. */
  bodyMassPerLeanPct: "body.massPerLeanPct",
  /** Body — `on` or `off`: whether bodies fill and `relieve` answers
   * (sanitation D4). Off, no body fills and the verb says *You don't do
   * that.* — a private copy's switch. */
  bodyReliefMode: "body.relief.mode",
  /** Body — a 70 kg body's bladder, litres; capacity scales with mass (D1). */
  bodyReliefBladderL: "body.relief.bladderL",
  /** Body — a 70 kg body's bowel, kg; capacity scales with mass (D1). */
  bodyReliefBowelKg: "body.relief.bowelKg",
  /** Body — the kidney's share of the basal water drain that fills the
   * bladder (D2); the rest leaves by breath and skin. */
  bodyReliefKidneyShare: "body.relief.kidneyShare",
  /** Body — the kidney's share asleep, as a factor (D2): it halves. */
  bodyReliefAsleepFactor: "body.relief.asleepFactor",
  /** Body — litres of water a gram of absorbed alcohol draws into the
   * bladder out of hydration (D2, the diuretic). */
  bodyReliefAlcoholLPerGram: "body.relief.alcoholLPerGram",
  /** Body — litres of water a point of absorbed caffeine draws into the
   * bladder out of hydration (D2, the diuretic). */
  bodyReliefCaffeineLPerPoint: "body.relief.caffeineLPerPoint",
  /** Body — the fill (% of capacity) at which you *could use a restroom* (D5). */
  bodyReliefCouldPct: "body.relief.couldPct",
  /** Body — the fill (%) at which you *really need to go* (D5). */
  bodyReliefNeedPct: "body.relief.needPct",
  /** Body — the fill (%) at which you *need to go now* (D5). */
  bodyReliefNowPct: "body.relief.nowPct",
  /** Body — game hours a body holds at *need to go now* before the limit (D5). */
  bodyReliefHoldH: "body.relief.holdH",
  /** Body — the smallest open vessel, litres, a bowel goes into (D6): a
   * chamber pot, a bucket, a pail; a cup, glass or bottle takes the bladder
   * only. */
  bodyReliefPotLitres: "body.relief.potLitres",

  /* ────────────────────────── exertion (work → the body) ────────────────────────── */
  /**
   * One exertion event `{durationS, powerW}` — the scheduler's completed
   * step, the self-powered traverse and the combat exchange all emit it
   * — and what it costs. Effort BELOW what the body can sustain costs
   * no endurance (the aerobic threshold); only the excess debits.
   */
  /** Exertion — metabolic watts a fresh body (wind 0) can sustain
   * indefinitely. A walk sits at it; a run is double. */
  exertionBaseSustainableW: "exertion.baseSustainableW",
  /** Exertion — joules of excess work per `%`-point of endurance. Sets
   * the felt cost of every step verb; the felt-cost test pins it. */
  exertionJoulesPerEndurancePct: "exertion.joulesPerEndurancePct",
  /** Exertion — the nominal duration (game-seconds) of one traverse, for
   * the locomotion emit. */
  exertionTraverseNominalS: "exertion.traverseNominalS",
  /** Exertion — metabolic watts of a walk; a mode's `costMultiplier`
   * scales it. */
  exertionWalkW: "exertion.walkW",
  /** Exertion — extra power per unit of load ratio above the light-load
   * floor, as a fraction of the walk. Reproduces the old traversal drain. */
  exertionLoadPowerPerRatio: "exertion.loadPowerPerRatio",
  /** Exertion — extra power per band of suppressed expression (a chilled,
   * sluggish body; a drugged one), as a fraction of the traverse: a slow
   * body pays more to cross (organism-biology D9). */
  exertionSuppressedPowerPerBand: "exertion.suppressedPowerPerBand",
  /** Exertion — endurance `%` under which a body cannot hold a pace
   * faster than a walk: the run breaks. */
  exertionPaceFloorPct: "exertion.paceFloorPct",
  /** Exertion — endurance `%` at or above which the breath band reads
   * `fresh`; under it `tired`, under the pace floor `winded`, at the
   * exhaustion floor `spent`. The words the shelf and the cue use. */
  exertionFreshPct: "exertion.freshPct",
  /** Sleep — the acoustic dB at or above which a sleeper's own name, said
   * aloud as a whole word, wakes it (60 = `say`; a whisper does not). */
  sleepWakeNameDb: "sleep.wakeNameDb",
  /** Sleep — the rest read's factor shivering (sleep D9). */
  sleepShiverRest: "sleep.shiverRest",
  /** Sleep — the rest read's factor losing heat faster than shivering makes it. */
  sleepLosingRest: "sleep.losingRest",
  /** Sleep — the rest read's factor sweating. */
  sleepSweatRest: "sleep.sweatRest",
  /** Sleep — the rest read's factor overheating. */
  sleepOverheatingRest: "sleep.overheatingRest",
  /** Sleep — the most of an absence a return bills as a night asleep, game seconds (sleep D11). */
  sleepNightSec: "sleep.nightSec",
  /** Sleep — an absence this short (game seconds) is no night: the body resumes as saved (a restart, a quick relog). */
  sleepBlipSec: "sleep.blipSec",
  /** Sleep — the floor an absence leaves food and water at, % (inside hungry and thirsty; sleep D11). */
  sleepNightFloorPct: "sleep.nightFloorPct",
  /** Sleep — the least blood volume an absence leaves, as a fraction of baseline (above going under). */
  sleepNightBloodFrac: "sleep.nightBloodFrac",
  /** Sleep — the rest read at or above which the night was a good one ("You slept well."). */
  sleepGoodNight: "sleep.goodNight",
  /** Sleep — the rest read at or above which a night short of a good one was a fair one ("You slept all right."). */
  sleepFairNight: "sleep.fairNight",
  /** Sleep — sweat load a sleeper deposits per game hour on its innermost layer at the trunk (8 h marks a clean shirt). */
  sleepSweatLoadPerH: "sleep.sweatLoadPerH",
  /** Sleep — the share of the night's sweat that lands on the bed, when it keeps dirt (about four nights soil it). */
  sleepBedShare: "sleep.bedShare",
  /** Sleep — the rest read's factor sleeping in rigid armor (a `plate` layer). */
  sleepRigidComfort: "sleep.rigidComfort",
  /** Sleep — worn mass (kg) over which what you wear rests heavy (mail's 10 kg does; a greatcoat's 3.5 does not). */
  sleepHeavyWornKg: "sleep.heavyWornKg",
  /** Sleep — the rest read's factor sleeping in heavy gear. */
  sleepHeavyComfort: "sleep.heavyComfort",
  /** Sleep — the rest read's factor sleeping in a wet or soaked layer. */
  sleepWetComfort: "sleep.wetComfort",
  /** Sleep — reserve `%` a waking body spends per game hour at a circadian factor of 1 (24 h awake from full reaches 0 with the day/night factors). */
  sleepDrainPctPerH: "sleep.drainPctPerH",
  /** Sleep — the drain's factor in a species' ACTIVE phase (day for the diurnal, night for the nocturnal). */
  sleepActiveFactor: "sleep.activeFactor",
  /** Sleep — the drain's factor in a species' REST phase: being up when your body would sleep costs more. */
  sleepRestFactor: "sleep.restFactor",
  /** Sleep — reserve `%` a sleeper regains per game hour lying at the reference rest quality (a full night in 8 h). */
  sleepRefillPctPerH: "sleep.refillPctPerH",
  /** Sleep — the rest quality (posture × surface × what you wear × heat) at which the refill runs at its full rate: the shipped bed, lying. */
  sleepReferenceQuality: "sleep.referenceQuality",
  /** Sleep — under this reserve `%` the BODY row says *drowsy*. */
  sleepDrowsyPct: "sleep.drowsyPct",
  /** Sleep — under this reserve `%` the BODY row says *weary* (16 h awake from dawn). */
  sleepWearyPct: "sleep.wearyPct",
  /** Sleep — under this reserve `%` the BODY row says *exhausted*. */
  sleepExhaustedPct: "sleep.exhaustedPct",
  /** Sleep — the coupled-recovery multiplier while *weary* (S7: exhaustion slows recovery and nothing else). */
  sleepWearyRecovery: "sleep.wearyRecovery",
  /** Sleep — the coupled-recovery multiplier while *exhausted*. */
  sleepExhaustedRecovery: "sleep.exhaustedRecovery",
  /** Mind — equanimity `%` regained per game hour seated at rest quality 1 with nothing slowing it (frayed's middle to steady in about four hours). */
  mindRecoveryPctPerH: "mind.recoveryPctPerH",
  /** Mind — under this `%` a mind is *unsettled*. */
  mindUnsettledPct: "mind.unsettledPct",
  /** Mind — under this `%` a mind is *frayed*. */
  mindFrayedPct: "mind.frayedPct",
  /** Mind — under this `%` a mind is *ragged*. */
  mindRaggedPct: "mind.raggedPct",
  /** Mind — points past a band's line a mind must climb before it leaves the band upward (one word, spoken once). */
  mindBandHysteresisPct: "mind.bandHysteresisPct",
  /** Mind — equanimity `%` a start spends, before boldness. */
  mindJoltStartPct: "mind.joltStartPct",
  /** Mind — equanimity `%` a fright spends, before boldness. */
  mindJoltFrightPct: "mind.joltFrightPct",
  /** Mind — equanimity `%` a shock spends, before boldness. */
  mindJoltShockPct: "mind.joltShockPct",
  /** Mind — how far boldness moves a fright's spend: ×(1 − spread) for the boldest, ×(1 + spread) for the most cautious. */
  mindBoldSpread: "mind.boldSpread",
  /** Mind — equanimity `%` per game hour of company, at sociability weight 1. */
  mindCompanyPctPerH: "mind.companyPctPerH",
  /** Mind — game seconds an exchange keeps someone company. */
  mindCompanySec: "mind.companySec",
  /** Mind — how far sociability moves company: ×(1 − spread) for the shyest, ×(1 + spread) for the most gregarious. */
  mindSociabilitySpread: "mind.sociabilitySpread",
  /** Mind — equanimity `%` per game hour a liked mouthful's afterglow gives at strength 1. */
  mindAfterglowPctPerH: "mind.afterglowPctPerH",
  /** Mind — game seconds a liked mouthful's afterglow lasts. */
  mindAfterglowSec: "mind.afterglowSec",
  /** Mind — equanimity `%` a gram of ethanol swallowed gives, before tolerance. */
  mindReliefPerGram: "mind.reliefPerGram",
  /** Mind — blood alcohol (g/dL) at or above which a night's sleep restores the mind at the drunk rate. */
  mindDrunkBac: "mind.drunkBac",
  /** Mind — the mind's recovery factor while asleep drunk. */
  mindDrunkRecovery: "mind.drunkRecovery",
  /** Mind — the mind's recovery factor while *hungry*. */
  mindHungryRecovery: "mind.hungryRecovery",
  /** Mind — the mind's recovery factor while *starving*. */
  mindStarvingRecovery: "mind.starvingRecovery",
  /** Mind — the mind's recovery factor while *sore*. */
  mindSoreRecovery: "mind.soreRecovery",
  /** Mind — the mind's recovery factor while *hurting*. */
  mindHurtingRecovery: "mind.hurtingRecovery",
  /** Mind — the mind's recovery factor while *in agony*. */
  mindAgonyRecovery: "mind.agonyRecovery",
  /** Mind — the mind's recovery factor while shivering. */
  mindShiverRecovery: "mind.shiverRecovery",
  /** Mind — the mind's recovery factor while filthy all over. */
  mindFilthRecovery: "mind.filthRecovery",
  /** Mind — the mind's recovery factor while you *really need to go*. */
  mindUrgeNeedRecovery: "mind.urgeNeedRecovery",
  /** Mind — the mind's recovery factor while you *need to go now*. */
  mindUrgeNowRecovery: "mind.urgeNowRecovery",
  /** Mind — fight sharpness and magic composure while *unsettled*. */
  mindEdgeUnsettled: "mind.edgeUnsettled",
  /** Mind — fight sharpness and magic composure while *frayed*. */
  mindEdgeFrayed: "mind.edgeFrayed",
  /** Mind — fight sharpness and magic composure while *ragged*. */
  mindEdgeRagged: "mind.edgeRagged",
  /** Mind — mana's recovery factor while *unsettled*. */
  mindManaUnsettled: "mind.manaUnsettled",
  /** Mind — mana's recovery factor while *frayed*. */
  mindManaFrayed: "mind.manaFrayed",
  /** Mind — mana's recovery factor while *ragged*. */
  mindManaRagged: "mind.manaRagged",
  /** Mind — game seconds over which a work act is a long act (a shorter one is never slowed). */
  mindLongActSec: "mind.longActSec",
  /** Mind — game seconds the break's faint lasts. */
  mindFaintSec: "mind.faintSec",
  /** Mind — how many times the waking rate a mind recovers asleep (sleep is what resets you). */
  mindSleepFactor: "mind.sleepFactor",
  /** Mind — the mind's recovery factor while overheating. */
  mindOverheatRecovery: "mind.overheatRecovery",
  /** Mind — blood alcohol (g/dL) by which a drink's relief has tapered to nothing — a bottle is not a cure. */
  mindReliefNoneBac: "mind.reliefNoneBac",
  /** Mind — game seconds away from a frightening sight that give back one size of its fright. */
  mindHabituationRecoverySec: "mind.habituationRecoverySec",
  /** Mind — regard at or above which a death you see is a companion's (the shock comes whatever the dead was). */
  mindCompanionRegard: "mind.companionRegard",
  /** Mind — how many times longer a long act takes, begun frayed. */
  mindStretchFrayed: "mind.stretchFrayed",
  /** Mind — how many times longer a long act takes, begun ragged. */
  mindStretchRagged: "mind.stretchRagged",
  /** Exertion — endurance `%` a projected step may not leave the body
   * under; the double-shift refusal. */
  exertionExhaustionFloorPct: "exertion.exhaustionFloorPct",
  /** Exertion — mechanical efficiency; `1 − η` of the work is heat the
   * body must shed. */
  exertionEfficiency: "exertion.efficiency",
  /** Exertion — metabolic watts of one combat exchange. */
  exertionCombatExchangeW: "exertion.combatExchangeW",
  /** Exertion — game-seconds one combat exchange lasts, for the emit. */
  exertionCombatExchangeS: "exertion.combatExchangeS",
  /** Pump — packing condition one spell at the handle wears off (0..1). */
  pumpWearPerStroke: "pump.wearPerStroke",
  /**
   * Pump — the packing toughness (MJ/m³) wear is measured against: leather's
   * 10. A tougher packing wears slower in proportion (rubber build).
   */
  pumpReferenceToughness: "pump.referenceToughness",
  /**
   * Pump — how much a springy packing's elasticity spares it: at rubber's
   * 500 % and 0.5 relief, half the wear (rubber build).
   */
  pumpElasticityWearRelief: "pump.elasticityWearRelief",
  /** Pump — packing condition one RUNNING hour of a powered pump wears
   * off; integrated over the supply's trajectory, never sampled. */
  pumpWearPerRunningHour: "pump.wearPerRunningHour",
  /** Pump — the least metabolic watts a spell at the handle costs. */
  pumpHandFloorW: "pump.handFloorW",
  /** Pump — the fraction of a shift a rostered hand spends at the handle. */
  pumpCrewDuty: "pump.crewDuty",

  /* ───────────────────────── cleanliness ───────────────────────── */
  /**
   * Cleanliness — the load (a dimensionless amount of dirt at a site) at
   * which a thing reads MARKED, SOILED and FILTHY. The bands are the only
   * thing a player is told; these say where the words change.
   */
  cleanlinessBandMarkedAt: "cleanliness.band.markedAt",
  cleanlinessBandSoiledAt: "cleanliness.band.soiledAt",
  cleanlinessBandFilthyAt: "cleanliness.band.filthyAt",
  /** Cleanliness — the share of what is on a mover's feet a floor takes
   * at each crossing (and the feet lose). */
  cleanlinessTrafficTrackIn: "cleanliness.traffic.trackIn",
  /** Cleanliness — the share of a dirty glove's load a QUICK removal
   * leaves on the bare hand under it (`remove … carefully` leaves none). */
  cleanlinessDoffTransfer: "cleanliness.doff.transfer",
  /** Fire — the share of a badly-burnt kilogram that goes up the flue as
   * soot (cleanliness D18). */
  fireFlueSootFraction: "fire.flue.sootFraction",
  /** Fire — the soot in a flue (kg) at which a roaring fire sets it alight. */
  fireFlueIgnitesAtKg: "fire.flue.ignitesAtKg",
  /** Cleanliness — the debris load on a floor at which, with open food in
   * the room, pests come (cleanliness D17). */
  cleanlinessPestsDebrisAt: "cleanliness.pests.debrisAt",
  /** What pests add to an open food's spoilage rate, per hour, while the
   * floor has them (cleanliness D17). */
  cleanlinessPestsRatePerHour: "cleanliness.pests.ratePerHour",
  /** The severity a board, knife or hand short of sanitised puts on the
   * food it touches (cleanliness D14). */
  kitchenSurfaceInoculum: "kitchen.surfaceInoculum",
  /** Cleanliness — the row a hearth's raked-out ash is minted as. */
  cleanlinessAshTemplate: "cleanliness.ashTemplate",
  /** Cleanliness — the thing a swept flue's soot comes down as, if any (paint D18; a pack sets it). */
  cleanlinessSootTemplate: "cleanliness.sootTemplate",
  /** Cleanliness — kg of soot per unit of that thing. */
  cleanlinessSootPerUnitKg: "cleanliness.sootPerUnitKg",
  /** Potash — the alkali (kg/L) from which a liquor reads as a WEAK lye
   * rather than water (potash D5). */
  potashLyeWeakFromKgPerL: "potash.lye.weakFromKgPerL",
  /** Potash — the alkali (kg/L) from which a lye is SOAP-STRENGTH. */
  potashLyeSoapFromKgPerL: "potash.lye.soapFromKgPerL",
  /** Potash — the alkali (kg/L) from which a lye is STRONG. */
  potashLyeStrongFromKgPerL: "potash.lye.strongFromKgPerL",
  /** Potash — the share of a leach's alkali each °dH of the water wastes
   * (potash D6): hard water spends alkali on its own lime. */
  potashLyeHardnessWastePerDgh: "potash.lye.hardnessWastePerDgh",
  /** Moderation — the organization whose seats reach the REALM (D5). Named TO the Constabulary by a setting rather than declared BY a row, so no row's author can grant themselves the realm. */
  moderationRealmOrganization: "moderation.realmOrganization",
  /** Moderation — the conduct code's document path, read by path (D21). */
  moderationConductPath: "moderation.conductPath",
  /** Moderation — the two-week backstop: no hold outlives it (a duration, `14d`). */
  moderationHoldBackstop: "moderation.holdBackstop",
  /** Moderation — an act by the judge longer than this is a sentence (a duration, `1d`). */
  moderationSentenceOver: "moderation.sentenceOver",
  /** Moderation — act now, cite after: how long an act may gain its rule (D17; `10m`). */
  moderationCiteWindow: "moderation.citeWindow",
  /** Moderation — a mute's length when `--for` is not given (`10m`). */
  moderationDefaultMute: "moderation.default.mute",
  /** Moderation — a character or place ban's length when `--for` is not given (`1d`). */
  moderationDefaultBan: "moderation.default.ban",
  /** Moderation — a network ban's length when `--for` is not given (`7d`). */
  moderationDefaultNetwork: "moderation.default.network",
  /** Moderation — an inspection's length when `--for` is not given (`1d`; privacy-holes N20). */
  moderationDefaultInspect: "moderation.default.inspect",
  /** Moderation — how many of the reporter's delivered lines a report copies (D14). */
  moderationReportEvidenceLines: "moderation.report.evidenceLines",
  /** Automod — lines one person may send to one node in a burst. */
  moderationAutomodFloodBurst: "moderation.automod.flood.burst",
  /** Automod — the flood bucket's refill, in lines a minute. */
  moderationAutomodFloodPerMinute: "moderation.automod.flood.perMinute",
  /** Automod — a first-hour account's smaller burst. */
  moderationAutomodNewAccountBurst: "moderation.automod.newAccount.burst",
  /** Automod — a first-hour account's refill, in lines a minute. */
  moderationAutomodNewAccountPerMinute: "moderation.automod.newAccount.perMinute",
  /** Automod — how long an account counts as new (`1h`): the smaller bucket, and no links. */
  moderationAutomodNewAccountWindow: "moderation.automod.newAccount.window",
  /** Automod — the same line this many times inside the window is a repeat. */
  moderationAutomodRepeats: "moderation.automod.repeats",
  /** Automod — the window the repeat and the host-filter counts look back over (`1m`). */
  moderationAutomodWindow: "moderation.automod.window",
  /** Automod — how long the self-ending slow hold on a flooder lasts (`1m`). */
  moderationAutomodSlowHold: "moderation.automod.slowHold",
  /** Automod — the circuit breaker: lines a minute at one node that trip it. */
  moderationAutomodBreakerNodePerMinute: "moderation.automod.breaker.nodePerMinute",
  /** Automod — the circuit breaker: new-account lines a minute at one node that trip it. */
  moderationAutomodBreakerNewAccountsPerMinute: "moderation.automod.breaker.newAccountsPerMinute",
  /** Automod — what a tripped breaker puts the node in: `slow` or `emote-only`. */
  moderationAutomodBreakerMode: "moderation.automod.breaker.mode",
  /** Automod — host-filter refusals inside the window that write a flag. */
  moderationAutomodHostFilterFlags: "moderation.automod.hostFilterFlags",
  /** Automod — the `[min, max]` each numeric automod dial may be tuned within by `mod dial` (JSON, keyed by the dial's key). */
  moderationAutomodBounds: "moderation.automod.bounds",
  /** Moderation — seconds a seat holder's Twitch-moderator read is cached (D10). */
  moderationTwitchModCacheS: "moderation.twitch.modCacheS",
  /** Moderation — TEST WORLD ONLY: ms the moderation clock runs ahead of the wall clock (`testharness sanction-clock`). Never read outside a test world, and never seeded. */
  moderationTestClockOffset: "moderation.testClockOffset",
  /**
   * The Court Act's jury tenure (Schedule S.1; archive D14): how many days
   * old an account must be to sit on a jury. Unset means *as old as the
   * oldest account* — at launch, one juror. A whole number of days ≥ 0;
   * once set there is no way back to unset in this build (D31).
   */
  courtJuryTenure: "court.juryTenure",
  /**
   * The archive's nightly copy hour (archive D30), 0–23 on the server's
   * local clock; unset is 4 (04:00). Independent of the wipe's dials.
   */
  archiveCopyHour: "archive.copyHour",
  /**
   * The quiet hour (live-ops): the hour, 0–23 Pacific, a `reboot at quiet`
   * lands on. Seeded 5 (5 a.m. — clear of the nightly copy and the wipe).
   */
  rebootQuietHour: "reboot.quietHour",
  /**
   * The phase label beside the version (live-ops): *Saxonberg 2026.51 ·
   * alpha*. Seeded `alpha`.
   */
  versionPhase: "version.phase",
} as const;

/**
 * ⭐ **Every settings key carries its entrenchment tier** (measurement.md
 * § Layer 3; wizard-axis D9). `B` is set by whoever ships the code — the
 * Prime Minister's `config`. A `C:<office>` key is a political dial the
 * polity sets through that seat's own verb (`treasury set` for the
 * Minister of Finance — taxes, levies, the fisc's grants and advances;
 * `reserve set` for the Governor — capital controls), and lands in the
 * officer's chronicle.
 */
export type SettingTier =
  | "B"
  | "C:minister-of-finance"
  | "C:central-bank-governor";

/**
 * The verb through which each Tier C seat sets its dials — the seat's own
 * verb, never `config`.
 */
export const SettingTierVerbs: Readonly<
  Record<Exclude<SettingTier, "B">, string>
> = {
  "C:minister-of-finance": "treasury set",
  "C:central-bank-governor": "reserve set",
};

/**
 * The tier of every key in {@link AppSettingKeys}. ⛔ Totality is the
 * compiler's: a key added to the vocabulary without a row here is a type
 * error (`Property 'x' is missing`), so a dial is classified deliberately
 * or the build fails — never by silence.
 */
export const AppSettingTiers: Readonly<
  Record<keyof typeof AppSettingKeys, SettingTier>
> = {
  defaultStartLocation: "B",
  evacuationFallback: "B",
  reactionsThreshold: "B",
  reactionsCadenceMs: "B",
  reactionsSampleCap: "B",
  forumsAntiSnowballMinVotes: "B",
  forumsAntiSnowballMinMinutes: "B",
  renownDecayHalfLives: "B",
  renownContextMultipliers: "B",
  renownQualityWeight: "B",
  renownReceptionValence: "B",
  renownReceptionWindowS: "B",
  laborBucketSeconds: "B",
  influenceBandThresholds: "B",
  convictionBuildPeriodSeconds: "B",
  standingWeekOpens: "B",
  standingMakeContentRate: "B",
  standingMakeCodeRate: "B",
  standingMakeMeter: "B",
  standingPlayWeeklyCap: "B",
  standingPlayDebtCeiling: "B",
  standingHalfLifeSeconds: "B",
  standingBandsPlay: "B",
  standingBandsMake: "B",
  standingBandsFund: "B",
  votesLaborHeadFloor: "B",
  votesDelegationCap: "B",
  legislatureCarryShare: "B",
  legislatureQuorumShare: "B",
  legislatureSecondLapseSeconds: "B",
  legislatureFloorLapseSeconds: "B",
  legislatureVetoWindowSeconds: "B",
  legislatureCertifyWindowSeconds: "B",
  legislatureSpeakerVoteSeconds: "B",
  traitsDecayHalfLifeDays: "B",
  traitsDefinedThreshold: "B",
  traitsEntrenchedThreshold: "B",
  traitsPronouncedThreshold: "B",
  traitsCompatibilityScale: "B",
  chatHistoryCap: "B",
  chargenNameMinLength: "B",
  chargenNameMaxLength: "B",
  statusMaxLength: "B",
  behaviorAmbientCadenceScale: "B",
  behaviorAmbientCadenceFloorMs: "B",
  behaviorBeatMs: "B",
  behaviorBeatNightlyMs: "B",
  behaviorBeatMinGapMs: "B",
  scriptSliceSteps: "B",
  scriptMaxStepsPlayer: "B",
  scriptMaxStepsPlatform: "B",
  scriptMaxDispatchPlayer: "B",
  scriptMaxDispatchPlatform: "B",
  scriptMaxDepthPlayer: "B",
  scriptMaxDepthPlatform: "B",
  bankingCompactCurrency: "B",
  bankingSalesTaxRate: "C:minister-of-finance",
  bankingLocalTaxShare: "C:minister-of-finance",
  energyBandDomesticW: "B",
  energyBandCommercialW: "B",
  energyBandIndustrialW: "B",
  energyStormFaultRate: "B",
  bankingWithdrawalDailyCap: "C:central-bank-governor",
  bankingWithdrawalDailyCapCircle: "C:central-bank-governor",
  // ⭐ How much coin a branch draws into its till at a time — cash policy,
  // beside the withdrawal caps (water-supply, the bank till).
  bankingTillFloatQuantum: "C:central-bank-governor",
  bankingCorpoRoyaltyRate: "C:minister-of-finance",
  bankingDefaultCustodianBank: "B",
  bankingIndemnityOpen: "C:minister-of-finance",
  reserveMoneyPerActiveMember: "B",
  reserveStagedFloat: "B",
  reserveWindowRatePerYear: "B",
  reserveHaircut: "B",
  reserveWindowOpen: "C:central-bank-governor",
  reserveLadderTermsRequired: "B",
  reserveLadderLoansRequired: "B",
  reserveLadderWorkingCapitalCap: "B",
  reserveRepaymentShareMin: "B",
  reserveRepaymentShareMax: "B",
  reserveDefaultHorizonGameDays: "B",
  reserveIndexBasket: "B",
  retailStockingElasticity: "B",
  retailStockingHorizonDays: "B",
  retailTermsMargin: "B",
  treasuryArrivalPrincipal: "C:minister-of-finance",
  treasuryNoteDischargeGameDays: "B",
  pressIndexEditionGameHours: "B",
  estateDormantAfterDays: "B",
  estateEscheatAfterDays: "B",
  employmentAbsenceVacatesAfterDays: "B",
  employmentUnpaidStandGameDays: "B",
  contractClaimExpiryGameHours: "B",
  contractPostingExpiryDefaultGameHours: "B",
  transportDefaultEdgeMinutes: "B",
  navigationAttendedSearchBudget: "B",
  transportLoadFactorAtCapacity: "B",
  haulageNpcRatePerKgMinor: "B",
  haulageNpcMinimumMinor: "B",
  haulageGigWindowGameHours: "B",
  attendantLeaseSweepIntervalMs: "B",
  attendantLeaseIdleThresholdMs: "B",
  attendantQueueIdleThresholdMs: "B",
  fasttravelNetworkFeeRate: "B",
  fasttravelNetworkFeeBase: "B",
  fasttravelTpaBusinessPath: "B",
  exchangeWorksPath: "B",
  exchangeCutBase: "B",
  exchangeCutRate: "B",
  exchangeRoyaltyRate: "B",
  fasttravelBornWithNodes: "B",
  tpaManaRateMains: "B",
  tpaManaRateCell: "B",
  tpaPlacePersonKg: "B",
  tpaPlaceFreightBandsKg: "B",
  socialBaselineRules: "B",
  socialDefaultColor: "B",
  socialIdleAfter: "B",
  pressTickerWindow: "B",
  pressMaxPins: "B",
  pressHeadlineMaxLength: "B",
  pressBodyMaxLength: "B",
  pressFrontPage: "B",
  sandboxSweeperIntervalMs: "B",
  sandboxSessionGraceMs: "B",
  connectionDropGraceMs: "B",
  residencyEvictionMode: "B",
  worldResetPolicy: "B",
  recordFrameWindow: "B",
  recordFrameFlushMs: "B",
  recordRecallLimit: "B",
  worldResetMode: "B",
  worldResetIntervalMs: "B",
  residencyEvictionIntervalMs: "B",
  residencyEvictionIdleThresholdMs: "B",
  residencyResetMode: "B",
  residencyResetIntervalS: "B",
  residencySpawnMode: "B",
  residencySpawnIntervalS: "B",
  residencySpawnAffinityBoost: "B",
  residencySpawnPerRegionCap: "B",
  retailConsignmentListingCap: "B",
  retailConsignmentCommissionRate: "C:minister-of-finance",
  youtubePollIntervalMs: "B",
  youtubeOverlayPollIntervalMs: "B",
  streamOutroMs: "B",
  streamStatsPollMs: "B",
  streamSignalFactor: "B",
  streamSignalWindowMs: "B",
  streamSignalGapMs: "B",
  streamSignalFloor: "B",
  streamMarkBackMs: "B",
  streamMarkForwardMs: "B",
  streamTickerWindowMs: "B",
  streamAlertBurstMs: "B",
  streamFeaturedProgram: "B",
  frontDiscordUrl: "B",
  frontPublicRecordUrl: "B",
  gameName: "B",
  kickReplayWindowSec: "B",
  kickDedupTtlSec: "B",
  kickDedupMaxSize: "B",
  kickResolveCacheTtlMs: "B",
  responseAttenuationDeflect: "B",
  responseAttenuationResist: "B",
  responseAttenuationAbsorb: "B",
  responseAttenuationModerate: "B",
  responseAttenuationPoor: "B",
  responseAttenuationTransmit: "B",
  responseAttenuationFail: "B",
  responseMaterialHardnessRef: "B",
  responseMaterialToughnessRef: "B",
  responseMaterialScaleMax: "B",
  responseMaterialScaleFloor: "B",
  responseGradeMin: "B",
  responseGradeMax: "B",
  responseConditionMin: "B",
  responseBluntFractureThreshold: "B",
  responseEdgeAvulsionThreshold: "B",
  responseDepthReachThreshold: "B",
  responseDepthStepPerOrgan: "B",
  responseBluntRuptureThreshold: "B",
  responseFillSparse: "B",
  responseFillHollow: "B",
  responseColdSeverityPerResidual: "B",
  responseCorrosionWearPerContact: "B",
  responseCorrosionShedAbsorptionMax: "B",
  responseCorrosionWickAttenuation: "B",
  responseCorrosionShedAttenuation: "B",
  responseCorrosionPreviewCorrosiveTo: "B",
  responsePenetrationReferenceJPerM2: "B",
  responseNoWoundThreshold: "B",
  responseSeverityPerResidual: "B",
  responsePreviewReferenceEnergy: "B",
  responseDeliverySecondaryFactor: "B",
  responseBandGrazeMax: "B",
  responseBandBiteMax: "B",
  responseHeatReferenceThicknessM: "B",
  responseHeatReferenceClo: "B",
  electricityBodyDryResistanceOhms: "B",
  electricityBodyWetFactor: "B",
  electricityBodyGeometryFactor: "B",
  electricityContactGeometryFactor: "B",
  electricityContactMaxOhms: "B",
  electricityResistanceFloorOhms: "B",
  electricityLetGoAmps: "B",
  electricityTetanicAmps: "B",
  electricityTetanyPulseSeconds: "B",
  electricityFibrillationAmps: "B",
  electricityBurnThresholdAmps: "B",
  electricityBurnSeverityPerAmp: "B",
  electricityPoolMinConductivity: "B",
  electricityInsulatorMaxConductivity: "B",
  electricityArmorConductiveSkinFactor: "B",
  electricitySustainBurnPerAmpSec: "B",
  electricityArrestDrivePerSec: "B",
  combatTickSeconds: "B",
  combatPoisePressedBelow: "B",
  combatPoiseReelingBelow: "B",
  combatPoiseBrokenAt: "B",
  combatPoiseOpeningTicks: "B",
  combatPoiseErodePerExchange: "B",
  combatPoiseOverextendCost: "B",
  combatPoiseRestorePerDefense: "B",
  combatPoiseWhiffPenalty: "B",
  combatWoundCeilingBites: "B",
  combatWoundCeilingBitesDeep: "B",
  combatWoundCeilingFloor: "B",
  contractWatchSweepMs: "B",
  combatMoraleShakenAt: "B",
  combatMoraleBreakingAt: "B",
  combatMoraleLethalWeight: "B",
  combatMoraleOnlookerWeight: "B",
  combatMoraleCrowdAt: "B",
  combatAmbushPoisePenalty: "B",
  combatTempoBase: "B",
  combatTempoEncumbrancePenalty: "B",
  combatTempoEnduranceFloor: "B",
  combatTempoMinRate: "B",
  combatTempoMaxRate: "B",
  combatEnergySteady: "B",
  combatEnergyPressed: "B",
  combatEnergyReeling: "B",
  combatEnergyBroken: "B",
  combatEnergyOpen: "B",
  combatMaxBeats: "B",
  combatCoupSeconds: "B",
  combatFocusFireErosionPerEdge: "B",
  combatFocusFireSuppressRecoveryAt: "B",
  combatFleePartingShotEnergy: "B",
  combatPoiseFeintCost: "B",
  combatPoiseFeintBitPenalty: "B",
  combatFogReadSharpness: "B",
  combatFogClearSharpness: "B",
  combatSharpnessMin: "B",
  combatSharpnessMax: "B",
  combatWeaponBalanceRefMass: "B",
  combatWeaponTempoExponent: "B",
  combatWeaponTempoMin: "B",
  combatWeaponTempoMax: "B",
  combatWeaponPoiseDamageExponent: "B",
  combatWeaponPoiseDamageMin: "B",
  combatWeaponPoiseDamageMax: "B",
  combatWeaponOverextendExponent: "B",
  combatWeaponOverextendMin: "B",
  combatWeaponOverextendMax: "B",
  combatWeaponBalanceHeavyBelow: "B",
  combatWeaponBalanceLightAbove: "B",
  combatWeaponReachShortBelow: "B",
  combatWeaponReachLongAbove: "B",
  combatWeaponGuardHardnessRef: "B",
  combatReachCloseCost: "B",
  combatReachAdvantageEnergy: "B",
  combatReachContestStrength: "B",
  combatRangeNearMetres: "B",
  combatRangeFarMetres: "B",
  combatRangeWithdrawCost: "B",
  magicSpellEnvelope: "B",
  combatRangeThrownEnvelope: "B",
  combatRangeThrowSpeed: "B",
  combatRangeSplashPrecise: "B",
  combatRangeSplashPrimary: "B",
  combatRangeSplashGraze: "B",
  combatRangeSplashBystander: "B",
  combatSwitchSeconds: "B",
  combatDrawSeconds: "B",
  combatReachSeconds: "B",
  combatUnfastenSeconds: "B",
  combatOffhandGuardBonus: "B",
  combatDualWieldMasteryRank: "B",
  combatDualWieldNoviceGuardBonus: "B",
  combatFormationInterceptMaxIncoming: "B",
  combatFormationHighThreatEdges: "B",
  combatFormationCoupDirectiveWindowSeconds: "B",
  combatInfluenceStaggerLightErode: "B",
  combatInfluenceStaggerHeavyErode: "B",
  combatInfluenceSteadyRestore: "B",
  combatNaturalLargeBodyMassKg: "B",
  combatNaturalEnergyRefMassKg: "B",
  combatNaturalEnergyScaleMin: "B",
  combatNaturalEnergyScaleMax: "B",
  concealmentLevelConspicuous: "B",
  concealmentLevelSubtle: "B",
  concealmentLevelHidden: "B",
  concealmentLevelDeep: "B",
  concealmentLevelBuried: "B",
  concealmentHiddenDefaultLevel: "B",
  concealmentPassiveBaseline: "B",
  detectionCapacityPerBand: "B",
  detectionWatchWeight: "B",
  identificationFamiliarAfter: "B",
  concealmentSearchBonus: "B",
  concealmentSearchDepthBonus: "B",
  concealmentSearchSeconds: "B",
  concealmentHintCutoff: "B",
  concealmentExamineBonus: "B",
  stealthHideCompetencePerBand: "B",
  stealthHideCoverWeight: "B",
  stealthHideCoveringWeight: "B",
  stealthHideLightWeight: "B",
  stealthHideStillnessBonus: "B",
  stealthHideBandSubtle: "B",
  stealthHideBandConspicuous: "B",
  stealthHideBandHidden: "B",
  stealthHideBandDeep: "B",
  stealthHideBandBuried: "B",
  hazardPinSeconds: "B",
  hazardDropFallEnergy: "B",
  hazardDisarmSeconds: "B",
  footingLooseCost: "B",
  footingPaceCost: "B",
  footingSlowGain: "B",
  footingDarkCost: "B",
  footingDrinkCostPerBac: "B",
  footingLoadCost: "B",
  footingSeenGain: "B",
  footingSoleTurnsHardness: "B",
  footingFallEnergy: "B",
  footingSprainAtEnergy: "B",
  footingFilthShare: "B",
  footingBlisterM: "B",
  footingRawSoleM: "B",
  footingChillM: "B",
  footingFootWoundEnergy: "B",
  footingRubHalfLifeHours: "B",
  footingCallusM: "B",
  footingCallusHalfLifeDays: "B",
  footingCallusHardAt: "B",
  footingNaturalSoleHardness: "B",
  footingSoleLifeM: "B",
  footingHornM: "B",
  footingHornHalfLifeDays: "B",
  footingHornShortAt: "B",
  footingHoofBruiseEnergy: "B",
  footingShoeSeatM: "B",
  movementAttentionSneak: "B",
  movementAttentionRun: "B",
  movementConcealmentSneak: "B",
  movementConcealmentWalk: "B",
  movementConcealmentRun: "B",
  wetnessEvaporationRatePct: "B",
  wetnessAbsorptionCapacityDefaultPct: "B",
  wetnessReferenceHumidityPct: "B",
  wetnessBlotTakes: "B",
  wetnessSkinFilmKgPerM2: "B",
  wetnessRainAccrualPerHour: "B",
  wetnessShedShare: "B",
  wetnessImmersionSaturation: "B",
  wetnessImpermeableBelowPct: "B",
  wetnessBandDampAt: "B",
  wetnessBandWetAt: "B",
  wetnessBandSoakedAt: "B",
  thermalDoseReferenceK: "B",
  thermalDoseZK: "B",
  thermalDoseFloorK: "B",
  thermalDoseDefaultCeilingK: "B",
  thermalDoseScorchedAtS: "B",
  thermalDoseDefaultHoldS: "B",
  freshnessMuMaxPerHour: "B",
  freshnessReferenceK: "B",
  freshnessFreezingK: "B",
  freshnessKillK: "B",
  freshnessKillRatePerHour: "B",
  freshnessKillActivationEnergy: "B",
  freshnessAwFloor: "B",
  freshnessPhFloor: "B",
  freshnessPhFull: "B",
  freshnessMoldShare: "B",
  freshnessAwDefault: "B",
  freshnessInoculum: "B",
  freshnessAmbientK: "B",
  freshnessLightStrikeRatePerHour: "B",
  freshnessLightStrikeReferenceLux: "B",
  freshnessBandTaintedAt: "B",
  freshnessBandSpoiledAt: "B",
  freshnessBandRottenAt: "B",
  freshnessRotAwayAfterS: "B",
  freshnessDoseOnsetLoad: "B",
  freshnessDoseScaleMg: "B",
  cureRehydrationPerHour: "B",
  cureDryingPerHour: "B",
  cureGroundExposure: "B",
  cureCrackRate: "B",
  cureRewetPerMm: "B",
  cureSoakFactor: "B",
  cureAmbientHumidity: "B",
  cureBandDriedAt: "B",
  cureBandDryingAt: "B",
  cureBandCuredAt: "B",
  cureBandCuringAt: "B",
  husbandryStepSec: "B",
  husbandryMaxSteps: "B",
  husbandryHandSwathM2: "B",
  husbandrySowHandM2: "B",
  husbandryVigorTauSec: "B",
  husbandryGoodAt: "B",
  husbandryDeathAt: "B",
  husbandryRootFloor: "B",
  husbandryBandThrivingAt: "B",
  husbandryBandHealthyAt: "B",
  husbandryBandStressedAt: "B",
  husbandryWarmthFactor: "B",
  husbandryWarmthReferenceK: "B",
  husbandryNutrientHappyAt: "B",
  husbandryNutrientSpentAt: "B",
  husbandryGradeFairAt: "B",
  husbandryGradeFineAt: "B",
  husbandryGradeExceptionalAt: "B",
  husbandryGradeMasterfulAt: "B",
  stormPuddleAccrualLitersPerSegment: "B",
  stormPuddleEvaporationFactor: "B",
  stormPuddleFreshWaterMaterialPath: "B",
  groundFloorIndoorMaterialPath: "B",
  groundFloorOutdoorMaterialPath: "B",
  groundDefaultSourcePath: "B",
  waterSourcePath: "B",
  waysIndexPath: "B",
  bulkDraughtL: "B",
  stormStrikeRate: "B",
  stormStrikeIntervalS: "B",
  stormStrikeVoltage: "B",
  stormAttractorBias: "B",
  enclosureDefaultThicknessM: "B",
  envelopeSurfaceResistanceM2KPerW: "B",
  envelopeOpeningUPerM3: "B",
  envelopeActiveDepthM: "B",
  lightSolarSideWeight: "B",
  lightSolarNoonIrradianceWm2: "B",
  envelopeSolarSegmentsMax: "B",
  lightSkyTwilightDecadeDeg: "B",
  lightSkyMoonMax: "B",
  lightSkyStarlight: "B",
  lightSkyLampDuskFactor: "B",
  lightSkyNoonLux: "B",
  lightSkyColorK: "B",
  lightTintLegibleAt: "B",
  weatherCloudDimFactor: "B",
  weatherSkyForecastSegments: "B",
  weatherSolarDiurnalSwingK: "B",
  climatePoleMeanK: "B",
  climateEquatorMeanK: "B",
  climateTauContinentalDays: "B",
  climateTauMaritimeDays: "B",
  climateMaritimeMixing: "B",
  climateSnowThresholdK: "B",
  climatePrecipDryAboveDeg: "B",
  climatePrecipPolarFactor: "B",
  climateSnowDensityRatio: "B",
  climateSnowBandDustingM: "B",
  climateSnowBandAnkleM: "B",
  climateSnowBandKneeM: "B",
  climateSnowBandDeepM: "B",
  climateSnowPerennialMaxMm: "B",
  climateWalkbackWindowDays: "B",
  climateWalkbackMaxDays: "B",
  thermalWetHeatLossFactor: "B",
  thermalWaterNeutralK: "B",
  thermalInsensibleShare: "B",
  thermalTissueCloMin: "B",
  thermalHerdWPerKg075: "B",
  thermalHerdMaintenance: "B",
  employmentShiftEffort: "B",
  fireBurnRatePerMin: "B",
  fireFlameTemperatureK: "B",
  fireIgnitionWaterLatentHeatJPerKg: "B",
  fireIgnitionMaxManualDryingK: "B",
  fireTickIntervalSeconds: "B",
  fireRadiantJoulesPerTick: "B",
  fireCrossBoundaryFraction: "B",
  fireFlameTemperatureIncompleteK: "B",
  firePowerPerKgW: "B",
  fireFlameBaseK: "B",
  fireFlameKPerMJkg: "B",
  fireIncompleteTemperatureFactor: "B",
  fireLightCleanFloor: "B",
  fireLightSootyFloor: "B",
  fireLightFullSizeFraction: "B",
  fireDraughtBanked: "B",
  fireAshChokeStartShare: "B",
  fireAshChokeFullShare: "B",
  fireAshChokedDraught: "B",
  fireAshHeapKg: "B",
  fireAshAlkaliMaterial: "B",
  fireBurnerDefaultMaxPowerW: "B",
  fireBurnerDefaultCapacityKg: "B",
  fireFlammableIgnitesAt: "B",
  fireFlammableFlashEnergy: "B",
  fireFlammableCapAt: "B",
  fireWorkedFlameMJPerKg: "B",
  fireAirCompleteAirShare: "B",
  fireAirSmotherAirShare: "B",
  fireAirFlamingCompleteness: "B",
  thermalHeatWorkReducingBelow: "B",
  thermalEvaporationEfficiency: "B",
  thermalEvaporationSeepLPerHourPerL: "B",
  cordageTenacityMPaPerToughness: "B",
  cordageUnevenLoadKg: "B",
  cordageChafePerUse: "B",
  cordageRotPerWetDay: "B",
  cordageMinHangM: "B",
  cordageFallFactor: "B",
  metabolismLeadDustDose: "B",
  metabolismLeadSkinDosePerL: "B",
  craftingGlueDampRh: "B",
  craftingGlueLitresPerJoint: "B",
  structureWeatherDaysToWorn: "B",
  structurePaintCoatThicknessM: "B",
  structureCoatThinM: "B",
  facesDipThicknessM: "B",
  facesCrazeMismatch: "B",
  facesCrawlDirt: "B",
  facesHoldsWaterBelow: "B",
  facesAromaRetained: "B",
  facesWallGiveDays: "B",
  facesWallSpentPerFill: "B",
  facesWashClears: "B",
  facesFilterLPerHourPerL: "B",
  facesHoldsLiquidBelowSharePerHour: "B",
  flawsLeakCrackLPerHour: "B",
  flawsLeakHoledLPerHour: "B",
  flawsLeakDregsL: "B",
  impactFractureShare: "B",
  impactReferenceVolumeM3: "B",
  impactDropHeightM: "B",
  impactRingsAboveHardness: "B",
  impactShockStrain: "B",
  impactShockConductivityRef: "B",
  impactShockWallS: "B",
  greenLeatherAt: "B",
  greenBoneDryAt: "B",
  greenSlumpWetting: "B",
  fireLiningWearPerHour: "B",
  fireLiningBurntBelow: "B",
  greenJoinMismatch: "B",
  mouldMisrunKcm: "B",
  mouldSandEffusivity: "B",
  mouldBlowWetness: "B",
  mouldBlowBurnJ: "B",
  mouldRammedWetness: "B",
  mouldPressNPerKg: "B",
  mouldOverpressExponent: "B",
  fireAirAchPerOpening: "B",
  fireAirAchInterior: "B",
  fireAirAchLeak: "B",
  fireChamberLeakShare: "B",
  fireExhaustLitresPerKg: "B",
  fireExhaustSmokeLitresPerKg: "B",
  fireExhaustSmokeMaterial: "B",
  fireExhaustCarbonDioxideMaterial: "B",
  respirationContaminantBurdenPerBreath: "B",
  waterColumnWadeM: "B",
  waterColumnMinBandM: "B",
  waterColumnDarkBandM: "B",
  waterColumnMaxDarkBands: "B",
  atmosphereBreathableAirShare: "B",
  atmosphereStandardK: "B",
  atmosphereStandingRebuildS: "B",
  atmosphereNoticeableFraction: "B",
  magicCastSecondsDefault: "B",
  magicCostDefault: "B",
  magicAbortCostFraction: "B",
  magicDepthCapacityLow: "B",
  magicDepthCapacityMid: "B",
  magicDepthCapacityHigh: "B",
  magicRecoveryPerMinBase: "B",
  magicRechargeKJPerManaPt: "B",
  magicRefreshPatternPerManaPt: "B",
  magicChargeKJPerCostPt: "B",
  magicWasteHeatFraction: "B",
  magicHeatPumpCarnotFraction: "B",
  magicChargeDecayPerGameSec: "B",
  magicChargeStandbyWatts: "B",
  magicAttentionFloor: "B",
  magicPatternRotPerGameSec: "B",
  magicRecoverySatiationCost: "B",
  magicRecoveryHydrationCost: "B",
  magicSerenityFactorLow: "B",
  magicSerenityFactorMid: "B",
  magicSerenityFactorHigh: "B",
  magicComposureBaseLow: "B",
  magicComposureBaseMid: "B",
  magicComposureBaseHigh: "B",
  magicComposureFloorFactor: "B",
  magicPotencyCompetenceFactor: "B",
  magicOverchannelSeverityPerDeficit: "B",
  magicOverchannelClearThreshold: "B",
  magicDreadDecayPerSec: "B",
  magicGlowlightLumens: "B",
  magicConjureWaterLitres: "B",
  instrumentWearPerReading: "B",
  craftingBrokenThreshold: "B",
  craftingBrokenDeliveryFloor: "B",
  craftingWearWeaponPerStrike: "B",
  craftingWearArmorPerBlow: "B",
  craftingKeennessWearPerUse: "B",
  craftingKeennessDeliveryFloor: "B",
  craftingKeennessSharpenDurationMs: "B",
  craftingSalvageRate: "B",
  craftingJointSlackThreshold: "B",
  craftingJointSlackSharePerHour: "B",
  craftingJointFailedSharePerHour: "B",
  craftingGreenWearFactor: "B",
  woodSeasonedThreshold: "B",
  craftingRefireHeatK: "B",
  lampCrackedGlassFlux: "B",
  caskDryOutDays: "B",
  chairBareFrameRest: "B",
  craftingRepairCostFactor: "B",
  craftingRepairBrokenFactor: "B",
  craftingRepairMetalHeatK: "B",
  craftingRepairPatchKg: "B",
  craftingIceKg: "B",
  craftingProportionTolerance: "B",
  craftingProportionMinScale: "B",
  nutritionServingLitres: "B",
  eatingPortionKg: "B",
  eatingTasteKg: "B",
  eatingScaldingK: "B",
  eatingStoneColdK: "B",
  eatingSoreTongueS: "B",
  bodySweatSaltPerL: "B",
  eatingMealMinS: "B",
  eatingMealMaxS: "B",
  wikiRenderSnippetDepth: "B",
  wikiRenderMaxSnippets: "B",
  wikiRenderMaxComponents: "B",
  wikiRenderComponentTimeoutMs: "B",
  wikiRenderMaxOutputChars: "B",
  waterRainRateMmPerHour: "B",
  waterStormRateMmPerHour: "B",
  waterSnowRateMmPerHour: "B",
  waterRunoffCoefficient: "B",
  waterBaseflowWindowDays: "B",
  waterSnowLapseRateKPerKm: "B",
  waterSnowMeltMmPerKPerDay: "B",
  waterNavigableMinFlowM3S: "B",
  waterNavigableMinWidthM: "B",
  waterPumpEfficiency: "B",
  waterTurbineEfficiency: "B",
  waterFreezeK: "B",
  waterFouledAt: "B",
  textilesCloReferenceSurfaceM2: "B",
  textilesCloDefaultCoveredFraction: "B",
  textilesCloEnclosedAir: "B",
  textilesCloAbsorptionReference: "B",
  textilesFitLoosenessCloPenalty: "B",
  textilesWindproofWeight: "B",
  textilesFitTightnessBurden: "B",
  textilesFitTightnessWear: "B",
  textilesFitRefuseAbove: "B",
  textilesFitStretchWornFraction: "B",
  textilesFitSockTakeUpPerKg: "B",
  equipBaseMs: "B",
  equipMsPerKg: "B",
  textilesDyeWashLoss: "B",
  textilesDyeBondLoss: "B",
  textilesDyeLegibleAt: "B",
  textilesWashShrinkAboveK: "B",
  textilesWashHotShrink: "B",
  textilesWashFeltShrink: "B",
  textilesWashBleedFraction: "B",
  textilesWashRotDose: "B",
  bodyLeanGainPerHour: "B",
  bodyLeanDetrainDays: "B",
  bodyLeanCatabolismPerDay: "B",
  bodyProteinPerLeanPct: "B",
  bodyProteinTurnoverPerDay: "B",
  bodyOverloadFraction: "B",
  bodyPeakWPerKg: "B",
  bodyWindGainPerHour: "B",
  bodyWindHalfLifeDays: "B",
  bodyWindSustainGain: "B",
  bodyWindFloorFraction: "B",
  bodyVitaminCDrainDays: "B",
  bodyToleranceGainPerGram: "B",
  bodyToleranceHalfLifeDays: "B",
  bodyMassPerFleshPct: "B",
  bodyMassPerLeanPct: "B",
  bodyReliefMode: "B",
  bodyReliefBladderL: "B",
  bodyReliefBowelKg: "B",
  bodyReliefKidneyShare: "B",
  bodyReliefAsleepFactor: "B",
  bodyReliefAlcoholLPerGram: "B",
  bodyReliefCaffeineLPerPoint: "B",
  bodyReliefCouldPct: "B",
  bodyReliefNeedPct: "B",
  bodyReliefNowPct: "B",
  bodyReliefHoldH: "B",
  bodyReliefPotLitres: "B",
  exertionBaseSustainableW: "B",
  exertionJoulesPerEndurancePct: "B",
  exertionTraverseNominalS: "B",
  exertionWalkW: "B",
  exertionLoadPowerPerRatio: "B",
  exertionSuppressedPowerPerBand: "B",
  exertionPaceFloorPct: "B",
  exertionFreshPct: "B",
  sleepWakeNameDb: "B",
  sleepShiverRest: "B",
  sleepLosingRest: "B",
  sleepSweatRest: "B",
  sleepOverheatingRest: "B",
  sleepNightSec: "B",
  sleepBlipSec: "B",
  sleepNightFloorPct: "B",
  sleepNightBloodFrac: "B",
  sleepGoodNight: "B",
  sleepFairNight: "B",
  sleepSweatLoadPerH: "B",
  sleepBedShare: "B",
  sleepRigidComfort: "B",
  sleepHeavyWornKg: "B",
  sleepHeavyComfort: "B",
  sleepWetComfort: "B",
  sleepDrainPctPerH: "B",
  sleepActiveFactor: "B",
  sleepRestFactor: "B",
  sleepRefillPctPerH: "B",
  sleepReferenceQuality: "B",
  sleepDrowsyPct: "B",
  sleepWearyPct: "B",
  sleepExhaustedPct: "B",
  sleepWearyRecovery: "B",
  sleepExhaustedRecovery: "B",
  mindRecoveryPctPerH: "B",
  mindUnsettledPct: "B",
  mindFrayedPct: "B",
  mindRaggedPct: "B",
  mindBandHysteresisPct: "B",
  mindJoltStartPct: "B",
  mindJoltFrightPct: "B",
  mindJoltShockPct: "B",
  mindBoldSpread: "B",
  mindCompanyPctPerH: "B",
  mindCompanySec: "B",
  mindSociabilitySpread: "B",
  mindAfterglowPctPerH: "B",
  mindAfterglowSec: "B",
  mindReliefPerGram: "B",
  mindDrunkBac: "B",
  mindDrunkRecovery: "B",
  mindHungryRecovery: "B",
  mindStarvingRecovery: "B",
  mindSoreRecovery: "B",
  mindHurtingRecovery: "B",
  mindAgonyRecovery: "B",
  mindShiverRecovery: "B",
  mindFilthRecovery: "B",
  mindUrgeNeedRecovery: "B",
  mindUrgeNowRecovery: "B",
  mindEdgeUnsettled: "B",
  mindEdgeFrayed: "B",
  mindEdgeRagged: "B",
  mindManaUnsettled: "B",
  mindManaFrayed: "B",
  mindManaRagged: "B",
  mindLongActSec: "B",
  mindFaintSec: "B",
  mindSleepFactor: "B",
  mindOverheatRecovery: "B",
  mindReliefNoneBac: "B",
  mindHabituationRecoverySec: "B",
  mindCompanionRegard: "B",
  mindStretchFrayed: "B",
  mindStretchRagged: "B",
  exertionExhaustionFloorPct: "B",
  exertionEfficiency: "B",
  exertionCombatExchangeW: "B",
  exertionCombatExchangeS: "B",
  pumpWearPerStroke: "B",
  pumpReferenceToughness: "B",
  pumpElasticityWearRelief: "B",
  pumpWearPerRunningHour: "B",
  pumpHandFloorW: "B",
  pumpCrewDuty: "B",
  cleanlinessBandMarkedAt: "B",
  cleanlinessBandSoiledAt: "B",
  cleanlinessBandFilthyAt: "B",
  cleanlinessTrafficTrackIn: "B",
  cleanlinessDoffTransfer: "B",
  fireFlueSootFraction: "B",
  fireFlueIgnitesAtKg: "B",
  cleanlinessPestsDebrisAt: "B",
  cleanlinessPestsRatePerHour: "B",
  kitchenSurfaceInoculum: "B",
  cleanlinessAshTemplate: "B",
  cleanlinessSootTemplate: "B",
  cleanlinessSootPerUnitKg: "B",
  potashLyeWeakFromKgPerL: "B",
  potashLyeSoapFromKgPerL: "B",
  potashLyeStrongFromKgPerL: "B",
  potashLyeHardnessWastePerDgh: "B",
  // Water supply: the outlet's head, the storey's height and the default
  // pipe are physics and an authoring default — the code's (B).
  plumbingDefaultRun: "B",
  waterWeakHeadM: "B",
  waterWeakDrawL: "B",
  waterMainPressureHeadM: "B",
  constructionStoreyHeightM: "B",
  // Moderation (moderation-go-live): every dial is the code's (B) — the
  // Prime Minister's `config`; `mod dial` moves the automod dials only
  // inside `moderation.automod.bounds`, and logs it.
  moderationRealmOrganization: "B",
  moderationConductPath: "B",
  moderationHoldBackstop: "B",
  moderationSentenceOver: "B",
  moderationCiteWindow: "B",
  moderationDefaultMute: "B",
  moderationDefaultBan: "B",
  moderationDefaultNetwork: "B",
  moderationDefaultInspect: "B",
  moderationReportEvidenceLines: "B",
  moderationAutomodFloodBurst: "B",
  moderationAutomodFloodPerMinute: "B",
  moderationAutomodNewAccountBurst: "B",
  moderationAutomodNewAccountPerMinute: "B",
  moderationAutomodNewAccountWindow: "B",
  moderationAutomodRepeats: "B",
  moderationAutomodWindow: "B",
  moderationAutomodSlowHold: "B",
  moderationAutomodBreakerNodePerMinute: "B",
  moderationAutomodBreakerNewAccountsPerMinute: "B",
  moderationAutomodBreakerMode: "B",
  moderationAutomodHostFilterFlags: "B",
  moderationAutomodBounds: "B",
  moderationTwitchModCacheS: "B",
  moderationTestClockOffset: "B",
  courtJuryTenure: "B",
  archiveCopyHour: "B",
  rebootQuietHour: "B",
  versionPhase: "B",
};

export type AppSettingKey =
  (typeof AppSettingKeys)[keyof typeof AppSettingKeys];

export class AppSettings extends Document {
  static collectionName = Collections.AppSettings;
  static fieldMeta: FieldMeta = {
    values: { persistent: true },
  };

  /**
   * The open key/value bag — the ONLY persistent field, forever. An
   * unmarshalled plain object: `Record<string,string>` round-trips through
   * Mongo natively (no `fieldMarshallers` entry).
   */
  values: Record<string, string> = {};

  /**
   * The in-memory singleton, warmed once at boot by {@link warm}. Held here
   * (not on `AppApi`) so the Api stays a stateless façade and the cache
   * lives with the record.
   */
  private static _cached: AppSettings | null = null;

  /**
   * Load the seeded singleton row into the cache (or an empty instance if
   * nothing has been seeded/set yet). Does NOT seed values — that is
   * the platform pack's job (`PackApi.install`), which runs earlier in the boot sequence.
   * Called once from `AppBootstrap`.
   *
   * @internal the callable door is `AppApi.setting`; the warm is
   * `AppBootstrap`'s, at step zero. Not author surface.
   *
   * ⚠ **Deliberately NOT on `WarmedIndex`.** This caches ONE ROW, not a
   * key→value index — there is a single `app_settings` document and the
   * "index" would have exactly one entry under a constant key. Forcing
   * the shape would cost a real indirection to buy a false uniformity.
   */
  static async warm(): Promise<AppSettings> {
    const rows = await AppSettings.find({});
    AppSettings._cached = rows[0] ?? new AppSettings();
    return AppSettings._cached;
  }

  /**
   * The warmed singleton. Throws loudly if read before boot warmed it — a
   * boot-ordering bug, never a silent `undefined` into a sync consumer.
   *
   * @internal the callable door is `AppApi.setting`.
   */
  static getCached(): AppSettings {
    if (!AppSettings._cached) {
      throw new Error(
        "AppSettings.getCached: cache not warmed — AppSettings.warm() must " +
          "run at boot (AppBootstrap) before any consumer reads a setting.",
      );
    }
    return AppSettings._cached;
  }

  /** Host-internal bag accessors. External callers go through `AppApi`. */
  getValue(key: string): string | undefined {
    return this.values[key];
  }

  setValue(key: string, value: string): void {
    this.values[key] = value;
  }

  /** A snapshot copy of the whole bag (for the `config` listing). */
  getValues(): Record<string, string> {
    return { ...this.values };
  }

  /**
   * Test seam — drop the cache so each test warms a fresh instance.
   *
   * @internal — a test seam: a suite warms a fresh instance.
   */
  static _resetForTesting(): void {
    SecurityApi.assertTestOnly("AppSettings._resetForTesting");
    AppSettings._cached = null;
  }
}
