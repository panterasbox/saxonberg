/**
 * ImportGraph — the static scan's rules, the transitive dependents, and
 * D17's state and `instanceof` checks, over a fixture tree held in memory
 * (the class reads no file: its caller hands it the text).
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { ImportGraph } from '../ImportGraph';

const MUD = '/repo/packages/server/src/mud';
const WATER = '/repo/packages/content/water';

/** The fixture tree: path → source. */
const TREE = new Map<string, string>([
  [`${MUD}/lib/a/Mixin.ts`, `export function FooMixin<T>(B: T) { return B; }\n`],
  [
    `${MUD}/lib/a/Leaf.ts`,
    `import { FooMixin } from './Mixin';\nimport { Base } from '../b/Base';\nexport class Leaf extends FooMixin(Base) {}\n`,
  ],
  [`${MUD}/lib/b/Base.ts`, `export class Base {}\n`],
  [`${MUD}/lib/b/Shape.ts`, `export interface Shape { n: number }\nexport class Box {}\n`],
  // Type-only imports, three spellings: none is an edge.
  [
    `${MUD}/lib/c/Typed.ts`,
    `import type { Shape } from '../b/Shape';\nimport { type Box } from '../b/Shape';\nexport type { Shape } from '../b/Shape';\nexport const t = 1;\n`,
  ],
  // A re-export IS an edge; so is a side-effect import and a literal import().
  [`${MUD}/lib/c/index.ts`, `export { Leaf } from '../a/Leaf';\n`],
  [`${MUD}/lib/c/Side.ts`, `import './index';\n`],
  [
    `${MUD}/lib/c/Lazy.ts`,
    `export async function load() { return (await import('../a/Leaf')).Leaf; }\n// import('../b/Base') in a comment is not an edge\n`,
  ],
  // A pack file importing the kernel by package specifier, and a second
  // pack by its package name.
  [
    `${WATER}/src/thing/Pump.ts`,
    `import { Leaf } from '@saxonberg/server/mud/lib/a/Leaf';\nexport class Pump extends Leaf {}\n`,
  ],
  [
    '/repo/packages/content/mill/src/thing/Wheel.ts',
    `import { Pump } from '@saxonberg/content-water/src/thing/Pump';\nexport class Wheel {}\nexport const is = (x: unknown) => x instanceof Pump;\n`,
  ],
  // The Api → own-logic edge is left out; an Api importing another logic is not.
  [`${MUD}/api/foo-bar.ts`, `import { FooBarLogic } from '../platform/idea/api/FooBarLogic';\nimport { Other } from '../platform/idea/api/OtherLogic';\n`],
  [`${MUD}/platform/idea/api/FooBarLogic.ts`, `let cached = null;\nexport class FooBarLogic {}\n`],
  [`${MUD}/platform/idea/api/OtherLogic.ts`, `export class Other {}\n`],
  // A logic file that only re-finds (a memo guard, both spellings), and one
  // that keeps a hook wired in at boot.
  [
    `${MUD}/platform/idea/api/MemoLogic.ts`,
    `let registryRef: object | null = null;\nlet engine: object | null = null;\nfunction reg() { if (registryRef) return registryRef; registryRef = {}; return registryRef; }\nfunction eng() { return engine ??= {}; }\nexport class MemoLogic { a() { return [reg(), eng()]; } }\n`,
  ],
  [
    `${MUD}/platform/idea/api/HookLogic.ts`,
    `let hook: (() => void) | null = null;\nexport class HookLogic { wire(h: () => void) { hook = h; } fire() { if (!hook) return; hook(); } }\n`,
  ],
  // State: a module-level let; a const Map written later; a static Map written;
  // a const array never written (stateless).
  [`${MUD}/lib/s/Counter.ts`, `let n = 0;\nexport function bump() { n++; }\n`],
  [`${MUD}/lib/s/Reg.ts`, `const byName = new Map<string, number>();\nexport function put(k: string) { byName.set(k, 1); }\n`],
  [
    `${MUD}/lib/s/StaticReg.ts`,
    `export class Cat {\n  static #all = new Set<string>();\n  static add(x: string) { Cat.#all.add(x); }\n}\n`,
  ],
  [`${MUD}/lib/s/Table.ts`, `const WORDS = ['a', 'b'];\nexport class Words { has(w: string) { return WORDS.includes(w); } }\n`],
  // instanceof: tested through an import and locally; an error class is exempt.
  [
    `${MUD}/lib/i/Coin.ts`,
    `export class Coin {}\nexport class CoinError extends Error {}\nexport class Spare {}\n`,
  ],
  [
    `${MUD}/lib/i/Purse.ts`,
    `import { Coin, CoinError } from './Coin';\nexport class Purse { has(x: unknown) { return x instanceof Coin || x instanceof CoinError || x instanceof Purse; } }\n`,
  ],
]);

const graph = new ImportGraph(TREE, {
  mudRoot: MUD,
  packages: new Map([
    ['@saxonberg/content-water', WATER],
    ['@saxonberg/content-mill', '/repo/packages/content/mill'],
  ]),
});

