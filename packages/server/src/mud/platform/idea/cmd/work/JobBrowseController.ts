/**
 * JobBrowseController — bare `job` (and `job --origin here`, the backhaul read): the live gigs on this board, each by the board's own number (paths D11), or what wants moving OUT of where you stand. A board kept for one group shows a stranger what it is for, never its gigs (D12).
 */

import type { CommandContext } from "../../../../api/command";
import { ContractApi } from "../../../../api/contract";
import { BankingApi, Money } from "../../../../api/banking";
import { Mml } from "../../../../api/mml";
import { TemplateApi } from "../../../../api/template";
import type { ContractRecord } from "../../../../lib/employment/ContractRecord";
import { JobControllerBase, type JobModel } from "./JobControllerBase";

export default class JobBrowseController extends JobControllerBase {
  async execute(model: JobModel, context: CommandContext): Promise<void> {
    const board = await this.usableBoardOf(model.board, context);
    if (!board) return;
    const giver = context.commandGiver;
    const giverKey = giver.getIdentityPath() ?? "";

    // ⭐ `jobs --origin here` is the BACKHAUL read (D17): a hauler at the
    // far end of a corridor asking what wants moving back. It is a
    // different question from "what hangs on this board" — the return
    // load is posted wherever the shipper is, not where you are standing
    // — so it reads by origin rather than by board.
    const originRaw = (model.origin ?? "").trim();
    if (originRaw) {
      const originPath = await this.place(originRaw, context);
      const back = await ContractApi.openGigsFrom(originPath);
      if (back.length === 0) {
        this.send(
          context,
          Mml.compose`\nNothing wants moving out of ${this.leafOf(originPath)} right now — you would go back empty.\n`,
        );
        return;
      }
      this.send(
        context,
        Mml.compose`\nWanting carriage out of ${this.leafOf(originPath)}:\n${(
          await Promise.all(back.map((gig) => this.describeGig(gig, giverKey, true)))
        ).join("\n")}\n`,
      );
      return;
    }

    const gigs = await ContractApi.openGigsOn(board.getTemplatePath() ?? "");
    if (gigs.length === 0) {
      this.send(
        context,
        Mml.compose`\nThe board is bare — nothing posted right now.\n`,
      );
      return;
    }
    const lines = await Promise.all(gigs.map((gig) => this.describeGig(gig, giverKey)));
    this.send(
      context,
      Mml.compose`\nPosted work:\n${lines.join("\n")}\n`,
    );
  }

  private async describeGig(gig: ContractRecord, giverKey: string, elsewhere = false): Promise<string> {
    // ⭐ The board's own number (paths D11). Read off another board (the
    // backhaul), the number is that board's, so the line names it.
    const on = elsewhere
      ? ` on ${(await TemplateApi.presentationOf(gig.boardPath))?.definite() ?? gig.boardPath}`
      : "";
    const short = `${String(gig.n ?? "?")}${on}`;
    // ⭐ The rows' own names where they resolve (D26c, lens 2); else the
    // leaf phrase, so every gig stays listed and claimable by its number.
    const act = (await gig.namedActPhrase()) ?? gig.actPhrase();
    const mode =
      gig.claimMode === "open-bounty"
        ? "open bounty — reward held in escrow"
        : gig.claimant
          ? gig.claimant === giverKey
            ? "claimed by you — reward held in escrow"
            : "claimed"
          : "exclusive, unclaimed";
    const expiry =
      gig.postingExpiresAt > 0 ? `, lapses at ${gig.postingExpiresAt}` : "";
    if (gig.clause?.condition?.template === "watch") {
      // ⭐⭐ The watch read-out, and it is what REPLACED the `watch` verb.
      // Standing a post has no command — the engine looks — so the hours
      // have to be legible somewhere or a guard cannot tell whether they
      // are earning. This line is that somewhere.
      return (
        `  [${short}] ${act} — ${this.watchProgress(gig)} ` +
        `— ${Money.of(gig.rewardMinor, BankingApi.compactCurrency()).render()} (${mode}${expiry})`
      );
    }
    return `  [${short}] ${act} — ${Money.of(gig.rewardMinor, BankingApi.compactCurrency()).render()} (${mode}${expiry})`;
  }

  /** `3 of 8 hours stood` — game-hours served against the term. */
  private watchProgress(gig: ContractRecord): string {
    const asked = Math.max(0, gig.clause?.condition?.gameHours ?? 0);
    const served = Math.floor((gig.watchedSec ?? 0) / 3600);
    return `${served} of ${asked} hours stood`;
  }
}
