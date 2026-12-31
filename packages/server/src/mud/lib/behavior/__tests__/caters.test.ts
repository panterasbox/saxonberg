/**
 * `caters` — the cook's rounds: a room with somebody
 * in it and no pie is owed the next in turn; an empty room never; the restroom
 * first; and with nothing to bake with, nothing happens and nothing is said.
 * The baking itself is `CraftingApi`'s: here it answers what a kitchen would.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as caters } from '../caters';
import type { BrainContext } from '../brain';
import type { Stuff } from '../../stuff/Stuff';
import { Idea } from '../../stuff/Idea';
import Location from '../../place/Location';
import { Warren, type Attachment } from '../../place/Warren';
import { Creature } from '../../creature/Creature';
import { Commons } from '../../cleanliness/Commons';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import type { Exitable } from '../../boundary/Exitable';
import Crop from '../../../platform/thing/Crop';
import Fitting from '../../../platform/thing/Fitting';
import KitchenBin from '../../../platform/thing/KitchenBin';
import Receptacle from '../../../platform/thing/Receptacle';
import Material from '../../material/Material';
import PortionedFood from '../../../platform/thing/PortionedFood';
import { ContainmentApi } from '../../../api/containment';
import { CraftingApi } from '../../../api/crafting';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { TestHarnessApi } from '../../../api/test-harness';
import { WorldClockApi } from '../../../api/worldclock';
import { Grade } from '../../craft/Grade';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

const KITCHEN = '/test/caters/kitchen';
const BAR = '/test/caters/bar';
const RESTROOM = '/test/caters/restroom';
const WARREN = '/test/caters/warren';
const TABLE = '/test/caters/table';
const BIN = '/test/caters/bin';
const COUNTER = '/test/caters/counter';
const COOK = '/test/caters/stew';
const DAY = 86_400;

class Room extends Location {
  static _mixinName = 'CatersTestRoom';
  public ways = new Map<string, Stuff>();
  public override getExits(): ReturnType<Exitable['getExits']> {
    return new Map(
      [...this.ways].map(([way, to]) => [way, { isBlocked: () => true, peekDestination: () => to, getDestinationTemplatePath: () => to.getTemplatePath() }]),
    ) as never;
  }
}
class Rooms extends Warren {
  public rooms: Room[] = [];
  public override getMembers(): never[] {
    return this.rooms as never[];
  }
  public override isCurrentHost(room: never): boolean {
    return room === this.rooms[0];
  }
  protected async createMember(): Promise<never> {
    throw new Error('not here');
  }
  public async admitArrival(): Promise<void> {}
  protected attachmentFor(): Attachment {
    return { direction: 'east' };
  }
  protected async reconcile(): Promise<void> {}
  protected async wireHostFixtures(): Promise<void> {}
  protected async unwireHostFixtures(): Promise<void> {}
  protected occupantsOf(): never[] {
    return [];
  }
}
/** He types what a player would: `get` is the one verb a pie needs. */
class Cook extends CommandGiverMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = 'CatersTestCook';
  public typed: string[] = [];
  public override async executeCommand(line: string): Promise<never> {
    this.typed.push(line);
    if (line.startsWith('cook')) cookPie(line);
    onTyped(line);
    const id = /^get #(.+)$/.exec(line)?.[1];
    const thing = id ? (this.getContainer() as unknown as Room).getContents().find((t) => t.stuffId === id) : undefined;
    if (thing) ContainmentApi.move(thing as never, this as never);
    return undefined as never;
  }
}
class Person extends Creature {}

let kitchen: Room;
let bar: Room;
let restroom: Room;
let warren: Rooms;
let stew: Cook;
let clock: number;
let walked: string[];
let made: string[];
let pantry: boolean;
/** What a line does to the kitchen, when a test says. */
let onTyped: (line: string) => void;

