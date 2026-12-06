// RenownLogic — the hot-reloadable logic singleton behind RenownApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import RenownEvent from '../../../lib/standing/RenownEvent';
import type {
  RenownEventFields,
  RenownScope,
} from '../../../lib/standing/RenownEvent';
import RenownStanding, {
  COMPACT_WIDE,
} from '../../../lib/standing/RenownStanding';
import {
  Band,
  DEFAULT_BAND_THRESHOLDS,
  type BandName,
  type BandThreshold,
} from '../../../lib/standing/Band';
import { AppApi } from '../../../api/app';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { SoulApi } from '../../../api/soul';
import { WorldClockApi } from '../../../api/worldclock';
import { EventApi } from '../../../api/event';
import type { Subscription } from '../../../api/event';
import { ScheduleApi } from '../../../api/schedule';
import type { ScheduleHandle } from '../../../api/schedule';
import { StuffApi } from '../../../api/stuff';
import { AddressApi } from '../../../api/address';
import { GroupApi } from '../../../api/group';
import { ReactionApi } from '../../../api/reaction';
import { ReactionFiredEvent } from '../../../lib/events/ReactionFiredEvent';
import type { ReactionFiredPayload } from '../../../lib/events/ReactionFiredEvent';
import { CommReceivedEvent } from '../../../lib/events/CommReceivedEvent';
import type { CommReceivedPayload } from '../../../lib/events/CommReceivedEvent';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type { GroupRef } from '../../../lib/social/GroupProvider';
import { PersistApi } from '../../../api/persist';
import { SubscriptionApi } from '../../../api/subscription';
import { Decay } from '../../../lib/Decay';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { AccessApi } from '../../../api/access';

const RenownApiCallers = SecurityPolicies.FromModule('/api/renown#RenownApi'
);

/**
 * The install/warm seam is also callable by the self-warming
 * `RenownStandings` singleton (the boot()-retirement shape): the tap +
 * schedule state stays HERE (hot-reload re-assertion), the manifest
 * home arms it at onCreate.
 */
const RenownBootCallers = SecurityPolicies.AnyOf(
  RenownApiCallers,
  SecurityPolicies.FromTemplate('/platform/idea/standings/RenownStandings'),
);

/**
 * Recompute cadence — a code constant (cadence is *mechanism*, not a
 * legislated value, per renown-plan §6 decision 3). Cache refresh is a
 * real-time concern, so the recompute rides real-time `ScheduleApi`; the
 * decay math inside still uses game-time `at` deltas.
 */
const RENOWN_RECOMPUTE_MS = 60_000;

/** Persistence is a no-op unless Mongo is connected (tests, pre-boot). */
function active(): boolean {
  return PersistApi.isConnected();
}

/**
 * Resolve a live `stuffId` to its **durable** identity key — the
 * `templatePath` standing banks on (`/platform/agent/Avatar/<playerId>` for an avatar,
 * a real template path for an NPC). The id is dual-use: a live-resolution
 * *handle* (passed to {@link resolveScope} / `ReactionApi.actInfo` as-is) and
 * a stored aggregation *key*. Only the stored key converts; an Avatar's
 * `stuffId` is re-minted on re-clone (reboot / relog), so keying storage on
 * it silently resets standing. Falls back to the raw id when no template
 * stamp resolves (an un-templated subject, or one already gone) — never
 * drops a signal.
 */
function durableKey(stuffId: string): string {
  return StuffApi.findById(stuffId)?.getIdentityPath() ?? stuffId;
}

/**
 * Append one raw, scope-tagged signal row. The value-function is NOT
 * applied here — the row stores the pre-valence signal; scoring happens
 * only at recompute. `at` defaults to the game-time witness so callers
 * never re-derive game-time.
 *
 * A module-private free function rather than an intra-singleton self-call,
 * which the call-security gate would deny (the caller would be
 * `RenownLogic`, not the `RenownApi` the gate allows).
 */
