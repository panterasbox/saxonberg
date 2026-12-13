// ConsumerLogic — the hot-reloadable logic singleton behind StandingApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import ParticipationEvent from '../../../lib/standing/ParticipationEvent';
import type { ParticipationEventFields } from '../../../lib/standing/ParticipationEvent';
import ParticipationStanding, {
  PARTICIPATION_GRANT,
  PARTICIPATION_WIDE,
} from '../../../lib/standing/ParticipationStanding';
import {
  Band,
  DEFAULT_BAND_THRESHOLDS,
} from '../../../lib/standing/Band';
import type { BandThreshold } from '../../../lib/standing/Band';
import { InfluenceStanding } from '../../../lib/standing/InfluenceStanding';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { WorldClockApi } from '../../../api/worldclock';
import { RenownApi } from '../../../api/renown';
import { EventApi } from '../../../api/event';
import { ScheduleApi } from '../../../api/schedule';
import type { ScheduleHandle } from '../../../api/schedule';
import { PersistApi } from '../../../api/persist';
import { CommandDispatchedEvent } from '../../../lib/events/CommandDispatchedEvent';
import { SubscriptionApi } from '../../../api/subscription';
import { Decay } from '../../../lib/Decay';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { AccessApi } from '../../../api/access';

/** The facade every Play read and write forwards through: `StandingApi` (ConsumerApi was folded into it). */
const StandingApiCallers = SecurityPolicies.FromModule('/api/standing#StandingApi');

/**
 * ⭐ The consumer grant's constant (floor D29): one per account, undecayed.
 * A grant row contributes exactly this much, however long ago it was made.
 */
const GRANT_WEIGHT = 1;

/**
 * The install/warm seam is also callable by the self-warming
 * `ParticipationStandings` singleton (the boot()-retirement shape): the tap +
 * schedule state stays HERE (hot-reload re-assertion), the manifest
 * home arms it at onCreate.
 */
const ConsumerBootCallers = SecurityPolicies.AnyOf(
  StandingApiCallers,
  SecurityPolicies.FromTemplate('/platform/idea/standings/ParticipationStandings'),
);

/**
 * Recompute cadence — a code constant (cadence is *mechanism*, not a
 * legislated value; mirrors renown decision 3). Cache refresh rides
 * real-time `ScheduleApi`; the decay math inside also uses real time (the
 * participation divergence — it measures a human showing up).
 */
const CONSUMER_RECOMPUTE_MS = 60_000;

/**
 * ⭐ The subjects whose ledger rows changed since the last pass
 * (db-performance D4). `null` means EVERYTHING — what a fresh module holds,
 * so the first pass after a start or a hot reload is a full one and
 * correct by construction: there is no cursor to persist and no margin to
 * get wrong. Every append that writes a row marks its subject AFTER the
 * write; a pass takes the set before its first await.
 */
let dirty: Set<string> | null = null;
/** What the last pass scored with (D6): a change forces a full pass. */
let lastFingerprint: string | null = null;
/** Rows per `saveMany` (the pass chunks its batch). */
const STANDING_WRITE_CHUNK = 500;

/** Mark `subject` for the next pass (a no-op while a full pass is owed). */
function markDirty(subject: string): void {
  dirty?.add(subject);
}

/** What scoring reads from settings — participation's figure is one decay. */
function fingerprint(): string {
  return String(decayHalfLifeS());
}

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function active(): boolean {
  return PersistApi.isConnected();
}

