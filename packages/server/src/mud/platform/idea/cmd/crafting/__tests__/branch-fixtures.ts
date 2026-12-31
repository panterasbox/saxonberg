/**
 * Shared harness for the crafting-branches manual-path tests (the
 * lounge-fixtures precedent): the engaged-capable actor class, the
 * collection-keyed fake-Mongo PM, the pack materials, the authored-shape
 * recipe rows, the clone stubs for the output forms, and the
 * controller-dispatch helpers (execute-as with a tagged acting author +
 * clock advance).
 */

import { rememberDisciplines } from '../../../../../lib/advancement/__tests__/discipline-fixtures';
import { spySaveMany } from '../../../../../lib/persistence/__tests__/pm-fake';
import { vi } from 'vitest';
import { chargeHot } from '../../../../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../../../../lib/fire/Burner';
import { ThermalMixin } from '../../../../../lib/thermal/Thermal';
import { AdvancementMixin } from '../../../../../lib/advancement/Advancement';
import { PersonaMixin } from '../../../../../lib/character/Persona';
import { CommandApi } from '../../../../../api/command';
import type { CommandContext } from '../../../../../api/command';
import type { MqlManyResult, MqlOneResult } from '../../../../../api/mql';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { StuffApi } from '../../../../../api/stuff';
import { WorldClockApi } from '../../../../../api/worldclock';
import { SchedulerApi } from '../../../../../api/scheduler';
import { EventApi } from '../../../../../api/event';
import EventRegistry from '../../../registry/EventRegistry';
import { PersistenceManager } from '../../../../../../backend/PersistenceManager';
import { KERNEL_CONTENT_ROWS } from '../../../../../../test-bootstrap';
import { installCorpseMintStub } from '../../../../../lib/mortality/__tests__/corpse-mint-test-helpers';
import { Quantity } from '../../../../../lib/quantity';
import Food from '../../../material/Food';
import Material from '../../../../../lib/material/Material';
import { MixinApi } from '../../../../../api/mixin';
import Firebox from '../../../../thing/Firebox';
import Oven from '../../../../thing/Oven';
import { Reserve } from '../../../../../lib/reserve/Reserved';
import Tool from '../../../../thing/Tool';
import { Idea } from '../../../../../lib/stuff/Idea';
import Good from '../../../../../lib/stuff/Good';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { EngagedMixin } from '../../../../../lib/activity/Engaged';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { CraftedMixin } from '../../../../../lib/craft/Crafted';
import RecipeCatalogue from '../../../catalogue/RecipeCatalogue';
import { Stuff } from '../../../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from '../../../../../lib/security/__tests__/test-setup';

export const IRON = '/stuff/idea/material/_test/mb-iron';
export const VEG = '/goods/cuisine/idea/material/vegetable/root-vegetable';
export const MEAT = '/stuff/idea/material/food/meat/stew-meat';
export const COOKED = '/platform/idea/material/cooked';
export const KNIFE_T = '/stuff/thing/arms/belt-knife';
export const DISH_T = '/stuff/thing/items/plated-dish';
/** A made food you can hold: a loaf. */
export const LOAF_T = '/stuff/thing/_test/loaf';

// Persona + Advancement composed since the OO sweep: the knowledge
// ladder's claims/deeds and the transcript credits run ON the actor.
export class TestActor extends ThermalMixin(
  AdvancementMixin(
    PersonaMixin(
      CommandGiverMixin(
        SensorMixin(EngagedMixin(ContainerMixin(ContainableMixin(Idea)))),
      ),
    ),
  ),
) {
  protected handleMessage(): void {}
  protected handleEnvelope(): void {}
}

/** The smithing output fixture — a Crafted Tangible (Thing base). */
export class TestKnife extends CraftedMixin(Good) {
  static _mixinName = 'TestKnifeManual';
}

const stubCommand = CommandDefinition.fromYaml(
  'verbs: [x]\ncontroller: x\ndescription: d\n',
  '<test>',
);

export function makeContext(
  actor: Stuff,
  room: Stuff,
  verb: string,
): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: room as never,
    commandText: verb,
    executionId: 't',
    commandId: 't',
    verb,
    command: stubCommand,
  });
}

export function ref(stuff: Stuff | null, raw: string): MqlOneResult {
  return { stuff, raw } as unknown as MqlOneResult;
}

/**
 * A plural binding — what the binder hands a `type: objects` arg whose
 * `default:` resolved these, in its order (held gear first).
 *
 * ⚠ Controller tests SKIP the binder, so an instrument the view now
 * declares (`default: "~reachable:[capability.anvil]"`) has to be handed
 * in here the way the binder would — the test that forgets gets the
 * "no anvil" decline, which reads exactly like a controller defect.
 */
export function many(...stuff: Stuff[]): MqlManyResult {
  return { stuff, raw: '' } as unknown as MqlManyResult;
}

