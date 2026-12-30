/**
 * ReadController — `read X`.
 *
 * `read` is not a flavour of `look`. Looking is one sense channel
 * resolving; reading is **perception plus symbolic decoding**
 * (requirements D33), and this controller is that decomposition made
 * literal:
 *
 * ```
 * read = perceive(the marks) + decode(the script)
 * ```
 *
 * **Perceive.** Ink needs light — and not merely enough light to see
 * that a scroll is there, but enough to make out lettering (the `'fine'`
 * detail band). Embossed marks skip the gate entirely: you read raised
 * lettering with your hands, in the dark. The two come apart in both
 * directions, which is the test of whether the decomposition is real.
 *
 * **Decode.** The reader is asked whether they read the marks' script
 * (culture-language D5); a script they cannot read is worded by its reason
 * row — named (`script-named`, *carved tally script*) or not
 * (`script-unknown`).
 *
 * ⭐⭐ **The read is the thing's** (controller-liquidity W8): `Readable.
 * readFor(viewer, ask?)` — a screen answers what it shows, marked things
 * perceive-then-decode, a book finds the place asked for. This controller
 * hands on what was typed and words the answer; it knows no chapter from a
 * verse.
 *
 * ⭐ A page is said twice: as lines in the transcript, for whoever plays by
 * typing, and as the `book` card ({@link ReadController.pageFrame}), which
 * carries the commands its buttons send.
 *
 * ⭐ **What is in reach is read before what is on your phone** (the rule
 * `read`'s view states). With nothing here that answers to the name, or
 * `--phone`, it is the copy on the reader's own line ({@link BooksApp}), and it
 * is read the same way.
 *
 * ⭐ **`read` never casts** (controllers-are-io D10). A scroll fires from
 * `recite` — a word every scroll affords, whichever working it carries, so
 * the affordance list still says nothing about what you are holding (D34:
 * verbs key on the visible **kind**; effects on the hidden **class**).
 */

import { CallSecurity } from '../../../../lib/security/decorators';
import { SecurityPolicies } from '../../../../lib/security/SecurityPolicies';
import { CommandController, type ReasonLine } from '../../../../lib/command/CommandController';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../api/command';
import { MqlApi, type MqlOneResult } from '../../../../api/mql';
import { MixinApi } from '../../../../api/mixin';
import { PerceptionApi } from '../../../../api/perception';
import { MessageApi } from '../../../../api/message';
import { CommandLineApi } from '../../../../api/command-line';
import { GrammarApi } from '../../../../api/grammar';
import { Mml } from '../../../../api/mml';
import { ExecutionContextApi } from '../../../../api/execution-context';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { StuffApi } from '../../../../api/stuff';
import { CultureApi } from '../../../../api/culture';
import type { Language } from '../../../../lib/culture/Language';
import type { AetherHosted } from '../../../../lib/augmentation/AetherHosted';
import type { ReadAsk, ReadDone, Reading, ReadRefusal, Readable } from '../../../../lib/description/Readable';
import BooksApp from '../../BooksApp';
import TextCatalogue from '../../catalogue/TextCatalogue';
import type { TextContentsEntry, TextCopy, TextLine, TextPage } from '../../../../lib/document/Text';
import type { TextPageBody, TextPageFrame } from '@saxonberg/types';
import { CardApi } from '../../../../api/card';
import { Quantity } from '../../../../lib/quantity';
import { DefaultCalendar } from '../../../../lib/time/DefaultCalendar';

const TOPIC = 'sense.survey';

/** What serves the texts. */
const TEXT_CATALOGUE = '/platform/idea/catalogue/TextCatalogue';

interface ReadModel extends CommandModel {
  target: MqlOneResult;
  /** A place in it, as typed (`page 3`, `kings 14:3`): the text reads it. */
  place?: string;
  next?: boolean;
  back?: boolean;
  contents?: boolean;
  /** `--find <words>`: what to look for, as typed. */
  words?: string;
  /** Their phone's copy, whatever is in reach. */
  phone?: boolean;
  /** `--in <language>`: a language's handle. */
  language?: string;
}

