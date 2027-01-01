/**
 * JobApplyController — `job apply <#|title> [--for <position>]…`: apply
 * through an ad (hiring W2); and `job apply [for <position>] [at
 * <organization>]`: ask for a job going where you stand, as shipped.
 *
 * ⭐ **The player moves first.** An ad or an opening is something you can
 * read — `job ads`, a help-wanted card — and you ask. The employer decides:
 * a person-run house reviews the application and appoints or declines; a
 * house run by somebody who is not a player takes you on the spot; a seat
 * that hires members of a guild points you to the guild.
 *
 * Input and output only (P5). Through an ad: the ad named on the board
 * where you stand, `EmploymentApi.considerAd` (asked before any question),
 * the questions — which jobs (when the ad has several and none was
 * ticked), then the ad's own, then each ticked job's, each once — and
 * `EmploymentApi.fileApplication`. Every answer is checked as it is typed
 * (`Question.accept`), so a wrong one keeps the question open with its
 * row's words; a cancelled question files nothing, and says so.
 *
 * ⭐⭐ **Standing is conferred by the employer.** Every refusal names what
 * lifts it — a refusal you cannot answer is not a rule, it is a wall
 * (`docs/antipatterns.md § A bare COUNT as a permanent gate`).
 */

import { GrammarApi } from '../../../../api/grammar';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../api/command';
import { JobControllerBase, TOPIC } from './JobControllerBase';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { MixinApi } from '../../../../api/mixin';
import { StuffApi } from '../../../../api/stuff';
import { EmploymentApi } from '../../../../api/employment';
import { Refusal } from '../../../../lib/errors';
import { Question } from '../../../../lib/employment/Question';
import { Opening } from '../../../../lib/employment/Opening';
import type { ApplicationVerdict } from '../../../../lib/employment/Organization';

interface ApplyModel extends CommandModel {
  /** The ad — its number in `job ads`, or its title. */
  ad?: string;
  /** `--for`, repeatable: the ad's jobs to apply for. */
  jobs?: string[];
  /** The seat's key (`hand`, `tailor`), optional when only one is going. */
  position?: string;
  /** The house, optional when only one is hiring here. */
  organization?: string;
}

export default class JobApplyController extends JobControllerBase<ApplyModel> {
  async execute(model: ApplyModel, context: CommandContext): Promise<void> {
    const adText = (model.ad ?? '').trim();
    if (adText === '') return this.applyHere(model, context);

    const named = await EmploymentApi.adNamed(context.location ?? null, adText);
    if (named.kind === 'none') return this.refuse(context, new Refusal('hiring-no-such-ad', { what: adText }));
    if (named.kind === 'tie') {
      return this.refuse(context, new Refusal('hiring-ad-ambiguous', { what: adText, ads: named.titles.join('; ') }));
    }
    const adPath = named.one.path;
    // `--for` ticks a job; so does a `for <position>` after the ad.
    let ticked = [...(model.jobs ?? []), ...(model.position ? [model.position] : [])]
      .map((w) => w.trim())
      .filter((w) => w !== '');
    let considered = await EmploymentApi.considerAd(adPath, ticked);
    if (!considered.ok) return this.refuse(context, considered);

    const interactive = context.requireInteractive('the application');
    if (!interactive) return;
    const answers: string[] = [];
    try {
      if (considered.choose) {
        // ⭐ No multi-choice prompt ships (prompt.md): which jobs is a
        // choose-any-of question, checked as any other.
        const which = new Question({ ask: 'Which jobs?', kind: 'any-of', choices: [...considered.choices] });
        const picked = await interactive.promptText(which.promptLine(), {
          validate: (typed) => this.checked(which, typed, 'hiring-no-jobs-ticked'),
        });
        const accepted = which.accept(picked);
        ticked = accepted.ok ? accepted.value.split(', ') : [];
        considered = await EmploymentApi.considerAd(adPath, ticked);
        if (!considered.ok) return this.refuse(context, considered);
      }
      MessageApi.scene(context.commandGiver)
        .topic(TOPIC)
        .toSelf(Mml.text(`Applying for: ${JobApplyController.applyingFor(considered.jobs)}.`))
        .send();
      for (const question of considered.questions) {
        answers.push(
          await interactive.promptText(question.promptLine(), {
            validate: (typed) => this.checked(question, typed, null),
          }),
        );
      }
    } catch {
      // @quiet the applicant cancelled a question, it timed out, or the
      // host dropped: nothing is filed, and they are told so (P3).
      return this.refuse(context, new Refusal('hiring-cancelled'));
    }

    const filed = await EmploymentApi.fileApplication({ ad: adPath, jobs: ticked, answers });
    if (!filed.ok) return this.refuse(context, filed);
    // ⭐ One line per house (paths D7): its number is the house's own.
    const lines = filed.filed.map(
      (a) =>
        `Your application ${String(a.n)} to ${a.organizationLabel} is filed. ` +
        `${GrammarApi.cap(a.reviewer)} will read it.`,
    );
    MessageApi.scene(context.commandGiver).topic(TOPIC).toSelf(Mml.text(lines.join('\n'))).send();
  }

