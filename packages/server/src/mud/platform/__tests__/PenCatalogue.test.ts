/**
 * The pen rows (images plan W0, D10): a pen is a row a pack ships; a
 * malformed one is refused at parse — the installer's check — a key means
 * one pen, and the default pen for a subject is the longest match, a kinded
 * entry beating a bare one, the plain pen's `/` the floor.
 */

import '../../../test-bootstrap';
import { afterEach, describe, it, expect, vi } from 'vitest';
import PenCatalogue from '../idea/catalogue/PenCatalogue';
import { StuffApi } from '../../api/stuff';
import { AccessApi } from '../../api/access';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { findDocuments } from '../../lib/document/__tests__/document-query';

const catalogue = (): PenCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/PenCatalogue', () => new PenCatalogue());

const ROW = {
  name: 'Art Deco (poster)',
  grade: 'school of',
  author: 'Art Deco',
  style: 'Bold simplified shapes.',
  model: 'gpt-image-2.6-sunburst',
  sizes: { wide: '1536x1024', tall: '1024x1536', square: '1024x1024' },
  quality: 'high',
  statement: 'The bar in its own hand.',
  draws: "the lounge and Dave's Bar: people",
  defaultFor: [{ under: '/world/testbed/lounge', kind: 'agent' }],
};

const PLAIN = {
  ...ROW,
  name: 'plain',
  grade: 'original',
  author: undefined,
  statement: 'Plainly stated.',
  draws: 'everything, unless its content names a pen',
  defaultFor: [{ under: '/' }],
};

/** Parse and keep a pen at `path`, as the catalogue's read does. */
function keep(path: string, data: Record<string, unknown>): void {
  catalogue().remember(path, catalogue().parse(data, path));
}

afterEach(() => {
  catalogue().forget();
  vi.restoreAllMocks();
});

describe('a pen row', () => {
  it('parses into a Pen keyed by its leaf, with its attribution', () => {
    const p = catalogue().parse(ROW, '/world/testbed/lounge/pens/poster');
    expect(p.getKey()).toBe('poster');
    expect(p.getName()).toBe('Art Deco (poster)');
    expect(p.attribution()).toBe('school of Art Deco');
    expect(p.sizeFor('tall')).toBe('1024x1536');
    expect(p.getDefaults()).toEqual([{ under: '/world/testbed/lounge', kind: 'agent', statement: null }]);
    expect(catalogue().parse(PLAIN, '/platform/pens/plain').attribution()).toBe('original');
    expect(catalogue().parse({ ...ROW, grade: 'after', author: 'John James Audubon' }, '/x/pens/a').attribution()).toBe(
      'after John James Audubon',
    );
    expect(catalogue().parse({ ...ROW, grade: 'derived', author: 'Thomas Kinkade' }, '/x/pens/k').attribution()).toBe(
      'Thomas Kinkade (derived)',
    );
  });

  it('refuses a malformed row', () => {
    const at = '/x/pens/bad';
    expect(() => catalogue().parse({ ...ROW, grade: 'by' }, at)).toThrow(/grade 'by'/);
    expect(() => catalogue().parse({ ...ROW, author: undefined }, at)).toThrow(/no author/);
    expect(() => catalogue().parse({ ...PLAIN, author: 'Somebody' }, at)).toThrow(/names no author/);
    expect(() => catalogue().parse({ ...ROW, sizes: { wide: '1536x1024', tall: 'big' } }, at)).toThrow(/sizes.tall/);
    expect(() => catalogue().parse({ ...ROW, draws: ' ' }, at)).toThrow(/draws must be words/);
    expect(() => catalogue().parse({ ...ROW, defaultFor: [{ under: 'world' }] }, at)).toThrow(/absolute path/);
    expect(() => catalogue().parse({ ...ROW, defaultFor: [{ under: '/w', kind: 'room' }] }, at)).toThrow(/kind 'room'/);
    expect(() => catalogue().parse({ ...ROW, defaultFor: [{ under: '/w', pen: 'x' }] }, at)).toThrow(/unknown pen/);
    expect(() => catalogue().parse(ROW, '/x/pens/Not A Slug')).toThrow(/not a slug/);
  });

  it('refuses a second pen under a key another pen holds', () => {
    keep('/world/testbed/lounge/pens/poster', ROW);
    expect(() => keep('/nature/pens/poster', ROW)).toThrow(/already the pen at '\/world\/testbed\/lounge\/pens\/poster'/);
    // The same path read again is the same pen, not a duplicate.
    expect(() => keep('/world/testbed/lounge/pens/poster', ROW)).not.toThrow();
  });
});

