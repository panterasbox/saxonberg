// VoteLogic — the hot-reloadable logic singleton behind VoteApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Stuff } from '../../../lib/stuff/Stuff';
import { Refusal } from '../../../lib/errors';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PersistApi } from '../../../api/persist';
import { PlayerApi } from '../../../api/player';
import { MixinApi } from '../../../api/mixin';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import { StreamApi } from '../../../api/stream';
import { CommandLineApi } from '../../../api/command-line';
import { CompactApi } from '../../../api/compact';
import type { StreamPoll } from '@saxonberg/types';
import { Collections } from '../../../lib/persistence/Collections';
import Vote, { VOTE_MAX_ANSWERS, VOTE_MIN_ANSWERS } from '../../../lib/vote/Vote';
import Ballot from '../../../lib/vote/Ballot';
import type { PollAsked, PollDone, PollRow, PollTotals } from '../../../api/vote';

const VoteApiCallers = SecurityPolicies.FromModule('/api/vote#VoteApi');

/** The duplicate-key error code a unique index raises (the `(vote, voter)` index on a racing first vote). */
const DUPLICATE_KEY = 11000;

/**
 * The `about` key of a court case — `court:case:<n>`, the shape the court's
 * clerk asks its advisory jury with. A vote about a court case is a jury:
 * the poll rows say so and the overlay of a host in the jury pool shows it.
 */
const COURT_CASE = /^court:case:(\d+)$/;

/**
 * Votes — one substrate for every vote (court plan D29): asks one (the
 * host's gate, D10 — the logic decides, never a validator), takes one vote
 * per account as a ballot keyed by the account, counts the ballots into the
 * vote's totals when it ends and deletes them, and asks and ends the votes
 * the court's clerk owns. Reached only through `VoteApi`.
 *
 * ⭐ A secret vote never names a voter: no method here returns a ballot,
 * and the only read of the ballots is {@link countOf}.
 *
 * ⭐ A vote that is not `tallyWhileOpen` (a jury) keeps its tallies in
 * here while it is open: `list` and `one` give null for them, `totalsOf`
 * gives null until the vote has closed.
 *
 * @internal
 */
export class VoteLogic extends ApiLogic {
  /**
   * ⭐ The vote counter (`claimHire`'s shape): seeded from the top row on
   * first use, then claimed synchronously, so two votes asked in one moment
   * never share a number. A memo, never a warm — a reload re-seeds.
   */
  private voteTop: number | null = null;

  /**
   * ⭐ One write at a time per vote (the finalize audit): a ballot, an end
   * and the clerk's end of one vote each take that vote's turn and re-read
   * the vote inside it — so a ballot cast before the close is counted and
   * reported as voted, one after it is refused with nothing written, and a
   * second close returns the first's totals. Each entry is the tail of one
   * vote's chain, deleted when the vote is idle.
   */
  private turns = new Map<number, Promise<unknown>>();

  /** See {@link VoteApi.list}. */
  @CallSecurity(VoteApiCallers)
  public async list(): Promise<PollRow[]> {
    if (!PersistApi.isConnected()) return [];
    const open = await Vote.find<Vote>({ closedAt: null }, { sort: { n: 1 } });
    const rows: PollRow[] = [];
    for (const vote of open) rows.push(await this.rowOf(vote));
    return rows;
  }

  /**
   * See {@link VoteApi.onAir}. ⭐ G5: an ordinary poll on its host's own
   * overlay only; a vote about a court case on the overlay of a host in the
   * jury pool (asked of the host's body — not resident, not asked, not
   * shown). Through {@link rowOf}, so an open jury's tallies stay null here
   * too.
   */
  @CallSecurity(VoteApiCallers)
  public async onAir(hostPlayerId: string): Promise<StreamPoll[]> {
    if (!PersistApi.isConnected()) return [];
    const open = await Vote.find<Vote>({ closedAt: null }, { sort: { n: 1 } });
    const own = open.filter((v) => v.about === null && v.host === hostPlayerId);
    const juries = open.filter((v) => this.caseOf(v) !== null);
    let holdsCourt = false;
    if (juries.length > 0) {
      const body = PlayerApi.findAvatarByPlayerId(hostPlayerId);
      holdsCourt = body !== undefined && (await CompactApi.inJuryPool(body));
    }
    const shown = [...own, ...(holdsCourt ? juries : [])].sort((a, b) => a.n - b.n);
    const out: StreamPoll[] = [];
    for (const vote of shown) {
      const row = await this.rowOf(vote);
      out.push({ poll: row.poll, question: row.question, jury: row.jury, tally: row.tally });
    }
    return out;
  }

