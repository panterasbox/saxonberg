/**
 * MeterKeeperMixin — ⭐⭐ *the keeper of premises' meters for one utility
 * kind* (power-utility S17, D15).
 *
 * What lets a kernel verb ask a pack for a premises' meter. `power` is a
 * platform view, afforded by an app on your line (`PowerApp` — Terminus
 * Power's, free on the Exchange; owner ruling 2026-12-03), and it reads your
 * meter from anywhere — so its view and controllers are the platform's, and
 * no kernel class may name a pack's. The pack answers through this protocol
 * instead: the `analyze` ↔ `Reading` split. The
 * kernel finds a keeper by its row's branch (`<root>/idea/meter/<kind>`,
 * {@link METER_KEEPER_INFIX}) — the `ReadingCatalogue` keeps that roster
 * beside the readings — stands it up on use, and asks it one question.
 *
 * Every method answers the shipped outcome shape — `{ ok: true, facts }` or
 * `{ ok: false, reason, facts }` — and a reading's facts are a plain-data
 * {@link MeterView}, so the kernel never imports the pack (the
 * `SupplyReport` rule). The keeper decides everything: **which** meter a
 * call means ({@link MeterWhere} — where the giver stands, and the
 * `--at` words), whose meter it is, what a word in an order names, whether
 * a premises has a utility to enroll with. The controllers render.
 *
 * IS: a keeper of the meters one kind of utility keeps (power today; a gas
 * or water meter would be a second keeper). IS NOT: a supply describing
 * itself to anyone who asks (`SupplyReporting`) — a meter is the holder's
 * private read and three writes.
 *
 * ⚠ The defaults REFUSE `no-meter` — a keeper that has not answered a
 * question keeps no meter for it.
 */

