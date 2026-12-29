/**
 * Text — what a text IS, whatever it is a copy of: its title and author, the
 * language it is in, how it is divided, and its parts in order, each
 * **written**, **described** or **missing**. The value read from a `text`
 * document (`<root>/texts/<leaf>`).
 *
 * ⭐ **A text is a head, and — for a large one — a document per written part.**
 * The head names every part in order, so what is in a text, what state each
 * part is in and how many pages a described one takes are one read. A part's
 * words are inline in the head (`lines:`) or in the document at
 * `<head>/<the part's ids>` ({@link PartWords}); a pamphlet is one file and a
 * Bible is a tree of them.
 *
 * ⭐ **A part's number never moves.** A part is named by its authored `id`,
 * and a line by its position; a withdrawn line stays as `~`, so every line
 * after it keeps its number. People quote *Judges 7:3*, and a citation is a
 * promise.
 *
 * ⭐ {@link TextLayout} is a text laid into pages. A phone lays the words out
 * as they are now; a paper copy keeps the layout it was printed with
 * ({@link TextLayout.frozen}) — so both answer the same places, in the same
 * grammar ({@link TextLayout.placeNamed}).
 *
 * A malformed shape throws here, naming the field, so neither the installer
 * nor a save stores one. Pure: `lint:texts` reads shipped texts off disk
 * through the same classes.
 */

import { GrammarApi } from '../../api/grammar';

/** How many characters of written lines one page holds. */
const PAGE_ROOM = 1800;

/** The most pages one described part may say it takes. */
const DESCRIBED_PAGES_MAX = 5000;

/** The most parts one described run may cover. */
const RUN_MAX = 500;

/** A part's id: a number (`14`), a numeral (`II`) or a slug (`the-judges`). */
const PART_ID = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

/** An id that is a number, which a label words with its noun (*chapter 14*, *article II*). */
const NUMERAL = /^(?:\d+|[IVXLCDM]+)$/;

/** How many of anything a search lists; the rest are counted. */
export const LISTED_MAX = 20;

/** The folder a text's frozen copies are filed in — no part may take its name. */
const RESERVED_IDS: ReadonlySet<string> = new Set(['editions']);

export type PartState = 'written' | 'described' | 'missing';

/**
 * One line of a part: what it is cited by, and its words (`null` — withdrawn, its
 * number kept). A line break in the words is the author's (verse is set in lines),
 * and every page keeps it.
 */
export interface TextLine {
  id: string;
  text: string | null;
  /**
   * The same words in runs, when its author set some of them apart (`*so*`):
   * what is searched, cited and printed plain is {@link text}, and only a page
   * that can lean its letters reads these. Absent on a line of one voice.
   */
  runs?: ReadonlyArray<{ text: string; em: boolean }>;
}

/** One part of a text, as its head names it. */
export interface TextPart {
  /** The authored id — the last word of {@link at}. */
  id: string;
  /** Its place in the text: the ids down to it, joined by `/`; empty for a text with no parts. */
  at: string;
  /** Its own title, or null when it goes by its number. */
  title: string | null;
  /** What this level is called (*chapter*), or null when the text names no divisions. */
  noun: string | null;
  /** What its lines are called (*verse*), or null when they are not numbered. */
  lineNoun: string | null;
  depth: number;
  state: PartState;
  /** The parts below it, in order; empty for one that holds words. */
  parts: readonly TextPart[];
  /** Its words, when the head holds them; null when they are in a document of their own. */
  lines: readonly TextLine[] | null;
  /** A described part's words about it, and the pages it takes. */
  described: { pages: number; text: string } | null;
  /** The last number a described run covers (`1` through `13`), or null for one part. */
  through: number | null;
  /** What a missing part says of itself. */
  note: string | null;
  /** The situations it tells, each with the line that tells it when one does. */
  tells: ReadonlyArray<{ situation: string; line: string | null }>;
}

/** How a head reads its parts and lines out of another document (`presents:`). */
export interface TextPresents {
  /** The document whose words these are. */
  path: string;
  /** The field listing its parts, and each part's id and title fields. */
  parts: string;
  id: string;
  title: string;
  /** The field of a part listing its lines, and each line's id and text fields. */
  lines: string;
  lineId: string;
  lineText: string;
}

/**
 * One turn of a text: what one page shows — or a described part, one turn
 * however many pages it takes, or a missing one, which takes none.
 */
export interface TextTurn {
  /** The part it shows ({@link TextPart.at}). */
  at: string;
  /** What that part is called (*The Judges, chapter 7*); empty for a text with no parts. */
  label: string;
  /** Its first page. A missing part's is the page after it. */
  page: number;
  /** How many pages it takes — none, for a missing part. */
  span: number;
  state: PartState;
  /** The lines on this page (a written part's). */
  lines?: readonly TextLine[];
  /** Whether a reader sees the lines' numbers. */
  numbered?: boolean;
  /** What a described part, or a missing one, says of itself. */
  about?: string;
}

/** One line of a contents list. */
export interface TextContentsEntry {
  at: string;
  /** The id as its author wrote it (`14`, `II`, `the-judges`). */
  id: string;
  label: string;
  /** What it is called on its own, below the part that holds it (*chapter 14*). */
  name: string;
  /**
   * What a plain list calls it. A described run is one line there, named as the
   * run is (*The Kings, chapters 17 to 18*): it is its first number's, and null
   * on the rest.
   */
  listed: string | null;
  /** What a reader types after the text's name to open it. */
  typed: string;
  title: string | null;
  depth: number;
  state: PartState;
  /** The page it opens at. */
  page: number;
  /** The turn it opens at. */
  turn: number;
}

/** Where a reader is: a turn of a layout, and the line asked for when one was. */
export interface TextPlace {
  ok: true;
  turn: number;
  at: string;
  line: string | null;
}

/** Where a copy is open: a turn, and the page of it — a described part is one turn of several. */
export interface TextOpenAt {
  turn: number;
  page: number;
}

/** Where an ask sends a reader, and the line it named when it named one. */
export type TextMove =
  | { ok: true; at: TextOpenAt; line: string | null }
  | TextPlaceRefusal
  | { ok: false; reason: 'first-page' }
  | { ok: false; reason: 'last-page' };

