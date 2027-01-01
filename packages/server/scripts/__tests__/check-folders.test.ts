/**
 * lint:folders, proved on fixture trees that must be caught (a gate that has
 * never been seen to fail is indistinguishable from one that cannot report).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { tmpdir } from 'os';
import { checkFolders, CAP } from '../check-folders';

let root: string;
let content: string;
let mud: string;
let src: string;

function write(rel: string, body: string): void {
  const file = join(content, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
}

function pack(id: string, packRoot: string): void {
  write(`${id}/pack.yaml`, `id: ${id}\nroot: ${packRoot}\n`);
  write(`${id}/package.json`, JSON.stringify({ name: `@saxonberg/content-${id}` }));
}

const run = () => checkFolders(content, mud, src);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'folders-'));
  content = join(root, 'content');
  src = join(root, 'src');
  mud = join(src, 'mud');
  mkdirSync(join(mud, 'seeds'), { recursive: true });
  pack('platform', '/platform');
  write('platform/documents/kinds/shell/reason.kind.yaml', 'traits:\n  shipped: { dir: reasons }\n');
  write('platform/documents/kinds/craft/recipe.kind.yaml', 'traits:\n  shipped: { dir: recipes }\n');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('lint:folders arm C — the cap', () => {
  it(`${CAP} files pass; a ${CAP + 1}th fails and names the families`, () => {
    for (let i = 0; i < CAP; i++) {
      write(`a/content/stuff/thing/coat-${i}.yaml`, 'extends: /stuff/thing/clothes/kind/top\n');
    }
    pack('a', '/stuff');
    write('a/content/stuff/thing/clothes/kind/top.yaml', 'abstract: true\nclass: /k/Thing\n');
    expect(run().overCap).toEqual([]);
    write('a/content/stuff/thing/hammer.yaml', 'class: /platform/thing/Tool\n');
    const [finding] = run().overCap;
    expect(finding).toContain(`/stuff/thing: ${CAP + 1} files`);
    expect(finding).toContain(`top ${CAP}`);
    expect(finding).toContain('Tool 1');
  });

  it("two packs' rows merge into one folder's count", () => {
    pack('a', '/stuff');
    pack('b', '/stuff');
    for (let i = 0; i < 13; i++) {
      write(`a/content/stuff/thing/a-${i}.yaml`, 'class: /k/Thing\n');
      write(`b/content/stuff/thing/b-${i}.yaml`, 'class: /k/Thing\n');
    }
    expect(run().overCap).toEqual([
      expect.stringContaining('/stuff/thing: 26 files'),
    ]);
  });

  it("two packs' recipes are two folders, and do not merge", () => {
    pack('a', '/trade/a');
    pack('b', '/trade/b');
    for (let i = 0; i < 13; i++) {
      write(`a/content/recipes/r-${i}.yaml`, 'title: x\n');
      write(`b/content/recipes/r-${i}.yaml`, 'title: x\n');
    }
    const r = run();
    expect(r.overCap).toEqual([]);
    expect(r.folders.get('/trade/a/recipes')).toHaveLength(13);
  });

  it('a document in a subfolder counts in its subfolder', () => {
    for (let i = 0; i < 26; i++) write(`platform/content/reasons/court/r-${i}.yaml`, 'line: x\n');
    expect(run().overCap).toEqual([expect.stringContaining('/platform/reasons/court: 26 files')]);
  });

  it('wiki pages are not counted', () => {
    for (let i = 0; i < 30; i++) write(`platform/content/wiki/main/p-${i}.md`, '# x\n');
    expect(run().overCap).toEqual([]);
  });
});

describe('lint:folders arm F — one family', () => {
  beforeEach(() => {
    pack('a', '/stuff');
    write('a/content/stuff/thing/clothes/kind/top.yaml', 'abstract: true\nclass: /k/Thing\n');
    write('a/content/stuff/thing/tools/kind/blade.yaml', 'abstract: true\nclass: /k/Thing\n');
  });

  it('a row of a family whose folder exists, sitting elsewhere, fails and names the folder', () => {
    write('a/content/stuff/thing/top/shirt.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    write('a/content/stuff/thing/gear/smock.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    expect(run().familyFindings).toContain(
      '/stuff/thing/gear/smock is a top; its family\'s folder is /stuff/thing/top',
    );
  });

  it("a row in another family's folder fails and names it", () => {
    write('a/content/stuff/thing/top/shirt.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    write('a/content/stuff/thing/top/knife.yaml', 'extends: /stuff/thing/tools/kind/blade\n');
    const f = run().familyFindings;
    expect(f).toContain('/stuff/thing/top/knife sits in /stuff/thing/top, but is not a top');
    expect(f.some((x) => x.startsWith('/stuff/thing/top/shirt'))).toBe(false);
  });

  it('a kind/ folder with a concrete row fails', () => {
    write('a/content/stuff/thing/clothes/kind/smock.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    expect(run().familyFindings).toContain(
      '/stuff/thing/clothes/kind/smock sits in /stuff/thing/clothes/kind, but is not a kind',
    );
  });

  it('a folder named like a family whose rows are mostly not that family is a subject folder', () => {
    write('a/content/stuff/thing/top/lamp.yaml', 'extends: /stuff/thing/tools/kind/blade\n');
    write('a/content/stuff/thing/top/rake.yaml', 'extends: /stuff/thing/tools/kind/blade\n');
    write('a/content/stuff/thing/top/shirt.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    const r = run();
    expect(r.familyFindings.filter((x) => x.includes('/stuff/thing/top/'))).toEqual([]);
    expect(r.subjectFolders).toContain('/stuff/thing/top');
  });

  it("only a row's nearest family sends it to a folder, never a broader one", () => {
    write('a/content/stuff/thing/clothes/kind/shirtlike.yaml', 'abstract: true\nextends: /stuff/thing/clothes/kind/top\n');
    write('a/content/stuff/thing/top/vest.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    write('a/content/stuff/thing/gear/tee.yaml', 'extends: /stuff/thing/clothes/kind/shirtlike\n');
    expect(run().familyFindings.filter((x) => x.includes('tee'))).toEqual([]);
  });

  it('a zone heading its own folder may sit in a family folder', () => {
    write('a/content/stuff/thing/top/shirt.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    write('a/content/stuff/thing/top/hall.yaml', 'class: /k/Zone\n');
    write('a/content/stuff/thing/top/hall/peg.yaml', 'extends: /stuff/thing/clothes/kind/top\n');
    expect(run().familyFindings.filter((x) => x.includes('hall'))).toEqual([]);
  });

  it("a zone's folder is an address, never a family", () => {
    write('a/content/stuff/place/top.yaml', 'class: /k/Zone\n');
    write('a/content/stuff/place/top/room.yaml', 'class: /k/Room\n');
    expect(run().familyFindings).toEqual([]);
  });
});

describe('lint:folders arm S — settings basenames', () => {
  it('a basename repeated within one pack fails; across packs it does not', () => {
    write('platform/content/settings/sky/light.yaml', 'a: 1\n');
    write('platform/content/settings/body/light.yaml', 'a: 1\n');
    pack('b', '/b');
    write('b/content/settings/heat.yaml', 'a: 1\n');
    write('platform/content/settings/body/heat.yaml', 'a: 1\n');
    expect(run().settingsFindings).toEqual([
      "platform: settings 'light' is in settings/body/light.yaml and settings/sky/light.yaml",
    ]);
  });
});
