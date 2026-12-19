/**
 * IllustrationCatalogue — the singleton that serves the `illustration`
 * documents: every image a pack ships under an `illustrations/` directory
 * and every one the engine files, read whole (images plan D1–D3). What an
 * image IS: `lib/media/Illustration.ts`.
 *
 * ⭐ The whole kind is resident: `IllustrationApi` declares it as its need
 * ({@link ensureAll}, stood once at boot), because what hangs on a subject
 * is a synchronous read — `Visible.getIllustration()` runs for every
 * projected thing, so {@link hungOn} is one map lookup over an index built
 * once per change (R3).
 *
 * ⭐ What hangs on a node is the LATEST hanging among the documents that
 * depict it (D2). A subject numbers each draft once (D5) and a key is one
 * image (D4): {@link remember} refuses a second document claiming either.
 *
 * A document filed or edited later goes live through {@link forget} (the
 * store's write funnel and the installer both call it): the paths are
 * dropped and the next {@link ensureAll} — which the call gate stands
 * before every async `IllustrationApi` static — reads the kind again.
 *
 * Reached by `singletonSync` with no row (the document catalogues' shape).
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { PEN_GRADES, type PenGrade } from '../../../lib/media/Pen';
import { ImageRecipe, type ImageRecipeData } from '../../../lib/media/ImageRecipe';
import {
  Illustration,
  ILLUSTRATION_STATUSES,
  type IllustrationCommissioner,
  type IllustrationHanging,
  type IllustrationStatus,
} from '../../../lib/media/Illustration';

/** Where the engine files the images it commissions (the transport's branch). */
const ENGINE_BRANCH = '/platform/illustrations';

/** What the catalogue keeps beside the documents, rebuilt once per change. */
interface Index {
  /** depicts → its images, by draft. */
  bySubject: Map<string, Illustration[]>;
  /** depicts → the image hung on it. */
  hung: Map<string, Illustration>;
  /** key → its image. */
  byKey: Map<string, Illustration>;
}

