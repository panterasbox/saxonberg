/**
 * The roster tick's **presence** half — where a shift puts a body, and
 * when the proprietor covers.
 *
 * ⭐⭐ This used to be two brains polling every 30 seconds to notice an
 * HOURLY flip (`shifts`, `covers` — 22 timer fires a minute across eleven
 * rows to catch up with something that changes at most once a game hour).
 * Presence is a CONSEQUENCE of employment state, so it belongs to the
 * thing that owns the state: the flip itself is the event, and a poll in
 * front of it was only ever latency.
 *
 * ⚠ Cover is reconciled at the END of `tickBusiness`, which means it is
 * reconciled by `ensureOperatorAt` too — so the proprietor steps behind an
 * empty bar **when somebody orders**, not up to a game-hour later. That is
 * what the old brain's presence-gating was approximating.
 *
 * The clock harness is `EmploymentLogic.tick.test.ts`'s.
 */
/**
 * ⚠ Paths are synthetic (`/test/**`). A kernel test proves the KERNEL, so it
 * must not name shipped content — a test of real rows lives beside them
 * (`src/mud/world/**`). `lint:test-content` enforces it, and caught these
 * four on their first run.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EmploymentApi } from '../../../../api/employment';
import { BankingApi } from '../../../../api/banking';
import { WorldClockApi } from '../../../../api/worldclock';
import { Quantity } from '../../../../lib/quantity';
import BusinessEntity from '../../Business';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { StatusMixin } from '../../../../lib/status/Status';
import { MobileMixin } from '../../../../lib/spatial/Mobile';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { Idea } from '../../../../lib/stuff/Idea';
import Thing from '../../../../lib/stuff/Thing';
import { StuffApi } from '../../../../api/stuff';
import { MixinApi } from '../../../../api/mixin';
import { ContainmentApi } from '../../../../api/containment';
import { CommandApi } from '../../../../api/command';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { makeStuffAtPath, withRootContext } from '../../../../lib/security/__tests__/test-setup';

const BUSINESS = '/test/idea/house';
const TOLLA = '/test/agent/rostered';
const DAVE = '/test/agent/proprietor';
const BAR = '/test/place/floor';
const CELLAR = '/test/place/back';
const OFFSTAGE = '/test/place/offstage';

/** ⭐ Whether the hands go out of the story off shift — the HAND's answer since cast-in-winter D17. */
let handsGoOut = false;

class Worker extends EmployedMixin(MobileMixin(ContainableMixin(Idea))) {
  static _mixinName = 'Worker';
  public override offShiftPlacement() {
    return handsGoOut ? ({ kind: 'out' } as const) : super.offShiftPlacement();
  }
}
/**
 * ⚠ A counter: MATTER that holds things. `Thing` is the branch, which is
 * what `moveForShift` discriminates on — a place to stand is never Matter.
 */
class Fixture extends ContainerMixin(ContainableMixin(Thing)) {}

class Room extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = 'Room';
}

function atClock(weekday: number, hour: number): number {
  const q = Quantity.of(weekday * 86_400 + hour * 3_600, 's');
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(q);
  return q.rawValue();
}

interface World {
  business: BusinessEntity;
  rooms: Map<string, Stuff>;
}

