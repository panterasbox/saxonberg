/**
 * ⭐ The test harness, now that a place waits (lazy places): a person named by
 * his path is the one his room makes, never a second one standing nowhere; and
 * a place is let go on demand, by its own vetoes.
 */

import '../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestHarnessApi } from '../../../../api/test-harness';
import { StuffApi } from '../../../../api/stuff';
import { AppSettings } from '../../../../lib/config/AppSettings';
import { installV1QuantityMarshallers } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { seedKernelContentStore } from '../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { Container } from '../../../../lib/spatial/Container';

const INN = '/test/_harness';
const BAR = `${INN}/bar`;
const CHEST = `${INN}/chest`;
const KEEPER = `${INN}/keeper`;
const COIN = `${INN}/coin`;
const LONER = `${INN}/loner`;

async function world(zone: Record<string, unknown> = {}): Promise<void> {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  seedKernelContentStore([
    { path: '/platform/idea/registry/LocationGraphRegistry', class: '/platform/idea/registry/LocationGraphRegistry', data: {} },
    { path: INN, class: '/platform/idea/zone/CartesianZone', data: zone },
    {
      path: BAR,
      class: '/platform/place/Location',
      data: { shortDescription: 'bar', coords: { x: 0, y: 0, z: 0 }, cast: [KEEPER], props: [CHEST] },
    },
    { path: CHEST, class: '/platform/thing/Chest', data: { shortDescription: 'chest', props: [COIN] } },
    { path: KEEPER, class: '/platform/agent/Cast', data: { shortDescription: 'keeper' } },
    { path: LONER, class: '/platform/agent/Cast', data: { shortDescription: 'loner' } },
    { path: COIN, class: '/platform/thing/Good', data: { shortDescription: 'coin' } },
  ]);
  await AppSettings.warm();
  await StuffApi.singleton('/platform/idea/registry/LocationGraphRegistry');
}
beforeEach(() => world());
afterEach(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const placeOf = (path: string): string | null | undefined =>
  StuffApi.findAllByTemplatePath<Stuff & { getContainer(): (Stuff & Container) | null }>(path)[0]?.getContainer()?.getTemplatePath();

describe('the harness and a place nobody has stood', () => {
  it('⭐⭐ a person named by his path is the one his room makes: one body, in that room', async () => {
    await TestHarnessApi.bodyReport(KEEPER, null);
    expect(StuffApi.findAllByTemplatePath(KEEPER)).toHaveLength(1);
    expect(placeOf(KEEPER)).toBe(BAR);
  });

  it('whoever stands already is that one, and nothing is made for him', async () => {
    await StuffApi.singleton(KEEPER);
    await TestHarnessApi.bodyReport(KEEPER, null);
    expect(StuffApi.findAllByTemplatePath(BAR)).toHaveLength(0);
  });

  it('a person no room is written to hold is loaded by himself, as before', async () => {
    await TestHarnessApi.bodyReport(LONER, null);
    expect(StuffApi.findAllByTemplatePath(LONER)).toHaveLength(1);
  });

  it('⭐ a place is let go with what is in it, innermost first', async () => {
    await StuffApi.singleton(BAR);
    // The keeper, the coin, the chest that held it, and the bar.
    expect(await TestHarnessApi.evict(BAR)).toEqual({ culled: 4, held: null });
    expect(StuffApi.findAllByTemplatePath(BAR)).toHaveLength(0);
  });

  it('⭐ …unless a veto holds it, and then it says which', async () => {
    await world({ props: [BAR] });
    await StuffApi.singleton(BAR);
    expect((await TestHarnessApi.evict(BAR)).held).toBe(`${BAR}: its zone keeps it standing`);
    expect(StuffApi.findAllByTemplatePath(BAR)).toHaveLength(1);
  });
});

describe('the harness stands a place', () => {
  it('⭐ with no method, and whoever belongs in it is there; a person in it is not made twice', async () => {
    expect(await TestHarnessApi.stage(BAR, null)).toEqual({ path: BAR, method: null, result: null });
    expect(placeOf(KEEPER)).toBe(BAR);
    await TestHarnessApi.stage(BAR, null);
    expect(StuffApi.findAllByTemplatePath(KEEPER)).toHaveLength(1);
  });
});