async function appendImpl(fields: RenownEventFields): Promise<void> {
  if (!active()) return;
  const ev = new RenownEvent();
  ev.subject = fields.subject;
  ev.source = fields.source;
  ev.kind = fields.kind ?? 'reaction';
  ev.signal = fields.signal ?? {};
  ev.locality = fields.locality ?? null;
  ev.groups = fields.groups ?? [];
  ev.at = fields.at ?? WorldClockApi.getNow().rawValue();
  ev.realAt = fields.realAt ?? Date.now();
  await ev.save();
  // AFTER the write: a consumer that recomputes must not read a
  // ledger that has not been written yet.
  markDirty(ev.subject);
  SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: ev.subject });
}

/**
 * Scope containment — does this event count toward `scope`? `null` =
 * Compact-wide (every event); a `Group` ref matches the `groups`
 * axis; a locality prefix matches the exact or any nested `locality`.
 * The single definition the raw reader and (later) the recompute share.
 */
function inScope(ev: RenownEvent, scope: RenownScope): boolean {
  if (scope === null) return true;
  if (ev.groups.includes(scope)) return true;
  if (ev.locality === scope) return true;
  if (ev.locality !== null && ev.locality.startsWith(scope + '/')) return true;
  return false;
}

/**
 * Resolve the two scope axes for a fired reaction at ingestion:
 *   - **locality** — for a `location:<stuffId>` reaction, the address
 *     prefix the covering `Locality` claims (or `null` = global); for a
 *     channel reaction, `null`.
 *   - **groups** — the objective `Group`s the signal occurred within: a
 *     channel reaction's own `groupRef`, plus the managed `Group`s the
 *     reactor & subject share.
 *
 * Every leg degrades to empty/`null` when its registry is absent (tests,
 * pre-boot) — scope tagging is best-effort and never blocks the append.
 */
async function resolveScope(
  sourceId: string,
  subjectId: string,
  scope: string
): Promise<{ locality: string | null; groups: GroupRef[] }> {
  const groups = new Set<GroupRef>();

  // A channel act carries its objective group directly.
  if (scope.startsWith('channel:')) {
    groups.add(scope.slice('channel:'.length) as GroupRef);
  }
  // The managed circles the source & subject share.
  try {
    for (const g of await GroupApi.sharedManagedGroups(sourceId, subjectId)) {
      groups.add(g);
    }
  } catch {
    /* group registry absent — no group scope */
  }

  // The locality covering a room-scoped act.
  let locality: string | null = null;
  if (scope.startsWith('location:')) {
    const loc = StuffApi.findById(scope.slice('location:'.length));
    if (loc) {
      try {
        const covered = await AddressApi.resolveLocalityFor(
          loc as Stuff & Container
        );
        locality = covered ? covered.getAddress() : null;
      } catch {
        locality = null;
      }
    }
  }

  return { locality, groups: [...groups] };
}

/**
 * Map a fired reaction into a renown signal row and append it. The RAW
 * emote + tags are stored verbatim (scored only at recompute); the scope
 * axes are resolved by {@link resolveScope}; `at` defaults to the
 * game-time witness inside {@link appendImpl}.
 */
async function appendFromReaction(p: ReactionFiredPayload): Promise<void> {
  const { locality, groups } = await resolveScope(
    p.reactorId,
    p.subjectId,
    p.scope
  );
  await appendImpl({
    // Scope resolved above with the live ids; storage keys on the durable
    // templatePath so standing survives re-clone (Phase 0).
    subject: durableKey(p.subjectId),
    source: durableKey(p.reactorId),
    kind: 'reaction',
    signal: {
      emote: p.emote,
      tags: p.tags,
      commandId: p.commandId,
      ...(p.customText !== undefined ? { customText: p.customText } : {}),
    },
    locality,
    groups,
  });
}

/** The per-`(speaker, listener)` dedup window in game-seconds (default 300). */
function receptionWindowS(): number {
  try {
    const raw = AppApi.setting(AppSettingKeys.renownReceptionWindowS);
    const n = raw ? Number(raw) : 300;
    return Number.isFinite(n) && n > 0 ? n : 300;
  } catch {
    return 300; // AppSettings not warmed (pre-boot / tests) — sane default
  }
}

