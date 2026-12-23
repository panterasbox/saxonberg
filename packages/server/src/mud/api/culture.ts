/**
 * CultureApi — the door to the peoples' reference rows: cultures, the
 * languages they speak and the scripts they write.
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
 * or saved as reference data — none carries a person.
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

/** Where the three catalogues are served. */
const CULTURE_CATALOGUE = '/platform/idea/catalogue/CultureCatalogue';
const LANGUAGE_CATALOGUE = '/platform/idea/catalogue/LanguageCatalogue';
const SCRIPT_CATALOGUE = '/platform/idea/catalogue/ScriptCatalogue';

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
}

SecurityApi.decorateApiClass(CultureApi);
