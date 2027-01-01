/**
 * check-template-scans — the ratchet's INVARIANT and a POSITIVE fixture:
 * a search outside a sanctioned home is found, prose naming one is not,
 * and an allowance above what a file holds is stale.
 */
import '../../src/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
  ALLOWLIST,
  bypassesReader,
  checkReaders,
  walksRawClass,
  CENSUS_AT_LANDING,
  TEMPLATE_SCAN_CEILING,
  sitesIn,
  check,
} from '../check-template-scans';

describe('the ratchet', () => {
  it('⭐ the ceiling may fall and never rise', () => {
    expect(TEMPLATE_SCAN_CEILING).toBeLessThanOrEqual(CENSUS_AT_LANDING);
    expect(TEMPLATE_SCAN_CEILING).toBeGreaterThan(0);
  });

  it('every allowance carries a reason', () => {
    for (const e of ALLOWLIST) expect(e.reason.length).toBeGreaterThan(0);
  });

  it('⭐ a raw reader the row gate does not know fails (idea-rows D2.3)', () => {
    const file = 'packages/server/src/mud/platform/idea/NewCatalogue.ts';
    const problems = check(
      [{ file, line: 1, method: 'findByClass' }],
      [{ file, count: 1, reads: 'raw', reason: 'a dictionary' }],
    );
    expect(problems.some((p) => /RAW_READERS does not name it/.test(p))).toBe(true);
    const ok = check(
      [{ file, line: 1, method: 'findByClass' }],
      [{ file, count: 1, reads: 'hydrated', reason: 'a dictionary' }],
    );
    expect(ok).toEqual([]);
  });
});

describe('a positive fixture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'template-scans-'));
  const file = join(dir, 'Asker.ts');
  writeFileSync(
    file,
    [
      '// Template.findByClass(X) in prose is not a search',
      '/** nor is Template.findDescendants("/") in a docblock */',
      'const rows = await Template.findWhereDataHas("operatingLocations");',
      'const more = await Template.findByClass<Business>(BUSINESS);',
      'const one = await Template.findByPath("/exact");',
    ].join('\n'),
  );

  it('counts the two searches and not the prose or the exact read', () => {
    const sites = sitesIn([file], dir);
    expect(sites.map((s) => s.method)).toEqual(['findWhereDataHas', 'findByClass']);
  });

  it('refuses a search outside the allowlist', () => {
    const problems = check(sitesIn([file], dir), []);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('Asker.ts:3');
  });

  it('refuses a stale allowance', () => {
    const problems = check(sitesIn([file], dir), [{ file: 'Asker.ts', count: 3, reads: 'tooling', reason: 'r' }]);
    expect(problems[0]).toContain('lower the ALLOWLIST entry');
  });
});

describe('the readers arm (#213)', () => {
  const ownWalk = `const CONTENT = "x"; for (const f of readdirSync(CONTENT)) { const d = YAML.parse(read(f)); if (d.class === "/x/Y") n++; }`;
  it('a content parser with its own walk bypasses the reader; one on effectiveRows does not', () => {
    expect(bypassesReader(ownWalk)).toBe(true);
    expect(walksRawClass(ownWalk)).toBe(true);
    expect(bypassesReader(`${ownWalk}\nfor (const r of effectiveRows()) {}`)).toBe(false);
    expect(bypassesReader('// YAML.parse( CONTENT — prose only')).toBe(false);
  });
  it('⭐ a walk of `packFiles` or `packYaml` is a walk: it reads every row, and folds none', () => {
    const own = 'for (const { file } of packYaml()) { const d = YAML.parse(read(file)); if (d.class === "/x/Y") n++; }';
    expect([bypassesReader(own), walksRawClass(own)]).toEqual([true, true]);
  });
  it('an unlisted bypassing script fails; a stale listing fails; the test count is a ratchet', () => {
    expect(checkReaders({ scripts: ['check-x.ts'], tests: [] }, [], 0)[0]).toMatch(/never calls the one row reader/);
    expect(checkReaders({ scripts: [], tests: [] }, [{ file: 'check-x.ts' }], 0)[0]).toMatch(/drop the entry/);
    expect(checkReaders({ scripts: [], tests: ['a', 'b'] }, [], 1)[0]).toMatch(/ceiling 1/);
    expect(checkReaders({ scripts: [], tests: ['a'] }, [], 2)[0]).toMatch(/lower it/);
    expect(checkReaders({ scripts: ['check-x.ts'], tests: ['a'] }, [{ file: 'check-x.ts' }], 1)).toEqual([]);
  });
});
