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
 * ⚠ Composed on the four carrier classes (`Phone`, `AetherImplant`,
 * `TravelCard`, `Smartwatch`) and nowhere else — no general base is widened. A
 * carrier row MUST author `manifestsAs` unless its class can only be one (a
 * smartwatch is a screen); the setter refuses anything else, so a row that
 * forgets it fails loudly rather than quietly showing `known`.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { AugmentRefusal } from './Augment';

/** How what arrives through a carrier shows to its bearer. */
export type LineManifestation = 'known' | 'read' | 'none';

/** Validation array companion to {@link LineManifestation}. */
export const LINE_MANIFESTATIONS: readonly LineManifestation[] = ['known', 'read', 'none'];

/**
 * Why a carrier will not show its bearer's line to a reader: a device's own
 * reason, or `card-only` — a carrier that shows the line only to a reader,
 * asked by its bearer.
 */
export type CarrierRefusal = AugmentRefusal | 'card-only';

/** The public shape of a line carrier. */
export interface LineCarrier {
  /** How what arrives through this carrier shows to its bearer. */
  getManifestsAs(): LineManifestation;
  /** Authored — validates. */
  setManifestsAs(value: LineManifestation): void;
  /**
   * Why this carrier will not show `bearer`'s line to `reader` right now, or
   * `null`. `reader === null` is the bearer's own use.
   *
   * @hook Default: `null`, except `card-only` when it manifests `none` and
   *   there is no reader. `Phone` answers from its own state; `TravelCard`
   *   shows the line only to a travel node.
   */
  lineRefusalFor(bearer: Stuff, reader: Stuff | null): CarrierRefusal | null;
}

export function LineCarrierMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class LineCarrierMixin extends Base implements LineCarrier {
    static _mixinName = 'LineCarrierMixin';

    static fieldMeta: FieldMeta = {
      // ⚠ Authored fields must be declared to be APPLIED.
      manifestsAs: { persistent: true },
    };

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

    /** @nothing a carrier with no conditions of its own shows the line. */
    lineRefusalFor(_bearer: Stuff, reader: Stuff | null): CarrierRefusal | null {
      if (this._manifestsAs === 'none' && reader === null) return 'card-only';
      return null;
    }
  };
}
