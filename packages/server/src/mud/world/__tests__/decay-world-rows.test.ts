/**
 * ⭐ Every row this build converted, minted from the SHIPPED files by the
 * real applier (decomposition W5, D12; plan Risk 4). A wrong mechanism for
 * a material is only caught when the row is cloned — a bad `decay:` throws
 * and fails the clone, and a failed prop clone is logged by its place, not
 * by a test — so this is the test that holds the world's decay honest.
 *
 * Each row's `extends:` chain is folded by the same reader the lint family
 * uses (`effectiveRow`), its materials are the shipped material rows'
 * `degradation`, and the six decay environments are the shipped documents.
 */
import '../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import { effectiveRow, inheritanceIndex, type InheritanceIndex } from '../../../../scripts/pack-roots';
import Tool from '../../platform/thing/Tool';
import Assembly from '../../platform/thing/Assembly';
import Bollard from '../../platform/thing/Bollard';
import Weapon from '../../platform/thing/equipment/Weapon';
import Metal from '../../platform/idea/material/Metal';
import Wood from '../../platform/idea/material/Wood';
import HideHorn from '../../platform/idea/material/HideHorn';
import Ceramic from '../../platform/idea/material/Ceramic';
import TemplateApplier from '../../platform/idea/TemplateApplier';
import { StuffApi } from '../../api/stuff';
import { DocumentApi } from '../../api/document';
import { MaterialApi } from '../../api/material';
import { Template } from '../../lib/stuff/Template';
import { Quantity } from '../../lib/quantity';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { rememberShippedJoints } from '../../lib/craft/__tests__/joint-fixtures';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { DegradationTable } from '../../lib/material/Degradation';

const ENVS = join(__dirname, '..', '..', '..', '..', '..', 'content', 'platform', 'content', 'decay-environments');

/** The kernel class each converted row names, by its path. */
const CLASSES: Record<string, () => Stuff> = {
  '/platform/thing/Assembly': () => new Assembly(),
  '/platform/thing/Tool': () => new Tool(),
  '/platform/thing/Bollard': () => new Bollard(),
  '/platform/thing/equipment/Weapon': () => new Weapon(),
};

/**
 * A material kind class by its path — the test stands each up as the kernel
 * kind that composes `DegradationMixin` (an element and an alloy are metals;
 * what is under test is the row's `degradation`).
 */
const KINDS: Record<string, () => Stuff> = {
  '/platform/idea/material/Metal': () => new Metal(),
  '/platform/idea/material/ElementalMetal': () => new Metal(),
  '/platform/idea/material/Alloy': () => new Metal(),
  '/platform/idea/material/Wood': () => new Wood(),
  '/platform/idea/material/HideHorn': () => new HideHorn(),
  '/platform/idea/material/Ceramic': () => new Ceramic(),
};

let index: InheritanceIndex;

beforeAll(() => {
  index = inheritanceIndex();
});

/** Stand a shipped material row up as its kind, with its real degradation. */
function material(path: string): void {
  if (StuffApi.findByTemplatePath(path)) return;
  const eff = effectiveRow(path, index.rows);
  const make = eff.class ? KINDS[eff.class] : undefined;
  if (!make) throw new Error(`material ${path}: kind ${eff.class} not stood up by this test`);
  makeStuffAtPath(() => {
    const m = make() as Stuff & { setName(n: string): void; setDegradation(v: DegradationTable): void };
    m.setName(String(eff.data.name ?? path.split('/').pop()));
    m.setDegradation(eff.data.degradation as DegradationTable);
    return m;
  }, path);
}

