/**
 * ⭐ A house rule's subject is declared by whoever can judge it: a pack's
 * mixin declares one the kernel has never heard of, a house rule states it,
 * and it is read back in its own type — with no governance code naming it.
 * Found on disk, so the order modules load in does not matter; a subject
 * nobody declares is said once and leaves the rest of the rules standing.
 */
import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fileURLToPath } from 'url';
import LawCatalogue from '../idea/catalogue/LawCatalogue';
import { UPKEEP } from '../../lib/cleanliness/Soilable';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { DiagnosticApi } from '../../api/diagnostics';
import { DocumentApi } from '../../api/document';
import { ModuleApi } from '../../api/module';
import { ParcelApi } from '../../api/parcel';
import { SourceTreeApi } from '../../api/source-tree';
import type { StoredDocument } from '../../lib/document/StoredDocument';
import type { ParcelRecord } from '../../lib/parcel/ParcelRecord';

const PACK_SRC = fileURLToPath(new URL('./house-rule-pack/src', import.meta.url));
const DOOR = ['/test/inn/door'];

let norms: Record<string, unknown>[];
let said: string[];

function house(): StoredDocument {
  return {
    getPath: () => '/test/inn/law/r',
    getKind: () => 'law',
    getData: () => ({
      title: 'House Rules', instrument: 'prohibition', status: 'draft', version: 'v0',
      enactment: { process: 'proprietary', body: 'the holder' },
      articles: [{ id: '1', provisions: norms.map((norm, i) => ({ id: `1.${i + 1}`, text: 'A rule.', enforcement: 'norm', norm })) }],
    }),
  } as unknown as StoredDocument;
}

beforeEach(() => {
  said = [];
  vi.spyOn(DocumentApi, 'list').mockImplementation(async (root: string) => (root === '/test/inn/law' ? [house()] : []));
  vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation(
    () => ({ getExtent: () => '/test/inn', getParentParcel: () => null }) as unknown as ParcelRecord,
  );
  vi.spyOn(DiagnosticApi, 'record').mockImplementation((async (d: { message: string }) => void said.push(d.message)) as never);
});
afterEach(() => vi.restoreAllMocks());

describe('a house-rule subject of a pack', () => {
  const cat = (): LawCatalogue => makeStuff(() => new LawCatalogue());

  it('⭐ unknown until its pack is there: said, naming what exists, and the rest of the rules stand', async () => {
    norms = [{ weapons: 'checked', upkeep: 'clean' }];
    const laws = cat();
    expect(await laws.normAt(UPKEEP, DOOR)).toBe('clean');
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/law r\/1\.1: norm: 'weapons' is not a dimension a house rule sets \(footwear, setting, staffWash, upkeep, at\)/);

    // The pack arrives. Nobody has imported its mixin, and the law is read again.
    ModuleApi.registerPackSource(PACK_SRC, '/test/house-rule-pack');
    laws.forget();
    said = [];
    await laws.normAt(UPKEEP, DOOR);
    expect(said).toEqual([]);
  });

  it('⭐ a word nobody declares is looked for once: a law written again reads no source, and a change to the source does', async () => {
    norms = [{ moat: 'deep', upkeep: 'clean' }, {}];
    const laws = cat();
    const scans = vi.spyOn(SourceTreeApi, 'declared');
    for (let i = 0; i < 3; i++) {
      await laws.normAt(UPKEEP, DOOR);
      laws.forget();
    }
    expect(scans).toHaveBeenCalledTimes(1);
    expect(said.filter((s) => /'moat' is not a dimension/.test(s)), 'and is said each time').toHaveLength(3);
    laws.forgetSubjects();
    await laws.normAt(UPKEEP, DOOR);
    expect(scans).toHaveBeenCalledTimes(2);
  });

  it('⭐ stated as its judge wrote it, and read back in its own type', async () => {
    ModuleApi.registerPackSource(PACK_SRC, '/test/house-rule-pack');
    norms = [{ weapons: 0.3 }, { weapons: 'checked', at: '/test/inn/door' }];
    const laws = cat();
    await laws.normAt(UPKEEP, DOOR);
    expect(said).toEqual([]);

    const { WEAPONS, ArmedMixin } = await import('./house-rule-pack/src/lib/Armed');
    const guest = new (ArmedMixin(class {}))();
    const atDoor = await laws.normAt(WEAPONS, DOOR);
    expect(atDoor.checked).toBe(true);
    const inYard = await laws.normAt(WEAPONS, ['/test/inn/yard']);
    expect([guest.mayBring(0.2, inYard), guest.mayBring(0.9, inYard)]).toEqual([true, false]);
    norms = [];
    laws.forget();
    expect(guest.mayBring(0.9, await laws.normAt(WEAPONS, DOOR))).toBe(true);
  });

  it('a value its judge cannot read is said in the judge’s words', async () => {
    ModuleApi.registerPackSource(PACK_SRC, '/test/house-rule-pack');
    norms = [{ weapons: 'sheathed' }];
    await cat().normAt(UPKEEP, DOOR);
    expect(said).toEqual([expect.stringMatching(/law r\/1\.1: norm weapons is 'checked' or a length in meters/)]);
  });
});
