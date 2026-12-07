/**
 * ArchiveDashboardController — bare `archive` — the archive at a glance, the
 * same to everyone: who keeps it, the key and who holds its shares (and any
 * gap between title and the real split), the last copy, what is kept, the
 * last drill and the last restore. Lays out {@link ArchiveApi.dashboard};
 * decides nothing.
 */

import type { CommandContext } from '../../../../api/command';
import { ArchiveApi } from '../../../../api/archive';
import { ArchiveControllerBase, type ArchiveModel } from './ArchiveControllerBase';

export default class ArchiveDashboardController extends ArchiveControllerBase {
  async execute(_model: ArchiveModel, context: CommandContext): Promise<void> {
    const d = await ArchiveApi.dashboard();
    this.sendLines(context, [d.keptBy, ...(d.key ? [d.key] : []), d.copy, d.kept, d.drill, d.restore]);
  }
}
