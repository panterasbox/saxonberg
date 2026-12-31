/**
 * BehavedMixin — the automation layer behind authored (non-player)
 * Stuff. The **first real consumer** of the shipped-but-inert activity
 * substrate (see activity.md).
 *
 * A host carries a declarative `behaviors:` data list — each entry a
 * `{ brain, trigger, config }` spec. At spawn (`onCreate`) the mixin
 * reads the list, **path-resolves each brain** (warming the hot-reload
 * registry), and **wires** each spec to its trigger:
 *
 * - **cadence** (`cadence:Ns`) → a jittered `ScheduleApi` timer so a
 *   room of NPCs never ticks in lockstep; presence-gated (skip when no
 *   player is watching — an empty bar sleeps).
 * - **witness** (`arrival`/`departure`/`emote`/`speech`) → the host's
 *   own `SensorMixin.handleMessage` perception stream. No global event
 *   is emitted or subscribed: the NPC reacts only to frames it already
 *   perceives.
 *
 * Each fire **re-resolves** the brain by path (`resolveExportSync`) and
 * calls its static `act(ctx)` — so editing a brain hot-reloads into a
 * live NPC's next action with no re-spawn. The mixin **never captures**
 * a brain reference. Live wiring (timers, the seen-set) is
 * runtime-only; `onCreate` re-installs it from the persisted
 * `behaviors:` data on every clone/reboot.
 *
 * **Slot contention** rides the shared `EngagedMixin` map: a brain
 * declares `claims` + `requiresFree`; a cadence brain yields a tick if
 * one of its `requiresFree` slots is occupied; a witness brain that
 * `claims` a slot holds it briefly via a {@link BehaviorBeat}, so the
 * cadence brain yields — "wandering stops while the NPC greets you" —
 * and resumes on its next tick once the beat completes.
 *
 * Branch-agnostic: composed on a thin `NPC` class (Character + Behaved)
 * in Wave 1, but usable on any Stuff (reactive scenery later). Verbs /
 * engagement contention only engage when the host actually composes the
 * relevant mixins (`Sensor` for witness triggers, `Engaged` for slots).
 */

import type { AbortReason, MessageFrame } from '@saxonberg/types';
import type { MixinConstructor, FieldMeta } from '../mixin';
import { Mixins } from '../mixin';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import type { Stuff, EvictionContext } from '../stuff/Stuff';
import type { VetoResult } from '../errors';
import { ExecutionContextApi } from '../../api/execution-context';
import { StuffApi } from '../../api/stuff';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { ScheduleApi, type ScheduleHandle } from '../../api/schedule';
import { SchedulerApi } from '../../api/scheduler';
import { MixinApi } from '../../api/mixin';
import { SpeciesApi } from '../../api/species';
import type { CommandContributions } from '../../api/command';
import { ReactionApi } from '../../api/reaction';
import { SoulApi } from '../../api/soul';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { SPECIES_SEED_ARCHETYPE, type ClaimSeed } from '../trait/Dispositioned';
import type { Container } from '../spatial/Container';
import type { Containable } from '../spatial/Containable';
import type { Engaged, EngagementSlot } from '../activity/Engaged';
import type Interactive from '../../platform/idea/Interactive';
import {
  type BehaviorSpec,
  type BrainContext,
  type BrainStatics,
  type DialogueOpenResult,
  type LentBehavior,
  type ParsedTrigger,
  type WitnessKind,
  WITNESS_TOPIC,
  BRAIN_EXPORT,
} from './brain';
import { BehaviorBeat, BEHAVIOR_BEAT_TYPE } from './BehaviorBeat';
import { BrainMoves } from './BrainMoves';
import type { ScriptBox as ScriptBoxClass } from '../../api/script-box'; // SPIKE
import { Urgency, URGENCY_BANDS, type TaskKind } from './Urgency';

/** Code defaults for the beat dials — identity when app-settings is unwarmed. */
const DEFAULT_BEAT_MS = 20_000;
const DEFAULT_BEAT_NIGHTLY_MS = 120_000;
const DEFAULT_BEAT_MIN_GAP_MS = 3_000;

/** SPIKE: loaded on first use, or it would import NPC while NPC is still importing this. */
let scriptBox: typeof ScriptBoxClass | null = null;

/** ± jitter applied to every cadence interval (anti-lockstep). */
const JITTER_FRACTION = 0.25;
/** How long a witness brain's slot `claims` are held (ms). */
const BEAT_MS = 2500;

/**
 * What the agent decided it is doing, and why. ⭐ Runtime only — a reboot
 * re-decides at the first beat, which is honest, and a host with no prior
 * intention narrates no switch, so a reboot produces no spurious act.
 */
export interface Intention {
  /** The winning brain's path. */
  readonly brain: string;
  /** The winning wiring's entry key (`as`, else the brain path). */
  readonly key: string;
  readonly band: string;
  /** The sentence a watcher read when this became the intention. */
  readonly because: string;
  /** `Date.now()` when it became the intention. */
  readonly since: number;
}

/** One candidate's answer, with the wiring that produced it. */
interface Candidate {
  wiring: BehaviorWiring;
  descriptor: BrainStatics;
  urgency: Urgency;
  kind: TaskKind;
}

interface BehaviorWiring {
  spec: BehaviorSpec;
  parsed: ParsedTrigger;
  /** Per-(host, spec) runtime scratch — patrol index, etc. Not persisted. */
  state: Record<string, unknown>;
  handle?: ScheduleHandle;
  live: boolean;
  /**
   * Whether this brain's cadence is ambient chatter (subject to the global
   * pacing dial) — captured once from the brain's `static ambient` at wire
   * time (a structural flag, not per-fire; the HMR per-fire re-resolve is
   * for `act`, not pacing). Absent/true = ambient; `false` = functional
   * poller (exact interval).
   */
  ambient: boolean;
  /** Who lent this wiring (a seat: `<house>#<position>`); absent = the host's own row. */
  source?: string;
  /** When a lent wiring may run; absent = always. See {@link LentBehavior}. */
  gate?: () => boolean;
}

/**
 * Public shape contributed by BehavedMixin.
 */
