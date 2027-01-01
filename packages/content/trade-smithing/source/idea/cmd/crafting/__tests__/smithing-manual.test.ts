/**
 * The by-hand smithing path — heat / hammer / quench over the workpiece
 * (the ingot IS the build buffer). Covers: heat latches the reached K
 * (and declines with no fire); hammer declines without a hammer/anvil
 * and banks the forming work once; quench reverse-matches and mints the
 * recipe output (material + mass flowed from the workpiece, workpiece
 * consumed); an off-spec build (heat too low for the knife's 1400 K)
 * mints the generic worked lump with `recipeId ''`; and a barge-in
 * mid-step leaves the buffer partial.
 */

import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import HeatController from '@saxonberg/server/mud/platform/idea/cmd/crafting/HeatController';
import HammerController from '../HammerController';
import QuenchController from '../QuenchController';
import { SchedulerApi } from '@saxonberg/server/mud/api/scheduler';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Material from '@saxonberg/server/mud/lib/material/Material';
import BarStock from '../../../../thing/BarStock';
import Casting from '@saxonberg/server/mud/platform/thing/MetalCasting';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import RecipeCatalogue from '@saxonberg/server/mud/platform/idea/catalogue/RecipeCatalogue';
import {
  TestActor,
  TestKnife,
  IRON,
  standUpBranchHarness,
  type BranchHarness,
  makeContext,
  ref,
  many,
  completeStep,
  makeLitForge,
  makeTool,
} from '@saxonberg/server/mud/platform/idea/cmd/crafting/__tests__/branch-fixtures';

/** Run a controller execute with `actor` tagged as the acting author. */
async function executeAs(
  who: Stuff,
  fn: () => void | Promise<void>,
): Promise<void> {
  await ExecutionContextApi.runRoot(null, 'test', async () => {
    ExecutionContextApi.tagActingAuthor(who);
    await fn();
  }, { acting: { boundary: 'test' } });
}
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';

let seq = 0;
let harness: BranchHarness;
let room: TestActor;
let actor: TestActor;

function makeIngot(massKg = 0.5): BarStock {
  const i = makeStuff(() => new BarStock());
  i.setMass(Quantity.of(massKg, 'kg'));
  i.setMaterial(
    StuffApi.findByTemplatePath<Material>(IRON) as unknown as Material,
  );
  return i;
}

beforeEach(async () => {
  harness = await standUpBranchHarness();
  room = makeStuff(() => new TestActor());
  actor = makeStuffAtPath(() => new TestActor(), `/platform/agent/Avatar/smith-${seq++}`);
  ContainmentApi.move(actor, room);
});

afterEach(() => {
  SchedulerApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  vi.restoreAllMocks();
});

