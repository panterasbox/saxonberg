/**
 * NPC — the thin archetype class for authored, non-player characters:
 * `Character` + `Behaved` — the clone pipeline invokes `onCreate`, where
 * `Behaved` wires its `behaviors:` spec list.
 *
 * Keeping `Behaved` on this subclass — rather than on base `Character` —
 * keeps automated behavior **off player Avatars** (which extend
 * `ShelledCharacter`, not `NPC`) and off the base. Cast templates set
 * `class: /lib/npc/NPC` and compose behavior entirely as data; no
 * per-NPC subclass is needed (see docs/subsystems/behavior.md).
 *
 * `BehavedMixin` is **outermost**, so the `onCreate` the clone pipeline
 * calls resolves to it first (which then wires behaviors) and chains
 * `super` down through the rest of the stack to the terminal on `Stuff`.
 *
 * ⚠ `NPC`'s own `onCreate` is therefore the OUTERMOST one and must
 * chain `super.onCreate()`, or `behaviors:` stops being wired and
 * every authored person in the realm goes quietly inert.
 */

import { Character } from '../character/Character';
import { CostumedMixin } from '../stuff/Costumed';
import { PropsMixin } from '../stuff/Props';
import { BehavedMixin } from '../behavior/Behaved';
import type { FieldMeta } from '../mixin';
import { Presence, type PresenceData } from './Presence';
import { Quantity } from '../quantity';
import type { OffShiftPlacement } from '../employment/Employed';
import type { LentBehavior } from '../behavior/brain';
import type { Stuff } from '../stuff/Stuff';
import type { Organization } from '../employment/Organization';
import type { Position } from '../employment/Position';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { ScheduleApi } from '../../api/schedule';

// ⭐⭐ `CostumedMixin` — `costume:`, the third designation beside `props:`
// and `cast:`. It shipped here as a `wears: string[]` field plus a
// `onCreate` dressing step, which review correctly called out as
// `applyProps` with the check missing. It is on the Staged rail now:
// an instruction field, a Phase-2 applier, a once-flag, and the class
// gated before anything is cloned. See `lib/stuff/Staged.ts`.
// ⭐ `PropsMixin` — an NPC is born holding what its row's `props:` names
// (the ice crew's saws, a hewer's pick). Undeclared until the
// storage-and-ice sweep, so a `Cast` row's `props:` were dropped in
// silence; the troupe half (`cast:`) stays a PLACE's (`StagedMixin`).
const NPCBase = PropsMixin(
  CostumedMixin(
    BehavedMixin(Character),
  ),
);

/** A behavior entry's identity — `as`, else the brain (the merge's rule). */
function dutyKey(spec: { as?: string; brain: string }): string {
  return typeof spec.as === 'string' && spec.as.length > 0 ? spec.as : spec.brain;
}

/** One seat this NPC holds or covers, by its source key `<house>#<position>`. */
interface HeldSeat {
  house: Stuff & Organization;
  housePath: string;
  position: Position;
  /** Held (the seat's own duties and kit), or covered for its proprietor (shift duties only). */
  covered: boolean;
}

/** The conditions a body gets from neglect — what a role's fresh body sheds (D17). */
const NEGLECT = ['/thermal/hypothermia', '/thermal/hyperthermia', '/metabolism/starvation', '/metabolism/dehydration'];

export class NPC extends NPCBase {
  static fieldMeta: FieldMeta = {
    // ⭐ What each seat's kit put on this body, by source, as chattel ids
    // — so a restart neither doubles the kit nor loses it (D6). Runtime
    // state on the NPC's own record, like `_costumeWorn`.
    seatKit: { persistent: true, runtimeState: true },
    // ⭐ How this NPC is simulated and where it is off shift (cast-in-winter
    // D17) — authored, over the rung's default.
    presence: { persistent: true, authorable: true },
  };

  /** The authored presence, or null for the rung's default (D17). */
  public presence: PresenceData | null = null;

  /** Set the presence from its authored form; a typo throws (D17). */
  public setPresence(value: unknown): void {
    if (value == null || value === '') {
      this.presence = null;
      return;
    }
    this.presence = Presence.parse(value, this.defaultPresence()).serialize();
  }

  /** ⭐ How this NPC is simulated and where it is off shift (D17). */
  public getPresence(): Presence {
    return Presence.parse(this.presence, this.defaultPresence());
  }

  /**
   * The rung's presence when the row says none (D17): a person is watched
   * and out of the story off shift.
   *
   * @hook `Extra` answers a role.
   */
  public defaultPresence(): Presence {
    return Presence.of('watched', 'out');
  }

  /** ⭐ A `live` NPC keeps time with nobody there (D9/D10). */
  public override isAlwaysSimulated(): boolean {
    return this.getPresence().isLive() || super.isAlwaysSimulated();
  }

