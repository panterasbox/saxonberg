/**
 * The par manifest and the perception-scoped stock sheet — libations D7.
 *
 * Proves: par lines round-trip on the Business; the sheet counts only
 * what the viewer perceives — a bottle in a closed chest is not on it —
 * summing litres for `L`, kg by density for `kg`, and discrete goods (by
 * material tag or a named category) for `count`.
 *
 * ⚠ The VERB half — `house par` editing the sheet — moved to
 * `trade-shopkeeping` with the subcommand (trades-and-labor D4): a par
 * sheet is what a shopkeeper keeps. The line itself is a `Business`
 * field and stays here.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EmploymentApi } from '../../../../api/employment';
import { CategoryMeasure } from '../../../../lib/employment/CategoryMeasure';
import { BankingApi } from '../../../../api/banking';
import { ContainmentApi } from '../../../../api/containment';
import { StuffApi } from '../../../../api/stuff';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { CommandApi, type CommandContext } from '../../../../api/command';
import { CommandDefinition } from '../../../../lib/command/CommandDefinition';
import BusinessEntity from '../../Business';
import Chest from '../../../thing/Chest';
import Material from '../../../../lib/material/Material';
import { BulkableMixin } from '../../../../lib/bulk/Bulkable';
import { TangibleMixin } from '../../../../lib/material/Tangible';
import { EmployedMixin } from '../../../../lib/employment/Employed';
import { CommandGiverMixin } from '../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../lib/description/Named';
import { Idea } from '../../../../lib/stuff/Idea';
import Place from '../../../../lib/stuff/Place';
import { Quantity } from '../../../../lib/quantity';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../../../lib/security/__tests__/test-setup';

const BIZ = '/stuff/test/bar/business';
const DAVE = '/platform/agent/Avatar/dave';

class Keeper extends EmployedMixin(
  SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))),
) {
  static _mixinName = 'Keeper';
}
class Bottle extends BulkableMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'TestBottle';
}
class Lime extends TangibleMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'TestLime';
}
class Coupe extends ContainableMixin(NamedMixin(Idea)) {
  static _mixinName = 'TestCoupe';
  getCategory(): string {
    return 'coupe';
  }
}

function material(path: string, tags: string[], densityKgM3 = 1000): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(path.split('/').pop() ?? 'stuff');
    m.setKeywords(tags);
    m.setTags(tags);
    m.setDensity(Quantity.of(densityKgM3, 'kg/m³'));
    return m;
  }, path) as unknown as Material;
}

function bottle(m: Material, litres: number): Bottle {
  return makeStuff(() => {
    const b = new Bottle();
    b.setName('bottle');
    b.interiorBulk = true;
    b.setInteriorCapacity(Quantity.of(1, 'L'));
    b.setBulkMaterial('interior', m);
    b.setBulkAmount('interior', Quantity.of(litres, 'L'));
    return b;
  });
}

function seedBusiness(): BusinessEntity {
  const b = makeStuffAtPath(() => new BusinessEntity(), BIZ);
  b.proprietorPath = DAVE;
  b.banksAt = BankingApi.defaultCustodianBank();
  b.positions = [];
  b.operatingLocations = ['/stuff/test/bar/room'];
  return b;
}

function ctx(giver: Keeper, loc: Place, text: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: loc as never,
    commandText: text,
    executionId: 't',
    commandId: 't',
    verb: 'house',
    command: CommandDefinition.fromYaml(
      'verbs: [house]\ncontroller: NoopController\ndescription: stub\n',
      '<test>',
    ),
  });
}

function asActor<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, 'par.test', () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  });
}

describe('the par manifest (D7)', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it('par lines round-trip on the Business; setting replaces by category', () => {
    const biz = seedBusiness();
    biz.setParLine({ category: 'gin', level: 6, unit: 'L', supplier: '/x' });
    biz.setParLine({ category: 'lime', level: 24, unit: 'count' });
    biz.setParLine({ category: 'gin', level: 9, unit: 'L', minGrade: 'fine' });
    const lines = biz.getParLines();
    expect(lines.map((l) => l.category)).toEqual(['gin', 'lime']);
    expect(lines[0]!.level).toBe(9);
    expect(lines[0]!.minGrade).toBe('fine');
    expect(lines[0]!.serialize()).toEqual({ category: 'gin', level: 9, unit: 'L', minGrade: 'fine' });
    expect(biz.removeParLine('lime')).toBe(true);
    expect(biz.removeParLine('lime')).toBe(false);
    expect(biz.getParLines().length).toBe(1);
  });

  it('the sheet counts only what the viewer perceives: a closed chest hides its bottle', () => {
    const biz = seedBusiness();
    biz.setParLine({ category: 'gin', level: 3, unit: 'L' });
    biz.setParLine({ category: 'ice', level: 4, unit: 'kg' });
    biz.setParLine({ category: 'lime', level: 6, unit: 'count' });
    biz.setParLine({ category: 'coupe', level: 2, unit: 'count' });
    const gin = material('/stuff/test/material/gin', ['spirit', 'gin'], 940);
    const ice = material('/stuff/test/material/ice', ['ice'], 917);
    const limeFlesh = material('/stuff/test/material/lime', ['fruit', 'lime']);

    const loc = makeStuff(() => new Place());
    const tolla = makeStuffAtPath(() => new Keeper(), '/platform/agent/Avatar/tolla');
    ContainmentApi.move(tolla as never, loc as never);

    // On the rail: 0.75 L gin; in hand: 0.5 L gin.
    ContainmentApi.move(bottle(gin, 0.75) as never, loc as never);
    ContainmentApi.move(bottle(gin, 0.5) as never, tolla as never);
    // In a closed chest: 1 L gin — not on the sheet. Opened: it is.
    const chest = makeStuff(() => new Chest());
    chest.setOpen(false);
    ContainmentApi.move(chest as never, loc as never);
    ContainmentApi.move(bottle(gin, 1) as never, chest as never);
    // An ice bin: 2 L of ice ≈ 1.834 kg.
    ContainmentApi.move(bottle(ice, 2) as never, loc as never);
    // Two limes, one coupe.
    for (let i = 0; i < 2; i++) {
      const l = makeStuff(() => {
        const x = new Lime();
        x.setName('lime');
        x.setMaterial(limeFlesh);
        return x;
      });
      ContainmentApi.move(l as never, loc as never);
    }
    ContainmentApi.move(makeStuff(() => new Coupe()) as never, loc as never);

    const sheet = biz.stockSheetFor(tolla);
    const by = Object.fromEntries(sheet.map((s) => [s.line.category, s]));
    expect(by.gin?.onHand).toBe(1.25);
    expect(by.gin?.shortfall).toBe(1.75);
    expect(by.ice?.onHand).toBe(1.834);
    expect(by.lime?.onHand).toBe(2);
    expect(by.lime?.shortfall).toBe(4);
    expect(by.coupe?.onHand).toBe(1);

    chest.setOpen(true);
    const again = biz.stockSheetFor(tolla);
    expect(again.find((s) => s.line.category === 'gin')?.onHand).toBe(2.25);
  });

  it('⭐ a mixed shelf reads as line by line, item by item, and each good is read once', () => {
    let materials = 0;
    let amounts = 0;
    class Counted extends Bottle {
      override getBulkMaterial(a: 'interior' | 'surface'): Material | null {
        materials += 1;
        return super.getBulkMaterial(a);
      }
      override getBulkAmount(a: 'interior' | 'surface'): Quantity<'L'> {
        amounts += 1;
        return super.getBulkAmount(a);
      }
      getCategory(): string {
        return 'bottle';
      }
    }
    const biz = seedBusiness();
    const LINES: [string, number, 'L' | 'kg' | 'count'][] = [
      ['spirit', 9, 'L'], ['ice', 4, 'kg'], ['gin', 2, 'kg'], ['lime', 6, 'count'],
      ['fruit', 1, 'count'], ['coupe', 2, 'count'], ['bottle', 3, 'count'], ['rum', 2, 'L'], ['nothing', 5, 'count'],
    ];
    for (const [category, level, unit] of LINES) biz.setParLine({ category, level, unit });
    const gin = material('/stuff/test/material/gin', ['spirit', 'gin'], 940);
    const rum = material('/stuff/test/material/rum', ['spirit', 'rum'], 950);
    const ice = material('/stuff/test/material/ice', ['ice'], 917);
    const limeFlesh = material('/stuff/test/material/lime', ['fruit', 'lime']);
    const loc = makeStuff(() => new Place());
    const tolla = makeStuffAtPath(() => new Keeper(), '/platform/agent/Avatar/tolla');
    const goods: Stuff[] = [];
    const stand = (thing: unknown, where: unknown = loc): void => {
      ContainmentApi.move(thing as never, where as never);
      goods.push(thing as Stuff);
    };
    ContainmentApi.move(tolla as never, loc as never);
    const poured = (m: Material, litres: number): Counted => {
      const b = makeStuff(() => new Counted());
      b.setName('bottle');
      b.interiorBulk = true;
      b.setInteriorCapacity(Quantity.of(1, 'L'));
      b.setBulkMaterial('interior', m);
      b.setBulkAmount('interior', Quantity.of(litres, 'L'));
      return b;
    };
    // Whole, opened, a third left, the dregs, in hand, and a bin of ice.
    for (const litres of [1, 0.7, 0.333, 0.0004]) stand(poured(gin, litres));
    stand(poured(rum, 0.1));
    stand(poured(gin, 0.2), tolla);
    stand(poured(ice, 0.9));
    const dry = makeStuff(() => new Counted());
    dry.setName('bottle');
    dry.interiorBulk = true;
    stand(dry);
    const lime = makeStuff(() => new Lime());
    lime.setName('lime');
    lime.setMaterial(limeFlesh);
    stand(lime);
    stand(makeStuff(() => new Coupe()));
    const vessels = goods.filter((g) => g instanceof Counted).length;

    // The sheet as it was read before: every good, afresh, for every line. The
    // room is walked from her hands outward, so hers count first.
    const inOrder = [...goods.filter((g) => g === goods[5]), ...goods.filter((g) => g !== goods[5])];
    const before = biz.getParLines().map((line) => {
      let onHand = 0;
      for (const g of inOrder) onHand += CategoryMeasure.contribution(g, line.category, line.unit);
      onHand = Math.round(onHand * 1000) / 1000;
      return { line, onHand, shortfall: Math.max(0, line.level - onHand) };
    });
    const [readsBefore, amountsBefore] = [materials, amounts];
    materials = 0;
    amounts = 0;
    const sheet = biz.stockSheetFor(tolla);
    expect(sheet).toEqual(before);
    expect(sheet.map((l) => l.onHand)).toEqual(biz.getParLines().map((l) => ({
      gin: 2.099, spirit: 2.333, ice: 0.825, lime: 1, fruit: 1, coupe: 1, bottle: 8, rum: 0.1, nothing: 0,
    })[l.category]));
    const bulkLines = biz.getParLines().filter((l) => l.unit !== 'count').length;
    expect(readsBefore).toBe(vessels * bulkLines);
    expect(materials).toBe(vessels);
    expect(amounts).toBeLessThan(amountsBefore);
    expect(amounts).toBeLessThanOrEqual(vessels);
  });
});
