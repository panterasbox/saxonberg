import "../../../../test-bootstrap";
import { GrammarApi } from '../../../api/grammar';
import { describe, it, expect, beforeEach, afterEach, vi  } from 'vitest';
import Exit from '../Exit';
import Door from '../../../platform/thing/Door';
import Location from '../../place/Location';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { BoundaryApi } from '../../../api/boundary';
import { SensorMixin } from '../../message/Sensor';
import { ContainableMixin } from '../../spatial/Containable';
import { MobileMixin } from '../../spatial/Mobile';
import { NamedMixin } from '../../description/Named';
import {
  makeStuff,  makeStuffAtPath,
  seedKernelContentStore,
} from '../../security/__tests__/test-setup';
import { Idea } from "../../stuff/Idea";
import { buildAllModes } from '../../locomotion/__tests__/test-helpers';
import { LocomotionApi } from '../../../api/locomotion';

const SensorBase = NamedMixin(MobileMixin(SensorMixin(ContainableMixin(Idea))));
class TestMover extends SensorBase {
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

const PeerBase = NamedMixin(SensorMixin(ContainableMixin(Idea)));
class PeerSensor extends PeerBase {
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

describe('Exit', () => {
  beforeEach(() => {
    seedKernelContentStore();
  });

  let zone: CartesianZone;
  let locA: Location;
  let locB: Location;
  let mover: TestMover;
  let peerInA: PeerSensor;
  let peerInB: PeerSensor;

  beforeEach(() => {
    buildAllModes();
    zone = makeStuff(() => new CartesianZone());

    locA = makeStuff(() => new Location());
    locA.setShortDescription('Location A');

    locB = makeStuff(() => new Location());
    locB.setShortDescription('Location B');

    zone.addLocation(locA, 0, 0, 0);
    zone.addLocation(locB, 0, 1, 0);

    mover = makeStuff(() => new TestMover());
    mover.setName('Alice');
    ContainmentApi.move(mover, locA);

    peerInA = makeStuff(() => new PeerSensor());
    peerInA.setName('PeerA');
    ContainmentApi.move(peerInA, locA);

    peerInB = makeStuff(() => new PeerSensor());
    peerInB.setName('PeerB');
    ContainmentApi.move(peerInB, locB);
  });

  function bodiesOf(frames: unknown[]): string[] {
    return frames.map((f) => (f as { body: string }).body);
  }

  describe('canTraverse', () => {
    it('returns ok in the normal case', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      expect((await exit.canTraverse(mover))).toEqual({ ok: true });
    });

    it('returns not ok when blocked', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'north',
        source: locA,
        destination: locB,
        blocked: true,
      }));
      const result = (await exit.canTraverse(mover));
      expect(result.ok).toBe(false);
      expect(result.reason).toMatch(/blocked/i);
    });

    it('returns not ok when door is closed', async () => {
      const door = await StuffApi.create(() => new Door());
      door.setShortDescription('oak door');
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      BoundaryApi.attach(door, exit);
      const result = (await exit.canTraverse(mover));
      expect(result.ok).toBe(false);
      expect(result.reason).toMatch(/closed/i);
      // Sentence-start: the presentation is capitalized, no re-prefixed
      // article ("Oak door is closed.", not "The oak door…").
      expect(result.reason).toMatch(/oak door/i);
    });

    it('⭐ a door that swings shut behind you is passed shut, and stays shut (ceramics browser walk)', async () => {
      const door = await StuffApi.create(() => new Door());
      door.setShortDescription('shop door');
      door.setClosesBehind(true);
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      BoundaryApi.attach(door, exit);
      expect((await exit.canTraverse(mover))).toEqual({ ok: true });
      expect(door.isOpen()).toBe(false);
      expect(door.transmissivity('movement', 'A', 'B') > 0).toBe(true);
    });

