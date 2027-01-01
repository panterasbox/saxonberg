/**
 * lint:document-kinds on throwaway content trees — a folder groups files and
 * never changes a word, so the word checks read every depth (row-folders D2).
 */
import { describe, it, expect } from 'vitest';
import { PackFixture } from './pack-fixture';
import { checkDocumentKinds } from '../check-document-kinds';

/** Packs and the documents each ships, by `<path under its root>.<kind>`. */
function tree(packs: Record<string, { root: string; depends?: string[]; files: Record<string, unknown> }>): string {
  const fixture = new PackFixture();
  for (const [id, p] of Object.entries(packs)) {
    fixture.pack(id, p.root, { depends: p.depends });
    for (const [named, body] of Object.entries(p.files)) {
      const dot = named.lastIndexOf('.');
      fixture.document(id, `${p.root}/${named.slice(0, dot)}`, named.slice(dot + 1), body as object);
    }
  }
  return fixture.contentDir;
}

const REASON_KIND = { title: 'Refusal reason', traits: { shipped: { dir: 'reasons' }, keyworded: { unique: true } } };
const RECIPE_KIND = { title: 'Recipe', traits: { shipped: { dir: 'recipes' }, keyworded: {} } };

describe('lint:document-kinds — words survive a folder', () => {
  it('a kind declared in a subsystem folder is read by its leaf', () => {
    const content = tree({
      platform: { root: '/platform', files: { 'kinds/shell/reason.kind': REASON_KIND, 'reasons/boundary/locked.reason': { says: 'x' } } },
    });
    expect(checkDocumentKinds(content)).toEqual([]);
  });

  it('⭐ a planted second `not-holder` in another folder fails: the reason kind is unique', () => {
    const content = tree({
      platform: {
        root: '/platform',
        files: {
          'kinds/shell/reason.kind': REASON_KIND,
          'reasons/moderation/not-holder.reason': { says: 'x' },
          'reasons/court/case/not-holder.reason': { says: 'y' },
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
          'kinds/craft/recipe.kind': RECIPE_KIND,
          'recipes/glass-of-red.recipe': { name: 'Red', keywords: ['wine'] },
          'recipes/glass-of-white.recipe': { name: 'White', keywords: ['wine'] },
        },
      },
    });
    expect(checkDocumentKinds(ok)).toEqual([]);
    const bad = tree({
      platform: {
        root: '/platform',
        files: {
          'kinds/craft/recipe.kind': RECIPE_KIND,
          'recipes/part/blade.recipe': { name: 'Blade' },
          'recipes/blade.recipe': { name: 'Blade again' },
        },
      },
    });
    expect(checkDocumentKinds(bad).join('\n')).toMatch(/recipe 'blade' is shipped twice/);
  });
});