  /** See {@link VoteApi.one}. */
  @CallSecurity(VoteApiCallers)
  public async one(which: string): Promise<PollRow | Refusal> {
    this.requireRecord('one');
    const vote = await this.voteTyped(which);
    if (vote instanceof Refusal) return vote;
    return this.rowOf(vote);
  }

  /** See {@link VoteApi.ask}. */
  @CallSecurity(VoteApiCallers)
  public async ask(question: string, answers: string): Promise<PollAsked> {
    this.requireRecord('ask');
    const actor: unknown = ExecutionContextApi.getActor();
    // ⭐ D10 / G2: at launch only the host asks — the body whose stream runs
    // a program whose pen it holds. A seat that names its show is one more
    // leg here, later.
    if (!(actor instanceof Stuff) || (await StreamApi.programGate(actor)) !== 'ok' || !PlayerApi.isAvatarStuff(actor)) {
      return new Refusal('poll-not-host', {});
    }
    const words = this.answersOf(answers);
    if (words.length > VOTE_MAX_ANSWERS) return new Refusal('poll-too-many-answers', {});
    if (words.length < VOTE_MIN_ANSWERS) return new Refusal('poll-needs-two-answers', {});
    // ⭐ A poll's question and answers are durable text others read, so a
    // mute reaches them too (moderation-go-live D19), asked of the asker
    // before anything is written. A poll lands at no place and no channel —
    // only a realm-wide act covers it, as a forum post.
    if (MixinApi.isCitizen(actor)) {
      const refused = actor.expressionRefusal({
        kind: 'speech',
        node: new ModerationNode('realm'),
        text: [String(question ?? ''), ...words].join('\n'),
        freeSlots: [],
        private: false,
      });
      if (refused) return refused;
    }
    const vote = await this.open(String(question ?? '').trim(), words, {
      about: null,
      tallyWhileOpen: true,
      opener: actor.getIdentityPath(),
      host: actor.getPlayerId(),
    });
    return { poll: vote.n, question: vote.question, choices: this.choicesOf(vote) };
  }

  /** See {@link VoteApi.vote}. */
  @CallSecurity(VoteApiCallers)
  public async vote(which: string, answer: string): Promise<PollDone | Refusal> {
    this.requireRecord('vote');
    const voter = this.voterOfActor();
    if (voter === null) return new Refusal('poll-needs-account', {});
    const typedVote = await this.voteTyped(which);
    if (typedVote instanceof Refusal) return typedVote;
    // ⭐ In the vote's turn, re-read: a ballot is written only while the
    // vote is open, and the close (in the same turn) counts every one.
    return this.inVote(typedVote.n, async () => {
      const vote = await this.voteNumbered(typedVote.n, 'vote');
      if (!vote.isOpen()) return new Refusal('poll-closed', { poll: vote.n });
      const typed = String(answer ?? '').trim();
      const choice = /^\d+$/.test(typed) ? Number(typed) : 0;
      if (choice < 1 || choice > vote.answers.length) {
        return new Refusal('poll-no-such-answer', { poll: vote.n, answer: typed });
      }

      const ballot = new Ballot();
      ballot.vote = vote.n;
      ballot.voter = voter;
      ballot.answer = choice;
      await this.cast(ballot);
      // A live tally moved; a hidden one (a jury's) moves nothing anyone sees.
      if (vote.tallyWhileOpen) this.voteMoved(vote);
      return { poll: vote.n };
    });
  }

  /** See {@link VoteApi.end}. */
  @CallSecurity(VoteApiCallers)
  public async end(which: string): Promise<PollTotals | Refusal> {
    this.requireRecord('end');
    const typedVote = await this.voteTyped(which);
    if (typedVote instanceof Refusal) return typedVote;
    return this.inVote(typedVote.n, async (): Promise<PollTotals | Refusal> => {
      const vote = await this.voteNumbered(typedVote.n, 'end');
      // A vote about something is its owner's: a jury's ends when its case is decided.
      if (vote.about !== null) return new Refusal('poll-the-courts', { poll: vote.n, case: this.ownedCase(vote) });
      const actor: unknown = ExecutionContextApi.getActor();
      const who = actor instanceof Stuff ? actor.getIdentityPath() : null;
      if (who === null || who !== vote.opener) return new Refusal('poll-not-yours', { poll: vote.n });
      if (!vote.isOpen()) return new Refusal('poll-closed', { poll: vote.n });
      return this.close(vote);
    });
  }

