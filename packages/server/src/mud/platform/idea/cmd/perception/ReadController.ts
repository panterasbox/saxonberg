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
 * ⭐ **`read` never casts** (controllers-are-io D10). A scroll fires from
 * `recite` — a word every scroll affords, whichever working it carries, so
 * the affordance list still says nothing about what you are holding (D34:
 * verbs key on the visible **kind**; effects on the hidden **class**).
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { MixinApi } from '../../../../api/mixin';
import { MessageApi } from '../../../../api/message';
import { GrammarApi } from '../../../../api/grammar';
import { Mml } from '../../../../api/mml';
import { ExecutionContextApi } from '../../../../api/execution-context';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { ReadAsk, Reading, ReadRefusal } from '../../../../lib/description/Readable';
import type { TextContentsEntry, TextPage } from '../../../../lib/document/Text';

const TOPIC = 'sense.survey';

interface ReadModel extends CommandModel {
  target: MqlOneResult;
  /** A place in it, as typed (`page 3`, `kings 14:3`): the text reads it. */
  place?: string;
  next?: boolean;
  back?: boolean;
  contents?: boolean;
}

export default class ReadController extends CommandController<ReadModel> {
  async execute(model: ReadModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const target = model.target?.stuff ?? null;

    if (!target) {
      const raw = model.target?.raw ?? '';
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

    const read = await target.readFor(giver, this.askOf(model));
    if (!read.ok) {
      // ⭐ The first word found it, and the rest was the rest of its name.
      const named = `${model.target.raw ?? ''} ${model.place ?? ''}`;
      if ((read.reason === 'not-in-text' || read.reason === 'not-a-book') && this.answersTo(target, named)) {
        return this.unquoted(model.target.raw ?? '', model.place!, context);
      }
      return this.refused(target, read, context);
    }
    // ⭐ Written content earns draw (standing plan D7): what was read is the
    // text its row authored — noted as a text, beside the thing it is on.
    ExecutionContextApi.notePresence('text', target.getTemplatePath() ?? '');

    const facts = read.facts;
    const say = (line: Mml): void => {
      MessageApi.scene(giver).topic(TOPIC).toSelf(line).send();
    };
    switch (facts.kind) {
      case 'screen':
        return say(
          facts.shown === null
            ? Mml.compose`${Mml.thing(target).capitalized()} is dark.`
            : Mml.compose`${Mml.thing(target).capitalized()} reads: ${facts.shown}`,
        );
      case 'device':
        return say(
          facts.hasText
            ? Mml.compose`${Mml.thing(target).capitalized()} bears ${facts.device}. There is writing on it too, but you cannot make it out.`
            : Mml.compose`${Mml.thing(target).capitalized()} bears ${facts.device}.`,
        );
      case 'marks': {
        const { text, device, taught } = facts;
        say(
          text.length > 0 && device !== null
            ? Mml.compose`${Mml.thing(target).capitalized()} reads: ${text} It bears ${device}.`
            : text.length > 0
              ? Mml.compose`${Mml.thing(target).capitalized()} reads: ${text}`
              : device !== null
                ? Mml.compose`${Mml.thing(target).capitalized()} bears ${device}.`
                : Mml.compose`${Mml.thing(target).capitalized()} is blank.`,
        );
        // What reading wrote into the reader — after the marks.
        if (taught !== null) say(Mml.text(taught));
        return;
      }
      case 'page': {
        say(this.pageLines(target, facts.page));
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
      default: {
        const never: never = facts;
        return never;
      }
    }
  }

  /** A name of more than one word, typed bare: how to quote it, in the binder's own hint. */
  private unquoted(raw: string, rest: string, context: CommandContext): void {
    const quoted = `read "${raw} ${rest}"`;
    context.note({ kind: 'command-rejected', reason: 'bind-failed', detail: quoted, suggestion: quoted });
  }

  /** Whether `words`, whole, are one of the names the thing goes by. */
  private answersTo(target: Stuff, words: string): boolean {
    const keywords = MixinApi.isPerceptible(target) ? target.getKeywords() : [];
    // Quoted: the name whole, never the start of one.
    return GrammarApi.nameAmong(`"${words.trim()}"`, [{ value: target, keywords, title: target.getPresentation() }]).kind === 'one';
  }

  /** What was typed beyond the thing's name, or nothing. */
  private askOf(model: ReadModel): ReadAsk | undefined {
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
  private pageLines(target: Stuff, page: TextPage): Mml {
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
        lines.push(Mml.compose`${Mml.thing(target).capitalized()} is blank.`);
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
