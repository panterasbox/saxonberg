/**
 * check-set-scans (G1 + G2): the classifier is seen to FIND each rule's
 * shape (a positive fixture per rule — a gate that has never failed proves
 * nothing), stays quiet on the shapes it exempts, and the decision core
 * holds the list to shrinking. Asserts the invariant, never today's count.
 */

import "../../src/test-bootstrap";
import { readFileSync } from 'fs';
import { describe, it, expect } from 'vitest';
import { buildProject, classify, parseAllowlist, scanFile, touchMisses, RULES, type Hit } from '../check-set-scans';

const FIXTURE = 'scripts/__fixtures__/set-scan-shapes.ts.txt';
const text = readFileSync(new URL('../__fixtures__/set-scan-shapes.ts.txt', import.meta.url), 'utf8');
const indexes = new Map([['ballots', new Set(['_id', 'vote'])]]);
const project = buildProject([{ path: FIXTURE, text }], indexes);
const hits = scanFile(project, FIXTURE, text);

/** The fixture's markers: line → the rule expected on the NEXT line, or QUIET. */
function markers(): Array<{ line: number; expect: string }> {
  const out: Array<{ line: number; expect: string }> = [];
  text.split('\n').forEach((l, i) => {
    const fire = /\/\/ FIRE: (\w+)/.exec(l);
    if (fire) out.push({ line: i + 2, expect: fire[1]! });
    else if (/\/\/ QUIET/.test(l)) out.push({ line: i + 2, expect: 'QUIET' });
  });
  return out;
}

const hit = (over: Partial<Hit> = {}): Hit => ({
  rule: 'M1',
  file: 'a.ts',
  line: 1,
  enclosing: 'A.f',
  source: 'connectedAvatars',
  ...over,
});
const line = (h: Hit, verdict = 'sweep-5', reason = 'r') =>
  `${h.rule} | ${h.file} | ${h.enclosing} | ${h.source} | ${verdict} | ${reason}`;

describe('check-set-scans — the classifier', () => {
  it('fires on a fixture of every rule', () => {
    const fired = new Set(markers().filter((m) => m.expect !== 'QUIET').map((m) => m.expect));
    expect([...fired].sort()).toEqual([...RULES].sort());
    expect([...new Set(hits.map((h) => h.rule))].sort()).toEqual([...RULES].sort());
  });

  for (const m of markers()) {
    it(`${m.expect === 'QUIET' ? 'stays quiet' : `fires ${m.expect}`} at fixture line ${m.line}`, () => {
      const at = hits.filter((h) => h.line === m.line);
      if (m.expect === 'QUIET') expect(at).toEqual([]);
      else expect(at.map((h) => h.rule)).toContain(m.expect);
    });
  }

  it('keys a hit by its enclosing function, not its line', () => {
    const h = hits.find((x) => x.rule === 'D2');
    expect(h?.enclosing).toBe('FixtureLogic.byVoter');
    expect(h?.source).toBe('Ballot.find');
  });
});

describe('check-set-scans — the list only shrinks', () => {
  it('a listed hit passes', () => {
    const r = classify([hit()], parseAllowlist(line(hit())));
    expect(r.ok).toHaveLength(1);
    expect(r.unlisted.length + r.stale.length + r.bad.length).toBe(0);
  });

  it('an unlisted hit fails', () => {
    expect(classify([hit()], []).unlisted).toHaveLength(1);
  });

  it('a second hit of one key needs a second line', () => {
    const r = classify([hit(), hit({ line: 9 })], parseAllowlist(line(hit())));
    expect(r.unlisted).toHaveLength(1);
  });

  it('a line with no hit left is stale', () => {
    const r = classify([], parseAllowlist(line(hit())));
    expect(r.stale).toHaveLength(1);
  });

  it('a verdict outside the closed set, or no reason, is refused', () => {
    expect(classify([hit()], parseAllowlist(line(hit(), 'FINE'))).bad).toHaveLength(1);
    expect(classify([hit()], parseAllowlist(line(hit(), 'LEGIT', ''))).bad).toHaveLength(1);
  });

  it('once the sweep closes, a sweep-2 line is refused', () => {
    expect(classify([hit()], parseAllowlist(line(hit(), 'sweep-2')), true).refused).toHaveLength(1);
    expect(classify([hit()], parseAllowlist(line(hit(), 'sweep-2')), false).refused).toHaveLength(0);
  });

  it('parses a reason that itself contains the separator', () => {
    const [a] = parseAllowlist('M1 | f.ts | A.f | connectedAvatars | LEGIT | one | two');
    expect(a?.reason).toBe('one | two');
  });
});

