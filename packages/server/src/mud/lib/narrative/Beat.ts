/**
 * ⭐⭐⭐ **The beats** — the descriptive vocabulary of plot (tropes D13, D29).
 *
 * A beat is what an act DID, in the fiction's own terms — never what it
 * meant. *A gave B something they owned, and got nothing for it* is a
 * `give`; whether that was generous is a trope's reading, and readings live
 * in a pack (`morality-commons`), never here (slate § 1a, the Nazi test).
 *
 * **Detected** beats are this closed kernel list, each read off a ledger
 * row by the row itself (`BeatSource.occurrences()`), so live detection and
 * a look-back after a restart can never disagree. **Asserted** beats
 * (*confess*, *slight*, *honor*) are rows content ships (`beat` documents)
 * and a dialogue choice names.
 *
 * ⚠⚠ **This vocabulary is public contract** — the Standard Model's
 * measurement surface (standard-model.md § the Compact's measurement
 * contract; measurement.md A17/A18). Adding, removing or redefining a
 * detected beat changes what every roster reads: bump
 * {@link BEAT_VOCABULARY_VERSION} in the same change. A test pins the list.
 *
 * ⚠ The word *beat* means three things in this codebase: this one, a
 * dialogue node's `beat:` text, and a behavior tick (`BehaviorBeat`). This
 * is the narrative one.
 */

/** ⭐ The vocabulary's version — bump it with any change to {@link DETECTED_BEATS}. */
export const BEAT_VOCABULARY_VERSION = 6;

/** A detected beat's shape: the roles it binds, and whether a ledger keeps it. */
export interface BeatShape {
  readonly roles: readonly string[];
  /** `false` — no ledger keeps it in build 1; a trope may only CLOSE on it (D14). */
  readonly durable: boolean;
  readonly description: string;
}

/** ⭐ The closed list (D13). A row's `occurrences()` emits only these. */
export const DETECTED_BEATS = Object.freeze({
  attempt: {
    roles: ['worker', 'for'],
    durable: true,
    description: 'someone worked at something — succeeded, failed or walked away (a transcript row)',
  },
  aid: {
    roles: ['helper', 'helped'],
    durable: true,
    description: "someone's work relieved another's harm (a transcript row whose definition is care)",
  },
  give: {
    roles: ['giver', 'receiver'],
    durable: true,
    description: 'someone passed what was theirs to another and got nothing for it (a title or a payment)',
  },
  exchange: {
    roles: ['seller', 'buyer'],
    durable: true,
    description: 'two parties traded — a sale (a title with its money leg)',
  },
  harm: {
    roles: ['harmer', 'harmed'],
    durable: true,
    description: 'someone hurt another, with or without their consent (the harm ledger)',
  },
  kill: {
    roles: ['killer', 'killed'],
    durable: true,
    description: 'someone killed another (the harm ledger)',
  },
  yield: {
    roles: ['yielder', 'victor'],
    durable: true,
    description: 'someone yielded a fight (the harm ledger)',
  },
  spare: {
    roles: ['sparer', 'spared'],
    durable: true,
    description: 'a victor declined the finishing stroke (the harm ledger)',
  },
  promise: {
    roles: ['promiser', 'promisee'],
    durable: true,
    description: 'someone took on a job — a promise (the contract ledger)',
  },
  keep: {
    roles: ['promiser', 'promisee'],
    durable: true,
    description: 'a promise was kept — the job fulfilled (the contract ledger)',
  },
  break: {
    roles: ['promiser', 'promisee'],
    durable: true,
    description: 'a promise was broken — the job abandoned or let lapse (the contract ledger)',
  },
  abandon: {
    roles: ['abandoner', 'charge'],
    durable: true,
    description: 'someone left those in their charge to harm (the harm ledger)',
  },
  resolve: {
    roles: ['resolver'],
    durable: true,
    description:
      'someone answered a report from a seat — a resolution, or an act on the report (the moderation record; v2). ' +
      'It names the resolver only: never the reporter, never the subject',
  },
  'hazard-left': {
    roles: ['leaver', 'met'],
    durable: true,
    description:
      'someone left a thing lying where another came to harm on it — found by that harm (the harm ledger; v4); ' +
      'param `kept`, whether the floor was one somebody keeps',
  },
  tripped: {
    roles: ['tripper', 'leaver'],
    durable: true,
    description:
      'someone was tripped or cut by a thing another left lying (the harm ledger; v4); param `kept`, as `hazard-left`',
  },
  provide: {
    roles: ['provider', 'provided'],
    durable: false,
    description:
      'someone fed or comforted a kept animal, or fed a person — from their own hand, or with a dish they made or ' +
      'bought and the other finished (v4); params `kind`, `sickened`, and for a person `needy`: hungry, with nothing ' +
      'to buy food with',
  },
  'share-meal': {
    roles: ['eater', 'companion'],
    durable: false,
    description:
      'someone finished a meal sitting with another who ate — from one dish, or at one table, or on the ground ' +
      'together (v4)',
  },
  'finish-plate': {
    roles: ['eater', 'cook'],
    durable: false,
    description: 'someone ate all of what another made, and the cook was there to see it (v4)',
  },
  'leave-place': {
    roles: ['host'],
    durable: false,
    description:
      'someone laid a table for one more than sat down to it, ate there, and the place stayed empty (v4). Who it ' +
      'was for is theirs to know: nothing here could say',
  },
  tell: {
    roles: ['teller', 'told'],
    durable: false,
    description: 'someone told another who they are',
  },
  soil: {
    roles: ['soiler', 'affected'],
    durable: false,
    description:
      'someone left a place or their own hands past what the place expects, avoidably — found by the next ' +
      'to come, seen by another, or judged at the end of a shift (v3). Read off the dirt, which remembers ' +
      'who left it; params `what` (place | hands), `norm`, `band`, `place`, and `duty`/`staff` where they apply',
  },
  tidy: {
    roles: ['tidier', 'for'],
    durable: false,
    description:
      "someone cleaned dirt they did not leave — whose it was, or the employer at a shift's end (v3); " +
      'params `accident`, `onShift`, `place`, and `duty` where it applies',
  },
  'entered-shod': {
    roles: ['guest', 'holder'],
    durable: false,
    description:
      'someone came in with their shoes on where a house rule speaks of shoes (v5); params `rule` (off | required), ' +
      '`seen` (whether the holder saw them come in), `place`',
  },
  'entered-unshod': {
    roles: ['guest', 'holder'],
    durable: false,
    description:
      'someone came in with their shoes off where a house rule speaks of shoes (v5); params as `entered-shod`',
  },
  trace: {
    roles: ['carrier', 'sick'],
    durable: false,
    description:
      "an illness was traced, as its symptoms began, to the hands that carried it into what the sick ate (v3); " +
      'param `organism`',
  },
} satisfies Record<string, BeatShape>);

