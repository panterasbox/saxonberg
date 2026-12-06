/**
 * ⭐ A grouping folder is no parent (row-folders D3).
 *
 * The commons' aroma roots are gathered under `aromas/food/`, `living/` and
 * `works/` — folders with no aroma document of their own. `ensure` climbs past
 * such a folder, so every shipped aroma's ancestry is what it was when the
 * roots sat directly under `aromas/`: a root has none, a child has its root.
 * Proved over the SHIPPED files, read through a stubbed document store.
 */
import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import AromaCatalogue from '../idea/catalogue/AromaCatalogue';
import { DocumentApi } from '../../api/document';
import { StoredDocument } from '../../lib/document/StoredDocument';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

const DIR = fileURLToPath(new URL('../../../../../content/base-library/content/aromas/', import.meta.url));
const ROOT = '/base-library/aromas';

/** Every shipped aroma document, by its path. */
function shipped(): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  for (const rel of readdirSync(DIR, { recursive: true }) as string[]) {
    if (!rel.endsWith('.yaml')) continue;
    const path = `${ROOT}/${rel.split('\\').join('/').slice(0, -'.yaml'.length)}`;
    out.set(path, (YAML.parse(readFileSync(join(DIR, rel), 'utf8')) ?? {}) as Record<string, unknown>);
  }
  return out;
}

let catalogue: AromaCatalogue;
const docs = shipped();

beforeEach(() => {
  catalogue = makeStuffAtPath(() => new AromaCatalogue(), '/platform/idea/catalogue/AromaCatalogue');
  catalogue.forgetAll();
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => {
    const data = docs.get(path);
    return data
      ? ({ getKind: () => 'aroma', getData: () => data, getPath: () => path } as unknown as StoredDocument)
      : null;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  catalogue.forgetAll();
});

describe('aromas under a grouping folder', () => {
  it('the commons groups its roots: no aroma sits directly under aromas/, and no group is an aroma', () => {
    expect(existsSync(DIR)).toBe(true);
    const top = [...docs.keys()].filter((p) => p.split('/').length === 4);
    expect(top).toEqual([]);
    for (const group of ['food', 'living', 'works']) expect(docs.has(`${ROOT}/${group}`)).toBe(false);
  });

  it('⭐ a root under a group has no parent; a child has its root; a grandchild both', async () => {
    expect((await catalogue.ensure(`${ROOT}/works/smoke`)).ancestry()).toEqual([`${ROOT}/works/smoke`]);
    expect((await catalogue.ensure(`${ROOT}/food/alcohol/beer`)).ancestry()).toEqual([
      `${ROOT}/food/alcohol`,
      `${ROOT}/food/alcohol/beer`,
    ]);
    expect((await catalogue.ensure(`${ROOT}/food/fruit/citrus/lemon`)).ancestry()).toEqual([
      `${ROOT}/food/fruit`,
      `${ROOT}/food/fruit/citrus`,
      `${ROOT}/food/fruit/citrus/lemon`,
    ]);
  });

  it('every shipped aroma resolves, and no ancestry passes through a grouping folder', async () => {
    for (const path of docs.keys()) {
      const chain = (await catalogue.ensure(path)).ancestry();
      expect(chain.at(-1)).toBe(path);
      for (const step of chain) expect(docs.has(step), `${path} climbs through ${step}`).toBe(true);
      // A root is its group's child by folder only: its chain starts at depth 5.
      expect(chain[0]!.split('/').length).toBe(5);
    }
  });
});
