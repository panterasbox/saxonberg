/**
 * check-lib-statics' pure decision core — what counts as a public static
 * on a non-`Api` class.
 *
 * ⚠ The load-bearing cases are the two the first pass got wrong, because
 * both made the census read LOW and a ratchet set below the real count
 * is a ceiling that never bites: a file declaring **two** exported
 * classes, and a static indented by anything other than two spaces.
 */

import "../../src/test-bootstrap";
import { describe, it, expect } from 'vitest';
import {
  exportedClasses,
  publicStaticsOf,
  countIn,
  isReasoned,
  statsOf,
  unreasonedIn,
  LIB_STATICS_CEILING,
} from '../check-lib-statics';

describe('exportedClasses', () => {
  it('⭐ finds EVERY exported class, not just the first', () => {
    const src = [
      'export class First {',
      '  static a(): void {}',
      '}',
      '',
      'export class Second {',
      '  static b(): void {}',
      '}',
    ].join('\n');
    expect(exportedClasses(src).map((c) => c.cls)).toEqual(['First', 'Second']);
  });

  it('takes `export default` and `export abstract`', () => {
    const src = [
      'export default class Material {',
      '  static of(): void {}',
      '}',
      'export abstract class Base {',
      '  static keys(): void {}',
      '}',
    ].join('\n');
    expect(exportedClasses(src).map((c) => c.cls)).toEqual(['Material', 'Base']);
  });

  it('brace-matches, so one class body never swallows the next', () => {
    const src = [
      'export class First {',
      '  static a(): void {',
      '    const o = { nested: true };',
      '  }',
      '}',
      'export class Second {',
      '  static b(): void {}',
      '}',
    ].join('\n');
    const [first, second] = exportedClasses(src);
    expect(publicStaticsOf(first!.body)).toEqual(['a']);
    expect(publicStaticsOf(second!.body)).toEqual(['b']);
  });

  it('⚠ does not see a mixin factory’s returned class expression', () => {
    const src = [
      'export function FooMixin<B extends Ctor>(Base: B) {',
      '  return class Foo extends Base {',
      '    static helper(): void {}',
      '  };',
      '}',
    ].join('\n');
    expect(exportedClasses(src)).toEqual([]);
  });

  it('ignores a non-exported class', () => {
    expect(exportedClasses('class Private {\n  static a(): void {}\n}')).toEqual([]);
  });

  it('⚠ takes a class exported on a LATER line, not just inline', () => {
    const src = [
      'class Provision extends Base {',
      '  static resolveIn(): void {}',
      '}',
      'export default Provision;',
    ].join('\n');
    expect(exportedClasses(src).map((c) => c.cls)).toEqual(['Provision']);
  });

  it('takes a named deferred export, aliased or not', () => {
    const src = [
      'class Stock {',
      '  static resolveIn(): void {}',
      '}',
      'export { Stock as Counter };',
    ].join('\n');
    expect(exportedClasses(src).map((c) => c.cls)).toEqual(['Stock']);
  });
});

describe('publicStaticsOf', () => {
  const statics = (body: string): string[] => publicStaticsOf(body);

  it('takes a bare static and an explicitly public one', () => {
    expect(statics('  static of(): void {}\n  public static parse(): void {}')).toEqual([
      'of',
      'parse',
    ]);
  });

  it('⭐ is indifferent to indentation', () => {
    expect(statics('static a(): void {}\n      static b(): void {}')).toEqual(['a', 'b']);
  });

  it('takes an async static and a generic one', () => {
    expect(statics('  static async load(): Promise<void> {}\n  static of<T>(): T {}')).toEqual([
      'load',
      'of',
    ]);
  });

  it('refuses private and protected statics — already invisible by intent', () => {
    expect(statics('  private static a(): void {}\n  protected static b(): void {}')).toEqual([]);
  });

  it('refuses static readonly fields, accessors and `_` slots', () => {
    const body = [
      '  static readonly KEYS = [];',
      '  static get all(): string[] { return []; }',
      '  static set all(v: string[]) {}',
      '  static _stamp(): void {}',
    ].join('\n');
    expect(statics(body)).toEqual([]);
  });

  it('⚠ refuses every framework static reached reflectively by name', () => {
    const body = [
      '  static fieldMeta(): void {}',
      '  static subscribableFields(): void {}',
      '  static markupAugmenters(): void {}',
      '  static cleanupOnDestruct(): void {}',
      '  static real(): void {}',
    ].join('\n');
    // `cleanupOnDestruct` is found by StuffApi with hasOwnProperty, not
    // by an import — counting it as movable would have made it a
    // candidate for `private`, silently breaking destruct cleanup.
    expect(statics(body)).toEqual(['real']);
  });

  it('counts a static once, and does not descend into its body', () => {
    const body = [
      '  static outer(): void {',
      '    const inner = { static: 1 };',
      '    class Local { static nope(): void {} }',
      '  }',
      '  static after(): void {}',
    ].join('\n');
    expect(statics(body)).toEqual(['outer', 'after']);
  });

  it('dedupes an overload signature and its implementation', () => {
    const body = [
      '  static of(a: string): void;',
      '  static of(a: number): void;',
      '  static of(a: unknown): void {}',
    ].join('\n');
    expect(statics(body)).toEqual(['of']);
  });
});