/** Mint a shipped row through the real applier, as a clone would. */
async function mint(path: string): Promise<Stuff> {
  const eff = effectiveRow(path, index.rows);
  expect(eff.error, path).toBeNull();
  const make = eff.class ? CLASSES[eff.class] : undefined;
  if (!make) throw new Error(`${path}: class ${eff.class} not stood up by this test`);
  const data = { ...eff.data };
  const mats = new Set<string>();
  if (typeof data._materialPath === 'string') mats.add(data._materialPath);
  for (const p of ((data.bill as { parts?: { material?: string }[] } | undefined)?.parts ?? [])) {
    if (p.material) mats.add(p.material);
  }
  for (const m of mats) material(m);
  const thing = makeStuffAtPath(make, path);
  const host = thing as Stuff & { setMaterial(m: unknown): void; setMass(q: unknown): void };
  if (typeof data._materialPath === 'string') host.setMaterial(StuffApi.findByTemplatePath(data._materialPath));
  if (typeof data.mass === 'number') host.setMass(Quantity.of(data.mass, 'kg'));
  delete data._materialPath;
  delete data.mass;
  await makeStuff(() => new TemplateApplier()).apply(thing, data, { mode: 'mint' });
  return thing;
}

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  MaterialApi.decayEnvironments().forget();
  rememberShippedJoints();
  vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue();
  vi.spyOn(Template, 'findByPath').mockResolvedValue(null as never);
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    if (!path.startsWith('/platform/decay-environments/')) return null;
    const data = YAML.parse(readFileSync(join(ENVS, `${path.split('/').pop()}.yaml`), 'utf8')) as Record<string, unknown>;
    return { getKind: () => 'decay-environment', getData: () => data };
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const marks = (t: Stuff, part?: string): string[] =>
  (t as unknown as { getDecayMarks(p?: string): { mechanism: string; band: string }[] })
    .getDecayMarks(part)
    .map((m) => `${m.mechanism}:${m.band}`);

describe('⭐ the world, decayed in fact (D12)', () => {
  it('the lost anchor: pitted through, and lighter than its 300 kg', async () => {
    const a = await mint('/world/terminus/wharfside/water/thing/lost-anchor');
    expect(marks(a)).toEqual(['corrosion:pitted']);
    expect((a as Assembly).getMass().rawValue()).toBeLessThan(300);
  });

  it('the mooring ring: a bloom of rust', async () => {
    expect(marks(await mint('/platform/thing/mooring-ring'))).toEqual(['corrosion:bloom']);
  });

  it('the Hearts Delight old plough: a bloom on its share — and the trade’s plough is new', async () => {
    const old = await mint('/world/terminus/hearts-delight/farmstead/thing/old-plough');
    expect(marks(old, 'share')).toEqual(['corrosion:bloom']);
    StuffApi.clearAll();
    rememberShippedJoints();
    const kind = await mint('/trade/farming/thing/plough');
    expect(marks(kind, 'share')).toEqual([]);
  });

  it('the hire pinch bar is pitted; the hire pick’s haft is punky', async () => {
    expect(marks(await mint('/world/terminus/rejection/thing/hire-pinch-bar'))).toEqual(['corrosion:pitted']);
    const pick = await mint('/world/terminus/rejection/thing/hire-pick');
    expect(marks(pick, 'haft')).toEqual(['rot:punky']);
    expect((pick as Tool).getLine('haft')!.condition).toBeCloseTo(0.15, 9);
  });

  it('⭐ the bog sword: fifty years in the peat, whole — and soaked', async () => {
    const s = await mint('/world/moor/thing/bog-sword');
    for (const part of ['blade', 'guard', 'grip', 'pommel']) expect(marks(s, part), part).toEqual([]);
    expect((s as Weapon).isBroken()).toBe(false);
    expect((s as Weapon).getWetness()).toBeGreaterThanOrEqual(0.9);
  });
});

describe('the testbed twins the drive clones (D17)', () => {
  it('⭐ one sword row, three histories, three states', async () => {
    const bog = await mint('/world/testbed/thing/decay/sword-bog');
    expect(marks(bog, 'blade')).toEqual([]);
    expect(marks(bog, 'grip')).toEqual([]);
    const damp = await mint('/world/testbed/thing/decay/sword-damp');
    expect(marks(damp, 'blade')).toEqual(['corrosion:pitted']);
    expect(marks(damp, 'grip')).toContain('rot:rotted through');
    const dry = await mint('/world/testbed/thing/decay/sword-dry');
    expect(marks(dry, 'grip')).toEqual([]);
    expect(marks(dry, 'blade').every((b) => b === 'corrosion:bloom')).toBe(true);
  });

  it('the pitted bar is lighter than the bar; the silt chest is soaked and sound', async () => {
    const bar = await mint('/world/testbed/thing/decay/bar');
    StuffApi.clearAll();
    const pitted = await mint('/world/testbed/thing/decay/bar-pitted');
    expect((pitted as Assembly).getMass().rawValue()).toBeLessThan((bar as Assembly).getMass().rawValue());
    const chest = await mint('/world/testbed/thing/decay/chest-silt');
    expect(marks(chest)).toEqual([]);
    expect((chest as Assembly).getWetness()).toBeGreaterThanOrEqual(0.9);
  });

  it('the spalled brick reads the frost ladder', async () => {
    expect(marks(await mint('/world/testbed/thing/decay/brick-spalled'))).toEqual(['frost:spalled']);
  });
});
