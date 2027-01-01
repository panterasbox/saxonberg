/**
 * The rung check, asserted (content-packs § The rung check): every row
 * this pack ships parses, names a class this pack can resolve, and every
 * CLASS this pack ships is named by some row — the two halves of "a pack
 * ships `source/` and the rows that reach it".
 *
 * ⚠ The failure this catches is silent by construction: a class nothing
 * names is dead code that still type-checks, and a row naming a class
 * that moved fails at hydration, deep in a boot log.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { sourceFile, packFiles } from '@saxonberg/server/pack-roots';

const ROOT = '/trade/shopkeeping';

const OWN = packFiles().filter((f) => f.pack === 'trade-shopkeeping');
const rows = OWN.filter((f) => f.tree !== 'source').map((f) => ({
  file: f.rel,
  doc: YAML.parse(readFileSync(f.file, 'utf8')) as Record<string, unknown>,
}));
/** The pack's own code, by class path. */
const code = OWN.filter((f) => f.tree === 'source' && !f.rel.includes('__tests__')).map((f) => f.address);

describe('the pack ships rows that reach its classes', () => {
  it('every YAML parses to an object', () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(typeof r.doc, r.file).toBe('object');
      expect(r.doc, r.file).not.toBeNull();
    }
  });

  it('every `class:` under this root resolves to a file in source/', () => {
    const named = rows
      .map((r) => r.doc.class)
      .filter((c): c is string => typeof c === 'string' && c.startsWith(ROOT));
    expect(named.length).toBeGreaterThan(0);
    for (const c of named) {
      expect(() => sourceFile(c), c).not.toThrow();
    }
  });

  it('every class this pack ships is named by some row', () => {
    const named = new Set(
      rows
        .map((r) => r.doc.class)
        .filter((c): c is string => typeof c === 'string'),
    );
    const classes = code
      // A brain is named by a row's `behaviors[].brain`, not by `class:`.
      .filter((f) => !f.startsWith(`${ROOT}/behavior/`))
      // A subcommand family's `*ControllerBase` is only ever inherited (one
      // controller per subcommand over a base per noun, controller-liquidity
      // D13) — no row names it, as no row names the kernel's.
      .filter((f) => !f.endsWith('ControllerBase'));
    for (const c of classes) {
      expect(named.has(c), `${c} is shipped but no row names it`).toBe(true);
    }
  });

  it('every brain this pack ships is named by some row, somewhere', () => {
    const brains = code.filter((f) => f.startsWith(`${ROOT}/behavior/`));
    expect(brains.sort()).toEqual([
      `${ROOT}/behavior/consigns`,
      `${ROOT}/behavior/stocks`,
    ]);
    // The rows that name them live in the packs whose agents run them
    // (terminus's keeper and the goods-yard hands), so the assertion here
    // is the roster; `lint:census` covers the naming.
  });
});
