/**
 * ArchiveLogController — `archive log` — what the archive has done, newest
 * first: copies, drills, restores, re-keys and re-splits. The same to
 * everyone; never a share or a copy's contents. Lays out
 * {@link ArchiveApi.log}.
 */

import type { CommandContext } from '../../../../api/command';
import { ArchiveApi } from '../../../../api/archive';
import { ArchiveControllerBase, type ArchiveModel } from './ArchiveControllerBase';

export default class ArchiveLogController extends ArchiveControllerBase {
  async execute(_model: ArchiveModel, context: CommandContext): Promise<void> {
    const acts = await ArchiveApi.log();
    if (acts.length === 0) {
      this.sendLines(context, ['The archive has done nothing yet.']);
      return;
    }
    this.sendLines(
      context,
      acts.map((a) => `${a.day.padEnd(5)}  ${a.time}  ${a.kind.padEnd(8)}  ${a.detail}`),
    );
  }
}
