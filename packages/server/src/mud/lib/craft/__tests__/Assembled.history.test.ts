/**
 * A history derives decay, once (decomposition W3: D3 `history:`, D5, D7,
 * D8, D15) — a row's ordered stays in named `decay-environment` documents
 * (the SHIPPED rows, served through `MaterialApi.decayEnvironments()`),
 * folded by the REAL applier at mint into marks on each part by its own
 * material, a fade on a dyed thing by the one sun law, and the last stay's
 * wet. Never again: a game year on the clock changes nothing.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import Weapon from '../../../platform/thing/equipment/Weapon';
import Assembly from '../../../platform/thing/Assembly';
import Garment from '../../../platform/thing/equipment/Garment';
import Metal from '../../material/Metal';
import Wood from '../../../platform/idea/material/Wood';
import StructuralTissue from '../../../platform/idea/material/StructuralTissue';
import Fiber from '../../../platform/idea/material/Fiber';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { StuffApi } from '../../../api/stuff';
import { DocumentApi } from '../../../api/document';
import { MaterialApi } from '../../../api/material';
import { WorldClockApi } from '../../../api/worldclock';
import { Template } from '../../stuff/Template';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { rememberShippedJoints } from './joint-fixtures';

const ROWS = join(__dirname, '..', '..', '..', '..', '..', '..', 'content', 'platform', 'content', 'decay-environments');
const ENV = (key: string): string => `/platform/decay-environments/${key}`;

const STEEL = '/stuff/idea/material/_test/dh-steel';
const IRON = '/stuff/idea/material/_test/dh-iron';
const LEATHER = '/stuff/idea/material/_test/dh-leather';
const OAK = '/stuff/idea/material/_test/dh-oak';
const WOOL = '/stuff/idea/material/_test/dh-wool';

const SWORD_BILL = {
  parts: [
    { part: 'blade', template: '/x/thing/blade', count: 1, role: 'structural', material: STEEL },
    { part: 'grip', template: '/x/thing/grip', count: 1, role: 'structural', material: LEATHER },
    { part: 'pommel', template: '/x/thing/pommel', count: 1, role: 'fastener', material: IRON },
  ],
};
const MASS: Record<string, number> = { '/x/thing/blade': 1, '/x/thing/grip': 0.1, '/x/thing/pommel': 0.2 };

const applier = (): TemplateApplier => makeStuff(() => new TemplateApplier());

/** The six shipped rows, served by the real catalogue through a stubbed document read. */
function serveShippedEnvironments(): void {
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    if (!path.startsWith('/platform/decay-environments/')) return null;
    const file = join(ROWS, `${path.slice(path.lastIndexOf('/') + 1)}.yaml`);
    let data: Record<string, unknown>;
    try {
      data = YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    } catch {
      return null;
    }
    return { getKind: () => 'decay-environment', getData: () => data };
  }) as never);
}

function materials(): void {
  makeStuffAtPath(() => {
    const m = new Metal();
    m.setName('steel');
    m.setDegradation({ corrosion: { perYear: 0.04, product: 'rust' } });
    return m;
  }, STEEL);
  makeStuffAtPath(() => {
    const m = new Metal();
    m.setName('iron');
    m.setDegradation({ corrosion: { perYear: 0.04, product: 'rust' } });
    return m;
  }, IRON);
  makeStuffAtPath(() => {
    const h = new StructuralTissue();
    h.setName('leather');
    h.setDegradation({ rot: { perYear: 0.07 }, mold: { perYear: 0.08 } });
    return h;
  }, LEATHER);
  makeStuffAtPath(() => {
    const w = new Wood();
    w.setName('oak');
    w.setDegradation({ rot: { perYear: 0.02 }, mold: { perYear: 0.04 } });
    w.setWaterAbsorptionCapacity(Quantity.of(28, '%'));
    return w;
  }, OAK);
  makeStuffAtPath(() => {
    const f = new Fiber();
    f.setName('wool');
    f.setDegradation({ rot: { perYear: 0.05 }, mold: { perYear: 0.06 } });
    return f;
  }, WOOL);
}

async function sword(row: Record<string, unknown>, path = '/x/thing/dh-sword'): Promise<Weapon> {
  const w = makeStuffAtPath(() => new Weapon(), path);
  w.setMass(Quantity.of(1.3, 'kg'));
  w.setMaterial(StuffApi.findByTemplatePath(STEEL) as never);
  await applier().apply(w, { bill: SWORD_BILL, ...row }, { mode: 'mint' });
  return w;
}

const fifty = (key: string): Record<string, unknown> => ({ history: [{ in: ENV(key), years: 50 }] });
const bands = (w: Weapon, part: string): string[] => w.getDecayMarks(part).map((m) => `${m.mechanism}:${m.band}`);

