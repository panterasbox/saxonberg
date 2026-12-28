/**
 * ⭐ `arrange` (food-and-drink D62): every approved line, word for word, off the
 * shipped settings and the shipped refusals; whose things may be laid and whose
 * may not; and which setting a table gets when nobody says.
 */
import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ArrangeController from '../ArrangeController';
import Cutlery from '../../../../thing/Cutlery';
import Dish from '../../../../thing/Dish';
import Fitting from '../../../../thing/Fitting';
import Furniture from '../../../../thing/Furniture';
import Thing from '../../../../thing/Thing';
import Feeder from '../../../../thing/Feeder';
import Location from '../../../../../lib/place/Location';
import { PlaceSetting } from '../../../../../lib/craft/PlaceSetting';
import { Placements } from '../../../../../lib/spatial/Placement';
import { PricedOfferMixin } from '../../../../../lib/commerce/PricedOffer';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import Good from '../../../../../lib/stuff/Good';
import LawCatalogue from '../../../catalogue/LawCatalogue';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type { UtensilKind } from '../../../../../lib/bulk/Cutlery';
import type { ChattelOwner } from '../../../../../lib/chattel/ChattelRecord';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { ContainmentApi } from '../../../../../api/containment';
import { CraftingApi } from '../../../../../api/crafting';
import { MessageApi } from '../../../../../api/message';
import type { Mml } from '../../../../../api/mml';
import { StuffApi } from '../../../../../api/stuff';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Quantity } from '../../../../../lib/quantity';
import { typed } from '../../../../../lib/command/__tests__/typed-line';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installShapes } from '../../../../../lib/spatial/__tests__/size-fixture';
import { installFoodReasons, installPlaceSettings } from '../../../../../lib/craft/__tests__/place-setting-fixtures';
import { makeBody, type Body } from '../../../../../lib/slot/__tests__/carrying-fixture';

class Counter extends PricedOfferMixin(ContainerMixin(Good)) {}

let room: Location;
let me: Body;
let table: Fitting;
let self: string[];
let peers: string[];

const here = <T extends Stuff>(x: T, at: Stuff = room): T => {
  ContainmentApi.move(x as never, at as never);
  return x;
};
function dish(category: string): Dish {
  const d = makeStuff(() => new Dish());
  d.setShortDescription(category);
  d.setCategory(category);
  return d;
}
function utensil(kind: UtensilKind): Cutlery {
  const c = makeStuff(() => new Cutlery());
  c.setUtensilKind(kind);
  return c;
}
const some = <T extends Stuff>(n: number, make: () => T): T[] => Array.from({ length: n }, () => here(make()));
/** The makings of so many plain places. */
function plain(n: number): void {
  some(n, () => dish('plate'));
  some(n, () => utensil('fork'));
  some(n, () => utensil('table-knife'));
  some(n, () => dish('mug'));
}
function chair(): Furniture {
  const c = makeStuff(() => new Furniture());
  c.setStaticSlots([{ name: 'sit:1', accepts: 'SlottableMixin', capacity: 1, postures: ['sit'] }]);
  return c;
}
function owned(x: Stuff, owner: ChattelOwner): void {
  vi.spyOn(x as Dish, 'stampedOwner').mockReturnValue(owner);
}

