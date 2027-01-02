/**
 * FastTravelMixin — a node in the fast-travel network (a TPA terminal).
 *
 * A node is a public-room fixture (a Thing) that other nodes route to. It
 * owns: a **directionality** (arrival / departure / both), a directed set of
 * **routes** to other nodes (each a destination node's singleton path plus an
 * optional per-route world-clock **timetable**), a **currently-selected
 * destination** (state), the advance policy (manual / scheduled / cycle), a
 * future-`status` seam, and `getArrivalRoom()` (where travelers land).
 *
 * Every read of a destination is off the **live destination node**
 * (`StuffApi.singleton(route.ref)`), never off template data — the node is its
 * own source of truth. The network cascade-loads from a single boot-manifest
 * root: `armNetwork()` resolves each route's destination to a live singleton,
 * which cascades. A node's network identity is simply its own singleton path.
 *
 * ## Where it lives, and why the name did not change
 *
 * The pack's own substrate (`/system/tpa/lib/`), never the kernel's:
 * teleportation as a *utility* is this pack's, and the kernel that
 * hosts it must be able to boot with no teleport verb at all. A pack
 * cannot add to the kernel `Mixins` registry, so narrowing goes through
 * the exported {@link FAST_TRAVEL_MIXIN} name and
 * `MixinApi.isActive(x, FAST_TRAVEL_MIXIN)` — the `WORKING_MIXIN`
 * precedent.
 *
 * ⭐ The NAME stays `FastTravel` (TPA reform P5a). `SurveyedMixin` and
 * `TeleportNodeMixin` were considered and declined: everyone knows what
 * fast travel is, and the house convention for a mixin name is
 * **mechanical, not diegetic** — `ContainerMixin`, `SlottedMixin`,
 * `PostureMixin` are none of them words in the fiction. Renaming for
 * diegetic honesty would push *against* the convention while appearing
 * to tidy it. (`TravelNetwork` is the more honest alternative if this
 * is ever revisited.) Content calls it the Teleport Authority.
 *
 * The mixin supplies state/behavior; the `teleport` / `register` verbs
 * are commands gated per-fork — it does not "grant a verb".
 */

