/**
 * ⭐ The one rest read (sleep D9) — `quality = surface × worn × heat`, with
 * the reasons a night falls short. Derived from what a body wears, never a
 * flag on a garment (S11): plate rests worst, a heavy load (the shipped
 * mail hauberk) rests heavy, the shipped greatcoat does not, a wet layer
 * rests wet. And the carried bedroll: nobody lies on what they carry (D16).
 */

import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Creature } from '../../creature/Creature';
import Garment from '../../../platform/thing/equipment/Garment';
import Furniture from '../../../platform/thing/Furniture';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { Quantity } from '../../quantity';
import { Postures } from '../../slot/Postured';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import type { Stuff } from '../../stuff/Stuff';

const ROWS = fileURLToPath(new URL('../../../../../../content/generic-objects/content/stuff/thing/', import.meta.url));
/** A shipped row's mass and form, as authored. */
function shipped(rel: string): { mass: number; form: string } {
  const doc = YAML.parse(readFileSync(`${ROWS}${rel}`, 'utf8')) as { data: { mass: number; constructionForm: string } };
  return { mass: doc.data.mass, form: doc.data.constructionForm };
}

function garment(mass: number, form?: string): Garment {
  const g = makeStuff(() => new Garment());
  g.setMass(Quantity.of(mass, 'kg'));
  if (form === 'plate' || form === 'mail') void g.setConstructionForm(form);
  return g;
}

function wearing(...gs: Garment[]): Creature {
  const c = makeStuff(() => new Creature());
  c.setPosture(Postures.Lie);
  (c as unknown as { wornStack(): readonly Stuff[] }).wornStack = () => gs;
  return c;
}

describe('the rest read — what you wear (sleep D9, S11)', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('loose dry clothes cost nothing, on the ground', () => {
    const r = wearing(garment(0.25), garment(0.3)).restRead();
    expect(r.quality).toBe(1);
    expect(r.reasons).toEqual(['ground']);
  });

  it('the shipped mail hauberk rests heavy; the shipped greatcoat does not', () => {
    const mail = shipped('armor/mail-hauberk.yaml');
    const coat = shipped('clothes/greatcoat.yaml');
    const inMail = wearing(garment(mail.mass, mail.form), garment(0.25)).restRead();
    expect(inMail.reasons).toContain('armor');
    expect(inMail.quality).toBeCloseTo(0.7, 5);
    const inCoat = wearing(garment(coat.mass), garment(0.25), garment(0.6)).restRead();
    expect(inCoat.reasons).not.toContain('armor');
    expect(inCoat.quality).toBe(1);
  });

  it('the shipped breastplate is rigid, and rests worst', async () => {
    const plate = shipped('armor/breastplate.yaml');
    const g = garment(plate.mass);
    await g.setConstructionForm(plate.form);
    const r = wearing(g).restRead();
    expect(r.reasons).toContain('armor');
    expect(r.quality).toBeCloseTo(0.5, 5);
  });

  it('a wet layer rests wet', () => {
    const shirt = garment(0.25);
    expect(MixinApi.isWet(shirt)).toBe(true);
    if (!MixinApi.isWet(shirt)) return;
    shirt.wet(0.6);
    const r = wearing(shirt).restRead();
    expect(r.reasons).toContain('wet');
    expect(r.quality).toBeCloseTo(0.6, 5);
  });
});

describe('the carried bedroll (sleep D16)', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('a posture host on a body refuses its posture slot; set down, it takes you', () => {
    const roll = makeStuff(() => new Furniture());
    roll.setFixedInPlace(false);
    roll.setStaticSlots([{ name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['lie'] }] as never);
    const bearer = makeStuff(() => new Creature());
    const sleeper = makeStuff(() => new Creature());
    expect(roll.canOccupy(sleeper as never, 'lie:1')).toBe(true);
    // As carried: its container is a body (a unit test has no hands to fill).
    (roll as unknown as { getContainer(): Stuff | null }).getContainer = () => bearer;
    expect(roll.canOccupy(sleeper as never, 'lie:1')).toBe(false);
  });
});
