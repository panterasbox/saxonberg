/**
 * Employment seed integrity + wiring — validates the authored Business seed
 * (`business.yaml`) and that its roster actually drives on-shift state and
 * the order-fulfillment capability. Reads the real seed data (so a bad edit
 * is caught here, not at spawn) and runs it through the engine end to end.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { EmploymentApi } from '../../../api/employment';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../../lib/quantity';
import BusinessEntity from '../../../platform/idea/Business';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ContainmentApi } from '../../../api/containment';
import { EmployedMixin } from '../../../lib/employment/Employed';
import { StatusMixin } from '../../../lib/status/Status';
import { MixinApi } from '../../../api/mixin';
import { Idea } from '../../../lib/stuff/Idea';
import { StuffApi } from '../../../api/stuff';
import { makeStuffAtPath, withRootContext } from '../../../lib/security/__tests__/test-setup';

const SEED = fileURLToPath(
  new URL('../../../../../../content/panterasbox-lounge/content/world/lounge/idea/business.yaml', import.meta.url),
);
const BUSINESS = '/world/lounge/idea/business';
const DAVE = '/world/lounge/agent/dave';

interface BizDoc {
  class: string;
  data: {
    appointingAuthority: { kind: string; path?: string };
    positions: { key: string; wageRate: number; fulfills?: string[] }[];
    rosterSlots: { positionKey: string; assignee: string; schedule: unknown[] }[];
    operatingLocations: string[];
  };
}

function loadSeed(): BizDoc {
  return YAML.parse(readFileSync(SEED, 'utf8')) as BizDoc;
}

// A staff-shaped host: employable, and able to stand behind the bar.
// ⭐ It composes NO capability — since the trades-and-labor build the bar
// staff are plain `Cast`, and what lets the one on shift serve an `order`
// is the house's `fulfills` SEAT, read off the shift, in a room the house
// operates. A player in the same seat gets exactly the same answer.
class Staff extends EmployedMixin(StatusMixin(ContainableMixin(Idea))) {
  static _mixinName = 'Staff';
}
class BarRoom extends ContainerMixin(Idea) {
  static _mixinName = 'EmploymentSeedBar';
}
const BAR = '/world/lounge/place/bar';

/** Stand a staff member behind the bar — the "here" leg of `isFulfilling`. */
function behindBar(path: string): Staff {
  const who = makeStuffAtPath(() => new Staff(), path);
  const bar =
    StuffApi.findByTemplatePath<BarRoom>(BAR) ??
    makeStuffAtPath(() => new BarRoom(), BAR);
  ContainmentApi.move(who as never, bar as never);
  return who;
}

