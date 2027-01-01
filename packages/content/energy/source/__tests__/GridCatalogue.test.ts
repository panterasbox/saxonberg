/**
 * GridCatalogue (energy B1) — ⭐ **the feeders compiled to a reachability set,
 * and the cut as the one state.**
 *
 * The claims:
 *  - a cut at the trunk darkens the trunk below it AND the spur that branches
 *    off below the cut; a cut on the spur darkens only the spur;
 *  - a node pair no exit joins is a compile problem and its downstream is
 *    unreachable (a line may not leave the road);
 *  - the trunk's sources supplying nothing darkens everything (`dry`);
 *  - the cut survives an `invalidateCache` (only the compiled graph is dropped);
 *  - ⭐ (power-utility W1) feeder rows are found by BRANCH under any root, a
 *    trunk may name several sources, and the grid reads their WATTS: a node
 *    is energized only while the trunk's cached supply is above zero.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PersistApi } from '@saxonberg/server/mud/api/persist';
import { Collections } from '@saxonberg/server/mud/lib/persistence/Collections';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import type { ClockHandle } from '@saxonberg/server/mud/api/worldclock';
import { asModule, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { TrackedApi } from '@saxonberg/server/mud/api/tracked';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { PowerSourceMixin } from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { SupplyReport } from '@saxonberg/server/mud/lib/supply/SupplyState';
import GridCatalogue, { GRID_CATALOGUE_PATH } from '../idea/GridCatalogue';
import type { FeederDescriptor } from '../idea/Feeder';
import Utility from '../idea/Utility';
import PowerLedger, { POWER_LEDGER_PATH, type PremisesLoad } from '../idea/PowerLedger';
import { PowerMeter } from '../lib/PowerMeter';
import { ProxyApi } from '@saxonberg/server/mud/api/proxy';
/**
 * ⭐ The ledger's book-keeping methods admit only the grid and the ledger
 * itself (the /finalize audit, finding 9); this test drives them as the
 * ledger would, on its raw target (the `RAW_TARGET` seam).
 */
function trustedLedger(proxy: unknown): PowerLedger {
  return (proxy as Record<symbol, PowerLedger>)[ProxyApi.RAW_TARGET]!;
}


// ── street paths ──
const S_BANK = '/world/t/bank';
const S_SQUARE = '/world/t/square';
const S_AVENUE = '/world/t/avenue';
const S_MAYFIELD = '/world/t/mayfield';
const S_ISLAND = '/world/t/island'; // reachable by no exit
const SOURCE = '/world/t/works';
const SOURCE_B = '/world/t/tie';

/** Adjacency: which streets an exit joins (undirected here). */
const EXITS: Record<string, string[]> = {
  [S_BANK]: [S_SQUARE],
  [S_SQUARE]: [S_BANK, S_AVENUE],
  [S_AVENUE]: [S_SQUARE, S_MAYFIELD],
  [S_MAYFIELD]: [S_AVENUE],
  [S_ISLAND]: [], // deliberately unreachable
};

/** What each stub source is delivering now, W. */
const supplyW = new Map<string, number>();

/** A stub street exposing getExits() with getDestinationTemplatePath. */
function stubStreet(path: string): unknown {
  return {
    getExits: () =>
      new Map(
        (EXITS[path] ?? []).map((dest, i) => [
          String(i),
          { getDestinationTemplatePath: () => dest },
        ]),
      ),
  };
}

/** A stub source — a real `PowerSource`, so the grid's narrowing holds. */
class StubSource extends PowerSourceMixin(Good) {
  public override async outputW(_nowS: number): Promise<number> {
    return supplyW.get(this.getTemplatePath() ?? '') ?? 0;
  }
  public override async supplyReport(_nowS: number): Promise<SupplyReport> {
    return { label: 'a stub', state: null, lines: [] };
  }
}

let sources = new Map<string, StubSource>();
/** The intervals the catalogue armed its refresh at. */
let armed: string[] = [];

/** A feeder row as the store holds it — under a CITY's root, not the commons. */
type StoredRow = {
  _id: string;
  path: string;
  class: string;
  data: Record<string, unknown>;
};

