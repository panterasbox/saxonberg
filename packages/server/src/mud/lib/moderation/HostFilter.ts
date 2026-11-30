/**
 * HostFilter — **the host's slur list, and its matcher** (moderation-go-live
 * D12; moderation-slate § 25 *The host's slur filter*).
 *
 * The host is a separate actor with its own floor: a short list of
 * unambiguous slurs the operator points the server at (`HOST_FILTER_FILE`),
 * which no verb reads or writes and no seat holder can change. This class
 * is the list once loaded and the one question asked of it — *does this
 * text say one of these words?*
 *
 * ⭐⭐ **Whole tokens, never substrings.** A town whose name contains a
 * listed word passes (the Scunthorpe case). What the matcher folds away
 * first is the evasion, not the word:
 *
 *   - Unicode compatibility forms (NFKC), case, zero-width characters and
 *     combining marks;
 *   - look-alike letters from other scripts (Cyrillic `о`, Greek `ο`, …)
 *     and the common digit/symbol stand-ins (`0` → `o`, `@` → `a`, …);
 *   - symbols inside one word (`z.o.r.p`, `zo-rp`) and runs of single
 *     letters spaced apart (`z o r p`);
 *   - a doubled letter (`zoorp`).
 *
 * ⛔ No slur is committed to this repository. Tests point at a fixture of
 * invented tokens.
 *
 * Module category: a named value object.
 */

/** Characters that carry no letter: zero-width spaces and joiners, the BOM, the word joiner. */
const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;
const COMBINING = /\p{M}/gu;

/** Look-alikes from other scripts, folded to the Latin letter they imitate. */
const LOOK_ALIKES: Readonly<Record<string, string>> = {
  а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
  і: 'i', ї: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ɡ: 'g', ո: 'n',
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', μ: 'u', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
};

/** Digit and symbol stand-ins — applied only INSIDE a word (a trailing `!` is punctuation). */
const STAND_INS: Readonly<Record<string, string>> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g',
  '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't',
};

const LETTER = /\p{L}/u;

export class HostFilter {
  private readonly _words: ReadonlySet<string>;
  private readonly _squeezed: ReadonlySet<string>;

  /**
   * The list, one entry per element. Blank entries and `#` comment lines are
   * skipped, so a file's lines can be passed as they are.
   */
  constructor(entries: readonly string[]) {
    const words = new Set<string>();
    for (const raw of entries) {
      const line = String(raw ?? '').trim();
      if (line === '' || line.startsWith('#')) continue;
      const folded = HostFilter.letters(HostFilter.fold(line)).join('');
      if (folded !== '') words.add(folded);
    }
    this._words = words;
    this._squeezed = new Set([...words].map((w) => HostFilter.squeeze(w)));
  }

  /** How many words the list holds (zero = a filter that refuses nothing). */
  size(): number {
    return this._words.size;
  }

  /**
   * ⭐ The listed word `text` says, or null. Whole tokens only; see the class
   * header for what is folded first.
   */
  matchOf(text: string): string | null {
    if (this._words.size === 0) return null;
    const candidates: string[] = [];
    const chunks = HostFilter.fold(String(text ?? '')).split(/\s+/).filter((c) => c !== '');
    let run: string[] = [];
    const flushRun = (): void => {
      if (run.length > 1) candidates.push(run.join(''));
      run = [];
    };
    for (const chunk of chunks) {
      const word = HostFilter.standIns(chunk);
      const parts = HostFilter.letters(word);
      candidates.push(...parts);
      // Symbols inside one word (`zo.rp`): the chunk with every non-letter dropped.
      if (parts.length > 1) candidates.push(parts.join(''));
      // A single letter, alone or split by symbols, joins the running spaced word.
      if (parts.length > 0 && parts.every((p) => p.length === 1)) run.push(...parts);
      else flushRun();
    }
    flushRun();
    for (const c of candidates) {
      if (this._words.has(c)) return c;
      if (this._squeezed.has(HostFilter.squeeze(c))) return c;
    }
    return null;
  }

  /** Does `text` say a listed word? */
  refuses(text: string): boolean {
    return this.matchOf(text) !== null;
  }

  /** NFKC, lower case, zero-width and combining marks gone, look-alikes folded. */
  private static fold(text: string): string {
    const base = text.normalize('NFKD').replace(COMBINING, '').normalize('NFKC');
    let out = '';
    for (const ch of base.replace(ZERO_WIDTH, '').toLowerCase()) out += LOOK_ALIKES[ch] ?? ch;
    return out;
  }

  /**
   * The stand-ins inside a word: leading and trailing non-letters are
   * punctuation and stay as they are; a stand-in between letters (or
   * forming a word with them) is read as the letter it stands for.
   */
  private static standIns(chunk: string): string {
    const chars = [...chunk];
    const wordy = (c: string): boolean => LETTER.test(c) || /[0-9@$]/.test(c);
    const first = chars.findIndex(wordy);
    let last = chars.length - 1;
    while (last >= 0 && !wordy(chars[last]!)) last--;
    if (first < 0 || last < first) return chunk;
    const middle = chars.slice(first, last + 1);
    // A word that is digits alone is a number, not a word.
    if (!middle.some((c) => LETTER.test(c))) return chunk;
    return (
      chars.slice(0, first).join('') +
      middle.map((c) => STAND_INS[c] ?? c).join('') +
      chars.slice(last + 1).join('')
    );
  }

  /** The runs of letters in a string, in order. */
  private static letters(text: string): string[] {
    return text.split(/[^\p{L}]+/u).filter((t) => t !== '');
  }

  /** A run of one letter, collapsed: `zoorrp` → `zorp`. */
  private static squeeze(word: string): string {
    return word.replace(/(\p{L})\1+/gu, '$1');
  }
}