/** Advance the game clock past an engaged step + drain the microtasks. */
export async function completeStep(ms: number): Promise<void> {
  WorldClockApi._advanceForTesting(ms);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/**
 * Point the persistence layer at an in-memory store for a test that
 * authors its own recipe rows: `documents` rows of kind `recipe` are
 * wrapped in the document shape the catalogue reads; every other
 * collection is filtered by shallow equality. Spies restore with
 * `vi.restoreAllMocks()`.
 */
export function mockPersistenceStore(
  store: Record<string, Record<string, unknown>[]>,
): void {
  // ⭐ The engine's own rows are always in the `content` collection —
  // every exit in the world is a clone of a kind row now, so a harness
  // that stands up rooms has to hold them.
  store['content'] = [
    ...(KERNEL_CONTENT_ROWS as unknown as Record<string, unknown>[]),
    ...(store['content'] ?? []),
  ];
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      if (col === 'documents' && query.kind === 'recipe') {
        return (store['recipes'] ?? []).map((d) => ({
          path: `/generic-objects/recipes/${String(d.recipeId)}`,
          owner: '/generic-objects',
          kind: 'recipe',
          data: d,
        })) as never;
      }
      return (store[col] ?? []).filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v),
      ) as never;
    },
  );
}

export function registerMaterial(
  path: string,
  name: string,
  tags: string[],
  opts: {
    edible?: boolean;
    keywords?: string[];
    amounts?: Record<string, number>;
  } = {},
): void {
  makeStuffAtPath(() => {
    // Edible IS composing Edibility — an inedible material is the bare base.
    const m = opts.edible || opts.amounts ? new Food() : new Material();
    m.setName(name);
    m.setTags(tags);
    m.setKeywords(opts.keywords ?? tags.slice(-1));
    if (opts.amounts && MixinApi.hasEdibility(m)) {
      m.setNutrients(Object.keys(opts.amounts));
      m.setNutrientAmounts(opts.amounts);
    }
    return m;
  }, path);
}

export function makeLitForge(bellows: boolean): Firebox {
  return makeStuff(() => {
    const f = new Firebox();
    f.setBurnTemperatureK(1300);
    f.setBellowsMultiplier(1.6);
    // ⭐ A charge in the bed, not a percentage of nothing.
    chargeHot(f as unknown as Stuff & Burner, 40);
    f.setBellowsActive(bellows);
    return f;
  });
}

export function makeLitOven(): Oven {
  return makeStuff(() => {
    const o = new Oven();
    o.setBurnTemperatureK(500);
    // ⭐ A charge in the bed, not a percentage of nothing.
    chargeHot(o as unknown as Stuff & Burner, 40);
    return o;
  });
}

export function makeTool(cap: string): Tool {
  const t = makeStuff(() => new Tool());
  t.setCapabilities([cap]);
  return t;
}

export function makeStock(materialPath: string, massKg: number): Good {
  const t = makeStuff(() => new Good());
  t.setMass(Quantity.of(massKg, 'kg'));
  t.setMaterial(
    StuffApi.findByTemplatePath<Food>(materialPath) as unknown as Food,
  );
  return t;
}

/** The authored-shape recipe rows the manual paths reverse-match. */
export function branchRecipeRows(): Record<string, unknown>[] {
  return [
    {
      recipeId: 'belt-knife',
      name: 'Belt Knife',
      keywords: ['knife'],
      inputSlots: [
        {
          slot: 'stock',
          category: 'ferrous',
          minGrade: 'fair',
          kind: 'item',
          count: 1,
        },
      ],
      toolCapabilities: ['striking', 'anvil'],
      outputTemplate: KNIFE_T,
      outputMaterial: '',
      baseGradeBand: '',
      requiresHeatK: 1400,
      outputApplication: 'tangible',
      difficulty: 'standard',
      discipline: 'smithing',
    },
    {
      recipeId: 'hearty-stew',
      name: 'Hearty Stew',
      keywords: ['stew'],
      inputSlots: [
        {
          slot: 'roots',
          category: 'vegetable',
          minGrade: 'fair',
          kind: 'item',
          count: 2,
        },
        {
          slot: 'meat',
          category: 'meat',
          minGrade: 'fair',
          kind: 'item',
          count: 1,
        },
      ],
      toolCapabilities: ['pot'],
      outputTemplate: DISH_T,
      // Derived blend — no authored substance; macros sum from inputs.
      outputMaterial: '',
      outputAppearance: 'a thick brown stew, roots and meat in a dark gravy',
      baseGradeBand: '',
      requiresHeatK: 373,
      outputApplication: 'edible',
      outputPortionL: 0.4,
      difficulty: 'standard',
      discipline: 'cooking',
    },
  ];
}

export interface BranchHarness {
  store: Record<string, Record<string, unknown>[]>;
}

/**
 * Stand the harness up: collection-keyed fake Mongo (find + save — the
 * chronicle/transcript ladders round-trip through it), the event
 * registry (scheduler needs it), the game clock, the pack materials, the
 * recipe rows, the output-form clone stubs, and the warmed catalogue.
 */
