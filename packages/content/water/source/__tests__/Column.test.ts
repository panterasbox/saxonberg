/**
 * ⭐⭐ The column under a deep water (underwater A2, D5–D9).
 *
 *  - A water six meters deep with three meters of clarity has a lit band,
 *    a dark band and a bed; a clear five meters has no dark band; three
 *    meters is only the bed.
 *  - The bands bud on demand, keyed `<surface>#<band>`, wired up and down
 *    with lazy column exits; the surface gets its way down.
 *  - Under the surface you are in the water at the band's depth — even
 *    standing on the bed.
 *  - Mid-water has nothing to stand on, said in words; the bed is ground.
 *  - What sinks goes to the bed; what floats goes to the surface.
 *  - Under ice the only way up is the hole.
 *
 * Synthetic rows against an in-memory store (the MineWarren harness).
 */

import '@saxonberg/server/test-bootstrap';
import { withSaveMany } from '@saxonberg/server/mud/lib/persistence/__tests__/pm-fake';
import { KERNEL_CONTENT_ROWS } from '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ColumnWarren from '../idea/ColumnWarren';
import ColumnExit from '../idea/exits/ColumnExit';
import Band from '../place/Band';
import Pool from '@saxonberg/server/mud/platform/place/Pool';
import Good from '@saxonberg/server/mud/platform/thing/Good';
import { Actor } from '@saxonberg/server/mud/lib/creature/Actor';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import { Document } from '@saxonberg/server/mud/lib/persistence/Document';
import { PersistenceManager } from '@saxonberg/server/mud/lib/persistence/__tests__/backend-store';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { LocomotionApi } from '@saxonberg/server/mud/api/locomotion';
import { buildAllModes } from '@saxonberg/server/mud/lib/locomotion/__tests__/test-helpers';
import { AudienceGather } from '@saxonberg/server/mud/lib/perception/AudienceGather';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { TemplatePaths } from '@saxonberg/server/mud/lib/paths';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { WaterRead } from '@saxonberg/server/mud/lib/place/WaterSource';

interface Doc extends Record<string, unknown> { _id?: string }

const PH = TemplateApplier.templatePath;
const SURFACE = '/world/fx-water/place/basin';
const SLOT = {
  name: 'ground:1', accepts: 'SlottableMixin', capacity: 1000, postures: ['sit', 'lie', 'kneel', 'stand'],
};

let store: Map<string, Doc[]>;
let idCounter = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) { arr = []; store.set(name, arr); }
  return arr;
}

function seedContent(): void {
  const content = col('content');
  const add = (path: string, cls: string, data: Record<string, unknown> = {}) =>
    content.push({ _id: `d-${++idCounter}`, path, class: cls, data });
  content.push({ _id: `d-${++idCounter}`, path: PH, class: PH, data: {} });
  for (const row of KERNEL_CONTENT_ROWS) content.push({ _id: `d-${++idCounter}`, ...row });
  add(TemplatePaths.waterColumn, '/system/water/idea/ColumnWarren');
  add('/system/water/idea/exits/column', '/system/water/idea/exits/ColumnExit');
  add(TemplatePaths.defaultFloor, '/platform/thing/Floor', { staticSlots: [SLOT] });
  add(TemplatePaths.waterSurface, '/platform/thing/WaterSurface', { staticSlots: [SLOT] });
  for (const band of ['lit', 'dark']) {
    add(`/system/water/place/band/${band}`, '/system/water/place/Band', {
      shortDescription: `${band} water`,
      noDefaultFloor: true,
      longDescription: `the ${band} water`,
    });
  }
  add('/system/water/place/band/bed', '/system/water/place/Band', { shortDescription: 'the bottom' });
}

