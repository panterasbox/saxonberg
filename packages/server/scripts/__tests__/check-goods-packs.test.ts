/**
 * lint:goods-packs on throwaway content trees: it fires on each way a trade can
 * come to need a pack of goods, and stays quiet on the ways it may not.
 */
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { checkGoodsPacks } from '../check-goods-packs';

type Pack = { root: string; depends?: string[]; dev?: string[]; files?: Record<string, string> };
const deps = (ids: string[] = []) => Object.fromEntries(ids.map((d) => [`@saxonberg/content-${d}`, 'workspace:*']));

/** The kernel's pack, a pack of goods with one loaf and its recipe, and whatever the case adds. */
function tree(packs: Record<string, Pack>): string {
  const content = mkdtempSync(join(tmpdir(), 'goods-packs-'));
  const all: Record<string, Pack> = {
    platform: { root: '/platform', files: { 'content/kinds/recipe.yaml': 'title: Recipe\ntraits: { shipped: { dir: recipes } }\n' } },
    larder: {
      root: '/goods/larder',
      depends: ['trade-baking'],
      files: { 'content/goods/larder/thing/loaf.yaml': 'class: /platform/thing/Thing\n', 'content/recipes/plain-loaf.yaml': 'name: Loaf\n' },
    },
    ...packs,
  };
  for (const [id, p] of Object.entries(all)) {
    const files: Record<string, string> = {
      'pack.yaml': `id: ${id}\nroot: ${p.root}\n`,
      'package.json': JSON.stringify({ dependencies: deps(p.depends), devDependencies: deps(p.dev) }),
      ...p.files,
    };
    for (const [rel, body] of Object.entries(files)) {
      mkdirSync(dirname(join(content, id, rel)), { recursive: true });
      writeFileSync(join(content, id, rel), body);
    }
  }
  return content;
}

const details = (packs: Record<string, Pack>): string[] => checkGoodsPacks(tree(packs)).findings.map((f) => `${f.where}: ${f.detail}`);
const baking = (rest: Partial<Pack>): Record<string, Pack> => ({ 'trade-baking': { root: '/trade/baking', ...rest } });

describe('lint:goods-packs', () => {
  it('quiet when the goods name the trade, and the trade asks by tag', () => {
    expect(details(baking({ files: { 'content/recipes/dough.yaml': 'inputSlots: [{ slot: flour, category: flour }]\n' } }))).toEqual([]);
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
        files: {
          'content/trade/baking/thing/roll.yaml': 'extends: /goods/larder/thing/loaf\ndata:\n  props: [{ template: /goods/larder/thing/loaf }]\n',
          'pack.yaml': 'id: trade-baking\nroot: /trade/baking\nboot: [/goods/larder/thing/loaf]\n',
          'src/thing/Oven.ts': "const LOAF = '/goods/larder/thing/loaf';\nimport x from '@saxonberg/content-larder/src/x';\n",
        },
      }),
    );
    expect(found).toHaveLength(5);
    expect(found).toContain('trade-baking/source/thing/Oven.ts:1: names /goods/larder/thing/loaf');
    expect(found).toContain('trade-baking/source/thing/Oven.ts:2: names @saxonberg/content-larder');
  });

  it('fires on a recipe word only the goods ship, and not on one a trade ships too', () => {
    const row = { 'content/trade/baking/thing/board.yaml': 'data:\n  jobs:\n    - recipe: plain-loaf\n' };
    expect(details(baking({ files: row }))).toEqual([
      "trade-baking/content/trade/baking/thing/board.yaml:3: names the recipe 'plain-loaf', which only a pack of goods ships",
    ]);
    expect(details(baking({ files: { ...row, 'content/recipes/plain-loaf.yaml': 'name: Loaf\n' } }))).toEqual([]);
  });

  it('fires on a goods pack’s folder in shipped code, and lets a manifest say where the food went', () => {
    expect(details(baking({ files: { 'src/thing/Oven.ts': "const at = join(CONTENT, 'larder', 'content');\n" } }))).toEqual([
      'trade-baking/source/thing/Oven.ts:1: names larder',
    ]);
    expect(details(baking({ files: { 'pack.yaml': 'id: trade-baking\nroot: /trade/baking\ndescription: the loaves are the `larder` pack’s\n' } }))).toEqual([]);
  });

  it('does not read a comment, a test, or a pack that is no trade', () => {
    expect(
      details({
        ...baking({
          files: {
            'content/trade/baking/thing/roll.yaml': '# the loaf is /goods/larder/thing/loaf\nclass: /platform/thing/Thing # /goods/larder/x\n',
            'src/thing/Oven.ts': "/** makes `/goods/larder/thing/loaf` */\n// '/goods/larder/thing/loaf'\n",
            'src/__tests__/oven.test.ts': "const LOAF = '/goods/larder/thing/loaf';\n",
          },
        }),
        town: { root: '/guild/town', depends: ['larder'], files: { 'content/guild/town/thing/loaf.yaml': 'extends: /goods/larder/thing/loaf\n' } },
      }),
    ).toEqual([]);
  });
});
