/**
 * ArchiveResetController — `archive reset <off|dry-run|enforce> "<reason>"
 * [--at <hour>]` — the Archivist's one in-game act (durable-record): arms or
 * disarms the nightly reset, optionally at a new hour, and the reason
 * becomes the front door's notice. The model decides and refuses
 * (`ArchiveApi.setReset`: not the Archivist, no reason, a bad hour); this
 * renders the answer.
 */

import type { CommandContext } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import { ArchiveApi } from '../../../../api/archive';
import { ArchiveControllerBase, type ArchiveModel } from './ArchiveControllerBase';

export default class ArchiveResetController extends ArchiveControllerBase {
  async execute(model: ArchiveModel, context: CommandContext): Promise<void> {
    const answer = await ArchiveApi.setReset(model.mode ?? '', model.reason ?? '', model.at);
    if (!answer.ok) return this.refuse(context, answer.refusal);
    // ⭐ The reply is the dashboard's own reset line (the transcript words
    // no other): what is now set, read the way `archive` reads it.
    const hour = answer.next;
    const line =
      answer.mode === 'enforce'
        ? `The nightly reset: armed (enforce) · next at ${hour} · never touches identities or standing.`
        : answer.mode === 'dry-run'
          ? `The nightly reset: dry-run · next at ${hour} · reports what it would wipe, wipes nothing.`
          : 'The nightly reset: off.';
    this.send(context, Mml.text(line));
  }
}
