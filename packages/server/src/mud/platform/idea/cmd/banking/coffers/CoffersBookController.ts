/**
 * CoffersBookController — `coffers book`: every line there ever was, when, who,
 * how much, why, and which act it was part of.
 */

import { CoffersControllerBase, type CoffersModel } from "./CoffersControllerBase";
import type { CommandContext } from "../../../../../api/command";
import { BankingApi } from "../../../../../api/banking";
import { DefaultCalendar } from "../../../../../lib/time/DefaultCalendar";
import { Quantity } from "../../../../../lib/quantity";

export default class CoffersBookController extends CoffersControllerBase {
  async execute(_model: CoffersModel, context: CommandContext): Promise<void> {
    const book = await BankingApi.coffersBook(this.here(context), "all");
    if (!book.ok) return this.refuse(context, book);
    const calendar = DefaultCalendar.singleton();
    const lines = CoffersBookController.columns(book.lines).map((columns, i) => {
      const { at, act } = book.lines[i]!;
      const when = calendar.formatDate(Quantity.of(at, "s"));
      return { reason: "coffers-book-line", facts: { ...columns, when, ...(act === "" ? {} : { act }) } };
    });
    return this.sayHolding(context, { ...book, back: { amount: "", for: [] } }, lines);
  }
}
