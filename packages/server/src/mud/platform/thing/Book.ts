/**
 * Book — leaves between boards, joined at a spine: a notebook somebody writes in, a printed book —
 * a town directory on a counter, a scripture on a shelf.
 *
 * ⭐⭐ **A book is its leaves, and a leaf is a sheet still bound.** It is an
 * assembly (`Assembled`): the assembly record carries the physical SET — the
 * leaves' paper, its grade and wear, the boards, the spine joint. What the
 * leaves SAY is either handwriting — passages, each with the hand that wrote
 * it — or the one edition the whole book was printed from. ⭐ So the book
 * keeps a record only of the leaves that differ from a clean one: written on,
 * or torn out. A thousand-page book with one page gone keeps one record.
 *
 * - **Writing in a book is writing on a leaf** — the same ink, size and room
 *   rules as a sheet. ⭐ Anyone holding it can write (lend someone your
 *   notebook and they can scribble in it); the book is still a chattel with
 *   an owner, and **every passage records whose hand wrote it** — evidence
 *   a reader sees as they know the writer (*your hand*, *Hester's hand*,
 *   *a hand you do not know*), the device mark's rule.
 * - **A printed book** reads its edition with no title check (whoever
 *   holds the book reads it). A row authors one by naming a `text:`, which is
 *   printed as it stands when the book is made, or an `edition:` already
 *   frozen. Either way the book never changes after.
 * - **Tearing a page out** takes that leaf out whole: a loose `Sheet` with
 *   the same passages and hands (or the same edition page), which says it
 *   was torn from this book — and which is still the book's OWNER's paper
 *   (made from the book), whoever tore it. A stub is left at the spine, and
 *   a look at the book says which pages are gone. ⭐ A book somebody keeps on
 *   a shelf for its readers does not lose pages to them.
 * - **Reading** opens it where a place is named, by the printed text's own
 *   parts or by page. ⭐ The copy lies open where anybody last turned to, and
 *   a look says where; each reader keeps the page THEY opened, so nobody's
 *   turning moves anybody else's.
 *
 * (A LEDGER — a live book of a business's own papers — is `RegisterBook`,
 * fixed in place; it holds no leaves of its own.)
 *
 * ⚠ Binding sheets into a book (`fit`) is deferred: carrying each sheet's
 * words into its leaf needs a raise-arm hook master does not have. A book is
 * sold made, its leaves blank, or authored bound to an edition.
 */

import Good from '../../lib/stuff/Good';
import { MarkedMixin, type Passage } from '../../lib/description/Marked';
import type { ReadAsk, ReadDone, ReadRefusal } from '../../lib/description/Readable';
import { Text, TextLayout, type TextPage, type TextTurn } from '../../lib/document/Text';
import type { EditionData } from '../../lib/document/Edition';
import Place from '../../lib/stuff/Place';
import { AssembledMixin } from '../../lib/craft/Assembled';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { DurableMixin } from '../../lib/material/Durable';
import { ReservedMixin } from '../../lib/reserve/Reserved';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { CombustibleMixin } from '../../lib/fire/Combustible';
import { TearableMixin, type TearOutcome } from '../../lib/material/Tearable';
import type { FieldMeta } from '../../lib/mixin';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { MarkupAugmenter } from '../../api/mml';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import { DocumentApi } from '../../api/document';
import { CultureApi } from '../../api/culture';
import TextCatalogue from '../idea/catalogue/TextCatalogue';
import Sheet from './Sheet';

/** Where a loose leaf comes from when a page is torn out. */
const LEAF_TEMPLATE = '/platform/thing/sheet';

/** What serves the texts a book is a copy of. */
const TEXT_CATALOGUE = '/platform/idea/catalogue/TextCatalogue';

/** What writing in a book did, in words. */
export type PageOutcome = { ok: true; line: string } | { ok: false; reason: string; line: string };

export type { Passage } from '../../lib/description/Marked';

/** ⭐ A leaf that is not a clean one: written on, or torn out. Persists with the book. */
export interface Leaf {
  passages?: Passage[];
  /** Torn out — a stub at the spine. */
  torn?: true;
}

/** Where a book is open: a turn of what it was printed from (a notebook turns a page at a time), and the page. */
interface OpenAt {
  turn: number;
  page: number;
}

