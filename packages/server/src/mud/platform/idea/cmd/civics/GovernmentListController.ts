/**
 * GovernmentListController — `government list` and bare `government` —
 * the jurisdiction chain over where the giver stands
 * (`GovernmentApi.subjectTo`), each government rendered with its
 * description, departments, seats + holders, and charter (over {@link
 * GovernmentControllerBase}) — and, under it, a **Local law here** line for
 * each legal parameter set at or above this place that differs from the
 * realm's (paths W9, `AppApi.localLawAt`); none where the realm's applies.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { Mml } from '../../../../api/mml';
import {
  GovernmentApi,
  type GovernmentDescriptor,
} from '../../../../api/government';
import { MixinApi } from '../../../../api/mixin';
import { StuffApi } from '../../../../api/stuff';
import { AddressApi } from '../../../../api/address';
import { AppApi } from '../../../../api/app';
import { CommandApi } from '../../../../api/command';
import { GovernmentControllerBase } from './GovernmentControllerBase';

export default class GovernmentListController extends GovernmentControllerBase {
  async execute(_model: CommandModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    // The resolve walk wants a containment scope; a giver is always one,
    // but the narrowing keeps the type honest.
    const chain = MixinApi.isContainer(giver)
      ? await GovernmentApi.subjectTo(giver)
      : [];
    const local = await this.localLaw(context);
    if (chain.length === 0) {
      this.send(
        context,
        Mml.fromMarkup(`\nNo government claims this ground.\n${local}`),
      );
      context.note({
        kind: 'controller-rejected',
        reason: 'no-government',
        detail: 'No government claims this ground.',
      });
      return;
    }
    const blocks: string[] = ['Governments here, most local first:'];
    for (const government of chain) {
      blocks.push(await this.renderGovernment(government));
    }
    if (local !== '') blocks.push(local.trimEnd());
    blocks.push(
      Mml.link('mudcmd:government residency', 'Where am I a resident?')
        .toString(),
    );
    this.send(context, Mml.fromMarkup(`\n${blocks.join('\n\n')}\n`));
  }

  /**
   * The *Local law here* lines (markup, each newline-ended) for the place the
   * giver stands in — its covering locality, the tree whose law covers the
   * ground — or `''` where the realm's law applies.
   */
  private async localLaw(context: CommandContext): Promise<string> {
    const locality = await AddressApi.resolveLocalityFor(context.commandGiver);
    const laws = await AppApi.localLawAt(locality?.getTemplatePath() ?? '');
    let out = '';
    for (const law of laws) {
      const said = await CommandApi.wordReason('local-law-here', law);
      if (said !== null) out += `${said.line.toString()}\n`;
    }
    return out;
  }

  /** One government's block: name, description, departments, seats, charter. */
  private async renderGovernment(
    government: GovernmentDescriptor,
  ): Promise<string> {
    const lines = [Mml.strong(government.name).toString()];
    if (government.description.length > 0) {
      lines.push(`  ${Mml.escape(government.description).toString()}`);
    }
    if (government.departments.length > 0) {
      lines.push(`  Departments: ${government.departments.length}`);
    }
    const seats = await GovernmentApi.seatsOf(government.key);
    for (const view of seats) {
      lines.push(
        `  ${Mml.escape(view.seat.label).toString()} — ` +
          `${this.presentHolder(view.holder)}`,
      );
    }
    if (government.charter.length > 0) {
      lines.push(`  Charter: ${Mml.escape(government.charter).toString()}`);
    }
    return lines.join('\n');
  }

  /** Present a seat holder by live presentation, else path tail, else vacant. */
  private presentHolder(holderPath: string | null): string {
    if (!holderPath) return '(vacant)';
    const live = StuffApi.findByTemplatePath(holderPath);
    if (live) return Mml.escape(live.getPresentation()).toString();
    const tail = holderPath.split('/').filter(Boolean).pop() ?? holderPath;
    return Mml.escape(tail).toString();
  }
}
