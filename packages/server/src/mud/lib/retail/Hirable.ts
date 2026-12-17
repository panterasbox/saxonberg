/**
 * HirableMixin — ⭐ **a thing let by the day**: a canoe at
 * the outfitter's put-in, a rowboat at a boat shed. `rent <boat> for <n>
 * days` pays the house `n × rate` up front and puts her in the hirer's
 * CUSTODY — never her title: whose she is stays the house's, and the hire
 * says only who has her and until when.
 *
 * - **`hireOut(who, days, book)`** is the whole let (P5 — `rent` only says
 *   what it answers): every refusal before any money moves, then the hire is
 *   CLAIMED — recorded on her — before the day's money is settled, and
 *   struck again if it does not clear (money-sweep D3), so two hirers of one
 *   boat pay once. The record says who has her, the world second she is due
 *   back, the landing she is let from, and the hire book that let her. ⭐ It
 *   is the ONLY record of the hire (harbors review 2): the hire book keeps no
 *   copy, and reads which of its boats are out past their day off the boats
 *   themselves (`hiredFrom`). Gated to `rent`.
 * - **The hire ends when she is home** (`endHire`): put down on the landing
 *   she was let from, by whatever means — paddled in, carried round. The
 *   composer calls it from its own `onMoved`; there is no `return` verb.
 * - **Overdue is a fact, never a penalty.** `hiredUntilS` passing changes
 *   nothing on her; the hire book's page reads it off her and names her. What a polity does about
 *   an unreturned boat is the retail slate's (Deferred seams).
 *
 * ⛔ Not on `Good`: every torch would be rentable. A class composes this
 * when its kind is let by the day.
 */

import type { MixinConstructor, FieldMeta } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type HireBook from "../../platform/thing/HireBook";
import type { SaleOutcome } from "./ForSale";
import { CallSecurity } from "../security/decorators";
import { SecurityPolicies } from "../security/SecurityPolicies";
import { SecurityApi } from "../../api/security";
import { MixinApi } from "../../api/mixin";
import { EmploymentApi } from "../../api/employment";
import { WorldClockApi } from "../../api/worldclock";
import { Mml } from "../../api/mml";

/** A world day, seconds — what a hire is let by. */
const DAY_S = 86_400;

/** One hire, as the thing let keeps it (persisted with her). */
export interface HireRecord {
  /** Minted at the hire. */
  id: string;
  /** The hirer's identity path. */
  by: string;
  /** The hirer's name, as the shed says it while they are away. */
  byName: string;
  /** The world second she is due back. */
  untilS: number;
  /** The landing she is let from — where putting her down ends the hire. */
  home: string;
  /** The hire book that let her (its identity path). */
  letter: string;
}

export interface Hirable {
  /**
   * ⭐ Let her to `who` for `days` whole days from `book` — refused before
   * any money moves, the hire claimed before it settles. Gated to `rent`.
   */
  hireOut(who: Stuff, days: number, book: HireBook | null): Promise<SaleOutcome>;
  /** Who has her on hire (an identity path), or `null`. */
  hiredBy(): string | null;
  /** The hirer's name as it was when she was let, or `null`. */
  hiredByName(): string | null;
  /** The world second she is due back, or `null` when she is not out. */
  hiredUntilS(): number | null;
  /** The landing she was let from, or `null` when she is not out. */
  home(): string | null;
  /** The hire book that let her (its identity path), or `null` when she is not out. */
  hiredFrom(): string | null;
  /** On hire now? */
  isHired(): boolean;
  /** ⭐ She is home: the hire is over (the one record of it, struck). */
  endHire(): void;
}

