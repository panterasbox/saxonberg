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
 * government. ⭐ Since culture-language (ruling 31) the realm row,
 * `/address/terminus`, ships with the `cultures` pack — Terminus is the
 * alpha culture's homeland, an empty locality in a live world — and
 * test-fixtures ships the other three beneath and beside it.
 *
 * Recorded as left in the platform (the requirements' list, plus one the
 * document tree forces): the city's ship register and its four filed
 * entries (a pack's documents land at `root + key`, and the register's book
 * is `/platform/ships/terminus-city` owned by `/platform`), the reserve's
 * Terminus counters, the constabulary's lines and two kernel defaults.
 */
import { describe, it, expect } from 'vitest';
import { packFiles } from '../../../../scripts/pack-roots';

/** Whether a pack ships a row at an address. */
const ships = (pack: string, address: string): boolean => ROWS.some((f) => f.pack === pack && f.address === address);
const ROWS = packFiles().filter((f) => f.tree === 'content');

const MOVED = [
  '/address/terminus',
  '/address/terminus/city',
  '/platform/idea/Government/terminus-realm',
  '/platform/idea/Government/terminus-city',
];

describe('Terminus ships with the test-fixtures pack', () => {
  it('the platform pack ships no Terminus locality or government', () => {
    for (const rel of MOVED) expect(ships('platform', rel), rel).toBe(false);
    for (const dir of ['/address', '/platform/idea/Government']) {
      const rows = ROWS.filter((f) => f.pack === 'platform' && f.address.startsWith(`${dir}/`) && /terminus/.test(f.address));
      expect(rows.map((f) => f.address), dir).toEqual([]);
    }
  });

  it('the cultures pack ships the realm locality; test-fixtures ships the other three', () => {
    const [realm, ...rest] = MOVED;
    expect(ships('cultures', realm!)).toBe(true);
    expect(ships('test-fixtures', realm!)).toBe(false);
    for (const rel of rest) expect(ships('test-fixtures', rel), rel).toBe(true);
  });
});
