// VoteLogic — the hot-reloadable logic singleton behind VoteApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { randomInt } from 'crypto';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity } from '../../../lib/security/decorators';
import { law, LawClause } from '../../../lib/governance/LawBinding';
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
import { StandingApi, type RollMember } from '../../../api/standing';
import { WorldClockApi } from '../../../api/worldclock';
import type { StreamPoll } from '@saxonberg/types';
import { Collections } from '../../../lib/persistence/Collections';
import Vote, { VOTE_MAX_ANSWERS, VOTE_MIN_ANSWERS, type RollRef, type VoteSecrecy } from '../../../lib/vote/Vote';
import Ballot from '../../../lib/vote/Ballot';
import { HouseCount } from '../../../lib/vote/HouseCount';
import { RankedCount } from '../../../lib/vote/RankedCount';
import { EmploymentApi } from '../../../api/employment';
import { User } from '../../../lib/identity/User';
import { Group } from '../../../lib/social/Group';
import type {
  HouseRuleShares,
  OwnedVoteSpec,
  PollAsked,
  PollDone,
  PollRow,
  PollTotals,
  RankedResult,
  VotePosition,
} from '../../../api/vote';

const VoteApiCallers = SecurityPolicies.FromModule('/api/vote#VoteApi');

/** The duplicate-key error code a unique index raises (the `(vote, voter)` index on a racing first vote). */
const DUPLICATE_KEY = 11000;

/**
 * How many times a ballot re-reads a secret, final vote's urn when another
 * process wrote it first. Each retry means someone else's ballot landed,
 * so running out is a defect worth hearing, never a quiet loss.
 */
const URN_TRIES = 50;

/**
 * The `about` key of a court case — `court:case:<n>`, the shape the court's
 * clerk asks its advisory jury with. A vote about a court case is a jury:
 * the poll rows say so and the overlay of a host in the jury pool shows it.
 */
const COURT_CASE = /^court:case:(\d+)$/;

