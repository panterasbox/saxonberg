/**
 * ⭐ **Mine air by galleries nobody has stood** (lazy-places W-B1). Each
 * working here is its row; only the one under test is made, so whatever
 * else stands was stood by the read.
 *
 *     yard (the surface) — a — b — c — … (a heading)
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type AuthoredWorking from '../../place/AuthoredWorking';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import { Agent } from '@saxonberg/server/mud/lib/stuff/Agent';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { AppSettings } from '@saxonberg/server/mud/lib/config/AppSettings';
import { attachGraph } from '@saxonberg/server/mud/lib/place/__tests__/attachments-fixture';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, seedKernelContentStore } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const MINE = '/world/_fx/mine';
const TOP = '/world/_fx/top';
const YARD = `${TOP}/yard`;
const LEAVES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm'];
const at = (leaf: string): string => `${MINE}/${leaf}`;
/** The workings standing now. */
const standing = (): string[] => LEAVES.filter((l) => StuffApi.findByTemplatePath(at(l)) !== undefined);

class Miner extends ContainableMixin(Agent) {}

/** A heading `n` galleries long off the yard; `more` adds ways by leaf. */
async function heading(n: number, more: Record<string, Record<string, unknown>> = {}): Promise<void> {
  const rows = LEAVES.slice(0, n).map((leaf, i) => ({
    path: at(leaf),
    class: '/trade/mining/place/AuthoredWorking',
    data: {
      coords: { x: 0, y: i, z: -1 },
      exits: {
        south: { destination: i === 0 ? YARD : at(LEAVES[i - 1]!) },
        ...(i + 1 < n ? { north: { destination: at(LEAVES[i + 1]!) } } : {}),
        ...more[leaf],
      },
    },
  }));
  seedKernelContentStore([
    { path: MINE, class: '/platform/idea/zone/CartesianZone', data: { deposit: '/world/_fx/lode' } },
    { path: TOP, class: '/platform/idea/zone/CartesianZone', data: {} },
    {
      path: '/world/_fx/lode',
      class: '/system/ground/idea/Deposit',
      data: { stratigraphy: [{ toZ: -4000, host: '/nature/idea/material/rock/slate' }] },
    },
    {
      path: YARD,
      class: '/platform/place/Locale',
      data: { coords: { x: 0, y: 0, z: 0 }, exits: { north: { destination: at('a') } } },
    },
    ...rows,
  ]);
  await AppSettings.warm();
}

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  attachGraph();
});
afterEach(() => {
  AppSettings._resetForTesting();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

// Each case stands real rows through the clone pipeline.
vi.setConfig({ testTimeout: 30_000 });

describe('the air of a working whose neighbors nobody has stood', () => {
  it('⭐ the yard is not stood to be breathed: the way says it leads out', async () => {
    await heading(3);
    const a = await StuffApi.singleton<AuthoredWorking>(at('a'));
    expect(await a.airAt()).toBe(1);
    expect(StuffApi.findByTemplatePath(YARD)).toBeUndefined();
    expect(standing()).toEqual(['a']);
  });

  it('⭐⭐ three galleries in, the air is what it is with all of them standing, and one deeper than the answer is not', async () => {
    await heading(6);
    const c = await StuffApi.singleton<AuthoredWorking>(at('c'));
    // Making it made no other, and it is not called foul for what it cannot see.
    expect(standing()).toEqual(['c']);
    expect(c.getInlineAtmosphere()).toBeNull();
    expect(await c.airAt()).toBeCloseTo(1 - 2 / 12);
    expect(standing()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('⭐⭐ a miner who comes into a spent heading breathes blackdamp there, whoever stands the rest', async () => {
    await heading(13);
    const far = await StuffApi.singleton<AuthoredWorking>(at('m'));
    expect(standing()).toEqual(['m']);
    ContainmentApi.move(makeStuff(() => new Miner()), far);
    await vi.waitFor(async () => expect(await BiomeApi.resolveAtmosphereFor(far)).toBe('blackdamp'), { timeout: 20_000 });
  });

  it('⭐ a gallery that will not stand leads nowhere, and the answer still comes', async () => {
    await heading(3);
    const c = await StuffApi.singleton<AuthoredWorking>(at('c'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const real = StuffApi.singleton.bind(StuffApi);
    vi.spyOn(StuffApi, 'singleton').mockImplementation(((path: string, ctx?: unknown) =>
      path === at('b') ? Promise.reject(new Error('the row is broken')) : real(path, ctx)) as never);
    expect(await c.airAt()).toBe(0);
  });

  it('⭐ a face with a way on is open, though the gallery there does not stand', async () => {
    await heading(3);
    const b = await StuffApi.singleton<AuthoredWorking>(at('b'));
    const open = (await b.facesOf()).filter((f) => f.open).map((f) => f.direction);
    expect(open.sort()).toEqual(['north', 'south']);
    expect((await b.stabilityAt()).span).toBe(2);
    expect(standing()).toEqual(['b']);
    // The yard is not ground of the workings: that face is a face, as ever.
    const a = await StuffApi.singleton<AuthoredWorking>(at('a'));
    expect((await a.facesOf()).filter((f) => f.open).map((f) => f.direction)).toEqual(['north']);
  });
});
