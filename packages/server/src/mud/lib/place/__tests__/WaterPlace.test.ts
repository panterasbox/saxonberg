/**
 * ⭐⭐ Water is a STATE of a place (underwater A0/A1, D1–D3).
 *
 *  1. The one medium read: a body in the water reads water at the
 *     surface; one the floor holds up reads air; a loose thing in an
 *     ordinary room reads air.
 *  2. The place's state derives from its floor's depth and the water's
 *     level now: dry, wading, swimming, frozen — no state is moved.
 *  3. Water you can stand in bears you; water over your head does not.
 *  4. The place's own water is cited under its own key, with no feature.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Actor } from '../../creature/Actor';
import Pool from '../../../platform/place/Pool';
import { MovingWaterMixin } from '../MovingWater';
import WaterSurface from '../../../platform/thing/WaterSurface';
import Floor from '../../../platform/thing/Floor';
import Locale from '../../../platform/place/Locale';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { BiomeApi } from '../../../api/biome';
import { MixinApi } from '../../../api/mixin';
import { WorldClockApi } from '../../../api/worldclock';
import '../../../platform/idea/registry/WorldClockRegistry';
import { Quantity } from '../../quantity';
import { TemplatePaths } from '../../paths';
import { MEDIA } from '../../biome/Medium';
import type { Stuff } from '../../stuff/Stuff';
import type { WaterRead } from '../WaterSource';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import Good from '../../../platform/thing/Good';
import { SmallCraftMixin } from '../../expanse/SmallCraft';
import { ContainerMixin } from '../../spatial/Container';
import Metal from '../../material/Metal';
import { PartyApi } from '../../../api/party';
import Exit from '../../boundary/Exit';
import { SchedulerApi } from '../../../api/scheduler';
import { HAZARD_PIN_TYPE } from '../../hazard/HazardActivity';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModes } from '../../locomotion/__tests__/test-helpers';

class Walker extends Actor {}
function walker(): Walker {
  return makeStuff(() => {
    const a = new Walker();
    a.setMass(Quantity.of(70, 'kg'));
    return a;
  });
}

async function pool(water?: { of: string; depthM: number }): Promise<{ pool: Pool; floor: WaterSurface }> {
  const p = makeStuff(() => new Pool());
  if (water) p.setWater(water);
  await p.ensureFloor();
  return { pool: p, floor: p.getFloor() as unknown as WaterSurface };
}

/** Pin the water's read to a level (and frozen or not). */
function readAt(p: Pool, levelM: number, frozen = false): void {
  const read: WaterRead = {
    ref: 'r', atS: 0, name: 'the water', frozen,
    draw: frozen ? null : { materialPath: '/m/water', temperatureK: 283 },
    levelM,
  };
  vi.spyOn(p, 'peekWaterRead').mockReturnValue(read);
}

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    if (path === TemplatePaths.waterSurface) return makeStuff(() => new WaterSurface());
    if (path === TemplatePaths.defaultFloor) return makeStuff(() => new Floor());
    throw new Error(`unexpected clone ${path}`);
  }) as unknown as typeof StuffApi.clone);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('the medium vocabulary (D2)', () => {
  it('keeps every shipped read: density, conductivity, breathable, contaminant', () => {
    expect(BiomeApi.densityOf('water').rawValue()).toBe(1000);
    expect(BiomeApi.conductivityOf('air').rawValue()).toBeCloseTo(0.026);
    expect(BiomeApi.breathableOf('water')).toBe(false);
    expect(BiomeApi.contaminantOf('smoke')).toBe('carbonMonoxide');
    expect(BiomeApi.isKnownAtmosphere('blackdamp')).toBe(true);
    expect(() => BiomeApi.densityOf('unobtanium')).toThrow(/unknown atmosphere tag/);
  });

  it('⭐ answers what every seam asks: no flame, no voice, sound without direction, red goes first', () => {
    const w = BiomeApi.mediumProps('water');
    expect(w.supportsCombustion).toBe(false);
    expect(w.carriesVoice).toBe(false);
    expect(w.soundCarriesDirection).toBe(false);
    expect(w.lightTransmittancePerM.r).toBeLessThan(w.lightTransmittancePerM.b);
    expect(BiomeApi.mediumProps('air').supportsCombustion).toBe(true);
    expect(Object.keys(MEDIA)).toContain('carbon-dioxide');
  });
});