/**
 * Mint a passive **reception** signal from one genuine receipt
 * (`CommReceivedEvent`, fired on the receive side *after* perception
 * filtering — so a deaf / shadowed listener never reaches here). The
 * speaker + scope are recovered from the reactable-act registry by
 * `commandId` (`ReactionApi.actInfo`); non-comm frames (`null`) and
 * self-receipt are skipped. Deduped per `(speaker, listener)` within
 * `receptionWindowS` (reward reaching new people, not repetition). `seen`
 * is the ephemeral per-singleton dedup map (`key → last game-time`).
 */
async function appendFromReception(
  p: CommReceivedPayload,
  seen: Map<string, number>
): Promise<void> {
  if (!active()) return;
  const act = ReactionApi.actInfo(p.commandId);
  if (!act) return; // not a reactable comm act (look result, system notice, …)
  // Live ids stay the resolution handles; durable templatePaths are the
  // stored keys + the dedup/self-check identity (Phase 0).
  const subjectStuffId = act.subjectId;
  const listenerStuffId = p.perceiverId;
  const subjectId = durableKey(subjectStuffId);
  const listenerId = durableKey(listenerStuffId);
  if (listenerId === subjectId) return; // you don't earn renown hearing yourself

  const windowS = receptionWindowS();
  const nowS = WorldClockApi.getNow().rawValue();
  const key = `${subjectId}|${listenerId}`;
  const last = seen.get(key);
  if (last !== undefined && nowS - last < windowS) return; // within window
  seen.set(key, nowS);

  const { locality, groups } = await resolveScope(
    listenerStuffId,
    subjectStuffId,
    act.scope
  );
  await appendImpl({
    subject: subjectId,
    source: listenerId,
    kind: 'reception',
    signal: { commandId: p.commandId },
    locality,
    groups,
    at: nowS,
  });
}

/* ───────── the pass: who changed (db-performance D4) ───────── */

/**
 * ⭐ The subjects whose ledger rows changed since the last pass — `null` =
 * everything, what a fresh module holds, so the first pass after a start
 * or a hot reload is full and correct by construction. Every path that
 * writes a `RenownEvent` marks its subject AFTER the write (the append,
 * the seed); a pass takes the set before its first await.
 */
let dirty: Set<string> | null = null;
/** What the last pass scored with (D6): a change forces a full pass. */
let lastFingerprint: string | null = null;
/** Rows per `saveMany`. */
const STANDING_WRITE_CHUNK = 500;

/** Mark `subject` for the next pass (a no-op while a full pass is owed). */
function markDirty(subject: string): void {
  dirty?.add(subject);
}

/* ───────── value-function scoring (applied only at recompute) ───────── */

interface ValueFunction {
  esteemHalfLife: number;
  notorietyHalfLife: number;
  contextMult: Record<string, number>;
  qualityWeight: number;
  receptionValence: number;
}

/**
 * Read the legislated *scalar* value-function params (governance-owned
 * AppSettings). Per-emote **valence is NOT here** — it lives on the emote
 * (`Emote.valence`, read via {@link loadEmoteValences}); these are the
 * dials that genuinely belong in central config (decay, context, quality).
 */
let vfMemo: { raw: string; vf: ValueFunction } | null = null;

function loadValueFunction(): ValueFunction {
  // ⭐ Memoized on the raw settings: a read decays a standing with these
  // half-lives (D5), so the function is read per standing read, and a
  // JSON parse per read would be the cost the cache exists to remove.
  const raw = [
    AppSettingKeys.renownDecayHalfLives,
    AppSettingKeys.renownQualityWeight,
    AppSettingKeys.renownReceptionValence,
    AppSettingKeys.renownContextMultipliers,
  ]
    .map((k) => AppApi.setting(k) ?? '')
    .join('\u0000');
  if (vfMemo?.raw === raw) return vfMemo.vf;
  const vf = parseValueFunction();
  vfMemo = { raw, vf };
  return vf;
}

