/**
 * lint:document-kinds on throwaway content trees — a folder groups files and
 * never changes a word, so the word checks read every depth (row-folders D2).
 */
import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { checkDocumentKinds } from '../check-document-kinds';

/** `<tmp>/<pack>/{pack.yaml,package.json,content/…}` for each pack. */
function tree(packs: Record<string, { root: string; depends?: string[]; files: Record<string, unknown> }>): string {
  const content = mkdtempSync(join(tmpdir(), 'doc-kinds-'));
  for (const [id, p] of Object.entries(packs)) {
    const dir = join(content, id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'pack.yaml'), YAML.stringify({ id, root: p.root }));
    const deps = Object.fromEntries((p.depends ?? []).map((d) => [`@saxonberg/content-${d}`, 'workspace:*']));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `@saxonberg/content-${id}`, dependencies: deps }));
    for (const [rel, body] of Object.entries(p.files)) {
      const file = join(dir, 'content', rel);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, YAML.stringify(body));
    }
  }
  return content;
}

const REASON_KIND = { title: 'Refusal reason', traits: { shipped: { dir: 'reasons' }, keyworded: { unique: true } } };
const RECIPE_KIND = { title: 'Recipe', traits: { shipped: { dir: 'recipes' }, keyworded: {} } };

describe('lint:document-kinds — words survive a folder', () => {
  it('a kind declared in a subsystem folder is read by its leaf', () => {
    const content = tree({
      platform: { root: '/platform', files: { 'kinds/shell/reason.yaml': REASON_KIND, 'reasons/boundary/locked.yaml': { says: 'x' } } },
    });
    expect(checkDocumentKinds(content)).toEqual([]);
  });

  it('⭐ a planted second `not-holder` in another folder fails: the reason kind is unique', () => {
    const content = tree({
      platform: {
        root: '/platform',
        files: {
          'kinds/shell/reason.yaml': REASON_KIND,
          'reasons/moderation/not-holder.yaml': { says: 'x' },
          'reasons/court/case/not-holder.yaml': { says: 'y' },
        },
      },
    });
    expect(checkDocumentKinds(content).join('\n')).toMatch(/reason word 'not-holder' is shipped twice/);
  });

  it('a recipe leaf repeated across folders fails; its repeated keywords do not', () => {
    const ok = tree({
      platform: {
        root: '/platform',
        files: {
          'kinds/craft/recipe.yaml': RECIPE_KIND,
          'recipes/glass-of-red.yaml': { name: 'Red', keywords: ['wine'] },
          'recipes/glass-of-white.yaml': { name: 'White', keywords: ['wine'] },
        },
      },
    });
    expect(checkDocumentKinds(ok)).toEqual([]);
    const bad = tree({
      platform: {
        root: '/platform',
        files: {
          'kinds/craft/recipe.yaml': RECIPE_KIND,
          'recipes/part/blade.yaml': { name: 'Blade' },
          'recipes/blade.yaml': { name: 'Blade again' },
        },
      },
    });
    expect(checkDocumentKinds(bad).join('\n')).toMatch(/recipe 'blade' is shipped twice/);
  });
});
