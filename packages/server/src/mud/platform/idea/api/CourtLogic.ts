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
import { MixinApi } from '../../../api/mixin';
import { CommandApi } from '../../../api/command';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { VoteApi } from '../../../api/vote';
import { DocumentApi } from '../../../api/document';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import { GrammarApi } from '../../../api/grammar';
import { EventApi } from '../../../api/event';
import { Events, type CourtVerdictEvent } from '../../../lib/events';
import type { StreamCourtCase, StreamCourtDay } from '@saxonberg/types';
import {
  ModerationApi,
  type CourtEntry,
  type HoldFacts,
  type ModerationAct,
} from '../../../api/moderation';
import Case, { OPEN_CASE_STATES, type CaseVerdict, type Proposal } from '../../../lib/court/Case';
import { TemplatePathPrefixes } from '../../../lib/paths';
import type {
  CaseEvidenceLine,
  CaseView,
  ContestAnswer,
  DocketRow,
  FileCaseAnswer,
  PleaAnswer,
  SeatRate,
  VerdictAnswer,
} from '../../../api/court';

const CourtApiCallers = SecurityPolicies.FromModule('/api/court#CourtApi');

/**
 * ⭐ The realm's court — the `court` document at its path (paths S10; court
 * Placement: the Compact's judiciary). A moderation case is filed here, and
 * every `court` act without `--in` names it.
 */
const REALM_COURT = '/compact/court';

/** The kinds the court keeps and reads (paths S5): a case under its court, a court at its own path. */
const CASE_KIND = 'case';
const COURT_KIND = 'court';

/** What every reader who is not a party reads for the accused before a case is contested (G3). */
const UNNAMED = 'a player';

/** The advisory jury's answers, in the order the transcript reads them. */
const JURY_ANSWERS: readonly string[] = ['uphold', 'lift', 'vary'];