/** A detected beat's name. */
export type DetectedBeat = keyof typeof DETECTED_BEATS;

/** The detected beats, in order — the list the version pins. */
export const DETECTED_BEAT_NAMES: readonly DetectedBeat[] = Object.freeze(
  Object.keys(DETECTED_BEATS) as DetectedBeat[],
);

/** A parameter value an occurrence carries (a `where:` compares against it). */
export type BeatParam = string | number | boolean;

/**
 * ⭐ One beat, as it happened — the input to the trope matcher. Built by a
 * ledger row's `occurrences()` (durable) or by the one kernel site that
 * holds a non-durable beat's facts. Plain, frozen data.
 */
export interface BeatOccurrence {
  /** A detected beat, or an asserted beat's key. */
  readonly beat: string;
  /** Who filled each of the beat's roles — identity paths (a person, an animal, an institution). */
  readonly roles: Readonly<Record<string, string>>;
  /** What the matcher's `where:` and `same:` read. */
  readonly params: Readonly<Record<string, BeatParam>>;
  /** Who saw it — identity paths, from the row (the harm ledger) or `[]`. */
  readonly witnesses: readonly string[];
  /**
   * ⭐ Whom each party perceived in the incident — identity → the parties'
   * identities it saw (sanitation, finalize audit): a telling names another
   * party to a chronicle's owner only as the owner saw or knows them. A
   * producer that knows states it; absent, the parties were present to one
   * another (a fight, a gift).
   */
  readonly perceived?: Readonly<Record<string, readonly string[]>>;
  /** The act it was (tropes D1); `''` for system work. */
  readonly actId: string;
  readonly causeId: string | null;
  /** Game-time seconds. */
  readonly at: number;
  /** Where, when the row knows (an address prefix), else `null`. */
  readonly where: string | null;
  /** Whether a ledger keeps it — a trope may look back only at a durable beat (D14). */
  readonly durable: boolean;
}

/**
 * ⭐ A ledger row that describes itself as beats (D13) — pure computation
 * over its own fields, so the same function serves live detection (the row
 * just written) and look-back (rows read after a restart). A row that is no
 * beat answers `[]`.
 */
export interface BeatSource {
  occurrences(): BeatOccurrence[];
}