function parseValueFunction(): ValueFunction {
  const json = <T>(key: string, fallback: T): T => {
    const raw = AppApi.setting(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };
  const halfLives = json<{ esteem?: number; notoriety?: number }>(
    AppSettingKeys.renownDecayHalfLives,
    {}
  );
  const qwRaw = AppApi.setting(AppSettingKeys.renownQualityWeight);
  const qw = qwRaw ? Number(qwRaw) : 1;
  const rvRaw = AppApi.setting(AppSettingKeys.renownReceptionValence);
  const rv = rvRaw ? Number(rvRaw) : 0;
  return {
    esteemHalfLife: halfLives.esteem ?? Infinity,
    notorietyHalfLife: halfLives.notoriety ?? Infinity,
    contextMult: json<Record<string, number>>(
      AppSettingKeys.renownContextMultipliers,
      {}
    ),
    qualityWeight: Number.isFinite(qw) ? qw : 1,
    receptionValence: Number.isFinite(rv) ? rv : 0,
  };
}

/**
 * The verb → signed-valence map from the emote catalogue — the polity's
 * declared value *per emote*. Read once per recompute via `SoulApi.all()`.
 */
async function loadEmoteValences(): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  for (const emote of await SoulApi.all()) map.set(emote.verb, emote.valence);
  return map;
}

/** The emote verb a reaction signal carries (the valence key). */
function signalEmote(ev: RenownEvent): string {
  const e = (ev.signal as { emote?: unknown }).emote;
  return typeof e === 'string' ? e : '';
}

/** The tags carried by a reaction signal (the context keys). */
function signalTags(ev: RenownEvent): string[] {
  const t = (ev.signal as { tags?: unknown }).tags;
  return Array.isArray(t) ? (t as string[]) : [];
}


/** Product of the context multipliers a signal's tags match (default 1). */
function contextOf(ev: RenownEvent, vf: ValueFunction): number {
  let context = 1;
  for (const t of signalTags(ev)) {
    const c = vf.contextMult[t];
    if (c !== undefined) context *= c;
  }
  return context;
}

/** The three terms a renown figure is built from, at one instant (D5). */
interface RenownSums {
  /** Σ positive valence × decay (esteem half-life) × context. */
  esteem: number;
  /** Σ negative valence × decay (notoriety half-life) × context (≤ 0). */
  notoriety: number;
  /** Σ reception decay (esteem half-life) × context — before its log. */
  reception: number;
}

/**
 * The sums over a scope-slice of events, decayed to `nowS`. Two channels:
 *   - **reactions** sum LINEARLY — signed emote valence × signed-decay
 *     (esteem half-life positive, notoriety negative) × context;
 *   - **receptions** (passively being heard) accumulate a decayed,
 *     context-weighted count, which {@link combine} log-saturates.
 */
function scoreEvents(
  events: RenownEvent[],
  nowS: number,
  vf: ValueFunction,
  emoteValences: Map<string, number>
): RenownSums {
  let esteem = 0;
  let notoriety = 0;
  let reception = 0;
  for (const ev of events) {
    if (ev.kind === 'reception') {
      reception +=
        Decay.byHalfLife(Math.max(0, nowS - ev.at), vf.esteemHalfLife) *
        contextOf(ev, vf);
      continue;
    }
    const valence = emoteValences.get(signalEmote(ev)) ?? 0;
    if (valence === 0) continue;
    if (valence > 0) {
      esteem += valence * Decay.byHalfLife(Math.max(0, nowS - ev.at), vf.esteemHalfLife) * contextOf(ev, vf);
    } else {
      notoriety += valence * Decay.byHalfLife(Math.max(0, nowS - ev.at), vf.notorietyHalfLife) * contextOf(ev, vf);
    }
  }
  return { esteem, notoriety, reception };
}

/**
 * ⭐ The ONE definition of the figure (D5): the sums carried forward
 * `ageS` game-seconds — each channel decays by its own half-life, and a
 * decayed sum is the sum of the decayed terms, so this equals scoring the
 * events afresh at the later instant — then `receptionValence × ln(1 + Σ)`
 * (the first public messages matter far more than the thousandth), scaled
 * by the quality weight. The pass calls it at age 0 for the stored
 * `value`; a read calls it at the read's age.
 */