/** What the arranger is told. */
async function arrange(places?: number, setting?: string, on: Stuff | null = table): Promise<string> {
  self = [];
  peers = [];
  const c: CommandContext = CommandApi.createCommandContext({
    commandGiver: me as never, location: room as never, commandText: 'arrange', executionId: 't', commandId: 't', verb: 'arrange',
    command: CommandDefinition.fromYaml('verbs: [arrange]\ncontroller: x\ndescription: d\n', '<test>'),
  });
  await TestHarnessApi.actAs(me, () =>
    makeStuff(() => new ArrangeController()).execute(
      { table: { stuff: on, raw: 'table' }, ...(places !== undefined ? { places } : {}), ...(setting ? { setting } : {}) } as never, c));
  const no = c.getNotes().find((n) => n.kind === 'refused') as { reason: string; facts?: Record<string, unknown> } | undefined;
  if (!no) return self.join(' ');
  expect(self).toEqual([]);
  expect(peers).toEqual([]);
  return (await CommandApi.wordReason(no.reason, no.facts ?? {}))!.line.toString().replaceAll('&quot;', '"').replaceAll('&apos;', "'");
}
const onIt = (): number => table.getPlaced(Placements.ON).length;

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  installShapes();
  installPlaceSettings();
  const settings = CraftingApi.placeSettings();
  vi.spyOn(settings, 'all').mockImplementation(async () => settings.resident());
  installFoodReasons();
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const chain = {
      topic: () => chain,
      toSelf: (m: Mml) => (self.push(m.toString()), chain),
      toPeers: (m: Mml) => (peers.push(m.toString()), chain),
      send: () => undefined,
    };
    return chain as never;
  });
  room = makeStuffAtPath(() => new Location(), '/test/arrange/place/hall');
  me = here(makeBody().me);
  table = makeStuff(() => new Fitting());
  table.setShortDescription('plain deal table');
  table.setKeywords(['table', 'deal']);
  table.setDimensions({ width: 1.2, depth: 0.75, height: 0.75 });
  here(table);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the lines', () => {
  it('⭐ for tea, two cups short', async () => {
    some(2, () => dish('mug'));
    some(4, () => utensil('spoon'));
    for (const s of some(4, () => makeStuffAtPath(() => new Feeder(), '/stuff/thing/vessel/saucer'))) s.setInteriorCapacity(Quantity.of(0.3, 'L'));
    expect(await arrange(4, 'tea')).toBe("You lay four places for tea. You're two cups short.");
    expect(peers).toHaveLength(1);
    expect(peers[0]).toMatch(/ lays the table\.$/);
    expect(onIt()).toBe(10);
  });

  it('everything there', async () => {
    plain(4);
    expect(await arrange(4)).toBe('You lay four places.');
    expect(await arrange(4)).toBe('The table is already laid.');
    expect(await arrange(2)).toBe('The table is already laid.');
  });

  it('no number: a place for each seat, and neither the bed nor the floor is one', async () => {
    plain(6);
    some(3, chair);
    const bed = here(makeStuff(() => new Furniture()));
    bed.setStaticSlots([{ name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['sit', 'lie'] }]);
    expect(await arrange()).toBe('You lay three places.');
    expect(onIt()).toBe(12);
  });

  it('no seats at all: one place; and more seats than edge: as many as fit', async () => {
    plain(8);
    expect(await arrange()).toBe('You lay one place.');
    some(8, chair);
    expect(await arrange()).toBe('You lay six places.');
  });

  it('nothing to lay it with, and nothing more to lay it with', async () => {
    expect(await arrange(2)).toBe("There's nothing here to lay it with.");
    here(utensil('fork'));
    expect(await arrange(2)).toBe("You lay two places. You're two plates, a fork, two knives and two cups short.");
    expect(await arrange(2)).toBe("There's nothing here to lay it with.");
  });

  it('a setting nobody has', async () => {
    expect(await arrange(4, 'banquet')).toBe('You don\'t know how to lay a table as "banquet". You know plain, bar, shared, hold and tea.');
  });

  it('not a surface', async () => {
    const lantern = here(makeStuff(() => new Thing()));
    lantern.setShortDescription('lantern');
    expect(await arrange(2, undefined, lantern)).toBe("You can't lay places on a lantern.");
    const seat = here(chair());
    seat.setShortDescription('chair');
    plain(1);
    expect(await arrange(1, undefined, seat)).toBe("You can't lay places on a chair.");
  });

  it('nothing by that name', async () => {
    expect(await arrange(2, undefined, null)).toBe("You don't see any 'table' here.");
  });

  it('more places than fit', async () => {
    plain(8);
    expect(await arrange(8)).toBe("There's room for six.");
    expect(onIt()).toBe(0);
  });
});

