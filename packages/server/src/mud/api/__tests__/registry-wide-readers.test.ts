/**
 * RegistryWideReaders — ⭐ the high-water mark on who may enumerate the
 * world's registries (the scan sweep, 2026-10-14).
 *
 * Every pair in the policy is a function trusted to walk a whole mixin
 * bucket. Each is a question asked in the direction opposite to the
 * reference the content authors — *which business operates this room?*,
 * *which branch is this bank's?* — and the sweep flips them so the owner
 * answers. The count may fall and never rise: asserting the INVARIANT,
 * never a figure a later wave improves.
 */
import '../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

/**
 * ⭐ The ceiling. Lower it as each pair goes; never raise it.
 *
 * ⚠ Raised once, 12 → 13 (organism-biology, for the owner's review): the
 * test world's `testharness daylight-pin` fans out to every living body
 * (D9 — a pin is a setter, applied at once). CALLER AUDIT: the one caller
 * is a `@TestOnly` staging verb in a test world, never production; the
 * population (every living body) is genuinely global; and the alternative
 * was the bespoke `getAllObjects()` scan `lint:world-scan` forbids.
 *
 * Lowered 13 → 12 (sweep-2 W3): the tracked-collection layer's rebuild came in
 * (`/platform/idea/api/tracked#rebuild`, the one sanctioned full walk) and
 * two went — the attendant's lease sweep (a tracked index of the busy points)
 * and magic's decoy (the identifiable kinds, tracked from the rows).
 *
 * Lowered 12 → 8 (sweep-2 W9): where a bank has a branch, the business
 * roster, who works at one, and an organization by its name — each tracked now.
 *
 * Lowered 8 → 7 (sweep-2 W10): who may publish anywhere is asked of the
 * person's own seats.
 */
const HIGH_WATER = 7;

function pairs(): string[] {
  const src = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '..', 'stuff.ts'),
    'utf8',
  );
  const start = src.indexOf('const RegistryWideReaders = SecurityPolicies.AnyOf(');
  const end = src.indexOf('\n);', start);
  const block = src.slice(start, end);
  return [...block.matchAll(/FromTemplateMethod\(\s*'([^']+)',\s*'([^']+)'/g)].map(
    (m) => `${m[1]}#${m[2]}`,
  );
}

describe('RegistryWideReaders', () => {
  it('⭐ holds at or below its high-water mark', () => {
    const p = pairs();
    expect(p.length).toBeGreaterThan(0);
    expect(p.length).toBeLessThanOrEqual(HIGH_WATER);
  });
});