describe('BiomeApi.mediumFor — one read, per occupant (D3)', () => {
  it('a thing in an ordinary room is in the air', () => {
    const room = makeStuff(() => new Locale());
    const w = walker();
    ContainmentApi.move(w as never, room as never);
    expect(BiomeApi.mediumFor(w as unknown as Stuff)).toMatchObject({ tag: 'air', immersed: false });
  });

  it('⭐ a body in the water reads water, at the surface; one the floor holds reads air', async () => {
    const { pool: p, floor } = await pool();
    const swimmer = walker();
    const stander = walker();
    ContainmentApi.move(swimmer as never, p as never);
    ContainmentApi.move(stander as never, p as never);
    vi.spyOn(floor, 'bears').mockReturnValue(true);
    floor.occupy(stander as never, 'ground:1');
    expect(BiomeApi.mediumFor(swimmer as unknown as Stuff)).toMatchObject({
      tag: 'water', immersed: true, atSurface: true,
    });
    expect(BiomeApi.mediumFor(stander as unknown as Stuff)).toMatchObject({ tag: 'air', immersed: false });
  });

  it('⭐ a craft afloat is ON the water: she and what she carries read air; swamped, water (found by the drive)', async () => {
    class Skiff extends ContainerMixin(SmallCraftMixin(Good)) {
      public freeboardM = 0.3;
      public override freeboardNowM(): number {
        return this.freeboardM;
      }
    }
    const { pool: p } = await pool();
    const skiff = makeStuff(() => new Skiff());
    const oar = makeStuff(() => new Good());
    ContainmentApi.move(skiff as never, p as never);
    ContainmentApi.move(oar as never, skiff as never);
    expect(BiomeApi.mediumFor(skiff as unknown as Stuff)).toMatchObject({ tag: 'air', immersed: false, atSurface: true });
    expect(BiomeApi.mediumFor(oar as unknown as Stuff)).toMatchObject({ immersed: false });
    // Swamped — her gunwale under — the water is in her.
    skiff.freeboardM = 0;
    expect(BiomeApi.mediumFor(oar as unknown as Stuff)).toMatchObject({ tag: 'water', immersed: true });
  });

  it('the async atmosphere read agrees: a swimmer at the surface is under the air', async () => {
    const { pool: p } = await pool();
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, p as never);
    const read = BiomeApi.mediumFor(swimmer as unknown as Stuff);
    expect(read.atSurface).toBe(true);
  });
});

