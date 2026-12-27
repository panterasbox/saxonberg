/**
 * PalateRecord — what a body with no record of its own has learned to like,
 * kept so that a restart does not make it a stranger to its own supper.
 *
 * One document per body, keyed by its identity path. Only a singleton `Cast`
 * has one: a player's palate rides the player's own record, and an `Extra`
 * learns for as long as it exists. The live palate leads; its one writer is the
 * body itself (`PalateMixin`), so a whole-document replace races nobody. A few
 * kilobytes at the most, by the palate's own caps.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
import type { Exposure } from './Palate';

export default class PalateRecord extends Document {
  static collectionName = Collections.Palates;
  static fieldMeta: FieldMeta = {
    owner: { persistent: true },
    exposures: { persistent: true },
    aversions: { persistent: true },
    childhood: { persistent: true },
  };

  /** The body's identity path. */
  owner = '';
  exposures: Record<string, Exposure> = {};
  aversions: Record<string, number> = {};
  childhood: Record<string, Exposure> = {};
}
