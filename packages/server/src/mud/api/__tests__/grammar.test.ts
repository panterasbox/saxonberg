import "../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { Pronouns } from '@saxonberg/types';
import { GrammarApi } from '../grammar';
import { NamedMixin } from '../../lib/description/Named';
import { VisibleMixin } from '../../lib/description/Visible';
import { GenderedMixin } from '../../lib/character/Gendered';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { Idea } from "../../lib/stuff/Idea";

class Plain extends Idea {}
class NamedThing extends NamedMixin(Idea) {}
class VisibleThing extends VisibleMixin(Idea) {}
class GenderedThing extends GenderedMixin(Idea) {}

describe('GrammarApi.cap', () => {
  it('capitalizes the first letter', () => {
    expect(GrammarApi.cap('alice')).toBe('Alice');
  });

  it('leaves an already-capitalized leader alone', () => {
    expect(GrammarApi.cap('Alice')).toBe('Alice');
  });

  it('returns empty input unchanged', () => {
    expect(GrammarApi.cap('')).toBe('');
  });

  it('does not touch the rest of the string', () => {
    expect(GrammarApi.cap('alice in wonderland')).toBe('Alice in wonderland');
  });
});

describe('GrammarApi.pronoun', () => {
  it('defaults to neuter for stuff without GenderedMixin', () => {
    const obj = makeStuff(() => new Plain());
    expect(GrammarApi.pronoun(obj, 'subj')).toBe('it');
    expect(GrammarApi.pronoun(obj, 'obj')).toBe('it');
    expect(GrammarApi.pronoun(obj, 'poss')).toBe('its');
    expect(GrammarApi.pronoun(obj, 'reflex')).toBe('itself');
  });

  it("defaults the kind argument to 'subj'", () => {
    const obj = makeStuff(() => new Plain());
    expect(GrammarApi.pronoun(obj)).toBe('it');
  });

  it('reads Pronouns.She on a Gendered stuff', () => {
    const obj = makeStuff(() => new GenderedThing());
    obj.setPronouns(Pronouns.She);
    expect(GrammarApi.pronoun(obj, 'subj')).toBe('she');
    expect(GrammarApi.pronoun(obj, 'obj')).toBe('her');
    expect(GrammarApi.pronoun(obj, 'poss')).toBe('her');
    expect(GrammarApi.pronoun(obj, 'reflex')).toBe('herself');
  });

  it('reads Pronouns.He on a Gendered stuff', () => {
    const obj = makeStuff(() => new GenderedThing());
    obj.setPronouns(Pronouns.He);
    expect(GrammarApi.pronoun(obj, 'subj')).toBe('he');
    expect(GrammarApi.pronoun(obj, 'obj')).toBe('him');
    expect(GrammarApi.pronoun(obj, 'poss')).toBe('his');
    expect(GrammarApi.pronoun(obj, 'reflex')).toBe('himself');
  });

  it('reads Pronouns.They on a Gendered stuff', () => {
    const obj = makeStuff(() => new GenderedThing());
    obj.setPronouns(Pronouns.They);
    expect(GrammarApi.pronoun(obj, 'subj')).toBe('they');
    expect(GrammarApi.pronoun(obj, 'reflex')).toBe('themselves');
  });
});

describe('GrammarApi.possessive', () => {
  it('aliases pronoun(stuff, "poss")', () => {
    const plain = makeStuff(() => new Plain());
    expect(GrammarApi.possessive(plain)).toBe('its');

    const gendered = makeStuff(() => new GenderedThing());
    gendered.setPronouns(Pronouns.She);
    expect(GrammarApi.possessive(gendered)).toBe('her');
  });
});

/**
 * ⭐ `article()` asks the PHRASE now, and the phrase knows its register —
 * so a proper name answers `''`, which is the truth: there is no such
 * thing as *"a Bob"*.
 *
 * ⚠ It used to read the article off the *rendered* string, which made it
 * wrong two ways at once: it said `'a'` for every proper name, and given
 * a description that already began with an article it answered for the
 * ARTICLE's first letter — `article(x)` on *"a heavy door"* was `'an'`.
 * Latent both times: the `| article` prose filter is its only caller and
 * **no shipped template uses it**, which is why the old tests could
 * encode the wrong answer and stay green for the life of the project.
 */
