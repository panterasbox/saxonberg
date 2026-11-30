/**
 * ModerationRegistry — the moderation subsystem's live state
 * (moderation-go-live N8, D3).
 *
 * The record (`moderation_events`) is the truth; this is the cache over it
 * and the few pieces of state that are not records at all:
 *
 *   - **active sanctions per subject** (`account:<userId>`, `guest:<id>`,
 *     `twitch:<id>` …), warmed on use — when one of the account's bodies
 *     enters, or an external chatter first speaks — and rewritten by every
 *     act and amendment. Nothing is scheduled to lift anything: a
 *     `Sanction` is evaluated against the clock at every read;
 *   - **node modes** — a place or channel put in emote-only or slowed (the
 *     record's `mode` rows), loaded once on first use and rewritten by
 *     every mode act or amendment; and, for a slow mode, **when each
 *     person last spoke there** (not a record: the wait is seconds long);
 *   - **the next entry number**, seeded from the record's highest `n`;
 *   - **automod's working state** (W6, D16) — not records either, all
 *     seconds-to-minutes long: a refill bucket per person per node, the
 *     lines each person said lately (for repeats), the times a node was
 *     spoken in and which first-hour accounts spoke there (the circuit
 *     breaker), the host filter's recent refusals per person, the one-line
 *     pass a released line runs on, and which trips are being written;
 *     plus the dials a seat tuned (`tune` rows, loaded with the modes);
 *   - **the host's filter**, read once from the operator's file;
 *   - **the relay's chatters and mods** (W8, D10) — the unlinked chatters
 *     heard, login → platform id, so a seat can name one; and whether a
 *     seat's linked Twitch account moderates a channel, as Helix last said
 *     (kept `moderation.twitch.modCacheS`);
 *   - **the moderation clock's offset** — zero in play; the test world's
 *     sanction clock moves it so a ten-minute mute can be seen to end (and
 *     keeps it in the setting `moderation.testClockOffset`, read back here
 *     after a restart — a test world only).
 *
 * Created lazily by `ModerationLogic` (`StuffApi.singletonSync`) — no boot
 * entry. Every method is gated to the logic singleton; the facade is
 * `ModerationApi`. The `ReactionRegistry` shape.
 */

import { Idea } from '../../lib/stuff/Idea';
import type { VetoResult } from '../../lib/errors';
import type { EvictionContext } from '../../lib/stuff/Stuff';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import type { BoundaryRole } from '../../lib/security/BoundaryRole';
import type { Sanction } from '../../lib/moderation/Sanction';
import type { HostFilter } from '../../lib/moderation/HostFilter';
import type { TokenBucket } from '../../lib/moderation/TokenBucket';

const ModerationLogicCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/ModerationLogic#ModerationLogic'),
  SecurityPolicies.SelfOnly,
);

export default class ModerationRegistry extends Idea {
  /** Engine bookkeeping that happens to be Stuff-shaped. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /** A process-lifetime singleton is never culled by the self-eviction sweep. */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  /* ─── state ─── */
  private sanctions: Map<string, Sanction[]> = new Map();
  /** null until loaded from the record. */
  private modes: Sanction[] | null = null;
  /** `<mode entry>|<subject key>` → when that person last spoke under it (moderation ms). */
  private lastLines: Map<string, number> = new Map();
  private nextEntry: number | null = null;
  /** null until first read: the test world seeds it from its setting. */
  private clockOffsetMs: number | null = null;
  /** null until first use: the operator's list, read once. */
  private filter: HostFilter | null = null;
  /** `<subject>|<node>|<burst>/<perMinute>` → its refill bucket. */
  private buckets: Map<string, TokenBucket> = new Map();
  /** A named ring of timestamps (a node's lines, a person's filter refusals). */
  private stampRings: Map<string, number[]> = new Map();
  /** `<subject>|<node>` → the lines said there lately. */
  private saidRings: Map<string, Array<{ at: number; text: string }>> = new Map();
  /** node key → first-hour subjects that spoke there, and when. */
  private newcomerMaps: Map<string, Map<string, number>> = new Map();
  /** Subjects whose next line passes automod once (a released line). */
  private passes: Set<string> = new Set();
  /** `<service>:<login>` → an unlinked chatter's platform id (W8). */
  private chatters: Map<string, string> = new Map();
  /** `<twitch user id>|<channel>` → whether Helix said they moderate it, and when. */
  private twitchMods: Map<string, { mod: string | false; at: number }> = new Map();
  /** `commandId` → the subject whose line it composed, for a report's evidence (D25). Bounded. */
  private speakers: Map<string, string> = new Map();
  /** Trips being written (a hold, a breaker), so one burst writes one. */
  private pending: Set<string> = new Set();
  /** null until loaded: automod dials a seat tuned, by setting key. */
  private tuned: Map<string, string> | null = null;

