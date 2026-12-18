/**
 * CourtCaseController — `court case <#>` — one case, projected for the
 * reader (the court build; G3, G4). Open to anyone.
 *
 * Input and output only: one `CourtApi.caseOf` read, worded by its rows —
 * the head, then each evidence line (a private one as the placeholder the
 * court chose for this reader), the statement and the advisory jury when
 * the case has them. A refusal is passed on unread.
 */

import type { CommandContext, CommandModel } from '../../../../api/command';
import { CourtApi } from '../../../../api/court';
import { Refusal } from '../../../../lib/errors';
import { CommandController, type ReasonLine } from '../../../../lib/command/CommandController';

interface CaseModel extends CommandModel {
  case?: string;
  in?: string;
}

export default class CourtCaseController extends CommandController<CaseModel> {
  async execute(model: CaseModel, context: CommandContext): Promise<void> {
    const view = await CourtApi.caseOf(model.case ?? '', model.in);
    if (view instanceof Refusal) return this.refuse(context, view);
    const lines: ReasonLine[] = [
      {
        reason: 'court-case',
        facts: {
          case: view.case,
          court: view.court,
          path: view.path,
          who: view.who,
          what: view.what,
          rule: view.rule,
          seat: view.seat,
          state: view.state,
          cited: view.evidence.length,
          ...(view.proposed !== null ? { proposed: view.proposed } : {}),
          ...(view.ends !== null ? { ends: view.ends } : {}),
          ...(view.sentence !== null ? { sentence: view.sentence } : {}),
          ...(view.verdict !== null ? { verdict: view.verdict } : {}),
        },
      },
    ];
    for (const e of view.evidence) {
      lines.push(
        e.kind === 'public'
          ? { reason: 'court-case-evidence', facts: { line: e.line } }
          : { reason: 'court-case-evidence-private', facts: {} },
      );
    }
    if (view.statement !== null) {
      lines.push({ reason: 'court-case-statement', facts: { who: view.who, statement: view.statement } });
    }
    if (view.poll !== null) {
      lines.push({
        reason: 'court-case-jury',
        facts: { poll: view.poll, in: view.pollIn ?? '', ...(view.advice !== null ? { advice: view.advice } : {}) },
      });
    }
    return this.sayRows(context, lines);
  }
}
