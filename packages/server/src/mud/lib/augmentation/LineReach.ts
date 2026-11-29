/**
 * LineReach — **how a person's line reaches them right now, for one
 * reader.** The runtime record aether-devices-slate § 12.6 asks for by
 * name (*"the 'through' attribution"*).
 *
 * Built only by `HasLineMixin.lineReach(reader)`: the line, the carriers
 * that will show it (`through` — every working one, never a pick: two
 * carriers borne both show a message, § 12.1), whether the body reaches it
 * by its own nature (`byNature` — a shade), and the carriers borne that
 * will not (`blocked`, each with why).
 *
 * It is what `which` prints (the *Your line, through your Hollis Pal*
 * heading), what a refused app verb is worded from (*Calendar can't reach
 * your line: your Hollis Pal is dead*), and who earns a sale's royalty
 * (`makers`).
 */

import { Refusal } from '../errors';
import { MixinApi } from '../../api/mixin';
import type { Stuff } from '../stuff/Stuff';
import type { AetherHost } from './AetherHost';
import type { AetherHosted } from './AetherHosted';
import type { CredentialWallet } from '../credential/CredentialWallet';
import type { CarrierRefusal, LineCarrier } from './LineCarrier';

/** A person's line: the one host of their apps and holder of their credentials. */
export type LineHost = Stuff & AetherHost & CredentialWallet;

/** A carrier borne that will not show the line, and why. */
export interface BlockedCarrier {
  readonly carrier: Stuff & LineCarrier;
  readonly why: CarrierRefusal;
}

/** Which carrier reasons are easiest to fix, first: the fix is a word. */
const FIXABILITY: readonly CarrierRefusal[] = ['off', 'packed', 'dead', 'not-yours', 'card-only'];

/** The reason row each carrier refusal is worded by. */
const REFUSAL_ROWS: Readonly<Record<CarrierRefusal, string>> = {
  'not-borne': 'aether-none',
  packed: 'aether-packed',
  off: 'aether-off',
  dead: 'aether-dead',
  'not-yours': 'aether-not-yours',
  'card-only': 'line-card-only',
};

/** What a blocked heading is marked with (`which`), per reason. */
const MARKS: Readonly<Record<CarrierRefusal, string>> = {
  'not-borne': 'nothing reaches it',
  packed: 'packed — ready it',
  off: 'off — switch it on',
  dead: 'dead — charge it',
  'not-yours': 'not yours',
  'card-only': 'a card shows it only at a terminal',
};

export class LineReach {
  constructor(
    /** The person's line, or `null` when they have none (never true of a player body). */
    readonly line: LineHost | null,
    /** The working carriers that show the line, in the order they are borne. */
    readonly through: readonly (Stuff & LineCarrier)[],
    /** The body reaches its line by its own nature (a shade). */
    readonly byNature: boolean,
    /** The carriers borne that will not show it. */
    readonly blocked: readonly BlockedCarrier[],
  ) {}

  /** Does the line reach the person right now? */
  ok(): boolean {
    return this.line !== null && (this.through.length > 0 || this.byNature);
  }

  /** The most fixable blocked carrier, or `null`. */
  mostFixable(): BlockedCarrier | null {
    let best: BlockedCarrier | null = null;
    for (const b of this.blocked) {
      if (b.why === 'not-borne') continue;
      if (best === null || FIXABILITY.indexOf(b.why) < FIXABILITY.indexOf(best.why)) best = b;
    }
    return best;
  }

  /**
   * Why `app` (an app, or what to call the act — *Your apps*) does not
   * reach the person's line, as a refusal its row words — facts `app`,
   * `carrier` — or `null` when it reaches. The carrier
   * named is the most fixable one borne; none borne is `aether-none`.
   *
   * @nothing the line reaches: there is nothing to refuse.
   */
  refusal(app?: (Stuff & AetherHosted) | string): Refusal | null {
    if (this.ok()) return null;
    const appName = app === undefined ? 'Messages' : typeof app === 'string' ? app : app.getAppName();
    const b = this.mostFixable();
    if (b === null) return new Refusal('aether-none', { app: appName });
    return new Refusal(REFUSAL_ROWS[b.why], {
      app: appName,
      carrier: this.nameOf(b.carrier),
      why: b.why,
    });
  }

  /**
   * How the line reaches the person, in `viewer`'s words: *through your
   * Hollis Pal*, *through your Hollis Pal and your implant*, *by nature*,
   * or `''` when it does not reach.
   */
  throughPhrase(viewer: Stuff): string {
    if (this.through.length > 0) {
      const names = this.through.map((c) => this.carrierName(c, viewer));
      const list =
        names.length === 1
          ? names[0]!
          : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
      return `through ${list}`;
    }
    return this.byNature ? 'by nature' : '';
  }

  /**
   * The mark a blocked heading carries (*dead — charge it*), or `null` when
   * the line reaches.
   *
   * @nothing the line reaches: no mark.
   */
  mark(): string | null {
    if (this.ok()) return null;
    const b = this.mostFixable();
    return b === null ? MARKS['not-borne'] : MARKS[b.why];
  }

  /**
   * The carrier a blocked heading names, or `null` (`which`: *Your line,
   * through your Hollis Pal — dead, charge it*).
   *
   * @nothing the line reaches, or nothing is borne.
   */
  blockedCarrier(): (Stuff & LineCarrier) | null {
    if (this.ok()) return null;
    return this.mostFixable()?.carrier ?? null;
  }

  /**
   * The corpo keys of the branded working carriers — who earns a sale's
   * royalty. A carrier with no maker (an unbranded implant, a body tuned by
   * nature) earns nothing. Deduplicated: two phones of one maker are one share.
   */
  makers(): readonly string[] {
    const out: string[] = [];
    for (const c of this.through) {
      if (!MixinApi.isBranded(c)) continue;
      const key = c.getCorpo()?.key;
      if (key && !out.includes(key)) out.push(key);
    }
    return out;
  }

  /**
   * What a player calls a carrier: its maker's brand (*Hollis Pal*, *Aevex
   * Meridian*) when it carries one, else its handle (*implant*, *travel
   * card*).
   */
  nameOf(c: Stuff & LineCarrier): string {
    const brand = MixinApi.isBranded(c) ? c.getBrand() : null;
    return brand?.name ? brand.name : c.handlePhrase().bare();
  }

  private carrierName(c: Stuff & LineCarrier, viewer: Stuff): string {
    const name = this.nameOf(c);
    const where = MixinApi.isContainable(c) ? c.whereFor(viewer) : '';
    // Borne by the viewer: *your X*; otherwise the thing's own name.
    return where === '' || where === "you're carrying" || where.startsWith('in your ') || where.startsWith('on your ')
      ? `your ${name}`
      : `the ${name}`;
  }
}
