/**
 * CoffersShowController — bare `coffers`: what the ground you stand on holds,
 * today's lines, and the sum of what went out and came straight back.
 */

import { CoffersControllerBase, type CoffersModel } from "./CoffersControllerBase";
import type { CommandContext } from "../../../../../api/command";
import { BankingApi } from "../../../../../api/banking";

export default class CoffersShowController extends CoffersControllerBase {
  async execute(_model: CoffersModel, context: CommandContext): Promise<void> {
    const book = await BankingApi.coffersBook(this.here(context), "today");
    if (!book.ok) return this.refuse(context, book);
    const lines = CoffersShowController.columns(book.lines).map((columns, i) => ({
      reason: "coffers-today",
      facts: { ...columns, ...(i === 0 ? { first: "yes" } : {}) },
    }));
    return this.sayHolding(context, book, lines);
  }
}
