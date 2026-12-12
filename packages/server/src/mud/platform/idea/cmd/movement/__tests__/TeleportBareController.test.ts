/**
 * Bare `teleport` (first-hour W3): the act with no stop named asks where. It
 * reads no board; a node standing here may add how its own board is read
 * (`TravelNode.boardHint`), and the kernel names no network.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import TeleportBareController from '../TeleportBareController';
import Avatar from '../../../../agent/PrimaryAvatar';
import { CommandApi, type CommandModel } from '../../../../../api/command';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';

afterEach(() => vi.restoreAllMocks());

async function bare(node: unknown): Promise<readonly unknown[]> {
  const viewer = makeStuff(() => new Avatar());
  const controller = makeStuff(() => new TeleportBareController());
  vi.spyOn(controller as unknown as { nodeHere: () => unknown }, 'nodeHere').mockReturnValue(node);
  const context = CommandApi.createCommandContext({ commandGiver: viewer } as never);
  await TestHarnessApi.actAs(context.commandGiver, () => controller.execute({} as CommandModel, context));
  return context.getNotes();
}

describe('bare teleport', () => {
  it('asks where, with the node’s word for its board', async () => {
    const notes = await bare({ boardHint: () => 'Name a stop — at a terminal, `tpa` reads the board.' });
    expect(notes).toContainEqual(expect.objectContaining({
      kind: 'refused',
      reason: 'teleport-where',
      facts: { hint: 'Name a stop — at a terminal, `tpa` reads the board.' },
    }));
  });

  it('asks where, and nothing more, with no node here', async () => {
    const notes = await bare(null);
    expect(notes).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'teleport-where', facts: { hint: '' } }));
  });
});
