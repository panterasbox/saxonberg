/**
 * The `calendar` controllers (front-page-sources W8 C3): your own calendar,
 * and `--as` an organization's, a program's or a body's (front-page D8);
 * `follow` and `unfollow` (front-page D9). The controllers are IO —
 * the holder's seam is stubbed where it is another Api (`PressApi`,
 * `StreamApi`) and real where it is your own (`CalendarMixin`, on an app of yours).
 * Output is captured by spying `Mml.fromMarkup`; refusals by `context.refuse`.
 */

import '../../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CalendarController from '../CalendarController';
import CalendarAddController from '../CalendarAddController';
import CalendarSnoozeController from '../CalendarSnoozeController';
import CalendarDeleteController from '../CalendarDeleteController';
import type { CalendarModel, CalendarControllerBase } from '../CalendarControllerBase';
import { PressApi } from '../../../../../../../api/press';
import { FloorApi } from '../../../../../../../api/floor';
import { AppApi } from '../../../../../../../api/app';
import CalendarFollowController from '../CalendarFollowController';
import CalendarUnfollowController from '../CalendarUnfollowController';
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
import App from '../../../../../App';
import { AetherHostMixin } from '../../../../../../../lib/augmentation/AetherHost';
import type { CommandContext } from '../../../../../../../api/command';

/** Your own calendar, and a person whose line it is on. */
class Keeper extends CalendarMixin(App) {
  override calendarKeeper(): ReturnType<App['getHost']> {
    return this.getHost();
  }
}
class Person extends AetherHostMixin(Good) {}

const ORG = '/compact/executive/organization/prime-minister';
const PROGRAM = '/platform/programs/cafe-hour';
const COMPACT = '/compact/legislature';
const GUILD = '/guild/moderators';

