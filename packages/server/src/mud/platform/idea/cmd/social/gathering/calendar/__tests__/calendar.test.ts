/**
 * The `calendar` controllers (front-page-sources W8 C3): your own calendar,
 * and `--as` an organization's or a program's. The controllers are IO —
 * the holder's seam is stubbed where it is another Api (`PressApi`,
 * `StreamApi`) and real where it is the body's own (`CalendarMixin`).
 * Output is captured by spying `Mml.fromMarkup`; refusals by `context.refuse`.
 */

import '../../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CalendarController from '../CalendarController';
import CalendarAddController from '../CalendarAddController';
import CalendarDeleteController from '../CalendarDeleteController';
import type { CalendarModel, CalendarControllerBase } from '../CalendarControllerBase';
import { PressApi } from '../../../../../../../api/press';
import { StreamApi } from '../../../../../../../api/stream';
import { MessageApi } from '../../../../../../../api/message';
import { Mml } from '../../../../../../../api/mml';
import { CommandApi } from '../../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../../api/test-harness';
import { makeStuff } from '../../../../../../../lib/security/__tests__/test-setup';
import { CalendarMixin } from '../../../../../../../lib/calendar/Calendar';
import { Agenda } from '../../../../../../../lib/calendar/Agenda';
import { Refusal } from '../../../../../../../lib/errors';
import { Program } from '../../../../../../../lib/livestream/Program';
import Good from '../../../../../../../lib/stuff/Good';
import type { CommandContext } from '../../../../../../../api/command';

class Keeper extends CalendarMixin(Good) {}

const ORG = '/compact/executive/organization/prime-minister';
const PROGRAM = '/platform/programs/cafe-hour';

