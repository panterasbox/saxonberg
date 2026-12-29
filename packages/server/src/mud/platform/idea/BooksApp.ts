/**
 * BooksApp — Books, on a person's line: the texts they keep there, and their
 * place in each.
 *
 * A kept text is the text itself, read as it stands now: when its author
 * changes it, the reader's copy has changed, and their place stays with the
 * chapter they were in. Nothing of its words is kept here, only where it is,
 * what it was called, and how far they had read; so a text taken back is a text
 * they can no longer open, and all the app can say of it is its name.
 *
 * ⛔⛔ **Nobody can learn what a person keeps.** Every door here answers the
 * person whose line the app is on, when they are the one acting, and nobody
 * else: not another player, not a wizard's `eval`. The list is held where no
 * read of a field reaches it, and nothing here tells, counts or marks anything
 * for anybody ({@link BooksApp.kept}).
 *
 * ⭐ A copy on it answers `read` as any written thing does ({@link Readable}):
 * the command knows no phone from a shelf.
 */

import App from './App';
import TextCatalogue from './catalogue/TextCatalogue';
import SituationCatalogue from './catalogue/SituationCatalogue';
import type { CommandContributions } from '../../api/command';
import { StuffApi } from '../../api/stuff';
import { MixinApi } from '../../api/mixin';
import { GrammarApi } from '../../api/grammar';
import { CultureApi } from '../../api/culture';
import { ExecutionContextApi } from '../../api/execution-context';
import type { FieldMeta } from '../../lib/mixin';
import type { ActRefusal } from '../../lib/craft/ActPlan';
import type { ReadAsk, ReadDone, ReadRefusal, Readable } from '../../lib/description/Readable';
import type { Language } from '../../lib/culture/Language';
import type { Text, TextBookmark, TextLayout, TextOpenAt, TextStanding } from '../../lib/document/Text';
import type { Stuff } from '../../lib/stuff/Stuff';
import { CallSecurity } from '../../lib/security/decorators';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';

/** What serves the texts. */
const TEXT_CATALOGUE = '/platform/idea/catalogue/TextCatalogue';

/** What serves the situations a text says it tells. */
const SITUATION_CATALOGUE = '/platform/idea/catalogue/SituationCatalogue';

/** One text kept, as it is written down. */
export interface KeptText {
  /** The text, by its path. */
  text: string;
  /** What it was called, and what it answered to, when it was last open: all that is left of one taken back. */
  title: string;
  keywords: string[];
  /** Where they are in it; null until they open it. */
  at: TextBookmark | null;
  /** It points to nothing in their chronicle. */
  quiet: boolean;
}

/** One text kept, as its reader is told of it. */
export interface KeptAs {
  title: string;
  /** Their place in it, in words (*The Kings 14*); null when they have not opened it. */
  place: string | null;
  /** Nobody publishes it any more. */
  gone: boolean;
}

/** Where one of their books tells a story something they read of is an ending of. */
export interface TextReference {
  /** How it is cited: *Judges 7*, or *Jeruel, Judges 7* among several books. */
  label: string;
  /** What they type to open it there, on their phone. */
  open: string;
}

/** Why some words will not do for a text on the list. */
export type BooksRefusal =
  | ActRefusal<'already-kept', { title: string }>
  | ActRefusal<'not-kept', { title: string }>
  | ActRefusal<'which-text', { word: string; titles: string }>
  | ActRefusal<'no-such-text', { word: string }>;

/** What an act on the list comes to: the title it was done to, or why not. */
export type BooksAnswer = { ok: true; title: string } | BooksRefusal;

/** The person whose line it is on, when they are the one acting; and itself. */
const ItsReader = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.Custom((_caller, target) => {
    const actor = ExecutionContextApi.getActor() as Stuff | null;
    const person = (target as BooksApp).getHost();
    return actor !== null && person?.stuffId === actor.stuffId && person.hostsApp(target as Stuff);
  }, 'ItsReader'),
);

/** What writes the person's record, and gives it back. */
const ItsRecord = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.FromModule('/platform/idea/TemplateApplier', { includeSubclasses: true }),
  SecurityPolicies.FromTemplate('/platform/idea/TemplateApplier'),
  SecurityPolicies.FromModule('/platform/idea/api/PersistableLogic#PersistableLogic'),
);

export default class BooksApp extends App {
  static commandContributions: CommandContributions = {
    // `read` too: with a book on your line you can read, whatever is in reach.
    self: ['platform/cmd/device/books.yaml', 'platform/cmd/perception/read.yaml'],
    peers: [],
    environment: [],
  };

  static fieldMeta: FieldMeta = {
    keptTexts: { persistent: true, runtimeState: true },
  };

