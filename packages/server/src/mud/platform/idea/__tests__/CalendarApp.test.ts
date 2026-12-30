/**
 * The Calendar on a line: what it keeps rides the person's record under the
 * app and goes with it; another body of theirs follows the same calendars and
 * holds none of the entries; what came when nobody could show it to them is a
 * reminder they missed, on their phone's list, once.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CalendarApp from '../CalendarApp';
import ClockApp from '../ClockApp';
import { HasLineMixin } from '../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../lib/credential/CredentialWallet';
import { ForkableMixin } from '../../../lib/persistence/Forkable';
import { HasInteractiveMixin } from '../../../lib/connection/HasInteractive';
import Good from '../../../lib/stuff/Good';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { AppsSlice, CaptureContext, HydrateContext } from '../../../lib/persistence/PersistenceSlice';
import { EventApi } from '../../../api/event';
import { MessageApi } from '../../../api/message';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { makeStuff, stampTemplatePathForTest } from '../../../lib/security/__tests__/test-setup';

const CALENDAR = CalendarApp.TEMPLATE_PATH;
const CLOCK = '/platform/idea/app/clock';
const GUILD = '/guild/moderators';

class Person extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(HasInteractiveMixin(ForkableMixin(Good))))) {
  there = true;
  override isConnected(): boolean {
    return this.there;
  }
  /** Something they bear shows their line. */
  shows = true;
  override canBeShown(): boolean {
    return this.there && this.shows;
  }
  override async takeNotification(_app: unknown, key: string, facts: unknown): Promise<void> {
    missed.push({ who: this, key, facts });
  }
  calendar(): CalendarApp {
    return this.getHostedApp((a) => MixinApi.isCalendarKeeping(a)) as unknown as CalendarApp;
  }
}

let nowMs = 0;
let told: { who: unknown; line: string }[];
let missed: { who: unknown; key: string; facts: unknown }[];

beforeEach(() => {
  nowMs = 1_000_000;
  told = [];
  missed = [];
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => nowMs);
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
  vi.spyOn(MessageApi, 'scene').mockImplementation((who: unknown) => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (line: unknown) => (told.push({ who, line: String(line) }), b);
    b.send = () => {};
    return b as never;
  });
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const app = makeStuff((): Stuff => (path === CALENDAR ? new CalendarApp() : new ClockApp()));
    stampTemplatePathForTest(app, path);
    return app;
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

async function person(apps: string[] = [CALENDAR]): Promise<Person> {
  const p = makeStuff(() => new Person());
  await p.setInstalledApps(apps);
  return p;
}
const laterS = (s: number): number => WorldClockApi.getNow().rawValue() + s;

/** The person on their next login, from what their record kept. */
async function back(first: Person): Promise<Person> {
  const fields = (app: Stuff): Record<string, unknown> =>
    app instanceof CalendarApp
      ? { calendarEntries: app.calendarEntries, calendarFollowed: app.calendarFollowed, calendarUnfollowed: app.calendarUnfollowed }
      : {};
  const slice = JSON.parse(
    JSON.stringify(Person.captureSlice(first, { runtimeFields: fields } as unknown as CaptureContext)),
  ) as AppsSlice;
  const again = await person([...first.getInstalledApps()]);
  again.there = false;
  await Person.hydrateSlice(again, slice as never, {
    applyFields: async (app: Stuff, kept: Record<string, unknown>) => void Object.assign(app, kept),
  } as unknown as HydrateContext);
  again.notifyAppsRestored();
  return again;
}

