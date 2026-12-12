/**
 * OfficeBook — ⭐ **the rings an office has not yet answered** (alpha-places
 * D20b, G9 ruled: *the notice reaches the PM at their next sign-in*). One
 * `office-rings` document per office, `{ rings: { by, atS }[] }`, at
 * `/platform/offices/<office key>`, written only by this register.
 *
 * ⭐⭐ **Held for the OFFICE, not for a person.** A bell answers to the seat
 * (the Offices Act), so a ring nobody was signed in to hear waits on the
 * seat, and is read at sign-in by whoever holds it then
 * (`CompactApi.owedOfficeNotices`, from `Avatar.enter`'s owed-notices path):
 * a handover passes the waiting rings to the new holder with the seat, and
 * nothing has to know whose account to address. Keyed by the office key, so
 * a sign-in reaches it from the offices it holds — no bell is searched for,
 * no event is listened to, and no office row names a place.
 *
 * ⚠ Why a register (`RegistrarMixin` + `DocumentApi.saveToRegister`, the
 * `BoothList` precedent): a bell rings inside a command whose actor is the
 * RINGER, who holds no title over an office's book — and the court's and
 * hiring's told-once stores are their own subsystems' records, with nowhere
 * for an office's mail. The book is the platform's own, under its own
 * extent: *you file; you do not hold the pen.*
 *
 * P6: `documents`, `reset: keep` — a ring survives a restart and the nightly
 * wipe until the seat's holder signs in and is told; then it is cleared.
 * Writes go one at a time through one chain, each reading fresh (P24).
 */

import { Idea } from "../../../lib/stuff/Idea";
import { SingletonMixin } from "../../../lib/stuff/Singleton";
import { RegistrarMixin, type Registrar } from "../../../lib/document/Registrar";
import { DocumentApi } from "../../../api/document";
import { CommandApi } from "../../../api/command";
import { DefaultCalendar } from "../../../lib/time/DefaultCalendar";
import { Quantity } from "../../../lib/quantity";
import type { Mml } from "../../../api/mml";
import type { Stuff } from "../../../lib/stuff/Stuff";
import type { FieldMeta } from "../../../lib/mixin";

/** A ring kept for a seat whose holder was away: who rang (as named), and when (game seconds). */
export interface OfficeRing {
  by: string;
  atS: number;
}

/** An office key: a lowercase slug (`prime-minister`). */
const OFFICE_KEY = /^[a-z0-9][a-z0-9-]*$/;

export default class OfficeBook extends RegistrarMixin(SingletonMixin(Idea)) {
  static fieldMeta: FieldMeta = {};

  /** Runtime: the one write chain. */
  private chain: Promise<unknown> = Promise.resolve();

  /** Where `office`'s rings are filed. */
  public documentPath(office: string): string {
    if (!OFFICE_KEY.test(office)) throw new TypeError(`OfficeBook: '${office}' is not an office key`);
    return `${this.getRegisterPrefix().replace(/\/+$/, "")}/${office}`;
  }

  /** Keep one ring for `office` until its holder signs in. A failed write throws. */
  public keep(office: string, ring: OfficeRing): Promise<void> {
    return this.serially(async () => {
      const rings = [...(await this.readFiled(office)), { by: ring.by, atS: ring.atS }];
      await DocumentApi.saveToRegister(this as unknown as Stuff & Registrar, this.documentPath(office), { rings });
    });
  }

  /**
   * ⭐ Take `office`'s waiting rings, oldest first, and clear them — told
   * once. The caller has already established that its reader holds the seat.
   */
  public take(office: string): Promise<OfficeRing[]> {
    return this.serially(async () => {
      const rings = await this.readFiled(office);
      if (rings.length > 0) {
        await DocumentApi.saveToRegister(this as unknown as Stuff & Registrar, this.documentPath(office), { rings: [] });
      }
      return rings;
    });
  }

  /**
   * The `bell-rang` row's line for one ring — *Someone rang at your office —
   * Wren, at 14:02.* — the one wording, said live by the bell and at sign-in
   * from this book. P3: a row that will not word is a defect.
   */
  public async word(ring: OfficeRing): Promise<{ line: Mml; topic: string }> {
    const at = DefaultCalendar.singleton().formatDate(Quantity.of(ring.atS, "s"), "{hh}:{mm}");
    const worded = await CommandApi.wordReason("bell-rang", { who: ring.by, at });
    if (worded === null) throw new Error("OfficeBook: the 'bell-rang' row did not word");
    return worded;
  }

  /** The rings as filed — none when nothing is filed yet. */
  private async readFiled(office: string): Promise<OfficeRing[]> {
    const doc = await DocumentApi.read(this.documentPath(office));
    const raw = doc?.getData().rings;
    if (!Array.isArray(raw)) return [];
    const out: OfficeRing[] = [];
    for (const r of raw) {
      if (r === null || typeof r !== "object") continue;
      const { by, atS } = r as Record<string, unknown>;
      if (typeof by === "string" && typeof atS === "number") out.push({ by, atS });
    }
    return out;
  }

  /** Run `work` after every write before it; the chain survives a failure, the caller hears of it. */
  private serially<T>(work: () => Promise<T>): Promise<T> {
    const run = this.chain.then(work);
    this.chain = run.catch(() => undefined);
    return run;
  }
}
