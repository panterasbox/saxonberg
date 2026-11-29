/**
 * ⭐⭐ The inheritance merge exists TWICE — `Template` (what a clone sees)
 * and `pack-roots.ts` (what every gate and `rows:dump` see). One table of
 * cases runs through both and asserts the same effective data and the
 * same removals, so the two cannot drift again (agent-taxonomy R6; the
 * fold into one implementation is an api-normalization fault line).
 */
import '../../src/test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { Template } from '../../src/mud/lib/stuff/Template';
import { ZoneApi } from '../../src/mud/api/zone';
import { MixinApi } from '../../src/mud/api/mixin';
import { StuffApi } from '../../src/mud/api/stuff';
import { PersistenceManager, Collections } from '../../src/backend/PersistenceManager';
import { withSaveMany } from '../../src/mud/lib/persistence/__tests__/pm-fake';
import { effectiveRow, type FieldRule, type TemplateRow } from '../pack-roots';

const META = {
  props: { persistent: true, inherit: 'by-entry' },
  costume: { persistent: true, inherit: 'by-entry' },
  behaviors: { persistent: true, inherit: 'by-entry', entryKey: 'brain' },
  details: { persistent: true, inherit: 'by-key' },
  exits: { persistent: true, inherit: 'never' },
} as const;

const RULES = new Map<string, FieldRule>(
  Object.entries(META).map(([k, v]) => [
    k,
    { inherit: v.inherit, ...('entryKey' in v ? { entryKey: v.entryKey } : {}) },
  ]),
);

type Row = { path: string; class?: string; extends?: string; data: Record<string, unknown> };

async function runtime(rows: Row[], at: string) {
  const store = rows.map((r, i) => ({ ...r, class: r.class ?? null, _id: String(i + 1) }));
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({
      save: vi.fn(),
      find: vi.fn(async (c: string, q: Record<string, unknown>) =>
        c === Collections.Content && typeof q.path === 'string'
          ? store.filter((d) => d.path === q.path)
          : [],
      ),
      findById: vi.fn(async () => null),
    }) as unknown as PersistenceManager,
  );
  vi.spyOn(ZoneApi, 'isFolderClass').mockResolvedValue(false);
  vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(class Fake {} as never);
  const realMeta = MixinApi.getAllFieldMeta.bind(MixinApi);
  vi.spyOn(MixinApi, 'getAllFieldMeta').mockImplementation((ctor) =>
    (ctor as { name?: string }).name === 'Fake' ? (META as never) : realMeta(ctor),
  );
  const t = (await Template.findByPath(at))!;
  return { data: t.data, removed: t.removed };
}

function lint(rows: Row[], at: string) {
  const map = new Map<string, TemplateRow>(
    rows.map((r) => [r.path, { file: r.path, path: r.path, pack: 'p', raw: r as never }]),
  );
  const eff = effectiveRow(at, map, () => RULES);
  return { data: eff.data, removed: eff.removed ?? {} };
}

const stokes = { brain: '/lib/behavior/stokes', trigger: 'candidate' };
const idles = { brain: '/lib/behavior/idles', trigger: 'candidate' };

const CASES: Array<{ name: string; rows: Row[] }> = [
  {
    name: 'behaviors: parent survives, child appends',
    rows: [
      { path: '/p', class: '/c', data: { behaviors: [stokes] } },
      { path: '/x', extends: '/p', data: { behaviors: [idles] } },
    ],
  },
  {
    name: 'behaviors: same brain replaces in place; `as` keeps two apart',
    rows: [
      { path: '/p', class: '/c', data: { behaviors: [{ ...stokes, as: 'a' }, { ...stokes, as: 'b' }, idles] } },
      { path: '/x', extends: '/p', data: { behaviors: [{ ...stokes, as: 'b', config: { n: 1 } }, { ...idles, config: {} }] } },
    ],
  },
  {
    name: 'behaviors: a removal, three deep, recorded from the row that states it',
    rows: [
      { path: '/g', class: '/c', data: { behaviors: [stokes, idles] } },
      { path: '/p', extends: '/g', data: { details: { a: 1 } } },
      { path: '/x', extends: '/p', data: { behaviors: [{ remove: '/lib/behavior/stokes', why: 'no fire' }] } },
    ],
  },
  {
    name: 'costume: by `as`, with a removal and a substitution',
    rows: [
      { path: '/p', class: '/c', data: { costume: [{ template: '/s', as: 'shirt' }, { template: '/t', as: 'trousers' }, '/hat'] } },
      { path: '/x', extends: '/p', data: { costume: [{ remove: 'trousers', why: 'a kilt' }, { template: '/s2', as: 'shirt' }, '/kilt'] } },
    ],
  },
  {
    name: 'props: duplicates preserved, a named duplicate substitutes once',
    rows: [
      { path: '/p', class: '/c', data: { props: ['/stool', '/stool', '/lamp', '/lamp'] } },
      { path: '/x', extends: '/p', data: { props: [{ template: '/stool', count: 6 }] } },
    ],
  },
  {
    name: 'by-key and never',
    rows: [
      { path: '/p', class: '/c', data: { details: { a: 1, b: 2 }, exits: ['n'] } },
      { path: '/x', extends: '/p', data: { details: { b: 3 } } },
    ],
  },
];

afterEach(() => vi.restoreAllMocks());

describe('⭐⭐ the two merges agree', () => {
  for (const c of CASES) {
    it(c.name, async () => {
      const a = await runtime(c.rows, '/x');
      const b = lint(c.rows, '/x');
      expect(b.data).toEqual(a.data);
      expect(b.removed).toEqual(a.removed);
    });
  }

  it('and both refuse a dangling removal (one throws, one reports)', async () => {
    const rows: Row[] = [
      { path: '/p', class: '/c', data: { behaviors: [idles] } },
      { path: '/x', extends: '/p', data: { behaviors: [{ remove: 'nope', why: 'x' }] } },
    ];
    await expect(runtime(rows, '/x')).rejects.toThrow(/removes 'nope'/);
    const map = new Map<string, TemplateRow>(
      rows.map((r) => [r.path, { file: r.path, path: r.path, pack: 'p', raw: r as never }]),
    );
    expect(effectiveRow('/x', map, () => RULES).removalProblems).toEqual([
      "/x · behaviors: removes 'nope', which no ancestor states",
    ]);
  });
});