function combine(sums: RenownSums, ageS: number, vf: ValueFunction): number {
  const de = Decay.byHalfLife(Math.max(0, ageS), vf.esteemHalfLife);
  const dn = Decay.byHalfLife(Math.max(0, ageS), vf.notorietyHalfLife);
  const reception = vf.receptionValence * Math.log(1 + sums.reception * de);
  return (sums.esteem * de + sums.notoriety * dn + reception) * vf.qualityWeight;
}

/**
 * ⭐⭐ **Seed a subject's standing to an asserted band** — the dossier's
 * renown channel, and the one that had to earn its place.
 *
 * **The doctrine, precisely.** *"Measure, don't assign — renown is an
 * output you observe, never an input you set"* forbids writing the
 * **figure**. It does not forbid authoring the **events** the figure
 * derives from, which is the dossier's founding move everywhere else
 * (seed evidence, not a stat). So this appends `reception` rows — the
 * ordinary passive being-heard signal — until the CURRENT value function
 * derives the asserted band, and never touches a standing row directly.
 *
 * ⚠⚠ **And the fold is why this is not just an append.**
 * `RenownApi.renownOf` reads a warmed map off the **materialized**
 * `renown` collection, not off `renown_events`. Seeding the log moves
 * nothing until a recompute folds it — and a bare restart re-warms from
 * a collection the seeding never wrote. That trap cost a whole test-drive
 * once. So seeding schedules the fold, debounced: 33 characters seeding
 * at boot produce ONE recompute, not 33.
 *
 * ⚠ The search runs against the live value function and emote valences,
 * so it cannot be a table — the same reason competence seeding searches
 * the estimator rather than tabulating it.
 */
const SEED_RENOWN_CAP = 200;

/** Debounce so a boot's worth of seeding folds once. */
const SEED_FOLD_DELAY_MS = 1_000;
let pendingSeedFold: ScheduleHandle | null = null;

function scheduleSeedFold(): void {
  if (pendingSeedFold) ScheduleApi.cancel(pendingSeedFold);
  pendingSeedFold = ScheduleApi.schedule(SEED_FOLD_DELAY_MS, () => {
    pendingSeedFold = null;
    void recomputeImpl().catch((err) =>
      console.error('RenownLogic: seed fold failed', err)
    );
  });
}

