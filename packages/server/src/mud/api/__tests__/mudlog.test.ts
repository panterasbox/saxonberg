/**
 * Tests for MudlogApi — recipient resolution, throws-on-no-recipient,
 * commandId stamping, and async-aftermath causingCommandId via
 * ScheduleApi propagation.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MudlogApi } from '../mudlog';
import { ShellApi } from '../shell';
import { Mml } from '../mml';
import { ScheduleApi } from '../schedule';
import { ExecutionContextApi, FrameKind } from '../execution-context';
import { SensorMixin } from '../../lib/message/Sensor';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { asModule, makeStuff } from '../../lib/security/__tests__/test-setup';
import type { MessageFrame } from '@saxonberg/types';
import { LogMixin } from '../../lib/shell/Log';
import { Idea } from "../../lib/stuff/Idea";

class CapSensor extends SensorMixin(ContainableMixin(Idea)) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

/** The shell, one of the two modules that may name a recipient. */
const asShell = <T>(fn: () => T): T => asModule('/platform/idea/api/ShellLogic#ShellLogic', fn);

/** Run `fn` inside a command of `giver`'s. */
function inCommandOf(giver: unknown, fn: () => void): void {
  ExecutionContextApi.runRoot(null, 'r', () => {
    ExecutionContextApi.run(
      null,
      giver as never,
      'executeCommand',
      {
        kind: FrameKind.Command,
        metadata: {
          commandContext: { commandGiver: giver, commandText: 'x', executionId: 'e', commandId: 'cmd-1' } as never,
          causingCommandId: 'cmd-1',
        },
      },
      fn,
    );
  }, { acting: { boundary: 'test' } });
}

/** A body with a log. */
class Logged extends LogMixin(SensorMixin(ContainableMixin(Idea))) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

describe('⭐ whom a line reaches (the inbox build, D17)', () => {
  it('⛔ a caller that may not name a recipient reaches its own giver, and nobody it names', () => {
    const giver = makeStuff(() => new Logged());
    const other = makeStuff(() => new Logged());
    inCommandOf(giver, () => MudlogApi.fatal('hello', Mml.compose`psst`, { to: other }));
    expect(other.received).toEqual([]);
    expect(other.sessionLog()).toEqual([]);
    expect(giver.received.map((f) => f.body)).toEqual(['psst']);
  });

  it('the shell is one that may: its warning reaches the giver it expands for, with no command of theirs running', () => {
    const giver = makeStuff(() => new Logged());
    expect(ShellApi.expandVariables('$nope', giver as never)).toBe('');
    expect(giver.sessionLog().map((l) => `${l.category}: ${l.said}`)).toEqual(['shell: unknown variable: $nope']);
  });

  it('⛔ with nobody’s command running it reaches nobody at all', () => {
    const other = makeStuff(() => new Logged());
    expect(() => asModule('/test/somebody/idea/Script#Script', () => MudlogApi.info(Mml.compose`psst`, { to: other }))).toThrow(/no recipient/);
    expect(other.received).toEqual([]);
  });
});

