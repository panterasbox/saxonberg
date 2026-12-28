/**
 * BuyController — `buy <thing> [<count>] [--size <size>]`.
 *
 * ⭐ `buy` speaks ONE protocol (`ForSaleMixin`): the thing
 * in front of you that has something for sale. The view binds it; the
 * controller asks it which seller standing here offers the word, hands that
 * seller the whole sale, and says what it returns. Every implementer owns
 * its own sequence and returns its refusals before any money moves:
 *
 *   - **a shop counter** (`Stock`) — a shelf good, settled in full to the
 *     store's house, the demo tax remitted, the buyer **stamped**; or a
 *     priced good its house owns lying in its room (a boat on the shingle),
 *     whose title is **transferred** where she lies;
 *   - **a consignment shelf** — the consignor's ask, the remainder **split**
 *     to them (the store keeps the commission), the title **transferred**;
 *   - **the yard's hull book** — title to a hull on the stocks, named by her
 *     buyer as she is entered in the register.
 *
 * Unlike the bar, a store hands nothing over unless payment clears.
 *
 * ⭐ **The wallet's active account is the principal you trade as**
 * (`ForSale.purchaserOf`): a purchasing holder who ran `wallet use house`
 * buys for the business. No `--for`: the wallet says whom you buy for.
 */

import { CommandController } from "../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../api/command";
import { MixinApi } from "../../../../api/mixin";
import { MessageApi } from "../../../../api/message";
import { Mml } from "../../../../api/mml";
import type { MqlOneResult } from '../../../../api/mql';

const TOPIC = "act.deed";

interface BuyModel extends CommandModel {
  /** Where you are buying from — bound by the view, `from`-addressable. */
  counter?: MqlOneResult;
  thing: string;
  /** `buy flour 2` — how many; the raw word (a positional number binds as text). */
  count?: string | number;
  /** `--size 4` — the size asked for, as typed. */
  size?: string;
}

export default class BuyController extends CommandController<BuyModel> {
  async execute(model: BuyModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    // ⭐ The count (alpha-places D14): a whole number after the good, else
    // the second word of an unquoted name — said as the binder says it
    // (`buy dog loaf` → quote the name), so nothing shipped changes.
    let count = 1;
    if (model.count !== undefined && model.count !== "") {
      const raw = String(model.count);
      if (!/^[1-9]\d*$/.test(raw)) {
        const quoted = `buy "${model.thing} ${raw}"`;
        context.note({ kind: "command-rejected", reason: "bind-failed", detail: quoted, suggestion: quoted });
        return;
      }
      count = Number(raw);
    }
    // ⭐ Bound by the view (`buy.yaml` § counter), not hunted for here.
    const bound = model.counter?.stuff ?? null;
    if (bound === null || !MixinApi.isForSale(bound)) {
      MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`There's nothing to buy here.`).send();
      context.note({ kind: "empty-result", field: "thing", query: model.thing });
      return;
    }
    // ⭐ No seller NAMED (the slot took its default — a fact the binding
    // carries, naming overhaul D-C7), and the one the default bound does not
    // offer the word: ask the others standing here. A NAMED seller is asked
    // alone, and its refusal names it (`buy rope at <first>`).
    const named = model.counter?.defaulted !== true;
    const seller = named ? bound : bound.sellerFor(model.thing);
    // ⭐ The command's own Interactive: a script never prompts (D23).
    const interactive = context.interactive;
    const out = await seller.sell({
      buyer: giver,
      word: model.thing,
      count,
      ...(model.size ? { size: String(model.size) } : {}),
      ask: interactive ? (question: string) => interactive.promptText(question) : null,
    });
    if (out.ok) {
      MessageApi.scene(giver).topic(TOPIC).toSelf(out.self).toPeers(out.peers).send();
      return;
    }
    MessageApi.scene(giver).topic(TOPIC).toSelf(out.line).send();
    context.note(out.note);
  }
}
