/**
 * PenCatalogue — the singleton that serves the `illustration-pen`
 * documents: every pen any pack ships under a `pens/` directory, read
 * whole (images plan, D10). What a pen IS: `lib/media/Pen.ts`.
 *
 * ⭐ A pen is PACK CONTENT only: the catalogue reads the documents a pack
 * shipped (the installer's `sourcePack` stamp) and nothing else. A pen
 * document somebody saves under their own home is not a pen — never a
 * default, never listed, never drawn in by `--pen`.
 *
 * ⭐ The whole kind is resident: `IllustrationApi` declares it as its need
 * ({@link ensureAll}, stood once at boot), because the list and the default
 * pen are synchronous reads. A pen saved or deleted later goes live through
 * {@link forget}: the next {@link ensureAll} reads the kind again.
 *
 * ⭐ A pen's key is its row's leaf and means one pen across every pack —
 * the kind is `keyworded: { leaf: true, unique: true }` (the installer's
 * check), and {@link remember} refuses a second path under the same key.
 *
 * Reached by `singletonSync` with no row (the document catalogues' shape).
 */

import type { StuffKind } from '@saxonberg/types';
import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import {
  Pen,
  PEN_GRADES,
  type PenDefault,
  type PenGrade,
  type PenSizes,
} from '../../../lib/media/Pen';

/** A key a person may type: a slug, never a path. */
const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A provider size: `<width>x<height>`. */
const SIZE = /^\d+x\d+$/;

const SHAPES: readonly (keyof PenSizes)[] = ['wide', 'tall', 'square'];

const KINDS: readonly StuffKind[] = ['location', 'agent', 'thing', 'idea'];

/** The pen a subject is drawn in by default, and the statement its label carries. */
export interface DefaultPen {
  pen: Pen;
  statement: string | null;
}

export default class PenCatalogue extends DocumentCatalogue<Pen> {
  /** A reference catalogue everyone reads (pens and image labels are public; no parcel holds title to one). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'illustration-pen';

  private everything: Promise<void> | null = null;

  /** Validate a pen row at `path` (the installer's validator too); throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Pen {
    const key = path.slice(path.lastIndexOf('/') + 1);
    const bad = (what: string): never => {
      throw new Error(`pen '${path}': ${what}`);
    };
    if (!KEY.test(key)) bad(`its key '${key}' is not a slug`);
    const text = (field: string, required: boolean): string | null => {
      const v = data[field];
      if (v === undefined || v === null) return required ? bad(`no ${field}`) : null;
      if (typeof v !== 'string' || v.trim() === '') return bad(`${field} must be words`);
      return v.trim();
    };
    const name = text('name', true)!;
    const grade = data.grade as PenGrade;
    if (!PEN_GRADES.includes(grade)) bad(`grade '${String(data.grade)}' is not one of ${PEN_GRADES.join(' | ')}`);
    const author = text('author', grade !== 'original');
    if (grade === 'original' && author !== null) bad('an original pen names no author');
    const rules = data.rules ?? [];
    if (!Array.isArray(rules) || !rules.every((r) => typeof r === 'string' && r.trim() !== '')) {
      bad('rules must list words');
    }
    const sizes = data.sizes as Record<string, unknown> | undefined;
    if (typeof sizes !== 'object' || sizes === null) bad('no sizes (wide, tall, square)');
    for (const shape of SHAPES) {
      const s = sizes![shape];
      if (typeof s !== 'string' || !SIZE.test(s)) bad(`sizes.${shape} must be <width>x<height>`);
    }
    const defaults = data.defaultFor ?? [];
    if (!Array.isArray(defaults)) bad('defaultFor must list { under, kind?, statement? }');
    return new Pen(key, path, {
      name,
      grade,
      author,
      style: text('style', true)!,
      framing: text('framing', false),
      rules: (rules as string[]).map((r) => r.trim()),
      model: text('model', true)!,
      sizes: { wide: sizes!.wide as string, tall: sizes!.tall as string, square: sizes!.square as string },
      quality: text('quality', true)!,
      statement: text('statement', false),
      draws: text('draws', true)!,
      defaultFor: (defaults as unknown[]).map((d, i) => this.parseDefault(d, `${path} defaultFor[${i}]`)),
    });
  }

  private parseDefault(entry: unknown, at: string): PenDefault {
    if (typeof entry !== 'object' || entry === null) throw new Error(`pen '${at}': not { under, kind?, statement? }`);
    const { under, kind, statement, ...rest } = entry as Record<string, unknown>;
    if (Object.keys(rest).length > 0) throw new Error(`pen '${at}': unknown ${Object.keys(rest).join(', ')}`);
    if (typeof under !== 'string' || !under.startsWith('/')) throw new Error(`pen '${at}': under must be an absolute path`);
    if (kind !== undefined && !KINDS.includes(kind as StuffKind)) {
      throw new Error(`pen '${at}': kind '${String(kind)}' is not one of ${KINDS.join(' | ')}`);
    }
    if (statement !== undefined && (typeof statement !== 'string' || statement.trim() === '')) {
      throw new Error(`pen '${at}': statement must be words`);
    }
    return {
      under: under.length > 1 ? under.replace(/\/+$/, '') : under,
      kind: (kind as StuffKind | undefined) ?? null,
      statement: (statement as string | undefined)?.trim() ?? null,
    };
  }

  /** Keep a pen — refusing a second path under a key another pen holds. */
  public override remember(path: string, value: Pen): Pen {
    for (const other of this.resident()) {
      if (other.getKey() === value.getKey() && other.getPath() !== path) {
        throw new Error(`pen '${path}': the key '${value.getKey()}' is already the pen at '${other.getPath()}'`);
      }
    }
    return super.remember(path, value);
  }

