/**
 * TextCatalogue — the singleton that serves the `text` documents: a text's
 * head and the documents its written parts are in, read together as one
 * {@link Text}. What a text IS: `lib/document/Text.ts`.
 *
 * ⭐⭐ **It is the one catalogue whose documents are private until their path
 * is opened** (`catalogued … readers: path`): anybody may write a text at
 * home, and nobody else reads it there. So what it remembers is remembered for
 * the game and answered per READER — {@link open} and {@link layoutOf} ask
 * the path's readers on every call, before the memory answers. The memory the
 * family shares ({@link DocumentCatalogue.peek}, `need`, `resident`) asks
 * nobody, so a text is never put there ({@link remember}); every inherited
 * read goes to the store, which asks.
 *
 * ⭐ A part with readers of its own — a chapter somebody is still writing in
 * private — is read as a part with no words yet by whoever may not read it.
 *
 * ⭐ **One text that cannot be read breaks nothing for the rest.** What it points
 * at is checked when it is saved ({@link checkPointers}) and may go away after:
 * its language, or the document it presents. Every read of more than one passes it
 * over as it does one nobody published ({@link sound}), and says so to its keeper.
 *
 * ⭐ Cost: a text costs one read of its head and, for its pages, one of each
 * document its parts are in, once; then nothing from the store until somebody
 * writes one of them. A text that presents another document is read from it on every open —
 * its words are the other's, and an edit there tells nothing here.
 *
 * Not persisted; stood up by `StuffApi.singleton` at its path.
 */

import { DocumentCatalogue, type FindsDocuments } from '../../../lib/document/DocumentCatalogue';
import { LISTED_MAX, PartWords, Text, type TextLayout, type TextLine } from '../../../lib/document/Text';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import type { DocumentKeyValue } from '../../../lib/document/DocumentKind';
import type { Language } from '../../../lib/culture/Language';
import { Refusal, Unavailable } from '../../../lib/errors';
import { AccessApi } from '../../../api/access';
import { CultureApi } from '../../../api/culture';
import { DiagnosticApi } from '../../../api/diagnostics';
import { ParcelApi } from '../../../api/parcel';
import { GrammarApi, type NameAnswer, type NameEntry } from '../../../api/grammar';

/** How many of a typed name's words are looked for one by one. */
const NAME_WORDS_MAX = 6;

/** What a search reads of a card: the words a text answers to, and those of its title, author and subjects. */
const SEARCHED = ['word', 'title', 'author', 'subject'] as const;

/** A published text as a search lists it. */
export interface TextFound {
  title: string;
  genre: string;
  pages: number;
}

/** One place a published text tells a trope, for a page anybody may read. */
export interface TextTelling {
  /** The text's title, as it stands inside a sentence. */
  title: string;
  /** How the place is cited (*Judges 7*); empty for a text that is one piece. */
  place: string;
  /** The command that opens it. */
  open: string;
}

/** One published text, and the card it was found by. */
interface Published {
  text: Text;
  card: Record<string, DocumentKeyValue>;
}

/** One text as it was last read. */
interface KnownText {
  text: Text;
  /**
   * The lines of the parts that are documents of their own, by the part's
   * place; none for a part whose document is not written yet. A part missing
   * here has not been read: whoever read the text could not read that part.
   */
  words: Map<string, readonly TextLine[]>;
  /** The text laid out with every part's words. */
  layout: TextLayout | null;
}

/** The words a card holds under `key`. */
function wordsOn(card: Record<string, DocumentKeyValue>, key: string): string[] {
  const held = card[key];
  return (Array.isArray(held) ? held : [held]).filter((w): w is string => typeof w === 'string');
}

export default class TextCatalogue extends DocumentCatalogue<Text | PartWords> {
  /** Texts are read from inside a circle as every catalogue is; each read still asks its readers. */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'text';

  // `#` (CLAUDE.md special case 3): this holds texts whoever is asking may not
  // read; only the doors below, which ask, may reach it.
  static #known = new Map<string, KnownText>();
  /** Why each published text that does not read does not, as its keeper was told; an edit forgets it. */
  static #unsound = new Map<string, string>();
  /** Counts the edits heard, so a read one of them overtook is not remembered. */
  static #edits = 0;

