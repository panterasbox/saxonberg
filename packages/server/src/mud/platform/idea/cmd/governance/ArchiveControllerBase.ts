/**
 * ArchiveControllerBase — what the `archive` subcommands share: the
 * Record's surface (durable-record), one controller per subcommand:
 *
 *   - bare `archive` — the dashboard (`ArchiveDashboardController`);
 *   - `archive log` — every act, newest first (`ArchiveLogController`);
 *   - `archive reset <mode> "<reason>" [--at <hour>]` — the Archivist's one
 *     in-game act (`ArchiveResetController`).
 *
 * The Record is read the same by everyone: the verb is innate (every person
 * may read it, as every member may verify — Art. VII §2), and the one act is
 * gated by the model (`ArchiveApi.setReset` refuses whoever is not the
 * Archivist), never by a validator here.
 *
 * Holds the words the dashboard and the log share: when an act happened,
 * who made it, and how a copy or a drill went.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { CommandApi } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import type { ArchiveAct } from '../../../../api/archive';
import type {
  ArchiveCopyFacts,
  ArchiveDrillFacts,
  ArchiveResetFacts,
} from '../../../../lib/archive/ArchiveEvent';

const TOPIC = 'shell.result';

export interface ArchiveModel extends CommandModel {
  /** `reset`: off · dry-run · enforce. */
  mode?: string;
  /** `reset`: why — also the front door's notice. */
  reason?: string;
  /** `reset --at <hour>`. */
  at?: string;
}

export abstract class ArchiveControllerBase extends CommandController<ArchiveModel> {
  protected send(context: CommandContext, body: Mml): void {
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(body).send();
  }

  /** Lines joined into one reply. */
  protected static lines(lines: readonly Mml[]): Mml {
    return lines.reduce((all, line) => Mml.compose`${all}\n${line}`, Mml.text(''));
  }

  /** Where a copy landed, in the dashboard's words. */
  protected static landed(facts: ArchiveCopyFacts): string {
    if (facts.box && facts.repo) return 'landed in the archive repo and on the box.';
    if (facts.box) return 'Landed on the box only.';
    if (facts.repo) return 'Landed in the archive repo only.';
    return '';
  }

  /** Where a copy landed, in the log's words. */
  protected static places(facts: ArchiveCopyFacts): string {
    if (facts.box && facts.repo) return 'both places';
    if (facts.box) return 'the box only';
    if (facts.repo) return 'the archive repo only';
    return 'nowhere';
  }

  /** A failure code in its row's words (`archive-copy-<code>`), or the code. */
  protected static async failure(prefix: 'copy' | 'drill', code: string): Promise<Mml> {
    const worded = await CommandApi.wordReason(`archive-${prefix}-${code}`, {});
    return worded ? worded.line : Mml.text(code);
  }

  /** One act as a line of `archive log`. */
  protected static async logLine(act: ArchiveAct): Promise<Mml> {
    const w = act.words;
    const head = `  ${w.stamp.padEnd(14)} ${act.kind.padEnd(11)} `;
    const why = act.reason ? ` · "${act.reason}"` : '';
    switch (act.kind) {
      case 'copy': {
        const f = act.facts as ArchiveCopyFacts;
        const late = f.late ? ' · late' : '';
        if (act.outcome === 'failed' && f.failure) {
          const reason = await ArchiveControllerBase.failure('copy', f.failure);
          return Mml.compose`${head}FAILED: ${reason} · ${ArchiveControllerBase.places(f)}${late}`;
        }
        return Mml.text(`${head}${w.counts ?? ''} · ${w.fingerprint ?? ''} · ${ArchiveControllerBase.places(f)}${late}`);
      }
      case 'drill': {
        const f = act.facts as ArchiveDrillFacts;
        if (!f.passed && f.failure) {
          const reason = await ArchiveControllerBase.failure('drill', f.failure);
          return Mml.compose`${head}FAILED: ${reason} · ${w.who}${why}`;
        }
        return Mml.text(`${head}${f.passed ? 'passed' : 'FAILED'} · ${w.who}${why}`);
      }
      case 'restore':
        return Mml.text(`${head}${w.restored ?? ''} · ${w.who}${why}`);
      case 'reset': {
        const f = act.facts as ArchiveResetFacts;
        return Mml.text(`${head}${ArchiveControllerBase.modeWords(f.mode)} · ${w.who}${why}`);
      }
    }
  }

  /** `armed (enforce)`, `dry-run`, `off`. */
  protected static modeWords(mode: string): string {
    if (mode === 'enforce') return 'armed (enforce)';
    if (mode === 'dry-run') return 'dry-run';
    return 'off';
  }
}
