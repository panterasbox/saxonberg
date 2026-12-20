/**
 * ⭐ A world without the `test-fixtures` pack has no Terminus (idea-rows
 * D16; since launch-world-fold Terminus ships in the test-only reference
 * world).
 *
 * The realm and city Locality rows (at `/address/terminus` and
 * `/address/terminus/city` since paths W11 — a locality's address is its
 * path) and the two Terminus governments (at their `/platform/idea/…` paths,
 * which the government catalogue keys on) — the test-fixtures pack ships
 * them. So the platform pack alone ships no Terminus locality or
 * government, and test-fixtures ships all four.
 *
 * Recorded as left in the platform (the requirements' list, plus one the
 * document tree forces): the city's ship register and its four filed
 * entries (a pack's documents land at `root + key`, and the register's book
 * is `/platform/ships/terminus-city` owned by `/platform`), the reserve's
 * Terminus counters, the constabulary's lines and two kernel defaults.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const CONTENT = fileURLToPath(new URL('../../../../../content/', import.meta.url));
const at = (pack: string, rel: string) => join(CONTENT, pack, 'content', rel);

const MOVED = [
  'address/terminus.yaml',
  'address/terminus/city.yaml',
  'platform/idea/Government/terminus-realm.yaml',
  'platform/idea/Government/terminus-city.yaml',
];

describe('Terminus ships with the test-fixtures pack', () => {
  it('the platform pack ships no Terminus locality or government', () => {
    for (const rel of MOVED) expect(existsSync(at('platform', rel)), rel).toBe(false);
    for (const dir of ['address', 'platform/idea/Government']) {
      const d = at('platform', dir);
      const rows = existsSync(d) ? readdirSync(d).filter((f) => /terminus/.test(f)) : [];
      expect(rows, dir).toEqual([]);
    }
  });

  it('test-fixtures ships all four', () => {
    for (const rel of MOVED) expect(existsSync(at('test-fixtures', rel)), rel).toBe(true);
  });
});
