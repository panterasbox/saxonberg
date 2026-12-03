// CourtLogic — the hot-reloadable logic singleton behind CourtApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Stuff } from '../../../lib/stuff/Stuff';
import { Refusal } from '../../../lib/errors';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PersistApi } from '../../../api/persist';
import { PlayerApi } from '../../../api/player';
import { CompactApi } from '../../../api/compact';
import { CommandApi } from '../../../api/command';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { ModerationApi, type HoldFacts, type ModerationAct } from '../../../api/moderation';
import Case, { OPEN_CASE_STATES, type Proposal } from '../../../lib/court/Case';
import type {
  CaseEvidenceLine,
  CaseView,
  DocketRow,
  FileCaseAnswer,
} from '../../../api/court';

const CourtApiCallers = SecurityPolicies.FromModule('/api/court#CourtApi');

/** The realm's court — its jurisdiction path (court Placement: the Compact's judiciary). */
const REALM_COURT = '/compact';

/** What every reader who is not a party reads for the accused before a case is contested (G3). */
const UNNAMED = 'a player';

/** Who is reading, as the court's projection asks it (G3, G4). */
interface Reader {
  /** The record's `actorPlayerId` form of the reader: a character's id, else an identity path. */
  actorId: string | null;
  /** In the jury pool. */
  jury: boolean;
}

/**
 * The court: files a case in the act that holds (D4), reads the docket and
 * one case for whoever is reading (G3 — the accused unnamed until they
 * contest; G4 — a private line for the accused and the jury pool only),
 * and lapses on read a case whose hold has ended (D6). Reached only
 * through `CourtApi`.
 *
 * @internal
 */
export class CourtLogic extends ApiLogic {
  /**
   * ⭐ The case counter (`claimHire`'s shape): seeded from the top row on
   * first use, then claimed synchronously, so two filings in one moment
   * never share a number. A memo, never a warm — a reload re-seeds.
   */
  private caseTop: number | null = null;

  /**
   * One reconcile at a time (D6): two readers arriving together must not
   * both lapse one case — the second waits for the first and reads its
   * result.
   */
  private reconciling: Promise<void> | null = null;

  /** See {@link CourtApi.file}. */
  @CallSecurity(CourtApiCallers)
  public async file(entry: number, proposal: Proposal | null, by: 'moderator' | 'accused'): Promise<FileCaseAnswer> {
    this.requireRecord('file');
    const facts = await ModerationApi.holdFacts(entry, { evidence: true });
    if (facts instanceof Refusal) return facts;
    // ⭐ G1: only a hold in force is a case — a node's mode, a delete and an
    // eject last no time on one person, and a report is no act.
    if (facts.kind !== 'act' || !this.isHold(facts.act) || !facts.inForce || (by === 'accused' && !facts.mine)) {
      return new Refusal('court-not-your-hold', { entry });
    }
    // One case per entry (D1, D5): the entry's case answers.
    const earlier = await Case.find<Case>({ matter: 'moderation', entry });
    if (earlier[0]) return { case: earlier[0].n, proposed: this.proposalWords(earlier[0].proposal) };

    const row = new Case();
    row.n = await this.claimCase();
    row.court = REALM_COURT;
    row.matter = 'moderation';
    row.entry = entry;
    row.respondentKey = facts.subjectKey;
    row.respondentPlayerId = facts.playerId;
    row.handle = facts.handle;
    row.moderator = facts.moderator;
    row.seat = facts.seatRef;
    row.rule = facts.rule;
    row.proposal = proposal;
    row.filedBy = by;
    row.filedAt = ModerationApi.now();
    row.state = 'filed';
    row.evidence = facts.evidence;
    await row.save();

    // ⭐ The clerk serves it (requirements § What happens on its own): the
    // accused is told at once when a body of theirs is in the world, and
    // the mark says so; otherwise it is owed at their next sign-in.
    if (by === 'moderator') {
      const told = await this.tell(this.accusedBodies(row), 'court-notice-filed', {
        case: row.n,
        what: this.actWords(facts.act, facts.where),
        rule: this.ruleWords(facts.rule),
        proposed: this.proposalWords(proposal) ?? '',
      });
      if (told) {
        row.toldFiled = true;
        await row.save();
      }
    }
    return { case: row.n, proposed: this.proposalWords(proposal) };
  }