    it('…but a LOCKED swinging door still refuses', async () => {
      const door = await StuffApi.create(() => new Door());
      door.setShortDescription('shop door');
      door.setClosesBehind(true);
      (door as unknown as { setLocked(v: boolean): void }).setLocked(true);
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      BoundaryApi.attach(door, exit);
      const result = await exit.canTraverse(mover);
      expect(result.ok).toBe(false);
      // ⚠ The bolt is the LOCK gate's, not the movement channel's: the
      // latch still swings, and the lock refuses whoever it does not open for.
      expect(result.gate).toBe('locked');
    });

    it('returns ok when door is open', async () => {
      const door = await StuffApi.create(() => new Door());
      door.setShortDescription('oak door');
      door.open();
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      BoundaryApi.attach(door, exit);
      expect((await exit.canTraverse(mover))).toEqual({ ok: true });
    });
  });

  describe('traverse', () => {
    it('moves the mover to the destination', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      await LocomotionApi.go(mover, exit, 'walk');
      expect(mover.getContainer()).toBe(locB);
    });

    it('broadcasts departure to source peers excluding the mover', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      await LocomotionApi.go(mover, exit, 'walk');

      const peerATexts = bodiesOf(peerInA.received);
      expect(peerATexts.length).toBe(1);
      expect(peerATexts[0]).toMatch(/Alice.* walks (<direction>)?north/);

      const peerBTexts = bodiesOf(peerInB.received);
      expect(peerBTexts.length).toBe(1);
      expect(peerBTexts[0]).toMatch(/walks in from the (<direction>)?south/);
    });

    it('⭐ a ladder reads "walks down" and "walks in from above", never "to the down"', async () => {
      // Found driving the rubber build's flooded substation in a browser:
      // "You leave to the down. You arrive from the up."
      const exit = makeStuff(() => new Exit({ direction: 'down', source: locA, destination: locB }));
      await LocomotionApi.go(mover, exit, 'walk');
      const left = bodiesOf(peerInA.received)[0]!;
      expect(left).toMatch(/walks (<direction>)?down/);
      expect(left).not.toContain('to the');
      const came = bodiesOf(peerInB.received)[0]!;
      expect(came).toContain('walks in from above');
    });

    it('uses custom messageIn/messageOut when provided', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'north',
        source: locA,
        destination: locB,
        messageOut: 'custom departure',
        messageIn: 'custom arrival',
      }));
      await LocomotionApi.go(mover, exit, 'walk');
      expect(bodiesOf(peerInA.received)).toEqual(['custom departure']);
      expect(bodiesOf(peerInB.received)).toEqual(['custom arrival']);
    });

    it('interpolates {{ mover }} in custom messages', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'out',
        source: locA,
        destination: locB,
        messageOut: '{{ mover }} leaves the wardrobe.',
        messageIn: '{{ mover }} emerges from the wardrobe.',
      }));
      await LocomotionApi.go(mover, exit, 'walk');
      const departText = bodiesOf(peerInA.received)[0]!;
      const arriveText = bodiesOf(peerInB.received)[0]!;
      expect(departText).toContain('Alice');
      expect(departText).toContain('leaves the wardrobe.');
      expect(departText).toContain(`stuff-id="${mover.stuffId}"`);
      expect(arriveText).toContain('Alice');
      expect(arriveText).toContain('emerges from the wardrobe.');
    });

    it('degrades arrival message when direction has no inverse', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'office', source: locA, destination: locB }));
      await LocomotionApi.go(mover, exit, 'walk');
      const arrText = bodiesOf(peerInB.received)[0]!;
      expect(arrText).toContain('walks in');
      expect(arrText).not.toContain('from the');
    });

    it('invokes ContainmentApi.move between broadcasts', async () => {
      const moveSpy = vi.spyOn(ContainmentApi, 'move');
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      await LocomotionApi.go(mover, exit, 'walk');
      expect(moveSpy).toHaveBeenCalledWith(mover, locB);
      moveSpy.mockRestore();
    });
  });

  describe('inverse back-pointer', () => {
    it('is undefined on a freshly-constructed Exit', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      expect(exit.getInverse()).toBeUndefined();
    });

    it('addBidirectionalExit wires both inverse pointers', async () => {
      await locA.addBidirectionalExit(locB, 'north');
      const forward = locA.getExit('north');
      const back = locB.getExit('south');
      expect(forward).toBeDefined();
      expect(back).toBeDefined();
      expect(forward!.getInverse()).toBe(back);
      expect(back!.getInverse()).toBe(forward);
    });

    it('inverse?.direction returns the opposite cardinal', async () => {
      await locA.addBidirectionalExit(locB, 'north');
      const forward = locA.getExit('north')!;
      expect(forward.getInverse()?.getDirection()).toBe('south');
    });

    it('one-way addExit leaves inverse undefined', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'north', source: locA, destination: locB }));
      await locA.addExit(exit);
      expect(exit.getInverse()).toBeUndefined();
    });
  });
});

