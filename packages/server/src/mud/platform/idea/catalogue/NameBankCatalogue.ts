/**
 * NameBankCatalogue — the singleton that serves the `name-bank` documents
 * (a pack's `name-banks/` folder; the canonical ones one folder per
 * culture, `/culture/<people>/name-banks/`), reached as
 * `CultureApi.nameBanks()`. What a bank IS: `lib/culture/NameBank.ts`.
 *
 * ⭐ A bank is named by its path — a culture's `naming.bank` — and read the
 * first time something `ensure`s it, then kept; an edit's go-live forgets
 * it, so a CMS change reaches the next char-gen suggestion (the traits
 * slate's rule: a reader with a private cache must be the kind's
 * catalogue).
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { NameBank } from '../../../lib/culture/NameBank';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

export default class NameBankCatalogue extends DocumentCatalogue<NameBank> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'name-bank';

  /** Read one bank's data — the installer's and a save's check; throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): NameBank {
    return new NameBank(data, path);
  }
}