describe('GrammarApi.article', () => {
  it('answers nothing for a proper name — there is no "a Bob"', () => {
    const obj = makeStuff(() => new NamedThing());
    obj.setName('sword');
    expect(GrammarApi.article(obj)).toBe('');
  });

  it("returns 'a' for a consonant-onset description", () => {
    const obj = makeStuff(() => new VisibleThing());
    obj.setShortDescription('heavy door');
    expect(GrammarApi.article(obj)).toBe('a');
  });

  it("returns 'an' for a vowel-onset description", () => {
    const obj = makeStuff(() => new VisibleThing());
    obj.setShortDescription('orcish blade');
    expect(GrammarApi.article(obj)).toBe('an');
  });

  it('handles uppercase first letters', () => {
    const obj = makeStuff(() => new VisibleThing());
    obj.setShortDescription('Onyx amulet');
    expect(GrammarApi.article(obj)).toBe('an');
  });

  it("returns 'the' for a definite register", () => {
    const obj = makeStuff(() => new VisibleThing());
    obj.setShortDescription('collier');
    obj.setRegister('definite');
    expect(GrammarApi.article(obj)).toBe('the');
  });

  it('answers nothing for a thing with no identity at all', () => {
    // The baseline is `something`, which takes no article either.
    const obj = makeStuff(() => new Plain());
    expect(GrammarApi.article(obj)).toBe('');
  });

  it('⚠ is not fooled by an article inside the text', () => {
    // The old implementation answered 'an' here, having found the vowel
    // at the front of the article. A stem carries no article now, and
    // lint:presentation is what keeps it that way — but even handed one,
    // the register decides, not the first letter.
    const obj = makeStuff(() => new VisibleThing());
    obj.setShortDescription('heavy door');
    obj.setRegister('definite');
    expect(GrammarApi.article(obj)).toBe('the');
  });
});

describe('GrammarApi input-side lexicon', () => {
  it('exposes ARTICLES with the expected entries', () => {
    expect(GrammarApi.ARTICLES.has('the')).toBe(true);
    expect(GrammarApi.ARTICLES.has('a')).toBe(true);
    expect(GrammarApi.ARTICLES.has('an')).toBe(true);
    expect(GrammarApi.ARTICLES.has('THE')).toBe(false);
    expect(GrammarApi.ARTICLES.size).toBe(3);
  });

  it('exposes ORDINAL_WORDS mapping first..tenth + last', () => {
    expect(GrammarApi.ORDINAL_WORDS.get('first')).toBe(1);
    expect(GrammarApi.ORDINAL_WORDS.get('second')).toBe(2);
    expect(GrammarApi.ORDINAL_WORDS.get('tenth')).toBe(10);
    expect(GrammarApi.ORDINAL_WORDS.get('last')).toBe(-1);
    expect(GrammarApi.ORDINAL_WORDS.size).toBe(11);
  });

  it('exposes ORDINAL_NUMERIC matching Nst/Nnd/Nrd/Nth', () => {
    expect(GrammarApi.ORDINAL_NUMERIC.test('1st')).toBe(true);
    expect(GrammarApi.ORDINAL_NUMERIC.test('2nd')).toBe(true);
    expect(GrammarApi.ORDINAL_NUMERIC.test('3rd')).toBe(true);
    expect(GrammarApi.ORDINAL_NUMERIC.test('100th')).toBe(true);
    expect(GrammarApi.ORDINAL_NUMERIC.test('5')).toBe(false);
    expect(GrammarApi.ORDINAL_NUMERIC.test('first')).toBe(false);
  });

  it('captures the integer in group 1', () => {
    const m = GrammarApi.ORDINAL_NUMERIC.exec('42nd');
    expect(m?.[1]).toBe('42');
  });
});

describe('GrammarApi.joinList', () => {
  it('returns "" for an empty list', () => {
    expect(GrammarApi.joinList([])).toBe('');
  });
  it('returns the single item as-is', () => {
    expect(GrammarApi.joinList(['Iffy'])).toBe('Iffy');
  });
  it('joins two items with " and " — no comma', () => {
    expect(GrammarApi.joinList(['Iffy', 'Bobalu'])).toBe('Iffy and Bobalu');
  });
  it('uses serial (Oxford) comma for three or more', () => {
    expect(GrammarApi.joinList(['Iffy', 'Bobalu', 'Jane'])).toBe(
      'Iffy, Bobalu, and Jane',
    );
  });
  it('handles four items with serial comma', () => {
    expect(
      GrammarApi.joinList(['Iffy', 'Bobalu', 'Jane', 'Charlie']),
    ).toBe('Iffy, Bobalu, Jane, and Charlie');
  });
});

