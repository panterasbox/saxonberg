/**
 * HotReloadApi.reloadSet under the REAL loader hook (live-ops W5, D17).
 *
 * ⚠ Vitest runs no loader hook (`preload.js` skips registration under it),
 * so nothing in-process here can exercise the `resolve` hook that
 * re-points a set's imports. This test writes a fixture tree, spawns
 * `tsx` on `fixtures/hot-reload-set-child.ts` — which registers the hook
 * as the server does — and asserts on the one JSON line it prints:
 *
 *   - a mixin + its leaf: the reloaded leaf composes the NEW mixin;
 *   - a three-deep chain (`Deeper → Mid → Leaf`), each the generation's own;
 *   - a literal `import()` and a two-file cycle land on the new copy;
 *   - a file outside the set, and an object standing before the reload,
 *     keep the old; a module outside the set is shared, not copied;
 *   - each file of the set evaluates exactly once;
 *   - the reloaded class keeps its plain module id and passes a
 *     `FromModule` gate naming it (W0 check 3's fix);
 *   - `MixinApi.assertComposable` fires on the re-evaluated leaf whose new
 *     mixin forbids the composition, and not on the standing one;
 *   - the gate: a call outside the `update` system root is refused;
 *   - a throw in the LAST file of a set commits nothing.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'child_process';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const SERVER = join(here, '..', '..', '..', '..');
/** Under the gitignored `fixtures/hot-reload/`, inside `mud/` so the loader stamps it. */
const WORK = join(here, 'fixtures', 'hot-reload', `set-${process.pid}`);

const COUNT = (name: string): string =>
  `(globalThis as { __evals?: Record<string, number> }).__evals ??= {};\n` +
  `(globalThis as { __evals: Record<string, number> }).__evals.${name} = ((globalThis as { __evals: Record<string, number> }).__evals.${name} ?? 0) + 1;\n`;

/** The fixture tree, `name → source`. */
const TREE: Record<string, string> = {
  base: `${COUNT('base')}export const registry: Map<string, number> = new Map();\nexport class Base { id: number = 1; }\n`,
  mixin:
    `${COUNT('mixin')}export const tag: string = 'v1';\n` +
    `type Ctor = new (...a: any[]) => object;\n` +
    `export function Mixin<T extends Ctor>(B: T) { return class extends B { /*V2*/ who(): string { return 'mixin-' + tag; } }; }\n`,
  leaf:
    `import { Mixin } from './mixin';\nimport { Base, registry } from './base';\n${COUNT('leaf')}` +
    `registry.set('leaf', (registry.get('leaf') ?? 0) + 1);\n` +
    `export class Leaf extends Mixin(Base) {}\nexport const baseRef = Base;\n`,
  deep: `import { Leaf } from './leaf';\n${COUNT('deep')}export class Mid extends Leaf {}\n`,
  deeper: `import { Mid } from './deep';\n${COUNT('deeper')}export class Deeper extends Mid {}\n`,
  cycA:
    `import { b } from './cycB';\nimport { Mixin } from './mixin';\n${COUNT('cycA')}` +
    `export const a = (): string => 'A:' + new (Mixin(class {}))().who() + ':' + b();\n`,
  cycB: `import { a } from './cycA';\n${COUNT('cycB')}export const b = (): string => 'B';\nexport const callA = (): string => a();\n`,
  dyn:
    `${COUNT('dyn')}export async function make() {\n` +
    `  const { Mixin } = await import('./mixin');\n  const { Base } = await import('./base');\n` +
    `  return class extends Mixin(Base) {};\n}\n`,
  outside: `import { Mixin } from './mixin';\nimport { Base } from './base';\n${COUNT('outside')}export class Outside extends Mixin(Base) {}\n`,
  thrower: `import { tag } from './mixin';\n${COUNT('thrower')}if (tag === 'v3') throw new Error('thrower: v3 is refused');\nexport const ok = true;\n`,
};

interface Readings {
  boot: Record<string, string>;
  ungated: string;
  gen1: Record<string, unknown> & { evalDelta: Record<string, number> };
  gen2: Record<string, unknown>;
}

