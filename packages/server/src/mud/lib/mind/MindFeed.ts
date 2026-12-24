/**
 * ⭐ The mind's vocabulary (mind D2, D3, D9): what feeds a mind's recovery,
 * the words it is felt in, and the three sizes of fright.
 *
 * A vocabulary module (the `types.ts`-killing home): the closed word lists
 * a species row and a sight's row are checked against, kept apart from
 * `EquanimityMixin` so `Species` and `Visible` can read them without
 * importing the mixin.
 */

/**
 * The body states a species may list as feeding its mind (`mind:` on the
 * row). Each slows equanimity's recovery while it lasts; `thirst` and
 * `tiredness` are the recovery chain's own throttles, the rest the mind's.
 * `relief` (sanitation) is the urge: a drag from *need to go*, more at
 * *need to go now*, never a spend.
 */
export const MIND_FEEDS = ['hunger', 'thirst', 'tiredness', 'pain', 'cold', 'heat', 'relief', 'filth'] as const;
export type MindFeed = (typeof MIND_FEEDS)[number];

/** The felt words, steadiest first (D3). Only a sentient mind feels them. */
export const EQUANIMITY_BANDS = ['steady', 'unsettled', 'frayed', 'ragged'] as const;
export type EquanimityBand = (typeof EQUANIMITY_BANDS)[number];

/** The three sizes of fright (D9) — `frightens:` on a sight's row. */
export const JOLTS = ['start', 'fright', 'shock'] as const;
export type Jolt = (typeof JOLTS)[number];