describe('⭐ laid is what stands on it', () => {
  it('take a fork off and it wants a fork; a dirty plate is no plate', async () => {
    plain(3);
    await arrange(2);
    const fork = table.getPlaced(Placements.ON).find((x) => x instanceof Cutlery && x.getUtensilKind() === 'fork')!;
    ContainmentApi.move(fork, null);
    (table.getPlaced(Placements.ON).find((x) => x instanceof Dish && x.getCategory() === 'plate') as Dish).markUsed();
    expect(await arrange(2)).toBe('You lay two places.');
    expect(onIt()).toBe(9);
  });

  it('bar is a plate apiece, shared one platter whoever comes, the hold a board and a mug', async () => {
    some(2, () => dish('plate'));
    some(2, () => dish('platter'));
    expect(await arrange(2, 'bar')).toBe('You lay two places.');
    expect(onIt()).toBe(2);
    expect(await arrange(2, 'shared')).toBe('You lay two places.');
    expect(onIt()).toBe(3);
    expect(await arrange(2, 'hold')).toBe("You lay two places. You're two mugs short.");
  });
});

describe('⭐⭐ whose things', () => {
  const ME = '/platform/agent/Avatar/me';
  const MINE = (): ChattelOwner => (vi.spyOn(me, 'getIdentityPath').mockReturnValue(ME), { kind: 'player', templatePath: ME });
  const THEIRS: ChattelOwner = { kind: 'player', templatePath: '/platform/agent/Avatar/wren' };
  const HOUSE: ChattelOwner = { kind: 'organization', templatePath: '/test/arrange/idea/house' };

  it('mine and nobody’s; never anybody else’s', async () => {
    const [a, b, c] = some(3, () => dish('plate')) as [Dish, Dish, Dish];
    owned(a, MINE());
    owned(b, THEIRS);
    expect(await arrange(3, 'bar')).toBe("You lay three places. You're a plate short.");
    expect(b.getPlacement()).toBeNull();
    expect(c.getPlacement()).not.toBeNull();
  });

  it('the house’s plates go on the house’s table, for anybody', async () => {
    owned(here(dish('plate')), HOUSE);
    expect(await arrange(1, 'bar')).toBe("There's nothing here to lay it with.");
    owned(table, HOUSE);
    expect(await arrange(1, 'bar')).toBe('You lay one place.');
  });

  it('⭐ one table is not laid by stripping its twin, but a shelf is there to be taken from', async () => {
    const twin = (): Fitting => here(makeStuffAtPath(() => new Fitting(), '/test/arrange/thing/cafe-table'));
    const [first, second, shelf] = [twin(), twin(), here(makeStuffAtPath(() => new Fitting(), '/test/arrange/thing/shelf'))];
    const [a, b] = some(2, () => dish('plate')) as [Dish, Dish];
    ContainmentApi.move(b as never, shelf as never, Placements.ON);
    ContainmentApi.move(a as never, first as never, Placements.ON);
    expect(await arrange(2, 'bar', second)).toBe("You lay two places. You're a plate short.");
    expect([a.getPlacement()?.host, b.getPlacement()?.host]).toEqual([first, second]);
  });

  it('not off a shop’s counter, nor out of anybody’s hands, my own included', async () => {
    const counter = here(makeStuff(() => new Counter()));
    here(dish('plate'), counter);
    const wren = here(makeBody().me);
    here(dish('plate'), wren);
    here(dish('plate'), me);
    expect(await arrange(1, 'bar')).toBe("There's nothing here to lay it with.");
  });
});

describe('⭐ which setting, when nobody says', () => {
  const house = (setting: string | null): void => {
    vi.spyOn(LawCatalogue.prototype, 'normAt').mockResolvedValue({ upkeep: null, staffWash: false, setting });
  };

  it('the house’s, else plain', async () => {
    plain(1);
    here(dish('platter'));
    house('shared');
    await arrange(1);
    expect(onIt()).toBe(1);
    expect(table.getPlaced(Placements.ON).some((x) => x instanceof Dish && x.getCategory() === 'platter')).toBe(true);
    house(null);
    expect(await arrange(1)).toBe('You lay one place.');
    expect(onIt()).toBe(5);
  });
});

