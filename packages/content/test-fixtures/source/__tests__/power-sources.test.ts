/**
 * Terminus's power sources (power-utility W1) — ⭐ **a city holds its own
 * feeders, and every source answers `analyze power`.**
 *
 * The claims:
 *  - Terminus's two feeder rows are Terminus's (under `/world/terminus`),
 *    keys and nodes unchanged, the main naming the aqueduct house among its
 *    `sources` and the spur naming none; the commons carries no feeder;
 *  - `analyze power` on an intertie reads the requirements' transcript
 *    through the water pack's reading — which has never heard of the energy
 *    pack, and reads the tie because it is a kernel `PowerSource`.
 *
 * The intertie here is a unit fixture: the goods yards' row is the content
 * wave's.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import type { CommandContext } from '@saxonberg/server/mud/api/command';
import { CommandDefinition } from '@saxonberg/server/mud/lib/command/CommandDefinition';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { CommandGiverMixin } from '@saxonberg/server/mud/lib/command/CommandGiver';
import { SensorMixin } from '@saxonberg/server/mud/lib/message/Sensor';
import { ContainerMixin } from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { driveAnalyze } from '@saxonberg/server/mud/platform/idea/reading/__tests__/drive';
import { applyRowFrom } from '@saxonberg/server/mud/platform/idea/reading/__tests__/row';
import PowerReading from '@saxonberg/content-water/source/idea/reading/PowerReading';
import Intertie from '@saxonberg/content-energy/source/thing/Intertie';

const content = (pack: string, rel: string): string =>
  fileURLToPath(new URL(`../../../${pack}/content/${rel}`, import.meta.url));

const rowAt = (pack: string, rel: string): Record<string, unknown> =>
  YAML.parse(readFileSync(content(pack, rel), 'utf8')) as Record<string, unknown>;

describe('⭐ a city holds its own feeders', () => {
  it('the main and the spur are Terminus rows, keys and nodes unchanged', () => {
    const main = rowAt('test-fixtures', 'world/terminus/idea/grid/terminus-main.yaml');
    const spur = rowAt('test-fixtures', 'world/terminus/idea/grid/terminus-mayfield.yaml');
    expect(main.class).toBe('/system/energy/idea/Feeder');
    expect(spur.class).toBe('/system/energy/idea/Feeder');
    const m = main.data as Record<string, unknown>;
    const s = spur.data as Record<string, unknown>;
    expect(m.key).toBe('terminus-main');
    // ⭐ The dam, then the up-country intertie (D23): it carries only what
    // the house cannot make.
    expect(m.sources).toEqual([
      '/world/terminus/city/wharfside/thing/aqueduct-house',
      '/world/terminus/city/goods-yards/thing/intertie',
    ]);
    expect((m.nodes as Array<{ name: string }>).map((n) => n.name)).toEqual([
      'bank',
      'square',
      'avenue',
      'crossing',
    ]);
    expect(s.key).toBe('terminus-mayfield');
    expect(s.branchesFrom).toBe('terminus-main:avenue');
    expect(s.sources).toBeUndefined();
  });

  it('⭐ the up-country intertie stands in the goods yards: 250 kW at 0.08 (D23)', () => {
    const tie = rowAt('test-fixtures', 'world/terminus/city/goods-yards/thing/intertie.yaml');
    expect(tie.class).toBe('/system/energy/thing/Intertie');
    const d = tie.data as Record<string, unknown>;
    expect(d.contractedW).toBe(250_000);
    expect(d.importPrice).toBe(0.08);
    expect(d.keywords).toContain('intertie');
    const yard = rowAt('test-fixtures', 'world/terminus/city/goods-yards/yard.yaml');
    expect((yard.data as { props: string[] }).props).toContain(
      '/world/terminus/city/goods-yards/thing/intertie',
    );
  });

  it('⭐ Terminus Power serves the main, a moving rate with a margin of 0.12', () => {
    const power = rowAt('test-fixtures', 'world/terminus/idea/grid/terminus-power.yaml');
    expect(power.class).toBe('/system/energy/idea/Utility');
    const d = power.data as Record<string, unknown>;
    expect(d.name).toBe('Terminus Power');
    expect(d.pricing).toBeUndefined(); // moving is the class's default
    expect(d.margin).toBe(0.12);
    expect(d.feeders).toEqual(['terminus-main']);
    expect(d.banksAt).toBe('goodkin');
  });

  it('the commons carries no feeder any more', () => {
    expect(existsSync(content('test-fixtures', 'stuff/idea/Feeder'))).toBe(false);
  });
});

class TestActor extends CommandGiverMixin(
  SensorMixin(ContainerMixin(ContainableMixin(Idea))),
) {
  static _mixinName = 'TestActorPowerSources';
  lines: string[] = [];
  protected handleMessage(msg: unknown): void {
    this.lines.push(JSON.stringify(msg));
  }
  protected handleEnvelope(): void {}
}

const READING_ROWS = fileURLToPath(
  new URL('../../../water/content/system/water/idea/reading/', import.meta.url),
);

const stubCommand = CommandDefinition.fromYaml(
  'verbs: [analyze]\ncontroller: x\ndescription: d\n',
  '<test>',
);

describe('⭐ analyze power on an intertie', () => {
  let actor: TestActor;
  let room: Place;

  beforeEach(async () => {
    WorldClockApi._resetForTesting();
    room = makeStuff(() => new Place());
    actor = makeStuff(() => new TestActor());
    await ContainmentApi.move(actor as never, room as never);
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('reads the contract, what it carries and the import price', async () => {
    const tie = makeStuff(() => {
      const t = new Intertie();
      t.setShortDescription('up-country intertie');
      t.setRegister('definite');
      t.setContractedW(250_000);
      t.setImportPrice(0.08);
      return t;
    }) as Intertie;
    await ContainmentApi.move(tie as never, room as never);

    const ctx: CommandContext = CommandApi.createCommandContext({
      commandGiver: actor as never,
      location: room as never,
      commandText: 'analyze power intertie',
      executionId: 't',
      commandId: 't',
      verb: 'analyze',
      command: stubCommand,
    });
    const reading = applyRowFrom(
      makeStuff(() => new PowerReading()),
      `${READING_ROWS}power.yaml`,
    );
    await driveAnalyze(reading, ctx, { subject: { stuff: tie, raw: 'intertie' } });

    const said = actor.lines.join('\n');
    expect(said).toContain(
      'The up-country intertie: contracted for 250 kW, carrying 0 kW now.',
    );
    expect(said).toContain(
      'Power through it is bought at 0.08 zorkmids a kWh, and the money leaves the realm.',
    );
  });
});