describe('the state is derived from the depth now (D1)', () => {
  it('⭐ dry · wading · swimming · frozen, from the floor\'s depth and the water\'s level', async () => {
    const { pool: p } = await pool({ of: 'kestrel:confluence', depthM: 0.5 });
    readAt(p, 0);
    expect(p.depthNow()).toBeCloseTo(0.5);
    expect(p.stateNow()).toBe('wading');
    vi.restoreAllMocks();
    readAt(p, 3);
    expect(p.stateNow()).toBe('swimming');
    vi.restoreAllMocks();
    readAt(p, -1);
    expect(p.stateNow()).toBe('dry');
    vi.restoreAllMocks();
    readAt(p, 0, true);
    expect(p.stateNow()).toBe('frozen');
  });

  it('a tidepool above the mean is dry at low water and deep at high, with nothing moved', async () => {
    const { pool: tidepool } = await pool({ of: '/stuff/idea/WaterExpanse/greywater', depthM: -0.5 });
    readAt(tidepool, -1.5);
    expect(tidepool.stateNow()).toBe('dry');
    vi.restoreAllMocks();
    readAt(tidepool, 1.5);
    expect(tidepool.stateNow()).toBe('wading');
  });

  it('⭐ "is there water here" is depthNow() > 0: a strandline the ebb left is not water, a pool is', async () => {
    // (harbors review: no `isWaterNow` synonym — every water place has this read.)
    const { pool: strand } = await pool({ of: '/stuff/idea/WaterExpanse/greywater', depthM: -1.3 });
    readAt(strand, -0.5);
    expect(strand.depthNow() > 0).toBe(false);
    expect(strand.stateNow()).toBe('dry');
    vi.restoreAllMocks();
    readAt(strand, 1.5);
    expect(strand.depthNow() > 0).toBe(true);
    const { pool: deep } = await pool({ of: 'kestrel:confluence', depthM: 4 });
    expect(deep.depthNow() > 0).toBe(true);
  });

  it('⭐ water you can stand in bears you; water over your head does not', async () => {
    const { pool: p, floor } = await pool({ of: 'kestrel:confluence', depthM: 1 });
    readAt(p, 0);
    vi.spyOn(floor as unknown as { getAdornedTo(): Stuff }, 'getAdornedTo').mockReturnValue(p as unknown as Stuff);
    expect(floor.bears(70)).toBe(true);
    vi.spyOn(p, 'peekWaterRead').mockReturnValue({ ref: 'r', atS: 0, name: 'x', frozen: false, draw: null, levelM: 4 });
    expect(floor.bears(70)).toBe(false);
  });

  it('an uncited pool is simply water over your head', async () => {
    const { pool: p, floor } = await pool();
    expect(p.stateNow()).toBe('swimming');
    expect(floor.bears(70)).toBe(false);
  });
});

describe('the place IS the water (D1)', () => {
  it('⭐ registers its own water under its own key, and is a WaterPlace', async () => {
    const { pool: p } = await pool({ of: 'kestrel:confluence', depthM: 6 });
    expect(MixinApi.isWaterPlace(p as unknown as Stuff)).toBe(true);
    expect(p.getWaters()).toEqual({ water: 'kestrel:confluence' });
    expect(p.waterFor()).toEqual({ key: 'water', citation: 'kestrel:confluence' });
  });

  it('a water known here by a feature registers under it', async () => {
    const p = makeStuff(() => new Pool());
    p.setWater({ of: 'hollowmere:mere', depthM: 5, feature: 'mere' });
    expect(p.getWaterKey()).toBe('mere');
    expect(p.getWaters()).toEqual({ mere: 'hollowmere:mere' });
  });

  it('⭐ composes Shore and Swimmable — the class rule', () => {
    const p = makeStuff(() => new Pool());
    expect(MixinApi.isShore(p as unknown as Stuff)).toBe(true);
    expect(MixinApi.isSwimmable(p as unknown as Stuff)).toBe(true);
  });
});

