/**
 * ⭐ A loaf is several meals (food-and-drink D8), so a hungry hand finishes
 * the one it bought before it buys another. The verbs are stubbed; what this
 * proves is the choice.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NPC } from '../NPC';
import Provision from '../../../platform/thing/Provision';
import SolidFood from '../../../platform/idea/material/SolidFood';
import type Material from '../../material/Material';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { Quantity } from '../../quantity';

const HAND = '/test/npc-meal/agent/hand';

describe('a hungry hand and the loaf in its pocket', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function hungry(ownerPath: string): { p: NPC; loaf: Provision; lines: string[] } {
    const bread = makeStuffAtPath(() => {
      const m = new SolidFood();
      m.setName('bread');
      m.setTags(['food', 'bread']);
      return m;
    }, '/test/npc-meal/idea/material/bread') as unknown as Material;
    const p = makeStuffAtPath(() => new NPC(), HAND) as NPC;
    p.setMass(Quantity.of(70, 'kg'));
    const loaf = makeStuff(() => new Provision());
    loaf.setShortDescription('loaf');
    loaf.setMass(Quantity.of(0.6, 'kg'));
    loaf.setMaterial(bread);
    vi.spyOn(p, 'getCarriedContents').mockReturnValue([loaf]);
    vi.spyOn(loaf, 'stampedOwner').mockReturnValue({ kind: 'player', templatePath: ownerPath });
    const lines: string[] = [];
    vi.spyOn(p, 'forceCommand').mockImplementation(async (line: string) => {
      lines.push(line);
      return { ok: true } as never;
    });
    return { p, loaf, lines };
  }

  it('eats the rest of its own', async () => {
    const { p, loaf, lines } = hungry(HAND);
    expect(await p.seeTo('hunger')).toBe(true);
    expect(lines).toEqual([`eat #${loaf.stuffId}`]);
  });

  it('never the loaf it is carrying for somebody else', async () => {
    const { p, lines } = hungry('/test/npc-meal/idea/the-bakery');
    await p.seeTo('hunger');
    expect(lines).toEqual([]);
  });
});
