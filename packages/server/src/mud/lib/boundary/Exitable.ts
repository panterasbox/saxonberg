/**
 * ExitableMixin — explicit exit map + zone-delegated exit lookup.
 *
 * Exitable is the shared behavior of every navigable container: cartesian
 * locations, spherical locations, and vessel interiors. It maintains an
 * explicit `exits: Map<direction, Exit>` and merges that map with
 * zone-derived lookups so `getExit()` produces a single authoritative
 * answer regardless of exit origin.
 *
 * Explicit exits always win over zone-derived ones. Cartesian zone
 * adjacency is consulted only when no explicit exit covers the requested
 * direction (see Exit-Lookup Algorithm in the Phase 7 plan).
 *
 * Base constraint: `Stuff & Container` — exits only make sense on
 * containers, and we need the Stuff identity for exit messaging.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { Containable } from '../spatial/Containable';
import type { VetoResult, Refusal } from '../errors';
import type { Boundary } from './Boundary';
import type { Mobile } from '../spatial/Mobile';
import Exit from './Exit';
import DeferredDestinationExit from './DeferredDestinationExit';
import type { ConcealmentLevel } from '../concealment/ConcealmentLevel';
import type { ExitOptions } from './Exit';
import { NavigationApi } from '../../api/navigation';
import { TemplatePaths } from '../paths';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { PerceptionApi } from '../../api/perception';

/**
 * ⭐ What a place's `canEnter` answers: a {@link VetoResult}, or a refusal
 * whose row the crossing words (the hook is sync; `traverse` is async), as
 * a mover's `beforeTraverse` already does.
 */
export type EntryVeto = VetoResult | { ok: false; reason?: undefined; refusal: Refusal };

/**
 * One obvious exit and the live room it reaches — the propagation
 * walks' neighbour. ⭐ Both halves, because every caller needs the
 * exit (for its direction, its conduit, its edge minutes) *and* the
 * room, and resolving the room twice is how the guards got copied.
 */

export interface ObviousNeighbour {
  exit: Exit;
  dest: Stuff & Container;
}

export interface ObviousNeighbourOptions {
  /**
   * Which ways count. `'clear'` (the default) keeps only ways with NO
   * boundary in them — what a reach (a pull, a line, a bee) wants. `'open'`
   * adds a way whose boundary is open and passes a body when open (an open
   * door; never a window) — what the openings counts mean by an opening.
   * `'all'` keeps every way whatever stands in it — what the propagation
   * walks want (they ask each side's boundary for its transmissivity) and
   * what the construction's face rule wants (a shut door is still a
   * doorway).
   */
  through?: 'clear' | 'open' | 'all';
  /**
   * ⭐ The channel a propagation walk carries (sanitation W10), when it is
   * one — so a shut vessel that passes it anyway keeps its way (a stall's
   * partitions stop short of the ceiling: its light and air are the room's).
   * Absent, a shut vessel drops its way for every walk.
   */
  channel?: 'light' | 'sound' | 'smell';
}
import { BoundaryApi } from '../../api/boundary';
import { DiagnosticApi } from '../../api/diagnostics';

/**
 * Is this the one error `StuffApi.clone` throws for a row that is not
 * there (`Template not found: <path>`)?
 *
 * ⚠ Deliberately narrow, and matched against the path we asked for:
 * anything else — a throw from the destination's own `onCreate`, a
 * circular-template guard, a store failure — is a different fault and
 * is rethrown. A broad catch here would turn a broken room into a
 * mysteriously unreachable one.
 */
function isTemplateNotFound(err: unknown, path: string): boolean {
  return (
    err instanceof Error && err.message === `Template not found: ${path}`
  );
}
import type { SubscribableFieldDescriptor } from '../../api/subscription';

/**
 * Public shape added by ExitableMixin.
 *
 * `zone` is NOT declared here — it lives on `Stuff` base universally.
 * Exitable just reads `this.zone` when deriving cartesian exits.
 *
 * ⭐ A place may word the arrivals and departures it sees (alpha-places
 * W9): `messageOut` / `messageIn` on its row, Liquid over the movement
 * line's pieces — the PLACE tier of `LocomotionApi.announceDeparture` /
 * `announceArrival`, under the cause and the way. A move by a way only.
 */
export interface Exitable {
  /**
   * True iff this Exitable has at least one outbound exit awaiting
   * mutual-exit verification — the inverse pointer hasn't been wired
   * because the destination wasn't loaded the last time the verifier
   * ran. Movement consults this on the hot path to skip
   * `verifyOutboundExits()` entirely once every exit has settled.
   *
   * Each authored exit is tracked individually; settled exits (wired,
   * oneWay, blocked, non-cardinal, no resolvable destPath) are evicted
   * from the pending set as the verifier observes them. The set is
   * empty in the steady state.
   */
  hasPendingVerification(): boolean;
  /**
   * Install an explicit exit. Async because subclasses (notably
   * `Location`) may perform an async cardinal-zone check
   * via `ZoneApi.resolveZoneForPath` before accepting the exit.
   * The base implementation does only sync work; the async return
   * type lets overrides remain typesafe.
   */
  addExit(exit: Exit): Promise<boolean>;
  removeExit(direction: string): boolean;
  getExit(direction: string): Exit | undefined;
  getExits(): ReadonlyMap<string, Exit>;
  hasExit(direction: string): boolean;
  getObviousExits(): Exit[];
  /**
   * The viewer-aware obvious exits — obvious exits always, a concealed
   * exit only when this `viewer` has discovered or can perceive it. The
   * perception paths (`look`, scope-walk) use this; the viewer-blind
   * {@link getObviousExits} stays the seam for physics/propagation walks.
   */
  obviousExitsFor(viewer: Stuff): Exit[];
  /**
   * ⭐⭐ The obvious exits that actually **reach a live room**, each
   * paired with the room it reaches — the propagation walks' neighbour
   * source. See the implementation for why the five guards live here
   * and not in four copies.
   */
  getObviousNeighbours(opts?: ObviousNeighbourOptions): ObviousNeighbour[];
  /**
   * @hook Why the installed way `exit` (and `boundary`, if one stands in
   * it) is not true to the grid here, or null when it is. The base says
   * null (nothing is gridded); `Location` answers the zone's edge rules
   * (boundary build, D8 — every way).
   */
  edgeRefusal(exit: Exit, boundary: Boundary | null): string | null;
  /**
   * Install a forward/back exit pair. Async because it internally
   * `await`s the two `addExit` calls — subclass overrides may run
   * an async cardinal-zone check.
   */
  addBidirectionalExit(
    other: Stuff & Container & Exitable,
    direction: string,
    opts?: BidirectionalExitOptions
  ): Promise<void>;
  /**
   * Declarative-content applier. Iterates the YAML-shape exits map
   * and installs each entry, lazily cloning destination Locations
   * (and doors) via `StuffApi.singleton`. Per-direction idempotency:
   * matching existing exit → no-op; mismatching exit → throws with a
   * diagnostic naming both seed paths. Per declarative-content-slate
   * § exits on ExitableMixin.
   *
   * @hook Invoked by the `TemplateApplier`'s Phase-2 instruction dispatch from
   *   a template's `exits` field. **Instruction applier** — consumes a
   *   declaration to produce derived runtime state; no paired getter
   *   (not a property). Per-direction idempotent across re-clone.
   */
  applyExits(map: Record<string, ExitInstruction>): Promise<void>;
  verifyOutboundExits(): void;

