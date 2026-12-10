/**
 * `watch horizon` (maritime R6): the `horizon` subcommand of the stream
 * verb (WatchHorizonController) keeps a WATCH — a `HorizonWatch` on the watcher's attention —
 * for anybody who can be engaged, a hired NPC lookout included (no
 * player client needed). `watch off` stands it down.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import WatchHorizonController from '../WatchHorizonController';
import WatchOffController from '../WatchOffController';
import { EngagedMixin } from '../../../../../../lib/activity/Engaged';
import { CommandGiverMixin } from '../../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../../../lib/spatial/Containable';
import { Idea } from '../../../../../../lib/stuff/Idea';
import Place from '../../../../../../lib/stuff/Place';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { CommandApi, type CommandContext } from '../../../../../../api/command';
import { StuffApi } from '../../../../../../api/stuff';
import { MessageApi } from '../../../../../../api/message';
import { SchedulerApi } from '../../../../../../api/scheduler';
import { HorizonWatch, HORIZON_WATCH_TYPE } from '../../../../../../lib/perception/HorizonWatch';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../../api/test-harness';

/** No SaxonbergClient: an NPC can keep a watch. */
class Lookout extends EngagedMixin(SensorMixin(CommandGiverMixin(ContainableMixin(Idea)))) {
  static _mixinName = 'WatchHorizonLookout';
}

let actor: Lookout;
let said: string[] = [];

function ctx(): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: makeStuff(() => new Place()) as never,
    commandText: 'watch horizon',
    executionId: 't',
    commandId: 't',
    verb: 'watch',
    command: CommandDefinition.fromYaml('verbs: [watch]\ncontroller: NoopController\ndescription: stub\n', '<t>'),
  });
}

beforeEach(() => {
  StuffApi.clearAll();
  said = [];
  actor = makeStuff(() => new Lookout());
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (m: { toString(): string }) => { said.push(m.toString()); return b; };
    b.send = () => {};
    return b as never;
  });
});
afterEach(() => vi.restoreAllMocks());

describe('watch horizon', () => {
  it('⭐ starts a HorizonWatch on the watcher — no player client needed', async () => {
    const start = vi.spyOn(SchedulerApi, 'start').mockReturnValue({ ok: true } as never);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WatchHorizonController()).execute({ subcommand: 'horizon' } as never, ctx$)))(ctx());
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0]![0]).toBeInstanceOf(HorizonWatch);
    expect(said.join('\n')).toMatch(/You settle to watching the horizon/);
  });

  it('a watch already kept is not started twice', async () => {
    vi.spyOn(actor, 'getEngagementByType').mockImplementation(
      (t: string) => (t === HORIZON_WATCH_TYPE ? ({} as never) : undefined),
    );
    const start = vi.spyOn(SchedulerApi, 'start');
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WatchHorizonController()).execute({ subcommand: 'horizon' } as never, ctx$)))(ctx());
    expect(start).not.toHaveBeenCalled();
    expect(said.join('\n')).toMatch(/already keeping a watch/);
  });

  it('`watch off` stands it down', async () => {
    const w = {} as never;
    vi.spyOn(actor, 'getEngagementByType').mockImplementation(
      (t: string) => (t === HORIZON_WATCH_TYPE ? w : undefined),
    );
    const cancel = vi.spyOn(SchedulerApi, 'cancel').mockImplementation(() => {});
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WatchOffController()).execute({ subcommand: 'off' } as never, ctx$)))(ctx());
    expect(cancel).toHaveBeenCalledWith(w, 'cancelled');
    expect(said.join('\n')).toMatch(/stand down/);
  });
});
