/**
 * ⭐⭐ A toilet is a bowl on a drain (sanitation N4, D9, D11, D26).
 *
 * It flushes when it is sound, has water from its premises' supply, and its
 * premises cites a sink that serves it and can take a load now — and then
 * the load goes down with the flush water, the cistern draws, and it wears.
 * Any no, and the bowl keeps it; a bowl with no room takes nothing more.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Toilet from '../Toilet';
import Basin from '../Basin';
import Midden from '../Midden';
import Good from '../../../lib/stuff/Good';
import Room from '../../place/Room';
import Material from '../../../lib/material/Material';
import Residue from '../../idea/material/Residue';
import { StuffApi } from '../../../api/stuff';
import { ParcelApi } from '../../../api/parcel';
import { ZoneApi } from '../../../api/zone';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { Quantity } from '../../../lib/quantity';
import { WasteLoad, WasteSinkMixin } from '../../../lib/supply/WasteSink';
import { CarriedLoads } from '../../../lib/cleanliness/CarriedLoads';
import type { SupplyReport, SupplyState } from '../../../lib/supply/SupplyState';
import { installDirtKinds } from '../../../lib/cleanliness/__tests__/soil-fixtures';
import { Commons } from '../../../lib/cleanliness/Commons';
import { DirtKinds } from '../../../lib/cleanliness/DirtKind';
import { asModule, makeStuff, makeStuffAtPath, withRootContext } from '../../../lib/security/__tests__/test-setup';
import { NarrativeLogic } from '../../idea/api/NarrativeLogic';
import type { BeatOccurrence } from '../../../lib/narrative/Beat';

/** ⭐ Run `fn` as `who` — a write naming its doer is made by the doer (finalize audit). */
const as = <T,>(who: unknown, fn: () => T): T => withRootContext(who, 'test', fn);

const MAIN = '/test/thing/main';
const SINK = '/test/thing/sewer';
const PREMISES = '/test/place/house/wc';
const URINE = '/stuff/idea/material/bulk/urine';
const WASTE = '/stuff/idea/material/organic/waste';

/** A main in the `WaterSupply` shape. */
class FakeSupply extends Good {
  public state: SupplyState | null = null;
  public levelL = Infinity;
  public drawn = 0;
  supplyStateNow(): SupplyState | null {
    return this.state;
  }
  async supplyHeadM(): Promise<number | null> {
    return null;
  }
  drawL(litres: number): number {
    const given = Math.min(litres, this.levelL);
    this.drawn += given;
    if (Number.isFinite(this.levelL)) this.levelL -= given;
    return given;
  }
  availableL(): number {
    return this.state === null ? this.levelL : 0;
  }
  serves(): boolean {
    return true;
  }
  async shareFor(): Promise<number> {
    return 1;
  }
  async supplyReport(): Promise<SupplyReport> {
    return { label: 'the main', state: this.state, lines: [] };
  }
  async readWaterChemistry(): Promise<null> {
    return null;
  }
  async readWaterHardnessDgh(): Promise<null> {
    return null;
  }
}

/** A sewer in the `WasteSink` protocol: it records what it took. */
class FakeSink extends WasteSinkMixin(Good) {
  public taken: WasteLoad[] = [];
  public state: SupplyState | null = null;
  public servesIt = true;
  public override serves(): boolean {
    return this.servesIt;
  }
  public override sinkState(): SupplyState | null {
    return this.state;
  }
  public override async takeWaste(load: WasteLoad): Promise<void> {
    this.taken.push(load);
  }
}

function material(path: string, make: () => Material = () => new Material()): void {
  if (StuffApi.findByTemplatePath(path)) return;
  makeStuffAtPath(() => {
    const m = make();
    m.setName(path.split('/').pop() ?? 'm');
    return m;
  }, path);
}

let main: FakeSupply;
let sink: FakeSink;

function toilet(): Toilet {
  const room = makeStuffAtPath(() => new Room(), PREMISES) as Room;
  const t = makeStuff(() => {
    const x = new Toilet();
    x.setShortDescription('toilet');
    x.setInteriorCapacity(Quantity.of(3, 'L'));
    // A named source is its own pipe: no room run to stand up in a unit world.
    x.setSuppliedBy(MAIN);
    return x;
  });
  ContainmentApi.move(t, room);
  return t;
}

const use = (urineL = 0.4, solidsKg = 0): WasteLoad => new WasteLoad({ urineL, solidsKg });

