/**
 * The recipe gather — what it takes as a tool and what as stock
 * (thing-rows census 5), through the real `CraftingApi.craft`.
 *
 *   - a PART is not collected as a tool: a bladed head lying on the bench
 *     does not answer a recipe that wants `cutting` (it composes no
 *     `ToolMixin`), and it is not raw stock either;
 *   - a LUMP is stock: raw matter is not `Crafted`, so field stone, slag
 *     and bone feed a recipe that asks for their material;
 *   - a LOG is stock: a `Fuel` carries a grade but no maker's mark, so it
 *     is matter, as it was before it took a grade.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CraftingApi } from '../../../api/crafting';
import type { CraftRequest } from '../../../api/crafting';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { ExecutionContextApi } from '../../../api/execution-context';
import { WorldClockApi } from '../../../api/worldclock';
import { MixinApi } from '../../../api/mixin';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Quantity } from '../../quantity';
import Food from '../../../platform/idea/material/Food';
import Metal from '../../material/Metal';
import Part from '../../../platform/thing/Part';
import Tool from '../../../platform/thing/Tool';
import Lump from '../../../platform/thing/Lump';
import Fuel from '../../../platform/thing/Fuel';
import CraftVessel from '../../../platform/thing/CraftVessel';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import { Idea } from '../../stuff/Idea';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { NamedMixin } from '../../description/Named';
import Good from '../../stuff/Good';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'TestRoomGather';
}
class TestMaker extends NamedMixin(ContainableMixin(Idea)) {
  static _mixinName = 'TestMakerGather';
}

const STEEL = '/nature/idea/material/_test/gs-steel';
const STONE = '/nature/idea/material/_test/gs-stone';
const OAK = '/nature/idea/material/_test/gs-oak';
const BLEND = '/platform/idea/material/blend';
const GLASS = '/x/thing/gather-pan';

let room: TestRoom;
let maker: TestMaker;

function registerMaterial(path: string, name: string, tags: string[]): void {
  makeStuffAtPath(() => {
    const m = new Metal();
    m.setName(name);
    m.setTags(tags);
    return m;
  }, path);
}

function pan(): CraftVessel {
  const g = makeStuffAtPath(() => new CraftVessel(), GLASS);
  (g as unknown as { interiorBulk: boolean }).interiorBulk = true;
  g.setInteriorCapacity(Quantity.of(1, 'L'));
  return g;
}

async function craft(req: CraftRequest) {
  return ExecutionContextApi.runRoot(null, 'test', () => {
    ExecutionContextApi.tagActingAuthor(maker);
    return CraftingApi.craft(req);
  }, { acting: { boundary: 'test' } }) as ReturnType<typeof CraftingApi.craft>;
}

function inRoom<T extends Good>(s: T, material: string, keywords: string[]): T {
  s.setMaterial(StuffApi.findByTemplatePath<Metal>(material)!);
  s.setKeywords(keywords);
  ContainmentApi.move(s, room);
  return s;
}

beforeEach(async () => {
  const recipes: Record<string, unknown>[] = [];
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) => {
    if (col === 'documents' && query.kind === 'recipe') {
      return recipes.map((d) => ({
        path: `/x/recipes/${String(d.recipeId)}`,
        owner: '/x',
        kind: 'recipe',
        data: d,
      })) as never;
    }
    return [] as never;
  });
  WorldClockApi._setNowProviderForTesting(() => 1000);
  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    if (path !== GLASS) throw new Error(`unexpected clone ${path}`);
    return pan() as never;
  });
  registerMaterial(STEEL, 'steel', ['steel', 'metal']);
  registerMaterial(STONE, 'granite', ['stone', 'rock']);
  registerMaterial(OAK, 'oak', ['wood']);
  makeStuffAtPath(() => {
    const m = new Food();
    m.setName('blend');
    m.setTags(['blend']);
    return m;
  }, BLEND);

  const recipe = (id: string, category: string, tools: string[]) => ({
    recipeId: id,
    name: id,
    keywords: [id],
    inputSlots: [{ slot: 'stock', category, minGrade: 'poor', kind: 'item', count: 1 }],
    toolCapabilities: tools,
    outputTemplate: GLASS,
    baseGradeBand: '',
  });
  recipes.push(
    recipe('trim-stone', 'stone', ['cutting']),
    recipe('grind-steel', 'steel', []),
    recipe('break-stone', 'stone', []),
    recipe('split-wood', 'wood', []),
  );
  await makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue').warm();

  room = makeStuff(() => new TestRoom());
  maker = makeStuffAtPath(() => new TestMaker(), '/test/gather-maker');
  ContainmentApi.move(maker, room);
  ContainmentApi.move(pan(), room);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
});

describe('the gather — tools and stock (census 5)', () => {
  it('a part is not collected as a tool, and is not stock', async () => {
    const blade = inRoom(makeStuff(() => new Part()), STEEL, ['blade']);
    await blade.setConstructionForm('bladed');
    inRoom(makeStuff(() => new Lump()), STONE, ['stone']);

    const cut = await craft({ recipeRef: 'trim-stone', makerMode: 'self' });
    expect(cut).toMatchObject({ ok: false, reason: 'missing-tool', detail: 'cutting' });

    const ground = await craft({ recipeRef: 'grind-steel', makerMode: 'self' });
    expect(ground).toMatchObject({ ok: false, reason: 'insufficient-input', detail: 'steel' });
    expect(blade.isDestroyed()).toBe(false);
    expect(MixinApi.isTool(blade)).toBe(false);

    // Positive control: a TOOL offering `cutting` on the same bench answers.
    const knife = inRoom(makeStuff(() => new Tool()), STEEL, ['knife']);
    knife.setCapabilities(['cutting']);
    const trimmed = await craft({ recipeRef: 'trim-stone', makerMode: 'self' });
    expect(trimmed.ok, JSON.stringify(trimmed)).toBe(true);
  });

  it('a lump is stock', async () => {
    const stone = inRoom(makeStuff(() => new Lump()), STONE, ['stone']);
    const out = await craft({ recipeRef: 'break-stone', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    expect(stone.isDestroyed()).toBe(true);
  });

  it('a log is stock', async () => {
    const log = inRoom(makeStuff(() => new Fuel()), OAK, ['log']);
    const out = await craft({ recipeRef: 'split-wood', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    expect(log.isDestroyed()).toBe(true);
  });
});
