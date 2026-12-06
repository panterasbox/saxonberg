/**
 * ReasonCatalogue — the singleton that serves the `reason` documents (why
 * an act can be refused: `locked`, `no-key`, any pack's `content/reasons/`),
 * reached as `CommandApi.reasons()`. What a reason IS: `lib/command/Reason.ts`.
 *
 * ⭐ **A reason's code is its row's word** (failure-model D1, row-folders
 * D2): a bare word is a platform reason, in whatever subsystem folder it is
 * filed (`locked` → `/platform/reasons/boundary/locked`), and anything else
 * is a full path (`/trade/forestry/reasons/wrong-tool`). The kind is
 * `keyworded: { unique: true }`, so a word names one document across every
 * pack; {@link find} and {@link codeOf} are that rule, both ways. A folder
 * groups the files; it never changes what an author types.
 *
 * ⭐⭐ Loaded on use — never at boot and never a folder scan: a bare word is
 * the resident row of that leaf, else one indexed read of the store's word
 * card (`byWord`); a path is read as itself. Only a miss reads the
 * platform's reasons, to fit a suggestion ({@link nearest}).
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import {
  DEFAULT_REASON_TOPIC,
  Reason,
  type ReasonFactKind,
  type ReasonFactSpec,
} from '../../../lib/command/Reason';
import { Prose } from '../../../lib/prose/Prose';

/** Where the platform's reasons live — a bare code is a leaf somewhere under here. */
const PLATFORM_REASONS = '/platform/reasons/';

const FACT_KINDS: readonly ReasonFactKind[] = ['thing', 'things', 'text', 'number'];
const ROW_KEYS = new Set(['facts', 'says', 'topic', 'catchable']);

/** Liquid's own words — never a fact name. */
const LIQUID_WORDS = new Set(['true', 'false', 'nil', 'null', 'empty', 'blank', 'forloop', 'and', 'or', 'not', 'contains']);

export default class ReasonCatalogue extends DocumentCatalogue<Reason> {
  /**
   * A reference catalogue everyone reads (the commons): every refused
   * command inside a circle is worded through it, and a parcel-bound
   * script's `try` resolves through it.
   */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'reason';

  /**
   * Validate a reason document at `path` (the installer's validator, and a
   * save's). Refuses an unknown key, an unknown fact kind, a `says` that
   * does not compile, and a `says` that names a fact the row does not
   * declare.
   */
  public parse(data: Record<string, unknown>, path: string): Reason {
    for (const key of Object.keys(data)) {
      if (!ROW_KEYS.has(key)) throw new Error(`reason '${path}': unknown key '${key}'`);
    }
    const facts: Record<string, ReasonFactSpec> = {};
    const rawFacts = data.facts ?? {};
    if (typeof rawFacts !== 'object' || rawFacts === null || Array.isArray(rawFacts)) {
      throw new TypeError(`reason '${path}': facts must be a map of name → kind`);
    }
    for (const [name, rawKind] of Object.entries(rawFacts as Record<string, unknown>)) {
      if (typeof rawKind !== 'string') throw new TypeError(`reason '${path}': fact '${name}' needs a kind`);
      const optional = rawKind.endsWith('?');
      const kind = (optional ? rawKind.slice(0, -1) : rawKind) as ReasonFactKind;
      if (!FACT_KINDS.includes(kind)) {
        throw new TypeError(`reason '${path}': fact '${name}' has kind '${rawKind}' (one of ${FACT_KINDS.join(', ')}, ? for optional)`);
      }
      facts[name] = { kind, optional };
    }
    const says = data.says;
    if (typeof says !== 'string' || says.trim() === '') {
      throw new TypeError(`reason '${path}': says must be the sentence that words it`);
    }
    for (const name of this.namesIn(says)) {
      if (!(name in facts)) throw new Error(`reason '${path}': says names '${name}', which is not a declared fact`);
    }
    let prose: Prose;
    try {
      prose = Prose.parse(says);
    } catch (err) {
      throw new Error(`reason '${path}': says does not compile — ${(err as Error).message}`);
    }
    const topic = data.topic ?? DEFAULT_REASON_TOPIC;
    if (typeof topic !== 'string' || topic === '') throw new TypeError(`reason '${path}': topic must be a topic key`);
    const catchable = data.catchable ?? true;
    if (typeof catchable !== 'boolean') throw new TypeError(`reason '${path}': catchable must be a boolean`);
    return new Reason(path, facts, prose, topic, catchable);
  }

  /** The canonical code of a row (or of a code): a platform reason by its bare word, any other by its path. */
  public codeOf(pathOrCode: string): string {
    if (!pathOrCode.startsWith('/')) return pathOrCode;
    if (pathOrCode.startsWith(PLATFORM_REASONS)) {
      const leaf = pathOrCode.slice(pathOrCode.lastIndexOf('/') + 1);
      if (leaf !== '') return leaf;
    }
    return pathOrCode;
  }

  /**
   * ⭐ The reason a code names, or `null` when no row ships it — the read
   * that may honestly miss (an unmigrated code, a misspelled `on`).
   */
  public async find(code: string): Promise<Reason | null> {
    if (!code.startsWith('/')) {
      // A bare word: the platform's reason of that leaf, in any folder —
      // resident by leaf, else the word card (`byWord` keeps what it reads).
      const hit = (await this.byWord(code)).find((h) => h.path.startsWith(PLATFORM_REASONS));
      return hit?.value ?? null;
    }
    const resident = this.peek(code);
    if (resident) return resident;
    const doc = await (await import('../../../api/document')).DocumentApi.read(code);
    if (!doc || doc.getKind() !== this.kind) return null;
    return this.ensure(code);
  }

  /**
   * ⭐ The nearest code to a miss — the suggestion a parse refusal offers
   * (`on lockd` → `locked`) — or `null` when nothing is close. A bare word
   * is fitted against every platform reason's word; a path against its own
   * directory's leaves.
   */
  public async nearest(code: string): Promise<string | null> {
    const bare = !code.startsWith('/');
    const dir = bare ? PLATFORM_REASONS : code.slice(0, code.lastIndexOf('/') + 1);
    const leaf = bare ? code : code.slice(dir.length);
    let best: { code: string; d: number } | null = null;
    for (const reason of await this.under(dir)) {
      const p = reason.getPath();
      if (!bare && p.slice(dir.length).includes('/')) continue;
      const d = this.distance(leaf, p.slice(p.lastIndexOf('/') + 1));
      if (best === null || d < best.d) best = { code: this.codeOf(p), d };
    }
    const limit = Math.max(2, Math.floor(leaf.length / 3));
    return best !== null && best.d <= limit ? best.code : null;
  }

  /** The variable names a Liquid sentence reads (outputs and conditions). */
  private namesIn(says: string): string[] {
    const names = new Set<string>();
    const add = (expr: string): void => {
      for (const m of expr.matchAll(/(?:^|[\s(,:])([A-Za-z_][\w]*)(?=[\s.|)}%,]|$)/g)) {
        const word = m[1]!;
        if (!LIQUID_WORDS.has(word)) names.add(word);
      }
    };
    for (const m of says.matchAll(/\{\{-?\s*([^}|]*)/g)) add(` ${m[1]!}`);
    for (const m of says.matchAll(/\{%-?\s*(?:if|elsif|unless)\s+([^%]*)%\}/g)) add(` ${m[1]!}`);
    return [...names];
  }

  /** Levenshtein distance — how far a typed code is from a shipped one. */
  private distance(a: string, b: string): number {
    const row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0]!;
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cur = row[j]!;
        row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
      }
    }
    return row[b.length]!;
  }
}