function at<T extends Stuff>(thing: T, path: string, where?: Stuff): T {
  stampTemplatePathForTest(thing, path);
  if (where) ContainmentApi.move(thing as never, where as never);
  return thing;
}
/** A lounge room with its table, off the first one (`east`, `south`), the first off the bar. */
function openRoom(): Room {
  const room = makeStuff(() => new Room());
  at(makeStuff(() => new Fitting()), TABLE, room);
  const first = warren.rooms[0];
  if (first) {
    const way = ['east', 'south'][warren.rooms.length - 1]!;
    first.ways.set(way, room);
    room.ways.set('back', first);
  } else {
    bar.ways.set('south', room);
    room.ways.set('north', bar);
    room.ways.set('down', restroom);
    restroom.ways.set('up', room);
  }
  warren.rooms.push(room);
  return room;
}
function enter(room: Room): Person {
  const who = makeStuff(() => new Person());
  ContainmentApi.move(who as never, room as never);
  return who;
}
const pies = (room: Stuff): PortionedFood[] =>
  (room as Room).getContents().filter((t): t is never => t instanceof PortionedFood) as PortionedFood[];
const names = (room: Stuff): string[] => pies(room).map((p) => p.getShortDescription());

function ctx(state: Record<string, unknown> = {}): BrainContext {
  return {
    host: stew as unknown as Stuff,
    config: {
      kitchen: KITCHEN,
      counter: COUNTER,
      bin: BIN,
      store: '/test/caters/shelf',
      bar: BAR,
      serves: WARREN,
      setsOn: TABLE,
      dishes: [
        { recipe: '/r/pizza', by: 'cook pizza' },
        { recipe: '/r/pizza', by: 'cook pizza with olives' },
        { recipe: '/r/white-pizza', by: 'cook white-pizza' },
      ],
      prepares: [],
      pantry: { flour: 0.6 },
      first: [RESTROOM],
      patienceS: 3600,
      retryS: 1800,
      staleAfterS: DAY,
      lines: { serves: 'sets {{ dish }} down on {{ table }}. "Mind. It is hot."' },
    },
    state,
    trigger: { source: 'candidate', raw: 'candidate' },
    say: vi.fn(),
    emote: vi.fn(async () => undefined),
    emoteFree: vi.fn(),
    go: vi.fn(async (way: string) => {
      const here = stew.getContainer() as unknown as Room;
      const to = here.ways.get(way);
      if (!to) return false;
      walked.push(way);
      ContainmentApi.move(stew as never, to as never);
      return true;
    }),
    goTo: vi.fn(async () => true),
    knows: () => true,
  };
}
/** What the kitchen's verb does: the pie in his hands, or nothing at all. */
function cookPie(line: string): void {
  if (!pantry) return;
  made.push(line);
  const [, id, , topping] = line.split(' ') as [string, string, string?, string?];
  const pie = makeStuff(() => new PortionedFood());
  pie.setPortions(8);
  pie.setPortionNoun('slice');
  pie.setMass(Quantity.of(0.8, 'kg'));
  pie.setShortDescription(`${id === 'pizza' ? 'red pizza' : 'white pizza'}${topping ? ` with ${topping}` : ''}`);
  pie.stamp({ maker: COOK, grade: Grade.of('fair'), recipe: id, craftedAt: clock } as never);
  ContainmentApi.move(pie as never, stew as never);
}
/** One beat: what the arbiter does with this brain alone. */
async function beat(c: BrainContext): Promise<string> {
  const { band } = await caters.urgency(c);
  if (band !== 'idle') await TestHarnessApi.actAs(c.host as never, () => caters.act(c));
  return band;
}

