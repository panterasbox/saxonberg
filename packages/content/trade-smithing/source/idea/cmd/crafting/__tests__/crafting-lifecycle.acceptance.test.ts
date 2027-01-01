/**
 * The crafting lifecycle, end to end — the requirements' acceptance run:
 * a player at the smithy lights the forge, `forge knife` (declined cold,
 * succeeds hot), reads the profile off the *chosen ingot's* material,
 * wears it down (the combat producers are exercised in
 * CombatLogic.gearwear.test; here the same wear surfaces are driven
 * directly), `sharpen`s (keenness only), `repair`s (condition only — the
 * two axes independently observable), and finally `salvage`s it into
 * less metal than the ingot that made it. Driven through the REAL verbs
 * (Forge/Sharpen/Repair/Salvage controllers) over the shared branch
 * harness.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ForgeController from '../ForgeController';
import SharpenController from '../SharpenController';
import RepairController from '@saxonberg/server/mud/platform/idea/cmd/crafting/RepairController';
import SalvageController from '@saxonberg/server/mud/platform/idea/cmd/crafting/SalvageController';
import { SchedulerApi } from '@saxonberg/server/mud/api/scheduler';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { RecipeKnowledge } from '@saxonberg/server/mud/lib/craft/RecipeKnowledge';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Material from '@saxonberg/server/mud/lib/material/Material';
import BarStock from '../../../../thing/BarStock';
import Casting from '@saxonberg/server/mud/platform/thing/MetalCasting';
import Scrap from '@saxonberg/server/mud/platform/thing/Scrap';
import Weapon from '@saxonberg/server/mud/platform/thing/equipment/Weapon';
import Whetstone from '../../../../thing/Whetstone';
import { Construction } from '@saxonberg/server/mud/lib/material/Construction';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { CommandContext } from '@saxonberg/server/mud/api/command';
import {
  TestActor,
  IRON,
  KNIFE_T,
  standUpBranchHarness,
  makeContext,
  ref,
  many,
  completeStep,
  makeLitForge,
  makeTool,
} from '@saxonberg/server/mud/platform/idea/cmd/crafting/__tests__/branch-fixtures';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

async function executeAs(
  who: Stuff,
  fn: () => void | Promise<void>,
): Promise<void> {
  await ExecutionContextApi.runRoot(null, 'test', async () => {
    ExecutionContextApi.tagActingAuthor(who);
    await fn();
  }, { acting: { boundary: 'test' } });
}

function rejected(ctx: CommandContext): boolean {
  return ctx.getNotes().some((n) => n.kind === 'controller-rejected');
}

let room: TestActor;
let smith: TestActor;

beforeEach(async () => {
  await standUpBranchHarness();
  // The lifecycle's knife is a REAL Weapon (Keen + Crafted + Durable),
  // not the harness's minimal fixture.
  vi.mocked(StuffApi.clone).mockImplementation(async (path: string) => {
    if (path === KNIFE_T) {
      const w = makeStuff(() => new Weapon());
      w.setConstruction(Construction.of('bladed'));
      w.setLength(Quantity.of(0.2, 'm'));
      return w as never;
    }
    if (path === '/platform/thing/casting/metal-casting') return makeStuff(() => new Casting()) as never;
    if (path === '/platform/thing/issued/Scrap') return makeStuff(() => new Scrap()) as never;
    throw new Error(`unexpected clone ${path}`);
  });
  room = makeStuff(() => new TestActor());
  smith = makeStuffAtPath(() => new TestActor(), '/platform/agent/Avatar/lifecycle-smith');
  ContainmentApi.move(smith, room);
});

afterEach(() => {
  SchedulerApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
});

describe('the crafting lifecycle — craft → wield → wear → sharpen → repair → salvage', () => {
  it('walks the whole loop at the smithy', async () => {
    // The smith knows the craft (the ladder's earned-deed path is proven
    // in knowledge-ladder.test; this run starts past it).
    await smith.recordChronicleOnce(
      RecipeKnowledge.madeKey('belt-knife'),
      RecipeKnowledge.madeEntry('Belt Knife'),
    );
    ContainmentApi.move(makeTool('striking'), room);
    const anvil = makeTool('anvil');
    ContainmentApi.move(anvil, room);
    const ingot = makeStuff(() => new BarStock());
    ingot.setMass(Quantity.of(0.5, 'kg'));
    ingot.setMaterial(
      StuffApi.findByTemplatePath<Material>(IRON) as unknown as Material,
    );
    ContainmentApi.move(ingot, room);

    // 1. Cold forge → a diegetic decline, not a throw.
    const cold = makeContext(smith, room, 'forge knife');
    await executeAs(smith, () =>
      TestHarnessApi.actAs(cold.commandGiver, () => makeStuff(() => new ForgeController()).execute(
        { item: 'knife' } as never,
        cold,
      )),
    );
    expect(rejected(cold)).toBe(true);

    // 2. Light the forge (lit + bellows → 2080 K ≥ the 1400 K gate) and
    // forge it.
    ContainmentApi.move(makeLitForge(true), room);
    const hot = makeContext(smith, room, 'forge knife');
    await executeAs(smith, () =>
      TestHarnessApi.actAs(hot.commandGiver, () => makeStuff(() => new ForgeController()).execute(
        { item: 'knife' } as never,
        hot,
      )),
    );
    expect(rejected(hot)).toBe(false);
    const knife = smith
      .getContents()
      .find((c): c is Weapon => c instanceof Weapon)!;
    expect(knife).toBeDefined();

    // 3. The profile derives from the CHOSEN ingot's material; the mark
    // carries the maker + recipe.
    expect(knife.getMaterial()?.getName()).toBe('iron');
    expect(knife.getMass().rawValue()).toBeCloseTo(0.5, 9);
    expect(ingot.isDestroyed()).toBe(true);
    expect(knife.getProfile().isInert()).toBe(false);
    expect(
      (knife as unknown as { getRecipe(): string }).getRecipe(),
    ).toBe('belt-knife');

    // 4. Use wears it down on BOTH axes (the combat producers that
    // drive these surfaces are proven in CombatLogic.gearwear.test).
    for (let i = 0; i < 5; i++) {
      knife.wear(0.1);
      knife.dull(0.14);
    }
    expect(knife.getCondition()).toBeCloseTo(0.5, 9);
    expect(knife.getKeennessBand()).toBe('dulled');

    // 5. Sharpen restores keenness ONLY (the ritual, not the smith).
    // ⚠ The stone is a declared arg now (defaulting through
    // `[capability.whetstone]`), so a hand-built model has to carry what
    // the binder would have put there.
    const stone = makeStuff(() => new Whetstone());
    ContainmentApi.move(stone, smith);
    const sharpenCtx = makeContext(smith, room, 'sharpen knife');
    await executeAs(smith, () =>
      TestHarnessApi.actAs(sharpenCtx.commandGiver, () => makeStuff(() => new SharpenController()).execute(
        { blade: ref(knife, 'knife'), stone: ref(stone, 'stone') } as never,
        sharpenCtx,
      )),
    );
    expect(rejected(sharpenCtx)).toBe(false);
    await completeStep(12000);
    expect(knife.getKeenness()).toBe(1);
    expect(knife.getCondition()).toBeCloseTo(0.5, 9); // untouched

    // 6. Repair restores condition ONLY — priced by the deficit, drawn
    // from reachable metal stock at the hot forge.
    const scrap = makeStuff(() => new Scrap());
    scrap.setMass(Quantity.of(Scrap.UNIT_KG, 'kg'));
    scrap.setMaterial(
      StuffApi.findByTemplatePath<Material>(IRON) as unknown as Material,
    );
    scrap.setQuantity(10);
    ContainmentApi.move(scrap, room);
    const repairCtx = makeContext(smith, room, 'repair knife');
    await executeAs(smith, () =>
      TestHarnessApi.actAs(repairCtx.commandGiver, () => makeStuff(() => new RepairController()).execute(
        { item: ref(knife, 'knife'), kit: many(anvil) } as never,
        repairCtx,
      )),
    );
    expect(rejected(repairCtx)).toBe(false);
    await completeStep(6000); // repair is an engaged act (REPAIR_MS)
    // ⭐ How well it comes back is the HAND's (repair D8): one knife made
    // is a novice smith, whose mend is serviceable but short of sound.
    expect(knife.getCondition()).toBeCloseTo(0.75, 9);
    expect(scrap.getQuantity()).toBeLessThan(10); // the material cost
    // A competent smith brings it back sound.
    vi.spyOn(smith, 'competenceBandFor').mockResolvedValue('competent');
    const again = makeContext(smith, room, 'repair knife');
    await executeAs(smith, () =>
      TestHarnessApi.actAs(again.commandGiver, () => makeStuff(() => new RepairController()).execute(
        { item: ref(knife, 'knife'), kit: many(anvil) } as never,
        again,
      )),
    );
    await completeStep(6000);
    expect(knife.getCondition()).toBe(1); // sound again

    // 7. Salvage yields LESS metal than the ingot that made it — the
    // entropy sink closes the loop.
    const salvageCtx = makeContext(smith, room, 'salvage knife');
    await executeAs(smith, () =>
      TestHarnessApi.actAs(salvageCtx.commandGiver, () => makeStuff(() => new SalvageController()).execute(
        { item: ref(knife, 'knife') } as never,
        salvageCtx,
      )),
    );
    expect(rejected(salvageCtx)).toBe(false);
    expect(knife.isDestroyed()).toBe(true);
    const recovered = room
      .getContents()
      .find((c): c is Casting => c instanceof Casting)!;
    expect(recovered).toBeDefined();
    if (MixinApi.isTangible(recovered)) {
      const got = recovered.getMass().rawValue();
      expect(got).toBeGreaterThan(0);
      expect(got).toBeLessThan(0.5); // less than the ingot it began as
    }
  });
});