/** The verdicts the jury pool may enter (`court decide <#> uphold | lift | vary <duration>`). */
type VerdictWord = 'uphold' | 'lift' | 'vary';
const VERDICT_WORDS: readonly VerdictWord[] = ['uphold', 'lift', 'vary'];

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
  /** See {@link CourtApi.file}. */
  @CallSecurity(CourtApiCallers)
  public async file(entry: number, proposal: Proposal | null, by: 'moderator' | 'accused'): Promise<FileCaseAnswer> {
    this.requireRecord('file');
    return this.inCourt(REALM_COURT, () => this.fileCase(REALM_COURT, entry, proposal, by));
  }

  /**
   * {@link file}'s body — also the contest's, for a plain hold (`--entry`).
   * Run inside the court's turn. ⭐ Evidence is cut only when the moderator
   * files (G4): the lines are the filer's delivered frames — what they saw
   * when they acted. The accused's own `--entry` contest cuts none.
   */
  private async fileCase(court: string, entry: number, proposal: Proposal | null, by: 'moderator' | 'accused'): Promise<FileCaseAnswer> {
    // ⭐ P29 (finalize #2): a moderation case is filed only in the court the
    // moderation law names — the Compact's. A `court` document is plain
    // content anyone with a pen may write, so a court of one's own at home
    // must never hear one's own hold: `--in` names a court for its cases,
    // never a place to file one. Asked here, at the act, for every filer.
    if (court !== REALM_COURT) return new Refusal('court-hears-no-holds', { court: await this.courtWords(court) });
    const facts = await ModerationApi.holdFacts(entry, by === 'moderator' ? { evidence: true } : {});
    if (facts instanceof Refusal) return facts;
    // ⭐ G1: only a hold in force is a case — a node's mode, a delete and an
    // eject last no time on one person, and a report is no act.
    if (facts.kind !== 'act' || !this.isHold(facts.act) || !facts.inForce || (by === 'accused' && !facts.mine)) {
      return new Refusal('court-not-your-hold', { entry });
    }
    // One case per entry (D1, D5): the entry's case answers.
    const earlier = await this.caseOnEntry(entry);
    if (earlier !== null) return { case: earlier.n, proposed: this.proposalWords(earlier.proposal) };
    const row = await this.openCase(court, facts, proposal, by);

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
        await this.saveCase(row);
      }
    }
    return { case: row.n, proposed: this.proposalWords(proposal) };
  }

  /** See {@link CourtApi.docket}. */
  @CallSecurity(CourtApiCallers)
  public async docket(inCourt?: string): Promise<DocketRow[] | Refusal> {
    if (!PersistApi.isConnected()) return [];
    const court = await this.courtNamed(inCourt);
    if (court instanceof Refusal) return court;
    await this.reconcile();
    const open = await this.openCasesOf(court);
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
  public async caseOf(which: string, inCourt?: string): Promise<CaseView | Refusal> {
    this.requireRecord('caseOf');
    const typed = String(which ?? '').trim();
    const court = await this.courtNamed(inCourt);
    if (court instanceof Refusal) return court;
    await this.reconcile();
    const c = await this.caseTyped(court, typed);
    if (c instanceof Refusal) return c;
    const facts = await ModerationApi.holdFacts(c.entry);
    if (facts instanceof Refusal) {
      throw new Error(`CourtApi.caseOf: case ${c.n}'s entry ${c.entry} is not in the moderation record`);
    }
    const reader = await this.reader();
    const who = this.whoFor(c, facts, reader);
    // ⭐ G4: a private line is the accused's and the jury pool's to read.
    const seesPrivate = facts.mine || reader.jury;
    // ⭐ G3 reaches the evidence too: a cited line carries its speaker's name
    // (`[help] Bea: …`), so a reader who reads *a player* reads it there as well.
    // Unicode-aware edges: a handle that starts or ends in a letter `\b`
    // cannot see (`Zoë`) is masked as surely as `Bea`.
    const unnamed =
      who === UNNAMED
        ? new RegExp(`(?<![\\p{L}\\p{N}_])${this.escapeRegExp(c.handle)}(?![\\p{L}\\p{N}_])`, 'giu')
        : null;
    const evidence: CaseEvidenceLine[] = c.evidence.map((e) =>
      seesPrivate || !(e.tags ?? []).includes(MessageApi.Tags.Privacy.Private)
        ? {
            kind: 'public' as const,
            line: unnamed === null ? Mml.stripTags(e.body) : Mml.stripTags(e.body).replace(unnamed, UNNAMED),
          }
        : { kind: 'private' as const },
    );
    const jury = c.poll !== null ? await VoteApi.totalsOf(c.poll) : null;
    return {
      case: c.n,
      court: await this.courtWords(c.court),
      path: c.path,
      who,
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
      sentence: c.state === 'pleaded' && c.proposal !== null ? this.sentenceSpanWords(c.proposal.span) : null,
      verdict: c.verdict !== null ? this.verdictWords(c.verdict) : null,
      statement: c.statement,
      // ⭐ The jury is a vote under the case — its number there, and the
      // words `--in` names the case by (its place in its court: `cases/1`).
      poll: c.poll !== null ? 1 : null,
      pollIn: c.poll !== null ? c.path.slice(c.court.length + 1) : null,
      // ⭐ The jury's totals only once its poll has closed (`totalsOf` is null while it is open).
      advice: jury?.words ?? null,
    };
  }

  /* ─────────────────────────── plead · contest · decide ─────────────── */

  /** See {@link CourtApi.plead}. */
  @CallSecurity(CourtApiCallers)
  public async plead(which: string, inCourt?: string): Promise<PleaAnswer> {
    this.requireRecord('plead');
    const court = await this.courtNamed(inCourt);
    if (court instanceof Refusal) return court;
    return this.inCourt(court, () => this.pleadInTurn(court, String(which ?? '').trim()));
  }

  /** {@link plead}'s body, inside the court's turn: the case re-read, then entered. */
  private async pleadInTurn(court: string, typed: string): Promise<PleaAnswer> {
    await this.lapseEnded(court);
    const c = await this.caseTyped(court, typed);
    if (c instanceof Refusal) return c;
    const facts = await this.factsOf(c);
    if (!facts.mine) return new Refusal('court-not-yours', { case: c.n });
    const closed = this.closedRefusal(c, facts);
    if (closed !== null) return closed;
    if (c.state === 'contested') return new Refusal('court-already-contested', { case: c.n });
    // A `filed` case always carries a proposal: a plain hold's case is
    // filed by its contest, never left filed (D5).
    const proposal = c.proposal;
    if (proposal === null) throw new Error(`CourtApi.plead: case ${c.n} is filed with no proposal`);

    await ModerationApi.enterCourt(c.entry, this.entryFor(c, 'pleaded', null, facts, proposal.span, proposal.level));
    const now = ModerationApi.now();
    c.state = 'pleaded';
    c.closedAt = now;
    const after = await this.factsOf(c);
    const sentence = this.sentenceWords(after.act, after.where, proposal.span);
    // ⭐ The moderator who filed is told of the plea (D7), at once or owed.
    if (await this.tell(this.moderatorBodies(c), 'court-notice-pleaded', { case: c.n, who: c.handle, sentence })) {
      c.toldModerator = [...c.toldModerator, 'plea'];
    }
    // The accused pleaded: nothing is owed to them about their own act.
    c.toldFiled = true;
    c.toldOutcome = true;
    await this.saveCase(c);
    return { case: c.n, sentence };
  }

  /** See {@link CourtApi.contest}. */
  @CallSecurity(CourtApiCallers)
  public async contest(ask: { words: string; entry?: number; in?: string }): Promise<ContestAnswer> {
    this.requireRecord('contest');
    const court = await this.courtNamed(ask.in);
    if (court instanceof Refusal) return court;
    return this.inCourt(court, () => this.contestInTurn(court, ask));
  }

  /** {@link contest}'s body, inside the court's turn: the case re-read (or filed), then contested. */
  private async contestInTurn(court: string, ask: { words: string; entry?: number }): Promise<ContestAnswer> {
    await this.lapseEnded(court);
    const words = String(ask.words ?? '').trim();
    let c: Case;
    let statement: string;
    let byEntry: number | null = null;
    if (ask.entry !== undefined && ask.entry !== null) {
      // ⭐ `--entry`: contest a hold on your account — its case is filed
      // here when it has none (D5: an entry with a case contests that case).
      const entry = Number(ask.entry);
      if (!Number.isInteger(entry) || entry < 1) return new Refusal('court-not-your-hold', { entry: ask.entry });
      // ⭐ The statement is asked for before anything is filed: a refused
      // contest writes nothing.
      if (words === '') return new Refusal('court-needs-statement', { entry });
      const filed = await this.fileCase(court, entry, null, 'accused');
      if (filed instanceof Refusal) return filed;
      const found = await this.caseOnEntry(entry);
      if (found === null) throw new Error(`CourtApi.contest: case ${filed.case} was filed and cannot be read`);
      c = found;
      statement = words;
      byEntry = entry;
    } else {
      const space = words.search(/\s/);
      const typed = space < 0 ? words : words.slice(0, space);
      const found = await this.caseTyped(court, typed);
      if (found instanceof Refusal) return found;
      c = found;
      statement = space < 0 ? '' : words.slice(space).trim();
    }
    const facts = await this.factsOf(c);
    if (!facts.mine) return new Refusal('court-not-yours', { case: c.n });
    const closed = this.closedRefusal(c, facts);
    if (closed !== null) return closed;
    if (c.state === 'contested') return new Refusal('court-already-contested', { case: c.n });
    if (statement === '') return new Refusal('court-needs-statement', { case: c.n });

    await this.contestCase(c, statement);
    return { case: c.n, entry: byEntry };
  }

  /** See {@link CourtApi.decide}. */
  @CallSecurity(CourtApiCallers)
  public async decide(which: string, verdict: string, duration?: string, inCourt?: string): Promise<VerdictAnswer> {
    this.requireRecord('decide');
    // ⭐ The judge is the jury pool — asked, and nothing else.
    const actor: unknown = ExecutionContextApi.getActor();
    const judge = actor instanceof Stuff ? actor : null;
    if (judge === null || !(await CompactApi.inJuryPool(judge))) return new Refusal('court-only-jury', {});
    const court = await this.courtNamed(inCourt);
    if (court instanceof Refusal) return court;
    return this.inCourt(court, () => this.decideInTurn(court, judge, String(which ?? '').trim(), verdict, duration));
  }

  /** {@link decide}'s body, inside the court's turn: the case re-read, then decided. */
  private async decideInTurn(court: string, judge: Stuff, typed: string, verdict: string, duration?: string): Promise<VerdictAnswer> {
    await this.lapseEnded(court);
    const c = await this.caseTyped(court, typed);
    if (c instanceof Refusal) return c;
    const facts = await this.factsOf(c);
    // ⭐ Nobody judges their own case (finalize #2): a juror who is the
    // accused — any character of the account — is refused, at the act.
    if (facts.mine) return new Refusal('court-own-case', { case: c.n });
    const closed = this.closedRefusal(c, facts);
    if (closed !== null) return closed;
    // ⭐ The one naming rule (naming overhaul D-C10): the verdict by its word.
    const named = GrammarApi.nameAmong(
      String(verdict ?? ''),
      VERDICT_WORDS.map((w) => ({ value: w, keywords: [w], title: w })),
    );
    if (named.kind !== 'one') return new Refusal('court-verdict-word', { case: c.n });
    const word: VerdictWord = named.one;

    let entry: CourtEntry;
    let span: number | 'permanent' | null;
    let outcome: CaseVerdict['outcome'];
    if (word === 'lift') {
      outcome = 'lifted';
      span = null;
      entry = { case: c.n, court: c.court, outcome, by: judge.getIdentityPath(), change: { lift: true } };
    } else if (word === 'vary') {
      const parsed = String(duration ?? '').trim() === '' ? null : ModerationApi.parseDuration(String(duration));
      if (parsed === null) return new Refusal('court-vary-needs-duration', { case: c.n });
      outcome = 'varied';
      span = parsed;
      entry = this.entryFor(c, 'varied', judge.getIdentityPath(), facts, parsed, null);
    } else {
      outcome = 'upheld';
      // ⭐ D2: uphold makes the proposal the sentence — or, for a plain
      // hold, keeps its end and makes it a sentence.
      span = c.proposal !== null ? c.proposal.span : facts.until === null ? 'permanent' : facts.until - facts.at;
      entry =
        c.proposal !== null
          ? this.entryFor(c, 'upheld', judge.getIdentityPath(), facts, c.proposal.span, c.proposal.level)
          : { case: c.n, court: c.court, outcome, by: judge.getIdentityPath(), change: { class: 'sentence' } };
    }
    await ModerationApi.enterCourt(c.entry, entry);
    const wasContested = c.state === 'contested';
    // The jury's poll closes at the verdict; its totals are the advice.
    const advice = c.poll !== null ? (await VoteApi.endFor(c.poll)).words : null;
    const now = ModerationApi.now();
    c.state = 'decided';
    c.closedAt = now;
    c.verdict = { outcome, span, by: judge.getIdentityPath() ?? '', at: now, advice };
    const words = this.verdictWords(c.verdict);
    const after = await this.factsOf(c);
    const what = this.actNoun(after.act, after.where);
    if (await this.tell(this.accusedBodies(c), 'court-notice-decided', { case: c.n, whose: 'your', what, verdict: words })) {
      c.toldOutcome = true;
    }
    if (await this.tell(this.moderatorBodies(c), 'court-notice-decided', { case: c.n, whose: 'the', what, verdict: words })) {
      c.toldModerator = [...c.toldModerator, 'verdict'];
    }
    await this.saveCase(c);
    // ⭐ D11 / P17: every verdict reaches the ticker — the accused by handle
    // once contested, *a player* otherwise (G3: an uncontested case never
    // names them in public) — and Court Day loses a contested case.
    const ticker = await CommandApi.wordReason('court-verdict-ticker', {
      case: c.n,
      who: c.contestedAt !== null ? c.handle : UNNAMED,
      what,
      verdict: words,
    });
    if (ticker === null) throw new Error("CourtLogic: the row 'court-verdict-ticker' did not word");
    const verdictEvent: CourtVerdictEvent = { line: Mml.stripTags(ticker.line.toString()) };
    EventApi.emit(Events.CourtVerdict, verdictEvent);
    if (wasContested) await this.courtDayMoved();
    return { case: c.n, verdict: words, advice };
  }

  /* ─────────────────────────── the reversal rate (D12) ──────────────── */

  /**
   * See {@link CourtApi.reversalRates}. A pure read — it writes nothing
   * (the web reads it anonymously): nothing is lapsed (a lapse moves no
   * count — every case is *taken to court*, in any state). Each case's seat is worded from the seat the case stored at
   * filing, in the log's words ({@link Case.seatWords}) — never a read of
   * the act per case.
   */
  @CallSecurity(CourtApiCallers)
  public async reversalRates(): Promise<SeatRate[]> {
    if (!PersistApi.isConnected()) return [];
    const bySeat = new Map<string, SeatRate>();
    for (const c of await this.casesKeyed('state', {})) {
      const seat = c.seatWords();
      const rate = bySeat.get(seat) ?? { seat, taken: 0, reversed: 0 };
      rate.taken += 1;
      if (c.state === 'decided' && (c.verdict?.outcome === 'lifted' || c.verdict?.outcome === 'varied')) rate.reversed += 1;
      bySeat.set(seat, rate);
    }
    return [...bySeat.values()].sort((a, b) => b.taken - a.taken || a.seat.localeCompare(b.seat));
  }

  /* ─────────────────────────── Court Day (D11) ──────────────────────── */

  /**
   * See {@link CourtApi.courtDay}. Court Day is on the overlay of a host
   * who holds the court — in the jury pool (G5, as the jury's poll); null
   * for any other. Lapses first (D6): a case whose hold has ended is no
   * longer contested, and must not sit on the stream.
   */
  @CallSecurity(CourtApiCallers)
  public async courtDay(hostPlayerId: string): Promise<StreamCourtDay | null> {
    if (!PersistApi.isConnected()) return null;
    const host = PlayerApi.findAvatarByPlayerId(hostPlayerId);
    if (host === undefined || !(await CompactApi.inJuryPool(host))) return null;
    await this.reconcile();
    const contested = await this.casesKeyed('state', { eq: 'contested' });
    if (contested.length === 0) return null;
    const cases: StreamCourtCase[] = [];
    for (const c of contested) {
      const facts = await this.factsOf(c);
      cases.push({
        case: c.n,
        // Contesting is public (G3): the handle, never the account.
        who: c.handle,
        rule: this.ruleWords(facts.rule),
        statement: c.statement === null ? null : (c.statement.split(/\r?\n/)[0] ?? '').trim(),
        // The jury's totals only once its poll has closed (`totalsOf` is null while it is open).
        advice: c.poll !== null ? ((await VoteApi.totalsOf(c.poll))?.words ?? null) : null,
      });
    }
    return { cases };
  }

  /**
   * ⭐ P17: the contested cases moved (a contest, a verdict, a lapse — and
   * the jury's poll with them). Told locally, never broadcast: each signed-in
   * host who holds the court (in the jury pool, broadcasting) re-publishes
   * their show, and the feed re-reads {@link courtDay} for that host alone.
   */
  private async courtDayMoved(): Promise<void> {
    // Loaded at use: the stream reaches the votes, and the votes this file.
    const { StreamApi } = await import('../../../api/stream');
    for (const app of StreamApi.hostsOnline()) {
      if (await CompactApi.inJuryPool(app.getHost())) app.republishShow();
    }
  }

  /* ─────────────────────────── told once (D7) ───────────────────────── */

  /** See {@link CourtApi.owedNotices}. */
  @CallSecurity(CourtApiCallers)
  public async owedNotices(accountKey: string | null, playerId: string | null): Promise<Mml[]> {
    const out: Mml[] = [];
    if (!PersistApi.isConnected()) return out;
    await this.reconcile();
    const say = async (reason: string, facts: Record<string, unknown>): Promise<void> => {
      const worded = await CommandApi.wordReason(reason, facts);
      if (worded === null) throw new Error(`CourtLogic: the notice row '${reason}' did not word`);
      out.push(worded.line);
    };

    // The accused: a case filed against them, and its outcome — once each.
    if (accountKey !== null && accountKey !== '') {
      const mine = await this.casesKeyed('respondentKey', { eq: accountKey });
      for (const c of mine) {
        const filing = !c.toldFiled;
        const outcome = !c.toldOutcome && (c.state === 'decided' || c.state === 'lapsed');
        if (filing) {
          // ⭐ Only news while it still waits on them: a case they have
          // since contested, or that has closed, is told by its outcome.
          if (c.state === 'filed' && c.filedBy === 'moderator') {
            const facts = await this.factsOf(c);
            await say('court-notice-filed', {
              case: c.n,
              what: this.actWords(facts.act, facts.where),
              rule: this.ruleWords(facts.rule),
              proposed: this.proposalWords(c.proposal) ?? '',
            });
          }
        }
        if (outcome) await say(...(await this.outcomeNotice(c, 'your')));
        if (filing || outcome) {
          await this.markTold(c, (now) => {
            now.toldFiled ||= filing;
            now.toldOutcome ||= outcome;
          });
        }
      }
    }

    if (playerId !== null && playerId !== '') {
      // The moderator who filed: a plea, a contest, a verdict, a lapse — once each.
      const filed = await this.casesKeyed('moderator', { eq: playerId });
      for (const c of filed) {
        const owed: string[] = [];
        if (c.contestedAt !== null && !c.toldModerator.includes('contest')) owed.push('contest');
        if (c.state === 'pleaded' && !c.toldModerator.includes('plea')) owed.push('plea');
        if (c.state === 'decided' && !c.toldModerator.includes('verdict')) owed.push('verdict');
        if (c.state === 'lapsed' && !c.toldModerator.includes('lapse')) owed.push('lapse');
        if (owed.length === 0) continue;
        for (const event of owed) {
          if (event === 'contest') await say('court-notice-contested', { case: c.n, who: c.handle });
          else if (event === 'plea') {
            const facts = await this.factsOf(c);
            await say('court-notice-pleaded', {
              case: c.n,
              who: c.handle,
              sentence: this.sentenceWords(facts.act, facts.where, c.proposal?.span ?? 'permanent'),
            });
          } else await say(...(await this.outcomeNotice(c, 'the')));
        }
        await this.markTold(c, (now) => {
          now.toldModerator = [...new Set([...now.toldModerator, ...owed])];
        });
      }

      // The jury pool: each case contested and awaiting the court — once.
      const body = PlayerApi.findAvatarByPlayerId(playerId);
      const identity = body?.getIdentityPath() ?? null;
      if (body !== undefined && identity !== null && (await CompactApi.inJuryPool(body))) {
        const waiting = await this.casesKeyed('state', { eq: 'contested' });
        for (const c of waiting.filter((w) => !w.toldJury.includes(identity))) {
          await say('court-notice-jury', { case: c.n });
          await this.markTold(c, (now) => {
            now.toldJury = [...new Set([...now.toldJury, identity])];
          });
        }
      }
    }
    return out;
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
    const courts = new Set<string>();
    for (const state of OPEN_CASE_STATES) for (const c of await this.casesKeyed('state', { eq: state })) courts.add(c.court);
    for (const court of [...courts].sort()) await this.inCourt(court, () => this.lapseEnded(court));
  }

  /** The lapse itself, of one court's cases — only ever inside that court's turn ({@link inCourt}). */
  private async lapseEnded(court: string): Promise<void> {
    const open = await this.openCasesOf(court);
    let contestedLapsed = false;
    for (const c of open) {
      const facts = await ModerationApi.holdFacts(c.entry);
      if (facts instanceof Refusal) {
        throw new Error(`CourtLogic.reconcile: case ${c.n}'s entry ${c.entry} is not in the moderation record`);
      }
      if (facts.inForce) continue;
      const now = ModerationApi.now();
      await ModerationApi.enterCourt(c.entry, { case: c.n, court: c.court, outcome: 'lapsed', by: null });
      if (c.state === 'contested') contestedLapsed = true;
      c.state = 'lapsed';
      c.closedAt = facts.until !== null && facts.until <= now && !facts.lifted ? facts.until : now;
      // The jury's poll closes at a lapse; a case filed and never
      // contested has none.
      if (c.poll !== null) await VoteApi.endFor(c.poll);
      const accused = await this.tell(this.accusedBodies(c), 'court-notice-lapsed', { case: c.n });
      if (accused) c.toldOutcome = true;
      const moderator = await this.tell(this.moderatorBodies(c), 'court-notice-lapsed', { case: c.n });
      if (moderator) c.toldModerator = [...c.toldModerator, 'lapse'];
      await this.saveCase(c);
    }
    // A contested case lapsed: Court Day lost it (a filed one was never on it).
    if (contestedLapsed) await this.courtDayMoved();
  }

  /* ─────────────────────────── the verdict is final ────────────────── */

  /**
   * See {@link CourtApi.amendRefusal}.
   *
   * @nothing no case holds the entry, or its case lapsed: the court has
   *   nothing to say and the act is the seats' to amend.
   */
  @CallSecurity(CourtApiCallers)
  public async amendRefusal(entry: number): Promise<Refusal | null> {
    this.requireRecord('amendRefusal');
    const filed = await this.caseOnEntry(entry);
    if (filed === null) return null;
    return this.inCourt(filed.court, async () => {
      // A hold that has ended lapses its case first: a lapsed case's act is
      // the seats' again (its hold is over; the court never decided it).
      await this.lapseEnded(filed.court);
      const c = await this.caseOnEntry(entry);
      if (c === null || c.state === 'lapsed') return null;
      if (c.isOpen()) return new Refusal('court-before-the-court', { entry, case: c.n });
      return new Refusal('court-already-decided', this.closedFacts(c, await this.factsOf(c)));
    });
  }

  /* ─────────────────────────── the court's turn ─────────────────────── */

  /**
   * ⭐ Run `step` in `court`'s turn ({@link DocumentApi.keptTurns}): one write
   * at a time per COURT (D6; paths W7). A filing, a plea, a contest, a
   * verdict, a seat's amendment asked of the court, a told mark and the lapse
   * each take it, and each re-reads its case inside it — so two acts on one
   * case in one moment can never both pass a check the other's write makes
   * false, and two readers never both lapse one case. A step that throws is
   * the caller's to hear; the next step runs regardless. ⚠ Never re-entered
   * for the same court — a step calls {@link lapseEnded}, never
   * {@link reconcile}.
   */
  private inCourt<T>(court: string, step: () => Promise<T>): Promise<T> {
    return DocumentApi.keptTurns(CASE_KIND).run(court, step);
  }

  /* ─────────────────────────── the case's steps ─────────────────────── */

  /** Write a new case on a hold (`file`, and an `--entry` contest). */
  /**
   * Write a new case on a hold (`file`, and an `--entry` contest) under
   * `court`, numbered there by the one sequencer (paths D3) — inside the
   * court's turn — and file its readers: private to the court's holder and
   * the accused (D7's mechanism, as a hire's). Everybody else reads it only
   * through this court's projection.
   */
  private async openCase(court: string, facts: HoldFacts, proposal: Proposal | null, by: 'moderator' | 'accused'): Promise<Case> {
    const data = new Case(`${court}/cases/0`, {
      entry: facts.entry,
      respondentKey: facts.subjectKey,
      respondentPlayerId: facts.playerId,
      handle: facts.handle,
      moderator: facts.moderator,
      seat: facts.seatRef,
      rule: facts.rule,
      proposal,
      filedBy: by,
      filedAt: ModerationApi.now(),
      state: 'filed',
      evidence: facts.evidence,
    }).toData();
    const filed = await DocumentApi.fileKept(CASE_KIND, court, data, {
      folder: 'cases',
      n: 'next',
      readers: {
        mode: 'private',
        ...(facts.playerId !== null ? { allow: `${TemplatePathPrefixes.avatar}${facts.playerId}` } : {}),
      },
    });
    return new Case(filed.path, { ...data, n: filed.n });
  }

  /**
   * ⭐ Contest a case: the statement on the record, the advisory jury's
   * poll opened (requirements § What happens on its own), and the moderator
   * and the jury pool told at once (D7) — else owed.
   */
  private async contestCase(c: Case, statement: string): Promise<void> {
    c.state = 'contested';
    c.statement = statement;
    c.contestedAt = ModerationApi.now();
    c.toldFiled = true;
    // ⭐ paths D8: the jury is a vote UNDER the case — `<case>/jury`.
    c.poll = await VoteApi.askFor(`Case ${c.n} — uphold, lift, or vary?`, JURY_ANSWERS, { under: c.path, as: { leaf: 'jury' } });
    await this.saveCase(c);
    // ⭐ D11: a contested case is on Court Day from now.
    await this.courtDayMoved();
    if (await this.tell(this.moderatorBodies(c), 'court-notice-contested', { case: c.n, who: c.handle })) {
      c.toldModerator = [...c.toldModerator, 'contest'];
    }
    const jury: Stuff[] = [];
    for (const body of PlayerApi.connectedAvatars()) if (await CompactApi.inJuryPool(body)) jury.push(body);
    if (await this.tell(jury, 'court-notice-jury', { case: c.n })) {
      const told = jury.map((b) => b.getIdentityPath()).filter((p): p is string => p !== null);
      c.toldJury = [...new Set([...c.toldJury, ...told])];
    }
    await this.saveCase(c);
  }

  /**
   * The court's entry that makes a hold a sentence of `span` (D2, D3): its
   * end counts from when the act was recorded — time held counts toward
   * it — and a proposal's level (`--account`/`--network`) rides it (D4).
   */
  private entryFor(
    c: Case,
    outcome: CourtEntry['outcome'],
    by: string | null,
    facts: HoldFacts,
    span: number | 'permanent',
    level: Proposal['level'],
  ): CourtEntry {
    return {
      case: c.n,
      court: c.court,
      outcome,
      by,
      change: {
        until: span === 'permanent' ? null : facts.at + span,
        class: 'sentence',
        ...(level !== null ? { level } : {}),
      },
    };
  }

  /** A case by the number typed — the court's own — or the refusal *There is no case 9.* */
  private async caseTyped(court: string, typed: string): Promise<Case | Refusal> {
    const noSuch = new Refusal('court-no-such-case', { case: typed });
    if (!/^\d+$/.test(typed)) return noSuch;
    const doc = await DocumentApi.readKept(CASE_KIND, `${court}/cases/${Number(typed)}`);
    return doc === null ? noSuch : this.keptCase(doc);
  }

  /** A stored case, read. */
  private keptCase(doc: StoredDocument): Case {
    return new Case(doc.getPath(), doc.getData());
  }

  /** The cases still before one court, lowest number first — found by their state, never by reading every case it kept. */
  private async openCasesOf(court: string): Promise<Case[]> {
    // In the order a case passes through them, so one that moves on while this
    // reads is found where it went; the later reading of it stands.
    const open = new Map<number, Case>();
    for (const state of OPEN_CASE_STATES) {
      for (const c of await this.casesKeyed('state', { eq: state })) if (c.court === court) open.set(c.n, c);
    }
    return [...open.values()].sort((a, b) => a.n - b.n);
  }

  /** Every case of every court found by one card key (`state`, `respondentKey`, `moderator`, `filedOn`), by court then number. */
  private async casesKeyed(key: string, q: { eq?: string }): Promise<Case[]> {
    return (await DocumentApi.findKept(CASE_KIND, key, q))
      .map((d) => this.keptCase(d))
      .sort((a, b) => a.court.localeCompare(b.court) || a.n - b.n);
  }

  /** The case on a moderation entry (one per entry, D1, D5), in whichever court it was filed — or null. */
  private async caseOnEntry(entry: number): Promise<Case | null> {
    return (await this.casesKeyed('filedOn', { eq: `moderation:${entry}` }))[0] ?? null;
  }

  /**
   * Mark what has been told on a case, on the case as it stands NOW: the
   * words were found outside the court's turn, and a plea or a verdict that
   * landed meanwhile is not written back over (sweep-2 review).
   */
  private async markTold(told: Case, mark: (c: Case) => void): Promise<void> {
    await this.inCourt(told.court, async () => {
      const doc = await DocumentApi.readKept(CASE_KIND, told.path);
      if (doc === null) return;
      const c = this.keptCase(doc);
      mark(c);
      await this.saveCase(c);
    });
  }

  /** File a case again at its number, in its court — only ever inside the court's turn ({@link inCourt}). */
  private async saveCase(c: Case): Promise<void> {
    await DocumentApi.fileKept(CASE_KIND, c.court, c.toData(), { folder: 'cases', n: c.n });
  }

  /**
   * ⭐ The court `--in` names (paths W7) — by the bodies' rule
   * (`GrammarApi.pathAmong`) over the `court` documents: a trailing part of
   * its path, or the whole path; absent, the Compact's. Or the refusal:
   * *There is no court called nowhere.*, or the words name several.
   */
  private async courtNamed(words?: string): Promise<string | Refusal> {
    const typed = String(words ?? '').trim();
    if (typed === '') return REALM_COURT;
    const courts = (await this.courts()).map((c) => c.getPath()).sort();
    const named = GrammarApi.pathAmong(typed, courts);
    if (named.kind === 'one') return named.one;
    if (named.kind === 'none') return new Refusal('court-no-such-court', { word: typed });
    return new Refusal('court-ambiguous', { word: typed, paths: named.tie.join(', ') });
  }

  /** The courts declared — every `court` document. */
  private async courts(): Promise<StoredDocument[]> {
    return DocumentApi.listOfKind(COURT_KIND);
  }

  /** A court in a sentence — its declared name (`the Compact's court`), else `the court`. */
  private async courtWords(court: string): Promise<string> {
    const doc = (await this.courts()).find((d) => d.getPath() === court);
    const name = doc?.getData().name;
    return typeof name === 'string' && name.trim() !== '' ? name : 'the court';
  }

  /** The act a case is about, as the court reads it now. */
  private async factsOf(c: Case): Promise<HoldFacts> {
    const facts = await ModerationApi.holdFacts(c.entry);
    if (facts instanceof Refusal) {
      throw new Error(`CourtLogic: case ${c.n}'s entry ${c.entry} is not in the moderation record`);
    }
    return facts;
  }

  /** A closed case — decided, pleaded or lapsed — refuses every step, saying how it closed. */
  private closedRefusal(c: Case, facts: HoldFacts): Refusal | null {
    return c.isOpen() ? null : new Refusal('court-already-decided', this.closedFacts(c, facts));
  }

  /** The facts `court-already-decided` words a closed case with. */
  private closedFacts(c: Case, facts: HoldFacts): Record<string, string | number> {
    return {
      case: c.n,
      state: c.state,
      verdict: c.verdict !== null ? this.verdictWords(c.verdict) : '',
      sentence:
        c.state === 'pleaded' && c.proposal !== null ? this.sentenceWords(facts.act, facts.where, c.proposal.span) : '',
    };
  }

  /** A closed case's outcome notice — decided or lapsed — for `your` (the accused) or `the` (the moderator). */
  private async outcomeNotice(c: Case, whose: 'your' | 'the'): Promise<[string, Record<string, unknown>]> {
    if (c.state === 'lapsed' || c.verdict === null) return ['court-notice-lapsed', { case: c.n }];
    const facts = await this.factsOf(c);
    return [
      'court-notice-decided',
      { case: c.n, whose, what: this.actNoun(facts.act, facts.where), verdict: this.verdictWords(c.verdict) },
    ];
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

  /** `text` with every character a regular expression would read as syntax escaped. */
  private escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * The act and where, as the court says it: *muted in help*, *banned from
   * the plaza* — and an inspection reads as an **inspection of a home**
   * (the requirements: its docket line and verdict use those words, as a
   * mute reads as a mute).
   */
  private actWords(act: ModerationAct | null, where: string): string {
    switch (act) {
      case 'ban':
        return `banned from ${where}`;
      case 'emote-only':
        return `held to emotes in ${where}`;
      case 'inspect':
        return `inspection of ${where}`;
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
   * "30 days", "14 days", "23 hours" — a length as the court says it: the
   * largest unit that divides it, else the largest that fits, rounded.
   * ⚠ Days are the court's largest unit — the transcript reads *proposed
   * 14 days* and *varied to 7 days* — where moderation's own lines say *2
   * weeks* (`Sanction`'s words), so this is the court's wording, not a
   * copy of moderation's.
   */
  private spanWords(ms: number): string {
    const units: Array<[number, string]> = [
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

  /** The act as a noun, where: *mute in help*, *ban from the plaza* (a decided notice's words). */
  private actNoun(act: ModerationAct | null, where: string): string {
    switch (act) {
      case 'ban':
        return `ban from ${where}`;
      case 'emote-only':
        return `hold to emotes in ${where}`;
      case 'inspect':
        return `inspection of ${where}`;
      default:
        return `mute in ${where}`;
    }
  }

  /** A sentence's length in words: `14 days`, or `a permanent sentence`. */
  private sentenceSpanWords(span: number | 'permanent'): string {
    return span === 'permanent' ? 'a permanent sentence' : this.spanWords(span);
  }

  /** The sentence entered, as the plea says it: *banned from the plaza for 14 days* (or *permanently*). */
  private sentenceWords(act: ModerationAct | null, where: string, span: number | 'permanent'): string {
    return `${this.actWords(act, where)} ${span === 'permanent' ? 'permanently' : `for ${this.spanWords(span)}`}`;
  }

  /** How the court decided, in words: *varied to 7 days*, *lifted*, *upheld at 30 days*. */
  private verdictWords(verdict: CaseVerdict): string {
    if (verdict.outcome === 'lifted' || verdict.span === null) return 'lifted';
    const span = verdict.span;
    if (verdict.outcome === 'varied') return `varied to ${this.sentenceSpanWords(span)}`;
    return span === 'permanent' ? 'upheld as a permanent sentence' : `upheld at ${this.spanWords(span)}`;
  }

  /**
   * A hold on one person: a mute, an emote-only hold, a ban, or an
   * inspection of their home (privacy-holes D12 — contestable: the court's
   * lift ends it, its vary changes the length). Never an eject or a delete
   * (G1).
   */
  private isHold(act: ModerationAct | null): boolean {
    return act === 'mute' || act === 'emote-only' || act === 'ban' || act === 'inspect';
  }

  /* ─────────────────────────── telling ──────────────────────────────── */

  /**
   * The accused's bodies signed in now: every character of the account, or
   * a guest's one body. ⚠ Signed in, not merely in the world — a body held
   * after its connection dropped has nobody to read a notice (hiring's
   * rule, D5 there), so it is owed at the next sign-in instead.
   */
  private accusedBodies(c: Case): Stuff[] {
    const key = c.respondentKey;
    if (key.startsWith('account:')) {
      return PlayerApi.avatarsOfUser(key.slice('account:'.length)).filter((b) => b.isConnected());
    }
    if (key.startsWith('guest:')) {
      const body = PlayerApi.findAvatarByPlayerId(key.slice('guest:'.length));
      return body?.isConnected() ? [body] : [];
    }
    return [];
  }

  /** The filing moderator's body (a character), when it is signed in now. */
  private moderatorBodies(c: Case): Stuff[] {
    const body = c.moderator === '' ? undefined : PlayerApi.findAvatarByPlayerId(c.moderator);
    return body?.isConnected() ? [body] : [];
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

}