  /** See {@link CourtApi.docket}. */
  @CallSecurity(CourtApiCallers)
  public async docket(): Promise<DocketRow[]> {
    if (!PersistApi.isConnected()) return [];
    await this.reconcile();
    const open = await Case.find<Case>({ state: { $in: [...OPEN_CASE_STATES] } });
    const reader = await this.reader();
    const rows: Array<{ until: number | null; row: DocketRow }> = [];
    for (const c of open) {
      const facts = await ModerationApi.holdFacts(c.entry);
      if (facts instanceof Refusal) {
        throw new Error(`CourtApi.docket: case ${c.n}'s entry ${c.entry} is not in the moderation record`);
      }
      rows.push({
        until: facts.until,
        row: {
          case: c.n,
          who: this.whoFor(c, facts, reader),
          what: this.actWords(facts.act, facts.where),
          rule: this.ruleWords(facts.rule),
          proposed: this.proposalWords(c.proposal),
          state: c.state,
          ends: facts.until === null ? null : this.spanWords(Math.max(1000, facts.until - ModerationApi.now())),
        },
      });
    }
    // Soonest hold end first; a hold with no end last, then by number.
    rows.sort((a, b) => (a.until ?? Infinity) - (b.until ?? Infinity) || a.row.case - b.row.case);
    return rows.map((r) => r.row);
  }

  /** See {@link CourtApi.caseOf}. */
  @CallSecurity(CourtApiCallers)
  public async caseOf(which: string): Promise<CaseView | Refusal> {
    this.requireRecord('caseOf');
    const typed = String(which ?? '').trim();
    const noSuch = new Refusal('no-such-name', { what: typed, noun: 'case', offered: '' });
    if (!/^\d+$/.test(typed)) return noSuch;
    await this.reconcile();
    const found = await Case.find<Case>({ n: Number(typed) });
    const c = found[0];
    if (!c) return noSuch;
    const facts = await ModerationApi.holdFacts(c.entry);
    if (facts instanceof Refusal) {
      throw new Error(`CourtApi.caseOf: case ${c.n}'s entry ${c.entry} is not in the moderation record`);
    }
    const reader = await this.reader();
    // ⭐ G4: a private line is the accused's and the jury pool's to read.
    const seesPrivate = facts.mine || reader.jury;
    const evidence: CaseEvidenceLine[] = c.evidence.map((e) =>
      seesPrivate || !(e.tags ?? []).includes(MessageApi.Tags.Privacy.Private)
        ? { kind: 'public' as const, line: Mml.stripTags(e.body) }
        : { kind: 'private' as const },
    );
    return {
      case: c.n,
      who: this.whoFor(c, facts, reader),
      what: this.actWords(facts.act, facts.where),
      rule: this.ruleWords(facts.rule),
      seat: facts.seat,
      state: c.state,
      proposed: this.proposalWords(c.proposal),
      ends:
        c.isOpen() && facts.inForce && facts.until !== null
          ? this.spanWords(Math.max(1000, facts.until - ModerationApi.now()))
          : null,
      evidence,
    };
  }

  /* ─────────────────────────── the lapse (D6) ───────────────────────── */

  /**
   * ⭐ Close every open case whose hold is no longer in force (D6): state
   * `lapsed`, closed at the hold's true end, a `court` row on the act (no
   * change — *the hold ended before the court decided*), and the accused
   * and the moderator told at once when a body of theirs is in the world.
   * Nothing is scheduled: with nobody reading, a lapse is recorded at the
   * next read, stamped with the true end.
   */
  private async reconcile(): Promise<void> {
    if (!PersistApi.isConnected()) return;
    while (this.reconciling !== null) await this.reconciling;
    const run = this.lapseEnded();
    this.reconciling = run;
    try {
      await run;
    } finally {
      this.reconciling = null;
    }
  }

  private async lapseEnded(): Promise<void> {
    const open = await Case.find<Case>({ state: { $in: [...OPEN_CASE_STATES] } });
    for (const c of open) {
      const facts = await ModerationApi.holdFacts(c.entry);
      if (facts instanceof Refusal) {
        throw new Error(`CourtLogic.reconcile: case ${c.n}'s entry ${c.entry} is not in the moderation record`);
      }
      if (facts.inForce) continue;
      const now = ModerationApi.now();
      await ModerationApi.enterCourt(c.entry, { case: c.n, court: c.court, outcome: 'lapsed', by: null });
      c.state = 'lapsed';
      c.closedAt = facts.until !== null && facts.until <= now && !facts.lifted ? facts.until : now;
      // The jury's poll closes at a lapse — polls arrive with the court's
      // contest (W1/W2); a case filed and never contested has none.
      const accused = await this.tell(this.accusedBodies(c), 'court-notice-lapsed', { case: c.n });
      if (accused) c.toldOutcome = true;
      const moderator = await this.tell(this.moderatorBodies(c), 'court-notice-lapsed', { case: c.n });
      if (moderator) c.toldModerator = [...c.toldModerator, 'lapse'];
      await c.save();
    }
  }