  /** ⭐ Off shift, by its presence (D17). */
  public override offShiftPlacement(): OffShiftPlacement {
    const p = this.getPresence();
    if (p.staysOffShift()) return { kind: 'stays' };
    const home = p.home();
    return home ? { kind: 'home', path: home } : { kind: 'out' };
  }

  /** ⭐ A role's body is fresh each shift (D17). */
  public override beginsShift(): void {
    super.beginsShift();
    if (this.getPresence().isRole()) this.refreshBody();
  }

  /**
   * ⭐ **A fresh body for a role** (D17, the Extra rung's body half): its
   * reserves full, its core at its setpoint, the conditions neglect gives
   * a body cleared. The role continues; the body that held it last shift
   * does not.
   */
  public refreshBody(): void {
    const self = this as unknown as Stuff;
    if (MixinApi.isReserved(self)) {
      for (const key of ['satiation', 'hydration']) {
        const r = self.getReserve(key);
        if (r) self.adjustReserve(key, Quantity.of(r.capacity.rawValue() - r.current.rawValue(), "%"));
      }
    }
    if (MixinApi.isThermalRegulation(self) && MixinApi.isVitals(self)) {
      self.setVitalSign('coreTemperature', self.getSetpoint());
    }
    if (MixinApi.isVitals(self)) {
      for (const c of [...self.getConditions()]) {
        if (c.kind !== 'affliction') continue;
        if (NEGLECT.some((leaf) => c.templatePath.endsWith(leaf))) self.relieve(c);
      }
    }
  }

  /** `<house>#<position>` → the chattel ids of the kit that seat put on. */
  public seatKit: Record<string, string[]> | null = null;

  /** The sources this NPC was lent duties by, at the last reconcile. */
  private _seatSources: Set<string> = new Set();
  /** A reconcile is already scheduled (one per burst of record changes). */
  private _reconcilePending = false;