function seed(
  opts: { out?: boolean; station?: string; proprietor?: boolean; onShiftStatus?: string } = {},
): World {
  const b = makeStuffAtPath(() => new BusinessEntity(), BUSINESS);
  b.banksAt = BankingApi.defaultCustodianBank();
  b.positions = [
    {
      key: 'bartender',
      label: 'tending bar',
      wageRate: 12,
      fulfills: ['bartending'],
      ...(opts.onShiftStatus ? { onShiftStatus: opts.onShiftStatus } : {}),
    },
  ];
  b.rosterSlots = [
    {
      positionKey: 'bartender',
      assignee: TOLLA,
      schedule: [{ days: [0, 1, 2, 3, 4], hours: [6, 14] }],
      ...(opts.station ? { station: opts.station } : {}),
    },
  ];
  b.operatingLocations = [BAR];
  handsGoOut = opts.out === true;
  if (opts.proprietor) {
    b.appointingAuthority = { kind: 'entity', path: DAVE };
  }

  // ⚠ Stamped at their paths, not bare: `isFulfilling` asks whether the
  // actor stands in one of the house's `operatingLocations`, which is a
  // comparison against `getTemplatePath()`. An unstamped room reads as
  // "nowhere this house operates", so a covering proprietor standing right
  // behind the bar would serve nobody — silently.
  const rooms = new Map<string, Stuff>();
  for (const path of [BAR, CELLAR]) {
    rooms.set(path, makeStuffAtPath(() => new Room(), path) as unknown as Stuff);
  }
  // ⭐ An ordinary room somewhere else — where a hand happens to be (there
  // is no "offstage" room any more; persistence-model D15).
  rooms.set(OFFSTAGE, makeStuffAtPath(() => new Room(), OFFSTAGE) as unknown as Stuff);
  vi.spyOn(StuffApi, 'singletonOrClone').mockImplementation(
    async (path: string) => rooms.get(path)!,
  );
  return { business: b, rooms };
}

