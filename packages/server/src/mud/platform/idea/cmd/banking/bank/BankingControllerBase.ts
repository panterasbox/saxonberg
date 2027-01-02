/**
 * BankingControllerBase — shared resolution helpers for the banking verbs.
 *
 * The dispatch-on-subcommand controllers (`bank` / `wallet` / `tab` /
 * `reserve` / `house`) and the flat `pay` verb all extend this. Resolving
 * the present bank / venue / bartender is the "agent performs, venue owns
 * the state" pattern (the `Menu`/crafting precedent).
 */

import { CommandController } from "../../../../../lib/command/CommandController";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import { MqlApi } from "../../../../../api/mql";
import { MixinApi } from "../../../../../api/mixin";
import { StuffApi } from "../../../../../api/stuff";
import { BankingApi } from "../../../../../api/banking";
import { EmploymentApi } from "../../../../../api/employment";
import { PlayerApi } from "../../../../../api/player";
import type { Business } from "../../../../../api/employment";
import type { Stuff } from "../../../../../lib/stuff/Stuff";
import type { Bank } from "../../../../../lib/banking/Bank";
import { AppApi } from "../../../../../api/app";
import { AppSettingKeys } from "../../../../../lib/config/AppSettings";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";
import { AddressApi } from "../../../../../api/address";
import { CommandApi } from "../../../../../api/command";

export abstract class BankingControllerBase<
  T extends CommandModel = CommandModel,
