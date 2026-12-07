/**
 * ⭐ The one sex vocabulary: what each `sexDeterminationSystem` a species
 * names admits. Enrollment offers it, the body accepts it, and the guest
 * minter draws from it, so the three can never disagree (row-folders,
 * 2026-12-06 — enrollment and the body once read two different tables).
 *
 * A vocabulary, not a member of `Species` (a static there would make
 * `lib/` import a `platform/` class) and not a controller's (a
 * controller is IO; the legal set is the model's). Adding a system is one
 * line here.
 *
 * @internal Caller audit (lint:lib-statics): Organism, Species,
 * SpeciesLogic, Login and EmbodyController — platform plumbing, no author
 * calls it; an author reads a species' sexes through the species.
 */
export class SexDetermination {
  /** Every system a species may name, and the sexes it admits. */
  static readonly SEXES_BY_SYSTEM: Readonly<Record<string, readonly string[]>> =
    {
      xy: ["male", "female", "intersex"],
      zw: ["male", "female", "intersex"],
      environmental: ["male", "female"],
      haplodiploid: ["male", "female"],
      "hermaphroditic-simultaneous": ["hermaphrodite"],
      "hermaphroditic-sequential": ["male", "female", "hermaphrodite"],
      dioecious: ["male", "female"],
      monoecious: ["male-and-female"],
      none: [],
    };

  /**
   * The sexes a system admits. Empty for `none` and for a system nobody
   * declared — the body's setter then rejects every value, which is how a
   * plant stays sexless.
   */
  static sexesOf(system: string): readonly string[] {
    return SexDetermination.SEXES_BY_SYSTEM[system] ?? [];
  }
}
