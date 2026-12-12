/**
 * OfficeFlagstaff — ⭐ **a flagstaff that reports an office's presence**
 * (alpha-places D20, ruled F3): the flag flies exactly while the holder of
 * an office is in a named place, and the staff is bare otherwise — the old
 * custom of the flag that says the sovereign is at home, made a window onto
 * who governs, readable from the street (`look flagstaff`).
 *
 * A different thing from its base: a ship's `Flagstaff` flies whatever
 * physical `Flag` somebody put on it; this one takes no flag at all —
 * `canPlace` refuses anything with the base's `only-a-flag` answer — and
 * what it flies is a FACT about an office. Every row of it states
 * `reports: { office, place }`, both required.
 *
 * ⭐ **Presence is read synchronously; who holds the office is not.** The
 * holder lives behind `CompactApi.officeHolderOf`, an asynchronous read, and
 * a description is read synchronously. So the staff keeps the holder's
 * player id: asked at `onCreate`, and asked again in the background after
 * every read. ⚠ After the seat changes hands, ONE read may be stale — the
 * next one is right. Where the holder's body stands is read live.
 */

import Flagstaff from './Flagstaff';
import { CompactApi } from '../../api/compact';
import { PlayerApi } from '../../api/player';
import { MixinApi } from '../../api/mixin';
import { GrammarApi } from '../../api/grammar';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Containable } from '../../lib/spatial/Containable';
import type { VetoResult } from '../../lib/errors';
import type { FieldMeta } from '../../lib/mixin';

/** What an office's flagstaff reports: whose presence, and where. */
export interface OfficeReport {
  /** The office's key (`prime-minister`). */
  office: string;
  /** The path of the place the holder must be in for the flag to fly. */
  place: string;
}

export default class OfficeFlagstaff extends Flagstaff {
  static fieldMeta: FieldMeta = {
    reports: { persistent: true, authorable: true },
  };

  /** The office and the place this staff reports. Required on every row. */
  public reports: OfficeReport | null = null;

  /**
   * The office holder's player id, as last asked — a cache of an
   * asynchronous read (D20), never persisted; `null` while vacant or
   * not yet asked.
   */
  private holderPlayerId: string | null = null;

  public getReports(): OfficeReport | null {
    return this.reports;
  }

  /** The applier's Phase-1 setter: `{ office, place }`, both required (P3). */
  public setReports(value: unknown): void {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError(`OfficeFlagstaff.reports must be { office, place }, got ${JSON.stringify(value)}`);
    }
    const raw = value as Record<string, unknown>;
    for (const k of Object.keys(raw)) {
      if (k !== 'office' && k !== 'place') {
        throw new TypeError(`OfficeFlagstaff.reports: unknown key '${k}' (known: office, place)`);
      }
    }
    const { office, place } = raw;
    if (typeof office !== 'string' || office === '') {
      throw new TypeError('OfficeFlagstaff.reports.office must be an office key');
    }
    if (typeof place !== 'string' || !place.startsWith('/')) {
      throw new TypeError("OfficeFlagstaff.reports.place must be a place's path");
    }
    this.reports = { office, place };
  }

  public override async onCreate(context?: unknown): Promise<void> {
    await super.onCreate(context);
    await this.askHolder();
  }

  /** ⭐ It takes no flag: what it flies is the office's presence. */
  public override canPlace(_item: Stuff & Containable, _name: string): VetoResult {
    return { ok: false, reason: 'only-a-flag' };
  }

  /**
   * Does the flag fly — is the office's holder (as last asked) standing in
   * the reported place right now? Bare while the seat is vacant, while the
   * holder is elsewhere, and on a staff whose row reports nothing.
   */
  public flyingFor(): boolean {
    if (this.reports === null || this.holderPlayerId === null) return false;
    const body = PlayerApi.findAvatarByPlayerId(this.holderPlayerId) as Stuff | undefined;
    if (!body || !MixinApi.isContainable(body)) return false;
    const here = body.getContainer() as Stuff | null;
    return here !== null && here.getIdentityPath() === this.reports.place;
  }

  /**
   * The authored description, then whether the flag flies — read now, and
   * the holder asked again behind it (D20). *The flag flies over the
   * Residence.* / *The flagstaff over the Residence is bare.* — the second
   * is the staff's own name; the first is its name with the flag in place
   * of the staff (`flagstaff over the Residence` → *over the Residence*).
   */
  override getLong(): string {
    const base = super.getLong();
    const state = this.flyingFor() ? this.flyingWords() : `${GrammarApi.cap(this.getPresentation())} is bare.`;
    void this.askHolder().catch((err: unknown) =>
      console.warn(`OfficeFlagstaff ${this.getIdentityPath() ?? '?'}: could not ask who holds the office`, err),
    );
    return base ? `${base} ${state}` : state;
  }

  /** *The flag flies over the Residence.* — or, named otherwise, *The flag flies from <the staff>.* */
  private flyingWords(): string {
    const named = this.getShortDescription().trim();
    const where = /^flagstaff\s+(.+)$/i.exec(named)?.[1];
    return where ? `The flag flies ${where}.` : `The flag flies from ${this.getPresentation()}.`;
  }

  /** Ask who holds the office now, and keep the answer (D20). */
  private async askHolder(): Promise<void> {
    if (this.reports === null) return;
    const held = await CompactApi.officeHolderOf(this.reports.office);
    this.holderPlayerId = held.kind === 'seated' ? held.holderPlayerId : null;
  }
}
