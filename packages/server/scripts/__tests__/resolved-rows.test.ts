/**
 * resolved-rows — the before/after record a taxonomy pass is checked by.
 *
 * ⭐ The cases that matter: a job's work moving from a person's row to their
 * seat compares EQUAL with `--compose-seats`; an intended difference passes
 * only when it is allowed AND occurs; a reordered list is a note.
 */

import '../../src/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { dumpRows, diffDumps } from '../resolved-rows';
import type { InheritanceIndex, TemplateRow } from '../pack-roots';

function index(raws: Record<string, Record<string, unknown>>): InheritanceIndex {
  const rows = new Map<string, TemplateRow>();
  for (const [path, raw] of Object.entries(raws)) {
    rows.set(path, { file: `${path}.yaml`, path, pack: 'fixture', raw });
  }
  const byEntry = new Map([
    ['costume', { inherit: 'by-entry' as const }],
    ['behaviors', { inherit: 'by-entry' as const }],
  ]);
  return { rows, byFile: new Map(), rules: () => byEntry };
}

const stokes = { brain: '/lib/behavior/stokes', trigger: 'candidate' };
const idles = { brain: '/lib/behavior/idles', trigger: 'candidate' };

const before = index({
  '/platform/agent/person': {
    class: '/platform/agent/Extra',
    data: { costume: [{ template: '/shirt', as: 'shirt' }] },
  },
  '/w/agent/smith': {
    extends: '/platform/agent/person',
    data: { behaviors: [idles, stokes], costume: ['/jacket'] },
  },
  '/w/idea/works': {
    class: '/platform/idea/Business',
    data: {
      positions: [{ key: 'smith', noun: 'smith' }],
      rosterSlots: [{ positionKey: 'smith', assignee: '/w/agent/smith' }],
    },
  },
});

const after = index({
  '/platform/agent/person': {
    class: '/platform/agent/Extra',
    data: { costume: [{ template: '/shirt', as: 'shirt' }] },
  },
  '/w/agent/smith': {
    extends: '/platform/agent/person',
    data: { behaviors: [idles] },
  },
  '/w/idea/works': {
    class: '/platform/idea/Business',
    data: {
      positions: [
        {
          key: 'smith',
          noun: 'smith',
          duties: [{ ...stokes, while: 'held' }],
          kit: ['/jacket'],
        },
      ],
      rosterSlots: [{ positionKey: 'smith', assignee: '/w/agent/smith' }],
    },
  },
});

const business = { isBusiness: (cls: string) => cls.endsWith('/Business') };

describe('rows:dump --compose-seats', () => {
  it('⭐ a job moved from the row to the seat composes to the same person', () => {
    const a = dumpRows(before, { composeSeats: true, ...business, under: ['/w/agent/'] });
    const b = dumpRows(after, { composeSeats: true, ...business, under: ['/w/agent/'] });
    expect(diffDumps(a, b).failures).toEqual([]);
  });

  it('without it, the move is a difference', () => {
    const a = dumpRows(before, { ...business, under: ['/w/agent/'] });
    const b = dumpRows(after, { ...business, under: ['/w/agent/'] });
    const { failures } = diffDumps(a, b);
    expect(failures.some((f) => f.includes('behaviors'))).toBe(true);
    expect(failures.some((f) => f.includes('costume'))).toBe(true);
  });

  it('the person row wins: a duty its own row states is not added twice', () => {
    const own = index({
      ...Object.fromEntries(after.rows.entries().map(([k, v]) => [k, v.raw])),
      '/w/agent/smith': {
        extends: '/platform/agent/person',
        data: { behaviors: [idles, stokes], costume: ['/jacket'] },
      },
    });
    const dump = dumpRows(own, { composeSeats: true, ...business, under: ['/w/agent/smith'] });
    const brains = (dump['/w/agent/smith']!.data.behaviors as Array<{ brain: string }>).map(
      (b) => b.brain,
    );
    expect(brains.filter((b) => b.endsWith('stokes'))).toHaveLength(1);
  });

  it('a seat on a house that is not a Business composes nothing', () => {
    const dump = dumpRows(after, {
      composeSeats: true,
      isBusiness: () => false,
      under: ['/w/agent/smith'],
    });
    expect(dump['/w/agent/smith']!.data.behaviors).toEqual([idles]);
  });

  it('--agents-and-houses keeps people and charts, and nothing else', () => {
    const dump = dumpRows(after, { agentsAndHouses: true, ...business });
    expect(Object.keys(dump).sort()).toEqual([
      '/platform/agent/person',
      '/w/agent/smith',
      '/w/idea/works',
    ]);
  });
});