  /**
   * Read one `text` document: a head has a title, and a part holds its lines
   * and nothing else. ⚠ A part cannot see from here whether a head stands
   * above it: `lint:texts` finds a shipped one with none, and one saved in the
   * game belongs to no text until its head names it.
   */
  public parse(data: Record<string, unknown>, path: string): Text | PartWords {
    return data.title === undefined && data.lines !== undefined ? new PartWords(data, path) : new Text(data, path);
  }

  /** ⭐ A text is in a language there is, and presents a document its own mapping reads. */
  public async checkPointers(data: Record<string, unknown>, path: string, find: FindsDocuments): Promise<void> {
    const text = this.parse(data, path);
    if (!(text instanceof Text)) return;
    if (text.language !== null && (await find(text.language))?.kind !== 'language') {
      throw new Error(`text '${path}': language '${text.language}' is no language`);
    }
    if (text.presents === null) return;
    const source = await find(text.presents.path);
    if (source === null) throw new Error(`text '${path}': it presents '${text.presents.path}', which is not there to be read`);
    text.presenting(source.data);
  }

  /** ⛔ Nothing is kept in the family's memory, which answers whoever asks. */
  public override remember(_path: string, value: Text | PartWords): Text | PartWords {
    return value;
  }

  /** An edit's go-live: the text at a path, and the text a part of which is there. */
  public override forget(paths?: readonly string[]): void {
    super.forget(paths);
    TextCatalogue.#edits += 1;
    if (paths === undefined) {
      TextCatalogue.#known.clear();
      TextCatalogue.#unsound.clear();
      return;
    }
    for (const path of paths) {
      for (let at = path; at !== ''; at = at.slice(0, at.lastIndexOf('/'))) {
        TextCatalogue.#known.delete(at);
        TextCatalogue.#unsound.delete(at);
      }
    }
  }

  /**
   * ⭐ The text at `path`, for whoever is acting; null when no text is there.
   * Refused (`document-read-denied`) when they may not read the path — or,
   * for one that presents another document, when they may not read that.
   */
  public async open(path: string): Promise<Text | null> {
    return (await this.known(path))?.text ?? null;
  }

  /**
   * ⭐ The text at `path` laid into pages, for whoever is acting. Refused as
   * {@link open} is; a part they may not read has no words in it.
   */
  public async layoutOf(path: string): Promise<TextLayout | null> {
    const known = await this.known(path);
    if (known === null) return null;
    const own = known.text.ownDocuments();
    const theirs = [];
    for (const part of own) if (await AccessApi.mayRead(part.path)) theirs.push(part);
    // ⚠ Each by its own path, never the folder: a text's printed copies are
    // filed under it (`editions/`), every one with all of its words.
    const unread = theirs.filter((part) => !known.words.has(part.at));
    if (unread.length > 0) {
      const { DocumentApi } = await import('../../../api/document');
      const docs = await Promise.all(unread.map((part) => DocumentApi.read(part.path)));
      unread.forEach((part, i) => known.words.set(part.at, this.linesIn(docs[i]!)));
    }
    if (theirs.length < own.length) {
      return known.text.layoutOver(new Map(theirs.map((part) => [part.at, known.words.get(part.at)!])));
    }
    known.layout ??= known.text.layoutOver(known.words);
    return known.layout;
  }

