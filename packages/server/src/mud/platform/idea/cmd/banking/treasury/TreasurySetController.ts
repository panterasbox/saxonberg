/**
 * TreasurySetController — `treasury set <row> <value> [--at <place>]` — the
 * Minister of Finance's dials: taxes, levies, the fisc's grants and advances
 * (Tier C), on the record (wizard-axis D11); with `--at`, a place's own value
 * of a legal parameter, within the bound its clause declares (paths W9)
 * (over {@link BankingControllerBase}).
 */

import { BankingControllerBase } from "../bank/BankingControllerBase";
import type { CommandContext, CommandModel } from "../../../../../api/command";

interface TreasurySetModel extends CommandModel {
  row?: string;
  value?: string;
  at?: string;
}

export default class TreasurySetController extends BankingControllerBase<TreasurySetModel> {
  async execute(model: TreasurySetModel, context: CommandContext): Promise<void> {
    if (model.at !== undefined && model.at.trim() !== "") {
      return this.setSeatDialAt(context, model.row, model.value, model.at, "minister-of-finance");
    }
    return this.setSeatDial(context, model.row, model.value, "minister-of-finance");
  }
}