/** Let the fire-and-forget moves inside the tick settle. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

describe('the shift move', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it('⭐ off→on puts the assignee at the house’s first operating location', async () => {
    const { rooms } = seed({ out: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(OFFSTAGE) as never);

    atClock(2, 10); // Wednesday 10:00 — on shift
    EmploymentApi.tickRoster();
    await settle();

    expect(tolla.getContainer()?.stuffId).toBe(rooms.get(BAR)!.stuffId);
  });

  it('⭐ a seat with a `station` overrides it — a shift is SOMEWHERE, and the seat says where', async () => {
    const { rooms } = seed({ out: true, station: CELLAR });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(OFFSTAGE) as never);

    atClock(2, 10);
    EmploymentApi.tickRoster();
    await settle();

    expect(tolla.getContainer()?.stuffId).toBe(rooms.get(CELLAR)!.stuffId);
  });

  it('⭐ on→off takes them OUT OF THE NARRATIVE — null, never a room (persistence-model D15)', async () => {
    const { rooms } = seed({ out: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);

    atClock(2, 10); // on
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()?.stuffId).toBe(rooms.get(BAR)!.stuffId);

    atClock(2, 20); // off
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();
  });

  it('⚠ a last act that throws never strands the hand: the move off still runs', async () => {
    const { rooms } = seed({ out: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);
    const report = vi.spyOn(CommandApi, 'reportFailure').mockImplementation(() => undefined as never);

    atClock(2, 10); // on
    EmploymentApi.tickRoster();
    await settle();
    vi.spyOn(Worker.prototype, 'endsShift').mockRejectedValue(new Error('the lamp would not go out'));

    atClock(2, 20); // off
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ message: 'the lamp would not go out' }));
  });

  it('⭐⭐ #392: dismissed on shift she leaves the room, her last act done, and the next hours bring her back to no shift', async () => {
    const { business, rooms } = seed({ out: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);
    atClock(2, 10); // on
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.isOnShift()).toBe(true);
    const lastAct = vi.spyOn(Worker.prototype, 'endsShift');

    await withRootContext(null, 'test', () => business.dismiss(tolla));
    expect(tolla.getContainer()).toBeNull();
    expect(lastAct).toHaveBeenCalledTimes(1);

    atClock(2, 11); // her old slot is still on the clock
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.isOnShift()).toBe(false);
    expect(tolla.getContainer()).toBeNull();
    // A restart stands her up where the room's `cast:` puts her: out again.
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();
  });

  it('⭐ #392: whoever stays when a shift ends stays when they are let go (a player, a hand kept on the premises)', async () => {
    const { business, rooms } = seed({});
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);
    atClock(2, 10);
    EmploymentApi.tickRoster();
    await settle();
    await withRootContext(null, 'test', () => business.dismiss(tolla));
    expect(tolla.getContainer()?.stuffId).toBe(rooms.get(BAR)!.stuffId);
  });

  it('⭐ #392: a hand on shift at another house stays at it when the first lets them go', async () => {
    const { business, rooms } = seed({ out: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    const other = makeStuffAtPath(() => new BusinessEntity(), '/test/idea/other-house');
    other.positions = [{ key: 'sweep', label: 'sweeping', wageRate: 1 }];
    other.rosterSlots = [{ positionKey: 'sweep', assignee: TOLLA, schedule: [{ days: [2], hours: [6, 14] }] }];
    other.operatingLocations = [CELLAR];
    atClock(2, 10);
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.isOnShiftFor('/test/idea/other-house')).toBe(true);
    ContainmentApi.move(tolla as never, rooms.get(CELLAR) as never);
    await withRootContext(null, 'test', () => business.dismiss(tolla));
    expect(tolla.getContainer()?.stuffId).toBe(rooms.get(CELLAR)!.stuffId);
  });

  it('⚠ a house that says no `offShift` moves nobody off — as every house without the old brain did', async () => {
    const { rooms } = seed({});
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);

    atClock(2, 10);
    EmploymentApi.tickRoster();
    await settle();
    atClock(2, 20);
    EmploymentApi.tickRoster();
    await settle();

    // Still standing where the world put her. No invented room, no throw.
    expect(tolla.getContainer()?.stuffId).toBe(rooms.get(BAR)!.stuffId);
  });
});

describe('⭐⭐ a visit enters the narrative the way a shift does (persistence-model D15)', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it('off shift, a hand whose own hours call it to the bar is brought in by the tick — and out when they end', async () => {
    const { rooms } = seed({ out: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    // A behaved hand: its brains declare where its hours call it.
    let calledTo: string | null = null;
    vi.spyOn(MixinApi, 'isBehaved').mockImplementation(((x: unknown) => x === tolla) as never);
    (tolla as unknown as { calledToAt(n: number): string | null }).calledToAt = () => calledTo;

    atClock(2, 20); // off shift, out of the narrative
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();

    calledTo = BAR; // a visit window opens on the hour
    atClock(2, 21);
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()?.stuffId).toBe(rooms.get(BAR)!.stuffId);

    calledTo = null; // and closes
    atClock(2, 22);
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();
  });
});

describe('⭐⭐ a ROUND is roster slots — one shift, a station per hour (repair D13)', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  function round(world: World, stops: { hours: [number, number]; station?: string }[]): void {
    world.business.rosterSlots = stops.map((s) => ({
      positionKey: 'bartender',
      assignee: TOLLA,
      schedule: [{ days: [0, 1, 2, 3, 4], hours: s.hours }],
      ...(s.station ? { station: s.station } : {}),
    }));
  }

  it('⭐ begins ONE shift, moves stop to stop as the hour turns, and ends it once', async () => {
    const world = seed({ out: true });
    round(world, [
      { hours: [6, 8], station: BAR },
      { hours: [8, 10], station: CELLAR },
      { hours: [10, 12] },
    ]);
    const begin = vi.spyOn(world.business, 'beginShift');
    const end = vi.spyOn(world.business, 'endShift');
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, world.rooms.get(OFFSTAGE) as never);
    const at = (): string | undefined => tolla.getContainer()?.stuffId;

    atClock(2, 7);
    EmploymentApi.tickRoster();
    await settle();
    expect(at()).toBe(world.rooms.get(BAR)!.stuffId);

    atClock(2, 9);
    EmploymentApi.tickRoster();
    await settle();
    expect(at()).toBe(world.rooms.get(CELLAR)!.stuffId);

    atClock(2, 11);
    EmploymentApi.tickRoster();
    await settle();
    expect(at()).toBe(world.rooms.get(BAR)!.stuffId); // no station: the first operating location

    atClock(2, 13);
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();
    // ⭐ One shift: a later slot's "off" never ended an earlier slot's "on".
    expect(begin).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('a stop that is not standing is skipped, and taken on the next pass', async () => {
    const world = seed({ out: true });
    const YARD = '/test/place/yard';
    round(world, [{ hours: [6, 8] }, { hours: [8, 12], station: YARD }]);
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, world.rooms.get(OFFSTAGE) as never);

    atClock(2, 7);
    EmploymentApi.tickRoster();
    await settle();
    atClock(2, 9);
    EmploymentApi.tickRoster();
    await settle();
    // The yard is not standing: she stays where she was, still on shift.
    expect(tolla.getContainer()?.stuffId).toBe(world.rooms.get(BAR)!.stuffId);
    // Somebody arrives at the yard; it stands; the next pass takes her there.
    const yard = makeStuffAtPath(() => new Room(), YARD) as unknown as Stuff;
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()?.stuffId).toBe(yard.stuffId);
  });

  it('⭐ a hand who is not resident is fetched to a stop somebody stands in — and to no other (potash drive)', async () => {
    const world = seed({ out: true });
    const YARD = '/test/place/yard';
    round(world, [{ hours: [6, 8], station: YARD }, { hours: [8, 12], station: CELLAR }]);
    // She is evicted: nothing live at her path. Loading her mints her.
    const real = StuffApi.singleton.bind(StuffApi);
    let fetched = 0;
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) => {
      if (path !== TOLLA) return real(path);
      // The singleton door hands out the resident one; only a miss mints.
      const resident = StuffApi.findByTemplatePath(TOLLA);
      if (resident) return resident;
      fetched += 1;
      return makeStuffAtPath(() => new Worker(), TOLLA) as unknown as Stuff;
    }) as never);
    // 07:00 — her stop is the yard, and nobody has stood it up: no load.
    atClock(2, 7);
    EmploymentApi.tickRoster();
    await settle();
    expect(fetched).toBe(0);
    // 09:00 — her stop is the cellar, which is standing: she is fetched there.
    atClock(2, 9);
    EmploymentApi.tickRoster();
    await settle();
    expect(fetched).toBe(1);
    const tolla = StuffApi.findByTemplatePath(TOLLA) as unknown as { getContainer(): Stuff | null };
    expect(tolla.getContainer()?.stuffId).toBe(world.rooms.get(CELLAR)!.stuffId);
  });

  it('⚠ a stop still standing up is waited for — its cast brings her, and no second of her is fetched beside it (#313)', async () => {
    const world = seed({ out: true });
    round(world, [{ hours: [8, 12], station: CELLAR }]);
    const real = StuffApi.singleton.bind(StuffApi);
    let fetched = 0;
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) => {
      if (path === CELLAR) {
        // The cellar is registered but still establishing: its `cast:`
        // line stands her up before the singleton door hands it out.
        await Promise.resolve();
        if (!StuffApi.findByTemplatePath(TOLLA)) makeStuffAtPath(() => new Worker(), TOLLA);
        return world.rooms.get(CELLAR);
      }
      if (path !== TOLLA) return real(path);
      // The singleton door hands out the resident one; only a miss mints.
      const resident = StuffApi.findByTemplatePath(TOLLA);
      if (resident) return resident;
      fetched += 1;
      return makeStuffAtPath(() => new Worker(), TOLLA) as unknown as Stuff;
    }) as never);
    atClock(2, 9);
    EmploymentApi.tickRoster();
    await settle();
    expect(fetched).toBe(0);
    const tolla = StuffApi.findByTemplatePath(TOLLA) as unknown as { getContainer(): Stuff | null };
    expect(tolla.getContainer()?.stuffId).toBe(world.rooms.get(CELLAR)!.stuffId);
  });
});

describe('cover, on demand', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it('⭐⭐ nobody rostered is tending, so the proprietor covers — and stands where the work is', async () => {
    const { rooms } = seed({ out: true, proprietor: true });
    makeStuffAtPath(() => new Worker(), TOLLA);
    const dave = makeStuffAtPath(() => new Worker(), DAVE);
    ContainmentApi.move(dave as never, rooms.get(CELLAR) as never);

    atClock(2, 20); // Wednesday 20:00 — Tolla is off
    EmploymentApi.tickRoster();
    await settle();

    expect(dave.getEmployment(BUSINESS)?.status).toBe('on-shift');
    // ⚠ The old brain asked "is another maker in MY room", which made cover
    // a question about where the proprietor happened to be standing. He was
    // in the cellar; the bar was unattended; he comes out.
    expect(dave.getContainer()?.stuffId).toBe(rooms.get(BAR)!.stuffId);
    // ⭐ And the order matters: `isFulfilling` reads the room, so the cover
    // only actually serves anybody once the move has landed.
    expect(dave.isFulfilling('bartending')).toBe(true);
  });

  it('a rostered bartender comes on shift and the cover ends', async () => {
    const { rooms } = seed({ out: true, proprietor: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    const dave = makeStuffAtPath(() => new Worker(), DAVE);
    ContainmentApi.move(tolla as never, rooms.get(OFFSTAGE) as never);
    ContainmentApi.move(dave as never, rooms.get(BAR) as never);

    atClock(2, 20);
    EmploymentApi.tickRoster();
    await settle();
    expect(dave.getEmployment(BUSINESS)?.status).toBe('on-shift');

    atClock(2, 10); // Tolla's window
    EmploymentApi.tickRoster();
    await settle();

    expect(tolla.getEmployment(BUSINESS)?.status).toBe('on-shift');
    expect(dave.getEmployment(BUSINESS)?.status).not.toBe('on-shift');
  });

  it('⭐⭐ a proprietor who holds a roster seat is never "stood down" — their shift is not a cover (storage-and-ice drive)', async () => {
    const { business, rooms } = seed({ out: true, proprietor: true });
    // Dave keeps the book on a seat of his own; Tolla tends the bar.
    business.positions = [
      ...business.positions,
      { key: 'keeper', label: 'keeping the book', wageRate: 4, fulfills: ['appraisal'] },
    ];
    business.rosterSlots = [
      ...business.rosterSlots,
      { positionKey: 'keeper', assignee: DAVE, schedule: [{ days: [0, 1, 2, 3, 4], hours: [6, 20] }] },
    ];
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    const dave = makeStuffAtPath(() => new Worker(), DAVE);
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);
    ContainmentApi.move(dave as never, rooms.get(BAR) as never);

    atClock(2, 10); // both windows open
    EmploymentApi.tickRoster();
    await settle();
    EmploymentApi.tickRoster();
    await settle();

    expect(tolla.getEmployment(BUSINESS)?.status).toBe('on-shift');
    // ⚠ Before the fix the second pass saw Tolla on shift and Dave "covering",
    // and `endCover` deleted Dave's employment outright.
    expect(dave.getEmployment(BUSINESS)?.positionKey).toBe('keeper');
    expect(dave.getEmployment(BUSINESS)?.status).toBe('on-shift');
  });

  /**
   * ⭐⭐ The rail cover for a proprietor rostered on a seat that serves
   * nothing (culture-language D8d): Dave holds the bar's `owner` seat on his
   * own roster, and the bar still gets him when nobody rostered on a
   * fulfilling seat is on shift. His own record is kept while he covers and
   * is his again when the cover ends — he goes back to his station.
   */
  it('⭐⭐ a proprietor rostered on a non-fulfilling seat covers the rail, and gets his own seat back', async () => {
    const { business, rooms } = seed({ out: true, proprietor: true });
    business.positions = [
      ...business.positions,
      { key: 'owner', label: 'in the office', wageRate: 0 },
    ];
    business.rosterSlots = [
      ...business.rosterSlots,
      { positionKey: 'owner', assignee: DAVE, station: CELLAR, schedule: [{ days: [0, 1, 2, 3, 4], hours: [10, 24] }] },
    ];
    const hand = makeStuffAtPath(() => new Worker(), TOLLA);
    const dave = makeStuffAtPath(() => new Worker(), DAVE);
    ContainmentApi.move(hand as never, rooms.get(OFFSTAGE) as never);
    ContainmentApi.move(dave as never, rooms.get(CELLAR) as never);

    atClock(2, 20); // Wednesday 20:00 — the hand is off, Dave is in the office
    EmploymentApi.tickRoster();
    await settle();
    EmploymentApi.tickRoster();
    await settle();

    // Nobody rostered on the rail is on shift: he covers it, and serves.
    expect(dave.getEmployment(BUSINESS)?.positionKey).toBe('bartender');
    expect(dave.getEmployment(BUSINESS)?.status).toBe('on-shift');
    expect(dave.getContainer()?.stuffId).toBe(rooms.get(BAR)!.stuffId);
    expect(dave.isFulfilling('bartending')).toBe(true);

    atClock(3, 10); // Thursday 10:00 — the hand's window, and Dave's
    EmploymentApi.tickRoster();
    await settle();
    EmploymentApi.tickRoster();
    await settle();

    expect(hand.getEmployment(BUSINESS)?.status).toBe('on-shift');
    // ⚠ Before D8d the early return skipped every rostered proprietor, so
    // Dave never covered; and a cover that ended DELETED his only record.
    expect(dave.getEmployment(BUSINESS)?.positionKey).toBe('owner');
    expect(dave.getEmployment(BUSINESS)?.status).toBe('on-shift');
    expect(dave.getContainer()?.stuffId).toBe(rooms.get(CELLAR)!.stuffId);
  });

  it('⚠ a proprietor whose employment ended while he covered is not handed his old seat back', async () => {
    const { business, rooms } = seed({ out: true, proprietor: true });
    business.positions = [...business.positions, { key: 'owner', label: 'in the office', wageRate: 0 }];
    business.rosterSlots = [
      ...business.rosterSlots,
      { positionKey: 'owner', assignee: DAVE, station: CELLAR, schedule: [{ days: [0, 1, 2, 3, 4], hours: [10, 24] }] },
    ];
    const hand = makeStuffAtPath(() => new Worker(), TOLLA);
    const dave = makeStuffAtPath(() => new Worker(), DAVE);
    ContainmentApi.move(hand as never, rooms.get(OFFSTAGE) as never);
    ContainmentApi.move(dave as never, rooms.get(CELLAR) as never);

    atClock(2, 20);
    EmploymentApi.tickRoster();
    await settle();
    expect(dave.getEmployment(BUSINESS)?.positionKey).toBe('bartender');

    // He quits mid-cover: the house's one record of him says so.
    await withRootContext(business, 'quit', () => dave._setEmploymentStatus(BUSINESS, 'quit'));
    await withRootContext(business, 'endCover', () => business.endCover(dave as never));

    expect(dave.getEmployment(BUSINESS)?.status).toBe('quit');
    expect(dave.getEmployment(BUSINESS)?.positionKey).not.toBe('owner');
  });

  it('⚠ a house with no fulfilling seat is never covered — there is nothing to cover', async () => {
    const { business, rooms } = seed({ out: true, proprietor: true });
    business.positions = [
      { key: 'keeper', label: 'keeping the bar', wageRate: 0, purchases: true },
    ];
    business.rosterSlots = [
      {
        positionKey: 'keeper',
        assignee: TOLLA,
        schedule: [{ days: [0, 1, 2, 3, 4], hours: [6, 14] }],
      },
    ];
    makeStuffAtPath(() => new Worker(), TOLLA);
    const dave = makeStuffAtPath(() => new Worker(), DAVE);
    ContainmentApi.move(dave as never, rooms.get(CELLAR) as never);

    atClock(2, 20);
    EmploymentApi.tickRoster();
    await settle();

    expect(dave.getEmployment(BUSINESS)).toBeUndefined();
    expect(dave.getContainer()?.stuffId).toBe(rooms.get(CELLAR)!.stuffId);
  });
});

