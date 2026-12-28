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
 * ⭐ Cost: a text costs one read of its head and, for its pages, one of each
 * document its parts are in, once; then nothing from the store until somebody
 * writes one of them. A text that presents another document is read from it on every open —
 * its words are the other's, and an edit there tells nothing here.
 *
 * Not persisted; stood up by `StuffApi.singleton` at its path.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { PartWords, Text, type TextLayout, type TextLine } from '../../../lib/document/Text';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import { Refusal } from '../../../lib/errors';
import { AccessApi } from '../../../api/access';
import { ParcelApi } from '../../../api/parcel';
import { GrammarApi, type NameAnswer } from '../../../api/grammar';

/** How many of a typed name's words are looked for one by one. */
const NAME_WORDS_MAX = 6;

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

export default class TextCatalogue extends DocumentCatalogue<Text | PartWords> {
  /** Texts are read from inside a circle as every catalogue is; each read still asks its readers. */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'text';

  // `#` (CLAUDE.md special case 3): this holds texts whoever is asking may not
  // read; only the doors below, which ask, may reach it.
  static #known = new Map<string, KnownText>();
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
      return;
    }
    for (const path of paths) {
      for (let at = path; at !== ''; at = at.slice(0, at.lastIndexOf('/'))) TextCatalogue.#known.delete(at);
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
   * `keywords` its author gave it — ranked by the one naming rule. A
   * text can be named once its place is open to everyone, and never before:
   * its writer finds their own draft by its path.
   */
  public override async named(typed: string): Promise<NameAnswer<{ path: string; value: Text }>> {
    const phrase = GrammarApi.withoutArticle(typed.trim().toLowerCase());
    const found = new Map((await this.published('word', phrase)).map((p) => [p.text.path, p]));
    if (found.size === 0) {
      for (const word of phrase.split(/\s+/).slice(0, NAME_WORDS_MAX)) {
        for (const p of await this.published('word', word)) found.set(p.text.path, p);
      }
    }
    return GrammarApi.nameAmong(
      typed,
      [...found.values()].map(({ text, keywords }) => ({ value: { path: text.path, value: text }, keywords, title: text.title })),
    );
  }

  /** The published texts that translate the one at `path`, in path order. */
  public async translationsOf(path: string): Promise<Text[]> {
    return (await this.published('translates', path)).map((p) => p.text);
  }

  /**
   * The texts whose card carries `value` under `key`, with the words each
   * answers to, that anybody may find: the path's readers are everyone, and
   * its land is published. ⚠ Not capped at the store: a cap there would count
   * private drafts, so a handful of them under one word would hide a published
   * text that answers to it.
   */
  private async published(key: string, value: string): Promise<Array<{ text: Text; keywords: string[] }>> {
    if (value === '') return [];
    const { DocumentApi } = await import('../../../api/document');
    const kind = DocumentApi.kinds().byName(this.kind);
    const out: Array<{ text: Text; keywords: string[] }> = [];
    for (const doc of await DocumentApi.findByKey(this.kind, key, { eq: value })) {
      const path = doc.getPath();
      if (!ParcelApi.isPathPublished(path) || (await AccessApi.readersOf(path)).mode !== 'public') continue;
      const text = this.parse(doc.getData(), path);
      if (text instanceof Text) out.push({ text, keywords: kind?.keywordsOf(path, doc.getData()) ?? [] });
    }
    return out.sort((a, b) => a.text.path.localeCompare(b.text.path));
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
      const source = await DocumentApi.read(text.presents.path);
      return source === null ? null : { ...known, text: text.presenting(source.getData()) };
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
