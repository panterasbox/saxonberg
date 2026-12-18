/**
 * ScoreController — `score`: a character's sheet (first-hour W1). Yourself
 * by default: the card, the glance (Body · Carrying · Money · Work) and your
 * standing. `score <who>`: another character's card through the one
 * viewer-aware redaction seam (`SocialApi.composeCard`) — a player's as
 * your relationship discloses, an authored character's public card, or its
 * whole sheet when you author the place it stands in. This controller only
 * renders.
 *
 * Read-only, self-defaulting (no target ⇒ yourself).
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import type { ProfileCard, ProfileGlance } from '../../../../../api/social';
import type { MqlOneResult } from '../../../../../api/mql';
import { MixinApi } from '../../../../../api/mixin';
import type { BurdenBand } from '../../../../../lib/encumbrance/LoadBearing';

const TOPIC = 'act.deed';

/** The load, in a word or two taken from `i`'s sentences (first-hour D2). */
const LOAD_WORD: Readonly<Record<BurdenBand, string | null>> = {
  none: null,
  light: 'light load',
  fair: 'fair load',
  laden: 'well laden',
  heavy: 'heavily burdened',
  over: 'more than you can bear',
};

export interface ScoreModel extends CommandModel {
  /** Positional: whose sheet. Omit ⇒ yourself. */
  target?: MqlOneResult;
}

export default class ScoreController extends CommandController<ScoreModel> {
  async execute(model: ScoreModel, context: CommandContext): Promise<void> {
    const viewer = context.commandGiver;
    // ⚠ A name that binds nobody is not "no name": it read back your own card as
    // if it were theirs. Somebody signed out is not in the world to be asked.
    if (model.target && model.target.stuff === null) {
      const detail = `Nobody here or online goes by "${model.target.raw}".`;
      MessageApi.scene(viewer).topic(TOPIC).toSelf(Mml.escape(detail)).send();
      context.note({ kind: 'controller-rejected', reason: 'score-no-subject', detail });
      return;
    }
    const target = model.target?.stuff ?? viewer;
    if (!MixinApi.isNotifyPolicy(viewer)) return;
    const card = await viewer.composeProfileCard(target);
    MessageApi.scene(viewer).topic(TOPIC).toSelf(this.render(card)).send();
  }

  /** The glance's four lines, as label and words (first-hour W1). */
  private static glanceLines(g: ProfileGlance): [string, string][] {
    const body = g.body.join(' · ');
    const carrying: string[] = [];
    for (const h of g.hands) {
      if (h.holds !== null) carrying.push(`${h.holds} in ${g.possessive} ${h.slot}`);
    }
    if (carrying.length === 0) carrying.push(`nothing in ${g.possessive} hands`);
    for (const b of g.holders) {
      carrying.push(`${b.holder} (${b.count === 0 ? 'empty' : b.count === 1 ? 'one thing' : `${b.count} things`})`);
    }
    const load = LOAD_WORD[g.load];
    if (load !== null) carrying.push(load);
    const money: string[] = [];
    if (g.coin !== null) money.push(`${g.coin.renderSign()} on ${g.them}`);
    for (const a of g.accounts) money.push(`${a.balance.renderSign()} at ${a.bank}`);
    if (g.accounts.length === 0) money.push(money.length === 0 ? 'no money' : 'no bank account');
    const work = g.work.map((w) => (w.kind === 'job' ? `${w.position} at ${w.at}` : w.title));
    return [
      ['Body', body],
      ['Carrying', carrying.join(' · ')],
      ['Money', money.join(' · ')],
      ['Work', work.length > 0 ? work.join(', ') : 'none yet'],
    ];
  }

