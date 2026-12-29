/**
 * ceiling-rises (G10): a rise is seen — a grown ceiling, an added allowlist
 * line, a grown baseline number — and a commit carrying one beside any
 * other file is refused, as is one that does not quote the owner. The CLI
 * is driven in a throwaway git repository, staged exactly as a commit is.
 */

import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error — a plain .mjs (the hooks run it with bare node); no types.
import { dataOf, judge, listsOf, risesIn } from '../ceiling-rises.mjs';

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

  it('a line that only says what a method is excused for may be explained better, and no line more', () => {
    const a = 'a | XApi.f | why\n';
    expect(risesIn(LIST, [a], 'c | XApi.f | a truer reason\n')).toEqual([]);
    expect(risesIn(LIST, [a], `${a}a | XApi.g | why\n`)).toHaveLength(1);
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

  it.each([
    ['a list whatever its name', "const TURNS: Readonly<Record<string, string>> = {\n  'a.ts#x': 'why, with [brackets',\n};\n", "const TURNS: Readonly<Record<string, string>> = {\n  'a.ts#x': 'why, with [brackets',\n  'b.ts#y': 'why',\n};\n"],
    ['a list of regular expressions', 'const OFF = [/a[,"]b/, /c/];\n', 'const OFF = [/a[,"]b/, /c/, /d/];\n'],
    ['a frozen list', "const OFF = Object.freeze(['a']);\n", "const OFF = Object.freeze(['a', 'b']);\n"],
    ['words split out of a string', "const OFF = new Set('a b'.split(' '));\n", "const OFF = new Set('a b c'.split(' '));\n"],
    ['the alternatives of a named pattern', 'const EXEMPT_FILES = /a\\.ts|b\\.ts/;\n', 'const EXEMPT_FILES = /a\\.ts|b\\.ts|c\\.ts/;\n'],
    ['a list inside a record', "const OFF = { m: ['a'] };\n", "const OFF = { m: ['a', 'b'] };\n"],
    ['a list written inside main', "function main() {\n  const RAW_EXEMPT = ['a'];\n}\n", "function main() {\n  const RAW_EXEMPT = ['a', 'b'];\n}\n"],
    ['a number held by a name', "const CALLERS = { 'a.ts': 1, 'b.ts': 4 };\n", "const CALLERS = { 'a.ts': 2, 'b.ts': 3 };\n"],
    ['a number taken out of the list', "const CEILINGS = { dangling: 3, other: 1 };\n", "const CEILINGS = { dangling: null, other: 1 };\n"],
    ['a bare CEILING, and a cap', 'const CEILING = 4;\n', 'const CEILING = 5;\n'],
    ['a fraction', 'const HIGH_WATER = 263.2;\n', 'const HIGH_WATER = 263.9;\n'],
    ['an entry pushed on afterwards', "const OFF = ['a'];\n", "const OFF = ['a'];\nOFF.push('b');\n"],
    ['an entry assigned on afterwards', "const OFF = { a: 'x' };\n", "const OFF = { a: 'x' };\nOFF['b'] = 'y';\n"],
    ['entries merged in afterwards', "const OFF = { a: 'x' };\n", "const OFF = { a: 'x' };\nObject.assign(OFF, { b: 'y' });\n"],
    ['a second list beside the first', "const OFF = ['a'];\n", "const OFF = ['a'];\nconst MORE = ['b'];\n"],
    ['an empty list filled', 'const OFF: string[] = [];\n', "const OFF: string[] = ['b'];\n"],
    ['a list turned into code', "const OFF = ['a'];\n", 'const OFF = readOff();\n'],
  ])('%s is a rise (audit 3 #4)', (_n, before, after) => {
    expect(risesIn(GATE, [before], after)).toHaveLength(1);
    expect(risesIn(GATE, [after], after)).toEqual([]);
  });

  it('a list named as data may grow, but naming one that was counted is a rise', () => {
    const data = dataOf('# words\ncheck-thing.ts LOOKS — what the gate looks for\n');
    const two = "const LOOKS = ['a', 'b'];\n";
    expect(risesIn(GATE, ["const LOOKS = ['a'];\n"], two, { data, datas: [data] })).toEqual([]);
    expect(risesIn(GATE, ["const LOOKS = ['a'];\n"], two, { data, datas: [new Map()] })).toHaveLength(1);
    // a line that does not say what the list is names nothing
    expect(dataOf('check-thing.ts LOOKS\n').size).toBe(0);
  });

  it('a list of what a gate looks for that shrinks is a rise: it sees less', () => {
    const looks = dataOf('check-thing.ts LOOKS — what the gate looks for; one more catches more\n');
    const words = dataOf('check-thing.ts LOOKS — a vocabulary the code declares\n');
    const two = "const LOOKS = ['a', 'b'];\n";
    const one = "const LOOKS = ['a'];\n";
    expect(risesIn(GATE, [two], one, { data: looks, datas: [looks] })).toHaveLength(1);
    expect(risesIn(GATE, [two], 'const X = 1;\n', { data: looks, datas: [looks] })).toHaveLength(1);
    expect(risesIn(GATE, [two], one, { data: words, datas: [words] })).toEqual([]);
    expect(risesIn(GATE, [one], two, { data: looks, datas: [looks] })).toEqual([]);
  });

  it('a line told apart by site is no rise while the parts say no more', () => {
    const whole = 'onCreate 3\nonGone 1\n';
    expect(risesIn(LIST, [whole], 'onCreate:a.ts#A 1\nonCreate:b.ts#B 2\nonGone 1\n')).toEqual([]);
    expect(risesIn(LIST, [whole], 'onCreate:a.ts#A 2\nonCreate:b.ts#B 2\nonGone 1\n')).toHaveLength(2);
    // once apart, one mended does not pay for another broken
    expect(risesIn(LIST, ['onCreate:a.ts#A 1\n'], 'onCreate:b.ts#B 1\n')).toHaveLength(1);
    // and a part beside its whole is a line more
    expect(risesIn(LIST, [whole], `${whole}onCreate:a.ts#A 1\n`)).toHaveLength(1);
  });

  it('a list renamed at its size, or split in two, is not a rise', () => {
    const three = "const OFF = ['a', 'b', 'c'];\n";
    expect(risesIn(GATE, [three], "const LET_BE = ['a', 'b', 'c'];\n")).toEqual([]);
    expect(risesIn(GATE, [three], "const ONE = ['a'];\nconst TWO = ['b', 'c'];\n")).toEqual([]);
    expect(risesIn(GATE, [three], "const ONE = ['a', 'd'];\nconst TWO = ['b', 'c'];\n")).toHaveLength(1);
  });

  it('a list moved out of a script into a file is that list', () => {
    const script = { path: GATE, befores: ["const OFF = ['a', 'b'];\n"], after: 'const F = 1;\n' };
    const file = (after: string) => ({ path: LIST, befores: [null], after });
    expect(judge([script, file('# head\na\nb\n')]).rises).toEqual([]);
    expect(judge([script, file('# head\na\nb\nc\n')]).rises).toHaveLength(1);
  });

  it('reads every list and number every gate declares today', () => {
    // What it cannot read is made by code; none of those may be a literal list the reader missed.
    const dir = fileURLToPath(new URL('..', import.meta.url));
    const scripts = readdirSync(dir).filter((f) => /^check-.*\.ts$/.test(f));
    expect(scripts.length).toBeGreaterThan(150);
    const missed: string[] = [];
    for (const f of scripts) {
      const text = readFileSync(join(dir, f), 'utf8');
      const read = listsOf(text);
      for (const m of text.matchAll(/^(?:export )?const ([A-Za-z_]\w*)\b[^=\n]*=\s*(?:new (?:Set|Map)(?:<[^()\n]*>)?\(\s*)?[[{]/gm)) {
        const got = read.get(m[1]!) as { kind: string; value?: string } | undefined;
        if (got?.kind !== 'list') missed.push(`${f} ${m[1]}`);
      }
    }
    expect(missed).toEqual([]);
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

  it('a merge says what both sides say together, and no more (audit 3 #3)', () => {
    const at = (base: string) => ({ base });
    // ours fell, master's stood: the fall is not undone
    expect(risesIn(GATE, [ceiling(3), ceiling(5)], ceiling(5), at(ceiling(5)))).toHaveLength(1);
    expect(risesIn(GATE, [ceiling(3), ceiling(5)], ceiling(3), at(ceiling(5)))).toEqual([]);
    // each side rose by one, with its owner's words
    expect(risesIn(GATE, [ceiling(5), ceiling(5)], ceiling(6), at(ceiling(4)))).toEqual([]);
    expect(risesIn(GATE, [ceiling(5), ceiling(5)], ceiling(7), at(ceiling(4)))).toHaveLength(1);
    // both let go of the same one
    expect(risesIn(GATE, [ceiling(3), ceiling(3)], ceiling(3), at(ceiling(4)))).toEqual([]);
    const line = (n: string) => `M1 | f.ts | ${n} | src | LEGIT | why\n`;
    expect(risesIn(LIST, [line('a') + line('b'), line('a') + line('c')], line('a') + line('b') + line('c'), at(line('a')))).toEqual([]);
    expect(risesIn(LIST, [line('a') + line('b'), line('a')], line('a') + line('b') + line('c'), at(line('a')))).toHaveLength(1);
    expect(risesIn(LIST, ['', line('a')], line('a'), at(line('a')))).toHaveLength(1);
    // and the owner's words do not make a merge a commit of its own
    expect(judge([{ path: GATE, befores: [ceiling(4), ceiling(4)], base: ceiling(4), after: ceiling(5) }], 'm\n\nOwner: "yes"\n', { merge: true }).errors).toHaveLength(1);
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

describe('ceiling-rises — the replay, against a made history', () => {
  let home = '';
  let repo = '';
  const inRepo = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const git = (...args: string[]) => inRepo(repo, ...args);
  const write = (path: string, text: string) => {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  const commit = (message: string, ...paths: string[]) => {
    git('add', ...paths);
    git('commit', '-q', '--no-verify', '-m', message);
  };
  const lint = (cwd = repo) => spawnSync('node', [SCRIPT, '--lint'], { cwd, encoding: 'utf8' });

  beforeAll(() => {
    home = mkdtempSync(join(tmpdir(), 'ceiling-replay-'));
    repo = join(home, 'work');
    mkdirSync(repo);
    git('init', '-q', '-b', 'master');
    git('config', 'user.email', 'w@example.invalid');
    git('config', 'user.name', 'wire');
    // The rule itself is in the history, so every commit after can be asked all of it.
    write('packages/server/scripts/ceiling-rises.mjs', readFileSync(SCRIPT, 'utf8'));
    write(GATE, ceiling(4));
    write(OTHER, 'export class Thing {}\n');
    commit('base', '.');
  });
  afterAll(() => rmSync(home, { recursive: true, force: true }));

  it('fails with no origin/master, and in a shallow clone: it has read nothing', () => {
    const bare = lint();
    expect(bare.status).toBe(1);
    expect(bare.stderr).toMatch(/no merge base with origin\/master/);
    git('update-ref', 'refs/remotes/origin/master', 'HEAD');
    expect(lint().status).toBe(0);
    write(OTHER, 'export class Thing { a = 1; }\n');
    commit('work', OTHER);
    inRepo(home, 'clone', '-q', '--depth', '1', `file://${repo}`, 'shallow');
    const shallow = lint(join(home, 'shallow'));
    expect(shallow.status).toBe(1);
    expect(shallow.stderr).toMatch(/shallow/);
    // and with no checkout at all
    expect(lint(home).status).toBe(1);
  });

  it('catches a rise a merge makes, whatever its message says', () => {
    git('checkout', '-q', '-b', 'side', 'origin/master');
    write(OTHER, 'export class Thing { b = 2; }\n');
    commit('side', OTHER);
    git('checkout', '-q', 'master');
    try {
      git('merge', '-q', '--no-commit', 'side');
    } catch {
      // the two sides disagree about Thing.ts, as a real merge would
    }
    write(OTHER, 'export class Thing { a = 1; b = 2; }\n');
    write(GATE, ceiling(5));
    commit('Merge side\n\nOwner: "yes"', GATE, OTHER);
    const r = lint();
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/THING_CEILING 4 → 5/);
    expect(r.stderr).toMatch(/a merge raises nothing/);
    git('reset', '-q', '--hard', 'HEAD^');
  });

  it('catches a thirty-first turn put in beside the feature, and a list called data to let it by', () => {
    const turns = (n: number) => `${ceiling(4)}const TURNS = {\n${Array.from({ length: n }, (_x, i) => `  'f${i}.ts': 'why',\n`).join('')}};\n`;
    write(GATE, turns(30));
    commit('gate: thirty\n\nOwner: "thirty"', GATE);
    git('update-ref', 'refs/remotes/origin/master', 'HEAD');
    write(GATE, turns(31));
    write(OTHER, 'export class Thing { c = 3; }\n');
    commit('build: a feature', GATE, OTHER);
    expect(lint().stderr).toMatch(/TURNS holds 31, from 30/);
    git('reset', '-q', '--hard', 'HEAD^');
    const table = 'packages/server/scripts/ceiling-rises-data.txt';
    write(table, 'check-thing.ts TURNS — what the gate looks for\n');
    write(GATE, turns(31));
    commit('gate: tidy', table, GATE);
    expect(lint().stderr).toMatch(/TURNS was counted and is named as data now/);
    git('reset', '-q', '--hard', 'HEAD^');
    // the table alone, one commit before the entry
    write(table, 'check-thing.ts TURNS — what the gate looks for\n');
    commit('gate: tidy', table);
    expect(lint().status).toBe(1);
    git('reset', '-q', '--hard', 'HEAD^');
    // and a name for nothing is a hole kept open
    write(table, 'check-thing.ts LATER — what the gate will look for\n');
    commit('gate: tidy', table);
    expect(lint().stderr).toMatch(/declares no such constant/);
  });
});
