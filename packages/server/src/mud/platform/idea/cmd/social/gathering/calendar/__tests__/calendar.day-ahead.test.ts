/**
 * Bare `calendar` — the day ahead (one-clock W6, D4): the world's time and
 * date, the next sunrise or sunset where you stand, the hours of the
 * business you stand in, then your entries, every span in REAL time.
 *
 * The clock is pinned by overriding the controller's two clock reads; the
 * sky (`CelestialApi`) and the house lookup (`EmploymentApi.businessAt`)
 * are stubbed, the house itself is real. Lines are worded by the shipped
 * rows, so the assertions are the transcript's words. Every real span is
 * derived through `WorldClockApi.toRealSeconds` / `toGameSeconds` — never a
 * literal scale.
 */

import '../../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import CalendarController from '../CalendarController';
import type { CalendarModel } from '../CalendarControllerBase';
import { CelestialApi } from '../../../../../../../api/celestial';
import { CommandApi } from '../../../../../../../api/command';
import { EmploymentApi } from '../../../../../../../api/employment';
import { GrammarApi } from '../../../../../../../api/grammar';
import { MessageApi } from '../../../../../../../api/message';
import { Mml } from '../../../../../../../api/mml';
import { TestHarnessApi } from '../../../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../../../api/worldclock';
import { FloorApi } from '../../../../../../../api/floor';
import { AppApi } from '../../../../../../../api/app';
import { PressApi } from '../../../../../../../api/press';
import { StreamApi } from '../../../../../../../api/stream';
import { AppSettingKeys } from '../../../../../../../lib/config/AppSettings';
import { Agenda } from '../../../../../../../lib/calendar/Agenda';
import { Refusal } from '../../../../../../../lib/errors';
import { CultureApi } from '../../../../../../../api/culture';
import { DocumentApi } from '../../../../../../../api/document';
import { DefaultCalendar } from '../../../../../../../lib/time/DefaultCalendar';
import type { StoredDocument } from '../../../../../../../lib/document/StoredDocument';
import { makeStuff } from '../../../../../../../lib/security/__tests__/test-setup';
import { CalendarMixin } from '../../../../../../../lib/calendar/Calendar';
import Good from '../../../../../../../lib/stuff/Good';
import App from '../../../../../App';
import { AetherHostMixin } from '../../../../../../../lib/augmentation/AetherHost';
import BusinessEntity from '../../../../../Business';
import ReasonCatalogue from '../../../../../catalogue/ReasonCatalogue';
import type { CommandContext } from '../../../../../../../api/command';
import type { BusinessStuff } from '../../../../../../../api/employment';

/** Your own calendar, and a person whose line it is on. */
class Keeper extends CalendarMixin(App) {
  override calendarKeeper(): ReturnType<App['getHost']> {
    return this.getHost();
  }
}
class Person extends AetherHostMixin(Good) {}

const HOUR = 3600;
const DAY = 24 * HOUR;
/** 14:20 on day 3 (weekday 3, Fourday) of Arienle, year 1 — the transcript's hour. */
const NOW_S = 3 * DAY + 14 * HOUR + 20 * 60;
/** Saturday 2027-01-02, 00:00 UTC — the wall clock the test stands at. */
const NOW_MS = Date.UTC(2027, 0, 2, 0, 0, 0);

/** The world clock the controller reads — the transcript's hour unless a test moves it. */
let pinnedS = NOW_S;

class PinnedCalendar extends CalendarController {
  protected override nowS(): number {
    return pinnedS;
  }
  protected override nowMs(): number {
    return NOW_MS;
  }
}

/** Where a reason's row sits under `reasons/`, found by its word. */
function reasonRel(code: string): string {
  const root = fileURLToPath(new URL(`../../../../../../../../../../content/platform/content/reasons/`, import.meta.url));
  const hit = (readdirSync(root, { recursive: true }) as string[]).find((f) => f === `${code}.yaml` || f.endsWith(`/${code}.yaml`));
  if (!hit) throw new Error(`no reason row for ${code}`);
  return hit.slice(0, -5);
}