describe('⛔ @internal is not an escape: a tagged static is told apart and still counts', () => {
  it('moves a documented-@internal static out of the surface count', () => {
    const body = [
      '  /** @internal a test seam */',
      '  static seam(): void {}',
      '  static real(): void {}',
    ].join('\n');
    const r = statsOf(body);
    expect(r.surface).toEqual(['real']);
    expect(r.declaredInternal).toEqual(['seam']);
  });

  it('reads @internal out of a multi-line block', () => {
    const body = [
      '  /**',
      '   * Does a thing.',
      '   *',
      '   * @internal not author surface',
      '   */',
      '  static seam(): void {}',
    ].join('\n');
    expect(statsOf(body).declaredInternal).toEqual(['seam']);
  });

  it('⚠ does not let one @internal block bleed onto the NEXT static', () => {
    const body = [
      '  /** @internal a seam */',
      '  static seam(): void {}',
      '',
      '  static real(): void {}',
    ].join('\n');
    expect(statsOf(body).surface).toEqual(['real']);
  });

  it('an ordinary docblock does not make a static internal', () => {
    const body = ['  /** Ordinary docs. */', '  static real(): void {}'].join('\n');
    expect(statsOf(body).surface).toEqual(['real']);
    expect(statsOf(body).declaredInternal).toEqual([]);
  });
});

describe('the count (sweep-2 W11)', () => {
  it('⭐ a method tag and a class tag both leave the static in the count', () => {
    const src = [
      '/** @internal — plumbing of the ledger alone. */',
      'export class Hidden {',
      '  static a(): void {}',
      '}',
      'export class Half {',
      '  /** @internal — a seam for the suite. */',
      '  static b(): void {}',
      '  static c(): void {}',
      '}',
    ].join('\n');
    const counted = countIn(src);
    expect(counted.rows.flatMap((r) => r.statics).sort()).toEqual(['a', 'b', 'c']);
    expect(counted.internal).toBe(2);
  });

  it.each([
    ['an arrow held in a static field', '  static blend = (a: number) => a;'],
    ['a readonly one', '  static readonly blend: Blend = (a) => a;'],
    ['a function expression', '  static blend = async function (a) {};'],
    ['a bare-parameter arrow', '  static blend = a => a;'],
    ['an override', '  static override blend(a) {}'],
  ])('%s counts', (_n, line) => {
    expect(publicStaticsOf(line)).toEqual(['blend']);
  });

  it('a class named like an Api outside api/ counts, and so does a static in a mixin factory', () => {
    const src = [
      'export class BlendApi {',
      '  static a(): void {}',
      '}',
      'export function BlendMixin(Base) {',
      '  return class BlendMixin extends Base {',
      '    static b(): void {}',
      '  };',
      '}',
    ].join('\n');
    expect(countIn(src).rows.flatMap((r) => r.statics)).toEqual(['a', 'b']);
  });

  it('data is not a static function', () => {
    expect(publicStaticsOf("  static label = 'x';\n  static readonly all = [1, 2];")).toEqual([]);
  });
});

describe('the reason (sweep-2 W11)', () => {
  const at = (src: string, stuff = true) => unreasonedIn('lib/x.ts', src, () => stuff).map((u) => u.name);

  it('reads only `@internal — <a reason>`', () => {
    expect(isReasoned('/** @internal — the clone pipeline stamps it. */')).toBe(true);
    expect(isReasoned('/**\n * @internal — the clone pipeline\n * stamps it.\n */')).toBe(true);
    for (const no of ['@internal', '@internal the pipeline stamps it', '@internal — internal', '@internal —']) {
      expect(isReasoned(`/** ${no} */`), no).toBe(false);
    }
  });

  it('an unreasoned tag on a Stuff or a mixin method is found, static or not; on a value class it is not', () => {
    const src = 'export class Rope { /** @internal */ belay() {} /** @internal */ static of() {} }';
    expect(at(src)).toEqual(['belay', 'of']);
    expect(at(src, false)).toEqual([]);
    expect(at('export function RopeMixin(B) { return class extends B { /** @internal */ belay() {} }; }', false)).toEqual(['belay']);
  });

  it('⭐ a public `_` static, which the count passes over, says why anywhere', () => {
    expect(at('export class V { static _fold() {} }', false)).toEqual(['_fold']);
    expect(at('export class V { /** @internal — a seam for the suite. */ static _fold() {} }', false)).toEqual([]);
    expect(at('export class V { private static _fold() {} }', false)).toEqual([]);
  });

  it('prose that mentions the tag is not a tag', () => {
    expect(at('export class V { /** Hides nothing; see `@internal`. */ go() {} }')).toEqual([]);
  });
});

describe('the ratchet', () => {
  /**
   * ⚠⚠ **This asserted `toBe(392)` and therefore tested the opposite of
   * its own name.** A ratchet exists so the ceiling can FALL; pinning it
   * to a literal made every successful sweep a failing test, and the
   * `--lint` gate could not catch the disagreement because it reads the
   * constant rather than this copy of it. The 2026-09-14 sweep lowered
   * the ceiling four times (392 → 387 → 372 → 343) with the gate green
   * throughout, and only the full suite found the pin.
   *
   * ⭐ So the assertion is the INVARIANT now: the ceiling may sit
   * anywhere at or below the high-water mark it started from, and a rise
   * above it is the regression this is here to catch. A future sweep
   * lowers `LIB_STATICS_CEILING` and touches nothing else.
   */
  const HIGH_WATER = 563;

  it('⭐ holds a ceiling that may fall and may never rise', () => {
    expect(LIB_STATICS_CEILING).toBeLessThanOrEqual(HIGH_WATER);
    expect(LIB_STATICS_CEILING).toBeGreaterThan(0);
  });
});