describe('⭐ a person’s log (the inbox build, D16)', () => {
  const lines = (who: Logged): string[] => who.sessionLog().map((l) => `${l.level} ${l.category ?? ''}: ${l.said}`);

  it('a line below their level is kept and not shown; one at it is both; the frame says no more than the line, privately', () => {
    const giver = makeStuff(() => new Logged());
    inCommandOf(giver, () => {
      MudlogApi.info('eval', Mml.compose`3 lines run`);
      MudlogApi.warn('shell', Mml.compose`unknown variable: $foo`);
    });
    expect(lines(giver)).toEqual(['info eval: 3 lines run', 'warn shell: unknown variable: $foo']);
    expect(giver.received).toHaveLength(1);
    expect(giver.received[0]).toMatchObject({ body: 'unknown variable: $foo', tags: ['level:warn', 'category:shell', 'privacy:private'] });
    expect(giver.received[0]!.payload).toBeUndefined();
    asModule('/platform/idea/api/SocialLogic#SocialLogic', () => giver.setLogPrints('error'));
    inCommandOf(giver, () => MudlogApi.warn('shell', Mml.compose`unknown variable: $bar`));
    expect(giver.received).toHaveLength(1);
    expect(lines(giver)).toHaveLength(3);
  });

  it('⭐ a line they were told another way is kept and not printed, whatever their level', () => {
    const giver = makeStuff(() => new Logged());
    inCommandOf(giver, () => MudlogApi.error('command', Mml.compose`wear broke.`, { told: true }));
    expect(lines(giver)).toEqual(['error command: wear broke.']);
    expect(giver.received).toEqual([]);
  });

  it('somebody with no log, an NPC, is shown it as ever and keeps nothing', () => {
    const npc = makeStuff(() => new CapSensor());
    inCommandOf(npc, () => MudlogApi.info(Mml.compose`hm`));
    expect(npc.received).toHaveLength(1);
  });

  it('keeps the last 500; only MudlogLogic writes one', () => {
    const giver = makeStuff(() => new Logged());
    inCommandOf(giver, () => {
      for (let i = 0; i < 503; i++) MudlogApi.info(Mml.text(`line ${i}`));
    });
    expect(giver.sessionLog()).toHaveLength(500);
    expect(giver.sessionLog()[0]!.said).toBe('line 3');
    expect(() => asModule('/test/x#X', () => giver.keepLogLine({ id: 'x', at: 1, level: 'info', category: null, said: 'forged' }))).toThrow(/access denied|denied/i);
  });

  it('⭐ goes into their other body and comes back, each line once, in order; the level with it', () => {
    const own = makeStuff(() => new Logged());
    const other = makeStuff(() => new Logged());
    inCommandOf(own, () => MudlogApi.warn(Mml.compose`before`));
    const carried = <T>(fn: () => T): T => asModule('/platform/idea/api/ConditionLogic#ConditionLogic', fn);
    carried(() => other.mergeSlice_Log(own.forkSlice_Log()));
    asModule('/platform/idea/api/SocialLogic#SocialLogic', () => other.setLogPrints('debug'));
    inCommandOf(other, () => MudlogApi.warn(Mml.compose`inside`));
    carried(() => own.mergeSlice_Log(other.forkSlice_Log()));
    expect(own.sessionLog().map((l) => l.said)).toEqual(['before', 'inside']);
    expect(own.logPrints()).toBe('debug');
    // ⭐ What carries it is no way for anybody else to read a log, or to write in one.
    const somebody = <T>(fn: () => T): T => asModule('/test/somebody/idea/Script#Script', fn);
    expect(() => somebody(() => own.forkSlice_Log())).toThrow(/denied/i);
    expect(() => somebody(() => own.mergeSlice_Log({ prints: 'trace', lines: [] }))).toThrow(/denied/i);
  });
});

describe('MudlogApi recipient resolution', () => {
  it('opts.to (single sensor), from a module that may say, overrides everything', () => {
    const s = makeStuff(() => new CapSensor());
    asShell(() => MudlogApi.info(Mml.compose`hello`, { to: s }));
    expect(s.received).toHaveLength(1);
    expect(s.received[0]!.topic).toBe('shell.diagnostic');
  });

  it('opts.to as an array delivers to all listed sensors', () => {
    const a = makeStuff(() => new CapSensor());
    const b = makeStuff(() => new CapSensor());
    asShell(() => MudlogApi.warn('admin', Mml.compose`heads up`, { to: [a, b] }));
    expect(a.received).toHaveLength(1);
    expect(b.received).toHaveLength(1);
    expect(a.received[0]!.topic).toBe('shell.diagnostic');
  });

  it('falls back to the command giver when opts.to is absent', () => {
    const giver = makeStuff(() => new CapSensor());
    const fakeCtx = {
      commandGiver: giver,
      commandText: 'x',
      executionId: 'e',
      commandId: 'cmd-1',
    };
    ExecutionContextApi.runRoot(null, 'r', () => {
      ExecutionContextApi.run(
        null,
        giver,
        'executeCommand',
        {
          kind: FrameKind.Command,
          metadata: {
            commandContext: fakeCtx,
            causingCommandId: 'cmd-1',
          },
        },
        () => {
          MudlogApi.info(Mml.compose`from inside cmd`);
        }
      );
    }, { acting: { boundary: 'test' } });
    expect(giver.received).toHaveLength(1);
    expect(giver.received[0]!.topic).toBe('shell.diagnostic');
  });

  it('throws when no recipient is obtainable', () => {
    expect(() => MudlogApi.info(Mml.compose`orphan`)).toThrow(/no recipient/);
  });

  it('throws when the command giver is not a Sensor', () => {
    class NonSensor extends Idea {}
    const giver = makeStuff(() => new NonSensor()) as unknown as CapSensor;
    const fakeCtx = {
      commandGiver: giver,
      commandText: 'x',
      executionId: 'e',
      commandId: 'cmd-1',
    };
    ExecutionContextApi.runRoot(null, 'r', () => {
      ExecutionContextApi.run(
        null,
        giver,
        'executeCommand',
        {
          kind: FrameKind.Command,
          metadata: {
            commandContext: fakeCtx,
            causingCommandId: 'cmd-1',
          },
        },
        () => {
          expect(() => MudlogApi.info(Mml.compose`x`)).toThrow(/recipient/);
        }
      );
    }, { acting: { boundary: 'test' } });
  });
});

