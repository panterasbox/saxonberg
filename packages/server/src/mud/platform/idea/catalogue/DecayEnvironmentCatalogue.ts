/**
 * DecayEnvironmentCatalogue — the singleton that serves the
 * `decay-environment` documents (a peat bog, salt water, a dry shelter;
 * any pack's `content/decay-environments/`), reached as
 * `MaterialApi.decayEnvironments()`. What an environment IS:
 * `lib/material/DecayEnvironment.ts`.
 *
 * ⭐ Named by path and loaded on use (decomposition D5): a row's
 * `history:` names each stay's environment, and the seed awaits
 * `ensure(path)` for it at mint. No roster, no boot entry.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { DecayEnvironment } from '../../../lib/material/DecayEnvironment';

export default class DecayEnvironmentCatalogue extends DocumentCatalogue<DecayEnvironment> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'decay-environment';

  /** Validate an environment's data at `path` (the installer's validator too). */
  public parse(data: Record<string, unknown>, path: string): DecayEnvironment {
    const word = path.slice(path.lastIndexOf('/') + 1);
    return new DecayEnvironment(
      path,
      typeof data.name === 'string' && data.name ? data.name : word,
      typeof data.description === 'string' ? data.description : '',
      this.within(data, 'wetness', path, 0, 1),
      this.within(data, 'oxygen', path, 0, 1),
      this.within(data, 'sky', path, 0, 1),
      this.within(data, 'pH', path, 0, 14),
      this.within(data, 'salinityPpt', path, 0, 400),
      this.within(data, 'temperatureC', path, -90, 100),
    );
  }

  /** A finite number in a range, or a throw naming the document and the field. */
  private within(data: Record<string, unknown>, field: string, path: string, lo: number, hi: number): number {
    const v = data[field];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) {
      throw new Error(`decay environment '${path}': ${field} must be a number from ${lo} to ${hi}`);
    }
    return v;
  }
}
