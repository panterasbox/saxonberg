/**
 * HouseRosterController — `house roster [at <organization>]` — the chart
 * (economic bootstrap D16): every authored position, who holds it (by name
 * where the holder is resident, by key otherwise), on shift or off — or
 * `vacant`. A house that is CLOSED says so first: its keeper is away past
 * the short clock and nobody else is on a position.
 *
 * ⭐ For a **guild** (an organization with a membership seat — hiring D7)
 * the roster is its members, read from the durable record so a member who
 * is signed out is still one: each with since when and the kinds of work
 * they said they want (the transcript's lines).
 *
 * Input and output only: the bare form resolves the house you keep where
 * you stand (as shipped, over {@link HouseControllerBase}); `at` passes the
 * words as typed — a path or a name — to one `EmploymentApi.rosterOf` read,
 * which resolves it and decides who may read it; a refusal is its reason
 * row.
 */

import { HouseControllerBase } from "./HouseControllerBase";
import type { CommandContext, CommandModel } from "../../../../../api/command";
import { EmploymentApi } from "../../../../../api/employment";
import { MessageApi } from "../../../../../api/message";
import { Mml } from "../../../../../api/mml";
import { GrammarApi } from "../../../../../api/grammar";

const TOPIC = "act.deed";

interface RosterModel extends CommandModel {
  /** An organization's path or name (`at`). */
  organization?: string;
}

export default class HouseRosterController extends HouseControllerBase<RosterModel> {
  async execute(model: RosterModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const asked = (model.organization ?? "").trim();
    let organization = asked;
    if (asked === "") {
      const house = await this.houseKept(context);
      if (!house) return;
      organization = house.getOrganizationPath();
    }
    const roster = await EmploymentApi.rosterOf(organization);
    if (!roster.ok) return this.refuse(context, roster);

    const lines: string[] = [];
    if (roster.members !== null) {
      const { noun, people } = roster.members;
      const label = roster.organizationLabel;
      lines.push(
        `${label.charAt(0).toUpperCase()}${label.slice(1)} — ${String(people.length)} ${people.length === 1 ? noun : GrammarApi.pluralWord(noun)}`,
      );
      for (const m of people) {
        let line = `  ${m.name}`;
        if (m.since !== null) line += `   since ${m.since}`;
        if (m.wants !== null) line += `   wants: ${m.wants}`;
        lines.push(line);
      }
    }
    if (roster.members === null || roster.chart.length > 0) {
      lines.push(`The chart at ${roster.organizationLabel}${roster.closed ? " — CLOSED: its keeper is away" : ""}:`);
      for (const seat of roster.chart) {
        if (seat.holders.length === 0) {
          lines.push(`  ${seat.key}: vacant`);
          continue;
        }
        for (const h of seat.holders) lines.push(`  ${seat.key}: ${h.who} (${h.shift})`);
      }
    }
    MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`${lines.join("\n")}`).send();
  }
}
