/**
 * ⭐ Keeping your own time and running down are two things. A watch on a
 * battery is the first alone; a clock in a tower is both, on its own terms; a
 * music box is only the second. Nobody ships any of them: that each can be
 * built is what is shown here.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Good from '../../stuff/Good';
import { Idea } from '../../stuff/Idea';
import Fitting from '../../../platform/thing/Fitting';
import { BatteryMixin } from '../../supply/Battery';
import { ReservedMixin } from '../../reserve/Reserved';
import { ContainerMixin } from '../../spatial/Container';
import { AudibleMixin } from '../../perception/Audible';
import { ThermalMixin } from '../../thermal/Thermal';
import { WearableMixin } from '../../slot/Wearable';
import { ClockDriftingMixin } from '../ClockDrifting';
import { WindableMixin } from '../Windable';
import { RemindingMixin, type AnyReminder } from '../Reminding';
import { CommandApi } from '../../../api/command';
import { ContainmentApi } from '../../../api/containment';
import { EventApi } from '../../../api/event';
import { MixinApi } from '../../../api/mixin';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { Stuff } from '../../stuff/Stuff';

const H = 3_600;
const DAY = 24 * H;

class Place extends ContainerMixin(Idea) {}
function standing<T extends Stuff>(make: () => T): T {
  const it = makeStuff(make);
  ContainmentApi.move(it as never, makeStuff(() => new Place()) as never);
  return it;
}

/** Game time goes by, and whatever was waiting for a moment in it is told. */
function wait(s: number): void {
  const realMs = WorldClockApi.toRealSeconds(s) * 1000;
  WorldClockApi._advanceForTesting(realMs);
  vi.advanceTimersByTime(realMs);
}

/** What the binder says to `verb` said of `it`: nothing, or why not. */
async function said(verb: string, it: Stuff): Promise<string | undefined> {
  const view = CommandApi.getCommand(`platform/cmd/device/${verb}.yaml`)!;
  await CommandApi.resolveValidators(view);
  const check = view.args[0]!._resolvedValidators![0]! as (v: unknown, f: string) => string | undefined;
  return check({ stuff: it, raw: 'it' }, 'target');
}