/** What it was printed from, read once: an edition never changes. */
interface Printed {
  layout: TextLayout;
  /** Each turn as plain writing. */
  pages: readonly string[];
  language: string;
  teaches: NonNullable<EditionData['teaches']>;
}

/** A look at a book says where it lies open, and which pages are gone. */
const bookAugmenter: MarkupAugmenter = (text, host, _viewer, opts) => {
  if (opts?.filter || !(host instanceof Book)) return text;
  const lines: string[] = [];
  const open = host.getOpenPlace();
  if (open !== '') lines.push(`It lies open at ${open}.`);
  const gone = host.getMissing();
  if (gone.length > 0) {
    const pages = gone.length === 1 ? `Page ${gone[0]} has` : `Pages ${listOf(gone)} have`;
    lines.push(`${pages} been torn out of it; ${gone.length === 1 ? 'a stub is' : 'stubs are'} left at the spine.`);
  }
  if (lines.length === 0) return text;
  return [...(text && text.length > 0 ? [text] : []), lines.join(' ')].join('\n\n');
};

/** `3`, `3 and 37`, `3, 9 and 37`. */
function listOf(ns: readonly number[]): string {
  if (ns.length <= 1) return ns.join('');
  return `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`;
}

// mixin-order: diverges -- keeps the order its look reads in: in the
// canonical order its description lines (markupAugmenters, folded inner to
// outer) would come Durable, Assembled, Marked, Thermal rather than Marked,
// Durable, Assembled, Thermal. The tree has no one order for those lines yet;
// choosing one is the owner's.
const BookBase = TearableMixin(
  CombustibleMixin(ThermalMixin(ReservedMixin(AssembledMixin(CraftedMixin(DurableMixin(MarkedMixin(Good))))))),
);

export default class Book extends BookBase {
  static fieldMeta: FieldMeta = {
    pageCount: { persistent: true, authorable: true },
    roomPerPage: { persistent: true, authorable: true },
    sizedLeaves: { persistent: true, authorable: true },
    // Authorable: a row may ship a book with pages already gone.
    leaves: { persistent: true, authorable: true },
    boundEdition: { persistent: true },
    openAt: { persistent: true },
    // ⭐ A printed book on a row: the text it is a copy of, printed at mint —
    // or an edition frozen already, of a thing that is no text (a forme's).
    text: { authorable: true, seed: true },
    edition: { authorable: true, seed: true },
  };

  static markupAugmenters: MarkupAugmenter[] = [bookAugmenter];

  /** How many leaves it was bound with. */
  public pageCount = 16;
  /** Characters a leaf takes. */
  public roomPerPage = 600;
  /** Whether its leaves were sized (an unsized leaf drinks the ink). */
  public sizedLeaves = true;
  /** ⭐ The leaves that differ from a clean one, by page (1-based). */
  public leaves: Record<number, Leaf> = {};
  /** The edition it was printed from; `''` = a notebook. */
  public boundEdition = '';
  /** Where the copy lies open, and how a look says so; null until somebody opens it. */
  public openAt: (OpenAt & { said: string }) | null = null;
  /** The text a row names (the seed's value; `boundEdition` is the record). */
  public text = '';
  /** The edition a row names (likewise). */
  public edition = '';

  /** Where each reader has THIS copy open. A restart forgets it, and they find it where it lies. */
  private _openFor = new Map<string, OpenAt>();
  private _printed: { edition: string; read: Printed } | null = null;

  public getPageCount(): number {
    return Math.max(1, Math.floor(this.pageCount || 1));
  }

  public getOpenPage(): number {
    return this.openAt?.page ?? 1;
  }

  /** Where it lies open, in words (*The Judges 7*); empty when nobody has opened it. */
  public getOpenPlace(): string {
    return this.openAt?.said ?? '';
  }

  /** The edition it was printed from; `''` for a notebook. */
  public getBoundEdition(): string {
    return this.boundEdition;
  }

  /** Pages torn out (1-based). */
  public getMissing(): number[] {
    return Object.keys(this.leaves).map(Number).filter((n) => this.leaves[n]!.torn === true).sort((a, b) => a - b);
  }

  /** The handwriting on a page, a copy. */
  public getPassages(page: number): Passage[] {
    return (this.leaves[page]?.passages ?? []).map((p) => ({ ...p }));
  }

