/**
 * The bell hoist (underwater C2, D26) at an edge whose water nobody has
 * stood (lazy-places W-B1): working it stands the water the bell hangs in.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Hoist from '../thing/Hoist';
import Shore from '@saxonberg/server/mud/platform/place/Shore';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { AppSettings } from '@saxonberg/server/mud/lib/config/AppSettings';
import { attachGraph } from '@saxonberg/server/mud/lib/place/__tests__/attachments-fixture';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, seedKernelContentStore } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const LAND = '/world/_dive/quay';
const BELL = '/world/_dive/thing/bell';

beforeEach(async () => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  attachGraph();
  seedKernelContentStore([
    { path: LAND, class: '/platform/idea/zone/CartesianZone', data: {} },
    {
      path: `${LAND}/edge`,
      class: '/platform/place/Shore',
      data: {
        coords: { x: 0, y: 0, z: 0 },
        exits: {
          east: { destination: `${LAND}/road` },
          down: { destination: `${LAND}/basin`, media: ['water', 'vertical'] },
        },
      },
    },
    { path: `${LAND}/road`, class: '/platform/place/Location', data: { coords: { x: 1, y: 0, z: 0 } } },
    {
      path: `${LAND}/basin`,
      class: '/platform/place/Location',
      data: { coords: { x: 0, y: 0, z: -1 }, props: [BELL] },
    },
    { path: BELL, class: '/trade/diving/thing/DivingBell', data: {} },
  ]);
  await AppSettings.warm();
});
afterEach(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the hoist at an edge whose water does not stand', () => {
  it('⭐ working it stands the water, and the bell on its cable, and no dry place', { timeout: 30_000 }, async () => {
    const edge = await StuffApi.singleton<Shore>(`${LAND}/edge`);
    const hoist = makeStuff(() => new Hoist());
    hoist.bell = BELL;
    ContainmentApi.move(hoist, edge);
    expect(hoist.getBell()).toBeNull();

    // The basin here is a plain room, so the bell, once found, is out of the water.
    const out = await hoist.pullBy(hoist, 'down');
    expect(out).toMatchObject({ ok: false, reason: 'not-in-water' });
    expect(hoist.getBell()).not.toBeNull();
    expect(StuffApi.findByTemplatePath(`${LAND}/road`)).toBeUndefined();
  });
});
