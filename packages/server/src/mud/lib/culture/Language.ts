/**
 * Language — a people's sound: the value read from a `language` document
 * (`/platform/languages/trade`, `/culture/ninefold-hold/languages/hold-tongue`).
 *
 * ⭐ A language here is TEXTURE (language-slate § What languages are for):
 * the source of a culture's names and words, loanwords in the trade tongue,
 * the sense of being outside a conversation, and marks you can or cannot
 * read. Knowing one is yes or no; nothing here measures how much of one
 * anybody has, and nothing generates words.
 *
 * What it holds:
 * - `name` (*the hold tongue*) and `handle` (`hold`, the word `say --in`
 *   takes — unique across the install set, the kind's keyword);
 * - `common: true` for a language everyone knows (the trade tongue);
 * - `culture` and `script`, the paths it belongs to and is written in;
 * - `sounds` — the phonology {@link fits} parses a word against;
 * - `words` — the hand-written core, each `{ word, gloss, expresses }`, an
 *   entry marked `loan` or `homage` (with its reason) excused the sounds;
 * - `phrases` — the set phrases the whole city knows by sound, shown as
 *   words to everyone.
 *
 * Constructed by `LanguageCatalogue.parse` (no statics): a malformed shape
 * throws here, and the catalogue refuses a word that breaks the sounds
 * ({@link misfits}) — so neither the installer nor a CMS save stores one.
 */

/** A phonology: the letters, the syllable shapes and the openings. */
export interface LanguageSounds {
  /** Consonant phonemes (`th` is one). */
  consonants: string[];
  /** Consonants allowed only as a word's first sound (`h`). */
  initialOnly: string[];
  vowels: string[];
  /** Syllable shapes over `C` and `V` (`CV`, `CVC`); a shape with no onset only starts a word. */
  syllables: string[];
  /** The consonant clusters a syllable may open with (`br`, `thr`). */
  openings: string[];
  /** The doubled consonants held long between syllables (descriptive). */
  doubled: string[];
  /** Where the stress falls (descriptive). */
  stress: string;
}

/** One core word. */
export interface LanguageWord {
  word: string;
  gloss: string;
  /** The culture claim it expresses (`conditions.abundant.stone`). */
  expresses: string | null;
  /** Why an entry is excused the sounds: a borrowed word or an homage. */
  loan: string | null;
  homage: string | null;
}

/** One set phrase — heard as words by everyone. */
export interface LanguagePhrase {
  text: string;
  gloss: string;
  expresses: string | null;
}

/** A shape token: one vowel, or one consonant slot. */
type Slot = 'C' | 'V';

export class Language {
  public readonly path: string;
  public readonly name: string;
  public readonly handle: string;
  public readonly common: boolean;
  public readonly culture: string | null;
  public readonly script: string | null;
  public readonly sounds: LanguageSounds | null;
  public readonly words: readonly LanguageWord[];
  public readonly phrases: readonly LanguagePhrase[];

  constructor(data: Record<string, unknown>, path: string) {
    const bad = (why: string): never => {
      throw new Error(`language '${path}': ${why}`);
    };
    this.path = path;
    this.name = requiredString(data.name, 'name', bad);
    this.handle = requiredString(data.handle, 'handle', bad);
    if (!/^[a-z][a-z-]*$/.test(this.handle)) bad(`handle '${this.handle}' must be one lowercase word`);
    if (data.common !== undefined && typeof data.common !== 'boolean') bad('common must be true or false');
    this.common = data.common === true;
    this.culture = optionalPath(data.culture, 'culture', bad);
    this.script = optionalPath(data.script, 'script', bad);
    this.sounds = data.sounds === undefined ? null : readSounds(data.sounds, bad);
    this.words = listOf(data.words, 'words', bad).map((w, i) => readWord(w, i, bad));
    this.phrases = listOf(data.phrases, 'phrases', bad).map((p, i) => readPhrase(p, i, bad));
  }

  /** How the language is named in a line (*the hold tongue*). */
  public inWords(): string {
    return this.name;
  }

  /**
   * ⭐ Whether `word` fits the sounds: every letter in the inventory, `h`
   * only first, and the word segments into the row's syllable shapes —
   * an onset `C` may be an opening cluster, and a shape with no onset only
   * starts a word. A language with no `sounds` refuses nothing.
   */
  public fits(word: string): boolean {
    const s = this.sounds;
    if (s === null) return true;
    const phonemes = tokenize(word.toLowerCase(), s);
    if (phonemes === null || phonemes.length === 0) return false;
    const vowels = new Set(s.vowels);
    const slots = phonemes.map((p): Slot => (vowels.has(p) ? 'V' : 'C'));
    const openings = new Set(s.openings);
    const shapes = s.syllables.map((sh) => sh.toUpperCase());
    // Reachability over positions: can phonemes[0..i) be split into syllables?
    const reach = new Array<boolean>(phonemes.length + 1).fill(false);
    reach[0] = true;
    for (let i = 0; i < phonemes.length; i++) {
      if (!reach[i]) continue;
      for (const shape of shapes) {
        if (i > 0 && shape.startsWith('V')) continue;
        for (const end of matchShape(shape, phonemes, slots, i, openings)) reach[end] = true;
      }
    }
    return reach[phonemes.length] === true;
  }

  /**
   * Every core word and phrase word that breaks the sounds and is not
   * excused (`loan`/`homage`) — empty when the lexicon is sound. Names the
   * offending entries, the gate's and the catalogue's refusal both.
   */
  public misfits(): string[] {
    const out: string[] = [];
    for (const w of this.words) {
      if (w.loan !== null || w.homage !== null) continue;
      if (!this.fits(w.word)) out.push(w.word);
    }
    for (const p of this.phrases) {
      for (const w of wordsOf(p.text)) if (!this.fits(w)) out.push(`${w} (in "${p.text}")`);
    }
    return out;
  }