describe('MudlogApi topic + frame shape', () => {
  it('every level has body-only and categorized overloads', () => {
    const s = makeStuff(() => new CapSensor());
    asShell(() => MudlogApi.trace(Mml.compose`t`, { to: s }));
    asShell(() => MudlogApi.debug(Mml.compose`d`, { to: s }));
    asShell(() => MudlogApi.info(Mml.compose`i`, { to: s }));
    asShell(() => MudlogApi.warn(Mml.compose`w`, { to: s }));
    asShell(() => MudlogApi.error(Mml.compose`e`, { to: s }));
    asShell(() => MudlogApi.fatal(Mml.compose`f`, { to: s }));
    asShell(() => MudlogApi.info('cat', Mml.compose`ic`, { to: s }));

    // ⭐ One topic for every level and category. The level used to be
    // a path segment, which made the LOG LEVEL — literally the `weight`
    // facet — part of the topic tree, and minted a key per
    // (category, level) pair that nothing had authored. Both now ride
    // the frame's tags, asserted in the next case.
    const topics = s.received.map((f) => f.topic);
    expect(topics).toEqual(Array(7).fill('shell.diagnostic'));
  });

  it('frames carry level: tag and (when categorized) category: tag', () => {
    const s = makeStuff(() => new CapSensor());
    asShell(() => MudlogApi.warn('hot-reload', Mml.compose`x`, { to: s }));
    expect(s.received[0]!.tags).toEqual(
      expect.arrayContaining(['level:warn', 'category:hot-reload'])
    );
  });

  it('passes through opts.payload onto the frame', () => {
    const s = makeStuff(() => new CapSensor());
    asShell(() => MudlogApi.info(Mml.compose`x`, { to: s, payload: { extra: 1 } }));
    expect(s.received[0]!.payload).toEqual({ extra: 1 });
  });
});

describe('MudlogApi attribution stamping', () => {
  it('stamps commandId during a command execution', () => {
    const s = makeStuff(() => new CapSensor());
    const fakeCtx = {
      commandGiver: s,
      commandText: 'x',
      executionId: 'e',
      commandId: 'cmd-A',
    };
    ExecutionContextApi.runRoot(null, 'r', () => {
      ExecutionContextApi.run(
        null,
        s,
        'executeCommand',
        {
          kind: FrameKind.Command,
          metadata: {
            commandContext: fakeCtx,
            causingCommandId: 'cmd-A',
          },
        },
        () => {
          MudlogApi.info('command', Mml.compose`look: ok`);
        }
      );
    }, { acting: { boundary: 'test' } });
    expect(s.received).toHaveLength(1);
    expect(s.received[0]!.meta.commandId).toBe('cmd-A');
    expect(s.received[0]!.meta.causingCommandId).toBe('cmd-A');
  });

  describe('async aftermath via ScheduleApi', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('stamps causingCommandId but not commandId after a propagating schedule', () => {
      const s = makeStuff(() => new CapSensor());
      const fakeCtx = {
        commandGiver: s,
        commandText: 'x',
        executionId: 'e',
        commandId: 'cmd-B',
      };
      ExecutionContextApi.runRoot(null, 'r', () => {
        ExecutionContextApi.run(
          null,
          s,
          'executeCommand',
          {
            kind: FrameKind.Command,
            metadata: {
              commandContext: fakeCtx,
              causingCommandId: 'cmd-B',
              causingAuthor: s,
            },
          },
          () => {
            ScheduleApi.schedule(50, () => {
              // Nobody is named: late work is still its causer's.
              MudlogApi.info(Mml.compose`from async`);
            });
          }
        );
      }, { acting: { boundary: 'test' } });
      vi.advanceTimersByTime(50);
      // CommandContext is gone (no live commandId), but the chain
      // re-planted causingCommandId on the Root frame ScheduleApi
      // built.
      expect(s.received).toHaveLength(1);
      expect(s.received[0]!.meta.commandId).toBeUndefined();
      expect(s.received[0]!.meta.causingCommandId).toBe('cmd-B');
    });
  });
});

describe('MudlogApi.isEnabled', () => {
  it('returns true in v1 (no level/category filtering)', () => {
    expect(MudlogApi.isEnabled('combat', 'debug')).toBe(true);
    expect(MudlogApi.isEnabled(undefined, 'fatal')).toBe(true);
  });
});

describe('MudlogLogic singleton encapsulation', () => {
  it('denies a direct logic-method call from a non-MudlogApi caller', async () => {
    const { StuffApi } = await import('../stuff');
    const { SecurityError } = await import('../../lib/security/errors');
    type MudlogLogic = import('../../platform/idea/api/MudlogLogic').MudlogLogic;
    // isEnabled is pure (no recipient resolution), so it materializes the
    // singleton without needing a command context.
    MudlogApi.isEnabled(undefined, 'info');
    const logic = StuffApi.findByTemplatePath<MudlogLogic>('/platform/idea/api/mudlog');
    expect(logic).toBeDefined();
    expect(() => logic!.isEnabled(undefined, 'info')).toThrow(SecurityError);
  });
});
