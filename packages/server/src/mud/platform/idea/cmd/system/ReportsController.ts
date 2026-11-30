/**
 * ReportsController — `reports [<#>]` — the queue a seat works: the open
 * reports, automod flags and appeals inside its reach; with a number, that
 * one entry and the lines its reporter was delivered (moderation-go-live
 * W5, D14).
 *
 * And the two automod overrides that are options on it (W6): `reports <#>
 * --release` (the held line runs again as its speaker) and `reports --tune
 * <dial> --to <n>` (a dial moved inside its bounds). ⚠ Options, not
 * subcommands: `release` and `tune` are flat verbs already (fishing's
 * `release`, the stream's `tune`), and a subcommand of either name would
 * be another different-act pair over `lint:subcommand-words`' ceiling.
 *
 * Input and output only: one `ModerationApi` call, laid out. Which entries
 * are in reach, which are open, that a report never names who filed it,
 * what may be released and what a dial may be tuned to are the record's.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { ModerationApi, type QueueRow } from '../../../../api/moderation';
import { Refusal } from '../../../../lib/errors';

interface ReportsModel extends CommandModel {
  entry?: string;
  release?: boolean;
  tune?: string;
  to?: string;
}

export default class ReportsController extends CommandController<ReportsModel> {
  async execute(model: ReportsModel, context: CommandContext): Promise<void> {
    if (model.tune !== undefined) {
      const tuned = await ModerationApi.tune(model.tune, model.to ?? '');
      if (tuned instanceof Refusal) return this.refuse(context, tuned);
      const now = tuned.toSetting ? `back to its setting (${tuned.to})` : `to ${tuned.to}`;
      return ReportsController.say(context, `Automod's ${tuned.key} is tuned from ${tuned.from} ${now} (entry ${tuned.entry}).`);
    }
    if (model.release === true) {
      const released = await ModerationApi.resolve(Number(model.entry ?? ''), 'release');
      if (released instanceof Refusal) return this.refuse(context, released);
      return ReportsController.say(
        context,
        released.rerun === true
          ? `Released the line held under entry ${released.refers}: it ran again as its speaker (entry ${released.entry}).`
          : `Released entry ${released.refers} (entry ${released.entry}); its speaker is not in the world, so the line did not run.`,
      );
    }
    const one = model.entry !== undefined && model.entry.trim() !== '';
    const answer = await ModerationApi.queue(one ? { entry: Number(model.entry) } : {});
    if (answer instanceof Refusal) return this.refuse(context, answer);
    const lines: string[] = [];
    if (one) {
      const row = answer[0]!;
      lines.push(ReportsController.head(row), ...ReportsController.detail(row));
    } else if (answer.length === 0) {
      lines.push('Nothing is waiting in your reach.');
    } else {
      lines.push(`Waiting in your reach (${answer.length}), newest first — \`reports <#>\` for one:`);
      for (const row of answer) lines.push(ReportsController.head(row));
    }
    ReportsController.say(context, lines.join('\n'));
  }

  /** One result, to the seat that asked. */
  private static say(context: CommandContext, text: string): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${text}\n`))
      .send();
  }

  /** `14:05` (UTC) — when a line or an entry was. */
  private static clock(at: number): string {
    return new Date(at).toISOString().slice(11, 16);
  }

  /** One line per entry: what, about whom, where, under which rule. */
  private static head(row: QueueRow): string {
    const rule = row.rule === null ? 'no rule cited' : `rule ${row.rule}`;
    const bits = [`#${row.entry}`, ReportsController.clock(row.at), row.kind, `about ${row.about}`, `in ${row.where}`, rule];
    if (row.kind === 'appeal') bits.push(`of entry ${row.refers}`, `awaiting ${row.awaiting}`);
    if (row.kind !== 'appeal' && row.evidence.length > 0) bits.push(`${row.evidence.length} line(s) attached`);
    if (!row.open) bits.push('answered');
    return bits.join(' · ');
  }

  /** The note, the act appealed, and the lines attached. */
  private static detail(row: QueueRow): string[] {
    const out: string[] = [];
    if (row.note) out.push(`Note: ${row.note}`);
    if (row.appealed) out.push(`Appealed: ${row.appealed}.`);
    if (row.kind === 'appeal') out.push('No seat may decide an appeal of its own act; this one awaits a second reviewer.');
    if (row.evidence.length > 0) {
      out.push('Delivered to the reporter:');
      for (const e of row.evidence) out.push(`  ${ReportsController.clock(e.at)}  ${Mml.stripTags(e.body)}`);
    } else if (row.kind !== 'appeal') {
      out.push('No lines attached.');
    }
    if (row.open && row.kind !== 'appeal') {
      out.push(`Act on it: \`mute --report ${row.entry}\` (or eject, ban, delete); close it: \`reports dismiss ${row.entry}\`.`);
      if (row.held !== null) out.push(`Held line: ${row.held} — \`reports ${row.entry} --release\` runs it again as its speaker.`);
    }
    return out;
  }
}
