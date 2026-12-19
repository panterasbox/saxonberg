/**
 * ⭐ The scheduler and the reboot:
 *
 * - `cancelForRestart` ends, with `restart`, only the engagements of a
 *   CONNECTED body — a craft's voyage, an NPC's beat, a disconnected body's
 *   act are left as a stop leaves them, to re-arm at boot;
 * - in a reboot's last minute, starting an act that cannot finish before
 *   zero warns its actor, and the act still starts.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SchedulerApi, type Engagement, type DurativeActivity } from '../../../api/scheduler';
import { WorldClockApi } from '../../../api/worldclock';
import { AppApi, type ScheduledReboot } from '../../../api/app';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { MessageApi } from '../../../api/message';
import { EngagedMixin, type EngagementSlot } from '../Engaged';
import { SensorMixin } from '../../message/Sensor';
import { Idea } from '../../stuff/Idea';
import { makeStuff, withRootContext } from '../../security/__tests__/test-setup';
import { AppLogic } from '../../../platform/idea/api/AppLogic';
import { EventApi } from '../../../api/event';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { Stuff } from '../../stuff/Stuff';
import { Mml } from '../../../api/mml';
import { CommandApi } from '../../../api/command';

class Body extends SensorMixin(EngagedMixin(Idea)) {
  public connected = false;
  protected override handleEnvelope(): void {}
  public isConnected(): boolean {
    return this.connected;
  }
}

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

/** A long act that says its own line when it stops. */
class Stitching implements DurativeActivity {
  engagementId = '';
  type = 'test-stitching';
  startedAt = 0;
  cancelable = true;
  readonly slots: ReadonlySet<EngagementSlot> = new Set<EngagementSlot>(['hands']);
  readonly replaceableBy: readonly string[] = [];
  readonly interruptibleBy: ReadonlySet<never> = new Set<never>();
  endedBy?: Engagement['endedBy'];
  aborted: string | null = null;
  constructor(public readonly actor: Engagement['actor'], public readonly duration: number) {}
  onStart(): void {}
  onComplete(): void { this.endedBy = 'completed'; }
  onAbort(reason: string): void { this.aborted = reason; }
}

function reboot(inMs: number, zero = false): ScheduledReboot {
  return {
    at: Date.now() + inMs,
    reason: '',
    by: 'box',
    counting: true,
    left: '',
    zero: zero ? { since: Date.now(), estimateMs: null, estimate: '' } : null,
  };
}

describe('SchedulerRegistry — the reboot', () => {
  let connected: Body;
  let away: Body;
  let lines: string[];
  let next: ScheduledReboot | null;
  beforeEach(async () => {
    WorldClockApi._resetForTesting();
    SchedulerApi._clearAllForTesting();
    StuffApi.clearAll();
    await makeRegistry();
    vi.spyOn(AppApi, 'setting').mockReturnValue('');
    next = null;
    vi.spyOn(AppApi, 'scheduledReboot').mockImplementation(() => next);
    connected = makeStuff(() => new Body());
    connected.connected = true;
    away = makeStuff(() => new Body());
    const real = MixinApi.isHasInteractive.bind(MixinApi);
    vi.spyOn(MixinApi, 'isHasInteractive').mockImplementation(((o: Stuff) =>
      o === (connected as unknown as Stuff) || o === (away as unknown as Stuff) || real(o)) as never);
    lines = [];
    // The warning is a row's: echo the row a real catalogue would word.
    vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string, facts: Record<string, string>) =>
      code === 'reboot-act-stops'
        ? { line: Mml.text(`The world reboots in ${facts.left}; this will stop when it does.`), topic: 'session.notice' }
        : null) as never);
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const chain = {
        topic: () => chain,
        toSelf: (m: Mml) => {
          lines.push(m.toString());
          return chain;
        },
        send: () => undefined,
      };
      return chain as never;
    });
  });
  afterEach(() => {
    SchedulerApi._clearAllForTesting();
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ restart ends a connected body’s act with its own line, and leaves the rest standing', () => {
    const mine = new Stitching(connected as never, 3_600_000);
    const theirs = new Stitching(away as never, 3_600_000);
    SchedulerApi.start(mine);
    SchedulerApi.start(theirs);
    // Only the reboot's zero may call it: run it as that caller.
    const ended = withRootContext(Object.create(AppLogic.prototype), 'reachZero', () => SchedulerApi.cancelForRestart());
    expect(ended).toBe(1);
    expect(mine.aborted).toBe('restart');
    expect(mine.endedBy).toBe('restart');
    expect(theirs.aborted).toBeNull();
    expect(SchedulerApi.getEngagementById(theirs.engagementId)).toBe(theirs);
  });

  it('in the last minute, a long act is warned — and starts', async () => {
    next = reboot(40_000);
    const act = new Stitching(connected as never, 3_600_000);
    const r = SchedulerApi.start(act);
    expect(r.ok).toBe(true);
    await vi.waitFor(() => expect(lines.length).toBeGreaterThan(0));
    expect(CommandApi.wordReason).toHaveBeenCalledWith('reboot-act-stops', { left: '40 seconds' });
    expect(lines).toContain('The world reboots in 40 seconds; this will stop when it does.');
    expect(SchedulerApi.getEngagementById(act.engagementId)).toBe(act);
  });

  it('an act that finishes before zero, a reboot further off, and zero itself warn nothing', async () => {
    next = reboot(40_000);
    SchedulerApi.start(new Stitching(connected as never, 10_000));
    next = reboot(5 * 60_000);
    SchedulerApi.start(new Stitching(away as never, 3_600_000));
    await new Promise((r) => setImmediate(r));
    expect(lines).toEqual([]);
  });
});
