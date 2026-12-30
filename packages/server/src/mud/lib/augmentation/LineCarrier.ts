/**
 * LineCarrierMixin — **borne by a person, this thing shows their line.**
 *
 * The Exchange build (aether-devices-slate § 12): apps, licenses and
 * aether credentials are the person's LINE (`HasLineMixin`), never on a
 * device. A phone, the guest's implant, the headset and the travel card are
 * windows onto it — carriers. A carrier hosts nothing; it answers one
 * question, {@link LineCarrier.lineRefusalFor}: *will you show your bearer's
 * line to this reader right now?*
 *
 * - `reader === null` is the bearer's own use: their apps, `dm`.
 * - A reader is an institution's terminal, a lock or a till asking to see
 *   the line (a TPA node reading clearance).
 *
 * `manifestsAs` is how what arrives through the carrier shows to its bearer:
 * `known` (straight to the mind — an implant), `read` (off a screen — a
 * phone) or `none` (it shows the bearer nothing — the travel card, which
 * only shows the line to a reader). Moved here from `AetherHostMixin`: a
 * host no longer has a bearer.
 *
 * `alertsFor` is how it tells its bearer something their line has come to (an
 * alarm, a timer): `felt`, by them alone; `sound`, by whoever is in earshot;
 * `known`, on its screen or in their mind. It is the kind of thing it is that
 * says so, not its row: a phone asks its bearer's setting.
 *
 * ⚠ Composed on the four carrier classes (`Phone`, `AetherImplant`,
 * `TravelCard`, `Smartwatch`) and nowhere else — no general base is widened. A
 * carrier row MUST author `manifestsAs` unless its class can only be one (a
 * smartwatch is a screen); the setter refuses anything else, so a row that
 * forgets it fails loudly rather than quietly showing `known`.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { AugmentRefusal } from './Augment';
import { MixinApi } from '../../api/mixin';
import { MessageApi } from '../../api/message';
import { GrammarApi } from '../../api/grammar';
import { Mml } from '../../api/mml';
import { VOCAL_DB } from '../message/Vocal';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** How what arrives through a carrier shows to its bearer. */
export type LineManifestation = 'known' | 'read' | 'none';

/** Validation array companion to {@link LineManifestation}. */
export const LINE_MANIFESTATIONS: readonly LineManifestation[] = ['known', 'read', 'none'];

/** How a carrier tells its bearer something. */
export type LineAlert = 'felt' | 'sound' | 'known';

/** Something an app has come to, for the person whose line it is on. */
export interface LineNotice {
  readonly kind: 'alarm' | 'timer';
  /** What it is, in a few words: `07:00`, `tea`. */
  readonly about: string;
}

/**
 * Why a carrier will not show its bearer's line to a reader: a device's own
 * reason, or `card-only` — a carrier that shows the line only to a reader,
 * asked by its bearer.
 */
export type CarrierRefusal = AugmentRefusal | 'card-only';

/** Who may tell a bearer something through it: the bearer's own line. */
const TheBearersLine = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.AllOf(SecurityPolicies.FromMixin('HasLineMixin'), SecurityPolicies.SelfSubject(0)),
);

/** The public shape of a line carrier. */
export interface LineCarrier {
  /** How what arrives through this carrier shows to its bearer. */
  getManifestsAs(): LineManifestation;
  /** Authored — validates. */
  setManifestsAs(value: LineManifestation): void;
  /**
   * How it tells `bearer` something.
   *
   * @hook Default: `known`. A phone asks its bearer's setting; a watch taps.
   */
  alertsFor(bearer: Stuff): LineAlert;
  /**
   * Tell `bearer` of `notice`, the way this carrier does. `false` when it
   * could not be taken in now: a silent screen, and they are asleep.
   */
  alert(bearer: Stuff, notice: LineNotice): boolean;
  /**
   * Why this carrier will not show `bearer`'s line to `reader` right now, or
   * `null`. `reader === null` is the bearer's own use.
   *
   * @hook Default: a carrier that is also what tunes its bearer shows the
   *   line exactly when it tunes them (`Augment.conferralRefusal`), and one
   *   that manifests `none` shows its bearer nothing (`card-only`).
   *   `TravelCard` shows the line only to a travel node.
   */
  lineRefusalFor(bearer: Stuff, reader: Stuff | null): CarrierRefusal | null;
}

