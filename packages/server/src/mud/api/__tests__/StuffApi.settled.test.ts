/**
 * Nobody is let in until the places being stood up have stood, and one that
 * never finishes keeps nobody out for longer than the limit (#303, #68).
 */

import '../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExecutionContextApi } from '../execution-context';
import { StuffApi } from '../stuff';
import Place from '../../lib/stuff/Place';
import type { Stuff } from '../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const BAR = '/test/settled/bar';
const HAND = '/test/settled/hand';
const CELLAR = '/test/settled/cellar';

/** What each path takes to stand: a moment, or never. */
let takes: Map<string, () => Promise<void>>;
const after = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const boot = (limitMs: number): Promise<{ stood: string[]; late: string[] }> =>
  ExecutionContextApi.runRoot(null, 'system:boot', () => StuffApi.settled(limitMs), { acting: { system: 'boot' } });

beforeEach(() => {
  StuffApi.clearAll();
  takes = new Map();
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    await takes.get(path)?.();
    return makeStuffAtPath(() => new Place(), path);
  }) as never);
});
afterEach(() => vi.restoreAllMocks());

describe('StuffApi.settled — the doors wait for what is standing up', () => {
  it('is over once the last of them stands, and what that one brought up after it', async () => {
    takes.set(BAR, () => after(80));
    takes.set(HAND, () => after(80));
    // The roster's shape: the hand is fetched when his room stands, a read later.
    const hand = StuffApi.singleton<Stuff>(BAR)
      .then(() => after(40))
      .then(() => StuffApi.singleton<Stuff>(HAND));
    const { stood, late } = await boot(10_000);
    expect(late).toEqual([]);
    expect(stood).toEqual([BAR, HAND]);
    // Whoever is let in now goes into a place that stands, with no wait.
    expect(StuffApi.findByTemplatePath(BAR)?.isDestroyed()).toBe(false);
    expect(StuffApi.findByTemplatePath(HAND)).not.toBeNull();
    await hand;
  });

  it('⭐ a place that never finishes holds nobody past the limit, and is named', async () => {
    takes.set(BAR, () => after(20));
    let release = (): void => {};
    takes.set(CELLAR, () => new Promise((done) => (release = done)));
    const cellar = StuffApi.singleton<Stuff>(CELLAR);
    const bar = StuffApi.singleton<Stuff>(BAR);
    const from = Date.now();
    const { stood, late } = await boot(300);
    expect(Date.now() - from).toBeLessThan(2_000);
    expect(late).toEqual([CELLAR]);
    expect(stood).toEqual([BAR]);
    await bar;
    // It goes on standing up, and whoever asks for it has it when it does.
    release();
    expect((await cellar).getTemplatePath()).toBe(CELLAR);
  });

  it('one that fails is over, not late', async () => {
    takes.set(CELLAR, () => after(20).then(() => Promise.reject(new Error('no such row'))));
    const failed = StuffApi.singleton<Stuff>(CELLAR).catch((err: Error) => err.message);
    expect(await boot(5_000)).toEqual({ stood: [CELLAR], late: [] });
    expect(await failed).toBe('no such row');
  });

  it('only the boot may ask', async () => {
    await expect(async () =>
      ExecutionContextApi.runRoot(null, 'elsewhere', async () => StuffApi.settled(10), { acting: { system: 'test' } }),
    ).rejects.toThrow(/denied _?StuffApi\.settled/);
  });
});
