/**
 * MouthfulController — the base `eat` and `drink` share (mind D14): the one
 * sentence table for how a mouthful went down, for this person. Words only,
 * no rule — the liking is the palate's (`Palate.takeMouthful`). Base-only,
 * like `ManualBuildController`: no view names it.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandModel } from '../../../../api/command';

export default abstract class MouthfulController<M extends CommandModel> extends CommandController<M> {
  /** How it went down, for this person. It feeds you either way. */
  protected static wentDownLine(word: string | undefined, hungerHelped: boolean): string {
    switch (word) {
      case 'revolting':
        return hungerHelped ? ' It is revolting, but you are starving and it goes down.' : ' It is revolting.';
      case 'unpleasant':
        return hungerHelped ? ' It is unpleasant, but you are hungry and it goes down.' : ' It is unpleasant.';
      case 'good':
        return ' It goes down well.';
      case 'delicious':
        return ' It is delicious.';
      default:
        return '';
    }
  }
}