beforeAll(async () => {
  await CommandApi.preloadAll();
});
beforeEach(() => {
  vi.useFakeTimers();
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 1_000_000);
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('a wristwatch on a battery', () => {
  /** It draws on its own battery, worn or not, and has gone for as long as the battery drove it. */
  class QuartzWatch extends WearableMixin(ThermalMixin(BatteryMixin(ReservedMixin(ClockDriftingMixin(Good))))) {
    private drivenS = 0;

    override drawnBy(): Stuff {
      return this;
    }

    override secondsRun(): number {
      this.settleNow();
      return this.drivenS;
    }

    override settleBattery(nowS: number, _drawer: string | null, restingOn?: Stuff | null): void {
      const from = this.batteryStampS;
      const lastsS = from === null ? 0 : (this.chargeWh(from) / this.standbyW) * H;
      super.settleBattery(nowS, this.stuffId, restingOn);
      if (from !== null && this.batteryStampS !== null) this.drivenS += Math.min(this.batteryStampS - from, lastsS);
    }
  }
  const quartz = (): QuartzWatch => {
    const w = standing(() => new QuartzWatch());
    w.setLongDescription('A plain steel watch.');
    // Half a second a day, and ten days on a charge.
    w.beatError = 0.5;
    w.beatSign = 1;
    w.standbyW = 0.001;
    w.setCapacityWh(0.24);
    return w;
  };

  it('is set, and goes wrong by its own figures', () => {
    const w = quartz();
    w.setTime(600);
    wait(4 * DAY);
    expect(w.currentReading()!.format()).toBe('10:00');
    expect(w.gainedSeconds).toBeCloseTo(2, 6);
    expect(w.getLong()).toBe('A plain steel watch. The dial reads 10:00.');
  });

  it('⭐ flat, it shows the hour it stopped; charged, it goes on from there', () => {
    const w = quartz();
    w.setTime(600);
    wait(4 * DAY);
    w.currentReading();
    wait(6 * DAY + 5 * H); // ten days is all there is in it
    expect(w.currentReading()!.format()).toBe('10:00');
    wait(7 * H);
    expect(w.currentReading()!.format(), 'stopped').toBe('10:00');
    w.setChargeFraction(1);
    wait(2 * H);
    expect(w.currentReading()!.format()).toBe('12:00');
  });

  it('is adjusted and never wound', async () => {
    const w = quartz();
    expect(MixinApi.isWindable(w)).toBe(false);
    expect(await said('adjust', w)).toBeUndefined();
    expect(await said('wind', w)).toMatch(/^You can't wind /);
  });
});

describe('a clock in a tower', () => {
  /** Fixed where it is. It strikes by its own hands. */
  class TowerClock extends WindableMixin(ReservedMixin(RemindingMixin(ClockDriftingMixin(AudibleMixin(Fitting))))) {
    struck: string[] = [];

    override reminderClockS(): number {
      return this.dialS();
    }

    override gameSecondsUntil(dueS: number): number | null {
      const waitS = (dueS - this.dialS()) / this.rateNow();
      return waitS > this.runLeftS() ? null : waitS;
    }

    override goOff(due: AnyReminder): boolean {
      if (due.kind === 'hour') this.struck.push(due.at.format());
      return true;
    }

    override wind(): void {
      super.wind();
      this.settleReminders();
    }
  }
  const tower = (): TowerClock => {
    const c = standing(() => new TowerClock());
    c.setLongDescription('Four white dials.');
    // A quarter of an hour a day fast, and wound once in eight days.
    c.beatError = 900;
    c.beatSign = 1;
    c.setWindingRunsS(8 * DAY);
    return c;
  };

  it('⭐ wound for eight days it goes for eight days, wrong as it goes, and stops', () => {
    const c = tower();
    c.setTime(0);
    wait(7 * DAY);
    expect(c.currentReading()!.format()).toBe('01:45');
    expect(c.runLeftS()).toBeCloseTo(DAY, 3);
    wait(3 * DAY);
    expect(c.runLeftS()).toBe(0);
    expect(c.getLong()).toBe('Four white dials. The dial reads 02:00.');
    wait(30 * DAY);
    expect(c.currentReading()!.format()).toBe('02:00');
    c.wind();
    expect(c.runLeftS()).toBe(8 * DAY);
    wait(DAY);
    expect(c.currentReading()!.format()).toBe('02:15');
  });

  it('⭐ wound again after it stopped, with nobody looking in between, it has only gone while it went', () => {
    const c = tower();
    c.setTime(0);
    wait(20 * DAY);
    c.wind();
    wait(2 * DAY);
    expect(c.runSeconds).toBe(0);
    expect(c.dialS()).toBeCloseTo(10 * (DAY + 900), 3);
    expect(c.runSeconds).toBeCloseTo(10 * DAY, 3);
  });

  it('⭐ setting the hands of one that has stopped does not start it', () => {
    const c = tower();
    c.setTime(0);
    wait(20 * DAY);
    c.setTime(600);
    wait(H);
    expect(c.currentReading()!.format()).toBe('10:00');
    c.wind();
    wait(H);
    expect(c.currentReading()!.format()).toBe('11:00');
  });

  it('its bell strikes by its own hands, and is silent once it has run down', () => {
    const c = tower();
    c.setTime(11 * 60);
    c.remindAt('12:00', '', true);
    wait(H - 1);
    expect(c.struck, 'fast by the clock, so it has struck').toEqual(['12:00']);
    for (let d = 0; d < 20; d++) wait(DAY);
    expect(c.struck, 'eight days of noons and the one it was near').toHaveLength(9);
    c.wind();
    wait(DAY);
    expect(c.struck).toHaveLength(10);
  });

  it('⭐ it is wound and set where it stands, and nobody carries it off', async () => {
    const c = tower();
    expect(await said('wind', c)).toBeUndefined();
    expect(await said('adjust', c)).toBeUndefined();
    expect(c.isFixedInPlace()).toBe(true);
  });

  it('takes no winding that runs no time', () => {
    expect(() => tower().setWindingRunsS(0)).toThrow(RangeError);
  });
});

describe('a music box', () => {
  class MusicBox extends WindableMixin(ReservedMixin(Good)) {}

  const left = (m: MusicBox): number[] => [m.runLeftS(), m.secondsRun()].map((s) => Math.round(s * 1000) / 1000);

  it('⭐ is wound, plays itself out, and knows nothing of the hour', async () => {
    const m = standing(() => new MusicBox());
    m.setWindingRunsS(300);
    m.wind();
    wait(200);
    expect(left(m)).toEqual([100, 200]);
    wait(200);
    expect(left(m)).toEqual([0, 300]);
    m.wind();
    wait(50);
    expect(left(m)).toEqual([250, 350]);
    expect(MixinApi.isTimekeeping(m)).toBe(false);
    expect(await said('wind', m)).toBeUndefined();
    expect(await said('adjust', m)).toMatch(/^You can't adjust /);
  });
});
