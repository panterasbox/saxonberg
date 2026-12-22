/**
 * ForumHistoryController — `forum history <entry>` — every version of an entry, newest first, with its time (forums D16).
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { Refusal } from '../../../../../../lib/errors';
import type { EntryHistory } from '../../../../../../api/forums';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

export default class ForumHistoryController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const entry = await this.entryNamed(model, context);
    if (!entry) return;
    let history: EntryHistory;
    try {
      history = await this.actor(context).entryHistory(entry);
    } catch (err) {
      // A refusal is the logic's answer, worded by its row; anything else is a defect.
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
    const count = history.versions.length;
    const lines = [`#${await this.shortOf(entry)} — ${count} version${count === 1 ? '' : 's'}`];
    for (const v of [...history.versions].reverse()) {
      // The time of day each version was written (UTC, as the server keeps it).
      const at = new Date(v.at).toISOString().slice(11, 16);
      lines.push(`  v${v.v}  ${at}  ${v.current ? '(current)' : v.firstLine}`.trimEnd());
    }
    this.send(context, Mml.compose`\n${lines.join('\n')}\n`);
  }
}
