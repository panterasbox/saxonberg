/**
 * ArchiveDashboardController — bare `archive` — the Record's dashboard
 * (durable-record), the same to everyone: who keeps it, the last copy and
 * where it landed, the last drill, the nightly reset, and the newest acts.
 * A failure is shown, not hidden. Composes {@link ArchiveApi.dashboard}'s
 * read model in the requirements' layout; decides nothing.
 */

import type { CommandContext } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import { ArchiveApi, type ArchiveAct } from '../../../../api/archive';
import type { ArchiveCopyFacts, ArchiveDrillFacts } from '../../../../lib/archive/ArchiveEvent';
import { ArchiveControllerBase, type ArchiveModel } from './ArchiveControllerBase';

export default class ArchiveDashboardController extends ArchiveControllerBase {
  async execute(_model: ArchiveModel, context: CommandContext): Promise<void> {
    const d = await ArchiveApi.dashboard();
    const B = ArchiveControllerBase;
    const lines: Mml[] = [];
    const keeper = d.keeper.byDefault ? 'the Archivist (the founder, by default)' : `the Archivist, ${d.keeper.name ?? 'somebody no longer on the rolls'}`;
    lines.push(Mml.text(`The Record · kept by ${keeper}`));

    // The last copy.
    if (!d.copiesConfigured && !d.lastCopy) {
      lines.push(Mml.text('  Copies: not configured on this server.'));
    } else if (!d.lastCopy) {
      lines.push(Mml.text('  Last copy: none yet.'));
    } else {
      const f = d.lastCopy.facts as ArchiveCopyFacts;
      const w = d.lastCopy.words;
      const when = `${w.when}${f.late ? ' (late: the server was down at the hour)' : ''}`;
      if (d.lastCopy.outcome === 'failed' && f.failure) {
        const reason = await B.failure('copy', f.failure);
        const where = B.landed(f);
        lines.push(Mml.compose`  Last copy: ${when} · FAILED: ${reason}.${where ? ` ${where}` : ''}`);
      } else {
        lines.push(
          Mml.text(
            `  Last copy: ${when} · ${w.counts ?? ''} · ${w.size ?? ''} · fingerprint ${w.fingerprint ?? ''}`,
          ),
        );
        lines.push(Mml.text(`             ${B.landed(f)}`));
      }
      if (!d.copiesConfigured) lines.push(Mml.text('  Copies: not configured on this server.'));
    }

    // The last drill.
    if (!d.lastDrill) {
      lines.push(Mml.text('  Last drill: none yet.'));
    } else {
      const f = d.lastDrill.facts as ArchiveDrillFacts;
      const when = `${d.lastDrill.words.when}${d.lastDrill.words.ago}`;
      if (!f.passed) {
        const reason = f.failure ? await B.failure('drill', f.failure) : Mml.text('the read-back did not match');
        lines.push(Mml.compose`  Last drill: ${when} · FAILED: ${reason}.`);
      } else {
        lines.push(Mml.text(`  Last drill: ${when} · restored into a scratch world and read back · passed.`));
      }
    }

    // The nightly reset.
    const next = d.reset.next;
    if (d.reset.mode === 'enforce') {
      lines.push(Mml.text(`  The nightly reset: armed (enforce) · next at ${next} · never touches identities or standing.`));
    } else if (d.reset.mode === 'dry-run') {
      lines.push(Mml.text(`  The nightly reset: dry-run · next at ${next} · reports what it would wipe, wipes nothing.`));
    } else {
      lines.push(Mml.text('  The nightly reset: off.'));
    }

    // The newest acts.
    if (d.recent.length > 0) {
      lines.push(Mml.text(`  Recent acts: ${d.recent.map((a) => ArchiveDashboardController.recentWords(a)).join(' · ')}`));
    }
    this.send(context, Mml.compose`\n${B.lines(lines)}\n`);
  }

  /** One act in the dashboard's recent line: `the copy of 04:00 today`. */
  private static recentWords(act: ArchiveAct): string {
    const why = act.reason ? ` ("${act.reason}")` : '';
    switch (act.kind) {
      case 'copy':
        return `the copy of ${act.words.when}${act.outcome === 'failed' ? ' (failed)' : ''}`;
      case 'drill':
        return `the drill of ${act.words.when}${act.outcome === 'failed' ? ' (failed)' : ''}`;
      case 'restore':
        return `the restore of ${act.words.when}${why}`;
      case 'reset': {
        const mode = (act.facts as { mode: string }).mode;
        const verb = mode === 'enforce' ? 'the reset armed' : mode === 'dry-run' ? 'the reset set to dry-run' : 'the reset disarmed';
        return `${verb}, ${act.words.when}${why}`;
      }
    }
  }
}
