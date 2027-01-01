/**
 * lint:aromas, proved on fixtures that must be caught (a gate that has never
 * been seen to fail is indistinguishable from one that cannot report).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { rmSync } from 'fs';
import { PackFixture } from './pack-fixture';
import { checkAromas } from '../check-aromas';

let root: string;
let packs: PackFixture;

/** `id` at its own ground: the commons at `/nature`, a trade at `/trade/<name>`. */
function pack(id: string, deps: string[] = []): void {
  packs.pack(id, id.startsWith('trade-') ? `/trade/${id.slice('trade-'.length)}` : `/${id}`, { depends: deps });
}
const row = (address: string, body: string): string => packs.row('trade-x', address, body);
const aroma = (path: string, body: string): string => packs.document('nature', `/nature/aromas/${path}`, 'aroma', body);

beforeEach(() => {
  packs = new PackFixture();
  root = packs.contentDir;
  pack('nature');
  aroma('tar', 'threshold: 1\n');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const material = (data: string, cls = '/platform/idea/material/Food') =>
  `class: ${cls}\ndata:\n${data}\n`;
const TAR = '/nature/aromas/tar';

describe('lint:aromas', () => {
  it('passes a row whose aroma path resolves in a dependency', () => {
    pack('trade-x', ['nature']);
    row(
      '/nature/idea/material/x',
      material(`  smells: [{ aroma: ${TAR}, strength: 10 }]`),
    );
    expect(checkAromas(root)).toEqual([]);
  });

  it('refuses a misspelled path, and a bare word', () => {
    pack('trade-x', ['nature']);
    row(
      '/nature/idea/material/x',
      material(`  smells: [{ aroma: ${TAR}r, strength: 10 }, { aroma: tar, strength: 10 }]`),
    );
    const found = checkAromas(root).join();
    expect(found).toMatch(/'\/nature\/aromas\/tarr', which is not an aroma document's path/);
    expect(found).toMatch(/'tar', which is not an aroma document's path/);
  });

  it("an aroma lives at its own pack's root: the same file name in two packs is two aromas", () => {
    pack('trade-x', ['nature']);
    packs.document('trade-x', '/trade/x/aromas/tar', 'aroma', 'parent: /nature/aromas/tar\n');
    row(
      '/nature/idea/material/x',
      material(`  smells: [{ aroma: /trade/x/aromas/tar, strength: 10 }, { aroma: ${TAR}, strength: 5 }]`),
    );
    expect(checkAromas(root)).toEqual([]);
  });

  it('⭐ a sensation a row or a flavor change names must be a document too', () => {
    pack('trade-x', ['nature']);
    packs.document('nature', '/nature/sensations/heat', 'sensation', 'threshold: 1\n');
    const HEAT = '/nature/sensations/heat';
    const felt = (path: string, cls = '/platform/idea/material/LiquidFood') =>
      material(`  sensations: [{ type: ${path}, amount: 1 }]`, cls);
    row('/nature/idea/material/x', felt(HEAT));
    expect(checkAromas(root)).toEqual([]);
    row('/nature/idea/material/x', felt(`${HEAT}s`));
    expect(checkAromas(root).join()).toMatch(/heats', which is not a sensation document's path/);
    row('/nature/idea/material/x', felt(HEAT, '/platform/idea/material/Dirt'));
    expect(checkAromas(root).join()).toMatch(/cannot hold one: a mouth feels a food/);
    row(
      '/nature/idea/material/x',
      material(`  kinetics: [{ key: k, flavor: { gains: [{ sensation: ${HEAT}x, amount: 1 }] } }]`),
    );
    expect(checkAromas(root).join()).toMatch(/flavor.gains names '.*heatx', which is not a sensation/);
  });

  it('refuses an aroma in a pack the namer does not depend on', () => {
    pack('trade-x');
    row(
      '/nature/idea/material/x',
      material(`  smells: [{ aroma: ${TAR}, strength: 10 }]`),
    );
    expect(checkAromas(root).join()).toMatch(/does not depend on/);
  });

  it('refuses a smell on a material that cannot hold one', () => {
    pack('trade-x', ['nature']);
    row(
      '/nature/idea/material/x',
      material(`  smells: [{ aroma: ${TAR}, strength: 10 }]`, '/platform/idea/material/ElementalMetal'),
    );
    expect(checkAromas(root).join()).toMatch(/cannot hold one/);
  });

  it('a cross-pack parent must be an aroma path', () => {
    pack('trade-x');
    packs.document('trade-x', '/trade/x/aromas/pine-tar', 'aroma', 'parent: /nature/aromas/tarr\n');
    const found = checkAromas(root);
    expect(found.join()).toMatch(/parent names '\/nature\/aromas\/tarr'/);
    expect(found).toHaveLength(1);
  });

  it('⭐ the folder is the tree: a child in its parent\'s directory passes with no parent: line', () => {
    aroma('tar/pine-tar', 'threshold: 2\n');
    aroma('tar/pine-tar/kiln-tar', 'threshold: 3\n');
    expect(checkAromas(root)).toEqual([]);
  });

  it('refuses an aroma document that is not a mapping (the installer refuses the pack)', () => {
    aroma('tar/pitch', '# only a comment\n');
    expect(checkAromas(root).join()).toMatch(/is a mapping/);
  });

  it('refuses a directory below the top that is not itself an aroma (a misspelled parent)', () => {
    aroma('tar/smoek/pine-smoke', 'threshold: 2\n');
    expect(checkAromas(root).join()).toMatch(/directory '\/nature\/aromas\/tar\/smoek' is not an aroma/);
  });

  it('⭐ a grouping folder directly under aromas/ holds roots and is no aroma (row-folders D3)', () => {
    aroma('works/smoke', 'threshold: 2\n');
    aroma('works/smoke/pine-smoke', '{}\n');
    expect(checkAromas(root)).toEqual([]);
  });

  it('refuses a parent: in its own pack — the folder says it (two copies of one fact)', () => {
    aroma('pine-tar', 'parent: /nature/aromas/tar\n');
    aroma('tar/kiln-tar', 'parent: /nature/aromas/tar\n');
    const found = checkAromas(root);
    expect(found.filter((f) => /in its own pack/.test(f))).toHaveLength(2);
  });

  it('refuses a `word:` on an aroma or an odor: the path is the identity', () => {
    aroma('odd', 'word: odd\n');
    pack('trade-x', ['nature']);
    row(
      '/stuff/idea/DirtKind/x',
      'class: /platform/idea/DirtKind\ndata:\n  odor: { word: tar, ouPerLoad: 1 }\n',
    );
    const found = checkAromas(root).join();
    expect(found).toMatch(/an aroma has no `word:`/);
    expect(found).toMatch(/odor names an aroma by `aroma:`/);
  });

  it('refuses a medium nothing in reach carries, and passes one that is', () => {
    pack('trade-x', ['nature']);
    packs.document('trade-x', '/trade/x/recipes/boil', 'recipe', 'recipeId: boil\nmedium: brine\n');
    expect(checkAromas(root).join()).toMatch(/medium 'brine'/);
    row(
      '/nature/idea/material/salt-water',
      'class: /platform/idea/material/ElementalMetal\ndata:\n  tags: [brine]\n',
    );
    expect(checkAromas(root)).toEqual([]);
  });

  it('refuses a taste with no amount', () => {
    pack('trade-x', ['nature']);
    row(
      '/nature/idea/material/x',
      'class: /platform/idea/material/ElementalMetal\ndata:\n  tastes: [sweet]\n',
    );
    expect(checkAromas(root).join()).toMatch(/no amount/);
  });
});
