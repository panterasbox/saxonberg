/**
 * Readable — ⭐ **a thing you can read** (controller-liquidity W8).
 *
 * `read` was decided in its controller: a SCREEN is read off what it shows,
 * a written thing by its marks, a book at the page named — three faces told
 * apart by `isMarked`/`isDisplay`/`instanceof Book`. Each is the host's own
 * answer now: `DisplayMixin` (what the screen shows, live), `MarkedMixin`
 * (perceive the marks, decode the script — requirements D33's `read =
 * perceive + decode` — and what reading teaches), and the paper leaves over
 * it (`Book` opens at the page first).
 *
 * The answer is wordless (the act convention): the facts of what was read,
 * or a refusal and its facts. The verb words both.
 *
 * IS: the read. IS NOT: `look` (one sense channel resolving), nor `recite`
 * (a scroll fires aloud; `read` never casts).
 */

import type { Stuff } from '../stuff/Stuff';
import type { MixinConstructor } from '../mixin';
import type { ActOutcome, ActRefusal } from '../craft/ActPlan';
import type { Mml } from '../../api/mml';
import type { TextContentsEntry, TextCopy, TextPage, TextFindings, TextPlaceRefusal, TextStanding } from '../document/Text';

/**
 * What a read asks for beyond the thing itself, as typed: the thing works out
 * what the words mean. One of these at a time; `place` is any place the text
 * answers to (`page 3` · `kings 14:3` · `II.4`), and `stands` is where a copy of the
 * same text, or a translation of it, is open.
 */
export interface ReadAsk {
  place?: string;
  turn?: 'next' | 'back';
  stands?: TextStanding;
  contents?: true;
  find?: string;
}

/** What was read. */
export type Reading =
  /** A screen: what it shows (`null` = dark). A lit screen is its own light. */
  | { kind: 'screen'; shown: Mml | null }
  /**
   * The maker's mark felt or seen where the writing cannot be made out —
   * `hasText` says whether there is writing there too.
   */
  | { kind: 'device'; device: string; hasText: boolean }
  /**
   * The writing as THIS reader reads it (the hands named as they know the
   * writers; `''` = blank), whose mark it bears, and what reading it taught
   * the reader (a chart's places, a printed recipe's known-of), if anything.
   */
  | { kind: 'marks'; text: string; device: string | null; taught: string | null }
  /**
   * ⭐ One page of a book, as this reader reads it. `stands` is where that is in
   * the text it is a copy of (null for one of no text), to open a translation at.
   */
  | { kind: 'page'; page: TextPage; stands: TextStanding | null; device: string | null; taught: string | null }
  /**
   * Every place some words are, in the copy that can look for them; `contents`
   * says whether its parts can be listed.
   */
  | { kind: 'places'; words: string; title: string; pages: number; contents: boolean; found: TextFindings }
  /** What is in a book, in order, and the part of it the reader has open (its place). */
  | { kind: 'contents'; title: string; pages: number; here: string; copy: TextCopy; entries: TextContentsEntry[] };

/**
 * ⭐ Every reason a read is refused — `read` words each.
 * `not-a-book`: a place was asked of a thing with none; a place the text does
 * not have (its {@link TextPlaceRefusal}); a turn past either end; a search of
 * paper, which has none; a kept text nobody publishes any more; a language
 * nobody has put it into; `too-dark-to-read` (inked marks need light) · `no-channel-for-marks` (no
 * sense of the reader's reaches them); a {@link ScriptRefusal} (the marks
 * are in a script the reader does not read).
 */
export type ReadRefusal =
  | ActRefusal<'not-a-book'>
  | TextPlaceRefusal
  | ActRefusal<'first-page'>
  | ActRefusal<'last-page'>
  | ActRefusal<'paper-has-no-search'>
  | ActRefusal<'text-gone', { title: string }>
  | ActRefusal<'no-translation', { title: string; language: string }>
  | ActRefusal<'too-dark-to-read'>
  | ActRefusal<'no-channel-for-marks'>
  | ScriptRefusal;

/**
 * ⭐ The marks are in a script the reader does not read (culture-language
 * D5) — worded by the reason rows: `script-named` names a script the reader
 * knows of (*carved tally script*); `script-unknown` is one they cannot even
 * name (braille, a cipher).
 */
export type ScriptRefusal =
  | ActRefusal<'script-named', { it: Stuff; described: string }>
  | ActRefusal<'script-unknown', { it: Stuff; script: string }>
  /** The letters are ones they read, and the language is not. */
  | ActRefusal<'language-closed', { language: string }>;

/** A read done: what was read. */
export type ReadDone = ActOutcome<Reading>;

/** A thing you can read. */
export interface Readable {
  /**
   * Read it, as `viewer` — where `ask` says, of a thing with places in it.
   */
  readFor(viewer: Stuff, ask?: ReadAsk): Promise<ReadDone | ReadRefusal>;
}

/**
 * ⭐ **`ReadableMixin` — the read protocol, as a mixin.** Composed by the
 * hosts' own mixins (`MarkedMixin`, `DisplayMixin`), never by a class.
 *
 * ⚠ The default REFUSES nothing it could not know: it reads as blank marks
 * (a host overrides `readFor`).
 */
export function ReadableMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class ReadableMixin extends Base implements Readable {
    static _mixinName: string = 'ReadableMixin';
    static _mixinKind = 'protocol' as const;

    /** @hook What reading this gives `viewer`; the default is blank. */
    public async readFor(_viewer: Stuff, ask?: ReadAsk): Promise<ReadDone | ReadRefusal> {
      if (ask !== undefined) return { ok: false, reason: 'not-a-book' };
      return { ok: true, facts: { kind: 'marks', text: '', device: null, taught: null } };
    }
  };
}
