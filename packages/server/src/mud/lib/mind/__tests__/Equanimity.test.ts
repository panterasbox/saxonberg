/**
 * ⭐ The meter (mind D2, D3, D6–D10, D13–D16): one stock on every mind,
 * felt as a word, spent by fright, slowed by the body, restored by company
 * and a liked mouthful, and broken only by a shock on a mind already ragged.
 *
 * The host is `EquanimityMixin(Actor)` — the mixin over the acting body it
 * composes on in every shipped host — with a species the test builds, so
 * each rule is read against one fact at a time.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Actor } from '../../creature/Actor';
import { EquanimityMixin, EQUANIMITY_RESERVE_KEY } from '../Equanimity';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import Animal from '../../../platform/idea/species/Animal';
import Person from '../../../platform/idea/species/Person';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { MessageApi } from '../../../api/message';
import { MixinApi } from '../../../api/mixin';
import { ConditionApi } from '../../../api/condition';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import Thing from '../../../platform/thing/Thing';
import { CombatApi } from '../../../api/combat';
import { BiomeApi } from '../../../api/biome';
import { ContainmentApi } from '../../../api/containment';
import { Idea } from '../../stuff/Idea';
import { ContainerMixin } from '../../spatial/Container';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

class Mind extends EquanimityMixin(Actor) {}
class Room extends ContainerMixin(Idea) {}
/** A mind that thinks badly of everyone (the regard gate). */
class Sour extends Mind {
  public regardFor(): number {
    return -20;
  }
}

let now = 1_000_000;
let seq = 0;
let lines: string[] = [];

function species(o: { mind?: string[] | 'none' | null; sentient?: boolean } = {}): Species {
  // ⭐ No mind is a kind with no `Mind` (species W1); a person's kind composes
  // Personhood over an animal's mind.
  if (o.mind === 'none' || o.mind === null) {
    const f = makeStuff(() => new Fauna());
    stampTemplatePathForTest(f, `/nature/idea/species/test/mind-${(seq += 1)}`);
    return f;
  }
  const s = makeStuff(() => ((o.sentient ?? true) ? new Person() : new Animal()));
  s.setMind(o.mind ?? ['hunger', 'thirst', 'tiredness', 'pain', 'cold', 'heat', 'filth']);
  stampTemplatePathForTest(s, `/nature/idea/species/test/mind-${(seq += 1)}`);
  return s;
}

function mind(o: Parameters<typeof species>[0] = {}): Mind {
  const m = makeStuff(() => new Mind());
  m.setSpecies(species(o));
  m.installEquanimityReserve();
  return m;
}

