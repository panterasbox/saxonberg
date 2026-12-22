/**
 * ImageRecipe — ⭐ **what made an image, as data** (species build, plan N15;
 * image-provenance-slate § 9).
 *
 * The parts a generator composes a prompt from, kept on the image's
 * `illustration` document rather than flattened into a prompt string:
 *
 * | part | what it is |
 * |---|---|
 * | `subjectFacts` | the subject as the model states it — description, body, size (`key → words`) |
 * | `marks` | the individual's own distinguishing marks (a notched ear, the scene it stands in) |
 * | `pen` | the style the image was drawn in, as a recipe states it — an image's own pen is its document's `pen` |
 * | `references` | the parent asset keys it was drawn FROM (the kind's plate) |
 * | `model` · `size` · `quality` | the generation settings |
 *
 * Every part is optional: a recipe states only what is its own.
 *
 * ⭐ **A recipe extends its parent's as a row extends its parent** —
 * {@link resolve} folds a chain at read, parent-first, and nothing is ever
 * flattened into the stored record. Pilot's portrait states his marks, the
 * bar's pen and the lambret plate as a reference; the plate's recipe
 * supplies the subject.
 *
 * The merge, part by part: a scalar (`pen`, `model`, `size`, `quality`) is
 * the nearest one stated; `subjectFacts` merge key by key, the nearer
 * winning; `marks` and `references` accumulate, the farthest ancestor's
 * first, a repeat dropped.
 *
 * Built by `IllustrationCatalogue.parse` from stored or authored data; an unknown
 * part or a wrong type throws (P3 — a record error, never a part that is
 * silently dropped). A value object: nothing inherits it.
 *
 * ⭐ {@link compose} is the ONE prompt composer (images plan W2): a
 * resolved recipe and a pen in, the words sent to the provider out —
 * deterministic, so one chain and one pen always say the same thing.
 */

import type { Pen } from './Pen';

/** How a prompt names its pen's hand (images plan D9). */
export interface ComposeOptions {
  /**
   * Describe the author's style in the pen's own words instead of naming
   * the author — the one re-draw after the provider refuses a name.
   */
  describeAuthor: boolean;
}

/** A recipe as it is stored and authored — every part optional. */
export interface ImageRecipeData {
  subjectFacts?: Readonly<Record<string, string>>;
  marks?: readonly string[];
  pen?: string;
  references?: readonly string[];
  model?: string;
  size?: string;
  quality?: string;
}

const PARTS = new Set(['subjectFacts', 'marks', 'pen', 'references', 'model', 'size', 'quality']);
const SCALARS = ['pen', 'model', 'size', 'quality'] as const;

export class ImageRecipe {
  readonly subjectFacts: Readonly<Record<string, string>> | null;
  readonly marks: readonly string[] | null;
  readonly pen: string | null;
  readonly references: readonly string[] | null;
  readonly model: string | null;
  readonly size: string | null;
  readonly quality: string | null;