beforeEach(() => {
  StuffApi.clearAll();
  installDirtKinds([
    { key: 'urine', adjective: 'urine-stained', form: 'film', answersTo: ['surfactant'], waterLifts: 0.8 },
    { key: 'grease', adjective: 'greasy', form: 'film', answersTo: ['surfactant'], waterLifts: 0.2 },
  ] as Record<string, unknown>[]);
  material(URINE);
  material(WASTE, () => new Residue());
  main = makeStuffAtPath(() => new FakeSupply(), MAIN) as FakeSupply;
  sink = makeStuffAtPath(() => new FakeSink(), SINK) as FakeSink;
  vi.spyOn(ParcelApi, 'landUseOf').mockReturnValue('residential');
  vi.spyOn(ParcelApi, 'wasteOf').mockReturnValue({ sink: SINK, parcel: null });
  vi.spyOn(ZoneApi, 'elevationFor').mockResolvedValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the flush (D9)', () => {
  it('⭐ sound, watered and drained: the load goes down with the cistern, and it wears', async () => {
    const t = toilet();
    const before = t.getCondition();
    const carrying = new CarriedLoads({ salmonella: { load: 1, from: '/p/mara', actId: null } });
    expect(await t.take(new WasteLoad({ urineL: 0.4, solidsKg: 0.2, carrying }))).toBe('flushed');
    expect(sink.taken).toHaveLength(1);
    const went = sink.taken[0]!;
    expect(went.urineL).toBeCloseTo(0.4, 6);
    expect(went.solidsKg).toBeCloseTo(0.2, 6);
    expect(went.waterL).toBeCloseTo(9, 6);
    expect(went.carrying.get('salmonella')?.from).toBe('/p/mara');
    expect(main.drawn).toBeCloseTo(9, 6);
    expect(t.getCondition()).toBeLessThan(before);
    expect(t.getBulkAmount('interior').rawValue()).toBe(0);
    // Ordinary use leaves a film with nobody's name on it (D11).
    expect(t.soilAt('')).toBeGreaterThan(0);
  });

  it('asks the drain its premises cites, by the premises path', async () => {
    const t = toilet();
    await t.take(use());
    expect(ParcelApi.wasteOf).toHaveBeenCalledWith(PREMISES);
  });

  it.each([
    ['no drain cited', () => vi.spyOn(ParcelApi, 'wasteOf').mockReturnValue({ sink: '', parcel: null })],
    ['a drain declared none', () => vi.spyOn(ParcelApi, 'wasteOf').mockReturnValue({ sink: 'none', parcel: null })],
    ['a sink that does not serve this premises', () => (sink.servesIt = false)],
    ['a sink that can take nothing now (the reclaimer with no mana)', () => (sink.state = 'off')],
    ['the supply shut off', () => (main.state = 'off')],
    ['a cistern the supply cannot fill', () => (main.levelL = 4)],
  ])('⭐ the bowl keeps it — %s', async (_why, arrange) => {
    const t = toilet();
    arrange();
    expect(await t.take(use(0.4, 0.2))).toBe('kept');
    expect(sink.taken).toHaveLength(0);
    expect(t.getBulkMaterialPath('interior')).toBe(WASTE);
    const bowl = t.bowlLoad();
    expect(bowl.urineL).toBeCloseTo(0.4, 6);
    expect(bowl.solidsKg).toBeCloseTo(0.2, 6);
  });

  it('a worn-out toilet will not flush until it is repaired (D26)', async () => {
    const t = toilet();
    t.setCondition(0.05);
    expect(t.isBroken()).toBe(true);
    expect(await t.take(use())).toBe('kept');
    expect(main.drawn).toBe(0);
    t.setCondition(1);
    // ⭐ The next good flush takes what the bowl held with it.
    expect(await t.take(use(0.3))).toBe('flushed');
    expect(sink.taken[0]!.urineL).toBeCloseTo(0.7, 6);
    expect(t.bowlLoad().isEmpty()).toBe(true);
  });

  it('⭐ a billed toilet wears in its VALVE, and a worn valve is a toilet that will not flush (W9, D26)', async () => {
    const t = toilet();
    t.setBill({
      parts: [{ part: 'valve', template: '/stuff/thing/flush-valve', count: 1, role: 'wear', material: '/m/leather' }],
    });
    await t.take(use());
    const valve = t.getParts().find((l) => l.part === 'valve');
    expect(valve?.condition).toBeLessThan(1);
    expect(t.getCondition()).toBeCloseTo(valve!.condition, 9);
    // Worn through use — the valve, not the porcelain…
    t.wear(0.94);
    expect(t.isBroken()).toBe(true);
    expect(await t.take(use())).toBe('kept');
    // …and a mended valve is a toilet that flushes again (`repair`'s rung).
    t.mendLine('valve', {
      ceiling: 1,
      gradeLoss: 0,
      slackens: false,
      record: { at: 0, by: '/p/plumber', byName: 'plumber', band: 'competent', discipline: 'plumbing', kind: 'mended', result: 'sound' },
    });
    expect(t.isBroken()).toBe(false);
    expect(await t.take(use())).toBe('flushed');
  });

  it('⭐ worn thin, it will not flush while the valve is still there to mend — never worn through first (W10)', async () => {
    const t = toilet();
    t.setBill({
      parts: [{ part: 'valve', template: '/stuff/thing/flush-valve', count: 1, role: 'wear', material: '/m/leather' }],
    });
    t.wear(0.75);
    const valve = t.getParts().find((l) => l.part === 'valve');
    expect(valve?.failed).toBe(0);
    expect(t.isBroken()).toBe(true);
    expect(await t.take(use())).toBe('kept');
    // No flush, no more wear: the valve is still a valve to mend.
    expect(t.getParts().find((l) => l.part === 'valve')?.failed).toBe(0);
  });

  it('a bowl with no room left takes nothing more: full', async () => {
    const t = toilet();
    sink.state = 'off';
    expect(await t.take(use(1.4))).toBe('kept');
    expect(await t.take(use(1.4))).toBe('kept');
    expect(await t.take(use(0.4))).toBe('full');
    expect(t.bowlLoad().urineL).toBeCloseTo(2.8, 6);
  });

  it('wears out with use: a toilet flushed often enough breaks', async () => {
    const t = toilet();
    let flushes = 0;
    while (!t.isBroken() && flushes < 500) {
      await t.take(use(0.1));
      flushes++;
    }
    expect(t.isBroken()).toBe(true);
    expect(flushes).toBeGreaterThan(50);
  });
});

