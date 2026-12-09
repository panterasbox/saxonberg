/**
 * The personal calendar (clinical-medicine D12): add / list / due
 * ordering, removal, and the fired-flag. The ping's actual firing rides
 * the world clock and is exercised in the drive; here we prove the data
 * surface every reader (and `calendar`) depends on.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Good from '../../stuff/Good';
import { CalendarMixin } from '../Calendar';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { StuffApi } from '../../../api/stuff';
import { Stuff as StuffClass } from '../../stuff/Stuff';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { EventApi } from '../../../api/event';
import { SchedulerApi } from '../../../api/scheduler';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { MixinApi, type AnyConstructor } from '../../../api/mixin';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import { Refusal } from '../../errors';

class CalendarThing extends CalendarMixin(Good) {}

/** Stand up the EventRegistry so the ping's host-destruct subscription
 * (WorldClockApi.at with a host) can register in a unit test. */
async function bootstrapEvents(): Promise<void> {
  SchedulerApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    StuffClass._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

const atGameSeconds = (g: number): void => {
  const scale = WorldClockApi.getScale();
  WorldClockApi._setNowProviderForTesting(() => (g * 1000) / scale);
};

describe('CalendarMixin', () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    await bootstrapEvents();
    atGameSeconds(1000);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('adds entries and lists them; stamps addedAtS from the clock', () => {
    const c = makeStuff(() => new CalendarThing());
    const e = c.addCalendarEntry({
      label: 'Remove stitches',
      whenGameS: 5000,
      source: 'medicine',
    });
    expect(e.id).toBeTruthy();
    expect(e.addedAtS).toBe(1000);
    expect(c.getCalendarEntries()).toHaveLength(1);
    expect(c.getCalendarEntries()[0]!.label).toBe('Remove stitches');
  });

  it('dueCalendarEntries returns only unfired entries at/before now', () => {
    const c = makeStuff(() => new CalendarThing());
    c.addCalendarEntry({ label: 'past', whenGameS: 500, source: 'medicine' });
    c.addCalendarEntry({ label: 'future', whenGameS: 9000, source: 'medicine' });
    const due = c.dueCalendarEntries(1000);
    expect(due.map((e) => e.label)).toEqual(['past']);
  });

  it('removeCalendarEntry drops it', () => {
    const c = makeStuff(() => new CalendarThing());
    const e = c.addCalendarEntry({
      label: 'x',
      whenGameS: 5000,
      source: 'medicine',
    });
    c.removeCalendarEntry(e.id);
    expect(c.getCalendarEntries()).toHaveLength(0);
  });

  it('a wall entry from the words a person typed; it never pings and never comes due', () => {
    const c = makeStuff(() => new CalendarThing());
    const e = c
      .amendCalendar({
        kind: 'add',
        words: { date: '2027-01-02', words: '10:00 The show', zone: 'America/Los_Angeles', every: 'week', source: 'calendar' },
      })
      .toData()[0];
    expect(e).toMatchObject({ clock: 'wall', on: '2027-01-02', at: '10:00', label: 'The show' });
    expect(c.getCalendar().nextOccurrenceAfter(Date.UTC(2026, 11, 1))).toBe(Date.UTC(2027, 0, 2, 18, 0));
    expect(c.dueCalendarEntries(Number.MAX_SAFE_INTEGER)).toEqual([]);
  });

  it('a refused wall entry stores nothing; an unknown id is refused, not ignored', () => {
    const c = makeStuff(() => new CalendarThing());
    expect(() =>
      c.amendCalendar({ kind: 'add', words: { date: '2027-01-02', words: '10:00 x', source: 'calendar' } }),
    ).toThrow(Refusal);
    expect(c.getCalendarEntries()).toHaveLength(0);
    expect(() => c.removeCalendarEntry('nope')).toThrow(Refusal);
  });

  it('⭐ both clocks ride the holder\'s snapshot: the default slice captures them and restore brings them back', async () => {
    const c = makeStuff(() => new CalendarThing());
    c.addCalendarEntry({ label: 'Remove stitches', whenGameS: 5000, source: 'medicine' });
    c.amendCalendar({ kind: 'add', words: { date: '2027-01-02', words: 'Dinner', source: 'calendar' } });
    const layer = MixinApi.getPersistenceContributors(CalendarThing as unknown as AnyConstructor).find(
      (x) => x.key === 'CalendarMixin',
    );
    expect(layer?.fields).toContain('calendarEntries');
    const stored = JSON.parse(JSON.stringify({ calendarEntries: c.getCalendarEntries() })) as Record<string, unknown>;
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    const applier = await StuffApi.singleton<TemplateApplier>(TemplateApplier.templatePath);
    const fresh = makeStuff(() => new CalendarThing());
    await applier.apply(fresh, stored, { mode: 'restore' });
    expect(fresh.getCalendar().getEntries().map((x) => [x.getClock(), x.getLabel()])).toEqual([
      ['game', 'Remove stitches'],
      ['wall', 'Dinner'],
    ]);
  });
});