  private render(card: ProfileCard): Mml {
    const lines: string[] = [];

    // ⭐ An author's read says why it is whole (first-hour D5).
    if (card.authored) {
      lines.push(Mml.escape(`(You author ${card.authored.extent} — the whole sheet.)`));
    }

    // Header: recognized formal name, else perceived description; on your
    // own sheet, whose account speaks in the Compact (first-hour W1).
    const head = card.nameSurface ? this.fullName(card.nameSurface) : card.header;
    const tail = !card.compact
      ? ''
      : card.compact.isCompact
        ? ' — your Compact character'
        : ` — ${card.compact.name} speaks for your account in the Compact (\`player compact\` to change)`;
    lines.push(Mml.strong(head).toString() + Mml.escape(tail));

    // Observable physicality (one line).
    const physical = [card.species, card.sex, card.pronouns, card.ageStage]
      .filter((v): v is string => !!v)
      .join(', ');
    if (physical) lines.push(Mml.escape(physical));

    // Account / world facts.
    const facts: string[] = [];
    if (card.address) facts.push(card.address);
    if (card.country) facts.push(`From ${card.country}`);
    if (card.status) facts.push(card.status);
    if (card.newness === 'new-arrival') facts.push('new arrival');
    if (facts.length) lines.push(Mml.escape(facts.join(' · ')));

    if (card.flavor) lines.push(Mml.em(card.flavor).toString());

    // Persona (recognition-gated).
    if (card.bio) lines.push(Mml.escape(card.bio));

    // Always-outward standing.
    const standing: string[] = [];
    if (card.renownBand) standing.push(`renown: ${card.renownBand}`);
    if (card.competenceBands?.length) {
      standing.push(
        'skilled: ' +
          card.competenceBands
            .map((c) => `${c.discipline} (${c.band})`)
            .join(', ')
      );
    }
    if (standing.length) lines.push(Mml.escape(standing.join(' · ')));

    // Chronicle (recognized). The entry text is already ProseApi-rendered
    // MML (it can carry `<location>` / name refs), so it is emitted as
    // markup — NOT escaped — while the literal bullet prefix is plain.
    if (card.chronicle) {
      if (card.chronicle.prologue) {
        lines.push(card.chronicle.prologue);
      }
      for (const deed of card.chronicle.deeds) {
        lines.push(`• ${deed}`);
      }
    }

    // ⭐ The glance (first-hour W1): Body · Carrying · Money · Work.
    if (card.glance) {
      lines.push('');
      for (const [label, text] of ScoreController.glanceLines(card.glance)) {
        lines.push(Mml.escape(`  ${label.padEnd(10)}${text}`));
      }
    }

    // Observer-owned annotations (your read).
    if (card.yourLabel) {
      lines.push(Mml.escape(`You filed them under "${card.yourLabel}".`));
    }
    if (card.yourRegard) lines.push(Mml.escape(card.yourRegard));

    // Self-only standing digest.
    if (card.isSelf && card.digest) {
      if (card.glance) lines.push('');
      lines.push(Mml.strong('Your standing').toString());
      const d = card.digest;
      if (d.influence) {
        // ⚠ `play` and `make` are OPTIONAL — account-level, and an account
        // that cannot be resolved yields no figure rather than the
        // per-character one. Interpolating it directly printed
        // `Make: undefined` into player-visible prose, which the type
        // system happily allows inside a template literal. Absent means
        // the segment is omitted; it never becomes a word.
        const parts = [
          ...(d.influence.play ? [`Play: ${d.influence.play}`] : []),
          ...(d.influence.make ? [`Make: ${d.influence.make}`] : []),
          `Renown: ${d.renown ?? 'dormant'}`,
        ];
        lines.push(Mml.escape(parts.join(' · ')));
      }
      if (d.accountShownOn) {
        lines.push(
          Mml.escape(
            `Play, Make and Fund are your account's — they are shown on ${d.accountShownOn}, your Compact character.`
          )
        );
      }
      if (d.traits?.length) {
        lines.push(
          Mml.escape(
            'Traits: ' + d.traits.map((t) => `${t.axis} (${t.band})`).join(', ')
          )
        );
      }
      lines.push(
        Mml.em(
          'See `standing`, `traits`, `competence`, `chronicle` for the full detail.'
        ).toString()
      );
    }

    return Mml.fromMarkup(lines.join('\n'));
  }

  /** Assemble the formal name from the recognized name surface. */
  private fullName(ns: NonNullable<ProfileCard['nameSurface']>): string {
    return [ns.honorific, ns.name, ns.surname, ns.suffix]
      .filter((v): v is string => !!v)
      .join(' ');
  }
}