/** Where some words are in a text. */
export interface TextFindings {
  /** How many places they are in. */
  count: number;
  /** The first {@link LISTED_MAX}: what each is cited by, which opens it, and the words around them. */
  places: Array<{ cite: string; excerpt: string }>;
  /** How many there are beyond those; null when that is all of them. */
  more: number | null;
}

/** Why words name no place in a text. */
export type TextPlaceRefusal =
  | { ok: false; reason: 'not-in-text'; facts: { typed: string; title: string } }
  | { ok: false; reason: 'part-past-end'; facts: { part: string; count: number; noun: string } }
  | { ok: false; reason: 'no-such-page'; facts: { title: string; pages: string } };

/** A place that keeps through an edit: a part, and how many pages into it. */
export interface TextBookmark {
  at: string;
  page: number;
}

/** Handwriting in one hand: whose, as the reader knows its writer, and each thing they wrote. */
export interface TextHand {
  whose: string;
  passages: readonly string[];
}

/**
 * What sort of copy is being read: a `live` one, which is the text as it stands
 * and can be searched; one printed, and when (game seconds); or one written by
 * hand.
 */
export type TextCopy = 'live' | 'handwritten' | { printedAtS: number };

/** What a page shows, as ONE reader reads it. */
export type TextBody =
  | { kind: 'lines'; lines: readonly TextLine[]; numbered: boolean }
  /** What a described part says of itself. */
  | { kind: 'described'; text: string }
  /** What a missing part says of itself. */
  | { kind: 'missing'; note: string }
  | { kind: 'hands'; hands: readonly TextHand[] }
  | { kind: 'blank' }
  /** Torn out of this copy. */
  | { kind: 'torn' }
  /** ⭐ In a language the reader does not know: named, and no word of it here. */
  | { kind: 'closed'; language: string };

/** One turn as one reader reads it — on paper, or anywhere else a text is read. */
export interface TextPage {
  title: string;
  /** The part it is (*The Judges, chapter 7*); empty for a text with no parts, and for one closed to the reader. */
  label: string;
  /** That part, level by level (*The Judges* · *chapter 7*); empty when the label is. */
  heading: readonly string[];
  /**
   * What the part that begins on this page is called besides its number — a
   * psalm's superscription, an article's title; null on every other page, for a
   * part whose heading is its title, and for one closed to the reader.
   */
  called: string | null;
  /** Its page, or null for a missing part, which has none. */
  page: number | null;
  /** How many pages there are. */
  pages: number;
  body: TextBody;
  /** The line of it that was asked for, when one was. */
  line: string | null;
  copy: TextCopy;
  /** Which ways lead on from here: a page either side, a list of parts, a search. */
  offers: { back: boolean; next: boolean; contents: boolean; find: boolean };
}

/** A text's head as a printed copy keeps it: its map, never its words. */
export type FrozenTextHead = Record<string, unknown>;

/** What a printed copy keeps of a layout. */
export interface FrozenLayout {
  /** Each turn as plain writing — what a sheet or a screen shows. */
  pages: string[];
  turns: TextTurn[];
  head: FrozenTextHead;
}

type Data = Record<string, unknown>;

