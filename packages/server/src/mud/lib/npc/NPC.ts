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
import { Urgency, URGENCY_BANDS } from '../behavior/Urgency';
import { AddressApi } from '../../api/address';
import { BankingApi } from '../../api/banking';
import { CommandLineApi } from '../../api/command-line';
import type { Container } from '../spatial/Container';
import type { Placing } from '../spatial/Placing';
import { Quantity } from '../quantity';
import { UNCAPPED } from '../credential/Credential';
import type { OffShiftPlacement } from '../employment/Employed';
import type { LentBehavior } from '../behavior/brain';
import type { Stuff } from '../stuff/Stuff';
import type { MealEnd } from '../metabolism/MealEngagement';
import type { OfferAnswer } from '../metabolism/Dining';
import type { Fare, PricedOffer } from '../commerce/PricedOffer';
import type { Flavor } from '../perception/Flavor';
import type { TasteModality } from '../../platform/idea/modalities/TasteModality';
import { PerceptionApi } from '../../api/perception';
import type { Organization } from '../employment/Organization';
import type { Position } from '../employment/Position';
import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import { MixinApi } from '../../api/mixin';
import { ScheduleApi } from '../../api/schedule';
import { WorldClockApi } from '../../api/worldclock';
import { DefaultCalendar } from '../time/DefaultCalendar';
import { ShiftSchedule } from '../employment/ShiftSchedule';
import type { ShiftEntry } from '../employment/Roster';
import { Postures } from '../slot/Postured';
import { ExecutionContextApi } from '../../api/execution-context';
import { BrainMoves } from '../behavior/BrainMoves';
import { DialogueEffectRegistry } from './DialogueEffects';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { VENUE_LIST_EFFECT, CALL_OUT_EFFECT } from '../employment/VenueEffects';
import { Commons } from '../cleanliness/Commons';
import { STAFF_WASH } from '../cleanliness/Hygiene';
import type { BusinessStuff } from '../../api/employment';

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

/** What stands at `path` now, or nothing. */
function standing(path: string): Stuff | null {
  try {
    return StuffApi.findByTemplatePath(path) ?? null;
  } catch {
    // @quiet a path standing twice is no one place — skip it
    return null;
  }
}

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

/** What a body can be uncomfortable with — the code says what the body FEELS ("needs" is taken). */
export type Discomfort = 'cold' | 'thirst' | 'hunger' | 'relief' | 'sleep';
/** In this order, so an equal band keeps the earlier (organism-sleep D14: sleep last). */
const DISCOMFORTS: readonly Discomfort[] = ['cold', 'thirst', 'hunger', 'relief', 'sleep'];

/**
 * ⭐ What the post sees of a hand gone to the restroom (sanitation D28): it
 * steps away, and comes back — never where it went.
 */
const STEPS_AWAY = { out: '{{ mover }} steps away.' } as const;
const COMES_BACK = { in: '{{ mover }} comes back.' } as const;

/** The game seconds in a calendar day (the rough sleeper's once-a-day). */
const DAY_S = 86_400;

/** How much warmer than here a place must be to be worth going to for warmth, K. */
const WARMER_BY_K = 3;

/** The share of its purse a hand will spend on a meal or a round. */
const SPEND_FRACTION = 0.25;

/** How long a board that served nothing is left alone, game seconds. */
const UNSERVED_S = 3600;

/** What somebody has settled on, and who sells it. */
interface Choice {
  board: Stuff & PricedOffer;
  fare: Fare;
}

/** What came of an order, and whether it is eaten or drunk. */
export interface Serving {
  thing: Stuff;
  eaten: boolean;
}

/** A dish is eaten unless it is poured; a good off a shelf is food. */
function isEaten(fare: Fare): boolean {
  return fare.kind === 'good' || fare.eaten;
}