function installStore(): void {
  store = new Map();
  idCounter = 0;
  seedContent();
  const save = vi.fn(async (c: string, doc: Doc) => {
    const arr = col(c);
    if (doc._id) {
      const i = arr.findIndex((d) => d._id === doc._id);
      if (i >= 0) arr[i] = { ...doc }; else arr.push({ ...doc });
      return doc._id;
    }
    const id = String(++idCounter);
    arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(async (c: string, q: Record<string, unknown>) => {
    const arr = col(c);
    const keys = Object.keys(q);
    if (keys.length === 0) return arr.slice();
    return arr.filter((d) => keys.every((k) => {
      const stored = d[k];
      if (Array.isArray(stored)) return stored.includes(q[k]);
      return stored === q[k];
    }));
  });
  const findById = vi.fn(async (c: string, id: string) => col(c).find((d) => d._id === id) ?? null);
  const del = vi.fn(async (c: string, id: string) => {
    const arr = col(c);
    const i = arr.findIndex((d) => d._id === id);
    if (i >= 0) arr.splice(i, 1);
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save, find, findById, delete: del, isConnected: () => true,
  }) as unknown as PersistenceManager);
  installV1QuantityMarshallers();
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

/** A water place at the surface, its read pinned. */
async function surface(depthM = 6, clarityM = 3, frozen = false): Promise<Pool> {
  const p = makeStuffAtPath(() => new Pool(), SURFACE);
  p.setWater({ of: 'fx:reach', depthM });
  p.setCoordinates([0, 0, 0]);
  const read: WaterRead = {
    ref: 'fx', atS: 0, name: 'the water', frozen,
    draw: { materialPath: '/nature/idea/material/bulk/water', temperatureK: 283 }, levelM: 0, clarityM,
  };
  vi.spyOn(p, 'peekWaterRead').mockReturnValue(read);
  await p.ensureFloor();
  return p;
}

class Diver extends Actor {}
function diver(): Diver {
  return makeStuff(() => {
    const d = new Diver();
    d.setMass(Quantity.of(70, 'kg'));
    return d;
  });
}

class Lump extends Good {}
function lump(densityKgM3: number): Lump {
  const l = makeStuff(() => new Lump());
  l.setMass(Quantity.of(5, 'kg'));
  vi.spyOn(l, 'getMaterial').mockReturnValue({ getDensity: () => Quantity.of(densityKgM3, 'kg/m³'), getWetStrength: () => null, getSoddenTemplate: () => '' } as never);
  return l;
}

/**
 * Until `it` has come to rest in what `where` answers. The bed is made on demand,
 * which reads files: a busy machine takes longer over it than any count of turns.
 */
async function rests(it: Good, where: () => unknown): Promise<void> {
  await vi.waitFor(() => {
    const at = where();
    expect(at).not.toBeNull();
    expect(it.getContainer()).toBe(at);
  }, { timeout: 20_000, interval: 10 });
}

async function column(): Promise<ColumnWarren> {
  return StuffApi.singleton<ColumnWarren>(TemplatePaths.waterColumn);
}

describe('the column (underwater A2)', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    installStore();
    buildAllModes();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ the bands derive from depth and clarity', async () => {
    expect((await surface(6, 3)).bandsNow()).toEqual(['lit', 'dark', 'bed']);
    StuffApi.clearAll();
    installStore();
    expect((await surface(5, 8)).bandsNow()).toEqual(['lit', 'bed']);
    StuffApi.clearAll();
    installStore();
    expect((await surface(3, 2)).bandsNow()).toEqual(['bed']);
    StuffApi.clearAll();
    installStore();
    expect((await surface(1.2, 3)).bandsNow()).toEqual([]);
  });

  it('⭐ a way up leads to the band above as the column is NOW, not as it was budded (drive run 32)', async () => {
    // Budded before the river's read: clarity 5 in six meters is lit + bed.
    const p = await surface(6, 5);
    const warren = await column();
    const bed = (await warren.bandOf(p, 'bed')) as unknown as Band;
    expect(p.bandsNow()).toEqual(['lit', 'bed']);
    // The read lands: the river is silty, and a dark band opens between.
    vi.spyOn(p, 'peekWaterRead').mockReturnValue({
      ref: 'fx', atS: 0, name: 'the water', frozen: false,
      draw: { materialPath: '/nature/idea/material/bulk/water', temperatureK: 283 }, levelM: 0, clarityM: 3,
    });
    expect(p.bandsNow()).toEqual(['lit', 'dark', 'bed']);
    const up = await (bed.getExit('up') as ColumnExit).resolveDestination();
    expect((up as unknown as Band).getBand()).toBe('dark');
  });

  it('⭐ deep water repeats the dark about every atmosphere, to a cap — the depth is in the swim, not the rooms', async () => {
    // 60 m, light to 10 m: fifty meters of dark in five bands of ten.
    const sea = await surface(60, 10);
    expect(sea.bandsNow()).toEqual(['lit', 'dark', 'dark-2', 'dark-3', 'dark-4', 'dark-5', 'bed']);
    expect(sea.bandDepthM('dark')).toBeCloseTo(15);
    expect(sea.bandDepthM('dark-5')).toBeCloseTo(55);
    StuffApi.clearAll();
    installStore();
    // A trench is no more rooms — the bands thicken past the cap.
    const trench = await surface(1000, 10);
    expect(trench.bandsNow().filter((b) => b.startsWith('dark'))).toHaveLength(5);
    expect(trench.bandDepthM('dark-5')).toBeCloseTo(10 + 990 * 0.9);
    StuffApi.clearAll();
    installStore();
    // A deep band buds from the dark row, keyed by which one it is.
    const p = await surface(30, 5);
    const warren = await column();
    const third = (await warren.bandOf(p, 'dark-2')) as unknown as Band;
    expect(third.getBand()).toBe('dark-2');
    expect(warren.bandAt(SURFACE, 'dark-2')).toBe(third);
  });

  it('⭐ the surface gets its way down, and each band buds keyed and wired up and down', async () => {
    const p = await surface();
    await p.ensureColumnExits();
    const down = p.getExit('down');
    expect(down).toBeInstanceOf(ColumnExit);
    expect((down as ColumnExit).getTarget()).toBe('lit');

    const warren = await column();
    const lit = (await warren.bandOf(p, 'lit')) as unknown as Band;
    expect(lit).toBeInstanceOf(Band);
    expect(lit.getBand()).toBe('lit');
    expect(warren.bandAt(SURFACE, 'lit')).toBe(lit);
    expect(warren.keyOf(SURFACE, 'lit')).toBe(`${SURFACE}#lit`);
    expect((lit.getExit('up') as ColumnExit).getTarget()).toBe('surface');
    expect((lit.getExit('down') as ColumnExit).getTarget()).toBe('dark');
    // Asking again is the same room, never a second one.
    expect(await warren.bandOf(p, 'lit')).toBe(lit);

    const bed = (await warren.bandOf(p, 'bed')) as unknown as Band;
    expect((bed.getExit('up') as ColumnExit).getTarget()).toBe('dark');
    expect(bed.getExit('down')).toBeUndefined();
    expect((bed as unknown as { getCoordinates(): number[] }).getCoordinates()).toEqual([0, 0, -3]);
  });

  it('a water you can stand in has no column', async () => {
    const p = await surface(1, 3);
    await p.ensureColumnExits();
    expect(p.getExit('down')).toBeUndefined();
    expect(await (await column()).bandOf(p, 'lit')).toBeNull();
  });

  it('⭐ under the surface you are in the water at the band\'s depth — on the bed too', async () => {
    const p = await surface();
    const warren = await column();
    const lit = (await warren.bandOf(p, 'lit')) as unknown as Band;
    const bed = (await warren.bandOf(p, 'bed')) as unknown as Band;
    const a = diver();
    const b = diver();
    ContainmentApi.move(a as never, lit as never);
    ContainmentApi.move(b as never, bed as never);
    const inLit = BiomeApi.mediumFor(a as unknown as Stuff);
    expect(inLit).toMatchObject({ tag: 'water', immersed: true, atSurface: false, temperatureK: 283 });
    expect(inLit.depthM).toBeGreaterThan(1.5);
    expect(inLit.depthM).toBeLessThan(3);
    expect(BiomeApi.mediumFor(b as unknown as Stuff)).toMatchObject({ immersed: true, atSurface: false, depthM: 6 });
  });

  it('⭐ mid-water there is nothing to stand on, said in words; the bed is ground', async () => {
    const p = await surface();
    const warren = await column();
    const lit = (await warren.bandOf(p, 'lit')) as unknown as Band;
    const bed = (await warren.bandOf(p, 'bed')) as unknown as Band;
    expect(lit.getFloor()).toBeNull();
    expect(lit.groundRefusal()).toBe('There is nothing under you but water.');
    expect(lit.groundRefusal('ground')).toBe('There is nothing under you but water.');
    // Something else named is the verb's to look for, not the place's to refuse.
    expect(lit.groundRefusal('chair')).toBeNull();
    expect(bed.groundRefusal()).toBeNull();
    const ground = bed.getFloor() as unknown as { bears(kg: number): boolean };
    expect(ground.bears(500)).toBe(true);
  });

  it('⭐ a dropped ingot goes to the bed; cork in the dark goes up to the surface', async () => {
    const p = await surface();
    const warren = await column();
    const lit = (await warren.bandOf(p, 'lit')) as unknown as Band;
    const dark = (await warren.bandOf(p, 'dark')) as unknown as Band;
    const iron = lump(7800);
    const cork = lump(240);
    ContainmentApi.move(iron as never, lit as never);
    ContainmentApi.move(cork as never, dark as never);
    await rests(iron, () => warren.bandAt(SURFACE, 'bed'));
    await rests(cork, () => p);
  }, 30_000);

  it('⭐ dropped into the surface\'s open water, iron goes all the way to the bed', async () => {
    const p = await surface();
    const iron = lump(7800);
    ContainmentApi.move(iron as never, p as never);
    const warren = await column();
    await rests(iron, () => warren.bandAt(SURFACE, 'bed'));
  }, 30_000);

  it('⭐ under ice the only way up is the hole', async () => {
    const p = await surface();
    const warren = await column();
    const lit = (await warren.bandOf(p, 'lit')) as unknown as Band;
    const up = lit.getExit('up') as ColumnExit;
    const floor = p.getFloor() as unknown as { openWaterAreaM2(): number };
    const d = diver();
    ContainmentApi.move(d as never, lit as never);
    vi.spyOn(floor, 'openWaterAreaM2').mockReturnValue(0);
    const shut = await up.canTraverse(d as never, 'swim');
    expect(shut).toMatchObject({ ok: false, reason: 'The ice is a ceiling over you; the only way up is the hole.' });
  });

  it('⭐ a disconnected body on the bed is brought up and held at the surface (D11)', async () => {
    const p = await surface();
    const bed = (await (await column()).bandOf(p, 'bed')) as unknown as Band;
    const d = diver();
    ContainmentApi.move(d as never, bed as never);
    // The body now CROSSES the ways up (#301), so the bed's ground is read
    // for what it leaves on the feet — a material this synthetic store has
    // no row for (a live place loads its floor's material with it).
    vi.spyOn(bed.getFloor() as unknown as { soilFeetOf(m: unknown): void }, 'soilFeetOf').mockImplementation(() => {});
    // A body under the water is in it swimming (the surface gave way to it).
    d.setEngagedMode(LocomotionApi.modeOf('swim'));
    expect(await bed.holdAtSurface(d as unknown as Stuff)).toBe(true);
    expect(d.getContainer()).toBe(p);
    expect(bed.surfacePlace()).toBe(p);
  });

  it('⭐ a body taken under is CARRIED down the column\'s way, the room told — never a jump (#301, sweep-1 review)', async () => {
    const p = await surface();
    const d = diver();
    ContainmentApi.move(d as never, p as never);
    const jump = vi.spyOn(d, 'teleport');
    const out = vi.spyOn(LocomotionApi, 'announceDeparture');
    expect(await p.takeUnder(d as unknown as Stuff)).toBe(true);
    expect(jump).not.toHaveBeenCalled();
    expect(d.getContainer()).toBe((await column()).bandAt(SURFACE, 'lit'));
    const move = out.mock.calls.find((c) => c[0].mover === (d as unknown as Stuff))![0];
    expect(move.way).toBe(p.getExit('down'));
    expect(move.cause).toMatchObject({ out: '{{ mover }} goes under.', in: '{{ mover }} sinks down from above.' });
  });

  it('a way down that refuses the body leaves it where it is', async () => {
    const p = await surface();
    const d = diver();
    ContainmentApi.move(d as never, p as never);
    await p.ensureColumnExits();
    (p.getExit('down') as ColumnExit).setBlocked(true);
    expect(await p.takeUnder(d as unknown as Stuff)).toBe(false);
    expect(d.getContainer()).toBe(p);
  });

  it('⭐ a body held up is carried up the ways, told "bobs up to the surface"; under ice it stays under', async () => {
    const p = await surface();
    const lit = (await (await column()).bandOf(p, 'lit')) as unknown as Band;
    const d = diver();
    ContainmentApi.move(d as never, lit as never);
    d.setEngagedMode(LocomotionApi.modeOf('swim'));
    const out = vi.spyOn(LocomotionApi, 'announceDeparture');
    expect(await lit.holdAtSurface(d as unknown as Stuff)).toBe(true);
    expect(d.getContainer()).toBe(p);
    const move = out.mock.calls.find((c) => c[0].mover === (d as unknown as Stuff))![0];
    expect(move.cause).toMatchObject({ out: '{{ mover }} bobs up to the surface.' });

    const e = diver();
    ContainmentApi.move(e as never, lit as never);
    const floor = p.getFloor() as unknown as { openWaterAreaM2(): number };
    vi.spyOn(floor, 'openWaterAreaM2').mockReturnValue(0);
    expect(await lit.holdAtSurface(e as unknown as Stuff)).toBe(false);
    expect(e.getContainer()).toBe(lit);
  });

  it('⭐ under the water sound carries from no direction (D29 seam 11)', async () => {
    const p = await surface();
    const warren = await column();
    const lit = (await warren.bandOf(p, 'lit')) as unknown as Band;
    await warren.bandOf(p, 'dark');
    const listener = diver();
    const dark = warren.bandAt(SURFACE, 'dark')!;
    ContainmentApi.move(listener as never, dark as never);
    vi.spyOn(MessageApi, 'getSensors').mockImplementation(((node: unknown) =>
      node === (dark as unknown) ? [listener] : []) as never);
    (dark as unknown as { getExit(d: string): { resolveDestination(): Promise<unknown> } | undefined })
      .getExit('up')?.resolveDestination();
    await (lit.getExit('down') as ColumnExit).resolveDestination();
    const arrivals = AudienceGather.gather(lit as never, 60);
    const heard = arrivals.find((a) => (a.sensor as unknown) === (listener as unknown));
    expect(heard, 'the diver below heard nothing').toBeDefined();
    expect(heard!.direction).toBeNull();
  });

  it('a band reads its row, then what is true of the water here — never a draw', async () => {
    const p = await surface();
    const col = await column();
    const lit = (await col.bandOf(p, 'lit')) as unknown as Band;
    const said = lit.getLong();
    expect(said.startsWith('the lit water')).toBe(true);
    expect(said).toMatch(/surface is (close|well|a long way) above you/);
    expect(lit.getLong()).toBe(said);
  });
});