  /**
   * ⭐⭐ **The ONE install path for a code-minted exit.** Clone the kind
   * ROW, let the caller configure whatever used to be constructor
   * arguments, bind it to this edge, install it.
   *
   * Before this there were four ways an exit came into the world — the
   * declarative applier, `addBidirectionalExit`'s two branches, and a
   * scatter of `new Exit(...)` / `createSync` sites in warrens, vessels
   * and the sandbox — and the ones written in TypeScript could say
   * nothing, because prose lives in a row and they had no row.
   *
   * `configure` runs on the fresh clone BEFORE `bind`, which is where a
   * `DeferredDestinationExit` subclass receives the floor number, unit
   * key or warren reference its constructor used to take.
   *
   * ⭐ Passing an EXISTING exit instead of a kind path re-installs it —
   * the case of an exit that moves with its host (a vessel's doorway, a
   * sandbox crossing carried from room to room). It matters that this
   * is the same method: `bind` is gated on the room being party to the
   * edge, so the ROOM has to be the caller, and a host that tried to
   * bind its own exit was refused.
   */
  installExit<E extends Exit>(
    kindOrExit: string | Exit,
    opts: ExitOptions,
    configure?: (exit: E) => void,
    /**
     * The AUTHORED way this one is a copy of (a plan room's `exits:` entry,
     * installed by its warren between two rooms of one copy): it is judged
     * against the grid as an authored way is, and installed UNBUILT, with
     * the reason, when it is not true to it (zone-instancing B4).
     */
    judgeAs?: ExitInstruction,
  ): Promise<E>;

  /**
   * What this place's room reads when a body leaves it by a way, in place
   * of the derived line — a Liquid template over `mover`, `verb`, `way`,
   * `direction` and `with`. `null` when the place says nothing of its own.
   */
  getMessageOut(): string | null;

  /** What this place's room reads when a body arrives by a way; see {@link getMessageOut}. */
  getMessageIn(): string | null;

  /**
   * Optional pre-traversal veto: "may this mover ENTER via via?" A sync
   * hook that cannot word its row hands back the {@link EntryVeto}'s
   * `refusal`, and the crossing (async) words it — `beforeTraverse`'s shape.
   */
  canEnter(mover: Stuff & Mobile & Containable, via: Exit): EntryVeto;
  /**
   * The place's say on a body LEAVING OF ITS OWN ACCORD by `via` — asked by
   * the act (`LocomotionApi.go`), never by a bare crossing: a body the
   * water carries or a fight throws out is moved, not leaving (#375).
   * Default: yes. The water's is *swim for it*.
   */
  canExit(mover: Stuff & Mobile & Containable, via: Exit): VetoResult;
  /** Fired after the mover entered through `via`. Default: nothing. */
  onEntered(mover: Stuff & Mobile & Containable, via: Exit): void;
  /** Fired after the mover exited through `via`. Default: nothing. */
  onExited(mover: Stuff & Mobile & Containable, via: Exit): void;
}

/**
 * Options for `addBidirectionalExit`. A `boundary` is attached to BOTH
 * sides, so opening from either side flips one state.
 *
 * `opposite` is inferred from `NavigationApi.invertDirection(direction)`
 * for cardinal directions. For semantic labels (spherical zones, vessels)
 * the caller MUST supply `opposite` explicitly — there is no canonical
 * inverse for `'office'` or `'portal'`.
 */
export interface BidirectionalExitOptions {
  /**
   * The exit-kind ROW both edges are cloned from. Absent →
   * {@link TemplatePaths.defaultExitKind}, a bare passage. There is no
   * "raw exit" branch any more: ⭐ **every exit in the world is a clone
   * of a row**, so an author who wants a door to say something writes
   * it in content and never in TypeScript.
   */
  kind?: string;
  opposite?: string;
  boundary?: Boundary;
  /** The size of the gap both sides pass through. */
  opening?: { width: number; height: number };
  /** The longest rigid length that swings round the bend (size and carrying D8). */
  turn?: number;
  /**
   * Hold BOTH sides' destinations as within-session live refs (Pattern
   * B) rather than templatePath resolution. Required when the two
   * endpoints are non-singleton runtime clones sharing a template path
   * (Warren hub exits). See `Exit`'s `keepLiveDestination`.
   */
  keepLiveDestination?: boolean;
  hidden?: boolean;
  blocked?: boolean;
  muffled?: boolean;
  noFollow?: boolean;
  messageInForward?: string | null;
  messageOutForward?: string | null;
  messageInBack?: string | null;
  messageOutBack?: string | null;
}

/**
 * Declarative-content shape for a single exit entry in
 * `Exitable.applyExits`. Mirrors the YAML the content author writes:
 *
 * ```yaml
 * exits:
 *   north:                                   # one edge; the neighbour's
 *     destination: /narnia/castle/library    # template declares `south` back
 *   portal:
 *     destination: /narnia/dark-wood/clearing
 *     bidirectional: true                    # one boundary, both sides
 *     opposite: portal
 * ```
 *
 * `destination` is the template path of the destination Location;
 * the applier resolves it lazily via `StuffApi.singleton` (clones on
 * first need). Exits are authored **explicitly on both sides** — an entry
 * installs only its own edge; the return trip is a separate entry on the
 * destination's template (every template self-describes). `bidirectional`
 * defaults to **false**; set it `true` to also install the reciprocal (the
 * inverse is inferred via `NavigationApi.invertDirection` for cardinals, or
 * `opposite` for labels). `door` is the template path of a BOUNDARY row (a door,
 * a window, a curtain) standing in the way; each side that authors it attaches
 * to the one row singleton, so ⭐ a way with a boundary is authored either as
 * `bidirectional: true` on one side or as the same `door:` on both — a pair
 * whose sides disagree is walled off with a diagnostic (boundary build).
 *
 * Per declarative-content-slate § exits on ExitableMixin.
 */
