/**
 * JobAdController — `job ad <#|title>`: read an ad (hiring W2) — its
 * title, who posted it, its lines, its jobs (each with its employer and
 * who reviews it) and how many questions it asks.
 *
 * Input and output only: the ad named on the board where you stand
 * (`EmploymentApi.adNamed` — a number, or a title unambiguous here — or
 * by its document path from anywhere, the front page's link, G15), laid
 * out in the transcript's shape. A name that is no ad here, or a title two
 * ads share, is refused by its reason row.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { JobControllerBase } from './JobControllerBase';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { EmploymentApi } from '../../../../api/employment';
import { Refusal } from '../../../../lib/errors';

interface AdModel extends CommandModel {
  /** The ad's number in `job ads`, or its title. */
  ad?: string;
}

export default class JobAdController extends JobControllerBase<AdModel> {
  async execute(model: AdModel, context: CommandContext): Promise<void> {
    const what = (model.ad ?? '').trim();
    // G15: a `/`-leading value is the ad's document path, read from anywhere.
    const named = await EmploymentApi.adNamed(context.location ?? null, what, { reading: true });
    if (named.kind === 'none') return this.refuse(context, new Refusal('hiring-no-such-ad', { what }));
    if (named.kind === 'tie') {
      return this.refuse(context, new Refusal('hiring-ad-ambiguous', { what, ads: named.titles.join('; ') }));
    }
    const listing = named.one;
    const { ad } = listing;
    const lines = [`${ad.title} — posted by ${listing.posterLabel}`, ...ad.lines];
    const jobLine = (j: (typeof listing.jobs)[number]): string => {
      const noun = j.position.noun ?? j.position.key;
      const where = j.organizationPath === ad.postedBy ? '' : ` at ${j.organizationLabel}`;
      return `${noun}${where} — reviewed by ${j.reviewer}.`;
    };
    if (listing.jobs.length === 1) {
      lines.push(`Job: ${jobLine(listing.jobs[0]!)}`);
    } else {
      lines.push('Jobs:', ...listing.jobs.map((j) => `  ${jobLine(j)}`));
    }
    // Every question any of its jobs could ask, each once.
    const questions = ad.questionsFor(listing.jobs.map((j) => j.position));
    const optional = questions.filter((q) => q.optional).length;
    const asked = questions.filter((q) => !q.optional).length;
    const count =
      questions.length === 0
        ? 'none.'
        : asked === 0
          ? `${String(optional)}, optional.`
          : optional === 0
            ? `${String(asked)}.`
            : `${String(asked)}, plus ${String(optional)} optional.`;
    lines.push(`Questions: ${count}`);
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\n${lines.join('\n')}\n`))
      .send();
  }
}