beforeEach(() => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  clock = 1_000_000;
  walked = [];
  made = [];
  pantry = true;
  onTyped = () => undefined;
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(clock, 's'));
  kitchen = at(makeStuff(() => new Room()), KITCHEN);
  bar = at(makeStuff(() => new Room()), BAR);
  restroom = at(makeStuff(() => new Room()), RESTROOM);
  kitchen.ways.set('west', bar);
  bar.ways.set('east', kitchen);
  at(makeStuff(() => new Fitting()), COUNTER, kitchen);
  at(makeStuff(() => new KitchenBin()), BIN, kitchen);
  warren = at(makeStuff(() => new Rooms()), WARREN);
  stew = makeStuff(() => new Cook());
  stampTemplatePathForTest(stew, COOK);
  ContainmentApi.move(stew as never, bar as never);
  vi.spyOn(MixinApi, 'isDining').mockImplementation(((o: unknown) => o instanceof Person) as never);
  vi.spyOn(Commons.prototype, 'past').mockResolvedValue([]);
  vi.spyOn(CraftingApi, 'recipes').mockReturnValue({
    getRecipeAt: (path: string) => ({ getRecipeId: () => path.split('/').pop()! }),
  } as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('caters', () => {
  it('⭐ a room with somebody in it and no pie is brought one, walked in, and told so', async () => {
    const lounge = openRoom();
    enter(lounge);
    const c = ctx();
    expect(await beat(c)).toBe('pressing');
    expect(names(lounge)).toEqual(['red pizza']);
    expect(pies(lounge)[0]!.getPlacement()?.host.getTemplatePath()).toBe(TABLE);
    // Every step of it was a way somebody could have watched him take.
    expect(walked).toEqual(['east', 'west', 'south']);
    expect(c.emoteFree).toHaveBeenCalledWith(expect.stringMatching(/^sets a red pizza down on .+\. "Mind\. It is hot\."$/));
    // …and with that one standing there, nothing more is owed.
    expect(await beat(c)).toBe('idle');
  });

  it('never an empty room', async () => {
    openRoom();
    expect(await beat(ctx())).toBe('idle');
    expect(made).toEqual([]);
  });

  it('a body that cannot eat is owed nothing', async () => {
    const lounge = openRoom();
    vi.spyOn(enter(lounge), 'isMadeBody').mockReturnValue(true);
    expect(await beat(ctx())).toBe('idle');
  });

  it('⭐ red, red with olives, white, and red again', async () => {
    const lounge = openRoom();
    enter(lounge);
    const c = ctx();
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      await beat(c);
      seen.push(...names(lounge));
      await StuffApi.destruct(pies(lounge)[0]!);
    }
    expect(seen).toEqual(['red pizza', 'red pizza with olives', 'white pizza', 'red pizza']);
  });

  it('⭐ one he has not the makings of is passed over for the next he has, and keeps no claim on the turn', async () => {
    const lounge = openRoom();
    enter(lounge);
    const c = ctx();
    const seen: string[] = [];
    let short = '';
    vi.spyOn(stew, 'executeCommand').mockImplementation(async (line) => {
      stew.typed.push(line);
      if (line.startsWith('cook') && line !== short) cookPie(line);
      return undefined as never;
    });
    for (short of ['', '', 'cook white-pizza', 'cook white-pizza', '', '']) {
      await beat(c);
      seen.push(...names(lounge));
      for (const pie of pies(lounge)) await StuffApi.destruct(pie);
    }
    // No white in the third place; its turn comes round again, and by then there is garlic.
    expect(seen).toEqual(['red pizza', 'red pizza with olives', 'red pizza', 'red pizza with olives', 'white pizza', 'red pizza']);
    expect(c.emoteFree).toHaveBeenCalledTimes(6);
  });

  describe('⭐ what has turned on the house’s shelf', () => {
    let shelf: Fitting;
    let garlic: Material;
    beforeEach(() => {
      shelf = at(makeStuff(() => new Fitting()), '/test/caters/shelf', bar);
      garlic = makeStuffAtPath(() => {
        const m = new Material();
        m.setName('garlic');
        m.setTags(['garlic', 'food']);
        return m;
      }, '/test/caters/garlic');
      vi.spyOn(KitchenBin.prototype, 'takeRefuse').mockImplementation(async (thing) => {
        await StuffApi.destruct(thing);
        return { ok: true, name: 'garlic' };
      });
    });
    const head = (band: string): Crop => {
      const it = makeStuff(() => new Crop());
      it.setMaterial(garlic);
      it.setMass(Quantity.of(0.06, 'kg'));
      vi.spyOn(it, 'getFreshnessBand').mockReturnValue(band as never);
      ContainmentApi.move(it as never, shelf as never);
      return it;
    };
    const wantsGarlic = (): BrainContext => {
      const lounge = openRoom();
      enter(lounge);
      const c = ctx();
      c.config.pantry = { garlic: 0.02 };
      // The trade bakes with whatever is there, turned or not.
      vi.spyOn(stew, 'executeCommand').mockImplementation(async (line) => {
        stew.typed.push(line);
        if (line.startsWith('cook') && kitchen.getContents().some((t) => t instanceof Crop)) cookPie(line);
        return undefined as never;
      });
      return c;
    };

    it('is never baked with: it goes in the bin, so the house sees it is short', async () => {
      const off = head('tainted');
      await beat(wantsGarlic());
      expect(made).toEqual([]);
      expect(off.isDestroyed()).toBe(true);
      expect(shelf.getPlaced()).toHaveLength(0);
    });

    it('⭐ with more to fetch than he has hands, goes again until it is all off the shelf', async () => {
      const off = [head('rotten'), head('rotten')];
      const good = head('fresh');
      const c = wantsGarlic();
      vi.spyOn(MixinApi, 'isCarrying').mockImplementation(((o: unknown) => o === stew) as never);
      // One thing at a time, and it is the other hand's turn next.
      (stew as unknown as { wouldSetDown: () => unknown }).wouldSetDown = () => (stew.getContents().length > 0 ? 'full' : null);
      await beat(c);
      expect(off.map((t) => t.isDestroyed())).toEqual([true, true]);
      expect(good.isDestroyed()).toBe(false);
      expect(made).toEqual(['cook pizza']);
    });

    it('does not hide a good one behind it', async () => {
      const off = head('rotten');
      const good = head('fresh');
      await beat(wantsGarlic());
      expect(made).toEqual(['cook pizza']);
      expect([off.isDestroyed(), good.isDestroyed()]).toEqual([true, false]);
    });
  });

  it('two rooms at once: one pie each, the first room first, and none for the empty one', async () => {
    const [first, second, empty] = [openRoom(), openRoom(), openRoom()];
    enter(first);
    enter(second);
    const c = ctx();
    await beat(c);
    expect([names(first), names(second)]).toEqual([['red pizza'], []]);
    await beat(c);
    expect([names(first), names(second), names(empty)]).toEqual([['red pizza'], ['red pizza with olives'], []]);
    expect(await beat(c)).toBe('idle');
  });

  it('⭐ the restroom first, and not for ever', async () => {
    const lounge = openRoom();
    enter(lounge);
    const past = vi.spyOn(Commons.prototype, 'past').mockResolvedValue([restroom] as never);
    const c = ctx();
    expect(await beat(c)).toBe('idle');
    clock += 3000;
    expect(await beat(c)).toBe('idle');
    // A stain nobody can lift does not starve the lounge.
    clock += 700;
    expect(await beat(c)).toBe('pressing');
    expect(names(lounge)).toEqual(['red pizza']);
    // Clean again: no standing aside at all.
    await StuffApi.destruct(pies(lounge)[0]!);
    past.mockResolvedValue([]);
    expect(await beat(c)).toBe('pressing');
  });

  it('a pie already in hand goes out before anything, the restroom too', async () => {
    const lounge = openRoom();
    enter(lounge);
    cookPie('cook pizza');
    vi.spyOn(Commons.prototype, 'past').mockResolvedValue([restroom] as never);
    expect(await beat(ctx())).toBe('critical');
    expect(names(lounge)).toEqual(['red pizza']);
    expect(made).toHaveLength(1);
  });

  it('⛔ made of somebody’s tomatoes it is theirs: left in the kitchen, and never set out for his other seat to carry off', async () => {
    const lounge = openRoom();
    enter(lounge);
    cookPie('cook pizza');
    const theirs = pies(stew)[0]!;
    vi.spyOn(theirs, 'stampedOwner').mockReturnValue({ kind: 'player', templatePath: '/test/somebody' });
    const c = ctx();
    await beat(c);
    expect([names(lounge), pies(kitchen)]).toEqual([[], [theirs]]);
    // The room is still owed one, and gets one of the house's own.
    await beat(c);
    expect(names(lounge)).toHaveLength(1);
    expect(pies(lounge)).not.toContain(theirs);
  });

  it('nobody left to eat it: back to the kitchen counter, and it goes out when somebody is', async () => {
    const lounge = openRoom();
    const c = ctx();
    cookPie('cook pizza');
    const setOut = vi.spyOn(PortionedFood.prototype, 'setOutBy');
    await beat(c);
    expect(names(kitchen)).toEqual(['red pizza']);
    // ⭐ Set down, it is nobody's: asked by the cook who set it down.
    expect(setOut).toHaveBeenCalledWith(stew);
    enter(lounge);
    await beat(c);
    expect(names(lounge)).toEqual(['red pizza']);
    expect(made).toHaveLength(1);
  });

  it('⭐ out of flour: no pie, no word, and he looks again later', async () => {
    const lounge = openRoom();
    enter(lounge);
    pantry = false;
    const c = ctx();
    await beat(c);
    expect(names(lounge)).toEqual([]);
    expect(c.emoteFree).not.toHaveBeenCalled();
    expect(c.say).not.toHaveBeenCalled();
    // Not every beat: the bar's delivery is what changes it.
    expect(await beat(c)).toBe('idle');
    pantry = true;
    clock += 1801;
    await beat(c);
    expect(names(lounge)).toEqual(['red pizza']);
  });

  it('⭐ short of dough he makes it first, tips out what is too little for a pie, and leavens the new', async () => {
    const lounge = openRoom();
    enter(lounge);
    const stuff = (tag: string): Material =>
      makeStuffAtPath(() => {
        const m = new Material();
        m.setName(tag);
        m.setTags([tag]);
        return m;
      }, `/test/caters/${tag}`);
    const holding = (tag: string, litres: number): Receptacle => {
      const v = makeStuff(() => new Receptacle());
      v.setInteriorCapacity(Quantity.of(5, 'L'));
      ContainmentApi.move(v as never, kitchen as never);
      v.setBulkMaterial('interior', stuff(tag));
      v.setBulkAmount('interior', Quantity.of(litres, 'L'));
      return v;
    };
    const trough = holding('dough', 0.1);
    const crock = holding('levain', 0.4);
    pantry = false;
    onTyped = (line) => {
      if (line === `pour #${trough.stuffId} into #${kitchen.getContents().find((t) => t.getTemplatePath() === BIN)!.stuffId}`) {
        trough.setBulkAmount('interior', Quantity.of(0, 'L'));
      }
      if (line !== 'bake dough' || !trough.isBulkEmpty('interior')) return;
      trough.setBulkAmount('interior', Quantity.of(1.6, 'L'));
      pantry = true;
    };
    const c = ctx();
    c.config.prepares = [{ want: 'dough', by: 'bake dough', litres: 0.4 }];
    c.config.leaven = { into: 'dough', from: 'levain', amount: '20ml' };
    await beat(c);
    expect(stew.typed).toContain(`pour #${crock.stuffId} into #${trough.stuffId} --amount 20ml`);
    expect(names(lounge)).toEqual(['red pizza']);
  });

  it('⭐ a pie nobody ate is carried off to the bin, and somebody else’s is let alone', async () => {
    const lounge = openRoom();
    const c = ctx();
    enter(lounge);
    await beat(c);
    const mine = pies(lounge)[0]!;
    clock += DAY + 1;
    expect(await beat(c)).toBe('pressing');
    // Picked up as anybody picks a thing up.
    expect(stew.typed).toContain(`get #${mine.stuffId}`);
    expect(mine.isDestroyed()).toBe(false);
    // The bin takes food only by what it is made of, and this one is made of nothing.
    expect(names(kitchen)).toEqual(['red pizza']);
    mine.stamp({ maker: '/test/somebody', grade: Grade.of('fair'), recipe: 'pizza', craftedAt: 0 } as never);
    ContainmentApi.move(mine as never, lounge as never);
    expect(await beat(c)).toBe('idle');
  });

  describe('⛔ a pie he did not make', () => {
    beforeEach(() => {
      vi.spyOn(KitchenBin.prototype, 'takeRefuse').mockImplementation(async (thing) => {
        await StuffApi.destruct(thing);
        return { ok: true, name: 'pie' };
      });
    });
    const left = (where: Room, owner: string | null, band = 'fresh'): PortionedFood => {
      cookPie('cook pizza');
      made = [];
      const pie = pies(stew)[0]!;
      pie.stamp({ maker: '/test/somebody', grade: Grade.of('fair'), recipe: 'pizza', craftedAt: clock } as never);
      pie.setShortDescription('their pizza');
      vi.spyOn(pie, 'stampedOwner').mockReturnValue(owner === null ? null : { kind: 'player', templatePath: owner });
      vi.spyOn(pie, 'getFreshnessBand').mockReturnValue(band as never);
      ContainmentApi.move(pie as never, where as never);
      return pie;
    };

    it('is never carried off to the lounge when it is somebody’s, and keeps no pie from the house', async () => {
      const lounge = openRoom();
      left(kitchen, '/test/somebody');
      const c = ctx();
      c.config.houseEveryS = DAY;
      enter(lounge);
      await beat(c);
      expect([names(lounge), names(kitchen)]).toEqual([['red pizza'], ['their pizza']]);
      await beat(c);
      expect(names(kitchen)).toEqual(['their pizza', 'red pizza with olives']);
    });

    it('is taken out when it is nobody’s and good, and never when it has turned', async () => {
      const lounge = openRoom();
      enter(lounge);
      left(kitchen, null);
      await beat(ctx());
      expect(names(lounge)).toEqual(['their pizza']);
      await StuffApi.destruct(pies(lounge)[0]!);
      left(kitchen, null, 'rotten');
      await beat(ctx());
      expect(names(lounge)).toEqual(['red pizza']);
    });

    it('⭐ gone off in a room it is no pie: nobody’s is cleared away, somebody’s is left, and a good one comes', async () => {
      const lounge = openRoom();
      enter(lounge);
      const off = left(lounge, null, 'rotten');
      await beat(ctx());
      expect(stew.typed).toContain(`get #${off.stuffId}`);
      expect(names(lounge)).toEqual([]);
      left(lounge, '/test/somebody', 'rotten');
      await beat(ctx());
      expect(names(lounge)).toEqual(['their pizza', 'red pizza']);
    });
  });

  describe('⭐⭐ the house’s own', () => {
    const forHouse = (): BrainContext => {
      const c = ctx();
      c.config.houseEveryS = DAY;
      return c;
    };

    it('nobody in the lounge: one on the kitchen counter, free, and nothing said', async () => {
      openRoom();
      const setOut = vi.spyOn(PortionedFood.prototype, 'setOutBy');
      const c = forHouse();
      expect(await beat(c)).toBe('pressing');
      expect(names(kitchen)).toEqual(['red pizza']);
      expect(pies(kitchen)[0]!.getPlacement()?.host.getTemplatePath()).toBe(COUNTER);
      expect(setOut).toHaveBeenCalledWith(stew);
      expect(c.emoteFree).not.toHaveBeenCalled();
      expect(await beat(c)).toBe('idle');
      expect(made).toHaveLength(1);
    });

    it('⭐ made with his hands full, it is set out for them all the same', async () => {
      openRoom();
      const setOut = vi.spyOn(PortionedFood.prototype, 'setOutBy');
      onTyped = () => {
        for (const pie of pies(stew)) ContainmentApi.move(pie as never, kitchen as never);
      };
      await beat(forHouse());
      expect(pies(kitchen)[0]!.getPlacement()?.host.getTemplatePath()).toBe(COUNTER);
      expect(setOut).toHaveBeenCalledWith(stew);
    });

    it('a second day with the first uneaten and good, no second; gone off or eaten, the next in turn', async () => {
      openRoom();
      const c = forHouse();
      await beat(c);
      clock += DAY + 60;
      expect(await beat(c)).toBe('idle');
      vi.spyOn(pies(kitchen)[0]!, 'getFreshnessBand').mockReturnValue('rotten' as never);
      vi.spyOn(KitchenBin.prototype, 'takeRefuse').mockImplementation(async (thing) => {
        await StuffApi.destruct(thing);
        return { ok: true, name: 'pie' };
      });
      expect(await beat(c)).toBe('pressing');
      expect(made).toEqual(['cook pizza', 'cook pizza with olives']);
      for (const pie of pies(kitchen)) await StuffApi.destruct(pie);
      // Eaten the same day, they wait for tomorrow's.
      expect(await beat(c)).toBe('idle');
      clock += DAY;
      await beat(c);
      expect(names(kitchen)).toEqual(['white pizza']);
    });

    it('⭐ the lounge first when both are owed, and theirs is never taken out to a room', async () => {
      const lounge = openRoom();
      enter(lounge);
      const c = forHouse();
      await beat(c);
      expect([names(lounge), names(kitchen)]).toEqual([['red pizza'], []]);
      await beat(c);
      expect([names(lounge), names(kitchen)]).toEqual([['red pizza'], ['red pizza with olives']]);
      await StuffApi.destruct(pies(lounge)[0]!);
      await beat(c);
      expect([names(lounge), names(kitchen)]).toEqual([['white pizza'], ['red pizza with olives']]);
    });
  });
});
