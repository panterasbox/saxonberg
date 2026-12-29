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

import { CommandController, type ReasonLine } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { MixinApi } from '../../../../api/mixin';
import { MessageApi } from '../../../../api/message';
import { GrammarApi } from '../../../../api/grammar';
import { Mml } from '../../../../api/mml';
import { ExecutionContextApi } from '../../../../api/execution-context';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { StuffApi } from '../../../../api/stuff';
import { CultureApi } from '../../../../api/culture';
import type { AetherHosted } from '../../../../lib/augmentation/AetherHosted';
import type { ReadAsk, ReadDone, Reading, ReadRefusal, Readable } from '../../../../lib/description/Readable';
import BooksApp from '../../BooksApp';
import TextCatalogue from '../../catalogue/TextCatalogue';
import type { TextContentsEntry, TextPage } from '../../../../lib/document/Text';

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
   * open.
   */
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
  private async readCopy(copy: Readable, target: Stuff | null, model: ReadModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const read = await this.inLanguage(await copy.readFor(giver, this.askOf(model)), model, context);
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
  private async inLanguage(
    read: ReadDone | ReadRefusal,
    model: ReadModel,
    context: CommandContext,
  ): Promise<ReadDone | ReadRefusal | null> {
    if (model.language === undefined || !read.ok || read.facts.kind !== 'page') return read;
    const language = await this.named(context, await CultureApi.languages().languageNamed(model.language), 'language', model.language);
    if (language === null) return null;
    const app = this.booksOf(context.commandGiver);
    if (app === null) {
      this.refuse(context, { ok: false, reason: 'no-books-app' });
      return null;
    }
    return app.translated(read.facts.page.title, read.facts.stands, language);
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
  private async answersTo(target: Stuff | null, words: string, giver: Stuff): Promise<boolean> {
    if (target === null) return (await this.booksOf(giver)?.copyNamed(`"${words.trim()}"`))?.ok === true;
    const keywords = MixinApi.isPerceptible(target) ? target.getKeywords() : [];
    // Quoted: the name whole, never the start of one.
    return GrammarApi.nameAmong(`"${words.trim()}"`, [{ value: target, keywords, title: target.getPresentation() }]).kind === 'one';
  }

  /** What was typed beyond the thing's name, or nothing. */
  private askOf(model: ReadModel): ReadAsk | undefined {
    if (model.words !== undefined) return { find: model.words };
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
    if (body.kind === 'torn') {
      return Mml.text(`Page ${number} of ${total} has been torn out; a stub of it is left at the spine.`);
    }
    const about = body.kind === 'described' || body.kind === 'missing';
    const heading = [about && page.label !== '' ? '' : page.title, page.label, number === null ? '' : `page ${number} of ${total}`];
    const lines: Mml[] = [Mml.text(heading.filter((h) => h !== '').join(' · '))];
    switch (body.kind) {
      case 'lines':
        for (const l of body.lines) if (l.text !== null) lines.push(Mml.text(body.numbered ? `${l.id} ${l.text}` : l.text));
        break;
      case 'described':
        lines.push(Mml.em(body.text));
        break;
      case 'missing':
        lines.push(Mml.em(body.note));
        break;
      case 'hands':
        lines.push(Mml.text(body.text));
        break;
      case 'blank':
        lines.push(Mml.compose`${it.capitalized()} is blank.`);
        break;
      case 'closed':
        break;
    }
    return this.joined(lines);
  }

  /** What is in it, a line to a part: described ones italic, a missing one said to be. */
  private contentsLines(of: Extract<Reading, { kind: 'contents' }>): Mml {
    const heading = `${of.title} · ${of.pages.toLocaleString('en-US')} ${of.pages === 1 ? 'page' : 'pages'}`;
    return this.joined([Mml.text(heading), ...of.entries.map((e) => this.contentsLine(e))]);
  }

  private contentsLine(entry: TextContentsEntry): Mml {
    const where = entry.state === 'missing' ? 'missing' : `page ${entry.page.toLocaleString('en-US')}`;
    // A numbered part that has a title too (*article II*) is listed by both.
    const title = entry.title === null || entry.label.endsWith(entry.title) ? '' : entry.title;
    const line = [entry.label, title, where].filter((w) => w !== '').join(' · ');
    return entry.state === 'described' ? Mml.em(line) : Mml.text(line);
  }

  private joined(lines: readonly Mml[]): Mml {
    return lines.slice(1).reduce((all, line) => Mml.compose`${all}\n${line}`, lines[0]!);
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
