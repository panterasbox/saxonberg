/**
 * What somebody with a burnt tongue is told (food-and-drink G9): the approved
 * line, in place of the taste, from all three verbs that put a thing in a
 * mouth, and the plain reading again once it has healed.
 */

import '../../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EatController from '../EatController';
import DrinkController from '../DrinkController';
import SipController from '../SipController';
import TasteController from '../../perception/TasteController';
import type { CommandController } from '../../../../../lib/command/CommandController';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { NamedMixin } from '../../../../../lib/description/Named';
import { Creature } from '../../../../../lib/creature/Creature';
import Place from '../../../../../lib/stuff/Place';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import SolidFood from '../../../material/SolidFood';
import BracingDrink from '../../../material/BracingDrink';
import Provision from '../../../../thing/Provision';
import Receptacle from '../../../../thing/Receptacle';
import { BulkableApi } from '../../../../../api/bulk';
import { CommandApi } from '../../../../../api/command';
import { ContainmentApi } from '../../../../../api/containment';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../api/worldclock';
import WorldClockRegistry from '../../../registry/WorldClockRegistry';
import { TemplatePaths } from '../../../../../lib/paths';
import { Quantity } from '../../../../../lib/quantity';
import { buildAllModalities } from '../../../../../lib/perception/modalities/__tests__/test-helpers';
import { installSensations, sensationPath } from '../../../../../lib/perception/__tests__/sensation-fixtures';
import { installV1QuantityTagTables } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath, seedKernelContentStore } from '../../../../../lib/security/__tests__/test-setup';
import { standShippedConditions } from '../../../../../lib/vitals/__tests__/conditions';

const heard: string[] = [];
class TestEater extends SensorMixin(CommandGiverMixin(NamedMixin(Creature))) {
  static _mixinName = 'TestEater';
  public override palateSpread(): number {
    return 0;
  }
  protected override handleMessage(msg: unknown): void {
    heard.push((msg as { body: string }).body.replace(/<[^>]*>/g, ''));
  }
}

const SORE = 'Your tongue is too sore to taste much.';
let now = 5000;
let loc: Stuff;
let eater: TestEater;
let loaf: Provision;
let cup: Receptacle;

async function run(controller: CommandController, target: Stuff): Promise<string> {
  heard.length = 0;
  const context = CommandApi.createCommandContext({
    commandGiver: eater as never,
    location: loc as never,
    commandText: 'x',
    executionId: 't',
    commandId: 't',
    verb: 'x',
    command: CommandDefinition.fromYaml('verbs: [x]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
  });
  await TestHarnessApi.actAs(eater, () => controller.execute({ target: { stuff: target, raw: 'x' }, amount: '100ml' } as never, context));
  return heard.join(' ');
}

/** The dish a cup of it is. */
const SODA = 'dish:/stuff/idea/material/_test/soda';

beforeEach(async () => {
  seedKernelContentStore();
  installV1QuantityTagTables();
  buildAllModalities();
  installSensations();
  await standShippedConditions();
  makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  now = 5000;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
  const bread = makeStuffAtPath(() => new SolidFood(), '/stuff/idea/material/_test/bread');
  bread.setName('bread');
  bread.setDensity(Quantity.of(1000, 'kg/m³'));
  bread.setTastes([{ type: 'sweet', amount: 60 }]);
  const soda = makeStuffAtPath(() => new BracingDrink(), '/stuff/idea/material/_test/soda');
  soda.setName('soda');
  soda.setDensity(Quantity.of(1000, 'kg/m³'));
  soda.setTastes([{ type: 'sweet', amount: 60 }]);
  await soda.setSensations([{ type: sensationPath('fizz'), amount: 7 }]);
  loc = makeStuff(() => new Place()) as unknown as Stuff;
  eater = makeStuff(() => new TestEater());
  ContainmentApi.move(eater as never, loc as never);
  loaf = makeStuff(() => new Provision());
  loaf.setMaterial(bread);
  loaf.setMass(Quantity.of(2, 'kg'));
  ContainmentApi.move(loaf as never, loc as never);
  cup = makeStuff(() => new Receptacle());
  (cup as unknown as { interiorBulk: boolean }).interiorBulk = true;
  cup.setInteriorCapacity(Quantity.of(1, 'L'));
  const slot = BulkableApi.slotFor(cup, undefined)!;
  slot.setMaterial(soda);
  slot.setAmount(Quantity.of(0.9, 'L'));
  ContainmentApi.move(cup as never, loc as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a burnt tongue', () => {
  it('⭐ says the one line from taste, eat and drink, and nothing of the taste', async () => {
    const hot = vi.spyOn(loaf, 'getTemperature').mockReturnValue(Quantity.of(360, 'K'));
    expect(eater.scaldTongue(loaf)).toBe(true);
    hot.mockRestore();
    expect(await run(makeStuff(() => new TasteController()), loaf)).toMatch(new RegExp(`^You take a small bite of .*\\. ${SORE}$`));
    expect(await run(makeStuff(() => new TasteController()), cup)).toMatch(new RegExp(`^You take a small sip from .*\\. ${SORE}$`));
    expect(await run(makeStuff(() => new EatController()), loaf)).toMatch(new RegExp(`with your fingers\\. ${SORE}$`));
    expect(await run(makeStuff(() => new DrinkController()), cup)).toMatch(new RegExp(`^You drink .*\\. ${SORE}$`));
    expect(eater.getExposures()).toEqual({});
  });

  it('…and the taste again when it has healed', async () => {
    vi.spyOn(loaf, 'getTemperature').mockReturnValue(Quantity.of(360, 'K'));
    eater.scaldTongue(loaf);
    now += 31 * 60;
    expect(await run(makeStuff(() => new TasteController()), cup)).toContain('It tastes clearly sweet and fizzy.');
    expect(await run(makeStuff(() => new DrinkController()), cup)).toContain('It goes down well.');
    expect(Object.keys(eater.getExposures()).sort()).toEqual([SODA, 'sensation:fizz', 'sweet']);
  });
});

describe('a sip', () => {
  it('⭐ leaves a made drink begun, so no recipe takes it for stock, and teaches the tongue', async () => {
    const slot = BulkableApi.slotFor(cup, undefined)!;
    slot.setPayload({ maker: '/platform/agent/Avatar/somebody', appearance: 'a pale soda, fizzing' });
    expect(await run(makeStuff(() => new SipController()), cup)).toBe('You take a sip of the pale soda, fizzing.');
    expect(slot.getPayload()?.startedOn).toBe(true);
    expect(Object.keys(eater.getExposures()).sort()).toEqual([SODA, 'sensation:fizz', 'sweet']);
  });
});
