/**
 * GridReading (power-utility W2) — ⭐ **`analyze grid` reads the dispatch.**
 *
 * The claims, worded as the requirements' transcript:
 *  - on a pole: each source on the trace, cheapest first — what it is
 *    making (an import: contracted for and carrying), its rate, the first
 *    supplying first — then the rate now;
 *  - bare, a dry week: the feeder's load and each source carrying it, and
 *    the rate, naming the marginal source while more than one supplies;
 *    with the dam alone, the one-source form of the same sentence.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fileURLToPath } from 'url';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import type { CommandContext } from '@saxonberg/server/mud/api/command';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { CommandGiverMixin } from '@saxonberg/server/mud/lib/command/CommandGiver';
import { SensorMixin } from '@saxonberg/server/mud/lib/message/Sensor';
import { ContainerMixin } from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { driveAnalyze } from '@saxonberg/server/mud/platform/idea/reading/__tests__/drive';
import { applyRowFrom } from '@saxonberg/server/mud/platform/idea/reading/__tests__/row';
import GridReading from '../idea/reading/GridReading';
import { Template } from '@saxonberg/server/mud/lib/stuff/Template';
import GridCatalogue, {
  GRID_CATALOGUE_PATH,
  type SourceReading,
  type TrunkDispatch,
} from '../idea/GridCatalogue';
import LineAccess from '../thing/LineAccess';
import { Dispatch, type DispatchPremises } from '../lib/Dispatch';
import Utility from '../idea/Utility';
import PowerLedger, { POWER_LEDGER_PATH } from '../idea/PowerLedger';
import { ProxyApi } from '@saxonberg/server/mud/api/proxy';
/**
 * ⭐ The ledger's book-keeping methods admit only the grid and the ledger
 * itself (the /finalize audit, finding 9); this test drives them as the
 * ledger would, on its raw target (the `RAW_TARGET` seam).
 */
function trustedLedger(proxy: unknown): PowerLedger {
  return (proxy as Record<symbol, PowerLedger>)[ProxyApi.RAW_TARGET]!;
}


class TestActor extends CommandGiverMixin(
  SensorMixin(ContainerMixin(ContainableMixin(Idea))),
) {
  static _mixinName = 'TestActorGridReading';
  lines: string[] = [];
  protected handleMessage(msg: unknown): void {
    this.lines.push(JSON.stringify(msg));
  }
  protected handleEnvelope(): void {}
}

const ROWS = fileURLToPath(new URL('../../content/system/energy/idea/reading/', import.meta.url));
const stubCommand = CommandDefinition.fromYaml(
  'verbs: [analyze]\ncontroller: x\ndescription: d\n',
  '<test>',
);

const DAM = '/world/t/aqueduct-house';
const TIE = '/world/t/intertie';
const readings = new Map<string, SourceReading>([
  [
    DAM,
    {
      path: DAM,
      outputW: 180_000,
      rate: 0.03,
      payee: { kind: 'pen' },
      capacityW: null,
      label: 'the aqueduct house',
      handle: 'the house',
    },
  ],
  [
    TIE,
    {
      path: TIE,
      outputW: 250_000,
      rate: 0.08,
      payee: { kind: 'beyond' },
      capacityW: 250_000,
      label: 'the up-country intertie',
      handle: 'the intertie',
    },
  ],
]);

function plan(
  damW: number,
  loadW: number,
  rate: number,
  opts: { tieW?: number; utility?: Utility | null; premises?: DispatchPremises[] } = {},
): TrunkDispatch {
  const r = new Map(readings);
  r.set(DAM, { ...readings.get(DAM)!, outputW: damW });
  if (opts.tieW !== undefined) r.set(TIE, { ...readings.get(TIE)!, outputW: opts.tieW });
  return {
    trunk: 'terminus-main',
    utility: opts.utility ?? null,
    rate,
    readings: r,
    dispatch: new Dispatch(
      [...r.values()].map((x) => ({ path: x.path, outputW: x.outputW, rate: x.rate })),
      opts.premises ?? [{ extent: '/world/t/store', loadW }],
      opts.utility?.shedOrder() ?? [],
    ),
  };
}