describe('the Calendar app', () => {
  it('⭐ a date that came while they were away is a reminder they missed, filed once at their next login', async () => {
    const me = await person();
    me.calendar().addCalendarEntry({ label: 'Remove stitches', whenGameS: laterS(3_600), source: 'medicine' });
    expect(told).toEqual([]);
    nowMs += 100_000_000;
    const again = await back(me);
    expect(told, 'back in the world, and nobody there yet').toEqual([]);
    again.there = true;
    again.notifyAppsReached();
    again.notifyAppsReached();
    expect(told).toEqual([]);
    expect(missed).toEqual([{ who: again, key: 'missed', facts: { what: 'Remove stitches' } }]);
    expect(again.calendar().getCalendarEntries()).toHaveLength(1);
  });

  it('⭐ a reminder comes at its moment: told on a phone that works, missed on a dead one', async () => {
    const me = await person();
    me.calendar().addCalendarEntry({ label: 'Remove stitches', whenGameS: laterS(60), source: 'medicine' });
    nowMs += 30_000;
    me.calendar().tellDueCalendarEntries();
    expect(told).toEqual([{ who: me, line: 'Your calendar: Remove stitches.' }]);
    me.calendar().addCalendarEntry({ label: 'Feed the cat', whenGameS: laterS(60), source: 'medicine' });
    me.shows = false;
    nowMs += 30_000;
    me.calendar().tellDueCalendarEntries();
    me.shows = true;
    me.notifyAppsReached();
    expect(told).toHaveLength(1);
    expect(missed).toEqual([{ who: me, key: 'missed', facts: { what: 'Feed the cat' } }]);
  });

  it('⭐ a dated reminder says its hour', async () => {
    const me = await person();
    vi.spyOn(WorldClockApi, 'wallNowMs').mockImplementation(() => Date.UTC(2027, 0, 1));
    me.calendar().amendCalendar({ kind: 'add', words: { date: '2027-01-02', words: '10:00 The weekly broadcast', zone: 'UTC', remindS: 3600, source: 'calendar' } });
    vi.mocked(WorldClockApi.wallNowMs).mockImplementation(() => Date.UTC(2027, 0, 2, 11));
    me.notifyAppsReached();
    expect(missed).toEqual([{ who: me, key: 'missed', facts: { what: 'The weekly broadcast', when: '10:00' } }]);
  });

  it('⭐ a few minutes late it is still told, with how long is left; much later it was missed', async () => {
    const at = (minutesAfterNine: number): void => {
      vi.mocked(WorldClockApi.wallNowMs).mockImplementation(() => Date.UTC(2027, 0, 2, 9, minutesAfterNine));
    };
    for (const [late, tells] of [[3, 1], [30, 0]] as const) {
      told.length = 0;
      missed.length = 0;
      const me = await person();
      vi.spyOn(WorldClockApi, 'wallNowMs').mockImplementation(() => Date.UTC(2027, 0, 1));
      me.calendar().amendCalendar({ kind: 'add', words: { date: '2027-01-02', words: '10:00 The weekly broadcast', zone: 'UTC', remindS: 3600, source: 'calendar' } });
      at(late);
      me.notifyAppsReached();
      expect(told.map((t) => t.line), `${late} minutes late`).toEqual(tells === 1 ? ['Your calendar: The weekly broadcast, in 57 minutes.'] : []);
      expect(missed).toHaveLength(1 - tells);
    }
    // ⭐ The calendar's own call, with them there all along: told, however late the clock was read.
    told.length = 0;
    missed.length = 0;
    const me = await person();
    me.calendar().addCalendarEntry({ label: 'Remove stitches', whenGameS: laterS(60), source: 'medicine' });
    nowMs += 100_000_000;
    me.calendar().tellDueCalendarEntries(true);
    expect(told.map((t) => t.line)).toEqual(['Your calendar: Remove stitches.']);
    expect(missed).toEqual([]);
  });

  it('⭐ uninstalled it is forgotten, and a line without one keeps none', async () => {
    const me = await person([CALENDAR, CLOCK]);
    me.calendar().addCalendarEntry({ label: 'Remove stitches', whenGameS: laterS(60), source: 'medicine' });
    me.uninstallApp(CALENDAR);
    expect(me.calendar()).toBeNull();
    nowMs += 100_000_000;
    me.notifyAppsReached();
    expect(told).toEqual([]);
    await me.installApp(CALENDAR);
    expect(me.calendar().getCalendarEntries()).toEqual([]);
  });

  it('⭐ another body of theirs follows what they follow, and has none of their dates', async () => {
    const me = await person([CALENDAR, CLOCK]);
    me.calendar().followCalendar(GUILD, []);
    me.calendar().addCalendarEntry({ label: 'Remove stitches', whenGameS: laterS(60), source: 'medicine' });
    const shade = makeStuff(() => new Person());
    await shade.mergeSlice_Line(me.collectForkSlices().Line);
    expect(shade.getInstalledApps()).toEqual([CALENDAR, CLOCK]);
    expect(shade.calendar().calendarFollows([])).toEqual([GUILD]);
    expect(shade.calendar().getCalendarEntries()).toEqual([]);
  });

  it('the verb is the app\'s, so a line without it has none', async () => {
    expect(CalendarApp.commandContributions.self).toEqual(['platform/cmd/social/gathering/calendar.yaml']);
  });
});