  /**
   * Whether `text` IS one of the set phrases — exactly, up to case, the
   * whitespace around it and its closing punctuation (*dakk brund!*). ⛔
   * Anything more is not a set phrase: *"Dakk brund — 3:00, room 9"* would
   * carry its digits and other words to every non-knower as one.
   */
  public isSetPhrase(text: string): boolean {
    const want = fold(text);
    return want !== '' && this.phrases.some((p) => fold(p.text) === want);
  }
}

/** The words of a phrase: letters only, split on anything else. */
function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w !== '');
}

/** A phrase folded for comparison: lowercase, trimmed, its closing punctuation dropped. */
function fold(text: string): string {
  return text.toLowerCase().trim().replace(/[.!?…]+$/u, '').trimEnd();
}

/** Split a lowercase word into phonemes (longest consonant first), or null on a letter outside the inventory. */
function tokenize(word: string, s: LanguageSounds): string[] | null {
  const inventory = [...s.consonants, ...s.initialOnly, ...s.vowels].sort((a, b) => b.length - a.length);
  const initial = new Set(s.initialOnly);
  const out: string[] = [];
  let i = 0;
  while (i < word.length) {
    const hit = inventory.find((p) => word.startsWith(p, i));
    if (hit === undefined) return null;
    if (initial.has(hit) && out.length > 0) return null;
    out.push(hit);
    i += hit.length;
  }
  return out;
}

/** The positions a shape starting at `i` may end at. */
function matchShape(
  shape: string,
  phonemes: readonly string[],
  slots: readonly Slot[],
  i: number,
  openings: ReadonlySet<string>,
): number[] {
  let ends = [i];
  for (let k = 0; k < shape.length; k++) {
    const want = shape[k];
    const next: number[] = [];
    for (const at of ends) {
      if (want === 'V') {
        if (slots[at] === 'V') next.push(at + 1);
        continue;
      }
      if (slots[at] === 'C') next.push(at + 1);
      // An onset C (the shape's first slot) may be an opening cluster.
      if (k === 0) {
        for (let n = 2; n <= 3; n++) {
          const run = phonemes.slice(at, at + n);
          if (run.length === n && slots.slice(at, at + n).every((x) => x === 'C') && openings.has(run.join(''))) {
            next.push(at + n);
          }
        }
      }
    }
    ends = next;
    if (ends.length === 0) return [];
  }
  return ends;
}

function requiredString(v: unknown, field: string, bad: (why: string) => never): string {
  if (typeof v !== 'string' || v.trim() === '') return bad(`'${field}' is required`);
  return v.trim();
}

function optionalString(v: unknown, field: string, bad: (why: string) => never): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' || v.trim() === '') return bad(`'${field}' must be a non-empty string`);
  return v.trim();
}

function optionalPath(v: unknown, field: string, bad: (why: string) => never): string | null {
  const s = optionalString(v, field, bad);
  if (s !== null && !s.startsWith('/')) bad(`'${field}' must be an absolute path`);
  return s;
}

function listOf(v: unknown, field: string, bad: (why: string) => never): unknown[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) return bad(`'${field}' must be a list`);
  return v;
}

function stringList(v: unknown, field: string, bad: (why: string) => never): string[] {
  const list = listOf(v, field, bad);
  for (const x of list) if (typeof x !== 'string' || x === '') bad(`'${field}' must list words`);
  return (list as string[]).map((x) => x.toLowerCase());
}

function readSounds(v: unknown, bad: (why: string) => never): LanguageSounds {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad("'sounds' must be a map");
  const s = v as Record<string, unknown>;
  const sounds: LanguageSounds = {
    consonants: stringList(s.consonants, 'sounds.consonants', bad),
    initialOnly: stringList(s.initialOnly, 'sounds.initialOnly', bad),
    vowels: stringList(s.vowels, 'sounds.vowels', bad),
    syllables: stringList(s.syllables, 'sounds.syllables', bad).map((x) => x.toUpperCase()),
    openings: stringList(s.openings, 'sounds.openings', bad),
    doubled: stringList(s.doubled, 'sounds.doubled', bad),
    stress: optionalString(s.stress, 'sounds.stress', bad) ?? '',
  };
  if (sounds.vowels.length === 0) bad("'sounds.vowels' must list at least one vowel");
  if (sounds.syllables.length === 0) bad("'sounds.syllables' must list at least one shape");
  for (const sh of sounds.syllables) {
    if (!/^C*VC*$/.test(sh)) bad(`syllable shape '${sh}' must be consonants around one vowel (CV, CVC)`);
  }
  return sounds;
}

function readWord(v: unknown, i: number, bad: (why: string) => never): LanguageWord {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(`words[${i}] must be { word, gloss, expresses }`);
  const w = v as Record<string, unknown>;
  return {
    word: requiredString(w.word, `words[${i}].word`, bad),
    gloss: requiredString(w.gloss, `words[${i}].gloss`, bad),
    expresses: optionalString(w.expresses, `words[${i}].expresses`, bad),
    loan: optionalString(w.loan, `words[${i}].loan`, bad),
    homage: optionalString(w.homage, `words[${i}].homage`, bad),
  };
}

function readPhrase(v: unknown, i: number, bad: (why: string) => never): LanguagePhrase {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(`phrases[${i}] must be { text, gloss, expresses }`);
  const p = v as Record<string, unknown>;
  return {
    text: requiredString(p.text, `phrases[${i}].text`, bad),
    gloss: requiredString(p.gloss, `phrases[${i}].gloss`, bad),
    expresses: optionalString(p.expresses, `phrases[${i}].expresses`, bad),
  };
}
