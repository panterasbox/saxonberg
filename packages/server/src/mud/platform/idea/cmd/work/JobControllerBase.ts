/**
 * JobControllerBase — what the `job` subcommands share (controllers-are-io
 * W7, D9: one controller per subcommand over a base per noun; *a
 * transaction with an institution's book is a subcommand of its noun*).
 *
 * The job board's book and the applicant's side of a house's roster are
 * one noun: bare `job` browses (`JobBrowseController`), `post` / `claim` /
 * `complete` / `abandon` work the board, `apply` / `quit` are the
 * applicant's half of the roster `house appoint` / `house dismiss` write,
 * and `fulfill` logs a delivery at the drop.
 *
 * ⭐ The board is an ARGUMENT (`board`, `on <board>`, defaulting to the one
 * in reach), bound by the view and never hunted for here —
 * {@link JobControllerBase.boardOf} reads it and refuses when there is none. Every actor is context-derived inside the gated logic; the
 * controllers pass no principal. ⭐ A gig is named by **the board's own
 * number** (`job claim 3 on the depot board` — paths D11): its paper lies
 * at `<board>/gigs/<n>`.
 */

import { CommandController } from "../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../api/command";
import { MessageApi } from "../../../../api/message";
import { AddressApi } from "../../../../api/address";
import type { MqlOneResult } from "../../../../api/mql";
import { Mml } from "../../../../api/mml";
import { ContractApi } from "../../../../api/contract";
import { Refusal } from "../../../../lib/errors";
import JobBoard from "../../../thing/JobBoard";

export const TOPIC = "act.deed";

export interface JobModel extends CommandModel {
  /**
   * `post`: the condition PHRASE — `deliver <thing> to <place>` or
   * `supply <n> <kind> to <place>`. Greedy up to `for`, parsed here
   * against the closed template vocabulary.
   */
  condition?: string;
  /** `post`: the reward, whole zorkmids (a string arg; coerced and converted here). */
  reward?: string;
  /** `post`: where the work STARTS (name reachable-first, else a path). */
  from?: string;
  bounty?: boolean;
  business?: boolean;
  expires?: number;
  /**
   * ⭐ browse: list gigs whose ORIGIN is here rather than what hangs on
   * this board — the backhaul (D17). `here` is the only value that means
   * anything today; anything else is read as a place name.
   */
  origin?: string;
  /** `claim`/`complete`/`abandon`: the gig's number on its board. */
  id?: string;
  /** The board the gig hangs on — bound by the view (`on <board>`). */
  board?: MqlOneResult;
}

export abstract class JobControllerBase<
  T extends CommandModel = JobModel,
> extends CommandController<T> {
  /**
   * The bound board, or a `no-board` refusal when the view's default found
   * none in reach. The KIND is the view's (`requires: class:JobBoard`); the
   * `instanceof` here narrows the type.
   */
  protected boardOf(
    board: MqlOneResult | undefined,
    context: CommandContext,
  ): JobBoard | null {
    const stuff = board?.stuff ?? null;
    if (stuff instanceof JobBoard) return stuff;
    this.fail(context, "There's no job board here.", "no-board");
    return null;
  }

  /**
   * ⭐ The bound board, when the giver may use it (paths D12): a board kept
   * for one group answers anybody else with what it is for — never its
   * gigs.
   */
  protected async usableBoardOf(
    board: MqlOneResult | undefined,
    context: CommandContext,
  ): Promise<JobBoard | null> {
    const found = this.boardOf(board, context);
    if (!found) return null;
    if (await found.canUse(context.commandGiver)) return found;
    this.refuse(context, await found.useRefusal());
    return null;
  }

  /**
   * The gig the giver names on this board, by **the board's own number**
   * (paths D11), as its contract id; a bare one falls back to the giver's
   * single active claim here.
   */
  protected async resolveGigId(
    model: JobModel,
    context: CommandContext,
    board: JobBoard,
    verb: string,
  ): Promise<string | null> {
    const raw = String(model.id ?? "").trim();
    // ⭐ A gig's paper path names it on ANY board (`<board>/gigs/<n>`) — how
    // a carter turns in, at the drop, work posted on a board elsewhere.
    const named = /^(\/.+)\/gigs\/(\d+)$/.exec(raw);
    const gigs = await ContractApi.openGigsOn(named?.[1] ?? board.getTemplatePath() ?? "");
    if (raw) {
      const n = Number(named?.[2] ?? raw);
      const hit = Number.isInteger(n) ? gigs.find((g) => g.n === n) : undefined;
      if (hit) return hit.contractId;
      this.refuse(context, new Refusal("job-no-such-gig", { n: raw, board }));
      return null;
    }
    const giverKey = context.commandGiver.getIdentityPath() ?? "";
    const mine = gigs.filter((g) => g.claimant === giverKey);
    if (mine.length === 1) return mine[0]?.contractId ?? null;
    this.fail(
      context,
      mine.length === 0
        ? `You hold no claim here — name the gig to ${verb}.`
        : `You hold several claims here — name the gig to ${verb}.`,
      mine.length === 0 ? "no-claim" : "ambiguous-claim",
    );
    return null;
  }

  /**
   * A place the player named, as a durable path — ⭐ the ONE ladder, on
   * `AddressApi`. It used to be a private copy here that knew only
   * `here`, reachable and a path; `ship` grew a second, different copy,
   * and the two drifted until one of them could not name a remote
   * destination at all.
   */
  protected place(raw: string, context: CommandContext): Promise<string> {
    return AddressApi.resolvePlace(
      raw,
      context.commandGiver,
      context.location?.getTemplatePath() ?? "",
    );
  }

  /** The last path segment, for prose ("/world/lounge/place/bar" → "bar"). */
  protected leafOf(path: string): string {
    const leaf = path.split("/").filter(Boolean).pop();
    return leaf ?? "somewhere";
  }

  protected send(context: CommandContext, body: Mml): void {
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(body).send();
  }

  protected fail(context: CommandContext, message: string, reason: string): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.compose`${message}`)
      .send();
    context.note({ kind: "controller-rejected", reason, detail: message });
  }
}
