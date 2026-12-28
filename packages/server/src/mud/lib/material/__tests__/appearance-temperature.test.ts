/**
 * How a food or a drink LOOKS never says how warm it is: that is the thing's own
 * temperature, read off it, and a jug out of the ice box held milk *faintly warm*.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../content');
const WARMTH = /\b(steaming|lukewarm|chilled|icy|cool|cold|hot|(still|faintly) warm)\b/;

/** Every material row a pack ships, by path. */
function rowsOf(root: string): string[] {
  if (!existsSync(join(CONTENT, root))) return [];
  return readdirSync(join(CONTENT, root), { recursive: true, encoding: 'utf8' })
    .filter((file) => /idea\/material\/.*\.yaml$/.test(file))
    .map((file) => `${root}/${file}`);
}

describe('a food looks the same hot or cold', () => {
  it('no material anybody tastes states a temperature', () => {
    const tasted = readdirSync(CONTENT).flatMap((pack) => rowsOf(`${pack}/content`)).flatMap((path) => {
      const data = (parse(readFileSync(join(CONTENT, path), 'utf8')) as { data?: Record<string, unknown> }).data ?? {};
      return data.tastes && typeof data.appearance === 'string' ? [{ path, appearance: data.appearance }] : [];
    });
    expect(tasted.length).toBeGreaterThan(50);
    expect(tasted.filter((row) => WARMTH.test(row.appearance))).toEqual([]);
  });
});