export function HirableMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class HirableMixin extends Base implements Hirable {
    static _mixinName: string = "HirableMixin";

    static fieldMeta: FieldMeta = {
      hire: { persistent: true, runtimeState: true },
    };

    /** The hire she is on, or `null`. Plain field: the hydrator reflects into it. */
    public hire: HireRecord | null = null;

    @CallSecurity(SecurityPolicies.FromModule("/platform/idea/cmd/retail/RentController"))
    public async hireOut(who: Stuff, days: number, book: HireBook | null): Promise<SaleOutcome> {
      const self = this as unknown as Stuff;
      const no = (line: Mml, reason: string): SaleOutcome => ({
        ok: false,
        line,
        note: { kind: "controller-rejected", reason, detail: reason },
      });
      const kind = self.getTemplatePath() ?? "";
      const rate = book?.rateFor(kind) ?? null;
      if (book === null || rate === null) return no(Mml.compose`Nobody here lets ${Mml.thing(self)} by the day.`, "not-let");
      // The house is brought current first, as `buy` does: a closed one lets nothing.
      const venue = book.getIdentityPath() ?? "";
      const house = await EmploymentApi.ensureOperatorAt(venue);
      if (house !== null && MixinApi.isBusiness(house) && house.isClosed()) {
        return no(Mml.compose`There's nobody keeping the boats just now.`, "unattended");
      }
      // ⭐ She is let from where she lies — the book's own landing.
      const room = MixinApi.isContainable(book) ? book.getContainer() : null;
      const lies = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (room === null || lies !== room) {
        return no(Mml.compose`${Mml.thing(self)} is not lying here to be let.`, "not-here");
      }
      if (this.hire !== null) return no(Mml.compose`${Mml.thing(self)} is out on hire already.`, "out-on-hire");
      // ⭐ Only the house's own boats are let: a boat somebody bought and
      // left on the shingle is theirs, not the shed's.
      const owner = MixinApi.isChattel(self) ? self.stampedOwner() : null;
      const housePath = house?.getIdentityPath() ?? null;
      if (owner !== null && (owner.kind === "player" || owner.kind === "organization") && owner.templatePath !== housePath) {
        return no(Mml.compose`${Mml.thing(self)} is not the house's to let.`, "not-the-houses");
      }
      const by = who.getIdentityPath() ?? "";
      if (by === "") throw new Error("HirableMixin.hireOut: a hirer has an identity");
      const home = room.getDurableHandle() ?? room.getTemplatePath() ?? "";
      if (home === "" || venue === "") throw new Error("HirableMixin.hireOut: a hire is let from somewhere, by someone");
      // ⭐⭐ Claimed before the money (money-sweep D3), with no await since
      // she was found free: a second hirer finds her out on hire already.
      const record: HireRecord = {
        id: SecurityApi.uuid(),
        by,
        byName: who.getPresentation(),
        untilS: WorldClockApi.getNow().rawValue() + days * DAY_S,
        home,
        letter: venue,
      };
      this.hire = record;
      let paid: Awaited<ReturnType<typeof EmploymentApi.settleSale>>;
      try {
        paid = await EmploymentApi.settleSale(venue, rate * days, rate * days, "a boat's hire");
      } catch (err) {
        if (this.hire?.id === record.id) this.hire = null;
        throw err;
      }
      if (!paid) {
        if (this.hire?.id === record.id) this.hire = null;
        return no(Mml.compose`You can't cover the hire just now.`, "insufficient-funds");
      }
      const span = days === 1 ? "a day" : `${days} days`;
      return {
        ok: true,
        self: Mml.compose`You hire ${Mml.thing(self)} for ${span}. ${paid.tail} She is yours to take out; put her back down here at ${Mml.thing(room)} and the hire is done.`,
        peers: Mml.compose`${Mml.actor(who)} hires ${Mml.thing(self)}.`,
      };
    }

    public hiredBy(): string | null {
      return this.hire?.by ?? null;
    }

    public hiredByName(): string | null {
      return this.hire?.byName ?? null;
    }

    public hiredUntilS(): number | null {
      return this.hire?.untilS ?? null;
    }

    public home(): string | null {
      return this.hire?.home ?? null;
    }

    public hiredFrom(): string | null {
      return this.hire?.letter ?? null;
    }

    public isHired(): boolean {
      return this.hire !== null;
    }

    public endHire(): void {
      // ⭐ The one record of the hire is hers: struck, the book's page no
      // longer finds her out (it reads the boats, it keeps no copy).
      this.hire = null;
    }
  }
  return HirableMixin;
}
