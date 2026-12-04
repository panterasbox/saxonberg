// PollLogic — the hot-reloadable logic singleton behind PollApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { createHash, randomBytes } from 'crypto';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Stuff } from '../../../lib/stuff/Stuff';
import { Refusal } from '../../../lib/errors';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PersistApi } from '../../../api/persist';
import { PlayerApi } from '../../../api/player';
import { MixinApi } from '../../../api/mixin';
import { StreamApi } from '../../../api/stream';
import { CommandLineApi } from '../../../api/command-line';
import { CompactApi } from '../../../api/compact';
import type { StreamPoll } from '@saxonberg/types';
import { Collections } from '../../../lib/persistence/Collections';
import Poll, { POLL_MAX_ANSWERS, POLL_MIN_ANSWERS } from '../../../lib/poll/Poll';
import Ballot from '../../../lib/poll/Ballot';
import type { PollAsked, PollDone, PollRow, PollTotals } from '../../../api/poll';

const PollApiCallers = SecurityPolicies.FromModule('/api/poll#PollApi');

/** The duplicate-key error code a unique index raises (the `(poll, voter)` index on a racing first vote). */
const DUPLICATE_KEY = 11000;

/**
 * Polls: asks one (the host's gate, D10 — the logic decides, never a
 * validator), takes one vote per account as a salted-hash ballot (D8),
 * counts the ballots into the poll's totals when it ends and deletes them,
 * and asks and ends the court's advisory juries for the clerk. Reached only
 * through `PollApi`.
 *
 * ⭐ An open jury's tallies never leave this class: `list` and `one` give
 * null for them, `totalsOf` gives null until the poll has closed.
 *
 * @internal
 */
export class PollLogic extends ApiLogic {
  /**
   * ⭐ The poll counter (`claimHire`'s shape): seeded from the top row on
   * first use, then claimed synchronously, so two polls asked in one moment
   * never share a number. A memo, never a warm — a reload re-seeds.
   */
  private pollTop: number | null = null;

  /** See {@link PollApi.list}. */
  @CallSecurity(PollApiCallers)
  public async list(): Promise<PollRow[]> {
    if (!PersistApi.isConnected()) return [];
    const open = await Poll.find<Poll>({ closedAt: null }, { sort: { n: 1 } });
    const rows: PollRow[] = [];
    for (const poll of open) rows.push(await this.rowOf(poll));
    return rows;
  }

  /**
   * See {@link PollApi.onAir}. ⭐ G5: an ordinary poll on its host's own
   * overlay only; an advisory jury's on the overlay of a host in the jury
   * pool (asked of the host's body — not resident, not asked, not shown).
   * Through {@link rowOf}, so an open jury's tallies stay null here too.
   */
  @CallSecurity(PollApiCallers)
  public async onAir(hostPlayerId: string): Promise<StreamPoll[]> {
    if (!PersistApi.isConnected()) return [];
    const open = await Poll.find<Poll>({ closedAt: null }, { sort: { n: 1 } });
    const own = open.filter((p) => !p.jury && p.host === hostPlayerId);
    const juries = open.filter((p) => p.jury);
    let holdsCourt = false;
    if (juries.length > 0) {
      const body = PlayerApi.findAvatarByPlayerId(hostPlayerId);
      holdsCourt = body !== undefined && (await CompactApi.inJuryPool(body));
    }
    const shown = [...own, ...(holdsCourt ? juries : [])].sort((a, b) => a.n - b.n);
    const out: StreamPoll[] = [];
    for (const poll of shown) {
      const row = await this.rowOf(poll);
      out.push({ poll: row.poll, question: row.question, jury: row.jury, tally: row.tally });
    }
    return out;
  }

  /** See {@link PollApi.one}. */
  @CallSecurity(PollApiCallers)
  public async one(which: string): Promise<PollRow | Refusal> {
    this.requireRecord('one');
    const poll = await this.pollTyped(which);
    if (poll instanceof Refusal) return poll;
    return this.rowOf(poll);
  }