/**
 * Votes — one substrate for every vote (court plan D29): asks one (the
 * host's gate, D10 — the logic decides, never a validator), takes one vote
 * per account as a ballot stored in the vote's secrecy mode (privacy-holes
 * D9, `Ballot`), counts the ballots into the vote's totals when it ends and
 * seals them in the mode's closed form (kept, so a recount can be made),
 * asks and ends the votes the court's clerk owns, and runs the
 * legislature's (floor W1): a bill version's public, standing-counted vote
 * (`cast`, `drop`, `houseCount`, `positionsOf`) and a Speaker election's
 * secret, ranked one, weighed at its close. Reached only through `VoteApi`.
 *
 * ⭐ A secret vote never names a voter: no method here returns a ballot
 * but the test world's {@link storedBallotsForTest}, and the only game reads
 * of a secret vote's ballots are {@link countOf} and the ranked close. ⭐⭐ And the store does not name one
 * either: a secret, changeable ballot carries a keyed slip (none once
 * closed, re-inserted shuffled), a secret, final vote keeps who voted apart from the answers.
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

  /**
   * ⭐ The open secret, changeable votes whose ballots have been checked for
   * the shape before the modes (`{ voter, answer }` together) since boot —
   * each re-keyed to its slip once, at the vote's first cast here
   * ({@link rekeyOld}). A memo, never a warm: a reload checks again.
   */
  private rekeyed = new Set<number>();

  /** See {@link VoteApi.list}. */
  @CallSecurity(VoteApiCallers)
  public async list(): Promise<PollRow[]> {
    if (!PersistApi.isConnected()) return [];
    const open = VoteLogic.pollsOf(await Vote.find<Vote>({ closedAt: null }, { sort: { n: 1 } }));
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
    const open = VoteLogic.pollsOf(await Vote.find<Vote>({ closedAt: null }, { sort: { n: 1 } }));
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
      secrecy: 'secret-changeable',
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

      const refused = await this.castIn(vote, voter, choice);
      if (refused) return refused;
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

  /**
   * See {@link VoteApi.askForTest}: an ordinary poll in a named secrecy
   * mode, asked as the acting body (its opener, so `poll end` ends it) —
   * with no host gate, because it is the test world's staging.
   */
  @CallSecurity(VoteApiCallers)
  public async askForTest(question: string, answers: readonly string[], secrecy: VoteSecrecy): Promise<number> {
    this.requireRecord('askForTest');
    if (answers.length < VOTE_MIN_ANSWERS || answers.length > VOTE_MAX_ANSWERS) {
      throw new Error(`VoteApi.askForTest: a vote takes ${VOTE_MIN_ANSWERS}–${VOTE_MAX_ANSWERS} answers, not ${answers.length}`);
    }
    const probe = new Vote();
    probe.secrecy = secrecy;
    if (probe.getSecrecy() !== secrecy) {
      throw new Error(`VoteApi.askForTest: "${String(secrecy)}" is not a secrecy mode (public, secret-final, secret-changeable)`);
    }
    const actor: unknown = ExecutionContextApi.getActor();
    const asker = actor instanceof Stuff ? actor : null;
    const vote = await this.open(String(question ?? '').trim(), [...answers], {
      about: null,
      tallyWhileOpen: true,
      opener: asker?.getIdentityPath() ?? null,
      host: asker !== null && PlayerApi.isAvatarStuff(asker) ? asker.getPlayerId() : null,
      secrecy,
    });
    return vote.n;
  }

  /**
   * See {@link VoteApi.storedBallotsForTest}: every row the store holds for
   * vote `n`, exactly as stored — the drive's read that the store keeps the
   * mode's promise.
   */
  @CallSecurity(VoteApiCallers)
  public async storedBallotsForTest(n: number): Promise<Record<string, unknown>[]> {
    this.requireRecord('storedBallotsForTest');
    return PersistApi.find(Collections.Ballots, { vote: n });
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

  /* ───────────────── owned votes: the legislature's (floor W1) ───────────────── */

  /**
   * See {@link VoteApi.askOwned}. ⭐ The settings are checked as a whole,
   * and a combination nothing counts is a defect (P3): a standing-counted
   * one-answer vote is public (its ballots name whose standing weighs); a
   * ranked vote is standing-counted, weighs one stock, is secret and
   * changeable (G5) and ends at its own time.
   */
  @CallSecurity(VoteApiCallers)
  public async askOwned(spec: OwnedVoteSpec): Promise<number> {
    this.requireRecord('askOwned');
    const about = String(spec.about ?? '').trim();
    if (about === '') throw new Error('VoteApi.askOwned: a vote its owner asks names what it is about');
    const answers = [...spec.answers];
    const ranked = spec.method === 'ranked';
    // ⭐ A ranked vote is an election among whoever stands: one candidate
    // is still a vote (it needs a ballot to win — floor W6); none is not.
    if (ranked ? answers.length < 1 : answers.length < VOTE_MIN_ANSWERS || answers.length > VOTE_MAX_ANSWERS) {
      throw new Error(`VoteApi.askOwned: a vote takes ${VOTE_MIN_ANSWERS}–${VOTE_MAX_ANSWERS} answers (a ranked one, any number from 1), not ${answers.length}`);
    }
    const probe = new Vote();
    probe.secrecy = spec.secrecy;
    if (probe.getSecrecy() !== spec.secrecy) throw new Error(`VoteApi.askOwned: "${String(spec.secrecy)}" is not a secrecy mode`);
    if (spec.counting === 'standing' && !ranked && spec.secrecy !== 'public') {
      throw new Error('VoteApi.askOwned: a standing-counted vote of one answer each is public — its ballots name whose standing weighs');
    }
    if (ranked) {
      if (spec.counting !== 'standing' || spec.weighs === undefined) {
        throw new Error('VoteApi.askOwned: a ranked vote is standing-counted and names the roll it weighs');
      }
      if (spec.secrecy !== 'secret-changeable') throw new Error('VoteApi.askOwned: a ranked vote is secret and changeable (G5)');
      if (spec.closesAtS === undefined) throw new Error('VoteApi.askOwned: a ranked vote ends at its own time (closesAtS)');
    }
    const vote = await this.open(String(spec.question ?? '').trim(), answers, {
      about,
      tallyWhileOpen: false,
      opener: null,
      host: null,
      secrecy: spec.secrecy,
      owned: {
        counting: spec.counting,
        electorate: spec.electorate,
        method: spec.method,
        weighs: spec.weighs,
        closesAtS: spec.closesAtS,
        wipedWithAccounts: spec.wipedWithAccounts,
      },
    });
    return vote.n;
  }

  /**
   * See {@link VoteApi.cast}. The actor's ballot on an owned vote, in its
   * turn: a standing-counted public vote's position (`answer`, a number —
   * the same answer again keeps its `sinceS`, another restarts it: D10), or
   * a ranked vote's ranking (an array). Refused for anyone who is not their
   * account's Compact character on a Compact vote (D14), and on a vote not
   * open — closed, or past its time (closed here, on read).
   *
   * @nothing `null` is *the ballot is cast*.
   */
  @CallSecurity(VoteApiCallers)
  public async cast(n: number, answer: number | readonly number[]): Promise<Refusal | null> {
    this.requireRecord('cast');
    return this.inVote(n, async () => {
      const vote = await this.ownedVote(n, 'cast');
      const voter = this.castingVoter(vote);
      if (voter instanceof Refusal) return voter;
      if (!(await this.settled(vote)).isOpen()) return new Refusal('floor-vote-not-open', {});
      if (vote.getMethod() === 'ranked') {
        if (!Array.isArray(answer)) throw new Error(`VoteApi.cast: vote ${n} is ranked — cast a ranking`);
        const ranking = this.rankingOf(vote, answer as readonly number[]);
        const ballot = new Ballot();
        ballot.vote = vote.n;
        ballot.slip = this.slipOf(vote.n, voter.account);
        ballot.ranking = ranking;
        if (vote.wipedWithAccounts === true) ballot.wipedWithAccounts = true;
        await this.writeBallot(ballot, ['vote', 'slip']);
        return null;
      }
      if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 1 || answer > vote.answers.length) {
        throw new Error(`VoteApi.cast: vote ${n} has no answer ${String(answer)}`);
      }
      if (vote.getCounting() !== 'standing' || vote.getSecrecy() !== 'public') {
        throw new Error(`VoteApi.cast: vote ${n} is not a standing-counted public vote — nothing casts on it here`);
      }
      const [held] = await Ballot.find<Ballot>({ vote: vote.n, voter: voter.account });
      const ballot = new Ballot();
      ballot.vote = vote.n;
      ballot.voter = voter.account;
      ballot.subject = voter.subject;
      ballot.answer = answer;
      // ⭐ D10: the same answer keeps its ramp; a changed (or a first) one starts it now.
      ballot.sinceS = held?.answer === answer && held.sinceS !== null ? held.sinceS : this.nowS();
      if (vote.wipedWithAccounts === true) ballot.wipedWithAccounts = true;
      await this.writeBallot(ballot, ['vote', 'voter']);
      return null;
    });
  }

  /**
   * See {@link VoteApi.drop}. ⭐ G8, D16: the ballot stays, answerless —
   * it weighs and counts nothing, and still says the account once held a
   * position (`everCast`). The row is written again without its answer
   * (a keyed write only ever sets fields, so the old row goes first, in the
   * vote's turn). False when the actor held no position.
   */
  @CallSecurity(VoteApiCallers)
  public async drop(n: number): Promise<boolean> {
    this.requireRecord('drop');
    return this.inVote(n, async () => {
      const vote = await this.ownedVote(n, 'drop');
      if (vote.getCounting() !== 'standing' || vote.getSecrecy() !== 'public' || vote.getMethod() === 'ranked') {
        throw new Error(`VoteApi.drop: vote ${n} is not a continuous public vote — a position is dropped only there`);
      }
      const voter = this.castingVoter(vote);
      if (voter instanceof Refusal) return false;
      const [held] = await Ballot.find<Ballot>({ vote: vote.n, voter: voter.account });
      if (!held || held.answer === null) return false;
      await PersistApi.deleteMany(Collections.Ballots, { vote: vote.n, voter: voter.account });
      const kept = new Ballot();
      kept.vote = vote.n;
      kept.voter = voter.account;
      if (vote.wipedWithAccounts === true) kept.wipedWithAccounts = true;
      await this.writeBallot(kept, ['vote', 'voter']);
      return true;
    });
  }

  /** See {@link VoteApi.closeOwned}: ends an owned vote in its turn; a closed one is left as it is. */
  @CallSecurity(VoteApiCallers)
  public async closeOwned(n: number): Promise<void> {
    this.requireRecord('closeOwned');
    await this.inVote(n, async () => {
      const vote = await this.ownedVote(n, 'closeOwned');
      await this.close(vote);
    });
  }

  /**
   * See {@link VoteApi.houseCount}: one house's count of a standing-counted
   * public vote at `atS` (now, by default) — its positions, the house's
   * roll ({@link rollOf}), and the rule's numbers (floor D10). The count by
   * standing (the Votes Act 4.4, bound).
   */
  @CallSecurity(VoteApiCallers)
  @law(LawClause.ByStanding)
  public async houseCount(n: number, roll: RollRef, rule: HouseRuleShares, atS?: number): Promise<HouseCount> {
    this.requireRecord('houseCount');
    const vote = await this.ownedVote(n, 'houseCount');
    if (vote.getCounting() !== 'standing' || vote.getSecrecy() !== 'public') {
      throw new Error(`VoteApi.houseCount: vote ${n} is not a standing-counted public vote`);
    }
    const positions = await this.heldPositions(vote.n);
    return new HouseCount(positions, await this.readRoll(roll), { ...rule, atS: atS ?? this.nowS() });
  }

  /**
   * ⭐⭐ See {@link VoteApi.rollOf} (bodies plan B6, D124, D125) — the one
   * door every roll kind is read through:
   *
   * - a **stock**'s roll is the standing's (`StandingApi.rollOf`, which
   *   this alone reads);
   * - a **seat**'s holders on the durable record (`EmploymentApi.rollOf`);
   * - a stored **group**'s members (a `managed:` reference; any other
   *   provider's group keeps no durable membership, so it is a defect).
   *
   * A holder roll is people, and a vote keeps one ballot per account: each
   * member's account is found by their character (`User` by `playerIds`,
   * one query), a member whose account is gone is not on the roll, and two
   * characters of one account are one row — the first by path. `heads`
   * gives every member one; `standing` (a stock's) their scalar.
   */
  @CallSecurity(VoteApiCallers)
  public async rollOf(roll: RollRef): Promise<RollMember[]> {
    return this.readRoll(roll);
  }

  /** The roll itself ({@link rollOf}) — read by the counts inside this logic too. */
  private async readRoll(roll: RollRef): Promise<RollMember[]> {
    const source = roll.source;
    if (source.kind === 'stock') {
      const members = await StandingApi.rollOf(source.stock);
      return roll.weighs === 'heads' ? members.map((m) => ({ ...m, scalar: 1 })) : members;
    }
    if (roll.weighs !== 'heads') throw new Error(`VoteApi.rollOf: a ${source.kind} roll weighs by heads (only a stock has standing)`);
    const paths = source.kind === 'position' ? await EmploymentApi.rollOf(source.organization, source.position) : await this.groupMembers(source.group);
    const playerIdOf = (path: string): string => path.split('/').filter(Boolean).pop() ?? '';
    const ids = [...new Set(paths.map(playerIdOf).filter((id) => id !== ''))];
    const accountOf = new Map<string, string>();
    for (const user of ids.length > 0 ? await User.find<User>({ playerIds: { $in: ids } }) : []) {
      const id = String(user._id ?? '');
      if (id === '') continue;
      for (const pid of user.playerIds) accountOf.set(pid, `account:${id}`);
    }
    const seen = new Set<string>();
    const out: RollMember[] = [];
    for (const subject of [...new Set(paths)].sort()) {
      const accountKey = accountOf.get(playerIdOf(subject));
      if (accountKey === undefined || seen.has(accountKey)) continue;
      seen.add(accountKey);
      out.push({ accountKey, subject, scalar: 1 });
    }
    return out;
  }

  /** A stored group's members, by their keys (identity paths) — a `managed:` reference only (D126). */
  private async groupMembers(ref: string): Promise<string[]> {
    const id = /^managed:(.+)$/.exec(ref)?.[1];
    if (id === undefined) throw new Error(`VoteApi.rollOf: '${ref}' is not a stored group — only a managed group keeps its members`);
    const group = await Group.findById<Group>(id);
    return group === null ? [] : [...group.memberIds];
  }

  /**
   * See {@link VoteApi.positionsOf}: who holds which answer — a **public**
   * vote's only (votes.md's seam): a secret vote is refused as a defect,
   * never read.
   */
  @CallSecurity(VoteApiCallers)
  public async positionsOf(n: number): Promise<VotePosition[]> {
    this.requireRecord('positionsOf');
    const vote = await this.ownedVote(n, 'positionsOf');
    if (vote.getSecrecy() !== 'public') throw new Error(`VoteApi.positionsOf: vote ${n} is secret — no read names its voters`);
    return this.heldPositions(vote.n);
  }

  /**
   * See {@link VoteApi.rankedResult}: a closed ranked vote's rounds and its
   * rankings (the sealed rows, in their shuffled order) — no name, no
   * weight. Null while it is open (a vote past its time is closed here).
   */
  @CallSecurity(VoteApiCallers)
  public async rankedResult(n: number): Promise<RankedResult | null> {
    this.requireRecord('rankedResult');
    const vote = await this.inVote(n, async () => this.settled(await this.ownedVote(n, 'rankedResult')));
    if (vote.getMethod() !== 'ranked') throw new Error(`VoteApi.rankedResult: vote ${n} is not ranked`);
    if (vote.isOpen()) return null;
    const rounds = vote.rounds ?? [];
    const last = rounds.at(-1);
    const rankings = (await Ballot.find<Ballot>({ vote: vote.n }))
      .filter((b) => b.slip === null && b.voter === null && b.ranking !== null)
      .map((b) => [...(b.ranking ?? [])]);
    return {
      vote: vote.n,
      answers: [...vote.answers],
      rounds: rounds.map((r) => ({ ...r, totals: [...r.totals], dropped: [...r.dropped], tied: [...r.tied] })),
      rankings,
      winner: last?.winner ?? null,
      tied: [...(last?.tied ?? [])],
    };
  }

  /**
   * See {@link VoteApi.ownRanking}. ⭐ Keyed by the ACTOR's own slip — the
   * keyed digest of the vote and the acting account (`slipOf`), so no
   * argument can name anybody else, and the voter must be one who may cast
   * here ({@link castingVoter}: a Compact vote's ballot is its Compact
   * character's). Nothing is written; a closed vote's slips are gone, so it
   * answers null. A copy of the stored rows names no voter by this read.
   */
  @CallSecurity(VoteApiCallers)
  public async ownRanking(n: number): Promise<number[] | null> {
    this.requireRecord('ownRanking');
    const vote = await this.inVote(n, async () => this.settled(await this.ownedVote(n, 'ownRanking')));
    if (vote.getMethod() !== 'ranked') throw new Error(`VoteApi.ownRanking: vote ${n} is not ranked`);
    if (!vote.isOpen()) return null;
    const voter = this.castingVoter(vote);
    if (voter instanceof Refusal) return null;
    const [mine] = await Ballot.find<Ballot>({ vote: vote.n, slip: this.slipOf(vote.n, voter.account) });
    return mine?.ranking ? [...mine.ranking] : null;
  }

  /**
   * See {@link VoteApi.holdsOpenPosition}: does the account hold an answer
   * on an open standing-counted vote — the Compact-character lock's
   * question (D14: a held ballot's `subject` must stay true).
   */
  @CallSecurity(VoteApiCallers)
  public async holdsOpenPosition(accountKey: string): Promise<boolean> {
    if (!PersistApi.isConnected()) return false;
    const held = (await Ballot.find<Ballot>({ voter: accountKey })).filter((b) => b.answer !== null);
    for (const ballot of held) {
      const [vote] = await Vote.find<Vote>({ n: ballot.vote });
      if (vote && vote.isOpen() && vote.getCounting() === 'standing') return true;
    }
    return false;
  }

  /**
   * See {@link VoteApi.everCast}: has the account ever held a ballot on any
   * of these votes — an answer held now, or one it dropped (G8).
   */
  @CallSecurity(VoteApiCallers)
  public async everCast(ns: readonly number[], accountKey: string): Promise<boolean> {
    this.requireRecord('everCast');
    if (ns.length === 0) return false;
    const wanted = new Set(ns);
    return (await Ballot.find<Ballot>({ voter: accountKey })).some((b) => wanted.has(b.vote));
  }

  /** The held positions of a public vote — every ballot with an answer, as the count reads it. */
  private async heldPositions(n: number): Promise<VotePosition[]> {
    return (await Ballot.find<Ballot>({ vote: n }))
      .filter((b) => b.answer !== null && b.subject !== null && b.sinceS !== null)
      .map((b) => ({ subject: b.subject as string, answer: b.answer as number, sinceS: b.sinceS as number }));
  }

  /** An owned vote by its number — its owner asked it, so a missing one or a poll is a defect. */
  private async ownedVote(n: number, what: string): Promise<Vote> {
    const vote = await this.voteNumbered(n, what);
    if (vote.about === null) throw new Error(`VoteApi.${what}: vote ${n} is a poll — whoever asked it runs it`);
    return vote;
  }

  /**
   * ⭐ A vote whose time has come is closed now (on read — floor D11's
   * shape; nothing is scheduled). Called inside the vote's turn.
   */
  private async settled(vote: Vote): Promise<Vote> {
    if (vote.isDue(this.nowS())) await this.close(vote);
    return vote;
  }

  /**
   * ⭐ D14: who casts — the acting body's account, and the identity path
   * whose standing weighs; on a Compact vote only an account's Compact
   * character, so a guest, an NPC and any other character are refused.
   */
  private castingVoter(vote: Vote): { account: string; subject: string } | Refusal {
    const account = this.voterOfActor();
    const actor: unknown = ExecutionContextApi.getActor();
    const compact = vote.getElectorate() === 'compact';
    if (account === null || !(actor instanceof Stuff) || !PlayerApi.isAvatarStuff(actor)) {
      return compact ? new Refusal('floor-not-compact', {}) : new Refusal('poll-needs-account', {});
    }
    if (compact && actor.getUser()?.compactCharacterId() !== actor.getPlayerId()) {
      return new Refusal('floor-not-compact', {});
    }
    const subject = actor.getIdentityPath();
    if (subject === null) throw new Error('VoteLogic: a player body with no identity path cannot hold a position');
    return { account, subject };
  }

  /**
   * A ranking as cast: each answer's number once, each one the vote has.
   * ⚠ The caller (the floor) resolves names and words a repeat or a
   * stranger (*You ranked Wren twice.*); reaching here with one is a
   * defect.
   */
  private rankingOf(vote: Vote, ranking: readonly number[]): number[] {
    const seen = new Set<number>();
    for (const a of ranking) {
      if (!Number.isInteger(a) || a < 1 || a > vote.answers.length || seen.has(a)) {
        throw new Error(`VoteApi.cast: [${ranking.join(', ')}] is not a ranking of vote ${vote.n}'s ${vote.answers.length} answers`);
      }
      seen.add(a);
    }
    if (seen.size === 0) throw new Error(`VoteApi.cast: an empty ranking on vote ${vote.n}`);
    return [...ranking];
  }

  /** The game clock, in whole-or-fractional game seconds (floor D12: never the wall clock). */
  private nowS(): number {
    return WorldClockApi.getNow().value;
  }

  /* ─────────────────────────── the record ───────────────────────────── */

  /**
   * Open a vote: its number claimed, saved. ⭐ Every vote the game asks is
   * `secret-changeable` today — a show's poll and a jury alike (D29); the
   * other modes are the legislature's to ask (only the test world's
   * {@link askForTest} opens one now). A secret, final vote gets its one
   * urn row here, empty at revision 0, so every ballot only ever updates it.
   */
  private async open(
    question: string,
    answers: string[],
    how: {
      about: string | null;
      tallyWhileOpen: boolean;
      opener: string | null;
      host: string | null;
      secrecy: VoteSecrecy;
      /** The legislature's settings (floor D6, D30) — absent on every poll and jury. */
      owned?: Omit<OwnedVoteSpec, 'question' | 'answers' | 'about' | 'secrecy'>;
    },
  ): Promise<Vote> {
    const vote = new Vote();
    const owned = how.owned;
    if (owned) {
      if (owned.counting === 'standing') vote.counting = 'standing';
      if (owned.electorate === 'compact') vote.electorate = 'compact';
      if (owned.method === 'ranked') vote.method = 'ranked';
      vote.weighs = owned.weighs ?? null;
      vote.closesAtS = owned.closesAtS ?? null;
      if (owned.wipedWithAccounts === true) vote.wipedWithAccounts = true;
    }
    vote.n = await this.claimVote();
    vote.question = question;
    vote.answers = answers;
    vote.about = how.about;
    vote.tallyWhileOpen = how.tallyWhileOpen;
    vote.secrecy = how.secrecy;
    vote.opener = how.opener;
    vote.host = how.host;
    vote.openedAt = Date.now();
    vote.closedAt = null;
    vote.totals = null;
    await vote.save();
    if (vote.getSecrecy() === 'secret-final') {
      const urn = new Ballot();
      urn.vote = vote.n;
      urn.urn = [];
      urn.rev = 0;
      await PersistApi.saveMany(Collections.Ballots, [await urn.toBatchWrite()]);
    }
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
    host.getHostedApp((a) => MixinApi.isBroadcastHost(a))?.republishShow();
  }

  /**
   * ⭐ End a vote closed by an act (D8, D29), inside its turn: the ballots
   * are counted, sealed in the mode's closed form ({@link seal}) and KEPT
   * (privacy-holes D9 — a recount can be made), and the totals written
   * last. A vote already closed with its totals returns them and touches
   * nothing; one stamped closed whose totals were never written (a crash
   * between the two) is finished.
   */
  private async close(vote: Vote): Promise<PollTotals> {
    if (!vote.isOpen() && vote.totals !== null) return this.totalsFrom(vote, vote.totals);
    if (vote.isOpen()) {
      vote.closedAt = Date.now();
      await vote.save();
    }
    const counts = await this.countOf(vote);
    // ⭐ G5: a ranked vote is weighed NOW — inside its turn and before its
    // slips are gone — and only its rounds are kept.
    if (vote.getMethod() === 'ranked' && vote.rounds === null) {
      vote.rounds = [...(await this.rankedCountOf(vote)).rounds];
      await vote.save();
    }
    await this.seal(vote);
    vote.totals = counts;
    await vote.save();
    this.voteMoved(vote);
    return this.totalsFrom(vote, counts);
  }

  /**
   * ⭐⭐ The weighted ranked count at the close (floor D30, G5): the roll of
   * the roll the vote weighs ({@link rollOf}), read now; each member's slip recomputed
   * (`slipOf`) and paired IN MEMORY with that member's scalar as it stands
   * now; each open slip ballot's ranking given the weight of the slip it
   * carries (none: not on the roll, weighs nothing). Nothing pairing an
   * account, a weight or a ranking leaves this method — only the rounds.
   */
  private async rankedCountOf(vote: Vote): Promise<RankedCount> {
    if (vote.weighs === null) throw new Error(`VoteLogic: ranked vote ${vote.n} weighs no roll`);
    const weightOfSlip = new Map<string, number>();
    for (const m of await this.readRoll(vote.weighs)) {
      weightOfSlip.set(this.slipOf(vote.n, m.accountKey), m.scalar);
    }
    const ballots = (await Ballot.find<Ballot>({ vote: vote.n }))
      .filter((b) => b.slip !== null && b.ranking !== null)
      .map((b) => ({ ranking: b.ranking ?? [], weight: weightOfSlip.get(b.slip ?? '') ?? 0 }));
    return new RankedCount(ballots, vote.answers.length);
  }

  /**
   * ⭐ A closed vote's ballots, put in the form its mode keeps (D9):
   *
   * - **public** — kept as they are;
   * - **secret, changeable** — each answer re-inserted as `{ vote, answer }`
   *   in a shuffled order under a fresh id and the slip rows deleted, so not
   *   even the key's holder can pair an account with an answer, nor the
   *   ids say who voted first (any row still in the shape before the modes
   *   is re-keyed first, so it carries a slip and no voter);
   * - **secret, final** — the roll deleted: the voter is never kept; the
   *   urn stays.
   */
  private async seal(vote: Vote): Promise<void> {
    const secrecy = vote.getSecrecy();
    if (secrecy === 'public') return;
    if (secrecy === 'secret-final') {
      await PersistApi.deleteMany(Collections.Ballots, { vote: vote.n, voter: { $type: 'string' } });
      return;
    }
    await this.rekeyVote(vote.n);
    const rows = await Ballot.find<Ballot>({ vote: vote.n });
    const slipped = rows.filter((b) => b.slip !== null);
    // ⭐ Re-inserted, not rewritten in place (D92): the slip rows' ids are
    // in cast order, so each answer goes back as a fresh `{ vote, answer }`
    // row, in a shuffled order under new ids, and the slip rows are deleted.
    // Inserted FIRST, so a crash between leaves both — and a second seal
    // sees sealed rows already standing and only deletes.
    const sealedAlready = rows.some(
      (b) => b.slip === null && b.voter === null && (b.answer !== null || b.ranking !== null),
    );
    if (!sealedAlready && slipped.length > 0) {
      // An answer, or a ranked vote's ranking — and nothing else of the row.
      const answers = slipped.map((b) => ({ answer: b.answer, ranking: b.ranking }));
      for (let i = answers.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [answers[i], answers[j]] = [answers[j]!, answers[i]!];
      }
      const writes = [];
      for (const { answer, ranking } of answers) {
        const sealed = new Ballot();
        sealed.vote = vote.n;
        sealed.answer = answer;
        sealed.ranking = ranking;
        if (vote.wipedWithAccounts === true) sealed.wipedWithAccounts = true;
        writes.push(await sealed.toBatchWrite());
      }
      await PersistApi.saveMany(Collections.Ballots, writes);
    }
    await PersistApi.deleteMany(Collections.Ballots, { vote: vote.n, slip: { $type: 'string' } });
  }

  /**
   * ⭐ Store one ballot in the vote's mode (D9), in the vote's turn — or the
   * refusal (`poll-final`: a secret, final vote takes one ballot):
   *
   * - **public** — `{ vote, voter, answer }`, keyed `(vote, voter)`;
   * - **secret, changeable** — `{ vote, slip, answer }`, keyed `(vote, slip)`,
   *   the slip a keyed digest of the vote and the account
   *   (`PersistApi.keyedDigest`), so voting again finds and replaces it;
   * - **secret, final** — the roll row first (its unique index is what
   *   refuses a second ballot across processes), then the answer into the
   *   urn ({@link dropIntoUrn}).
   *
   * @nothing `null` is *the ballot is cast* — there is no refusal to tell.
   */
  private async castIn(vote: Vote, voter: string, choice: number): Promise<Refusal | null> {
    const secrecy = vote.getSecrecy();
    const ballot = new Ballot();
    ballot.vote = vote.n;
    if (secrecy === 'public') {
      ballot.voter = voter;
      ballot.answer = choice;
      await this.writeBallot(ballot, ['vote', 'voter']);
      return null;
    }
    if (secrecy === 'secret-changeable') {
      if (!this.rekeyed.has(vote.n)) {
        await this.rekeyVote(vote.n);
        this.rekeyed.add(vote.n);
      }
      ballot.slip = this.slipOf(vote.n, voter);
      ballot.answer = choice;
      await this.writeBallot(ballot, ['vote', 'slip']);
      return null;
    }
    const roll = await Ballot.find<Ballot>({ vote: vote.n, voter });
    if (roll.length > 0) return new Refusal('poll-final', { poll: vote.n });
    ballot.voter = voter;
    try {
      await PersistApi.saveMany(Collections.Ballots, [await ballot.toBatchWrite()]);
    } catch (err) {
      // Another process's ballot from this account reached the roll first.
      if (this.isDuplicateKey(err)) return new Refusal('poll-final', { poll: vote.n });
      throw this.ballotWriteFailed(err);
    }
    await this.dropIntoUrn(vote.n, choice);
    return null;
  }

  /**
   * ⭐ Insert one answer at a random position in a secret, final vote's urn:
   * an optimistic keyed update over the revision it was read at, setting
   * the next one (`where: { rev }`, `insert: false` — zero rows matched
   * means another process wrote first: re-read and retry). An array with
   * random insertion has no order to correlate with who voted when, and its
   * one row carries only the time of the last ballot, which the roll shows
   * anyway.
   */
  private async dropIntoUrn(n: number, choice: number): Promise<void> {
    for (let tries = 0; tries < URN_TRIES; tries++) {
      const urn = (await Ballot.find<Ballot>({ vote: n })).find((b) => b.isUrn());
      if (!urn || urn.urn === null || urn.rev === null) {
        throw new Error(`VoteLogic: secret, final vote ${n} has no urn — every one is made when its vote opens`);
      }
      const read = urn.rev;
      const answers = [...urn.urn];
      answers.splice(randomInt(answers.length + 1), 0, choice);
      urn.urn = answers;
      urn.rev = read + 1;
      const write = await urn.toBatchWrite({ key: ['vote'], fields: ['urn', 'rev'], insert: false });
      if ((await PersistApi.saveMany(Collections.Ballots, [{ ...write, where: { rev: read } }])) === 1) return;
    }
    throw new Error(`VoteLogic: the urn of vote ${n} was written by someone else ${URN_TRIES} times running — the ballot is on the roll and not in the urn`);
  }

  /** A secret, changeable ballot's slip while its vote is open: the keyed digest of the vote and the account. */
  private slipOf(n: number, voter: string): string {
    return PersistApi.keyedDigest('ballot', `${n}:${voter}`);
  }

  /**
   * ⭐ Re-key vote `n`'s ballots still in the shape before the modes —
   * `voter` and `answer` together — to their slips (D9; no shim: the stored
   * rows themselves are converted). The slip row is written keyed by its
   * slip, then the old row deleted by its key, so a crash between the two
   * leaves a row the next re-key writes over again with the same answer.
   * Only ever asked of a secret, changeable vote.
   */
  private async rekeyVote(n: number): Promise<void> {
    const old = (await Ballot.find<Ballot>({ vote: n })).filter((b) => b.voter !== null && b.answer !== null);
    for (const row of old) {
      const voter = row.voter as string;
      const slipped = new Ballot();
      slipped.vote = n;
      slipped.slip = this.slipOf(n, voter);
      slipped.answer = row.answer;
      await this.writeBallot(slipped, ['vote', 'slip']);
      await PersistApi.deleteMany(Collections.Ballots, { vote: n, voter });
    }
  }

  /**
   * ⭐ Write one changeable ballot: keyed by `(vote, voter)` or
   * `(vote, slip)`, so a second vote from the account updates its row. Two
   * FIRST votes racing both try to insert (another process — this one
   * serializes them in the vote's turn), and the unique index refuses the
   * second with a duplicate key — which is the race resolving to one row;
   * the loser writes again and updates the winner's row. Anything else, or
   * a second failure, is thrown — sanitized ({@link ballotWriteFailed}).
   */
  private async writeBallot(ballot: Ballot, key: readonly ['vote', 'voter' | 'slip']): Promise<void> {
    const write = await ballot.toBatchWrite({ key });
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
   * The count per answer (answer 1 first), per mode: a secret, final vote's
   * from its urn; any other's from its rows' answers (a roll row and an urn
   * row carry none). ⭐ The only game read of the ballots: it keeps the
   * answers and drops everything else.
   */
  private async countOf(vote: Vote): Promise<number[]> {
    const ballots = await Ballot.find<Ballot>({ vote: vote.n });
    const answers =
      vote.getSecrecy() === 'secret-final'
        ? ballots.flatMap((b) => b.urn ?? [])
        : ballots.flatMap((b) => {
            // A ranked ballot's count is its first preference (its rounds are `Vote.rounds`).
            const a = b.answer ?? b.ranking?.[0] ?? null;
            return a === null ? [] : [a];
          });
    const counts = vote.answers.map(() => 0);
    for (const a of answers) {
      if (a >= 1 && a <= counts.length) counts[a - 1]! += 1;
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
    const found = VoteLogic.pollsOf(await Vote.find<Vote>({ n: Number(typed) }));
    return found[0] ?? noSuch;
  }

  /**
   * ⭐ The votes the `poll` verb and the overlay may see: every vote counted
   * one ballot each — a show's poll, the court's jury. A legislature's vote
   * (standing-counted: floor D6, D30) is the floor's, read through
   * `FloorApi`, never `poll`: to the poll surfaces it does not exist.
   * (Static: a call through the instance's proxy costs a gate check per
   * read, which the poll reads felt.)
   */
  private static pollsOf(votes: readonly Vote[]): Vote[] {
    return votes.filter((v) => v.getCounting() === 'heads');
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
