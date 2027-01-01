/**
 * TpaBooth — the small booth some places put around a TPA console
 * (fast-travel-slate § The TPA console, item 3; eternal-city D4 – D7).
 *
 * ⭐ **The terminal is always the console** (the owner, 2026-12-12). A
 * booth is an optional ENCLOSURE: an `ExitableVessel` its place puts out as
 * street furniture (`props:`), with the ordinary `TpaTerminal` standing in it
 * because the console's row says so (`booth`). So a rider arrives inside the
 * booth with no code (`getArrivalRoom()` is the console's container), and a
 * new booth anywhere is two rows — the booth, and a console that names it.
 *
 * What the booth adds is its HOUSE RULE (the House Rules Act: the
 * owner's premises, the owner's rule; the machine is the staff):
 *   - **one at a time** — `canEnter` refuses a second body;
 *   - **show-out** — an arrival who stays is chimed at after
 *     `arrivalWaitS`, then shown out after `showOutWaitS` more, on the
 *     GAME clock;
 *   - **an inbound traveler takes priority** — the ride calls
 *     `clearForArrival()` first, so an arrival never fails.
 * And its LINES — the street's, never the rider's (alpha-places W9: the
 * mover reads no line saying they moved; the new room's look says it):
 * the row's `doorWords` (who steps in, who emerges), `arrivedWords` (the
 * way out while an arrival is inside) and `shownOutWords` (the cause's
 * words for a show-out), and the chime the street hears as a ride leaves.
 * The one line the occupant reads is the ask — a warning before a move.
 *
 * ⚠ A freestanding console needs none of this — nobody stands *in* a
 * console, so nothing fills up. The plate's load is the CONSOLE's
 * (`FastTravelMixin.plateMaxKg`), because the freight console on a dock
 * stands free and still has a plate.
 *
 * `Singleton(Props(Booth))`: the kernel's one-person enclosure
 * (`/platform/thing/Booth` — one at a time, shut, fixed; sanitation N7
 * moved the chassis there, and a stall is the same enclosure with a
 * latch), born with what its row lists (a mana line). This class adds the network's part: the clocks and the
 * show-out they end in, the ask, the chime, an arrival's priority and the
 * way out's words while an arrival is inside. ⚠ A dropped connection is
 * nothing special here: the body stays where it stands, and if it came
 * by the gate the booth's own clocks still see it out (sanitation D140). It
 * is a prop of its place, like a lamppost. Its folding door is a seal, not a
 * lock: it does not lock (sanitation surface decision 16).
 */