  /** See {@link VoteApi.askFor}. */
  @CallSecurity(VoteApiCallers)
  public async askFor(question: string, answers: readonly string[], about: string): Promise<number> {
    this.requireRecord('askFor');
    if (answers.length < VOTE_MIN_ANSWERS || answers.length > VOTE_MAX_ANSWERS) {
      throw new Error(`VoteApi.askFor: a vote takes ${VOTE_MIN_ANSWERS}–${VOTE_MAX_ANSWERS} answers, not ${answers.length}`);
    }
    if (String(about ?? '').trim() === '') throw new Error('VoteApi.askFor: a vote its owner asks names what it is about');
    const vote = await this.open(question, [...answers], { about, tallyWhileOpen: false, opener: null, host: null });
    return vote.n;
  }

  /** See {@link VoteApi.endFor}. */
  @CallSecurity(VoteApiCallers)
  public async endFor(n: number): Promise<PollTotals> {
    this.requireRecord('endFor');
    return this.inVote(n, async () => {
      const vote = await this.voteNumbered(n, 'endFor');
      if (vote.about === null) throw new Error(`VoteApi.endFor: vote ${n} is not about anything — whoever asked it ends it`);
      // Closed already (a verdict after a lapse, a retry): `close` answers its recorded totals.
      return this.close(vote);
    });
  }

  /** See {@link VoteApi.totalsOf}. */
  @CallSecurity(VoteApiCallers)
  public async totalsOf(n: number): Promise<PollTotals | null> {
    this.requireRecord('totalsOf');
    const vote = await this.voteNumbered(n, 'totalsOf');
    if (vote.isOpen() || vote.totals === null) return null;
    return this.totalsFrom(vote, vote.totals);
  }

  /* ─────────────────────────── the record ───────────────────────────── */

  /**
   * Open a vote: its number claimed, saved. ⭐ Every vote is `secret` today
   * — a show's poll and a jury alike (D29); a public vote is the
   * legislature's to ask.
   */
  private async open(
    question: string,
    answers: string[],
    how: { about: string | null; tallyWhileOpen: boolean; opener: string | null; host: string | null },
  ): Promise<Vote> {
    const vote = new Vote();
    vote.n = await this.claimVote();
    vote.question = question;
    vote.answers = answers;
    vote.about = how.about;
    vote.tallyWhileOpen = how.tallyWhileOpen;
    vote.secret = true;
    vote.opener = how.opener;
    vote.host = how.host;
    vote.openedAt = Date.now();
    vote.closedAt = null;
    vote.totals = null;
    await vote.save();
    this.voteMoved(vote);
    return vote;
  }

  /**
   * ⭐ P17: a vote opened, took a vote or ended — told locally, never
   * broadcast: an ordinary poll's host re-publishes their show (the feed
   * re-reads {@link onAir} for that host alone). A vote with an owner needs
   * no notice of its own: the court re-publishes the shows of the hosts who
   * hold it at the contest that opens its jury and the verdict or lapse
   * that closes it, and a ballot on a hidden tally moves nothing anyone sees.
   */
  private voteMoved(vote: Vote): void {
    if (vote.host === null) return;
    const host = PlayerApi.findAvatarByPlayerId(vote.host);
    // The host's stream is their Rodney's (broadcast W7).
    if (host === undefined || !MixinApi.isAetherHost(host)) return;
    for (const app of host.getHostedApps()) if (MixinApi.isBroadcastHost(app)) app.republishShow();
  }

  /**
   * ⭐ End a vote closed by an act (D8, D29), inside its turn: the ballots
   * are counted into `totals` and deleted — only totals are kept. A vote
   * already closed returns its stored totals and touches nothing.
   */
  private async close(vote: Vote): Promise<PollTotals> {
    if (!vote.isOpen()) return this.totalsFrom(vote, vote.totals ?? vote.answers.map(() => 0));
    vote.closedAt = Date.now();
    await vote.save();
    const counts = await this.countOf(vote);
    vote.totals = counts;
    await vote.save();
    await PersistApi.deleteMany(Collections.Ballots, { vote: vote.n });
    this.voteMoved(vote);
    return this.totalsFrom(vote, counts);
  }

