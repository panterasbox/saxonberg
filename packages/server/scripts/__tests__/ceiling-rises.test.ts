/**
 * ceiling-rises (G10): a rise is seen — a grown ceiling, an added allowlist
 * line, a grown baseline number — and a commit carrying one beside any
 * other file is refused, as is one that does not quote the owner. The CLI
 * is driven in a throwaway git repository, staged exactly as a commit is.
 */

import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error — a plain .mjs (the hooks run it with bare node); no types.
import { judge, risesIn } from '../ceiling-rises.mjs';

const SCRIPT = fileURLToPath(new URL('../ceiling-rises.mjs', import.meta.url));
const GATE = 'packages/server/scripts/check-thing.ts';
const LIST = 'packages/server/scripts/thing-allowlist.txt';
const OTHER = 'packages/server/src/mud/lib/Thing.ts';
const ceiling = (n: number) => `const THING_CEILING = ${n};\n`;

describe('ceiling-rises — what a rise is', () => {
  it('a grown *_CEILING constant', () => {
    expect(risesIn(GATE, [ceiling(4)], ceiling(5))).toHaveLength(1);
    expect(risesIn(GATE, [ceiling(4)], ceiling(3))).toEqual([]);
  });

  it('an added allowlist line, counted by its rule and verdict', () => {
    const a = 'M1 | f.ts | A.f | src | sweep-5 | why\n';
    expect(risesIn(LIST, [a], a + 'M1 | f.ts | A.g | src | LEGIT | why\n')).toHaveLength(1);
    // a second line of the same rule and verdict is a rise; a re-worded reason is not
    expect(risesIn(LIST, [a], a + 'M1 | g.ts | B.h | src | sweep-5 | why\n')).toHaveLength(1);
    expect(risesIn(LIST, [a], 'M1 | f.ts | A.f | src | sweep-5 | other words\n')).toEqual([]);
    // a verdict changed on the same site is not a rise (D18)
    expect(risesIn(LIST, [a], 'M1 | f.ts | A.f | src | LEGIT | why\n')).toEqual([]);
    // a second line of an existing site is a rise
    expect(risesIn(LIST, [a], a + a)).toHaveLength(1);
  });

  it('a read re-keyed (same rule and verdict, another site) is a move, not a rise (owner, 2026-12-25)', () => {
    const before = 'M2 | a.ts | A.f | src | sweep-5 | why\nM2 | a.ts | A.g | src | LEGIT | why\n';
    const moved = 'M2 | b.ts | B.f | src | sweep-5 | why\nM2 | a.ts | A.g | src | LEGIT | why\n';
    expect(risesIn(LIST, [before], moved)).toEqual([]);
    // a move under another RULE, or into another VERDICT, is a rise of that group
    expect(risesIn(LIST, [before], 'M4 | b.ts | B.f | src | sweep-5 | why\nM2 | a.ts | A.g | src | LEGIT | why\n')).toHaveLength(1);
    expect(risesIn(LIST, [before], 'M2 | b.ts | B.f | src | FP | why\nM2 | a.ts | A.g | src | LEGIT | why\n')).toHaveLength(1);
    // in a merge, a move is judged against each parent
    expect(risesIn(LIST, [before, moved], moved)).toEqual([]);
  });

  it('a grown number on a counted line, never a fall', () => {
    expect(risesIn(LIST, ['src/a.ts  3  prose\n'], 'src/a.ts  4  prose\n')).toHaveLength(1);
    expect(risesIn(LIST, ['src/a.ts  3  prose\n'], 'src/a.ts  2  prose\n')).toEqual([]);
  });

  it("a new gate's first baseline is its census, not a rise", () => {
    expect(risesIn(LIST, [null], 'M1 | f.ts | A.f | src | LEGIT | why\n')).toEqual([]);
    expect(risesIn(GATE, [''], ceiling(9))).toEqual([]);
  });

  it.each([
    ['a ceiling written as a sum', ceiling(4), 'const THING_CEILING = 4 + 1;\n'],
    ['a ceiling moved behind another name', ceiling(4), 'const THING_CEILING = BASE;\nconst BASE = 9;\n'],
    ['a ceiling renamed and raised', ceiling(4), 'const THING_LIMIT = 5;\n'],
    ['an entry in an inline Set', "const EXEMPT = new Set<string>(['a']);\n", "const EXEMPT = new Set<string>(['a', 'b']);\n"],
    ['an entry in an inline Map', "const EXEMPT_METHODS = new Map<string, string>([['a', 'x, y']]);\n", "const EXEMPT_METHODS = new Map<string, string>([['a', 'x, y'], ['b', 'z']]);\n"],
    ['an entry in an inline list of records', "export const ALLOWLIST: Entry[] = [\n  { file: 'a', n: 1 }, // one\n];\n", "export const ALLOWLIST: Entry[] = [\n  { file: 'a', n: 1 }, // one\n  { file: 'b', n: 1 },\n];\n"],
    ['a count inside an inline list', "const ALLOWLIST = [{ file: 'a', count: 1 }];\n", "const ALLOWLIST = [{ file: 'a', count: 2 }];\n"],
    ['an entry in the list a ceiling is the length of', "const ROOMS = ['a'];\nconst R_CEILING = ROOMS.length;\n", "const ROOMS = ['a', 'b'];\nconst R_CEILING = ROOMS.length;\n"],
  ])('%s is a rise (W11)', (_n, before, after) => {
    expect(risesIn(GATE, [before], after)).toHaveLength(1);
    expect(risesIn(GATE, [after], after)).toEqual([]);
  });

  it('a ceiling renamed at its number, or deleted with its rule, is not', () => {
    expect(risesIn(GATE, [ceiling(4)], 'const OTHER_CEILING = 4;\n')).toEqual([]);
    expect(risesIn(GATE, [ceiling(4)], 'const LINES = 2;\n')).toEqual([]);
    expect(risesIn(GATE, ["const EXEMPT = new Set(['a', 'b']);\n"], "const EXEMPT = new Set(['a']); // 'b', 'c'\n")).toEqual([]);
  });

  it('a list deleted beside a new one that repeats it is the same list, renamed', () => {
    const change = (path: string, before: string | null, after: string | null) => ({ path, befores: [before], after });
    const NEXT = 'packages/server/scripts/thing-baseline.txt';
    const old = change(LIST, 'src/a.ts 3\nsrc/b.ts 1\n', null);
    expect(judge([old, change(NEXT, null, 'src/a.ts 4\nsrc/b.ts 1\n')]).rises).toHaveLength(1);
    expect(judge([old, change(NEXT, null, 'src/a.ts 3\n')]).rises).toEqual([]);
    expect(judge([old, change(NEXT, null, 'lib/x.ts#X 9\n')]).rises).toEqual([]);
  });

  it('in a merge, a value rises only past BOTH parents', () => {
    expect(risesIn(GATE, [ceiling(4), ceiling(6)], ceiling(6))).toEqual([]);
    expect(risesIn(GATE, [ceiling(4), ceiling(6)], ceiling(7))).toHaveLength(1);
  });

  it('a rise with another file, or without the owner, is refused', () => {
    const rise = { path: GATE, befores: [ceiling(4)], after: ceiling(5) };
    const other = { path: OTHER, befores: [], after: null };
    expect(judge([rise, other], undefined).errors).toHaveLength(1);
    expect(judge([rise], 'gate: raise\n').errors).toHaveLength(1);
    expect(judge([rise], 'gate: raise\n\nOwner: "yes, raise it"\n').errors).toEqual([]);
    expect(judge([other], 'anything').errors).toEqual([]);
  });
});

