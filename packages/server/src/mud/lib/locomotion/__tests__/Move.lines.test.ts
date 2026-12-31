/**
 * ⭐ Movement lines built from the move (alpha-places W9): who rewords a
 * line, most specific first — the CAUSE, the WAY, the PLACE, the mover's
 * KIND, the derived default — and the rule that the mover reads nothing
 * about having moved, only what the look cannot show (`cause.self`).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Exit from '../../boundary/Exit';
import Location from '../../place/Location';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import { ContainmentApi } from '../../../api/containment';
import { LocomotionApi } from '../../../api/locomotion';
import { SchedulerApi } from '../../../api/scheduler';
import { MixinApi } from '../../../api/mixin';
import { Mml } from '../../../api/mml';
import { SensorMixin } from '../../message/Sensor';
import { ContainableMixin } from '../../spatial/Containable';
import { MobileMixin } from '../../spatial/Mobile';
import { NamedMixin } from '../../description/Named';
import { Move } from '../Move';
import { makeStuff, seedKernelContentStore } from '../../security/__tests__/test-setup';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import type { MessageFrame } from '@saxonberg/types';
import { buildAllModes } from './test-helpers';

class Body extends NamedMixin(MobileMixin(SensorMixin(ContainableMixin(Idea)))) {
  received: MessageFrame[] = [];
  protected override handleMessage(msg: MessageFrame): void {
    this.received.push(msg);
  }
  /** What it read, markup stripped. */
  lines(): string[] {
    return this.received.map((f) => (f.body ?? '').replace(/<[^>]+>/g, ''));
  }
}