describe('⭐ a shop window and an altar are rows', () => {
  it('any thing by its row, and hung as well as stood; no places, no occasion, no code', () => {
    const candle = '/test/arrange/thing/candle';
    const row = CraftingApi.placeSettings().parse(
      { shared: [{ piece: 'candle', kinds: [candle] }, { piece: 'candle', kinds: [candle] }, { piece: 'ribbon', kinds: ['trimming'], where: Placements.FROM }] },
      '/test/arrange/place-settings/altar',
    );
    expect(row).toBeInstanceOf(PlaceSetting);
    const altar = here(makeStuff(() => new Fitting()));
    altar.placements = [Placements.ON, Placements.FROM];
    some(3, () => makeStuffAtPath(() => new Good(), candle));
    const laid = TestHarnessApi.actAs(me, () => row.lay(altar, me));
    expect(laid).toMatchObject({ ok: true, short: [{ piece: 'ribbon', count: 1 }] });
    expect(altar.getPlaced(Placements.ON)).toHaveLength(2);
    // A table takes nothing hung from it.
    expect(TestHarnessApi.actAs(me, () => row.lay(table, me))).toMatchObject({ ok: false, reason: 'not-a-table' });
  });
});

describe('⭐⭐ which pieces first: the player says (R24)', () => {
  const VIEW = 'platform/content/platform/cmd/inventory/arrange.yaml';
  async function say(line: string): Promise<string> {
    self = [];
    const got = await typed(line, VIEW, me as unknown as Stuff, room);
    if (!got.ok) return got.why;
    await TestHarnessApi.actAs(me, () => makeStuff(() => new ArrangeController()).execute(got.model as never, got.ctx));
    const no = got.ctx.getNotes().find((n) => n.kind === 'refused') as { reason: string } | undefined;
    return no?.reason ?? self.join('|');
  }
  const silver = (): Cutlery => {
    const f = here(utensil('fork'));
    f.setShortDescription('silver fork');
    f.setKeywords(['fork', 'silver fork', 'silver']);
    return f;
  };
  const on = (x: Stuff): boolean => (x as Cutlery).getPlacement()?.host === table;
  beforeEach(() => table.setKeywords(['table']));

  it('the silver goes down before the plain forks that were found first', async () => {
    plain(2);
    const forks = [silver(), silver()];
    expect(await say('arrange table for 2 with silver')).toBe('You lay two places.');
    expect(forks.every(on)).toBe(true);
  });

  it('…and the rest is looked for as ever; any order; an ordinal, an id, or what is in hand', async () => {
    plain(2);
    const [a, b] = [silver(), silver()];
    expect(await say('arrange table with second silver for 2')).toBe('You lay two places.');
    expect([on(a!), on(b!)]).toEqual([false, true]);
    const c = here(silver(), me);
    some(1, () => dish('plate'));
    expect(await say(`arrange table for 3 with #${c.stuffId}`)).toMatch(/^You lay three places\./);
    expect(on(c)).toBe(true);
  });

  it('⛔ a named one that may not be used is refused, never swapped, and nothing moves', async () => {
    plain(2);
    const fork = silver();
    const lantern = here(makeStuff(() => new Thing()));
    lantern.setShortDescription('lantern');
    lantern.setKeywords(['lantern']);
    expect(await say('arrange table with florb')).toBe('none-in-reach');
    expect(await say('arrange table with silver, lantern')).toBe('not-taken');
    owned(fork, { kind: 'player', templatePath: '/platform/agent/Avatar/somebody-else' });
    expect(await say('arrange table with silver')).toBe('not-yours');
    vi.mocked(fork.stampedOwner).mockReturnValue(null);
    fork.markUsed();
    expect(await say('arrange table with silver')).toBe('piece-not-clean');
    expect(table.getPlaced()).toEqual([]);
  });
});