describe('what the bowl keeps is somebody\'s (sanitation D17)', () => {
  const MARA = '/platform/agent/Avatar/mara';
  const BO = '/platform/agent/Avatar/bo';

  it('⭐ an unflushed use is dirt with a name on it: the next one in finds it; another\'s flush takes it — a tidy', async () => {
    installDirtKinds([
      { key: 'feces', adjective: 'fouled', form: 'film', answersTo: ['surfactant'], waterLifts: 0.6 },
    ] as Record<string, unknown>[]);
    const beats: BeatOccurrence[] = [];
    vi.spyOn(NarrativeLogic.prototype, 'occurred').mockImplementation(async (occ: readonly BeatOccurrence[]) => {
      beats.push(...occ);
    });
    const t = toilet();
    const room = t.getContainer() as Room;
    const mara = makeStuffAtPath(() => new Good(), MARA);
    const bo = makeStuffAtPath(() => new Good(), BO);
    sink.state = 'off';
    expect(await as(mara, () => t.take(use(0.4, 0.2), mara))).toBe('kept');
    expect(t.leftByAt('bowl').map((e) => [e.kind, e.by])).toEqual([
      ['/platform/dirt/feces', MARA],
      ['/platform/dirt/urine', MARA],
    ]);
    // A restroom (a room with a toilet) expects at worst `marked` — the one
    // default, where no house rule says (sanitation D145).
    expect(await new Commons(room).upkeep()).toBe('marked');
    // ⭐ Standing open (no stall), it is found by its next USER, not by
    // whoever walks in (sanitation Q3): Bo's coming in reads nothing.
    ContainmentApi.move(bo, room);
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
    expect(beats).toEqual([]);
    // Bo's use finds it — and then flushes it all away, Mara's with it.
    sink.state = null;
    expect(await as(bo, () => t.take(use(0.3), bo))).toBe('flushed');
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
    expect(beats[0] && [beats[0].beat, beats[0].roles.soiler, beats[0].roles.affected, beats[0].params.what]).toEqual([
      'soil', MARA, BO, 'place',
    ]);
    expect(t.hasLeftBy()).toBe(false);
    expect(beats.slice(1).map((b) => [b.beat, b.roles.tidier, b.roles.for])).toEqual([['tidy', BO, MARA]]);
    // Mara using her own unflushed bowl finds nothing of hers.
    beats.length = 0;
    sink.state = 'off';
    expect(await as(mara, () => t.take(use(0.4, 0.2), mara))).toBe('kept');
    expect(await as(mara, () => t.take(use(0.1), mara))).toBe('kept');
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
    expect(beats).toEqual([]);
  });
});