export interface Behaved {
  /** What this host does: its own row's behaviors, then every lent one. */
  getBehaviors(): readonly BehaviorSpec[];
  /**
   * ⭐ Wire `lent` as `source`'s behaviors on this host, replacing what
   * `source` lent before (an empty list takes it all back). Other wirings
   * — the host's own, another source's — are untouched, so their scratch
   * state and the current intention survive a hire (agent-taxonomy D7).
   */
  lendBehaviors(source: string, lent: readonly LentBehavior[]): Promise<void>;
  /**
   * ⭐ Where one of this host's brains calls it at `nowS` (`BrainStatics.callsAt`
   * — a visit window open), else `null` (persistence-model D15).
   */
  calledToAt(nowS: number): string | null;
  /**
   * ⭐ Run each wired brain's last act of a shift (`BrainStatics.endsShift`)
   * as this host, in declaration order — the shift is ending and the roster
   * has not moved it yet (culture-language W8).
   */
  runShiftEnd(): Promise<void>;
  /**
   * ⭐ Open a conversation with `player` — the NPC's OWN act (call-security
   * pass D10). Picks this host's `engage` spec whose brain exposes `open`
   * and opens it as this NPC (`runAsSelf`), so the conversation's loop and
   * every line it dispatches run as the NPC, never as the player who
   * asked. `not-conversational` when it has no such spec.
   */
  converse(
    player: Stuff,
    interactive?: Interactive,
  ): Promise<DialogueOpenResult | { ok: false; reason: 'not-conversational' }>;
  /**
   * @hook The template applier's phase-3 call for the authored
   *   `dispositions:` field. Seeds them into the trait ledger as `claim`
   *   evidence, once; the ledger's own skip-if-a-claim-exists read is
   *   what makes a re-clone safe.
   */
  seedDispositions(seeds: readonly ClaimSeed[]): Promise<void>;
  /**
   * Fire the cadence beat wired for `brainPath` NOW — the author's seam
   * (a wizard `eval`, a drive) onto the same beat the timer runs, gates
   * and all. False when no live wiring names that brain.
   */
  fireBeat(brainPath: string): Promise<boolean>;
  /** What this agent decided it is doing, and why. Null before its first beat. */
  getIntention(): Intention | null;
  /**
   * ⭐ Pull the next deliberation beat forward — because something was
   * perceived, or because somebody called. Debounced to
   * `behavior.beatMinGapMs`: a noisy room must not be an unbounded
   * deliberation loop.
   */
  requestBeat(): void;
  /**
   * ⭐⭐ Cut whatever this agent is doing that yields to `reason`, and say
   * whether anything was actually cut.
   *
   * This is the **first consumer of `interruptibleBy`** in the engine's
   * history: every engagement in the tree declared a set and nothing ever
   * read one. A beat that declares neither `called` nor `outranked`
   * genuinely cannot be interrupted by either now.
   */
  preemptFor(reason: AbortReason): boolean;
}

