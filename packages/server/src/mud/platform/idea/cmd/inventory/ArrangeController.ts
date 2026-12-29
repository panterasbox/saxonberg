/**
 * ArrangeController — `arrange <table> [for <n>] [as <setting>] [with <pieces>]`:
 * places laid from what is about (food-and-drink D62).
 *
 * ⭐ Dumb: which setting is the catalogue's to say, what can be laid and with
 * whose things is the setting's, and a refusal's words are its reason's row.
 * This says how many places, and what they were short of.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlManyResult, MqlOneResult } from '../../../../api/mql';
import { CraftingApi } from '../../../../api/crafting';
import { GrammarApi } from '../../../../api/grammar';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';

const TOPIC = 'act.deed';

interface ArrangeModel extends CommandModel {
  table: MqlOneResult;
  places?: number;
  setting?: string;
  /** The pieces to lay before any others. */
  pieces?: MqlManyResult[];
}

export default class ArrangeController extends CommandController<ArrangeModel> {
  async execute(model: ArrangeModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const table = model.table.stuff;
    if (table === null) {
      MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`You don't see any '${model.table.raw}' here.`).send();
      context.note({ kind: 'empty-result', field: 'table', query: model.table.raw });
      return;
    }
    const chosen = await CraftingApi.placeSettings().settingFor(table, model.setting);
    if (!chosen.ok) return this.refuse(context, chosen);
    const laid = chosen.setting.lay(table, giver, model.places, this.namesListed(model.pieces));
    if (!laid.ok) return this.refuse(context, laid);
    const places = `${GrammarApi.inWords(laid.places)} place${laid.places === 1 ? '' : 's'}`;
    const purpose = laid.occasion ? ` for ${laid.occasion}` : '';
    const missing = laid.short.map(({ piece, count }) =>
      count === 1 ? `${GrammarApi.articleFor(piece)} ${piece}` : `${GrammarApi.inWords(count)} ${GrammarApi.pluralWord(piece)}`,
    );
    const short = missing.length > 0 ? ` You're ${GrammarApi.joinList(missing, { serial: false })} short.` : '';
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You lay ${places}${purpose}.${short}`)
      .toPeers(Mml.compose`${Mml.actor(giver)} lays the ${chosen.setting.nameOf(table)}.`)
      .send();
  }
}