describe('Exit lazy destination resolution', () => {
  afterEach(() => {
    StuffApi.clearAll();
  });

  it('throws on sync destination access when path not loaded', async () => {
    const a = makeStuffAtPath(() => new Location(), '/zone/a');
    const exit = makeStuff(() => new Exit({
      direction: 'east',
      source: a,
      destinationPath: '/zone/never-loaded',
    }));

    expect(() => exit.getDestination()).toThrow(/not yet loaded/);
  });

  it('resolves the path-form destination via findByTemplatePath each call', async () => {
    const a = makeStuffAtPath(() => new Location(), '/zone/a');
    const b = makeStuffAtPath(() => new Location(), '/zone/b');

    const exit = makeStuff(() => new Exit({
      direction: 'east',
      source: a,
      destinationPath: '/zone/b',
    }));

    expect(exit.getDestination()).toBe(b);
    expect(exit.getDestination()).toBe(b);
  });

  it('resolves on every read — hot-swap of the registered singleton is observed on the next call', async () => {
    // Pre-cache-drop, the Exit would have cached the first resolved
    // ref and returned it forever, even if the singleton was
    // re-registered (hot-reload, admin swap, etc.). After the
    // cache drop, every read goes through `findByTemplatePath`.
    const a = makeStuffAtPath(() => new Location(), '/zone/a');
    const b1 = makeStuffAtPath(() => new Location(), '/zone/b');

    const exit = makeStuff(() => new Exit({
      direction: 'east',
      source: a,
      destinationPath: '/zone/b',
    }));
    expect(exit.getDestination()).toBe(b1);

    // Swap the singleton at /zone/b: unregister b1, register b2.
    StuffApi.unregister(b1);
    const b2 = makeStuffAtPath(() => new Location(), '/zone/b');

    // Next read observes the swap.
    expect(exit.getDestination()).toBe(b2);
    expect(exit.getDestination()).not.toBe(b1);
  });

  it('getDestinationTemplatePath returns the path regardless of resolution', async () => {
    const a = makeStuffAtPath(() => new Location(), '/zone/a');
    const b = makeStuffAtPath(() => new Location(), '/zone/b');

    const liveExit = makeStuff(() => new Exit({
      direction: 'east',
      source: a,
      destination: b,
    }));
    expect(liveExit.getDestinationTemplatePath()).toBe('/zone/b');

    const pathExit = makeStuff(() => new Exit({
      direction: 'west',
      source: b,
      destinationPath: '/zone/a',
    }));
    expect(pathExit.getDestinationTemplatePath()).toBe('/zone/a');
  });
});