> extends CommandController<T> {
  /**
   * MQL enumeration of the room's occupants (the `peers` seed) — the shared
   * candidate pool the capability filters below run over, in place of a
   * hand-rolled containment scan.
   */
  private peers(context: CommandContext): Stuff[] {
    return MqlApi.resolveMany("~peers", {
      commandGiver: context.commandGiver,
      scope: "~reachable",
    }).stuff;
  }

  /**
   * A refusal from the banking logic, in the player's words: the logic tags
   * its errors with the method that threw (`BankingLogic.withdraw: …`) for
   * the log, and that tag is not for the counter (the water-supply walk
   * read "BankingLogic.withdraw: the branch can't cover …").
   */
  protected refusalWords(err: unknown): string {
    const raw = err instanceof Error ? err.message : String(err);
    const bare = raw.replace(/^[A-Z][A-Za-z]*(Logic|Api)\.[a-zA-Z]+: /, '');
    return bare.charAt(0).toUpperCase() + bare.slice(1);
  }

  /**
   * ⭐ **A seat sets its own dials, on the record** (wizard-axis D11). The
   * one write path for a Tier C settings key: `treasury set` (the Minister
   * of Finance) and `reserve set` (the Governor) both land here. Whose row
   * it is (Tier C: its office; the Governor's `reserve.*` Schedule rows)
   * and whether the giver holds the seat are `AppApi.setSetting`'s refusals
   * (`wrong-seat` naming who does set it, `not-seated`). On success the
   * write records the change as the officer's DEED — *"As Minister of
   * Finance, set `banking.salesTaxRate` to 0.1; it was 0.08."* — readable
   * with `chronicle` (`AppLogic.setSetting`'s, money-sweep D7, so a
   * `config set reserve.*` is on the record too).
   */
  protected async setSeatDial(
    context: CommandContext,
    rowIn: string | undefined,
    valueIn: string | undefined,
    seat: string,
  ): Promise<void> {
    const giver = context.commandGiver;
    const row = (rowIn ?? "").trim();
    const value = (valueIn ?? "").trim();
    const tell = (text: string): void => {
      MessageApi.scene(giver).topic("act.deed").toSelf(Mml.text(text)).send();
    };
    const known = (Object.values(AppSettingKeys) as string[]).includes(row);
    if (!known) {
      tell(`No such row in the Schedule: \`${row}\`.`);
      context.note({ kind: "controller-rejected", reason: "unknown-row", detail: row });
      return;
    }
    if (!value) {
      tell("Set it to what?");
      context.note({ kind: "controller-rejected", reason: "bad-value", detail: row });
      return;
    }
    // Whose row it is and whether the giver holds the seat are the write's
    // own rules (AppLogic.setSetting, controller-liquidity D9).
    const wrote = await AppApi.setSetting(row, value, seat);
    // A row the law sets and delegates to no seat is the law's (standing
    // plan D3): refused naming the provision, as `config` refuses it.
    if (!wrote.ok && (wrote.reason === "set-by-law" || wrote.reason === "law-range")) return this.refuse(context, wrote);
    if (!wrote.ok) {
      const detail =
        wrote.reason === "wrong-seat"
          ? `\`${row}\` is not this seat's to set: ${wrote.whoSets}.`
          : "You do not hold this seat.";
      tell(detail);
      context.note({ kind: "controller-rejected", reason: wrote.reason, detail });
      return;
    }
    const before = wrote.before;
    tell(`The Schedule now reads \`${row} = ${value}\` (was \`${before || "unset"}\`). On the record.`);
  }

  /**
   * ⭐ **A seat sets a place's own value** (paths W9, D13): `treasury set
   * <row> <value> --at <place>`. The place word is the one ladder
   * (`AddressApi.resolvePlace` — a locality's name or address, `here`, a
   * path); the seat, the place, the ground and the clause's bound are the
   * write's own checks (`AppApi.setAt`), each refusal its reason row.
   */
  protected async setSeatDialAt(
    context: CommandContext,
    rowIn: string | undefined,
    valueIn: string | undefined,
    at: string,
    seat: string,
  ): Promise<void> {
    const giver = context.commandGiver;
    const row = (rowIn ?? "").trim();
    const value = (valueIn ?? "").trim();
    const place = await AddressApi.resolvePlace(at, giver, context.location?.getTemplatePath() ?? "");
    const wrote = await AppApi.setAt(row, place || at.trim(), value, seat);
    if (!wrote.ok) return this.refuse(context, wrote);
    const line = await CommandApi.wordReason("local-law-set", wrote.said);
    if (line !== null) MessageApi.scene(giver).topic(line.topic).toSelf(line.line).send();
  }

  /** The affording bank counter, else the BankMixin host present in the room. */
  /**
   * Who or what a fiscal act names — `reserve override … to <target>`,
   * `treasury appropriate … to <target>`: the ground stood on (`here`), an
   * online member by name, else a business or organization by its template
   * path (followed at the act — load on use) or by keyword among the live
   * ones (`EmploymentApi.resolveOrganization`), else ground by its path.
   * Returns the key money is sent to: a person's or a house's, or the
   * ground's own path (`BankingApi.receivingAccountOf` reads either).
   */
  protected static async resolvePayee(asked: string, context: CommandContext): Promise<{ key: string; label: string } | null> {
    const want = asked.trim();
    if (!want) return null;
    if (want.toLowerCase() === "here") {
      const here = context.location?.getTemplatePath() ?? "";
      return here ? { key: here, label: want } : null;
    }
    const avatar = PlayerApi.findAvatarByName(want);
    if (avatar) {
      return { key: avatar.getIdentityPath() ?? "", label: avatar.getName() ?? want };
    }
    const org = await EmploymentApi.resolveOrganization(want);
    if (org) {
      const key =
        (org as { getAccountPath?: () => string }).getAccountPath?.() ??
        org.getTemplatePath() ??
        "";
      return key ? { key, label: MixinApi.isOrganization(org) ? org.label() : org.getPresentation() } : null;
    }
    return want.startsWith("/") ? { key: want, label: want } : null;
  }

  /**
   * Credit the `finance` Discipline for an act that exercises it —
   * borrowing (granted or refused: the refusal is the lesson), reading a
   * book, naming a beneficiary (economic bootstrap D21). On the giver,
   * narrowed by `isAdvancing`; the row is `Discipline/knowledge/finance`.
   */
  protected creditFinance(giver: Stuff): void {
    if (!MixinApi.isAdvancing(giver)) return;
    void giver.creditDeed({ discipline: "finance", difficulty: "easy", outcome: "success" });
  }

  /** The bank counter here — the affording counter, else one in the room — or `null`. */
  protected counterHere(context: CommandContext): (Stuff & Bank) | null {
    const source = context.commandSource as Stuff | undefined;
    if (source && MixinApi.isBank(source)) return source;
    // MQL enumerates; `isBank` is the interim capability filter (a future
    // MQL type/mixin predicate subsumes it).
    return (
      this.peers(context).find((s): s is Stuff & Bank =>
        MixinApi.isBank(s),
      ) ?? null
    );
  }


  /**
   * ⭐ The house the giver acts for: the Business operating **here** when
   * the giver holds a position there or proprietors it, else the single
   * one they buy for, else null. Authority is the seat's — a position
   * held or the proprietorship — never the wizard axis and never a carried
   * screen.
   */
  protected async resolveHouse(
    context: CommandContext,
  ): Promise<(Stuff & Business) | null> {
    const giver = context.commandGiver;
    // ⭐ The wallet's choice first: `wallet use house` linked a house's
    // operating account into the giver's credential, and that is the house
    // they act for now — a teller who also keeps a stall borrows for the
    // stall at the bank counter she works. Then the house operating here.
    const active = BankingApi.activeCredential()?.getActiveAccount() ?? null;
    if (active) {
      const ownerKey = await BankingApi.ownerKeyOf(active);
      const live = ownerKey && ownerKey !== giver.getIdentityPath() ? StuffApi.findByTemplatePath(ownerKey) : null;
      if (live && MixinApi.isBusiness(live) && (await live.opensBooksTo(giver))) {
        return live;
      }
    }
    // The house operating HERE — the room, or a fixture standing in it
    // (attribution keys on the fixture: a bank's business operates its
    // counter, not the hall the counter stands in). ⭐ One walk, two
    // consumers: this, and the help-wanted sign (`EmploymentApi.noticesAt`).
    for (const here of EmploymentApi.operatorsAt(context.location ?? null)) {
      if (await here.opensBooksTo(giver)) {
        return here;
      }
    }
    const mine = MixinApi.isEmployed(giver) ? await giver.buysFor() : [];
    return mine[0] ?? null;
  }
}
