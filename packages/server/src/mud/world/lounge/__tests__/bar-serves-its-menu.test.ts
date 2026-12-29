/**
 * The bar can serve its menu (food-and-drink requirements R22), over the real
 * rows: who can make what, asked of the kernel's own rule; the day's juice
 * pressed when it runs low; and a finished glass set down on the bar, where
 * whoever clears the glasses finds it.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';
import { rememberDisciplines } from '../../../lib/advancement/__tests__/discipline-fixtures';
import { Recipe } from '../../../lib/craft/Recipe';
import { Competence } from '../../../lib/advancement/Competence';
import TranscriptEntry from '../../../lib/advancement/TranscriptEntry';
import { AdvancementMixin } from '../../../lib/advancement/Advancement';
import { PersonaMixin } from '../../../lib/character/Persona';
import { EmployedMixin } from '../../../lib/employment/Employed';
import { SensorMixin } from '../../../lib/message/Sensor';
import { NamedMixin } from '../../../lib/description/Named';
import { CommandGiverMixin } from '../../../lib/command/CommandGiver';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { MobileMixin } from '../../../lib/spatial/Mobile';
import { Idea } from '../../../lib/stuff/Idea';
import Place from '../../../lib/stuff/Place';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { CompetenceBandName } from '../../../lib/advancement/CompetenceBand';
import type { BrainContext } from '../../../lib/behavior/brain';
import { brain as restocks } from '../../../lib/behavior/restocks';
import Material from '../../../lib/material/Material';
import NPC from '../../../lib/npc/NPC';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import AttendancePoint from '../../../platform/thing/AttendancePoint';
import Fitting from '../../../platform/thing/Fitting';
import Provision from '../../../platform/thing/Provision';
import Receptacle from '../../../platform/thing/Receptacle';
import { ContainmentApi } from '../../../api/containment';
import { CraftingApi } from '../../../api/crafting';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PersistApi } from '../../../api/persist';
import { StuffApi } from '../../../api/stuff';
import { Quantity } from '../../../lib/quantity';
import { makeStuff, makeStuffAtPath, withRootContext } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

const PACKS = fileURLToPath(new URL('../../../../../../content/', import.meta.url));
const LOUNGE = join(PACKS, 'panterasbox-lounge/content/world/lounge');
const row = (rel: string): Record<string, unknown> => parse(readFileSync(join(LOUNGE, rel), 'utf8')).data;

/** The shipped recipe at a menu's path: `/trade/<x>/recipes/<leaf>` is that pack's own. */
function recipeAt(path: string): Recipe {
  const leaf = path.split('/').pop()!;
  for (const pack of readdirSync(PACKS)) {
    const [, kind, name] = path.split('/');
    const root = kind === 'world' ? 'panterasbox-lounge' : kind === 'goods' ? name! : kind === 'culture' ? 'cultures' : `trade-${name}`;
    const own = kind === 'world' ? `recipes/${leaf}` : path.split('/').slice(kind === 'culture' ? 2 : 3).join('/');
    const file = join(PACKS, root, 'content', `${own}.yaml`);
    if (pack === root && existsSync(file)) return Recipe.fromData(parse(readFileSync(file, 'utf8')), path);
  }
  throw new Error(`no recipe ships at ${path}`);
}

const STAFF = ['tolla', 'ambrose', 'wren', 'bev', 'jory', 'dave'];
const MENU = row('thing/bar-menu.yaml').offeredRecipes as string[];

class Barkeep extends AdvancementMixin(PersonaMixin(Idea)) {
  static _mixinName = 'MenuTestBarkeep';
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐⭐ every drink on the menu can be made by somebody, and all but the mojito by anybody', () => {
  beforeEach(async () => {
    StuffApi.clearAll();
    await rememberDisciplines();
    vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
    // The dossiers as the ledger holds them: what the seeder writes for a band is a run of claims.
    const rows = STAFF.flatMap((who) =>
      (row(`agent/${who}.yaml`).competence as { discipline: string; asserting: CompetenceBandName }[]).flatMap(({ discipline, asserting }) => {
        const run = Competence.seedRunFor(asserting)!;
        return Array.from({ length: run.count }, () => ({
          owner: `/world/lounge/agent/${who}`, discipline, difficulty: run.difficulty, outcome: 'success', when: null, kind: 'claim',
        }));
      }),
    );
    vi.spyOn(TranscriptEntry, 'find').mockImplementation(
      async (q: Record<string, unknown>) => rows.filter((r) => Object.entries(q).every(([k, v]) => (r as Record<string, unknown>)[k] === v)) as never,
    );
    vi.spyOn(PersonaMixin(Idea).prototype, 'hasDone').mockResolvedValue(false);
    const book = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
    vi.spyOn(book, 'findByKeyword').mockImplementation((path: string) => recipeAt(path));
  });

