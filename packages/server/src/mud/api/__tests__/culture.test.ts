/**
 * CultureApi — the four doors answer: a culture, a language (by path and
 * by handle), a script and a name bank, read through each kind's catalogue from the
 * shipped rows (the cultures pack's and the platform's own files, read off
 * disk and served as the store would).
 */
import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { CultureApi } from '../culture';
import { DocumentApi } from '../document';
import type { StoredDocument } from '../../lib/document/StoredDocument';

const CONTENT = fileURLToPath(new URL('../../../../../content/', import.meta.url));

/** Each document path → [kind, the pack file it ships from]. */
const SHIPPED: Record<string, [string, string]> = {
  '/culture/ninefold-hold/cultures/ninefold-hold': ['culture', 'cultures/documents/ninefold-hold/cultures/ninefold-hold.culture.yaml'],
  '/culture/ninefold-hold/languages/hold-tongue': ['language', 'cultures/documents/ninefold-hold/languages/hold-tongue.language.yaml'],
  '/culture/ninefold-hold/scripts/tally': ['script', 'cultures/documents/ninefold-hold/scripts/tally.script.yaml'],
  '/culture/terminus/cultures/terminus': ['culture', 'cultures/documents/terminus/cultures/terminus.culture.yaml'],
  '/culture/terminus/name-banks/terminus': ['name-bank', 'cultures/documents/terminus/name-banks/terminus.name-bank.yaml'],
  '/platform/languages/trade': ['language', 'platform/documents/languages/trade.language.yaml'],
  '/platform/scripts/braille': ['script', 'platform/documents/scripts/braille.script.yaml'],
};

function stored(path: string): StoredDocument | null {
  const at = SHIPPED[path];
  if (!at) return null;
  const data = YAML.parse(readFileSync(CONTENT + at[1], 'utf8')) as Record<string, unknown>;
  return { getKind: () => at[0], getData: () => data, getPath: () => path } as unknown as StoredDocument;
}

beforeEach(() => {
  for (const c of [CultureApi.cultures(), CultureApi.languages(), CultureApi.scripts(), CultureApi.nameBanks()]) c.forget();
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => stored(path));
  vi.spyOn(DocumentApi, 'findByKey').mockImplementation(async (kind: string, _key: string, q: unknown) =>
    Object.keys(SHIPPED)
      .map((p) => stored(p)!)
      .filter((d) => d.getKind() === kind && (d.getData() as { handle?: string }).handle === (q as { eq: string }).eq),
  );
});
afterEach(() => vi.restoreAllMocks());

describe('CultureApi', () => {
  it('cultures().ensure reads Ninefold Hold and its claims', async () => {
    const hold = await CultureApi.cultures().ensure('/culture/ninefold-hold/cultures/ninefold-hold');
    expect(hold.name).toBe('Ninefold Hold');
    expect(hold.homeland).toBe('/address/ninefold-hold');
    expect(hold.hasClaim('conditions.abundant.stone')).toBe(true);
    expect(hold.holidays().map((h) => h.label())).toEqual(['First Cut (Ninefold Hold)']);
    expect(CultureApi.cultures().need('/culture/ninefold-hold/cultures/ninefold-hold')).toBe(hold);
    expect((await CultureApi.cultures().ensure('/culture/terminus/cultures/terminus')).name).toBe('Terminus');
  });

  it('languages() finds the hold tongue by its handle, and the trade tongue is common', async () => {
    const [hit] = await CultureApi.languages().byWord('hold');
    expect(hit?.path).toBe('/culture/ninefold-hold/languages/hold-tongue');
    expect(hit?.value.inWords()).toBe('the hold tongue');
    expect(hit?.value.isSetPhrase('Dakk brund.')).toBe(true);
    expect((await CultureApi.languages().ensure('/platform/languages/trade')).common).toBe(true);
  });

  it('scripts() reads tally script (named) and braille (not)', async () => {
    expect((await CultureApi.scripts().ensure('/culture/ninefold-hold/scripts/tally')).described).toBe('carved tally script');
    expect((await CultureApi.scripts().ensure('/platform/scripts/braille')).described).toBeNull();
  });

  it("nameBanks() reads the bank a culture names (names follow culture)", async () => {
    const terminus = await CultureApi.cultures().ensure('/culture/terminus/cultures/terminus');
    expect(terminus.nameBank).toBe('/culture/terminus/name-banks/terminus');
    const bank = await CultureApi.nameBanks().ensure(terminus.nameBank!);
    expect(bank.culture).toBe(terminus.path);
    expect(bank.tier('given', 'common').length).toBeGreaterThan(0);
  });

  it('a path with no row of the kind throws (an authored citation)', async () => {
    await expect(CultureApi.cultures().ensure('/culture/nowhere/cultures/nowhere')).rejects.toThrow(/has no culture document/);
  });
});