import Booth from "@saxonberg/server/mud/platform/thing/Booth";
import type { VesselExitWords } from "@saxonberg/server/mud/lib/boundary/ExitableVessel";
import { SingletonMixin } from "@saxonberg/server/mud/lib/stuff/Singleton";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { MixinConstructor, FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import type Exit from "@saxonberg/server/mud/lib/boundary/Exit";
import type { Mobile } from "@saxonberg/server/mud/lib/spatial/Mobile";
import type { Containable } from "@saxonberg/server/mud/lib/spatial/Containable";
import type { Container } from "@saxonberg/server/mud/lib/spatial/Container";
import { PropsMixin } from "@saxonberg/server/mud/lib/stuff/Props";
import type { ClockHandle } from "@saxonberg/server/mud/api/worldclock";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { LocomotionApi } from "@saxonberg/server/mud/api/locomotion";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { MessageApi } from "@saxonberg/server/mud/api/message";
import { MixinApi } from "@saxonberg/server/mud/api/mixin";
import { Mml } from "@saxonberg/server/mud/api/mml";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";

/**
 * G2 — the ask, after an arrival has stayed `arrivalWaitS`: the occupant's
 * one line, a warning before a move (alpha-places W9 item 1).
 */
const ASK = "The console chimes twice: please step out.";
/** What the street hears as a ride leaves from inside the booth. */
const CHIME = "The console chimes.";

/** The cast restores the instance type `SingletonMixin` loses (the `Coach` precedent). */
const TpaBoothBase = SingletonMixin(
  PropsMixin(Booth as unknown as MixinConstructor<Stuff & Container>),
) as unknown as typeof Booth;

export default class TpaBooth extends TpaBoothBase {
  /** Game seconds an arrival may stay before the console asks (G2). */
  public arrivalWaitS = 60;
  /** Game seconds after the ask before the occupant is shown out (G2). */
  public showOutWaitS = 60;

  /**
   * What the street reads when the one who arrived by the gate steps out
   * (*The console in the TPA booth chimes, and Sasha steps out.*) — the way
   * out's words while an arrival is inside; the row's.
   */
  public arrivedWords: string | null = null;
  /** What the street reads when the booth shows a body out — the cause's words; the row's. */
  public shownOutWords: string | null = null;

  static fieldMeta: FieldMeta = {
    arrivalWaitS: { persistent: true, authorable: true },
    showOutWaitS: { persistent: true, authorable: true },
    arrivedWords: { persistent: true, authorable: true },
    shownOutWords: { persistent: true, authorable: true },
  };

  /** G1 — *Someone is in the booth.*, every TPA booth's (its row is the pack's). */
  public override occupiedReason: string | null = "/system/tpa/reasons/booth-occupied";

  /**
   * The occupant the network put here, and the two waits running on them.
   * Runtime only, by intent (P6): a restart empties a booth.
   */
  private arrival: Stuff | null = null;
  private waits: ClockHandle[] = [];
  /** The body being shown out right now — the way out says the cause's words. */
  private showingOut: Stuff | null = null;

  public setArrivedWords(v: string | null): void {
    this.arrivedWords = this.rowWords(v, "arrivedWords");
    this.restateExits();
  }
  public setShownOutWords(v: string | null): void {
    this.shownOutWords = this.rowWords(v, "shownOutWords");
  }
  public setArrivalWaitS(v: number): void {
    this.arrivalWaitS = TpaBooth.nonNegative(v, "arrivalWaitS");
  }
  public setShowOutWaitS(v: number): void {
    this.showOutWaitS = TpaBooth.nonNegative(v, "showOutWaitS");
  }

  public override onDestruct(): void {
    this.cancelWaits();
    super.onDestruct();
  }

  /* ── the house rule ─────────────────────────────────────────────── */

  /** Leaving ends any wait, and the way out says the generic thing again. */
  public onExited(mover: Stuff & Mobile & Containable, _via: Exit): void {
    if ((mover as Stuff) !== this.arrival) return;
    this.forgetArrival();
  }

  /**
   * ⭐ The ride puts `mover` here (D6, D7): the street will see them step
   * out with the console's chime, and the two waits start on the game
   * clock.
   */
  public noteArrival(mover: Stuff): void {
    this.forgetArrival();
    this.arrival = mover;
    this.restateExits();
    const host = this as unknown as Stuff;
    this.waits.push(
      WorldClockApi.after(Quantity.of(this.arrivalWaitS, "s"), () => this.ask(mover), { host }),
      WorldClockApi.after(
        Quantity.of(this.arrivalWaitS + this.showOutWaitS, "s"),
        () => void this.showOut(mover),
        { host },
      ),
    );
  }

  /**
   * ⭐ An inbound traveler takes priority (D6): whoever is inside is shown
   * out now, so an arrival never fails.
   */
  public async clearForArrival(): Promise<void> {
    for (const body of this.occupants()) await this.showOut(body);
  }

  /** The departure the street hears (D7): a scene from the booth to its place. */
  public chime(): void {
    MessageApi.scene(this).topic("act.move").toPeers(Mml.text(CHIME)).send();
  }

  /**
   * Show `occupant` out by their own feet: the street reads the row's
   * `shownOutWords` (the cause), the occupant reads the street — nothing
   * tells them they moved (W9). A way that refuses them (asleep, seated)
   * cannot keep the booth: the gate puts them out, a jump in the cause's
   * words. The booth's own clocks and an inbound ride ask it; nothing else
   * does (a dropped connection leaves its body where it stands).
   */
  private async showOut(occupant: Stuff): Promise<void> {
    if (!MixinApi.isContainable(occupant) || occupant.getContainer() !== (this as unknown as Stuff)) {
      if (occupant === this.arrival) this.forgetArrival();
      return;
    }
    this.forgetArrival();
    const out = this.getExit("out");
    const place = this.getContainer();
    if (!MixinApi.isMobile(occupant)) {
      if (place) ContainmentApi.move(occupant, place);
      return;
    }
    if (out) {
      this.showingOut = occupant;
      this.restateExits();
      try {
        const went = await LocomotionApi.go(occupant, out);
        if (went.ok) return;
      } finally {
        this.showingOut = null;
        this.restateExits();
      }
    }
    if (place) occupant.teleport(place, this.shownOutWords !== null ? { cause: { in: this.shownOutWords } } : {});
  }

  /** The ask (G2): the occupant's one line, a warning before the show-out. */
  private ask(occupant: Stuff): void {
    if (this.arrival !== occupant || !MixinApi.isSensor(occupant)) return;
    MessageApi.scene(occupant).topic("act.deed").toSelf(Mml.text(ASK)).send();
  }

  private forgetArrival(): void {
    this.cancelWaits();
    this.arrival = null;
    this.restateExits();
  }

  /**
   * ⭐ The way out's words turn on who is leaving (W9 — the street's words
   * are the row's): a body being shown out reads `shownOutWords`, the one
   * who arrived by the gate `arrivedWords`; anyone else the row's
   * `doorWords`, as any vessel.
   */
  protected override exitWords(): VesselExitWords {
    const words = super.exitWords();
    const line =
      this.showingOut !== null ? this.shownOutWords : this.arrival !== null ? this.arrivedWords : null;
    return line === null ? words : { ...words, out: { ...words.out, messageIn: line } };
  }

  private cancelWaits(): void {
    for (const h of this.waits) h.cancel();
    this.waits = [];
  }

  /** A wait in game seconds, refused when it is not one. */
  private static nonNegative(v: number, field: string): number {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new TypeError(`TpaBooth.${field} must be a non-negative number, got ${v}`);
    return n;
  }
}