  /**
   * ⭐ Write one ballot: keyed by `(vote, voter)`, so a second vote from the
   * account updates its row. Two FIRST votes racing both try to insert
   * (another process — this one serializes them in the vote's turn), and
   * the unique index refuses the second with a duplicate key — which is the
   * race resolving to one row; the loser writes again and updates the
   * winner's row. Anything else, or a second failure, is thrown —
   * sanitized ({@link ballotWriteFailed}).
   */
  private async cast(ballot: Ballot): Promise<void> {
    const write = await ballot.toBatchWrite({ key: ['vote', 'voter'] });
    try {
      await PersistApi.saveMany(Collections.Ballots, [write]);
    } catch (err) {
      if (!this.isDuplicateKey(err)) throw this.ballotWriteFailed(err);
      try {
        await PersistApi.saveMany(Collections.Ballots, [write]);
      } catch (again) {
        throw this.ballotWriteFailed(again);
      }
    }
  }

  /**
   * ⭐ A failed ballot write, as thrown on: the error's class and code, and
   * NEVER the driver's message — a duplicate key's names the key it hit
   * (`dup key: { voter: "account:<id>" }`), and a secret vote names no voter
   * anywhere, a log line included.
   */
  private ballotWriteFailed(err: unknown): Error {
    const kind = err instanceof Error ? err.name : typeof err;
    const code = err instanceof Error ? (err as Error & { code?: unknown }).code : undefined;
    return new Error(`VoteLogic: the ballot write failed (${kind}${code !== undefined ? `, code ${String(code)}` : ''})`);
  }

  /**
   * Run `step` in vote `n`'s turn ({@link turns}): after every write to that
   * vote already queued. A step that throws is the caller's to hear; the
   * next step runs regardless.
   */
  private async inVote<T>(n: number, step: () => Promise<T>): Promise<T> {
    const before = this.turns.get(n);
    const run = before === undefined ? step() : before.then(step, step);
    this.turns.set(n, run);
    try {
      return await run;
    } finally {
      if (this.turns.get(n) === run) this.turns.delete(n);
    }
  }

  /** Is this a unique index's refusal — the driver's own error, or a bulk write carrying one? */
  private isDuplicateKey(err: unknown): boolean {
    if (!(err instanceof Error)) return false;
    const code = (err as Error & { code?: unknown }).code;
    if (code === DUPLICATE_KEY) return true;
    const writeErrors = (err as Error & { writeErrors?: unknown }).writeErrors;
    return (
      Array.isArray(writeErrors) &&
      writeErrors.length > 0 &&
      writeErrors.every((e: unknown) => (e as { code?: unknown } | null)?.code === DUPLICATE_KEY)
    );
  }

  /**
   * The count per answer, from the ballots (answer 1 first). ⭐ The only
   * read of the ballots: it keeps the answers and drops the voters.
   */
  private async countOf(vote: Vote): Promise<number[]> {
    const ballots = await Ballot.find<Ballot>({ vote: vote.n });
    const counts = vote.answers.map(() => 0);
    for (const b of ballots) {
      if (b.answer >= 1 && b.answer <= counts.length) counts[b.answer - 1]! += 1;
    }
    return counts;
  }

  /* ─────────────────────────── the reads ────────────────────────────── */

  /**
   * ⭐ One vote as anyone reads it — the poll's projection. A hidden tally
   * (an open vote not `tallyWhileOpen`) is not even counted; an open live
   * one is counted; a closed vote's are its recorded totals. `jury` and
   * `case` are derived from `about`.
   */
  private async rowOf(vote: Vote): Promise<PollRow> {
    const open = vote.isOpen();
    const counts = open
      ? vote.tallyWhileOpen
        ? await this.countOf(vote)
        : null
      : (vote.totals ?? vote.answers.map(() => 0));
    const forCase = this.caseOf(vote);
    return {
      poll: vote.n,
      question: vote.question,
      jury: forCase !== null,
      case: forCase,
      state: open ? 'open' : 'closed',
      choices: this.choicesOf(vote),
      tally: counts === null ? null : this.tallyWords(vote.answers, counts, false),
      numbered: counts === null ? null : this.tallyWords(vote.answers, counts, true),
    };
  }

