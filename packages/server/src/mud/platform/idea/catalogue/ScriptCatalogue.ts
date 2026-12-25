/**
 * ScriptCatalogue — the singleton that serves the `script` documents (the
 * platform's braille and cipher at `/platform/scripts/`, a culture's own
 * under `/culture/<people>/scripts/`), reached as `CultureApi.scripts()`.
 * What a script IS: `lib/culture/Script.ts`.
 *
 * ⭐ A script is named by its path and read the first time a mark names
 * it, then kept — and forgotten by an edit's go-live.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { Script } from '../../../lib/culture/Script';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

export default class ScriptCatalogue extends DocumentCatalogue<Script> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'script';

  /** Read one script's data; throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Script {
    return new Script(data, path);
  }
}
