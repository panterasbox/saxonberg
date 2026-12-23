/**
 * CultureCatalogue — the singleton that serves the `culture` documents
 * (any pack's `cultures/` folder, at any depth — the canonical ones under
 * `/culture/<people>/cultures/`), reached as `CultureApi.cultures()`. What a
 * culture IS: `lib/culture/Culture.ts`.
 *
 * ⭐ A culture is named by its path and read the first time a reference
 * names it (an upbringing, a language's `culture:`), then kept — and
 * forgotten by an edit's go-live, so a CMS change reaches the next read.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { Culture } from '../../../lib/culture/Culture';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

export default class CultureCatalogue extends DocumentCatalogue<Culture> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'culture';

  /** Read one culture's data — the installer's and a save's check; throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Culture {
    return new Culture(data, path);
  }
}
