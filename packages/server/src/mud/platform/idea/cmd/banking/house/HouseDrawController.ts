/**
 * HouseDrawController — `house draw <amount>` (the flat `draw` verb until
 * controllers-are-io W7 — the operating account is the house's book): the proprietor's take-home, a `draw`
 * leg from the Business account to the proprietor's primary (never
 * silently a wage — the distinct kind is the future tax wedge).
 *
 * The participant gate is structural: the business is resolved **from the
 * actor** (`EmploymentApi.businessOfProprietor` — a non-proprietor
 * resolves null and is refused; no business parameter exists to spoof),
 * keeping banking↔employment imports one-directional (employment →
 * banking only; this controller is the join point). Solvency refusals
 * come from `BankingApi.payDraw` as reasons (C32).
 */

import { HouseControllerBase } from "./HouseControllerBase";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";
import { Currency, BankingApi } from "../../../../../api/banking";
import { EmploymentApi } from "../../../../../api/employment";
import { Refusal } from "../../../../../lib/errors";

const TOPIC = "act.deed";

interface DrawModel extends CommandModel {
  amount: number;
}

export default class HouseDrawController extends HouseControllerBase<DrawModel> {
  async execute(model: DrawModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const business = EmploymentApi.businessOfProprietor(giver) ??
      EmploymentApi.operatorsAt(context.location ?? null).find((h) => h.getBanksAt() === "") ?? null;
    if (business !== null && business.getBanksAt() === "") {
      return this.refuse(context, new Refusal("house-on-coffers", { house: business.label() }));
    }
    const units = Number(model.amount);
    if (!Number.isInteger(units) || units <= 0) {
      return this.refuseDraw(context, "Draw how much? Name a whole amount.", "bad-amount");
    }

    if (!business) {
      return this.refuseDraw(
        context,
        "You don't run a business to draw from.",
        "not-proprietor",
      );
    }
    const giverKey = giver.getIdentityPath() ?? "";
    let account: string;
    try {
      // Custody is the business's authored banksAt (never a default).
      account = await EmploymentApi.operatingAccountOf(business);
    } catch {
      return this.refuseDraw(
        context,
        "The business banks nowhere — author its banksAt.",
        "no-bank",
      );
    }
    const drawn = await BankingApi.payDraw(
      account,
      giverKey,
      BankingApi.money(units),
    );
    if (!drawn.ok) {
      return this.refuseDraw(
        context,
        drawn.reason === "business-short"
          ? "The business can't cover that draw."
          : "The draw can't be paid — do you have an account?",
        "draw-refused",
      );
    }
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`You draw ${BankingApi.money(units).render()} from the business into your own account — the owner's take, on the books as exactly that.`,
      )
      .send();
  }

  /** The deed-topic refusal (the base's `fail` speaks to the shell). */
  private refuseDraw(context: CommandContext, message: string, reason: string): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.compose`${message}`)
      .send();
    context.note({ kind: "controller-rejected", reason, detail: message });
  }
}