function installFeeders(specs: FeederDescriptor[], extra: StoredRow[] = []): void {
  const store: StoredRow[] = [
    ...specs.map((spec, i) => ({
      _id: String(i + 1),
      path: `/world/t/idea/grid/${spec.key}`,
      class: '/system/energy/idea/Feeder',
      data: { ...spec } as Record<string, unknown>,
    })),
    ...extra,
  ];
  sources = new Map(
    [SOURCE, SOURCE_B].map((p) => [
      p,
      makeStuffAtPath(() => new StubSource(), p) as StubSource,
    ]),
  );
  vi.spyOn(PersistApi, 'find').mockImplementation(
    async (collection: string, query: Record<string, unknown>) => {
      if (collection !== Collections.Content) return [];
      const q = query.path as { $regex?: string } | string | undefined;
      if (typeof q === 'object' && q !== null && typeof q.$regex === 'string') {
        const re = new RegExp(q.$regex);
        return store.filter((d) => re.test(d.path));
      }
      if (typeof q === 'string') return store.filter((d) => d.path === q);
      return store.slice();
    },
  );
  // The hour tick the first compile arms (D7) — recorded, not run: a unit
  // world has no clock events, and `refreshSources` is called directly.
  armed = [];
  vi.spyOn(WorldClockApi, 'every').mockImplementation(((interval: unknown) => {
    armed.push(String(interval));
    return { cancel: () => {} } as unknown as ClockHandle;
  }) as unknown as typeof WorldClockApi.every);
  // Streets + the source resolve through StuffApi.singleton.
  vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) => {
    const source = sources.get(path);
    if (source !== undefined) return source as never;
    return stubStreet(path) as never;
  }) as unknown as typeof StuffApi.singleton);
}

const catalogue = (): GridCatalogue =>
  makeStuffAtPath(() => new GridCatalogue(), GRID_CATALOGUE_PATH) as GridCatalogue;

/** The Terminus main + a Mayfield spur — the shipped shape. */
function terminusGrid(): FeederDescriptor[] {
  return [
    {
      key: 'main',
      name: 'the main',
      sources: [SOURCE],
      branchesFrom: null,
      nodes: [
        { name: 'bank', at: S_BANK },
        { name: 'square', at: S_SQUARE },
        { name: 'avenue', at: S_AVENUE },
      ],
    },
    {
      key: 'spur',
      name: 'the spur',
      sources: [],
      branchesFrom: 'main:avenue',
      nodes: [{ name: 'mayfield', at: S_MAYFIELD }],
    },
  ];
}