/** The band cutoffs from AppSettings, or the built-in fallback. */
function seedBandThresholds(): readonly BandThreshold[] {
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

async function seedToImpl(
  subjectId: string,
  scope: RenownScope,
  band: BandName
): Promise<number> {
  if (!active() || !subjectId) return 0;
  const vf = loadValueFunction();
  const valences = await loadEmoteValences();
  const thresholds = seedBandThresholds();
  const nowS = WorldClockApi.getNow().rawValue();

  // Existing evidence counts — a seeded history is added to a lived one,
  // never a replacement, and re-seeding a subject who already reads at
  // the band writes nothing.
  const existing = (await RenownEvent.find<RenownEvent>({
    subject: subjectId,
  })).filter((e) => inScope(e, scope));
  const rows = [...existing];
  const reached = (): boolean =>
    Band.fromScalar(combine(scoreEvents(rows, nowS, vf, valences), 0, vf), thresholds).name ===
    band;
  if (reached()) return 0;

  let written = 0;
  for (let i = 0; i < SEED_RENOWN_CAP && !reached(); i++) {
    const ev = new RenownEvent();
    ev.subject = subjectId;
    // ⭐ The source is the subject's own scope rather than a person: an
    // authored reputation is not somebody in particular having heard of
    // you, it is the world having done so.
    ev.source = scope ?? COMPACT_WIDE;
    ev.kind = 'reception';
    ev.signal = { seeded: true };
    ev.locality = scope;
    ev.groups = [];
    ev.at = nowS;
    ev.realAt = Date.now();
    rows.push(ev);
    written++;
  }
  // ⚠ Only write once the search has settled — an aborted search must
  // not leave half a reputation on disk.
  if (!reached()) return 0;
  for (const ev of rows.slice(existing.length)) await ev.save();
  // AFTER the writes: the fold re-scores this subject.
  if (written) markDirty(subjectId);
  if (written) scheduleSeedFold();
  return written;
}

/** Map a query scope to its stored key (`null` → Compact-wide sentinel). */
function scopeKey(scope: RenownScope): string {
  return scope ?? COMPACT_WIDE;
}

/** What scoring reads from settings and the emote catalogue (D6). */
function fingerprint(vf: ValueFunction, valences: Map<string, number>): string {
  return JSON.stringify([vf, [...valences.entries()].sort()]);
}

/**
 * ⭐ The pass (db-performance D4): re-score the subjects whose events
 * changed since the last one — all of them on the first pass after a
 * start, on a changed value function or emote valence, or when `full` is
 * asked — per scope (the scope set per subject derives from its own
 * events: {Compact-wide} ∪ its groups ∪ its localities), write their
 * standings in ONE chunked `saveMany` keyed on `{subject, scope}`, and put
 * each into the read index. Reads ONLY the renown log + AppSettings +
 * the emote catalogue — never the belief store. An idle world's pass makes
 * no round trip; decay between passes is the read's (D5). A failed pass
 * puts its subjects back.
 */
async function recomputeImpl(opts: { full?: boolean } = {}): Promise<void> {
  if (!active()) return;
  const vf = loadValueFunction();
  const emoteValences = await loadEmoteValences();
  const fp = fingerprint(vf, emoteValences);
  if (opts.full || fp !== lastFingerprint) dirty = null;
  const taken = dirty;
  dirty = new Set();
  if (taken !== null && taken.size === 0) return;
  try {
    const nowS = WorldClockApi.getNow().rawValue();
    const realNow = Date.now();

    const all =
      taken === null
        ? await RenownEvent.find({})
        : await RenownEvent.find({ subject: { $in: [...taken] } });
    const bySubject = new Map<string, RenownEvent[]>();
    for (const ev of all) {
      const list = bySubject.get(ev.subject);
      if (list) list.push(ev);
      else bySubject.set(ev.subject, [ev]);
    }

    const rows: RenownStanding[] = [];
    for (const [subject, events] of bySubject) {
      const scopes = new Set<RenownScope>([null]);
      for (const ev of events) {
        for (const g of ev.groups) scopes.add(g);
        if (ev.locality !== null) scopes.add(ev.locality);
      }
      for (const scope of scopes) {
        const sums = scoreEvents(events.filter((e) => inScope(e, scope)), nowS, vf, emoteValences);
        const row = new RenownStanding();
        row.subject = subject;
        row.scope = scopeKey(scope);
        row.value = combine(sums, 0, vf);
        row.esteem = sums.esteem;
        row.notoriety = sums.notoriety;
        row.reception = sums.reception;
        row.recomputedAt = nowS;
        row.recomputedRealAt = realNow;
        rows.push(row);
      }
    }
    const writes = await Promise.all(rows.map((r) => r.toBatchWrite({ key: ['subject', 'scope'] })));
    for (let i = 0; i < writes.length; i += STANDING_WRITE_CHUNK) {
      await PersistApi.saveMany(RenownStanding.collectionName, writes.slice(i, i + STANDING_WRITE_CHUNK));
    }
    for (const row of rows) row.remember();
    lastFingerprint = fp;
  } catch (err) {
    if (taken === null) dirty = null;
    else for (const sub of taken) markDirty(sub);
    throw err;
  }
}

/**
 * Sync read off the warmed standing index, **preserving absence**:
 * `undefined` when the scope was never materialized, a number when it
 * was — including a materialized `0`. The figure is carried forward to
 * NOW from the pass's instant through {@link combine} (D5), so it equals
 * what a pass at this instant would store; a point without its sums reads
 * its flat value.
 *
 * ⭐ The distinction already exists in the cache and was being thrown
 * away one line before it left: a scope with no row has no point, and
 * `renownOfImpl`'s `?? 0` collapses "measured and found neutral" into
 * "never measured". Nothing here is invented — the fact simply survives
 * the return.
 */
function measuredRenownOfImpl(
  subjectId: string,
  scope: RenownScope
): number | undefined {
  const p = RenownStanding.cached().get(RenownStanding.key(subjectId, scopeKey(scope)));
  if (!p) return undefined;
  if (p.at === undefined || p.esteem === undefined || p.notoriety === undefined || p.reception === undefined) {
    return p.value;
  }
  const vf = loadValueFunction();
  return combine(
    { esteem: p.esteem, notoriety: p.notoriety, reception: p.reception },
    WorldClockApi.getNow().rawValue() - p.at,
    vf,
  );
}

/** Sync read off the warmed standing cache; neutral 0 for a missing scope. */
function renownOfImpl(subjectId: string, scope: RenownScope): number {
  return measuredRenownOfImpl(subjectId, scope) ?? 0;
}

/**
 * RenownLogic — the hot-reloadable logic singleton behind
 * {@link RenownApi}.
 *
 * Lives at `/platform/idea/api/renown` (a stateless `Stuff` singleton, no backing
 * `Template`); `RenownApi`'s public statics forward here via
 * `StuffApi.singletonSync`. The dumb-store / smart-consumer framing lives
 * on the Api face.
 *
 * Internal sub-logic (the `active` check, the append builder, and the
 * scope-containment predicate) lives in module-private free functions, so
 * there are no intra-singleton `this.x()` calls to trip the gate. Each
 * public method carries the `FromModule` gate.
 *
 * @internal
 */
@Unshadowable
export class RenownLogic extends ApiLogic {
  /**
   * The reaction ingestion subscription — retained so a re-install is a
   * no-op. Transient instance state on the singleton (not persisted); a
   * fresh singleton (post-HMR or post-`clearAll`) re-installs cleanly.
   */
  private reactionSub: Subscription<ReactionFiredPayload> | null = null;

  /** The comm-act reception subscription — retained so re-install is a no-op. */
  private receptionSub: Subscription<CommReceivedPayload> | null = null;

  /**
   * Ephemeral per-`(speaker, listener)` dedup map (`key → last game-time
   * seconds`) — the reception rate-limiter. Transient instance state; a
   * fresh singleton (post-HMR / post-clearAll) starts empty.
   */
  private receptionSeen = new Map<string, number>();

  /** The recurring recompute handle — retained so re-install is a no-op. */
  private recomputeHandle: ScheduleHandle | null = null;
  /** The scheduled pass in flight, if any — a fire while it runs is skipped. */
  private recomputing: Promise<void> | null = null;

  /**
   * Install the reaction → renown ingestion tap (idempotent). Subscribes
   * to `ReactionFiredEvent` and appends a scope-tagged `RenownEvent` per
   * fired reaction. Armed by `RenownStandings.warm` (the manifest onCreate).
   *
   * The sibling *regard* update is deliberately NOT installed here — a
   * reaction has no principled signed regard delta without the
   * value-function (which renown applies at recompute, but regard has no
   * recompute), so reaction→regard is left to a belief-side build. The
   * renown recompute never reads belief regardless.
   */
  @CallSecurity(RenownBootCallers)
  public installReactionTap(): void {
    if (this.reactionSub) return;
    // Lock the receive side to renown: a reaction signal carries reactor +
    // subject ids, so an open-subscribe bus would let any mudlib snoop who
    // reacts to whom. (`RenownLogic` is the in-module class, so a hot-reload
    // re-asserts with the reloaded class.)
    EventApi.restrictSubscribe(ReactionFiredEvent.KIND, RenownLogic);
    this.reactionSub = EventApi.on<ReactionFiredPayload>(
      ReactionFiredEvent.KIND,
      (p) => {
        void appendFromReaction(p).catch((err) =>
          console.error('RenownLogic: reaction signal append failed', err)
        );
      }
    );
  }

  /** See {@link RenownApi.append}. */
  @CallSecurity(RenownApiCallers)
  public async append(fields: RenownEventFields): Promise<void> {
    return appendImpl(fields);
  }

  /**
   * Install the comm-reception → renown tap (idempotent). Subscribes to
   * `CommReceivedEvent` (fired on the receive side, per genuine receipt)
   * and mints a small, rate-limited engagement signal for the speaker
   * (passive "being heard"). Sibling to the reaction tap; called at boot.
   */
  @CallSecurity(RenownBootCallers)
  public installReceptionTap(): void {
    if (this.receptionSub) return;
    // Lock the receive side to renown: a reception signal reveals which
    // listener heard which act, so an open-subscribe bus would be a
    // who-heard-what snooping channel (broadcast reaches subscribers who
    // weren't even present). Receive-gate it to the sole consumer.
    EventApi.restrictSubscribe(CommReceivedEvent.KIND, RenownLogic);
    const seen = this.receptionSeen;
    this.receptionSub = EventApi.on<CommReceivedPayload>(
      CommReceivedEvent.KIND,
      (p) => {
        void appendFromReception(p, seen).catch((err) =>
          console.error('RenownLogic: reception signal append failed', err)
        );
      }
    );
  }

  /**
   * Self-register the real-time recompute schedule (idempotent). Each
   * fire re-scores all standings off the log. Cancellable via the retained
   * `ScheduleHandle`. Renown owns its own cadence — no `WorldClockRegistry`
   * coupling (decision 3).
   */
  @CallSecurity(RenownBootCallers)
  public installRecomputeSchedule(): void {
    if (this.recomputeHandle) return;
    this.recomputeHandle = ScheduleApi.recurring(RENOWN_RECOMPUTE_MS, () => {
      // ⚠ One pass at a time. The scheduler does not wait on a promise, and
      // a pass is a round-trip per subject: on a slow link one ran past the
      // interval, the next started beside it, and the passes stacked until
      // they held the whole Mongo pool — every login queued behind them for
      // over five minutes (the ceramics drive, run 32). A fire that finds a
      // pass still running is skipped; the next one picks up its work.
      if (this.recomputing) return;
      this.recomputing = recomputeImpl()
        .catch((err) => console.error('RenownLogic: scheduled recompute failed', err))
        .finally(() => {
          this.recomputing = null;
        });
    });
  }

  /** See {@link RenownApi.recompute}. */
  @CallSecurity(RenownApiCallers)
  public async recompute(opts?: { full?: boolean }): Promise<void> {
    return recomputeImpl(opts);
  }

  /** See {@link RenownApi.seedTo}. */
  @CallSecurity(RenownApiCallers)
  public async seedTo(
    subjectId: string,
    scope: RenownScope,
    band: BandName
  ): Promise<number> {
    return seedToImpl(subjectId, scope, band);
  }

  /** See {@link RenownApi.renownOf}. */
  @CallSecurity(RenownApiCallers)
  public renownOf(subjectId: string, scope: RenownScope = null): number {
    // A person's renown is shown by their `privacy.renown` (D8).
    AccessApi.requireShown(subjectId, 'renown');
    return renownOfImpl(subjectId, scope);
  }

  /** See {@link RenownApi.measuredRenownOf}. */
  @CallSecurity(RenownApiCallers)
  public measuredRenownOf(
    subjectId: string,
    scope: RenownScope = null
  ): number | undefined {
    AccessApi.requireShown(subjectId, 'renown');
    return measuredRenownOfImpl(subjectId, scope);
  }

  /**
   * Raw, scope-filtered log reader. Returns the subject's signal rows that
   * fall within `scope` (default: Compact-wide). The unscored
   * substrate read — the recompute scores; consumers read the aggregate.
   * See {@link RenownApi.eventsFor}.
   */
  @CallSecurity(RenownApiCallers)
  public async eventsFor(
    subjectId: string,
    scope: RenownScope = null
  ): Promise<RenownEvent[]> {
    if (!active()) return [];
    // A subject's log is theirs (privacy-holes D6); the card reads the band.
    AccessApi.requireReader([subjectId], 'standing-not-yours');
    const all = await RenownEvent.find({ subject: subjectId });
    return all.filter((ev) => inScope(ev, scope));
  }
}