describe('ceiling-rises — the hook, against a staged commit', () => {
  let repo = '';
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
  const write = (path: string, text: string) => {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  const run = (...args: string[]) => spawnSync('node', [SCRIPT, '--staged', ...args], { cwd: repo, encoding: 'utf8' });

  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), 'ceiling-rises-'));
    git('init', '-q');
    git('config', 'user.email', 'w@example.invalid');
    git('config', 'user.name', 'wire');
    write(GATE, ceiling(4));
    write(OTHER, 'export class Thing {}\n');
    git('add', GATE, OTHER);
    git('commit', '-q', '-m', 'base', '--no-verify');
  });
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  it('refuses a ceiling rise staged beside another file', () => {
    write(GATE, ceiling(5));
    write(OTHER, 'export class Thing { x = 1; }\n');
    git('add', GATE, OTHER);
    const r = run();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/its own commit/);
    git('reset', '-q', OTHER);
  });

  it('admits the rise alone, but the message must quote the owner', () => {
    expect(run().status).toBe(0);
    const msg = join(repo, 'MSG');
    writeFileSync(msg, 'gate: raise THING\n');
    expect(run('--message', msg).status).toBe(1);
    writeFileSync(msg, 'gate: raise THING\n\nOwner: "raise it to five"\n');
    expect(run('--message', msg).status).toBe(0);
  });

  it('passes a commit with no rise', () => {
    git('checkout', '-q', '--', '.');
    git('reset', '-q', '--hard');
    write(OTHER, 'export class Thing { y = 2; }\n');
    git('add', OTHER);
    expect(run().status).toBe(0);
  });
});