export async function standUpBranchHarness(): Promise<BranchHarness> {
  WorldClockApi._resetForTesting();
  WorldClockApi.setScale(1);
  WorldClockApi._setNowProviderForTesting(() => 1000);
  SchedulerApi._clearAllForTesting();
  StuffApi.clearAll();

  const reg = await StuffApi.create(() => new EventRegistry());
  stampTemplatePathForTest(reg, '/platform/idea/registry/EventRegistry');
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);

  const store: Record<string, Record<string, unknown>[]> = {
    recipes: branchRecipeRows(),
    // ⭐ The engine's own rows — every exit is a clone of a kind row.
    content: [...(KERNEL_CONTENT_ROWS as unknown as Record<string, unknown>[])],
  };
  let idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      // Recipes are `documents` rows of kind `recipe` (content-packs wave
      // 2); the fixtures keep the legacy row shape and are wrapped here.
      if (col === 'documents' && query.kind === 'recipe') {
        return (store['recipes'] ?? []).map((d) => ({
          path: `/generic-objects/recipes/${String(d.recipeId)}`,
          owner: '/generic-objects',
          kind: 'recipe',
          data: d,
        })) as never;
      }
      return (store[col] ?? []).filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v),
      ) as never;
    },
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (col: string, doc: Record<string, unknown>) => {
      const rows = (store[col] ??= []);
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      const withId = { ...doc, _id: id };
      const idx = rows.findIndex((d) => d._id === id);
      if (idx >= 0) rows[idx] = withId;
      else rows.push(withId);
      return id as never;
    },
  );
  spySaveMany(pm);

  registerMaterial(IRON, 'iron', ['metal', 'ferrous'], { keywords: ['iron'] });
  registerMaterial(VEG, 'root vegetable', ['food', 'vegetable', 'raw'], {
    edible: true,
    keywords: ['vegetable'],
    amounts: { carb: 17000 },
  });
  registerMaterial(MEAT, 'stew meat', ['food', 'meat', 'raw'], {
    edible: true,
    keywords: ['meat'],
    amounts: { protein: 26000 },
  });
  registerMaterial(COOKED, 'cooked fare', ['food', 'cooked'], {
    edible: true,
    keywords: ['fare', 'portion'],
  });

  // ⚠ The stub must let the ENGINE's own rows through: every exit in
  // the world is a clone of a kind row now, and a harness that wires
  // rooms together asks for one. Without this the stub threw
  // `unexpected clone /platform/idea/exits/passage` from inside an
  // unawaited witness — an unhandled rejection wearing the costume of a
  // missing exit.
  const realClone = StuffApi.clone.bind(StuffApi);
  vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
    if (
      path.startsWith('/platform/idea/exits/') ||
      path.startsWith('/platform/thing/Boundary')
    ) {
      return realClone(path) as never;
    }
    // The address index builds on its first question (load-on-use W5); a
    // fixture world has no locality rows, so the index it builds is empty.
    if (path === '/platform/idea/registry/AddressRegistry') {
      const { default: AddressRegistry } = await import('../../../registry/AddressRegistry');
      return makeStuffAtPath(() => new AddressRegistry(), path) as never;
    }
    if (path === KNIFE_T || path === '/stuff/thing/arms/fire-poker') {
      return makeStuff(() => new TestKnife()) as never;
    }
    if (path === LOAF_T) {
      const { default: Provision } = await import('../../../../thing/Provision');
      return makeStuff(() => new Provision()) as never;
    }
    if (path === DISH_T) {
      const { default: CraftVessel } = await import(
        '../../../../thing/CraftVessel'
      );
      const d = makeStuff(() => new CraftVessel());
      (d as unknown as { interiorBulk: boolean }).interiorBulk = true;
      d.setInteriorCapacity(Quantity.of(0.6, 'L'));
      return d as never;
    }
    if (path === '/stuff/thing/casting/Casting') {
      const { default: Casting } = await import('../../../../thing/Casting');
      return makeStuff(() => new Casting()) as never;
    }
    if (path === '/stuff/thing/casting/metal-casting') {
      const { default: MetalCasting } = await import('../../../../thing/MetalCasting');
      return makeStuff(() => new MetalCasting()) as never;
    }
    throw new Error(`unexpected clone ${path}`);
  });
  // ⭐ Every death mints a corpse now, so a fixture world where anything
  // can die needs the corpse row too. Installed AFTER the mock above so
  // the helper's pass-through captures THIS mock as its real clone — the
  // two stubs compose instead of racing for the same spy.
  installCorpseMintStub();
  // A credit refreshes conferrals, which reads the discipline dictionary —
  // resident as a character's first band read leaves it (documents D11).
  await rememberDisciplines();

  const catalogue = makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  );
  await catalogue.warm();
  return { store };
}
