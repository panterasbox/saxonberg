/**
 * LanguageCatalogue.languageNamed (culture-language D4, P29, P36): a whole
 * handle names its language by the kind's keyword card — one lookup, never
 * a read of every language per utterance; any other word goes through the
 * naming rule over the roster, which is fenced to `/culture`, `/platform`
 * and published localities (a `/home` language joins nobody's roster).
 */
import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import LanguageCatalogue from '../LanguageCatalogue';
import { CultureApi } from '../../../../api/culture';
import { ParcelApi } from '../../../../api/parcel';
import { Refusal } from '../../../../lib/errors';
import type { Language } from '../../../../lib/culture/Language';

const HOLD = '/culture/test/languages/hold-tongue';
const TRADE = '/platform/languages/trade';
const HOME = '/home/iris/languages/iris-cant';
const TOWN = '/world/testbed/gullwater/languages/gull';

let languages: Language[];
let all: ReturnType<typeof vi.spyOn>;
let published: Set<string>;

function lang(path: string, name: string, handle: string, common = false): Language {
  const catalogue = CultureApi.languages();
  return catalogue.parse({ name, handle, ...(common ? { common: true } : {}) }, path);
}

beforeEach(() => {
  languages = [
    lang(HOLD, 'the hold tongue', 'hold'),
    lang(TRADE, 'the trade tongue', 'trade', true),
    lang(HOME, 'the iris cant', 'iris'),
    lang(TOWN, 'the gull speech', 'gull'),
  ];
  published = new Set();
  vi.spyOn(ParcelApi, 'isPathPublished').mockImplementation((p: string) => [...published].some((x) => p.startsWith(x)));
  all = vi.spyOn(LanguageCatalogue.prototype, 'all').mockImplementation(async () => [...languages]);
  vi.spyOn(LanguageCatalogue.prototype, 'byWord').mockImplementation(async (word: string) =>
    languages.filter((l) => l.handle === word.toLowerCase()).map((l) => ({ path: l.path, value: l })),
  );
});
afterEach(() => vi.restoreAllMocks());

const named = (word: string) => CultureApi.languages().languageNamed(word);

describe('naming a language', () => {
  it('⭐ a whole handle is one card lookup — no read of the kind', async () => {
    expect(await named('hold')).toEqual({ kind: 'one', one: languages[0] });
    expect(all).not.toHaveBeenCalled();
  });

  it("a handle's start still names it, through the rule over the roster", async () => {
    const answer = await named('ho');
    expect(answer.kind).toBe('one');
  });

  it('⛔ a language under a home is never named, and never offered (P29)', async () => {
    await expect(named('iris')).rejects.toBeInstanceOf(Refusal);
    const refused = await named('klingon').catch((e: Refusal) => e);
    expect((refused as Refusal).facts.roster).toBe('the trade tongue (trade), the hold tongue (hold)');
  });

  it("a locality's language is named once the locality is published", async () => {
    await expect(named('gull')).rejects.toBeInstanceOf(Refusal);
    published.add('/world/testbed/gullwater');
    expect((await named('gull')).kind).toBe('one');
  });
});
