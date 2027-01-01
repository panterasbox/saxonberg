import "../../../../../test-bootstrap";
import { aromaPath } from '../../../../lib/perception/__tests__/aroma-fixtures';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TasteModality } from '../TasteModality';
import type { SmellModality } from '../SmellModality';
import Provision from '../../../thing/Provision';
import Receptacle from '../../../thing/Receptacle';
import Food from '../../material/Food';
import type Material from '../../../../lib/material/Material';
import type { CompositionEntry } from '../../../../lib/material/Material';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { BulkableApi } from '../../../../api/bulk';
import { StuffApi } from '../../../../api/stuff';
import { PerceptionApi } from '../../../../api/perception';
import { Quantity } from '../../../../lib/quantity';
import {
  makeStuff,
  makeStuffAtPath,
  seedKernelContentStore,
} from '../../../../lib/security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../../../../lib/perception/modalities/__tests__/test-helpers';
import { TemplatePaths } from '../../../../lib/paths';

const ROOT = '/nature/idea/material/_test/taste';
const FLOUR = `${ROOT}/flour`;
const HONEY = `${ROOT}/honey`;
const BREAD = `${ROOT}/bread`;

let modality: TasteModality;
const taste = (): TasteModality => modality;
const smell = (): SmellModality => PerceptionApi.modalityByName('smell') as SmellModality;

function food(path: string, sweet: number, salty: number, aroma: string): void {
  makeStuffAtPath(() => {
    const m = new Food();
    m.setName(path.split('/').pop()!);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    m.setTastes([
      ...(sweet > 0 ? [{ type: 'sweet', amount: sweet }] : []),
      ...(salty > 0 ? [{ type: 'salty', amount: salty }] : []),
    ]);
    m.smells = [{ aroma: aromaPath(aroma), strength: 100 }];
    return m;
  }, path);
}

function loaf(material: string, makeup: CompositionEntry[] = []): Provision {
  const l = makeStuff(() => new Provision());
  l.setMaterial(StuffApi.findByTemplatePath<Material>(material)! as unknown as Material);
  l.setMass(Quantity.of(1, 'kg'));
  l.setMakeup(makeup);
  return l;
}

function pool(material: string, makeup: CompositionEntry[]): Receptacle {
  const v = makeStuff(() => new Receptacle());
  (v as unknown as { interiorBulk: boolean }).interiorBulk = true;
  v.setInteriorCapacity(Quantity.of(2, 'L'));
  const slot = BulkableApi.slotFor(v, undefined)!;
  slot.setMaterial(StuffApi.findByTemplatePath<Material>(material)! as unknown as Material);
  slot.setAmount(Quantity.of(1, 'L'));
  slot.setPayload({ makeup });
  return v;
}

/** taste → how many times its threshold. */
function tastesOf(thing: Stuff): Record<string, number> {
  return Object.fromEntries(taste().flavorOf(thing).tastes.map((t) => [t.type, t.ou]));
}

describe('⭐⭐ a mouthful is what went in, whichever carries the record', () => {
  beforeEach(() => {
    seedKernelContentStore();
    installV1QuantityTagTables();
    buildAllModalities();
    modality = makeStuff(() => new TasteModality());
    food(FLOUR, 5, 0, 'garlic');
    food(HONEY, 800, 0, 'smoke');
    food(BREAD, 0, 10, 'garlic');
    food(TemplatePaths.genericCooked, 50, 0, 'garlic');
  });
  afterEach(() => {
    StuffApi.clearAll();
  });

  it('a loaf tastes of its parts, not of the word bread', () => {
    const honeyed = loaf(BREAD, [
      { materialPath: FLOUR, fraction: 0.9 },
      { materialPath: HONEY, fraction: 0.1 },
    ]);
    // 0.9 × 5 + 0.1 × 800 = 84.5 g/kg, over a threshold of 5.
    expect(tastesOf(honeyed).sweet).toBeCloseTo(16.9, 9);
    expect(tastesOf(honeyed).salty).toBeUndefined();
  });

  it('…and a loaf nobody recorded tastes of bread', () => {
    expect(tastesOf(loaf(BREAD))).toEqual({ salty: 10 });
  });

  it('⭐ the substance speaks for the share its parts leave', () => {
    const half = loaf(BREAD, [{ materialPath: HONEY, fraction: 0.5 }]);
    expect(tastesOf(half).sweet).toBeCloseTo(80, 9);
    expect(tastesOf(half).salty).toBeCloseTo(5, 9);
  });

  it('⛔ the generic base never does: a thinned dish is weaker, and nothing else', () => {
    expect(tastesOf(pool(TemplatePaths.genericCooked, [{ materialPath: HONEY, fraction: 0.5 }]))).toEqual({
      sweet: 80,
    });
  });

  it('⭐ a solid and a pool of the same matter are one flavor', () => {
    const parts = [
      { materialPath: FLOUR, fraction: 0.75 },
      { materialPath: HONEY, fraction: 0.25 },
    ];
    expect(tastesOf(loaf(BREAD, parts))).toEqual(tastesOf(pool(BREAD, parts)));
  });

  it('a cured cut is salty, and says so to the tongue', () => {
    const ham = loaf(FLOUR);
    ham.setWaterState({ moisture: 1, solute: 0.55 });
    expect(tastesOf(ham).salty).toBeCloseTo(33, 9);
  });

  it('⭐ a nose reads a loaf’s parts as it reads a pot’s', () => {
    const honeyed = loaf(BREAD, [
      { materialPath: FLOUR, fraction: 0.5 },
      { materialPath: HONEY, fraction: 0.5 },
    ]);
    const notes = smell().emissionOf(honeyed, { close: true }).notes.map((n) => n.aroma);
    expect(notes).toContain(aromaPath('smoke'));
    expect(notes).toContain(aromaPath('garlic'));
  });
});