function isMap(v: unknown): v is Data {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Words set apart (`*so*`): the marks hug what they mark, as everywhere an author writes. */
const SET_APART = /(?<![*\\\w])\*(?=[^\s*])([^*]*[^\s*])\*(?![*\w])/g;

/** An author's line: its words, and its runs when some are set apart. `\*` is an asterisk. */
function lineOf(id: string, authored: string): TextLine {
  const plain = (s: string): string => s.replace(/\\\*/g, '*');
  const runs: Array<{ text: string; em: boolean }> = [];
  let from = 0;
  for (const m of authored.matchAll(SET_APART)) {
    if (m.index > from) runs.push({ text: plain(authored.slice(from, m.index)), em: false });
    runs.push({ text: plain(m[1]!), em: true });
    from = m.index + m[0].length;
  }
  if (runs.length === 0) return { id, text: plain(authored) };
  if (from < authored.length) runs.push({ text: plain(authored.slice(from)), em: false });
  return { id, text: runs.map((r) => r.text).join(''), runs };
}

/** Lines read off an authored list: a string, `~`, or `{ text, tells }`. */
function linesOf(
  raw: unknown,
  bad: (why: string) => never,
): { lines: TextLine[]; tells: Array<{ situation: string; line: string }> } {
  if (!Array.isArray(raw)) return bad('lines must be a list');
  const tells: Array<{ situation: string; line: string }> = [];
  const lines = raw.map((line, i): TextLine => {
    const id = String(i + 1);
    if (line === null) return { id, text: null };
    if (typeof line === 'string' && line.trim() !== '') return lineOf(id, line.trim());
    if (isMap(line) && typeof line.text === 'string' && line.text.trim() !== '') {
      for (const key of Object.keys(line)) if (key !== 'text' && key !== 'tells') bad(`line ${id}: unknown key '${key}' (text, tells)`);
      if (line.tells !== undefined) {
        if (typeof line.tells !== 'string' || line.tells === '') bad(`line ${id}: tells must name one situation`);
        tells.push({ situation: line.tells as string, line: id });
      }
      return lineOf(id, line.text.trim());
    }
    return bad(`line ${id} must be words, or ~ for one withdrawn`);
  });
  return { lines, tells };
}

/** The words of one written part, in a document of their own at `<head>/<the part's ids>`. */
export class PartWords {
  public readonly path: string;
  public readonly lines: readonly TextLine[];

  constructor(data: Data, path: string) {
    const bad = (why: string): never => {
      throw new Error(`text '${path}': ${why}`);
    };
    for (const key of Object.keys(data)) {
      if (key !== 'lines') bad(`a part holds its lines and nothing else ('${key}' belongs on the head, which has a title)`);
    }
    this.path = path;
    this.lines = linesOf(data.lines, bad).lines;
  }
}

const HEAD_KEYS: readonly string[] = [
  'title', 'short', 'genre', 'author', 'language', 'complete', 'divisions', 'keywords',
  'subjects', 'tells', 'translates', 'presents', 'parts', 'lines',
];
const PART_KEYS: readonly string[] = [
  'id', 'title', 'keywords', 'divisions', 'parts', 'lines', 'described', 'missing', 'tells',
];
const PRESENTS_KEYS = ['path', 'parts', 'id', 'title', 'lines', 'lineId', 'lineText'] as const;

export class Text {
  public readonly path: string;
  public readonly title: string;
  /** A short name a citation uses (*Jeruel*); the title when none is authored. */
  public readonly short: string;
  /** What sort of book it calls itself (*scripture*); *book* when unsaid. */
  public readonly genre: string;
  /** Whose name is on it — a caption, never who wrote the document. */
  public readonly author: string;
  /** The language it is in, by its path; null for the common tongue. */
  public readonly language: string | null;
  /** Whether it claims to be whole. */
  public readonly complete: boolean;
  /** The words it answers to besides its title. */
  public readonly keywords: readonly string[];
  /** What its divisions are called, outermost first, the lines' last. */
  public readonly divisions: readonly string[];
  /** The text this one translates, by its path, or null. */
  public readonly translates: string | null;
  /** Where its words are read from, when they are another document's. */
  public readonly presents: TextPresents | null;
  /** The text itself as a part: its own when it has no parts, else the parent of them all. */
  public readonly root: TextPart;
  private readonly data: Data;
  private readonly byAt = new Map<string, TextPart>();
  /** What a part answers to besides its title, by its place. */
  private readonly partKeywords = new Map<string, readonly string[]>();

  /**
   * `presented` is the document a `presents:` head reads its parts from; a
   * head read without it has no parts yet ({@link presenting}).
   */
  constructor(data: Data, path: string, presented?: Data) {
    const bad = (why: string): never => {
      throw new Error(`text '${path}': ${why}`);
    };
    const words = (key: string): string | null => {
      const v = data[key];
      if (v === undefined || v === null) return null;
      return typeof v === 'string' && v.trim() !== '' ? v.trim() : bad(`${key} must be words`);
    };
    const list = (key: string, from: Data = data): string[] => {
      const v = from[key];
      if (v === undefined || v === null) return [];
      if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && x.trim() !== '')) return bad(`${key} must be a list of words`);
      return v.map((x) => (x as string).trim());
    };
    const at = (key: string): string | null => {
      const v = words(key);
      return v === null || v.startsWith('/') ? v : bad(`${key} must be a path`);
    };
    for (const key of Object.keys(data)) if (!HEAD_KEYS.includes(key)) bad(`unknown key '${key}' (${HEAD_KEYS.join(', ')})`);

    this.data = data;
    this.path = path;
    this.title = words('title') ?? bad('a text has a title');
    this.short = words('short') ?? this.title;
    this.genre = words('genre') ?? 'book';
    this.author = words('author') ?? '';
    this.language = at('language');
    if (data.complete !== undefined && typeof data.complete !== 'boolean') bad('complete must be true or false');
    this.complete = data.complete !== false;
    this.divisions = list('divisions');
    this.translates = at('translates');
    if (this.translates === path) bad('it cannot translate itself');
    this.keywords = list('keywords');
    list('subjects');

    const homes = ['parts', 'lines', 'presents'].filter((k) => data[k] !== undefined);
    if (homes.length > 1) bad(`its words have one home, not ${homes.join(' and ')}`);
    this.presents = data.presents === undefined ? null : this.readPresents(data.presents, bad);
    const partsData =
      this.presents === null ? data.parts : presented === undefined ? undefined : this.presentedParts(this.presents, presented, bad);
    const tells = list('tells');
    this.root = this.readRoot(partsData, data.lines, tells, bad);
    this.checkTells(tells, bad);
  }

  /** The words every card and contents list needs: the title as it stands mid-sentence (*the Book of Jeruel*). */
  public named(): string {
    return GrammarApi.midSentence(this.title);
  }

  /** The part at `at`, or null. */
  public partAt(at: string): TextPart | null {
    return this.byAt.get(at) ?? null;
  }

  /** The parts that hold pages, in order — every one with none below it. */
  public leaves(): TextPart[] {
    const out: TextPart[] = [];
    const walk = (part: TextPart): void => {
      if (part.parts.length === 0) out.push(part);
      else part.parts.forEach(walk);
    };
    walk(this.root);
    return out;
  }

  /** The written parts whose words are documents of their own, with each document's path. */
  public ownDocuments(): Array<{ at: string; path: string }> {
    return this.leaves()
      .filter((p) => p.state === 'written' && p.lines === null && p.at !== '')
      .map((p) => ({ at: p.at, path: `${this.path}/${p.at}` }));
  }

  /** What a part is called in full: *The Judges, chapter 7*. Empty for the text itself. */
  public labelOf(at: string): string {
    return this.headingOf(at).join(', ');
  }

  /** What a part is called, level by level, outermost first. */
  public headingOf(at: string): string[] {
    return this.lineage(at).map((p) => this.wordFor(p));
  }

  /** How a part, or a line of it, is cited: *The Judges 7*, *The Kings 14:1*, *line 3*. */
  public citeOf(at: string, line: string | null = null): string {
    // A line whose own id says where it is (`II.4`) is cited by it alone.
    if (line !== null && !/^\d+$/.test(line)) return line;
    const lineage = this.lineage(at);
    if (lineage.length === 0) return line === null ? '' : `${this.root.lineNoun ?? 'line'} ${line}`;
    const name = lineage.map((p, i) => (i > 0 && NUMERAL.test(p.id) ? p.id : this.wordFor(p))).join(' ');
    return line === null ? name : `${name}:${line}`;
  }

  /** What a reader types after its name to open a part, or a line of it: *the judges 7*, *the kings 14:1*, *II.4*. */
  public typedFor(at: string, line: string | null = null): string {
    if (line !== null && (at === '' || !/^\d+$/.test(line))) return line;
    const part = at.replace(/[/-]/g, ' ');
    return line === null ? part : `${part}:${line}`;
  }

  /** Every place that tells a situation, in the text's order. */
  public tellsAt(): Array<{ situation: string; at: string; line: string | null }> {
    const out: Array<{ situation: string; at: string; line: string | null }> = [];
    for (const part of this.byAt.values()) for (const t of part.tells) out.push({ situation: t.situation, at: part.at, line: t.line });
    return out;
  }

  /** What a division's own words are, for naming one: its title and any extra words it answers to. */
  public keywordsOf(part: TextPart): string[] {
    const own = this.partKeywords.get(part.at) ?? [];
    const title = part.title === null ? [] : [part.title, GrammarApi.withoutArticle(part.title)];
    return [part.id.replace(/-/g, ' '), ...own, ...title].map((w) => w.toLowerCase());
  }

  /** The text with the words of the document it presents. */
  public presenting(source: Data): Text {
    return new Text(this.data, this.path, source);
  }

  /**
   * ⭐ The text laid into pages. Written lines fill a page of
   * {@link PAGE_ROOM} characters and a line is never split; each part starts
   * a page; a described part takes the pages it says and is one turn; a
   * missing one is a turn that takes none. `words` are the lines of the parts
   * that are documents of their own, by {@link TextPart.at}: one not given has
   * no words yet, and is a blank page.
   */
  public layoutOver(words: ReadonlyMap<string, readonly TextLine[]>): TextLayout {
    const turns: TextTurn[] = [];
    let page = 1;
    for (const part of this.leaves()) {
      const label = this.labelOf(part.at);
      if (part.state !== 'written') {
        const span = part.described?.pages ?? 0;
        turns.push({ at: part.at, label, page, span, state: part.state, about: part.described?.text ?? part.note ?? '' });
        page += span;
        continue;
      }
      for (const lines of this.pagesOf(part.lines ?? words.get(part.at) ?? [])) {
        turns.push({ at: part.at, label, page, span: 1, state: 'written', lines, numbered: part.lineNoun !== null });
        page += 1;
      }
    }
    return new TextLayout(this, turns);
  }

  /** The head a printed copy keeps: what the text is and what is in it, with no word of it. */
  public outline(): FrozenTextHead {
    const part = (p: TextPart): Data => ({
      id: p.id,
      ...(p.title !== null ? { title: p.title } : {}),
      ...((this.partKeywords.get(p.at)?.length ?? 0) > 0 ? { keywords: [...this.partKeywords.get(p.at)!] } : {}),
      ...(p.parts.length > 0 ? { parts: p.parts.map(part), divisions: this.namesBelow(p) } : {}),
      ...(p.described !== null ? { described: { ...p.described, ...(p.through !== null ? { through: p.through } : {}) } } : {}),
      ...(p.state === 'missing' ? { missing: { note: p.note ?? '' } } : {}),
    });
    return {
      title: this.title,
      ...(this.short !== this.title ? { short: this.short } : {}),
      ...(this.genre !== 'book' ? { genre: this.genre } : {}),
      ...(this.author !== '' ? { author: this.author } : {}),
      ...(this.language !== null ? { language: this.language } : {}),
      complete: this.complete,
      divisions: [...this.divisions],
      ...(this.root.parts.length > 0 ? { parts: this.root.parts.map(part) } : {}),
    };
  }

  /** The names of the levels below `part`, the lines' last. */
  private namesBelow(part: TextPart): string[] {
    const names: string[] = [];
    let at: TextPart = part;
    while (at.parts.length > 0) {
      at = at.parts[0]!;
      if (at.noun !== null) names.push(at.noun);
    }
    if (at.lineNoun !== null) names.push(at.lineNoun);
    return names;
  }

  /** `part` and those above it, outermost first; the text itself is not one. */
  private lineage(at: string): TextPart[] {
    const ids = at === '' ? [] : at.split('/');
    return ids.map((_, i) => this.byAt.get(ids.slice(0, i + 1).join('/'))).filter((p): p is TextPart => p !== undefined);
  }

  /** What one part is called on its own: *chapter 7*, *chapters 1 to 13*, *The Judges*. */
  private wordFor(part: TextPart): string {
    if (part.noun !== null && NUMERAL.test(part.id)) {
      return part.through === null
        ? `${part.noun} ${part.id}`
        : `${GrammarApi.pluralWord(part.noun)} ${part.id} to ${part.through}`;
    }
    return part.title ?? part.id;
  }

  /** Lines filled into pages; no lines at all is one blank page. */
  private pagesOf(lines: readonly TextLine[]): TextLine[][] {
    const pages: TextLine[][] = [[]];
    let room = PAGE_ROOM;
    for (const line of lines) {
      const size = line.text === null ? 0 : line.text.length + line.id.length + 1;
      if (size > room && room < PAGE_ROOM) {
        pages.push([]);
        room = PAGE_ROOM;
      }
      pages.at(-1)!.push({ ...line });
      room -= size;
    }
    return pages;
  }

  private readPresents(raw: unknown, bad: (why: string) => never): TextPresents {
    if (!isMap(raw)) return bad('presents must be a map');
    for (const key of Object.keys(raw)) if (!(PRESENTS_KEYS as readonly string[]).includes(key)) bad(`presents: unknown key '${key}' (${PRESENTS_KEYS.join(', ')})`);
    for (const key of PRESENTS_KEYS) if (typeof raw[key] !== 'string' || raw[key] === '') bad(`presents names its ${key}`);
    if (!(raw.path as string).startsWith('/')) bad('presents: path must be a path');
    return raw as unknown as TextPresents;
  }

  /** The parts of a presented document, as a head would have written them. */
  private presentedParts(map: TextPresents, source: Data, bad: (why: string) => never): Data[] {
    const listed = source[map.parts];
    if (!Array.isArray(listed)) return bad(`presents: ${map.path} lists no '${map.parts}'`);
    return listed.map((raw: unknown) => {
      if (!isMap(raw)) return bad(`presents: '${map.parts}' of ${map.path} holds something that is not a part`);
      const lines = raw[map.lines];
      return {
        id: raw[map.id],
        ...(typeof raw[map.title] === 'string' && raw[map.title] !== '' ? { title: raw[map.title] } : {}),
        presented: (Array.isArray(lines) ? lines : []).map((line: unknown): TextLine => {
          if (!isMap(line) || line[map.lineId] === undefined) return bad(`presents: a line of ${map.path} has no '${map.lineId}'`);
          const text = line[map.lineText];
          return { id: String(line[map.lineId]), text: typeof text === 'string' && text.trim() !== '' ? text.trim() : null };
        }),
      };
    });
  }

  private readRoot(partsData: unknown, linesData: unknown, tells: readonly string[], bad: (why: string) => never): TextPart {
    const own = linesData === undefined ? null : linesOf(linesData, bad);
    const parts = partsData === undefined ? [] : this.readParts(partsData, '', 1, this.divisions, bad);
    const told = own?.tells ?? [];
    // A text with no parts tells what its head says it does, by the line that does or as a whole.
    const whole = parts.length > 0 ? [] : tells.filter((w) => !told.some((t) => t.situation === w));
    const root: TextPart = {
      id: '', at: '', title: null, noun: null,
      lineNoun: parts.length === 0 ? (this.divisions[0] ?? null) : null,
      depth: 0, state: 'written', parts,
      lines: own?.lines ?? null, described: null, through: null, note: null,
      tells: [...whole.map((situation) => ({ situation, line: null })), ...told],
    };
    // First, so a text with no parts is named by the empty place.
    this.byAt.set('', root);
    return root;
  }

  /** The parts of one list. `names` are the levels from this one down, the lines' last. */
  private readParts(raw: unknown, above: string, depth: number, names: readonly string[], fail: (why: string) => never): TextPart[] {
    if (!Array.isArray(raw) || raw.length === 0) return fail(`${above === '' ? 'parts' : `${above}: parts`} must list at least one part`);
    const seen = new Set<string>();
    let last = 0;
    return raw.map((p: unknown, i): TextPart => {
      if (!isMap(p)) return fail(`${above === '' ? '' : `${above}: `}part ${i + 1} must be a map`);
      const id = String(p.id ?? '');
      const at = above === '' ? id : `${above}/${id}`;
      const bad = (why: string): never => fail(`part '${at}': ${why}`);
      if (!PART_ID.test(id)) bad(`an id is a number, a numeral or words joined by '-'`);
      if (RESERVED_IDS.has(id)) bad('the name is taken by its printed copies');
      if (seen.has(id.toLowerCase())) bad('two parts have this id');
      seen.add(id.toLowerCase());
      const keys = this.presents === null ? PART_KEYS : [...PART_KEYS, 'presented'];
      for (const key of Object.keys(p)) if (!keys.includes(key)) bad(`unknown key '${key}' (${PART_KEYS.join(', ')})`);
      const homes = ['parts', 'lines', 'described', 'missing', 'presented'].filter((k) => p[k] !== undefined);
      if (homes.length > 1) bad(`it is one thing, not ${homes.join(' and ')}`);
      if (p.title !== undefined && (typeof p.title !== 'string' || p.title.trim() === '')) bad('title must be words');
      const keywords = p.keywords ?? [];
      if (!Array.isArray(keywords) || !keywords.every((k) => typeof k === 'string')) bad('keywords must be a list of words');
      this.partKeywords.set(at, keywords as string[]);

      const described = p.described === undefined ? null : this.readDescribed(p.described, id, bad);
      const number = /^\d+$/.test(id) ? Number(id) : null;
      if (number !== null) {
        if (number <= last) bad(`it comes after ${last}: numbers run upward`);
        last = described?.through ?? number;
      }
      const below = p.divisions === undefined ? names.slice(1) : (p.divisions as string[]);
      if (!Array.isArray(below) || !below.every((n) => typeof n === 'string')) bad('divisions must be a list of words');
      const own = p.lines === undefined ? null : linesOf(p.lines, bad);
      const inside = p.parts === undefined ? [] : this.readParts(p.parts, at, depth + 1, below, fail);
      const part: TextPart = {
        id, at, depth,
        title: typeof p.title === 'string' ? p.title.trim() : null,
        noun: names[0] ?? null,
        lineNoun: inside.length === 0 ? (below[0] ?? null) : null,
        state: described !== null ? 'described' : p.missing !== undefined ? 'missing' : 'written',
        parts: inside,
        lines: (p.presented as TextLine[] | undefined) ?? own?.lines ?? null,
        described: described === null ? null : { pages: described.pages, text: described.text },
        through: described?.through ?? null,
        note: p.missing === undefined ? null : this.readNote(p.missing, bad),
        tells: [...this.readTells(p.tells, bad), ...(own?.tells ?? [])],
      };
      this.byAt.set(at, part);
      return part;
    });
  }

  private readDescribed(raw: unknown, id: string, bad: (why: string) => never): { pages: number; text: string; through: number | null } {
    if (!isMap(raw)) return bad('described must be a map: pages, text, through');
    for (const key of Object.keys(raw)) if (!['pages', 'text', 'through'].includes(key)) bad(`described: unknown key '${key}' (pages, text, through)`);
    const pages = raw.pages;
    if (typeof pages !== 'number' || !Number.isInteger(pages) || pages < 1 || pages > DESCRIBED_PAGES_MAX) {
      return bad(`described says how many pages it takes (1 to ${DESCRIBED_PAGES_MAX})`);
    }
    if (typeof raw.text !== 'string' || raw.text.trim() === '') return bad('described says what is on those pages');
    const through = raw.through ?? null;
    if (through !== null) {
      if (!/^\d+$/.test(id)) return bad('only a numbered part describes a run');
      if (typeof through !== 'number' || !Number.isInteger(through) || through <= Number(id) || through - Number(id) >= RUN_MAX) {
        return bad(`described runs through a later number (${RUN_MAX} at most)`);
      }
    }
    return { pages, text: raw.text.trim(), through };
  }

  private readNote(raw: unknown, bad: (why: string) => never): string {
    if (!isMap(raw) || Object.keys(raw).some((k) => k !== 'note') || typeof raw.note !== 'string' || raw.note.trim() === '') {
      return bad('missing says so in a note');
    }
    return raw.note.trim();
  }

  private readTells(raw: unknown, bad: (why: string) => never): Array<{ situation: string; line: null }> {
    if (raw === undefined || raw === null) return [];
    const words = Array.isArray(raw) ? raw : [raw];
    if (!words.every((w) => typeof w === 'string' && w !== '')) return bad('tells names a situation, or a list of them');
    return (words as string[]).map((situation) => ({ situation, line: null }));
  }

  /**
   * The head's `tells:` is how a text is found by a situation, so it lists
   * exactly what the parts tell: a word no part tells finds nothing, and a
   * part's word left off the head is never found.
   */
  private checkTells(listed: readonly string[], bad: (why: string) => never): void {
    if (this.presents !== null) {
      if (listed.length > 0) bad('a text that presents another tells nothing of its own');
      return;
    }
    const told = new Set(this.tellsAt().map((t) => t.situation));
    for (const word of listed) if (!told.has(word)) bad(`tells '${word}', which no part of it does`);
    for (const word of told) if (!listed.includes(word)) bad(`a part tells '${word}', which the head's tells: does not list`);
  }
}