/** Read a numeric AppSetting with a pre-boot/tests fallback. */
function settingNumber(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    const n = raw ? Number(raw) : fallback;
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

/** The active-bucket width in MILLISECONDS (real time). Default 10 min. */
function bucketMs(): number {
  return settingNumber(AppSettingKeys.participationBucketSeconds, 600) * 1000;
}

/** The real-time bucket key a wall-clock instant lands in. */
function bucketOf(realAtMs: number): number {
  return Math.floor(realAtMs / bucketMs());
}

/** The real-time decay half-life in SECONDS. Default 14 days. */
function decayHalfLifeS(): number {
  return settingNumber(AppSettingKeys.participationDecayHalfLife, 1_209_600);
}

/** The band cutoffs from AppSettings, or the built-in fallback. */
function bandThresholds(): readonly BandThreshold[] {
  try {
    const raw = AppApi.setting(AppSettingKeys.influenceBandThresholds);
    if (!raw) return DEFAULT_BAND_THRESHOLDS;
    const parsed = JSON.parse(raw) as BandThreshold[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_BAND_THRESHOLDS;
  } catch {
    return DEFAULT_BAND_THRESHOLDS;
  }
}

/**
 * Append one raw active-bucket row — find-or-skip on `{subject, bucket}`
 * (the dedup that makes a bucket count once however many actions fall in
 * it). The value-function is NOT applied here; scoring happens only at
 * recompute. A module-private free function rather than an intra-singleton
 * self-call (which the gate would deny — caller would be `ConsumerLogic`,
 * not the `StandingApi` the gate allows).
 */
async function appendImpl(
  fields: ParticipationEventFields,
  creditedBucket: Map<string, number>,
): Promise<void> {
  if (!active()) return;
  const realAt = fields.realAt ?? Date.now();
  const bucket = bucketOf(realAt);
  // ⭐ The last bucket each subject was credited in (db-performance H1):
  // a burst of commands in one bucket reads the ledger once, not once a
  // command. Set only once the row is known to exist.
  if (creditedBucket.get(fields.subject) === bucket) return;
  const existing = await ParticipationEvent.find({
    subject: fields.subject,
    bucket,
  });
  if (existing.length > 0) {
    creditedBucket.set(fields.subject, bucket);
    return; // already credited this bucket
  }
  const ev = new ParticipationEvent();
  ev.subject = fields.subject;
  ev.bucket = bucket;
  ev.kind = fields.kind ?? 'command';
  ev.at = fields.at ?? WorldClockApi.getNow().rawValue();
  ev.realAt = realAt;
  await ev.save();
  creditedBucket.set(ev.subject, bucket);
  // AFTER the write, never before: a pass must not score a ledger that has
  // not been written yet.
  markDirty(ev.subject);
  SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: ev.subject });
}

/**
 * ⭐ Grants and re-grants run one at a time (floor D29): two bodies of one
 * account entering together must not both find no grant and both write
 * one, and a designation that moves the grant must not race the grant it
 * moves. A chain, not a lock — the consumer log's own queue.
 */
let grantQueue: Promise<unknown> = Promise.resolve();

/** Run `task` after every grant act queued before it. */
function queued<T>(task: () => Promise<T>): Promise<T> {
  const run = grantQueue.then(task, task);
  grantQueue = run.catch(() => undefined);
  return run;
}

/**
 * ⭐ The consumer grant (floor D29): one `grant` row per ACCOUNT, on its
 * Compact character's subject, written once — `false` when the account
 * already has one (a second character, a re-entry). Written through the
 * participation log itself, the same ledger the tally reads, and scored at
 * once so the first read after arrival already counts it.
 */
async function grantImpl(subject: string, account: string): Promise<boolean> {
  if (!active()) return false;
  return queued(async () => {
    const [existing] = await ParticipationEvent.find({ kind: 'grant', account });
    if (existing) return false;
    const ev = new ParticipationEvent();
    ev.subject = subject;
    ev.kind = 'grant';
    ev.account = account;
    ev.at = WorldClockApi.getNow().rawValue();
    ev.realAt = Date.now();
    await ev.save();
    markDirty(subject);
    await recomputeImpl();
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject });
    return true;
  });
}

/**
 * ⭐ The grant follows the account's Compact character (floor G22): the one
 * grant row is re-keyed to `subject`, both subjects re-scored. No grant
 * yet (an account whose character never arrived) is nothing to move.
 */
async function regrantImpl(account: string, subject: string): Promise<void> {
  if (!active()) return;
  await queued(async () => {
    const [row] = await ParticipationEvent.find({ kind: 'grant', account });
    if (!row || row.subject === subject) return;
    const was = row.subject;
    row.subject = subject;
    await row.save();
    markDirty(was);
    markDirty(subject);
    await recomputeImpl();
    for (const s of [was, subject]) SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: s });
  });
}