  /**
   * Validates as it builds. ⚠ Throws on an unknown part, a scalar that is
   * not a string, a list that is not strings, or facts that are not words.
   */
  constructor(data: ImageRecipeData, where = 'ImageRecipe') {
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(`${where}: a recipe is an object of parts, got ${JSON.stringify(data)}`);
    }
    const extra = Object.keys(data).filter((k) => !PARTS.has(k));
    if (extra.length > 0) {
      throw new Error(`${where}: unknown part(s) ${extra.join(', ')} (expected ${[...PARTS].join(', ')})`);
    }
    for (const part of SCALARS) {
      const v = data[part];
      if (v !== undefined && typeof v !== 'string') {
        throw new Error(`${where}: '${part}' must be a string, got ${JSON.stringify(v)}`);
      }
    }
    this.pen = data.pen ?? null;
    this.model = data.model ?? null;
    this.size = data.size ?? null;
    this.quality = data.quality ?? null;
    this.marks = listOf(data.marks, 'marks', where);
    this.references = listOf(data.references, 'references', where);
    const facts = data.subjectFacts;
    if (facts === undefined) {
      this.subjectFacts = null;
    } else {
      if (facts === null || typeof facts !== 'object' || Array.isArray(facts)) {
        throw new Error(`${where}: 'subjectFacts' is { key: words }, got ${JSON.stringify(facts)}`);
      }
      for (const [k, v] of Object.entries(facts)) {
        if (typeof v !== 'string') throw new Error(`${where}: subject fact '${k}' must be words, got ${JSON.stringify(v)}`);
      }
      this.subjectFacts = Object.freeze({ ...facts });
    }
  }

  /**
   * ⭐ This recipe over its parents — `chain` is the parent recipes,
   * **nearest first** (the order a walk up `recipeParent` finds them). The
   * farthest ancestor is laid down first and each nearer recipe over it,
   * this one last. Returns a new recipe; neither this nor the chain is
   * changed.
   */
  resolve(chain: readonly ImageRecipe[]): ImageRecipe {
    const order = [...chain].reverse();
    order.push(this);
    const out: { -readonly [K in keyof ImageRecipeData]: ImageRecipeData[K] } = {};
    let facts: Record<string, string> | null = null;
    const marks: string[] = [];
    const refs: string[] = [];
    for (const r of order) {
      for (const part of SCALARS) {
        const v = r[part];
        if (v !== null) out[part] = v;
      }
      if (r.subjectFacts !== null) facts = { ...(facts ?? {}), ...r.subjectFacts };
      for (const m of r.marks ?? []) if (!marks.includes(m)) marks.push(m);
      for (const k of r.references ?? []) if (!refs.includes(k)) refs.push(k);
    }
    if (facts !== null) out.subjectFacts = facts;
    if (marks.length > 0) out.marks = marks;
    if (refs.length > 0) out.references = refs;
    return new ImageRecipe(out);
  }

  /**
   * ⭐ The prompt this recipe and `pen` compose (images plan W2, D9): the
   * hand — *after John James Audubon* with the pen's style words, or the
   * style words alone for `school of` and `original` and whenever
   * `describeAuthor` (a refused name is never sent twice) — then the
   * framing and the rules, the subject's facts in the order the recipe
   * states them, its marks, and a word on the references. Resolve the
   * chain first ({@link resolve}): this states only what it holds.
   */
  compose(pen: Pen, opts: ComposeOptions): string {
    const author = pen.getAuthor();
    const hand =
      pen.getGrade() === 'after' && author !== null && !opts.describeAuthor
        ? `After ${author}: ${pen.getStyle()}`
        : pen.getStyle();
    const lines: string[] = [hand];
    const framing = pen.getFraming();
    if (framing) lines.push(framing);
    for (const rule of pen.getRules()) lines.push(rule);
    const facts = Object.entries(this.subjectFacts ?? {}).map(([k, v]) => `${k}: ${v}`);
    if (facts.length > 0) lines.push('', 'THE SUBJECT:', ...facts);
    if (this.marks && this.marks.length > 0) lines.push('', `Its own marks: ${this.marks.join('; ')}.`);
    if (this.references && this.references.length > 0) {
      lines.push('', 'Drawn from the reference image: keep the form it shows exactly.');
    }
    return lines.join('\n');
  }

  /** The stored form: only the parts stated. */
  toData(): ImageRecipeData {
    const out: { -readonly [K in keyof ImageRecipeData]: ImageRecipeData[K] } = {};
    if (this.subjectFacts !== null) out.subjectFacts = { ...this.subjectFacts };
    if (this.marks !== null) out.marks = [...this.marks];
    for (const part of SCALARS) {
      const v = this[part];
      if (v !== null) out[part] = v;
    }
    if (this.references !== null) out.references = [...this.references];
    return out;
  }
}

/** A list part, validated — `null` when not stated. */
function listOf(v: unknown, part: string, where: string): readonly string[] | null {
  if (v === undefined) return null;
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
    throw new Error(`${where}: '${part}' must be a list of strings, got ${JSON.stringify(v)}`);
  }
  return Object.freeze([...(v as string[])]);
}
