/**
 * check-set-scans (G1 + G2): the classifier is seen to FIND each rule's
 * shape (a positive fixture per rule — a gate that has never failed proves
 * nothing), stays quiet on the shapes it exempts, and the decision core
 * holds the list to shrinking. Asserts the invariant, never today's count.
 */

import { readFileSync } from 'fs';
import { describe, it, expect } from 'vitest';
import { buildProject, classify, parseAllowlist, scanFile, RULES, type Hit } from '../check-set-scans';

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