  /**
   * Chain first, then dress. `BehavedMixin.onCreate` is what wires
   * `behaviors:`, and this override sits outside it.
   *
   * ⚠ The dressing is deliberately **not awaited into** the clone
   * pipeline's critical path beyond what `onCreate` already is: a
   * garment that fails to clone must not take the person down with it,
   * which is why `wearGarments` skips a failed garment with a
   * diagnostic rather than throwing.
   *
   * ⚠⚠ It takes and FORWARDS `context`, and until 2026-10-01 it did
   * neither: the body was
   * `await (super.onCreate as () => Promise<void>).call(this)` — the
   * cast-chain dance, with the parameter dropped on the floor. So every
   * layer below `NPC` that reads the caller-supplied clone context got
   * `undefined` on every NPC in the game, silently. Surfaced as a type
   * error the moment `Cast`'s own override was deleted and `Gus` and
   * `Realtor` started chaining through here. The cast is gone too: the
   * hook is a terminal on `Stuff` now, so TypeScript can see it.
   */
  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    // ⭐ And then take up whatever seats this person already holds.
    await this.reconcileSeats();
  }

  /**
   * ⭐ The employment memo's witness, plus ONE scheduled reconcile per
   * burst of changes (a hire, a dismissal, a restore). Scheduled, never
   * inline: it runs as a fresh root, the `fireBeat` precedent.
   */
  public override _noteEmploymentChange(): void {
    super._noteEmploymentChange();
    if (this._reconcilePending) return;
    this._reconcilePending = true;
    ScheduleApi.schedule(1, () => {
      this._reconcilePending = false;
      this.reconcileSeats().catch((err: unknown) => this._reportSeatFailure(err));
    });
  }

  /**
   * ⭐⭐ **The one join between a seat and its holder** (agent-taxonomy D6).
   *
   * `NPC` is the one class that is both `Behaved` and `Employed`, so
   * neither mixin learns about the other, and a player — who is not an
   * NPC — holds seats and is neither driven by their duties nor dressed
   * in their kit, by construction (RC6).
   *
   * Each run, idempotently:
   * 1. **Seats.** For each active employment, the house — if it is
   *    standing; a record only changes when its house ticks, and every
   *    change reconciles again — says which seats this person holds there
   *    (`seatsOf`); and a house this person is the PROPRIETOR of names the
   *    seats it covers (`coveredBy: proprietor`) that they do not hold.
   * 2. **Duties.** Each seat's duties are lent under the source
   *    `<house>#<position>` — minus any whose key this person's own row
   *    already states (the person does the job their own way) or an
   *    earlier seat already lent. `while: shift` is gated on being on
   *    shift there; `while: held` is not. A covered seat lends only its
   *    shift duties, gated also on nobody holding it being on shift.
   *    A source lent before and not held now is taken back.
   * 3. **Kit.** A held seat with kit and no record puts it on
   *    (`wearGarments`), titles each piece to the house and records the
   *    chattel ids; a recorded seat no longer held takes exactly those
   *    pieces off. A recorded piece that is no longer worn is forgotten,
   *    not replaced — an applier that mints runs once.
   */
  public async reconcileSeats(): Promise<void> {
    if (this.isDestroyed()) return;
    const self = this as unknown as Stuff;
    const seats = new Map<string, HeldSeat>();
    for (const e of this.getActiveEmployments()) {
      const housePath = e.organizationPath;
      // ⚠⚠ Only a house that is ALREADY STANDING (agent-taxonomy R2). A
      // `singleton` here minted a second copy of a house that was not
      // resident yet (the distilling suite caught it: two outfits at one
      // path). Nothing is lost by waiting: a record changes only when its
      // standing house ticks, and every change reconciles again.
      const house = StuffApi.findByTemplatePath(housePath);
      if (!house) continue;
      if (!MixinApi.isOrganization(house)) continue;
      for (const position of house.seatsOf(this)) {
        seats.set(`${housePath}#${position.key}`, { house, housePath, position, covered: false });
      }
      if (house.getProprietor() === self.getIdentityPath()) {
        for (const position of house.getPositions()) {
          const source = `${housePath}#${position.key}`;
          if (position.coveredBy !== 'proprietor' || seats.has(source)) continue;
          seats.set(source, { house, housePath, position, covered: true });
        }
      }
    }

    // 2 — duties.
    // ⚠ Found by the drive's boot: a row with no behaviors of its own may
    // carry `null` here (the cash-and-carry's clerk), not `[]`.
    const taken = new Set((this.behaviors ?? []).map(dutyKey));
    const lentNow = new Set<string>();
    for (const [source, seat] of seats) {
      const { housePath, position } = seat;
      const lent: LentBehavior[] = [];
      for (const duty of position.duties) {
        const key = dutyKey(duty);
        if (taken.has(key)) continue;
        if (seat.covered && duty.while === 'held') continue;
        taken.add(key);
        const { while: when, ...spec } = duty;
        const onShift = (): boolean => this.isOnShiftFor(housePath);
        const gate = seat.covered
          ? (): boolean => {
              if (!onShift()) return false;
              const h = StuffApi.findByTemplatePath(housePath);
              return !(h && MixinApi.isOrganization(h) && h.isSeatManned(position.key));
            }
          : when === 'held'
            ? undefined
            : onShift;
        lent.push(gate ? { spec, gate } : { spec });
      }
      if (lent.length > 0) {
        await this.lendBehaviors(source, lent);
        lentNow.add(source);
      }
    }
    for (const source of this._seatSources) {
      if (!lentNow.has(source)) await this.lendBehaviors(source, []);
    }
    this._seatSources = lentNow;

    // 3 — kit.
    const record: Record<string, string[]> = { ...(this.seatKit ?? {}) };
    for (const [source, seat] of seats) {
      if (seat.covered || seat.position.kit.length === 0 || record[source]) continue;
      const paths = seat.position.kit.map((k) => (typeof k === 'string' ? k : k.template));
      const worn = await this.wearGarments(paths);
      const ids: string[] = [];
      for (const garment of worn) {
        if (!MixinApi.isChattel(garment)) continue;
        await garment.stampChattel(seat.house);
        const id = garment.getChattelId();
        if (id) ids.push(id);
      }
      record[source] = ids;
    }
    // ⚠⚠ Records not known YET (`employments` still null — the body is
    // being restored and its records land after `onCreate`) take nothing
    // off: dropping the kit then would undress a restored holder and dress
    // them again a beat later (R4). An empty list is known; null is not.
    const known = this.employments !== null;
    for (const source of Object.keys(record)) {
      if (!known) break;
      if (seats.has(source) && !seats.get(source)!.covered) continue;
      const ids = new Set(record[source]);
      if (ids.size > 0 && MixinApi.isContainer(self)) {
        for (const item of self.getContents()) {
          if (MixinApi.isChattel(item) && ids.has(item.getChattelId())) StuffApi.destruct(item);
        }
      }
      delete record[source];
    }
    this.seatKit = Object.keys(record).length > 0 ? record : null;
  }

  /** A reconcile that could not finish, on this person's own diagnostics channel. */
  private _reportSeatFailure(err: unknown): void {
    const self = this as unknown as Stuff;
    import('../../api/diagnostics').then(({ DiagnosticApi }) =>
      DiagnosticApi.record({
        path: self.getIdentityPath(),
        severity: 'warning',
        message: `${self.getIdentityPath()} could not take up its seats: ${err instanceof Error ? err.message : String(err)}`,
      }),
    ).catch(() => {
      // @quiet a diagnostic that cannot be written must not take down the person it describes
    });
  }
}

export default NPC;
