/**
 * Vessel — the generic concrete container.
 *
 * `lib/stuff/Vessel` is substrate with subclasses (`BankCounter`,
 * `ConsignmentShelf`, `Cart`, `Pack`, `Stock`, `ExitableVessel`) —
 * inheritance is overwhelmingly its job. The rows that clone it raw — the
 * bag of holding and the hay ricks — name this class.
 *
 * ⭐ Staged (thing-rows W4): a row can say what it starts holding (a
 * venue's rick is born with last summer's hay). The farming trade's `Rick`
 * was `StagedMixin(Vessel)` for that alone.
 *
 * See CLAUDE.md § Instanceable Lives in `platform/<branch>/`.
 */

import { Vessel as VesselBase } from '../../lib/stuff/Vessel';
import { StagedMixin } from '../../lib/stuff/Staged';

export default class Vessel extends StagedMixin(VesselBase) {}