export interface ExitInstruction {
  /**
   * ⭐ Absent only when `kind` names a way whose far side its own row
   * knows — a deferred kind (sanitation D13: the drop-in restroom door
   * mints its room on the first traverse).
   */
  destination?: string;
  /**
   * Exit-KIND template path (`/stuff/idea/exits/<kind>` — e.g. `archway`,
   * `stair`). When present, the exit is **cloned from the kind**
   * (hydrating the kind's authored traverse messages / media /
   * concealment / wheelPassable defaults) and then bound to this edge;
   * per-entry fields below override the kind's defaults. Absent → a
   * plain raw `Exit` (today's behavior; a bare passage has nothing
   * authored). The kind template's `class:` may name an Exit subclass.
   */
  kind?: string;
  door?: string;
  bidirectional?: boolean;
  opposite?: string;
  hidden?: boolean;
  /**
   * Explicit concealment band (D1 — subsumes `hidden`). Authored form of a
   * concealed exit: `concealment: hidden` (a secret door), `deep`/`buried`
   * to bury it. Wins over the legacy `hidden` flag. See
   * `lib/concealment/ConcealmentLevel.ts`.
   */
  concealment?: ConcealmentLevel;
  /** Authored hint / "tell" surfaced when a viewer nearly perceives it. */
  hint?: string;
  blocked?: boolean;
  muffled?: boolean;
  noFollow?: boolean;
  oneWay?: boolean;
  messageIn?: string;
  messageOut?: string;
  media?: string[];
  /**
   * Whether a wheeled hauled cart may pass (default true). Set false on a
   * stairs / stile / narrow exit that admits walking but not wheels. Wired
   * through the one-way path (alongside `media`); a bidirectional exit
   * inherits the default. See `Exit.wheelPassable`.
   */
  wheelPassable?: boolean;
  /**
   * The size of the gap the way passes through, `{ width, height }` in
   * metres — the way's own, over its kind's (`Exit.getOpening`).
   */
  opening?: { width: number; height: number };
  /**
   * The longest rigid length that swings round this way's bend, metres —
   * the way's own, over its kind's (`Exit.getTurn`, size and carrying D8).
   */
  turn?: number;
  /**
   * Game minutes for one baseline (unloaded, walk-mode) traverse of this
   * edge. Omitted → the `transport.defaultEdgeMinutes` corridor default.
   * ⚠ Nothing in the kernel reads it — ordinary movement stays
   * instantaneous; only the transport system's Journey spends it. Wired
   * through the one-way path (alongside `media` / `wheelPassable`),
   * which is the path corridors use: both sides of a road edge are
   * authored explicitly, so each side carries its own budget. See
   * `Exit.edgeMinutes`.
   */
  edgeMinutes?: number | null;
  /**
   * ⭐⭐ Is this the KIND of way that closes? A ford that floods, a
   * causeway the tide covers.
   *
   * Authored on the exit KIND, not on the two edges that name it — a
   * ford is a ford wherever it is laid. The projection reads it off
   * the kind row and stamps every edge installed from that kind, so a
   * route plan can say *this way crosses the ford at Kestrel; it is
   * not always passable* without the index pretending to know whether
   * it is flooded right now. Whether it IS closed is discovered at the
   * traverse, which is where a river belongs.
   *
   * ⚠ `lint:location-graph` enforces it BY SHAPE: a kind row whose
   * class overrides `applyTraversal` and names `blocked` must declare
   * it. Deliberately not "extends FordExit" — a kernel gate must not
   * enumerate a pack's classes, and a tidal causeway should be caught
   * with no kernel edit.
   */
  conditional?: boolean;
}

