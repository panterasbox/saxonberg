/**
 * ⭐ `eval` words a refusal (privacy-holes D11): a `Refusal` the eval'd
 * code met is told as its reason row's line — the words a player reads
 * anywhere else — not `error: refused: <code>`. Any other error keeps the
 * `error:` line, and a code no row words keeps its code (never silent).
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import EvalController from '../EvalController';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { AccessApi } from '../../../../../api/access';
import { ZoneApi } from '../../../../../api/zone';
import { SandboxApi } from '../../../../../api/sandbox';
import { ScriptApi } from '../../../../../api/script';
import { ShellApi } from '../../../../../api/shell';
import { ProvenanceApi } from '../../../../../api/provenance';
import { MessageApi } from '../../../../../api/message';
import { StuffApi } from '../../../../../api/stuff';
import { Mml } from '../../../../../api/mml';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { MudlogApi } from '../../../../../api/mudlog';
import { Refusal } from '../../../../../lib/errors';
import { Idea } from '../../../../../lib/stuff/Idea';
import type EvalScript from '../../../EvalScript';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';

class Giver extends Idea {}

let told: string[];

function contextFor(giver: Giver): CommandContext {
  const cmd = CommandDefinition.fromYaml(
    ['verbs: [eval]', 'controller: EvalController', 'description: eval'].join('\n'),
    '<test>',
  );
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: null as never,
    commandText: 'eval x',
    executionId: 'test',
    commandId: 'test',
    verb: cmd.getPrimaryVerb(),
    command: cmd,
  });
}

/** Run `eval` whose code throws `err`, and return what the giver was told. */
async function evalThrowing(err: unknown): Promise<string> {
  const giver = makeStuff(() => new Giver());
  const scratch = { runReporting: vi.fn(async () => { throw err; }) } as unknown as EvalScript;
  vi.spyOn(ScriptApi, 'withEvalScratch').mockImplementation(async (_p, _c, use) => use(scratch));
  const ctl = makeStuff(() => new EvalController());
  const ctx = contextFor(giver);
  // A parcel named: this giver is no player, so it has no home to default to.
  await TestHarnessApi.actAs(giver, () => ctl.execute({ expr: 'x', parcel: '/test/parcel' } as never, ctx));
  return told.join('');
}

beforeEach(() => {
  told = [];
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  vi.spyOn(ZoneApi, 'resolveEnclosingZoneForPath').mockResolvedValue(null);
  vi.spyOn(SandboxApi, 'runGoverned').mockImplementation(async (_p, fn) => fn());
  vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(5000 as never);
  vi.spyOn(MudlogApi, 'info').mockReturnValue(undefined as never);
  vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined as never);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const chain = {
      topic: () => chain,
      toSelf: (m: Mml) => {
        told.push(m.toString());
        return chain;
      },
      send: () => undefined,
    };
    return chain as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('eval with no parcel', () => {
  it('a giver with no home (not a player) is refused by its row, before anything runs (paths D1)', async () => {
    const giver = makeStuff(() => new Giver());
    const mint = vi.spyOn(ScriptApi, 'withEvalScratch');
    const ctx = contextFor(giver);
    const refuse = vi.spyOn(EvalController.prototype as never, 'refuse' as never);
    await TestHarnessApi.actAs(giver, () => makeStuff(() => new EvalController()).execute({ expr: 'x' } as never, ctx));
    expect(refuse).toHaveBeenCalledWith(ctx, expect.objectContaining({ reason: 'eval-no-home' }));
    expect(mint).not.toHaveBeenCalled();
  });
});

describe('eval tells a refusal as its row', () => {
  it("a Refusal is told by its reason row's line", async () => {
    const word = vi
      .spyOn(CommandApi, 'wordReason')
      .mockResolvedValue({ line: Mml.text('You may read only your own accounts.'), topic: 'shell.result' });
    const out = await evalThrowing(new Refusal('accounts-not-yours', { account: 'a1' }));
    expect(word).toHaveBeenCalledWith('accounts-not-yours', { account: 'a1' });
    expect(out).toContain(': You may read only your own accounts.');
    expect(out).not.toContain('error: refused');
  });

  it('a code no row words keeps its code on the line', async () => {
    vi.spyOn(CommandApi, 'wordReason').mockResolvedValue(null);
    const out = await evalThrowing(new Refusal('no-such-row'));
    expect(out).toContain(': error: refused: no-such-row');
  });

  it('any other error is an error line, and asks no row', async () => {
    const word = vi.spyOn(CommandApi, 'wordReason');
    const out = await evalThrowing(new Error('boom'));
    expect(word).not.toHaveBeenCalled();
    expect(out).toContain(': error: boom');
  });
});
