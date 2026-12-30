/**
 * ⭐⭐ One land, one eval at a time (sweep-2 review).
 *
 * Two people running `eval` against the same land at the same moment used to
 * leave two scratches at one path, and from then on every `eval` there said
 * only *Something went wrong there.* until a reboot: the old scratch was
 * destroyed, then both minted. The verb, the scratch and the code it runs are
 * real; only the scratch's row is stood in.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import EvalController from '../EvalController';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { AccessApi } from '../../../../../api/access';
import { ZoneApi } from '../../../../../api/zone';
import { SandboxApi } from '../../../../../api/sandbox';
import { ShellApi } from '../../../../../api/shell';
import { ProvenanceApi } from '../../../../../api/provenance';
import { MessageApi } from '../../../../../api/message';
import { StuffApi } from '../../../../../api/stuff';
import { Mml } from '../../../../../api/mml';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { MudlogApi } from '../../../../../api/mudlog';
import { Idea } from '../../../../../lib/stuff/Idea';
import EvalScript from '../../../EvalScript';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';

class Giver extends Idea {
  public pause(): Promise<void> {
    return new Promise((done) => setTimeout(done, 40));
  }
}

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

const LAND = '/world/testbed/land';
const PATH = `${LAND}/_eval`;
const scratches = (): number => StuffApi.findByIdentityPath(PATH).length;

/** Somebody types `eval <code>` on `land`, with a controller of its own as each command has; every line they and anybody else are told lands in `told`. */
function evaluate(expr: string | undefined, land = LAND): Promise<void> {
  const giver = makeStuff(() => new Giver());
  return TestHarnessApi.actAs(giver, () => makeStuff(() => new EvalController()).execute({ ...(expr !== undefined ? { expr } : {}), parcel: land } as never, contextFor(giver))) as Promise<void>;
}

describe('eval on one land', () => {
  beforeEach(() => {
    // A real scratch, after the wait a real clone has: the race was in it.
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (row: string, _ctx: unknown, opts: { asIdentityPath: string }) => {
      await new Promise((done) => setTimeout(done, 5));
      return makeStuffAtPath(() => new EvalScript(), row, opts.asIdentityPath);
    }) as never);
  });

  it('⭐⭐ two at once each get their own answer, one scratch is left, and a third works', async () => {
    await Promise.all([evaluate('await this.pause(); return "first"'), evaluate('"second"')]);
    expect(told).toHaveLength(2);
    expect(told[0]).toContain('first');
    expect(told[1]).toContain('second');
    expect(scratches()).toBe(1);
    await evaluate('"third"');
    expect(told[2]).toContain('third');
    // No code re-runs the one that stands.
    await evaluate(undefined);
    expect(told[3]).toContain('third');
    expect(scratches()).toBe(1);
  });

  it('⭐ whatever stale scratch stands at the path is cleared, however many', async () => {
    for (const _ of [1, 2]) makeStuffAtPath(() => new EvalScript(), '/platform/idea/EvalScript', PATH);
    expect(scratches()).toBe(2);
    await evaluate('40 + 2');
    expect(told.join('')).toContain('42');
    expect(scratches()).toBe(1);
  });

  it('one that fails gives up its turn, and another land never waits', async () => {
    const slow = evaluate('await this.pause(); throw new Error("mine")');
    const elsewhere = evaluate('"elsewhere"', '/world/testbed/other');
    const after = evaluate('"after"');
    await Promise.all([slow, elsewhere, after]);
    expect(told.map((l) => /elsewhere|mine|after/.exec(l)?.[0])).toEqual(['elsewhere', 'mine', 'after']);
  });
});