  /** The kernel's own answer, with `who` acting. */
  async function canMake(who: string, path: string): Promise<boolean> {
    const live = StuffApi.findByTemplatePath(`/world/lounge/agent/${who}`) ?? makeStuffAtPath(() => new Barkeep(), `/world/lounge/agent/${who}`);
    vi.spyOn(live as Barkeep, 'hasDone').mockResolvedValue(false);
    return withRootContext(null, 'menu', () => {
      ExecutionContextApi.tagActingAuthor(live);
      return CraftingApi.canMake(path);
    });
  }

  it.each(MENU)('%s', async (path) => {
    const able: string[] = [];
    for (const who of STAFF) if (await canMake(who, path)) able.push(who);
    expect(able).toEqual(path.endsWith('/mojito') ? ['tolla'] : STAFF);
  });

  it('brakk is on it, at three, by a recipe of its own', () => {
    expect(MENU).toContain('/culture/ninefold-hold/recipes/brakk');
    expect((row('thing/bar-menu.yaml').prices as Record<string, number>).brakk).toBe(3);
    const brakk = recipeAt('/culture/ninefold-hold/recipes/brakk');
    expect([brakk.getRecipeId(), brakk.getInputSlots()[0]!.category]).toEqual(['brakk', 'brakk']);
  });
});

class Hand extends EmployedMixin(MobileMixin(SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))))) {
  static _mixinName = 'MenuTestHand';
}

function matter(name: string, tags: string[]): Material {
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(name);
    m.setTags(tags);
    m.setDensity(Quantity.of(1000, 'kg/m³'));
    return m;
  }, `/test/bar-menu/${name}`);
}
function bottle(of: Material, litres: number, where: Stuff): Receptacle {
  const b = makeStuff(() => new Receptacle());
  b.setInteriorCapacity(Quantity.of(0.5, 'L'));
  ContainmentApi.move(b as never, where as never);
  b.setBulkMaterial('interior', of);
  b.setBulkAmount('interior', Quantity.of(litres, 'L'));
  return b;
}

describe('⭐ the day’s juice', () => {
  /** The bartender's seat as the bar's row lends it. */
  const duty = (): { brain: string; config: Record<string, unknown> } =>
    ((row('idea/business.yaml').positions as { key: string; duties?: unknown[] }[]).find((p) => p.key === 'bartender')!.duties![0] as never);
  let bar: Place;
  let jory: Hand;
  let lime: Receptacle;
  let typed: string[];

  beforeEach(() => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
    bar = makeStuffAtPath(() => new Place(), '/test/bar-menu/bar');
    const shelf = makeStuffAtPath(() => new Fitting(), duty().config.shelf as string);
    shelf.setPrimaryKeyword('back-bar');
    ContainmentApi.move(shelf as never, bar as never);
    jory = makeStuffAtPath(() => new Hand(), '/test/bar-menu/jory');
    ContainmentApi.move(jory as never, bar as never);
    vi.spyOn(jory, 'shiftState').mockReturnValue('on-shift');
    lime = bottle(matter('lime juice', ['lime-juice']), 0.4, bar);
    bottle(matter('lemon juice', ['lemon-juice']), 0.4, bar);
    const fruit = makeStuff(() => new Provision());
    fruit.setMaterial(matter('lime', ['lime']));
    ContainmentApi.move(fruit as never, bar as never);
    vi.spyOn(CraftingApi, 'recipes').mockReturnValue({ getRecipe: (id: string) => recipeAt(`/trade/hospitality/recipes/${id}`) } as never);
    typed = [];
    const run = async (line: string): Promise<never> => {
      typed.push(line);
      if (line === 'mix press-lime') {
        lime.setBulkAmount('interior', Quantity.of(lime.getBulkAmount('interior').rawValue() + 0.03, 'L'));
        ContainmentApi.move(lime as never, jory as never);
      }
      if (line.startsWith('put ')) ContainmentApi.move(lime as never, bar as never);
      return undefined as never;
    };
    vi.spyOn(jory, 'executeCommand').mockImplementation(run);
    vi.spyOn(jory, 'forceCommand').mockImplementation(run);
  });

  const ctx = (): BrainContext =>
    ({ host: jory, config: duty().config, state: {}, trigger: { source: 'candidate', raw: 'candidate' }, emoteFree: vi.fn(), say: vi.fn() }) as never;

  it('is the back loop’s own brain, on the bartender’s seat', () => {
    expect(duty().brain).toBe('/lib/behavior/restocks');
  });

  it('low, with a lime on the shelf: one through the press, the bottle back, and not a word', async () => {
    lime.setBulkAmount('interior', Quantity.of(0.2, 'L'));
    const c = ctx();
    expect(await restocks.urgency(c)).toMatchObject({ band: 'wanted', because: '' });
    await restocks.act(c);
    expect(typed).toEqual(['mix press-lime', `put #${lime.stuffId} on back-bar`]);
    expect(c.emoteFree).not.toHaveBeenCalled();
  });

  it('enough of it, or no fruit to press: nothing to do', async () => {
    expect((await restocks.urgency(ctx())).band).toBe('idle');
    lime.setBulkAmount('interior', Quantity.of(0.4, 'L'));
    for (const t of bar.getContents()) if (t instanceof Provision) await StuffApi.destruct(t);
    lime.setBulkAmount('interior', Quantity.of(0, 'L'));
    expect((await restocks.urgency(ctx())).band).toBe('idle');
  });
});