  private isTorn(page: number): boolean {
    return this.leaves[page]?.torn === true;
  }

  /** Bind it to the edition it is a copy of, `pages` long. */
  private bindTo(edition: string, pages: number): void {
    this.boundEdition = edition;
    this.pageCount = Math.max(1, Math.floor(pages));
  }

  /**
   * ⭐ Seed (mint only): a row that names a text is a copy of it, printed as
   * the text stands now. A row naming one that is not there is an authoring
   * error, said loudly.
   */
  public async seedText(value: unknown): Promise<void> {
    if (typeof value !== 'string' || value === '') return;
    const texts = StuffApi.singletonSync(TEXT_CATALOGUE, () => new TextCatalogue());
    const layout = await texts.layoutOf(value);
    if (layout === null) {
      throw new Error(`Book ${(this as unknown as Stuff).getTemplatePath()}: there is no text '${value}' to print`);
    }
    this.text = value;
    const edition = await DocumentApi.freezeEdition({
      source: value,
      title: layout.text.title,
      ...layout.frozen(),
      ...(layout.text.language !== null ? { language: layout.text.language } : {}),
    });
    this.bindTo(edition, layout.total);
  }

  /** ⭐ Seed (mint only): a row that names an edition is a copy of that. */
  public async seedEdition(value: unknown): Promise<void> {
    if (typeof value !== 'string' || value === '') return;
    this.edition = value;
    this.bindTo(value, (await this.readEdition(value)).layout.total);
  }

  /** What it was printed from, or null for a notebook. */
  private async printed(): Promise<Printed | null> {
    if (this.boundEdition === '') return null;
    if (this._printed?.edition !== this.boundEdition) {
      this._printed = { edition: this.boundEdition, read: await this.readEdition(this.boundEdition) };
    }
    return this._printed.read;
  }

  private async readEdition(path: string): Promise<Printed> {
    const doc = await DocumentApi.read(path);
    const data = doc === null ? null : (doc.getData() as unknown as EditionData);
    if (data === null || !Array.isArray(data.pages) || data.pages.length === 0) {
      throw new Error(`Book ${(this as unknown as Stuff).getTemplatePath()}: edition '${path}' has no pages to bind`);
    }
    // An edition of anything but a text has no map: its pages are its turns.
    const turns = data.turns ?? data.pages.map((text, i): TextTurn => ({
      at: '', label: '', page: i + 1, span: 1, state: 'written', numbered: false, lines: [{ id: String(i + 1), text }],
    }));
    return {
      layout: new TextLayout(new Text(data.head ?? { title: data.title }, path), turns),
      pages: data.pages,
      language: data.language ?? '',
      teaches: data.teaches ?? [],
    };
  }

  // ---------- where it is open ----------

  /** Where `reader` has this copy open: the page they opened, else where it lies. */
  private openFor(reader: Stuff): OpenAt {
    const own = this._openFor.get(this.readerKey(reader)) ?? this.openAt;
    return own === null ? { turn: 0, page: 1 } : { turn: own.turn, page: own.page };
  }

  private readerKey(reader: Stuff): string {
    return reader.getIdentityPath() || reader.stuffId;
  }

  /** `reader` turns the copy to `at`: it is their place, and where the copy lies. */
  private layOpen(reader: Stuff, at: OpenAt, printed: Printed | null): void {
    this._openFor.set(this.readerKey(reader), at);
    const turn = printed?.layout.turns[at.turn];
    // A part's title is a word of the text: in a tongue of its own, only the page is said.
    const part = turn === undefined || printed!.language !== '' ? '' : printed!.layout.text.citeOf(turn.at);
    this.openAt = { ...at, said: part === '' ? `page ${at.page.toLocaleString('en-US')}` : part };
  }

  /** Open it at a page, or say why not. */
  public async openTo(page: number, by: Stuff): Promise<PageOutcome> {
    const printed = await this.printed();
    const n = Math.floor(page);
    const turn = printed === null ? (n >= 1 && n <= this.getPageCount() ? n - 1 : null) : printed.layout.turnAtPage(n);
    if (turn === null) {
      const line = `${(this as unknown as Stuff).getPresentation()} has ${this.getPageCount().toLocaleString('en-US')} pages.`;
      return { ok: false, reason: 'no-such-page', line };
    }
    this.layOpen(by, { turn, page: n }, printed);
    return { ok: true, line: '' };
  }

