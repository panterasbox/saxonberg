/**
 * TipController — `tip <amount> [--eft]`.
 *
 * Two routes, never the bar's books. **Cash** (default): drop coin in the
 * tip jar — off every ledger (anonymous, the under-the-counter take), the
 * on-shift bartender collects it later. **EFT** (`--eft`, or the automatic
 * fallback when the patron is short of coin — only then, C46): a direct transfer to the
 * on-shift server's account — recorded income on the *server's* ledger, but
 * the bar's account is untouched (never the bar's P&L). A server who is not a
 * player keeps no account: theirs lands in their ground's coffers. The patron is never
 * blocked from tipping; the cash/EFT choice is the anonymous-vs-recorded
 * story. See docs/subsystems/employment.md § Tips.
 */

import { PerceptionApi } from '../../../../api/perception';
import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { BankingApi } from '../../../../api/banking';
import { Refusal } from '../../../../lib/errors';
import type { Charge } from '../../../../api/banking';
import { EmploymentApi } from '../../../../api/employment';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import TipJar from '../../../thing/TipJar';
import { Currency } from "../../../../lib/banking/Currency";
import { MqlApi } from '../../../../api/mql';
import { StreamApi } from '../../../../api/stream';
import type { Stuff } from '../../../../lib/stuff/Stuff';

const TOPIC = 'act.deed';

interface TipModel extends CommandModel {
  amount: string;
  eft?: boolean;
}

export default class TipController extends CommandController<TipModel> {
  async execute(model: TipModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;

    const units = Number(model.amount);
    if (!Number.isInteger(units) || units <= 0) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`Tip how much? Name a whole amount.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'bad-amount',
        detail: model.amount,
      });
      return;
    }

    // ⭐ Bound by the view, not hunted for here.
    // ⚠ Resolved here, not declared in the view, because a `type: object`
    // arg must name a capability mixin (`lint:arg-kinds`) and this
    // class has none — only `DetailedMixin`, which would offer the verb
    // on every detailed thing. Becomes a declared arg the day it gets one.
    // The nearest tip jar the giver perceives (D23).
    const jar = (PerceptionApi.perceived(
      context.commandGiver,
      MqlApi.resolveMany('~reachable:[class.TipJar]', {
        commandGiver: context.commandGiver,
        scope: '~reachable',
      }).stuff,
    )[0] ?? null) as TipJar | null;

    // Cash route (default): drop coin in the jar — off the books.
    if (!model.eft && jar) {
      const charge: Charge = {
        amount: BankingApi.money(units),
        reason: 'a tip',
        presented: false,
        payeeAccountId: '',
        payeeContainer: jar,
      };
      let dropped = false;
      try {
        await BankingApi.settle(charge, { kind: 'cash' });
        MessageApi.scene(giver)
          .topic(TOPIC)
          // ⭐ The jar it found, by its own name (alpha-places D16): *the
          // Post's tips box*, *the jar FOR THE CREW*.
          .toSelf(Mml.compose`You drop ${BankingApi.money(units).render()} into ${Mml.thing(jar)}.`)
          .toPeers(Mml.compose`${Mml.actor(giver)} drops a tip in the jar.`)
          .send();
        dropped = true;
      } catch (err) {
        // ⭐ Short of coin — and only that — falls through to the EFT tip
        // (the auto-fallback; C46: any failure used to). Anything else the
        // settlement refused is said, by its reason, never its exception text.
        if (!(err instanceof Refusal)) throw err;
        if (err.reason !== 'insufficient-coin') return this.refuse(context, err);
      }
      // The jar's tip goes to whoever is on shift (the bartender collects it).
      if (dropped) return this.tellTheStream(giver, EmploymentApi.tipRecipientFor(giver));
    }

    // EFT route: transfer to the on-shift server's account directly — the
    // "credit-card-receipt" tip. Recorded on the *server's* ledger; the
    // bar's account is never touched.
    const recipient = EmploymentApi.tipRecipientFor(giver);
    if (!recipient) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`There's no one on shift to tip right now.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'no-recipient',
        detail: model.amount,
      });
      return;
    }
    const recipientKey = recipient.getIdentityPath();
    const recipientAccount = recipientKey
      ? await BankingApi.receivingAccountOf(recipientKey)
      : null;
    if (!recipientAccount) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`${Mml.actor(recipient)} has no account to tip into.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'recipient-no-account',
        detail: model.amount,
      });
      return;
    }
    const patronKey = giver.getIdentityPath();
    const patronAccount = patronKey
      ? await BankingApi.primaryAccountIdOf(patronKey)
      : null;
    if (!patronAccount) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You've no account to tip from — try cash.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'no-account',
        detail: model.amount,
      });
      return;
    }
    try {
      await BankingApi.transfer(
        patronAccount,
        recipientAccount,
        BankingApi.money(units),
        'a tip',
        recipientKey ?? undefined,
      );
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You tip ${BankingApi.money(units).render()} to ${Mml.actor(recipient)}.`)
        .toPeers(Mml.compose`${Mml.actor(giver)} tips ${Mml.actor(recipient)}.`)
        .send();
    } catch (err) {
      // The transfer refused (a frozen account, short funds): one sentence,
      // the exception's text kept to the note's detail (C46).
      return this.refuse(
        context,
        TOPIC,
        'The transfer did not go through.',
        'tip-refused',
        err instanceof Error ? err.message : String(err),
      );
    }
    return this.tellTheStream(giver, recipient);
  }

  /**
   * ⭐ Tell the stream a tip was given (broadcast — the tip ruling), after
   * either route: when the one tipped is a host on air, their overlay plays
   * the `tip` alert naming the character who tipped, as the room saw it. Anyone else: nothing.
   */
  private async tellTheStream(giver: Stuff, recipient: Stuff | null): Promise<void> {
    const recipientPlayerId = recipient?.getPlayerId() ?? null;
    if (!recipientPlayerId) return;
    await StreamApi.noteTip({ recipientPlayerId, tipperName: giver.getPresentation() });
  }
}
