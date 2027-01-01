/** `test:near` routes a changed pack module to that pack's own suite: on real paths, so a moved layout is seen. */
import { relative, resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { CONTENT, rowFile, sourceFile } from '../pack-roots';
import { selectNear } from '../test-near';

const repo = (file: string): string => relative(resolve(CONTENT, '..', '..'), file);

describe('test:near', () => {
  it("⭐ a pack's module selects the tests beside it, in the pack's own package", () => {
    const module = repo(sourceFile('/trade/mining/thing/ClaimsRegister'));
    const { targets, packTargets, skippedOutsideServer } = selectNear([module]);
    const dir = module.split('/').slice(3, -1).join('/');
    expect([...packTargets]).toEqual([['trade-mining', new Set([`${dir}/__tests__`])]]);
    expect([targets.size, skippedOutsideServer]).toEqual([0, 0]);
  });

  it("a pack's test selects itself, unless the folder beside it is selected too", () => {
    const own = 'packages/server/scripts/__tests__/test-near.test.ts';
    expect([...selectNear([own]).targets]).toEqual(['scripts/__tests__/test-near.test.ts']);
    expect([...selectNear([own, 'packages/server/scripts/test-near.ts']).targets]).toEqual(['scripts/__tests__']);
  });

  it('a row selects nothing: no test imports one', () => {
    const { targets, packTargets, skippedOutsideServer } = selectNear([repo(rowFile('/trade/hospitality/thing/back-bar'))]);
    expect([targets.size, packTargets.size, skippedOutsideServer]).toEqual([0, 0, 1]);
  });
});
