/**
 * Tests for MudlogApi — recipient resolution, throws-on-no-recipient,
 * commandId stamping, and async-aftermath causingCommandId via
 * ScheduleApi propagation.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MUDLOG_LEVELS, MudlogApi } from '../mudlog';
import { Mml } from '../mml';
import { ScheduleApi } from '../schedule';
import { ExecutionContextApi, FrameKind } from '../execution-context';
import { SensorMixin } from '../../lib/message/Sensor';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { NotifyPolicyMixin } from '../../lib/social/NotifyPolicy';
import { asModule, makeStuff } from '../../lib/security/__tests__/test-setup';
import type { MessageFrame } from '@saxonberg/types';
import { Idea } from "../../lib/stuff/Idea";

class CapSensor extends SensorMixin(ContainableMixin(Idea)) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

describe('MudlogApi recipient resolution', () => {
  it('opts.to (single sensor) overrides everything', () => {
    const s = makeStuff(() => new CapSensor());
    MudlogApi.info(Mml.compose`hello`, { to: s });
    expect(s.received).toHaveLength(1);
    expect(s.received[0]!.topic).toBe('shell.diagnostic');
  });

  it('opts.to as an array delivers to all listed sensors', () => {
    const a = makeStuff(() => new CapSensor());
    const b = makeStuff(() => new CapSensor());
    MudlogApi.warn('admin', Mml.compose`heads up`, { to: [a, b] });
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
    MudlogApi.trace(Mml.compose`t`, { to: s });
    MudlogApi.debug(Mml.compose`d`, { to: s });
    MudlogApi.info(Mml.compose`i`, { to: s });
    MudlogApi.warn(Mml.compose`w`, { to: s });
    MudlogApi.error(Mml.compose`e`, { to: s });
    MudlogApi.fatal(Mml.compose`f`, { to: s });
    MudlogApi.info('cat', Mml.compose`ic`, { to: s });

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
    MudlogApi.warn('hot-reload', Mml.compose`x`, { to: s });
    expect(s.received[0]!.tags).toEqual(
      expect.arrayContaining(['level:warn', 'category:hot-reload'])
    );
  });

  it('passes through opts.payload onto the frame', () => {
    const s = makeStuff(() => new CapSensor());
    MudlogApi.info(Mml.compose`x`, { to: s, payload: { extra: 1 } });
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
            },
          },
          () => {
            ScheduleApi.schedule(50, () => {
              MudlogApi.info(Mml.compose`from async`, { to: s });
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

describe('⭐ the level its reader lets print (the inbox build)', () => {
  class Reader extends NotifyPolicyMixin(CapSensor) {}
  const LINE = ['log:line', 'privacy:private'];

  it('a line under it is delivered and marked not to print; at it or over it prints; an NPC has no level', () => {
    const reader = makeStuff(() => new Reader());
    MudlogApi.info('eval', Mml.compose`3 lines run`, { to: reader });
    MudlogApi.warn(Mml.compose`unknown variable: $foo`, { to: reader });
    expect(reader.received.map((f) => f.tags)).toEqual([
      ['level:info', 'category:eval', ...LINE, 'attention:quiet'],
      ['level:warn', ...LINE],
    ]);
    const npc = makeStuff(() => new CapSensor());
    MudlogApi.trace(Mml.compose`hm`, { to: npc });
    expect(npc.received[0]!.tags).toEqual(['level:trace', ...LINE]);
  });

  it('a line to a list of people is nobody\'s secret: it shows on the air', () => {
    const [a, b] = [makeStuff(() => new Reader()), makeStuff(() => new Reader())];
    MudlogApi.fatal(Mml.compose`The world reboots now.`, { to: [a, b] });
    for (const r of [a, b]) expect(r.received.map((f) => f.tags)).toEqual([['level:fatal', 'log:line']]);
  });

  it('⭐ `fatal` prints whatever the level: there is none above it to choose', () => {
    const reader = makeStuff(() => new Reader());
    expect(MUDLOG_LEVELS.at(-1)).toBe('fatal');
    for (const level of MUDLOG_LEVELS) {
      asModule('/platform/idea/api/SocialLogic#SocialLogic', () => reader.setLogLevel(level));
      MudlogApi.fatal(Mml.compose`now`, { to: reader });
    }
    expect(reader.received).toHaveLength(MUDLOG_LEVELS.length);
    for (const f of reader.received) expect(f.tags).not.toContain('attention:quiet');
  });

  it('a line landing after its command was answered goes to whoever ran it', async () => {
    const reader = makeStuff(() => new Reader());
    await ExecutionContextApi.runRoot(null, 'late', async () => {
      ExecutionContextApi.updateCurrentFrameMetadata({ causingAuthor: reader });
      MudlogApi.warn(Mml.compose`late`);
    }, { acting: { boundary: 'test' } });
    expect(reader.received.map((f) => f.body)).toEqual(['late']);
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