beforeEach(() => {
  StuffApi.clearAll();
  MaterialApi.decayEnvironments().forget();
  rememberShippedJoints();
  materials();
  serveShippedEnvironments();
  vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(true);
  vi.spyOn(Template, 'findByPath').mockImplementation(async (p: string) =>
    (MASS[p] !== undefined ? { path: p, class: '/platform/thing/Good', data: { mass: MASS[p] } } : null) as never,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐⭐ the D7 outcome table — one sword, three histories, three states', () => {
  it('fifty years in a peat bog: blade and grip unmarked', async () => {
    const w = await sword(fifty('peat-bog'));
    expect(bands(w, 'blade')).toEqual([]);
    expect(bands(w, 'grip')).toEqual([]);
    expect(w.isBroken()).toBe(false);
  });

  it('fifty years in damp ground: the blade pitted, the grip rotted through', async () => {
    const w = await sword(fifty('damp-ground'));
    expect(bands(w, 'blade')).toEqual(['corrosion:pitted']);
    expect(bands(w, 'grip')).toContain('rot:rotted through');
    expect(w.getLine('grip')!.failed).toBe(1);
    // It cost the blade metal.
    expect(w.getLine('blade')!.lostKg ?? 0).toBeGreaterThan(0);
  });

  it('fifty years in a dry shelter: nothing worse than a bloom', async () => {
    const w = await sword(fifty('dry-shelter'));
    expect(bands(w, 'blade').every((b) => b === 'corrosion:bloom')).toBe(true);
    expect(bands(w, 'grip')).toEqual([]);
  });

  it('iron ten years in salt water is pitted; a hundred, eaten through', async () => {
    const bar = async (years: number, path: string): Promise<Assembly> => {
      const a = makeStuffAtPath(() => new Assembly(), path);
      a.setMass(Quantity.of(10, 'kg'));
      a.setMaterial(StuffApi.findByTemplatePath(IRON) as never);
      await applier().apply(a, { history: [{ in: ENV('salt-water'), years }] }, { mode: 'mint' });
      return a;
    };
    expect((await bar(10, '/x/thing/dh-bar10')).getDecayMarks()).toEqual([{ mechanism: 'corrosion', band: 'pitted' }]);
    const old = await bar(100, '/x/thing/dh-bar100');
    expect(old.getDecayMarks()).toEqual([{ mechanism: 'corrosion', band: 'eaten through' }]);
    expect(old.getCondition()).toBe(0);
  });

  it('⭐ an oak chest ten years in fresh-water silt: no rot, and soaked', async () => {
    const chest = makeStuffAtPath(() => new Assembly(), '/x/thing/dh-chest');
    chest.setMass(Quantity.of(20, 'kg'));
    chest.setMaterial(StuffApi.findByTemplatePath(OAK) as never);
    const dry = makeStuffAtPath(() => new Assembly(), '/x/thing/dh-chest-dry');
    dry.setMass(Quantity.of(20, 'kg'));
    dry.setMaterial(StuffApi.findByTemplatePath(OAK) as never);
    await applier().apply(chest, { history: [{ in: ENV('fresh-water-silt'), years: 10 }] }, { mode: 'mint' });
    expect(chest.getDecayMarks()).toEqual([]);
    expect(chest.getWetness()).toBeGreaterThanOrEqual(0.9);
    expect(chest.getMass().rawValue()).toBeGreaterThan(dry.getMass().rawValue());
  });

  it('⭐ the cold preserves: microbial rot stops at freezing, rust only slows', async () => {
    const glacier = MaterialApi.decayEnvironments().remember(
      '/x/decay-environments/glacier',
      MaterialApi.decayEnvironments().parse(
        { wetness: 0.6, oxygen: 0.7, sky: 0, pH: 6.2, salinityPpt: 0, temperatureC: -5 },
        '/x/decay-environments/glacier',
      ),
    );
    expect(glacier.driverFor('rot')).toBe(0);
    expect(glacier.driverFor('mold')).toBe(0);
    const ground = await MaterialApi.decayEnvironments().ensure(ENV('damp-ground'));
    expect(glacier.driverFor('corrosion')).toBeGreaterThan(0);
    expect(glacier.driverFor('corrosion')).toBeLessThan(ground.driverFor('corrosion'));
  });
});

describe('explicit `decay:` beats `history:` for the part it names', () => {
  it('in the applier’s order (decay first)', async () => {
    const w = await sword({ ...fifty('damp-ground'), decay: { grip: { rot: 'soft' } } });
    expect(bands(w, 'grip')).toEqual(['rot:soft']);
    expect(w.getLine('grip')!.failed).toBe(0);
    // The history still marks the parts the decay did not name.
    expect(bands(w, 'blade')).toEqual(['corrosion:pitted']);
  });

  it('⭐ and with history seeded first', async () => {
    const w = makeStuffAtPath(() => new Weapon(), '/x/thing/dh-rev');
    w.setMass(Quantity.of(1.3, 'kg'));
    w.setMaterial(StuffApi.findByTemplatePath(STEEL) as never);
    await applier().apply(w, { bill: SWORD_BILL }, { mode: 'mint' });
    await w.seedHistory(fifty('damp-ground').history);
    expect(w.getLine('grip')!.failed).toBe(1);
    await w.seedDecay({ grip: { rot: 'soft' } });
    expect(bands(w, 'grip')).toEqual(['rot:soft']);
    expect(w.getLine('grip')!.failed).toBe(0);
    expect(w.getLine('grip')!.condition).toBeCloseTo(0.5, 9);
  });
});

describe('refusals name the row and the stay', () => {
  it('a missing environment', async () => {
    await expect(sword({ history: [{ in: ENV('the-moon'), years: 5 }] })).rejects.toThrow(
      /dh-sword: history\[0\] — no decay environment '\/platform\/decay-environments\/the-moon'/,
    );
  });
  it('years not above zero; no environment named; not a list', async () => {
    await expect(sword({ history: [{ in: ENV('peat-bog'), years: 0 }] }, '/x/thing/dh-a')).rejects.toThrow(/history\[0\]\.years/);
    await expect(sword({ history: [{ years: 3 }] }, '/x/thing/dh-b')).rejects.toThrow(/history\[0\] names no environment/);
    await expect(sword({ history: { in: ENV('peat-bog') } }, '/x/thing/dh-c')).rejects.toThrow(/history must be a list/);
  });
});

describe('⭐ fade by the one sun law (D8)', () => {
  const MADDER_ALUM = { transmitR: 0.74, transmitG: 0.1, transmitB: 0.14 };
  async function dyedCoat(stays: unknown, path: string): Promise<Garment> {
    const g = makeStuffAtPath(() => new Garment(), path);
    g.setMaterial(StuffApi.findByTemplatePath(WOOL) as never);
    g.setDyeStack([{ dyestuff: '/x/dye/madder', mordant: 'alum', strength: 1, ...MADDER_ALUM }]);
    await applier().apply(g, { history: stays }, { mode: 'mint' });
    return g;
  }
  const strength = (g: Garment): number => g.getDyeStack()[0]!.strength;

  it('a dry shelter fades nothing', async () => {
    expect(strength(await dyedCoat([{ in: ENV('dry-shelter'), years: 20 }], '/x/thing/dh-g1'))).toBe(1);
  });
  it('a few days in the open fades a little', async () => {
    const s = strength(await dyedCoat([{ in: ENV('open-air'), years: 3 / 360 }], '/x/thing/dh-g2'));
    expect(s).toBeLessThan(1);
    expect(s).toBeGreaterThan(0.7);
  });
  it('a year or more in the open leaves next to no colour', async () => {
    expect(strength(await dyedCoat([{ in: ENV('open-air'), years: 1 }], '/x/thing/dh-g3'))).toBeLessThan(0.01);
  });
  it('⭐ the airing and the history are ONE law: a short span gives the airing’s own dose', () => {
    const g = makeStuff(() => new Garment());
    // Under one saturating airing, the dye's dose is half the sun's.
    expect(g.sunBleachDose(10)).toBeCloseTo(g.sunDose(10) * 0.5, 12);
    expect(g.sunBleachDose(0)).toBe(0);
  });
  it('an undyed thing’s history skips the fade', async () => {
    const chest = makeStuffAtPath(() => new Assembly(), '/x/thing/dh-undyed');
    chest.setMaterial(StuffApi.findByTemplatePath(OAK) as never);
    await expect(
      applier().apply(chest, { history: [{ in: ENV('open-air'), years: 2 }] }, { mode: 'mint' }),
    ).resolves.not.toThrow();
  });
});

describe('once — never re-derived', () => {
  it('a go-live on the row changes nothing', async () => {
    const w = await sword(fifty('damp-ground'));
    await w.seedDecay({ blade: { corrosion: 'bloom' } });
    const before = JSON.stringify(w.getParts());
    await applier().apply(w, { bill: SWORD_BILL, ...fifty('damp-ground') }, { mode: 'go-live' });
    expect(JSON.stringify(w.getParts())).toBe(before);
  });

  it('⭐⭐ the no-clock pin: a game year on the clock leaves the marks, the condition and the dry mass as they were', async () => {
    const w = await sword(fifty('damp-ground'));
    const marks = JSON.stringify(['blade', 'grip', 'pommel'].map((p) => w.getDecayMarks(p)));
    const condition = w.getCondition();
    const dry = w.getDryMass().rawValue();
    WorldClockApi.advance(Quantity.of(360 * 24 * 3600, 's'));
    expect(JSON.stringify(['blade', 'grip', 'pommel'].map((p) => w.getDecayMarks(p)))).toBe(marks);
    expect(w.getCondition()).toBe(condition);
    expect(w.getDryMass().rawValue()).toBe(dry);
  });
});
