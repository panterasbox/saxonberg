/**
 * ⭐ The launch-world fold holds (launch-world-fold W2).
 *
 * Ten placeholder packs folded into this one test-only pack, so a live
 * world boots with none of them. This holds the fold against a sibling
 * merge re-creating a folded directory, against a live pack growing a
 * dependency on this one, and against a class appearing under one of the
 * two title extents that alias this pack's `src/` (D4: `/world/testbed`
 * and `/world/newbie-wilds` sit outside the root `/world/terminus`, so a
 * class for either needs its own pack).
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import YAML from 'yaml';

const PACKS = fileURLToPath(new URL('../../../', import.meta.url));
const REPO = join(PACKS, '..', '..');
const CONTENT = fileURLToPath(new URL('../../content/', import.meta.url));

const FOLDED = [
  'terminus',
  'eternal-university',
  'hearthworks',
  'hearts-delight',
  'hinkley-hills',
  'hollow-mere',
  'waponi-woo',
  'rejection',
  'newbie-wilds',
  'world-seed',
];

const json = (file: string): { dependencies?: Record<string, string> } =>
  JSON.parse(readFileSync(file, 'utf8')) as { dependencies?: Record<string, string> };

function yamls(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? yamls(p) : p.endsWith('.yaml') ? [p] : [];
  });
}

describe('the launch-world fold', () => {
  it('the ten folded pack directories do not exist', () => {
    for (const id of FOLDED) expect(existsSync(join(PACKS, id)), id).toBe(false);
  });

  it('the deployment manifest lists none of the ten', () => {
    const deps = Object.keys(json(join(REPO, 'package.json')).dependencies ?? {});
    for (const id of FOLDED) expect(deps, id).not.toContain(`@saxonberg/content-${id}`);
  });

  it('no pack without testOnly depends on test-fixtures', () => {
    for (const id of readdirSync(PACKS)) {
      const manifest = join(PACKS, id, 'pack.yaml');
      const pkg = join(PACKS, id, 'package.json');
      if (!existsSync(manifest) || !existsSync(pkg)) continue;
      const testOnly = (YAML.parse(readFileSync(manifest, 'utf8')) as { testOnly?: boolean }).testOnly === true;
      if (testOnly) continue;
      expect(Object.keys(json(pkg).dependencies ?? {}), id).not.toContain('@saxonberg/content-test-fixtures');
    }
  });

  it('no row under /world/testbed or /world/newbie-wilds names a class under either (D4)', () => {
    const offenders: string[] = [];
    for (const root of ['world/testbed', 'world/newbie-wilds']) {
      for (const file of yamls(join(CONTENT, root))) {
        const cls = (YAML.parse(readFileSync(file, 'utf8')) as { class?: string } | null)?.class;
        if (cls && /^\/world\/(testbed|newbie-wilds)\//.test(cls)) offenders.push(`${file}: ${cls}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