describe('the grid compiles and energizes', () => {
  beforeEach(() => {
    supplyW.clear();
    supplyW.set(SOURCE, 180_000);
    StuffApi.clearAll();
    installFeeders(terminusGrid());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('every node on a live grid is energized', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK); // force the compile
    expect(armed).toEqual(['1 hour']); // the source refresh, armed once
    expect(cat.isStreetEnergizedSync(S_BANK)).toBe(true);
    expect(cat.isStreetEnergizedSync(S_AVENUE)).toBe(true);
    expect(cat.isStreetEnergizedSync(S_MAYFIELD)).toBe(true); // the spur
  });

  it('⭐ a cut at the trunk darkens below it AND the spur', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    cat.sever('main:square');

    expect(cat.isStreetEnergizedSync(S_BANK)).toBe(true); // above the cut
    expect(cat.isStreetEnergizedSync(S_SQUARE)).toBe(false); // the cut node
    expect(cat.isStreetEnergizedSync(S_AVENUE)).toBe(false); // downstream
    expect(cat.isStreetEnergizedSync(S_MAYFIELD)).toBe(false); // the spur, below the cut
  });

  it('⭐ a cut on the spur darkens only the spur', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    cat.sever('spur:mayfield');

    expect(cat.isStreetEnergizedSync(S_MAYFIELD)).toBe(false);
    expect(cat.isStreetEnergizedSync(S_AVENUE)).toBe(true);
    expect(cat.isStreetEnergizedSync(S_BANK)).toBe(true);
  });

  it('splice relights what a cut darkened', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    cat.sever('main:square');
    expect(cat.isStreetEnergizedSync(S_AVENUE)).toBe(false);
    cat.splice('main:square');
    expect(cat.isStreetEnergizedSync(S_AVENUE)).toBe(true);
  });

  it('the trace names the first cut back to the source', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    cat.sever('main:square');
    const trace = await cat.traceFrom('main:avenue');
    expect(trace.firstCut).toBe('main:square');
    expect(trace.sources).toEqual([SOURCE]);
  });

  it('⚠ the source going down darkens everything (dry)', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    supplyW.set(SOURCE, 0);
    // ⭐ The grid reads a CACHE of watts — nothing changes until a refresh
    // (the hour tick, or a source's own setter) re-reads the source.
    expect(cat.isStreetEnergizedSync(S_BANK)).toBe(true);
    await cat.refreshSources();
    expect(cat.isStreetEnergizedSync(S_BANK)).toBe(false);
    expect(cat.energizedAtSync('main:bank')).toBe(false);
    expect(cat.isStreetEnergizedSync(S_MAYFIELD)).toBe(false); // the spur too
    expect(await cat.supplyStateAt('main:bank')).toBe('dry');
    // …and back.
    supplyW.set(SOURCE, 1);
    await cat.refreshSources();
    expect(cat.energizedAtSync('main:bank')).toBe(true);
    expect(await cat.supplyStateAt('main:bank')).toBeNull();
  });

  it('⭐ the rows are tracked: a feeder row written recompiles the grid, and nothing else does (sweep-2)', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    expect(cat.isStreetEnergizedSync(S_MAYFIELD)).toBe(true);
    // An author takes the spur out of the book…
    installFeeders(terminusGrid().filter((f) => f.key !== 'spur'));
    // …and until the write is heard, the compiled grid stands.
    await cat.energizedAt(S_BANK);
    expect(cat.isStreetEnergizedSync(S_MAYFIELD)).toBe(true);
    // The template write funnel reports the row: the next read recompiles.
    asModule('/platform/idea/hooks/DomainHook', () => TrackedApi.rowWritten('/world/t/idea/grid/spur'));
    await cat.energizedAt(S_BANK);
    expect(cat.isStreetEnergizedSync(S_MAYFIELD)).toBe(false);
    expect(cat.isStreetEnergizedSync(S_BANK)).toBe(true);
  });

  it('⭐ the cut survives invalidateCache (only the graph is dropped)', async () => {
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    cat.sever('main:square');
    cat.invalidateCache();
    await cat.energizedAt(S_BANK); // recompile
    expect(cat.isStreetEnergizedSync(S_AVENUE)).toBe(false); // still cut
  });
});

