/**
 * lint:goods-packs on throwaway content trees: it fires on each way a trade can
 * come to need a pack of goods, and stays quiet on the ways it may not.
 */
import { describe, it, expect } from 'vitest';
import { PackFixture } from './pack-fixture';
import { checkGoodsPacks } from '../check-goods-packs';

type Pack = {
  root: string;
  depends?: string[];
  dev?: string[];
  manifest?: string;
  rows?: Record<string, string>;
  recipes?: Record<string, string>;
  code?: Record<string, string>;
};

/** A pack of goods with one loaf and its recipe, and whatever the case adds: each thing by its path under its pack's root. */
function tree(packs: Record<string, Pack>): string {
  const fixture = new PackFixture().pack('platform', '/platform');
  const all: Record<string, Pack> = {
    larder: {
      root: '/goods/larder',
      depends: ['trade-baking'],
      rows: { 'thing/loaf': 'class: /platform/thing/Thing\n' },
      recipes: { 'plain-loaf': 'name: Loaf\n' },
    },
    ...packs,
  };
  for (const [id, p] of Object.entries(all)) {
    fixture.pack(id, p.root, p);
    for (const [at, body] of Object.entries(p.rows ?? {})) fixture.row(id, `${p.root}/${at}`, body);
    for (const [at, body] of Object.entries(p.recipes ?? {})) fixture.document(id, `${p.root}/recipes/${at}`, 'recipe', body);
    for (const [at, body] of Object.entries(p.code ?? {})) fixture.code(id, `${p.root}/${at}`, body);
  }
  return fixture.contentDir;
}

const details = (packs: Record<string, Pack>): string[] => checkGoodsPacks(tree(packs)).findings.map((f) => `${f.where}: ${f.detail}`);
const baking = (rest: Partial<Pack>): Record<string, Pack> => ({ 'trade-baking': { root: '/trade/baking', ...rest } });

describe('lint:goods-packs', () => {
  it('quiet when the goods name the trade, and the trade asks by tag', () => {
    expect(details(baking({ recipes: { dough: 'inputSlots: [{ slot: flour, category: flour }]\n' } }))).toEqual([]);
  });

  it('fires on a dependency, and on a dev dependency', () => {
    expect(details(baking({ depends: ['larder'] }))).toEqual(['trade-baking/package.json: dependencies names larder, a pack of goods']);
    expect(details(baking({ dev: ['larder'] }))).toEqual(['trade-baking/package.json: devDependencies names larder, a pack of goods']);
  });

  it('fires on goods behind a pack it depends on, and shows the way there', () => {
    expect(details({ ...baking({ depends: ['town'] }), town: { root: '/guild/town', depends: ['larder'] } })).toEqual([
      'trade-baking/package.json: depends on a pack of goods through trade-baking → town → larder',
    ]);
  });

  it('fires on a row, on its `extends:`, on a manifest and on code', () => {
    const found = details(
      baking({
        manifest: 'boot: [/goods/larder/thing/loaf]\n',
        rows: { 'thing/roll': 'extends: /goods/larder/thing/loaf\ndata:\n  props: [{ template: /goods/larder/thing/loaf }]\n' },
        code: { 'thing/Oven': "const LOAF = '/goods/larder/thing/loaf';\nimport x from '@saxonberg/content-larder/x';\n" },
      }),
    );
    expect(found).toHaveLength(5);
    expect(found).toContain('trade-baking/source/thing/Oven.ts:1: names /goods/larder/thing/loaf');
    expect(found).toContain('trade-baking/source/thing/Oven.ts:2: names @saxonberg/content-larder');
  });

  it('fires on a recipe word only the goods ship, and not on one a trade ships too', () => {
    const rows = { 'thing/board': 'data:\n  jobs:\n    - recipe: plain-loaf\n' };
    expect(details(baking({ rows }))).toEqual([
      "trade-baking/content/thing/board.yaml:3: names the recipe 'plain-loaf', which only a pack of goods ships",
    ]);
    expect(details(baking({ rows, recipes: { 'plain-loaf': 'name: Loaf\n' } }))).toEqual([]);
  });

  it('fires on a goods pack’s folder in shipped code, and lets a manifest say where the food went', () => {
    expect(details(baking({ code: { 'thing/Oven': "const at = join(CONTENT, 'larder');\n" } }))).toEqual([
      'trade-baking/source/thing/Oven.ts:1: names larder',
    ]);
    expect(details(baking({ manifest: 'description: the loaves are the `larder` pack’s\n' }))).toEqual([]);
  });

  it('does not read a comment, a test, or a pack that is no trade', () => {
    expect(
      details({
        ...baking({
          rows: {
            'thing/roll': '# the loaf is /goods/larder/thing/loaf\nclass: /platform/thing/Thing # /goods/larder/x\n',
          },
          code: {
            'thing/Oven': "/** makes `/goods/larder/thing/loaf` */\n// '/goods/larder/thing/loaf'\n",
            '__tests__/oven.test': "const LOAF = '/goods/larder/thing/loaf';\n",
          },
        }),
        town: { root: '/guild/town', depends: ['larder'], rows: { 'thing/loaf': 'extends: /goods/larder/thing/loaf\n' } },
      }),
    ).toEqual([]);
  });
});