describe('the by-hand smithing path', () => {
  it('heat latches the reached K; declines with no fire', async () => {
    const ingot = makeIngot();
    ContainmentApi.move(ingot, room);

    // No fire → diegetic decline, nothing latched.
    const cold = makeContext(actor, room, 'heat ingot');
    await executeAs(actor, () =>
      TestHarnessApi.actAs(cold.commandGiver, () => makeStuff(() => new HeatController()).execute(
        { target: ref(ingot, 'ingot') } as never,
        cold,
      )),
    );
    expect(
      cold.getNotes().some((n) => n.kind === 'controller-rejected'),
    ).toBe(true);
    expect(ingot.getHeatedToK()).toBe(0);

    // A lit, bellowsed forge → the step latches 2080 K at completion.
    ContainmentApi.move(makeLitForge(true), room);
    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HeatController()).execute({ target: ref(ingot, 'ingot') } as never, ctx$)))(makeContext(actor, room, 'heat ingot')),
    );
    expect(ingot.getHeatedToK()).toBe(0); // not at dispatch —
    await completeStep(4000);
    expect(ingot.getHeatedToK()).toBeCloseTo(2080, 6); // — at completion
  });

  it('hammer declines without hammer/anvil, banks the forming work once', async () => {
    const ingot = makeIngot();
    ContainmentApi.move(ingot, room);
    ContainmentApi.move(makeLitForge(true), room);
    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HeatController()).execute({ target: ref(ingot, 'ingot') } as never, ctx$)))(makeContext(actor, room, 'heat ingot')),
    );
    await completeStep(4000);

    // No hammer/anvil → decline.
    const bare = makeContext(actor, room, 'hammer ingot');
    await executeAs(actor, () =>
      TestHarnessApi.actAs(bare.commandGiver, () => makeStuff(() => new HammerController()).execute(
        { target: ref(ingot, 'ingot') } as never,
        bare,
      )),
    );
    expect(
      bare.getNotes().some((n) => n.kind === 'controller-rejected'),
    ).toBe(true);
    expect(ingot.isBuildEmpty()).toBe(true);

    // Hammer + anvil in reach → the forming work banks the workpiece once.
    const striker = makeTool('striking');
    const anvil = makeTool('anvil');
    ContainmentApi.move(striker, room);
    ContainmentApi.move(anvil, room);
    for (let i = 0; i < 2; i++) {
      await executeAs(actor, () =>
        ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HammerController()).execute({
            target: ref(ingot, 'ingot'),
            striker: many(striker),
            anvil: many(anvil),
          } as never, ctx$)))(makeContext(actor, room, 'hammer ingot')),
      );
      await completeStep(5000);
    }
    const contributions = ingot.getContributions();
    expect(contributions).toHaveLength(1); // hammering more never multiplies
    expect(contributions[0]).toMatchObject({ kind: 'item', count: 1 });
    expect(contributions[0]!.tags).toContain('ferrous');
  });

  it('quench mints the recipe-matched knife: material flowed, workpiece consumed', async () => {
    const ingot = makeIngot(0.5);
    ContainmentApi.move(ingot, room);
    ContainmentApi.move(makeLitForge(true), room); // 2080 K ≥ the 1400 gate
    const striker = makeTool('striking');
    const anvil = makeTool('anvil');
    ContainmentApi.move(striker, room);
    ContainmentApi.move(anvil, room);

    for (const [Ctor, ms] of [
      [HeatController, 4000],
      [HammerController, 5000],
      [QuenchController, 2500],
    ] as const) {
      await executeAs(actor, () =>
        ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new Ctor()).execute({
            target: ref(ingot, 'ingot'),
            striker: many(striker),
            anvil: many(anvil),
          } as never, ctx$)))(makeContext(actor, room, 'step')),
      );
      await completeStep(ms);
    }

    // The knife: in the maker's hands, iron, the ingot's mass, stamped.
    const knife = actor.getContents().find((c) => c instanceof TestKnife);
    expect(knife).toBeDefined();
    if (!knife || !MixinApi.isTangible(knife)) return;
    expect(knife.getMaterial()?.getName()).toBe('iron');
    expect(knife.getMass().rawValue()).toBeCloseTo(0.5, 9);
    expect((knife as unknown as { getRecipe(): string }).getRecipe()).toBe(
      'belt-knife',
    );
    expect(ingot.isDestroyed()).toBe(true);
  });

  it('an off-spec build (heat too low) mints the generic worked lump', async () => {
    const ingot = makeIngot(0.5);
    ContainmentApi.move(ingot, room);
    ContainmentApi.move(makeLitForge(false), room); // 1300 K < the 1400 gate
    const striker = makeTool('striking');
    const anvil = makeTool('anvil');
    ContainmentApi.move(striker, room);
    ContainmentApi.move(anvil, room);

    for (const [Ctor, ms] of [
      [HeatController, 4000],
      [HammerController, 5000],
      [QuenchController, 2500],
    ] as const) {
      await executeAs(actor, () =>
        ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new Ctor()).execute({
            target: ref(ingot, 'ingot'),
            striker: many(striker),
            anvil: many(anvil),
          } as never, ctx$)))(makeContext(actor, room, 'step')),
      );
      await completeStep(ms);
    }

    const lump = actor.getContents().find((c) => c instanceof Casting);
    expect(lump).toBeDefined();
    if (!lump || !MixinApi.isTangible(lump)) return;
    expect(lump.getMaterial()?.getName()).toBe('iron'); // matter conserved
    expect(lump.getMass().rawValue()).toBeCloseTo(0.5, 9);
    // No mark on a lump: a casting is a made thing (B95), and an off-spec
    // build stamps no maker or recipe on it.
    if (MixinApi.isCrafted(lump)) {
      expect(lump.getMaker()).toBe('');
      expect(lump.getRecipe()).toBe('');
    }
    expect(ingot.isDestroyed()).toBe(true);
  });

  it('the work determines the form: the hottest satisfied recipe wins', async () => {
    // The smithing ladder's ambiguity: poker (700 K) and knife (1400 K)
    // are both one ferrous item — only the heat gates differ.
    harness.store['recipes']!.push({
      recipeId: 'fire-poker',
      name: 'Fire Poker',
      keywords: ['poker'],
      inputSlots: [
        { slot: 'stock', category: 'ferrous', minGrade: 'poor', kind: 'item', count: 1 },
      ],
      toolCapabilities: ['striking', 'anvil'],
      outputTemplate: '/stuff/thing/arms/fire-poker',
      outputMaterial: '',
      baseGradeBand: '',
      requiresHeatK: 700,
      outputApplication: 'tangible',
      difficulty: 'trivial',
      discipline: 'smithing',
    });
    await StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!.warm();

    const striker = makeTool('striking');
    const anvil = makeTool('anvil');
    ContainmentApi.move(striker, room);
    ContainmentApi.move(anvil, room);

    // Worked at knife heat (bellowsed, 2080 K) → the knife, not the poker.
    ContainmentApi.move(makeLitForge(true), room);
    const hot = makeIngot();
    ContainmentApi.move(hot, room);
    for (const [Ctor, ms] of [
      [HeatController, 4000],
      [HammerController, 5000],
      [QuenchController, 2500],
    ] as const) {
      await executeAs(actor, () =>
        ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new Ctor()).execute({
            target: ref(hot, 'ingot'),
            striker: many(striker),
            anvil: many(anvil),
          } as never, ctx$)))(makeContext(actor, room, 'step')),
      );
      await completeStep(ms);
    }
    const first = actor
      .getContents()
      .find((c) => c instanceof TestKnife) as TestKnife;
    expect(
      (first as unknown as { getRecipe(): string }).getRecipe(),
    ).toBe('belt-knife');

    // Worked at banked heat only (1300 K < the knife's 1400) → the poker.
    const room2 = makeStuff(() => new TestActor());
    ContainmentApi.move(actor, room2);
    ContainmentApi.move(makeLitForge(false), room2);
    const striker2 = makeTool('striking');
    const anvil2 = makeTool('anvil');
    ContainmentApi.move(striker2, room2);
    ContainmentApi.move(anvil2, room2);
    const cool = makeIngot();
    ContainmentApi.move(cool, room2);
    for (const [Ctor, ms] of [
      [HeatController, 4000],
      [HammerController, 5000],
      [QuenchController, 2500],
    ] as const) {
      await executeAs(actor, () =>
        ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new Ctor()).execute({
            target: ref(cool, 'ingot'),
            striker: many(striker2),
            anvil: many(anvil2),
          } as never, ctx$)))(makeContext(actor, room2, 'step')),
      );
      await completeStep(ms);
    }
    const minted = actor
      .getContents()
      .filter((c) => c instanceof TestKnife)
      .map((c) => (c as unknown as { getRecipe(): string }).getRecipe());
    expect(minted).toContain('fire-poker');
  });

  it('a barge-in mid-step leaves the buffer partial', async () => {
    const ingot = makeIngot();
    ContainmentApi.move(ingot, room);
    ContainmentApi.move(makeLitForge(true), room);
    await executeAs(actor, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HeatController()).execute({ target: ref(ingot, 'ingot') } as never, ctx$)))(makeContext(actor, room, 'heat ingot')),
    );
    // Barge in before the heat completes: nothing latches.
    SchedulerApi.cancelAll(actor);
    await completeStep(4000);
    expect(ingot.getHeatedToK()).toBe(0);
    expect(ingot.isBuildEmpty()).toBe(true);
    expect(ingot.isDestroyed()).toBe(false);
  });
});