// mixin-order: outside BondedMixin -- canEvict, onCreate: this layer wraps the inner one's
export function BehavedMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase
) {
  class BehavedMixin extends Base implements Behaved {
    static _mixinName = 'BehavedMixin';

    /**
     * Residency veto: authored NPC cast (carrying a behavior spec) is
     * never culled — re-cloning would erase it. Falls through to `super`
     * when spec-less so other composed vetoes still apply.
     */
    public canEvict(context: EvictionContext): VetoResult {
      if (this.getBehaviors().length > 0) {
        return { ok: false, reason: 'active NPC behavior spec' };
      }
      return super.canEvict(context);
    }

    /** The declarative spec list — pure data, persisted as-is. */
    static fieldMeta: FieldMeta = {
      // ⭐ Inherited ENTRY BY ENTRY (agent-taxonomy D1): a child keeps its
      // parent's behaviors, replaces one by naming the same key — `as`,
      // else the brain path — and drops one with `{ remove, why }`.
      behaviors: {
        persistent: true,
        authorable: true,
        inherit: 'by-entry',
        entryKey: 'brain',
      },
      // ⭐ `seed: true` adds the applier's phase 3; `persistent` keeps
      // the authored value on the instance, which is what the row
      // round-trips. The two are not alternatives.
      dispositions: { persistent: true, authorable: true, seed: true, seedWhenAbsent: true },
    };
    public behaviors: BehaviorSpec[] = [];

    /**
     * An authored host's established character, as disposition `claim`
     * seeds — pure data, persisted as-is. Seeded into the trait ledger
     * once at mint (the applier's phase 3) so derive-on-read yields the host's
     * defining traits immediately, while keeping personality
     * derive-don't-track (it came from a seeded history, not a stat). The
     * behavior→trait edge this introduces is the same one the trait-aware
     * brains already establish.
     */
    public dispositions: ClaimSeed[] = [];

    // ───────── runtime-only live wiring ─────────
    private _wiring: BehaviorWiring[] = [];
    /** What each source has lent, by source — never persisted (D7). */
    private _lent: Map<string, readonly LentBehavior[]> = new Map();
    /** Players currently in the room (movement delta baseline). */
    private _seenPlayers: Set<string> = new Set();
    private _behaviorsLive = false;
    /** The ONE beat handle — per agent, not per spec. */
    private _beatHandle?: ScheduleHandle;
    private _intention: Intention | null = null;
    private _lastBeatAt = 0;
    private _beatPending = false;

    public getIntention(): Intention | null {
      return this._intention;
    }

    public async converse(
      player: Stuff,
      interactive?: Interactive,
    ): Promise<DialogueOpenResult | { ok: false; reason: 'not-conversational' }> {
      for (const spec of this.getBehaviors()) {
        if (spec.trigger !== 'engage') continue;
        const brain = this._resolveBrain(spec.brain);
        const open = brain?.open;
        if (!open) continue;
        const npc = this as unknown as Stuff;
        const config = spec.config ?? {};
        return ExecutionContextApi.runAsSelf(() => open.call(brain, { player, npc, config, interactive }), { act: true });
      }
      return { ok: false, reason: 'not-conversational' };
    }

    public getBehaviors(): readonly BehaviorSpec[] {
      // ⚠ A row with no behaviors of its own carries `null` here (the
      // cash-and-carry clerk, agent-taxonomy); every reader iterates this,
      // and since cast-in-winter every NPC is asked where it goes off shift.
      if (this._lent.size === 0) return this.behaviors ?? [];
      const out: BehaviorSpec[] = [...(this.behaviors ?? [])];
      for (const lent of this._lent.values()) for (const l of lent) out.push(l.spec);
      return out;
    }

    /** See {@link Behaved.lendBehaviors}. */
    public async lendBehaviors(source: string, lent: readonly LentBehavior[]): Promise<void> {
      const before = this._lent.get(source) ?? [];
      const same =
        before.length === lent.length &&
        before.every((b, i) => JSON.stringify(b.spec) === JSON.stringify(lent[i]!.spec));
      if (lent.length === 0) this._lent.delete(source);
      else this._lent.set(source, [...lent]);
      if (!this._behaviorsLive) return; // wired with the rest at `_wireBehaviors`
      if (same) {
        // ⭐ The same work, re-lent (every shift flip reconciles): keep the
        // wirings and their scratch state, refresh only the gates.
        const mine = this._wiring.filter((w) => w.source === source);
        mine.forEach((w, i) => (w.gate = lent[i]?.gate));
        return;
      }
      for (const w of this._wiring) {
        if (w.source !== source) continue;
        w.live = false;
        if (w.handle) {
          ScheduleApi.cancel(w.handle);
          w.handle = undefined;
        }
      }
      this._wiring = this._wiring.filter((w) => w.source !== source);
      for (const l of lent) await this._wireSpec(l.spec, source, l.gate);
      if (this._candidates().length) this._scheduleBeat();
    }

    /**
     * May this wiring run now? A lent wiring asks its gate — a read of
     * the host's own record (`isOnShiftFor`), which does not throw.
     */
    private _open(w: BehaviorWiring): boolean {
      return w.gate ? w.gate() : true;
    }

    /** See {@link Behaved.calledToAt}. */
    public calledToAt(nowS: number): string | null {
      for (const spec of this.getBehaviors()) {
        // `callsAt` is a DECLARED optional static of the brain protocol.
        const brain = this._resolveBrain(spec.brain);
        if (brain === null || brain.callsAt === undefined) continue;
        const at = brain.callsAt(spec.config ?? {}, nowS);
        if (at) return at;
      }
      return null;
    }

    /**
     * See {@link Behaved.runShiftEnd}. ⚠ Only the host itself (its
     * `endsShift`, which the employment engine alone calls); a destroyed
     * body runs no brain.
     */
    @CallSecurity(SecurityPolicies.SelfOnly)
    public async runShiftEnd(): Promise<void> {
      if (!AppApi.isWorldOpen()) return;
      if ((this as unknown as Stuff).isDestroyed()) return;
      for (const wiring of this._wiring) {
        if (!wiring.live) continue;
        // `endsShift` is a DECLARED optional member of the brain protocol.
        const brain = this._resolveBrain(wiring.spec.brain);
        const ends = brain?.endsShift;
        if (brain === null || ends === undefined) continue;
        const ctx = this._context(wiring, undefined, 'candidate');
        // A throw propagates: the roster tick reports it (`reportFailure`).
        await ExecutionContextApi.runAsSelf(() => ends.call(brain, ctx), { act: true });
      }
    }

    /**
     * See the interface: one beat, on demand, through the timer's own
     * path. ⚠ Scheduled, never inline: a beat is a ROOT of its own (the
     * cadence timer's callback runs under `ScheduleApi`'s root wrapper),
     * and a caller's context — a governed `eval`, bound to a parcel —
     * must not leak into it, or the hand's read of its outfit's roster
     * dies at the sandbox boundary. The promise still resolves when the
     * beat is done, so a caller can wait on it.
     */
    public fireBeat(brainPath: string): Promise<boolean> {
      // ⭐ By entry key first (`as`, else the brain), then by brain path,
      // so a caller can name either and the first match runs.
      const wiring =
        this._wiring.find((w) => w.live && specKeyOf(w.spec) === brainPath) ??
        this._wiring.find((w) => w.live && w.spec.brain === brainPath);
      if (!wiring) return Promise.resolve(false);
      // ⭐ A candidate brain has no beat of its own — firing it means
      // running the agent's DELIBERATION, which is the honest seam: a
      // drive that could run one candidate's act directly would be
      // testing something the world never does.
      const run =
        wiring.parsed.source === 'candidate'
          ? () => this._deliberate()
          : () => this._fireCadence(wiring);
      return new Promise<boolean>((resolve) => {
        ScheduleApi.schedule(1, () => {
          run().then(
            () => resolve(true),
            () => resolve(true)
          );
        });
      });
    }

    /**
     * ⭐ **`talk` is afforded by being a Behaved host, full stop.** It
     * used to be conditional — the per-instance hook offered `talk` only
     * when the host carried an `engage`-triggered dialogue spec, so a
     * silent NPC was not addressable. That was a second record of verb
     * affordances beside this static, and the condition is the
     * controller's job anyway: `TalkController` declines diegetically
     * when there is nothing to say, exactly as a broken tool keeps
     * affording its verb and the controller declines on the capability.
     *
     * Afford statically, decline diegetically. A verb that appears and
     * disappears with authored data is a verb the client cannot reason
     * about.
     */
    static commandContributions: CommandContributions = {
      peers: ['platform/cmd/social/speech/talk.yaml'],
    };

    // ───────── lifecycle ─────────

    public async onCreate(context?: unknown): Promise<void> {
      await super.onCreate(context);
      // Idempotent re-wire: cancel any prior wiring (CMS go-live
      // re-hydrate / re-clone) before installing fresh.
      // ⭐ The disposition SEED left this hook 2026-10-01: `dispositions`
      // is a `seed: true` field now and `seedDispositions` below is the
      // template applier's phase-3 call. What is left here is structural
      // completion — the host is not finished until its brains are wired
      // — which is the one limb that belongs at birth.
      this._teardownBehaviors();
      await this._wireBehaviors();
    }

    /**
     * Phase-3 applier for the authored `dispositions:` field — seed them
     * into the trait ledger as `claim` evidence, once.
     *
     * ⚠ **The idempotence is the LEDGER's, and it stays here.** The
     * applier decides *when* (mint only, never go-live, never restore);
     * only the ledger knows whether this history has already been
     * written, because a re-clone after a destruct is a genuinely new
     * mint. So the skip-if-any-claim-exists read below is load-bearing,
     * not belt-and-braces.
     *
     * The host-shape check is the ledger's absence, not a host
     * narrowing: every `Behaved` host can be asked to seed, and one with
     * no trait ledger has nowhere to put it.
     */
    public async seedDispositions(seeds: readonly ClaimSeed[]): Promise<void> {
      const host = this as unknown as Stuff;
      if (!MixinApi.isDispositioned(host)) return;
      if (seeds.length) {
        const existing = await host.dispositionEntries();
        // ⚠ The people's seed is not the dossier's: a species claim already
        // filed must not stop the authored history being written.
        if (!existing.some((e) => e.kind === 'claim' && e.archetype !== SPECIES_SEED_ARCHETYPE)) {
          await host.seedTraitClaims([...seeds]);
        }
      }
      // ⭐ And the people's own leaning (species D10) — every NPC person's,
      // dossier or none (`seedWhenAbsent` runs this at mint for a row that
      // authors no `dispositions:`). Once per identity: an Extra's copies
      // share one, and the read is made once per identity per process.
      await host.seedSpeciesTemperament();
    }

    public onDestruct(): void {
      this._teardownBehaviors();
      super.onDestruct();
    }

    // ───────── wiring ─────────

    private async _wireBehaviors(): Promise<void> {
      scriptBox ??= (await import('../../api/script-box')).ScriptBox; // SPIKE
      await scriptBox.warm(this as unknown as Stuff);
      this._behaviorsLive = true;
      // Seed the movement baseline so spawning doesn't "greet" everyone
      // already present.
      this._seenPlayers = new Set(
        this._currentPlayers().map((p) => p.stuffId)
      );
      for (const spec of this.behaviors ?? []) await this._wireSpec(spec);
      // ⭐ And whatever was lent before the host was wired (D7).
      for (const [source, lent] of this._lent) {
        for (const l of lent) await this._wireSpec(l.spec, source, l.gate);
      }
      // ⭐⭐ ONE beat for the whole agent, armed once, however many
      // candidates it has to choose between. This is the line that turns
      // N timers per NPC into one.
      if (this._candidates().length) this._scheduleBeat();
    }

    /** Wire ONE spec — the host's own, or one lent by `source` under `gate`. */
    private async _wireSpec(
      spec: BehaviorSpec,
      source?: string,
      gate?: () => boolean,
    ): Promise<void> {
      let parsed: ParsedTrigger;
      try {
        parsed = this._parseTrigger(spec.trigger);
      } catch (e) {
        this._warn(`bad trigger '${spec.trigger}': ${asMsg(e)}`);
        return;
      }
      // Warm the brain path (lazy reload). Unresolvable → skip the
      // spec; the NPC still runs its other behaviors.
      const warm = await StuffApi.resolveExport(spec.brain, BRAIN_EXPORT);
      if (!warm) {
        this._warn(`unresolvable brain '${spec.brain}' — skipping`);
        return;
      }
      // ⚠ A brain wired onto a host that cannot run it is a spec that
      // does nothing, forever, with nothing anywhere to say so — the
      // same shape as the five trigger-less specs `lint:idle-cadence`
      // found. Fail at wire time like a bad trigger does.
      const needs = (warm as BrainStatics).requires?.mixins ?? [];
      const missing = needs.filter(
        (m) => !MixinApi.hasMixin(this.constructor as never, m as never)
      );
      if (missing.length) {
        this._warn(
          `brain '${spec.brain}' requires ${missing.join(', ')}, which ` +
            `this host does not compose — skipping`
        );
        return;
      }
      const wiring: BehaviorWiring = {
        spec,
        parsed,
        state: {},
        live: true,
        // Structural pacing flag off the brain statics (default ambient).
        ambient: (warm as { ambient?: boolean }).ambient !== false,
        ...(source !== undefined ? { source } : {}),
        ...(gate !== undefined ? { gate } : {}),
      };
      this._wiring.push(wiring);
      if (parsed.source === 'cadence') {
        this._scheduleJittered(wiring, parsed.intervalMs);
      }
      // ⭐ A `candidate` wiring gets NO timer of its own — see below.
      // Witness wirings need no schedule — handleMessage dispatches.
    }

    private _teardownBehaviors(): void {
      if (this._beatHandle) {
        ScheduleApi.cancel(this._beatHandle);
        this._beatHandle = undefined;
      }
      this._intention = null;
      for (const w of this._wiring) {
        w.live = false;
        if (w.handle) {
          ScheduleApi.cancel(w.handle);
          w.handle = undefined;
        }
      }
      this._wiring = [];
      this._behaviorsLive = false;
    }

    // ───────── cadence ─────────

    /**
     * The global ambient-chatter pacing dial: scale the authored interval
     * and clamp it up to the anti-spam floor. Ambient cadence only — a
     * functional poller (`ambient === false`) keeps its interval exact.
     * Read per re-arm (a synchronous cached lookup) so a live
     * `config`-verb change takes effect on the next beat. Defaults are
     * identity (scale 1, no floor) so an unwarmed app-settings — unit
     * tests — leaves fast cadences untouched.
     */
    private _effectiveCadence(baseMs: number, ambient: boolean): number {
      if (!ambient) return baseMs;
      let scale = 1;
      let floor = 0;
      try {
        const s = Number(
          AppApi.setting(AppSettingKeys.behaviorAmbientCadenceScale)
        );
        if (Number.isFinite(s) && s > 0) scale = s;
        const f = Number(
          AppApi.setting(AppSettingKeys.behaviorAmbientCadenceFloorMs)
        );
        if (Number.isFinite(f) && f > 0) floor = f;
      } catch {
        // app-settings unwarmed (tests) — identity pacing.
      }
      return Math.max(floor, Math.round(baseMs * scale));
    }

    private _scheduleJittered(wiring: BehaviorWiring, baseMs: number): void {
      if (!wiring.live || !this._behaviorsLive) return;
      const base = this._effectiveCadence(baseMs, wiring.ambient);
      const jitter = 1 + (Math.random() * 2 - 1) * JITTER_FRACTION;
      const delay = Math.max(1, Math.round(base * jitter));
      wiring.handle = ScheduleApi.schedule(delay, () => {
        wiring.handle = undefined;
        if (!wiring.live || !this._behaviorsLive) return;
        void this._fireCadence(wiring);
        // Re-arm with fresh jitter (per-fire, so no lockstep).
        this._scheduleJittered(wiring, baseMs);
      });
    }

    private async _fireCadence(wiring: BehaviorWiring): Promise<void> {
      if (!this._open(wiring)) return;
      const descriptor = this._resolveBrain(wiring.spec.brain);
      if (!descriptor) return;
      if (descriptor.presenceGated !== false && !this._hasAudience()) return;
      if (this._blocked(descriptor.requiresFree)) return;
      await this._runAct(descriptor, wiring, undefined, 'cadence');
    }

    // ───────── the deliberation beat ─────────

    /** The live `candidate` wirings, in declaration order. */
    private _candidates(): BehaviorWiring[] {
      return this._wiring.filter(
        (w) => w.live && w.parsed.source === 'candidate' && this._open(w)
      );
    }

    /** One of the three beat dials, with its code default. */
    private _beatSetting(key: string, fallback: number): number {
      try {
        const v = Number(AppApi.setting(key));
        if (Number.isFinite(v) && v > 0) return v;
      } catch {
        // app-settings unwarmed (tests) — the code default.
      }
      return fallback;
    }

    /**
     * The beat period right now: the watched dial when somebody is here,
     * the nightly one when nobody is. ⭐ The ambient pacing dial still
     * applies when the agent's current intention is ambient chatter, so
     * the documented "nothing unprompted faster than the floor" budget
     * survives the move from N cadences to one beat.
     */
    private _beatPeriod(): number {
      const base = this._hasAudience()
        ? this._beatSetting(AppSettingKeys.behaviorBeatMs, DEFAULT_BEAT_MS)
        : this._beatSetting(
            AppSettingKeys.behaviorBeatNightlyMs,
            DEFAULT_BEAT_NIGHTLY_MS
          );
      const current = this._intention
        ? this._wiring.find((w) => specKeyOf(w.spec) === this._intention?.key)
        : undefined;
      return this._effectiveCadence(base, current?.ambient ?? false);
    }

    private _scheduleBeat(): void {
      if (!this._behaviorsLive) return;
      if (this._beatHandle) return;
      if (!this._hasAudience() && !this._beatsUnwatched()) return;
      const base = this._beatPeriod();
      const jitter = 1 + (Math.random() * 2 - 1) * JITTER_FRACTION;
      const delay = Math.max(1, Math.round(base * jitter));
      this._beatHandle = ScheduleApi.schedule(delay, () => {
        this._beatHandle = undefined;
        if (!this._behaviorsLive) return;
        void this._deliberate().finally(() => this._scheduleBeat());
      });
    }

    public requestBeat(): void {
      if (!this._behaviorsLive || this._beatPending) return;
      if (!this._candidates().length) return;
      const gap = this._beatSetting(
        AppSettingKeys.behaviorBeatMinGapMs,
        DEFAULT_BEAT_MIN_GAP_MS
      );
      if (Date.now() - this._lastBeatAt < gap) return;
      this._beatPending = true;
      ScheduleApi.schedule(1, () => {
        this._beatPending = false;
        if (!this._behaviorsLive) return;
        void this._deliberate();
      });
    }

    public preemptFor(reason: AbortReason): boolean {
      const host = this as unknown as Stuff;
      if (!MixinApi.isEngaged(host)) return false;
      const engaged = host as Stuff & Engaged;
      const doomed = engaged
        .getEngagements()
        .filter((e) => e.interruptibleBy.has(reason));
      if (!doomed.length) return false;
      SchedulerApi.cancelByPredicate(
        engaged,
        (e) => e.interruptibleBy.has(reason),
        reason
      );
      // The intention died with its beat — say nothing; the next beat
      // decides, and a switch from nothing narrates nothing.
      if (
        this._intention &&
        doomed.some((e) => e.type === BEHAVIOR_BEAT_TYPE)
      ) {
        this._intention = null;
      }
      return true;
    }

    /**
     * ⭐⭐⭐ **One beat, one decision, one act.**
     *
     * Ask every candidate how much it wants this beat, run exactly one
     * winner, and — only when the winner CHANGES — say why out loud. The
     * prose is the brain's own `because`; there is no second string
     * anywhere, which is what keeps the 38 sentences honest.
     */
    private async _deliberate(): Promise<void> {
      if (!AppApi.isWorldOpen()) return;
      // ⭐ A sleeping host does not deliberate (organism-sleep D16): its
      // bout's end is the body's alarm, and the next beat is awake.
      const sleeper = this as unknown as Stuff;
      if (MixinApi.isVitals(sleeper) && sleeper.isSleeping()) return;
      // ⭐ Nor does a body that cannot act (#326): unconscious or dead, every
      // act a brain chose was refused at the verb (*not conscious enough*),
      // beat after beat, for the whole of a soak world's long faint.
      if (MixinApi.isVitals(sleeper) && sleeper.getConsciousness() !== 'conscious') return;
      this._lastBeatAt = Date.now();
      const candidates = this._candidates();
      if (!candidates.length) return;

      // ⭐⭐ Warm this agent's own species ONCE per beat, before any brain
      // is asked anything.
      //
      // ⚠⚠ It has to be here and not in the brains, and that is a real
      // constraint rather than a preference: `urgency()` is SYNCHRONOUS
      // for most brains, and the dials it reads (`feedsBy`,
      // `handlingRange`, olfactory acuity) live on a lazily-loaded
      // `Species` row behind the live-only `getSpecies()`. A brain that
      // tried to warm lazily in its own `act()` would never get there —
      // an unwarmed `feedsBy('ground')` answers false, `urgency` returns
      // `idle`, and `act` is never called, so the warm that `act` would
      // have done never happens. A read path that gates itself on the
      // thing it is trying to load cannot fault it in.
      //
      // ⭐ The beat is the honest place: it is async, it is about to ask
      // every brain to read its host, and `preloadAnatomy` is idempotent
      // and cheap after the first call. This is the same
      // warm-beside-the-read rule the nine other callers follow — the
      // beat IS the read site for a brain.
      const host = this as unknown as Stuff;
      if (MixinApi.isOrganism(host)) {
        try {
          await SpeciesApi.preloadAnatomy(host);
        } catch {
          // A missing species row is the shared substrate's tolerated
          // case (`preloadAnatomy`'s own contract); a brain reading an
          // absent dial is the documented refusal, not a crash.
        }
      }

      const watched = this._hasAudience();

      // ⭐ Unwatched, only the brains that declare they run unwatched are
      // even CONSULTED — so an agent whose whole candidate list is ambient
      // costs one timer and nothing else while the room is empty.
      const asked: Candidate[] = [];
      for (const wiring of candidates) {
        const descriptor = this._resolveBrain(wiring.spec.brain);
        if (!descriptor) continue;
        if (descriptor.presenceGated !== false && !watched) continue;
        if (typeof descriptor.urgency !== 'function') continue;
        if (this._blocked(descriptor.requiresFree)) continue;
        const ctx = this._context(wiring, undefined, 'candidate');
        let urgency: Urgency;
        try {
          urgency = await descriptor.urgency(ctx);
        } catch (e) {
          this._warn(`brain '${wiring.spec.brain}' urgency threw: ${asMsg(e)}`);
          continue;
        }
        if (!urgency || !urgency.isCandidate()) continue;
        asked.push({
          wiring,
          descriptor,
          urgency,
          kind: descriptor.kind ?? 'filler',
        });
      }
      if (!asked.length) return;

      // ⚠ Hysteresis before declaration order: an exact tie is broken by
      // *what the agent was already doing*, never by which row came first.
      // Ordering on authored position is the defect `resolveMaker` shipped.
      const current = this._intention;
      const winner = asked.reduce((best, c) => {
        if (c.urgency.outranks(best.urgency, c.kind, best.kind)) return c;
        if (best.urgency.outranks(c.urgency, best.kind, c.kind)) return best;
        if (current?.key === specKeyOf(c.wiring.spec)) return c;
        return best;
      });

      const changed = current?.key !== specKeyOf(winner.wiring.spec);
      // ⭐ One brain, a NEW reason (organism-sleep, found by the drive): the
      // body brain turning from the drink to bed says so — the intention's
      // key is the brain, so "changed" alone never fired for it.
      if (
        !changed &&
        watched &&
        winner.urgency.because &&
        current?.because !== winner.urgency.because
      ) {
        this._context(winner.wiring, undefined, 'candidate').emoteFree(winner.urgency.because);
        if (current) this._intention = { ...current, band: winner.urgency.band, because: winner.urgency.because };
      }
      if (changed) {
        // `critical` preempts; a merely higher band waits for the slot to
        // free on its own (the beat is 2.5 s, so it will).
        if (
          winner.urgency.band === 'critical' ||
          (current &&
            winner.urgency.rank() >
              URGENCY_BANDS.indexOf(current.band as never))
        ) {
          this.preemptFor('outranked');
        }
        if (watched && winner.urgency.because) {
          this._context(winner.wiring, undefined, 'candidate').emoteFree(
            winner.urgency.because
          );
        }
        this._intention = {
          brain: winner.wiring.spec.brain,
          key: specKeyOf(winner.wiring.spec),
          band: winner.urgency.band,
          because: winner.urgency.because,
          since: Date.now(),
        };
      }

      if (
        winner.descriptor.claims?.length &&
        MixinApi.isEngaged(this as unknown as Stuff)
      ) {
        this._startBeat(
          winner.descriptor.claims,
          winner.descriptor.interruptibleBy
        );
      }
      await this._runAct(
        winner.descriptor,
        winner.wiring,
        undefined,
        'candidate'
      );
      // ⭐ A `critical` intention keeps the agent on the short beat: it
      // re-decides at the debounce (`behavior.beatMinGapMs`) until nothing
      // is critical. Before this only a perceived fight or voice woke it
      // early, so a critical task that changes on a CLOCK — a pan coming to
      // the strike — was checked on the twenty-second beat and missed its
      // two-minute window every time (sugar drive 13).
      if (winner.urgency.band === 'critical') this._rebeatSoon();
    }

    /** Ask for the next beat once the debounce has passed. */
    private _rebeatSoon(): void {
      const gap = this._beatSetting(
        AppSettingKeys.behaviorBeatMinGapMs,
        DEFAULT_BEAT_MIN_GAP_MS
      );
      ScheduleApi.schedule(gap + 1, () => this.requestBeat());
    }

    // ───────── witness (perception) ─────────

    protected handleMessage(frame: MessageFrame): void {
      const sup = (
        Base.prototype as { handleMessage?: (f: MessageFrame) => void }
      ).handleMessage;
      if (typeof sup === 'function') sup.call(this, frame);
      if (!this._behaviorsLive) return;
      // ⭐ Early wake. A `critical` candidate can only BECOME critical
      // because of something the host perceived or something on a clock it
      // already reads — so a fight or a voice in the room is exactly when
      // re-deciding is worth it. Debounced inside `requestBeat`.
      const topicRaw = frame.topic ?? '';
      if (topicRaw.startsWith('act.combat') || topicRaw.startsWith('speech.')) {
        this.requestBeat();
      }
      const witnesses = this._wiring.filter(
        (w) => w.live && w.parsed.source === 'witness' && this._open(w)
      );
      if (!witnesses.length) return;
      const topic = frame.topic ?? '';

      // Movement → arrival/departure via room-occupant delta.
      if (topic.startsWith(WITNESS_TOPIC.arrival)) {
        this._dispatchMovement(witnesses, frame);
        return;
      }

      // Emote / speech → recover the acting subject from the act registry.
      const selfId = (this as unknown as Stuff).stuffId;
      for (const w of witnesses) {
        const kind = (w.parsed as { kind: WitnessKind }).kind;
        if (kind !== 'emote' && kind !== 'speech') continue;
        if (!topic.startsWith(WITNESS_TOPIC[kind])) continue;
        const subject = this._recoverSubject(frame);
        if (!subject || subject.stuffId === selfId) continue;
        // ⛔ A voice from a farther room (a shout carries, ruling 37) names
        // nobody: the host heard SOMEONE, and learns no more than a player
        // next door would. Only an act in its own room has a subject.
        if (!this._sharesRoomWith(subject)) continue;
        const descriptor = this._resolveBrain(w.spec.brain);
        if (!descriptor) continue;
        void this._runAct(descriptor, w, { frame, subject }, 'witness');
      }
    }

    private _dispatchMovement(
      witnesses: BehaviorWiring[],
      frame: MessageFrame
    ): void {
      const arrivals = witnesses.filter(
        (w) => (w.parsed as { kind: WitnessKind }).kind === 'arrival'
      );
      const departures = witnesses.filter(
        (w) => (w.parsed as { kind: WitnessKind }).kind === 'departure'
      );
      if (!arrivals.length && !departures.length) return;

      const current = this._currentPlayers();
      const currentIds = new Set(current.map((p) => p.stuffId));

      // ⭐ The host's OWN move (controllers-are-io D28): the room it walked
      // into is the baseline, and nobody in it just arrived. A shopkeeper
      // back from the yard does not greet the room; in a crowd that was N
      // greetings per errand, each rendered for N people.
      if (frame.tags?.includes('audience:actor')) {
        this._seenPlayers = currentIds;
        return;
      }

      if (arrivals.length) {
        for (const p of current) {
          if (this._seenPlayers.has(p.stuffId)) continue;
          for (const w of arrivals) {
            const d = this._resolveBrain(w.spec.brain);
            if (d) {
              void this._runAct(d, w, { frame, subject: p }, 'witness');
            }
          }
        }
      }
      if (departures.length) {
        for (const id of this._seenPlayers) {
          if (currentIds.has(id)) continue;
          const subject = StuffApi.findById(id);
          for (const w of departures) {
            const d = this._resolveBrain(w.spec.brain);
            if (d) {
              void this._runAct(
                d,
                w,
                subject ? { frame, subject } : { frame },
                'witness'
              );
            }
          }
        }
      }
      this._seenPlayers = currentIds;
      // ⭐ A departure is told BEFORE the body moves (`announceDeparture`,
      // then the move), so at this read the leaver still stands in the room
      // and stays "seen" — out through the door and straight back, a regular
      // was never greeted or introduced again unless somebody else moved in
      // between (culture-language drive step 7). Read the room once more
      // when the move has landed.
      ScheduleApi.schedule(1, () => {
        if ((this as unknown as Stuff).isDestroyed()) return;
        this._seenPlayers = new Set(this._currentPlayers().map((p) => p.stuffId));
      });
    }

    /** Does `other` stand in the same place as this host? */
    private _sharesRoomWith(other: Stuff): boolean {
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainable(self) || !MixinApi.isContainable(other)) return false;
      const here = self.getEnclosingPlace();
      return here !== null && here === other.getEnclosingPlace();
    }

    private _recoverSubject(frame: MessageFrame): Stuff | undefined {
      const commandId = frame.meta?.commandId;
      if (!commandId) return undefined;
      const info = ReactionApi.actInfo(commandId);
      if (!info) return undefined;
      return StuffApi.findById(info.subjectId);
    }

    // ───────── shared fire path ─────────

    private async _runAct(
      descriptor: BrainStatics,
      wiring: BehaviorWiring,
      perceived: BrainContext['perceived'],
      source: 'cadence' | 'witness' | 'candidate'
    ): Promise<void> {
      // ⭐ The cast holds still while the world is closed. Brains are
      // wired at `onCreate` — the host must exist before it can
      // behave — but their schedules are REAL-TIME, so without this they
      // start acting minutes before the subsystems they act THROUGH are
      // booted, and their failing beats starve the boot that would fix
      // them (`AppApi.isWorldOpen`). One check, at the single point
      // cadence and witness both come through.
      if (!AppApi.isWorldOpen()) return;
      // A witnessing brain that claims slots holds them briefly so a
      // concurrently-running cadence brain (requiresFree) yields.
      if (
        source === 'witness' &&
        descriptor.claims &&
        descriptor.claims.length &&
        MixinApi.isEngaged(this as unknown as Stuff)
      ) {
        this._startBeat(descriptor.claims, descriptor.interruptibleBy);
      }
      const ctx = this._context(wiring, perceived, source);
      try {
        // ⭐ A brain's act is the NPC's OWN act (call-security pass D10) —
        // even when a witness fired it inside a player's command, or its
        // timer was armed while a player loaded the room.
        await ExecutionContextApi.runAsSelf(() => descriptor.act(ctx), { act: true });
      } catch (e) {
        this._warn(`brain '${wiring.spec.brain}' threw: ${asMsg(e)}`);
      }
    }

    /**
     * Assemble the `BrainContext` for one wiring — shared by `_runAct`
     * and the deliberation beat, because ⭐ **a brain must be asked how
     * much it wants the beat through exactly the context it will act in.**
     * Two builders would let `urgency` read a world `act` cannot.
     */
    private _context(
      wiring: BehaviorWiring,
      perceived: BrainContext['perceived'],
      source: 'cadence' | 'witness' | 'candidate'
    ): BrainContext {
      const host = this as unknown as Stuff;
      const config = wiring.spec.config ?? {};
      return {
        ...new BrainMoves(host, config).members(),
        host,
        config,
        state: wiring.state,
        perceived,
        trigger: { source, raw: wiring.spec.trigger },
        say: (text, target, language) => {
          if (MixinApi.isVocal(host)) host.say(text, target, language);
        },
        emote: async (verb, target) => {
          if (!MixinApi.isSoul(host)) return;
          const e = await SoulApi.resolve(verb);
          if (e) host.emote(e, target ? { target } : undefined);
        },
        /*
         * ⭐⭐ **A beast has no soul, and it still makes a noise.**
         *
         * This read `if (MixinApi.isSoul(host)) host.emoteFree(...)` and
         * no-op'd otherwise — which was invisible while every brained
         * thing in the game was a `Character`. The base-class narrowing
         * put the wolf, the draft horse and the pit pony on `Beast`,
         * which composes no `Soul`, and all three of their idle pools
         * are `kind: free` (`idles.ts:41` routes them here). Without
         * this branch **every idle beat in three rows goes silent the
         * day the animal rung lands** — no error, no log, just a horse
         * that never shifts its foot again. The fail-closed-and-silent
         * class, arriving through a mixin nobody thought about.
         *
         * ⭐ And the fallback is the honest render, not a consolation:
         * a deed peers can SEE is what a horse actually does, and it is
         * the exact shape the pet brains already use
         * (`follows.ts:64-67`). (A `Soul`'s room emote carries no
         * modality either since aether-devices D7 — the room carries it.)
         */
        emoteFree: (text, target) => {
          if (MixinApi.isSoul(host)) {
            host.emoteFree(text, target);
            return;
          }
          MessageApi.scene(host)
            .topic('act.deed')
            .toPeers(Mml.compose`${Mml.actor(host)} ${text}`)
            .send();
        },
      };
    }

    private _resolveBrain(path: string): BrainStatics | null {
      const boxed = scriptBox?.brainFor(this as unknown as Stuff, path); // SPIKE
      if (boxed) return boxed;
      const exp = StuffApi.resolveExportSync(path, BRAIN_EXPORT);
      return (exp as BrainStatics | null) ?? null;
    }

    /**
     * Parse a spec's `trigger` string into a cadence or witness selector.
     * Throws on an unrecognized form so a malformed spec fails loudly at
     * wire time. (State conditions are guards in brain code, never a
     * trigger source.)
     */
    private _parseTrigger(raw: string): ParsedTrigger {
      const m = /^cadence:(\d+)(ms|s|m)?$/.exec(raw.trim());
      if (m) {
        const n = Number(m[1]);
        const unit = m[2] ?? 's';
        const mult = unit === 'ms' ? 1 : unit === 'm' ? 60_000 : 1_000;
        return { source: 'cadence', intervalMs: n * mult };
      }
      const trimmed = raw.trim();
      // The dialogue-responder sentinel: wires nothing (no timer, no
      // witness dispatch). The spec exists to surface the tree to the
      // `talk` controller, warm the brain at wire time, and mark the host
      // conversational. The brain is reached only via `open`.
      if (trimmed === 'engage') return { source: 'engage' };
      // ⭐ `candidate` wires no timer. The brain joins the host's ONE
      // deliberation beat and is asked `urgency(ctx)` each time it runs,
      // so pacing stops being the row's business and becomes the agent's.
      if (trimmed === 'candidate') return { source: 'candidate' };
      const kind = trimmed as WitnessKind;
      if (kind in WITNESS_TOPIC) return { source: 'witness', kind };
      throw new Error(
        `unrecognized trigger '${raw}' (expected 'cadence:<N>[ms|s|m]', ` +
          `'candidate', 'engage', or one of ` +
          `${Object.keys(WITNESS_TOPIC).join('/')})`
      );
    }

    private _startBeat(
      slots: readonly EngagementSlot[],
      interruptibleBy?: readonly AbortReason[],
      durationMs: number = BEAT_MS
    ): void {
      const host = this as unknown as Stuff & Engaged;
      // StartResult on conflict is a no-op return (no throw) — a beat
      // that can't claim simply doesn't.
      SchedulerApi.start(
        new BehaviorBeat(host, slots, durationMs, interruptibleBy)
      );
    }

    // ───────── slot / presence helpers ─────────

    private _blocked(requiresFree?: readonly EngagementSlot[]): boolean {
      if (!requiresFree || !requiresFree.length) return false;
      if (!MixinApi.isEngaged(this as unknown as Stuff)) return false;
      const host = this as unknown as Stuff & Engaged;
      return requiresFree.some(
        (slot) => host.getEngagementBySlot(slot) !== undefined
      );
    }

    private _room(): (Stuff & Container) | null {
      const get = (this as unknown as Partial<Containable>).getContainer;
      return typeof get === 'function' ? (get.call(this) ?? null) : null;
    }

    /**
     * Room occupants a brain may address: a body somebody is playing, or is
     * coming back to (`hasLiveSession`). A signed-out body is nobody's audience.
     */
    private _currentPlayers(): (Stuff & Containable)[] {
      const room = this._room();
      if (!room) return [];
      const selfId = (this as unknown as Stuff).stuffId;
      return room.getContents().filter(
        (c) =>
          c.stuffId !== selfId &&
          MixinApi.isSensor(c) &&
          !MixinApi.hasMixin(c, Mixins.Behaved) &&
          MixinApi.isHasInteractive(c) &&
          c.hasLiveSession()
      );
    }

    /** Watched — the body's own predicate (cast-in-winter D9). */
    private _hasAudience(): boolean {
      const self = this as unknown as Stuff;
      return MixinApi.isAttended(self) ? self.isWatched() : this._currentPlayers().length > 0;
    }

    /**
     * ⭐ An unwatched host beats only for the brains that run unwatched
     * (cast-in-winter D10): one that composes none holds no timer at all,
     * and `comeIntoView` starts it again.
     */
    private _beatsUnwatched(): boolean {
      const self = this as unknown as Stuff;
      if (MixinApi.isAttended(self) && self.isAlwaysSimulated()) return true;
      return this._candidates().some((w) => this._resolveBrain(w.spec.brain)?.presenceGated === false);
    }

    /** ⭐ Somebody arrived: start the beat again (cast-in-winter D10). */
    public comeIntoView(): void {
      const sup = (Base.prototype as { comeIntoView?: () => void }).comeIntoView;
      if (typeof sup === 'function') sup.call(this);
      if (this._candidates().length) this._scheduleBeat();
      this.requestBeat();
    }

    private _warn(msg: string): void {
      const host = this as unknown as Stuff & {
        getPresentation?: () => string;
      };
      let who = host.stuffId;
      try {
        who = host.getPresentation?.() ?? host.stuffId;
      } catch {
        // getPresentation may not be composable on a generic base.
      }
      // eslint-disable-next-line no-console -- behavior wiring diagnostics
      console.warn(`[Behaved:${who}] ${msg}`);
    }
  }
  return BehavedMixin;
}

function asMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * A behavior entry's identity — `as`, else the brain path. The same rule
 * the template merge keys `behaviors` by (`entryKey: 'brain'`), so two
 * entries of one brain stay two wirings with two intentions.
 */
function specKeyOf(spec: BehaviorSpec): string {
  return typeof spec.as === 'string' && spec.as.length > 0 ? spec.as : spec.brain;
}
