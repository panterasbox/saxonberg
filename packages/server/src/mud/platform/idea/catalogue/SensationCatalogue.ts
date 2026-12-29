/**
 * SensationCatalogue — the singleton that serves the `sensation` documents
 * (what a mouth feels: heat, cool, dryness, fizz; any pack's
 * `content/sensations/`), reached as `PerceptionApi.sensations()`. What one
 * IS: `lib/perception/Sensation.ts`.
 *
 * ⭐ Named by path and loaded on use, beside the aromas and never in their
 * catalogue: `AromaCatalogue` reads one kind, whose folder is a tree. A
 * material's setter loads each one it names ({@link resolveTags}); the four
 * the kernel names load on the first mouthful that wants one
 * ({@link resolve}), which `taste`, `eat` and `drink` wait out.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { HedonicCurve } from '../../../lib/perception/Aroma';
import {
  SENSATION_PATH_SHAPE,
  Sensation,
  type SensationTag,
} from '../../../lib/perception/Sensation';
import { PerceptionApi } from '../../../api/perception';

const KEYS: readonly string[] = ['threshold', 'liking', 'words', 'habituates'];

export default class SensationCatalogue extends DocumentCatalogue<Sensation> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'sensation';

  /** Validate a sensation document at `path` (the installer's validator too); throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Sensation {
    const why = (r: string): never => {
      throw new Error(`sensation '${path}': ${r}`);
    };
    for (const key of Object.keys(data)) {
      if (!KEYS.includes(key)) why(`has no '${key}' (${KEYS.join(', ')})`);
    }
    const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
    const threshold = data.threshold;
    if (!positive(threshold)) return why('needs a positive threshold (g/kg)');
    const liking = (data.liking ?? {}) as Partial<HedonicCurve>;
    const { peak, width, valence } = liking;
    if (typeof peak !== 'number' || !positive(width) || typeof valence !== 'number') {
      return why('liking needs a peak, a positive width and a valence');
    }
    const words: [number, string][] = [];
    for (const step of Array.isArray(data.words) ? (data.words as unknown[]) : []) {
      const [at, phrase] = Array.isArray(step) ? (step as unknown[]) : [];
      if (!positive(at) || typeof phrase !== 'string' || phrase.trim() === '') {
        return why('each of words is [multiple of threshold, phrase]');
      }
      if (words.length > 0 && at <= words[words.length - 1]![0]) return why('words must rise');
      words.push([at, phrase]);
    }
    if (words.length === 0) why('needs words to be said in');
    if (data.habituates !== undefined && typeof data.habituates !== 'boolean') why('habituates is true or false');
    return new Sensation(path, {
      threshold,
      liking: { peak, width, valence },
      words,
      habituates: data.habituates === true,
    });
  }

  /**
   * The sensation, for a read that cannot wait: one not yet read answers
   * `null` and starts loading, and the aromas' `settling` waits it out with
   * everything else a cold mouthful started.
   */
  public resolve(path: string): Sensation | null {
    const found = this.peek(path);
    if (found === null) {
      const load = this.ensure(path).catch((err: unknown) => {
        void import('../../../api/diagnostics').then(({ DiagnosticApi }) => DiagnosticApi.record({
          path,
          severity: 'error',
          message: `Sensation '${path}' is named but has no document: ${String(err)}`,
        })).catch(() => {});
      });
      PerceptionApi.aromas().waitFor(path, load);
    }
    return found;
  }

  /** Shape-check a material's authored list and load each one, so a row naming none fails where it is named. */
  public async resolveTags(value: unknown, owner: string): Promise<SensationTag[]> {
    if (!Array.isArray(value)) throw new TypeError(`${owner} must be a list of { type, amount }`);
    const out: SensationTag[] = [];
    for (const [i, raw] of value.entries()) {
      const { type, amount } = (raw ?? {}) as { type?: unknown; amount?: unknown };
      if (typeof type !== 'string' || !SENSATION_PATH_SHAPE.test(type)) {
        throw new TypeError(`${owner}[${i}]: '${String(type)}' is not a sensation path`);
      }
      if (typeof amount !== 'number' || !(amount > 0)) {
        throw new TypeError(`${owner}[${i}] ('${type}') needs a positive amount (g/kg)`);
      }
      await this.ensure(type);
      out.push({ type, amount });
    }
    return out;
  }
}
