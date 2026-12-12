/**
 * TpaBooth — ⭐ **the standard TPA stop: a booth you step into, one person
 * at a time** (alpha-places D1–D10, N5). The booth is not a terminal: it is
 * the ROOM, and the console inside it is an ordinary `TpaTerminal` row
 * seated in it (`seatIn` the booth), so a ride arrives INSIDE the booth
 * (the console's container) with no change to the network. There is still
 * one terminal class (C2).
 *
 * `SingletonMixin(FixtureMixin(SealableMixin(ExitableVessel)))`:
 *   - **Singleton**, because the console's `seatIn` must FIND the booth,
 *     not clone a second one (`ContainmentApi.resolveLanding` clones
 *     anything that is not a singleton).
 *   - **Fixture**, so it seats itself in its place (`seatIn`) and stays.
 *   - **Sealable** and shut (`open: false` on the kind): the ribbed glass
 *     hides the occupant — a shut vessel keeps its light, sound and smell
 *     in (`ExitableVessel.getObviousNeighbours`).
 *   - **ExitableVessel**: `go booth` and `go out` are the shipped vessel
 *     ways; this class only words them ({@link exitWords}).
 *
 * ## The house rule (the TPA Authority's, on its own premises)
 *
 * - **One at a time.** A walker is refused while a body is inside
 *   (`booth-occupied`), or while they are on the Authority's list
 *   (`booth-listed`). Things carried are not bodies. That is {@link canEnter},
 *   the walker's gate only — a teleport asks no place.
 * - **An arrival is never refused.** A body that lands by the gate (not
 *   from the booth's own place) shows any body already inside out first,
 *   first-come ({@link onContainableAdded}); that show-out does not count.
 * - **The clocks are the game clock**, authored on the kind: at
 *   `askAfterS` the arrival is asked to step out, at `showOutAfterS` shown
 *   out. Both die when they leave, and with the booth.
 * - **A show-out after the ask is noted** on the Authority's list
 *   ({@link BoothList}); `listAfter` of them in a game day list the body
 *   for `listTermS`, derived on read and lifted by nothing but time.
 *
 * Nothing here asks whether a body is a player: the rule binds any body
 * (D10). See [docs/subsystems/fasttravel.md] § The booth.
 */

import ExitableVessel, {
  type VesselExitWords,
} from "@saxonberg/server/mud/lib/boundary/ExitableVessel";
import type Exit from "@saxonberg/server/mud/lib/boundary/Exit";
import type { EntryVeto } from "@saxonberg/server/mud/lib/boundary/Exitable";
import { SingletonMixin } from "@saxonberg/server/mud/lib/stuff/Singleton";
import { FixtureMixin } from "@saxonberg/server/mud/lib/stuff/Fixture";
import { SealableMixin } from "@saxonberg/server/mud/lib/spatial/Sealable";
import { Refusal } from "@saxonberg/server/mud/lib/errors";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { Mml } from "@saxonberg/server/mud/api/mml";
import { WorldClockApi, type ClockHandle } from "@saxonberg/server/mud/api/worldclock";
import { DiagnosticApi } from "@saxonberg/server/mud/api/diagnostics";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { Containable } from "@saxonberg/server/mud/lib/spatial/Containable";
import type { Mobile } from "@saxonberg/server/mud/lib/spatial/Mobile";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import BoothList from "../idea/BoothList";

/** Why a body was shown out: to make room for an arrival, or for keeping the booth. */
export type ShowOutReason = "arrival" | "kept";

const OCCUPIED = "/system/tpa/reasons/booth-occupied";
const LISTED = "/system/tpa/reasons/booth-listed";

/** The words the booth says — the requirements' surface, verbatim. */
const ASK_LINE = "The console chimes twice: please step out.";
const SHOWN_OUT_LINE = "The console chimes twice and the door folds open.";
const CHIME_LINE = "The console chimes.";

const TpaBoothBase = SingletonMixin(FixtureMixin(SealableMixin(ExitableVessel)));

export default class TpaBooth extends TpaBoothBase {
  static fieldMeta: FieldMeta = {
    askAfterS: { persistent: true, authorable: true },
    showOutAfterS: { persistent: true, authorable: true },
    listAfter: { persistent: true, authorable: true },
    listTermS: { persistent: true, authorable: true },
  };

  /** Game seconds after an arrival before the occupant is asked to step out. */
  public askAfterS = 120;
  /** Game seconds after an arrival before the occupant is shown out. */
  public showOutAfterS = 360;
  /** Counted show-outs inside a game day that list a body. */
  public listAfter = 3;
  /** How long a listing lasts, in game seconds. */
  public listTermS = 86_400;

  // A booth is bolted to its corner.
  public override fixedInPlace = true;

  /** Runtime: the body that arrived by the gate and is still inside, and its clocks. */
  private arrived: Stuff | null = null;
  private asked = false;
  private askClock: ClockHandle | null = null;
  private showOutClock: ClockHandle | null = null;
  /** Runtime: the Authority's list, stood up with the booth. */
  private list: BoothList | null = null;