  /**
   * ⭐ An answer checked as it is typed: `true`, or the row's words for why
   * not — and the question stays open. `empty` is the which-jobs
   * question's own row when it has one.
   */
  private async checked(question: Question, typed: string, empty: string | null): Promise<true | string> {
    const answer = question.accept(typed);
    if (answer.ok) return true;
    const code = answer.kind === 'empty' && empty !== null ? empty : `hiring-answer-${answer.kind}`;
    const facts =
      answer.kind === 'not-a-choice'
        ? { question: question.ask, words: GrammarApi.joinList(answer.words), choices: question.choices.join(', ') }
        : code === empty
          ? {}
          : { question: question.ask };
    const worded = await CommandApi.wordReason(code, facts);
    return worded === null ? question.promptLine() : Mml.flatten(worded.line.toString());
  }

  /** *member (the Moderators' Guild)* · *hand and porter (the testbed chandlery)*. */
  private static applyingFor(jobs: readonly { organizationLabel: string; position: { noun?: string; key: string } }[]): string {
    return JobApplyController.byEmployer(
      jobs.map((j) => ({ noun: j.position.noun ?? j.position.key, organizationLabel: j.organizationLabel })),
    )
      .map(([label, nouns]) => `${GrammarApi.joinList(nouns)} (${label})`)
      .join('; ');
  }

  /** Jobs grouped by employer, in the order first named. */
  private static byEmployer(
    jobs: readonly { noun: string; organizationLabel: string }[],
  ): [string, string[]][] {
    const out = new Map<string, string[]>();
    for (const j of jobs) out.set(j.organizationLabel, [...(out.get(j.organizationLabel) ?? []), j.noun]);
    return [...out];
  }