describe('GrammarApi.articleFor', () => {
  it('picks "a" before a consonant onset, "an" before a vowel', () => {
    expect(GrammarApi.articleFor('human')).toBe('a');
    expect(GrammarApi.articleFor('elf')).toBe('an');
  });
  it('is case-insensitive and trims', () => {
    expect(GrammarApi.articleFor('  Ogre ')).toBe('an');
    expect(GrammarApi.articleFor('Goblin')).toBe('a');
  });
  it('defaults to "a" for empty input', () => {
    expect(GrammarApi.articleFor('   ')).toBe('a');
  });
});

describe('GrammarApi.tokenize', () => {
  it('splits to lowercase atoms, dropping articles and single chars', () => {
    expect(GrammarApi.tokenize('a tall stranger')).toEqual(['tall', 'stranger']);
    expect(GrammarApi.tokenize('Bob')).toEqual(['bob']);
  });
  it('splits on punctuation and drops the article "the"', () => {
    expect(GrammarApi.tokenize('the city-guard')).toEqual(['city', 'guard']);
  });
  it('returns [] for empty / article-only input', () => {
    expect(GrammarApi.tokenize('  a an the ')).toEqual([]);
  });
});

describe('GrammarApi.inWords — a count a player reads, never a gauge', () => {
  it('spells whole numbers', () => {
    expect(GrammarApi.inWords(0)).toBe('zero');
    expect(GrammarApi.inWords(8)).toBe('eight');
    expect(GrammarApi.inWords(12)).toBe('twelve');
    expect(GrammarApi.inWords(20)).toBe('twenty');
    expect(GrammarApi.inWords(24)).toBe('twenty-four');
    expect(GrammarApi.inWords(100)).toBe('one hundred');
    expect(GrammarApi.inWords(340)).toBe('three hundred and forty');
    expect(GrammarApi.inWords(360)).toBe('three hundred and sixty');
    expect(GrammarApi.inWords(1000)).toBe('one thousand');
    expect(GrammarApi.inWords(1024)).toBe('one thousand and twenty-four');
    expect(GrammarApi.inWords(5400)).toBe('five thousand, four hundred');
  });
  it('falls back to digits for what it will not invent words for', () => {
    expect(GrammarApi.inWords(2.5)).toBe('2.5');
    expect(GrammarApi.inWords(-3)).toBe('-3');
    expect(GrammarApi.inWords(1_000_000)).toBe('1000000');
  });
});

describe('GrammarApi.pluralize', () => {
  it('takes the regular endings: a watch, two watches; a berry, two berries', () => {
    const p = makeStuff(() => new Plain());
    expect(GrammarApi.pluralize(p, 'watch')).toBe('watches');
    expect(GrammarApi.pluralize(p, 'glass')).toBe('glasses');
    expect(GrammarApi.pluralize(p, 'berry')).toBe('berries');
    expect(GrammarApi.pluralize(p, 'key')).toBe('keys');
  });

  it('⭐ a few words in -o take an -es (tomatoes, potatoes, heroes) and the rest an s (avocados, radios)', () => {
    const many = (words: string[]): string[] => words.map((w) => GrammarApi.pluralWord(w));
    expect(many(['tomato', 'potato', 'hero', 'echo'])).toEqual(['tomatoes', 'potatoes', 'heroes', 'echoes']);
    expect(many(['avocado', 'radio', 'mojito', 'photo', 'kilo', 'sombrero'])).toEqual(
      ['avocados', 'radios', 'mojitos', 'photos', 'kilos', 'sombreros']);
    expect(GrammarApi.pluralize(makeStuff(() => new Plain()), 'ripe tomato')).toBe('ripe tomatoes');
  });

  it('adds an s to a plain noun', () => {
    expect(GrammarApi.pluralize(makeStuff(() => new Plain()), 'brick')).toBe('bricks');
  });

  it('⭐ counts the MEASURE of a partitive — two lumps of clay, never two lump of clays', () => {
    const p = makeStuff(() => new Plain());
    expect(GrammarApi.pluralize(p, 'lump of clay')).toBe('lumps of clay');
    expect(GrammarApi.pluralize(p, 'load of river sand')).toBe('loads of river sand');
  });

  it('a sibilant takes -es and a consonant + y takes -ies — two pint glasses, never glasss', () => {
    const p = makeStuff(() => new Plain());
    expect(GrammarApi.pluralize(p, 'pint glass')).toBe('pint glasses');
    expect(GrammarApi.pluralize(p, 'box')).toBe('boxes');
    expect(GrammarApi.pluralize(p, 'bench')).toBe('benches');
    expect(GrammarApi.pluralize(p, 'berry')).toBe('berries');
    expect(GrammarApi.pluralize(p, 'key')).toBe('keys');
    expect(GrammarApi.pluralize(p, 'glass of water')).toBe('glasses of water');
  });
});