// mixin-order: outside AdornableMixin -- onDestruct: this layer wraps the inner one's
export function ExitableMixin<TBase extends MixinConstructor<Stuff & Container>>(Base: TBase) {
  return class ExitableMixin extends Base {
    static _mixinName = 'ExitableMixin';

    /**
     * `exits` is the canonical instruction field shape for declarative
     * content. `applyExits` consumes a `Record<string, ExitInstruction>` and
     * installs the runtime entries — no paired getter for the spec
     * (the runtime `exits: Map<string, Exit>` has its own API). See
     * `applyExits` and `feedback_property_vs_instruction_fields`.
     */
    static fieldMeta: FieldMeta = {
      messageOut: { persistent: true, authorable: true },
      messageIn: { persistent: true, authorable: true },
      // One name, two lives: an authored instruction at hydrate
      // (`applyExits` installs from the spec) and a live
      // `Map<string, Exit>` at runtime. `owned` is the runtime half —
      // an outbound Exit of a destroyed room has no remaining reader.
      // ⚠ `never`: NEIGHBOURS ARE NOT INHERITED. A child of a room row
      // is a different place, and quietly giving it its parent's doors
      // would wire two rooms to the same corridor — the one merge rule
      // that would be actively wrong rather than merely debatable.
      exits: {
        instruction: true,
        authorable: true,
        ref: 'instance',
        lifetime: 'owned',
        inherit: 'never',
      },
    };

    /**
     * Projection field for live subscriptions. Reads
     * `getObviousExits()` (explicit ∪ zone-derived, !hidden) and
     * shapes each entry as `{ direction }` for the wire. Destination
     * paths are deliberately NOT shipped — the card renders a "go
     * <dir>" click target, not a hyperlink to the destination.
     *
     * No `dependsOnFields` plumbing today: rooms with explicit exits
     * settle at hydration and cartesian-derived exits are positional.
     * If runtime exit add/remove ever becomes a hot path (door
     * sealing, dynamic walls), wire `addExit` / `removeExit` to fire
     * `FieldChangedEvent { field: 'exits' }` the same way Container's
     * `addContainable` / `removeContainable` do for `contents`.
     */
    static subscribableFields: SubscribableFieldDescriptor[] = [
      {
        name: 'exits',
        read: (stuff) => {
          const host = stuff as Stuff & Exitable;
          // ⭐ One wire shape (`WayRecord`, boundary build): the way's
          // state, its boundary and whether it is a threshold — the same
          // record the whereabouts push carries.
          return host.getObviousExits().map((exit) => exit.wayRecord());
        },
      },
    ];

    /**
     * Explicit exit map. Derived exits (cartesian adjacency, vessel `'out'`)
     * are NOT stored here — they are synthesized lazily by the zone and by
     * `ExitableVessel.getExit()` respectively.
     *
     * Host-internal storage; external callers use `getExits()` /
     * `getExit(direction)`.
     */
    protected exits: Map<string, Exit> = new Map();

    /** The place's own departure words (see {@link Exitable.getMessageOut}). */
    protected messageOut: string | null = null;
    /** The place's own arrival words (see {@link Exitable.getMessageIn}). */
    protected messageIn: string | null = null;

    public getMessageOut(): string | null { return this.messageOut; }
    public setMessageOut(value: string | null): void {
      if (value != null && typeof value !== 'string') {
        throw new TypeError(`Exitable.messageOut must be a string, got ${JSON.stringify(value)}`);
      }
      this.messageOut = value ?? null;
    }
    public getMessageIn(): string | null { return this.messageIn; }
    public setMessageIn(value: string | null): void {
      if (value != null && typeof value !== 'string') {
        throw new TypeError(`Exitable.messageIn must be a string, got ${JSON.stringify(value)}`);
      }
      this.messageIn = value ?? null;
    }

    /**
     * @hook See {@link Exitable.canExit}. Override and chain the inner
     *   layer's first. Default: a body may leave.
     */
    public canExit(mover: Stuff & Mobile & Containable, via: Exit): VetoResult {
      void mover;
      void via;
      return { ok: true };
    }

    /**
     * @hook See {@link Exitable.canEnter}. **Veto** — the far side's say on
     *   a body coming in by `via` (one body at a time in a booth). Override
     *   and answer the inner layer's when this one has nothing to say.
     *   Default: a body may come in (sweep-2 D12).
     */
    public canEnter(mover: Stuff & Mobile & Containable, via: Exit): EntryVeto {
      void mover;
      void via;
      return { ok: true };
    }

    /**
     * @hook See {@link Exitable.onEntered}. **Witness** — fired after the
     *   mover arrived through `via`. Override and chain
     *   `super.onEntered(mover, via)` (or the inner layer's) first, so every
     *   layer hears it. Default: nothing.
     */
    public onEntered(mover: Stuff & Mobile & Containable, via: Exit): void {
      void mover;
      void via;
    }

    /**
     * @hook See {@link Exitable.onExited}. **Witness** — fired after the
     *   mover left through `via`. Override and chain
     *   `super.onExited(mover, via)` (or the inner layer's) first. Default:
     *   nothing.
     */
    public onExited(mover: Stuff & Mobile & Containable, via: Exit): void {
      void mover;
      void via;
    }

    /**
     * Outbound exits awaiting mutual-exit verification. An exit lands
     * here at `addExit` time when it could in principle be wired but
     * isn't yet (cardinal, no inverse, has a destPath). The verifier
     * walks ONLY this set — settled exits are evicted as soon as the
     * verifier (or another side's verifier) settles them.
     *
     * In the steady state this set is empty and movement skips the
     * verifier call entirely.
     */
    private _pendingVerify: Set<Exit> = new Set();

    hasPendingVerification(): boolean {
      return this._pendingVerify.size > 0;
    }

    async addExit(exit: Exit): Promise<boolean> {
      const direction = exit.getDirection();
      if (this.exits.has(direction)) return false;
      this.exits.set(direction, exit);
      if (needsVerification(exit)) {
        this._pendingVerify.add(exit);
      }
      return true;
    }

    removeExit(direction: string): boolean {
      const exit = this.exits.get(direction);
      // A side leaving the map leaves its boundary too.
      if (exit?.getBoundary()) BoundaryApi.detach(exit);
      if (exit) this._pendingVerify.delete(exit);
      return this.exits.delete(direction);
    }

    /**
     * Exits are **explicit only** — a room connects to exactly what its own
     * template declares (`ExitableVessel` overrides for the vessel `'out'`
     * hook). The zone no longer *synthesizes* exits from grid adjacency; it
     * only *enforces* geometry invariants on authored exits (see
     * `Location.addExit`). Every template is self-describing: read it
     * and you know what it connects to.
     */
    getExit(direction: string): Exit | undefined {
      return this.exits.get(direction);
    }

    /** Explicit exits only. For tooling / persistence. */
    getExits(): ReadonlyMap<string, Exit> {
      return this.exits;
    }

    hasExit(direction: string): boolean {
      return this.exits.has(direction);
    }

    /**
     * Exits displayed by `look` — the explicit exits, filtered by `!hidden`.
     * Explicit-only (see {@link getExit}); the zone no longer contributes
     * grid-derived exits.
     */
    getObviousExits(): Exit[] {
      const result: Exit[] = [];
      for (const exit of this.exits.values()) {
        if (!exit.isHidden()) result.push(exit);
      }
      return result;
    }

    /**
     * ⭐⭐ **The obvious exits that actually reach a live room.**
     *
     * Every propagation walk in this tree needed the same five guards
     * before it could step through a doorway, and every one of them
     * carried its own copy:
     *
     *   1. an exit may name **no room at all** — the sandbox wardrobe
     *      passage names the WIRE, and walking it lands on a
     *      non-`Container`;
     *   2. its destination template may have **many live clones** (a
     *      Warren hub exit names
     *      `/world/lounge/place/lounge` once a satellite exists) and
     *      the singleton lookup THROWS on it;
     *   3. `getDestination()` may throw for its own reasons;
     *   4. the far side may not be a `Container`;
     *   5. the far side may have been **reaped mid-walk**, and a
     *      destroyed proxy answers every call with `undefined`.
     *
     * ⚠ Each of those is a real incident, not a hypothetical: guards 2
     * and 5 are annotated in `VisionModality` with the dates they took
     * `look` down for a whole room and the presence fan with it. Four
     * copies of a five-guard list is four chances to be missing one,
     * and `Atmospheric`'s two copies say in their own comments that
     * they were copied from the light walk.
     *
     * So it lives on the host that owns the exits. ⭐ The claim this
     * makes about every `Exitable` is just true: *which live rooms do
     * my obvious exits reach* is a fact about the exits, not about any
     * caller.
     *
     * `through` is the one axis callers genuinely differ on (see
     * {@link ObviousNeighbourOptions.through}): the propagation walks take
     * every way and ask each side's boundary; the openings counts want an
     * open doorway; a reach wants a clear one. The default is the reach's.
     */
    getObviousNeighbours(
      opts: ObviousNeighbourOptions = {},
    ): ObviousNeighbour[] {
      const out: ObviousNeighbour[] = [];
      const through = opts.through ?? 'clear';
      for (const exit of this.getObviousExits()) {
        const boundary = exit.getBoundary();
        if (boundary && through !== 'all') {
          if (through === 'clear') continue;
          if (!boundary.isOpen() || !boundary.passesBodiesWhenOpen()) continue;
        }
        if (!exit.hasSpatialDestination()) continue;
        const destPath = exit.getDestinationTemplatePath();
        if (destPath && StuffApi.findAllByTemplatePath(destPath).length === 0) {
          continue;
        }
        let dest: Stuff & Container;
        try {
          dest = exit.getDestination();
        } catch {
          continue;
        }
        if (!MixinApi.isContainer(dest) || (dest as Stuff).isDestroyed()) {
          continue;
        }
        out.push({ exit, dest });
      }
      return out;
    }

    /**
     * The viewer-aware obvious exits — the perception paths (`look`,
     * scope-walk) call this so a **concealed** exit is listed only when
     * that viewer has discovered it or can passively perceive it, while an
     * obvious exit is always shown. Delegates the whole decision to
     * {@link PerceptionApi.perceives} (which short-circuits true for an
     * un-concealed / `obvious` exit — backcompat, byte-identical to
     * {@link getObviousExits} when nothing is hidden).
     *
     * The viewer-blind {@link getObviousExits} stays the seam for the
     * physics/propagation walks (they carry no viewer; concealment is a
     * per-viewer presence fact, not a physical barrier).
     */
    obviousExitsFor(viewer: Stuff): Exit[] {
      const result: Exit[] = [];
      for (const exit of this.exits.values()) {
        if (PerceptionApi.perceives(viewer, exit)) result.push(exit);
      }
      return result;
    }

    /** See the interface — nothing is gridded here; `Location` overrides. */
    edgeRefusal(_exit: Exit, _boundary: Boundary | null): string | null {
      return null;
    }

    /** See {@link Exitable.installExit}. */
    async installExit<E extends Exit>(
      kindOrExit: string | Exit,
      opts: ExitOptions,
      configure?: (exit: E) => void,
      judgeAs?: ExitInstruction,
    ): Promise<E> {
      const exit =
        typeof kindOrExit === 'string'
          ? await StuffApi.clone<Exit>(kindOrExit)
          : kindOrExit;
      configure?.(exit as E);
      if (exit.isBound()) {
        exit.rebind(opts);
        await this.addExit(exit);
      } else {
        // The room binding the edge is the caller, so the participant
        // gate on `bind` (`FromMixin(Exitable)` + a party-to-the-edge
        // `where`) passes without a carve-out.
        exit.bind(opts);
        await this.addExit(exit);
      }
      // ⭐ A copy of an authored way is judged as the authored way is.
      if (judgeAs !== undefined && (await this._refuseIfUntrue(opts.direction, judgeAs, null))) {
        return (this.exits.get(opts.direction) ?? exit) as E;
      }
      return exit as E;
    }

    /**
     * Install a forward/back exit pair in one call. A `boundary` is
     * attached to both sides, so opening from either side flips one
     * state.
     *
     * Reciprocity: the opposite direction is inferred from
     * `NavigationApi.invertDirection(direction)` for cardinal directions.
     * For non-cardinal labels (`'office'`, `'portal'`, vessel-specific
     * names) the caller MUST supply `opts.opposite` — there is no
     * structural inverse to infer. Passing `opts.opposite` for a cardinal
     * direction overrides the inferred inverse.
     */
    async addBidirectionalExit(
      other: Stuff & Container & Exitable,
      direction: string,
      opts: BidirectionalExitOptions = {}
    ): Promise<void> {
      const opposite = opts.opposite ?? NavigationApi.invertDirection(direction);
      if (!opposite) {
        throw new Error(
          `addBidirectionalExit: cannot infer the opposite of '${direction}'; pass opts.opposite explicitly.`
        );
      }
      const forwardOpts = {
        direction,
        source: this as unknown as Stuff & Container,
        destination: other,
        keepLiveDestination: opts.keepLiveDestination,
        hidden: opts.hidden,
        blocked: opts.blocked,
        muffled: opts.muffled,
        noFollow: opts.noFollow,
        messageIn: opts.messageInForward,
        messageOut: opts.messageOutForward,
        opening: opts.opening,
        turn: opts.turn,
      };
      const backOpts = {
        direction: opposite,
        source: other,
        destination: this as unknown as Stuff & Container,
        keepLiveDestination: opts.keepLiveDestination,
        hidden: opts.hidden,
        blocked: opts.blocked,
        muffled: opts.muffled,
        noFollow: opts.noFollow,
        messageIn: opts.messageInBack,
        messageOut: opts.messageOutBack,
        opening: opts.opening,
        turn: opts.turn,
      };
      // One clone per edge from the kind row, then bind — `bind` is
      // delta-aware, so unset per-site fields keep the kind's authored
      // defaults (its prose, media, wheelPassable, concealment).
      const kind = opts.kind ?? TemplatePaths.defaultExitKind;
      const forward = await StuffApi.clone<Exit>(kind);
      const back = await StuffApi.clone<Exit>(kind);
      forward.bind(forwardOpts);
      back.bind(backOpts);
      // Wire each side's `inverse` pointer to the other so MobileMixin
      // can reach `exit.inverse?.direction` when announcing arrival
      // without a separate cross-location lookup. One-way exits (a
      // single `addExit`) leave inverse undefined; vessel-synthesized
      // `'out'` exits also leave it undefined.
      forward.setInverse(back);
      back.setInverse(forward);

      await this.addExit(forward);
      await other.addExit(back);

      if (opts.boundary) BoundaryApi.attach(opts.boundary, forward, back);
    }

    /**
     * Declarative-content applier. The instruction field is consumed
     * here: each `ExitInstruction` is translated into an explicit `Exit` (or
     * `addBidirectionalExit` for cardinal / explicit-bidirectional
     * entries). Destinations and doors lazy-clone via
     * `StuffApi.singleton`, so a depended-on Location is materialized
     * on first need; further `singleton(x)` calls during a cascade
     * hit the registered proxy and short-circuit cycle scenarios.
     *
     * Per-direction idempotency: a matching existing exit (same
     * destination, same door) is a no-op; a mismatch throws with a
     * diagnostic naming both seed paths.
     */
    async applyExits(map: Record<string, ExitInstruction>): Promise<void> {
      for (const [direction, spec] of Object.entries(map)) {
        await this._applyExitSpec(direction, spec);
      }
    }

    private async _applyExitSpec(
      direction: string,
      spec: ExitInstruction
    ): Promise<void> {
      if (spec.destination === undefined) {
        await this._applyDeferredSpec(direction, spec);
        return;
      }
      const destination = spec.destination;
      const existing = this.exits.get(direction);

      /*
       * ⭐⭐ **A destination that does not exist is a DIAGNOSTIC, not a
       * boot crash.**
       *
       * `StuffApi.singleton` throws *Template not found* for a missing
       * row, and eager rooms come from each pack's `boot:` list — so one
       * mistyped destination anywhere in content took the whole world
       * down, wrapped as *"failed to clone"*, from a stack trace naming
       * the framework rather than the row. An author could not see it
       * coming and could not read it when it arrived.
       *
       * So a missing row installs the exit **unbuilt** instead: the
       * direction still exists (so `look` names it and the room reads
       * as authored), the destination path is kept (so creating the row
       * later heals it on the next hydrate), `canTraverse` refuses with
       * `gate: 'unbuilt'`, and the author is told which row and which
       * direction through `DiagnosticApi` — their own channel, on the
       * live stream and in `errors`.
       *
       * ⚠⚠ Caught NARROWLY, by the one message `StuffApi.clone` throws
       * for a missing row, and everything else is RETHROWN. A genuine
       * failure inside a destination's own `onCreate` is a different
       * fault and must stay loud — swallowing it would turn a broken
       * room into a mysteriously unreachable one.
       *
       * ⚠ And by a catch rather than a pre-check, which the first
       * version of this did: a `Template.findByPath` before every
       * `singleton` adds a store round-trip per authored exit on the
       * hydration hot path (199 edges at boot), and it made exit
       * installation depend on a reachable store — six suites with a
       * partial PM stub went red on `isConnected is not a function`,
       * which is the same hazard a live server hits during early boot.
       * The happy path now costs nothing.
       */
      let destStuff: Stuff & Container & Exitable;
      try {
        destStuff = await StuffApi.singleton<Stuff & Container & Exitable>(
          destination,
        );
      } catch (err) {
        if (!isTemplateNotFound(err, destination)) throw err;
        await this._installUnbuiltExit(direction, spec);
        return;
      }
      let boundary: Boundary | undefined;
      if (spec.door) {
        boundary = await StuffApi.singleton<Boundary>(spec.door);
      }
      if (existing && existing.isUnbuilt()) {
        /*
         * ⭐⭐ An UNBUILT stub is REPLACEABLE, and this is the half that
         * makes the defect self-healing. We are here because the
         * destination row now resolves, so the author created the room
         * they meant: destruct the stub and install the real exit
         * below.
         *
         * ⚠ Without this the idempotency check one branch down would
         * compare the stub's now-resolvable destination against the
         * incoming one, find them EQUAL, and return a no-op — leaving
         * the stub (and its refusal) in place forever. The fix would
         * look like it had not worked, which is worse than the
         * original defect.
         */
        // ⚠ Unhook it from the map FIRST: `destruct` does not, so the
        // map would keep handing out an inert stub and every read of it
        // would no-op to `undefined`.
        this.removeExit(direction);
        await StuffApi.destruct(existing as unknown as Stuff);
      } else if (existing) {
        // Idempotency vs conflict. Compare by reference — `singleton`
        // is the canonical resolver, so equal templatePaths yield the
        // same proxy.
        let existingDest: Stuff | null = null;
        try {
          existingDest = existing.getDestination() as unknown as Stuff;
        } catch {
          existingDest = null;
        }
        const sameDest = existingDest === (destStuff as unknown as Stuff);
        const sameBoundary =
          (existing.getBoundary() ?? null) === (boundary ?? null);
        if (sameDest && sameBoundary) return;
        const here = this as unknown as Stuff;
        const tag = here.getTemplatePath() ?? here.stuffId;
        throw new Error(
          `Exitable.applyExits: direction '${direction}' on ${tag} ` +
            `already wired to a different exit; refusing to overwrite. ` +
            `(existing destination: ${
              existing.getDestination().getTemplatePath() ?? '<no-path>'
            }, incoming destination: ${destination})`
        );
      }
      // Exits are authored explicitly on BOTH sides — an exit creates only
      // its OWN edge; the return trip is a separate declaration on the
      // destination's template. `bidirectional: true` is an explicit opt-in
      // that also installs the reciprocal, both sides sharing the boundary.
      // No cardinal auto-reciprocity.
      // Exit-kind path: clone the kind template (authored defaults
      // hydrate; `class:` may name an Exit subclass), then bind below.
      // A bidirectional entry clones one instance per edge.
      const kindPath = spec.kind ?? TemplatePaths.defaultExitKind;
      const bidirectional = spec.bidirectional ?? false;
      if (bidirectional) {
        const opts: BidirectionalExitOptions = {
          kind: kindPath,
          boundary,
          opening: spec.opening,
          turn: spec.turn,
          opposite: spec.opposite,
          hidden: spec.hidden,
          blocked: spec.blocked,
          muffled: spec.muffled,
          noFollow: spec.noFollow,
          messageInForward: spec.messageIn,
          messageOutForward: spec.messageOut,
        };
        await this.addBidirectionalExit(destStuff, direction, opts);
        await this._refuseIfUntrue(direction, spec, boundary ?? null);
        return;
      }
      const oneWayOpts = {
        direction,
        source: this as unknown as Stuff & Container,
        destination: destStuff,
        hidden: spec.hidden,
        concealment: spec.concealment,
        concealmentHint: spec.hint,
        blocked: spec.blocked,
        muffled: spec.muffled,
        noFollow: spec.noFollow,
        oneWay: spec.oneWay ?? true,
        messageIn: spec.messageIn,
        messageOut: spec.messageOut,
        media: spec.media,
        wheelPassable: spec.wheelPassable,
        opening: spec.opening,
        turn: spec.turn,
        edgeMinutes: spec.edgeMinutes,
        conditional: spec.conditional,
      };
      const exit = await StuffApi.clone<Exit>(kindPath);
      exit.bind(oneWayOpts);
      await this.addExit(exit);
      if (boundary) BoundaryApi.attach(boundary, exit);
      if (await this._refuseIfUntrue(direction, spec, boundary ?? null)) return;
      await this._reconcileBoundaryPair(exit);
    }

    /**
     * ⭐ An entry with NO `destination` (sanitation D13): its kind is a
     * deferred way whose row knows its far side — the drop-in restroom door,
     * which mints its room on the first traverse. Cloned from the kind,
     * bound with the path the kind answers, installed one way (the far
     * side's way back is its minter's). A kind that is not deferred, or one
     * that knows no far side, is an authoring error, told to the author as
     * a missing destination is (the room still stands).
     */
    private async _applyDeferredSpec(direction: string, spec: ExitInstruction): Promise<void> {
      const here = this as unknown as Stuff & Container;
      const tag = here.getTemplatePath() ?? here.stuffId;
      const existing = this.exits.get(direction);
      if (existing && existing.getTemplatePath() === spec.kind) return;
      const refuse = async (why: string): Promise<void> => {
        await DiagnosticApi.record({
          path: tag,
          severity: 'error',
          message: `exit ${direction} on ${tag} names no destination, and ${why}`,
          channel: 'location-graph',
        });
      };
      if (spec.kind === undefined) return refuse('no kind whose row knows its far side');
      const exit = await StuffApi.clone<Exit>(spec.kind);
      const path = exit instanceof DeferredDestinationExit ? await exit.destinationRow() : null;
      if (path === null) {
        await StuffApi.destruct(exit as unknown as Stuff);
        return refuse(`its kind '${spec.kind}' does not know its far side`);
      }
      if (existing) {
        throw new Error(
          `Exitable.applyExits: direction '${direction}' on ${tag} already wired to a ` +
            `different exit; refusing to overwrite with a '${spec.kind}'.`,
        );
      }
      exit.bind({
        direction,
        source: here,
        destinationPath: path,
        hidden: spec.hidden,
        concealment: spec.concealment,
        concealmentHint: spec.hint,
        blocked: spec.blocked,
        muffled: spec.muffled,
        noFollow: spec.noFollow,
        oneWay: true,
        messageIn: spec.messageIn,
        messageOut: spec.messageOut,
        media: spec.media,
        opening: spec.opening,
      });
      await this.addExit(exit);
    }

    /**
     * ⭐ D8 (boundary build, every way — owner's call 2026-11-10): a way
     * inside one zone is true to the grid — it joins ADJACENT cells through
     * opposite sides and its opening fits the face, or it is a `track`
     * across open ground along its direction (`Location.edgeRefusal`). A way
     * that breaks it is taken down again and installed UNBUILT, and the
     * author is told why; across zones it is a threshold and nothing is
     * checked. Answers whether it refused.
     */
    private async _refuseIfUntrue(
      direction: string,
      spec: ExitInstruction,
      boundary: Boundary | null,
    ): Promise<boolean> {
      const exit = this.exits.get(direction);
      if (!exit) return false;
      const why = this.edgeRefusal(exit, boundary);
      if (!why) return false;
      const inverse = exit.getInverse();
      this.removeExit(direction);
      await StuffApi.destruct(exit as unknown as Stuff);
      if (inverse && spec.bidirectional) {
        const far = inverse.getSource() as unknown as Stuff & Exitable;
        far.removeExit(inverse.getDirection());
        await StuffApi.destruct(inverse as unknown as Stuff);
      }
      await this._installUnbuiltExit(direction, spec, why);
      return true;
    }

    /**
     * ⭐ D4 (boundary build): **both sides of a way agree on what stands in
     * it, or the boundary-less side is a wall.** An authored pair installs
     * one side at a time; whichever installs second checks the other. If one
     * side carries a boundary and the far place's way back carries none (the
     * pump house's `out` with no `door:` while the bank's way in has one),
     * the boundary-less side is BLOCKED and the author is told — never a
     * silent half-lock where leaving ignores the bolt.
     *
     * Runs only when the far place is already live and has exactly ONE way
     * back here; anything else is ambiguous and left alone.
     */
    private async _reconcileBoundaryPair(exit: Exit): Promise<void> {
      const far = exit.peekDestination() as (Stuff & Container) | null;
      if (!far || !MixinApi.isExitable(far)) return;
      const here = this as unknown as Stuff;
      const backs = [...far.getExits().values()].filter((x) => {
        if (x.isUnbuilt()) return false;
        const d = x.peekDestination() as Stuff | null;
        return d === here;
      });
      if (backs.length !== 1) return;
      const back = backs[0]!;
      const mine = exit.getBoundary();
      const theirs = back.getBoundary();
      if ((mine === null) === (theirs === null)) return;
      const walled = mine === null ? exit : back;
      const doored = mine === null ? back : exit;
      walled.setBlocked(true);
      const walledHost = walled.getSource();
      const dooredHost = doored.getSource();
      const row = (s: Stuff) => s.getTemplatePath() ?? s.stuffId;
      await DiagnosticApi.record({
        path: row(walledHost),
        severity: 'error',
        message:
          `exit ${walled.getDirection()} on ${row(walledHost)} has no door, but the ` +
          `way back (${doored.getDirection()} on ${row(dooredHost)}) has ` +
          `${doored.getBoundary()?.getTemplatePath() ?? 'one'}. A way is one ` +
          `boundary with two sides: author the same door: on both, or ` +
          `bidirectional: true on one. The doorless side is walled until then.`,
        channel: 'location-graph',
      });
    }

    /**
     * Install a path-only exit whose destination row does not exist, and
     * tell the author.
     *
     * ⭐ The IDEMPOTENCY branch treats an existing unbuilt exit as
     * replaceable (destruct, then reinstall), which is what makes the
     * defect self-healing: create the row the author meant, re-hydrate,
     * and the real exit lands where the stub was. Without that the stub
     * would win forever and the fix would look like it had not worked.
     */
    private async _installUnbuiltExit(
      direction: string,
      spec: ExitInstruction,
      refusal?: string,
    ): Promise<void> {
      const here = this as unknown as Stuff;
      const row = here.getTemplatePath() ?? here.stuffId;
      const existing = this.exits.get(direction);
      if (existing) {
        if (existing.isUnbuilt()) {
          // Same stub, same hole: nothing to do.
          if (existing.getDestinationTemplatePath() === spec.destination) {
            return;
          }
          this.removeExit(direction);
          await StuffApi.destruct(existing as unknown as Stuff);
        } else {
          // A real exit already stands here. The author's new spec names
          // a row that does not exist, so refusing to replace a working
          // passage with a stub is the only sane answer.
          return;
        }
      }
      const kindPath = spec.kind ?? TemplatePaths.defaultExitKind;
      const exit = await StuffApi.clone<Exit>(kindPath);
      exit.bind({
        direction,
        source: this as unknown as Stuff & Container,
        destinationPath: spec.destination,
        hidden: spec.hidden,
        concealment: spec.concealment,
        concealmentHint: spec.hint,
        blocked: spec.blocked,
        muffled: spec.muffled,
        noFollow: spec.noFollow,
        oneWay: true,
        messageIn: spec.messageIn,
        messageOut: spec.messageOut,
        media: spec.media,
        wheelPassable: spec.wheelPassable,
        edgeMinutes: spec.edgeMinutes,
        conditional: spec.conditional,
      });
      exit.markUnbuilt();
      await this.addExit(exit);
      await DiagnosticApi.record({
        path: row,
        severity: 'error',
        message: refusal
          ? `exit ${direction} to ${spec.destination} is not true to the ` +
            `grid: ${refusal}. The direction is installed but refuses until ` +
            `the rows are fixed.`
          : `exit ${direction} names ${spec.destination}, which does not ` +
            `exist. The direction is installed but refuses; create the row ` +
            `and it heals on the next hydrate.`,
        channel: 'location-graph',
      });
    }

    /**
     * Mutual-exit invariant check, run at Location load (via
     * `onCreate`) and on traversal as a fallback. Walks ONLY the
     * `_pendingVerify` set — exits the addExit-time triage flagged as
     * "could be wired but isn't yet."
     *
     * For each pending exit:
     *
     *   - If it has settled by some other path (its inverse was wired
     *     by the destination's own verifier, it became oneWay / blocked,
     *     etc.), evict from the pending set and move on.
     *   - Else attempt to resolve: if the destination is now loaded and
     *     a matching back-exit exists, wire the inverse pointer pair.
     *     If the destination is loaded but the topology is wrong, mark
     *     the exit `blocked = true` with a logged warning. Either way,
     *     evict.
     *   - Else (destination still unloaded, or back-exit's destination
     *     unloaded), leave in the pending set for a future pass.
     *
     * Idempotent. Zone-derived cartesian exits are synthesized per-call
     * and inherently mutual by grid adjacency — they aren't tracked.
     */
    verifyOutboundExits(): void {
      // Snapshot to allow in-loop mutation of `_pendingVerify`.
      const pending = [...this._pendingVerify];
      for (const exit of pending) {
        // Lazy eviction: settled by us or by another side.
        if (exit.wiresItsOwnInverse() || exit.isOneWay() || exit.getInverse() || exit.isBlocked()) {
          this._pendingVerify.delete(exit);
          continue;
        }

        const direction = exit.getDirection();
        const expectedBack = NavigationApi.invertDirection(direction);
        if (!expectedBack) {
          this._pendingVerify.delete(exit);
          continue;
        }

        const destPath = exit.getDestinationTemplatePath();
        if (!destPath) {
          this._pendingVerify.delete(exit);
          continue;
        }

        const liveDest = exit.peekDestination();
        if (!liveDest) {
          // Destination still not loaded; keep pending for a future pass.
          continue;
        }

        const here = this as unknown as Stuff;
        const tag = here.getTemplatePath() ?? here.stuffId;
        const destTag = liveDest.getTemplatePath() ?? liveDest.stuffId;

        if (!MixinApi.isExitable(liveDest)) {
          exit.setBlocked(true);
          this._pendingVerify.delete(exit);
          console.warn(
            `exit-verifier: ${tag} → ${direction} → ${destPath}: ` +
              `destination is not Exitable; marking blocked.`
          );
          continue;
        }

        const backExit = liveDest.getExit(expectedBack);
        if (!backExit) {
          exit.setBlocked(true);
          this._pendingVerify.delete(exit);
          console.warn(
            `exit-verifier: ${tag} → ${direction} → ${destTag}: ` +
              `no '${expectedBack}' back-exit; marking blocked.`
          );
          continue;
        }

        // Confirm the back-exit actually points at us. If the back-
        // exit's destination is path-only and not yet loaded, we
        // can't confirm — keep pending so a future verify retries
        // when the back side has loaded.
        let backDest: Stuff | null = null;
        try {
          backDest = backExit.getDestination() as unknown as Stuff;
        } catch {
          continue;
        }
        if (backDest !== here) {
          exit.setBlocked(true);
          this._pendingVerify.delete(exit);
          console.warn(
            `exit-verifier: ${tag} → ${direction} → ${destTag}: ` +
              `back-exit '${expectedBack}' does not return to source; ` +
              `marking blocked.`
          );
          continue;
        }

        // Match. Wire inverse pointers — but only when both exits are
        // in their respective explicit maps. A derived back-exit is
        // recreated per call and any inverse pointer to it would
        // dangle.
        const forwardExplicit = this.exits.get(direction) === exit;
        const backExplicit = liveDest.getExits().get(expectedBack) === backExit;
        if (forwardExplicit && backExplicit) {
          exit.setInverse(backExit);
          backExit.setInverse(exit);
        }
        // Either we wired or there was nothing more to do — evict.
        this._pendingVerify.delete(exit);
      }
    }

    /**
     * Exit-side teardown for the host's destruction. Marks each
     * inbound back-pointer blocked (so neighbors can't traverse
     * through us once we're gone), destructs every outbound exit,
     * and empties the explicit exits map. Does NOT detach from the
     * owning Zone — that's a Location-level concern handled by
     * `Location.onDestruct()`.
     *
     * Subclasses overriding `onDestruct` MUST call
     * `super.onDestruct()` to reach this layer (and through it,
     * the Location-level zone detach).
     */
    onDestruct(): void {
      // POLICY only. The cascade and the map-clearing are DECLARED
      // (`exits: { ref: 'instance', lifetime: 'owned' }`) and belong to
      // slot 2.5 — doing either here as well would leave 2.5 an empty
      // map and silently destruct nothing.
      for (const exit of this.exits.values()) {
        const inverse = exit.getInverse();
        if (inverse) {
          inverse.setBlocked(true);
        }
      }
      this._pendingVerify.clear();

      // Chain to super — Location overrides onDestruct to detach
      // from the owning zone, which then chains into Adornable for
      // fixture teardown, bottoming out at Stuff's no-op terminal.
      super.onDestruct();
    }
  };
}

/**
 * Triage at `addExit` time: does this exit have any work the verifier
 * could do for it? Returns true only when the exit is a candidate for
 * inverse wiring — cardinal direction, no inverse already set, not
 * oneWay, not pre-blocked, with a destPath the singleton index can
 * eventually look up. Anything that returns false is "settled at birth"
 * and never enters the pending set.
 */
function needsVerification(exit: Exit): boolean {
  if (exit.wiresItsOwnInverse()) return false;
  if (exit.isOneWay()) return false;
  if (exit.getInverse()) return false;
  if (exit.isBlocked()) return false;
  if (!NavigationApi.invertDirection(exit.getDirection())) return false;
  if (!exit.getDestinationTemplatePath()) return false;
  return true;
}
