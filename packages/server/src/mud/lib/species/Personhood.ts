/**
 * PersonhoodMixin — *one of these is a person* (species build, plan N2).
 *
 * ⭐ Composing it IS the fact (the `Edibility` precedent): the authored
 * `sentient` flag is retired. Every reader of the old flag meant this —
 * terms and consent in a fight, the crime rule, who is culled and who is
 * defeated, who is never slaughtered or butchered, who does not age out.
 * A body asks it through `OrganismMixin.isPerson()` (fail-closed on a cold
 * species); a consumer holding a species asks
 * `MixinApi.hasPersonhood(species)`. ⛔ It is not a moral grade — the kernel
 * holds no moral opinion; it says who the law's rules about persons apply to.
 *
 * Carries what only a people has: the casting faculty. (A person's name is
 * not the species' — names follow culture, `lib/culture/NameBank.ts`.)
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import type { FacultyProfile } from '../magic/Faculty';
import { Faculty } from '../magic/Faculty';

export interface Personhood {
  getFacultyProfile(): FacultyProfile | null;
  setFacultyProfile(value: FacultyProfile | null): void;
}

export function PersonhoodMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class PersonhoodMixin extends Base implements Personhood {
    static _mixinName = 'PersonhoodMixin';

    static fieldMeta: FieldMeta = {
      // ── What you learn by meeting it ──
      facultyProfile: { persistent: true, spoiler: 1, spoilerName: 0 },
    };

    /**
     * Per-species casting-faculty profile (the magic substrate): three
     * banded attributes — `depth` (pool capacity), `serenity` (recovery
     * rate), `composure` (the mental-axis resist substrate, read live
     * against current reserve). `null` = the species has no casting
     * faculty (composure then reads the neutral default band). Flat
     * 3-band record; default JSON serialization handles it (the
     * `visionProfile` precedent). A casting species pairs this with
     * `innateMixins: ['CasterMixin']`. See docs/subsystems/magic.md.
     */
    protected facultyProfile: FacultyProfile | null = null;

    public getFacultyProfile(): FacultyProfile | null {
      return this.facultyProfile;
    }
    public setFacultyProfile(value: FacultyProfile | null): void {
      // Per-field invariant: Faculty.validateProfile throws on bad bands.
      this.facultyProfile = Faculty.validateProfile(value);
    }
  };
}