export default class IllustrationCatalogue extends DocumentCatalogue<Illustration> {
  /** A reference catalogue everyone reads (pens and image labels are public; no parcel holds title to one). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'illustration';

  private everything: Promise<void> | null = null;

  private index: Index | null = null;

  /** Validate an image's document at `path` (the installer's validator too); throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Illustration {
    const bad = (what: string): never => {
      throw new Error(`illustration '${path}': ${what}`);
    };
    const text = (field: string, required: boolean): string | null => {
      const v = data[field];
      if (v === undefined || v === null) return required ? bad(`no ${field}`) : null;
      if (typeof v !== 'string' || v.trim() === '') return bad(`${field} must be words`);
      return v.trim();
    };
    const number = (field: string, required: boolean): number | null => {
      const v = data[field];
      if (v === undefined || v === null) return required ? bad(`no ${field}`) : null;
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return bad(`${field} must be a number, not below 0`);
      return v;
    };
    const key = text('key', true)!;
    if (key.startsWith('/') || key.includes('..') || /^[a-z]+:/i.test(key)) bad(`key '${key}' is not a media key`);
    const depicts = text('depicts', true)!;
    if (!depicts.startsWith('/') || depicts.length < 2) bad(`depicts '${depicts}' is not an absolute path`);
    const draft = number('draft', true)!;
    if (!Number.isInteger(draft) || draft < 1) bad(`draft must be a whole number from 1`);
    const status = data.status as IllustrationStatus;
    if (!ILLUSTRATION_STATUSES.includes(status)) {
      bad(`status '${String(data.status)}' is not one of ${ILLUSTRATION_STATUSES.join(' | ')}`);
    }
    const grade = data.grade as PenGrade;
    if (!PEN_GRADES.includes(grade)) bad(`grade '${String(data.grade)}' is not one of ${PEN_GRADES.join(' | ')}`);
    const author = text('author', grade !== 'original');
    if (grade === 'original' && author !== null) bad('an original image names no author');
    const recipe = data.recipe;
    if (recipe !== undefined && (recipe === null || typeof recipe !== 'object' || Array.isArray(recipe))) {
      bad('recipe must be a map of parts');
    }
    const hangings = data.hangings ?? [];
    if (!Array.isArray(hangings)) bad('hangings must list { at, by }');
    // ⭐ An image made before the engine drew any (the lambret plate): the
    // day before which it was made, outside the engine — a day, never a guess.
    const outside = data.madeOutsideBefore instanceof Date ? data.madeOutsideBefore.toISOString().slice(0, 10) : data.madeOutsideBefore;
    if (outside !== undefined && outside !== null && (typeof outside !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(outside))) {
      bad('madeOutsideBefore must be a day, YYYY-MM-DD');
    }
    return new Illustration(path, {
      title: text('title', true)!,
      key,
      depicts: depicts.replace(/\/+$/, ''),
      draft,
      status,
      pen: text('pen', true)!,
      grade,
      author,
      model: text('model', true)!,
      size: text('size', false),
      quality: text('quality', false),
      costUsd: number('costUsd', false),
      commissioner: this.parseCommissioner(data.commissioner, path),
      statement: text('statement', false),
      recipe: recipe === undefined ? null : new ImageRecipe(recipe as ImageRecipeData, `illustration '${path}'`),
      recipeParent: text('recipeParent', false),
      prompt: text('prompt', false),
      at: number('at', true)!,
      failure: text('failure', false),
      madeOutsideBefore: typeof outside === 'string' ? outside : null,
      hangings: (hangings as unknown[]).map((h, i) => this.parseHanging(h, `${path} hangings[${i}]`)),
    });
  }

  private parseCommissioner(value: unknown, path: string): IllustrationCommissioner {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error(`illustration '${path}': commissioner must be { identity?, name, office? }`);
    }
    const { identity, name, office, ...rest } = value as Record<string, unknown>;
    if (Object.keys(rest).length > 0) throw new Error(`illustration '${path}': commissioner: unknown ${Object.keys(rest).join(', ')}`);
    const words = (v: unknown, field: string, required: boolean): string | null => {
      if (v === undefined || v === null) {
        if (required) throw new Error(`illustration '${path}': commissioner has no ${field}`);
        return null;
      }
      if (typeof v !== 'string' || v.trim() === '') throw new Error(`illustration '${path}': commissioner ${field} must be words`);
      return v.trim();
    };
    // ⭐ The commissioner is referenced by identity path (the player id is in
    // it); the name is only the words the label prints — not unique.
    if (identity !== undefined && identity !== null && (typeof identity !== 'string' || !identity.startsWith('/'))) {
      throw new Error(`illustration '${path}': commissioner identity must be an identity path`);
    }
    return {
      identity: words(identity, 'identity', false),
      name: words(name, 'name', true)!,
      office: words(office, 'office', false),
    };
  }

  private parseHanging(value: unknown, at: string): IllustrationHanging {
    if (typeof value !== 'object' || value === null) throw new Error(`illustration '${at}': not { at, by, name }`);
    const h = value as Record<string, unknown>;
    if (typeof h.at !== 'number' || !Number.isFinite(h.at)) throw new Error(`illustration '${at}': at must be a time (real ms)`);
    if (h.by !== undefined && h.by !== null && (typeof h.by !== 'string' || !h.by.startsWith('/'))) {
      throw new Error(`illustration '${at}': by must be an identity path`);
    }
    if (typeof h.name !== 'string' || h.name.trim() === '') throw new Error(`illustration '${at}': name must be words`);
    return { at: h.at, by: typeof h.by === 'string' ? h.by : null, name: h.name.trim() };
  }

  /**
   * Keep an image — refusing a second path that claims its key, or its
   * draft number on its subject (D4, D5).
   */
  public override remember(path: string, value: Illustration): Illustration {
    for (const other of this.resident()) {
      if (other.getPath() === path) continue;
      // ⭐ The engine's copy of a shipped record (images W2): a pack's image
      // hung again is filed under the engine's branch with the same key,
      // subject and draft, carrying the hangings — the same image, not a
      // second one. It stands in for the pack's in every read.
      if (IllustrationCatalogue.copies(path, value, other)) continue;
      if (other.getKey() === value.getKey()) {
        throw new Error(`illustration '${path}': the key '${value.getKey()}' is already the image at '${other.getPath()}'`);
      }
      if (other.getDepicts() === value.getDepicts() && other.getDraft() === value.getDraft()) {
        throw new Error(
          `illustration '${path}': ${value.getDepicts()} already has a draft ${value.getDraft()} (at '${other.getPath()}')`,
        );
      }
    }
    this.index = null;
    return super.remember(path, value);
  }