describe('the basin gets dirty (N6)', () => {
  it('a wash at it leaves a film', async () => {
    const water = '/stuff/idea/material/bulk/water';
    material(water);
    StuffApi.findByTemplatePath<Material>(water)!.setTags(['water', 'liquid']);
    const b = makeStuff(() => {
      const x = new Basin();
      x.interiorBulk = true;
      x.setNatural(true);
      x.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(water)!);
      return x;
    });
    expect(MixinApi.isSoilable(b)).toBe(true);
    expect(b.soilAt('')).toBe(0);
    expect((await b.drawWaterFor(b)).ok).toBe(true);
    // The film is load: a basin is marked after enough washes.
    expect(b.soilAt("")).toBeGreaterThan(0);
  });

  it('⭐ somebody else\'s dirt on it is found by the next one who washes there (D158, basins too)', async () => {
    const MARA = '/platform/agent/Avatar/mara';
    const BO = '/platform/agent/Avatar/bo';
    const water = '/stuff/idea/material/bulk/water';
    material(water);
    StuffApi.findByTemplatePath<Material>(water)!.setTags(['water', 'liquid']);
    const beats: BeatOccurrence[] = [];
    vi.spyOn(NarrativeLogic.prototype, 'occurred').mockImplementation(async (occ: readonly BeatOccurrence[]) => {
      beats.push(...occ);
    });
    // A restroom: the toilet makes its upkeep `marked` (D145).
    const room = toilet().getContainer() as Room;
    const b = makeStuff(() => {
      const x = new Basin();
      x.interiorBulk = true;
      x.setNatural(true);
      x.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(water)!);
      return x;
    });
    ContainmentApi.move(b, room);
    const mara = makeStuffAtPath(() => new Good(), MARA);
    const bo = makeStuffAtPath(() => new Good(), BO);
    as(mara, () => b.soil(DirtKinds.GREASE, 5, mara));
    // Mara washing at her own mess finds nothing of hers.
    expect((await b.drawWaterFor(mara)).ok).toBe(true);
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
    expect(beats).toEqual([]);
    // Bo's wash finds it, once.
    expect((await b.drawWaterFor(bo)).ok).toBe(true);
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
    expect(beats.map((x) => [x.beat, x.roles.soiler, x.roles.affected, x.params.what])).toEqual([
      ['soil', MARA, BO, 'place'],
    ]);
    expect((await b.drawWaterFor(bo)).ok).toBe(true);
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
    expect(beats).toHaveLength(1);
  });
});

describe('the midden is a sink (D10)', () => {
  it('serves its own parcel, heaps the waste as compost, and lets the flush water soak away', async () => {
    material('/stuff/idea/material/bulk/compost');
    const yard = makeStuffAtPath(() => new Room(), '/test/place/farm/yard') as Room;
    const heap = makeStuff(() => {
      const m = new Midden();
      m.setInteriorCapacity(Quantity.of(100, 'L'));
      return m;
    });
    ContainmentApi.move(heap, yard);
    vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation(
      (p: string) => ({ getExtent: () => (p.startsWith('/test/place/farm') ? '/test/place/farm' : '/elsewhere') }) as never,
    );
    expect(heap.serves('/test/place/farm/house/wc')).toBe(true);
    expect(heap.serves('/test/place/town/wc')).toBe(false);
    expect(heap.sinkState()).toBeNull();
    // ⭐ Only a toilet's flush hands a sink its load (finalize audit).
    await expect(Promise.resolve().then(() => heap.takeWaste(new WasteLoad({ urineL: 0.4 })))).rejects.toThrow(/denied/);
    await asModule('/platform/thing/Toilet', () => heap.takeWaste(new WasteLoad({ urineL: 0.4, solidsKg: 0.21, waterL: 9 })));
    expect(heap.getBulkAmount('interior').rawValue()).toBeCloseTo(0.6, 6);
  });
});
