/**
 * DamperReadController — bare `damper` / `damper at <fire>`: where the
 * dial stands, in words (over {@link DamperControllerBase}).
 *
 * ⭐ Bare `damper` is a READ, not a refusal: asking where a dial stands
 * is not a mistake. Its own shape (`damper.yaml`), whose fire slot needs
 * its preposition — a bare word after `damper` is a SETTING, and the
 * read shape must never take one (three drive runs found a set that
 * silently became a read when it did).
 */

import type { CommandContext } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { DamperControllerBase, type DamperModel } from './DamperControllerBase';

export default class DamperReadController extends DamperControllerBase {
  execute(model: DamperModel, context: CommandContext): void {
    const burner = this.fireOf(model, context);
    if (!burner) return;
    MessageApi.scene(context.commandGiver)
      .topic('act.deed')
      .toSelf(
        Mml.compose`${Mml.thing(burner)}: ${DamperControllerBase.wordFor(burner.getDamper())}.`,
      )
      .send();
  }
}
