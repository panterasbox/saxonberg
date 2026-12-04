/**
 * ArchiveLogController — `archive log` — every act on the Record, newest
 * first (durable-record): copies, drills, restores and reset changes, each
 * with who and why. The same to everyone.
 */

import type { CommandContext } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import { ArchiveApi } from '../../../../api/archive';
import { ArchiveControllerBase, type ArchiveModel } from './ArchiveControllerBase';

export default class ArchiveLogController extends ArchiveControllerBase {
  async execute(_model: ArchiveModel, context: CommandContext): Promise<void> {
    const acts = await ArchiveApi.log();
    const lines: Mml[] = [Mml.text("The Record's log, newest first:")];
    if (acts.length === 0) lines.push(Mml.text('  Nothing yet.'));
    for (const act of acts) lines.push(await ArchiveControllerBase.logLine(act));
    this.send(context, Mml.compose`\n${ArchiveControllerBase.lines(lines)}\n`);
  }
}