describe('equanimity — one meter on every mind', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    now = 1_000_000;
    lines = [];
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
    // Every cue the mind speaks, in order (self.body and the room alike).
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const chain = {
        topic: () => chain,
        toSelf: (m: unknown) => { lines.push(String(m)); return chain; },
        toPeers: (m: unknown) => { lines.push(`ROOM: ${String(m)}`); return chain; },
        send: () => undefined,
      };
      return chain as never;
    });
    vi.spyOn(ConditionApi, 'conditions').mockReturnValue({ ensure: async () => null, need: () => null } as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  describe('what has a mind (D2)', () => {
    it('a kind with no mind carries no reserve and reads steady, 1 and no limit', () => {
      const m = mind({ mind: null });
      expect(m.hasMind()).toBe(false);
      expect(m.hasReserve(EQUANIMITY_RESERVE_KEY)).toBe(false);
      expect(m.equanimityBand()).toBe('steady');
      expect(m.equanimityFactor('sharpness')).toBe(1);
      expect(m.longActStretch()).toBe(1);
    });

    it('`none` over a list is no mind; `[]` is a mind with no body to feed it', () => {
      expect(mind({ mind: 'none' }).hasMind()).toBe(false);
      const shade = mind({ mind: [] });
      expect(shade.hasMind()).toBe(true);
      expect(shade.equanimityLevelPct()).toBe(100);
    });

    it('a fresh mind is full and steady, with no word', () => {
      const m = mind();
      expect(m.equanimityLevelPct()).toBe(100);
      expect(m.bodyState().mind).toBeUndefined();
    });
  });

  describe('the word (D3, D16)', () => {
    it('reads by the band lines, and only a person feels it', () => {
      const m = mind();
      m.setEquanimityPct(60);
      expect(m.equanimityBand()).toBe('unsettled');
      expect(m.bodyState().mind).toBe('unsettled');
      m.setEquanimityPct(40);
      expect(m.bodyState().mind).toBe('frayed');
      m.setEquanimityPct(10);
      expect(m.bodyState().mind).toBe('ragged');
      const animal = mind({ sentient: false });
      animal.setEquanimityPct(10);
      expect(animal.equanimityBand()).toBe('ragged');
      expect(animal.bodyState().mind).toBeUndefined();
    });

    it('a band is left upward only past its line and the margin', () => {
      const m = mind();
      m.setEquanimityPct(70);
      expect(m.equanimityBand()).toBe('unsettled');
      m.adjustReserve(EQUANIMITY_RESERVE_KEY, Quantity.of(5.5, '%')); // 75.5: on the line
      expect(m.equanimityBand()).toBe('unsettled');
      m.adjustReserve(EQUANIMITY_RESERVE_KEY, Quantity.of(2, '%')); // 77.5: past it
      expect(m.equanimityBand()).toBe('steady');
    });

    it('speaks each worsening once, each step back, and steady again at the top', () => {
      const m = mind();
      m.noteBodyState(); // seed
      lines = [];
      m.setEquanimityPct(60);
      m.setEquanimityPct(60);
      m.setEquanimityPct(40);
      m.setEquanimityPct(10);
      m.setEquanimityPct(40);
      m.setEquanimityPct(60);
      m.setEquanimityPct(100);
      expect(lines).toEqual([
        'You feel unsettled.',
        'Your nerves are fraying.',
        'You are ragged, worn down to the last of yourself.',
        'You feel a little more yourself.',
        'You feel less on edge.',
        'You feel steady again.',
      ]);
    });
  });

  describe('fear (D9)', () => {
    it('three sizes spend 10 · 30 · 60 and say their line', async () => {
      const m = mind();
      await m.jolt('start', 'staged');
      expect(m.equanimityLevelPct()).toBe(90);
      now += 1;
      await m.jolt('fright', 'staged');
      expect(m.equanimityLevelPct()).toBe(60);
      expect(lines).toContain('You start.');
      expect(lines).toContain('Your heart is hammering.');
    });

    it('a second jolt in the same second spends only its excess and says nothing more', async () => {
      const m = mind();
      await m.jolt('fright', 'trap');
      await m.jolt('start', 'wound');
      expect(m.equanimityLevelPct()).toBe(70);
      await m.jolt('shock', 'wound');
      expect(m.equanimityLevelPct()).toBe(40);
      expect(lines.filter((l) => l === 'Your heart is hammering.')).toHaveLength(1);
      expect(lines).not.toContain('You start.');
      expect(lines).not.toContain('A cold shock goes through you.');
    });

    it('a mind that is not conscious is not frightened', async () => {
      const m = mind();
      vi.spyOn(m, 'getConsciousness').mockReturnValue('asleep');
      await m.jolt('shock', 'staged');
      expect(m.equanimityLevelPct()).toBe(100);
    });

    it('a wound jolts by its severity, through afflict', async () => {
      const m = mind();
      m.afflict({ kind: 'trauma', type: 'cut', site: 'body', severity: 1.0, elapsed: 0 } as never);
      await new Promise((r) => setTimeout(r, 0));
      expect(m.equanimityLevelPct()).toBe(70);
    });
  });

  describe('a sight (D9a)', () => {
    it('wears off with exposure — a size off each day it is met — and a week away gives one back', async () => {
      const m = mind();
      const door = makeStuff(() => new Thing());
      door.setFrightens('fright');
      await m.behold(door);
      expect(m.equanimityLevelPct()).toBe(70);
      now += 3600;
      await m.behold(door); // the same day: not met again
      expect(m.equanimityLevelPct()).toBe(70);
      now += 86_400;
      await m.behold(door); // used to it: a start
      expect(m.equanimityLevelPct()).toBe(60);
      now += 86_400;
      await m.behold(door); // nothing now
      expect(m.equanimityLevelPct()).toBe(60);
      now += 8 * 86_400;
      await m.behold(door); // a week away: one size back
      expect(m.equanimityLevelPct()).toBe(50);
    });

    it('an unknown fright word is a row error', () => {
      const door = makeStuff(() => new Thing());
      expect(() => door.setFrightens('terror' as never)).toThrow(/not one of/);
    });
  });

  describe('the break (D10)', () => {
    it('a shock on a ragged person faints them; the room sees it; they come round ragged', async () => {
      const m = mind();
      m.setEquanimityPct(15);
      lines = [];
      await m.jolt('shock', 'death-seen');
      expect(m.isFainted()).toBe(true);
      expect(lines[0]).toBe('Your nerve goes. The room tips, and the floor comes up to meet you.');
      expect(lines.some((l) => l.startsWith('ROOM:') && l.includes('drops to the floor'))).toBe(true);
      now += 46;
      m.reconcileEquanimity();
      expect(m.isFainted()).toBe(false);
      expect(lines).toContain('You come round on the floor, shaking.');
      expect(m.equanimityBand()).toBe('ragged');
    });

    it('a shock on a frayed person frays, never breaks', async () => {
      const m = mind();
      m.setEquanimityPct(40);
      await m.jolt('shock', 'death-seen');
      expect(m.isFainted()).toBe(false);
    });

    it('never while dying, and never an animal', async () => {
      const dying = mind();
      dying.setEquanimityPct(10);
      vi.spyOn(dying, 'isDying').mockReturnValue(true);
      await dying.jolt('shock', 'death-seen');
      expect(dying.isFainted()).toBe(false);
      const animal = mind({ sentient: false });
      animal.setEquanimityPct(10);
      await animal.jolt('shock', 'death-seen');
      expect(animal.isFainted()).toBe(false);
    });
  });

  describe('recovery (D6, D7)', () => {
    it('rides the chain as a consumer with no fuel cost and its own throttle', () => {
      const m = mind();
      const c = m.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY);
      expect(c).toBeDefined();
      expect(c!.satiationCost).toBe(0);
      expect(c!.hydrationCost).toBe(0);
      expect(c!.throttle).toBe(1);
      expect(m.coupledConsumers().find((x) => x.key === 'endurance')?.throttle).toBeUndefined();
    });

    it('hunger, pain, cold and filth multiply into the throttle', () => {
      const m = mind();
      const throttle = (): number => m.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY)!.throttle!;
      m.adjustReserve('satiation', Quantity.of(-90, '%'));
      expect(throttle()).toBeCloseTo(0.75);
      vi.spyOn(m, 'feltPain').mockReturnValue({ band: 'hurting' } as never);
      expect(throttle()).toBeCloseTo(0.5625);
      vi.spyOn(m, 'isShivering').mockReturnValue(true);
      vi.spyOn(m, 'isFilthy').mockReturnValue(true);
      expect(throttle()).toBeCloseTo(0.5625 * 0.75 * 0.9);
    });

    it('⭐ the urge drags recovery — 0.9 at need to go, 0.75 at now — and spends nothing (sanitation)', () => {
      const m = mind({ mind: ['relief'] });
      m.setMass(Quantity.of(70, 'kg')); // a 0.5 L bladder
      const throttle = (): number => m.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY)!.throttle!;
      expect(throttle()).toBe(1);
      m.setBladderL(0.2); // could use a restroom: no drag yet
      expect(throttle()).toBe(1);
      m.setBladderL(0.36); // need to go
      expect(throttle()).toBeCloseTo(0.9);
      m.setBladderL(0.46); // need to go now
      expect(throttle()).toBeCloseTo(0.75);
      m.setEquanimityPct(60);
      expect(m.equanimityLevelPct()).toBe(60); // a drag, never a spend
      m.emptyUnseen();
      expect(throttle()).toBe(1);
      // A kind that does not list it is not slowed.
      const n = mind({ mind: ['thirst'] });
      n.setMass(Quantity.of(70, 'kg'));
      n.setBladderL(0.46);
      expect(n.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY)!.throttle).toBe(1);
    });

    it('a feed the species does not list slows nothing', () => {
      const m = mind({ mind: ['thirst'] });
      m.adjustReserve('satiation', Quantity.of(-100, '%'));
      vi.spyOn(m, 'isShivering').mockReturnValue(true);
      expect(m.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY)!.throttle).toBe(1);
    });

    it('a bodiless mind recovers on its own, unthrottled', () => {
      const m = mind({ mind: [] });
      vi.spyOn(m, 'isLivingBody').mockReturnValue(false);
      m.setEquanimityPct(40);
      now += 3600;
      m.reconcileEquanimity();
      expect(m.equanimityLevelPct()).toBeCloseTo(49.4, 1);
    });
  });

  describe('restorers (D13, D14)', () => {
    it('company credits while it lasts; a liked mouthful glows and does not stack', () => {
      const m = mind();
      m.setEquanimityPct(40);
      m.noteRelish(1, false);
      m.noteRelish(0.5, false);
      now += 1800;
      m.reconcileEquanimity();
      // 12 %/h × strength 1 × half an hour.
      expect(m.equanimityLevelPct()).toBeCloseTo(46, 1);
      now += 1800;
      m.reconcileEquanimity();
      expect(m.equanimityLevelPct()).toBeCloseTo(46, 1);
    });
  });

  describe('readers (D11, D15)', () => {
    it('the bite by word, and the stretch only for a person below unsettled', () => {
      const m = mind();
      m.setEquanimityPct(60);
      expect(m.equanimityFactor('sharpness')).toBe(0.95);
      expect(m.equanimityFactor('mana')).toBe(0.9);
      expect(m.longActStretch()).toBe(1);
      m.setEquanimityPct(40);
      expect(m.equanimityFactor('composure')).toBe(0.85);
      expect(m.equanimityFactor('mana')).toBe(0.75);
      expect(m.longActStretch()).toBe(1.5);
      m.setEquanimityPct(10);
      expect(m.equanimityFactor('mana')).toBe(0.5);
      expect(m.longActStretch()).toBe(2);
      const animal = mind({ sentient: false });
      animal.setEquanimityPct(10);
      expect(animal.equanimityFactor('sharpness')).toBe(0.7);
      expect(animal.longActStretch()).toBe(1);
    });
  });

  describe('the content review (owner, 12-05)', () => {
    const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
    const wound = (m: Mind, severity: number): void => {
      m.afflict({ kind: 'trauma', type: 'cut', site: 'body', severity, elapsed: 0 } as never);
    };

    it('1 · a wound from nowhere frightens by its severity; in a fight one size smaller; a bout you opened, not at all', async () => {
      const a = mind();
      wound(a, 1.0);
      await settle();
      expect(a.equanimityLevelPct()).toBe(70);
      const b = mind();
      const terms = { consented: true, lethality: 'lethal', initiator: 'someone-else' };
      vi.spyOn(CombatApi, 'sessionFor').mockReturnValue({ getState: () => null, getTerms: () => terms } as never);
      wound(b, 1.0);
      await settle();
      expect(b.equanimityLevelPct()).toBe(90);
      const c = mind();
      vi.spyOn(c, 'getIdentityPath').mockReturnValue('/me');
      const bout = { consented: true, lethality: 'non-lethal', initiator: '/me' };
      vi.spyOn(CombatApi, 'sessionFor').mockReturnValue({ getState: () => null, getTerms: () => bout } as never);
      wound(c, 2.5);
      await settle();
      expect(c.equanimityLevelPct()).toBe(100);
    });

    it('8 · overheating slows recovery like shivering, where the species lists heat', () => {
      const m = mind();
      vi.spyOn(m, 'heatBudget').mockReturnValue({ regime: 'overheating' } as never);
      expect(m.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY)!.throttle).toBeCloseTo(0.75);
    });

    it('#357: a reconcile over hours reads the heat budget ONCE, not once a slice', () => {
      // The metabolism runs only where a world clock stands.
      makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
      const m = mind();
      const budget = vi.spyOn(m, 'heatBudget').mockReturnValue({ regime: 'overheating' } as never);
      m.reconcileMetabolism(); // stamps the clock
      now += 3 * 3600; // 180 one-minute slices
      budget.mockClear();
      const slices = vi.spyOn(m as unknown as { integrateSlice(s: number): void }, 'integrateSlice');
      m.reconcileMetabolism();
      expect(slices.mock.calls.length).toBeGreaterThan(100);
      expect(budget.mock.calls.length).toBe(1);
      // …and outside a reconcile the read is live again.
      budget.mockClear();
      m.coupledConsumers();
      expect(budget.mock.calls.length).toBe(1);
    });

    it('9 · asleep, the mind recovers at twice the waking rate', () => {
      const m = mind();
      const awake = m.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY)!.maxPerMin;
      vi.spyOn(m, 'isSleeping').mockReturnValue(true);
      expect(m.coupledConsumers().find((x) => x.key === EQUANIMITY_RESERVE_KEY)!.maxPerMin).toBeCloseTo(awake * 2);
    });

    it('11 · company is a two-way exchange, never from someone held in contempt', () => {
      const room = makeStuff(() => new Room());
      const a = mind();
      const b = mind();
      const sour = mind();
      for (const x of [a, b, sour]) ContainmentApi.move(x as never, room as never);
      a.setEquanimityPct(40);
      // b speaks: a hears — but has not spoken while b was here.
      a.noteUtterance(b);
      now += 1800;
      a.reconcileEquanimity();
      expect(a.equanimityLevelPct()).toBeCloseTo(40, 0);
      // a speaks, b hears: now it is an exchange.
      a.noteUtterance(a);
      a.noteUtterance(b);
      now += 1800;
      a.reconcileEquanimity();
      expect(a.equanimityLevelPct()!).toBeGreaterThan(44);
      // someone a thinks badly of is no company.
      const c = makeStuff(() => new Sour());
      c.setSpecies(species());
      c.installEquanimityReserve();
      const isBelief = MixinApi.isBeliefStore.bind(MixinApi);
      vi.spyOn(MixinApi, 'isBeliefStore').mockImplementation(((o: never) => o === (c as never) || isBelief(o)) as never);
      ContainmentApi.move(c as never, room as never);
      c.setEquanimityPct(40);
      c.noteUtterance(c);
      c.noteUtterance(sour);
      now += 1800;
      c.reconcileEquanimity();
      expect(c.equanimityLevelPct()).toBeCloseTo(40, 0);
    });

    it('17 · no faint where going down would itself kill: immersed past the surface', async () => {
      const m = mind();
      m.setEquanimityPct(10);
      vi.spyOn(BiomeApi, 'mediumFor').mockReturnValue({ immersed: true, atSurface: false } as never);
      await m.jolt('shock', 'death-seen');
      expect(m.isFainted()).toBe(false);
      expect(m.equanimityLevelPct()).toBe(0);
    });
  });

  describe('one meter per person (D4)', () => {
    it('the slice carries the level into a fork', () => {
      const a = mind();
      a.setEquanimityPct(33);
      const b = mind();
      b.mergeSlice_Equanimity(a.forkSlice_Equanimity());
      expect(b.equanimityLevelPct()).toBeCloseTo(33);
    });
  });
});