/** A text laid into pages: its turns, in order, and every place in it. */
export class TextLayout {
  /** How many pages it has. */
  public readonly total: number;

  constructor(
    public readonly text: Text,
    public readonly turns: readonly TextTurn[],
  ) {
    this.total = turns.reduce((most, t) => Math.max(most, t.page + t.span - 1), 0);
  }

  /** The turn showing page `n`, or null when there is no such page. */
  public turnAtPage(n: number): number | null {
    const i = this.turns.findIndex((t) => n >= t.page && n < t.page + t.span);
    return i === -1 ? null : i;
  }

  /**
   * ⭐ One turn as one reader reads it. `closed` names the language when they
   * do not know it, and then no word of the text is in the answer — not its
   * lines, not what a part says of itself, not a part's title. `page` is the
   * page asked for, of a described part that takes several, and `line` the line.
   */
  public pageAt(
    turn: number,
    how: { copy: TextCopy; page?: number; torn?: boolean; closed?: string | null; line?: string | null },
  ): TextPage {
    const t = this.turns[turn];
    if (t === undefined) throw new RangeError(`text '${this.text.path}' has no turn ${turn}`);
    const closed = how.closed ?? null;
    return {
      title: this.text.title,
      label: closed === null ? t.label : '',
      heading: closed === null ? this.text.headingOf(t.at) : [],
      called: closed === null && t.page === (how.page ?? t.page) ? this.calledAt(turn) : null,
      page: t.span === 0 ? null : (how.page ?? t.page),
      pages: this.total,
      line: closed === null ? (how.line ?? null) : null,
      copy: how.copy,
      offers: {
        back: turn > 0,
        next: turn < this.turns.length - 1,
        contents: closed === null && this.text.root.parts.length > 0,
        find: closed === null && how.copy === 'live',
      },
      body: how.torn === true ? { kind: 'torn' } : closed !== null ? { kind: 'closed', language: closed } : this.bodyOf(t),
    };
  }

