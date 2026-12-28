/**
 * ⭐⭐ Two people, each with a Clock on their line, bound through the shipped
 * views: `with` names what is yours or to hand, and nobody else's Clock and no
 * clock in another room ever answers, whichever way it is named.
 */

import '../../../../../../../test-bootstrap';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AlarmController from '../AlarmController';
import AlarmCancelController from '../AlarmCancelController';
import TimerController from '../TimerController';
import TimerCancelController from '../TimerCancelController';
import StopwatchStartController from '../stopwatch/StopwatchStartController';
import WindController from '../../WindController';
import AdjustController from '../../AdjustController';
import AlarmClock from '../../../../../thing/AlarmClock';
import StopwatchThing from '../../../../../thing/Stopwatch';
import ClockApp from '../../../../ClockApp';
import { HasLineMixin } from '../../../../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../../../../lib/credential/CredentialWallet';
import { AetherMixin } from '../../../../../../lib/message/Aether';
import { CommandGiverMixin, type Affordance } from '../../../../../../lib/command/CommandGiver';
import { EnvironmentMixin } from '../../../../../../lib/shell/Environment';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { Body, withHands } from '../../../../../../lib/slot/__tests__/carrying-fixture';
import Location from '../../../../../../lib/place/Location';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../../../api/command';
import { CommandLineApi } from '../../../../../../api/command-line';
import { ContainmentApi } from '../../../../../../api/containment';
import { EventApi } from '../../../../../../api/event';
import { StuffApi } from '../../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { makeStuff, stampTemplatePathForTest } from '../../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

const CMD = fileURLToPath(new URL('../../../../../../../../../content/platform/content/platform/cmd/', import.meta.url));
const CONTROLLERS: Record<string, new () => unknown> = {
  alarm: AlarmController,
  'alarm cancel': AlarmCancelController,
  timer: TimerController,
  'timer cancel': TimerCancelController,
  'stopwatch start': StopwatchStartController,
  wind: WindController,
  adjust: AdjustController,
};

class Person extends EnvironmentMixin(
  HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(CommandGiverMixin(Body))))),
) {}

let here: Location;
let me: Person;
let them: Person;

function person(name: string, place: Location): Person {
  const p = makeStuff(() => new Person());
  p.setShortDescription(name);
  withHands(p);
  p.setLifecycleState('alive');
  p.setKeywords([name]);
  stampTemplatePathForTest(p, `/platform/agent/Avatar/${name}`);
  ContainmentApi.move(p, place);
  // Their line reaches them, and its apps run.
  vi.spyOn(p, 'appRefusal').mockReturnValue(null);
  p.hostApp(makeStuff(() => new ClockApp()));
  return p;
}
const clockOf = (p: Person): ClockApp => p.getHostedApps()[0] as unknown as ClockApp;

/** `me` types it, through the shipped view and its controller; the refusal of the binder, if there was one. */
async function type(text: string): Promise<string | null> {
  const verb = text.split(' ')[0]!;
  const at = verb === 'wind' || verb === 'adjust' ? `device/${verb}` : `device/clock/${verb}`;
  const def = CommandDefinition.fromYaml(readFileSync(`${CMD}${at}.yaml`, 'utf-8'), at);
  await CommandApi.resolveValidators(def);
  // Everybody here is awake and well: what a slot binds is the question.
  def._resolvedValidators = [];
  const g = me as unknown as { getAffordances(): Affordance[]; _runChain(p: unknown, o: unknown): Promise<CommandContext> };
  vi.spyOn(g, 'getAffordances').mockReturnValue([{ command: def, source: me, bucket: 'self' } as Affordance]);
  vi.spyOn(me as never, '_executeOne').mockImplementation((async (_c: CommandDefinition, model: CommandModel, ctx: CommandContext) => {
    const sub = (model as { subcommand?: string }).subcommand;
    const c = makeStuff(() => new CONTROLLERS[sub ? `${verb} ${sub}` : verb]!() as Stuff) as unknown as { execute(m: unknown, c: unknown): Promise<void> };
    vi.spyOn(c as never, 'sayRows').mockResolvedValue(undefined as never);
    const asked = { commandGiver: me, note: () => {}, refuse: () => {}, location: here } as unknown as CommandContext;
    void ctx;
    await c.execute(model, asked);
  }) as never);
  const outer = CommandApi.createCommandContext({
    commandGiver: me as never, location: here as never, commandText: text, executionId: 'test', commandId: 'test', verb: '', command: undefined as never,
  });
  const ran = await TestHarnessApi.actAs(g as never, () => g._runChain(CommandLineApi.parsePipeline(text).commands[0]!, outer));
  const failed = ran.getNotes().find((n) => n.kind === 'validator-failed') as { detail?: string } | undefined;
  return failed?.detail ?? null;
}