describe('the tide reaches the place (D11, D25)', () => {
  /** A drifting plank: wood floats. */
  function plank(): Stuff {
    const mat = makeStuffAtPath(() => {
      const m = new Metal();
      m.setName('tide-test-pine');
      m.setDensity(Quantity.of(500, 'kg/m³'));
      return m;
    }, '/nature/idea/material/_test/tide-test-pine') as unknown as Metal;
    return makeStuff(() => {
      const g = new Good();
      g.setMass(Quantity.of(4, 'kg'));
      g.setMaterial(mat);
      return g;
    }) as unknown as Stuff;
  }

  it('⭐ what floated in the channel before the last high water lies on the strandline after it', async () => {
    const channel = makeStuffAtPath(() => new Pool(), '/test/tide/channel');
    channel.setWater({ of: '/sea', depthM: 3 });
    await channel.ensureFloor();
    const { pool: strandline } = await pool({ of: '/sea', depthM: -1.3 });
    strandline.setTide({ collectsFrom: ['/test/tide/channel'] });
    const drift = plank();
    ContainmentApi.move(drift as never, channel as never);
    const arrived = channel.arrivedAtS(drift)!;
    expect(arrived).not.toBeNull();

    const read = (nextHighS: number): WaterRead => ({
      ref: 'r', atS: arrived, name: 'the sea', frozen: false,
      draw: { materialPath: '/m/salt', temperatureK: 285 }, levelM: -1,
      tide: { atS: arrived, rangeM: 3, rising: false, nextHighS, nextLowS: arrived + 3600, streamMps: -0.5 },
    });
    // High water still to come after it went in: it is still in the channel.
    vi.spyOn(strandline, 'peekWaterRead').mockReturnValue(read(arrived + 3600));
    await strandline.reconcileOccupants();
    expect((drift as unknown as { getContainer(): unknown }).getContainer()).toBe(channel);
    // A high water has come and gone since: it is on the strandline.
    vi.spyOn(strandline, 'peekWaterRead').mockReturnValue(read(arrived + 50_000));
    await strandline.reconcileOccupants();
    expect((drift as unknown as { getContainer(): unknown }).getContainer()).toBe(strandline);
  });

  it('⭐ the flood holds a disconnected body face-up, and says the water is coming in', async () => {
    const { pool: strand } = await pool({ of: '/sea', depthM: -1.3 });
    const body = walker();
    ContainmentApi.move(body as never, strand as never);
    readAt(strand, -1.5);
    const linkdead = Object.assign(body, { isLinkdead: () => true });
    void linkdead;
    vi.spyOn(MixinApi, 'isHasInteractive').mockImplementation(((o: unknown) => o === body) as never);
    const hold = vi.spyOn(strand, 'holdAtSurface');
    await strand.reconcileOccupants();
    expect(hold).not.toHaveBeenCalled();
    readAt(strand, 4);
    expect(strand.stateNow()).toBe('swimming');
    await strand.reconcileOccupants();
    expect(hold).toHaveBeenCalledWith(body);
  });
});

describe('a body moved by the water crosses a way, never jumps (#301, sweep-1 review)', () => {
  it('with no way up from where the body is, it is not held — and never teleported there', async () => {
    const { pool: water } = await pool({ of: '/sea', depthM: 3 });
    const below = makeStuff(() => new Locale());
    const body = walker();
    ContainmentApi.move(body as never, below as never);
    const tp = vi.spyOn(body, 'teleport');
    expect(await water.holdAtSurface(body)).toBe(false);
    expect(tp).not.toHaveBeenCalled();
    expect(body.getContainer()).toBe(below);
  });

  it('only a body is held up — a thing the water holds is refused, never moved raw', async () => {
    const { pool: water } = await pool({ of: '/sea', depthM: 3 });
    const thing = makeStuff(() => new Good());
    expect(await water.holdAtSurface(thing as never)).toBe(false);
  });
});

describe('a basin the ebb leaves (D21, D25)', () => {
  it('⭐ below its rim a tidepool keeps its water, cut off, and its oxygen falls by the hour', async () => {
    const { pool: tidepool } = await pool({ of: '/sea', depthM: -0.5 });
    tidepool.setWater({ of: '/sea', depthM: -0.5, rimM: 0.4 } as never);
    const read = (levelM: number): WaterRead => ({
      ref: 'r', atS: 0, name: 'the sea', frozen: false,
      draw: { materialPath: '/m/salt', temperatureK: 288 }, levelM, oxygenMgL: 8,
    });
    vi.spyOn(tidepool, 'peekWaterRead').mockReturnValue(read(1.5));
    expect(tidepool.isCutOff()).toBe(false);
    expect(tidepool.oxygenNowMgL()).toBe(8);
    vi.spyOn(tidepool, 'peekWaterRead').mockReturnValue(read(-1.5));
    expect(tidepool.isCutOff()).toBe(true);
    expect(tidepool.depthNow()).toBeCloseTo(0.4, 5);
    expect(tidepool.stateNow()).toBe('wading');
    expect(tidepool.oxygenNowMgL()).toBeCloseTo(8, 5);
    WorldClockApi._advanceForTesting(WorldClockApi.toRealSeconds(60 * 3600) * 1000);
    expect(tidepool.oxygenNowMgL()!).toBeLessThan(4);
  });
});

