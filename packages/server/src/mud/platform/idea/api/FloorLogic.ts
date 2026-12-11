// FloorLogic — the hot-reloadable logic singleton behind FloorApi (floor S1).
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';

/**
 * The legislature: bills and their lifecycle, the houses' counts and
 * certification, the elections of the houses' Speakers (floor D1). Its
 * votes are the vote substrate's (`VoteApi.askOwned` and the statics gated
 * to this class), and its records are `bill` and `election` documents.
 *
 * ⚠ Landed empty in W1 (floor D40): the vote substrate's statics are gated
 * to this class, and a gate must name a module that exists
 * (`lint:gates`). Its acts, and `FloorApi` in front of them, are W4's.
 *
 * @internal
 */
export class FloorLogic extends ApiLogic {}