/** A word the verbs will find this thing by — its first keyword. */
function keywordOf(thing: Stuff): string | null {
  if (!MixinApi.isPerceptible(thing)) return null;
  const words = thing.getKeywords();
  return words.length > 0 ? CommandLineApi.word(words[0]!) : null;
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
    // ⭐ The hours this person keeps awake whatever its body says
    // (organism-sleep D17) — the roster's window shape, authored.
    watch: { persistent: true, authorable: true },
  };

  /** The authored watch — the roster's `{ days, hours }` windows — or null (D17). */
  public watch: ShiftEntry[] | null = null;

  /**
   * Set the watch from its authored form (D17): a list of `{ days, hours }`
   * windows, the roster's shape and calendar. A malformed window throws.
   */
  public setWatch(value: unknown): void {
    if (value == null || (Array.isArray(value) && value.length === 0)) {
      this.watch = null;
      return;
    }
    if (!Array.isArray(value)) throw new Error(`watch: expected a list of { days, hours } windows, got ${JSON.stringify(value)}`);
    const hour = (h: unknown): h is number => typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 24;
    this.watch = value.map((raw: unknown) => {
      const e = (raw ?? {}) as Partial<ShiftEntry>;
      const days = e.days;
      const hours = e.hours;
      if (
        !Array.isArray(days) || days.length === 0 ||
        !days.every((d) => typeof d === 'number' && Number.isInteger(d) && d >= 0) ||
        !Array.isArray(hours) || hours.length !== 2 || !hour(hours[0]) || !hour(hours[1])
      ) {
        throw new Error(`watch: a malformed window ${JSON.stringify(raw)} (want { days: [weekday…], hours: [start, end] })`);
      }
      return { days: [...days], hours: [hours[0], hours[1]] as [number, number] };
    });
  }

  /** The authored watch windows (D17), or null. */
  public getWatch(): readonly ShiftEntry[] | null {
    return this.watch;
  }

  /** ⭐ Is this person on watch at `nowS` — the roster's reading of its windows (D17)? */
  public onWatch(nowS: number): boolean {
    if (!this.watch) return false;
    const date = DefaultCalendar.singleton().decompose(Quantity.of(nowS, 's'));
    return new ShiftSchedule(this.watch).covers({ weekday: date.weekday, hour: date.hour });
  }

  /** The authored presence, or null for the rung's default (D17). */
  public presence: PresenceData | null = null;

  /** Set the presence from its authored form; a typo throws (D17). */
  public setPresence(value: unknown): void {
    if (value == null || value === '') {
      this.presence = null;
      return;
    }
    this.presence = this.defaultPresence().parse(value).serialize();
  }

  /** ⭐ How this NPC is simulated and where it is off shift (D17). */
  public getPresence(): Presence {
    return this.defaultPresence().parse(this.presence);
  }

  /**
   * The rung's presence when the row says none (D17): a person is watched
   * and out of the story off shift.
   *
   * @hook `Extra` answers a role.
   */
  public defaultPresence(): Presence {
    return new Presence('watched', 'out');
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
   * ⭐ A shift's last act, before the roster moves the hand off
   * (culture-language W8). The employment engine's alone to call; a body
   * destroyed since the record turned has no last act.
   */
  @CallSecurity(SecurityPolicies.FromTemplate('/platform/idea/api/employment'))
  public override async endsShift(): Promise<void> {
    if (this.isDestroyed()) return;
    await super.endsShift();
    await this.runShiftEnd();
  }

  /**
   * ⭐ **A fresh body for a role** (D17, the Extra rung's body half): its
   * reserves full, its core at its setpoint, its bladder and bowel empty,
   * the conditions neglect gives a body cleared. The role continues; the body that held it last shift
   * does not.
   */
  public refreshBody(): void {
    const self = this as unknown as Stuff;
    if (MixinApi.isReserved(self)) {
      // ⭐ Rested too (organism-sleep D20): a fresh body has slept.
      for (const key of ['satiation', 'hydration', 'sleep']) {
        const r = self.getReserve(key);
        if (r) self.adjustReserve(key, Quantity.of(r.capacity.rawValue() - r.current.rawValue(), "%"));
      }
    }
    if (MixinApi.isThermalRegulation(self) && MixinApi.isVitals(self)) {
      self.setVitalSign('coreTemperature', self.getSetpoint());
    }
    // ⭐ …and empty (sanitation N1): a fresh body has been, off stage.
    if (MixinApi.isElimination(self)) self.emptyUnseen();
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
    // Dressed now, by its row and its seats: barefoot, it has always gone so.
    this.hardenSoles();
    // ⭐ A live NPC is what makes a house's dialogue effects real (the
    // `BankCounter.onCreate` shape): keeping the house's list, calling a
    // colleague out (eternal-city D16/D17).
    DialogueEffectRegistry.register('venue-list', VENUE_LIST_EFFECT);
    DialogueEffectRegistry.register('call-out', CALL_OUT_EFFECT);
  }

  /**
   * ⭐ A colleague calls this person to `place`, where `house` operates
   * (eternal-city D17: a bartender fetches the owner out of the back). The
   * walk is this person's OWN act — by its own `go`, as itself, the room
   * seeing whatever the way it takes says. Only someone holding a seat at
   * `house` may call (whoever is acting), only a person who works for or
   * owns it answers, and only to a place it operates. `true` once it stands
   * there. Only another NPC calls (the `call-out` dialogue effect runs as
   * the speaking NPC) — never eval, never a player's code.
   */
  // ⚠ Gated on the ACTOR, not the call frame: a dialogue effect runs as the
  // speaking NPC (`runAsSelf`), but the frame's caller is whatever code
  // dispatched the loop. Only an NPC acting (never eval, never a player).
  @CallSecurity(SecurityPolicies.Custom(
    () => {
      const actor = ExecutionContextApi.getActor() as Stuff | null;
      return actor !== null && MixinApi.isBehaved(actor);
    },
    'ActorIsAnNpc',
  ))
  public async answerCall(house: BusinessStuff, place: string): Promise<boolean> {
    const self = this as unknown as Stuff;
    const caller = ExecutionContextApi.getActor() as Stuff | null;
    if (caller === null || !house.employs(caller)) return false;
    if (!house.employs(self) && !(await house.hasProprietor(self))) return false;
    if (!house.getOperatingLocations().includes(place)) return false;
    return ExecutionContextApi.runAsSelf(() => new BrainMoves(self, {}).goTo(place));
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
   *    shift duties, gated also on a rostered holder being absent — a slot
   *    for the seat is on the clock and its assignee is not on shift
   *    (`hasAbsentHolder`, culture-language D8): no slot, no cover.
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
      for (const position of await house.seatsOf(this)) {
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
              return !!h && MixinApi.isOrganization(h) && h.hasAbsentHolder(position.key);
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

  // ──────────── ⭐⭐ fending for itself (cast-in-winter D12–D14) ────────────

  /**
   * ⭐ **How much a discomfort presses**, as the deliberation's urgency
   * (D12): cold off the body's budget (shivering → wanted; the core a
   * degree down → pressing; near the survivable floor → critical), thirst
   * and hunger off the reserves (under half, under a third, under a
   * sixth). Idle when it is fine.
   */
  public discomfort(kind: Discomfort): Urgency {
    const self = this as unknown as Stuff;
    if (kind === 'sleep') return this.sleepDiscomfort();
    if (kind === 'relief') return this.reliefDiscomfort();
    if (kind === 'cold') {
      if (!MixinApi.isThermalRegulation(self) || !MixinApi.isVitals(self)) return new Urgency('idle');
      const core = self.getVitalSign('coreTemperature').rawValue();
      const set = self.getSetpoint().rawValue();
      const floor = self.getVitalBand('coreTemperature').survivableMin;
      if (core < floor + 1) return new Urgency('critical', 'stumbles off to get warm');
      if (core < set - 1) return new Urgency('pressing', 'rubs their hands and makes for somewhere warm');
      if (self.isShivering()) return new Urgency('wanted', 'shivers, and looks about for somewhere warm');
      return new Urgency('idle');
    }
    // Eating is what it is doing about it; the reserve comes up behind the plate.
    if (kind === 'hunger' && this.currentMeal() !== null) return new Urgency('idle');
    if (!MixinApi.isReserved(self)) return new Urgency('idle');
    const key = kind === 'thirst' ? 'hydration' : 'satiation';
    const level = self.reserves[key]?.currentValue ?? 100;
    const word = kind === 'thirst' ? 'goes to get a drink' : 'goes to find something to eat';
    if (level < 15) return new Urgency('critical', word);
    if (level < 30) return new Urgency('pressing', word);
    if (level < 50) return new Urgency('wanted', word);
    return new Urgency('idle');
  }

  /**
   * ⭐ **Tiredness, as an urgency** (organism-sleep D14): idle unless the
   * body's own rule calls for sleep (its hour's phase and its level), idle
   * on watch; else drowsy → wanted, weary → pressing, exhausted → critical.
   * A person with a home to go to, or a routine calling it elsewhere,
   * *yawns, and heads off home*; anyone else *goes to bed*.
   */
  private sleepDiscomfort(): Urgency {
    const idle = new Urgency('idle');
    // `sleepCall` is a pure read: bring the stock current first.
    this.reconcileSleep();
    if (this.isSleeping() || !this.sleepCall()) return idle;
    const nowS = WorldClockApi.getNow().rawValue();
    if (this.onWatch(nowS)) return idle;
    const why = this.getPresence().home() || this.calledToAt(nowS) ? 'yawns, and heads off home' : 'goes to bed';
    switch (this.sleepinessBand()) {
      case 'exhausted':
        return new Urgency('critical', why);
      case 'weary':
        return new Urgency('pressing', why);
      case 'drowsy':
        return new Urgency('wanted', why);
      default:
        return idle;
    }
  }

  /**
   * ⭐ **Needing to go, as an urgency** (sanitation D28): *need to go* is
   * wanted, *need to go now* pressing. Idle for a body that makes no waste
   * (a construct — Stew — a shade) or holds nothing yet.
   */
  private reliefDiscomfort(): Urgency {
    const self = this as unknown as Stuff;
    if (!MixinApi.isElimination(self) || !self.producesWaste()) return new Urgency('idle');
    switch (self.urgeBand()) {
      case 'now':
        return new Urgency('pressing');
      case 'need':
        return new Urgency('wanted');
      default:
        return new Urgency('idle');
    }
  }

  /** The discomfort that presses most, or null when the body is fine (D12). */
  public worstDiscomfort(): { kind: Discomfort; urgency: Urgency } | null {
    let worst: { kind: Discomfort; urgency: Urgency } | null = null;
    for (const kind of DISCOMFORTS) {
      const u = this.discomfort(kind);
      if (u.band === 'idle') continue;
      if (!worst || URGENCY_BANDS.indexOf(u.band) > URGENCY_BANDS.indexOf(worst.urgency.band)) {
        worst = { kind, urgency: u };
      }
    }
    return worst;
  }

  /**
   * ⭐⭐ **See to a discomfort** (D12, D13): first dress for it (cold), then
   * go where it is answered and use it there, by the verbs a player uses —
   * so a drink is the fixture's own draw, a loaf a purchase on the bank
   * ledger, every record the ordinary one. Answered nowhere: the
   * discomfort stands (the honest path to a post that cannot keep you).
   * Returns whether anything was answered.
   */
  public async seeTo(kind: Discomfort): Promise<boolean> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isMobile(self) || !MixinApi.isContainable(self) || !MixinApi.isCommandGiver(self)) return false;
    if (kind === 'sleep') return this.seeToSleep();
    if (kind === 'relief') return this.seeToRelief();
    // Up out of the bed first, then on to the answer in the same act, as a
    // player stands and goes (found by the regression drives — a smith
    // woken cold on her forge floor lay there shivering; a separate beat
    // for standing made a parched porter wait a whole unwatched beat).
    await this.riseFromBed();
    if (kind === 'cold' && (await this.dress())) return true;
    if (kind === 'hunger') {
      // What it was served too hot to eat on its feet, and has stood since.
      const waiting = this._tooHot;
      if (waiting !== null && !waiting.isDestroyed() && this.nearToHand().includes(waiting)) {
        await this.haveServing({ thing: waiting, eaten: true });
        return true;
      }
      this._tooHot = null;
      // A loaf is several meals (food-and-drink D8): the rest of the one it
      // bought comes before buying another.
      const kept = this.keptMeal();
      if (kept) {
        await self.forceCommand(`eat #${kept.stuffId}`);
        return true;
      }
    }
    const target = await this.answerFor(kind);
    if (!target) return false;
    if (!this.goToAnswer(target)) return false;
    if (kind === 'cold') return true;
    if (kind === 'thirst') {
      const word = keywordOf(target);
      if (!word) return false;
      await self.forceCommand(`drink from ${word} --amount 500ml`);
      return true;
    }
    // What the house has set out for anybody: a portion off it, where it stands.
    if (await this.wouldHelpItselfTo(target)) {
      if (this.wouldScald(target)) return false;
      await self.forceCommand(`eat #${target.stuffId}${this.shiftState() === 'on-shift' ? ' --quick' : ''}`);
      return true;
    }
    const choice = await this.chooseFare([target], { eaten: true });
    const meal = choice ? await this.obtain(choice) : null;
    if (!meal) return false;
    await this.haveServing({ thing: meal, eaten: true });
    return true;
  }

  /**
   * ⭐⭐ **To the restroom** (sanitation D28), by the verbs a player uses, as
   * the body's own answer says: at a toilet, `relieve`; in a restroom
   * outside its stalls, `go <stall>`, `relieve`, `go out`; beside a restroom
   * door, through it; elsewhere, to the place the answer points at (an
   * errand the post sees as *steps away*). Then it washes where its post
   * says staff wash (a house rule's `norm: { staffWash: true }`). ⭐ One act
   * a beat (finalize audit): the errand advances across beats like `tidies`'
   * round — into the stall, `relieve`, then `go out` and the wash as the way
   * back ({@link returnFromFending}), so `relieve` is never cut short by a
   * `go out` typed behind it. Nowhere to go, the need stands — it does not
   * go on the floor by choice; the limit decides that.
   */
  private async seeToRelief(): Promise<boolean> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isElimination(self) || !MixinApi.isCommandGiver(self)) return false;
    await this.riseFromBed();
    const plan = await self.excretionPlanFor({ where: null });
    if (plan.ok) {
      await self.forceCommand('relieve');
      // The rest of the errand is the way back, a beat at a time.
      this._reliefRound = this._reliefRound === 'stall' ? 'out' : 'wash';
      return true;
    }
    const facts = plan.facts as Readonly<Record<string, string>>;
    switch (plan.reason) {
      case 'relief-use-stall': {
        const stall = facts['stall'] ? CommandLineApi.word(facts['stall']) : null;
        if (!stall) return false;
        await self.forceCommand(`go ${stall}`);
        this._reliefRound = 'stall';
        return true;
      }
      case 'relief-through-door': {
        const way = facts['way'];
        if (!way || !MixinApi.isContainable(self)) return false;
        const here = self.getContainer();
        if (here && !this._fendingFrom) this._fendingFrom = here.getTemplatePath() ?? null;
        await self.forceCommand(`go ${CommandLineApi.word(way)}`);
        this._fendingForRelief = true;
        return true;
      }
      case 'relief-elsewhere': {
        const at = facts['at'];
        if (!at) return false;
        const place = await StuffApi.singleton<Stuff>(at).catch((err: unknown) => {
          // Skipped, and said: an answer pointing at a place that will not stand.
          console.warn(`NPC: the restroom '${at}' an answer points at did not stand:`, err);
          return null;
        });
        if (!place || !this.goToAnswer(place, STEPS_AWAY)) return false;
        this._fendingForRelief = true;
        return true;
      }
      default:
        return false;
    }
  }

  /** Wash, when the post it went from says its staff wash (the bar's house rule); true when it did. */
  private async washUpForPost(): Promise<boolean> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isCommandGiver(self)) return false;
    const from = this._fendingFrom ? StuffApi.findByTemplatePath(this._fendingFrom) : null;
    const post = from ?? (MixinApi.isContainable(self) ? self.getEnclosingPlace() : null);
    // ⚠ Imported on use: the place sits above the body in the import graph.
    const { default: Location } = await import('../place/Location');
    // ⭐ Its post's house rules, or its work's (W10): Dave keeps the office, but
    // he is on shift for the bar, whose rules say staff wash — the hands beat's rule.
    const washes =
      (post instanceof Location && (await new Commons(post).rule(STAFF_WASH))) ||
      (MixinApi.isHygienic(self) && (await self.washesForWork()));
    if (!washes) return false;
    await self.forceCommand('wash');
    return true;
  }

  /** Go where `target` stands, remembering where it was called from (D12). */
  private goToAnswer(target: Stuff, words?: { out?: string; in?: string }): boolean {
    const self = this as unknown as Stuff;
    if (!MixinApi.isMobile(self) || !MixinApi.isContainable(self)) return false;
    const place = target.isPlace() ? target : MixinApi.isContainable(target) ? target.getEnclosingPlace() : null;
    if (!place || !MixinApi.isContainer(place)) return false;
    const here = self.getContainer();
    if (here !== place) {
      if (here && !this._fendingFrom) this._fendingFrom = here.getTemplatePath() ?? null;
      self.teleport(place as Stuff & Container, { errand: true, ...(words ? { cause: words } : {}) });
    }
    return true;
  }

  /**
   * ⭐⭐ **To bed** (organism-sleep D14), by the verbs a player uses, three
   * rungs: already resting on something that takes lying → lie on it and
   * sleep; else the first free bed in a place it may use → go there, lie on
   * it, sleep; else lie down where it stands and sleep — and the author is
   * told this person sleeps rough (D18). A rung that does not end asleep
   * falls through to the next. Asleep, it sleeps a bout of its kind's
   * length; the bout's end wakes it.
   */
  private async seeToSleep(): Promise<boolean> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isCommandGiver(self)) return false;
    const asleep = (): boolean => {
      if (!this.isSleeping()) return false;
      this.beginBout();
      this._wentToBed = true;
      return true;
    };
    // Lying down is the step `sleep` needs: a rung whose `lie` was refused
    // does not ask for sleep standing (found by the drive), it falls through.
    const lying = (): boolean => this.getPosture() === Postures.Lie;
    const rest = this.currentRest();
    // Rung 1 is a BED it already rests on — never the floor it stands on,
    // which takes lying too (found by the drive: every person slept where
    // they stood, the keeper never went to her cot, the porter never
    // reported sleeping rough).
    if (
      rest &&
      MixinApi.isPostured(rest.host) &&
      rest.host.getSlotsAcceptingPosture(Postures.Lie).length > 0 &&
      rest.host.restQualityAsKept() > 1
    ) {
      await self.forceCommand(`lie #${rest.host.stuffId}`);
      if (lying()) await self.forceCommand('sleep');
      if (asleep()) return true;
    }
    const bed = await this.answerFor('sleep');
    if (bed && this.goToAnswer(bed)) {
      await self.forceCommand(`lie #${bed.stuffId}`);
      if (lying()) await self.forceCommand('sleep');
      if (asleep()) return true;
    }
    await self.forceCommand('lie');
    await self.forceCommand('sleep');
    if (!asleep()) return false;
    this.reportSleepingRough();
    return true;
  }

  /**
   * ⭐ **The rough sleeper's diagnostic** (D18): once per row per game day,
   * on this person's own channel — no bed in any place it may use. The day
   * is held transiently: a restart may repeat that day's line.
   */
  private reportSleepingRough(): void {
    const day = Math.floor(WorldClockApi.getNow().rawValue() / DAY_S);
    if (this._roughReportedDay === day) return;
    this._roughReportedDay = day;
    const self = this as unknown as Stuff;
    const who = self.getIdentityPath();
    import('../../api/diagnostics').then(({ DiagnosticApi }) =>
      DiagnosticApi.record({
        path: who,
        severity: 'warning',
        message: `${who} sleeps rough: no free bed in any place it may use (its work, its home, its routine, the town's commons).`,
      }),
    ).catch(() => {
      // @quiet a diagnostic that cannot be written must not take down the person it describes
    });
  }
  private _roughReportedDay: number | null = null;

  /**
   * Back to where the discomfort called it from, once it is answered (D12)
   * — and up out of bed first: a person woken from the sleep it went to
   * gets up, as a player would (organism-sleep D14 *"wakes rested, and
   * returns to their post"*; found by the regression drives: a greeter
   * woke in the hall's bed and lay there awake, holding it, all day).
   */
  public async returnFromFending(): Promise<boolean> {
    const self = this as unknown as Stuff;
    // ⭐ The relief errand's way back, one act a beat (finalize audit): out
    // of the stall, then the wash its work asks for, then the post.
    if (this._reliefRound === 'out' && MixinApi.isCommandGiver(self)) {
      this._reliefRound = 'wash';
      // `go out`: bare `out` is a player's alias (D63), and a hand types no alias.
      await self.forceCommand('go out');
      return true;
    }
    if (this._reliefRound === 'wash') {
      this._reliefRound = null;
      if (await this.washUpForPost()) return true;
    }
    this._reliefRound = null;
    const rose = await this.riseFromBed();
    const from = this._fendingFrom;
    if (!from) return rose;
    this._fendingFrom = null;
    const relief = this._fendingForRelief;
    this._fendingForRelief = false;
    const place = StuffApi.findByTemplatePath(from);
    if (!place || !MixinApi.isContainer(place) || !MixinApi.isMobile(self)) return false;
    // Already there (brought back by the roster): nothing to come back from.
    if (MixinApi.isContainable(self) && self.getEnclosingPlace() === place) return true;
    self.teleport(place as Stuff & Container, { errand: true, ...(relief ? { cause: COMES_BACK } : {}) });
    return true;
  }

  /** Awake in the bed it went to: get up, by the verb (true when it stood). */
  private async riseFromBed(): Promise<boolean> {
    if (!this._wentToBed || this.isSleeping()) return false;
    this._wentToBed = false;
    const self = this as unknown as Stuff;
    if (this.getPosture() !== Postures.Lie || !MixinApi.isCommandGiver(self)) return false;
    await self.forceCommand('stand');
    return true;
  }

  /**
   * Away from its post, seeing to itself (transient): gone where a
   * discomfort was answered, or awake in the bed it went to.
   */
  public isAwayFending(): boolean {
    return this._fendingFrom !== null || (this._wentToBed && !this.isSleeping());
  }
  private _fendingFrom: string | null = null;

  /** Away from its post on a restroom errand (sanitation D28): it goes back when it has gone. */
  public isAwayForRelief(): boolean {
    // Out of the stall and the wash still to come: the errand is not done.
    if (this._reliefRound === 'out' || this._reliefRound === 'wash') return true;
    if (!this._fendingForRelief || this._fendingFrom === null) return false;
    // Back at the post already (the roster tick may have brought it): not away.
    const self = this as unknown as Stuff;
    const here = MixinApi.isContainable(self) ? self.getEnclosingPlace() : null;
    return here?.getTemplatePath() !== this._fendingFrom;
  }
  /** Gone to the restroom (transient): it comes back as *comes back* (D28). */
  private _fendingForRelief = false;
  /**
   * Where the relief errand stands (transient): gone into a stall, relieved
   * in one (`out` next), or relieved and the wash next — `null` between.
   */
  private _reliefRound: 'stall' | 'out' | 'wash' | null = null;
  /** It lay down to the sleep it went to, and has not got up since (transient). */
  private _wentToBed = false;

  /**
   * ⭐⭐ **One way to dress** (D14): ask the budget whether this body holds
   * its setpoint in the air it stands in. Shivering: take the warmest
   * piece off the house's pegs and put it on. Sweating in the house's
   * pieces: take the outermost one off and hang it back. One piece a call,
   * each a line the room sees, by `get`/`wear`/`remove`/`put`. Returns
   * whether it changed anything.
   */
  public async dress(): Promise<boolean> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isThermalRegulation(self) || !MixinApi.isCommandGiver(self) || !MixinApi.isContainer(self)) return false;
    const pegs = await this.seatPegs();
    if (!pegs) return false;
    const pegWord = keywordOf(pegs);
    if (!pegWord) return false;
    const source = `pegs:${pegs.getTemplatePath() ?? ''}`;
    const budget = self.heatBudget();
    if (budget.shiverW > 0) {
      let best: Stuff | null = null;
      let bestClo = 0;
      for (const g of pegs.getPlaced()) {
        if (!MixinApi.isWearable(g)) continue;
        const clo = g.getClo().rawValue();
        if (clo > bestClo) {
          best = g;
          bestClo = clo;
        }
      }
      const word = best ? keywordOf(best) : null;
      if (!best || !word) return false;
      const id = MixinApi.isChattel(best) ? best.getChattelId() : null;
      await self.forceCommand(`get ${word} from ${pegWord}`);
      await self.forceCommand(`wear ${word}`);
      if (id) this.seatKit = { ...(this.seatKit ?? {}), [source]: [...(this.seatKit?.[source] ?? []), id] };
      return true;
    }
    if (budget.sweatW > 0) {
      const borrowed = new Set(this.seatKit?.[source] ?? []);
      const worn = self.getContents().filter((g) => MixinApi.isChattel(g) && borrowed.has(g.getChattelId() ?? ''));
      const piece = worn[worn.length - 1];
      const word = piece ? keywordOf(piece) : null;
      if (!piece || !word) return false;
      await self.forceCommand(`remove ${word}`);
      await self.forceCommand(`put ${word} from ${pegWord}`);
      this.forgetBorrowed(source, piece);
      return true;
    }
    return false;
  }

  /**
   * ⭐ **The house's pieces go back on the peg** (D14): before a hand
   * leaves the story, everything it took off the pegs is hung back, so the
   * next shift — or a fresh-bodied role — finds the pegs full.
   */
  public async hangUp(): Promise<void> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isCommandGiver(self) || !MixinApi.isContainer(self)) return;
    for (const source of Object.keys(this.seatKit ?? {})) {
      if (!source.startsWith('pegs:')) continue;
      const pegs = StuffApi.findByTemplatePath(source.slice('pegs:'.length));
      const pegWord = pegs ? keywordOf(pegs) : null;
      const ids = new Set(this.seatKit?.[source] ?? []);
      for (const piece of self.getContents()) {
        if (!MixinApi.isChattel(piece) || !ids.has(piece.getChattelId() ?? '')) continue;
        const word = keywordOf(piece);
        if (!word || !pegWord) continue;
        await self.forceCommand(`remove ${word}`);
        await self.forceCommand(`put ${word} from ${pegWord}`);
      }
      const record = { ...(this.seatKit ?? {}) };
      delete record[source];
      this.seatKit = Object.keys(record).length > 0 ? record : null;
    }
  }

  /** ⭐ Leaving the story: the house's pieces back on the peg first (D14). */
  public override async leavingShift(): Promise<void> {
    await super.leavingShift();
    await this.hangUp();
  }

  private forgetBorrowed(source: string, piece: Stuff): void {
    const id = MixinApi.isChattel(piece) ? piece.getChattelId() : null;
    const left = (this.seatKit?.[source] ?? []).filter((x) => x !== id);
    const record = { ...(this.seatKit ?? {}) };
    if (left.length > 0) record[source] = left;
    else delete record[source];
    this.seatKit = Object.keys(record).length > 0 ? record : null;
  }

  /**
   * ⭐⭐ **The places this hand may use, nearest claim first** (D11): its
   * work (each house's premises and the stations of its seats), its home
   * (its presence's off-shift place, standing up on use), then the town's
   * commons (`Locality.commons`, the places and fixtures that are public).
   * Never a search of the world: only places the hand has a reason to use.
   */
  private async entitledPlaces(): Promise<Stuff[]> {
    const self = this as unknown as Stuff;
    const out: Stuff[] = [];
    const add = (p: Stuff | null | undefined): void => {
      if (p && MixinApi.isContainer(p) && !p.isThing() && !out.includes(p)) out.push(p);
    };
    const me = self.getIdentityPath();
    for (const e of this.getActiveEmployments()) {
      const house = StuffApi.findByTemplatePath(e.organizationPath);
      if (!house || !MixinApi.isBusiness(house)) continue;
      for (const path of house.getOperatingLocations()) add(standing(path));
      // …and the stations of its seats: an owner whose roster puts him in
      // the back office uses the office too (the docstring's D11, unbuilt).
      for (const a of house.getRosterAssignments()) {
        if (a.assignee === me && a.station) add(standing(a.station));
      }
    }
    const home = this.getPresence().home();
    if (home) add(await StuffApi.singleton<Stuff>(home).catch(() => null));
    // ⭐ Where one of its own routines calls it now (organism-sleep D15):
    // a regular's night window at the place it sleeps.
    const called = this.calledToAt(WorldClockApi.getNow().rawValue());
    if (called) {
      add(
        standing(called) ??
          (await StuffApi.singleton<Stuff>(called).catch((err: unknown) => {
            // Skipped, and said: a routine naming a place that will not stand.
            console.warn(`NPC: the place '${called}' a routine calls it to did not stand:`, err);
            return null;
          })),
      );
    }
    const here = MixinApi.isContainable(self) ? self.getEnclosingPlace() : null;
    const town = here ? await AddressApi.resolveLocalityFor(here) : null;
    for (const path of town?.getCommons() ?? []) {
      const thing = standing(path);
      if (thing && thing.isThing()) add(MixinApi.isContainable(thing) ? thing.getEnclosingPlace() : null);
      else add(thing ?? (await StuffApi.singleton<Stuff>(path).catch(() => null)));
    }
    return out;
  }

  /**
   * ⭐ **What answers a discomfort, for this hand** (D11, D13) — found in
   * the places it may use, by what the fixtures already are: water from
   * anything water is drawn from, food from what a board sells that it can
   * afford and would like best ({@link chooseFare}),
   * warmth from the warmest of its places, if it is warmer than here by a
   * few degrees. In a town's commons only what the town lists is public.
   */
  public async answerFor(kind: Discomfort): Promise<Stuff | null> {
    const self = this as unknown as Stuff;
    const places = await this.entitledPlaces();
    const here = MixinApi.isContainable(self) ? self.getEnclosingPlace() : null;
    const here0 = here && places.includes(here) ? [here] : [];
    const ordered = [...here0, ...places.filter((p) => p !== here)];
    const town = here ? await AddressApi.resolveLocalityFor(here) : null;
    const publicPaths = new Set(town?.getCommons() ?? []);
    const workOrHome = new Set(places.filter((p) => !publicPaths.has(p.getTemplatePath() ?? '')));
    const usable = (place: Stuff, thing: Stuff): boolean =>
      workOrHome.has(place) || publicPaths.has(thing.getTemplatePath() ?? '') || publicPaths.has(place.getTemplatePath() ?? '');
    if (kind === 'cold') {
      const airOf = (p: Stuff): number | null => (MixinApi.isAtmospheric(p) ? p.envelopeTemperatureSync() : null);
      const hereK = here ? airOf(here) : null;
      let best: Stuff | null = null;
      let bestK = (hereK ?? 0) + WARMER_BY_K;
      for (const p of ordered) {
        const k = airOf(p);
        if (k !== null && k > bestK) {
          best = p;
          bestK = k;
        }
      }
      return best;
    }
    const setOut = kind === 'hunger' ? await this.setOutAtWork() : null;
    if (setOut !== null) return setOut;
    for (const place of ordered) {
      if (!MixinApi.isContainer(place)) continue;
      // Every board of a place at once: the shelf and the menu are one choice.
      if (kind === 'hunger') {
        const choice = await this.chooseFare(place.getContents().filter((x) => usable(place, x)), { eaten: true });
        if (choice) return choice.board;
        continue;
      }
      for (const thing of place.getContents()) {
        if (!usable(place, thing)) continue;
        // ⭐ Water from what HOLDS water now, by the source's own answer
        // (#326): a bin, a bag or a crucible with nothing in it is a vessel,
        // not a drink — choosing it by kind sent a thirsty hand back to the
        // same empty bag every beat (48 % of one soak world's dispatches).
        if (kind === 'thirst' && MixinApi.isWaterDrawable(thing) && (await thing.drawWaterFor(self)).ok) return thing;
        // A bed (D14): something it can lie on, free, that rests better than
        // the ground — and a slot this body may take (found by the drive:
        // a free slot it could not occupy sent a town to queue at one tub).
        if (
          kind === 'sleep' &&
          MixinApi.isPostured(thing) &&
          MixinApi.isSlottable(self) &&
          thing.getSlotsAcceptingPosture(Postures.Lie).some((s) => !thing.isSlotFull(s) && thing.canOccupy(self, s)) &&
          thing.restQualityAsKept() > 1
        ) {
          return thing;
        }
      }
    }
    return null;
  }

  /**
   * The house's coat pegs for a seat this hand holds (D14), standing in its
   * premises, or null. ⭐ Pegs are a thing coats hang FROM (thing-rows W4),
   * not a chest they go in: what is on them is what is placed on them.
   */
  private async seatPegs(): Promise<(Stuff & Placing) | null> {
    for (const e of this.getActiveEmployments()) {
      const house = StuffApi.findByTemplatePath(e.organizationPath);
      if (!house || !MixinApi.isOrganization(house)) continue;
      for (const seat of await house.seatsOf(this)) {
        if (!seat.pegs) continue;
        try {
          const pegs = StuffApi.findByTemplatePath(seat.pegs);
          if (pegs && MixinApi.isPlacing(pegs)) return pegs;
        } catch {
          // @quiet the pegs row standing twice is no one peg board — none
        }
      }
    }
    return null;
  }

  /**
   * ⭐ Is this a whole food somebody made and set out, with some of it left: nobody's,
   * fresh, and nothing this person says they don't eat? What a hand's own
   * house has standing about unmade (a wheel, a ham) is its stock.
   */
  private async wouldHelpItselfTo(thing: Stuff): Promise<boolean> {
    const self = this as unknown as Stuff;
    if (MixinApi.isOrganism(self) && self.isMadeBody()) return false;
    if (!MixinApi.isPortioned(thing) || thing.getPortions() < 2 || thing.getPortionsLeft() === 0) return false;
    if (!MixinApi.isCrafted(thing) || thing.getMaker() === '') return false;
    if (MixinApi.isChattel(thing) && thing.stampedOwner() !== null) return false;
    if (MixinApi.isFresh(thing) && thing.getFreshnessBand() !== 'fresh') return false;
    return !(await this.wouldDecline(thing));
  }

  /** ⭐ A whole food standing about where its house works, the kitchen as much as the bar (R25): it costs nothing. */
  private async setOutAtWork(): Promise<Stuff | null> {
    for (const e of this.getActiveEmployments()) {
      const house = standing(e.organizationPath);
      if (!house || !MixinApi.isBusiness(house)) continue;
      const stations = house.getRosterAssignments().flatMap((a) => a.station ?? []);
      for (const path of new Set([...house.getOperatingLocations(), ...stations])) {
        const place = standing(path);
        if (!place || !MixinApi.isContainer(place) || place.isThing()) continue;
        for (const thing of place.getContents()) if (await this.wouldHelpItselfTo(thing)) return thing;
      }
    }
    return null;
  }

  /** Food of its own that it is carrying and that has not turned, or null. */
  private keptMeal(): Stuff | null {
    const self = this as unknown as Stuff;
    if (!MixinApi.isContainer(self)) return null;
    for (const item of self.getCarriedContents()) {
      const m = MixinApi.isTangible(item) ? item.getMaterial() : null;
      if (!m || !MixinApi.hasEdibility(m) || !(m.hasTag('bread') || m.hasTag('food'))) continue;
      if (!MixinApi.isChattel(item)) continue;
      const owner = item.stampedOwner();
      if (owner?.kind !== 'player' || owner.templatePath !== self.getIdentityPath()) continue;
      if (MixinApi.isFresh(item) && item.getFreshnessBand() !== 'fresh') continue;
      return item;
    }
    return null;
  }

  /**
   * ⭐⭐ **What this person would have** (food-and-drink D59): of everything the
   * boards sell that costs no more than a quarter of what they have in the bank,
   * what they expect to like best, and the cheaper of two they like alike.
   * `eaten` leaves out what is only drunk. Nothing for a made body, which runs on
   * no food. ⚠ A thing sold raw, or for a beast, is had only when there is nothing
   * else; a seasoning is not a meal at all, and what they say they don't eat is
   * nothing they would have (D61).
   */
  private async chooseFare(boards: readonly Stuff[], want: { eaten: boolean }): Promise<Choice | null> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isPalate(self) || (MixinApi.isOrganism(self) && self.isMadeBody())) return null;
    const ceiling = (await this.bankBalance()) * SPEND_FRACTION;
    const now = WorldClockApi.getNow().rawValue();
    const taste = PerceptionApi.modalityByName('taste') as TasteModality;
    let best: (Choice & { meal: boolean; liking: number }) | null = null;
    for (const board of boards) {
      if (!MixinApi.isPricedOffer(board) || now - (this._unserved.get(board.stuffId) ?? -Infinity) < UNSERVED_S) continue;
      for (const fare of board.fare()) {
        if (fare.price > ceiling || (want.eaten && !isEaten(fare))) continue;
        let dish: string;
        let flavor: Flavor | undefined;
        let meal = true;
        if (fare.kind === 'good') {
          const material = MixinApi.isTangible(fare.good) ? fare.good.getMaterial() : null;
          if (!material || (MixinApi.hasEdibility(material) && material.getPinch() !== null) || (await this.wouldDecline(fare.good))) continue;
          await self.settleMouthful(fare.good);
          dish = self.dishOf(fare.good);
          flavor = taste.flavorOf(fare.good);
          meal = !material.hasTag('raw') && !material.hasTag('feed');
        } else {
          if (await this.wouldDeclineDish(fare.recipeId)) continue;
          dish = fare.recipeId;
        }
        const liking = self.expectedLiking(dish, flavor);
        const better =
          best === null ||
          (meal !== best.meal ? meal : liking !== best.liking ? liking > best.liking : fare.price < best.fare.price);
        if (better) best = { board, fare, meal, liking };
      }
    }
    return best && { board: best.board, fare: best.fare };
  }

  /** Boards that served nothing when asked, and when (transient). */
  private _unserved = new Map<string, number>();

  /** What they have in the bank, minor units; nothing for a hand never paid. */
  private async bankBalance(): Promise<number> {
    const self = this as unknown as Stuff;
    try {
      const accountId = await BankingApi.primaryAccountIdOf(self.getIdentityPath() ?? '');
      return accountId ? BankingApi.balanceOf(accountId).minor : 0;
    } catch {
      // @quiet no account (a hand never paid): it can afford nothing
      return 0;
    }
  }

  /**
   * Have it, by the verb a player uses: `buy` a good, `order` a dish. Answers
   * what came, or null when nothing did; that board is then left alone for a
   * while, so a hungry hand does not stand asking an empty bar every beat.
   */
  private async obtain({ board, fare }: Choice): Promise<Stuff | null> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isCommandGiver(self)) return null;
    const had = new Set(this.nearToHand().map((x) => x.stuffId));
    const putBack = await this.payOwnWay();
    try {
      if (fare.kind === 'good') {
        // By its line's own word: `loaf` would buy whichever loaf came first.
        const line = (fare.good.getTemplatePath() ?? '').split('/').pop() ?? '';
        await self.forceCommand(`buy ${CommandLineApi.word(line)} from #${board.stuffId}`);
      } else {
        // Not forced: an order finds who it is for and who makes it through the
        // acting author, which a forced frame never has (`cellars`' finding).
        await self.executeCommand(`order ${CommandLineApi.word(fare.recipeId)} off #${board.stuffId}`);
      }
    } finally {
      // ⚠ Whatever came of it: a card left turned has a purchasing hand paying
      // the house's bills out of its own wages.
      putBack();
    }
    const came = this.nearToHand().find((x) => !had.has(x.stuffId) && this.isServing(x, fare));
    if (!came) this._unserved.set(board.stuffId, WorldClockApi.getNow().rawValue());
    return came ?? null;
  }

  /**
   * ⭐ Out of their own pocket. An authored person has wages in the bank and no
   * line to pay by, so it is a bank's card: the one they carry, turned to their
   * own account (a purchasing hand's was last the house's, and a supper charged to
   * it would be the house's supper), else one issued on it. Answers what turns the
   * card back, so the next crate of gin is the house's.
   */
  private async payOwnWay(): Promise<() => void> {
    const asItWas = (): void => {};
    const self = this as unknown as Stuff;
    const account = await BankingApi.primaryAccountIdOf(self.getIdentityPath() ?? '');
    if (!account) return asItWas;
    const card = BankingApi.activeCredential();
    if (!card) {
      await BankingApi.issueCard(account, UNCAPPED, self);
      return asItWas;
    }
    const before = card.getActiveAccount();
    if (!card.hasAccount(account)) card.linkAccount(account);
    card.setActiveAccount(account);
    return before === null || before === account ? asItWas : () => card.setActiveAccount(before);
  }

  /** What they carry, and what lies about where they are: a hand with both full is served on the floor. */
  private nearToHand(): Stuff[] {
    const self = this as unknown as Stuff;
    const place = MixinApi.isContainable(self) ? self.getContainer() : null;
    return [
      ...(MixinApi.isContainer(self) ? self.getCarriedContents() : []),
      ...(place && MixinApi.isContainer(place) ? place.getLooseContents() : []),
    ];
  }

  /** Whether `x` is what `fare` bought: a dish by that name, or a good of that line that is theirs now. */
  private isServing(x: Stuff, fare: Fare): boolean {
    const self = this as unknown as Stuff;
    if (fare.kind === 'dish') return MixinApi.isPalate(self) && self.dishOf(x) === fare.recipeId;
    const owner = MixinApi.isChattel(x) ? x.stampedOwner() : null;
    return (
      x.getTemplatePath() === fare.good.getTemplatePath() &&
      owner?.kind === 'player' &&
      owner.templatePath === self.getIdentityPath()
    );
  }

  /**
   * ⭐ One round (D60): what they would like best of what the boards here sell,
   * ordered as anybody orders it. Answers what came, for {@link haveServing}.
   */
  public async orderRound(): Promise<Serving | null> {
    const self = this as unknown as Stuff;
    const place = MixinApi.isContainable(self) ? self.getContainer() : null;
    if (!place || !MixinApi.isContainer(place)) return null;
    const choice = await this.chooseFare(place.getContents(), { eaten: false });
    const came = choice ? await this.obtain(choice) : null;
    return choice && came ? { thing: came, eaten: isEaten(choice.fare) } : null;
  }

  /**
   * Eat or drink what was served, and set down the glass or the plate for the
   * house to find. ⭐ Sitting, a plate is a meal, had like anybody's, and it is
   * cleared when the meal is over ({@link onMealOver}). A hand at its work eats on
   * its feet, and waits for what would burn its tongue.
   */
  public async haveServing({ thing, eaten }: Serving): Promise<void> {
    const self = this as unknown as Stuff;
    if (thing.isDestroyed() || !MixinApi.isCommandGiver(self) || !this.nearToHand().includes(thing)) return;
    const working = this.shiftState() === 'on-shift';
    const hurried = working || this.getPosture() !== Postures.Sit;
    if (eaten && hurried && this.wouldScald(thing)) {
      this._tooHot = thing;
      return;
    }
    this._tooHot = null;
    await self.forceCommand(`${eaten ? 'eat' : 'drink'} #${thing.stuffId}${eaten && working ? ' --quick' : ''}`);
    if (this.currentMeal() === null) await this.clearAway(thing);
  }

  /** A dish they were served and are letting stand (transient). */
  private _tooHot: Stuff | null = null;

  private wouldScald(food: Stuff): boolean {
    return (PerceptionApi.modalityByName('taste') as TasteModality).scalds(food);
  }

  /** ⭐ The plate goes down when the meal is done, and never before. */
  public override async onMealOver(food: Stuff, how: MealEnd): Promise<void> {
    await super.onMealOver(food, how);
    await this.clearAway(food);
  }

  /** ⭐ It has what it is offered when it is hungry, or thinks it will like it; what it says it doesn't eat, never. */
  public override async wouldTake(food: Stuff, _from: Stuff, _named: string): Promise<OfferAnswer> {
    const self = this as unknown as Stuff;
    if (await this.wouldDecline(food)) return 'refused';
    if (this.discomfort('hunger').band !== 'idle') return 'taken';
    if (!MixinApi.isPalate(self)) return 'refused';
    await self.settleMouthful(food);
    const taste = PerceptionApi.modalityByName('taste') as TasteModality;
    return self.expectedLiking(self.dishOf(food), taste.flavorOf(food)) > 0 ? 'taken' : 'refused';
  }

  /** Set down what it was served in, if it is holding it: on the counter it is served at, else where it stands. */
  private async clearAway(thing: Stuff): Promise<void> {
    const self = this as unknown as Stuff;
    if (!MixinApi.isCommandGiver(self)) return;
    // Done with it, whatever is left in it: a melting cube, or more than they had room for.
    if (thing.isDestroyed() || !MixinApi.isBulkable(thing) || !MixinApi.isContainable(thing)) return;
    if (thing.getContainer()?.stuffId !== self.stuffId) return;
    // At a bar it goes on the bar, where whoever is behind it finds it.
    const place = MixinApi.isContainable(self) ? self.getContainer() : null;
    const counter = place?.getContents().find((x) => MixinApi.isAttendant(x) && MixinApi.isPlacing(x));
    if (counter && MixinApi.isPlacing(counter)) {
      const glass = thing.presentationPhrase().indefinite();
      ContainmentApi.move(thing, counter);
      if (thing.getPlacement()?.host === counter) {
        if (MixinApi.isSoul(self)) self.emoteFree(`sets ${glass} on ${counter.presentationPhrase().definite()}.`);
        return;
      }
    }
    if (thing.getContainer()?.stuffId === self.stuffId) await self.forceCommand(`drop #${thing.stuffId}`);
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
