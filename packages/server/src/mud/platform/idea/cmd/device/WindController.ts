/**
 * WindController — `wind <thing>`.
 *
 * Winds something in reach full again, so that it goes: a watch, a clock,
 * whatever runs down until it is wound. `WindableMixin` (lib/time) offers the
 * verb, and the controller narrows its target on the same mixin.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MqlApi, type MqlOneResult } from '../../../../api/mql';
import { MixinApi } from '../../../../api/mixin';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { Windable } from '../../../../lib/time/Windable';

interface WindModel extends CommandModel {
  target?: MqlOneResult;
}

export default class WindController extends CommandController<WindModel> {
  execute(model: WindModel, ctx: CommandContext): void {
    const { commandGiver } = ctx;
    const target = model.target;
    if (target === undefined) {
      MessageApi.scene(commandGiver)
        .topic('act.deed')
        .toSelf(Mml.compose`Wind what?`)
        .send();
      ctx.note({
        kind: 'controller-rejected',
        reason: 'missing-target',
        detail: 'wind what?',
      });
      return;
    }
    if (target.stuff === null) {
      MessageApi.scene(commandGiver)
        .topic('act.deed')
        .toSelf(Mml.compose`You don't see any '${target.raw}' here.`)
        .send();
      ctx.note({
        kind: 'empty-result',
        field: 'target',
        query: target.raw,
      });
      return;
    }

    const wound = MqlApi.effectiveTarget(
      target,
      (s): s is Stuff & Windable => MixinApi.isWindable(s),
    );
    if (!wound) {
      MessageApi.scene(commandGiver)
        .topic('act.deed')
        .toSelf(Mml.compose`You can't wind that.`)
        .send();
      ctx.note({
        kind: 'controller-rejected',
        reason: 'not-windable',
        detail: "can't wind that",
      });
      return;
    }

    wound.wind();

    MessageApi.scene(commandGiver)
      .topic('act.deed')
      .toSelf(
        Mml.compose`You wind ${Mml.thing(wound)}; the mainspring tightens with a soft ratchet.`,
      )
      .toPeers(
        Mml.compose`${Mml.actor(commandGiver)} winds ${Mml.thing(wound)}.`,
      )
      .send();
  }
}