describe('check-set-scans — D5, every writer of a declared field reports', () => {
  const TOUCH = 'scripts/__fixtures__/set-scan-touch.ts.txt';
  const touchText = readFileSync(new URL('../__fixtures__/set-scan-touch.ts.txt', import.meta.url), 'utf8');
  const misses = touchMisses([{ path: TOUCH, text: touchText }]);
  const lines = touchText.split('\n');
  const marked = lines.flatMap((l, i) => (/^\s*\/\/ MISS$/.test(l) ? [i + 2] : []));

  it('refuses each writer that skips TrackedApi.touch(this), and only those', () => {
    const writers = misses.filter((m) => m.field === 'employments').map((m) => m.line).sort((a, b) => a - b);
    expect(marked.length).toBeGreaterThan(0);
    expect(writers).toEqual(marked);
  });

  it('names the method and the declaration that reads the field', () => {
    const quit = misses.find((m) => m.where === 'EmployedMixin.quit');
    expect(quit?.why).toMatch(/test\.roster/);
  });

  it('refuses a read that names no class', () => {
    expect(misses.some((m) => m.field === 'NoSuchMixin.field' && /no class/.test(m.why))).toBe(true);
  });
});

describe('check-set-scans — the ways past it (sweep-2 W11)', () => {
  const PATH = 'packages/server/src/mud/platform/idea/catalogue/ThingCatalogue.ts';
  const HEAD = "const cache = new Map<string, Thing>();\nconst WORDS = new Set(['a', 'b']);";
  const rules = (body: string, head = ''): string[] => {
    const src =
      `import { StuffApi } from '../../../api/stuff';\n${head}\n` +
      `export class ThingCatalogue {\n private items = new Map<string, Thing>();\n private rows: Thing[] = [];\n private later: Map<string, Thing> | null = null;\n private ids: Set<Thing> | null = null;\n f() { ${body} }\n}`;
    return scanFile(buildProject([{ path: PATH, text: src }], indexes), PATH, src).map((h) => h.rule);
  };

  it.each([
    ['a map under a local name', 'const m = this.items; for (const t of m.values()) t.x();', 'M2'],
    ['a map destructured', 'const { items } = this; for (const [, t] of items) t.x();', 'M2'],
    ['this under a local name', 'const self = this; for (const t of self.items.values()) t.x();', 'M2'],
    ['a map through a cast', 'for (const t of (this.items as Map<string, Thing>).values()) t.x();', 'M2'],
    ['forEach for for-of', 'this.items.forEach((t) => t.x());', 'M2'],
    ['an array under a local name', 'const rows = this.rows; return rows.find((r) => r.x);', 'M4'],
    ['an index loop', 'for (let i = 0; i < this.rows.length; i++) this.rows[i].x();', 'M4'],
    ['a sweep destructured', "const { findByMixin } = StuffApi; return findByMixin('X');", 'M1'],
    ['a sweep held in a const', "const q = StuffApi.findByMixin; return q('X');", 'M1'],
    ['a sweep by its string name', "return StuffApi['findByMixin']('X');", 'M1'],
  ])('%s is still the scan', (_n, body, rule) => {
    expect(rules(body)).toEqual([rule]);
  });

  it.each([
    ['a spread', 'return [...this.items].filter(([, t]) => t.x);', 'M2'],
    ['a spread handed over', 'pick(...this.items);', 'M2'],
    ['Array.from', 'return Array.from(this.items);', 'M2'],
    ['a copy in a new Map', 'return new Map(this.items);', 'M2'],
    ['a map of the class kept as null at first', 'return [...this.later!.values()];', 'M2'],
    ['a set kept as null at first', 'for (const t of this.ids!) t.x();', 'M2'],
    ['a module map called cache', 'return [...cache];', 'M2'],
    ['the whole of a tracker', 'return [...TrackedApi.members(ThingCatalogue.ROLL)].filter((t) => t.x);', 'M2'],
    ['the whole of a tracker, said as its empty key', "return TrackedApi.members(ThingCatalogue.ROLL, '');", 'M2'],
    ['an array spread', 'return [...this.rows].sort();', 'M4'],
    ['an array through flatMap', 'return this.rows.flatMap((r) => r.x);', 'M4'],
    ['an array searched by includes', 'return this.rows.includes(t);', 'M4'],
    ['its own accessor', 'return this.allThings().filter((t) => t.x);', 'M3'],
    ['a map cleared BEFORE it is taken', 'this.items.clear(); for (const t of this.items) t.x();', 'M2'],
    ['a map emptied and filled again', 'for (const [k, t] of this.items) t.x(); this.items.clear(); this.items.set(1, t);', 'M2'],
    ['a drain that empties only sometimes', 'for (const t of this.items) t.x(); if (never) this.items.clear();', 'M2'],
    ['an iterator taken by hand', 'const it = this.items[Symbol.iterator](); it.next();', 'M2'],
    ['a vocabulary somebody adds to', 'WORDS.add(w); return [...WORDS];', 'M2'],
  ])('%s is the scan (audit 3 #5)', (_n, body, rule) => {
    expect(rules(body, HEAD)).toEqual([rule]);
  });

  it.each([
    ['one key of a tracker', "return [...TrackedApi.members(ThingCatalogue.ROLL, 'here')];"],
    ['a drain: taken, then emptied', 'const batch = [...this.items]; this.items.clear(); for (const [, t] of batch) t.x();'],
    ['a drain, one at a time', 'for (const id of [...this.ids!]) { this.ids!.delete(id); go(id); }'],
    ['a vocabulary written in the source', 'return [...WORDS].join();'],
    ['a local of the same name', 'const cache = new Map(); return [...cache];'],
  ])('%s is not', (_n, body) => {
    expect(rules(body, HEAD)).toEqual([]);
  });

  it('an accessor says all it hands over, and its callers are the reads', () => {
    const catalogue =
      'export class ThingCatalogue {\n private items = new Map<string, Thing>();\n' +
      ' allThings() { return [...this.items.values()]; }\n allNear(x: Place) { return [...this.items.values()].filter((t) => t.at(x)); }\n}';
    const caller = 'export function near(cat: ThingCatalogue) { return cat.allThings().filter((t) => t.x); }';
    const files = [{ path: PATH, text: catalogue }, { path: 'lib/Near.ts', text: caller }];
    const known = buildProject(files, indexes);
    expect(scanFile(known, PATH, catalogue).map((h) => h.enclosing)).toEqual(['ThingCatalogue.allNear']);
    expect(scanFile(known, 'lib/Near.ts', caller).map((h) => [h.rule, h.source])).toEqual([['M3', 'cat.allThings()']]);
  });

  it('a buffer swapped out is not the field any more', () => {
    expect(rules('const batch = this.rows; this.rows = []; for (const r of batch) r.x();')).toEqual([]);
  });

  it('only a literal the compiler holds to TrackedDeclaration may sweep in its rebuild', () => {
    const decl = (type: string) =>
      `const D${type} = { name: 'x', storage: 'values', feed: { kind: 'live' }, rebuild() { return StuffApi.findByMixin('X'); } };`;
    expect(rules('', decl(': TrackedDeclaration<Thing>'))).toEqual([]);
    expect(rules('', decl(''))).toEqual(['M1']);
  });
});