  public getAskAfterS(): number { return this.askAfterS; }
  public setAskAfterS(v: number): void { this.askAfterS = TpaBooth.seconds("askAfterS", v); }
  public getShowOutAfterS(): number { return this.showOutAfterS; }
  public setShowOutAfterS(v: number): void { this.showOutAfterS = TpaBooth.seconds("showOutAfterS", v); }
  public getListAfter(): number { return this.listAfter; }
  public setListAfter(v: number): void {
    if (!Number.isInteger(v) || v < 1) throw new RangeError(`TpaBooth.listAfter must be a whole number ≥ 1, got ${v}`);
    this.listAfter = v;
  }
  public getListTermS(): number { return this.listTermS; }
  public setListTermS(v: number): void { this.listTermS = TpaBooth.seconds("listTermS", v); }

  /** A clock field's value: a finite number of game seconds above zero. */
  private static seconds(field: string, v: number): number {
    if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) {
      throw new RangeError(`TpaBooth.${field} must be game seconds above zero, got ${String(v)}`);
    }
    return v;
  }

  /**
   * Structural completion, as the console's and the main's: mint the two
   * ways (the vessel's), read the Authority's list, and seat on the corner
   * — a ride may land here before anyone has walked to the street.
   */
  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    this.list = await BoothList.get();
    await this.list.refresh();
    await this.seatSelf();
  }

  public override onDestruct(): void {
    this.stopClocks();
    super.onDestruct();
  }

  /* ── who is inside ─────────────────────────────────────────────── */

  /** The bodies inside, first-come. Things carried in are not bodies. */
  private bodiesInside(): Stuff[] {
    return this.getContents().filter((c) => (c as unknown as Stuff).isAgent()) as unknown as Stuff[];
  }

  /** The arrival still inside, or `null`. */
  private arrivedInside(): Stuff | null {
    const a = this.arrived;
    if (a === null || !MixinApi.isContainable(a) || a.getContainer() !== (this as unknown as Stuff)) return null;
    return a;
  }

  /* ── the walker's gate ─────────────────────────────────────────── */

  /** ⭐ One at a time, and not for a listed body. The walker's gate only. */
  public canEnter(mover: Stuff & Mobile & Containable, _via: Exit): EntryVeto {
    if (!mover.isAgent()) return { ok: true };
    if (this.bodiesInside().some((b) => b !== mover)) {
      return { ok: false, refusal: new Refusal(OCCUPIED) };
    }
    if (this.listedUntil(mover) !== null) {
      // An appeal edits the list by path; the next try reads the edit.
      if (this.list !== null) {
        void this.list.refresh().catch((err: unknown) => this.recordListFailure("read", err));
      }
      return { ok: false, refusal: new Refusal(LISTED) };
    }
    return { ok: true };
  }

  /* ── arrivals and departures ───────────────────────────────────── */

  /**
   * ⭐ A body that lands by the gate — from anywhere but the booth's own
   * place — is never refused: whoever is already inside is shown out first
   * (that show-out does not count), and the arrival's clocks start.
   */
  public onContainableAdded(thing: Stuff & Containable, from?: Stuff | null): void {
    if (!thing.isAgent()) return;
    const street = this.getContainer();
    if (from === null || from === undefined || from === street) return;
    for (const other of this.bodiesInside()) {
      if (other !== thing) this.showOut(other, "arrival");
    }
    this.stopClocks();
    this.arrived = thing;
    this.asked = false;
    this.restateExits();
    // Both clocks are the booth's own: cancelled when the arrival leaves,
    // and in `onDestruct` with the booth.
    this.askClock = WorldClockApi.after(Quantity.of(this.askAfterS, "s"), () => this.ask(thing));
    this.showOutClock = WorldClockApi.after(Quantity.of(this.showOutAfterS, "s"), () => {
      if (this.arrivedInside() === thing) this.showOut(thing, "kept");
    });
  }

  /**
   * A body leaving. By the gate (anywhere but the booth's place), the
   * street hears the console chime — *X steps into the TPA booth. The
   * console chimes.* is two moments. Leaving by the door keeps the arrived
   * mark until the crossing has said its line ({@link onExited}).
   */
  public onContainableRemoved(thing: Stuff & Containable, to?: Stuff | null): void {
    if (!thing.isAgent()) return;
    const street = this.getContainer();
    if (to === street) return;
    if (thing === this.arrived) this.clearArrival();
    if (to !== null && to !== undefined) {
      MessageApi.scene(this as unknown as Stuff).topic("act.move").toPeers(Mml.text(CHIME_LINE)).send();
    }
  }

  /** The crossing out has said its line; the arrival is over. */
  public onExited(mover: Stuff & Mobile & Containable, _via: Exit): void {
    if (mover === this.arrived) this.clearArrival();
  }

  /* ── the clocks ────────────────────────────────────────────────── */

  private ask(occupant: Stuff): void {
    if (this.arrivedInside() !== occupant) return;
    this.asked = true;
    if (!MixinApi.isSensor(occupant)) return;
    MessageApi.scene(occupant).topic("act.deed").toSelf(Mml.text(ASK_LINE)).send();
  }

  /**
   * ⭐ Show `occupant` out onto the booth's place — a MOVE, not a crossing
   * (D6): a crossing can be refused by the body (asleep, seated); the
   * guarantee cannot. The occupant reads the door folding open, the street
   * reads them step out, then the occupant reads the street. A `kept`
   * show-out after the ask is noted on the Authority's list.
   */
  public showOut(occupant: Stuff, why: ShowOutReason): void {
    const street = this.getContainer();
    if (street === null || !MixinApi.isContainable(occupant)) return;
    const counted = why === "kept" && occupant === this.arrived && this.asked;
    if (MixinApi.isSensor(occupant)) {
      MessageApi.scene(occupant).topic("act.move").toSelf(Mml.text(SHOWN_OUT_LINE)).send();
    }
    ContainmentApi.move(occupant, street);
    if (occupant === this.arrived) this.clearArrival();
    MessageApi.scene(occupant)
      .topic("act.move")
      .toPeers(Mml.compose`The console in the ${Mml.fromMarkup(`<thing>${Mml.escape(this.boothName())}</thing>`)} chimes twice, and ${Mml.actor(occupant)} steps out.`)
      .send();
    if (MixinApi.isMobile(occupant)) {
      void occupant.autoLookOnArrival().catch((err: unknown) =>
        console.warn(`TpaBooth: the look after a show-out failed:`, err),
      );
    }
    if (counted) {
      void this.noteShowOut(occupant).catch((err: unknown) => this.recordListFailure("write", err));
    }
  }

  private clearArrival(): void {
    this.stopClocks();
    this.arrived = null;
    this.asked = false;
    this.restateExits();
  }

  private stopClocks(): void {
    if (this.askClock !== null) this.askClock.cancel();
    if (this.showOutClock !== null) this.showOutClock.cancel();
    this.askClock = null;
    this.showOutClock = null;
  }

  /* ── the Authority's list ──────────────────────────────────────── */

  /** Until when `subject` is on the Authority's list (game seconds), or `null`. */
  public listedUntil(subject: Stuff): number | null {
    const key = subject.getIdentityPath();
    if (key === null || this.list === null) return null;
    return this.list.listedUntil(key, WorldClockApi.getNow().rawValue(), this.listAfter, this.listTermS);
  }

  /** Note one counted show-out of `subject`, now. Throws when the list cannot be written. */
  public async noteShowOut(subject: Stuff): Promise<void> {
    const key = subject.getIdentityPath();
    if (key === null) throw new Error(`TpaBooth.noteShowOut: ${subject.stuffId} has no identity to list`);
    const list = this.list ?? (await BoothList.get());
    await list.noteShowOut(key, WorldClockApi.getNow().rawValue(), this.listTermS);
  }

  private recordListFailure(what: "read" | "write", err: unknown): void {
    void DiagnosticApi.record({
      path: (this as unknown as Stuff).getTemplatePath() ?? BoothList.PATH,
      severity: "error",
      channel: "persistence",
      message: `the booth could not ${what} the Authority's list: ${err instanceof Error ? err.message : String(err)}`,
    }).catch((failed: unknown) =>
      console.error(`TpaBooth: could not record that the list ${what} failed`, failed, err),
    );
  }

  /* ── what the street reads ─────────────────────────────────────── */

  /**
   * The booth's noun for the street's sentences — *the TPA booth*: its
   * short description, never the presentation (*a TPA booth*), which a
   * sentence that says "the" would double.
   */
  private boothName(): string {
    return this.getShortDescription();
  }

  /**
   * ⭐ The street reads *X steps into the TPA booth.* for the way in; for
   * the way out, while the one stepping out arrived by the gate, *The
   * console in the TPA booth chimes, and X steps out.* — and the shipped
   * sentence otherwise. ⚠ Every sentence names the booth by its short
   * description: the shipped default reads the presentation (*a TPA
   * booth*) and so says *the a TPA booth*.
   */
  protected override exitWords(): VesselExitWords {
    const name = this.boothName();
    return {
      out: {
        messageOut: `{{ mover }} leaves the <thing>${name}</thing>.`,
        messageIn:
          this.arrivedInside() !== null
            ? `The console in the <thing>${name}</thing> chimes, and {{ mover }} steps out.`
            : `{{ mover }} emerges from the <thing>${name}</thing>.`,
      },
      in: {
        messageOut: `{{ mover }} steps into the <thing>${name}</thing>.`,
        messageIn: `{{ mover }} enters from outside.`,
      },
    };
  }
}