  /** Where `ask` sends `reader`, from where they are — or why it names no place here. */
  private placeAsked(reader: Stuff, ask: ReadAsk, printed: Printed | null, closed: boolean): { ok: true; at: OpenAt } | ReadRefusal {
    const at = this.openFor(reader);
    if (ask.turn !== undefined) {
      const turn = at.turn + (ask.turn === 'next' ? 1 : -1);
      if (turn < 0) return { ok: false, reason: 'first-page' };
      if (turn >= (printed?.layout.turns.length ?? this.getPageCount())) return { ok: false, reason: 'last-page' };
      return { ok: true, at: { turn, page: printed?.layout.turns[turn]!.page ?? turn + 1 } };
    }
    if (ask.place === undefined) return { ok: true, at };
    const words = ask.place.trim();
    // A notebook has pages and nothing else to call them by.
    const layout = printed?.layout ?? new TextLayout(
      new Text({ title: this.titleWords() }, '/notebook'),
      Array.from({ length: this.getPageCount() }, (_, i): TextTurn => ({ at: '', label: '', page: i + 1, span: 1, state: 'written' })),
    );
    const found = layout.placeNamed(words);
    if (found.ok) {
      const typed = /^page\s+(\d+)$/i.exec(words);
      return { ok: true, at: { turn: found.turn, page: typed === null ? layout.turns[found.turn]!.page : Number(typed[1]) } };
    }
    // How many chapters a part has would name the part, which is a word of the text.
    if (closed && found.reason === 'part-past-end' && found.facts.part !== layout.text.title) {
      return { ok: false, reason: 'not-in-text', facts: { typed: words, title: layout.text.named() } };
    }
    return found;
  }

  /** A notebook, as a page's heading calls it (*A notebook*). */
  private titleWords(): string {
    const words = (this as unknown as Stuff).presentationPhrase().indefinite();
    return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
  }

  // ---------- reading ----------

  /** @hook The words `viewer` has it open at, plain (the hands are `readFor`'s). */
  public override async refreshMarks(viewer: Stuff): Promise<void> {
    const printed = await this.printed();
    await this.setMarkLanguage(printed?.language ?? '');
    const { turn, page } = this.openFor(viewer);
    const total = this.getPageCount();
    if (this.isTorn(page) && printed?.layout.turns[turn]?.state !== 'missing') {
      return this.setMarkText(`Page ${page} of ${total} has been torn out; a stub of it is left at the spine.`);
    }
    const words = printed === null
      ? this.getPassages(page).map((p) => p.text).join(' / ')
      : (printed.pages[turn] ?? '');
    this.setMarkText(words.trim() === '' ? '' : `Page ${page} of ${total}: ${words}`);
  }

  /** @hook The open page as this reader reads it: each hand named as they know its writer. */
  public override textFor(viewer: Stuff): string {
    const shown = this.getMarkText();
    const { page } = this.openFor(viewer);
    const passages = this.getPassages(page);
    if (shown !== this.markText || passages.length === 0) return shown;
    return `Page ${page} of ${this.getPageCount()}: ${this.passagesFor(viewer, passages)}`;
  }