describe('movement lines — built from the move', () => {
  let locA: Location;
  let locB: Location;
  let north: Exit;
  let wren: Body;
  let left: Body;
  let there: Body;

  beforeEach(async () => {
    seedKernelContentStore();
    buildAllModes();
    const zone = makeStuff(() => new CartesianZone());
    locA = makeStuff(() => new Location());
    locA.setShortDescription('A');
    locB = makeStuff(() => new Location());
    locB.setShortDescription('B');
    zone.addLocation(locA, 0, 0, 0);
    zone.addLocation(locB, 0, 1, 0);
    await locA.addBidirectionalExit(locB, 'north');
    north = locA.getExit('north')!;
    const body = (name: string, at: Location): Body => {
      const b = makeStuff(() => new Body());
      b.setName(name);
      ContainmentApi.move(b, at);
      b.received = [];
      return b;
    };
    wren = body('Wren', locA);
    left = body('Left', locA);
    there = body('There', locB);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Say both halves of a move around the move itself. */
  function moveBy(move: Move): void {
    LocomotionApi.announceDeparture(move);
    ContainmentApi.move(wren, locB);
    LocomotionApi.announceArrival(move);
  }

  describe('the derived default', () => {
    it('a walk reads its mode: *Wren walks north.* / *Wren walks in from the south.*', async () => {
      await LocomotionApi.go(wren, north, 'walk');
      expect(left.lines()).toEqual(['Wren walks north.']);
      expect(there.lines()).toEqual(['Wren walks in from the south.']);
    });

    it('⭐ a meal is left where it was: before the body goes, so the table sees it', async () => {
      const real = MixinApi.isEngaged.bind(MixinApi);
      vi.spyOn(MixinApi, 'isEngaged').mockImplementation(((o: Stuff) => o.stuffId === wren.stuffId || real(o)) as never);
      (wren as unknown as { getEngagements(): unknown[] }).getEngagements = () => [];
      const seen: Array<{ gone: boolean; meal: boolean; work: boolean }> = [];
      vi.spyOn(SchedulerApi, 'cancelByPredicate').mockImplementation((_who, picks) => {
        seen.push({
          gone: left.lines().length > 0,
          meal: picks({ interruptibleBy: new Set(['preconditions-changed']) } as never),
          work: picks({ interruptibleBy: new Set() } as never),
        });
      });
      await LocomotionApi.go(wren, north, 'walk');
      expect(seen).toEqual([{ gone: false, meal: true, work: false }]);
      expect(left.lines()).toEqual(['Wren walks north.']);
    });

    it('the verb is the mode row\'s', () => {
      moveBy(new Move({ mover: wren, from: locA, to: locB, way: north, mode: 'climb' }));
      expect(left.lines()).toEqual(['Wren climbs north.']);
      expect(there.lines()).toEqual(['Wren climbs in from the south.']);
    });

    it('a jump with no way: *is gone* / *is suddenly here*', () => {
      wren.teleport(locB);
      expect(left.lines()).toEqual(['Wren is gone.']);
      expect(there.lines()).toEqual(['Wren is suddenly here.']);
    });

    it('an errand: *leaves* / *arrives* — never *vanishes*', () => {
      wren.teleport(locB, { errand: true });
      expect(left.lines()).toEqual(['Wren leaves.']);
      expect(there.lines()).toEqual(['Wren arrives.']);
    });

    it('stamps the pace on the arrival (a light sleeper wakes to it)', async () => {
      await LocomotionApi.go(wren, north, 'walk');
      expect(there.received[0]?.meta.pace).toBe('walk');
    });
  });

  describe('the mover reads nothing about having moved', () => {
    it('a walk says nothing to the walker', async () => {
      await LocomotionApi.go(wren, north, 'walk');
      expect(wren.lines().filter((l) => /You (leave|arrive)|walks|walk /.test(l))).toEqual([]);
    });

    it('a jump says nothing to the jumper', () => {
      wren.teleport(locB);
      expect(wren.lines().filter((l) => /dissolves|materialize|gone|suddenly/.test(l))).toEqual([]);
    });

    it('…but what the look cannot show reaches them (the cause\'s own line)', () => {
      moveBy(new Move({
        mover: wren, from: locA, to: locB,
        cause: { out: '{{ mover }} falls.', in: '{{ mover }} falls in from above.', self: Mml.text('You fall, and hit the bottom hard.') },
      }));
      expect(wren.lines()).toEqual(['You fall, and hit the bottom hard.']);
      expect(left.lines()).toEqual(['Wren falls.']);
      expect(there.lines()).toEqual(['Wren falls in from above.']);
    });

    it('with nowhere to leave, the cause\'s line comes with the arrival', () => {
      const lone = makeStuff(() => new Body());
      lone.setName('Lone');
      lone.teleport(locB, { cause: { self: Mml.text('You pull the lever.') } });
      expect(lone.lines()).toEqual(['You pull the lever.']);
    });

    it('silent stays silent', () => {
      wren.teleport(locB, { silent: true, cause: { self: Mml.text('You pull the lever.') } });
      expect([...wren.lines(), ...left.lines(), ...there.lines()]).toEqual([]);
    });
  });

  describe('who rewords it, most specific first', () => {
    it('the WAY beats the PLACE and the default', async () => {
      locA.setMessageOut('{{ mover }} leaves the square.');
      north.setMessageOut('{{ mover }} climbs the ladder{{ with }}.');
      // A way words both ends of itself: `messageIn` is what the far room reads.
      north.setMessageIn('{{ mover }} arrives by the ladder.');
      await LocomotionApi.go(wren, north, 'walk');
      expect(left.lines()).toEqual(['Wren climbs the ladder.']);
      expect(there.lines()).toEqual(['Wren arrives by the ladder.']);
    });

    it('the shipped `{{ direction }}` piece still reads the way', async () => {
      north.setMessageOut('{{ mover }} strikes out {{ direction }}.');
      await LocomotionApi.go(wren, north, 'walk');
      expect(left.lines()).toEqual(['Wren strikes out north.']);
    });

    it('the PLACE beats the default, with every piece', async () => {
      locA.setMessageOut('{{ mover }} {{ verb }} off {{ way }} along the quay.');
      locB.setMessageIn('{{ mover }} {{ verb }} up off the quay.');
      await LocomotionApi.go(wren, north, 'walk');
      expect(left.lines()).toEqual(['Wren walks off north along the quay.']);
      expect(there.lines()).toEqual(['Wren walks up off the quay.']);
    });

    it('the CAUSE beats the way', () => {
      north.setMessageOut('{{ mover }} climbs the ladder.');
      moveBy(new Move({
        mover: wren, from: locA, to: locB, way: north,
        cause: { out: 'Sasha hurls {{ mover }} out through the north exit.' },
      }));
      expect(left.lines()).toEqual(['Sasha hurls Wren out through the north exit.']);
    });

    it('the cause names who moved them as `{{ by }}`, bound like the mover', () => {
      moveBy(new Move({
        mover: wren, from: locA, to: locB, way: north, by: there,
        cause: { out: '{{ by }} hurls {{ mover }} out through the {{ direction }} exit.' },
      }));
      expect(left.lines()).toEqual(['There hurls Wren out through the north exit.']);
    });

    it('the place words a move by a way only — a jump reads the default', () => {
      locA.setMessageOut('{{ mover }} leaves the square.');
      wren.teleport(locB);
      expect(left.lines()).toEqual(['Wren is gone.']);
    });

    it('the mover\'s KIND gives its own verb for the mode', () => {
      vi.spyOn(MixinApi, 'isOrganism').mockImplementation((x: Stuff) => x === wren);
      // The kind composes `Gait` (species D20) — the stub stands in for one.
      vi.spyOn(MixinApi, 'hasGait').mockReturnValue(true);
      (wren as unknown as { getSpecies(): unknown }).getSpecies = () => ({
        movementVerbFor: (mode: string) => (mode === 'walk' ? 'slithers' : null),
      });
      moveBy(new Move({ mover: wren, from: locA, to: locB, way: north, mode: 'walk' }));
      expect(left.lines()).toEqual(['Wren slithers north.']);
    });
  });

  describe('the party — one line', () => {
    it('*…, leading a pack mule.* — the led say nothing of their own', async () => {
      const mule = makeStuff(() => new Body());
      mule.setName('a pack mule');
      ContainmentApi.move(mule, locA);
      left.received = [];
      vi.spyOn(MixinApi, 'isCarrying').mockImplementation((x: Stuff) => x === wren);
      const host = wren as unknown as { heldThings(): Stuff[]; ledAnimals(): Stuff[] };
      host.heldThings = () => [];
      host.ledAnimals = () => [mule];
      moveBy(new Move({ mover: wren, from: locA, to: locB, way: north, mode: 'walk' }));
      expect(left.lines()).toEqual(['Wren walks north, leading a pack mule.']);
    });

    it('the arrival names only the led that followed — one left behind is not said', async () => {
      const mule = makeStuff(() => new Body());
      mule.setName('a pack mule');
      const goat = makeStuff(() => new Body());
      goat.setName('a goat');
      ContainmentApi.move(mule, locA);
      ContainmentApi.move(goat, locA);
      vi.spyOn(MixinApi, 'isCarrying').mockImplementation((x: Stuff) => x === wren);
      const host = wren as unknown as { heldThings(): Stuff[]; ledAnimals(): Stuff[] };
      host.heldThings = () => [];
      host.ledAnimals = () => [mule, goat];
      const move = new Move({ mover: wren, from: locA, to: locB, way: north, mode: 'walk' });
      LocomotionApi.announceDeparture(move);
      ContainmentApi.move(wren, locB);
      ContainmentApi.move(mule, locB); // the mule follows; the goat refused and stays
      there.received = [];
      LocomotionApi.announceArrival(move);
      expect(left.lines()).toEqual(['Wren walks north, leading a pack mule and a goat.']);
      expect(there.lines()).toEqual(['Wren walks in from the south, leading a pack mule.']);
    });

    it('*…, carrying Sasha.* — a body in the hands', () => {
      const sasha = makeStuff(() => new Body());
      sasha.setName('Sasha');
      vi.spyOn(MixinApi, 'isCarrying').mockImplementation((x: Stuff) => x === wren);
      vi.spyOn(MixinApi, 'isOrganism').mockImplementation((x: Stuff) => x === sasha);
      const host = wren as unknown as { heldThings(): Stuff[]; ledAnimals(): Stuff[] };
      host.heldThings = () => [sasha];
      host.ledAnimals = () => [];
      moveBy(new Move({ mover: wren, from: locA, to: locB, way: north, mode: 'walk' }));
      expect(left.lines()).toEqual(['Wren walks north, carrying Sasha.']);
      expect(there.lines()).toEqual(['Wren walks in from the south, carrying Sasha.']);
    });

    it('*…, pushing a handcart.* — the cart a body hauls', () => {
      const cart = makeStuff(() => new Body());
      cart.setName('a handcart');
      vi.spyOn(MixinApi, 'isHauling').mockImplementation((x: Stuff) => x === wren);
      (wren as unknown as { getHauledCart(): Stuff }).getHauledCart = () => cart;
      moveBy(new Move({ mover: wren, from: locA, to: locB, way: north, mode: 'walk' }));
      expect(left.lines()).toEqual(['Wren walks north, pushing a handcart.']);
    });

    it('*Wren rides north on a gray mule* — the rider names the line', () => {
      const mule = makeStuff(() => new Body());
      mule.setName('a gray mule');
      ContainmentApi.move(mule, locA);
      const rider = wren;
      left.received = [];
      vi.spyOn(MixinApi, 'isSlotted').mockImplementation((x: Stuff) => x === mule);
      vi.spyOn(MixinApi, 'isMountable').mockImplementation((x: Stuff) => x === mule);
      (mule as unknown as { getAllOccupants(): Map<string, Stuff[]> }).getAllOccupants = () => new Map([['mount', [rider]]]);
      LocomotionApi.announceDeparture(new Move({ mover: mule, from: locA, to: locB, way: north, mode: 'walk' }));
      expect(left.lines()).toEqual(['Wren rides north on a gray mule.']);
    });
  });
});
