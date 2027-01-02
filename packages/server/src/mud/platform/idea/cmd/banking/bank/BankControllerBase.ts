/**
 * BankControllerBase — what the `bank` subcommands share
 * (controllers-are-io W8, D9: one controller per subcommand over a base
 * per noun; *a transaction with an institution's book is a subcommand of
 * its noun*). The branch's books are the account's, so `open`,
 * `balance`, `statement`, `deposit`, `withdraw`, `transfer`, `borrow` and
 * `book` are each a controller of their own (`Bank<Sub>Controller`); bare
 * `bank` reads the balance (`BankBalanceController`).
 *
 * Holds the one resolution every subcommand starts from — *which bank*
 * (`BankingApi.bankFor`, the Exchange build): a bank named `at <bank>`, else
 * the counter here, else the one bank app on your line — refused when there
 * is none, or when two bank apps leave it open — and the refusal words they
 * share. Cash needs the counter itself (`counterOf`). Accounts resolve
 * by identity + branch context (no number typed); the actor is the
 * context-derived author throughout.
 */

import { BankingControllerBase } from "./BankingControllerBase";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import type { MqlOneResult } from "../../../../../api/mql";
import { BankingApi } from "../../../../../api/banking";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";
import { MixinApi } from "../../../../../api/mixin";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import type { Bank } from "../../../../../lib/banking/Bank";

export const TOPIC = "act.deed";

export interface BankModel extends CommandModel {
  /** `deposit`: the coin stack. */
  coins?: MqlOneResult;
  /** `withdraw` / `transfer` / `borrow`: whole zorkmids, as typed (converted once, via `BankingApi.money`). */
  amount?: string;
  /** `transfer`: who is paid. */
  recipient?: MqlOneResult;
  /** `statement`: how many rows. */
  count?: string;
  /** `borrow --for stock|wages`. */
  for?: string;
  /** `… at <bank>` — which bank, when two of your bank apps could mean it. */
  bank?: string;
}

/** Which bank the verb means, and the counter here when it is at one. */
export interface BankAt {
  bank: string;
  counter: (Stuff & Bank) | null;
}

export abstract class BankControllerBase<
  T extends BankModel = BankModel,
> extends BankingControllerBase<T> {
  async execute(model: T, context: CommandContext): Promise<void> {
    const answer = await BankingApi.bankFor(model.bank, this.counterHere(context));
    if (!answer.ok) return this.refuse(context, answer);
    return this.atBank({ bank: answer.bank, counter: answer.counter }, model, context);
  }

  /** The subcommand's act, for the bank the verb means. */
  protected abstract atBank(
    at: BankAt,
    model: T,
    context: CommandContext,
  ): Promise<void>;

  /** *There's no bank here.* — the `no-bank-here` row words it. */
  protected noBankHere(context: CommandContext): void {
    this.refuse(context, { ok: false, reason: "no-bank-here", facts: {} });
  }

  /**
   * The counter, for an act that needs one (cash across it, opening an
   * account, borrowing, the book) — or *There's no bank here*: a bank's app
   * reads your account from anywhere, and moves no coin.
   */
  protected counterOf(at: BankAt, context: CommandContext): (Stuff & Bank) | null {
    if (at.counter !== null) return at.counter;
    this.noBankHere(context);
    return null;
  }

  /**
   * ⭐ The counter's own voice around this verb's line (alpha-places D15):
   * its `skin.sale` said first, its `skin.served` after the line (the one
   * counter vocabulary, shared with the shops' counters) — an
   * unset key says nothing, and so does a bank reached by its app with no
   * counter in front of you. IO only: the counter's row holds the words.
   */
  protected voiced(at: BankAt, line: Mml): Mml {
    const counter = at.counter;
    if (counter === null || !MixinApi.isAttendant(counter)) return line;
    const lead = counter.getSkin("sale");
    const served = counter.getSkin("served");
    const body = served ? Mml.compose`${line} ${Mml.text(served)}` : line;
    return lead ? Mml.compose`${Mml.text(lead)} ${body}` : body;
  }

  /** The giver's account at this bank, or the `no-account` refusal. */
  protected async accountHere(
    bank: string,
    context: CommandContext,
    sub: string,
  ): Promise<string | null> {
    const accountId = await BankingApi.myAccountAt(bank);
    if (accountId) return accountId;
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.compose`You don't have an account here. Try \`bank open\`.`)
      .send();
    context.note({ kind: "controller-rejected", reason: "no-account", detail: sub });
    return null;
  }

  protected badAmount(context: CommandContext, raw: string | undefined): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.compose`Name a whole amount.`)
      .send();
    context.note({ kind: "controller-rejected", reason: "bad-amount", detail: raw ?? "" });
  }

  /** A refusal the banking logic threw, said and noted. */
  protected declineScene(
    context: CommandContext,
    reason: string,
    err: unknown,
    field?: string,
  ): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.compose`${this.refusalWords(err)}`)
      .send();
    context.note({ kind: "controller-rejected", reason, detail: field ?? "" });
  }
}