  /**
   * A subject's folded acts, or null when it has not been warmed (or was
   * let go: nothing of theirs was in force when it was last the oldest
   * touched — a later question warms it again). With `at`, the read
   * counts as a touch (D25).
   */
  @CallSecurity(ModerationLogicCallers)
  public sanctionsOf(subjectKey: string, at?: number): readonly Sanction[] | null {
    const list = this.sanctions.get(subjectKey) ?? null;
    if (list !== null && at !== undefined) {
      this.keepBounded(this.sanctions, subjectKey, list, (l) => !l.some((x) => x.isActiveAt(at)));
    }
    return list;
  }

  /** Replace a subject's cached acts (a warm, or the rewrite after an act), at `at`. */
  @CallSecurity(ModerationLogicCallers)
  public setSanctions(subjectKey: string, list: readonly Sanction[], at: number): void {
    this.keepBounded(this.sanctions, subjectKey, [...list], (l) => !l.some((x) => x.isActiveAt(at)));
  }

  /** The node modes, or null when they have not been loaded. */
  @CallSecurity(ModerationLogicCallers)
  public nodeModes(): readonly Sanction[] | null {
    return this.modes;
  }

  /** Replace the node modes (the load, or the rewrite after a mode act). */
  @CallSecurity(ModerationLogicCallers)
  public setNodeModes(list: readonly Sanction[]): void {
    this.modes = [...list];
  }

  /** When `subjectKey` last spoke under slow mode `entry`, or null. */
  @CallSecurity(ModerationLogicCallers)
  public lastLineUnder(entry: number, subjectKey: string): number | null {
    return this.lastLines.get(`${entry}|${subjectKey}`) ?? null;
  }

  /** Note that `subjectKey` spoke under slow mode `entry` at `at`. */
  @CallSecurity(ModerationLogicCallers)
  public noteLineUnder(entry: number, subjectKey: string, at: number): void {
    // A slow mode's wait is at most an hour: a line older than that holds nobody.
    this.keepBounded(this.lastLines, `${entry}|${subjectKey}`, at, (last) => at - last > SLOW_MAX_MS);
  }

  /** Has the entry counter been seeded from the record? */
  @CallSecurity(ModerationLogicCallers)
  public isEntrySeeded(): boolean {
    return this.nextEntry !== null;
  }

  /** Seed the counter: the next entry follows `highest`. */
  @CallSecurity(ModerationLogicCallers)
  public seedEntries(highest: number): void {
    const next = Math.max(0, Math.trunc(highest)) + 1;
    if (this.nextEntry === null || next > this.nextEntry) this.nextEntry = next;
  }

  /**
   * Take the next entry number. ⚠ Throws when unseeded — the logic seeds
   * from the record first, and a number handed out before that could
   * collide with one already written.
   */
  @CallSecurity(ModerationLogicCallers)
  public claimEntry(): number {
    if (this.nextEntry === null) {
      throw new Error('ModerationRegistry.claimEntry: the entry counter is not seeded from the record');
    }
    return this.nextEntry++;
  }

  /** The moderation clock's offset from the wall clock, in ms — null until it is first read. */
  @CallSecurity(ModerationLogicCallers)
  public getClockOffset(): number | null {
    return this.clockOffsetMs;
  }

  @CallSecurity(ModerationLogicCallers)
  public setClockOffset(ms: number): void {
    this.clockOffsetMs = Math.trunc(ms);
  }

  /** The host's filter, or null before it is read. */
  @CallSecurity(ModerationLogicCallers)
  public hostFilter(): HostFilter | null {
    return this.filter;
  }

  @CallSecurity(ModerationLogicCallers)
  public setHostFilter(filter: HostFilter): void {
    this.filter = filter;
  }

  /** The bucket under `key`, made by `make` the first time; a full bucket idle elsewhere is let go (D25). */
  @CallSecurity(ModerationLogicCallers)
  public bucket(key: string, make: () => TokenBucket, at: number): TokenBucket {
    const b = this.buckets.get(key) ?? make();
    this.keepBounded(this.buckets, key, b, (x) => x.isFull(at));
    return b;
  }

  /**
   * The timestamp ring under `key` (the logic prunes and pushes it). A
   * ring with nothing since `since` (the counting window's start) is let
   * go when it is the oldest touched (D25).
   */
  @CallSecurity(ModerationLogicCallers)
  public stamps(key: string, since: number): number[] {
    const ring = this.stampRings.get(key) ?? [];
    this.keepBounded(this.stampRings, key, ring, (r) => r.length === 0 || r[r.length - 1]! < since);
    return ring;
  }

  /** The lines a person said lately at a node (the logic prunes and pushes it); let go as `stamps`. */
  @CallSecurity(ModerationLogicCallers)
  public said(key: string, since: number): Array<{ at: number; text: string }> {
    const ring = this.saidRings.get(key) ?? [];
    this.keepBounded(this.saidRings, key, ring, (r) => r.length === 0 || r[r.length - 1]!.at < since);
    return ring;
  }