  /** The title of the part `turn` begins, when it goes by its number; else null. */
  private calledAt(turn: number): string | null {
    const { at } = this.turns[turn]!;
    const title = this.text.partAt(at)?.title ?? null;
    if (title === null || this.turns[turn - 1]?.at === at) return null;
    return this.text.headingOf(at).at(-1) === title ? null : title;
  }

  /** What a turn shows to somebody who can read it. */
  private bodyOf(turn: TextTurn): TextBody {
    if (turn.state === 'described') return { kind: 'described', text: turn.about ?? '' };
    if (turn.state === 'missing') return { kind: 'missing', note: turn.about ?? '' };
    const lines = turn.lines ?? [];
    return lines.length === 0 ? { kind: 'blank' } : { kind: 'lines', lines, numbered: turn.numbered === true };
  }

  /** What a reader open at `at` keeps: the part, and how far into it. */
  public bookmarkAt(at: TextOpenAt): TextBookmark {
    const part = this.turns[at.turn]?.at ?? '';
    const first = this.turns.find((t) => t.at === part);
    return { at: part, page: Math.max(0, at.page - (first?.page ?? 1)) };
  }

  /**
   * Where a kept place is NOW: the same part, whatever page it has
   * moved to; its last page when it has grown shorter; the run that covers it
   * when its number is in one; the first page when the part is gone.
   */
  public resume(mark: TextBookmark): TextOpenAt {
    const at = this.partCovering(mark.at);
    const turns = this.turns.filter((t) => t.at === at);
    if (turns.length === 0) return { turn: 0, page: this.turns[0]?.page ?? 1 };
    const last = turns.at(-1)!;
    if (last.span === 0) return { turn: this.turns.indexOf(last), page: last.page };
    const page = Math.min(turns[0]!.page + Math.max(0, mark.page), last.page + last.span - 1);
    return { turn: this.turnAtPage(page)!, page };
  }