/** Undo the JSON-wrapped scene lines into plain text. */
function said(actor: TestActor): string {
  return actor.lines.join('\n').replace(/\\n/g, '\n');
}

describe('analyze grid — the dispatch', () => {
  let actor: TestActor;
  let room: Place;
  let cat: GridCatalogue;

  beforeEach(async () => {
    WorldClockApi._resetForTesting();
    trustedLedger(makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH));
    // The premises' own place, at its extent — what names it.
    const store = makeStuffAtPath(() => new Place(), '/world/t/store') as Place;
    store.setShortDescription('general store');
    vi.spyOn(Template, 'findByPath').mockImplementation((async (path: string) =>
      path === '/world/t/store' ? ({ path } as unknown as Template) : null) as never);
    room = makeStuff(() => new Place());
    actor = makeStuff(() => new TestActor());
    await ContainmentApi.move(actor as never, room as never);
    cat = makeStuffAtPath(() => new GridCatalogue(), GRID_CATALOGUE_PATH) as GridCatalogue;
    vi.spyOn(cat, 'ensureCompiled').mockResolvedValue(undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  async function analyze(subject: unknown, text: string): Promise<string> {
    const ctx: CommandContext = CommandApi.createCommandContext({
      commandGiver: actor as never,
      location: room as never,
      commandText: text,
      executionId: 't',
      commandId: 't',
      verb: 'analyze',
      command: stubCommand,
    });
    const reading = applyRowFrom(makeStuff(() => new GridReading()), `${ROWS}grid.yaml`);
    await driveAnalyze(
      reading,
      ctx,
      subject === null ? {} : { subject: { stuff: subject as never, raw: 'pole' } },
    );
    return said(actor);
  }

  it('⭐ on a pole: each source on the trace, cheapest first, and the rate now', async () => {
    const pole = makeStuff(() => new LineAccess());
    pole.nodeRef = 'terminus-main:crossing';
    pole.setShortDescription('pole');
    await ContainmentApi.move(pole as never, room as never);
    vi.spyOn(cat, 'traceFrom').mockResolvedValue({
      chain: [
        'terminus-main:bank',
        'terminus-main:square',
        'terminus-main:avenue',
        'terminus-main:crossing',
      ],
      firstCut: null,
      sources: [DAM, TIE],
    });
    vi.spyOn(cat, 'dispatchAt').mockResolvedValue(plan(180_000, 41_000, 0.15));

    const out = await analyze(pole, 'analyze grid pole');
    expect(out).toContain(
      [
        'The line runs clear back to its sources:',
        '  the aqueduct house, making 180 kW (it supplies first, at 0.03 zorkmids a kWh);',
        '  the up-country intertie, contracted for 250 kW and carrying none (0.08 zorkmids a kWh).',
        'The rate now is 0.15.',
        'the line: terminus-main:bank → terminus-main:square → terminus-main:avenue → terminus-main:crossing',
      ].join('\n'),
    );
  });

  it('⭐ bare, a dry week: the load, both sources carrying it, and the marginal rate', async () => {
    vi.spyOn(ParcelApi, 'powerOf').mockReturnValue({
      band: 'commercial',
      feeder: 'terminus-main:avenue',
      source: null,
      parcel: null,
      premises: '/world/t/store',
    });
    vi.spyOn(cat, 'energizedAtSync').mockReturnValue(true);
    vi.spyOn(cat, 'dispatchAt').mockResolvedValue(plan(30_000, 41_000, 0.2));

    const out = await analyze(null, 'analyze grid');
    expect(out).toContain('This is an electric locality.');
    expect(out).toContain(
      'The feeder is carrying 41 kW: 30 from the aqueduct house, 11 from the up-country intertie.',
    );
    expect(out).toContain('The rate now is 0.20, while the intertie is supplying.');
  });

  it('bare, the dam alone: the one-source form', async () => {
    vi.spyOn(ParcelApi, 'powerOf').mockReturnValue({
      band: 'commercial',
      feeder: 'terminus-main:avenue',
      source: null,
      parcel: null,
      premises: '/world/t/store',
    });
    vi.spyOn(cat, 'energizedAtSync').mockReturnValue(true);
    vi.spyOn(cat, 'dispatchAt').mockResolvedValue(plan(180_000, 41_000, 0.15));

    const out = await analyze(null, 'analyze grid');
    expect(out).toContain('The feeder is carrying 41 kW: 41 from the aqueduct house.');
    expect(out).toContain('The rate now is 0.15.');
    expect(out).not.toContain('while');
  });

  it('⭐ bare names the premises: a commercial premises on its node, and the line is live', async () => {
    vi.spyOn(ParcelApi, 'powerOf').mockReturnValue({
      band: 'commercial',
      feeder: 'terminus-main:avenue',
      source: null,
      parcel: null,
      premises: '/world/t/store',
    });
    vi.spyOn(cat, 'energizedAtSync').mockReturnValue(true);
    vi.spyOn(cat, 'dispatchAt').mockResolvedValue(plan(180_000, 41_000, 0.15));

    const out = await analyze(null, 'analyze grid');
    expect(out).toMatch(
      /\n(A|The) general store is a commercial premises on terminus-main:avenue, and the line is live\./,
    );
    expect(out).not.toContain('power band');
    expect(out).not.toContain('feeder node');
  });

  it('⭐ short by a lot: an unenrolled premises shed whole says so, and that it comes back', async () => {
    vi.spyOn(ParcelApi, 'powerOf').mockReturnValue({
      band: 'commercial',
      feeder: 'terminus-main:avenue',
      source: null,
      parcel: null,
      premises: '/world/t/store',
    });
    vi.spyOn(cat, 'energizedAtSync').mockReturnValue(true);
    const utility = makeStuff(() => new Utility());
    const p = plan(30_000, 0, 0.2, {
      tieW: 5_000,
      utility,
      premises: [
        { extent: '/world/t/store', loadW: 6_000, band: 'commercial' },
        { extent: '/world/t/works', loadW: 35_000, band: 'industrial' },
      ],
    });
    vi.spyOn(cat, 'dispatchAt').mockResolvedValue(p);

    const out = await analyze(null, 'analyze grid');
    expect(out).toContain(
      'This premises is shed: the feeder is carrying 35 kW against 41 kW asked of it.\nIt comes back when supply returns.',
    );
  });

  it('⭐ an enrolled premises with posted loads shed is partly shed', async () => {
    vi.spyOn(ParcelApi, 'powerOf').mockReturnValue({
      band: 'commercial',
      feeder: 'terminus-main:avenue',
      source: null,
      parcel: null,
      premises: '/world/t/store',
    });
    vi.spyOn(cat, 'energizedAtSync').mockReturnValue(true);
    const utility = makeStuff(() => new Utility());
    utility.setName('Terminus Power');
    const p = plan(30_000, 0, 0.2, {
      tieW: 10_000,
      utility,
      premises: [
        {
          extent: '/world/t/store',
          loadW: 0,
          lines: [
            { line: '/l/lights', drawW: 180 },
            { line: '/l/cold', drawW: 1_500 },
          ],
          ceilingW: 12_000,
          band: 'commercial',
          enrolled: true,
          order: ['/l/lights'],
        },
        { extent: "/world/t/works", loadW: 38_400, band: "industrial" },
      ],
    });
    vi.spyOn(cat, 'dispatchAt').mockResolvedValue(p);

    const out = await analyze(null, 'analyze grid');
    expect(out).toContain(
      'This premises is partly shed: Terminus Power has switched off its posted loads while the feeder is short.',
    );
  });
});