  // `#` (CLAUDE.md special case 2): a field of the app is read by anybody who
  // holds the app. This one is reached through the two doors below alone.
  static #kept = new WeakMap<BooksApp, readonly KeptText[]>();
  // `#` for the same reason: it says what a person is reading.
  static #translation = new WeakMap<BooksApp, { of: TextStanding; text: string; at: TextBookmark }>();

  /** The list as the person's record keeps it. */
  @CallSecurity(ItsRecord)
  get keptTexts(): readonly KeptText[] {
    return BooksApp.#kept.get(this) ?? [];
  }

  /** The record's own way back in, and every change here. */
  @CallSecurity(ItsRecord)
  setKeptTexts(kept: readonly KeptText[]): void {
    BooksApp.#kept.set(this, Object.freeze(kept.map((k) => Object.freeze({ ...k, keywords: [...k.keywords] }))));
  }

  // ---------- the list ----------

  /** What is on it, in the order it was put there, and their place in each. */
  @CallSecurity(ItsReader)
  async kept(): Promise<KeptAs[]> {
    const out: KeptAs[] = [];
    for (const k of this.keptTexts) {
      const layout = await this.texts().publishedLayout(k.text);
      const place = layout === null || k.at === null ? null : layout.placeSaid(layout.resume(k.at), (await this.closedIn(layout)) !== null);
      out.push({ title: layout?.text.title ?? k.title, place, gone: layout === null });
    }
    return out;
  }

  /** Put a published text on it, by the words for it. */
  @CallSecurity(ItsReader)
  async keep(words: string): Promise<BooksAnswer> {
    const found = await this.texts().named(words);
    if (found.kind === 'none') return this.noSuch(words);
    if (found.kind === 'tie') return this.which(words, found.titles);
    const { path, value: text } = found.one;
    if (this.keptTexts.some((k) => k.text === path)) return { ok: false, reason: 'already-kept', facts: { title: text.named() } };
    this.setKeptTexts([...this.keptTexts, { text: path, ...(await this.nameOf(text)), at: null, quiet: false }]);
    return { ok: true, title: text.title };
  }

  /** Take one off it, and forget the place. */
  @CallSecurity(ItsReader)
  async drop(words: string): Promise<BooksAnswer> {
    const mine = await this.keptNamed(words);
    if (mine === null) return this.noSuch(words);
    if (!mine.ok) return mine;
    this.setKeptTexts(this.keptTexts.filter((k) => k.text !== mine.kept.text));
    return { ok: true, title: mine.kept.title };
  }

  /** Keep one that points to nothing in their chronicle — or, `on`, one that does again. */
  @CallSecurity(ItsReader)
  async quiet(words: string, on: boolean): Promise<BooksAnswer> {
    const mine = await this.keptNamed(words);
    if (mine === null) return this.noSuch(words);
    if (!mine.ok) return mine;
    this.change(mine.kept.text, { quiet: !on });
    return { ok: true, title: mine.kept.title };
  }

  // ---------- what they tell ----------

  /**
   * ⭐ Where the books on it tell the story each of `tropes` (by key) is one
   * ending of, in the order they are kept; a trope none of them tells is absent.
   * Asked of the READER's books, whoever the story happened to. A quieted book
   * points to nothing, and neither does one nobody publishes any more.
   *
   * ⛔ Nothing in an answer names a trope: it is a place in a book.
   */
  @CallSecurity(ItsReader)
  async referencesTo(tropes: ReadonlySet<string>): Promise<ReadonlyMap<string, readonly TextReference[]>> {
    const told = new Map<string, Array<{ text: string; book: string; place: string; open: string }>>();
    if (tropes.size === 0) return new Map();
    const situations = StuffApi.singletonSync(SITUATION_CATALOGUE, () => new SituationCatalogue());
    for (const kept of this.keptTexts) {
      const text = kept.quiet ? null : await this.texts().publishedText(kept.text);
      for (const { situation, at, line } of text?.tellsAt() ?? []) {
        const endings = (await situations.byWord(situation)).flatMap(({ value }) => value.endings);
        const seen = endings.flatMap((e) => (e.trope !== null && tropes.has(e.trope) ? [e.trope] : []));
        if (seen.length === 0) continue;
        const { cite, typed } = await this.cited(text!, at, line);
        const open = `read ${this.wordFor(kept)}${typed === '' ? '' : ` ${typed}`} --phone`;
        for (const trope of seen) told.set(trope, [...(told.get(trope) ?? []), { text: kept.text, book: GrammarApi.midSentence(text!.short), place: cite, open }]);
      }
    }
    return new Map([...told].map(([trope, places]) => {
      const alone = places.every((p) => p.text === places[0]!.text);
      const label = ({ book, place }: { book: string; place: string }): string => (place === '' ? book : alone ? place : `${book}, ${place}`);
      return [trope, places.map((p) => ({ label: label(p), open: p.open }))];
    }));
  }

