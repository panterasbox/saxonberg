/**
 * check-no-degree: nothing reads a person's culture past the creation-time
 * defaults. Each arm counts; comments do not; an unlisted reader, a rise or
 * a fall fails; and — the acceptance criterion — a `getCulture()` added to
 * `Character` fails the gate against today's tree.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { classify, countArms, scan, stripComments, ALLOWED } from '../check-no-degree';

const HERE = dirname(fileURLToPath(import.meta.url));
const CHARACTER = 'lib/character/Character.ts';

describe('check-no-degree', () => {
  it('counts the three arms; arm (c) only on a person\'s own classes', () => {
    const text = [
      'const c = CultureApi.cultures();',
      'if (cfg.upbringing) tag = `culture:${p}`;',
      'public getCulture(): string { return ""; }',
    ].join('\n');
    expect(countArms('lib/character/Foo.ts', text)).toEqual({ a: 1, b: 2, c: 1 });
    expect(countArms('lib/banking/Foo.ts', text)).toEqual({ a: 1, b: 2, c: 0 });
  });

  it('strips comments but keeps strings and templates', () => {
    const text = '// CultureApi.cultures()\n/* .upbringing */ const s = "//not a comment"; `culture:x`';
    expect(stripComments(text)).toContain('"//not a comment"');
    expect(countArms('lib/x.ts', text)).toEqual({ a: 0, b: 1, c: 0 });
  });

  it('fails an unlisted reader, a rise and a fall; passes an exact count', () => {
    const allowed = [{ file: 'lib/npc/Cast.ts', arm: 'b' as const, count: 2, reader: 'seedUpbringing' as const }];
    const two = 'this.upbringing; this.upbringing;';
    expect(classify([{ file: 'lib/npc/Cast.ts', text: two }], allowed).ok).toHaveLength(1);
    expect(classify([{ file: 'lib/npc/Cast.ts', text: `${two} x.upbringing` }], allowed).rose).toHaveLength(1);
    expect(classify([{ file: 'lib/npc/Cast.ts', text: 'this.upbringing' }], allowed).stale).toHaveLength(1);
    expect(classify([{ file: 'lib/banking/Bank.ts', text: 'CultureApi.cultures()' }], allowed).unlisted).toHaveLength(1);
  });

  it('refuses a reader outside the closed set', () => {
    const allowed = [{ file: 'lib/x.ts', arm: 'a' as const, count: 1, reader: 'ranking' as never }];
    expect(classify([{ file: 'lib/x.ts', text: 'CultureApi.cultures()' }], allowed).badReader).toHaveLength(1);
  });

  it('today\'s tree passes', () => {
    const r = classify(scan());
    expect([...r.unlisted, ...r.rose, ...r.stale, ...r.badReader]).toEqual([]);
    expect(r.ok.length).toBe(ALLOWED.length);
  });

  it('⭐ adding a getCulture() to Character fails the gate', () => {
    const real = readFileSync(join(HERE, '../../src/mud', CHARACTER), 'utf8');
    const marker = 'export abstract class Character extends CharacterBase {';
    expect(real).toContain(marker);
    const planted = real.replace(
      marker,
      `${marker}\n  public getCulture(): string {\n    return '';\n  }\n`,
    );
    const files = scan().map((f) => (f.file === CHARACTER ? { file: f.file, text: planted } : f));
    const r = classify(files);
    expect(r.unlisted).toEqual([{ file: CHARACTER, arm: 'c', listed: 0, count: 1 }]);
  });
});