describe("Dave's Bar — Business seed integrity", () => {
  it('resolves the class and the proprietor edge', () => {
    const doc = loadSeed();
    expect(doc.class).toBe('/platform/idea/Business');
    // Dave owns the bar. The edge is now spelled as the `entity` case of
    // the appointing authority — same fact, same value, under the name
    // every organization uses.
    expect(doc.data.appointingAuthority).toEqual({
      kind: 'entity',
      path: DAVE,
    });
  });

  it('authors the bartender position as the FULFILLING seat', () => {
    const doc = loadSeed();
    const bartender = doc.data.positions.find((p) => p.key === 'bartender');
    expect(bartender).toBeDefined();
    expect(bartender!.wageRate).toBeGreaterThan(0);
    // ⭐ The list, not a flag: a seat names WHICH orders it serves. Every
    // drinkable row in the realm authors `discipline: bartending`.
    expect(bartender!.fulfills).toEqual(['bartending']);
    // ⚠ And the house must name where it operates, or the seat grants
    // nothing: `isFulfilling` is employer-bounded.
    expect(doc.data.operatingLocations).toContain(BAR);
  });

  it('rosters the five bartenders, Dave and Stew (Tolla and Bev hold the clipboard; Dave holds the unpaid owner seat; Stew keeps the restroom)', () => {
    const doc = loadSeed();
    const assignees = [...new Set(doc.data.rosterSlots.map((s) => s.assignee))].sort();
    expect(assignees).toEqual([
      '/world/lounge/agent/ambrose',
      '/world/lounge/agent/bev',
      '/world/lounge/agent/dave',
      '/world/lounge/agent/jory',
      '/world/lounge/agent/stew',
      '/world/lounge/agent/tolla',
      '/world/lounge/agent/wren',
    ]);
    // ⭐ Five bartender seats, one for each holder: the staff hold every place
    // and there is no player opening (front-page D82; owner, 2026-12-25).
    const bartender = doc.data.positions.find((p) => p.key === 'bartender') as { headcount?: number } | undefined;
    expect(bartender?.headcount).toBe(5);
    // ⭐ The head-bartender seat — the one that BUYS for the house
    // (`purchases`) and does the inventory — is the open shift's: Tolla's on
    // the weekdays, Bev's on her weekend opens, unpaid; Dave covers it only
    // when a rostered holder is absent (owner, 2026-11-28; D8).
    const head = doc.data.positions.find((p) => p.key === 'head-bartender') as
      | { purchases?: boolean; wageRate: number; coveredBy?: string; duties?: { brain: string }[] }
      | undefined;
    expect(head?.purchases).toBe(true);
    expect(head?.wageRate).toBe(0);
    expect(head?.coveredBy).toBe('proprietor');
    expect(head?.duties?.map((d) => d.brain)).toEqual(['/lib/behavior/restocks']);
    expect(
      doc.data.rosterSlots.filter((s) => s.positionKey === 'head-bartender').map((s) => s.assignee),
    ).toEqual(['/world/lounge/agent/tolla', '/world/lounge/agent/bev']);
    expect(doc.data.positions.some((p) => p.key === 'keeper')).toBe(false);
    // ⭐ The owner seat: in the office is on shift, and keeping order is its work.
    const owner = doc.data.positions.find((p) => p.key === 'owner') as
      | { duties?: { brain: string; config?: { floor?: string } }[] }
      | undefined;
    expect(owner?.duties?.[0]?.brain).toBe('/lib/behavior/enforces');
    expect(owner?.duties?.[0]?.config?.floor).toBe('/world/lounge/place/bar');
    const dave = doc.data.rosterSlots.find((s) => s.assignee.endsWith('dave')) as
      | { station?: string; schedule: unknown[] }
      | undefined;
    expect(dave?.station).toBe('/world/lounge/place/office');
    expect(dave?.schedule).toHaveLength(4);
    expect(doc.data.operatingLocations).toContain('/world/lounge/place/bar');
  });
});