  /** How a place in a text is cited, and what is typed to open it. ⛔ In a language they cannot read, a part's name is a word of it. */
  private async cited(text: Text, at: string, line: string | null): Promise<{ cite: string; typed: string }> {
    const languages = CultureApi.languages();
    if ((await languages.closedTo(this.getHost()!, text.language ?? '')) === null) {
      return { cite: GrammarApi.withoutArticle(text.citeOf(at, line)), typed: text.typedFor(at, line) };
    }
    const layout = await this.texts().publishedLayout(text.path);
    const page = layout === null ? '' : layout.placeSaid(layout.openAt(at, line), true);
    return { cite: page, typed: page };
  }

  /** The first word a kept text answers to and no other of them does, or its title whole. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private wordFor(kept: KeptText): string {
    const all = this.keptTexts.map((k) => ({ value: k, keywords: k.keywords, title: k.title }));
    const own = kept.keywords.find((word) => {
      const named = GrammarApi.nameAmong(word, all);
      return !/\s/.test(word) && named.kind === 'one' && named.one.text === kept.text;
    });
    return own ?? `"${kept.title}"`;
  }

  // ---------- reading ----------

  /**
   * ⭐ The copy a reader's words name, to be read as anything written is — or why
   * there is none, when the words do name a text; null when they name none.
   */
  @CallSecurity(ItsReader)
  async copyNamed(words: string): Promise<{ ok: true; copy: Readable } | BooksRefusal | null> {
    const mine = await this.keptNamed(words);
    if (mine === null || !mine.ok) return mine;
    return { ok: true, copy: { readFor: (_viewer, ask) => this.readKept(mine.kept, ask) } };
  }

  /** Read a kept text: the page asked for, what is in it, or where some words are. */
  @CallSecurity(ItsReader)
  async readKept(kept: KeptText, ask: ReadAsk = {}): Promise<ReadDone | ReadRefusal> {
    this.mustShow();
    const layout = await this.texts().publishedLayout(kept.text);
    if (layout === null) return { ok: false, reason: 'text-gone', facts: { title: kept.title } };
    const closed = await this.closedIn(layout);
    if (ask.find !== undefined) {
      if (closed !== null) return { ok: false, reason: 'language-closed', facts: { language: closed } };
      return { ok: true, facts: { kind: 'places', words: ask.find, title: layout.text.named(), pages: layout.total, contents: layout.text.root.parts.length > 0, found: layout.placesOf(ask.find) } };
    }
    const moved = layout.moved(layout.resume(kept.at ?? { at: '', page: 0 }), ask, closed !== null);
    if (!moved.ok) return moved;
    if (ask.contents === true && closed === null) {
      return { ok: true, facts: { kind: 'contents', title: layout.text.title, pages: layout.total, here: layout.turns[moved.at.turn]!.at, copy: 'live', entries: layout.contents() } };
    }
    this.change(kept.text, { at: layout.bookmarkAt(moved.at), ...(await this.nameOf(layout.text)) });
    return this.showing(layout, moved.at, closed, moved.line);
  }

  /**
   * ⭐ The text `stands` is a place in, in another language and at that place, on
   * this screen: whatever copy they had it open in, another tongue is not
   * printed in it. It is opened, not kept. `title` is what they were reading.
   */
  @CallSecurity(ItsReader)
  async translated(title: string, stands: TextStanding | null, language: Language): Promise<ReadDone | ReadRefusal> {
    this.mustShow();
    const layout = stands === null ? null : await this.texts().inLanguage(stands.textPath(), language);
    if (layout === null) return this.untranslated(title, language);
    const at = stands!.within(layout);
    this.besides(stands!, layout, at);
    return this.showing(layout, at, await this.closedIn(layout), stands!.line(), null);
  }