describe('the calendar controllers', () => {
  let output: string[];
  let refuse: ReturnType<typeof vi.fn>;
  let ctx: CommandContext;
  let keeper: Keeper;
  let me: Person;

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
    // No body anywhere unless a case stands one up; nothing on the page.
    vi.spyOn(FloorApi, 'calendarOf').mockResolvedValue(new Refusal('floor-no-such-body', { word: 'x' }));
    vi.spyOn(AppApi, 'setting').mockReturnValue('');
    keeper = makeStuff(() => new Keeper());
    me = makeStuff(() => new Person());
    me.hostApp(keeper);
    ctx = { commandGiver: me, note: vi.fn(), refuse } as unknown as CommandContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function run(model: CalendarModel, giver: unknown = me): Promise<void> {
    const ctrl: CalendarControllerBase =
      model.subcommand === 'add'
        ? makeStuff(() => new CalendarAddController())
        : model.subcommand === 'snooze'
          ? makeStuff(() => new CalendarSnoozeController())
        : model.subcommand === 'delete'
          ? makeStuff(() => new CalendarDeleteController())
          : model.subcommand === 'follow'
            ? makeStuff(() => new CalendarFollowController())
            : model.subcommand === 'unfollow'
              ? makeStuff(() => new CalendarUnfollowController())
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

  it('⭐ with a reminder, it says what was added and when you will be told; the last one is snoozed; nobody but you is reminded', async () => {
    const rows: [string, unknown][] = [];
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => (rows.push([code, facts]), { line: Mml.text(code), topic: 'act.deed' }));
    await run({ subcommand: 'snooze', span: 600 });
    expect(refusedWith()).toBe('calendar-nothing-to-snooze');
    await run({ subcommand: 'add', date: '2027-01-02', words: '10:00 The show', zone: 'UTC', remind: 1800 });
    expect(rows).toEqual([
      ['calendar-reminder-added', { label: 'The show', day: 'Saturday the 2nd of January', time: '10:00', span: '30 minutes' }],
    ]);
    const entry = keeper.getCalendarEntries()[0]!;
    expect(entry.remindS).toBe(1800);
    entry.remindedAtMs = 1;
    await run({ subcommand: 'snooze', span: 600 });
    expect(rows.at(-1)).toEqual(['calendar-snoozed', { span: '10 minutes' }]);
    expect(keeper.getCalendarEntries()[0]!.snoozedUntilMs).toBeGreaterThan(0);
    await run({ subcommand: 'add', as: ORG, date: '2027-01-02', words: 'x', remind: 1800 });
    expect(refusedWith()).toBe('calendar-reminds-its-keeper');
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

  it('somebody whose line keeps no calendar is told so by its row', async () => {
    await run({}, makeStuff(() => new Good()));
    expect(refusedWith()).toBe('no-calendar');
    await run({}, makeStuff(() => new Person()));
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
    vi.spyOn(PressApi, 'calendarOf').mockResolvedValue({ name: 'the Office of the Prime Minister', agenda: after });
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

  /** The Compact's calendar: Capital's vote open (from `openedMs` to `closesMs`), Labor's nominations. */
  function compact(openedMs: number, closesMs: number) {
    return vi.spyOn(FloorApi, 'calendarOf').mockImplementation(async (path?: string) =>
      path === undefined || path === COMPACT
        ? {
            path: COMPACT,
            name: 'the Compact',
            rows: [
              { house: 'capital', label: 'Speaker of the Capital House', phase: 'vote' as const, openedAtMs: openedMs, closesAtMs: closesMs, entry: 'Speaker of the Capital House — the vote closes' },
              { house: 'labor', label: 'Speaker of the Labor House', phase: 'nominations' as const },
            ],
          }
        : new Refusal('floor-no-such-body', { word: path }),
    );
  }

  it("⭐ --as a body: its elections' dates, the zone named once; add and delete refused as derived", async () => {
    // Mon 2027-01-04 18:00 and Tue 2027-01-12 18:00, Pacific.
    compact(Date.UTC(2027, 0, 5, 2, 0), Date.UTC(2027, 0, 13, 2, 0));
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => ({
      line: Mml.text(`${code} ${JSON.stringify(facts)}`),
      topic: 'shell.result',
    }));
    const said: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.meta = () => b;
      b.toSelf = (m: unknown) => (said.push(Mml.flatten(String(m))), b);
      b.send = () => {};
      return b as never;
    });
    await run({ as: COMPACT });
    expect(refuse).not.toHaveBeenCalled();
    const text = said.join('\n');
    expect(text).toContain('calendar-holder-head {"holder":"The Compact"}');
    expect(text).toContain(
      'calendar-body-vote {"seat":"Speaker of the Capital House","opened":"Mon 2027-01-04 18:00","closes":"Tue 2027-01-12 18:00","zone":"America/Los_Angeles"}',
    );
    expect(text).toContain('calendar-body-nominations {"seat":"Speaker of the Labor House"}');
    await run({ subcommand: 'add', as: COMPACT, date: '2027-02-01', words: 'Founding day' });
    expect(refusedWith()).toBe('calendar-derived');
    expect((refuse.mock.calls.at(-1)?.[0] as Refusal).facts).toEqual({ holder: 'The Compact' });
    await run({ subcommand: 'delete', as: COMPACT, id: 'x' });
    expect(refusedWith()).toBe('calendar-derived');
  });

  it('⭐ follow and unfollow: a body by its calendar name, a default already followed, unfollowed for good', async () => {
    vi.spyOn(FloorApi, 'calendarOf').mockImplementation(async (path?: string) =>
      path === undefined || path === COMPACT
        ? { path: COMPACT, name: 'the Compact', rows: [] }
        : path === GUILD
          ? { path: GUILD, name: "the Moderators' Guild", rows: [] }
          : new Refusal('floor-no-such-body', { word: path }),
    );
    const worded: Array<[string, unknown]> = [];
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
      worded.push([code, facts]);
      return { line: Mml.text(code), topic: 'act.deed' };
    });
    await run({ subcommand: 'follow', path: GUILD });
    await run({ subcommand: 'follow', path: `${GUILD}/` });
    await run({ subcommand: 'follow', path: COMPACT });
    await run({ subcommand: 'unfollow', path: COMPACT });
    await run({ subcommand: 'unfollow', path: COMPACT });
    expect(worded).toEqual([
      ['calendar-followed', { holder: "the Moderators' Guild" }],
      ['calendar-already-followed', { holder: "the Moderators' Guild" }],
      ['calendar-already-followed', { holder: 'the Compact' }],
      ['calendar-unfollowed', { holder: 'the Compact' }],
      ['calendar-not-following', { holder: 'the Compact' }],
    ]);
    expect(keeper.calendarFollows([COMPACT])).toEqual([GUILD]);
  });

  it('follow: a path that keeps no public calendar — or none at all — is refused by its row', async () => {
    vi.spyOn(PressApi, 'calendarOf').mockRejectedValue(new Refusal('calendar-no-holder', { holder: '/test/no-calendar' }));
    await run({ subcommand: 'follow', path: '/test/no-calendar' });
    expect(refusedWith()).toBe('calendar-not-followable');
    await run({ subcommand: 'follow' });
    expect(refusedWith()).toBe('calendar-follow-what');
    await run({ subcommand: 'unfollow', path: '/test/no-calendar' });
    expect(refusedWith()).toBe('calendar-not-followable');
    vi.spyOn(StreamApi, 'programListing').mockResolvedValue(null);
    await run({ subcommand: 'follow', path: PROGRAM });
    expect(refusedWith()).toBe('calendar-not-followable');
    await run({ subcommand: 'follow', path: GUILD }, makeStuff(() => new Good()));
    expect(refusedWith()).toBe('no-calendar');
  });

  it("follow an organization by its label, a program by its title said mid-sentence", async () => {
    vi.spyOn(PressApi, 'calendarOf').mockResolvedValue({ name: 'the Office of the Prime Minister', agenda: new Agenda([]) });
    vi.spyOn(StreamApi, 'programListing').mockResolvedValue({ name: 'cafe-hour', title: 'The Cafe Hour', live: false, feeds: {} });
    vi.spyOn(StreamApi, 'programCalendar').mockResolvedValue(new Agenda([]));
    const worded: Array<[string, unknown]> = [];
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
      worded.push([code, facts]);
      return { line: Mml.text(code), topic: 'act.deed' };
    });
    await run({ subcommand: 'follow', path: ORG });
    await run({ subcommand: 'follow', path: PROGRAM });
    expect(worded).toEqual([
      ['calendar-followed', { holder: 'the Office of the Prime Minister' }],
      ['calendar-followed', { holder: 'the Cafe Hour' }],
    ]);
  });
  it("⭐ follow and unfollow by NAME (owner, W5b): the Compact, a program's title, a masthead — one rule, the path read as ever", async () => {
    vi.spyOn(FloorApi, 'calendarOf').mockImplementation(async (path?: string) =>
      path === undefined || path === COMPACT
        ? { path: COMPACT, name: 'the Compact', rows: [] }
        : new Refusal('floor-no-such-body', { word: path }),
    );
    // The front page lists the Office; the featured broadcast is the Cafe Hour.
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === 'press.frontPage' ? ORG : key === 'stream.featuredProgram' ? 'cafe-hour' : '',
    );
    vi.spyOn(PressApi, 'calendarOf').mockImplementation(async (path: string) => {
      if (path === ORG) return { name: 'the Office of the Prime Minister', agenda: new Agenda([]) };
      throw new Refusal('calendar-no-holder', { holder: path });
    });
    vi.spyOn(StreamApi, 'programListing').mockResolvedValue({ name: 'cafe-hour', title: 'The Cafe Hour', live: false, feeds: {} });
    vi.spyOn(StreamApi, 'programCalendar').mockResolvedValue(new Agenda([]));
    const worded: Array<[string, unknown]> = [];
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
      worded.push([code, facts]);
      return { line: Mml.text(code), topic: 'act.deed' };
    });
    await run({ subcommand: 'unfollow', path: 'the Compact' });
    await run({ subcommand: 'follow', path: 'the Compact' });
    await run({ subcommand: 'unfollow', path: 'The Cafe Hour' });
    await run({ subcommand: 'follow', path: 'cafe hour' });
    await run({ subcommand: 'follow', path: 'the office of the prime minister' });
    // A path still works beside a name.
    await run({ subcommand: 'unfollow', path: ORG });
    await run({ subcommand: 'follow', path: 'Office of the Prime Minister' });
    expect(worded).toEqual([
      ['calendar-unfollowed', { holder: 'the Compact' }],
      ['calendar-followed', { holder: 'the Compact' }],
      ['calendar-unfollowed', { holder: 'the Cafe Hour' }],
      ['calendar-followed', { holder: 'the Cafe Hour' }],
      ['calendar-already-followed', { holder: 'the Office of the Prime Minister' }],
      ['calendar-unfollowed', { holder: 'the Office of the Prime Minister' }],
      ['calendar-followed', { holder: 'the Office of the Prime Minister' }],
    ]);
    expect(keeper.calendarFollows([COMPACT, ORG, PROGRAM])).toEqual([COMPACT, ORG, PROGRAM]);
  });

  it('a name that matches no calendar you can see keeps the shipped refusal', async () => {
    vi.spyOn(FloorApi, 'calendarOf').mockImplementation(async (path?: string) =>
      path === undefined || path === COMPACT
        ? { path: COMPACT, name: 'the Compact', rows: [] }
        : new Refusal('floor-no-such-body', { word: path }),
    );
    await run({ subcommand: 'follow', path: 'the Moderators' });
    expect(refusedWith()).toBe('calendar-not-followable');
    await run({ subcommand: 'unfollow', path: 'the Lounge' });
    expect(refusedWith()).toBe('calendar-not-followable');
    expect(keeper.calendarFollows([COMPACT])).toEqual([COMPACT]);
  });
});
