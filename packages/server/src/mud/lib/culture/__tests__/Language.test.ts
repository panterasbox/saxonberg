/**
 * Language — a people's sound: the parse, the phonology and the set phrases.
 */
import { describe, it, expect } from 'vitest';
import { Language } from '../Language';

const HOLD_SOUNDS = {
  consonants: ['k', 'g', 't', 'd', 'r', 'n', 'm', 'l', 'b', 'th'],
  initialOnly: ['h'],
  vowels: ['a', 'o', 'u', 'i'],
  syllables: ['V', 'VC', 'CV', 'CVC', 'CVCC'],
  openings: ['br', 'dr', 'gr', 'kr', 'tr', 'thr'],
  doubled: ['kk', 'dd', 'rr', 'tt'],
  stress: 'first',
};

const hold = (extra: Record<string, unknown> = {}): Language =>
  new Language({ name: 'the hold tongue', handle: 'hold', sounds: HOLD_SOUNDS, ...extra }, '/culture/x/languages/hold');

describe('Language', () => {
  it('reads the trade tongue: a name, a handle, common, no sounds', () => {
    const trade = new Language({ name: 'the trade tongue', handle: 'trade', common: true }, '/platform/languages/trade');
    expect(trade.inWords()).toBe('the trade tongue');
    expect(trade.handle).toBe('trade');
    expect(trade.common).toBe(true);
    expect(trade.fits('anything at all')).toBe(true);
  });

  it('refuses a row with no name or handle, or a handle that is not one word', () => {
    expect(() => new Language({ handle: 'hold' }, '/l')).toThrow(/'name' is required/);
    expect(() => new Language({ name: 'x' }, '/l')).toThrow(/'handle' is required/);
    expect(() => new Language({ name: 'x', handle: 'Hold Tongue' }, '/l')).toThrow(/one lowercase word/);
  });

  it("fits the designed core words (the slate's own)", () => {
    const l = hold();
    for (const w of ['utra', 'dakk', 'akar', 'gromm', 'brund', 'brakk', 'dakkir', 'ul', 'ra', 'ud', 'ik', 'tarn', 'nunddakar', 'dakkutra', 'utrik', 'thrimm', 'hal']) {
      expect(l.fits(w), w).toBe(true);
    }
  });

  it('refuses an e, a letter outside the inventory, h past the start, and a bare vowel mid-word', () => {
    const l = hold();
    for (const w of ['bek', 'sistra', 'pod', 'ahal', 'hhal', 'aa', 'urt', 'glim']) expect(l.fits(w), w).toBe(false);
  });

  it('misfits names a core word that breaks the sounds — unless it is marked loan or homage', () => {
    expect(hold({ words: [{ word: 'beer', gloss: 'beer' }] }).misfits()).toEqual(['beer']);
    expect(hold({ words: [{ word: 'beer', gloss: 'beer', loan: 'the city word' }] }).misfits()).toEqual([]);
    expect(hold({ words: [{ word: 'beer', gloss: 'beer', homage: 'an old friend' }] }).misfits()).toEqual([]);
  });

  it('checks a set phrase word by word, and knows it with case and punctuation folded', () => {
    const l = hold({ phrases: [{ text: 'Dakk brund.', gloss: 'true face' }, { text: 'Gromm best.', gloss: 'x' }] });
    expect(l.misfits()).toEqual(['best (in "Gromm best.")']);
    expect(l.isSetPhrase('dakk BRUND')).toBe(true);
    expect(l.isSetPhrase('Dakk brund!')).toBe(true);
    expect(l.isSetPhrase('Dakk')).toBe(false);
    expect(l.isSetPhrase('  Dakk brund?  ')).toBe(true);
  });

  it('a set phrase is the phrase and nothing more: anything else in it is not one', () => {
    const l = hold({ phrases: [{ text: 'Dakk brund.', gloss: 'true face' }] });
    expect(l.isSetPhrase('Dakk brund — 3:00, room 9')).toBe(false);
    expect(l.isSetPhrase('Dakk brund 9.')).toBe(false);
    expect(l.isSetPhrase('Dakk, brund.')).toBe(false);
    expect(l.isSetPhrase('Dakk brund. Meet me')).toBe(false);
    expect(l.isSetPhrase('Dakk-brund')).toBe(false);
  });

  it('refuses a malformed word, phrase or syllable shape', () => {
    expect(() => hold({ words: [{ word: 'utra' }] })).toThrow(/gloss' is required/);
    expect(() => hold({ phrases: ['Dakk brund.'] })).toThrow(/phrases\[0\]/);
    expect(() => hold({ sounds: { ...HOLD_SOUNDS, syllables: ['CC'] } })).toThrow(/syllable shape 'CC'/);
  });
});