  /**
   * ⭐ Turn a page of the translation in `language`, opened beside `copy`, which
   * goes where the page turned to is. The pages turned are the translation's own:
   * the same words rarely fill the same pages in two languages, so a copy's page
   * may stand beside two of its translation's, and neither is skipped.
   */
  @CallSecurity(ItsReader)
  async translatedOn(copy: Readable, language: Language, turn: 'next' | 'back'): Promise<ReadDone | ReadRefusal> {
    this.mustShow();
    const reader = this.getHost()!;
    const open = await copy.readFor(reader);
    // A thing with no pages answers a turn as it does any reader.
    if (!open.ok || open.facts.kind !== 'page') return copy.readFor(reader, { turn });
    const { page, stands } = open.facts;
    const layout = stands === null ? null : await this.texts().inLanguage(stands.textPath(), language);
    if (layout === null) return this.untranslated(page.title, language);
    const closed = await this.closedIn(layout);
    const last = BooksApp.#translation.get(this);
    // Where they had it open, while the copy is still where that left it.
    const from = last !== undefined && last.text === layout.text.path && last.of.onPageOf(stands!) ? layout.resume(last.at) : stands!.within(layout);
    const moved = layout.moved(from, { turn }, closed !== null);
    if (!moved.ok) return moved;
    const beside = await copy.readFor(reader, { stands: layout.standing(layout.text.path, moved.at, null) });
    if (beside.ok && beside.facts.kind === 'page' && beside.facts.stands !== null) this.besides(beside.facts.stands, layout, moved.at);
    return this.showing(layout, moved.at, closed, null);
  }

  /** Remember, until the world restarts, which page of a translation is open beside `of`. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private besides(of: TextStanding, layout: TextLayout, at: TextOpenAt): void {
    BooksApp.#translation.set(this, { of, text: layout.text.path, at: layout.bookmarkAt(at) });
  }

  private untranslated(title: string, language: Language): ReadRefusal {
    return { ok: false, reason: 'no-translation', facts: { title: GrammarApi.midSentence(title), language: language.inWords() } };
  }

  /** One page of `layout`, as the person reads it, at `line`; `marked` is the line they asked for by name. */
  private showing(layout: TextLayout, at: TextOpenAt, closed: string | null, line: string | null, marked = line): ReadDone {
    const page = layout.pageAt(at.turn, { copy: 'live', page: at.page, closed, line: marked });
    return { ok: true, facts: { kind: 'page', page, stands: layout.standing(layout.text.path, at, line), device: null, taught: null } };
  }

  /** ⭐ Refused as every app's verb is, when nothing they carry shows their line. */
  private mustShow(): void {
    const person = this.getHost();
    const why = person !== null && MixinApi.isHasLine(person) ? person.appRefusal(this) : null;
    if (why !== null) throw why;
  }

  /** The language this text is closed to them in, in words, or null when they read it. */
  private async closedIn(layout: TextLayout): Promise<string | null> {
    const closed = await CultureApi.languages().closedTo(this.getHost()!, layout.text.language ?? '');
    return closed?.inWords() ?? null;
  }

  // ---------- naming ----------

  private texts(): TextCatalogue {
    return StuffApi.singletonSync(TEXT_CATALOGUE, () => new TextCatalogue());
  }

  /** The kept text some words name, or why they name none of them; null when no text answers to them. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private async keptNamed(words: string): Promise<{ ok: true; kept: KeptText } | BooksRefusal | null> {
    const mine = GrammarApi.nameAmong(words, this.keptTexts.map((k) => ({ value: k, keywords: k.keywords, title: k.title })));
    if (mine.kind === 'one') return { ok: true, kept: mine.one };
    if (mine.kind === 'tie') return this.which(words, mine.titles);
    const found = await this.texts().named(words);
    if (found.kind === 'none') return null;
    if (found.kind === 'tie') return this.which(words, found.titles);
    // Its author calls it something new since they last opened it.
    const { path, value: text } = found.one;
    const kept = this.keptTexts.find((k) => k.text === path);
    return kept === undefined ? { ok: false, reason: 'not-kept', facts: { title: text.named() } } : { ok: true, kept };
  }

  /** What a text is called now, and answers to, as it is kept. */
  private async nameOf(text: Text): Promise<Pick<KeptText, 'title' | 'keywords'>> {
    return { title: text.title, keywords: await this.texts().wordsFor(text) };
  }

  /** *Which directory? The city directory, or the harbor directory.* */
  private which(words: string, titles: readonly string[]): ActRefusal<'which-text', { word: string; titles: string }> {
    const all = titles.map((title, i) => (i === 0 ? GrammarApi.cap(title) : GrammarApi.midSentence(title)));
    return { ok: false, reason: 'which-text', facts: { word: GrammarApi.withoutArticle(words.trim()), titles: `${all.slice(0, -1).join(', ')}, or ${all.at(-1)}` } };
  }

  private noSuch(words: string): ActRefusal<'no-such-text', { word: string }> {
    return { ok: false, reason: 'no-such-text', facts: { word: words.trim().replace(/^(["'])(.*)\1$/, '$2') } };
  }

  @CallSecurity(SecurityPolicies.SelfOnly)
  private change(path: string, to: Partial<KeptText>): void {
    this.setKeptTexts(this.keptTexts.map((k) => (k.text === path ? { ...k, ...to } : k)));
  }
}