let readings: Readings;

beforeAll(() => {
  mkdirSync(WORK, { recursive: true });
  for (const [name, source] of Object.entries(TREE)) writeFileSync(join(WORK, `${name}.ts`), source);
  const env = { ...process.env };
  delete env.VITEST;
  delete env.NODE_OPTIONS;
  const run = spawnSync(
    join(SERVER, 'node_modules', '.bin', 'tsx'),
    [join(here, 'fixtures', 'hot-reload-set-child.ts'), WORK],
    { cwd: SERVER, env, encoding: 'utf8', timeout: 120_000 },
  );
  const line = run.stdout.split('\n').reverse().find((l) => l.startsWith('{'));
  if (run.status !== 0 || line === undefined) {
    throw new Error(`the child failed (${run.status}):\n${run.stdout}\n${run.stderr}`);
  }
  readings = JSON.parse(line) as Readings;
}, 150_000);

afterAll(() => {
  rmSync(WORK, { recursive: true, force: true });
});

describe('HotReloadApi.reloadSet — under the real loader hook', () => {
  it('reads v1 everywhere before the change', () => {
    expect(readings.boot).toEqual({
      leaf: 'mixin-v1',
      deeper: 'mixin-v1',
      dyn: 'mixin-v1',
      cycle: 'A:mixin-v1:B',
      outside: 'mixin-v1',
    });
  });

  it('refuses a call made outside the update system root', () => {
    expect(readings.ungated).not.toBe('ok');
  });

  it('a reloaded leaf composes the NEW mixin — and so do a three-deep chain, import() and a cycle', () => {
    const g = readings.gen1;
    expect(g.reloaded).toBe(7);
    expect(g.leaf).toBe('mixin-v2');
    expect(g.deeper).toBe('mixin-v2');
    expect(g.chain).toBe(true);
    expect(g.dyn).toBe('mixin-v2');
    expect(g.cycle).toBe('A:mixin-v2:B');
  });

  it('a file outside the set and an object standing before the reload keep the OLD', () => {
    expect(readings.gen1.outsideKeepsOld).toBe('mixin-v1');
    expect(readings.gen1.standingKeepsOld).toBe('mixin-v1');
  });

  it('a module outside the set is shared, and each file of the set evaluates exactly once', () => {
    const g = readings.gen1;
    expect(g.baseShared).toBe(true);
    expect(g.evalDelta).toEqual({
      base: 0,
      mixin: 1,
      leaf: 1,
      deep: 1,
      deeper: 1,
      cycA: 1,
      cycB: 1,
      dyn: 1,
      outside: 0,
    });
    // ⚠ The leaf's write into the SHARED registry ran again — what D17's
    // state check exists for.
    expect(g.sharedRegistryWrites).toBe(2);
    expect(g.isCurrent).toBe(true);
    // Only the pack installer and the follower's root may ask.
    expect(g.isCurrentUngated).not.toBe('ok');
  });

  it('the reloaded class stamps its plain module id and passes a FromModule gate naming it', () => {
    const g = readings.gen1;
    expect(g.leafModuleId).toBe(g.oldLeafModuleId);
    expect(String(g.leafModuleId)).toMatch(/\/fixtures\/hot-reload\/set-\d+\/leaf#Leaf$/);
    expect(String(g.leafModuleId)).not.toContain('?');
    expect(g.fromModuleAdmitsNew).toBe(true);
  });

  it('MixinApi.assertComposable fires on the re-evaluated leaf, not the standing one', () => {
    expect(readings.gen1.composeNew).toBe('mixin v2 forbids Leaf');
    expect(readings.gen1.composeOld).toBe('ok');
  });

  it('a throw in the last file of a set commits nothing', () => {
    const g = readings.gen2;
    expect(g.failed).toContain('thrower: v3 is refused');
    expect(g.leafStillGen1).toBe(true);
    expect(g.leafStillV2).toBe('mixin-v2');
    expect(g.mixinNotCurrent).toBe(false);
  });
});