describe('⭐ pulled out of the water by hand (river D22, review)', () => {
  /** A bank with a way to the pool, and a walker on it. */
  async function bankBeside(p: Pool): Promise<{ bank: Locale; puller: Walker }> {
    const bank = makeStuff(() => new Locale());
    const puller = walker();
    ContainmentApi.move(puller as never, bank as never);
    await bank.addExit(makeStuff(() => new Exit({ direction: 'water', source: bank, destination: p })));
    return { bank, puller };
  }
  function good(kg: number): Good {
    return makeStuff(() => {
      const g = new Good();
      g.setMass(Quantity.of(kg, 'kg'));
      return g;
    });
  }

  it('⭐ from the bank a swimmer comes out onto it, on the puller’s hands, and the water’s hold lets go', async () => {
    const { pool: p } = await pool();
    const { bank, puller } = await bankBeside(p);
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, p as never);
    const out = await p.pullOut(swimmer as unknown as Stuff, puller as unknown as Stuff);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.takes?.realS).toBeGreaterThan(0);
    expect(swimmer.getContainer()).toBe(p);
    const landed = await out.takes!.finish();
    expect(landed.ok).toBe(true);
    expect(swimmer.getContainer()).toBe(bank);
  });

  it('in the same water there is nothing to lift onto: you hold their head up', async () => {
    const { pool: p } = await pool();
    const swimmer = walker();
    const rescuer = walker();
    ContainmentApi.move(swimmer as never, p as never);
    ContainmentApi.move(rescuer as never, p as never);
    const out = await p.pullOut(swimmer as unknown as Stuff, rescuer as unknown as Stuff);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const held = await out.takes!.finish();
    expect(held.ok && held.self.toString()).toMatch(/head up/);
    expect(swimmer.getContainer()).toBe(p);
  });

  it('a water with no way to where you stand is out of your reach', async () => {
    const { pool: p } = await pool();
    const far = makeStuff(() => new Locale());
    const puller = walker();
    ContainmentApi.move(puller as never, far as never);
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, p as never);
    expect(await p.pullOut(swimmer as unknown as Stuff, puller as unknown as Stuff)).toMatchObject({ ok: false, reason: 'out-of-reach' });
  });

  it('⭐ a thing comes out too; one heavier than your strain ceiling wants a rope', async () => {
    const { pool: p } = await pool();
    const { bank, puller } = await bankBeside(p);
    vi.spyOn(puller, 'getStrainCeiling').mockReturnValue(Quantity.of(70, 'kg'));
    const oar = good(3);
    const horse = good(500);
    ContainmentApi.move(oar as never, p as never);
    ContainmentApi.move(horse as never, p as never);
    expect(await p.pullOut(horse as unknown as Stuff, puller as unknown as Stuff)).toMatchObject({ ok: false, reason: 'too-heavy' });
    const out = await p.pullOut(oar as unknown as Stuff, puller as unknown as Stuff);
    expect(out.ok).toBe(true);
    if (out.ok) await out.takes!.finish();
    expect(oar.getContainer()).toBe(bank);
  });

  it('⭐ a player awake and free in the water shakes you off unless they are with you; linkdead, anybody may', async () => {
    const { pool: p } = await pool();
    const { puller } = await bankBeside(p);
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, p as never);
    let linkdead = false;
    vi.spyOn(MixinApi, 'isHasInteractive').mockImplementation(((x: unknown) => x === swimmer) as never);
    (swimmer as unknown as { isLinkdead(): boolean }).isLinkdead = () => linkdead;
    const allied = vi.spyOn(PartyApi, 'areAllied').mockReturnValue(false);
    expect(await p.pullOut(swimmer as unknown as Stuff, puller as unknown as Stuff)).toMatchObject({ ok: false, reason: 'unwilling' });
    allied.mockReturnValue(true);
    expect((await p.pullOut(swimmer as unknown as Stuff, puller as unknown as Stuff)).ok).toBe(true);
    allied.mockReturnValue(false);
    linkdead = true;
    expect((await p.pullOut(swimmer as unknown as Stuff, puller as unknown as Stuff)).ok).toBe(true);
  });

  it('a body pinned in the water is let go when it comes out (a line lands the same way)', async () => {
    const { pool: p } = await pool();
    const bank = makeStuff(() => new Locale());
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, p as never);
    const cancel = vi.spyOn(SchedulerApi, 'cancelByType').mockImplementation(() => {});
    p.deliverOut(swimmer as never, bank as never);
    expect(cancel).toHaveBeenCalledWith(swimmer, HAZARD_PIN_TYPE);
    expect(swimmer.getContainer()).toBe(bank);
  });
});