  /**
   * ⭐ The published text a person's words name — by its title or one of the
   * `keywords` its author gave it — ranked by the one naming rule, a tie
   * settled as {@link among} says. A
   * text can be named once its place is open to everyone, and never before:
   * its writer finds their own draft by its path.
   */
  public override async named(typed: string): Promise<NameAnswer<{ path: string; value: Text }>> {
    const phrase = GrammarApi.withoutArticle(typed.trim().toLowerCase().replace(/^(["'])(.*)\1$/, '$2'));
    const found = new Map<string, Published>((await this.published('word', phrase)).map((p) => [p.text.path, p]));
    if (found.size === 0) {
      for (const word of phrase.split(/\s+/).slice(0, NAME_WORDS_MAX)) {
        for (const p of await this.published('word', word)) found.set(p.text.path, p);
      }
    }
    return this.among(
      typed,
      [...found.values()].map(({ text, card }) => ({ value: { path: text.path, value: text }, path: text.path, keywords: wordsOn(card, 'word'), title: text.title })),
    );
  }

  /**
   * ⭐⭐ The one of `texts` some words name. Anybody may give a text at home the
   * name of a book everybody reads, so of those the words name equally, the ones in
   * no home or studio are meant; two of the same standing are a tie still.
   */
  public among<T>(typed: string, texts: ReadonlyArray<NameEntry<T> & { path: string }>): NameAnswer<T> {
    const answer = GrammarApi.nameAmong(typed, texts.map((entry) => ({ ...entry, value: entry })));
    if (answer.kind === 'none') return answer;
    if (answer.kind === 'one') return { kind: 'one', one: answer.one.value };
    const shared = answer.tie.filter((entry) => !this.isPersonal(entry.path));
    const meant = shared.length > 0 ? shared : answer.tie;
    if (meant.length === 1) return { kind: 'one', one: meant[0]!.value };
    return { kind: 'tie', tie: meant.map((entry) => entry.value), titles: meant.map((entry) => entry.title) };
  }

  /**
   * ⭐ The published texts that every word typed finds, by title, author or
   * subject, by title. Only the longest word is asked of the store: the others
   * are looked for on the cards it brings back, so a search reads the texts that
   * may answer it and no others. `more` is how many it found beyond those
   * listed; null when that is all of them.
   */
  public async search(asked: string): Promise<{ typed: string; found: TextFound[]; more: number | null }> {
    const typed = asked.trim().replace(/^(["'])(.*)\1$/, '$2');
    const phrase = GrammarApi.withoutArticle(typed.toLowerCase());
    const words = phrase.split(/\s+/).filter((w) => w !== '');
    const longest = [...words].sort((a, b) => b.length - a.length)[0];
    if (longest === undefined) return { typed, found: [], more: null };
    const hits = new Map<string, Text>();
    for (const key of SEARCHED) {
      for (const { text, card } of await this.published(key, longest)) {
        if (words.every((w) => SEARCHED.some((k) => wordsOn(card, k).includes(w)))) hits.set(text.path, text);
      }
      if (words.length > 1) for (const { text } of await this.published(key, phrase)) hits.set(text.path, text);
    }
    const listed = [...hits.values()].sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));
    const found: TextFound[] = [];
    for (const text of listed.slice(0, LISTED_MAX)) {
      const layout = await this.layoutOf(text.path);
      if (layout !== null) found.push({ title: text.title, genre: text.genre, pages: layout.total });
    }
    return { typed, found, more: listed.length > LISTED_MAX ? listed.length - LISTED_MAX : null };
  }

  /** The words a text answers to, as its card has them. */
  public async wordsFor(text: Text): Promise<string[]> {
    const { DocumentApi } = await import('../../../api/document');
    return DocumentApi.kinds().byName(this.kind)?.keywordsOf(text.path, { title: text.title, keywords: [...text.keywords] }) ?? [];
  }

  /**
   * ⭐ Where the published texts tell a trope, by its word: how each place is
   * cited, and what is typed to open it. The first {@link LISTED_MAX}, and how many
   * `more` there are; null when that is all of them. One read of the
   * card's `tells`; never who keeps them. Whoever asks is not known here, so a
   * text that is not in the common tongue is cited by its page, and the line opens
   * their phone's copy — a page of the wiki does not know what is on the shelf
   * beside them, or how dark it is there — or tells them how to keep one.
   */
  public async telling(trope: string): Promise<{ places: TextTelling[]; more: number | null }> {
    const places: TextTelling[] = [];
    let more = 0;
    for (const { text } of await this.published('tells', trope)) {
      const told = text.tellsAt().filter((t) => t.trope === trope);
      // Counted alone: only a place that is listed is worth looking up.
      if (places.length === LISTED_MAX) {
        more += told.length;
        continue;
      }
      const word = await this.wordFor(text);
      if (word === null) continue;
      const closed = text.language !== null && !(await CultureApi.languages().ensure(text.language)).common;
      const listed = told.slice(0, LISTED_MAX - places.length);
      more += told.length - listed.length;
      for (const { at, line } of listed) {
        const { cite, typed } = await this.cited(text, at, line, closed);
        places.push({ title: text.named(), place: cite, open: `read ${word}${typed === '' ? '' : ` ${typed}`} --phone` });
      }
    }
    return { places, more: more === 0 ? null : more };
  }

  /**
   * How a place in a text is cited, and what is typed after its name to open
   * it. ⛔ Where its language is `closed` to the reader it is a page: a part's
   * name is a word of the text.
   */
  public async cited(text: Text, at: string, line: string | null, closed: boolean): Promise<{ cite: string; typed: string }> {
    if (!closed) return { cite: GrammarApi.withoutArticle(text.citeOf(at, line)), typed: text.typedFor(at, line) };
    const layout = await this.publishedLayout(text.path);
    const page = layout === null ? '' : layout.placeSaid(layout.openAt(at, line), true);
    return { cite: page, typed: page };
  }

  /**
   * The first single word that names this text and no other published one, or its title whole.
   *
   * @nothing every word for it names a text of better standing: nothing typed would open this one.
   */
  private async wordFor(text: Text): Promise<string | null> {
    for (const word of text.keywords) {
      if (/\s/.test(word)) continue;
      const found = await this.named(word);
      if (found.kind === 'one' && found.one.path === text.path) return word;
    }
    const whole = await this.named(`"${text.title}"`);
    return whole.kind === 'one' && whole.one.path !== text.path ? null : `"${text.title}"`;
  }

  /** The published texts that translate the one at `path`, those in a home or a studio last. */
  public async translationsOf(path: string): Promise<Text[]> {
    return (await this.published('translates', path)).map((p) => p.text);
  }

  /**
   * ⭐ The text at `path` in `language`: itself, the one it translates, or
   * another translation of that — of those anybody may find. Null when nobody
   * has put it into that language.
   */
  public async inLanguage(path: string, language: Language): Promise<TextLayout | null> {
    // A text that names no language is in the common tongue.
    const reads = (text: Text | null): boolean => text !== null && (text.language === language.path || (text.language === null && language.common));
    const own = await this.publishedText(path);
    if (reads(own)) return this.layoutOf(path);
    const original = own?.translates ?? path;
    if (original !== path && reads(await this.publishedText(original))) return this.layoutOf(original);
    // Only the one that is in it is laid out, however many there are.
    const other = (await this.translationsOf(original)).find((text) => text.path !== path && reads(text));
    return other === undefined ? null : this.layoutOf(other.path);
  }

  /**
   * ⭐ The text at `path` laid into pages while anybody may find it, or null —
   * it was deleted, taken back, or its place was closed, and none of the three
   * is told from another.
   */
  public async publishedLayout(path: string): Promise<TextLayout | null> {
    return (await this.publishedText(path)) === null ? null : this.layoutOf(path);
  }

  /** The same text's head alone — what is in it and what it tells — which reads none of its parts. */
  public async publishedText(path: string): Promise<Text | null> {
    if (!(await this.isPublished(path))) return null;
    // Outside what is passed over: a token without the reach is told so.
    await this.mustRead(path);
    return this.sound(path, () => this.open(path));
  }

  /**
   * ⭐ The text `read` answers, or null when nobody could read it: its shape is one
   * this game no longer takes, its language is gone, or what it presents is — or is
   * closed to whoever is acting, or no longer as it was mapped. Its keeper is told,
   * once until they edit it, unless it is only that they may not read the source.
   */
  private async sound(path: string, read: () => Promise<Text | PartWords | null>): Promise<Text | null> {
    try {
      const text = await read();
      if (!(text instanceof Text)) return null;
      if (text.language !== null) await CultureApi.languages().ensure(text.language);
      return text;
    } catch (err) {
      if (err instanceof Unavailable) throw err;
      const { message } = err as Error;
      if (!(err instanceof Refusal) && TextCatalogue.#unsound.get(path) !== message) {
        TextCatalogue.#unsound.set(path, message);
        await DiagnosticApi.record({ path, severity: 'error', message: `TextCatalogue: ${message} — nobody is shown it until it is fixed` });
      }
      return null;
    }
  }

  /** `text` with the words of the document it presents, when it presents one; null when that is not there. */
  private async withSource(text: Text): Promise<Text | null> {
    if (text.presents === null) return text;
    const { DocumentApi } = await import('../../../api/document');
    const source = await DocumentApi.read(text.presents.path);
    return source === null ? null : text.presenting(source.getData());
  }

  /** Whether anybody may find what is at `path`: its land is published, and its readers are everyone. */
  private async isPublished(path: string): Promise<boolean> {
    return ParcelApi.isPathPublished(path) && (await AccessApi.readersOf(path)).mode === 'public';
  }

  /**
   * The texts whose card carries `value` under `key`, each with its card, that
   * anybody may find: the path's readers are everyone, and
   * its land is published. Those in a home or a studio come last. ⚠ Not capped at the store: a cap there would count
   * private drafts, so a handful of them under one word would hide a published
   * text that answers to it.
   */
  private async published(key: string, value: string): Promise<Published[]> {
    if (value === '') return [];
    const { DocumentApi } = await import('../../../api/document');
    const out: Published[] = [];
    const edits = TextCatalogue.#edits;
    for (const doc of await DocumentApi.findByKey(this.kind, key, { eq: value })) {
      const path = doc.getPath();
      if (!(await this.isPublished(path))) continue;
      const text = await this.sound(path, async () => {
        // Read off its lines once, however often it is looked for.
        const held = TextCatalogue.#known.get(path)?.text;
        const read = held ?? this.parse(doc.getData(), path);
        if (!(read instanceof Text)) return null;
        if (held === undefined && read.presents === null && edits === TextCatalogue.#edits) TextCatalogue.#known.set(path, { text: read, words: new Map(), layout: null });
        return this.withSource(read);
      });
      if (text !== null) out.push({ text, card: doc.getKeys() });
    }
    return out.sort((a, b) => Number(this.isPersonal(a.text.path)) - Number(this.isPersonal(b.text.path)) || a.text.path.localeCompare(b.text.path));
  }

  /** What is known of the text at `path`, read when it is not — once whoever is acting may read it. */
  private async known(path: string): Promise<KnownText | null> {
    await this.mustRead(path);
    const held = TextCatalogue.#known.get(path);
    if (held !== undefined) return held;
    const { DocumentApi } = await import('../../../api/document');
    const edits = TextCatalogue.#edits;
    const text = this.headIn(await DocumentApi.read(path), path);
    if (text === null) return null;
    const known: KnownText = { text, words: new Map(), layout: null };
    if (text.presents !== null) {
      const presenting = await this.withSource(text);
      return presenting === null ? null : { ...known, text: presenting };
    }
    if (edits === TextCatalogue.#edits) TextCatalogue.#known.set(path, known);
    return known;
  }

  /** Refuse whoever is acting when the path's readers do — a hand, or a token without the reach. */
  private async mustRead(path: string): Promise<void> {
    const refused = AccessApi.agentRefusal('read', path);
    if (refused !== null) throw refused;
    if (!(await AccessApi.mayRead(path))) throw new Refusal('document-read-denied', { path });
  }

  /** The head in a document read at `path`, or null when it holds none. */
  private headIn(doc: StoredDocument | null, path: string): Text | null {
    const text = doc !== null && doc.getKind() === this.kind ? this.parse(doc.getData(), path) : null;
    return text instanceof Text ? text : null;
  }

  /** The lines of a part's document; none when it is not written, or is not a part's. */
  private linesIn(doc: StoredDocument | null): readonly TextLine[] {
    const words = doc !== null && doc.getKind() === this.kind ? this.parse(doc.getData(), doc.getPath()) : null;
    return words instanceof PartWords ? words.lines : [];
  }
}