describe('the default pen (D10)', () => {
  const stand = (): void => {
    keep('/platform/pens/plain', PLAIN);
    keep('/world/testbed/lounge/pens/engraving', {
      ...ROW,
      name: 'Art Deco (engraving)',
      defaultFor: [
        { under: '/world/testbed/lounge', kind: 'location' },
        { under: '/world/testbed/lounge', kind: 'thing' },
      ],
    });
    keep('/world/testbed/lounge/pens/poster', ROW);
    keep('/world/testbed/lounge/pens/lounge-all', {
      ...ROW,
      name: 'the lounge, bare',
      statement: 'Bare.',
      defaultFor: [{ under: '/world/testbed/lounge' }],
    });
    keep('/nature/pens/audubon', {
      ...ROW,
      name: 'Audubon',
      grade: 'after',
      author: 'John James Audubon',
      defaultFor: [{ under: '/nature/idea/species', statement: 'A field-guide plate.' }],
    });
    keep('/nature/pens/portrait', {
      ...ROW,
      name: 'the Deco portrait set',
      defaultFor: [{ under: '/nature/idea/species/homo' }],
    });
  };

  it('the longest under wins', () => {
    stand();
    expect(catalogue().defaultFor('/nature/idea/species/lambret', 'idea')?.pen.getKey()).toBe('audubon');
    expect(catalogue().defaultFor('/nature/idea/species/homo/orcus', 'idea')?.pen.getKey()).toBe('portrait');
  });

  it('a kinded entry beats a bare one at equal length', () => {
    stand();
    expect(catalogue().defaultFor('/world/testbed/lounge/place/bar', 'location')?.pen.getKey()).toBe('engraving');
    expect(catalogue().defaultFor('/world/testbed/lounge/agent/dave', 'agent')?.pen.getKey()).toBe('poster');
    // An idea under the lounge is named by no kinded entry: the bare one.
    expect(catalogue().defaultFor('/world/testbed/lounge/idea/business', 'idea')?.pen.getKey()).toBe('lounge-all');
  });

  it('the plain pen is the floor, and a prefix is segment-wise', () => {
    stand();
    expect(catalogue().defaultFor('/world/testbed/market-street/place/arcade', 'location')?.pen.getKey()).toBe('plain');
    expect(catalogue().defaultFor('/world/testbed/loungeside/place/x', 'location')?.pen.getKey()).toBe('plain');
    expect(catalogue().defaultFor('/', null)?.pen.getKey()).toBe('plain');
  });

  it("the statement is the entry's, else the pen's", () => {
    stand();
    expect(catalogue().defaultFor('/nature/idea/species/lambret', 'idea')?.statement).toBe('A field-guide plate.');
    expect(catalogue().defaultFor('/world/testbed/lounge/agent/dave', 'agent')?.statement).toBe('The bar in its own hand.');
  });

  it('the plain pen is listed first, then the places\' pens, then the kinds\'', () => {
    stand();
    const keys = catalogue().pens().map((p) => p.getKey());
    expect(keys[0]).toBe('plain');
    expect(keys.indexOf('engraving')).toBeLessThan(keys.indexOf('audubon'));
  });

  it('with no pen at /, nothing is the default', () => {
    keep('/nature/pens/audubon', { ...ROW, name: 'Audubon', defaultFor: [{ under: '/nature/idea/species' }] });
    expect(catalogue().defaultFor('/test/x', 'location')).toBeNull();
  });
});

describe('a pen is pack content only', () => {
  it('a pen document no pack shipped is never listed, never a default, never named by --pen', async () => {
    const rows = [
      { _id: 'a', path: '/platform/pens/plain', owner: '', kind: 'illustration-pen', data: PLAIN, sourcePack: 'platform' },
      {
        _id: 'b',
        path: '/home/ana/pens/mine',
        owner: '/platform/agent/Avatar/ana',
        kind: 'illustration-pen',
        data: { ...ROW, name: 'my own', defaultFor: [{ under: '/world' }] },
      },
      {
        _id: 'c',
        path: '/home/ana/pens/stamped-null',
        owner: '/platform/agent/Avatar/ana',
        kind: 'illustration-pen',
        data: { ...ROW, name: 'also mine', defaultFor: [{ under: '/world/testbed' }] },
        sourcePack: null,
      },
    ];
    vi.spyOn(PersistenceManager, 'get').mockReturnValue(
      withSaveMany({
        isConnected: () => true,
        find: vi.fn(async (c: string, q: Record<string, unknown>) => (c === 'documents' ? findDocuments(rows, q) : [])),
        save: vi.fn(async () => 'x'),
        findById: vi.fn(async () => null),
        delete: vi.fn(),
      }) as unknown as PersistenceManager,
    );
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(true);
    await catalogue().ensureAll();
    expect(catalogue().pens().map((p) => p.getKey())).toEqual(['plain']);
    expect(catalogue().byKey('mine')).toBeNull();
    expect(catalogue().byKey('stamped-null')).toBeNull();
    expect(catalogue().defaultFor('/world/testbed/lounge/place/bar', 'location')?.pen.getKey()).toBe('plain');
  });
});
