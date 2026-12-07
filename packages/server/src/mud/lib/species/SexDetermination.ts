/**
 * ⭐ The one sex vocabulary: what each `sexDeterminationSystem` a species
 * names admits. Enrollment offers it, the body accepts it, and the guest
 * minter draws from it, so the three can never disagree (row-folders,
 * 2026-12-06 — enrollment and the body once read two different tables).
 *
 * A vocabulary (the enum-like category), not a member of `Species` (a
 * static there would make `lib/` import a `platform/` class) and not a
 * controller's (a controller is IO; the legal set is the model's). Adding
 * a system is one line here. A reader indexes it with `?? []`: a system
 * nobody declared admits no sex, which is how a plant stays sexless.
 */
export const SEXES_BY_SYSTEM: Readonly<Record<string, readonly string[]>> = {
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