/**
 * ⭐⭐⭐ The regression that broke the realm's MAIN SHOP — pinned, through
 * the real roster tick.
 *
 * `operatingLocations[0]` for the general store is its **COUNTER**, and
 * deliberately so: a house that listed only the room was unfindable as a
 * supplier, so the fixture is first. The old `moveForShift` took whatever
 * was first, `singletonOrClone`d it, and teleported the assignee into it
 * — a `Stock` being a `Container`. Two consequences, both found by the
 * reachability sweep's drive and neither visible to any unit test:
 *
 *  1. a SECOND counter was minted at that template path, so every
 *     `findByTemplatePath` of it threw `expected singleton, found N` —
 *     and `BuyController` does exactly that on every purchase. `buy
 *     torch` answered *"Something went wrong in BuyController"* at the
 *     realm's main shop on a fresh boot, for every good on the shelf.
 *  2. the shopkeeper stood inside the till.
 *
 * ⚠ The drive found the count at THREE: this, plus two consignment
 * brains with the same `?? singletonOrClone(shelfPath)` fallback, all
 * three aimed at one counter.
 */
describe('⚠⚠ a FIXTURE in operatingLocations is not a place to stand', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it('skips the Thing, takes the room, and mints no second fixture', async () => {
    // ⚠ , not : a kernel test proves the kernel over
    // synthetic fixtures, and  refuses one that names
    // shipped content. It said so on the first run.
    const COUNTER = '/test/shop/counter';
    const { rooms } = seed({ out: true });
    const business = StuffApi.findByTemplatePath(BUSINESS)!;
    // The shipped shape: the fixture FIRST, the room second.
    (business as unknown as { operatingLocations: string[] })
      .operatingLocations = [COUNTER, BAR];
    // A counter is Matter that happens to hold things — which is exactly
    // what made a bare `isContainer` test insufficient.
    const counter = makeStuffAtPath(() => new Fixture(), COUNTER);

    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(OFFSTAGE) as never);

    atClock(2, 10); // Wednesday 10:00 — on shift
    EmploymentApi.tickRoster();
    await settle();

    expect(
      tolla.getContainer()?.stuffId,
      'the worker stands in the ROOM, never inside the counter',
    ).toBe(rooms.get(BAR)!.stuffId);
    // ⭐ The assertion that would have caught the shipped bug: one
    // counter. `findByTemplatePath` THROWS on two, so this call is itself
    // the check.
    expect(
      StuffApi.findByTemplatePath(COUNTER)?.stuffId,
      'and no second counter was minted at that path',
    ).toBe((counter as unknown as Stuff).stuffId);
  });

  it('⭐ the seat\'s status is the holder\'s while on shift, and goes when the shift does', async () => {
    class StatusWorker extends StatusMixin(EmployedMixin(MobileMixin(ContainableMixin(Idea)))) {
      static _mixinName = 'StatusWorker';
    }
    const { rooms } = seed({ out: true, onShiftStatus: 'behind the bar' });
    const tolla = makeStuffAtPath(() => new StatusWorker(), TOLLA);
    ContainmentApi.move(tolla as never, rooms.get(OFFSTAGE) as never);

    atClock(2, 10); // on shift
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getStatus()).toBe('behind the bar');

    atClock(2, 15); // off shift
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getStatus()).toBe('');
  });

  it('⭐ a hand already off shift, standing in the bar after a restart, leaves the narrative — every tick, unless its hours call it (D15)', async () => {
    const { rooms } = seed({ out: true });
    const tolla = makeStuffAtPath(() => new Worker(), TOLLA);
    // Where the room's `cast:` spawned her at boot — in the bar, off shift.
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);

    atClock(2, 18); // Wednesday 18:00 — off shift; nothing transitions
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();

    // Put back in by hand with nothing calling her: the next tick takes her
    // out again — off shift and called nowhere is out of the narrative.
    ContainmentApi.move(tolla as never, rooms.get(BAR) as never);
    atClock(2, 19);
    EmploymentApi.tickRoster();
    await settle();
    expect(tolla.getContainer()).toBeNull();
  });
});