describe('a line may not leave the road', () => {
  beforeEach(() => {
    supplyW.clear();
    supplyW.set(SOURCE, 180_000);
    StuffApi.clearAll();
    // A feeder whose second node sits on an island no exit reaches.
    installFeeders([
      {
        key: 'main',
        name: 'the main',
        sources: [SOURCE],
        branchesFrom: null,
        nodes: [
          { name: 'bank', at: S_BANK },
          { name: 'island', at: S_ISLAND }, // no exit joins bank↔island
        ],
      },
    ]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⚠ a node pair no exit joins is unreachable (and a compile problem)', async () => {
    const cat = catalogue();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await cat.energizedAt(S_BANK);
    expect(cat.isStreetEnergizedSync(S_BANK)).toBe(true); // the source node is fine
    expect(cat.isStreetEnergizedSync(S_ISLAND)).toBe(false); // no line reaches it
  });
});

describe('⭐ a city holds its own feeders, and a trunk carries several sources', () => {
  beforeEach(() => {
    supplyW.clear();
    StuffApi.clearAll();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  const twoSourceMain = (): FeederDescriptor[] => [
    {
      key: 'main',
      name: 'the main',
      sources: [SOURCE, SOURCE_B],
      branchesFrom: null,
      nodes: [
        { name: 'bank', at: S_BANK },
        { name: 'square', at: S_SQUARE },
      ],
    },
  ];

  it('⭐ a feeder with two sources compiles from under /world/…', async () => {
    supplyW.set(SOURCE, 180_000);
    supplyW.set(SOURCE_B, 250_000);
    installFeeders(twoSourceMain());
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    expect(cat.isStreetEnergizedSync(S_SQUARE)).toBe(true);
    const trace = await cat.traceFrom('main:square');
    expect(trace.sources).toEqual([SOURCE, SOURCE_B]);
  });

  it('⭐ the trunk is live while ANY of its sources supplies, dark at zero', async () => {
    supplyW.set(SOURCE, 0); // the dam stopped
    supplyW.set(SOURCE_B, 250_000); // the tie carries it
    installFeeders(twoSourceMain());
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    expect(cat.energizedAtSync('main:square')).toBe(true);

    supplyW.set(SOURCE_B, 0);
    await cat.refreshSources();
    expect(cat.energizedAtSync('main:square')).toBe(false);
    expect(await cat.supplyStateAt('main:square')).toBe('dry');
  });

  it('a row under the infix whose class is not Feeder is not a feeder', async () => {
    supplyW.set(SOURCE, 180_000);
    installFeeders(
      [],
      [
        {
          _id: '99',
          path: '/world/t/idea/grid/impostor',
          class: '/platform/thing/Feeder', // the animal's bowl
          data: {
            key: 'impostor',
            sources: [SOURCE],
            nodes: [{ name: 'bank', at: S_BANK }],
          },
        },
      ],
    );
    const cat = catalogue();
    await cat.energizedAt(S_BANK);
    expect(await cat.nodeForStreet(S_BANK)).toBeNull();
  });
});

describe('GridCatalogue — poweredTrajectory (the cut log)', () => {
  it('a severed-then-spliced node reads 1 · 0 · 1 across the outage', async () => {
    const { WorldClockApi } = await import('@saxonberg/server/mud/api/worldclock');
    const { TemplatePaths } = await import('@saxonberg/server/mud/lib/paths');
    await import('@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry');
    const WorldClockRegistry = (
      await import('@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry')
    ).default;
    WorldClockApi._resetForTesting();
    let clockS = 12_000;
    WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(clockS) * 1000);
    if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
      makeStuffAtPath(
        () => new WorldClockRegistry(),
        TemplatePaths.worldClockRegistry,
      );
    }
    const gs = (): number => WorldClockApi.getNow().rawValue();
    const advanceGame = (g: number): void => {
      clockS += g;
    };

    const cat = makeStuffAtPath(
      () => new GridCatalogue(),
      GRID_CATALOGUE_PATH,
    ) as GridCatalogue;

    const start = gs();
    advanceGame(100);
    const cutAt = gs();
    cat.sever('n1'); // a direct cut on the node itself (affects it without a grid)
    advanceGame(200);
    const spliceAt = gs();
    cat.splice('n1');
    advanceGame(100);
    const end = gs();

    const pw = cat.poweredTrajectory('n1', start, end);
    // Powered before the cut, dark through the outage, powered after the splice.
    expect(pw.at(start + 50)).toBe(1);
    expect(pw.at((cutAt + spliceAt) / 2)).toBe(0);
    expect(pw.at(spliceAt + 50)).toBe(1);

    WorldClockApi._resetForTesting();
  });
});

describe('⭐ dispatch: cheapest first, and the utility prices it (power-utility W2)', () => {
  const UTILITY = '/world/t/idea/grid/power';
  let loads: PremisesLoad[] = [];
  let ledger: PowerLedger;
  let priced: Array<[string, boolean, number | null]> = [];

  const main = (): FeederDescriptor[] => [
    {
      key: 'main',
      name: 'the main',
      sources: [SOURCE_B, SOURCE], // the tie named first: merit order is by rate
      branchesFrom: null,
      nodes: [
        { name: 'bank', at: S_BANK },
        { name: 'square', at: S_SQUARE },
      ],
    },
  ];

  function install(withUtility: boolean): void {
    installFeeders(
      main(),
      withUtility
        ? [
            {
              _id: '50',
              path: UTILITY,
              class: '/system/energy/idea/Utility',
              data: { feeders: ['main'] },
            },
          ]
        : [],
    );
    sources.get(SOURCE)!.setRate(0.03);
    sources.get(SOURCE_B)!.setRate(0.08);
    const utility = makeStuffAtPath(() => new Utility(), UTILITY) as Utility;
    utility.setPricing('moving');
    utility.setMargin(0.12);
    utility.setFeeders(['main']);
    ledger = trustedLedger(makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH));
    vi.spyOn(ledger, 'open').mockResolvedValue(undefined);
    vi.spyOn(ledger, 'premisesLoads').mockImplementation(() => loads);
    priced = [];
    vi.spyOn(ledger, 'price').mockImplementation((extent, live, rate) => {
      priced.push([extent, live, rate]);
    });
    vi.mocked(StuffApi.singleton).mockImplementation((async (path: string) => {
      if (path === UTILITY) return utility as never;
      if (path === POWER_LEDGER_PATH) return ledger as never;
      const source = sources.get(path);
      if (source !== undefined) return source as never;
      return stubStreet(path) as never;
    }) as unknown as typeof StuffApi.singleton);
  }

  beforeEach(() => {
    supplyW.clear();
    supplyW.set(SOURCE, 180_000);
    supplyW.set(SOURCE_B, 250_000);
    loads = [{ extent: '/world/t/store', feeder: 'main:square', loadW: 41_000 }];
    StuffApi.clearAll();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ the dam carries the city alone; the tie carries none; the rate is 0.15', async () => {
    install(true);
    const cat = catalogue();
    const plan = (await cat.dispatchAt('main:square'))!;
    expect(plan.dispatch.loadW).toBe(41_000);
    expect(plan.dispatch.carrying(SOURCE)).toBe(41_000);
    expect(plan.dispatch.carrying(SOURCE_B)).toBe(0);
    expect(plan.dispatch.marginal).toBe(SOURCE);
    expect(plan.rate).toBe(0.15);
    expect(await cat.carryingW(SOURCE_B)).toBe(0);
    expect(priced).toContainEqual(['/world/t/store', true, 0.15]);
  });

  it('⭐ a dry week: the tie takes up the difference and the rate follows it to 0.20', async () => {
    install(true);
    const cat = catalogue();
    await cat.dispatchAt('main:square');
    supplyW.set(SOURCE, 30_000);
    await cat.refreshSources(); // the hour tick re-reads, then re-plans
    const plan = (await cat.dispatchAt('main:square'))!;
    expect(plan.dispatch.carrying(SOURCE)).toBe(30_000);
    expect(plan.dispatch.carrying(SOURCE_B)).toBe(11_000);
    expect(plan.rate).toBe(0.2);
    expect(await cat.carryingW(SOURCE_B)).toBe(11_000);
    expect(priced.at(-1)).toEqual(['/world/t/store', true, 0.2]);
  });

  it('a cut is a load event: what lies below it draws nothing and is priced dead', async () => {
    install(true);
    const cat = catalogue();
    await cat.dispatchAt('main:square');
    cat.sever('main:square');
    await cat.redispatch();
    const plan = (await cat.dispatchAt('main:bank'))!;
    expect(plan.dispatch.loadW).toBe(0);
    expect(priced.at(-1)).toEqual(['/world/t/store', false, null]);
  });

  it('⭐ short: an enrolled premises’ posted load is shed — the gate reads it — and restored by recompute', async () => {
    install(true);
    const cat = catalogue();
    supplyW.set(SOURCE, 1_600);
    supplyW.set(SOURCE_B, 0);
    loads = [
      {
        extent: '/world/t/store',
        feeder: 'main:square',
        loadW: 1_690,
        lines: [
          { line: '/l/cold-room', drawW: 1_500 },
          { line: '/l/lights', drawW: 180 },
          { line: '/l/charger', drawW: 10 },
        ],
        ceilingW: 12_000,
        band: 'commercial',
        enrolled: true,
        order: ['/l/lights'],
      },
    ];
    const plan = (await cat.dispatchAt('main:square'))!;
    expect(plan.dispatch.shedLinesOf('/world/t/store')).toEqual(['/l/lights']);
    expect(cat.isShedSync('/world/t/store', '/l/lights')).toBe(true);
    expect(cat.isShedSync('/world/t/store', '/l/cold-room')).toBe(false);
    expect(await cat.supplyStateAt('main:square', '/world/t/store')).toBeNull();
    // Supply returns: the same computation restores it.
    supplyW.set(SOURCE, 180_000);
    await cat.refreshSources();
    expect(cat.isShedSync('/world/t/store', '/l/lights')).toBe(false);
  });

  it('⭐ short by a lot: the premises is shed whole and its supply reads overdrawn', async () => {
    install(true);
    const cat = catalogue();
    supplyW.set(SOURCE, 30_000);
    supplyW.set(SOURCE_B, 5_000);
    loads = [
      { extent: '/world/t/store', feeder: 'main:square', loadW: 6_000, band: 'commercial' },
      { extent: '/world/t/mill', feeder: 'main:square', loadW: 35_000, band: 'industrial' },
    ];
    await cat.dispatchAt('main:square');
    expect(cat.isShedSync('/world/t/store', '/any/line')).toBe(true);
    expect(cat.isShedSync('/world/t/mill', '/any/line')).toBe(false);
    expect(await cat.supplyStateAt('main:square', '/world/t/store')).toBe('overdrawn');
    expect(await cat.supplyStateAt('main:square', '/world/t/mill')).toBeNull();
  });

  it('⭐ the trajectory a premises’ appliance reads is dark across its book’s shed stretch', async () => {
    install(true);
    const cat = catalogue();
    await cat.dispatchAt('main:square'); // finds the ledger
    const book = new PowerMeter({ extent: '/world/t/store', lastS: 1 });
    book.applyShed(['/l/lights'], false, 1_000);
    book.applyShed([], false, 2_000);
    vi.spyOn(ledger, 'shedStretchesOf').mockImplementation((_e: string, line: string, from: number, to: number, now: number) => book.shedStretches(line, from, to, now));
    const pw = cat.poweredTrajectory('main:square', 0, 3_000, '/world/t/store', '/l/lights');
    expect(pw.at(500)).toBe(1);
    expect(pw.at(1_500)).toBe(0);
    expect(pw.at(2_500)).toBe(1);
    // Another line of the same premises was never shed.
    expect(cat.poweredTrajectory('main:square', 0, 3_000, '/world/t/store', '/l/oven').at(1_500)).toBe(1);
  });

  it('⚠ a trunk no utility serves dispatches unserved: nobody prices it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    install(false);
    const cat = catalogue();
    const plan = (await cat.dispatchAt('main:square'))!;
    expect(plan.dispatch.carrying(SOURCE)).toBe(41_000);
    expect(plan.rate).toBeNull();
  });
  // ── ⭐ S11: a premises on its own source — alone, or a backup ──

  const OWN = '/world/t/thing/converter';
  const GEN = '/world/t/thing/generator';
  let served: Array<[string, { utility: string; shedLines: readonly string[]; whole: boolean }]> = [];

  function ownSources(): void {
    for (const p of [OWN, GEN]) sources.set(p, makeStuffAtPath(() => new StubSource(), p) as StubSource);
    served = [];
    vi.spyOn(ledger, 'serve').mockImplementation((extent, service) => {
      served.push([extent, service]);
    });
  }

  it('⭐ a premises on its own source alone sheds its own posted order with no utility, then goes dark whole', async () => {
    install(true);
    ownSources();
    supplyW.set(OWN, 400);
    loads = [
      {
        extent: '/world/t/cottage',
        feeder: '',
        source: OWN,
        loadW: 450,
        lines: [
          { line: '/l/fridge', drawW: 150 },
          { line: '/l/lights', drawW: 300 },
        ],
        ceilingW: 3_000,
        band: 'domestic',
        enrolled: false, // ⭐ never enrolled: its own source sheds its own order
        order: ['/l/lights'],
      },
    ];
    const cat = catalogue();
    await cat.redispatch();
    expect(cat.isOnOwnSupplySync('/world/t/cottage')).toBe(true);
    expect(cat.ownSupplyLiveSync('/world/t/cottage')).toBe(true);
    expect(cat.ownSupplyOf('/world/t/cottage')!.backupBecause).toBeNull();
    expect(cat.isShedSync('/world/t/cottage', '/l/lights')).toBe(true);
    expect(cat.isShedSync('/world/t/cottage', '/l/fridge')).toBe(false);
    // Nothing prices it, and no utility serves it.
    expect(priced.at(-1)).toEqual(['/world/t/cottage', true, null]);
    expect(served.at(-1)![1].utility).toBe('');
    // Its own source runs shorter still: the premises goes dark whole.
    supplyW.set(OWN, 100);
    await cat.refreshSources();
    expect(cat.isShedSync('/world/t/cottage', '/l/fridge')).toBe(true);
    expect(served.at(-1)![1].whole).toBe(true);
  });

  it('⭐ a backup carries a premises through a cut, and hands back on splice', async () => {
    install(true);
    ownSources();
    supplyW.set(GEN, 2_000);
    loads = [
      { extent: '/world/t/infirmary', feeder: 'main:square', source: GEN, loadW: 1_000, band: 'commercial' },
    ];
    const cat = catalogue();
    await cat.redispatch();
    expect(cat.isOnOwnSupplySync('/world/t/infirmary')).toBe(false); // the feeder carries it
    expect(priced.at(-1)).toEqual(['/world/t/infirmary', true, 0.15]);

    cat.sever('main:square');
    await cat.redispatch();
    expect(cat.isOnOwnSupplySync('/world/t/infirmary')).toBe(true);
    expect(cat.ownSupplyOf('/world/t/infirmary')!.backupBecause).toBe('cut');
    expect(cat.isShedSync('/world/t/infirmary', '/any/line')).toBe(false);
    // Counted, never priced — and still its utility's premises.
    expect(priced.at(-1)).toEqual(['/world/t/infirmary', true, null]);
    expect(served.at(-1)![1].utility).toBe(UTILITY);
    // The backup's own source is not one of the trunk's: it carries nothing there.
    expect(await cat.carryingW(GEN)).toBe(0);

    cat.splice('main:square');
    await cat.redispatch();
    expect(cat.isOnOwnSupplySync('/world/t/infirmary')).toBe(false);
    expect(priced.at(-1)).toEqual(['/world/t/infirmary', true, 0.15]);
  });

  it('⭐ a backup carries a premises the utility sheds whole — but not the loads it shed singly', async () => {
    install(true);
    ownSources();
    supplyW.set(SOURCE, 6_000);
    supplyW.set(SOURCE_B, 0);
    supplyW.set(GEN, 2_000);
    loads = [
      { extent: '/world/t/infirmary', feeder: 'main:square', source: GEN, loadW: 1_000, band: 'commercial' },
      { extent: '/world/t/mill', feeder: 'main:square', loadW: 5_500, band: 'industrial' },
    ];
    const cat = catalogue();
    await cat.redispatch();
    // Commercial sheds before industrial: the infirmary goes to its backup.
    expect(cat.isOnOwnSupplySync('/world/t/infirmary')).toBe(true);
    expect(cat.ownSupplyOf('/world/t/infirmary')!.backupBecause).toBe('shed');
    expect(cat.isShedSync('/world/t/infirmary', '/any/line')).toBe(false);
    expect(cat.isShedSync('/world/t/mill', '/any/line')).toBe(false);
    // Supply returns: the feeder takes it back.
    supplyW.set(SOURCE, 180_000);
    await cat.refreshSources();
    expect(cat.isOnOwnSupplySync('/world/t/infirmary')).toBe(false);

    // Enrolled and short by a little: a posted load shed singly stays shed — the premises sold it.
    supplyW.set(SOURCE, 1_100);
    loads = [
      {
        extent: '/world/t/infirmary',
        feeder: 'main:square',
        source: GEN,
        loadW: 1_200,
        lines: [
          { line: '/l/fridge', drawW: 1_000 },
          { line: '/l/lights', drawW: 200 },
        ],
        ceilingW: 12_000,
        band: 'commercial',
        enrolled: true,
        order: ['/l/lights'],
      },
    ];
    await cat.refreshSources();
    expect(cat.isOnOwnSupplySync('/world/t/infirmary')).toBe(false);
    expect(cat.isShedSync('/world/t/infirmary', '/l/lights')).toBe(true);
  });

  it('⭐ a backed premises’ trajectory is not darkened by a cut its backup carried', async () => {
    install(true);
    let now = 2;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => ({ rawValue: () => now }) as never);
    const cat = catalogue();
    await cat.dispatchAt('main:square');
    cat.sever('main:square');
    now = 8;
    expect(cat.poweredTrajectory('main:square', 0, 10, '/world/t/infirmary', '/l/x').at(5)).toBe(0);
    expect(cat.poweredTrajectory('main:square', 0, 10, '/world/t/infirmary', '/l/x', true).at(5)).toBe(1);
  });
});

describe('⭐ the hour, single-flight (the /finalize audit, finding 8)', () => {
  it('hours that fire while one re-read runs coalesce into one more', async () => {
    const cat = (makeStuffAtPath(() => new GridCatalogue(), GRID_CATALOGUE_PATH) as unknown as Record<symbol, unknown>)[
      ProxyApi.RAW_TARGET
    ] as unknown as { tickSoon(): void; hourTick(): Promise<void> };
    let release: () => void = () => undefined;
    let runs = 0;
    vi.spyOn(cat, 'hourTick').mockImplementation(async () => {
      runs += 1;
      if (runs === 1) await new Promise<void>((r) => (release = r));
    });
    // A jump of five hours fires five times while the first still runs.
    for (let i = 0; i < 5; i++) cat.tickSoon();
    expect(runs).toBe(1);
    release();
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(runs).toBe(2);
  });
});