  /** Stand every image (the Api's need) — once; a failure may be retried. */
  public ensureAll(): Promise<void> {
    return (this.everything ??= this.all()
      .then(() => undefined)
      .catch((err: unknown) => {
        this.everything = null;
        throw err;
      }));
  }

  /** Forget filed or edited images — the next {@link ensureAll} reads the kind again. */
  public override forget(paths?: readonly string[]): void {
    super.forget(paths);
    this.everything = null;
    this.index = null;
  }

  /** Whether one of two records at different paths is the engine's copy of the other — one image. */
  private static copies(path: string, value: Illustration, other: Illustration): boolean {
    const filed = (p: string): boolean => p.startsWith(`${ENGINE_BRANCH}/`);
    return (
      filed(path) !== filed(other.getPath()) &&
      other.getKey() === value.getKey() &&
      other.getDepicts() === value.getDepicts() &&
      other.getDraft() === value.getDraft()
    );
  }

  private indexed(): Index {
    if (this.index) return this.index;
    const bySubject = new Map<string, Illustration[]>();
    const byKey = new Map<string, Illustration>();
    const hung = new Map<string, Illustration>();
    const all = this.resident();
    const copied = new Set(all.filter((i) => i.getPath().startsWith(`${ENGINE_BRANCH}/`)).map((i) => i.getKey()));
    for (const image of all) {
      if (copied.has(image.getKey()) && !image.getPath().startsWith(`${ENGINE_BRANCH}/`)) continue;
      byKey.set(image.getKey(), image);
      const list = bySubject.get(image.getDepicts()) ?? [];
      list.push(image);
      bySubject.set(image.getDepicts(), list);
      const at = image.lastHungAt();
      if (at === null || image.getStatus() !== 'ready') continue;
      const current = hung.get(image.getDepicts());
      const currentAt = current?.lastHungAt() ?? null;
      // The latest hanging wins; at the same instant, the later draft.
      if (!current || currentAt === null || at > currentAt || (at === currentAt && image.getDraft() > current.getDraft())) {
        hung.set(image.getDepicts(), image);
      }
    }
    for (const list of bySubject.values()) list.sort((a, b) => a.getDraft() - b.getDraft());
    this.index = { bySubject, hung, byKey };
    return this.index;
  }

  /** ⭐ The image hung on the node at `path`, or null — one lookup (D2, R3). */
  public hungOn(path: string): Illustration | null {
    return this.indexed().hung.get(path) ?? null;
  }

  /** Every image of the node at `path`, by draft number. */
  public depicting(path: string): readonly Illustration[] {
    return this.indexed().bySubject.get(path) ?? [];
  }

  /** The image whose media key is `key`, or null. */
  public byKey(key: string): Illustration | null {
    return this.indexed().byKey.get(key) ?? null;
  }

  /** ⭐ The images hung now whose recipe extends the image `key` — its *later portraits*, by subject. */
  public drawnFrom(key: string): Illustration[] {
    return [...this.indexed().hung.values()]
      .filter((i) => i.getRecipeParent() === key)
      .sort((a, b) => a.getDepicts().localeCompare(b.getDepicts()));
  }

  /** Every node at or under `prefix` that has an image, in path order. */
  public subjectsUnder(prefix: string): string[] {
    const base = prefix.length > 1 ? prefix.replace(/\/+$/, '') : prefix;
    return [...this.indexed().bySubject.keys()]
      .filter((p) => base === '/' || p === base || p.startsWith(`${base}/`))
      .sort();
  }
}
