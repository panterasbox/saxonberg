/**
 * BoothList — ⭐ **the Teleport Authority's book of who kept a booth too
 * long** (alpha-places D7, N6): one `tpa-booth-list` document,
 * `{ marks: { subject, atS }[] }`, at `<registerPrefix>/booth-list`.
 *
 * A booth notes a mark when it shows somebody out AFTER asking them to
 * step out; three marks inside a game day list them, and the listing is
 * DERIVED on read — the `listAfter`-th mark of a day plus the term — so
 * nothing is ever scheduled to lift it. The Authority's holder reads and
 * edits the document by path; that is the appeal's remedy.
 *
 * ⚠⚠ **Why a register, and not `DocumentApi.save`** (W0 check 3, kept as
 * a test). A booth shows somebody out inside a world-clock callback, where
 * nobody is acting, and the ordinary save admits a PERSON who holds title
 * over the path — never an object. The shipped way for a body to keep a
 * book about somebody else is a register (`RegistrarMixin`): the Authority
 * keeps its own book under its own extent, *you file; you do not hold the
 * pen* — the water ledger's and the herdbook's shape.
 *
 * ⭐ Every booth reads one list, so the reads are synchronous off a copy
 * this register holds (a booth's `canEnter` cannot wait), read when a booth
 * stands and after every write. Writes go one at a time through one
 * promise chain, each reading the document fresh inside the chain, so two
 * booths never interleave a read and a write (P24). An edit made by path
 * reaches the copy at the next {@link refresh}.
 *
 * See [docs/subsystems/fasttravel.md] § The booth.
 */

import { Idea } from "@saxonberg/server/mud/lib/stuff/Idea";
import { SingletonMixin } from "@saxonberg/server/mud/lib/stuff/Singleton";
import { RegistrarMixin, type Registrar } from "@saxonberg/server/mud/lib/document/Registrar";
import { DocumentApi } from "@saxonberg/server/mud/api/document";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";
import type { VetoResult } from "@saxonberg/server/mud/lib/errors";

/** One counted show-out: who (their durable identity) and when (game seconds). */
export interface BoothListMark {
  subject: string;
  atS: number;
}

/** A game day, in game seconds — the window three marks must fall inside. */
const GAME_DAY_S = 86_400;

export default class BoothList extends RegistrarMixin(SingletonMixin(Idea)) {
  static fieldMeta: FieldMeta = {};

  /** The register's row. */
  static readonly PATH = "/system/tpa/idea/booth-list";

  /** The list, stood up on use. */
  static async get(): Promise<BoothList> {
    const list = await StuffApi.singleton<Stuff>(BoothList.PATH);
    if (!(list instanceof BoothList)) {
      throw new Error(`BoothList: '${BoothList.PATH}' is not the booth list`);
    }
    return list;
  }

  /** Runtime: the copy every booth reads, and the one write chain. */
  private marks: BoothListMark[] = [];
  private chain: Promise<void> = Promise.resolve();

  /** The Authority's book is never culled while booths read it. */
  public canEvict(): VetoResult {
    return { ok: false, reason: "the booth list is read by every booth" };
  }

  /** Where the list is filed. */
  public documentPath(): string {
    return `${this.getRegisterPrefix().replace(/\/+$/, "")}/booth-list`;
  }

  /** Re-read the filed list into the copy the booths read. */
  public refresh(): Promise<void> {
    const run = this.chain.then(async () => {
      this.marks = await this.readFiled();
    });
    this.chain = run;
    return run;
  }

  /**
   * ⭐ Until when `subject` is listed, in game seconds, or `null` when they
   * are not (or no longer) — derived from the marks, synchronously: the
   * latest run of `listAfter` marks inside one game day, plus `termS`.
   */
  public listedUntil(subject: string, nowS: number, listAfter: number, termS: number): number | null {
    if (listAfter < 1) return null;
    const times = this.marks
      .filter((m) => m.subject === subject)
      .map((m) => m.atS)
      .sort((a, b) => a - b);
    let until: number | null = null;
    for (let i = listAfter - 1; i < times.length; i++) {
      const first = times[i - listAfter + 1]!;
      const last = times[i]!;
      if (last - first <= GAME_DAY_S) until = Math.max(until ?? 0, last + termS);
    }
    return until !== null && until > nowS ? until : null;
  }

  /**
   * Note one counted show-out of `subject` at `atS`, dropping every mark
   * too old to list anybody any more (older than a day and the term). A
   * failed write THROWS: the list is the rule's memory, not a nicety.
   */
  public noteShowOut(subject: string, atS: number, termS: number): Promise<void> {
    const run = this.chain.then(async () => {
      const keepFrom = atS - GAME_DAY_S - termS;
      const marks = [...(await this.readFiled()), { subject, atS }].filter((m) => m.atS >= keepFrom);
      await DocumentApi.saveToRegister(this as unknown as Stuff & Registrar, this.documentPath(), { marks });
      this.marks = marks;
    });
    // The chain survives a failed write; the caller still hears of it.
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** The marks as filed — none when nothing is filed yet. */
  private async readFiled(): Promise<BoothListMark[]> {
    const doc = await DocumentApi.read(this.documentPath());
    const raw = doc?.getData().marks;
    if (!Array.isArray(raw)) return [];
    const out: BoothListMark[] = [];
    for (const m of raw) {
      if (m === null || typeof m !== "object") continue;
      const { subject, atS } = m as Record<string, unknown>;
      if (typeof subject === "string" && typeof atS === "number") out.push({ subject, atS });
    }
    return out;
  }
}
