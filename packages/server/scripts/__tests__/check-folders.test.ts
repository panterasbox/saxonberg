/**
 * lint:folders, proved on fixture trees that must be caught (a gate that has
 * never been seen to fail is indistinguishable from one that cannot report).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { PackFixture } from './pack-fixture';
import { checkFolders, CAP } from '../check-folders';

let content: string;
let mud: string;
let packs: PackFixture;

/** The commons pack `a` at `/stuff`; each thing named by its address. */
const pack = (id: string, root: string): void => void packs.pack(id, root);
const row = (id: string, address: string, body: string): string => packs.row(id, address, body);

const run = () => checkFolders(content, mud);

beforeEach(() => {
  packs = new PackFixture();
  content = packs.contentDir;
  mud = mkdtempSync(join(tmpdir(), 'folders-mud-'));
  pack('platform', '/platform');
});
afterEach(() => {
  rmSync(content, { recursive: true, force: true });
  rmSync(mud, { recursive: true, force: true });
});

describe('lint:folders arm C — the cap', () => {
  it(`${CAP} files pass; a ${CAP + 1}th fails and names the families`, () => {
    pack('a', '/stuff');
    for (let i = 0; i < CAP; i++) {
      row('a', `/stuff/thing/coat-${i}`, 'extends: /platform/thing/clothes/kind/top\n');
    }
    row('a', '/platform/thing/clothes/kind/top', 'abstract: true\nclass: /k/Thing\n');
    expect(run().overCap).toEqual([]);
    row('a', '/stuff/thing/hammer', 'class: /platform/thing/Tool\n');
    const [finding] = run().overCap;
    expect(finding).toContain(`/stuff/thing: ${CAP + 1} files`);
    expect(finding).toContain(`top ${CAP}`);
    expect(finding).toContain('Tool 1');
  });

  it("two packs' rows merge into one folder's count", () => {
    pack('a', '/stuff');
    pack('b', '/b');
    for (let i = 0; i < 13; i++) {
      row('a', `/stuff/thing/a-${i}`, 'class: /k/Thing\n');
      row('b', `/stuff/thing/b-${i}`, 'class: /k/Thing\n');
    }
    expect(run().overCap).toEqual([
      expect.stringContaining('/stuff/thing: 26 files'),
    ]);
  });

  it("two packs' recipes are two folders, and do not merge", () => {
    pack('a', '/trade/a');
    pack('b', '/trade/b');
    for (let i = 0; i < 13; i++) {
      packs.document('a', `/trade/a/recipes/r-${i}`, 'recipe', 'title: x\n');
      packs.document('b', `/trade/b/recipes/r-${i}`, 'recipe', 'title: x\n');
    }
    const r = run();
    expect(r.overCap).toEqual([]);
    expect(r.folders.get('/trade/a/recipes')).toHaveLength(13);
  });

  it('a document in a subfolder counts in its subfolder', () => {
    for (let i = 0; i < 26; i++) packs.document('platform', `/platform/reasons/court/r-${i}`, 'reason', 'line: x\n');
    expect(run().overCap).toEqual([expect.stringContaining('/platform/reasons/court: 26 files')]);
  });

  it('wiki pages are not counted', () => {
    for (let i = 0; i < 30; i++) packs.document('platform', `/wiki/main/p-${i}`, 'wiki', 'body: x\n');
    expect(run().overCap).toEqual([]);
  });
});

describe('lint:folders arm F — one family', () => {
  beforeEach(() => {
    pack('a', '/stuff');
    row('a', '/platform/thing/clothes/kind/top', 'abstract: true\nclass: /k/Thing\n');
    row('a', '/stuff/thing/tools/kind/blade', 'abstract: true\nclass: /k/Thing\n');
  });

  it('a row of a family whose folder exists, sitting elsewhere, fails and names the folder', () => {
    row('a', '/stuff/thing/top/shirt', 'extends: /platform/thing/clothes/kind/top\n');
    row('a', '/stuff/thing/gear/smock', 'extends: /platform/thing/clothes/kind/top\n');
    expect(run().familyFindings).toContain(
      '/stuff/thing/gear/smock is a top; its family\'s folder is /stuff/thing/top',
    );
  });

  it("a row in another family's folder fails and names it", () => {
    row('a', '/stuff/thing/top/shirt', 'extends: /platform/thing/clothes/kind/top\n');
    row('a', '/stuff/thing/top/knife', 'extends: /stuff/thing/tools/kind/blade\n');
    const f = run().familyFindings;
    expect(f).toContain('/stuff/thing/top/knife sits in /stuff/thing/top, but is not a top');
    expect(f.some((x) => x.startsWith('/stuff/thing/top/shirt'))).toBe(false);
  });

  it('a kind/ folder with a concrete row fails', () => {
    row('a', '/platform/thing/clothes/kind/smock', 'extends: /platform/thing/clothes/kind/top\n');
    expect(run().familyFindings).toContain(
      '/platform/thing/clothes/kind/smock sits in /platform/thing/clothes/kind, but is not a kind',
    );
  });

  it('a folder named like a family whose rows are mostly not that family is a subject folder', () => {
    row('a', '/stuff/thing/top/lamp', 'extends: /stuff/thing/tools/kind/blade\n');
    row('a', '/stuff/thing/top/rake', 'extends: /stuff/thing/tools/kind/blade\n');
    row('a', '/stuff/thing/top/shirt', 'extends: /platform/thing/clothes/kind/top\n');
    const r = run();
    expect(r.familyFindings.filter((x) => x.includes('/stuff/thing/top/'))).toEqual([]);
    expect(r.subjectFolders).toContain('/stuff/thing/top');
  });

  it("only a row's nearest family sends it to a folder, never a broader one", () => {
    row('a', '/platform/thing/clothes/kind/shirtlike', 'abstract: true\nextends: /platform/thing/clothes/kind/top\n');
    row('a', '/stuff/thing/top/vest', 'extends: /platform/thing/clothes/kind/top\n');
    row('a', '/stuff/thing/gear/tee', 'extends: /platform/thing/clothes/kind/shirtlike\n');
    expect(run().familyFindings.filter((x) => x.includes('tee'))).toEqual([]);
  });

  it('a zone heading its own folder may sit in a family folder', () => {
    row('a', '/stuff/thing/top/shirt', 'extends: /platform/thing/clothes/kind/top\n');
    row('a', '/stuff/thing/top/hall', 'class: /k/Zone\n');
    row('a', '/stuff/thing/top/hall/peg', 'extends: /platform/thing/clothes/kind/top\n');
    expect(run().familyFindings.filter((x) => x.includes('hall'))).toEqual([]);
  });

  it("a zone's folder is an address, never a family", () => {
    row('a', '/stuff/place/top', 'class: /k/Zone\n');
    row('a', '/stuff/place/top/room', 'class: /k/Room\n');
    expect(run().familyFindings).toEqual([]);
  });
});

describe('lint:folders arm S — settings basenames', () => {
  it('a basename repeated within one pack fails; across packs it does not', () => {
    packs.document('platform', '/platform/settings/sky/light', 'settings', 'a: 1\n');
    packs.document('platform', '/platform/settings/body/light', 'settings', 'a: 1\n');
    pack('b', '/b');
    packs.document('b', '/b/settings/heat', 'settings', 'a: 1\n');
    packs.document('platform', '/platform/settings/body/heat', 'settings', 'a: 1\n');
    expect(run().settingsFindings).toEqual([
      "platform: settings 'light' is in /platform/settings/body/light and /platform/settings/sky/light",
    ]);
  });
});
