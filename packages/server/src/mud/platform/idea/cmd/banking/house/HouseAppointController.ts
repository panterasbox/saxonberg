/**
 * HouseAppointController — `house appoint <person> [to <position>] [at
 * <organization>]`: fill a position on an organization's chart (the flat
 * `appoint` verb until controllers-are-io W7 — the roster is the house's
 * book, so the transaction is a subcommand of `house`).
 *
 * Without it **no position can ever be filled by a human**, which is the
 * same defect as the broken `office assign` — and every downstream
 * consumer of the chart (a press office that can publish, a registry with
 * a seated Magistrate) depends on a filled position.
 *
 * Authorization is declarative and lands **before** this controller runs:
 * `mustHoldAppointingAuthority` on the `organization` argument. A field
 * validator rather than a verb-level one because the authority belongs to
 * the organization the argument names, and `CommandContext` carries the
 * giver but not the bound model. By the time `execute` runs the giver is
 * already authorized — the controller re-derives no authority.
 *
 * ⭐ Holding an organization's appointing authority is the power to
 * **fill** a position, never to exercise one.
 *
 * Goes through the organization's own `appoint` (hiring W3: it asks the
 * seat's `requires` and returns a verdict this words). Controllers
 * return `void`; the outcome rides the dispatch-response envelope.
 *
 * ⭐⭐ **`hire` was this verb too** (2026-10-09 → W7, when the alias was
 * deleted: one view, one word), and the reason is worth keeping. The drilling build needed to take on an NPC standing at a
 * rig; this verb's target was `scope: "online"`, so it could not reach
 * one, and the trade shipped `hire`/`dismiss` controllers of its own.
 * That is a second word for an act this controller already performed —
 * and the ladder's first rung is **unify behind an interface**, the same
 * reason `grind` folded into `mill` and `melt` into `dip`. The target scope
 * widened, the position and the organization became optional, `hire`
 * became an alias, and the trade now ships no employment verbs at all.
 *
 * ⚠ The capability was never missing: `organization.appoint()` and
 * `organization.dismiss()` have both been on `OrganizationMixin` the
 * whole time. What was missing was a VIEW for the second one and a
 * reachable scope on the first — so a trade build wrote two controllers
 * to reach methods the kernel already exposed.
 */

import { EmploymentApi } from '../../../../../api/employment';
import { HouseControllerBase } from './HouseControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { StuffApi } from '../../../../../api/stuff';
import { MixinApi } from '../../../../../api/mixin';
import { GrammarApi } from '../../../../../api/grammar';

interface AppointModel extends CommandModel {
  /** The resolved appointee (MQL `scope: online`). */
  target?: MqlOneResult | string;
  /** The position key being filled. */
  position?: string;
  /** The organization's durable templatePath. */
  organization?: string;
}

export default class HouseAppointController extends HouseControllerBase<AppointModel> {
  async execute(
    model: AppointModel,
    context: CommandContext,
  ): Promise<void> {
    const resolved =
      model.target && typeof model.target === 'object'
        ? (model.target as MqlOneResult)
        : null;
    const appointee = resolved?.stuff ?? null;
    if (!appointee) {
      return this.fail(context, 'No such person.', 'no-target');
    }
    if (!MixinApi.isEmployed(appointee)) {
      return this.fail(
        context,
        `${appointee.getPresentation()} can't hold a position.`,
        'not-employable',
      );
    }

    // The organization resolved and the authority held — both already
    // proved by `mustHoldAppointingAuthority`. Re-resolving here is a
    // lookup, not a second gate.
    const asked = (model.organization ?? '').trim();
    // ⭐ Absent means *the house I run*. `businessOfProprietor` can only
    // return an organization the giver is the proprietor of, which is
    // why the authority validator lets an absent value through — see its
    // header. A NAMED organization took the field validator's gate
    // before this controller ran, exactly as before.
    const organization =
      asked.length === 0
        ? await this.houseIRun(context)
        : asked.startsWith('/')
          ? await StuffApi.singleton(asked).catch(() => null)
          : // ⭐ By the house's name, through the one rule (D-C5 rule 6).
            EmploymentApi.findOrganization(asked);
    if (!organization || !MixinApi.isOrganization(organization)) {
      return this.fail(
        context,
        asked.length === 0
          ? 'You run no house here to put anybody on the books of.'
          : `There is no house called ${asked}.`,
        asked.length === 0 ? 'no-house-of-your-own' : 'no-such-organization',
      );
    }
    const organizationPath = organization.getOrganizationPath() ?? asked;

    // ⚠ Absent position means *the one position this house has*. A house
    // with several refuses and NAMES them: which job somebody was just
    // given is not a thing to guess on their behalf.
    let positionKey = (model.position ?? '').trim();
    if (positionKey.length === 0) {
      const keys = organization.getPositions().map((p) => p.key);
      if (keys.length !== 1) {
        return this.fail(
          context,
          keys.length === 0
            ? `${organizationPath} has no positions authored.`
            : `Say which job: ${keys.join(', ')}.`,
          keys.length === 0 ? 'no-positions' : 'which-position',
        );
      }
      positionKey = keys[0] ?? '';
    }
    const position = organization.getPosition(positionKey);
    if (!position) {
      const known = organization
        .getPositions()
        .map((p) => p.key)
        .join(', ');
      return this.fail(
        context,
        known
          ? `No such position: ${positionKey || '(none)'} (try ${known}).`
          : `${organizationPath} has no positions authored.`,
        'unknown-position',
      );
    }

    // ⭐ The organization decides (hiring W3, P5): `requires` asked first
    // (a refusal names the person, the seat and what it hires), then the
    // hire, then the person's application for the job closed — or the
    // direct appointment recorded — and the appointee told.
    const verdict = await organization.appoint(appointee, positionKey);
    if (!verdict.ok) return this.refuse(context, verdict);

    // The transcript's line for every house: the noun and the name.
    const closed = verdict.closed.length > 0 ? ' Their application is closed.' : '';
    this.tell(
      context,
      verdict.membership
        ? `\n${verdict.name} is now ${GrammarApi.articleFor(verdict.noun)} ${verdict.noun} of ${verdict.organizationLabel}.${closed}\n`
        : `\n${verdict.name} is now ${verdict.noun} at ${verdict.organizationLabel}.${closed}\n`,
    );
  }
}
