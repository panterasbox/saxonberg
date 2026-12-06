/** The reason gates' word rule: a bare code is a platform reason's LEAF at any depth (row-folders D2). */
import { describe, it, expect } from 'vitest';
import { reasonRowOf } from '../check-reason-rows';

describe('reasonRowOf', () => {
  const rows = new Map<string, Set<string>>([
    ['/platform/reasons/boundary/locked', new Set(['target'])],
    ['/platform/reasons/went-wrong', new Set()],
    ['/trade/forestry/reasons/wrong-tool', new Set()],
  ]);
  it('a bare word finds the platform reason in any folder; a path finds itself', () => {
    expect(reasonRowOf('locked', rows)).toBe('/platform/reasons/boundary/locked');
    expect(reasonRowOf('went-wrong', rows)).toBe('/platform/reasons/went-wrong');
    expect(reasonRowOf('/trade/forestry/reasons/wrong-tool', rows)).toBe('/trade/forestry/reasons/wrong-tool');
  });
  it('a pack reason is never a bare word; a code nobody ships is null', () => {
    expect(reasonRowOf('wrong-tool', rows)).toBeNull();
    expect(reasonRowOf('no-such', rows)).toBeNull();
    expect(reasonRowOf('/platform/reasons/locked', rows)).toBeNull();
  });
});
