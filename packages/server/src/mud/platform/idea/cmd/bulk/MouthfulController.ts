/**
 * MouthfulController — the base `eat` and `drink` share (mind D14): the one
 * sentence table for how a mouthful went down, for this person. Words only,
 * no rule — the liking is the palate's (`Palate.takeMouthful`). Base-only,
 * like `ManualBuildController`: no view names it.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandModel } from '../../../../api/command';
import { GrammarApi } from '../../../../api/grammar';
import type { Savor } from '../../../../lib/perception/Flavor';

export default abstract class MouthfulController<M extends CommandModel> extends CommandController<M> {
  /**
   * What was in the cup, after *the*: a dish's words and a drink's may bring an
   * article of their own (*a crystal-clear martini*), and this one takes its place.
   */
  protected static theDrink(appearance: string): string {
    return `the ${GrammarApi.withoutArticle(appearance) || 'drink'}`;
  }

  /** What it tastes of, to somebody taking their time over it. */
  protected static tastesLine(savor: Savor | undefined): string {
    if (savor === undefined || savor.sore) return '';
    const tastes = savor.tastePhrases();
    return tastes.length > 0 ? `It tastes ${GrammarApi.joinList(tastes)}.` : 'It tastes of very little.';
  }

  /** How it went down, for this person. It feeds you either way. */
  protected static wentDownLine(savor: Savor | undefined, hungerHelped: boolean): string {
    if (savor?.sore) return ' Your tongue is too sore to taste much.';
    switch (savor?.liking.word) {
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
