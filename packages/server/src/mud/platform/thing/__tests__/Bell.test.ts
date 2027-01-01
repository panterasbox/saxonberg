/**
 * ⭐ A bell's note follows from its size and its alloy (ceramics S19), and
 * a crack dulls it (M5).
 *
 *   - eight times the mass is an octave lower (the cube root);
 *   - the same shape in a soft, heavy metal (pewter) is lower and dull;
 *   - rung, it is loud by its mass (a great bell carries into the streets);
 *   - a flaw turns the note to a clank.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Bell from '../Bell';
import Metal from '../../../lib/material/Metal';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { Quantity } from '../../../lib/quantity';
import { PerceptionApi } from '../../../api/perception';
import { ContainmentApi } from '../../../api/containment';
import { SensorMixin } from '../../../lib/message/Sensor';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import Location from '../../../lib/place/Location';
import CartesianZone from '../../idea/zone/CartesianZone';
import { Idea } from '../../../lib/stuff/Idea';
import { seedKernelContentStore } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../../../lib/perception/modalities/__tests__/test-helpers';
import type { MessageFrame } from '@saxonberg/types';

const BRONZE = '/nature/idea/material/_bell/bronze';
const PEWTER = '/nature/idea/material/_bell/pewter';

function metal(path: string, density: number, hardness: number): Metal {
  const found = StuffApi.findByTemplatePath<Metal>(path);
  if (found) return found;
  return makeStuffAtPath(() => {
    const m = new Metal();
    m.setName(path.split('/').pop()!);
    m.setTags(['metal']);
    m.setDensity(Quantity.of(density, 'kg/m³'));
    m.setHardness(Quantity.of(hardness, 'MPa'));
    return m;
  }, path) as unknown as Metal;
}

function bell(matPath: string, kg: number): Bell {
  const b = makeStuff(() => new Bell());
  b.setMaterial(StuffApi.findByTemplatePath<Metal>(matPath)!);
  b.setMass(Quantity.of(kg, 'kg'));
  return b;
}

describe('a bell (ceramics S19)', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    metal(BRONZE, 8800, 250);
    metal(PEWTER, 7900, 45);
  });

  it('⭐ eight times the mass rings an octave lower', () => {
    const hand = bell(BRONZE, 1);
    const big = bell(BRONZE, 8);
    expect(hand.pitchHz()).toBeCloseTo(900, 3);
    expect(big.pitchHz()).toBeCloseTo(hand.pitchHz() / 2, 6);
  });

  it('⭐ the same shape in pewter sounds lower than in bronze', () => {
    expect(bell(PEWTER, 1).pitchHz()).toBeLessThan(bell(BRONZE, 1).pitchHz() * 0.5);
  });

  it('names its note, and a great bell is loud enough to carry', () => {
    const hand = bell(BRONZE, 1);
    const great = bell(BRONZE, 150);
    expect(hand.ringSound().description).toMatch(/high|clear/);
    expect(great.ringSound().description).toMatch(/deep/);
    expect(great.ringSound().db).toBeGreaterThan(hand.ringSound().db + 20);
    expect(great.ringSound().rings).toBe(true);
  });

  it('⭐ a bell is a SIGNAL — Ringable and Audible: struck, it sounds from itself (review R2-D4)', () => {
    const b = bell(BRONZE, 120);
    expect(MixinApi.isRingable(b)).toBe(true);
    expect(MixinApi.isAudible(b)).toBe(true);
  });

  it('⭐ rung, the bell answers the act as a SIGNAL (`ringBy`, controller-liquidity W7c)', () => {
    const b = bell(BRONZE, 120);
    const out = b.ringBy(b);
    expect(out.ok).toBe(true);
    expect(out.facts.signal).toBe(true);
    expect(out.facts.sound.rings).toBe(true);
  });

  it('⚠ a crack dulls it to a clank', () => {
    const cracked = bell(BRONZE, 1);
    cracked.addFlaw('crack', false);
    const s = cracked.ringSound();
    expect(s.rings).toBe(false);
    expect(s.description).toMatch(/clank/);
  });
});

/* ── a bell on a landing (thing-rows W7: the ferry bells are `Bell`s) ── */

class Ear extends SensorMixin(ContainableMixin(Idea)) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

describe('a bell rung on a landing', () => {
  beforeEach(() => {
    seedKernelContentStore();
    installV1QuantityMarshallers();
    installV1QuantityTagTables();
    buildAllModalities();
    metal(BRONZE, 8800, 250);
    vi.spyOn(PerceptionApi, 'canPerceive').mockReturnValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ is heard across the water from its direction, and beside it as a bell in the air', async () => {
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(1);
    const near = makeStuff(() => new Location());
    const far = makeStuff(() => new Location());
    zone.addLocation(near, 0, 0, 0);
    zone.addLocation(far, 0, 1, 0);
    // The ferry's crossing is a way between the two landings.
    await near.addBidirectionalExit(far, 'north');
    const b = bell(BRONZE, 12); // the ferry bell's twelve kilos of bronze
    ContainmentApi.move(b, near);
    const beside = makeStuff(() => new Ear());
    ContainmentApi.move(beside, near);
    const across = makeStuff(() => new Ear());
    ContainmentApi.move(across, far);

    expect(b.ringBy(b).facts.signal).toBe(true);

    // Beside it: the bell's own note, hanging in the air — nothing about
    // "nowhere you can place" (that is the water's, diving's signal bell).
    expect(beside.received).toHaveLength(1);
    expect(beside.received[0]!.body).toMatch(/a bell rings .* hangs in the air/i);
    expect(beside.received[0]!.body).not.toMatch(/nowhere/);
    // Across the water: a directional line, named by the way between them
    // (the acoustic walk's first hop, as `Audible.test` pins it).
    expect(across.received).toHaveLength(1);
    expect(across.received[0]!.body).toMatch(/^From the north, a (faint|distant) bell/);
    expect(across.received[0]!.body).toMatch(/bell/);
  });
});