/**
 * Score a subject's bucket rows: the recency-decayed count of active
 * buckets (decision 5 — linear in buckets; the `× renown` product and the
 * bands already dampen grind, so per-faucet saturation is deferred). Decay
 * is REAL-TIME — age is `(realNowMs − ev.realAt) / 1000` seconds.
 */
function scoreEvents(
  events: ParticipationEvent[],
  realNowMs: number,
  halfLifeS: number
): number {
  let total = 0;
  for (const ev of events) {
    if (ev.kind === 'grant') continue; // the grant is its own term, undecayed
    total += Decay.byHalfLife(Math.max(0, (realNowMs - ev.realAt) / 1000), halfLifeS);
  }
  return total;
}

/**
 * ⭐ The pass (db-performance D4): re-score the subjects whose rows changed
 * since the last one — all of them on the first pass after a start, when
 * the value function changed, or when `full` is asked — and write their
 * standings in ONE `saveMany` (chunked), keyed on `{subject, scope}`, then
 * put each into the read index. **An idle world's pass makes no round
 * trip at all**: nothing changed, nothing is read, nothing written. Decay
 * between passes is the READ's (`participationOfImpl`), so a subject
 * nobody touches needs no pass for its standing to fall (D5). A pass that
 * fails puts its subjects back for the next.
 */
async function recomputeImpl(opts: { full?: boolean } = {}): Promise<void> {
  if (!active()) return;
  const fp = fingerprint();
  if (opts.full || fp !== lastFingerprint) dirty = null;
  const taken = dirty;
  dirty = new Set();
  if (taken !== null && taken.size === 0) return;
  try {
    const halfLifeS = decayHalfLifeS();
    const nowS = WorldClockApi.getNow().rawValue();
    const realNow = Date.now();

    const events =
      taken === null
        ? await ParticipationEvent.find({})
        : await ParticipationEvent.find({ subject: { $in: [...taken] } });
    const bySubject = new Map<string, ParticipationEvent[]>();
    for (const ev of events) {
      const list = bySubject.get(ev.subject);
      if (list) list.push(ev);
      else bySubject.set(ev.subject, [ev]);
    }

    // ⭐ Who this pass scores: whoever has rows, and whoever was marked
    // or still reads a figure with none left (a grant moved away, a log
    // emptied) — so a figure with no rows behind it is written down to
    // zero, never left standing in the index.
    const cached = ParticipationStanding.cached();
    const subjects = new Set(bySubject.keys());
    if (taken !== null) for (const sub of taken) subjects.add(sub);
    else for (const key of cached.keys()) subjects.add(key.slice(0, key.lastIndexOf('|')));

    const rows: ParticipationStanding[] = [];
    for (const subject of subjects) {
      const list = bySubject.get(subject) ?? [];
      const played = list.filter((ev) => ev.kind !== 'grant');
      const granted = list.length - played.length;
      const had = (scope: string): boolean =>
        (cached.get(ParticipationStanding.key(subject, scope))?.value ?? 0) !== 0;
      if (played.length > 0 || had(PARTICIPATION_WIDE)) {
        const row = new ParticipationStanding();
        row.subject = subject;
        row.scope = PARTICIPATION_WIDE;
        row.value = scoreEvents(played, realNow, halfLifeS);
        row.recomputedAt = nowS;
        row.recomputedRealAt = realNow;
        rows.push(row);
      }
      if (granted > 0 || had(PARTICIPATION_GRANT)) {
        const row = new ParticipationStanding();
        row.subject = subject;
        row.scope = PARTICIPATION_GRANT;
        row.value = granted * GRANT_WEIGHT;
        row.recomputedAt = nowS;
        row.recomputedRealAt = realNow;
        rows.push(row);
      }
    }
    const writes = await Promise.all(rows.map((r) => r.toBatchWrite({ key: ['subject', 'scope'] })));
    for (let i = 0; i < writes.length; i += STANDING_WRITE_CHUNK) {
      await PersistApi.saveMany(
        ParticipationStanding.collectionName,
        writes.slice(i, i + STANDING_WRITE_CHUNK),
      );
    }
    for (const row of rows) row.remember();
    lastFingerprint = fp;
  } catch (err) {
    // Put the work back: a full pass stays owed; a dirty one re-marks.
    if (taken === null) dirty = null;
    else for (const sub of taken) markDirty(sub);
    throw err;
  }
}