beforeEach(() => {
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 1_000_000);
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
  here = makeStuff(() => new Location());
  me = person('ann', here);
  them = person('bob', here);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('another person\'s Clock', () => {
  it('⭐ is not set, read or cancelled through `with`, beside them or not', async () => {
    const theirs = clockOf(them);
    theirs.remindAt('06:00', 'work', true);
    theirs.remindIn(600, 'tea');
    const kept = (): string => JSON.stringify([theirs.reminders('hour'), theirs.reminders('span').map((t) => t.label), theirs.isStopwatchRunning()]);
    const before = kept();
    for (const place of [here, makeStuff(() => new Location())]) {
      ContainmentApi.move(them, place);
      for (const named of [`#${theirs.stuffId}`, `#${them.stuffId}:~apps`]) {
        for (const line of ['alarm 03:00 boo', 'alarm cancel 06:00', 'timer 5s boo', 'timer cancel tea', 'stopwatch start']) {
          await type(`${line} with ${named}`);
          expect(kept(), `${line} with ${named}`).toBe(before);
        }
      }
    }
  });

  it('your own still answers, bare or by name', async () => {
    const mine = clockOf(me);
    expect(await type('alarm 07:00')).toBeNull();
    expect(await type(`timer 4m tea with #${mine.stuffId}`)).toBeNull();
    expect([mine.reminders('hour').length, mine.reminders('span').length]).toEqual([1, 1]);
  });

  it('⭐ nor by code: nobody else sets it, takes one off, makes it go off, or speaks as it', async () => {
    const theirs = clockOf(them);
    await TestHarnessApi.actAs(me as never, async () => {
      expect(() => theirs.remindAt('03:00', 'boo', false)).toThrow();
      expect(() => theirs.remindIn(5, 'boo')).toThrow();
      expect(() => theirs.cancelReminder('hour', '06:00')).toThrow();
      expect(() => theirs.goOff({ kind: 'span', label: 'boo', spanS: 1, leftS: 0 })).toThrow();
      expect(() => them.alert({ kind: 'alarm', about: 'boo' })).toThrow();
    });
    await TestHarnessApi.actAs(them as never, async () => {
      expect(theirs.remindIn(5, 'mine').label).toBe('mine');
    });
  });
});

describe('a clock in another room', () => {
  it('⭐ is out of reach of every one of them; the one beside you is not', async () => {
    const clock = (place: Location): AlarmClock => {
      const c = makeStuff(() => new AlarmClock());
      c.setShortDescription('alarm clock');
      c.setKeywords(['clock']);
      ContainmentApi.move(c, place);
      return c;
    };
    const far = clock(makeStuff(() => new Location()));
    const watch = makeStuff(() => new StopwatchThing());
    ContainmentApi.move(watch, far.getContainer()!);
    const dial = far.reminderClockS();
    for (const line of [`alarm 03:00 with #${far.stuffId}`, `wind #${far.stuffId}`, `adjust #${far.stuffId} 04:00`, `stopwatch start with #${watch.stuffId}`]) {
      expect(await type(line), line).toMatch(/can't (reach|wind|adjust)/);
    }
    expect([far.reminders('hour'), far.reminderClockS(), watch.isStopwatchRunning()]).toEqual([[], dial, false]);
    const near = clock(here);
    expect(await type(`alarm 03:00 with #${near.stuffId}`)).toBeNull();
    expect(near.reminders('hour')).toHaveLength(1);
  });
});
