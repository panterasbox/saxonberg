/**
 * FieldMark — ⭐ **one feature a node of the living tree can be told by**
 * (species build, plan N7; the birders' term).
 *
 * A mark lives on a node of the tree — a species or a `Clade` rung — and
 * belongs to that node alone (marks are never merged down by `extends:`; the
 * rung read walks species → clade → parent and each node answers its own).
 * It says how a viewer reads it: the **sense** that reaches it, for vision the
 * **detail** the light must resolve (`VisibilityDetail` — `shape` · `figure`
 * · `detail` · `fine`), and the natural-history **skill** band that reads it
 * unaided. A mark with no `skill` is read by familiarity only: you know it
 * because you live among the kind, never because you studied it.
 *
 * ⭐ Built by `FieldMarkedMixin`'s setter from an authored row; a typo in the
 * sense, the detail or the skill throws (P3 — a row error, never a mark that
 * silently reads as nothing). A value object: nothing inherits it.
 */

import { COMPETENCE_BANDS, type CompetenceBandName } from '../advancement/CompetenceBand';
import type { VisibilityDetail } from '../perception/Light';

/** The senses a mark can be read by — `SenseChannel`'s own words, less taste. */
export const FIELD_MARK_SENSES = ['vision', 'hearing', 'smell', 'touch'] as const;
export type FieldMarkSense = (typeof FIELD_MARK_SENSES)[number];

/** The light a vision mark needs, darkest first (`REQUIRED_BAND_FOR_DETAIL`'s keys). */
const DETAILS: readonly VisibilityDetail[] = ['shape', 'figure', 'detail', 'fine'];

/** A mark as a row authors it. */
export interface FieldMarkSpec {
  key: string;
  words: string;
  sense?: FieldMarkSense;
  detail?: VisibilityDetail | null;
  skill?: CompetenceBandName | null;
}

const KEYS = new Set(['key', 'words', 'sense', 'detail', 'skill']);

export class FieldMark {
  /** The mark's name, shared by every node that shows the same feature. */
  readonly key: string;
  /** What it looks (sounds, smells, feels) like — *a tail ringed in faintly glowing bands*. */
  readonly words: string;
  /** The sense that reads it. */
  readonly sense: FieldMarkSense;
  /** For vision, the detail the light must resolve; `null` for the other senses. */
  readonly detail: VisibilityDetail | null;
  /** The natural-history band that reads it unaided; `null` — familiarity only. */
  readonly skill: CompetenceBandName | null;

  /**
   * Validates as it builds. ⚠ Throws on an unknown key, a missing `key` or
   * `words`, or a `sense` / `detail` / `skill` outside its vocabulary.
   */
  constructor(spec: FieldMarkSpec, where = 'FieldMark') {
    if (spec === null || typeof spec !== 'object' || Array.isArray(spec)) {
      throw new Error(`${where}: a mark is { key, words, sense?, detail?, skill? }, got ${JSON.stringify(spec)}`);
    }
    const extra = Object.keys(spec).filter((k) => !KEYS.has(k));
    if (extra.length > 0) throw new Error(`${where}: unknown key(s) ${extra.join(', ')} on a mark`);
    if (typeof spec.key !== 'string' || spec.key.trim() === '') {
      throw new Error(`${where}: a mark needs a key, got ${JSON.stringify(spec.key)}`);
    }
    if (typeof spec.words !== 'string' || spec.words.trim() === '') {
      throw new Error(`${where}: mark '${spec.key}' needs words`);
    }
    const sense = spec.sense ?? 'vision';
    if (!(FIELD_MARK_SENSES as readonly string[]).includes(sense)) {
      throw new Error(`${where}: mark '${spec.key}' has an unknown sense '${String(sense)}' (one of ${FIELD_MARK_SENSES.join(', ')})`);
    }
    // A stored mark round-trips its absent parts as `null`.
    if (spec.detail != null && sense !== 'vision') {
      throw new Error(`${where}: mark '${spec.key}' is read by ${sense}; only a vision mark names a detail`);
    }
    const detail: VisibilityDetail | null = sense === 'vision' ? (spec.detail ?? 'detail') : null;
    if (detail !== null && !DETAILS.includes(detail)) {
      throw new Error(`${where}: mark '${spec.key}' has an unknown detail '${String(detail)}' (one of ${DETAILS.join(', ')})`);
    }
    const skill = spec.skill ?? null;
    if (skill !== null && !(COMPETENCE_BANDS as readonly string[]).includes(skill)) {
      throw new Error(`${where}: mark '${spec.key}' has an unknown skill '${String(skill)}' (one of ${COMPETENCE_BANDS.join(', ')})`);
    }
    this.key = spec.key.trim();
    this.words = spec.words.trim();
    this.sense = sense;
    this.detail = detail;
    this.skill = skill;
    Object.freeze(this);
  }

  /** The authored shape again — what a capture or a dossier writes. */
  toSpec(): FieldMarkSpec {
    return {
      key: this.key,
      words: this.words,
      sense: this.sense,
      ...(this.detail !== null ? { detail: this.detail } : {}),
      ...(this.skill !== null ? { skill: this.skill } : {}),
    };
  }
}