import type { MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { ActOutcome, AnyActRefusal } from '../craft/ActPlan';

/**
 * Whether a meter's cost is billed to its holder — the pen rule (D2):
 * `billed` across a pen; `not-billed` inside the utility's own pen (the
 * meter still counts and prices — the mirror); `free` under a utility that
 * makes power free (no cost at all).
 */
export type MeterBilling = 'billed' | 'not-billed' | 'free';

/**
 * Which state the meter's supply is in, as the holder reads it:
 * `live` — drawing normally; `short` — the feeder is short and some of the
 * premises' posted loads are shed; `shed` — the premises is shed whole;
 * `dark` — no live line reaches it (a cut, or no supply).
 */
export type MeterSupply = 'live' | 'short' | 'shed' | 'dark';

/**
 * Which supply is carrying a premises now (power-utility S11): its
 * `feeder`; its `own-source`, which is all it has; or its `backup`, its own
 * source carrying it while its feeder does not.
 */
export type MeterCarrier = 'feeder' | 'own-source' | 'backup';

/**
 * Why the feeder is not carrying a premises its backup carries: its line is
 * `cut`, the line is `dark` (no supply reaches it), or its utility `shed` it
 * whole.
 */
export type MeterBackupBecause = 'cut' | 'dark' | 'shed';

/** A premises' own source as its meter names it, every figure worded. */
export interface MeterSourceView {
  /** What it is called — `the mana converter`. */
  label: string;
  /** What it is making now — `380 W`, `2 kW`, or `nothing`. */
  making: string;
  /** The most it can make — `400 W` — or `null` when it cannot say. */
  of: string | null;
  /** Several (*the panels … they can*), not one (*it can*). */
  plural: boolean;
}

/** One appliance line on a meter, its figures already worded. */
export interface MeterLineView {
  /** What it is called — `the shop lights`. */
  label: string;
  /** Switched off by the utility for want of supply. */
  shed: boolean;
  /** Its draw now — the figure (`1.5`, `180`) and its unit (`kW`, `W`). */
  drawFigure: string;
  drawUnit: string;
  /** kWh today — `12.8`. */
  kWh: string;
  /** Cost today in zorkmids, to the hundredth — `1.92`; `null` when power is free. */
  cost: string | null;
}

/** ⭐ A premises' meter as its holder reads it — plain data, every figure worded. */
export interface MeterView {
  /** The premises' name — `the general store`. */
  premises: string;
  /** Its posture — `commercial`. */
  band: string;
  /** The feeder node metering it — `terminus-main:avenue` — or `''` on its own source alone. */
  feeder: string;
  /** Which supply is carrying it now (S11). */
  carrier: MeterCarrier;
  /** Its own source, when one is carrying it — alone or as its backup — else `null`. */
  ownSource: MeterSourceView | null;
  /** Why its feeder is not carrying it, while its backup is; `null` otherwise. */
  backupBecause: MeterBackupBecause | null;
  /** The utility serving it — `Terminus Power` — or `null` (none stands). */
  utility: string | null;
  /** The supply's state. */
  supply: MeterSupply;
  /** The rate now in zorkmids a kWh — `0.15` — or `null` when nothing prices it. */
  rate: string | null;
  /** Whether its cost is billed (D2). */
  billing: MeterBilling;
  /** The premises' draw now — figure and unit, as a line's. */
  drawFigure: string;
  drawUnit: string;
  /** kWh today. */
  kWh: string;
  /** Cost today in zorkmids, to the hundredth; `null` when power is free. */
  cost: string | null;
  /** Each appliance line. */
  lines: MeterLineView[];
  /** The posted order, by line label, first to go first. */
  order: string[];
  /** Enrolled in the utility's demand response. */
  enrolled: boolean;
  /** What the premises' holder owes the utility for it, rendered (`2.06 zorkmids`), or `null`. */
  arrears: string | null;
  /**
   * Demand-response credit the utility could not cover at a settle and
   * carries to the next, rendered (`0.06 zorkmids`), or `null`.
   */
  credit: string | null;
}

/** An order posted: where the line now stands, and the whole order. */
export interface MeterOrderFacts {
  /** The line placed — `the shop lights`. */
  label: string;
  /** Its place — 1 first — or `null` when it was taken out (`off`). */
  position: number | null;
  /** Its place as a word — `first`, `second`. */
  ordinal: string;
  /** Agreement for the line's label — `are` / `is`. */
  plural: boolean;
  /** The order now, by label. */
  order: string[];
}

/** An enrollment changed: the premises and whose scheme. */
export interface MeterEnrollmentFacts {
  premises: string;
  utility: string;
}

/**
 * ⭐ Which meter a `power` call means (owner ruling 2026-12-03: *works from
 * anywhere*) — handed to the keeper as typed, never resolved by the
 * controller. The keeper reads: the premises the giver stands in, if they
 * may read it; else the only metered premises they hold; several → a
 * refusal naming them; `at` (the `--at` words) picks one by name.
 */
export interface MeterWhere {
  /** The template path of the place the giver stands in, or `''`. */
  placePath: string;
  /** The `--at` words as typed — a premises the giver holds, by name — or `''`. */
  at: string;
}

/** A keeper's answer: the facts, or a refusal its reason row words. */
export type MeterAnswer<F> = ActOutcome<F> | AnyActRefusal;

/**
 * The branch a meter keeper's row sits under, in any root
 * (`<root>/idea/meter/<kind>`) — the `ReadingCatalogue` keeps the roster.
 */
export const METER_KEEPER_INFIX = '/idea/meter/';

/** The kind of meter a power keeper keeps — what the `power` verb and a lit place ask for. */
export const POWER_METER_KIND = 'power';

/** The `no-meter` refusal (a platform reason: it must word with no keeper installed). */
const NO_METER: AnyActRefusal = { ok: false, reason: 'no-meter', facts: {} };

export interface MeterKeeper {
  /** The meter `where` means, as `giver` may read it. */
  meterFor(giver: Stuff, where: MeterWhere): Promise<MeterAnswer<MeterView>>;
  /**
   * Put the appliance `word` names at `position` in the order of the
   * premises `where` means — a place given as typed (`1`, `off`).
   */
  placeInOrder(
    giver: Stuff,
    where: MeterWhere,
    word: string,
    position: string,
  ): Promise<MeterAnswer<MeterOrderFacts>>;
  /** Enroll the premises `where` means in its utility's demand response. */
  enroll(giver: Stuff, where: MeterWhere): Promise<MeterAnswer<MeterEnrollmentFacts>>;
  /** Withdraw the premises `where` means from its utility's demand response. */
  withdraw(giver: Stuff, where: MeterWhere): Promise<MeterAnswer<MeterEnrollmentFacts>>;
  /**
   * ⭐ Is a live supply reaching the fixed lights of the place at
   * `placePath` right now, and are they not shed (alpha-places W10: a
   * place's light is a property of the place)? **Sync** — the light walk
   * asks it. The keeper decides which meter and which line a place's lights
   * are, and books their draw on that meter the first time it is asked.
   */
  lightsLiveAt(placePath: string): boolean;
}

export function MeterKeeperMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class MeterKeeperMixin extends Base implements MeterKeeper {
    static _mixinName: string = 'MeterKeeperMixin';

    /** @hook The default keeps no meter. */
    public async meterFor(_giver: Stuff, _where: MeterWhere): Promise<MeterAnswer<MeterView>> {
      return NO_METER;
    }

    /** @hook The default keeps no meter. */
    public async placeInOrder(
      _giver: Stuff,
      _where: MeterWhere,
      _word: string,
      _position: string,
    ): Promise<MeterAnswer<MeterOrderFacts>> {
      return NO_METER;
    }

    /** @hook The default keeps no meter. */
    public async enroll(
      _giver: Stuff,
      _where: MeterWhere,
    ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
      return NO_METER;
    }

    /** @hook The default keeps no meter. */
    public async withdraw(
      _giver: Stuff,
      _where: MeterWhere,
    ): Promise<MeterAnswer<MeterEnrollmentFacts>> {
      return NO_METER;
    }

    /** @hook The default keeps no meter, so no supply reaches anything. */
    public lightsLiveAt(_placePath: string): boolean {
      return false;
    }
  };
}