describe('ImportGraph — the scan', () => {
  it('follows relative imports, resolving the extension', () => {
    expect([...graph.importsOf(`${MUD}/lib/a/Leaf.ts`)].sort()).toEqual([
      `${MUD}/lib/a/Mixin.ts`,
      `${MUD}/lib/b/Base.ts`,
    ]);
  });

  it('skips type-only imports and re-exports in every spelling', () => {
    expect(graph.importsOf(`${MUD}/lib/c/Typed.ts`)).toEqual([]);
  });

  it('counts export … from, a side-effect import, an index, and a literal import()', () => {
    expect(graph.importsOf(`${MUD}/lib/c/index.ts`)).toEqual([`${MUD}/lib/a/Leaf.ts`]);
    expect(graph.importsOf(`${MUD}/lib/c/Side.ts`)).toEqual([`${MUD}/lib/c/index.ts`]);
    expect(graph.importsOf(`${MUD}/lib/c/Lazy.ts`)).toEqual([`${MUD}/lib/a/Leaf.ts`]);
  });

  it('resolves the kernel and another pack by package specifier', () => {
    expect(graph.importsOf(`${WATER}/src/thing/Pump.ts`)).toEqual([`${MUD}/lib/a/Leaf.ts`]);
    expect(graph.importsOf('/repo/packages/content/mill/src/thing/Wheel.ts')).toEqual([
      `${WATER}/src/thing/Pump.ts`,
    ]);
  });

  it("leaves out an Api's edge to its own logic file, and only that one", () => {
    expect(graph.importsOf(`${MUD}/api/foo-bar.ts`)).toEqual([
      `${MUD}/platform/idea/api/OtherLogic.ts`,
    ]);
    expect([...graph.dependentsOf([`${MUD}/platform/idea/api/FooBarLogic.ts`])]).toEqual([]);
  });
});

describe('ImportGraph — dependentsOf', () => {
  it('is the transitive closure of importers, the given files left out', () => {
    expect([...graph.dependentsOf([`${MUD}/lib/a/Mixin.ts`])].sort()).toEqual(
      [
        `${MUD}/lib/a/Leaf.ts`,
        `${MUD}/lib/c/index.ts`,
        `${MUD}/lib/c/Side.ts`,
        `${MUD}/lib/c/Lazy.ts`,
        `${WATER}/src/thing/Pump.ts`,
        '/repo/packages/content/mill/src/thing/Wheel.ts',
      ].sort(),
    );
    expect(graph.dependentsOf([`${MUD}/lib/a/Mixin.ts`, `${MUD}/lib/a/Leaf.ts`]).has(`${MUD}/lib/a/Leaf.ts`)).toBe(false);
  });

  it('a type-only importer is not a dependent', () => {
    expect([...graph.dependentsOf([`${MUD}/lib/b/Shape.ts`])]).toEqual([]);
  });
});

describe('ImportGraph — D17 check 3, state of its own', () => {
  it('reads a module-level let, a written const Map and a written static Set', () => {
    expect(graph.stateOf(`${MUD}/lib/s/Counter.ts`)).toEqual(['let n']);
    expect(graph.stateOf(`${MUD}/lib/s/Reg.ts`)).toEqual(['const byName written']);
    expect(graph.stateOf(`${MUD}/lib/s/StaticReg.ts`)).toEqual(['static #all written']);
  });

  it('reads a constant table never written as stateless', () => {
    expect(graph.stateOf(`${MUD}/lib/s/Table.ts`)).toEqual([]);
  });

  it('⭐ reads a logic file too (W7): a memo re-finds; anything else it keeps is state', () => {
    expect(graph.stateOf(`${MUD}/platform/idea/api/MemoLogic.ts`)).toEqual([]);
    expect(graph.stateOf(`${MUD}/platform/idea/api/HookLogic.ts`)).toEqual(['let hook']);
    expect(graph.stateOf(`${MUD}/platform/idea/api/FooBarLogic.ts`)).toEqual(['let cached']);
  });

  it('⭐ the real logic singletons that keep state read as state', () => {
    const files = ['ContainmentLogic', 'CommandLogic', 'PackLogic', 'StandingLogic', 'ConsumerLogic'].map((n) =>
      fileURLToPath(new URL(`../../../platform/idea/api/${n}.ts`, import.meta.url)),
    );
    const real = new ImportGraph(new Map(files.map((f) => [f, readFileSync(f, 'utf8')])), { mudRoot: MUD, packages: new Map() });
    for (const f of files) expect(real.stateOf(f), f).not.toEqual([]);
  });
});

describe('ImportGraph — D17 check 4, instanceof targets', () => {
  it('names an export tested through an import, and one tested in its own file', () => {
    expect(graph.instanceofTargets(`${MUD}/lib/i/Coin.ts`)).toEqual(['Coin']);
    expect(graph.instanceofTargets(`${MUD}/lib/i/Purse.ts`)).toEqual(['Purse']);
    expect(graph.instanceofTargets(`${WATER}/src/thing/Pump.ts`)).toEqual(['Pump']);
  });

  it('exempts an error class and an export nobody tests', () => {
    expect(graph.instanceofTargets(`${MUD}/lib/i/Coin.ts`)).not.toContain('CoinError');
    expect(graph.instanceofTargets(`${MUD}/lib/b/Base.ts`)).toEqual([]);
  });
});