describe('Exit.media', () => {
  let zone: CartesianZone;
  let locA: Location;
  let locB: Location;
  let mover: TestMover;

  beforeEach(() => {
    // allowsMode now resolves the LocomotionMode singleton when media
    // is non-empty, so the seeds need to be loaded for the medium
    // lookup to work. Empty-media exits still short-circuit to
    // walk-only without needing a loaded singleton.
    buildAllModes();
    zone = makeStuff(() => new CartesianZone());
    locA = makeStuff(() => new Location());
    locB = makeStuff(() => new Location());
    zone.addLocation(locA, 0, 0, 0);
    zone.addLocation(locB, 0, 1, 0);
    mover = makeStuff(() => new TestMover());
    ContainmentApi.move(mover, locA);
  });

  describe('default behavior (empty media → ground pace family)', () => {
    it('allowsMode("walk") returns true on a fresh Exit', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
      expect(exit.allowsMode('walk')).toBe(true);
    });

    it('allowsMode("sneak"/"run") returns true on a fresh Exit — the care↔speed pace siblings', async () => {
      // Regression: an empty-media exit used to admit ONLY 'walk', so the
      // new sneak/run modes were rejected on every un-authored exit ("You
      // can't sneak that way") — the care↔speed axis was non-functional
      // in-world. Anywhere you can walk you can sneak or run.
      const exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
      expect(exit.allowsMode('sneak')).toBe(true);
      expect(exit.allowsMode('run')).toBe(true);
    });

    it('allowsMode("climb") returns false on a fresh Exit', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
      expect(exit.allowsMode('climb')).toBe(false);
    });

    it('allowsMode("fly") returns false on a fresh Exit', async () => {
      const exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
      expect(exit.allowsMode('fly')).toBe(false);
    });
  });

  describe('medium-grouped behavior', () => {
    it('ground media admits walk and wheeled', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'east', source: locA, destination: locB,
        media: ['ground'],
      }));
      expect(exit.allowsMode('walk')).toBe(true);
      expect(exit.allowsMode('wheeled')).toBe(true);
      expect(exit.allowsMode('climb')).toBe(false);
      expect(exit.allowsMode('swim')).toBe(false);
    });

    it('vertical media admits climb but not walk', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'up', source: locA, destination: locB,
        media: ['vertical'],
      }));
      expect(exit.allowsMode('climb')).toBe(true);
      expect(exit.allowsMode('walk')).toBe(false);
    });

    it('water media admits swim and sailed', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'south', source: locA, destination: locB,
        media: ['water'],
      }));
      expect(exit.allowsMode('swim')).toBe(true);
      expect(exit.allowsMode('sailed')).toBe(true);
      expect(exit.allowsMode('walk')).toBe(false);
    });

    it('a way named for the water it goes into is called the way into it, and answers to that phrase (#330)', async () => {
      const river = makeStuff(() => new Exit({
        direction: 'river', source: locA, destination: locB,
        media: ['water', 'vertical'],
      }));
      expect(river.presentationPhrase().render()).toBe('the way into the river');
      // ⭐ The bare word is the water's: `look river` on the bank is the river,
      // not a tie with the way. A word of the phrase still finds the way, one
      // tier down (`swim river`, whose scope is ways only).
      expect(river.getKeywords()).not.toContain('river');
      expect(river.getKeywords()).toContain('way into the river');
      const [score] = GrammarApi.scoreAll([river.getKeywords()], ['river']);
      expect(score).toBe(GrammarApi.TIER_WORDS);
      // A direction stays its direction, water or not; a dry named way stays its word.
      const south = makeStuff(() => new Exit({ direction: 'south', source: locA, destination: locB, media: ['water'] }));
      expect(south.presentationPhrase().render()).toBe('south');
      const lavoir = makeStuff(() => new Exit({ direction: 'lavoir', source: locA, destination: locB, media: ['ground'] }));
      expect(lavoir.presentationPhrase().render()).toBe('lavoir');
    });

    it('air media admits fly and aerial', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'up', source: locA, destination: locB,
        media: ['air'],
      }));
      expect(exit.allowsMode('fly')).toBe(true);
      expect(exit.allowsMode('aerial')).toBe(true);
    });

    it('mixed media admits modes from each listed medium', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'east', source: locA, destination: locB,
        media: ['ground', 'water'],
      }));
      expect(exit.allowsMode('walk')).toBe(true);
      expect(exit.allowsMode('swim')).toBe(true);
      expect(exit.allowsMode('fly')).toBe(false);
    });

    it('passthrough modes (ride/drive) are never admitted by media match', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'east', source: locA, destination: locB,
        media: ['ground', 'water', 'air', 'vertical'],
      }));
      // Passthrough modes have medium=null — they're never gated by
      // an exit's media list (the host's mode is gated instead).
      expect(exit.allowsMode('ride')).toBe(false);
      expect(exit.allowsMode('drive')).toBe(false);
    });

    it('unknown mode names reject when media is non-empty', async () => {
      const exit = makeStuff(() => new Exit({
        direction: 'east', source: locA, destination: locB,
        media: ['ground'],
      }));
      expect(exit.allowsMode('rocketpack')).toBe(false);
    });
  });

  describe('setMedia validation', () => {
    let exit: Exit;
    beforeEach(() => {
      exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
    });

    it('accepts unique non-empty strings', async () => {
      exit.setMedia(['ground', 'water']);
      expect(exit.getMedia()).toEqual(['ground', 'water']);
    });

    it('throws on duplicates', async () => {
      expect(() => exit.setMedia(['ground', 'ground'])).toThrow(/duplicate/);
    });

    it('throws on empty-string entries', async () => {
      expect(() => exit.setMedia([''])).toThrow(/non-empty/);
    });
  });
});