export default class ReadController extends CommandController<ReadModel> {
  async execute(model: ReadModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const target = model.phone === true ? null : (model.target?.stuff ?? null);

    if (!target) {
      const raw = model.target?.raw ?? '';
      const copy = await this.phoneCopy(raw, model, context);
      if (copy === 'answered') return;
      if (copy !== null) return this.readCopy(copy, null, model, context);
      // ⭐ Nothing answers to the first word, and more was typed: a name of two
      // words nobody quoted (`read city directory`), said as the binder says it.
      if (model.place !== undefined && model.place !== '' && !/^page\s/i.test(model.place)) {
        return this.unquoted(raw, model.place, context);
      }
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You don't see any '${raw}' to read.`)
        .send();
      context.note({
        kind: 'empty-result',
        field: 'target',
        query: raw,
      });
      return;
    }

    if (!MixinApi.isReadable(target)) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`There is nothing written on ${Mml.thing(target)}.`)
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'not-marked',
        detail: 'target bears no marks',
      });
      return;
    }

    return this.readCopy(target, target, model, context);
  }

  /**
   * ⭐ The copy on the reader's phone that `raw` names, null when no text answers
   * to it, or `answered` when one does and they have been told why it will not
   * open. ⛔ What leads to the app answers this verb alone, here and below: the
   * app trusts the verb, so a helper anybody could call would be its open door.
   */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private async phoneCopy(raw: string, model: ReadModel, context: CommandContext): Promise<Readable | 'answered' | null> {
    const giver = context.commandGiver;
    if (!MixinApi.isHasLine(giver)) return null;
    const app = this.booksOf(giver);
    if (app === null) {
      // Without the app, a word that names a text is told how to get it back.
      const texts = StuffApi.singletonSync(TEXT_CATALOGUE, () => new TextCatalogue());
      if (model.phone !== true && (await texts.named(raw)).kind === 'none') return null;
      this.refuse(context, { ok: false, reason: 'no-books-app' });
      return 'answered';
    }
    const named = await app.copyNamed(raw);
    if (named === null) return null;
    if (named.ok) return named.copy;
    this.refuse(context, giver.appRefusal(app) ?? (named.reason === 'not-kept' ? { ...named, facts: { ...named.facts, word: raw } } : named));
    return 'answered';
  }

  /** The Books app on a reader's line, or null. */
  private booksOf(reader: Stuff): BooksApp | null {
    return MixinApi.isHasLine(reader)
      ? reader.getHostedApp((app): app is Stuff & AetherHosted & BooksApp => app instanceof BooksApp)
      : null;
  }

  /** Read `copy` — the thing it is, when it is one — and say what it says. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private async readCopy(copy: Readable, target: Stuff | null, model: ReadModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const ask = this.askOf(model);
    const read = model.language !== undefined && ask?.turn !== undefined
      ? await this.turnedIn(copy, model.language, ask.turn, context)
      : await this.inLanguage(await copy.readFor(giver, ask), model, context);
    if (read === null) return;
    if (!read.ok) {
      // ⭐ The first word found it, and the rest was the rest of its name.
      const named = `${model.target.raw ?? ''} ${model.place ?? ''}`;
      if ((read.reason === 'not-in-text' || read.reason === 'not-a-book') && (await this.answersTo(target, named, giver))) {
        return this.unquoted(model.target.raw ?? '', model.place!, context);
      }
      return target === null ? this.refuse(context, read) : this.refused(target, read, context);
    }
    // ⭐ Written content earns draw (standing plan D7): what was read is the
    // text its row authored — noted as a text, beside the thing it is on.
    // ⛔ Nothing is noted of what somebody reads on their phone.
    if (target !== null) ExecutionContextApi.notePresence('text', target.getTemplatePath() ?? '');

    const facts = read.facts;
    if (facts.kind === 'page' || facts.kind === 'contents' || facts.kind === 'places') {
      const page = await this.pageFrame(facts, this.typedFor(giver, model, target, facts.kind), target);
      CardApi.open(context, 'book', { key: 'book', title: page.title, payload: { kind: 'textPage', page } });
    }
    const it = target === null ? null : Mml.thing(target);
    const say = (line: Mml): void => {
      MessageApi.scene(giver).topic(TOPIC).toSelf(line).send();
    };
    switch (facts.kind) {
      case 'screen':
      case 'device':
      case 'marks':
        // Only a thing is a screen, or bears marks.
        return it === null ? undefined : this.sayMarks(it, facts, say);
      case 'page': {
        say(this.pageLines(it ?? Mml.text(facts.page.title), facts.page));
        // ⭐ Its language is named by the one row every copy of it answers with.
        if (facts.page.body.kind === 'closed') {
          return this.refuse(context, { ok: false, reason: 'language-closed', facts: { language: facts.page.body.language } });
        }
        if (facts.device !== null) say(Mml.compose`It bears ${facts.device}.`);
        if (facts.taught !== null) say(Mml.text(facts.taught));
        return;
      }
      case 'contents':
        return say(this.contentsLines(facts));
      case 'places':
        return this.sayRows(context, this.placeRows(facts));
      default: {
        const never: never = facts;
        return never;
      }
    }
  }

  /** What a screen shows, or what is written on a thing that has no pages. */
  private sayMarks(it: Mml, facts: Extract<Reading, { kind: 'screen' | 'device' | 'marks' }>, say: (line: Mml) => void): void {
    switch (facts.kind) {
      case 'screen':
        return say(facts.shown === null ? Mml.compose`${it.capitalized()} is dark.` : Mml.compose`${it.capitalized()} reads: ${facts.shown}`);
      case 'device':
        return say(
          facts.hasText
            ? Mml.compose`${it.capitalized()} bears ${facts.device}. There is writing on it too, but you cannot make it out.`
            : Mml.compose`${it.capitalized()} bears ${facts.device}.`,
        );
      case 'marks': {
        const { text, device, taught } = facts;
        say(
          text.length > 0 && device !== null
            ? Mml.compose`${it.capitalized()} reads: ${text} It bears ${device}.`
            : text.length > 0
              ? Mml.compose`${it.capitalized()} reads: ${text}`
              : device !== null
                ? Mml.compose`${it.capitalized()} bears ${device}.`
                : Mml.compose`${it.capitalized()} is blank.`,
        );
        // What reading wrote into the reader — after the marks.
        if (taught !== null) say(Mml.text(taught));
      }
    }
  }

  /**
   * What was read, or — with `--in <language>` — the same place in a translation,
   * on the reader's phone: no copy holds a tongue it was not printed in. Null
   * when they have been answered.
   */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private async inLanguage(
    read: ReadDone | ReadRefusal,
    model: ReadModel,
    context: CommandContext,
  ): Promise<ReadDone | ReadRefusal | null> {
    if (model.language === undefined || !read.ok || read.facts.kind !== 'page') return read;
    const into = await this.translator(model.language, context);
    return into === null ? null : into.app.translated(read.facts.page.title, read.facts.stands, into.language);
  }

  /** `--next --in <language>`: the pages turned are the translation's. Null when they have been answered. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private async turnedIn(copy: Readable, word: string, turn: 'next' | 'back', context: CommandContext): Promise<ReadDone | ReadRefusal | null> {
    const into = await this.translator(word, context);
    return into === null ? null : into.app.translatedOn(copy, into.language, turn);
  }

  /** The language a word names, and the app that opens a text in it; null when they have been told what is wrong. */
  private async translator(word: string, context: CommandContext): Promise<{ app: BooksApp; language: Language } | null> {
    const language = await this.named(context, await CultureApi.languages().languageNamed(word), 'language', word);
    if (language === null) return null;
    const app = this.booksOf(context.commandGiver);
    if (app !== null) return { app, language };
    this.refuse(context, { ok: false, reason: 'no-books-app' });
    return null;
  }

  /** *"coat" is in 5 places in the Book of Jeruel:* and a line to each it lists. */
  private placeRows({ words, title, found }: Extract<Reading, { kind: 'places' }>): ReasonLine[] {
    const { count, places, more } = found;
    if (count === 0) return [{ reason: 'words-nowhere', facts: { words, title } }];
    return [
      { reason: 'words-found', facts: { words, title, count } },
      ...places.map(({ cite, excerpt }) => ({ reason: 'words-place', facts: { place: GrammarApi.cap(cite), excerpt } })),
      ...(more === null ? [] : [{ reason: 'and-more', facts: { count: more } }]),
    ];
  }

  /** A name of more than one word, typed bare: how to quote it, in the binder's own hint. */
  private unquoted(raw: string, rest: string, context: CommandContext): void {
    const quoted = `read "${raw} ${rest}"`;
    context.note({ kind: 'command-rejected', reason: 'bind-failed', detail: quoted, suggestion: quoted });
  }

  /** Whether `words`, whole, are one of the names the thing — or the copy on their phone — goes by. */
  @CallSecurity(SecurityPolicies.SelfOnly)
  private async answersTo(target: Stuff | null, words: string, giver: Stuff): Promise<boolean> {
    if (target === null) return (await this.booksOf(giver)?.copyNamed(`"${words.trim()}"`))?.ok === true;
    const keywords = MixinApi.isPerceptible(target) ? target.getKeywords() : [];
    // Quoted: the name whole, never the start of one.
    return GrammarApi.nameAmong(`"${words.trim()}"`, [{ value: target, keywords, title: target.getPresentation() }]).kind === 'one';
  }

  /** What was typed beyond the thing's name, or nothing. */
  private askOf(model: ReadModel): ReadAsk | undefined {
    // ⭐ Whatever else was typed goes with it: two words nobody quoted (`--find
    // wyvern hide`) are a word to look for and a place, and the text says it has no such place.
    if (model.words !== undefined) return { find: model.words, ...(model.place !== undefined && model.place.trim() !== '' ? { place: model.place } : {}) };
    if (model.contents === true) return { contents: true };
    if (model.place !== undefined && model.place.trim() !== '') return { place: model.place };
    if (model.next === true) return { turn: 'next' };
    if (model.back === true) return { turn: 'back' };
    return undefined;
  }

  /**
   * One page: its heading, then what is on it. ⭐ A part somebody has only
   * described, or that is missing, is headed by its own name alone and set in
   * italic; a torn page is its stub and nothing else.
   */
  private pageLines(it: Mml, page: TextPage): Mml {
    const { body } = page;
    const total = page.pages.toLocaleString('en-US');
    const number = page.page?.toLocaleString('en-US') ?? null;
    if (body.kind === 'torn') return Mml.text(this.tornLine(page));
    const about = body.kind === 'described' || body.kind === 'missing';
    const heading = [about && page.label !== '' ? '' : page.title, page.label, number === null ? '' : `page ${number} of ${total}`];
    const lines: Mml[] = [Mml.text(heading.filter((h) => h !== '').join(' · '))];
    if (page.called !== null) lines.push(Mml.em(page.called));
    switch (body.kind) {
      case 'lines':
        for (const l of body.lines) if (l.text !== null) lines.push(this.verse(l, body.numbered));
        break;
      case 'described':
        lines.push(Mml.em(body.text));
        break;
      case 'missing':
        lines.push(Mml.em(body.note));
        break;
      case 'hands':
        lines.push(Mml.text(body.hands.map((h) => `(in ${h.whose}) ${h.passages.join(' / ')}`).join(' / ')));
        break;
      case 'blank':
        // Named as whoever reads it knows it, so it is composed and not joined.
        return Mml.compose`${this.joined(lines)}\n${it.capitalized()} is blank.`;
      case 'closed':
        break;
    }
    return this.joined(lines);
  }

  /** One line as it is set: its number, and its words with what the author set apart in italic. */
  private verse({ id, text, runs }: TextLine, numbered: boolean): Mml {
    const words = runs === undefined ? Mml.text(text!) : this.joined(runs.map((r) => (r.em ? Mml.em(r.text) : Mml.text(r.text))), '');
    return numbered ? Mml.compose`${id} ${words}` : words;
  }

  /** What is in it, a line to a part, or to a described run of them: described ones italic, a missing one said to be. */
  private contentsLines(of: Extract<Reading, { kind: 'contents' }>): Mml {
    const heading = `${of.title} · ${of.pages.toLocaleString('en-US')} ${of.pages === 1 ? 'page' : 'pages'}`;
    return this.joined([Mml.text(heading), ...of.entries.flatMap((e) => (e.listed === null ? [] : [this.contentsLine(e, e.listed)]))]);
  }

  private contentsLine(entry: TextContentsEntry, name: string): Mml {
    const where = entry.state === 'missing' ? 'missing' : `page ${entry.page.toLocaleString('en-US')}`;
    // A numbered part that has a title too (*article II*) is listed by both.
    const title = entry.title === null || name.endsWith(entry.title) ? '' : entry.title;
    const line = [name, title, where].filter((w) => w !== '').join(' · ');
    return entry.state === 'described' ? Mml.em(line) : Mml.text(line);
  }

  private tornLine({ page, pages }: TextPage): string {
    return `Page ${page?.toLocaleString('en-US')} of ${pages.toLocaleString('en-US')} has been torn out; a stub of it is left at the spine.`;
  }

  // ---------- the page, on the card ----------

  /**
   * What a reader types to have this copy open: the words they named it by,
   * which found it, and what goes at the end of the line to have the same copy
   * again. ⭐ One that was clicked is called as the reader would name it, so the
   * buttons show a line somebody could type ({@link wordsNaming}).
   */
  private typedFor(giver: CommandContext['commandGiver'], model: ReadModel, target: Stuff | null, kind: 'page' | 'contents' | 'places'): { open: string; tail: string } {
    const typed = model.target?.raw ?? '';
    const word = target === null ? typed.trim() : this.wordsNaming(target, typed, giver);
    const translated = kind === 'page' && model.language !== undefined ? ` --in ${model.language}` : '';
    return { open: `read ${/\s/.test(word) ? `"${word}"` : word}`, tail: `${target === null ? ' --phone' : ''}${translated}` };
  }

  /**
   * What `giver` would type to name `thing`: the words they typed, when they are
   * words (they found it already); for one that was clicked, or a seed
   * (`$focus`), its own word, when that finds it and nothing else they perceive
   * in reach; else its id.
   */
  private wordsNaming(thing: Stuff, typed: string, giver: CommandContext['commandGiver']): string {
    const words = typed.trim();
    if (/^[\p{L}\p{N}]/u.test(words)) return words;
    const own = MixinApi.isPerceptible(thing) ? thing.getPrimaryKeyword() : undefined;
    if (own !== undefined) {
      const found = PerceptionApi.perceived(giver, MqlApi.resolveMany(own, { commandGiver: giver, scope: '~reachable' }).stuff);
      if (found.length === 1 && found[0]!.stuffId === thing.stuffId) return own;
    }
    return `#${thing.stuffId}`;
  }

  /**
   * The reading page. ⛔ It is made of what the copy answered and nothing else:
   * where the page stands in the text (`stands`) is never in it, since a
   * part's id can be a word the reader may not read.
   */
  private async pageFrame(
    facts: Extract<Reading, { kind: 'page' | 'contents' | 'places' }>,
    { open, tail }: { open: string; tail: string },
    target: Stuff | null,
  ): Promise<TextPageFrame> {
    const at = (place: string): string => `${open} ${place}${tail}`;
    const page = `${open}${tail}`;
    const contents = at('--contents');
    const find = `${page} --find `;
    switch (facts.kind) {
      case 'page': {
        const { offers, copy } = facts.page;
        const translated = tail.includes(' --in ');
        return {
          title: facts.page.title,
          heading: [...facts.page.heading],
          called: facts.page.called,
          page: facts.page.page,
          pages: facts.page.pages,
          body: await this.pageBody(facts.page, target),
          footer: this.footer(copy),
          commands: {
            again: page,
            page: null,
            back: offers.back ? at('--back') : null,
            next: offers.next ? at('--next') : null,
            // What is in it, and a search, are of the copy itself, never of a translation opened from it.
            contents: offers.contents && !translated ? contents : null,
            find: offers.find && !translated ? find : null,
          },
        };
      }
      case 'contents':
        return {
          title: facts.title,
          heading: [],
          called: null,
          page: null,
          pages: facts.pages,
          body: {
            kind: 'contents',
            entries: facts.entries.map((e) => ({
              name: e.name,
              label: e.label,
              title: e.title === null || e.name === e.title ? null : e.title,
              number: /^\d+$/.test(e.id) ? e.id : null,
              depth: e.depth,
              state: e.state,
              page: e.state === 'missing' ? null : e.page,
              here: e.at === facts.here,
              open: at(e.typed),
            })),
          },
          footer: this.footer(facts.copy),
          commands: { again: contents, page, back: null, next: null, contents, find: facts.copy === 'live' ? find : null },
        };
      case 'places': {
        const { words, title, found } = facts;
        const [line, ...rest] = await Promise.all(this.placeRows(facts).map((row) => this.worded(row)));
        return {
          title: GrammarApi.cap(title),
          heading: [],
          called: null,
          page: null,
          pages: facts.pages,
          body: {
            kind: 'places',
            line: line!,
            places: found.places.map(({ cite, excerpt }) => ({ cite: GrammarApi.cap(cite), excerpt, open: at(cite) })),
            more: rest[found.places.length] ?? '',
          },
          footer: this.footer('live'),
          commands: { again: `${find}${CommandLineApi.word(words)}`, page, back: null, next: null, contents: facts.contents ? contents : null, find },
        };
      }
    }
  }

  private async pageBody(page: TextPage, target: Stuff | null): Promise<TextPageBody> {
    const { body } = page;
    switch (body.kind) {
      case 'lines':
        return {
          kind: 'lines',
          lines: body.lines.flatMap(({ id, text, runs }) => (text === null ? [] : [{ id, text, ...(runs === undefined ? {} : { runs: runs.map((r) => ({ ...r })) }) }])),
          numbered: body.numbered,
          marked: page.line,
        };
      case 'described':
        return { kind: 'described', text: body.text };
      case 'missing':
        return { kind: 'missing', note: body.note };
      case 'hands':
        return { kind: 'hands', hands: body.hands.map(({ whose, passages }) => ({ whose, passages: [...passages] })) };
      case 'blank':
        return { kind: 'blank', line: `${GrammarApi.cap(target === null ? page.title : target.getPresentation())} is blank.` };
      case 'torn':
        return { kind: 'torn', line: this.tornLine(page) };
      case 'closed':
        return { kind: 'closed', line: await this.worded({ reason: 'language-closed', facts: { language: body.language } }) };
    }
  }

  /** How old the copy is: the day it was printed, or that it never is. */
  private footer(copy: TextCopy): string {
    if (copy === 'live') return 'always current';
    if (copy === 'handwritten') return '';
    return `printed ${DefaultCalendar.singleton().formatDate(Quantity.of(copy.printedAtS, 's'), '{day} {month}')}`;
  }

  /** A reason's row, as plain words. */
  private async worded({ reason, facts }: ReasonLine): Promise<string> {
    const said = await CommandApi.wordReason(reason, facts);
    if (said === null) throw new Error(`ReadController: the row '${reason}' did not word`);
    return Mml.stripTags(said.line.toString());
  }

  /** Lines that say the same to any reader, as one. ⚠ Joined as they are: composed one onto the last, a Bible's contents are deeper than the stack. */
  private joined(lines: readonly Mml[], between = '\n'): Mml {
    return Mml.fromMarkup(lines.map((l) => l.toString()).join(between));
  }

  /** The words for a refused read, and its note; most are their reason's row. */
  protected refused(target: Stuff, refusal: ReadRefusal, context: CommandContext): void {
    const it = Mml.thing(target);
    let line: Mml;
    let detail: string;
    switch (refusal.reason) {
      case 'not-a-book':
        line = Mml.compose`${it.capitalized()} has no pages to turn to.`;
        detail = 'only a book has pages';
        break;
      case 'too-dark-to-read':
        line = Mml.compose`There is writing on ${it}, but you cannot make out a word of it in this light.`;
        detail = 'inked marks need light';
        break;
      case 'no-channel-for-marks':
        line = Mml.compose`There is writing on ${it}, but you have no way to make it out.`;
        detail = 'no sense reaches these marks';
        break;
      default:
        return this.refuse(context, refusal);
    }
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(line).send();
    context.note({ kind: 'controller-rejected', reason: refusal.reason, detail });
  }
}