import type { MixinConstructor, FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import type { Sensor } from "@saxonberg/server/mud/lib/message/Sensor";
import type { PublishedStop } from "@saxonberg/server/mud/lib/travel/TravelNode";
import type { CommandContributions } from "@saxonberg/server/mud/api/command";
import type { CronPattern, ClockHandle } from "@saxonberg/server/mud/api/worldclock";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { AddressApi } from "@saxonberg/server/mud/api/address";
import { MagicApi } from "@saxonberg/server/mud/api/magic";
import { AppApi } from "@saxonberg/server/mud/api/app";
import { EmploymentApi } from "@saxonberg/server/mud/api/employment";
import { Currency, BankingApi, Money } from "@saxonberg/server/mud/api/banking";
import type { Charge } from "@saxonberg/server/mud/api/banking";
import { AccessApi } from "@saxonberg/server/mud/api/access";
import { DiagnosticApi } from "@saxonberg/server/mud/api/diagnostics";
import { ContentError, Refusal } from "@saxonberg/server/mud/lib/errors";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { Mml } from "@saxonberg/server/mud/api/mml";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import TravelCard from "../thing/TravelCard";
import TravelTicket from "../thing/TravelTicket";
import TpaBooth from "../thing/TpaBooth";
import Avatar from "@saxonberg/server/mud/lib/character/Avatar";
import { TpaPaths } from "./paths";
import { AgencyGrant } from "./AgencyGrant";
import { AppSettingKeys } from "@saxonberg/server/mud/lib/config/AppSettings";
import {
  SUPPLY_STATE_GLOSS,
  type SupplyState,
} from "@saxonberg/server/mud/lib/supply/SupplyState";
import {
  TravelNodeMixin,
  type TravelRideOutcome,
  type TravelRideSpec,
} from "@saxonberg/server/mud/lib/travel/TravelNode";
import type { Charged } from "@saxonberg/server/mud/lib/magic/Charged";
import {
  MANA_POWERED_MIXIN,
  type ManaPowered,
} from "@saxonberg/content-arcana/source/lib/ManaPowered";
import type { ActOutcome, ActRefusal } from "@saxonberg/server/mud/lib/craft/ActPlan";
import type { BusinessStuff } from "@saxonberg/server/mud/api/employment";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { ExecutionContextApi } from "@saxonberg/server/mud/api/execution-context";
import { CallSecurity } from "@saxonberg/server/mud/lib/security/decorators";
import { SecurityPolicies } from "@saxonberg/server/mud/lib/security/SecurityPolicies";

/**
 * The mixin marker, for `MixinApi.isActive` narrowing. A pack cannot add
 * to the kernel's `Mixins` registry, so it exports the name instead.
 */
export const FAST_TRAVEL_MIXIN = "FastTravelMixin";

/**
 * A node that also RUNS ON SOMETHING — the shape the mana leg needs.
 *
 * ⚠ Narrowed structurally rather than assumed: a `FastTravelMixin`
 * composer that is not mana-powered is a perfectly good node (a
 * hand-authored gate, a fixture in a suite) and simply skips the mana
 * leg. The mechanism is the pack's; running on mana is a choice a row
 * makes.
 */
type PoweredGate = Stuff &
  FastTravel &
  ManaPowered &
  Charged & {
    noteRideCost(tau: number): SupplyState | null;
    manaRatePerTau(): number;
  };

/** A refusal, as the `TravelNode` shape returns them. */
function nil(refusal: string, reason: string): TravelRideOutcome {
  return { ok: false, refusal, reason };
}

export type Directionality = "arrival" | "departure" | "both";
export type AdvanceMode = "manual" | "scheduled" | "cycle";

/**
 * One directed edge: a destination **node** (by singleton path) plus its
 * per-route timetable (game time-of-day departures; empty for manual/cycle).
 * Not a module — the mixin's own data shape.
 */
export interface TravelRoute {
  ref: string;
  departures: CronPattern[];
  /** The author-set fare in whole zorkmids (0 = free); the ride converts. */
  fee: number;
}

/** Raw seed shape for a route, normalized by {@link applyRoutes}. */
interface RawRoute {
  to?: string;
  warren?: string;
  departures?: Array<string | CronPattern>;
  fee?: number;
}

/** Public shape provided by FastTravelMixin. */
export interface FastTravel {
  getDirectionality(): Directionality;
  setDirectionality(value: Directionality): void;
  isDeparture(): boolean;
  isArrival(): boolean;
  /** Record this node on `traveler`'s travel pass (`tpa register`); the acting person only. */
  registerFor(traveler: Stuff): Promise<ActOutcome<RegisterDone> | RegisterRefusal>;
  /** ⭐ What a ride to `ref` costs `traveler`, part by part (first-hour D9) — arithmetic only. */
  priceRide(traveler: Stuff, ref: string, powered: boolean): Promise<RidePrice>;
  /**
   * ⭐ The gate's whole decision about a ride, read without acting (first-hour
   * D9): how this traveler would go, what they would pay, and what stops
   * them. The board asks it per route; `ride` asks it, then acts.
   */
  quoteRide(traveler: Stuff, route: TravelRoute, spec: TravelRideSpec): Promise<RideQuote>;
  /**
   * ⭐ Sell `buyer` a ticket for one ride from this gate to `ref` (first-hour
   * D18): the meter's price — the same `priceRide` a ride pays — settled to
   * the ride's payees with `at` (the window) as the reader; then the paper.
   */
  sellTicket(buyer: Stuff, ref: string, at: Stuff): Promise<ActOutcome<TicketSold> | CantCover>;
  /**
   * ⭐ An AGENT of the Authority hands `holder` a ticket to `ref` (fast-travel
   * slate § Ticket agencies): `issuer` works for `agent`, the agency the
   * Authority holds for `agent` (its `tpa-agency` document) covers this
   * gate and that stop, and `holder` is on the grant's list — or, with
   * `opts.joining`, is being put on that list in the same act, after the
   * ticket (all-or-nothing: no list without the ticket). Free while the hop
   * is free; a priced hop is refused (the agency's money is the market run's
   * build). Only an NPC handing its own ticket may call (the dialogue
   * effect), to someone standing beside it.
   */
  issueTicket(
    agent: BusinessStuff,
    issuer: Stuff,
    holder: Stuff,
    ref: string,
    opts?: { joining?: string },
  ): Promise<ActOutcome<{ stop: string; gate: string }> | AgencyRefusal>;
  /**
   * ⭐ The Authority issues `holder` a ticket to every stop `grant` names ON
   * JOINING the seat it names (alpha-places W11) — no hand: the paper goes
   * straight to the holder, wherever they are. Free only, like every agency
   * ticket. All or nothing: every stop is checked (covered, routed, free)
   * before the first ticket is printed. Idempotent: a stop the holder's pass
   * already has, or a ticket for which is already in hand, is skipped;
   * `stops` names the ones printed. Only the Authority may call.
   */
  issueOnJoining(
    grant: AgencyGrant,
    holder: Stuff,
  ): Promise<ActOutcome<{ stops: string[] }> | AgencyRefusal>;
  /** The line a registration says: *Your pass records X.* / *Your pass already has X.* */
  passLine(done: RegisterDone): string;

  getRoutes(): ReadonlyMap<string, TravelRoute>;
  hasRoute(ref: string): boolean;

  getSelectedDestination(): string | null;
  setSelectedDestination(ref: string): void;
  selectDeparture(ref: string): void;
  advanceSelection(): void;

  resolveRouteByKeyword(
    keyword: string,
  ): Promise<{ route?: TravelRoute; ambiguous?: boolean }>;

  getArrivalRoom(): Promise<Stuff & Container>;
  getDestinationLabel(): Promise<string>;
  renderDepartures(viewer: Stuff & Sensor): Promise<string>;
  /** See the implementation — the board's facts, with no viewer. */
  publishedStops(): Promise<PublishedStop[]>;

  /**
   * **The whole ride from this node** — the `TravelNode` shape the
   * kernel's `teleport` verb calls.
   *
   * ⭐⭐ Everything the NETWORK decides lives here, with the pack: the
   * instrument gate, identity-bound clearance, direction, the gate's
   * own condition, the mana leg and the fare. The kernel's verb knows
   * none of it — it finds something answering this shape and asks.
   * That is what lets a privileged person teleport with no network
   * installed at all, and a network ship its own rules without a
   * kernel MR.
   */
  ride(traveler: Stuff, spec: TravelRideSpec): Promise<TravelRideOutcome>;

  armNetwork(): Promise<void>;
  armTimetable(): void;
  disarmTimetable(): void;

  getStatus(): string;
  setStatus(value: string): void;

  getBoardLabel(): string | null;
  setBoardLabel(value: string | null): void;

  getSurcharge(): number;
  setSurcharge(value: number): void;

  /** The most the console's plate takes, in kg; `null` states no limit (#283). */
  getPlateMaxKg(): number | null;
  setPlateMaxKg(value: number | null): void;
}

/** Why a node will not record itself on a traveler's pass — each a reason row (first-hour D14). */
export type RegisterRefusal = ActRefusal<
  "/system/tpa/reasons/only-sends" | "/system/tpa/reasons/no-pass"
>;
/** A registration: whether the pass already held this node, and the stop's name. */
export interface RegisterDone {
  already: boolean;
  label: string;
}

/**
 * ⭐ A ride's price, part by part, in minor units (first-hour D9, R2): the
 * departing gate's own share of the route fee, the network's fee, the
 * destination's arrival surcharge, and the mana (zero when the traveler
 * channels their own). `costTau` is the hop's mana in τ.
 */
export interface RidePrice {
  gate: number;
  network: number;
  arrival: number;
  mana: number;
  total: number;
  costTau: number;
  /**
   * ⭐ The same parts per PLACE on the plate (#283, eternal-city D11): the
   * rider (`you`), then a hitched cart by its name. The fields above are
   * their sums. A person's mana part is the lift of a nominal person, a
   * cart's the lift of its band — nobody is weighed for a fare — while
   * `costTau` is the true lift the gate draws.
   */
  places: RidePlace[];
  /** The plate is over its load, or a cart is above the last band. */
  overloaded: boolean;
}

/** One place on the plate, its fare's parts in minor units. */
export interface RidePlace {
  label: string;
  gate: number;
  network: number;
  arrival: number;
  mana: number;
  total: number;
}

/**
 * ⭐ Why a ride would not go (first-hour D9): the row `reason`; the gate's
 * own sentence (what `ride` answers); the board's words for the row (null
 * when the board says it elsewhere); and whether it is the whole terminal's
 * (said once, under the board's title).
 */
export interface RideBlock {
  reason: string;
  gate: string;
  board: string | null;
  whole: boolean;
}

/** ⭐ The gate's decision about a ride, read without acting (first-hour D9). */
export interface RideQuote {
  price: RidePrice;
  /** What the traveler would hand over — exact by credential, whole zorkmids in coin, zero on a ticket. */
  pays: Money;
  by: "pass" | "ticket";
  powered: boolean;
  blocked: RideBlock | null;
}

/** The fare is beyond the buyer's card and coin — *You can't cover ⊙18.* */
export type CantCover = ActRefusal<"/system/tpa/reasons/cant-cover", { amount: string }>;

/** Why an agent issues nothing — each a reason row. */
export type AgencyRefusal =
  | ActRefusal<"/system/tpa/reasons/not-an-agent">
  | ActRefusal<"/system/tpa/reasons/no-agency", { stop: string }>
  | ActRefusal<"/system/tpa/reasons/agency-priced", { amount: string }>;

/** A ticket sold: the stop's and the gate's names, and what was paid. */
export interface TicketSold {
  stop: string;
  gate: string;
  pays: Money;
  /** What was paid, as the sale says it: `⊙12`, or `nothing`. */
  fare: string;
}

/** The board's line for a reader who carries no pass (first-hour). */
const NO_PASS_LINE =
  "You carry no travel pass — your phone shows it; without one you can read the board but not ride.";
/** The gate's words when the plate is over its load (#283). */
const OVERLOADED = "The console stays dark: the plate is over its load.";
/** A character's first jump ever, said once and never again. */
const FIRST_JUMP =
  "You pull the lever. Something in the cabinet hisses, the glass tube flares white, a chime rings out, and for a heartbeat nothing moves.";
/** The board's ✗ words for a stop not on the reader's pass (first-hour R1). */
const NOT_ON_PASS = "not yet — reach it once on foot, or ride on a ticket";

/**
 * What a room reads as someone leaves from a console that stands free —
 * the ride is the CAUSE, and words its own move (alpha-places W9).
 */
const LEVER_WORDS = "{{ mover }} pulls the lever at the <thing>TPA console</thing> and is gone{{ with }}.";
/** What a room reads as someone arrives at a console that stands free. */
const BESIDE_WORDS = "The <thing>TPA console</thing> chimes, and {{ mover }} is standing beside it{{ with }}.";

/** "11:00" → { hour: 11, minute: 0 }; pass-through for an object pattern. */
function parseCron(entry: string | CronPattern): CronPattern {
  if (typeof entry !== "string") return entry;
  const m = /^(\d{1,2}):(\d{2})$/.exec(entry.trim());
  if (!m) throw new TypeError(`bad departure time '${entry}' (want HH:MM)`);
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

/** A CronPattern as a short clock label, e.g. "11:00" or "Mon 09:00". */
function formatCron(p: CronPattern): string {
  const hh = String(p.hour ?? 0).padStart(2, "0");
  const mm = String(p.minute ?? 0).padStart(2, "0");
  const day = p.weekday != null ? `${p.weekday} ` : "";
  return `${day}${hh}:${mm}`;
}

export function FastTravelMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  // ⭐ Composes the kernel's travel PROTOCOL (`TravelNodeMixin`): a TPA node
  // is what `teleport` talks to, and this overrides the refusing defaults.
  class FastTravelMixin extends TravelNodeMixin(Base) implements FastTravel {
    static _mixinName = FAST_TRAVEL_MIXIN;

    /** `routes` is authored content applied once at hydrate (Phase 2). */
    static fieldMeta: FieldMeta = {
      directionality: { persistent: true, authorable: true },
      selectedDestinationRef: { persistent: true, runtimeState: true },
      status: { persistent: true, runtimeState: true },
      boardLabel: { persistent: true, authorable: true },
      advanceMode: { persistent: true, authorable: true },
      cycleInterval: { persistent: true, authorable: true },
      surcharge: { persistent: true, authorable: true },
      plateMaxKg: { persistent: true, authorable: true },
      // `never`, for `exits:`' reason: a route is where THIS node
      // goes, and a child node is somewhere else.
      routes: { instruction: true, authorable: true, inherit: 'never' },
    };

    /**
     * The node's own verbs — they surface only for actors at one.
     *
     * ⚠ `tpa` only — the board and `tpa register` (first-hour). `teleport`
     * is the KERNEL's verb and is afforded by `MobileMixin` — a node adds
     * the ride to a verb everyone already has; it does not GRANT the verb.
     * That is the whole correction: you must not need a travel network
     * installed in order to teleport.
     */
    static commandContributions: CommandContributions = {
      peers: ["system/tpa/cmd/tpa/tpa.yaml"],
      environment: ["system/tpa/cmd/tpa/tpa.yaml"],
    };

    /** Which travel direction this terminal permits. */
    private _directionality: Directionality = "both";
    private _selectedDestinationRef: string | null = null;
    private _status = "operational";
    /**
     * The name other terminals' boards show for this node, when the
     * covering-Locality walk cannot produce it. Authored; `null` falls
     * back to the walk. ⭐ This is what retired the one-string
     * `LoungeTerminal` subclass (TPA reform P6): the lounge's arrival
     * room is a Warren host, a runtime role with no stable address, so
     * the walk lands nowhere — and a subclass per bespoke label is the
     * wrong shape for a piece of authored prose.
     */
    private _boardLabel: string | null = null;
    /**
     * The node's **arrival surcharge** (whole zorkmids; 0 = none): a charge this
     * terminal imposes just for *using it as a destination*, added on top of
     * the route's own `fee`. Collected by the Business operating THIS node's
     * arrival room (the destination operator), the mirror of the route fee's
     * departure attribution. Optional, like the fee.
     */
    private _surcharge = 0;
    /**
     * ⭐ The most the console's plate takes, in kg (#283) — the CONSOLE's,
     * not a booth's: the freight console on a dock stands free and still
     * has a plate. `null` states no limit (the lounge's pillar).
     */
    private _plateMaxKg: number | null = null;
    private _advanceMode: AdvanceMode = "manual";
    private _cycleInterval: string | null = null;
    private _routes = new Map<string, TravelRoute>();
    private _clockHandles: ClockHandle[] = [];

    /* ── directionality ─────────────────────────────────────────── */

    getDirectionality(): Directionality {
      return this._directionality;
    }
    setDirectionality(value: Directionality): void {
      if (value !== "arrival" && value !== "departure" && value !== "both") {
        throw new TypeError(`bad directionality '${value}'`);
      }
      this._directionality = value;
    }
    isDeparture(): boolean {
      return (
        this._directionality === "departure" || this._directionality === "both"
      );
    }
    isArrival(): boolean {
      return (
        this._directionality === "arrival" || this._directionality === "both"
      );
    }

    /**
     * ⭐ **Record this node on `traveler`'s travel pass** (`tpa register`,
     * first-hour W2). Clearance lives on the traveler's LINE at the
     * Exchange (the Exchange build, D4), and a pass is that line shown to
     * this terminal by something they carry (D11) — the predicate the
     * board's no-pass line and a ride's first gate ask. The acting person
     * only (it closes the door where any caller could register anyone). A
     * departures-only terminal has nothing to record.
     */
    async registerFor(traveler: Stuff): Promise<ActOutcome<RegisterDone> | RegisterRefusal> {
      AccessApi.requireActor(traveler);
      if (!this.isArrival()) return { ok: false, reason: "/system/tpa/reasons/only-sends" };
      const node = this as unknown as Stuff;
      const pass = MixinApi.isHasLine(traveler) ? traveler.presentCredential("travel", node) : undefined;
      if (!pass) return { ok: false, reason: "/system/tpa/reasons/no-pass" };
      const ref = node.getTemplatePath();
      if (!ref) throw new ContentError(node.stuffId, null, "a TPA terminal with no template path has no network identity");
      const already = pass.isRegistered(ref);
      if (!already) pass.register(ref);
      return { ok: true, facts: { already, label: await this.getDestinationLabel() } };
    }

    /** ⭐ Bare `teleport` at a terminal names the board's verb (first-hour W3). */
    boardHint(): string | null {
      return "Name a stop — at a terminal, `tpa` reads the board.";
    }

    passLine(done: RegisterDone): string {
      return done.already ? `Your pass already has ${done.label}.` : `Your pass records ${done.label}.`;
    }

    /* ── status seam (inert in v1) ──────────────────────────────── */

    getStatus(): string {
      return this._status;
    }
    setStatus(value: string): void {
      this._status = value;
    }

    /* ── board label (authored override for the Locality walk) ──── */

    getBoardLabel(): string | null {
      return this._boardLabel;
    }
    setBoardLabel(value: string | null): void {
      this._boardLabel = value === null || value === undefined ? null : String(value);
    }

    get boardLabel(): string | null {
      return this._boardLabel;
    }
    set boardLabel(value: string | null) {
      this.setBoardLabel(value);
    }

    /* ── arrival surcharge (destination-imposed, on top of the fee) ── */

    getSurcharge(): number {
      return this._surcharge;
    }
    setSurcharge(value: number): void {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) {
        throw new TypeError(`bad surcharge '${value}' (want a non-negative number)`);
      }
      this._surcharge = Math.floor(n);
    }

    /* ── the plate's load (#283) ─────────────────────────────────── */

    getPlateMaxKg(): number | null {
      return this._plateMaxKg;
    }
    setPlateMaxKg(value: number | null): void {
      if (value === null || value === undefined) {
        this._plateMaxKg = null;
        return;
      }
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) {
        throw new TypeError(`bad plateMaxKg '${value}' (want a positive number of kg)`);
      }
      this._plateMaxKg = n;
    }

    /* ── advance policy ─────────────────────────────────────────── */

    get advanceMode(): AdvanceMode {
      return this._advanceMode;
    }
    set advanceMode(value: AdvanceMode) {
      this._advanceMode = value;
    }
    get cycleInterval(): string | null {
      return this._cycleInterval;
    }
    set cycleInterval(value: string | null) {
      this._cycleInterval = value;
    }

    /* ── routes (instruction field) ─────────────────────────────── */

    /**
     * @hook Invoked by the `TemplateApplier`'s Phase-2 instruction dispatch
     *   from a template's `routes` field. **Instruction applier** —
     *   consumes the declaration to (re)build the runtime route table;
     *   no paired getter (not a property); idempotent across re-clone.
     */
    applyRoutes(raw: RawRoute[]): void {
      this._routes.clear();
      for (const r of raw ?? []) {
        const ref = r.to ?? r.warren;
        if (!ref) throw new TypeError("route needs a `to` or `warren` path");
        const departures = (r.departures ?? []).map(parseCron);
        this._routes.set(ref, { ref, departures, fee: r.fee ?? 0 });
      }
    }
    getRoutes(): ReadonlyMap<string, TravelRoute> {
      return this._routes;
    }
    hasRoute(ref: string): boolean {
      return this._routes.has(ref);
    }

    /* ── selection ──────────────────────────────────────────────── */

    get selectedDestinationRef(): string | null {
      if (this._selectedDestinationRef) return this._selectedDestinationRef;
      const it = this._routes.keys().next();
      return it.done ? null : it.value;
    }
    set selectedDestinationRef(ref: string | null) {
      this._selectedDestinationRef = ref;
    }
    getSelectedDestination(): string | null {
      return this.selectedDestinationRef;
    }
    setSelectedDestination(ref: string): void {
      this._selectedDestinationRef = ref;
    }
    /** Flip the selection (e.g. a fired cron departure). */
    selectDeparture(ref: string): void {
      this._selectedDestinationRef = ref;
    }
    /** Cycle to the next route (cycle mode). No-op with no routes. */
    advanceSelection(): void {
      const refs = [...this._routes.keys()];
      if (refs.length === 0) return;
      const cur = this.selectedDestinationRef;
      const i = cur ? refs.indexOf(cur) : -1;
      this._selectedDestinationRef = refs[(i + 1) % refs.length] ?? null;
    }

    /* ── keyword targeting (live destination reads) ─────────────── */

    async resolveRouteByKeyword(
      keyword: string,
    ): Promise<{ route?: TravelRoute; ambiguous?: boolean }> {
      const kw = keyword.trim().toLowerCase();
      const hits: TravelRoute[] = [];
      for (const route of this._routes.values()) {
        const node = await StuffApi.singleton<Stuff>(route.ref);
        if (hasKeyword(node, kw)) hits.push(route);
      }
      if (hits.length === 0) return {};
      if (hits.length > 1) return { ambiguous: true };
      return { route: hits[0] };
    }

    /* ── arrival room (live read; lounge node overrides) ────────── */

    async getArrivalRoom(): Promise<Stuff & Container> {
      const self = this as unknown as Stuff;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!room) {
        throw new Error(
          `fast-travel node ${self.stuffId} has no container to arrive in`,
        );
      }
      return room;
    }

    /* ── destination naming (covering Locality, D13) ─────────────── */

    /**
     * The name a departures board shows for *this* node as a destination.
     * In order: the authored {@link FastTravel.getBoardLabel} when set,
     * then its **covering Locality**'s name (the general place it
     * represents), then the node's own presentation (the single-room /
     * unlocalized case). Display-only — keyword targeting stays on the
     * terminal's authored `keywords`.
     */
    async getDestinationLabel(): Promise<string> {
      if (this._boardLabel) return this._boardLabel;
      const self = this as unknown as Stuff;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (room && MixinApi.isContainer(room)) {
        const locality = await AddressApi.resolveLocalityFor(room);
        if (locality) return locality.getName();
      }
      return MixinApi.isPerceptible(self) ? self.getPresentation() : "a stop";
    }

    /* ── the local departures board (live, viewer-aware) ────────── */

    /**
     * ⭐ What this stop ADVERTISES, as data — the machine-readable half
     * of the board `renderDepartures` writes as prose.
     *
     * The first consumer is a player's map: reading a public timetable
     * is knowledge of places you have not been, so each stop lands
     * marked `publication` and distinguishable from somewhere you
     * walked to.
     *
     * ⚠ Unlike the board, this names **no viewer and no clearance**.
     * It is what the network has told the world, not what one traveler
     * may use — a station they are not registered for is still a
     * station they have heard of.
     *
     * A route whose node will not resolve is SKIPPED rather than
     * throwing: a timetable with a broken entry has still told you
     * about its other stops, and failing the whole read would make one
     * bad row erase the board.
     */
    async publishedStops(): Promise<PublishedStop[]> {
      const out: PublishedStop[] = [];
      for (const route of this._routes.values()) {
        try {
          const node = await StuffApi.singleton<Stuff & FastTravel & Sensor>(
            route.ref,
          );
          // ⭐ A console in a booth arrives you inside the booth; the map
          // names the place the booth stands in (eternal-city census 5).
          const room = this.housingOf(node)?.getContainer() ?? (await node.getArrivalRoom());
          const arrival = (room as unknown as Stuff).getTemplatePath();
          if (!arrival) continue;
          out.push({
            nodePath: route.ref,
            arrivalRoomPath: arrival,
            label: await node.getDestinationLabel(),
          });
        } catch {
          // A broken row must not erase the rest of the board.
        }
      }
      return out;
    }

    /**
     * ⭐ The board (first-hour W2): the whole price of every stop for THIS
     * reader — what the ride would take from them now, mana included — and
     * whether they can go: ✓, or ✗ and why in words. The gate's decision is
     * `quoteRide`'s, asked per route and acted on nowhere (reading the board
     * never moves the light). A reason that is the whole terminal's is said
     * once, under the title; a reader with no pass is told so there, and the
     * rows carry no mark. Under the rows: the power line, each priced stop's
     * parts, and how to ride.
     */
    async renderDepartures(viewer: Stuff & Sensor): Promise<string> {
      const node = this as unknown as Stuff;
      const selected = this.selectedDestinationRef;
      const lines: string[] = [`Departures — ${node.getPresentation()}:`];
      if (this._routes.size === 0) {
        lines.push("  (no destinations)");
        return lines.join("\n");
      }
      const pass = MixinApi.isHasLine(viewer) ? viewer.presentCredential("travel", node) : undefined;
      if (!pass) lines.push(NO_PASS_LINE);
      const rows: { label: string; quote: RideQuote; route: TravelRoute }[] = [];
      for (const route of this._routes.values()) {
        try {
          const dest = await StuffApi.singleton<Stuff & FastTravel>(route.ref);
          rows.push({ label: await dest.getDestinationLabel(), quote: await this.quoteRide(viewer, route, { keyword: "" }), route });
        } catch (err) {
          // A broken row must not erase the rest of the board — left out, and said.
          await DiagnosticApi.record({
            path: route.ref,
            severity: "error",
            message: `a departures board could not price a route — ${err instanceof Error ? err.message : String(err)}`,
            stack: err instanceof Error ? (err.stack ?? null) : null,
          });
        }
      }
      const whole = rows.find((r) => r.quote.blocked?.whole)?.quote.blocked ?? null;
      if (whole?.board) lines.push(whole.board);
      const width = Math.max(...rows.map((r) => r.label.length), 0);
      // ⭐ The board prices only for its reader (#260): someone reading it who
      // is not the person acting sees the fares and no money mark — no ✓, no
      // "can't cover it" — because another person's money is private and
      // `quoteSettle` will not read it.
      const forReader = (ExecutionContextApi.getActor() as Stuff | null)?.stuffId === viewer.stuffId;
      for (const { label, quote, route } of rows) {
        const fare = this.fareWord(quote);
        const b = quote.blocked;
        const moneyMark = b === null || b.reason === "fare-declined";
        const mark =
          (!forReader && moneyMark) || whole !== null || (!pass && quote.by !== "ticket")
            ? ""
            : b === null
              ? quote.by === "ticket" ? "✓ ticket" : "✓"
              : b.board ? `✗ ${b.board}` : "";
        const active = route.ref === selected ? " «now boarding»" : "";
        const times = route.departures.length > 0 ? `  [${route.departures.map(formatCron).join(", ")}]` : "";
        // ⭐ Each place's fare, when the reader brings more than one (#283).
        const places =
          quote.price.places.length > 1
            ? `${quote.price.places.map((p) => `${p.label} ${this.moneyWord(p.total)}`).join(" · ")}   `
            : "";
        lines.push(`  ${label.padEnd(width)}  ${fare.padEnd(8)}  ${places}${mark}${active}${times}`.trimEnd());
      }
      // ⚠ **Which way THIS viewer's ride goes** (D8c): the board prices it the
      // way their setting says, and says so.
      const self =
        MixinApi.isEnvironment(viewer) &&
        viewer.getOwnSetting<string>("tpa.power") === "self";
      lines.push(
        self
          ? "You are set to channel your own reserve (`--meter` for this ride only)."
          : "Mana is on the gate's meter (`teleport <stop> --channel` to bring your own).",
      );
      // ⭐ The fare's parts, one per priced stop (the owner's 11-29 ruling: one
      // total with the breakdown, so gouging is visible).
      const parts = rows
        .filter((r) => r.quote.price.total > 0)
        .map(({ label, quote }) => {
          const p = quote.price;
          const n = (minor: number): string =>
            Money.of(minor, BankingApi.compactCurrency()).renderSign().slice(Currency.of(BankingApi.compactCurrency()).sign.length);
          return `${label} ${this.fareWord(quote)}: gate ${n(p.gate)} · network ${n(p.network)} · arrival ${n(p.arrival)} · mana ${n(p.mana)}`;
        });
      if (parts.length > 0) lines.push(`(${parts.join(". ")}.)`);
      lines.push("Ride with `teleport <stop>`.");
      return lines.join("\n");
    }

    /* ── the price and the quote (first-hour D9) ────────────────── */

    /**
     * ⭐ Fares per PLACE on the plate (#283, eternal-city D11). The rider is
     * one place; a hitched cart is another, with its own fare. Each place
     * pays the route's fee, its network share and the arrival surcharge;
     * its mana part is the lift of its NOMINAL mass (`tpa.place.personKg`;
     * a cart's band in `tpa.place.freightBandsKg`) at the gate's rate.
     * What the rider carries is in their place and free. The gate draws
     * the TRUE lift (`costTau`): the physics stays in the mana.
     */
    async priceRide(traveler: Stuff, ref: string, powered: boolean): Promise<RidePrice> {
      const route = this._routes.get(ref);
      const dest = await StuffApi.singleton<Stuff & FastTravel>(ref);
      const gate = this.poweredGate();
      const riderKg = this.bodyKg(traveler);
      const cart = MixinApi.isHauling(traveler) ? traveler.getHauledCart() : null;
      const cartKg = cart ? this.cartLoadKg(cart) : 0;
      // The true lift of the rider; the lift is linear in mass, so it also
      // gives the hop's lift per kg, which prices a nominal place and the cart.
      const riderTau = gate ? await MagicApi.relocationCost({ traveler, to: await dest.getArrivalRoom() }) : 0;
      const perKgTau = riderKg > 0 ? riderTau / riderKg : 0;
      const costTau = riderTau + perKgTau * cartKg;
      // The route's fee and the arrival surcharge are posted in whole
      // zorkmids; the fare settles in minor units (D14). The mana rate is a
      // dial in zorkmids per τ, exact to the hundredth, rounded up.
      const fee = BankingApi.money(route?.fee ?? 0).minor;
      const arrival = BankingApi.money(dest.getSurcharge()).minor;
      const network = fee > 0 ? Math.min(fee, this.networkFeeBase() + Math.floor(fee * this.networkFeeRate())) : 0;
      const place = (label: string, tau: number): RidePlace => {
        const mana = gate && !powered ? Math.ceil(tau * gate.manaRatePerTau() * BankingApi.money(1).minor - 1e-9) : 0;
        return { label, gate: fee - network, network, arrival, mana, total: fee + arrival + mana };
      };
      // A body with no mass of its own (a fixture in a suite) pays its own lift.
      const personKg = this.placeSetting(AppSettingKeys.tpaPlacePersonKg);
      const places = [place("you", riderKg > 0 && personKg > 0 ? perKgTau * personKg : riderTau)];
      const band = cart ? this.freightBand(cartKg) : null;
      if (cart) places.push(place(cart.presentationPhrase().bare(), perKgTau * (band ?? cartKg)));
      const plate = this._plateMaxKg;
      const overloaded = (cart !== null && band === null) || (plate !== null && riderKg + cartKg > plate);
      const sum = (k: "gate" | "network" | "arrival" | "mana" | "total"): number =>
        places.reduce((n, p) => n + p[k], 0);
      return {
        gate: sum("gate"),
        network: sum("network"),
        arrival: sum("arrival"),
        mana: sum("mana"),
        total: sum("total"),
        costTau,
        places,
        overloaded,
      };
    }

    async quoteRide(traveler: Stuff, route: TravelRoute, spec: TravelRideSpec): Promise<RideQuote> {
      const node = this as unknown as Stuff;
      const gate = this.poweredGate();
      const powered = await this.resolvePower(spec, traveler);
      const price = await this.priceRide(traveler, route.ref, powered);
      let by: RideQuote["by"] = "pass";
      let rideOn = powered;
      const quote = (blocked: RideBlock | null, pays = price.total): RideQuote => ({
        price,
        pays: Money.of(pays, BankingApi.compactCurrency()),
        by,
        powered: rideOn,
        blocked,
      });
      const block = (reason: string, gateWords: string, board: string | null, whole = false): RideQuote =>
        quote({ reason, gate: gateWords, board, whole });

      if (!this.isDeparture()) {
        return block("not-departure", "this terminal is for arrivals only", "This terminal is for arrivals only.", true);
      }
      if (this.getStatus() !== "operational") {
        // ⭐ Name the CAUSE when there is one, in the shipped six words.
        const supply = gate?.supplyState() ?? null;
        const words = supply
          ? `this gate is out of service — ${SUPPLY_STATE_GLOSS[supply]}`
          : "this gate is out of service — no departures board here today";
        return block(supply === "dry" ? "gate-dry" : "out-of-service", words, `${cap(words)}.`, true);
      }
      // ⚠ The arming floor refuses a BYO ride TOO (AC13a): below it there is
      // nothing for the mana to arrive INTO.
      if (gate && !gate.isArmed()) {
        const words = "this gate is dark — there is not enough left in it to hold the working open at all";
        return block("gate-dry", words, `${cap(words)}.`, true);
      }
      // How this traveler goes (D11, D20): by a pass that has the stop;
      // else by a ticket they present for this gate and this stop.
      const pass = MixinApi.isHasLine(traveler) ? traveler.presentCredential("travel", node) : undefined;
      if (!pass?.isRegistered(route.ref) && !this.ridesOnCardAlone(traveler)) {
        const here = node.getTemplatePath() ?? "";
        const tickets = this.ticketsOn(traveler);
        if (tickets.some((t) => t.ridesFrom(here, route.ref))) {
          // A ticket ride is on the meter, whatever the flag or the setting
          // says, and was paid at the sale.
          by = "ticket";
          rideOn = false;
        } else {
          const other = tickets.find((t) => t.ridesElsewhereTo(route.ref));
          if (other) {
            const words = `That ticket is for ${await this.gateNameOf(other.getGate())}.`;
            return block("ticket-elsewhere", words, null);
          }
          if (!pass) {
            return block(
              "travel-no-carrier",
              "nothing you carry shows your line to the terminal — a phone, an implant or a travel card does; the clerk gives out cards free",
              null,
            );
          }
          return block(
            "not-registered",
            "that stop isn't on your pass yet — reach it once on foot and `tpa register`, or ride there on a ticket",
            NOT_ON_PASS,
          );
        }
      }
      if (!MixinApi.isMobile(traveler) || !MixinApi.isContainable(traveler)) {
        return block("immobile", "you can't travel", "You can't travel.", true);
      }
      // ⭐ The plate will not arm over its load (#283) — before any draw or charge.
      if (price.overloaded) return block("overloaded", OVERLOADED, OVERLOADED, true);
      // ⭐ A carried cart must fit where the ride puts it (a booth, a small
      // room) — refused here, before any draw or charge, in the tape
      // measure's own words.
      const cart = MixinApi.isHauling(traveler) ? traveler.getHauledCart() : null;
      if (cart) {
        const room = await (await StuffApi.singleton<Stuff & FastTravel>(route.ref)).getArrivalRoom();
        const fit = room.fitRefusal(cart);
        if (fit) {
          const words = `The ${cart.presentationPhrase().bare()} won't fit.`;
          return block(fit.reason, words, null);
        }
      }
      // ⭐ The hop against the gate: a RELATIONSHIP, not a property — the same
      // gate runs a cheaper hop (AC13b). Read only: the light is the ride's.
      if (gate && !rideOn) {
        const state = gate.stateForDraw(price.costTau);
        if (state) {
          return block(
            state === "overdrawn" ? "overdrawn" : "out-of-service",
            `this gate cannot cover that hop — ${SUPPLY_STATE_GLOSS[state]}. A shorter one, a cell in its bay, or channel your own.`,
            `this gate cannot cover that hop — ${SUPPLY_STATE_GLOSS[state]}`,
          );
        }
      }
      // A ticket is the rider's place; a cart's place is paid at boarding.
      const owed = this.owedOn(price, by);
      if (owed === 0) return quote(null, 0);
      const settles = await BankingApi.quoteSettle(traveler, Money.of(owed, BankingApi.compactCurrency()), node);
      if (settles === null) return block("fare-declined", "you can't cover the fare", "you can't cover it");
      return quote(null, settles.pays.minor);
    }

    /**
     * ⭐ Only a player has a line at the Exchange, and so a pass. Anybody else
     * rides on the travel card they bear: a carter with his house's goods.
     */
    private ridesOnCardAlone(traveler: Stuff): boolean {
      return (
        !MixinApi.isHasLine(traveler) &&
        MixinApi.isContainer(traveler) &&
        traveler.getCarriedContents().some((s) => s instanceof TravelCard)
      );
    }

    /** The Authority's tickets `traveler` presents — in hand, or one wrapper down. */
    private ticketsOn(traveler: Stuff): TravelTicket[] {
      if (!MixinApi.isCarrying(traveler)) return [];
      return traveler.presented().filter((s): s is TravelTicket => s instanceof TravelTicket);
    }

    /** A gate's name as a ticket and its refusals say it — *Gate A*. */
    private async gateNameOf(ref: string): Promise<string> {
      const gate = await StuffApi.singleton<Stuff & FastTravel>(ref);
      return gate.getBoardLabel() ?? gate.getPresentation();
    }

    async sellTicket(
      buyer: Stuff,
      ref: string,
      at: Stuff,
    ): Promise<ActOutcome<TicketSold> | CantCover> {
      AccessApi.requireActor(buyer);
      const node = this as unknown as Stuff;
      const here = node.getTemplatePath();
      if (!here) throw new ContentError(node.stuffId, null, "a TPA terminal with no template path cannot sell a ticket");
      // The meter's price, always: a ticket ride brings no mana of its own.
      // ⭐ A ticket is one PLACE — the rider's (#283); a cart pays at boarding.
      const p = (await this.priceRide(buyer, ref, false)).places[0]!;
      const amount = Money.of(p.total, BankingApi.compactCurrency());
      let pays = Money.of(0, BankingApi.compactCurrency());
      // The paper first, so a sale that settles always has its ticket to hand
      // over; discarded if the money does not clear.
      const { ticket, stop, gate } = await this.printTicket(here, ref);
      if (p.total > 0) {
        const q = await BankingApi.quoteSettle(buyer, amount, at);
        const dest = await StuffApi.singleton<Stuff & FastTravel>(ref);
        const declined = q === null ? true : (await this.settleFare(p.gate, p.network, p.arrival, p.mana, dest, at)) !== null;
        if (declined || q === null) {
          await StuffApi.destruct(ticket);
          return { ok: false, reason: "/system/tpa/reasons/cant-cover", facts: { amount: amount.renderSign() } };
        }
        pays = q.pays;
      }
      ContainmentApi.move(ticket, buyer as Stuff & Container);
      return { ok: true, facts: { stop, gate, pays, fare: pays.minor === 0 ? "nothing" : pays.renderSign() } };
    }

    /** The paper for one ride from here to `ref`: stamped and worded, in nobody's hands yet. */
    private async printTicket(here: string, ref: string): Promise<{ ticket: TravelTicket; stop: string; gate: string }> {
      const stop = await (await StuffApi.singleton<Stuff & FastTravel>(ref)).getDestinationLabel();
      const gate = this.getBoardLabel() ?? (this as unknown as Stuff).getPresentation();
      const ticket = await StuffApi.clone<TravelTicket>(TpaPaths.travelTicket);
      ticket.setTrip(here, ref, `${gate} → ${stop}`);
      return { ticket, stop, gate };
    }

    // ⭐ Only an NPC handing its OWN ticket — the ACTOR is the issuer and is
    // an NPC (the `tpa-ticket` effect runs as the speaking NPC); never eval,
    // never a player. Gated on the actor: the frame's caller is whatever code
    // dispatched the dialogue loop.
    @CallSecurity(SecurityPolicies.Custom((_caller, _target, _method, args) => {
      const actor = ExecutionContextApi.getActor() as Stuff | null;
      return actor !== null && MixinApi.isBehaved(actor) && actor.stuffId === (args?.[1] as Stuff | undefined)?.stuffId;
    }, "ActorIsTheIssuingNpc"))
    async issueTicket(
      agent: BusinessStuff,
      issuer: Stuff,
      holder: Stuff,
      ref: string,
      opts?: { joining?: string },
    ): Promise<ActOutcome<{ stop: string; gate: string }> | AgencyRefusal> {
      // ⭐ The agent's hand acts — never the holder (the ticket is given, not bought).
      AccessApi.requireActor(issuer);
      const here = this.ticketGatePath();
      // A ticket is handed across, so the two stand together.
      const at = (s: Stuff): Stuff | null => (MixinApi.isContainable(s) ? s.getContainer() : null);
      if (at(issuer) === null || at(issuer) !== at(holder)) {
        throw new Error("issueTicket: the holder is not standing beside the issuer");
      }
      if (!agent.employs(issuer) && !(await agent.hasProprietor(issuer))) {
        return { ok: false, reason: "/system/tpa/reasons/not-an-agent" };
      }
      const label = this.hasRoute(ref)
        ? await (await StuffApi.singleton<Stuff & FastTravel>(ref)).getDestinationLabel()
        : ref;
      const holderKey = holder.getIdentityPath() ?? "";
      const grant = this.hasRoute(ref) ? await this.agencyOf(agent.getIdentityPath() ?? "") : null;
      const list = grant !== null && grant.covers(here, ref) ? grant.list : null;
      const listed =
        list !== null && holderKey !== "" && (opts?.joining === list || (await this.listNames(list, holderKey)));
      if (!listed) {
        return { ok: false, reason: "/system/tpa/reasons/no-agency", facts: { stop: label } };
      }
      const handed = await this.handOver(holder, ref, issuer);
      return handed.ok ? { ok: true, facts: { stop: handed.facts.stop, gate: handed.facts.gate } } : handed;
    }

    @CallSecurity(SecurityPolicies.FromModule("/system/tpa/idea/TeleportAuthority"))
    async issueOnJoining(
      grant: AgencyGrant,
      holder: Stuff,
    ): Promise<ActOutcome<{ stops: string[] }> | AgencyRefusal> {
      const here = this.ticketGatePath();
      const pass = MixinApi.isHasLine(holder) ? holder.getCredential("travel") : undefined;
      // Every stop is checked before any is printed — no partial issuance.
      const owed: string[] = [];
      for (const ref of grant.stops) {
        if (grant.seat === null || !grant.covers(here, ref) || !this.hasRoute(ref)) {
          return { ok: false, reason: "/system/tpa/reasons/no-agency", facts: { stop: ref } };
        }
        // Idempotent: the pass already has the stop, or a ticket for it is in hand.
        if (pass?.isRegistered(ref) || this.ticketsOn(holder).some((t) => t.ridesFrom(here, ref))) continue;
        const priced = await this.freeOrRefusal(holder, ref);
        if (priced !== null) return priced;
        owed.push(ref);
      }
      const stops: string[] = [];
      for (const ref of owed) {
        const handed = await this.handOver(holder, ref, null);
        if (!handed.ok) throw new Error(`issueOnJoining: '${ref}' refused after its check passed (${handed.reason})`);
        stops.push(handed.facts.stop);
      }
      return { ok: true, facts: { stops } };
    }

    /** This gate's path, as a ticket names where it rides from. */
    private ticketGatePath(): string {
      const node = this as unknown as Stuff;
      const here = node.getTemplatePath();
      if (!here) throw new ContentError(node.stuffId, null, "a TPA terminal with no template path cannot issue a ticket");
      return here;
    }

    /**
     * ⭐ An agency's ticket, handed over: free only (a ticket is one PLACE at
     * the meter's price, and an agency gives only a free one), printed by
     * this gate, then into the giving `hand` and across to `holder` — or,
     * with no hand (the Authority's issue on joining), straight to the holder.
     */
    private async handOver(
      holder: Stuff,
      ref: string,
      hand: Stuff | null,
    ): Promise<ActOutcome<{ stop: string; gate: string }> | AgencyRefusal> {
      const priced = await this.freeOrRefusal(holder, ref);
      if (priced !== null) return priced;
      const { ticket, stop, gate } = await this.printTicket(this.ticketGatePath(), ref);
      if (hand !== null) ContainmentApi.move(ticket, hand as Stuff & Container);
      ContainmentApi.move(ticket, holder as Stuff & Container);
      return { ok: true, facts: { stop, gate } };
    }

    /** @nothing a free ride asks nothing — an agency ticket is free only: the refusal when the ride to `ref` would cost `holder`, else null. */
    private async freeOrRefusal(holder: Stuff, ref: string): Promise<AgencyRefusal | null> {
      const p = (await this.priceRide(holder, ref, false)).places[0]!;
      if (p.total === 0) return null;
      const amount = Money.of(p.total, BankingApi.compactCurrency()).renderSign();
      return { ok: false, reason: "/system/tpa/reasons/agency-priced", facts: { amount } };
    }

    /**
     * The agency the Authority holds for `agentKey` — asked of the Authority,
     * the one reader of its record. Its class is imported at the call, not at
     * module scope: the Authority narrows its gates by this mixin, so a
     * static import would close a cycle (Authority → FastTravel → Authority).
     */
    private async agencyOf(agentKey: string): Promise<AgencyGrant | null> {
      const { default: TeleportAuthority } = await import("../idea/TeleportAuthority");
      const authority = await StuffApi.singleton<Stuff>(TpaPaths.authority);
      if (!(authority instanceof TeleportAuthority)) {
        throw new ContentError(TpaPaths.authority, null, "is not the Teleport Authority");
      }
      return authority.agencyOf(agentKey);
    }

    /** Does the list document at `path` name `key`? */
    private async listNames(path: string, key: string): Promise<boolean> {
      const raw = (await DocumentApi.read(path))?.getData().subjects;
      return Array.isArray(raw) && raw.includes(key);
    }

    /**
     * A stop's fare on the board: what the ride would take from this reader —
     * or, held on a ticket, what the ticket cost (the meter's price; the
     * boarding takes the ticket, not money). `free` when nothing is owed.
     */
    private fareWord(quote: RideQuote): string {
      const shown = quote.by === "ticket" ? quote.price.total : quote.pays.minor;
      return shown === 0 ? "free" : Money.of(shown, BankingApi.compactCurrency()).renderSign();
    }

    /** This node as a mana-powered gate, or null when it runs on nothing. */
    private poweredGate(): PoweredGate | null {
      return MixinApi.isActive(this as unknown as Stuff, MANA_POWERED_MIXIN)
        ? (this as unknown as PoweredGate)
        : null;
    }

    /** The network fee's base, a dial in whole zorkmids, as minor units (D14). */
    private networkFeeBase(): number {
      return BankingApi.money(Number(AppApi.setting(AppSettingKeys.fasttravelNetworkFeeBase)) || 0).minor;
    }

    /** The network fee's rate on the route fee. */
    private networkFeeRate(): number {
      return Number(AppApi.setting(AppSettingKeys.fasttravelNetworkFeeRate)) || 0;
    }

    /* ── the ride (the `TravelNode` shape) ──────────────────────── */

    /**
     * ⭐⭐ **Everything the NETWORK decides lives here**, with the pack:
     * the instrument gate, identity-bound clearance, direction, the
     * gate's own condition, the mana leg, the fare. The kernel's
     * `teleport` verb knows none of it — it finds something answering
     * the `TravelNode` shape and asks.
     *
     * That split is what lets a privileged person teleport with no
     * network installed at all (the verb's other two forks are kernel),
     * and lets a network ship its own rules with no kernel MR.
     *
     * ⚠ The ONE reason the caller falls through on is
     * `route-not-found`: the network not going somewhere is not a
     * refusal of the traveler, and a caster standing at a gate is not
     * worse off than one standing in a field.
     */
    async ride(
      traveler: Stuff,
      spec: TravelRideSpec,
    ): Promise<TravelRideOutcome> {
      const node = this as unknown as Stuff;
      // The keyword picks the route (a raw token, matched locally against
      // this node's routes — NOT the MQL world resolution).
      const res = await this.resolveRouteByKeyword(spec.keyword);
      if (res.ambiguous) {
        return nil(`several routes match '${spec.keyword}' — be more specific`, "ambiguous");
      }
      if (!res.route) {
        // ⭐ The network does not go there — but you might. `route-not-found`
        // is the ONE reason the kernel's verb falls THROUGH to the spell
        // on: the node is a convenience, not a permission, and a caster
        // standing at a gate is not worse off than one in a field.
        return nil(`no route here goes to '${spec.keyword}'`, "route-not-found");
      }
      this.setSelectedDestination(res.route.ref);
      const ref = res.route.ref;

      // ⭐ One decision (first-hour D9): the board read the same quote.
      const quote = await this.quoteRide(traveler, res.route, spec);
      const gate = this.poweredGate();
      // The amber light is the RIDE's (a relationship, not a property): the
      // selected ride notes its cost on the gate, which the board never does.
      if (gate && gate.isArmed() && this.getStatus() === "operational") gate.noteRideCost(quote.price.costTau);
      if (quote.blocked) return nil(quote.blocked.gate, quote.blocked.reason);
      if (!MixinApi.isMobile(traveler)) return nil("you can't travel", "immobile");

      const destNode = await StuffApi.singleton<Stuff & FastTravel>(ref);
      const arrivalRoom = await destNode.getArrivalRoom();
      const costTau = quote.price.costTau;

    /* ── the mana leg (D8) ────────────────────────────────────────
       *
       * ⭐⭐ **The ride is not a cast.** It issues no `prepareCast` and no
       * `resolveCast`: it QUOTES `MagicApi.relocationCost`, draws that
       * many τ off the terminal, settles the money, and moves the
       * traveler with `Mobile.teleport`. That is D10's *"the TPA is a
       * utility selling a capability its customers do not have"*
       * expressed structurally — a ride through the cast pipeline would
       * inherit the band gate, and the network's entire customer base
       * would be locked out of the network.
       *
       * The two paths share the COST FUNCTION, not the pipeline.
       */
      if (gate) {
        if (quote.powered) {
          // BYO. ⭐ NO spell-knowledge gate: fuel is not casting (D8), so
          // this calls `chargeFrom` directly rather than going through
          // `recharge`, which additionally requires knowing `transfer`.
          const deficit = Math.max(0, costTau - gate.getStoredTau());
          if (deficit > 0) {
            const transfer = await gate.chargeFrom(traveler, deficit);
            if (transfer.refusal) {
              return nil(transfer.refusal, "cannot-channel");
            }
            if (gate.getStoredTau() < costTau) {
              return nil("you pour what you have into it, and it is not enough", "insufficient-mana");
            }
          }
        }
        if (!(await gate.draw(costTau))) {
          const why = gate.stateForDraw(costTau);
          return nil(why ? `the gate will not run — ${SUPPLY_STATE_GLOSS[why]}` : "the gate will not run",
            "gate-cannot-draw",
          );
        }
      }

      // Paid routes settle the fare BEFORE traveling. A ticket was paid at
      // the sale. ⭐ Every place that is not on a ticket pays here (#283).
      // ⭐⭐ The mana drawn above is the ride's CLAIM (money-sweep #278, D3):
      // a fare that does not clear gives the τ back to the gate before it
      // refuses — the gate's store, never the rider, keeps nothing it was not
      // paid for. (The draw comes first because a draw cannot be paid back
      // and a fare cannot be un-drawn: τ can be returned, money taken for a
      // ride that will not run could not.)
      const paid = quote.by === "ticket" ? quote.price.places.slice(1) : quote.price.places;
      if (this.owedOn(quote.price, quote.by) > 0) {
        const part = (k: "gate" | "network" | "arrival" | "mana"): number => paid.reduce((n, pl) => n + pl[k], 0);
        let declined: TravelRideOutcome | null;
        try {
          declined = await this.settleFare(part("gate"), part("network"), part("arrival"), part("mana"), destNode, node);
        } catch (err) {
          if (gate) gate.receiveCharge(costTau);
          throw err;
        }
        if (declined) {
          if (gate) gate.receiveCharge(costTau);
          return declined;
        }
      }

      // ⭐ Boarding on a ticket (D20): one ticket leaves the stack, and the
      // rider is told before the ride; arriving records the stop on their
      // pass, said the first time — the node tells its own rider (D12).
      if (quote.by === "ticket") {
        const here = node.getTemplatePath() ?? "";
        const ticket = this.ticketsOn(traveler).find((t) => t.ridesFrom(here, ref));
        if (!ticket) return nil("you have no ticket for that ride", "no-ticket");
        const one = ticket.getQuantity() > 1 ? await ticket.split(1) : ticket;
        await StuffApi.destruct(one);
      }

      // ⭐ The jump's lines (fast-travel-slate § The TPA console, item 4;
      // alpha-places W9): the RIDER reads nothing — the new room's look
      // tells them where they are — except the first ride they ever take,
      // a teaching line, once (`teachOnce`, the shipped store). A room
      // reads the console's words for the move (the cause), or, from a
      // booth, the booth's own (its chime, its way out). An inbound
      // traveler takes priority: a booth at the far end is cleared first,
      // so an arrival never fails. A hitched cart rides the plate with its
      // hauler, hitch standing (`hauling: carry`, eternal-city D10).
      const fromBooth = this.housingOf(node);
      const toBooth = this.housingOf(destNode);
      if (toBooth) await toBooth.clearForArrival();
      if (traveler instanceof Avatar) traveler.teachOnce("tpa.first-jump", Mml.text(FIRST_JUMP), { times: 1 });
      traveler.teleport(arrivalRoom, {
        hauling: "carry",
        cause: {
          ...(fromBooth ? {} : { out: LEVER_WORDS }),
          ...(toBooth ? {} : { in: BESIDE_WORDS }),
        },
      });
      fromBooth?.chime();
      toBooth?.noteArrival(traveler);
      if (quote.by === "ticket" && MixinApi.isHasLine(traveler) && traveler.presentCredential("travel", node)) {
        const recorded = await destNode.registerFor(traveler);
        if (recorded.ok && !recorded.facts.already) {
          MessageApi.scene(traveler).topic("act.deed").toSelf(Mml.escape(destNode.passLine(recorded.facts))).send();
        }
      }
      return { ok: true };
    }

    /**
     * **Whose mana pays** — the shipped three-tier chain, not a
     * hand-rolled `resolveSetting(...) ?? 'terminal'` (the exact
     * antipattern CLAUDE.md names against `LocomotionApi.defaultModeFor`):
     *
     * ```
     * flag (--channel | --meter)  →  actor setting `tpa.power`  →  terminal
     * ```
     *
     * Returns `true` when the TRAVELER powers the hop.
     */
      private async resolvePower(
      spec: TravelRideSpec,
      traveler: Stuff,
    ): Promise<boolean> {
      if (spec.channel) return true;
      if (spec.meter) return false;
      const setting = MixinApi.isEnvironment(traveler)
        ? traveler.getOwnSetting<string>("tpa.power")
        : undefined;
      return setting === "self";
      }

    /**
     * Settle a paid trip — `total = fee + surcharge`, both optional — split
     * across up to three operating budgets, all resolved **un-spoofably** (never
     * a caller parameter), and conserved:
     *
     *  - **`fee`** (the route's departure charge) → the Business operating the
     *    **departure terminal** (`ensureOperatorAt(node)` — keyed on the fixture,
     *    not the room, so two venues sharing a room each resolve their own
     *    operator; stands the Business up lazily if it isn't live), which keeps
     *    `fee − networkFee`;
     *  - the TPA **network fee** (`min(fee, base + floor(fee × rate))`) → the
     *    global TPA operating budget (levied on the ride, i.e. the `fee` only);
     *  - **`surcharge`** (the destination node's own arrival charge) → the
     *    Business operating the **destination terminal**, the mirror of the fee's
     *    departure attribution — again fixture-keyed.
     *
     * All un-spoofable (resolved from the fixtures, never a caller token). A
     * `fee > 0` with no departure operator, or a `surcharge > 0` with no
     * destination operator, is an authoring error → refuse. Tries
     * credential, then cash — both split identically (cash via the cash bridge,
     * D12). Returns false (and refuses, without moving the traveler) on
     * no-operator / insufficient funds.
     */
    private async settleFare(
      gateShare: number,
      network: number,
      surcharge: number,
      manaCharge: number,
      destNode: Stuff & FastTravel,
      reader: Stuff,
    ): Promise<TravelRideOutcome | null> {
      // Departure operator (collects the base fare and resells its own mana) —
      // required when there is either. Keyed on the departure TERMINAL (the
      // fixture), stood up lazily if needed. ⚠ A free route on the meter still
      // owes the mana: before first-hour it had no payee (the surcharge-only
      // branch below assumed a surcharge), so the settle threw and the rider
      // read "you can't cover the fare".
      // ⭐ The network's share is PASSED, never recomputed: a ride of two
      // places owes two shares, which the formula on their summed fee
      // would not give (#283).
      const fee = gateShare + network;
      let cityBudgetAccount: string | null = null;
      if (fee > 0 || manaCharge > 0) {
        const here = (this as unknown as Stuff).getTemplatePath();
        const operator = here ? await EmploymentApi.ensureOperatorAt(here) : null;
        if (!operator) {
          return nil("this gate has no operator to collect the fare", "no-operator");
        }
        try {
          // Custody is the operator Business's authored banksAt.
          cityBudgetAccount = await EmploymentApi.operatingAccountOf(operator);
        } catch {
          return nil("the fare can't be collected here", "no-operator");
        }
      }

      // Destination operator (collects the surcharge) — required only when
      // surcharge>0. Keyed on the destination TERMINAL (the fixture), never a token.
      let destOperatorAccount: string | null = null;
      if (surcharge > 0) {
        const destHere = (destNode as unknown as Stuff).getTemplatePath();
        const destOperator = destHere
          ? await EmploymentApi.ensureOperatorAt(destHere)
          : null;
        if (!destOperator) {
          return nil("this destination has no operator to collect its surcharge",
            "no-operator",
          );
        }
        try {
          destOperatorAccount =
            await EmploymentApi.operatingAccountOf(destOperator);
        } catch {
          return nil("the surcharge can't be collected there", "no-operator");
        }
      }

      // The same arithmetic `priceRide` shows on the board.
      let networkFee = network;
      // The network fee accrues to the Teleport Authority — a Business (its
      // operating account, custodied at its authored banksAt), never a bare
      // well-known account id. An unresolvable TPA (unseeded world) forfeits
      // the levy to the departure operator rather than blocking the ride.
      let tpaAccount: string | null = null;
      if (networkFee > 0) {
        tpaAccount = await this.resolveTpaAccount();
        if (!tpaAccount) {
          console.warn(
            "TeleportController: no Teleport Authority Business resolvable — network fee waived",
          );
          networkFee = 0;
        }
      }
      const total = fee + surcharge + manaCharge;

      // Build the split. When there's a base fare, the departure city budget is
      // the main payee (nets `fee − networkFee = total − networkFee − surcharge`)
      // and the TPA + destination legs are splits. A surcharge-only trip
      // (fee 0) pays the whole surcharge to the destination operator directly.
      const splits: Charge["splits"] = [];
      let payeeAccountId: string;
      if (cityBudgetAccount) {
        payeeAccountId = cityBudgetAccount;
        if (networkFee > 0 && tpaAccount) {
          splits.push({ accountId: tpaAccount, amount: Money.of(networkFee, BankingApi.compactCurrency()), category: "networkFee" });
        }
        if (destOperatorAccount && surcharge > 0) {
          splits.push({ accountId: destOperatorAccount, amount: Money.of(surcharge, BankingApi.compactCurrency()), category: "fare" });
        }
      } else {
        // Surcharge-only (a free route, no mana, into a surcharged destination).
        // Reached only when fee === 0 and manaCharge === 0, so settleFare's
        // guard implies surcharge > 0, so destOperatorAccount was set above.
        payeeAccountId = destOperatorAccount!;
      }

      const charge: Charge = {
        amount: Money.of(total, BankingApi.compactCurrency()),
        reason: "TPA fare",
        presented: true,
        payeeAccountId,
        category: "fare",
        splits,
        // ⭐ The fare reads the line the reader is shown (the Exchange
        // build, D5): this terminal for a ride, the window for a sale.
        reader,
      };
      // ⭐ The settlement chooses the leg, once (money-sweep W4): the
      // credential when it would clear, else coin — a coin-holder rides too,
      // and the split holds either way (cash crosses the bridge). A fare
      // that does not clear is declined and moved nothing; a card posting
      // that threw after it posted is never charged again in coin. A fault
      // that is not a refusal is a defect and propagates as it is.
      try {
        await BankingApi.settle(charge, { kind: "any" });
        return null;
      } catch (err) {
        if (err instanceof Refusal) return nil("you can't cover the fare", "fare-declined");
        throw err;
      }
      }

    /* ── helpers ────────────────────────────────────────────────────── */

    /**
     * The Teleport Authority's operating account: resolve the TPA Business
     * (`fasttravel.tpaBusinessPath`, stood up on demand) and open/find its
     * account at its authored `banksAt`. Null when unseeded/unresolvable —
     * the caller waives the levy rather than blocking the ride.
     */
      private async resolveTpaAccount(): Promise<string | null> {
      let path = "";
      try {
        path = AppApi.setting(AppSettingKeys.fasttravelTpaBusinessPath) || "";
      } catch {
        return null; // settings unwarmed (tests) — no TPA to levy for
      }
      if (!path) return null;
      try {
        const tpa = await StuffApi.singleton<Stuff>(path);
        if (!tpa || !MixinApi.isBusiness(tpa)) return null;
        return await EmploymentApi.operatingAccountOf(tpa);
      } catch {
        return null;
      }
      }


    /* ── cascade load ───────────────────────────────────────────── */

    /** Resolve every route's destination to a live singleton (cascades). */
    async armNetwork(): Promise<void> {
      for (const route of this._routes.values()) {
        try {
          await StuffApi.singleton(route.ref);
        } catch (err) {
          console.warn(
            `fast-travel cascade: route ${route.ref} failed to load:`,
            err instanceof Error ? err.message : String(err),
          );
        }
      }
    }

    /* ── timetable (world-clock-bound) ──────────────────────────── */

    armTimetable(): void {
      this.disarmTimetable();
      const host = this as unknown as Stuff;
      if (this._advanceMode === "scheduled") {
        for (const route of this._routes.values()) {
          for (const pattern of route.departures) {
            this._clockHandles.push(
              WorldClockApi.cron(
                pattern,
                () => this.selectDeparture(route.ref),
                {
                  host,
                },
              ),
            );
          }
        }
      } else if (this._advanceMode === "cycle" && this._cycleInterval) {
        this._clockHandles.push(
          WorldClockApi.every(
            this._cycleInterval,
            () => this.advanceSelection(),
            {
              host,
            },
          ),
        );
      }
    }

    disarmTimetable(): void {
      for (const h of this._clockHandles) h.cancel();
      this._clockHandles = [];
    }

    /* ── folded helpers ───────────────────────────────────────────── */

    /** The console a booth encloses it in, or null for one that stands free (D8). */
    private housingOf(node: Stuff): TpaBooth | null {
      const at = MixinApi.isContainable(node) ? node.getContainer() : null;
      return at instanceof TpaBooth ? at : null;
    }

    /** What a ride takes from the rider: every place, or every place but a ticket's. */
    private owedOn(price: RidePrice, by: RideQuote["by"]): number {
      return by === "ticket" ? price.places.slice(1).reduce((n, p) => n + p.total, 0) : price.total;
    }

    /** A body's weight on the plate — itself and what it bears. */
    private bodyKg(s: Stuff): number {
      let kg = MixinApi.isTangible(s) ? s.getMass().rawValue() : 0;
      if (MixinApi.isLoadBearing(s)) kg += s.getBorneBurden().rawValue();
      return Number.isFinite(kg) && kg > 0 ? kg : 0;
    }

    /** A hitched cart's weight on the plate — its frame and its load. */
    private cartLoadKg(cart: Stuff): number {
      if (!MixinApi.isHaulable(cart)) return this.bodyKg(cart);
      const factor = cart.getDraftFactor();
      const kg = factor > 0 ? cart.getDraftLoad().rawValue() / factor : this.bodyKg(cart);
      return Number.isFinite(kg) && kg > 0 ? kg : 0;
    }

    /** A tariff dial in kg; a missing or bad value states no nominal mass (0). */
    private placeSetting(key: string): number {
      try {
        const n = Number(AppApi.setting(key));
        return Number.isFinite(n) && n > 0 ? n : 0;
      } catch {
        // @quiet settings unwarmed (a suite): no nominal mass, so a person pays their own lift.
        return 0;
      }
    }

    /** The first freight band at or above `kg`, or null above the last (#283). */
    private freightBand(kg: number): number | null {
      let bands: unknown = [];
      try {
        bands = JSON.parse(AppApi.setting(AppSettingKeys.tpaPlaceFreightBandsKg) || "[]");
      } catch {
        // @quiet an unparseable dial states no band: every cart is over it, and the gate says so.
        bands = [];
      }
      const sorted = (Array.isArray(bands) ? bands : [])
        .map(Number)
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);
      return sorted.find((b) => b >= kg) ?? null;
    }

    /** An amount as the board says it: `⊙1`, or `free`. */
    private moneyWord(minor: number): string {
      return minor === 0 ? "free" : Money.of(minor, BankingApi.compactCurrency()).renderSign();
    }

  }
  return FastTravelMixin;
}

/** A gate's sentence as the start of a board line. */
function cap(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** True if the live node carries `kw` among its keywords (Perceptible). */
function hasKeyword(node: Stuff, kw: string): boolean {
  return MixinApi.isPerceptible(node) && node.getKeywords().includes(kw);
}
