/**
 * ⭐ The bar's tools are kitchen tools (thing-rows W6): the muddler, the
 * strainer, the bar spoon and the citrus press touch what goes in a drink,
 * so they can get dirty, be washed, and carry contamination from one build
 * to the next (`KitchenTool` = `Tool` + `Soilable` + `Contaminable`).
 *
 * ⚠ What this does NOT yet prove is that USING the muddler dirties it:
 * nothing in the manual build (or the craft) deposits dirt on a tool, and
 * which dirt a muddled build leaves is not decided (thing-rows W6, stopped
 * as a product gap). The wash half is here.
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
