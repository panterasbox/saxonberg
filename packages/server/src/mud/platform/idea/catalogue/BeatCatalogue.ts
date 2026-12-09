/**
 * ⭐ The asserted-beat dictionary (tropes D21) — every `beat` document a
 * pack ships (*confess*, *slight*, *honor*). Read by word, on the first
 * `assert` that names one (P7). A key that is a detected beat's is refused:
 * the detected vocabulary is the kernel's, and a pack may not redefine it.
 */
import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import { DETECTED_BEATS } from '../../../lib/narrative/Beat';
import { ASSERTED_BEAT_ROLES, type AssertedBeat } from '../../../lib/narrative/AssertedBeat';

export default class BeatCatalogue extends DocumentCatalogue<AssertedBeat> {
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'beat';

  public parse(data: Record<string, unknown>, path: string): AssertedBeat {
    const key = typeof data.key === 'string' && data.key ? data.key : path.slice(path.lastIndexOf('/') + 1);
    if (Object.prototype.hasOwnProperty.call(DETECTED_BEATS, key)) {
      throw new TypeError(`beat '${path}': '${key}' is a detected beat — the kernel's, not a row's`);
    }
    if (typeof data.description !== 'string' || !data.description) {
      throw new TypeError(`beat '${path}': needs a description (what the speaker says happened)`);
    }
    return Object.freeze({
      key,
      title: typeof data.title === 'string' && data.title ? data.title : key,
      roles: ASSERTED_BEAT_ROLES,
      description: data.description,
    });
  }
}
