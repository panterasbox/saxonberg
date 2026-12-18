/**
 * Pen — ⭐ **how an image is drawn, as a row** (images plan, New substrate;
 * image-provenance-slate §§ 1, 2, 13).
 *
 * One `illustration-pen` document per pen, shipped by whichever pack chose
 * it (the plain pen by the platform, the Deco pens by the lounge, Audubon
 * by the species, …) and served by `PenCatalogue`. A pen is the style, the
 * attribution grade and its author, the framing and content rules, the
 * model and its sizes, the commissioner's statement of why, the phrase
 * `illustrate pens` lists it by, and the subjects it is the default for.
 *
 * ⭐ **The engine's default is plain** (slate § 13): the platform's pen is
 * `original`, names no author and declares `under: /`, so a game that ships
 * no other pen draws everything plainly. Every other style is content.
 *
 * ⭐ **The default pen is the longest match** (plan D10): a pen's
 * `defaultFor` entries each name a path (`under`) and, optionally, a
 * `StuffKind`; for a subject, the entry whose `under` is the longest
 * segment-wise prefix of its path wins, a `kind` entry beating a bare one
 * at equal length. This class answers how well ONE pen matches
 * ({@link matchFor}); the catalogue picks among them.
 *
 * Module category: a named value object — immutable, built and validated by
 * `PenCatalogue.parse`; accessors only, no persistence, no statics.
 */

import type { StuffKind } from '@saxonberg/types';

/**
 * The attribution grades (slate § 2) — the auction houses' scale, adapted
 * to a world where the hand is always a model. A grade is a fact about how
 * an image was made, never a judgment of it.
 */
export type PenGrade = 'after' | 'derived' | 'school of' | 'original';

export const PEN_GRADES: readonly PenGrade[] = ['after', 'derived', 'school of', 'original'] as const;

/** The image shapes a pen sizes for (the client's `IllustrationShape`). */
export interface PenSizes {
  wide: string;
  tall: string;
  square: string;
}

/** One subject set a pen is the default for: a path, and optionally a kind of node under it. */
export interface PenDefault {
  /** An absolute path; `/` is everything. */
  under: string;
  /** Only nodes of this branch (`location` · `agent` · `thing` · `idea`); absent, any. */
  kind: StuffKind | null;
  /** The statement for these subjects; absent, the pen's own. */
  statement: string | null;
}

/** How well a pen's best `defaultFor` entry fits one subject. */
export interface PenMatch {
  /** The segments of the entry's `under` (0 for `/`). */
  length: number;
  /** Whether the entry named a kind (it beats a bare entry at equal length). */
  kinded: boolean;
  /** The statement for this subject: the entry's, else the pen's. */
  statement: string | null;
}

/** What a pen row holds, already validated. */
export interface PenFields {
  name: string;
  grade: PenGrade;
  author: string | null;
  style: string;
  framing: string | null;
  rules: readonly string[];
  model: string;
  sizes: PenSizes;
  quality: string;
  statement: string | null;
  draws: string;
  retired: boolean;
  defaultFor: readonly PenDefault[];
}

/** The segments of an absolute path (`/` → none). */
function segmentsOf(path: string): string[] {
  return path.split('/').filter((s) => s !== '');
}

export class Pen {
  private readonly _key: string;
  private readonly _path: string;
  private readonly _f: PenFields;

  constructor(key: string, path: string, fields: PenFields) {
    this._key = key;
    this._path = path;
    this._f = fields;
  }

  /** The word a commission names it by (`--pen audubon`) — its row's leaf. */
  getKey(): string {
    return this._key;
  }

  /** Where its row lives. */
  getPath(): string {
    return this._path;
  }

  /** What it is called (*Art Deco (engraving)*). */
  getName(): string {
    return this._f.name;
  }

  getGrade(): PenGrade {
    return this._f.grade;
  }

  /** The author, movement or tradition it is after or of; null for `original`. */
  getAuthor(): string | null {
    return this._f.author;
  }

  /** The style in words — what is sent when the author's name is refused, and for `school of` / `original`. */
  getStyle(): string {
    return this._f.style;
  }

  /** How a subject is framed (one figure, full length; a place with no people). */
  getFraming(): string | null {
    return this._f.framing;
  }

  /** The content rules every image in this pen keeps. */
  getRules(): readonly string[] {
    return this._f.rules;
  }

  getModel(): string {
    return this._f.model;
  }

  /** The provider size for an image of `shape`. */
  sizeFor(shape: keyof PenSizes): string {
    return this._f.sizes[shape];
  }

  getQuality(): string {
    return this._f.quality;
  }

  /** Why this pen — the commissioner's statement when no entry states its own. */
  getStatement(): string | null {
    return this._f.statement;
  }

  /** What it draws, as `illustrate pens` lists it. */
  getDraws(): string {
    return this._f.draws;
  }

  /** A retired pen keeps its history and draws nothing new. */
  isRetired(): boolean {
    return this._f.retired;
  }

  getDefaults(): readonly PenDefault[] {
    return this._f.defaultFor;
  }

  /**
   * The attribution as a label reads it (slate § 2): *after John James
   * Audubon* · *school of Art Deco* · *Thomas Kinkade (derived)* ·
   * *original*.
   */
  attribution(): string {
    const { grade, author } = this._f;
    if (grade === 'original' || author === null) return 'original';
    if (grade === 'derived') return `${author} (derived)`;
    return `${grade} ${author}`;
  }

  /**
   * ⭐ How well this pen is the default for a subject at `path` of `kind`
   * (plan D10) — its best entry whose `under` is a segment-wise prefix of
   * the path and whose kind is absent or the subject's; null when none is,
   * or the pen is retired.
   */
  matchFor(path: string, kind: StuffKind | null): PenMatch | null {
    if (this._f.retired) return null;
    const subject = segmentsOf(path);
    let best: PenMatch | null = null;
    for (const entry of this._f.defaultFor) {
      if (entry.kind !== null && entry.kind !== kind) continue;
      const under = segmentsOf(entry.under);
      if (under.length > subject.length || under.some((s, i) => subject[i] !== s)) continue;
      const kinded = entry.kind !== null;
      if (best && (under.length < best.length || (under.length === best.length && (best.kinded || !kinded)))) {
        continue;
      }
      best = { length: under.length, kinded, statement: entry.statement ?? this._f.statement };
    }
    return best;
  }
}
