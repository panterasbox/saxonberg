/**
 * HouseApplicationsController — `house applications [at <organization>]`:
 * what waits on the jobs you appoint for (hiring W3, D4) — number, who
 * applied, the ad, the jobs of yours they ticked, when.
 *
 * Input and output only: one `EmploymentApi.applicationsAwaiting` read,
 * whose every row is admitted by the live gate (you hold the loaded
 * organization's appointing authority now). A named organization took
 * `mustHoldAppointingAuthority` before this ran; it is resolved here by
 * path or by name exactly as `house appoint` resolves it. The empty case
 * is the transcript's line; the list's lines are modeled on `house
 * application`'s header (G8).
 */

import { HouseControllerBase } from './HouseControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { EmploymentApi } from '../../../../../api/employment';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { StuffApi } from '../../../../../api/stuff';
import { MixinApi } from '../../../../../api/mixin';

interface ApplicationsModel extends CommandModel {
  /** An organization's path or name (`at`). */
  organization?: string;
}

export default class HouseApplicationsController extends HouseControllerBase<ApplicationsModel> {
  async execute(model: ApplicationsModel, context: CommandContext): Promise<void> {
    const asked = (model.organization ?? '').trim();
    let organizationPath: string | undefined;
    if (asked !== '') {
      const organization = asked.startsWith('/')
        ? await StuffApi.singleton(asked).catch(() => null)
        : EmploymentApi.findOrganization(asked);
      if (!organization || !MixinApi.isOrganization(organization)) {
        return this.fail(context, `There is no house called ${asked}.`, 'no-such-organization');
      }
      organizationPath = organization.getOrganizationPath();
    }
    const waiting = await EmploymentApi.applicationsAwaiting(organizationPath);
    if (waiting.length === 0) {
      // ⚠ Plain text: an applicant's name and answers are theirs, never markup.
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(Mml.text('\nNo applications are waiting for you.\n')).send();
      return;
    }
    const lines = ['Applications waiting for you:'];
    for (const a of waiting) {
      const jobs = a.jobs.map((j) => `${j.noun} at ${j.organizationLabel}`).join(', ');
      lines.push(`  ${String(a.n)}  ${a.applicantName}, through ${a.adTitle} — ${jobs}, ${a.ago}`);
    }
    // ⚠ Plain text: an applicant's name and answers are theirs, never markup.
    MessageApi.scene(context.commandGiver).topic('shell.result').toSelf(Mml.text(`\n${lines.join('\n')}\n`)).send();
  }
}