  /** See {@link PollApi.ask}. */
  @CallSecurity(PollApiCallers)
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
    if (words.length > POLL_MAX_ANSWERS) return new Refusal('poll-too-many-answers', {});
    if (words.length < POLL_MIN_ANSWERS) return new Refusal('poll-needs-two-answers', {});
    const poll = await this.open(String(question ?? '').trim(), words, {
      jury: false,
      case: null,
      opener: actor.getIdentityPath(),
      host: actor.getPlayerId(),
    });
    return { poll: poll.n, question: poll.question, choices: this.choicesOf(poll) };
  }

  /** See {@link PollApi.vote}. */
  @CallSecurity(PollApiCallers)
  public async vote(which: string, answer: string): Promise<PollDone | Refusal> {
    this.requireRecord('vote');
    const account = this.accountOfActor();
    if (account === null) return new Refusal('poll-needs-account', {});
    const poll = await this.pollTyped(which);
    if (poll instanceof Refusal) return poll;
    if (!poll.isOpen()) return new Refusal('poll-closed', { poll: poll.n });
    const typed = String(answer ?? '').trim();
    const choice = /^\d+$/.test(typed) ? Number(typed) : 0;
    if (choice < 1 || choice > poll.answers.length) {
      return new Refusal('poll-no-such-answer', { poll: poll.n, answer: typed });
    }

    const ballot = new Ballot();
    ballot.poll = poll.n;
    ballot.voter = this.voterOf(poll, account);
    ballot.answer = choice;
    await this.cast(ballot);

    // ⭐ A vote that raced the poll's end: `end` stamps the close before it
    // counts, so a ballot written after the stamp is read here and taken
    // back — a ballot exists only while its poll is open.
    const now = (await Poll.find<Poll>({ n: poll.n }))[0];
    if (!now || !now.isOpen()) {
      await PersistApi.deleteMany(Collections.PollBallots, { poll: poll.n, voter: ballot.voter });
      return new Refusal('poll-closed', { poll: poll.n });
    }
    // A live tally moved; a jury's is hidden, so its vote moves nothing anyone sees.
    if (!poll.jury) this.pollMoved(poll);
    return { poll: poll.n };
  }

  /** See {@link PollApi.end}. */
  @CallSecurity(PollApiCallers)
  public async end(which: string): Promise<PollTotals | Refusal> {
    this.requireRecord('end');
    const poll = await this.pollTyped(which);
    if (poll instanceof Refusal) return poll;
    // A jury's poll is the court's: it ends when its case is decided.
    if (poll.jury) return new Refusal('poll-the-courts', { poll: poll.n, case: poll.case ?? 0 });
    const actor: unknown = ExecutionContextApi.getActor();
    const who = actor instanceof Stuff ? actor.getIdentityPath() : null;
    if (who === null || who !== poll.opener) return new Refusal('poll-not-yours', { poll: poll.n });
    if (!poll.isOpen()) return new Refusal('poll-closed', { poll: poll.n });
    return this.close(poll);
  }

  /** See {@link PollApi.askFor}. */
  @CallSecurity(PollApiCallers)
  public async askFor(question: string, answers: readonly string[], forCase: number): Promise<number> {
    this.requireRecord('askFor');
    if (answers.length < POLL_MIN_ANSWERS || answers.length > POLL_MAX_ANSWERS) {
      throw new Error(`PollApi.askFor: a poll takes ${POLL_MIN_ANSWERS}–${POLL_MAX_ANSWERS} answers, not ${answers.length}`);
    }
    const poll = await this.open(question, [...answers], { jury: true, case: forCase, opener: null, host: null });
    return poll.n;
  }

  /** See {@link PollApi.endFor}. */
  @CallSecurity(PollApiCallers)
  public async endFor(n: number): Promise<PollTotals> {
    this.requireRecord('endFor');
    const poll = await this.pollNumbered(n, 'endFor');
    if (!poll.jury) throw new Error(`PollApi.endFor: poll ${n} is not an advisory jury`);
    // Closed already (a verdict after a lapse, a retry): its recorded totals.
    if (!poll.isOpen()) return this.totalsFrom(poll, poll.totals ?? poll.answers.map(() => 0));
    return this.close(poll);
  }

  /** See {@link PollApi.totalsOf}. */
  @CallSecurity(PollApiCallers)
  public async totalsOf(n: number): Promise<PollTotals | null> {
    this.requireRecord('totalsOf');
    const poll = await this.pollNumbered(n, 'totalsOf');
    if (poll.isOpen() || poll.totals === null) return null;
    return this.totalsFrom(poll, poll.totals);
  }

  /* ─────────────────────────── the record ───────────────────────────── */

  /** Open a poll: its number claimed, its salt drawn, saved. */
  private async open(
    question: string,
    answers: string[],
    who: { jury: boolean; case: number | null; opener: string | null; host: string | null },
  ): Promise<Poll> {
    const poll = new Poll();
    poll.n = await this.claimPoll();
    poll.question = question;
    poll.answers = answers;
    poll.jury = who.jury;
    poll.case = who.case;
    poll.opener = who.opener;
    poll.host = who.host;
    poll.openedAt = Date.now();
    poll.closedAt = null;
    poll.totals = null;
    poll.salt = randomBytes(16).toString('hex');
    await poll.save();
    this.pollMoved(poll);
    return poll;
  }

  /**
   * ⭐ P17: a poll opened, took a vote or ended — told locally, never
   * broadcast: an ordinary poll's host re-publishes their show (the feed
   * re-reads {@link onAir} for that host alone). A jury's poll needs no
   * notice of its own: the court re-publishes the shows of the hosts who
   * hold it at the contest that opens the poll and the verdict or lapse
   * that closes it, and a vote on it moves nothing anyone sees.
   */
  private pollMoved(poll: Poll): void {
    if (poll.host === null) return;
    const host = PlayerApi.findAvatarByPlayerId(poll.host);
    if (host !== undefined && MixinApi.isBroadcastHost(host)) host.republishShow();
  }

  /**
   * ⭐ End a poll (D8): the close is stamped first (a vote racing it reads
   * the stamp and takes itself back), then the ballots are counted into
   * `totals` and deleted — only totals are recorded.
   */
  private async close(poll: Poll): Promise<PollTotals> {
    poll.closedAt = Date.now();
    await poll.save();
    const counts = await this.countOf(poll);
    poll.totals = counts;
    await poll.save();
    await PersistApi.deleteMany(Collections.PollBallots, { poll: poll.n });
    this.pollMoved(poll);
    return this.totalsFrom(poll, counts);
  }

  /**
   * ⭐ Write one ballot: keyed by `(poll, voter)`, so a second vote from the
   * account updates its row. Two FIRST votes racing both try to insert, and
   * the unique index refuses the second with a duplicate key — which is
   * the race resolving to one row; the loser writes again and updates the
   * winner's row. Anything else is thrown.
   */
  private async cast(ballot: Ballot): Promise<void> {
    const write = await ballot.toBatchWrite({ key: ['poll', 'voter'] });
    try {
      await PersistApi.saveMany(Collections.PollBallots, [write]);
    } catch (err) {
      if (!this.isDuplicateKey(err)) throw err;
      await PersistApi.saveMany(Collections.PollBallots, [write]);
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

  /** The count per answer, from the ballots (answer 1 first). */
  private async countOf(poll: Poll): Promise<number[]> {
    const ballots = await Ballot.find<Ballot>({ poll: poll.n });
    const counts = poll.answers.map(() => 0);
    for (const b of ballots) {
      if (b.answer >= 1 && b.answer <= counts.length) counts[b.answer - 1]! += 1;
    }
    return counts;
  }

  /* ─────────────────────────── the reads ────────────────────────────── */

  /**
   * ⭐ One poll as anyone reads it. An open jury's tallies are hidden — no
   * count is even read for it; an open ordinary poll's are live; a closed
   * poll's are its recorded totals.
   */
  private async rowOf(poll: Poll): Promise<PollRow> {
    const open = poll.isOpen();
    const counts = open ? (poll.jury ? null : await this.countOf(poll)) : (poll.totals ?? poll.answers.map(() => 0));
    return {
      poll: poll.n,
      question: poll.question,
      jury: poll.jury,
      case: poll.case,
      state: open ? 'open' : 'closed',
      choices: this.choicesOf(poll),
      tally: counts === null ? null : this.tallyWords(poll.answers, counts, false),
      numbered: counts === null ? null : this.tallyWords(poll.answers, counts, true),
    };
  }

  private totalsFrom(poll: Poll, counts: number[]): PollTotals {
    return {
      poll: poll.n,
      answers: [...poll.answers],
      counts: [...counts],
      words: this.tallyWords(poll.answers, counts, false),
    };
  }

  /** `1 harbor · 2 mill · 3 bridge` — the answers as a voter reads them. */
  private choicesOf(poll: Poll): string {
    return poll.answers.map((a, i) => `${i + 1} ${a}`).join(' · ');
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

  /** The poll a typed number names, or the refusal (`There is no poll 12.`). */
  private async pollTyped(which: string): Promise<Poll | Refusal> {
    const typed = String(which ?? '').trim();
    const noSuch = new Refusal('poll-no-such-poll', { poll: typed });
    if (!/^\d+$/.test(typed)) return noSuch;
    const found = await Poll.find<Poll>({ n: Number(typed) });
    return found[0] ?? noSuch;
  }

  /** The poll the clerk names — it asked it, so a missing one is a defect. */
  private async pollNumbered(n: number, what: string): Promise<Poll> {
    const found = await Poll.find<Poll>({ n });
    if (!found[0]) throw new Error(`PollApi.${what}: there is no poll ${n}`);
    return found[0];
  }

  /* ─────────────────────────── the voter ────────────────────────────── */

  /**
   * The account the acting body belongs to (its `User` id), or null — a
   * guest, whose session has no account, or anything that is not a
   * player's body.
   */
  private accountOfActor(): string | null {
    const actor: unknown = ExecutionContextApi.getActor();
    if (!(actor instanceof Stuff) || !PlayerApi.isAvatarStuff(actor) || actor.getIsGuest()) return null;
    const user = actor.getUser();
    if (!user || user.anonymous) return null;
    const id = String(user._id ?? '');
    return id === '' ? null : id;
  }

  /** ⭐ D8: the voter is the account hashed with the poll's own salt. */
  private voterOf(poll: Poll, account: string): string {
    return createHash('sha256').update(`${poll.salt}:${account}`).digest('hex');
  }

  /** ⚠ A poll act with no record connected is a defect, not a refusal (P3). */
  private requireRecord(what: string): void {
    if (!PersistApi.isConnected()) throw new Error(`PollApi.${what}: the poll record is not connected`);
  }

  private async claimPoll(): Promise<number> {
    if (this.pollTop === null) {
      const top = await Poll.find<Poll>({}, { sort: { n: -1 }, limit: 1 });
      if (this.pollTop === null) this.pollTop = top[0]?.n ?? 0;
    }
    this.pollTop += 1;
    return this.pollTop;
  }
}