/**
 * Sync read off the warmed standing index, decayed to NOW (D5): the stored
 * figure was computed at its row's instant, and one exponential carries
 * it forward — exactly what a pass at this instant would store, to
 * floating-point rounding. Neutral 0 for a missing subject; a point with
 * no instant reads flat.
 */
function participationOfImpl(subjectId: string): number {
  const p = ParticipationStanding.cached().get(
    ParticipationStanding.key(subjectId, PARTICIPATION_WIDE)
  );
  if (!p) return 0;
  if (p.at === undefined) return p.value;
  return p.value * Decay.byHalfLife(Math.max(0, (Date.now() - p.at) / 1000), decayHalfLifeS());
}

/**
 * The subject's consumer grant (floor D29): a constant per grant row, read
 * flat — a grant never decays. Neutral 0 for a subject with none.
 */
function grantOfImpl(subjectId: string): number {
  return ParticipationStanding.cached().get(
    ParticipationStanding.key(subjectId, PARTICIPATION_GRANT)
  )?.value ?? 0;
}

/**
 * The consumer-stock projection: `grant + max(0, renownOf) ×
 * participationOf` (floor D28), banded. The `max(0, …)` clamp is **load-bearing** (register D5 — net
 * notoriety disenfranchises, never anti-enfranchises), not a tuning
 * choice. Both inputs are sync cached reads, so this is a pure
 * derive-on-read with no third stored source of truth.
 */
function standingOfImpl(subjectId: string): InfluenceStanding {
  // ⭐ Renown is read as the world here (D98): standing is gated by its own
  // `privacy.standing` (the caller asked `requireShown`), and a person who
  // shows standing but keeps renown private must not have the standing read
  // refused through its input. Only the scalar leaves the closure.
  const quality = Math.max(0, AccessApi.asWorld('standing', () => RenownApi.renownOf(subjectId)));
  const quantity = participationOfImpl(subjectId);
  const scalar = grantOfImpl(subjectId) + quality * quantity;
  return new InfluenceStanding(
    subjectId,
    'consumer',
    scalar,
    Band.fromScalar(scalar, bandThresholds())
  );
}

/**
 * ConsumerLogic — the hot-reloadable logic singleton behind
 * {@link StandingApi}.
 *
 * Lives at `/platform/idea/api/consumer` (a stateless `Stuff` singleton, no backing
 * `Template`); `StandingApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Owns the participation log (the append-only
 * bucket log + the rebuildable standing), the consumer grant, AND the
 * consumer projection (`grant + max(0, renownOf) × participationOf`); reads
 * `RenownApi` as a shared input, never owning renown.
 *
 * ⭐ No faucet runs from play any more (floor D28): nothing taps a command
 * into a bucket. The log's writers are the grant (once per account, at its
 * first character's first arrival) and `append` (the test harness).
 *
 * Internal sub-logic lives in module-private free functions, so there are
 * no intra-singleton `this.x()` calls to trip the gate. Each public method
 * carries the `FromModule` gate.
 *
 * @internal
 */
@Unshadowable
export class ConsumerLogic extends ApiLogic {
  /**
   * ⭐ Subject → the last bucket it is known to have a row in
   * (db-performance H1): a burst of commands in one bucket reads the
   * ledger once. Instance state, so a hot reload or a fresh singleton
   * starts empty and pays one read a subject.
   */
  private creditedBucket = new Map<string, number>();

  /** The recurring recompute handle — retained so re-install is a no-op. */
  private recomputeHandle: ScheduleHandle | null = null;
  /** The scheduled pass in flight, if any — a fire while it runs is skipped. */
  private recomputing: Promise<void> | null = null;