describe("Dave's Bar — Business seed drives the engine", () => {
  let biz: BusinessEntity;

  beforeEach(() => {
    StuffApi.clearAll();
    const doc = loadSeed();
    biz = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
    biz.appointingAuthority = doc.data.appointingAuthority as never;
    biz.positions = doc.data.positions as never;
    biz.rosterSlots = doc.data.rosterSlots as never;
    biz.operatingLocations = doc.data.operatingLocations;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function atClock(weekday: number, hour: number): void {
    vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(
      Quantity.of(weekday * 86_400 + hour * 3_600, 's'),
    );
  }

  it('materializes an Employment per assignee and selects the on-shift maker', () => {
    const tolla = behindBar('/world/lounge/agent/tolla');
    const ambrose = behindBar('/world/lounge/agent/ambrose');

    atClock(2, 10); // Wednesday 10:00 — Tolla's window, not Ambrose's
    EmploymentApi.tickRoster();

    expect(tolla.getEmployment(BUSINESS)?.status).toBe('on-shift');
    expect(ambrose.getEmployment(BUSINESS)?.status).toBe(
      'off-shift',
    );
    // The order-fulfillment selection: only the on-shift bartender serves.
    expect(tolla.isFulfilling()).toBe(true);
    expect(ambrose.isFulfilling()).toBe(false);
  });

  it('⭐ the Friday double: Bev’s clipboard seat, off on a Friday, does not take her off her swing', () => {
    const bev = behindBar('/world/lounge/agent/bev');
    const ambrose = behindBar('/world/lounge/agent/ambrose');
    atClock(4, 15); // Friday 15:00
    EmploymentApi.tickRoster();
    EmploymentApi.tickRoster();
    // ⚠ One record per person per house: before W8 the round of the seat
    // whose slot was off ended the shift the other round had just begun.
    expect(bev.getEmployment(BUSINESS)?.status).toBe('on-shift');
    expect(bev.getEmployment(BUSINESS)?.positionKey).toBe('bartender');
    expect(ambrose.getEmployment(BUSINESS)?.status).toBe('on-shift');
  });

  /**
   * ⭐⭐ Dave's inventory duty is lent only while a head-bartender slot is on
   * the clock and its holder is not on shift (culture-language D8:
   * `coveredBy` reads `hasAbsentHolder`). On the head bartender's days off
   * the inventory waits.
   */
  it('⭐⭐ a head-bartender holder is absent only inside her own slot', () => {
    atClock(2, 10); // Wednesday 10:00, Tolla's slot — and Tolla is nowhere
    expect(biz.hasAbsentHolder('head-bartender')).toBe(true);
    const tolla = behindBar('/world/lounge/agent/tolla');
    EmploymentApi.tickRoster();
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('on-shift');
    expect(biz.hasAbsentHolder('head-bartender')).toBe(false);
    atClock(2, 20); // the evening: nobody's slot, nobody absent
    expect(biz.hasAbsentHolder('head-bartender')).toBe(false);
    atClock(5, 15); // Saturday 15:00 — Bev's open is over: the inventory waits
    expect(biz.hasAbsentHolder('head-bartender')).toBe(false);
    atClock(5, 8); // Saturday 08:00 — Bev's open, and Bev is nowhere
    expect(biz.hasAbsentHolder('head-bartender')).toBe(true);
  });

  it('⭐⭐ Tolla absent on a weekday open: Dave covers the rail, and his own seat comes back when she is in', async () => {
    const dave = behindBar(DAVE);
    atClock(0, 7); // Monday 07:00 — Tolla's open, Tolla nowhere, Dave off
    EmploymentApi.tickRoster();
    await new Promise((r) => setTimeout(r, 0));
    expect(dave.getEmployment(BUSINESS)?.positionKey).toBe('bartender');
    expect(dave.isFulfilling()).toBe(true);

    const tolla = behindBar('/world/lounge/agent/tolla');
    atClock(0, 11); // Monday 11:00 — Tolla in, Dave's own hours
    EmploymentApi.tickRoster();
    await new Promise((r) => setTimeout(r, 0));
    expect(tolla.getEmployment(BUSINESS)?.status).toBe('on-shift');
    expect(dave.getEmployment(BUSINESS)?.positionKey).toBe('owner');
    expect(dave.isFulfilling()).toBe(false);
  });

  it('⭐⭐ Stew in the kitchen is nobody behind the bar: Dave covers, stands down for a bartender, and never cooks', async () => {
    const dave = behindBar(DAVE);
    const stew = behindBar('/world/lounge/agent/stew');
    const tick = async (): Promise<void> => {
      EmploymentApi.tickRoster();
      await new Promise((r) => setTimeout(r, 0));
    };
    atClock(0, 7); // Monday 07:00 — Tolla's open, and Tolla is nowhere
    await tick();
    expect(stew.getEmployment(BUSINESS)?.status).toBe('on-shift');
    // He is rostered on a seat that serves, and it is not this one.
    const seats = biz.getRoster().getAssignments().filter((x) => x.assignee.endsWith('/stew')).flatMap((x) => biz.getPosition(x.positionKey)?.fulfills ?? []);
    expect(seats).toEqual(['cooking', 'baking']);
    expect([dave.getEmployment(BUSINESS)?.positionKey, dave.isFulfilling()]).toEqual(['bartender', true]);

    const tolla = behindBar('/world/lounge/agent/tolla');
    await tick();
    expect(tolla.isFulfilling()).toBe(true);
    expect(dave.isFulfilling()).toBe(false);

    // A bartender on and the cook gone: the kitchen goes without.
    await StuffApi.destruct(stew);
    await tick();
    expect(dave.isFulfilling()).toBe(false);
  });

  it('lets the proprietor cover — a valid fulfiller, unpaid — then stand down', () => {
    const dave = behindBar(DAVE);
    atClock(2, 10);

    expect(dave.isFulfilling()).toBe(false); // not covering yet
    dave.beginCovering(biz);
    // ⭐ He shows the covered seat's line (drive step 14 read him "in the office").
    expect(dave.getStatus()).toBe('behind the bar');
    // ⭐ The cover lands on the house's FULFILLING seat, not on
    // `positions[0]` — a proprietor steps behind the bar to serve, not
    // into the bookkeeping.
    expect(dave.isFulfilling()).toBe(true);
    // The cover is proprietor-held, so it is unpaid + never rostered.
    expect(dave.getEmployment(BUSINESS)?.status).toBe('on-shift');

    withRootContext(biz, 'endCover', () => biz.endCover(dave as never)); // the roster tick's own act
    expect(dave.isFulfilling()).toBe(false); // stood down
    expect(dave.getStatus()).toBe('');
    expect(dave.getEmployment(BUSINESS)).toBeUndefined();
  });
});