  /**
   * ⭐ Where `ask` sends a reader who is at `from`: the place its words name, the
   * next turn or the one before, where another copy of it `stands`, or nowhere
   * new. `closed` — they do not know its language, so an answer names no part of it.
   */
  public moved(from: TextOpenAt, ask: { place?: string; turn?: 'next' | 'back'; stands?: TextStanding }, closed: boolean): TextMove {
    if (ask.stands !== undefined) return { ok: true, at: ask.stands.within(this), line: null };
    if (ask.turn !== undefined) {
      const turn = from.turn + (ask.turn === 'next' ? 1 : -1);
      if (turn < 0) return { ok: false, reason: 'first-page' };
      if (turn >= this.turns.length) return { ok: false, reason: 'last-page' };
      return { ok: true, at: { turn, page: this.turns[turn]!.page }, line: null };
    }
    if (ask.place === undefined) return { ok: true, at: from, line: null };
    const words = ask.place.trim();
    const found = this.placeNamed(words);
    if (found.ok) {
      const typed = /^page\s+(\d+)$/i.exec(words);
      return { ok: true, at: { turn: found.turn, page: typed === null ? this.turns[found.turn]!.page : Number(typed[1]) }, line: found.line };
    }
    // How many chapters a part has would name the part, which is a word of the text.
    if (closed && found.reason === 'part-past-end' && found.facts.part !== this.text.title) {
      return { ok: false, reason: 'not-in-text', facts: { typed: words, title: this.text.named() } };
    }
    return found;
  }

  /** The place at `at` of the text at `path`: the `line` asked for, else the first on the page. */
  public standing(path: string, at: TextOpenAt, line: string | null): TextStanding {
    const turn = this.turns[at.turn];
    return new TextStanding(path, turn?.at ?? '', line ?? turn?.lines?.[0]?.id ?? null, at);
  }

  /** The page a line is on, else where its part begins. */
  public openAt(at: string, line: string | null): TextOpenAt {
    const turn = line === null ? -1 : this.turns.findIndex((t) => t.at === at && (t.lines ?? []).some((l) => l.id === line));
    return turn === -1 ? this.resume({ at, page: 0 }) : { turn, page: this.turns[turn]!.page };
  }

  /**
   * How a reader's place is said: the part (*The Judges 7*), or the page of a
   * text whose parts have no name — or whose names are words the reader cannot
   * read (`closed`).
   */
  public placeSaid(at: TextOpenAt, closed: boolean): string {
    const part = closed ? '' : this.text.citeOf(this.turns[at.turn]?.at ?? '');
    return part === '' ? `page ${at.page.toLocaleString('en-US')}` : part;
  }