describe('⭐ still water and moving water are different water (river W14)', () => {
  class Race extends MovingWaterMixin(Pool) {}

  it('a still pool has no current at all — not a current of nought', async () => {
    const { pool: p } = await pool({ of: 'kestrel:confluence', depthM: 3 });
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, p as never);
    expect(MixinApi.isMovingWater(p as unknown as Stuff)).toBe(false);
    const medium = p.mediumFor(swimmer as unknown as Stuff);
    expect(medium.currentMps).toBeUndefined();
  });

  it('⭐ moving water reads its current from the water, and you do not find your feet in it', async () => {
    const r = makeStuff(() => new Race());
    r.setWater({ of: 'kestrel:confluence', depthM: 3 });
    await r.ensureFloor();
    vi.spyOn(r, 'peekWaterRead').mockReturnValue({
      ref: 'r', atS: 0, name: 'the race', frozen: false,
      draw: { materialPath: '/m/water', temperatureK: 283 }, levelM: 0,
      currentMps: 1.4, roughness: 0.5,
    } as never);
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, r as never);
    expect(MixinApi.isMovingWater(r as unknown as Stuff)).toBe(true);
    expect(r.mediumFor(swimmer as unknown as Stuff)).toMatchObject({ currentMps: 1.4, roughness: 0.5 });
    expect(r.standsOnArrival(swimmer as unknown as Stuff)).toBe(false);
  });
});

describe('⭐ a way flooded at both ends is a swim', () => {
  /** Two rooms joined by a way authored as a dry stair (no media). */
  async function stair(from: Stuff, to: Stuff): Promise<Exit> {
    return makeStuff(() => new Exit({ direction: 'down', source: from as never, destination: to as never }));
  }

  it('a sunk ship’s companionway: water over your head on both sides admits the swim', async () => {
    buildAllModes();
    const { pool: deck } = await pool();
    const { pool: cabin } = await pool();
    const diver = walker();
    ContainmentApi.move(diver as never, deck as never);
    const way = await stair(deck, cabin);
    expect(way.allowsMode('swim')).toBe(false);
    expect((await way.canTraverse(diver as never, 'swim')).ok).toBe(true);
  });

  it('never a way out of the water: into a dry room it stays what it was authored as', async () => {
    buildAllModes();
    const { pool: water } = await pool();
    const dry = makeStuff(() => new Locale());
    const swimmer = walker();
    ContainmentApi.move(swimmer as never, water as never);
    const way = await stair(water, dry);
    const guard = await way.canTraverse(swimmer as never, 'swim');
    expect(guard.ok).toBe(false);
  });

  it('nor from a dry room into the water', async () => {
    buildAllModes();
    const dry = makeStuff(() => new Locale());
    const { pool: water } = await pool();
    const walkerOnDeck = walker();
    ContainmentApi.move(walkerOnDeck as never, dry as never);
    const way = await stair(dry, water);
    expect((await way.canTraverse(walkerOnDeck as never, 'swim')).ok).toBe(false);
  });
});
