/**
 * ⭐ The bar's tools are kitchen tools (thing-rows W6): the muddler, the
 * strainer, the bar spoon and the citrus press touch what goes in a drink,
 * so they can get dirty, be washed, and carry contamination from one build
 * to the next (`KitchenTool` = `Tool` + `Soilable` + `Contaminable`).
 *
 * ⭐ And USING one dirties it (thing-rows W7): `muddle` hands its muddler
 * the use (`Tooled.afterUse`), and a kitchen tool takes a film of grease
 * from what it worked — it reads used, and a wash takes it off.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { rememberShippedDirt } from '@saxonberg/server/mud/lib/cleanliness/__tests__/soil-fixtures';
import type { WashCleanser } from '@saxonberg/server/mud/lib/cleanliness/Soilable';
import type { CleanserDescriptor } from '@saxonberg/server/mud/lib/cleanliness/Cleanser';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { SchedulerApi } from '@saxonberg/server/mud/api/scheduler';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import {
  TestActor,
  makeContext,
  ref,
  many,
  completeStep,
  standUpBranchHarness,
} from '@saxonberg/server/mud/platform/idea/cmd/crafting/__tests__/branch-fixtures';
import MuddleController from '../idea/cmd/crafting/MuddleController';
import CocktailShaker from '../thing/CocktailShaker';
import Muddler from '../thing/Muddler';
import Strainer from '../thing/Strainer';

const SOAP: WashCleanser = {
  row: {
    agent: 'soap', key: 'soap', action: 'surfactant', damages: [], hardWaterPenalty: true,
    softens: false, consumesPerWash: 0, skinHarshness: 0, ambient: false,
  } as unknown as CleanserDescriptor,
  materialPath: null,
};

const here = dirname(fileURLToPath(import.meta.url));
const THINGS = join(here, '..', '..', 'content', 'trade', 'hospitality', 'thing');

describe('the bar tools are kitchen tools', () => {
  beforeEach(() => {
    rememberShippedDirt();
    installV1QuantityMarshallers();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('the spoon and the citrus press are kitchen-tool rows', () => {
    for (const leaf of ['bar-spoon', 'juicer']) {
      const row = YAML.parse(readFileSync(join(THINGS, `${leaf}.yaml`), 'utf-8')) as { class: string };
      expect(row.class).toBe('/platform/thing/KitchenTool');
    }
  });

  it('the muddler and the strainer can be soiled and carry contamination', () => {
    for (const tool of [makeStuff(() => new Muddler()), makeStuff(() => new Strainer())]) {
      expect(MixinApi.isTool(tool)).toBe(true);
      expect(MixinApi.isSoilable(tool)).toBe(true);
      expect(MixinApi.isContaminable(tool)).toBe(true);
    }
  });

  it('⭐ a soiled muddler reads soiled, and washes clean', () => {
    const muddler = makeStuff(() => new Muddler());
    muddler.setShortDescription('muddler');
    muddler.soil('/platform/dirt/grease', 0.4);
    expect(muddler.soilLookLine()).toMatch(/greasy/);
    expect(muddler.soilBand()).not.toBe('clean');
    // Hot water and soap, scrubbed — grease answers a surfactant.
    muddler.washSite({ waterK: 323, hardnessDgh: 4, cleansers: [SOAP], effort: 3 });
    expect(muddler.soilBand()).toBe('clean');
  });
});

describe('a used muddler is a dirty one', () => {
  beforeEach(async () => {
    await standUpBranchHarness();
    rememberShippedDirt();
  });
  afterEach(() => {
    SchedulerApi._clearAllForTesting();
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
  });

  it('⭐ muddle with the muddler → it reads used → wash → clean', async () => {
    const room = makeStuff(() => new TestActor());
    const actor = makeStuffAtPath(() => new TestActor(), '/platform/agent/Avatar/keeper-muddle');
    ContainmentApi.move(actor, room);
    const shaker = makeStuff(() => new CocktailShaker());
    ContainmentApi.move(shaker, room);
    shaker.addContribution({ category: 'rum', measureL: 0.05, gradeBand: 'fair' });
    const muddler = makeStuff(() => new Muddler());
    muddler.setShortDescription('muddler');
    muddler.setCapabilities(['muddler']);
    ContainmentApi.move(muddler, actor);
    expect(muddler.soilLookLine()).toBe('');

    const ctx = makeContext(actor, room, 'muddle');
    await ExecutionContextApi.runRoot(null, 'test', async () => {
      ExecutionContextApi.tagActingAuthor(actor);
      await TestHarnessApi.actAs(ctx.commandGiver, () =>
        makeStuff(() => new MuddleController()).execute(
          { vessel: ref(shaker, 'shaker'), muddler: many(muddler) } as never,
          ctx,
        ),
      );
    }, { acting: { boundary: 'test' } });
    // Nothing until the step completes: an aborted muddle used nothing.
    expect(muddler.soilLookLine()).toBe('');
    await completeStep(6000);
    expect(shaker.getBuildMethod()).toBe('muddled');

    // It reads used: the shipped look line for a soiled thing.
    expect(muddler.soilLookLine()).toMatch(/greasy/);
    expect(muddler.cleanTier()).toBe('dirty');

    muddler.washSite({ waterK: 323, hardnessDgh: 4, cleansers: [SOAP], effort: 3 });
    expect(muddler.soilBand()).toBe('clean');
    expect(muddler.soilLookLine()).toBe('');
  });
});