  /* ─────────────────────────── the projection ───────────────────────── */

  /** Who is reading (the execution context's actor), as the projection asks it. */
  private async reader(): Promise<Reader> {
    const actor: unknown = ExecutionContextApi.getActor();
    if (!(actor instanceof Stuff)) return { actorId: null, jury: false };
    const actorId = PlayerApi.isAvatarStuff(actor) ? actor.getPlayerId() : actor.getIdentityPath();
    return { actorId, jury: await CompactApi.inJuryPool(actor) };
  }

  /**
   * ⭐ G3: the accused is named once they contest — *contesting is public*
   * (moderation-slate § 14a) — and to the accused, the moderator who filed
   * and the jury pool always; to anyone else before that, *a player*.
   */
  private whoFor(c: Case, facts: HoldFacts, reader: Reader): string {
    const party = facts.mine || reader.jury || (reader.actorId !== null && reader.actorId === c.moderator);
    return party || c.contestedAt !== null ? c.handle : UNNAMED;
  }

  /** The act and where, as the court says it: *muted in help*, *banned from the plaza*. */
  private actWords(act: ModerationAct | null, where: string): string {
    switch (act) {
      case 'ban':
        return `banned from ${where}`;
      case 'emote-only':
        return `held to emotes in ${where}`;
      default:
        return `muted in ${where}`;
    }
  }

  /** `rule 1`, or `uncited`. */
  private ruleWords(rule: number | null): string {
    return rule === null ? 'uncited' : `rule ${rule}`;
  }

  /** The proposed sentence in words (`30 days`, `permanent`), or null — no proposal. */
  private proposalWords(proposal: Proposal | null): string | null {
    if (proposal === null) return null;
    return proposal.span === 'permanent' ? 'permanent' : this.spanWords(proposal.span);
  }

  /**
   * "30 days", "2 weeks", "23 hours" — a length as the notices and the log
   * say it: the largest unit that divides it, else the largest that fits,
   * rounded (moderation's own words, `Sanction`'s).
   */
  private spanWords(ms: number): string {
    const units: Array<[number, string]> = [
      [7 * 24 * 3_600_000, 'week'],
      [24 * 3_600_000, 'day'],
      [3_600_000, 'hour'],
      [60_000, 'minute'],
      [1000, 'second'],
    ];
    const say = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
    for (const [size, word] of units) if (ms >= size && ms % size === 0) return say(ms / size, word);
    for (const [size, word] of units) if (ms >= size) return say(Math.round(ms / size), word);
    return 'a moment';
  }

  /** A hold on one person: a mute, an emote-only hold or a ban (G1 — never an eject or a delete). */
  private isHold(act: ModerationAct | null): boolean {
    return act === 'mute' || act === 'emote-only' || act === 'ban';
  }

  /* ─────────────────────────── telling ──────────────────────────────── */

  /** The accused's bodies in the world now: every character of the account, or a guest's one body. */
  private accusedBodies(c: Case): Stuff[] {
    const key = c.respondentKey;
    if (key.startsWith('account:')) return PlayerApi.avatarsOfUser(key.slice('account:'.length));
    if (key.startsWith('guest:')) {
      const body = PlayerApi.findAvatarByPlayerId(key.slice('guest:'.length));
      return body ? [body] : [];
    }
    return [];
  }

  /** The filing moderator's body in the world now (a character), if any. */
  private moderatorBodies(c: Case): Stuff[] {
    const body = c.moderator === '' ? undefined : PlayerApi.findAvatarByPlayerId(c.moderator);
    return body ? [body] : [];
  }

  /**
   * Word a notice by its row and deliver it to each body. True when it
   * reached one — the told-once mark's to set. A row that will not word is
   * a defect (P3), never a quiet skip.
   */
  private async tell(bodies: readonly Stuff[], reason: string, facts: Record<string, unknown>): Promise<boolean> {
    if (bodies.length === 0) return false;
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`CourtLogic: the notice row '${reason}' did not word`);
    for (const body of bodies) MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
    return true;
  }

  /* ─────────────────────────── the record ───────────────────────────── */

  /** ⚠ A court act with no record connected is a defect, not a refusal (P3). */
  private requireRecord(what: string): void {
    if (!PersistApi.isConnected()) throw new Error(`CourtApi.${what}: the court's record is not connected`);
  }

  private async claimCase(): Promise<number> {
    if (this.caseTop === null) {
      const top = await Case.find<Case>({}, { sort: { n: -1 }, limit: 1 });
      if (this.caseTop === null) this.caseTop = top[0]?.n ?? 0;
    }
    this.caseTop += 1;
    return this.caseTop;
  }
}