  /**
   * @hook ⭐ A book is read a page at a time, at the place asked for: a place by
   * its words, the next turn or the one before, or where this reader has it
   * open. A read refused (the dark, an unknown script) turns nothing.
   *
   * ⭐ In a language the reader does not know, the title and the pages answer
   * and the words do not.
   */
  public override async readFor(viewer: Stuff, ask: ReadAsk = {}): Promise<ReadDone | ReadRefusal> {
    if (ask.find !== undefined) return { ok: false, reason: 'paper-has-no-search' };
    const printed = await this.printed();
    const closed = await CultureApi.languages().closedTo(viewer, printed?.language ?? '');
    const asked = this.placeAsked(viewer, ask, printed, closed !== null);
    if (!asked.ok) return asked;
    const { at } = asked;

    // The perceiving, and what the page teaches, are of the page asked for.
    const key = this.readerKey(viewer);
    const before = this._openFor.get(key);
    this._openFor.set(key, at);
    const read = await super.readFor(viewer);
    const made = read.ok ? read.facts : null;
    if ((!read.ok && read.reason !== 'language-closed') || made?.kind === 'device') {
      if (before === undefined) this._openFor.delete(key);
      else this._openFor.set(key, before);
      return read;
    }
    const turned = ask.place !== undefined || ask.turn !== undefined;
    if (turned || (this.openAt === null && ask.contents !== true)) this.layOpen(viewer, at, printed);
    // The ink ran, or it burnt: what the reading fails at, it fails at whole.
    if (made?.kind === 'marks' && this.getMarkText() !== this.markText) return read;

    if (ask.contents === true && closed === null) {
      const entries = printed?.layout.contents() ?? [];
      const title = printed?.layout.text.title ?? this.titleWords();
      return { ok: true, facts: { kind: 'contents', title, pages: this.getPageCount(), entries } };
    }
    const page = printed === null
      ? this.writtenPage(viewer, at.page)
      : printed.layout.pageAt(at.turn, {
          page: at.page,
          torn: printed.layout.turns[at.turn]!.state !== 'missing' && this.isTorn(at.page),
          closed: closed?.inWords() ?? null,
        });
    const { device, taught } = made?.kind === 'marks' ? made : { device: null, taught: null };
    return { ok: true, facts: { kind: 'page', page, device, taught } };
  }

  /** A notebook's page as this reader reads it: each hand named as they know its writer. */
  private writtenPage(viewer: Stuff, page: number): TextPage {
    const passages = this.getPassages(page);
    return {
      title: this.titleWords(), label: '', page, pages: this.getPageCount(),
      body: this.isTorn(page)
        ? { kind: 'torn' }
        : passages.length === 0 ? { kind: 'blank' } : { kind: 'hands', text: this.passagesFor(viewer, passages) },
    };
  }

  /**
   * @hook A PRINTED page tells the reader of what its edition names
   * (*known-of* — recognition, the recipes slate § 4). A handwritten page
   * teaches nothing by being read: what a notebook holds as a recipe is the
   * recipes build's (a cook's own recipe, consulted when they craft it), never
   * a guess at the words on the page.
   */
  public override async teach(reader: Stuff): Promise<string | null> {
    const printed = await this.printed();
    if (printed === null || this.isTorn(this.openFor(reader).page)) return null;
    return this.teachRecipes(reader, printed.teaches);
  }

  /** Nothing is written on a book's cover — write on a page. */
  public override writeOn(
    _by: Stuff,
    _words: string,
    _medium?: Stuff,
  ): { ok: true; line: string } | { ok: false; reason: string; line: string } {
    return { ok: false, reason: 'which-page', line: 'Write on a page of it: `write <words> on <book> page <n>`.' };
  }

  /** @hook ⭐ A book is written on a page — the one named, else the open one. */
  public override async inscribe(
    by: Stuff,
    words: string,
    opts?: { page?: number; medium?: Stuff },
  ): Promise<PageOutcome> {
    return this.writePage(by, words, opts?.page ?? this.openFor(by).page, opts?.medium);
  }

  /**
   * ⭐ Write on a page: whoever holds the book writes on the leaf, in
   * their own hand. A printed or torn leaf takes no writing.
   */
  public async writePage(by: Stuff, words: string, page: number, medium?: Stuff): Promise<PageOutcome> {
    const self = this as unknown as Stuff;
    const text = words.trim();
    if (text === '') return { ok: false, reason: 'nothing-to-write', line: 'Write what?' };
    const opened = await this.openTo(page, by);
    if (!opened.ok) return opened;
    const at = Math.floor(page);
    if (this.isTorn(at)) return { ok: false, reason: 'torn-out', line: `Page ${at} has been torn out of ${self.getPresentation()}.` };
    if (this.boundEdition !== '') return { ok: false, reason: 'printed', line: `Page ${at} is printed; there is no room on it to write.` };
    if (!(MixinApi.isContainable(self) && self.getContainer() === by)) {
      return { ok: false, reason: 'not-holding', line: `You need ${self.getPresentation()} in your hand to write in it.` };
    }
    const ink = this.inkInHand(by, medium);
    if (ink === null) return { ok: false, reason: 'no-ink', line: 'You have nothing to write with — paper takes ink, and you hold none.' };
    if (!this.sizedLeaves) {
      return { ok: false, reason: 'bleeds', line: `The ink runs into the page in a feathered blot — the leaves of ${self.getPresentation()} are unsized.` };
    }
    const passages = this.getPassages(at);
    const used = passages.reduce((n, p) => n + p.text.length + 3, 0);
    if (used + text.length > this.roomPerPage) {
      return { ok: false, reason: 'full', line: `There is no room left on page ${at} for that.` };
    }
    this.leaves = { ...this.leaves, [at]: { passages: [...passages, { text, hand: by.getIdentityPath() ?? '' }] } };
    this.spendInk(ink, text.length);
    return { ok: true, line: `You write "${text}" on page ${at} of ${self.getPresentation()}.` };
  }