describe('the calendar controllers', () => {
  let output: string[];
  let refuse: ReturnType<typeof vi.fn>;
  let ctx: CommandContext;
  let keeper: Keeper;

  beforeEach(() => {
    output = [];
    const real = Mml.fromMarkup.bind(Mml);
    vi.spyOn(Mml, 'fromMarkup').mockImplementation((s: string) => {
      output.push(s);
      return real(s);
    });
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.meta = () => b;
      b.toSelf = () => b;
      b.send = () => {};
      return b as never;
    });
    refuse = vi.fn();
    keeper = makeStuff(() => new Keeper());
    ctx = { commandGiver: keeper, note: vi.fn(), refuse } as unknown as CommandContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function run(model: CalendarModel, giver: unknown = keeper): Promise<void> {
    const ctrl: CalendarControllerBase =
      model.subcommand === 'add'
        ? makeStuff(() => new CalendarAddController())
        : model.subcommand === 'delete'
          ? makeStuff(() => new CalendarDeleteController())
          : makeStuff(() => new CalendarController());
    const context = { ...ctx, commandGiver: giver } as unknown as CommandContext;
    return TestHarnessApi.actAs(giver as never, () => ctrl.execute(model as never, context)) as Promise<void>;
  }

  const refusedWith = (): string | undefined =>
    (refuse.mock.calls.at(-1)?.[0] as { reason?: string } | undefined)?.reason;

  it('⭐ add to your own: the date, a time, the label; then the list shows it with its id', async () => {
    await run({ subcommand: 'add', date: '2027-01-02', words: '10:00 The show', zone: 'UTC', every: 'week' });
    expect(refuse).not.toHaveBeenCalled();
    const entry = keeper.getCalendar().getEntries()[0]!;
    expect(entry.getLabel()).toBe('The show');
    expect(output.at(-1)).toContain(`Added to your calendar: Saturdays at 10:00 UTC, from 2027-01-02: The show [${entry.getId()}]`);
    // Bare `calendar` leads with the day ahead (one-clock W6, its own suite);
    // the entry line it carries is the shipped one, id and all.
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code) => ({ line: Mml.text(code), topic: 'shell.result' }));
    await run({});
    expect(output.some((o) => o.includes(`The show [${entry.getId()}]`))).toBe(true);
  });

  it('each bad part is refused by its row and nothing is stored', async () => {
    const cases: Array<[CalendarModel, string]> = [
      [{ subcommand: 'add', words: 'x' }, 'calendar-needs-date'],
      [{ subcommand: 'add', date: '12/05/2026', words: 'x' }, 'bad-date'],
      [{ subcommand: 'add', date: '2026-12-05', words: '10:00 x' }, 'time-needs-zone'],
      [{ subcommand: 'add', date: '2026-12-05', words: '10:00 x', zone: 'Mars/Olympus' }, 'bad-time-zone'],
      [{ subcommand: 'add', date: '2026-12-05', words: '25:00 x', zone: 'UTC' }, 'bad-time'],
      [{ subcommand: 'add', date: '2026-12-05' }, 'calendar-needs-label'],
    ];
    for (const [model, reason] of cases) {
      await run(model);
      expect(refusedWith(), JSON.stringify(model)).toBe(reason);
    }
    expect(keeper.getCalendarEntries()).toHaveLength(0);
  });

  it('delete takes your own entry off; an unknown id is refused', async () => {
    keeper.amendCalendar({ kind: 'add', words: { date: '2026-12-24', words: 'Dinner', source: 'calendar' } });
    const id = keeper.getCalendar().getEntries()[0]!.getId();
    await run({ subcommand: 'delete', id: 'nope' });
    expect(refusedWith()).toBe('calendar-no-such-entry');
    await run({ subcommand: 'delete', id });
    expect(keeper.getCalendarEntries()).toHaveLength(0);
    expect(output.at(-1)).toContain(`Removed [${id}] from your calendar.`);
  });

  it('a body that keeps no calendar is told so by its row', async () => {
    await run({}, makeStuff(() => new Good()));
    expect(refusedWith()).toBe('no-calendar');
  });

  it('⭐ --as an organization: PressApi, the publishing-position rule refused in its row', async () => {
    const after = new Agenda([]).adding({ date: '2027-01-05', words: 'Cabinet', source: 'calendar' }, 0).agenda;
    const amend = vi.spyOn(PressApi, 'amendCalendar').mockResolvedValue(after);
    await run({ subcommand: 'add', as: `${ORG}/`, date: '2027-01-05', words: 'Cabinet' });
    expect(amend).toHaveBeenCalledWith(ORG, {
      kind: 'add',
      words: { date: '2027-01-05', words: 'Cabinet', source: 'calendar' },
    });
    expect(output.at(-1)).toContain(`Added to ${ORG}'s calendar: 2027-01-05: Cabinet`);
    amend.mockRejectedValueOnce(new Refusal('calendar-not-yours', { holder: ORG }));
    await run({ subcommand: 'add', as: ORG, date: '2027-01-05', words: 'Cabinet' });
    expect(refusedWith()).toBe('calendar-not-yours');
    vi.spyOn(PressApi, 'calendarOf').mockResolvedValue(after);
    await run({ as: ORG });
    expect(output.at(-1)).toContain(`${ORG}'s calendar:`);
    expect(keeper.getCalendarEntries()).toHaveLength(0);
  });

  it('⭐ --as a program: StreamApi, the pen refused in its row; delete by id', async () => {
    const base = { title: 'The Cafe Hour', owner: '/home/ada', ownerName: 'Ada', feeds: {}, runner: null };
    const added = new Agenda([]).adding(
      { date: '2027-01-02', words: '10:00 The Cafe Hour', zone: 'UTC', every: 'week', source: 'calendar' },
      0,
    ).agenda;
    const amend = vi
      .spyOn(StreamApi, 'amendProgram')
      .mockResolvedValue({ ok: true, program: new Program('cafe-hour', { ...base, calendar: added.toData() }) });
    await run({ subcommand: 'add', as: PROGRAM, date: '2027-01-02', words: '10:00 The Cafe Hour', zone: 'UTC', every: 'week' });
    expect(amend).toHaveBeenCalledWith('cafe-hour', {
      calendar: {
        kind: 'add',
        words: { date: '2027-01-02', words: '10:00 The Cafe Hour', zone: 'UTC', every: 'week', source: 'calendar' },
      },
    });
    amend.mockResolvedValueOnce({ ok: false, reason: 'not-your-program', facts: { name: 'cafe-hour' } });
    await run({ subcommand: 'delete', as: PROGRAM, id: 'x' });
    expect(refusedWith()).toBe('not-your-program');
    expect(amend).toHaveBeenLastCalledWith('cafe-hour', { calendar: { kind: 'remove', id: 'x' } });
    vi.spyOn(StreamApi, 'programCalendar').mockResolvedValue(null);
    await run({ as: PROGRAM });
    expect(refusedWith()).toBe('no-such-program');
  });
});