describe('⭐ a finished glass goes on the bar', () => {
  function finished(room: Place): { wren: NPC; glass: Receptacle; typed: string[] } {
    const wren = makeStuffAtPath(() => new NPC(), `/test/bar-menu/wren-${room.stuffId}`) as NPC;
    ContainmentApi.move(wren as never, room as never);
    const glass = makeStuff(() => new Receptacle());
    glass.setShortDescription('wine glass');
    vi.spyOn(wren, 'getCarriedContents').mockReturnValue([glass]);
    const held = vi.spyOn(glass, 'getContainer').mockReturnValue(wren as never);
    const typed: string[] = [];
    vi.spyOn(wren, 'forceCommand').mockImplementation(async (line: string) => {
      typed.push(line);
      // What the verb itself does with it.
      const on = /^put \S+ on #(\S+)$/.exec(line)?.[1];
      if (on) {
        held.mockRestore();
        ContainmentApi.move(glass, StuffApi.findById(on) as never);
      }
      return undefined as never;
    });
    return { wren, glass, typed };
  }

  beforeEach(() => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
  });

  it('⭐ by the verb anybody uses (R29), and it is loose in the room for whoever clears it', async () => {
    const bar = makeStuffAtPath(() => new Place(), '/test/bar-menu/room');
    const counter = makeStuff(() => new AttendancePoint());
    counter.setShortDescription('bar');
    counter.setRegister('definite');
    ContainmentApi.move(counter as never, bar as never);
    const { wren, glass, typed } = finished(bar);
    await wren.haveServing({ thing: glass, eaten: false });
    expect(typed).toEqual([`drink #${glass.stuffId}`, `put #${glass.stuffId} on #${counter.stuffId}`]);
    expect(glass.getPlacement()?.host).toBe(counter);
    // What the bussing beat walks.
    expect(bar.getContents()).toContain(glass);
  });

  it('⚠ the bar itself fits in the room: a prop too wide for it is left out without a word', () => {
    const zone = parse(readFileSync(`${LOUNGE}.yaml`, 'utf8')) as { data: { cellSize: number } };
    expect((row('thing/bar-counter.yaml').dimensions as { width: number }).width).toBeLessThan(zone.data.cellSize);
    for (const thing of ['prep-counter', 'brass-table']) {
      expect((row(`thing/${thing}.yaml`).dimensions as { width: number }).width).toBeLessThan(zone.data.cellSize);
    }
  });

  it('with no counter there, it is set down as it always was', async () => {
    const { wren, glass, typed } = finished(makeStuffAtPath(() => new Place(), '/test/bar-menu/yard'));
    await wren.haveServing({ thing: glass, eaten: false });
    expect(typed).toEqual([`drink #${glass.stuffId}`, `drop #${glass.stuffId}`]);
  });
});