  /** The first-hour subjects that spoke at a node lately, and when; let go as `stamps`. */
  @CallSecurity(ModerationLogicCallers)
  public newcomers(nodeKey: string, since: number): Map<string, number> {
    const m = this.newcomerMaps.get(nodeKey) ?? new Map<string, number>();
    this.keepBounded(this.newcomerMaps, nodeKey, m, (x) => ![...x.values()].some((seen) => seen >= since));
    return m;
  }

  /**
   * ⭐ How the working maps stay bounded with no sweep (D25): the key just
   * touched moves to the back of its map, and the oldest-touched few at
   * the front are let go if they are idle — a full bucket, a ring with
   * nothing in its window, a subject with nothing in force. A key in use
   * keeps moving back, so only what nobody touches reaches the front.
   */
  private keepBounded<V>(map: Map<string, V>, key: string, value: V, idle: (v: V) => boolean): void {
    map.delete(key);
    let looked = 0;
    for (const [k, v] of map) {
      if (looked++ >= TRIM_PER_TOUCH) break;
      if (idle(v)) map.delete(k);
    }
    map.set(key, value);
  }

  /** Let `subjectKey`'s next line pass automod once (a released line). */
  @CallSecurity(ModerationLogicCallers)
  public grantPass(subjectKey: string): void {
    this.passes.add(subjectKey);
  }

  /** Take the one-line pass, if there is one. */
  @CallSecurity(ModerationLogicCallers)
  public takePass(subjectKey: string): boolean {
    return this.passes.delete(subjectKey);
  }

  /** Begin writing a trip under `key`; false when one is already being written. */
  @CallSecurity(ModerationLogicCallers)
  public beginTrip(key: string): boolean {
    if (this.pending.has(key)) return false;
    this.pending.add(key);
    return true;
  }

  @CallSecurity(ModerationLogicCallers)
  public endTrip(key: string): void {
    this.pending.delete(key);
  }

  /** The tuned dials, or null before they are loaded from the record. */
  @CallSecurity(ModerationLogicCallers)
  public tunedDials(): ReadonlyMap<string, string> | null {
    return this.tuned;
  }

  @CallSecurity(ModerationLogicCallers)
  public setTunedDials(dials: ReadonlyMap<string, string>): void {
    this.tuned = new Map(dials);
  }

  /* ─── the relay (W8, D10) ─── */

  /**
   * An unlinked chatter the relay has heard, by `<service>:<login>` → their
   * platform id — how `mod mute twitch:<login>` finds someone with no account
   * here. Not a record: it is rebuilt as they speak; after a restart a
   * login resolves again once its chatter has said one line. Bounded —
   * the oldest heard is forgotten first.
   */
  @CallSecurity(ModerationLogicCallers)
  public noteChatter(key: string, externalId: string): void {
    this.chatters.delete(key);
    this.chatters.set(key, externalId);
    if (this.chatters.size > CHATTER_CAP) {
      const oldest = this.chatters.keys().next().value;
      if (oldest !== undefined) this.chatters.delete(oldest);
    }
  }

  /**
   * Note who composed a line automod admitted (D25) — how a report's
   * evidence tells a DM the reported person sent from one somebody else
   * did, since a delivered frame keeps no speaker. Not a record; bounded,
   * the oldest forgotten first.
   */
  @CallSecurity(ModerationLogicCallers)
  public noteSpeaker(commandId: string, subjectKey: string): void {
    this.speakers.delete(commandId);
    this.speakers.set(commandId, subjectKey);
    if (this.speakers.size > SPEAKER_CAP) {
      const oldest = this.speakers.keys().next().value;
      if (oldest !== undefined) this.speakers.delete(oldest);
    }
  }

  /** Who composed the line `commandId`, when it is still remembered. */
  @CallSecurity(ModerationLogicCallers)
  public speakerOf(commandId: string): string | null {
    return this.speakers.get(commandId) ?? null;
  }

  @CallSecurity(ModerationLogicCallers)
  public chatterId(key: string): string | null {
    return this.chatters.get(key) ?? null;
  }

  /**
   * Whether a Twitch user moderates a channel — the channel's login when
   * they do — as Helix last said (`<user id>|<channel>`), while it is
   * younger than `maxAgeMs` (`moderation.twitch.modCacheS`). Undefined
   * when not known.
   */
  @CallSecurity(ModerationLogicCallers)
  public twitchMod(key: string, at: number, maxAgeMs: number): string | false | undefined {
    const known = this.twitchMods.get(key);
    if (!known || at - known.at > maxAgeMs) return undefined;
    return known.mod;
  }

  @CallSecurity(ModerationLogicCallers)
  public noteTwitchMod(key: string, mod: string | false, at: number): void {
    this.twitchMods.set(key, { mod, at });
  }
}

/** How many unlinked chatters' logins the registry remembers. */
const CHATTER_CAP = 5000;
/** The longest a slow mode spaces one person's lines (1–3600 seconds). */
const SLOW_MAX_MS = 3600 * 1000;
/** How many of a map's oldest-touched keys each touch looks at. */
const TRIM_PER_TOUCH = 2;
/** How many lines' speakers a report's evidence can still tell apart. */
const SPEAKER_CAP = 5000;
