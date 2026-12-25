/**
 * CultureApi — the door to the peoples' reference rows: cultures, the
 * languages they speak, the scripts they write and the names they give.
 *
 * ⭐ Doors only (culture-language plan § Api statics): each static returns
 * its kind's catalogue, and every computation lives on the catalogue or on
 * the value it serves (`Culture.hasClaim`, `Language.fits`). There is no
 * logic singleton; a computation that needs one adds
 * `platform/idea/api/CultureLogic.ts`, never a static with a body.
 *
 * ⭐ Each door is `Public` on purpose: a catalogued kind is readable
 * whatever its path's readers (document-store.md § The read gate), and
 * what a door returns is a culture, language or script an author shipped
 * or saved as reference data — none carries a person. A name bank is a
 * culture's names, not anyone's.
 *
 * ⛔ The no-degree rule: nothing reads a PERSON's culture through here
 * past the defaults given at creation (`lint:no-degree`).
 */

import { StuffApi } from './stuff';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import CultureCatalogue from '../platform/idea/catalogue/CultureCatalogue';
import LanguageCatalogue from '../platform/idea/catalogue/LanguageCatalogue';
import ScriptCatalogue from '../platform/idea/catalogue/ScriptCatalogue';
import NameBankCatalogue from '../platform/idea/catalogue/NameBankCatalogue';

/** Where the three catalogues are served. */
const CULTURE_CATALOGUE = '/platform/idea/catalogue/CultureCatalogue';
const LANGUAGE_CATALOGUE = '/platform/idea/catalogue/LanguageCatalogue';
const SCRIPT_CATALOGUE = '/platform/idea/catalogue/ScriptCatalogue';
const NAME_BANK_CATALOGUE = '/platform/idea/catalogue/NameBankCatalogue';

export class CultureApi {
  /** ⭐ The cultures (`culture` documents), served by {@link CultureCatalogue}. */
  @CallSecurity(SecurityPolicies.Public)
  static cultures(): CultureCatalogue {
    return StuffApi.singletonSync(CULTURE_CATALOGUE, () => new CultureCatalogue());
  }

  /** ⭐ The languages (`language` documents), found by path or by handle (`byWord('hold')`). */
  @CallSecurity(SecurityPolicies.Public)
  static languages(): LanguageCatalogue {
    return StuffApi.singletonSync(LANGUAGE_CATALOGUE, () => new LanguageCatalogue());
  }

  /** ⭐ The scripts (`script` documents), served by {@link ScriptCatalogue}. */
  @CallSecurity(SecurityPolicies.Public)
  static scripts(): ScriptCatalogue {
    return StuffApi.singletonSync(SCRIPT_CATALOGUE, () => new ScriptCatalogue());
  }

  /**
   * ⭐ The name banks (`name-bank` documents), served by
   * {@link NameBankCatalogue}: a culture's tiered names, read by the path
   * its `naming.bank` names (names follow culture, never species — D2).
   * Moved here from `SpeciesApi`, and gated by the move.
   */
  @CallSecurity(SecurityPolicies.Public)
  static nameBanks(): NameBankCatalogue {
    return StuffApi.singletonSync(NAME_BANK_CATALOGUE, () => new NameBankCatalogue());
  }
}

SecurityApi.decorateApiClass(CultureApi);