  private totalsFrom(vote: Vote, counts: number[]): PollTotals {
    return {
      poll: vote.n,
      answers: [...vote.answers],
      counts: [...counts],
      words: this.tallyWords(vote.answers, counts, false),
    };
  }

  /** The court case a vote is about (`court:case:7` → 7), or null — not about a case. */
  private caseOf(vote: Vote): number | null {
    const m = COURT_CASE.exec(vote.about ?? '');
    return m ? Number(m[1]) : null;
  }

  /**
   * The case an owned vote's refusal names. ⚠ The court is the only owner
   * today and its row (`poll-the-courts`) is the only one that words an
   * owned vote; an `about` of another shape is a defect for the build that
   * adds that owner and its row.
   */
  private ownedCase(vote: Vote): number {
    const forCase = this.caseOf(vote);
    if (forCase === null) throw new Error(`VoteApi.end: vote ${vote.n} belongs to "${vote.about}", which no row words`);
    return forCase;
  }

  /** `1 harbor · 2 mill · 3 bridge` — the answers as a voter reads them. */
  private choicesOf(vote: Vote): string {
    return vote.answers.map((a, i) => `${i + 1} ${a}`).join(' · ');
  }

  /** `harbor 4 · mill 2 · bridge 1`, or numbered: `1 harbor 4 · 2 mill 2 · 3 bridge 1`. */
  private tallyWords(answers: readonly string[], counts: readonly number[], numbered: boolean): string {
    return answers.map((a, i) => `${numbered ? `${i + 1} ` : ''}${a} ${counts[i] ?? 0}`).join(' · ');
  }

  /**
   * The answers as typed — the rest of the line after the question. The
   * command line's own tokenizer reads them, so a quoted phrase is one
   * answer (`"new mill"`) exactly as it is anywhere else.
   */
  private answersOf(answers: string): string[] {
    const text = String(answers ?? '').trim();
    if (text === '') return [];
    // A leading word stands in for the verb, so the first answer is read
    // as an argument (never a sigil or the say shortcut).
    const parsed = CommandLineApi.parsePipeline(`poll ${text}`).commands[0];
    if (!parsed) return [];
    return parsed.rawTokens
      .slice(1)
      .map((t) => (t.kind === 'word' ? t.value : t.raw))
      .filter((w) => w !== '');
  }

  /** The vote a typed number names, or the refusal (`There is no poll 12.`). */
  private async voteTyped(which: string): Promise<Vote | Refusal> {
    const typed = String(which ?? '').trim();
    const noSuch = new Refusal('poll-no-such-poll', { poll: typed });
    if (!/^\d+$/.test(typed)) return noSuch;
    const found = await Vote.find<Vote>({ n: Number(typed) });
    return found[0] ?? noSuch;
  }

  /** The vote the clerk names — it asked it, so a missing one is a defect. */
  private async voteNumbered(n: number, what: string): Promise<Vote> {
    const found = await Vote.find<Vote>({ n });
    if (!found[0]) throw new Error(`VoteApi.${what}: there is no vote ${n}`);
    return found[0];
  }

  /* ─────────────────────────── the voter ────────────────────────────── */

  /**
   * ⭐ D29: the voter is the acting body's account, as moderation writes it
   * (`account:<userId>`) — one vote per account, whichever character casts
   * it — or null: a guest, whose session has no account, or anything that
   * is not a player's body. Never returned from this class.
   */
  private voterOfActor(): string | null {
    const actor: unknown = ExecutionContextApi.getActor();
    if (!(actor instanceof Stuff) || !PlayerApi.isAvatarStuff(actor) || actor.getIsGuest()) return null;
    const user = actor.getUser();
    if (!user || user.anonymous) return null;
    const id = String(user._id ?? '');
    return id === '' ? null : `account:${id}`;
  }

  /** ⚠ A vote act with no record connected is a defect, not a refusal (P3). */
  private requireRecord(what: string): void {
    if (!PersistApi.isConnected()) throw new Error(`VoteApi.${what}: the vote record is not connected`);
  }

  private async claimVote(): Promise<number> {
    if (this.voteTop === null) {
      const top = await Vote.find<Vote>({}, { sort: { n: -1 }, limit: 1 });
      if (this.voteTop === null) this.voteTop = top[0]?.n ?? 0;
    }
    this.voteTop += 1;
    return this.voteTop;
  }
}