  /**
   * ⭐ Tear page `n` out: the leaf, whole, as a loose sheet — its passages
   * and hands, or its edition page — that says what it was torn from and is
   * still the book's owner's paper. A stub is left at the spine.
   */
  public override async tear(by: Stuff, page?: number): Promise<TearOutcome> {
    const self = this as unknown as Stuff;
    if (page === undefined) {
      return { ok: false, reason: 'which-page', line: `Tear which page out of ${self.getPresentation()}? (\`tear <book> page <n>\`)` };
    }
    const keeper = await this.keptFrom(by);
    if (keeper !== null) return { ok: false, reason: 'kept-copy', facts: { place: keeper } };
    const opened = await this.openTo(page, by);
    if (!opened.ok) return opened;
    const at = Math.floor(page);
    if (this.isTorn(at)) return { ok: false, reason: 'torn-out', line: `Page ${at} is already gone.` };
    const from = self.getPresentation();
    // ⭐ Made FROM the book: the page is whoever's the book is, not the tearer's.
    const loose = await StuffApi.clone<Sheet>(LEAF_TEMPLATE, undefined, { madeFrom: self });
    loose.setTornFrom(from);
    loose.sized = this.sizedLeaves;
    const printed = await this.printed();
    if (printed !== null) {
      const { turn } = this.openFor(by);
      // An edition's blank pages are not among those a sheet reads it by, and
      // a blank page torn out is a blank sheet.
      const sheets = printed.pages.slice(0, turn).filter((p) => p.trim() !== '').length;
      if ((printed.pages[turn] ?? '').trim() !== '') loose.bindTo(this.boundEdition, sheets);
    } else {
      const passages = this.getPassages(at);
      const used = passages.reduce((n, p) => n + p.text.length + 3, 0);
      loose.takePassages(passages, this.roomPerPage - used);
    }
    this.leaves = { ...this.leaves, [at]: { torn: true } };
    // ⭐ A page torn out is in the hand that tore it (a book chained to a
    // counter included); with no hand to take it, it falls where the book is.
    const where = MixinApi.isContainer(by) ? by : MixinApi.isContainable(self) ? self.getContainer() : null;
    if (where !== null && MixinApi.isContainer(where)) {
      ContainmentApi.move(loose, where);
    }
    return { ok: true, line: `You tear page ${at} out of ${from}.`, made: [loose as unknown as Stuff] };
  }

  /**
   * The place that keeps this copy from `by`, in words — or null when they may
   * tear it. ⭐ Kept: it stands in something that keeps what is put in it (a
   * bookshelf, a chest), neither it nor what it stands in is carried by them,
   * and the book is not theirs. A book lying in a room, or chained to a
   * counter, is kept by nothing, and tears.
   */
  private async keptFrom(by: Stuff): Promise<string | null> {
    const self = this as unknown as Stuff;
    const holder = MixinApi.isContainable(self) ? self.getContainer() : null;
    if (holder === null || holder instanceof Place || holder.isAgent() || !MixinApi.isContainer(holder) || !holder.isKept()) {
      return null;
    }
    let where: Stuff | null = holder;
    while (where !== null && !(where instanceof Place)) {
      if (where === by) return null;
      where = MixinApi.isContainable(where) ? where.getContainer() : null;
    }
    const owner = await this.chattelOwner();
    if (owner?.kind === 'player' && owner.templatePath === by.getIdentityPath()) return null;
    return (where ?? holder).presentationPhrase().definite();
  }
}
