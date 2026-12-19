/**
 * Illustration — ⭐ **one image of one subject, with its label** (images
 * plan D1–D5; image-provenance-slate §§ 3, 9, 11).
 *
 * The value of an `illustration` document: shipped by a pack under any
 * `illustrations/` directory (the labels of the images already shown), or
 * filed by the engine when the Prime Minister's seat commissions one. It
 * replaces the retired `MediaAsset` record — the record became a document,
 * so a pack ships its labels and a fresh world reads them.
 *
 * What it carries, as the label reads it (slate § 3): the subject's title;
 * the attribution — the pen's grade and author AS DRAWN (a refused name is
 * drawn `derived`); the medium (the model, and the year); the commissioner,
 * stored as words beside an identity path so a wiped account leaves the
 * label whole; the statement; the recipe it was drawn from; the hangings —
 * each time it was hung, append-only, so a replaced image moves into the
 * subject's history and is never lost.
 *
 * ⭐ What hangs on a node is the LATEST hanging among the documents that
 * depict it (D2) — `IllustrationCatalogue` answers that; nothing is on the
 * row. One image is one immutable object (D4): a key is never overwritten,
 * so its line never changes.
 *
 * Module category: a named value object — immutable, built and validated by
 * `IllustrationCatalogue.parse`; accessors and label wording only, no
 * persistence, no statics.
 */

import type { PenGrade } from './Pen';
import type { ImageRecipe } from './ImageRecipe';

/**
 * ⭐ What a picture of a thing is drawn FROM (images plan, the
 * `illustrationSubject()` hook on `VisibleMixin`): the subject as the
 * game states it — its title, its facts (`key → words`: its description,
 * a place's contents and ways out, a species' body), an individual's own
 * marks, the kind it is a member of (a species path: the plate its
 * portrait is drawn from) or null, and the image hung on it now.
 */
export interface IllustrationSubject {
  ok: true;
  title: string;
  facts: Readonly<Record<string, string>>;
  marks: readonly string[];
  kind: string | null;
  /** The key of the image hung on it now, if any — drawn from too, so a new portrait keeps the old one's likeness (D11). */
  own: string | null;
}

/** The model a box without the provider key "draws" with (images plan D7). */
export const PLACEHOLDER_MODEL = 'placeholder';

/**
 * How long a draft may be drawing before it reads as lost (D6): a job is
 * in memory, so a restart loses it — nothing sweeps; the read decides.
 */
export const DRAWING_LOST_AFTER_MS = 10 * 60_000;

/** Where a draft stands: being drawn, drawn, or not drawn. */
export type IllustrationStatus = 'pending' | 'ready' | 'failed';

export const ILLUSTRATION_STATUSES: readonly IllustrationStatus[] = ['pending', 'ready', 'failed'] as const;

/**
 * Who commissioned an image — the words the label prints (*Bobalu
 * Smallberries*, *Prime Minister*) beside the identity path they were read
 * from, which a shipped image may not have.
 */
export interface IllustrationCommissioner {
  identity: string | null;
  name: string;
  office: string | null;
}

/**
 * One time an image was hung on its subject (real ms), and by whom: `by` is
 * the approver's identity path (the player id lives in it — a name is not
 * unique), `name` the words the history prints, kept beside it so a wiped
 * account leaves the history whole. A shipped hanging made before the
 * engine has no `by`.
 */
export interface IllustrationHanging {
  at: number;
  by: string | null;
  name: string;
}

/** Everything an image's document holds, parsed. */
export interface IllustrationFields {
  title: string;
  key: string;
  depicts: string;
  draft: number;
  status: IllustrationStatus;
  pen: string;
  grade: PenGrade;
  author: string | null;
  model: string;
  size: string | null;
  quality: string | null;
  costUsd: number | null;
  commissioner: IllustrationCommissioner;
  statement: string | null;
  recipe: ImageRecipe | null;
  recipeParent: string | null;
  prompt: string | null;
  at: number;
  failure: string | null;
  /**
   * The day (`YYYY-MM-DD`) before which an image was made OUTSIDE the
   * engine — a shipped picture drawn in a design session before the engine
   * could commission (the lambret plate); null for everything the engine drew.
   */
  madeOutsideBefore: string | null;
  hangings: readonly IllustrationHanging[];
}

export class Illustration {
  constructor(
    private readonly path: string,
    private readonly f: Readonly<IllustrationFields>,
  ) {}

  /** The document's path. */
  getPath(): string {
    return this.path;
  }

  /** The subject as the label names it. */
  getTitle(): string {
    return this.f.title;
  }

  /** The bucket-relative media key. */
  getKey(): string {
    return this.f.key;
  }

  /** The path of the node this image is of. */
  getDepicts(): string {
    return this.f.depicts;
  }

  /** Its number on its subject (1, 2, …). */
  getDraft(): number {
    return this.f.draft;
  }

  /** Where it stands as filed — {@link statusAt} is what a reader means. */
  getStatus(): IllustrationStatus {
    return this.f.status;
  }