  /**
   * `job apply [for <position>] [at <organization>]` — an opening going
   * where you stand (or a seat that hires from a guild): taken on the spot
   * where the house hires that way; else pointed to its ad or its guild.
   */
  private async applyHere(model: ApplyModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const wantPosition = (model.position ?? '').trim();
    const wantHouse = (model.organization ?? '').trim();

    // ⭐ Bare, it is the opening going where you stand — as shipped. Named
    // (a seat, a house), it may also be a seat that hires from a guild
    // anywhere (`job apply for constable at /compact/executive/organization/constabulary`), which
    // points to the guild.
    const here = await EmploymentApi.noticesAt(context.location ?? null);
    let openings: Opening[] =
      wantPosition || wantHouse ? [...(await EmploymentApi.boardAt(context.location ?? null)).openings] : [...here];
    // ⭐ The house and the position, NAMED by the one rule (naming
    // overhaul D-C5): `job apply cook at the yard office` — or by its path.
    if (wantHouse) {
      const named = wantHouse.startsWith('/')
        ? null
        : EmploymentApi.organizationNamed(wantHouse, openings.map((o) => o.organizationPath));
      const keep =
        named === null ? [wantHouse] : named.kind === 'one' ? [named.one] : named.kind === 'tie' ? named.tie : [];
      openings = openings.filter((o) => keep.includes(o.organizationPath));
    }
    if (wantPosition) {
      const named = GrammarApi.nameAmong(
        wantPosition,
        openings.map((o) => ({
          value: o,
          keywords: [o.position.key, o.position.key.replace(/-/g, ' '), ...(o.position.noun ? [o.position.noun.toLowerCase()] : [])],
          title: o.position.key,
        })),
      );
      openings = named.kind === 'one' ? [named.one] : named.kind === 'tie' ? named.tie : [];
    }

    if (openings.length === 0) {
      // ⚠ Say what IS going here, when anything is. "Nothing going" and
      // "not that one" are different facts and a player can act on the
      // second.
      const line =
        here.length === 0
          ? "There's no work going here."
          : `No such opening here. Going: ${here.map((o) => o.position.key).join(', ')}.`;
      return this.fail(context, line, 'no-opening');
    }
    // ⭐ A seat there is no money for is offered to nobody (alpha-money D9).
    openings = openings.filter((o) => o.paid);
    if (openings.length === 0) return this.fail(context, Opening.NOT_HIRING, 'no-opening');
    if (openings.length > 1) {
      return this.fail(
        context,
        `Apply for which? ${openings.map((o) => `${o.position.key} — ${o.wants()}`).join('; ')}.`,
        'ambiguous-opening',
      );
    }

    const opening = openings[0]!;
    const house =
      // A relation resolved at the act (the scan sweep): not booted.
      await StuffApi.singleton(opening.organizationPath).catch(() => null);
    if (!house || !MixinApi.isOrganization(house)) {
      return this.fail(context, "That house isn't hiring.", 'no-opening');
    }

    // ⭐ The house decides and hires in one act (D9): the criteria and the
    // mode are the model's, so a replaced controller cannot hire past them.
    const verdict = await house.apply(giver, opening.position.key);
    if (!verdict.ok) {
      if (verdict.kind === 'reviewed' || verdict.kind === 'members') return this.refuse(context, verdict);
      const noun = opening.position.noun ?? opening.position.key;
      if (verdict.kind === 'member') {
        return this.refuse(
          context,
          new Refusal('hiring-not-member', {
            who: 'You',
            position: noun,
            organization: opening.houseLabel,
            guild: verdict.guild,
          }),
        );
      }
      return this.fail(context, JobApplyController.refusal(verdict, opening), verdict.kind);
    }

    // Being taken on is not being on shift: the chart, not the clock.
    const noun = opening.position.noun ?? opening.position.key;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`You are taken on as ${noun} at ${house.label()}. \`clock on\` when you're ready to start; \`clock off\` pays you.`,
      )
      .toPeers(Mml.compose`${Mml.actor(giver)} is taken on as ${noun}.`)
      .send();
  }

  /** ⭐ The refusal, with its number and what lifts it. */
  private static refusal(
    verdict: Exclude<ApplicationVerdict, { ok: true } | { kind: 'reviewed' | 'members' | 'member' }>,
    opening: Opening,
  ): string {
    switch (verdict.kind) {
      case 'already-held':
        return 'You already hold that job.';
      case 'no-opening':
        return 'That seat is taken.';
      case 'not-employable':
        return "You can't hold a job.";
      case 'gigs':
        return (
          `They ask for ${String(verdict.wanted)} completed ` +
          `${verdict.wanted === 1 ? 'gig' : 'gigs'}; you have ` +
          `${String(verdict.held)}. Finish ${String(verdict.wanted - verdict.held)} more ` +
          `off a noticeboard and ask again.`
        );
      case 'band':
        return (
          `They ask for a ${verdict.wanted} hand at ${verdict.discipline}; ` +
          `you are ${verdict.held}. Practicing lifts it.`
        );
      default:
        return `Not this time. They ask ${opening.wants()}.`;
    }
  }
}
