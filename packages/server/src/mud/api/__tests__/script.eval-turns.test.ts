/**
 * ⭐⭐ One land, one eval at a time (sweep-2 review).
 *
 * Two people running `eval` against the same land at the same moment used to
 * leave two scratches at one path, and from then on every `eval` there said
 * only *Something went wrong there.* until a reboot: the old scratch was
 * destroyed, then both minted. The scratch is real, and so is the code it
 * runs; only its row is stood in, with the wait a real clone has.
 */

import '../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EvalScript from '../../platform/idea/EvalScript';
import { Idea } from '../../lib/stuff/Idea';
import { ScriptApi } from '../script';
import { StuffApi } from '../stuff';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const PATH = '/world/testbed/land/_eval';
class Somebody extends Idea {
  public pause(): Promise<void> {
    return new Promise((done) => setTimeout(done, 40));
  }
}

const scratches = (): number => StuffApi.findAllByTemplatePath(PATH).length;
const evaluate = (code: string | null): Promise<unknown> =>
  ScriptApi.withEvalScratch(PATH, code, async (scratch) =>
    scratch === null ? 'none' : (await scratch.runReporting(makeStuff(() => new Somebody()), { timeoutMs: 2000 })).value,
  );

beforeEach(() => {
  StuffApi.clearAll();
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (row: string, _ctx: unknown, opts: { asIdentityPath: string }) => {
    await new Promise((done) => setTimeout(done, 5));
    return makeStuffAtPath(() => new EvalScript(), row, opts.asIdentityPath);
  }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('eval on one land', () => {
  it('⭐⭐ two at once each get their own answer, one scratch is left, and a third works', async () => {
    const slow = evaluate('await this.pause(); return "first"');
    const quick = evaluate('"second"');
    expect(await Promise.all([slow, quick])).toEqual(['first', 'second']);
    expect(scratches()).toBe(1);
    expect(await evaluate('"third"')).toBe('third');
    expect(await evaluate(null)).toBe('third');
    expect(scratches()).toBe(1);
  });

  it('⭐ whatever is found at the path is cleared, however many', async () => {
    for (const _ of [1, 2]) makeStuffAtPath(() => new EvalScript(), '/platform/idea/EvalScript', PATH);
    expect(scratches()).toBe(2);
    expect(await evaluate('1 + 1')).toBe(2);
    expect(scratches()).toBe(1);
  });

  it('one that fails gives up its turn, and another land never waits', async () => {
    const failed = evaluate('throw new Error("mine")');
    const next = evaluate('"after"');
    await expect(failed).rejects.toThrow('mine');
    expect(await next).toBe('after');

    let elsewhere = '';
    const held = ScriptApi.withEvalScratch(PATH, '1', async () => {
      elsewhere = await ScriptApi.withEvalScratch('/world/testbed/other/_eval', '2', async () => 'ran');
    });
    await held;
    expect(elsewhere).toBe('ran');
  });
});