  /**
   * ⭐ Where it stands at `now` (D6): a draft still drawing ten minutes
   * after it was commissioned was lost to a restart, and reads as failed.
   */
  statusAt(now: number): IllustrationStatus {
    return this.f.status === 'pending' && now - this.f.at > DRAWING_LOST_AFTER_MS ? 'failed' : this.f.status;
  }

  /** Why it failed at `now` — as filed, or lost to a restart (D6); null if it did not. */
  failureAt(now: number): string | null {
    if (this.f.status === 'failed') return this.f.failure;
    return this.statusAt(now) === 'failed' ? 'lost to a restart' : null;
  }

  /** The whole record as its document holds it — what the transport files again. */
  toData(): Record<string, unknown> {
    const { recipe, ...rest } = this.f;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rest)) if (v !== null) out[k] = v;
    out.commissioner = Object.fromEntries(Object.entries(this.f.commissioner).filter(([, v]) => v !== null));
    out.hangings = this.f.hangings.map((h) => ({ ...h }));
    if (recipe) out.recipe = recipe.toData();
    return out;
  }

  /** The pen's key. */
  getPen(): string {
    return this.f.pen;
  }

  getGrade(): PenGrade {
    return this.f.grade;
  }

  getAuthor(): string | null {
    return this.f.author;
  }

  getModel(): string {
    return this.f.model;
  }

  getSize(): string | null {
    return this.f.size;
  }

  getQuality(): string | null {
    return this.f.quality;
  }

  /** What the provider charged, in US dollars; null when nothing was spent. */
  getCostUsd(): number | null {
    return this.f.costUsd;
  }

  getCommissioner(): IllustrationCommissioner {
    return this.f.commissioner;
  }

  /** The commission's own statement; null → the pen's. */
  getStatement(): string | null {
    return this.f.statement;
  }

  getRecipe(): ImageRecipe | null {
    return this.f.recipe;
  }

  /** The key of the image whose recipe this one extends, or null on a root. */
  getRecipeParent(): string | null {
    return this.f.recipeParent;
  }

  /** The prompt as sent, where it was recorded. */
  getPrompt(): string | null {
    return this.f.prompt;
  }

  /** When it was drawn (real ms). */
  getAt(): number {
    return this.f.at;
  }

  getFailure(): string | null {
    return this.f.failure;
  }

  /** *Made outside the engine, before 2026-12-17.* — the label's line for an image the engine did not draw; null otherwise. */
  madeOutside(): string | null {
    return this.f.madeOutsideBefore === null ? null : `Made outside the engine, before ${this.f.madeOutsideBefore}.`;
  }

  /** Every time it was hung, oldest first. */
  getHangings(): readonly IllustrationHanging[] {
    return this.f.hangings;
  }

  /** The last time it was hung, or null if it never was. */
  lastHungAt(): number | null {
    const last = this.f.hangings[this.f.hangings.length - 1];
    return last ? last.at : null;
  }

  /**
   * The attribution as drawn (slate § 2): *after John James Audubon* ·
   * *school of Art Deco* · *Thomas Kinkade (derived)* · *original*.
   */
  attribution(): string {
    const { grade, author } = this.f;
    if (grade === 'original' || author === null) return 'original';
    if (grade === 'derived') return `${author} (derived)`;
    return `${grade} ${author}`;
  }

  /**
   * The attribution the label heads with — the pen named when its name
   * qualifies its author (*school of Art Deco (poster)*: the pen *Art Deco
   * (poster)*), else {@link attribution}. `penName` is the pen's name, or
   * null when the pen is gone.
   */
  attributionWith(penName: string | null): string {
    const { grade, author } = this.f;
    if (penName === null || author === null || grade === 'original' || grade === 'derived') {
      return this.attribution();
    }
    return penName.startsWith(author) && penName !== author ? `${grade} ${penName}` : this.attribution();
  }

  /**
   * The model as the label states it, plainly — the id up to its version
   * (`gpt-image-2.6-sunburst` → *gpt-image-2.6*; `gpt-image-1` stays).
   */
  modelPlainly(): string {
    const parts = this.f.model.split('-');
    let last = parts.length - 1;
    while (last > 0 && !/\d/.test(parts[last]!)) last--;
    return /\d/.test(parts[last]!) ? parts.slice(0, last + 1).join('-') : this.f.model;
  }

  /**
   * The medium (slate § 3): the machine, plainly, and the year — *gpt-image-2.6, 2026*;
   * a placeholder says it is one (D7).
   */
  medium(): string {
    if (this.f.model === PLACEHOLDER_MODEL) return 'placeholder — no image is drawn on this box';
    return `${this.modelPlainly()}, ${new Date(this.f.at).getUTCFullYear()}`;
  }

  /** The line under an image wherever it is shown (D13): *school of Art Deco · gpt-image-2.6, 2026*. */
  line(): string {
    return `${this.attribution()} · ${this.medium()}`;
  }

  /** The day it was drawn, `YYYY-MM-DD`. */
  day(): string {
    return new Date(this.f.at).toISOString().slice(0, 10);
  }

  /** The commissioner as the label prints them: *Bobalu Smallberries, Prime Minister*. */
  commissionedBy(): string {
    const { name, office } = this.f.commissioner;
    return office ? `${name}, ${office}` : name;
  }
}