  /**
   * ⭐ Keep `CommandDispatchedEvent`'s receive side locked (floor D35). The
   * participation tap that listened here is gone (floor D28: acting in the
   * world mints no standing), but the event still fires on every player
   * command — private ones too — and one subscriber still needs it: a
   * settling ship counts the acts of the people aboard her. So the lock
   * stays, claimed at boot as before: this class holds the claim (it no
   * longer listens) so no other class can take the event, and the ship is
   * admitted once her class is loaded — a DYNAMIC import, because a static
   * one pulls her module graph (her warren) in mid-evaluation of the warren
   * base. Called at `ParticipationStandings.warm`; idempotent, and a hot
   * reload re-asserts with the reloaded class.
   */
  @CallSecurity(ConsumerBootCallers)
  public lockDispatchEvent(): void {
    EventApi.restrictSubscribe(CommandDispatchedEvent.KIND, ConsumerLogic);
    void import('../Ship')
      .then(({ default: Ship }) =>
        EventApi.restrictSubscribe(CommandDispatchedEvent.KIND, ConsumerLogic, Ship),
      )
      .catch((err) => console.warn('the settling-ship subscriber was not allowed:', err));
  }

  /** See {@link StandingApi.append}. */
  @CallSecurity(StandingApiCallers)
  public async append(fields: ParticipationEventFields): Promise<void> {
    return appendImpl(fields, this.creditedBucket);
  }

  /** See {@link StandingApi.grant}. */
  @CallSecurity(StandingApiCallers)
  public async grant(subject: string, account: string): Promise<boolean> {
    return grantImpl(subject, account);
  }

  /** See {@link StandingApi.regrant}. */
  @CallSecurity(StandingApiCallers)
  public async regrant(account: string, subject: string): Promise<void> {
    return regrantImpl(account, subject);
  }

  /**
   * Self-register the real-time recompute schedule (idempotent). Each fire
   * re-scores the subjects that changed (all of them on the first fire).
   * Cancellable via the retained `ScheduleHandle`.
   */
  @CallSecurity(ConsumerBootCallers)
  public installRecomputeSchedule(): void {
    if (this.recomputeHandle) return;
    this.recomputeHandle = ScheduleApi.recurring(CONSUMER_RECOMPUTE_MS, () => {
      // ⚠ One pass at a time. The scheduler does not wait on a promise, and
      // a pass is a round-trip per subject: on a slow link one ran past the
      // interval, the next started beside it, and the passes stacked until
      // they held the whole Mongo pool — every login queued behind them for
      // over five minutes (the ceramics drive, run 32). A fire that finds a
      // pass still running is skipped; the next one picks up its work.
      if (this.recomputing) return;
      this.recomputing = recomputeImpl()
        .catch((err) => console.error('ConsumerLogic: scheduled recompute failed', err))
        .finally(() => {
          this.recomputing = null;
        });
    });
  }

  /** See {@link StandingApi.recompute}. */
  @CallSecurity(StandingApiCallers)
  public async recompute(opts?: { full?: boolean }): Promise<void> {
    return recomputeImpl(opts);
  }

  /** See {@link StandingApi.participationOf}. */
  @CallSecurity(StandingApiCallers)
  public participationOf(subjectId: string): number {
    return participationOfImpl(subjectId);
  }

  /** See {@link StandingApi.standingOf}. */
  @CallSecurity(StandingApiCallers)
  public standingOf(subjectId: string): InfluenceStanding {
    // A person's standing is shown by their `privacy.standing` (D8).
    AccessApi.requireShown(subjectId, 'standing');
    return standingOfImpl(subjectId);
  }

  /** See {@link StandingApi.eventsFor}. */
  @CallSecurity(StandingApiCallers)
  public async eventsFor(subjectId: string): Promise<ParticipationEvent[]> {
    if (!active()) return [];
    // A subject's log is theirs (privacy-holes D6); `score` reads the digest.
    AccessApi.requireReader([subjectId], 'standing-not-yours');
    return ParticipationEvent.find({ subject: subjectId });
  }
}