describe('Exit.canTraverse with mode', () => {
  let zone: CartesianZone;
  let locA: Location;
  let locB: Location;
  let mover: TestMover;

  beforeEach(() => {
    buildAllModes();
    zone = makeStuff(() => new CartesianZone());
    locA = makeStuff(() => new Location());
    locB = makeStuff(() => new Location());
    zone.addLocation(locA, 0, 0, 0);
    zone.addLocation(locB, 0, 1, 0);
    mover = makeStuff(() => new TestMover());
    ContainmentApi.move(mover, locA);
  });

  it('returns ok when mode is admitted by media', async () => {
    const exit = makeStuff(() => new Exit({
      direction: 'up', source: locA, destination: locB,
      media: ['vertical'],
    }));
    expect((await exit.canTraverse(mover, 'climb'))).toEqual({ ok: true });
  });

  it('returns gate=exitMode when mode is not admitted by media', async () => {
    const exit = makeStuff(() => new Exit({
      direction: 'up', source: locA, destination: locB,
      media: ['vertical'],
    }));
    const result = (await exit.canTraverse(mover, 'walk'));
    expect(result.ok).toBe(false);
    expect(result.gate).toBe('exitMode');
    expect(result.mode).toBe('walk');
    expect(result.reason).toMatch(/walk/);
  });

  it('returns ok for mode="walk" when media is empty', async () => {
    const exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
    expect((await exit.canTraverse(mover, 'walk'))).toEqual({ ok: true });
  });

  it('returns gate=exitMode for mode="climb" when media is empty', async () => {
    const exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
    const result = (await exit.canTraverse(mover, 'climb'));
    expect(result.ok).toBe(false);
    expect(result.gate).toBe('exitMode');
  });

  it('returns gate=blocked when blocked, even with matching media', async () => {
    const exit = makeStuff(() => new Exit({
      direction: 'up', source: locA, destination: locB,
      blocked: true, media: ['vertical'],
    }));
    const result = (await exit.canTraverse(mover, 'climb'));
    expect(result.ok).toBe(false);
    expect(result.gate).toBe('blocked');
  });

  it('returns gate=door when door is closed', async () => {
    const door = await StuffApi.create(() => new Door());
    door.setShortDescription('iron gate');
    const exit = makeStuff(() => new Exit({
      direction: 'n', source: locA, destination: locB,
    }));
    BoundaryApi.attach(door, exit);
    const result = (await exit.canTraverse(mover, 'walk'));
    expect(result.ok).toBe(false);
    expect(result.gate).toBe('door');
  });

  it('omits gate when ok=true', async () => {
    const exit = makeStuff(() => new Exit({ direction: 'n', source: locA, destination: locB }));
    const result = (await exit.canTraverse(mover, 'walk'));
    expect(result).toEqual({ ok: true });
  });
});