/** ⭐ A shipped reason row, worded as the game words it. */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>): { line: Mml; topic: string } | null {
  const file = fileURLToPath(
    new URL(`../../../../../../../../../../content/platform/content/reasons/${reasonRel(code)}.yaml`, import.meta.url),
  );
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${reasonRel(code)}`);
  expect(row.mismatch(facts)).toBeNull();
  return { line: row.say(facts), topic: row.getTopic() };
}

const flat = (m: unknown): string => Mml.flatten(String(m));

/** What the phone says for `gameS` of world time. */
const realSpan = (gameS: number): string => GrammarApi.aboutSpan(WorldClockApi.toRealSeconds(gameS));

describe('bare `calendar` — the day ahead, in real time (one-clock W6)', () => {
  let said: string[];
  let keeper: Keeper;
  let me: Person;
  let place: Good;
  let house: BusinessStuff | null;

  /** The culture rows the store holds (none keeps a holiday unless a test says so). */
  let cultures: Array<{ path: string; data: Record<string, unknown> }>;

  beforeEach(() => {
    said = [];
    pinnedS = NOW_S;
    cultures = [];
    CultureApi.cultures().forget();
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation(async () =>
      cultures.map(
        (c) => ({ getPath: () => c.path, getKind: () => 'culture', getData: () => c.data }) as unknown as StoredDocument,
      ),
    );
    const chain = {
      topic: () => chain,
      meta: () => chain,
      toSelf: (m: unknown) => (said.push(flat(m)), chain),
      toPeers: () => chain,
      send: () => undefined,
    };
    vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => wordRow(code, facts));
    // A game entry books its ping on the world clock; the ping is not this suite's.
    vi.spyOn(WorldClockApi, 'at').mockReturnValue({ cancel: () => undefined } as never);
    keeper = makeStuff(() => new Keeper());
    me = makeStuff(() => new Person());
    me.hostApp(keeper);
    place = makeStuff(() => new Good());
    house = null;
    vi.spyOn(EmploymentApi, 'businessAt').mockImplementation(() => house);
    vi.spyOn(CelestialApi, 'currentSeason').mockResolvedValue('summer');
    sky({ day: true, nextInS: WorldClockApi.toGameSeconds(85 * 60) });
    // Nothing followed unless a case stocks the defaults.
    vi.spyOn(FloorApi, 'calendarOf').mockResolvedValue(new Refusal('floor-no-such-body', { word: 'x' }));
    vi.spyOn(AppApi, 'setting').mockReturnValue('');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The sky where you stand: day or night, and the next change `nextInS` game seconds on (0 = polar). */
  function sky(opts: { day: boolean; nextInS: number }): void {
    vi.spyOn(CelestialApi, 'nextSunChange').mockResolvedValue(
      opts.nextInS > 0 ? { which: opts.day ? 'sunset' : 'sunrise', atS: NOW_S + opts.nextInS, inS: opts.nextInS } : null,
    );
  }

  function business(name: string, hours: unknown): BusinessStuff {
    const b = makeStuff(() => new BusinessEntity());
    b.setName(name);
    b.setOpeningHours(hours);
    return b as unknown as BusinessStuff;
  }

  async function calendar(where: unknown = place): Promise<string[]> {
    const ctrl = makeStuff(() => new PinnedCalendar());
    const context = {
      commandGiver: me,
      location: where,
      note: vi.fn(),
      refuse: vi.fn(),
    } as unknown as CommandContext;
    await TestHarnessApi.actAs(me as never, () => ctrl.execute({} as CalendarModel, context));
    expect(said).toHaveLength(1);
    return said[0]!.split('\n').filter((l) => l.length > 0);
  }

  it("⭐ the transcript's shape: now, the sun, the place, your entries", async () => {
    house = business("Dave's Bar", [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }]);
    const entry = keeper.addCalendarEntry({ label: 'stitches out', whenGameS: NOW_S + 9 * HOUR, source: 'treat' });
    const lines = await calendar();
    expect(lines[0]).toBe('Now: 14:20, Fourday the 4th of Arienle.');
    expect(lines[1]).toBe('  Sunset in about 1 hour 25 minutes.');
    expect(lines[2]).toBe("  Dave's Bar is open around the clock.");
    expect(lines[3]).toBe('  Your entries:');
    expect(lines[4]).toMatch(new RegExp(`^ {4}.*: stitches out \\[${entry.id}\\]  \\(in ${realSpan(9 * HOUR)}\\)$`));
    expect(lines).toHaveLength(5);
  });

  it('at night the line is the sunrise', async () => {
    sky({ day: false, nextInS: 7 * HOUR });
    const lines = await calendar();
    expect(lines[1]).toBe(`  Sunrise in ${realSpan(7 * HOUR)}.`);
  });

  it('a polar day or night (no sun change comes) says no sun line', async () => {
    sky({ day: true, nextInS: 0 });
    const lines = await calendar();
    expect(lines.some((l) => /Sunset|Sunrise/.test(l))).toBe(false);
    expect(lines[1]).toBe('  Nothing on your calendar.');
  });

  it('a business closing, then opening, by its authored hours (the testbed hall)', async () => {
    house = business('the testbed hall', [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [8, 22] }]);
    let lines = await calendar();
    expect(lines[2]).toBe(`  The testbed hall closes in ${realSpan(22 * HOUR - (14 * HOUR + 20 * 60))}.`);
    said = [];
    house = business('the testbed hall', [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [16, 22] }]);
    lines = await calendar();
    expect(lines[2]).toBe(`  The testbed hall opens in ${realSpan(16 * HOUR - (14 * HOUR + 20 * 60))}.`);
  });

  it('no business here, or one with no hours authored: no place line', async () => {
    let lines = await calendar();
    expect(lines.some((l) => /open|close/.test(l))).toBe(false);
    said = [];
    house = business('the testbed hall', []);
    lines = await calendar();
    expect(lines.some((l) => /testbed hall/i.test(l))).toBe(false);
  });

  it('nowhere at all: the time, then your calendar', async () => {
    const lines = await calendar(null);
    expect(lines).toEqual(['Now: 14:20, Fourday the 4th of Arienle.', '  Nothing on your calendar.']);
  });

  it("⭐ a wall entry's span is real already; a game entry's is turned real", async () => {
    keeper.amendCalendar({
      kind: 'add',
      words: { date: '2027-01-02', words: '09:00 The show', zone: 'UTC', source: 'calendar' },
    });
    keeper.addCalendarEntry({ label: 'stitches out', whenGameS: NOW_S + 2 * DAY, source: 'treat' });
    const lines = await calendar();
    const show = lines.find((l) => l.includes('The show'))!;
    const stitches = lines.find((l) => l.includes('stitches out'))!;
    expect(show).toMatch(/\(in about 9 hours\)$/);
    expect(stitches).toMatch(new RegExp(`\\(in ${realSpan(2 * DAY)}\\)$`));
  });

  it('an overdue entry keeps its shipped line and has no span', async () => {
    keeper.addCalendarEntry({ label: 'stitches out', whenGameS: NOW_S - HOUR, source: 'treat' });
    const lines = await calendar();
    const line = lines.find((l) => l.includes('stitches out'))!;
    expect(line).toMatch(/stitches out — overdue \[\w+\]$/);
  });

  it("⭐ the followed calendars lead your entries, marked by whose; one closing line names them (front-page D9, D11)", async () => {
    const OFFICE = '/compact/executive/organization/prime-minister';
    // The Capital House's vote closes Tue 2027-01-05 18:00 Pacific.
    const closes = Date.UTC(2027, 0, 6, 2, 0);
    vi.spyOn(FloorApi, 'calendarOf').mockImplementation(async (path?: string) =>
      path === undefined || path === '/compact/legislature'
        ? {
            path: '/compact/legislature',
            name: 'the Compact',
            rows: [
              { house: 'capital', label: 'Speaker of the Capital House', phase: 'vote' as const, openedAtMs: NOW_MS - 86_400_000, closesAtMs: closes, entry: 'Speaker of the Capital House — the vote closes' },
              { house: 'labor', label: 'Speaker of the Labor House', phase: 'nominations' as const },
            ],
          }
        : new Refusal('floor-no-such-body', { word: path }),
    );
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === AppSettingKeys.pressFrontPage ? OFFICE : key === AppSettingKeys.streamFeaturedProgram ? 'weekly-broadcast' : '',
    );
    vi.spyOn(PressApi, 'calendarOf').mockResolvedValue({ name: 'the Office of the Prime Minister', agenda: new Agenda([]) });
    vi.spyOn(StreamApi, 'programListing').mockResolvedValue({
      name: 'weekly-broadcast',
      title: 'The weekly broadcast from the Acting PM',
      live: false,
      feeds: {},
    });
    vi.spyOn(StreamApi, 'programCalendar').mockResolvedValue(
      new Agenda([
        {
          id: 'Wk8bRdcs',
          label: 'The weekly broadcast from the Acting PM',
          source: 'saxonberg',
          addedAtS: 0,
          clock: 'wall',
          on: '2026-12-26',
          at: '10:00',
          zone: 'America/Los_Angeles',
          every: 'week',
        },
      ]),
    );
    const entry = keeper.addCalendarEntry({ label: 'stitches out', whenGameS: NOW_S + 9 * HOUR, source: 'treat' });
    const lines = await calendar(null);
    // NOW_MS is Fri 2027-01-01 16:00 Pacific: the show is 18 hours off.
    expect(lines).toEqual([
      'Now: 14:20, Fourday the 4th of Arienle.',
      '  Your entries:',
      `    Sat 2027-01-02 10:00 America/Los_Angeles: The weekly broadcast from the Acting PM  (in ${GrammarApi.aboutSpan(18 * HOUR)})`,
      `    Tue 2027-01-05 18:00 America/Los_Angeles: Speaker of the Capital House — the vote closes — the Compact  (in ${GrammarApi.aboutSpan((closes - NOW_MS) / 1000)})`,
      expect.stringMatching(new RegExp(`^ {4}.*: stitches out \\[${entry.id}\\]  \\(in ${realSpan(9 * HOUR)}\\)$`)),
      '  You follow: the Compact, the Office of the Prime Minister, the weekly broadcast from the Acting PM.',
    ]);
    // Unfollowed, a default leaves the list and its entries go with it.
    keeper.unfollowCalendar('/compact/legislature', ['/compact/legislature', OFFICE, '/platform/programs/weekly-broadcast']);
    said = [];
    const after = await calendar(null);
    expect(after.some((l) => l.includes('Speaker'))).toBe(false);
    expect(after.at(-1)).toBe('  You follow: the Office of the Prime Minister, the weekly broadcast from the Acting PM.');
  });

  describe('⭐ the holiday lines (culture-language D6, G13)', () => {
    const at = (text: string): number => DefaultCalendar.singleton().parseDate(text).rawValue();
    const hold = (holidays: unknown[]): void => {
      cultures = [{ path: '/culture/ninefold-hold/cultures/ninefold-hold', data: { name: 'Ninefold Hold', holidays } }];
    };

    it("the transcript: the next holiday after the place line, in game days", async () => {
      hold([{ name: 'First Cut', month: 'Ingot', day: 1 }]);
      house = business("Dave's Bar", [{ days: [0, 1, 2, 3, 4, 5, 6], hours: [0, 24] }]);
      pinnedS = at('14 Brendarn 5 09:12');
      const lines = await calendar();
      expect(lines[0]).toBe('Now: 09:12, Threeday the 14th of Brendarn.');
      expect(lines[2]).toBe("  Dave's Bar is open around the clock.");
      expect(lines[3]).toBe('  Next holiday: First Cut (Ninefold Hold), 1 Ingot, in 17 days.');
      expect(lines[4]).toBe('  Nothing on your calendar.');
    });

    it('on the day itself', async () => {
      hold([{ name: 'First Cut', month: 'Ingot', day: 1 }]);
      pinnedS = at('1 Ingot 3 07:00');
      const lines = await calendar();
      expect(lines).toContain('  Today is First Cut (Ninefold Hold).');
      expect(lines.some((l) => l.includes('Next holiday'))).toBe(false);
    });

    it('the day before reads "in 1 day"', async () => {
      hold([{ name: 'First Cut', month: 'Ingot', day: 1 }]);
      pinnedS = at('30 Brendarn 3 22:00');
      expect(await calendar()).toContain('  Next holiday: First Cut (Ninefold Hold), 1 Ingot, in 1 day.');
    });

    it('two holidays on one day print a line each', async () => {
      hold([{ name: 'First Cut', month: 'Ingot', day: 1 }, { name: 'Lamp Night', month: 'Ingot', day: 1 }]);
      pinnedS = at('1 Ingot 3 07:00');
      const lines = await calendar();
      expect(lines).toContain('  Today is First Cut (Ninefold Hold).');
      expect(lines).toContain('  Today is Lamp Night (Ninefold Hold).');
    });

    it('no culture keeps a holiday: no line', async () => {
      const lines = await calendar(null);
      expect(lines).toEqual(['Now: 14:20, Fourday the 4th of Arienle.', '  Nothing on your calendar.']);
    });
  });
});