export function LineCarrierMixin<TBase extends MixinConstructor>(Base: TBase) {
  class LineCarrierMixin extends Base implements LineCarrier {
    static _mixinName = 'LineCarrierMixin';

    static fieldMeta: FieldMeta = {
      // ⚠ Authored fields must be declared to be APPLIED.
      manifestsAs: { persistent: true },
      loudnessDb: { persistent: true, authorable: true },
    };

    /** How loud it rings, dB at the source: a shout, which is what it takes to wake somebody. */
    public loudnessDb: number = VOCAL_DB.shout;

    alertsFor(_bearer: Stuff): LineAlert {
      return 'known';
    }

    @CallSecurity(TheBearersLine)
    alert(bearer: Stuff, notice: LineNotice): boolean {
      const self = this as unknown as Stuff;
      const how = this.alertsFor(bearer);
      const asleep = MixinApi.isVitals(bearer) && bearer.getConsciousness() === 'asleep';
      if (how === 'known' && this._manifestsAs === 'read' && asleep) return false;
      const noun = self.handlePhrase().bare();
      const at = MixinApi.isAttired(bearer) ? bearer.sideWearing(self)?.part ?? null : null;
      const line =
        how === 'sound'
          ? Mml.compose`Your ${noun} ${notice.kind === 'alarm' ? 'rings' : 'chimes'}: ${notice.about}.`
          : how === 'felt'
            ? at !== null
              ? Mml.compose`Your ${noun} taps at your ${at}: ${notice.about}.`
              : Mml.compose`Your ${noun} buzzes against you: ${notice.about}.`
            : Mml.compose`Your clock: ${notice.about}.`;
      MessageApi.scene(bearer).topic('session.notice').toSelf(line).send();
      // An alarm is loud on purpose; a timer's chime is only for who set it.
      if (how === 'sound' && notice.kind === 'alarm') {
        MessageApi.scene(bearer)
          .topic('sense.surroundings')
          .modality('hearing')
          .meta({ acousticDb: this.loudnessDb })
          .toAudible(Mml.compose`${GrammarApi.cap(GrammarApi.articleFor(noun))} ${noun} rings.`, { descriptor: 'ring' })
          .send();
      }
      if (asleep && how !== 'known') bearer.rouse(how === 'felt' ? { felt: true } : { db: this.loudnessDb });
      return true;
    }

    /** Authored: how what arrives through this carrier shows. */
    private _manifestsAs: LineManifestation = 'known';

    get manifestsAs(): LineManifestation {
      return this._manifestsAs;
    }
    set manifestsAs(value: LineManifestation) {
      this.setManifestsAs(value);
    }

    getManifestsAs(): LineManifestation {
      return this._manifestsAs;
    }

    setManifestsAs(value: LineManifestation): void {
      if (!LINE_MANIFESTATIONS.includes(value)) {
        throw new Error(`manifestsAs: '${String(value)}' is not one of ${LINE_MANIFESTATIONS.join(', ')}`);
      }
      this._manifestsAs = value;
    }

    /**
     * @hook A carrier with conditions of its own adds them: an augment shows
     *   the line exactly when it tunes it (`Augment.conferralRefusal`).
     *
     * @nothing a carrier with no conditions of its own shows the line.
     */
    lineRefusalFor(_bearer: Stuff, reader: Stuff | null): CarrierRefusal | null {
      return this._manifestsAs === 'none' && reader === null ? 'card-only' : null;
    }
  }
  return LineCarrierMixin;
}
