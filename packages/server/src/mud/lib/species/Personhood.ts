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
 * Carries what only a people has: the name banks a member's name is drawn
 * from, and the casting faculty.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type Species from './Species';
import type { FacultyProfile } from '../magic/Faculty';
import { Faculty } from '../magic/Faculty';
import { SpeciesApi } from '../../api/species';

export interface SuggestedName {
  name: string;
  surname?: string;
}

function pick<T>(arr: readonly T[]): T | undefined {
  if (arr.length === 0) return undefined;
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Pick a given name, preferring one that shares the real name's first
 * letter (the phonetic-riff bias). Falls back to any bank name, then to
 * the real name itself, then a neutral default. Module-level (not a
 * `#`-private method) because Species instances dispatch through the
 * call-security proxy, where `this.#x` throws.
 */
function pickGiven(pool: readonly string[], realName?: string): string {
  if (pool.length === 0) return realName?.trim() || 'Newcomer';
  const initial = realName?.trim()?.[0]?.toLowerCase();
  if (initial) {
    const sameInitial = pool.filter((n) => n[0]?.toLowerCase() === initial);
    if (sameInitial.length > 0) return pick(sameInitial)!;
  }
  return pick(pool)!;
}

export interface Personhood {
  getFacultyProfile(): FacultyProfile | null;
  setFacultyProfile(value: FacultyProfile | null): void;
  getNameBanks(): readonly string[];
  setNameBanks(value: string[]): void;
  suggestName(realName?: string): Promise<SuggestedName>;
  rerollName(): Promise<SuggestedName>;
}

export function PersonhoodMixin<TBase extends NestingConstructor<Species>>(Base: TBase) {
  return class PersonhoodMixin extends Base implements Personhood {
    static _mixinName = 'PersonhoodMixin';

    static fieldMeta: FieldMeta = {
      nameBanks: { persistent: true },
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

    /**
     * The `name-bank` documents this species draws names from, by path
     * (`/species-and-names/name-banks/common`). The name suggester reads
     * them and unions the pools. See {@link NameBank}.
     */
    protected nameBanks: string[] = [];

    public getFacultyProfile(): FacultyProfile | null {
      return this.facultyProfile;
    }
    public setFacultyProfile(value: FacultyProfile | null): void {
      // Per-field invariant: Faculty.validateProfile throws on bad bands.
      this.facultyProfile = Faculty.validateProfile(value);
    }

    public getNameBanks(): readonly string[] { return this.nameBanks; }
    public setNameBanks(value: string[]): void {
      if (!Array.isArray(value) || value.some((p) => typeof p !== 'string' || !p.startsWith('/'))) {
        throw new TypeError('Species.setNameBanks: must be a list of name-bank document paths');
      }
      this.nameBanks = value;
    }

    /**
     * Suggest a fantasy name for a new member of this species. Resolves
     * the species' `nameBanks` → the referenced {@link NameBank}
     * pools, then phonetically *riffs* on the player's real given name
     * (when provided) by preferring a bank given-name sharing its first
     * letter — so the suggestion feels personally theirs while reading as
     * the species. Surname is drawn from the bank pool. Always returns a
     * given name when the bank is non-empty, so intake is never blocked.
     *
     * `realName` is the player's real (Google) given name; pass undefined
     * for additional characters (draws straight from the bank).
     */
    public async suggestName(realName?: string): Promise<SuggestedName> {
      const pools = await SpeciesApi.resolveNamePools(this.nameBanks);
      const given = pickGiven(pools.given, realName);
      const surname = pick(pools.surname);
      const out: SuggestedName = { name: given };
      if (surname) out.surname = surname;
      return out;
    }

    /**
     * Re-roll a fresh suggestion with no real-name bias (the player asked
     * for another option, or it's an additional character).
     */
    public async rerollName(): Promise<SuggestedName> {
      const pools = await SpeciesApi.resolveNamePools(this.nameBanks);
      const given = pickGiven(pools.given, undefined);
      const surname = pick(pools.surname);
      const out: SuggestedName = { name: given };
      if (surname) out.surname = surname;
      return out;
    }
  };
}