describe('GrammarApi.aboutSpan — a real span as the phone says it (one-clock D4)', () => {
  const min = 60;
  const hour = 3600;
  it("the transcript's three: minutes, hours and minutes, hours", () => {
    expect(GrammarApi.aboutSpan(40 * min)).toBe('about 40 minutes');
    expect(GrammarApi.aboutSpan(hour + 25 * min)).toBe('about 1 hour 25 minutes');
    expect(GrammarApi.aboutSpan(9 * hour)).toBe('about 9 hours');
  });
  it('the nearest five minutes under three hours', () => {
    expect(GrammarApi.aboutSpan(42 * min)).toBe('about 40 minutes');
    expect(GrammarApi.aboutSpan(43 * min)).toBe('about 45 minutes');
    expect(GrammarApi.aboutSpan(2 * hour + 1 * min)).toBe('about 2 hours');
    expect(GrammarApi.aboutSpan(hour + 5 * min)).toBe('about 1 hour 5 minutes');
    expect(GrammarApi.aboutSpan(2 * hour + 58 * min)).toBe('about 3 hours');
  });
  it('the nearest hour from three hours, days past two days', () => {
    expect(GrammarApi.aboutSpan(3 * hour + 20 * min)).toBe('about 3 hours');
    expect(GrammarApi.aboutSpan(47 * hour)).toBe('about 47 hours');
    expect(GrammarApi.aboutSpan(47.8 * hour)).toBe('about 2 days');
    expect(GrammarApi.aboutSpan(3 * 24 * hour + 5 * hour)).toBe('about 3 days');
  });
  it('the short end: minutes counted, then under a minute; nothing negative', () => {
    expect(GrammarApi.aboutSpan(4 * min)).toBe('about 4 minutes');
    expect(GrammarApi.aboutSpan(70)).toBe('about 1 minute');
    expect(GrammarApi.aboutSpan(59)).toBe('under a minute');
    expect(GrammarApi.aboutSpan(-30)).toBe('under a minute');
    expect(GrammarApi.aboutSpan(Number.NaN)).toBe('under a minute');
  });
});

describe('GrammarApi.spanInWords — a chosen length, in words (one-clock W5)', () => {
  const min = 60;
  const hour = 3600;
  it("the nap's lengths: minutes, an hour, an hour and a half, hours and minutes", () => {
    expect(GrammarApi.spanInWords(20 * min)).toBe('twenty minutes');
    expect(GrammarApi.spanInWords(45 * min)).toBe('forty-five minutes');
    expect(GrammarApi.spanInWords(hour)).toBe('an hour');
    expect(GrammarApi.spanInWords(90 * min)).toBe('an hour and a half');
    expect(GrammarApi.spanInWords(2 * hour + 30 * min)).toBe('two and a half hours');
    expect(GrammarApi.spanInWords(hour + 20 * min)).toBe('an hour and twenty minutes');
    expect(GrammarApi.spanInWords(2 * hour + min)).toBe('two hours and a minute');
    expect(GrammarApi.spanInWords(48 * hour)).toBe('forty-eight hours');
  });
  it('to the nearest minute, never under one', () => {
    expect(GrammarApi.spanInWords(min)).toBe('a minute');
    expect(GrammarApi.spanInWords(90)).toBe('two minutes');
    expect(GrammarApi.spanInWords(10)).toBe('a minute');
    expect(GrammarApi.spanInWords(Number.NaN)).toBe('a minute');
  });
});

describe('parseDuration — a number past counting', () => {
  it('⭐ is no duration', () => {
    expect(GrammarApi.parseDuration('9'.repeat(400) + 's')).toBeNull();
    expect(GrammarApi.parseDuration('90s')).toBe(90);
  });
});
