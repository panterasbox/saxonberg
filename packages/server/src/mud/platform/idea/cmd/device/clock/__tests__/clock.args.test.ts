/** What each line a player types at a clock binds to. */

import '../../../../../../../test-bootstrap';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CommandApi, type CommandContributions } from '../../../../../../api/command';
import { CommandLineApi } from '../../../../../../api/command-line';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import Good from '../../../../../../lib/stuff/Good';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import Hourglass from '../../../../../thing/Hourglass';
import AlarmClock from '../../../../../thing/AlarmClock';
import Stopwatch from '../../../../../thing/Stopwatch';
import ClockApp from '../../../../ClockApp';
import Avatar from '../../../../../../lib/character/Avatar';
import Location from '../../../../../../lib/place/Location';
import { Body } from '../../../../../../lib/slot/__tests__/carrying-fixture';
import { ContainmentApi } from '../../../../../../api/containment';
import type { Containable } from '../../../../../../lib/spatial/Containable';

const CMD = fileURLToPath(new URL('../../../../../../../../../content/platform/content/platform/cmd/', import.meta.url));

/** The model a line makes, its objects by the words that name them. */
function bound(view: string, line: string): Record<string, unknown> {
  const def = CommandDefinition.fromYaml(readFileSync(`${CMD}${view}.yaml`, 'utf-8'), view);
  const built = CommandApi.assemble(CommandLineApi.parsePipeline(line).commands[0]!, def, {
    commandGiver: {} as never,
    location: {} as never,
  });
  if ('error' in built) throw new Error(`${line}: ${JSON.stringify(built)}`);
  return Object.fromEntries(
    Object.entries(built.model as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, typeof v === 'object' && v !== null && 'raw' in v ? (v as { raw: string }).raw : v]),
  );
}

describe('the lines a clock takes', () => {
  const TIMER = 'device/clock/timer';
  const STOPWATCH = 'device/clock/stopwatch';
  const ALARM = 'device/clock/alarm';
  const CALENDAR = 'social/gathering/calendar';

  it.each([
    [TIMER, 'timer', {}],
    [TIMER, 'timer 4m tea', { span: 240, label: 'tea' }],
    [TIMER, 'timer 10m', { span: 600 }],
    [TIMER, 'timer 2 hours the slow bread with hourglass', { span: 7200, label: 'the slow bread', timekeeper: 'hourglass' }],
    [TIMER, 'timer 4m with hourglass', { span: 240, timekeeper: 'hourglass' }],
    [TIMER, 'timer cancel', { subcommand: 'cancel' }],
    [TIMER, 'timer cancel tea', { subcommand: 'cancel', label: 'tea' }],
    [STOPWATCH, 'stopwatch', {}],
    [STOPWATCH, 'stopwatch lap', { subcommand: 'lap' }],
    [STOPWATCH, 'stopwatch start with stopwatch', { subcommand: 'start', timekeeper: 'stopwatch' }],
    [ALARM, 'alarm', {}],
    [ALARM, 'alarm 07:00 --every day', { time: '07:00', every: 'day' }],
    [ALARM, 'alarm 07:00 work with bell', { time: '07:00', label: 'work', timekeeper: 'bell' }],
    [ALARM, 'alarm cancel 08:00', { subcommand: 'cancel', which: '08:00' }],
    [CALENDAR, 'calendar add 2027-01-02 10:00 The show --remind 30m', { subcommand: 'add', date: '2027-01-02', words: '10:00 The show', remind: 1800 }],
    [CALENDAR, 'calendar snooze', { subcommand: 'snooze', span: 600 }],
    [CALENDAR, 'calendar snooze 1h', { subcommand: 'snooze', span: 3600 }],
  ])('%s: `%s`', (view, line, model) => {
    expect(bound(view, line)).toEqual(model);
  });

  it('⭐ each comes from what does it: the Clock all three, a thing its own, and a person only the count in their head', () => {
    const offered = (c: { commandContributions: CommandContributions }, bucket: 'self' | 'inventory' | 'environment'): string[] =>
      [TIMER, STOPWATCH, ALARM].filter((view) => (c.commandContributions[bucket] ?? []).includes(`platform/cmd/${view}.yaml`));
    expect(offered(Avatar, 'self')).toEqual([TIMER]);
    expect(offered(ClockApp, 'self')).toEqual([TIMER, STOPWATCH, ALARM]);
    for (const bucket of ['inventory', 'environment'] as const) {
      expect(offered(Hourglass, bucket)).toEqual([TIMER]);
      expect(offered(Stopwatch, bucket)).toEqual([STOPWATCH]);
      expect(offered(AlarmClock, bucket)).toEqual([ALARM]);
    }
  });
});

describe('what `with` names must keep what is asked of it', () => {
  /** What the slot answers of `it`, for a line that names it. */
  async function refusal(verb: 'timer' | 'alarm' | 'stopwatch', it: Stuff): Promise<string | undefined> {
    const def = CommandDefinition.fromYaml(readFileSync(`${CMD}device/clock/${verb}.yaml`, 'utf-8'), `device/clock/${verb}`);
    await CommandApi.resolveValidators(def);
    // They stand in one room with it: what it can do is the only question.
    const here = makeStuff(() => new Location());
    const me = makeStuff(() => new Body());
    for (const c of [me, it] as (Stuff & Containable)[]) ContainmentApi.move(c, here);
    const slot = def.args.find((a) => a.name === 'timekeeper')!;
    for (const check of slot._resolvedValidators ?? []) {
      const said = check({ stuff: it, raw: 'it' }, 'timekeeper', { commandGiver: me, location: here } as never, undefined as never);
      if (said !== undefined) return said;
    }
    return undefined;
  }
  const called = <T extends Good>(make: () => T, name: string): T => {
    const it = makeStuff(make);
    it.setShortDescription(name);
    return it;
  };

  it('each verb in its own words, of a mug and of a clock of the other kind', async () => {
    const mug = called(() => new Good(), 'mug');
    const glass = called(() => new Hourglass(), 'hourglass');
    glass.setIntervalS(60);
    const bell = called(() => new AlarmClock(), 'alarm clock');
    expect(await refusal('timer', mug)).toBe("a mug doesn't count down");
    expect(await refusal('timer', bell)).toBe("an alarm clock doesn't count down");
    expect(await refusal('timer', glass)).toBeUndefined();
    expect(await refusal('alarm', mug)).toBe('a mug has no alarm to set');
    expect(await refusal('alarm', glass)).toBe(`${glass.getPresentation()} has no alarm to set`);
    expect(await refusal('alarm', bell)).toBeUndefined();
    expect(await refusal('stopwatch', glass)).toBe(`${glass.getPresentation()} isn't a stopwatch`);
  });
});