  /**
   * Every pen a pack shipped, read and kept — a document of the kind that no
   * pack shipped is not read (pens are pack content only).
   */
  public override async all(): Promise<Pen[]> {
    const { DocumentApi } = await import('../../../api/document');
    return (await DocumentApi.shippedOfKind(this.kind)).map((doc) => this.keep(doc));
  }

  /** Stand every pen (the Api's need) — once; a failure may be retried. */
  public ensureAll(): Promise<void> {
    return (this.everything ??= this.all()
      .then(() => undefined)
      .catch((err: unknown) => {
        this.everything = null;
        throw err;
      }));
  }

  /**
   * Forget edited pens — the kind is read again by the next
   * {@link ensureAll}, which the call gate stands before every async
   * `IllustrationApi` static.
   */
  public override forget(paths?: readonly string[]): void {
    super.forget(paths);
    this.everything = null;
  }

  /**
   * Every pen, in the order `illustrate pens` lists them: the engine's
   * floor (`under: /`) first, then the places' pens (a default under
   * `/world`), then the kinds', each by the path it is first the default
   * for. Ties by key.
   */
  public pens(): Pen[] {
    const rank = (p: Pen): number => {
      const first = p.getDefaults()[0]?.under ?? '';
      if (first === '/') return 0;
      return first === '/world' || first.startsWith('/world/') ? 1 : 2;
    };
    const first = (p: Pen): string => p.getDefaults()[0]?.under ?? '';
    return this.resident().sort(
      (a, b) => rank(a) - rank(b) || first(a).localeCompare(first(b)) || a.getKey().localeCompare(b.getKey()),
    );
  }

  /** The pen keyed `key`, or null. */
  public byKey(key: string): Pen | null {
    return this.resident().find((p) => p.getKey() === key) ?? null;
  }

  /**
   * ⭐ The pen a subject at `path` of `kind` is drawn in by default (plan
   * D10): the longest `under`, a kinded entry beating a bare one at equal
   * length; the plain pen's `under: /` is the floor. Two pens tied exactly
   * is an authoring error, resolved by the list's order — never a roll. Null
   * only when no pen declares `/` (a world that ships no plain pen).
   */
  public defaultFor(path: string, kind: StuffKind | null): DefaultPen | null {
    let best: { pen: Pen; length: number; kinded: boolean; statement: string | null } | null = null;
    for (const pen of this.pens()) {
      const m = pen.matchFor(path, kind);
      if (!m) continue;
      if (best && (m.length < best.length || (m.length === best.length && (best.kinded || !m.kinded)))) continue;
      best = { pen, ...m };
    }
    return best ? { pen: best.pen, statement: best.statement } : null;
  }
}