  /**
   * ⭐ Every line these words are in, together and in order, each word where one
   * begins (*coat* is in *coats* and not in *petticoat*). A line nobody numbers is
   * cited by its page. What a described or a missing part says of itself is not
   * the text's words.
   */
  public placesOf(words: string): TextFindings {
    const typed = words.trim().split(/\s+/).filter((w) => w !== '').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]"));
    if (typed.length === 0) return { count: 0, places: [], more: null };
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${typed.join('\\s+')}`, 'iu');
    const all = this.turns.flatMap((t) =>
      (t.lines ?? []).flatMap((l): TextFindings['places'] => {
        const hit = l.text === null ? null : pattern.exec(l.text);
        if (hit === null) return [];
        const cite = t.numbered === true ? this.text.citeOf(t.at, l.id) : `page ${t.page.toLocaleString('en-US')}`;
        return [{ cite, excerpt: this.around(l.text!, hit.index, hit[0].length).replace(/\s+/g, ' ') }];
      }),
    );
    return { count: all.length, places: all.slice(0, LISTED_MAX), more: all.length > LISTED_MAX ? all.length - LISTED_MAX : null };
  }

  /** The words around a match: a couple before it, and on to the end of its sentence or a dozen more. */
  private around(text: string, at: number, length: number): string {
    const before = /(?:\S+\s+){0,2}\S*$/.exec(text.slice(0, at))![0];
    const rest = text.slice(at + length);
    const sentence = /^.*?[.!?]["'”’]?(?=\s|$)/s.exec(rest)?.[0] ?? rest;
    const after = /^\S*(?:\s+\S+){0,12}/.exec(sentence)![0];
    return `${before.length < at ? '…' : ''}${before}${text.slice(at, at + length)}${after}${after.length < sentence.trimEnd().length ? '…' : ''}`;
  }

  /** What is in it, in order: every division and every part, a described run number by number. */
  public contents(): TextContentsEntry[] {
    const out: TextContentsEntry[] = [];
    const add = (part: TextPart): void => {
      const turn = this.firstTurnOf(part);
      const { page } = this.turns[turn]!;
      const entry = { title: part.title, depth: part.depth, state: part.state, page, turn };
      const whole = this.text.labelOf(part.at);
      if (part.through === null) out.push({ ...entry, at: part.at, id: part.id, label: whole, name: this.text.headingOf(part.at).at(-1)!, listed: whole, typed: this.text.typedFor(part.at) });
      else {
        const above = part.at.slice(0, part.at.length - part.id.length);
        const run = this.text.labelOf(above.replace(/\/$/, ''));
        for (let n = Number(part.id); n <= part.through; n++) {
          const word = part.noun === null ? String(n) : `${part.noun} ${n}`;
          out.push({ ...entry, at: `${above}${n}`, id: String(n), label: run === '' ? word : `${run}, ${word}`, name: word, listed: n === Number(part.id) ? whole : null, typed: this.text.typedFor(`${above}${n}`) });
        }
      }
      part.parts.forEach(add);
    };
    this.text.root.parts.forEach(add);
    return out;
  }

  /**
   * ⭐ The place a reader's words name — the one grammar, whatever the text's
   * shape: `page 40` · a division by a word it answers to, then a number, then
   * `:` and a line (`kings 14:3`) · a line by its own id (`II.4`) · an entry by
   * its title. A division alone is its first part; a line's page is the one it
   * is on.
   */
  public placeNamed(words: string): TextPlace | TextPlaceRefusal {
    const typed = words.trim().replace(/^(["'])(.*)\1$/, '$2').trim();
    const none: TextPlaceRefusal = { ok: false, reason: 'not-in-text', facts: { typed, title: this.text.named() } };
    if (typed === '') return none;
    const page = /^page\s+(-?\d+)$/i.exec(typed);
    if (page !== null) {
      const turn = this.turnAtPage(Number(page[1]));
      if (turn === null) return { ok: false, reason: 'no-such-page', facts: { title: this.text.title, pages: this.total.toLocaleString('en-US') } };
      return { ok: true, turn, at: this.turns[turn]!.at, line: null };
    }
    const split = /^(.*?)\s*:\s*(\S+)$/.exec(typed);
    const line = split?.[2] ?? null;
    const tokens = (split?.[1] ?? typed).toLowerCase().split(/\s+/).filter((t) => t !== '');
    const found = this.descend(this.text.root, tokens, line) ?? this.descend(this.text.root, this.withoutNouns(tokens), line);
    if (found !== null) return found;
    return this.lineById(typed) ?? this.entryTitled(typed) ?? none;
  }

  /** What a printed copy keeps: each turn's plain words, the turns, and the head. */
  public frozen(): FrozenLayout {
    return { pages: this.turns.map((t) => this.plain(t)), turns: this.turns.map((t) => ({ ...t })), head: this.text.outline() };
  }

  /** One turn as plain writing: its lines, numbered as a reader sees them, or what it says of itself. */
  private plain(turn: TextTurn): string {
    if (turn.state !== 'written') return turn.about ?? '';
    return (turn.lines ?? [])
      .filter((l) => l.text !== null)
      .map((l) => (turn.numbered ? `${l.id} ${l.text}` : l.text))
      .join('\n');
  }

  /** The first turn of a part, or of the first part below it. */
  private firstTurnOf(part: TextPart): number {
    let leaf = part;
    while (leaf.parts.length > 0) leaf = leaf.parts[0]!;
    return this.turns.findIndex((t) => t.at === leaf.at);
  }

  /** The part holding pages at `at`: itself, or the described run its number is in. */
  private partCovering(at: string): string | null {
    const part = this.text.partAt(at);
    if (part !== null) return this.turns[this.firstTurnOf(part)]?.at ?? null;
    const cut = at.lastIndexOf('/');
    const above = this.text.partAt(cut === -1 ? '' : at.slice(0, cut));
    return above === null ? null : (this.childNumbered(above, at.slice(cut + 1))?.at ?? null);
  }

  /** The part below `parent` with this id, or whose run covers it. */
  private childNumbered(parent: TextPart, id: string): TextPart | null {
    const own = this.exactly(id, parent.parts.map((p) => ({ value: p, keywords: [p.id.toLowerCase()], title: p.id })));
    if (own !== null || !/^\d+$/.test(id)) return own;
    const n = Number(id);
    return parent.parts.find((p) => p.through !== null && n >= Number(p.id) && n <= p.through) ?? null;
  }

  /**
   * The place `tokens` name below `parent`, or the refusal of a number past its end.
   *
   * @nothing the words name nothing below it: the caller tries the next reading of them, and says so when none fits.
   */
  private descend(parent: TextPart, tokens: readonly string[], line: string | null): TextPlace | TextPlaceRefusal | null {
    if (tokens.length === 0) return parent.at === '' && parent.parts.length > 0 ? null : this.lineIn(parent, line);
    if (parent.parts.length === 0) {
      // Nothing is below it, so a word left over is a line of it.
      return tokens.length === 1 && line === null ? this.lineIn(parent, tokens[0]!) : null;
    }
    for (let width = tokens.length; width > 0; width--) {
      const words = tokens.slice(0, width);
      const child = (width === 1 ? this.childNumbered(parent, words[0]!) : null) ?? this.childTitled(parent, words.join(' '));
      if (child !== null) return this.descend(child, tokens.slice(width), line);
    }
    const noun = parent.parts[0]!.noun;
    const numbered = parent.parts.every((p) => /^\d+$/.test(p.id));
    const count = Math.max(...parent.parts.map((p) => p.through ?? Number(p.id)));
    if (tokens.length === 1 && noun !== null && numbered && /^\d+$/.test(tokens[0]!) && Number(tokens[0]) > count) {
      const part = parent.at === '' ? this.text.title : this.text.citeOf(parent.at);
      return this.pastEnd(part, count, noun);
    }
    return null;
  }

  /** The part below `parent` a title's words name — the first of those they name equally. */
  private childTitled(parent: TextPart, words: string): TextPart | null {
    const answer = GrammarApi.nameAmong(
      words,
      parent.parts
        .filter((p) => p.title !== null || !NUMERAL.test(p.id))
        .map((p) => ({ value: p, keywords: this.text.keywordsOf(p), title: p.title ?? p.id })),
    );
    return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
  }

  /**
   * `line` of `part` — the part's own first turn when none is asked for.
   *
   * @nothing the words name no line of it: the caller tries the next reading of them, and says so when none fits.
   */
  private lineIn(part: TextPart, line: string | null): TextPlace | TextPlaceRefusal | null {
    const first = this.firstTurnOf(part);
    const here = this.turns[first];
    if (here === undefined) return null;
    if (line === null || here.state !== 'written') return { ok: true, turn: first, at: here.at, line: null };
    const lines: Array<{ value: TextPlace; keywords: string[]; title: string }> = [];
    for (let i = first; this.turns[i]?.at === here.at; i++) {
      for (const l of this.turns[i]!.lines ?? []) {
        const id = l.id.toLowerCase();
        lines.push({
          value: { ok: true, turn: i, at: here.at, line: l.id },
          // `II:4` is the line `II.4` of article II.
          keywords: [id, id.slice(id.lastIndexOf('.') + 1)],
          title: l.id,
        });
      }
    }
    const named = this.exactly(line, lines);
    if (named !== null) return named;
    const last = lines.length;
    const noun = this.text.partAt(here.at)?.lineNoun ?? null;
    if (noun === null || !/^\d+$/.test(line) || Number(line) <= last) return null;
    return this.pastEnd(here.at === '' ? this.text.title : this.text.citeOf(here.at), last, noun);
  }

  /** A line cited by an id of its own (`II.4`), wherever it is; a bare number is never one. */
  private lineById(typed: string): TextPlace | null {
    if (/\s/.test(typed) || /^\d+$/.test(typed)) return null;
    return this.exactly(
      typed,
      this.turns.flatMap((t, turn) =>
        (t.lines ?? []).map((l) => ({ value: { ok: true as const, turn, at: t.at, line: l.id }, keywords: [l.id.toLowerCase()], title: l.id })),
      ),
    );
  }

  /** The entry an id names whole — never by the start of it — or null. */
  private exactly<T>(id: string, entries: ReadonlyArray<{ value: T; keywords: readonly string[]; title: string }>): T | null {
    const answer = GrammarApi.nameAmong(`"${id}"`, entries);
    return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
  }

  /** An entry anywhere in the text, by its title. */
  private entryTitled(typed: string): TextPlace | null {
    const answer = GrammarApi.nameAmong(
      typed,
      this.text.leaves()
        .filter((p) => p.title !== null)
        .map((p) => ({ value: p, keywords: this.text.keywordsOf(p), title: p.title! })),
    );
    const part = answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
    if (part === null) return null;
    return { ok: true, turn: this.firstTurnOf(part), at: part.at, line: null };
  }

  /** The words without the names of the levels: `kings chapter 14` is `kings 14`. */
  private withoutNouns(tokens: readonly string[]): string[] {
    const nouns = new Set<string>();
    const walk = (part: TextPart): void => {
      for (const n of [part.noun, part.lineNoun]) if (n !== null) nouns.add(n.toLowerCase());
      part.parts.forEach(walk);
    };
    walk(this.text.root);
    return tokens.filter((t) => !nouns.has(t));
  }

  private pastEnd(part: string, count: number, noun: string): TextPlaceRefusal {
    return { ok: false, reason: 'part-past-end', facts: { part, count, noun: count === 1 ? noun : GrammarApi.pluralWord(noun) } };
  }
}

/**
 * A place in a text by its numbers, which its translations share — so another
 * text can be opened where this one is. ⛔ A part's id may be a word of the text,
 * and a reader who cannot read it may ask for the translation all the same, so
 * the numbers are never handed out: a place is asked where it is in another
 * layout, and says nothing written down.
 */
export class TextStanding {
  readonly #text: string;
  readonly #at: string;
  readonly #line: string | null;
  readonly #open: TextOpenAt;

  /** `open` is the turn and page it was taken from, of the copy it was taken from. */
  constructor(text: string, at: string, line: string | null, open: TextOpenAt) {
    this.#text = text;
    this.#at = at;
    this.#line = line;
    this.#open = open;
  }

  /** The text it is a place in, by its path. */
  public textPath(): string {
    return this.#text;
  }

  /** Whether `other` was taken from the same page of the same text. */
  public onPageOf(other: TextStanding): boolean {
    return this.#text === other.#text && this.#open.turn === other.#open.turn && this.#open.page === other.#open.page;
  }

  /** The line of it, or null when it is a part of the text alone. */
  public line(): string | null {
    return this.#line;
  }

  /** Where it is in `layout`, a text with the same numbers. */
  public within(layout: TextLayout): TextOpenAt {
    return layout.openAt(this.#at, this.#line);
  }
}