describe('rows:diff', () => {
  const a = dumpRows(before, business);
  const b = dumpRows(after, business);

  it('an allowed difference that occurs passes', () => {
    const allow = [
      { row: '/w/agent/smith', field: 'behaviors' },
      { row: '/w/agent/smith', field: 'costume' },
      { row: '/w/idea/works', field: 'positions' },
    ];
    expect(diffDumps(a, b, allow).failures).toEqual([]);
  });

  it('⚠ an allowance that does not occur fails, so the file cannot rot', () => {
    const allow = [{ row: '/w/agent/nobody', field: 'costume' }];
    expect(diffDumps(a, a, allow).failures).toEqual([
      'allowed but did not occur: /w/agent/nobody · costume',
    ]);
  });

  it('a reordered list is a note, not a failure', () => {
    const x = { '/r': { class: 'c', data: { keywords: ['a', 'b'] }, chain: [] } };
    const y = { '/r': { class: 'c', data: { keywords: ['b', 'a'] }, chain: [] } };
    const out = diffDumps(x, y);
    expect(out.failures).toEqual([]);
    expect(out.notes).toEqual(['/r · keywords: same entries, new order']);
  });

  it('a row that appears or disappears is the field (row)', () => {
    const x = { '/r': { class: 'c', data: {}, chain: [] } };
    expect(diffDumps(x, {}).failures).toEqual(['/r · (row): removed']);
    expect(diffDumps({}, x).failures).toEqual(['/r · (row): added']);
  });

  it('an abstract flag change is a difference', () => {
    const x = { '/r': { class: 'c', data: {}, chain: [] } };
    const y = { '/r': { class: 'c', data: {}, chain: [], abstract: true as const } };
    expect(diffDumps(x, y).failures).toEqual(['/r · (abstract): false → true']);
  });
  it('⭐ a stated change must equal the reported detail', () => {
    const x = { '/r': { class: '/old/A', data: {}, chain: [] } };
    const y = { '/r': { class: '/new/B', data: {}, chain: [] } };
    expect(
      diffDumps(x, y, [{ row: '/r', field: '(class)', change: '/old/A → /new/B' }]).failures,
    ).toEqual([]);
    expect(
      diffDumps(x, y, [{ row: '/r', field: '(class)', change: '/old/A → /new/C' }]).failures,
    ).toEqual([
      '/r · (class): /old/A → /new/B',
      'allowed but did not occur: /r · (class) (change: /old/A → /new/C)',
    ]);
  });
});

describe('rows:diff --class-map', () => {
  const x = {
    '/r': { class: '/old/A', data: { n: 1 }, chain: [] },
    '/s': { class: '/kept/K', data: {}, chain: [] },
  };
  const y = {
    '/r': { class: '/new/B', data: { n: 1 }, chain: [] },
    '/s': { class: '/kept/K', data: {}, chain: [] },
  };

  it('⭐ a mapped class is no difference', () => {
    expect(diffDumps(x, y).failures).toEqual(['/r · (class): /old/A → /new/B']);
    expect(diffDumps(x, y, [], { '/old/A': '/new/B' }).failures).toEqual([]);
  });

  it('a row mapped to the wrong class still differs, from the mapped class', () => {
    expect(diffDumps(x, y, [], { '/old/A': '/new/C' }).failures).toEqual([
      '/r · (class): /new/C → /new/B',
    ]);
  });

  it('⚠ a map entry no row uses fails, so the map cannot rot', () => {
    expect(diffDumps(x, y, [], { '/old/A': '/new/B', '/gone/G': '/new/H' }).failures).toEqual([
      'class map entry no row uses: /gone/G → /new/H',
    ]);
  });
});

describe('rows:diff --path-map (the folder pass)', () => {
  const kind = { class: '/k/Thing', data: { weight: 1 }, chain: [], abstract: true as const };
  const before = {
    '/s/thing/top': kind,
    '/s/thing/smock': { class: '/k/Thing', data: { weight: 1 }, chain: ['/s/thing/top'] },
    '/s/thing/rack': { class: '/k/Thing', data: { holds: ['/s/thing/smock'] }, chain: [] },
  };
  const map = { '/s/thing/top': '/s/thing/kind/top', '/s/thing/smock': '/s/thing/clothes/smock' };
  const after = {
    '/s/thing/kind/top': kind,
    '/s/thing/clothes/smock': {
      class: '/k/Thing',
      data: { weight: 1 },
      chain: ['/s/thing/kind/top'],
    },
    '/s/thing/rack': { class: '/k/Thing', data: { holds: ['/s/thing/clothes/smock'] }, chain: [] },
  };

  it('a moved row, and a row whose data cites it, diff to nothing', () => {
    expect(diffDumps(before, after, [], {}, map).failures).toEqual([]);
  });

  it('without the map the move is a difference', () => {
    expect(diffDumps(before, after).failures.length).toBeGreaterThan(0);
  });

  it('a map entry nothing uses fails', () => {
    expect(
      diffDumps(before, after, [], {}, { ...map, '/s/thing/ghost': '/s/thing/x/ghost' }).failures,
    ).toEqual(['path map entry nothing uses: /s/thing/ghost → /s/thing/x/ghost']);
  });

  it('two old paths sent to one new path fail (a lost row cannot hide behind the merge)', () => {
    const b = { ...before, '/s/thing/apron': { class: '/k/Thing', data: { weight: 1 }, chain: ['/s/thing/top'] } };
    const m = { ...map, '/s/thing/apron': '/s/thing/clothes/smock' };
    const failures = diffDumps(b, after, [], {}, m).failures;
    expect(failures).toContain('path map sends /s/thing/apron, /s/thing/smock to one path: /s/thing/clothes/smock');
    expect(failures).toContain('path map lands a moved row on a row that is already there: /s/thing/clothes/smock');
  });

  it('a price list keyed by a moved row diffs to nothing (a data key is a path too)', () => {
    const b = { ...before, '/s/thing/counter': { class: '/k/Thing', data: { prices: { '/s/thing/smock': 3 } }, chain: [] } };
    const a = { ...after, '/s/thing/counter': { class: '/k/Thing', data: { prices: { '/s/thing/clothes/smock': 3 } }, chain: [] } };
    expect(diffDumps(b, a, [], {}, map).failures).toEqual([]);
  });

  it('a moved row whose data also changed is reported', () => {
    const changed = {
      ...after,
      '/s/thing/clothes/smock': { ...after['/s/thing/clothes/smock'], data: { weight: 2 } },
    };
    expect(diffDumps(before, changed, [], {}, map).failures).toEqual([
      '/s/thing/clothes/smock · weight: 1 → 2',
    ]);
  });
});
