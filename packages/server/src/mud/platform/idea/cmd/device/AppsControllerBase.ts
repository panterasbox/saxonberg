/**
 * AppsControllerBase — the shared half of the `apps` verb (the Exchange
 * build): the person's line, when it reaches them, and the one way a line
 * is said.
 *
 * `apps` is the person's verb (`HasLineMixin`): their apps live on their
 * line, never on a device. Managing them needs a carrier that shows the
 * line to its bearer — a refusal otherwise names the carrier and the fix.
 * The line decides everything after that; these controllers render.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MixinApi } from '../../../../api/mixin';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { HasLine } from '../../../../lib/augmentation/HasLine';

export interface AppsModel extends CommandModel {
  app?: string;
  /** `apps install --yes`: buy without the price question. */
  yes?: boolean;
}

export abstract class AppsControllerBase extends CommandController<AppsModel> {
  /** The actor's line when it reaches them, or `null` (already said why). */
  protected lineFor(context: CommandContext): (Stuff & HasLine) | null {
    const giver = context.commandGiver;
    if (!MixinApi.isHasLine(giver)) {
      this.refuse(context, { ok: false, reason: 'aether-none', facts: {} });
      return null;
    }
    const reach = giver.lineReach(null);
    const why = reach.refusal('Your apps');
    if (why !== null) {
      this.refuse(context, why);
      return null;
    }
    return giver;
  }

  /** *Your line, through your Hollis Pal* — the heading `apps` prints. */
  protected heading(context: CommandContext): string {
    const giver = context.commandGiver;
    if (!MixinApi.isHasLine(giver)) return 'Your line';
    const through = giver.lineReach(null).throughPhrase(giver);
    return through ? `Your line, ${through}` : 'Your line';
  }

  /** Say a line to the actor (a refusal is passed on; its row words it). */
  protected say(context: CommandContext, line: string): void {
    MessageApi.scene(context.commandGiver)
      .topic('act.deed')
      .toSelf(Mml.fromMarkup(`\n${line}\n`))
      .send();
  }
}
