// FloorLogic — the hot-reloadable logic singleton behind FloorApi (floor S1).
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { Stuff } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Refusal } from '../../../lib/errors';
import { AccessApi } from '../../../api/access';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PlayerApi } from '../../../api/player';
import { DocumentApi } from '../../../api/document';
import { VoteApi, type HouseRuleShares, type VotePosition } from '../../../api/vote';
import { StandingApi, type RollMember } from '../../../api/standing';
import type { RollRef } from '../../../lib/vote/Vote';
import { SubjectApi } from '../../../api/subject';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { AppApi } from '../../../api/app';
import { GrammarApi } from '../../../api/grammar';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { DefaultCalendar } from '../../../lib/time/DefaultCalendar';
import { Quantity } from '../../../lib/quantity';
import { CompactApi } from '../../../api/compact';
import { CommandApi } from '../../../api/command';
import { MessageApi } from '../../../api/message';
import { StreamApi } from '../../../api/stream';
import { Mml } from '../../../api/mml';
import { SubscriptionApi } from '../../../api/subscription';
import { SUBSCRIPTION_SOURCES } from '@saxonberg/types';
import { HouseCount } from '../../../lib/vote/HouseCount';
import {
  BillLedger,
  type BillEvent,
  type BillRecord,
  type BillState,
  type EnactedEvent,
  type FloorWindows,
  type HouseCertification,
  type SecondedEvent,
} from '../../../lib/governance/BillLedger';
import {
  ElectionLedger,
  type ElectionEvent,
  type ElectionRecord,
  type ElectionPhase,
  type ElectionRefusal,
} from '../../../lib/governance/ElectionLedger';
import type { Stock } from '../../../lib/standing/InfluenceStanding';
import type { Body, BodyHouse, BodyRule } from '../../../lib/governance/Body';
import type Avatar from '../../../lib/character/Avatar';
import type FloorRegister from '../registry/FloorRegister';
import type BodyCatalogue from '../catalogue/BodyCatalogue';
import type {
  BillPosition,
  BillVersionLine,
  BillView,
  ChamberView,
  ClosingFigures,
  ElectionCandidateView,
  ElectionRoundView,
  ElectionView,
  FloorAnswer,
  FloorDocket,
  FloorMine,
  HouseCertificationView,
  HouseFigures,
  HouseNames,
  PrimeMinisterView,
  RecentBill,
} from '../../../api/floor';

/** Only the face calls the logic. */
const FloorApiCallers = SecurityPolicies.FromModule('/api/floor#FloorApi');

/**
 * ⭐ The body every act names when it names none (bodies plan D120 — the
 * ruling's *defaulting to the Compact*): a path, as `LAW_KIND` names a
 * kind. Everything the floor knows of it — its houses, seats, executive,
 * attester, paths and rule — is its `body` document's declaration.
 */
const DEFAULT_BODY = '/compact/legislature';

/** Where the `body` documents are served. */
const BODY_CATALOGUE = '/platform/idea/catalogue/BodyCatalogue';

/** The kind an election is filed as. */
const ELECTION_KIND = 'election';

/**
 * ⚠ The one place the kernel names the law pack's kind (D8, C6): a draft is
 * a `law` document, and a bill freezes one. With the law pack absent the
 * store refuses the kind (`document-kind-undeclared`).
 */
const LAW_KIND = 'law';

/** The kind a bill is filed as. */
const BILL_KIND = 'bill';

/** A draft's folder in its author's home. */
const DRAFTS = 'bills';

/** A house of the body: its key, its names, its roll, its seat (the body's declaration). */
type House = BodyHouse;

/** The one wake the floor arms (D11): replaced on every arm. */
const WAKE_TAG = 'floor-wake';

/** The acting body, when it is a player's body with an account. */
interface Member {
  body: Avatar;
  /** Its identity path — whose standing weighs, whose name a line prints. */
  subject: string;
  /** Its home's key (`/home/<key>`). */
  homeKey: string;
  /** Is it its account's Compact character? */
  compact: boolean;
  /** The account's characters (player ids). */
  playerIds: readonly string[];
  /** The account's voter key (`account:<userId>`), or null for none. */
  accountKey: string | null;
}

/**
 * The legislature: bills and their lifecycle, the houses' counts and
 * certification, the elections of the houses' Speakers (floor D1, D30 —
 * their rules a pure {@link ElectionLedger}, as a bill's are a
 * {@link BillLedger}). Its
 * votes are the vote substrate's (`VoteApi.askOwned` and the statics gated
 * to this class), and its records are `bill` and `election` documents filed
 * by the legislature's register.
 *
 * ⭐ Stateless but for one write chain and one wake (D2, D11): every write
 * that reads a bill and files it again runs in one turn, the bill re-read
 * inside it, so two acts on one bill never file over each other — and a
 * new bill's number is the highest filed plus one, read inside the same
 * turn (after a wipe it starts again at 1).
 *
 * ⭐⭐ Reconcile on read (D11): every call first appends what the game clock
 * has made due — crossings, certifications, enactment by silence, the
 * override, lapses — each stamped with its true time ({@link BillLedger}),
 * then arms one wake at the next deadline, which reconciles again. Nothing
 * is persisted but the events; after a restart the first read re-arms.
 *
 * @internal
 */
export class FloorLogic extends ApiLogic {
  /** The one write turn (D11's chain; one for the whole floor — its writes are few). */
  private turn: Promise<unknown> = Promise.resolve();

  /**
   * ⭐ D74: the game second of this process's last reconcile — no crossing
   * is stamped before it (`HouseCount.walk`). Kept in the process only:
   * after a restart a record's own newest event is the floor (every event
   * was appended at a reading), which is never later than the truth.
   */
  private lastReadingS: number | null = null;

  /** A reconcile queued in the write turn and not yet started — the one later reads join. */
  private queuedReconcile: Promise<void> | null = null;

  /** Every write to the floor in this process, counted ({@link written}) — what unsettles it. */
  private writes = 0;

  /**
   * ⭐⭐ D101: the floor as the last walk left it — the earliest moment
   * anything falls due (null: nothing does), the write count, the standing
   * revision and the settings it was walked at. While the game clock is
   * short of that moment, nothing was written, no standing changed
   * (`StandingApi.revision`, D108) and the settings read the same, a read
   * does not walk the floor again: nothing can be due. ⚠ Decay moves no
   * revision — a fading figure reaches the floor at its next walk. Null: walk.
   */
  private settled: { dueS: number | null; writes: number; standing: number; settings: string } | null = null;

  /**
   * ⭐ D102: each house's roll as the last walk read it — once per stock per
   * walk, shared by every count in it and in the reads that follow while the
   * floor is settled (a roll is a scan of every account, D13).
   */
  private rolls = new Map<string, readonly RollMember[]>();

  /** D102: each open vote's positions as read since the last walk or write — a write forgets them. */
  private positions = new Map<number, Promise<VotePosition[]>>();

  /** D102: the names a walk's reads print, read once until the next walk. */
  private names = new Map<string, Promise<string>>();

  /* ─────────────────────────── reads ─────────────────────────── */

  /** See {@link FloorApi.docket}. */
  @CallSecurity(FloorApiCallers)
  public async docket(): Promise<FloorDocket> {
    const body = await this.body();
    await this.reconcile();
    const now = this.nowS();
    const windows = this.windows(body);
    const out: FloorDocket = { executive: await this.executiveName(body), seeking: [], floor: [], awaiting: [], recently: [] };
    const recent: Array<{ at: number; row: RecentBill }> = [];
    for (const bill of await this.allBills(body)) {
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(now, windows);
      if (state.stage === 'seeking-a-second' && state.pending !== null) {
        out.seeking.push({
          n: bill.n,
          title: bill.title,
          author: await this.nameOf(state.pending.author),
          filed: this.dateWords(state.pending.filedAtS, false),
          seconder: null,
          houses: null,
          pmUntil: null,
        });
      } else if (state.onFloor !== null && (state.stage === 'on-the-floor' || state.stage === 'vetoed' || state.stage === 'passed')) {
        const row = {
          n: bill.n,
          title: bill.title,
          author: await this.nameOf(state.onFloor.version.author),
          filed: this.dateWords(state.onFloor.version.filedAtS, false),
          seconder: await this.nameOf(state.onFloor.second.by),
          houses: await this.housesOf(body, state.onFloor.second.vote, ledger, windows),
          pmUntil: null as string | null,
        };
        if (state.stage === 'passed' && state.passedAtS !== null) {
          out.awaiting.push({ ...row, pmUntil: this.dateWords(state.passedAtS + windows.vetoWindowS, true) });
        } else out.floor.push(row);
        if (state.veto !== null) {
          recent.push({ at: state.veto.atS, row: { n: bill.n, how: 'vetoed', reason: state.veto.reason } });
        }
      } else if (state.enacted !== null) {
        const how: RecentBill['how'] =
          state.enacted.how === 'signed' ? 'signed' : state.enacted.how === 'silence' ? 'enacted-by-silence' : 'overridden';
        recent.push({ at: state.enacted.atS, row: { n: bill.n, how } });
      } else if (state.lapsed !== null) {
        const unseconded = state.lapsed.how === 'unseconded';
        recent.push({
          at: state.lapsed.atS,
          row: {
            n: bill.n,
            how: unseconded ? 'lapsed-unseconded' : 'lapsed-floor',
            days: Math.round((unseconded ? windows.secondLapseS : windows.floorLapseS) / 86_400),
          },
        });
      }
    }
    out.recently = recent.sort((a, b) => b.at - a.at).map((r) => r.row);
    return out;
  }

  /** See {@link FloorApi.bill}. */
  @CallSecurity(FloorApiCallers)
  public async bill(which: string): Promise<BillView | Refusal> {
    const body = await this.body();
    await this.reconcile();
    const bill = await this.billTyped(body, which);
    if (bill instanceof Refusal) return bill;
    const windows = this.windows(body);
    const ledger = this.ledgerOf(body, bill);
    const state = ledger.stateAt(this.nowS(), windows);
    const shown = state.onFloor?.version ?? state.pending ?? bill.versions.at(-1);
    if (shown === undefined) throw new Error(`FloorLogic: bill ${bill.n} has no version`);
    const diff = await DocumentApi.diffOf(bill.amends ?? null, LAW_KIND, shown.body);
    let versions: BillView['versions'] = null;
    if (state.onFloor !== null && bill.versions.length > 1) {
      const current = state.onFloor.version;
      const earlier: BillVersionLine[] = bill.versions
        .filter((v) => v.version < current.version)
        .sort((a, b) => b.version - a.version)
        .map((v) => ({ version: v.version, filed: this.dateWords(v.filedAtS, false) }));
      if (earlier.length > 0) {
        versions = { current: { version: current.version, filed: this.dateWords(current.filedAtS, false) }, earlier };
      }
    }
    const houses = state.onFloor !== null ? await this.housesOf(body, state.onFloor.second.vote, ledger, windows) : null;
    const supporting: BillPosition[] = [];
    const opposing: BillPosition[] = [];
    if (state.onFloor !== null) {
      const vote = state.onFloor.second.vote;
      const rule = this.rule(body);
      const counts = await Promise.all(body.getHouses().map(async (h) => ({ h, count: await this.countOf(vote, h, rule) })));
      for (const p of await this.positionsFor(vote)) {
        const weights: BillPosition['weights'] = [];
        for (const { h, count } of counts) {
          const row = count.rows.find((r) => r.subject === p.subject);
          if (row !== undefined) weights.push({ house: h.short, houseName: h.name, weight: Math.round(row.weight) });
        }
        const position: BillPosition = { name: await this.nameOf(p.subject), weights };
        if (p.answer === 1) supporting.push(position);
        else if (p.answer === 2) opposing.push(position);
      }
    }
    return {
      n: bill.n,
      title: bill.title,
      version: shown.version,
      author: await this.nameOf(shown.author),
      seconder: state.onFloor !== null ? await this.nameOf(state.onFloor.second.by) : null,
      versions,
      text: diff.text,
      against: diff.against,
      diff: diff.against === null ? [] : diff.lines,
      houses,
      pm: this.primeMinisterOf(state, windows),
      executive: await this.executiveName(body),
      supporting,
      opposing,
      discussion: this.subjectPathOf(body, bill).split('/').pop() ?? '',
    };
  }

  /** See {@link FloorApi.chambers}. */
  @CallSecurity(FloorApiCallers)
  public async chambers(): Promise<ChamberView[]> {
    const body = await this.body();
    await this.reconcile();
    const bills = await this.allBills(body);
    return Promise.all(body.getHouses().map((h) => this.chamberOf(body, h, bills)));
  }

  /** See {@link FloorApi.chamber}. */
  @CallSecurity(FloorApiCallers)
  public async chamber(word: string): Promise<ChamberView | Refusal> {
    const body = await this.body();
    const house = body.houseNamed(word);
    if (house === null) return new Refusal('floor-no-such-house', this.noSuchHouse(body, word));
    await this.reconcile();
    return this.chamberOf(body, house, await this.allBills(body));
  }

  /**
   * See {@link FloorApi.mine}: the actor's own position on each bill on the
   * floor (by their identity path, as the positions are held), their own
   * ranking in each open Speaker vote (`VoteApi.ownRanking` — their slip,
   * never a name), and the seats they hold, asked as the law asks them
   * (`CompactApi.holdsOffice`, the check `certify`/`sign` make). Not their
   * account's Compact character: no position and no ballot (they cannot
   * hold one), the seats as they are.
   */
  @CallSecurity(FloorApiCallers)
  public async mine(): Promise<FloorMine> {
    const member = this.member();
    const body = await this.body();
    await this.reconcile();
    const seats: string[] = [];
    for (const h of body.getHouses()) if (await CompactApi.holdsOffice(member.body, h.seat.office)) seats.push(h.key);
    const executive = body.getExecutive();
    const holdsExecutive = executive !== null && (await CompactApi.holdsOffice(member.body, executive.office));
    const out: FloorMine = { positions: [], ballots: [], seats, executive: holdsExecutive };
    if (!member.compact) return out;
    const now = this.nowS();
    const windows = this.windows(body);
    for (const bill of await this.allBills(body)) {
      const state = this.ledgerOf(body, bill).stateAt(now, windows);
      if (state.onFloor === null) continue;
      const held = (await this.positionsFor(state.onFloor.second.vote)).find((p) => p.subject === member.subject);
      if (held?.answer === 1) out.positions.push({ n: bill.n, side: 'support' });
      else if (held?.answer === 2) out.positions.push({ n: bill.n, side: 'oppose' });
    }
    for (const h of body.getHouses()) {
      if (await this.seatHeld(h)) continue;
      const record = await this.openElection(body, h);
      if (record === null) continue;
      const phase = new ElectionLedger(record).phase(windows.certifyWindowS);
      if (phase.kind !== 'voting') continue;
      const ranking = await VoteApi.ownRanking(phase.vote);
      if (ranking === null) continue;
      const opening = new ElectionLedger(record).opening(phase.vote);
      if (opening === null) throw new Error(`FloorLogic: election ${h.key}/${record.n} names vote ${phase.vote}, which it never opened`);
      const names = await Promise.all(
        ranking.map((a) => {
          const subject = opening.candidates[a - 1];
          if (subject === undefined) throw new Error(`FloorLogic: vote ${phase.vote} has no answer ${a}`);
          return this.nameOf(subject);
        }),
      );
      out.ballots.push({ key: h.key, names });
    }
    return out;
  }

  /** See {@link FloorApi.capitalHouseFigures}: the roll's sum and size. */
  @CallSecurity(FloorApiCallers)
  public async capitalHouseFigures(): Promise<{ total: number; members: number }> {
    const roll = await VoteApi.rollOf({ source: { kind: 'stock', stock: 'capital' }, weighs: 'standing' });
    return { total: Math.round(roll.reduce((sum, m) => sum + m.scalar, 0)), members: roll.length };
  }

  /* ─────────────────────────── acts ─────────────────────────── */

  /** See {@link FloorApi.draft}. */
  @CallSecurity(FloorApiCallers)
  public async draft(title: string, amends?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const name = this.slugOf(String(title ?? ''));
    const path = this.draftPath(member, name);
    if ((await DocumentApi.read(path)) !== null) return this.no('floor-draft-taken', { name });
    let data: Record<string, unknown>;
    const lawWord = String(amends ?? '').trim();
    if (lawWord !== '') {
      const law = await this.lawNamed(body, lawWord);
      if (law === null) return this.no('floor-no-such-law', { law: lawWord });
      // The law's own text and title stay the law's; the bill's title rides
      // beside them until filing, with the law it amends (both stripped
      // from the frozen text).
      data = { ...law.data, status: 'draft', amends: law.path, billTitle: String(title).trim() };
    } else {
      // A new law's skeleton: the fields the `law` kind requires, for the
      // author to write. Its instrument is a directive until they say
      // otherwise; it has no articles yet.
      data = {
        title: String(title).trim(),
        instrument: 'directive',
        status: 'draft',
        version: 'v0',
        enactment: { process: 'enacted', body: `the ${body.getName()}`, when: '' },
        articles: [],
      };
    }
    await DocumentApi.save(path, LAW_KIND, data);
    return this.yes('floor-drafted', { path, name });
  }

  /** See {@link FloorApi.file}. */
  @CallSecurity(FloorApiCallers)
  public async file(draft: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    await this.reconcile();
    const word = String(draft ?? '').trim();
    // A draft is named in your own home (`bill file <name>`); a path names
    // one anywhere — and one outside your home is not yours to file.
    const path = word.startsWith('/') ? word.replace(/\/+$/, '') : this.draftPath(member, word);
    const name = path.split('/').pop() ?? word;
    if (!path.startsWith(`/home/${member.homeKey}/`)) return this.no('floor-draft-not-yours', {});
    const doc = await DocumentApi.read(path);
    if (doc === null) return this.no('floor-no-draft', { name });
    if (doc.getKind() !== LAW_KIND) return this.no('floor-not-a-draft', { name });
    if (!member.compact) return this.no('floor-not-compact', {});
    const data = { ...doc.getData() };
    const billOf = data.bill;
    const amendsPath = typeof data.amends === 'string' && data.amends !== '' ? data.amends : null;
    const title = String(typeof data.billTitle === 'string' && data.billTitle !== '' ? data.billTitle : data.title ?? '').trim();
    // The draft's floor markers are not law: the frozen text is the law's alone.
    delete data.bill;
    delete data.amends;
    delete data.billTitle;
    const now = this.nowS();
    if (typeof billOf === 'number') return this.fileVersion(body, member, billOf, data, now);
    return this.inTurn(async () => {
      const n = (await this.highestNumber(body)) + 1;
      const record: BillRecord = {
        n,
        title,
        target: amendsPath ?? `${body.getLawsRoot()}/${name}`,
        ...(amendsPath !== null ? { amends: amendsPath } : {}),
        author: member.subject,
        filedAtS: now,
        versions: [{ version: 1, body: data, author: member.subject, filedAtS: now }],
        events: [],
        wipedWithAccounts: true,
      };
      await this.refile(body, record);
      // ⭐ D24: its discussion — the ordered forum lit, under the law it
      // amends (or the floor), dying with the bill at the nightly reset.
      await SubjectApi.makeFor(this.subjectPathOf(body, record), {
        title,
        surfaces: { 'ordered-forum': {} },
        wipedWithAccounts: true,
      });
      this.arm(await this.nextDeadline(body));
      return this.yes('floor-filed', { n, title });
    });
  }

  /** See {@link FloorApi.second}. */
  @CallSecurity(FloorApiCallers)
  public async second(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const state = this.stateOf(body, bill);
      if (state.stage === 'lapsed') return this.no('floor-bill-lapsed', { n: bill.n });
      if (state.pending === null) {
        return state.onFloor !== null && this.isOnFloor(state)
          ? this.no('floor-already-on-floor', { n: bill.n })
          : this.no('floor-not-on-floor', { n: bill.n });
      }
      if (!member.compact) return this.no('floor-not-compact', {});
      // ⭐ D17: never the author's own account (any of its characters) …
      const authorId = state.pending.author.split('/').pop() ?? '';
      if (member.playerIds.includes(authorId)) return this.no('floor-own-second', {});
      // … and some standing in some house of the body (Questions 1: against alts).
      const standing = body.getHouses().some((h) => StandingApi.standingOf(member.subject, h.roll.stock).scalar > 0);
      if (!standing) return this.no('floor-second-no-standing', {});
      const version = state.pending.version;
      const vote = await VoteApi.askOwned({
        question: `Bill ${bill.n}, version ${version}: ${bill.title}`,
        answers: ['support', 'oppose'],
        about: `floor:bill:${bill.n}:${version}`,
        secrecy: 'public',
        counting: 'standing',
        electorate: 'compact',
        wipedWithAccounts: true,
      });
      const event: SecondedEvent = { kind: 'seconded', version, by: member.subject, atS: this.nowS(), vote };
      // ⭐ N3, D7: the old version leaves the floor when the new one is
      // seconded — its vote ends, and no position carries.
      if (state.onFloor !== null) await VoteApi.closeOwned(state.onFloor.second.vote);
      await this.append(body, bill, [event]);
      this.arm(await this.nextDeadline(body));
      return this.yes('floor-seconded', { n: bill.n });
    });
  }

  /** See {@link FloorApi.hold}. */
  @CallSecurity(FloorApiCallers)
  public async hold(which: string, side: 'support' | 'oppose'): Promise<FloorAnswer> {
    if (side !== 'support' && side !== 'oppose') throw new Error(`FloorApi.hold: '${String(side)}' is not a side`);
    const member = this.member();
    const body = await this.body();
    await this.reconcile();
    const onFloor = await this.onFloorTyped(body, which);
    if (onFloor.kind === 'refused') return onFloor.answer;
    if (!member.compact) return this.no('floor-not-compact', {});
    const answer = side === 'support' ? 1 : 2;
    const held = (await VoteApi.positionsOf(onFloor.vote)).find((p) => p.subject === member.subject);
    if (held?.answer === answer) {
      return this.no(side === 'support' ? 'floor-already-support' : 'floor-already-oppose', { n: onFloor.n });
    }
    const refused = await VoteApi.cast(onFloor.vote, answer);
    if (refused !== null) return this.no(refused.reason, refused.facts);
    this.written();
    this.arm(await this.nextDeadline(body));
    return this.yes(side === 'support' ? 'floor-supported' : 'floor-opposed', { n: onFloor.n });
  }

  /** See {@link FloorApi.drop}. */
  @CallSecurity(FloorApiCallers)
  public async drop(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    await this.reconcile();
    const onFloor = await this.onFloorTyped(body, which);
    if (onFloor.kind === 'refused') return onFloor.answer;
    if (!member.compact) return this.no('floor-not-compact', {});
    if (!(await VoteApi.drop(onFloor.vote))) return this.no('floor-no-position', { n: onFloor.n });
    this.written();
    this.arm(await this.nextDeadline(body));
    return this.yes('floor-dropped', { n: onFloor.n });
  }

  /** See {@link FloorApi.amend}. */
  @CallSecurity(FloorApiCallers)
  public async amend(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    await this.reconcile();
    const bill = await this.billTyped(body, which);
    if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
    const state = this.stateOf(body, bill);
    if (state.stage === 'lapsed') return this.no('floor-cannot-amend', { n: bill.n, stage: 'lapsed' });
    if (state.enacted !== null) return this.no('floor-cannot-amend', { n: bill.n, stage: 'enacted' });
    // ⭐ A new version is filed BESIDE the one on the floor (G9): a bill
    // still seeking its first second has none to stand beside.
    if (state.onFloor === null) return this.no('floor-not-on-floor', { n: bill.n });
    const name = `bill-${bill.n}-amendment`;
    const path = this.draftPath(member, name);
    if ((await DocumentApi.read(path)) !== null) return this.no('floor-draft-taken', { name });
    // The version on the floor, marked with its bill's number (D7) — filing
    // it adds that bill's next version — and with the law it amends.
    await DocumentApi.save(path, LAW_KIND, {
      ...state.onFloor.version.body,
      status: 'draft',
      bill: bill.n,
      ...(bill.amends !== undefined ? { amends: bill.amends } : {}),
    });
    return this.yes('floor-amended', { path, name, n: bill.n });
  }

  /** See {@link FloorApi.sign}. */
  @CallSecurity(FloorApiCallers)
  public async sign(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const executive = await this.executiveOf(body);
    if (!(await CompactApi.holdsOffice(member.body, executive.office))) return this.no('floor-sign-not-pm', { executive: executive.name });
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const state = this.stateOf(body, bill);
      const awaits = this.awaitsPrimeMinister(bill, state, executive.name);
      if (!awaits.ok) return awaits;
      const now = this.nowS();
      const event: EnactedEvent = { kind: 'enacted', version: awaits.version, atS: now, how: 'signed', by: member.subject };
      await this.append(body, bill, [event]);
      this.arm(await this.nextDeadline(body));
      return this.yes('floor-signed', { n: bill.n });
    });
  }

  /** See {@link FloorApi.veto}. */
  @CallSecurity(FloorApiCallers)
  public async veto(which: string, reason: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const executive = await this.executiveOf(body);
    if (!(await CompactApi.holdsOffice(member.body, executive.office))) return this.no('floor-veto-not-pm', { executive: executive.name });
    const why = String(reason ?? '').trim();
    if (why === '') return this.no('floor-veto-no-reason', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(this.nowS(), this.windows(body));
      // ⭐ G8: ever, on any version — including before they were Prime
      // Minister; a dropped position is still one taken.
      if (member.accountKey !== null && (await VoteApi.everCast(ledger.votes(), member.accountKey))) {
        return this.no('floor-veto-position', { n: bill.n });
      }
      const awaits = this.awaitsPrimeMinister(bill, state, executive.name);
      if (!awaits.ok) return awaits;
      const now = this.nowS();
      // N2: a veto with every house already certified is overridden at
      // once — the ledger appends that with the veto's own time.
      await this.append(body, bill, [{ kind: 'vetoed', version: awaits.version, atS: now, by: member.subject, reason: why }]);
      await this.reconcileBill(body, await this.billOrThrow(body, bill.n), now, this.windows(body));
      this.arm(await this.nextDeadline(body));
      return this.yes('floor-vetoed', { n: bill.n, houseCount: GrammarApi.inWords(body.getHouses().length) });
    });
  }

  /** See {@link FloorApi.certify}. */
  @CallSecurity(FloorApiCallers)
  public async certify(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const house = await this.speakersHouse(body, member);
    if (house === null) return this.no('floor-certify-not-speaker', { seat: this.seatTitle(body) });
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = this.ledgerOf(body, bill);
      const windows = this.windows(body);
      const state = ledger.stateAt(this.nowS(), windows);
      const facts = { houseName: house.name, n: bill.n };
      if (state.onFloor === null || !this.isOnFloor(state)) return this.no('floor-count-not-carried', facts);
      const cert = ledger.houseAt(house.key, windows.certifyWindowS);
      if (cert.kind === 'certified') return this.no('floor-already-certified', {});
      if (cert.kind === 'counting') return this.no('floor-count-not-carried', facts);
      const count = await this.countOf(state.onFloor.second.vote, house, this.rule(body));
      if (!count.carries()) return this.no('floor-count-not-carried', facts);
      const now = this.nowS();
      const share = (w: number): number => (count.total > 0 ? Math.round((w / count.total) * 100) : 0);
      await this.append(body, bill, [
        {
          kind: 'certified',
          version: state.onFloor.version.version,
          house: house.key,
          atS: now,
          by: member.subject,
          support: share(count.support),
          oppose: share(count.oppose),
        },
      ]);
      // What a certification entails — the bill passing, or an override.
      await this.reconcileBill(body, await this.billOrThrow(body, bill.n), now, windows);
      this.arm(await this.nextDeadline(body));
      return this.yes('floor-certified-early', facts);
    });
  }

  /** See {@link FloorApi.holdCount}. */
  @CallSecurity(FloorApiCallers)
  public async holdCount(which: string, reason: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const house = await this.speakersHouse(body, member);
    if (house === null) return this.no('floor-hold-not-speaker', { seat: this.seatTitle(body) });
    const why = String(reason ?? '').trim();
    if (why === '') return this.no('floor-hold-no-reason', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = this.ledgerOf(body, bill);
      const windows = this.windows(body);
      const state = ledger.stateAt(this.nowS(), windows);
      const facts = { houseName: house.name, n: bill.n };
      if (state.onFloor === null || !this.isOnFloor(state)) return this.no('floor-count-not-waiting', facts);
      const cert = ledger.houseAt(house.key, windows.certifyWindowS);
      if (cert.kind === 'held') return this.no('floor-already-held', {});
      if (cert.kind !== 'waiting') return this.no('floor-count-not-waiting', facts);
      await this.append(body, bill, [
        { kind: 'held', version: state.onFloor.version.version, house: house.key, atS: this.nowS(), by: member.subject, reason: why },
      ]);
      this.arm(await this.nextDeadline(body));
      return this.yes('floor-count-held', { ...facts, reason: why });
    });
  }

  /** See {@link FloorApi.releaseCount}. */
  @CallSecurity(FloorApiCallers)
  public async releaseCount(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const house = await this.speakersHouse(body, member);
    if (house === null) return this.no('floor-release-not-speaker', { seat: this.seatTitle(body) });
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = this.ledgerOf(body, bill);
      const windows = this.windows(body);
      const state = ledger.stateAt(this.nowS(), windows);
      if (state.onFloor === null || ledger.houseAt(house.key, windows.certifyWindowS).kind !== 'held') {
        return this.no('floor-not-held', {});
      }
      const now = this.nowS();
      await this.append(body, bill, [
        { kind: 'released', version: state.onFloor.version.version, house: house.key, atS: now, by: member.subject },
      ]);
      // A release past the window's end decides the count now.
      await this.reconcileBill(body, await this.billOrThrow(body, bill.n), now, windows);
      this.arm(await this.nextDeadline(body));
      return this.yes('floor-count-released', { houseName: house.name, n: bill.n });
    });
  }

  /* ─────────────────────────── elections (D30) ─────────────────────────── */

  /** See {@link FloorApi.elections}: every Speaker seat, in the houses' order. */
  @CallSecurity(FloorApiCallers)
  public async elections(): Promise<ElectionView[]> {
    const body = await this.body();
    await this.reconcile();
    const out: ElectionView[] = [];
    for (const h of body.getHouses()) out.push(await this.electionOf(body, h));
    return out;
  }

  /** See {@link FloorApi.election}. */
  @CallSecurity(FloorApiCallers)
  public async election(word: string): Promise<ElectionView | Refusal> {
    const body = await this.body();
    const house = body.houseNamed(word);
    if (house === null) return new Refusal('floor-no-such-house', this.noSuchHouse(body, word));
    await this.reconcile();
    return this.electionOf(body, house);
  }

  /** See {@link FloorApi.stand}. */
  @CallSecurity(FloorApiCallers)
  public async stand(word: string, statement: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const house = body.houseNamed(word);
    if (house === null) return this.no('floor-no-such-house', this.noSuchHouse(body, word));
    if (!member.compact) return this.no('floor-not-compact', {});
    await this.reconcile();
    const said = String(statement ?? '').trim();
    return this.inTurn(async () => {
      if (await this.seatHeld(house)) return this.no('floor-election-seat-held', {});
      const record = await this.openOrNewElection(body, house);
      const refused = new ElectionLedger(record).standRefusal(member.subject, said);
      if (refused !== null) return this.refusedBy(refused);
      await this.appendElection(body, record, [{ kind: 'stood', subject: member.subject, statement: said, atS: this.nowS() }]);
      return this.yes('floor-election-stood', { seatName: await this.seatNameOf(house) });
    });
  }

  /** See {@link FloorApi.withdraw}. */
  @CallSecurity(FloorApiCallers)
  public async withdraw(word: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const house = body.houseNamed(word);
    if (house === null) return this.no('floor-no-such-house', this.noSuchHouse(body, word));
    await this.reconcile();
    return this.inTurn(async () => {
      const record = (await this.seatHeld(house)) ? null : await this.openElection(body, house);
      if (record === null) return this.no('floor-election-not-standing', {});
      const refused = new ElectionLedger(record).withdrawRefusal(member.subject);
      if (refused !== null) return this.refusedBy(refused);
      await this.appendElection(body, record, [{ kind: 'withdrew', subject: member.subject, atS: this.nowS() }]);
      return this.yes('floor-election-withdrew', { seatName: await this.seatNameOf(house) });
    });
  }

  /** See {@link FloorApi.closing}. */
  @CallSecurity(FloorApiCallers)
  public async closing(word: string, side: 'close' | 'keep' | 'drop'): Promise<FloorAnswer> {
    if (side !== 'close' && side !== 'keep' && side !== 'drop') throw new Error(`FloorApi.closing: '${String(side)}' is not a side`);
    const member = this.member();
    const body = await this.body();
    const house = body.houseNamed(word);
    if (house === null) return this.no('floor-no-such-house', this.noSuchHouse(body, word));
    if (!member.compact) return this.no('floor-not-compact', {});
    await this.reconcile();
    const seatName = await this.seatNameOf(house);
    const answer = await this.inTurn(async (): Promise<FloorAnswer> => {
      if (await this.seatHeld(house)) return this.no('floor-election-seat-held', {});
      const record = side === 'drop' ? await this.openElection(body, house) : await this.openOrNewElection(body, house);
      if (record === null) return this.no('floor-election-no-closing-position', {});
      const ledger = new ElectionLedger(record);
      const refused = ledger.closingRefusal();
      if (refused !== null) return this.refusedBy(refused);
      let vote = ledger.closingVote();
      if (side === 'drop') {
        if (vote === null || !(await VoteApi.drop(vote))) return this.no('floor-election-no-closing-position', {});
        this.written();
        return this.yes('floor-election-closing-dropped', { house: house.short });
      }
      const choice = side === 'close' ? 1 : 2;
      if (vote === null) {
        // ⭐ E1: the closing count is a bill's — public, by standing, the
        // Compact characters' — opened by the first position of this round.
        vote = await VoteApi.askOwned({
          question: `Close nominations for ${seatName}`,
          answers: ['close', 'keep'],
          about: `floor:election:${house.key}:${record.n}:closing:${record.events.filter((e) => e.kind === 'closing-opened').length + 1}`,
          secrecy: 'public',
          counting: 'standing',
          electorate: 'compact',
          wipedWithAccounts: true,
        });
        await this.appendElection(body, record, [{ kind: 'closing-opened', vote, atS: this.nowS() }]);
      }
      const held = (await VoteApi.positionsOf(vote)).find((p) => p.subject === member.subject);
      if (held?.answer === choice) {
        return this.no(side === 'close' ? 'floor-election-already-close' : 'floor-election-already-keep', {});
      }
      const castRefused = await VoteApi.cast(vote, choice);
      if (castRefused !== null) return this.no(castRefused.reason, castRefused.facts);
      this.written();
      return side === 'close' ? this.yes('floor-election-close', { seatName }) : this.yes('floor-election-keep', { house: house.short });
    });
    this.arm(await this.nextDeadline(body));
    return answer;
  }

  /** See {@link FloorApi.ballot}. */
  @CallSecurity(FloorApiCallers)
  public async ballot(word: string, names: readonly string[]): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const house = body.houseNamed(word);
    if (house === null) return this.no('floor-no-such-house', this.noSuchHouse(body, word));
    if (!member.compact) return this.no('floor-not-compact', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const record = (await this.seatHeld(house)) ? null : await this.openElection(body, house);
      if (record === null) {
        return (await this.seatHeld(house)) ? this.no('floor-vote-not-open', {}) : this.no('floor-election-vote-nominations-open', {});
      }
      const ledger = new ElectionLedger(record);
      const refused = ledger.ballotRefusal();
      if (refused !== null) return this.refusedBy(refused);
      const phase = ledger.phase(this.windows(body).certifyWindowS);
      if (phase.kind !== 'voting') return this.no('floor-vote-not-open', {});
      const opening = ledger.opening(phase.vote);
      if (opening === null) throw new Error(`FloorLogic: election ${house.key}/${record.n} names vote ${phase.vote}, which it never opened`);
      // ⭐ Each name, through the one naming rule, among those standing in
      // this vote; a stranger or a repeat is refused before anything is cast (D44).
      const among = await Promise.all(
        opening.candidates.map(async (subject, i) => {
          const name = await this.nameOf(subject);
          return { value: { answer: i + 1, name }, keywords: [name.toLowerCase()], title: name };
        }),
      );
      const ranking: number[] = [];
      const ranked: string[] = [];
      for (const typed of names.map((n) => String(n ?? '').trim()).filter((n) => n !== '')) {
        const found = GrammarApi.nameAmong(typed, among);
        if (found.kind !== 'one') return this.no('floor-election-not-candidate', { name: typed });
        if (ranking.includes(found.one.answer)) return this.no('floor-election-ranked-twice', { name: found.one.name });
        ranking.push(found.one.answer);
        ranked.push(found.one.name);
      }
      if (ranking.length === 0) throw new Error('FloorApi.ballot: a ballot ranks at least one name (the view requires one)');
      const castRefused = await VoteApi.cast(phase.vote, ranking);
      if (castRefused !== null) return this.no(castRefused.reason, castRefused.facts);
      // ⭐ The voter's own screen reads their ballot back (D114): poked for
      // THEIR body alone — a secret ballot changes no public read.
      SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, member.body);
      return this.yes('floor-election-ballot', { names: ranked, until: this.dateWords(phase.closesAtS, true) });
    });
  }

  /** See {@link FloorApi.attest}. */
  @CallSecurity(FloorApiCallers)
  public async attest(word: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body();
    const house = body.houseNamed(word);
    if (house === null) return this.no('floor-no-such-house', this.noSuchHouse(body, word));
    await this.reconcile();
    const attester = await this.attesterOf(body);
    return this.inTurn(async () => {
      // ⭐ E3: the SEATED attester — never `holdsOffice`, whose vacancy walk
      // would pass the duty to the office that appoints the seat.
      const clerk = await CompactApi.officeHolderOf(attester.office);
      const clerkId = clerk.kind === 'seated' ? clerk.holderPlayerId : null;
      const actorId = member.body.getPlayerId() ?? '';
      const record = await this.decidedElection(body, house);
      const ledger = new ElectionLedger(record ?? { house: house.key, n: 0, events: [], wipedWithAccounts: true });
      const refused = ledger.attestRefusal(actorId, clerkId);
      if (refused !== null) return refused === 'floor-election-attest-not-clerk' ? this.no(refused, { attester: attester.name }) : this.refusedBy(refused);
      if (record === null) return this.no('floor-election-attest-nothing', {});
      const phase = ledger.phase(0);
      if (phase.kind !== 'seated') return this.no('floor-election-attest-nothing', {});
      await this.appendElection(body, record, [{ kind: 'attested', by: member.subject, atS: this.nowS() }]);
      return this.yes('floor-election-attested', { houseName: house.name, name: await this.nameOf(phase.subject) });
    });
  }

  /**
   * ⭐⭐ One house's election reconciled (D11, D30): what the clock has made
   * due appended — the closing count's crossings and its certification —
   * and what each step asks done: the vote opened at the moment
   * nominations closed, counted at its close (G5: weighed then), the
   * winner seated, a tie run off, an empty vote reopening nominations. A
   * step whose time has also passed is taken in the same reading. The next
   * moment anything falls due. Runs in the write turn.
   */
  private async reconcileElection(body: Body, house: House, now: number): Promise<number | null> {
    if (await this.seatHeld(house)) return null;
    for (let step = 0; step < 16; step++) {
      const record = await this.openElection(body, house);
      if (record === null) return null;
      const ledger = new ElectionLedger(record);
      const windows = this.windows(body);
      const due = ledger.due(now, windows.certifyWindowS, await this.closingCountOf(body, house, ledger), this.notBefore(record.events));
      if (due.events.length > 0) {
        await this.appendElection(body, record, due.events);
        const closing = ledger.closingVote();
        if (closing !== null && due.events.some((e) => e.kind === 'closed')) await VoteApi.closeOwned(closing);
      }
      const action = due.action;
      if (action === null) return due.nextS;
      const current = await this.electionNumbered(body, house, record.n);
      if (action.kind === 'open-vote') {
        if (action.candidates.length === 0) {
          await this.appendElection(body, current, [{ kind: 'reopened', atS: action.atS, why: 'nobody-standing' }]);
          continue;
        }
        await this.openVote(body, house, current, 'vote-opened', action.candidates, action.atS);
        continue;
      }
      await this.countVote(body, house, current, action.vote, action.atS);
    }
    throw new Error(`FloorLogic: ${house.name}'s election took 16 steps in one reading`);
  }

  /** Open the vote (or a runoff) among `candidates` at `atS`, for the house's vote window (E2). */
  private async openVote(
    body: Body,
    house: House,
    record: ElectionRecord,
    kind: 'vote-opened' | 'runoff-opened',
    candidates: readonly string[],
    atS: number,
  ): Promise<void> {
    const closesAtS = atS + this.ruleOf(body).seatVoteS;
    const k = record.events.filter((e) => e.kind === 'vote-opened' || e.kind === 'runoff-opened').length + 1;
    const vote = await VoteApi.askOwned({
      question: await this.seatNameOf(house),
      answers: [...candidates],
      about: `floor:election:${house.key}:${record.n}:vote:${k}`,
      secrecy: 'secret-changeable',
      method: 'ranked',
      counting: 'standing',
      weighs: this.rollRef(house),
      electorate: 'compact',
      closesAtS,
      wipedWithAccounts: true,
    });
    await this.appendElection(body, record, [{ kind, vote, atS, closesAtS, candidates: [...candidates] }]);
  }

  /**
   * Count a vote whose window has ended (G5 — `VoteApi` weighs it at its
   * close and keeps only its rounds): the winner seated, a tie run off
   * among the tied, nobody voting reopens nominations.
   */
  private async countVote(body: Body, house: House, record: ElectionRecord, vote: number, atS: number): Promise<void> {
    const result = await VoteApi.rankedResult(vote);
    if (result === null) throw new Error(`FloorLogic: vote ${vote} is still open past its close`);
    const opening = new ElectionLedger(record).opening(vote);
    if (opening === null) throw new Error(`FloorLogic: election ${house.key}/${record.n} never opened vote ${vote}`);
    const subjectOf = (answer: number): string => {
      const subject = opening.candidates[answer - 1];
      if (subject === undefined) throw new Error(`FloorLogic: vote ${vote} has no answer ${answer}`);
      return subject;
    };
    const winner = result.winner !== null ? subjectOf(result.winner) : null;
    const tied = result.tied.map(subjectOf);
    const counted: ElectionEvent = { kind: 'counted', vote, atS, winner, tied };
    if (winner !== null) {
      const playerId = winner.split('/').filter(Boolean).pop() ?? '';
      const seated = await CompactApi.seatElected(house.seat.office, playerId, house.name);
      // A winner who is no longer their account's Compact character cannot
      // be seated (as no seating can): nominations open again.
      const next: ElectionEvent = seated.ok
        ? { kind: 'seated', subject: winner, atS, vote }
        : { kind: 'reopened', atS, why: 'winner-ineligible', subject: winner };
      await this.appendElection(body, record, [counted, next]);
      return;
    }
    if (tied.length > 0) {
      await this.appendElection(body, record, [counted]);
      await this.openVote(body, house, await this.electionNumbered(body, house, record.n), 'runoff-opened', tied, atS);
      return;
    }
    await this.appendElection(body, record, [
      counted,
      { kind: 'reopened', atS, why: opening.kind === 'runoff-opened' ? 'empty-runoff' : 'empty-vote' },
    ]);
  }

  /** One house's election as `election` shows it. */
  private async electionOf(body: Body, house: House): Promise<ElectionView> {
    const holder = await CompactApi.officeHolderOf(house.seat.office);
    const windows = this.windows(body);
    const names = { ...this.namesOf(house), seatName: await this.seatNameOf(house) };
    if (holder.kind === 'seated') {
      const decided = await this.decidedElection(body, house);
      const phase = decided !== null ? new ElectionLedger(decided).phase(windows.certifyWindowS) : null;
      const name = (await PlayerApi.storedNameOf(holder.holderPlayerId)) ?? 'somebody no longer on the rolls';
      if (phase === null || phase.kind !== 'seated' || !phase.subject.endsWith(`/${holder.holderPlayerId}`)) {
        return { ...names, kind: 'held', name };
      }
      const result = await VoteApi.rankedResult(phase.vote);
      const opening = new ElectionLedger(decided!).opening(phase.vote);
      const standing = await Promise.all((opening?.candidates ?? []).map((s) => this.nameOf(s)));
      const nameOfAnswer = (a: number): string => standing[a - 1] ?? 'somebody';
      const rounds: ElectionRoundView[] = [];
      const dropped = new Set<number>();
      for (const r of result?.rounds ?? []) {
        const still = r.totals.map((_t, i) => i + 1).filter((a) => !dropped.has(a));
        const behind = still.reduce((sum, a) => sum + (r.totals[a - 1] ?? 0), 0);
        rounds.push({
          shares: still.map((a) => ({
            name: nameOfAnswer(a),
            share: behind > 0 ? Math.round(((r.totals[a - 1] ?? 0) / behind) * 100) : 0,
          })),
          out: r.dropped.map(nameOfAnswer),
        });
        for (const a of r.dropped) dropped.add(a);
      }
      return {
        ...names,
        kind: 'seated',
        name,
        seated: this.dateWords(phase.atS, true),
        seatedDay: this.dateWords(phase.atS, false),
        attested:
          phase.attested !== null ? { by: await this.nameOf(phase.attested.by), at: this.dateWords(phase.attested.atS, false) } : null,
        rounds,
        rankings: (result?.rankings ?? []).map((ranking) => ranking.map(nameOfAnswer)),
        candidates: await this.candidateViews(phase.candidates),
      };
    }
    const record = await this.openElection(body, house);
    if (record === null) return { ...names, kind: 'nominations', candidates: [], closing: null, reopened: null };
    const ledger = new ElectionLedger(record);
    const phase: ElectionPhase = ledger.phase(windows.certifyWindowS);
    if (phase.kind === 'voting') {
      return {
        ...names,
        kind: 'voting',
        runoff: phase.runoff,
        closed: this.dateWords(phase.closedAtS, false),
        until: this.dateWords(phase.closesAtS, true),
        candidates: await this.candidateViews(phase.candidates),
      };
    }
    if (phase.kind !== 'nominations') throw new Error(`FloorLogic: ${house.name}'s open election reads seated`);
    let closing: ClosingFigures | null = null;
    if (phase.closing !== null) {
      const count = await this.countOf(phase.closing.vote, house, this.rule(body));
      const share = (w: number): number => (count.total > 0 ? Math.round((w / count.total) * 100) : 0);
      closing = {
        support: share(count.support),
        keep: share(count.oppose),
        quorumMet: count.quorumMet(),
        carries: phase.closing.crossing !== null,
        certifies: phase.closing.crossing !== null ? this.dateWords(phase.closing.crossing.deadlineS, true) : null,
      };
    }
    return {
      ...names,
      kind: 'nominations',
      candidates: await this.candidateViews(phase.candidates),
      closing,
      reopened:
        phase.reopened === null
          ? null
          : {
              why: phase.reopened.why,
              name: phase.reopened.subject !== undefined ? await this.nameOf(phase.reopened.subject) : null,
            },
    };
  }

  private async candidateViews(candidates: ReadonlyArray<{ subject: string; statement: string }>): Promise<ElectionCandidateView[]> {
    return Promise.all(candidates.map(async (c) => ({ name: await this.nameOf(c.subject), statement: c.statement })));
  }

  /** The house's closing count this round of nominations, its ballots as they stand — or null. */
  private async closingCountOf(body: Body, house: House, ledger: ElectionLedger): Promise<HouseCount | null> {
    const vote = ledger.closingVote();
    return vote !== null ? this.countOf(vote, house, this.rule(body)) : null;
  }

  /** Is the house's seat filled — by its election or any other way? */
  private async seatHeld(house: House): Promise<boolean> {
    return (await CompactApi.officeHolderOf(house.seat.office)).kind === 'seated';
  }

  /** Every election of the house on the record, lowest number first. */
  private async electionsFiled(body: Body, house: House): Promise<ElectionRecord[]> {
    const folder = body.electionsPath(house.key);
    return (await DocumentApi.list(folder))
      .filter((d) => d.getKind() === ELECTION_KIND && d.getPath().startsWith(`${folder}/`))
      .map((d) => d.getData() as unknown as ElectionRecord)
      .sort((a, b) => a.n - b.n);
  }

  /** The house's election under way (D30): the latest with no seating — null for none. */
  private async openElection(body: Body, house: House): Promise<ElectionRecord | null> {
    const latest = (await this.electionsFiled(body, house)).at(-1);
    return latest !== undefined && !latest.events.some((e) => e.kind === 'seated') ? latest : null;
  }

  /** The house's latest election that filled its seat — null for none. */
  private async decidedElection(body: Body, house: House): Promise<ElectionRecord | null> {
    return (await this.electionsFiled(body, house)).filter((r) => r.events.some((e) => e.kind === 'seated')).at(-1) ?? null;
  }

  /** The election under way, or a new one filed for the vacancy (made on the first act that needs one: D30). */
  private async openOrNewElection(body: Body, house: House): Promise<ElectionRecord> {
    const open = await this.openElection(body, house);
    if (open !== null) return open;
    const n = (await this.electionsFiled(body, house)).reduce((top, r) => Math.max(top, r.n), 0) + 1;
    const record: ElectionRecord = { house: house.key, n, events: [], wipedWithAccounts: true };
    await this.fileElection(body, record);
    return record;
  }

  private async electionNumbered(body: Body, house: House, n: number): Promise<ElectionRecord> {
    const doc = await DocumentApi.read(body.electionPath(house.key, n));
    if (doc === null || doc.getKind() !== ELECTION_KIND) throw new Error(`FloorLogic: election ${house.key}/${n} vanished inside its own write turn`);
    return doc.getData() as unknown as ElectionRecord;
  }

  /** File `events` on an election (re-read first, inside the turn), and arm the wake. */
  private async appendElection(body: Body, record: ElectionRecord, events: ElectionEvent[]): Promise<void> {
    const current = await this.electionNumbered(body, body.houseOf(record.house), record.n);
    await this.fileElection(body, { ...current, events: [...current.events, ...events] });
  }

  private async fileElection(body: Body, record: ElectionRecord): Promise<void> {
    const register = await StuffApi.singleton<FloorRegister>(`${body.getPath()}/floor-register/election`);
    await register.file(record.n, record as unknown as Record<string, unknown>, body.houseOf(record.house).key);
    this.written();
  }

  /** A refusal the election's record gave, as the act's answer. */
  private refusedBy(reason: ElectionRefusal): FloorAnswer & { ok: false } {
    return this.no(reason, {});
  }

  /* ─────────────────────────── told once (D33) ─────────────────────────── */

  /**
   * See {@link FloorApi.owedNotices}: every notice of a bill `author` filed
   * that was not told when it happened — worded, and marked told.
   */
  @CallSecurity(FloorApiCallers)
  public async owedNotices(author: string): Promise<Mml[]> {
    const body = await this.body();
    await this.reconcile();
    const out: Mml[] = [];
    await this.inTurn(async () => {
      for (const doc of await DocumentApi.findByKey(BILL_KIND, 'author', { eq: author })) {
        if (!doc.getPath().startsWith(`${body.billsPath()}/`)) continue;
        const bill = doc.getData() as unknown as BillRecord;
        const ledger = this.ledgerOf(body, bill);
        const told: BillEvent[] = [];
        for (const notice of await this.noticesOf(body, bill)) {
          if (ledger.told(notice.what)) continue;
          const worded = await CommandApi.wordReason(notice.reason, notice.facts);
          if (worded === null) throw new Error(`FloorLogic: the notice row '${notice.reason}' did not word`);
          out.push(worded.line);
          told.push({ kind: 'told', what: notice.what, atS: this.nowS() });
        }
        if (told.length > 0) await this.refile(body, { ...bill, events: [...bill.events, ...told] });
      }
    });
    return out;
  }

  /* ─────────────────────────── reconcile (D11) ─────────────────────────── */

  /**
   * ⭐ Append what the clock has made due on every bill, then arm the one
   * wake at the next deadline. Runs in the write turn.
   */
  private reconcile(): Promise<void> {
    // ⭐ A reconcile already queued and not yet started is joined, never
    // queued twice (W7): every read reconciles first, and the Govern
    // screen's source reads several scopes at once, so N reads queued
    // behind one act cost one walk of the floor, not N. One that has
    // started is not joined — it may have read the clock before the caller.
    if (this.queuedReconcile !== null) return this.queuedReconcile;
    const run = this.inTurn(async () => {
      this.queuedReconcile = null;
      const body = await this.body();
      const now = this.nowS();
      const windows = this.windows(body);
      const settings = JSON.stringify([windows, this.rule(body), this.ruleOf(body).seatVoteS]);
      const settled = this.settled;
      const standing = StandingApi.revision();
      if (
        settled !== null &&
        settled.writes === this.writes &&
        settled.standing === standing &&
        settled.settings === settings &&
        (settled.dueS === null || now < settled.dueS)
      ) {
        // D83: a read that finds nothing due is still a reading.
        this.lastReadingS = now;
        return;
      }
      this.settled = null;
      const writes = this.writes;
      await this.readRolls(body);
      let next: number | null = null;
      const soonest = (t: number | null): void => {
        if (t !== null && (next === null || t < next)) next = t;
      };
      for (const bill of await this.allBills(body)) soonest(await this.reconcileBill(body, bill, now, windows));
      for (const house of body.getHouses()) soonest(await this.reconcileElection(body, house, now));
      // D74: the floor's last reading — no crossing is stamped before it.
      this.lastReadingS = now;
      this.arm(next);
      // Settled only by a walk nothing wrote during (its own appends
      // included) and no standing changed during (D108): otherwise the next
      // read walks again, and finds it so.
      if (this.writes === writes && StandingApi.revision() === standing) {
        this.settled = { dueS: next, writes, standing, settings };
      }
    });
    this.queuedReconcile = run;
    return run;
  }

  /** One bill's due events appended and acted on; the next moment it falls due. */
  private async reconcileBill(body: Body, bill: BillRecord, now: number, windows: FloorWindows): Promise<number | null> {
    const ledger = this.ledgerOf(body, bill);
    const state = ledger.stateAt(now, windows);
    if (state.enacted !== null || bill.events.some((e) => e.kind === 'lapsed')) return null;
    const counts = state.onFloor !== null ? await this.countsOf(body, state.onFloor.second.vote) : null;
    const due = ledger.due(now, windows, counts, this.notBefore(bill.events));
    if (due.events.length > 0) await this.append(body, bill, due.events);
    return due.nextS;
  }

  /** The next deadline across the floor, without appending — for the wake after an act. */
  private async nextDeadline(body: Body): Promise<number | null> {
    const now = this.nowS();
    const windows = this.windows(body);
    let next: number | null = null;
    const soonest = (t: number | null): void => {
      if (t !== null && (next === null || t < next)) next = t;
    };
    for (const bill of await this.allBills(body)) {
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(now, windows);
      if (state.enacted !== null || bill.events.some((e) => e.kind === 'lapsed')) continue;
      const counts = state.onFloor !== null ? await this.countsOf(body, state.onFloor.second.vote) : null;
      soonest(ledger.due(now, windows, counts, this.notBefore(bill.events)).nextS);
    }
    for (const house of body.getHouses()) {
      const record = await this.openElection(body, house);
      if (record === null) continue;
      const ledger = new ElectionLedger(record);
      const due = ledger.due(now, windows.certifyWindowS, await this.closingCountOf(body, house, ledger), this.notBefore(record.events));
      soonest(due.action !== null ? now : due.nextS);
    }
    return next;
  }

  /**
   * ⭐ D74: the earliest moment a crossing may be stamped on a record — the
   * floor's last reading in this process, or, after a restart, the
   * record's newest event (each was appended at a reading).
   */
  private notBefore(events: ReadonlyArray<{ atS: number }>): number {
    const newest = events.reduce((top, e) => Math.max(top, e.atS), Number.NEGATIVE_INFINITY);
    return Math.max(this.lastReadingS ?? Number.NEGATIVE_INFINITY, newest);
  }

  /** D102: every house's roll, read afresh for a walk — all at once. */
  private async readRolls(body: Body): Promise<void> {
    const read = await Promise.all(body.getHouses().map(async (h) => [h.key, await VoteApi.rollOf(this.rollRef(h))] as const));
    this.rolls = new Map(read);
    this.positions.clear();
    this.names.clear();
  }

  /** A house's roll as this walk read it (D102); read now only if no walk has. */
  private async rollFor(house: House): Promise<readonly RollMember[]> {
    const kept = this.rolls.get(house.key);
    if (kept !== undefined) return kept;
    const roll = await VoteApi.rollOf(this.rollRef(house));
    this.rolls.set(house.key, roll);
    return roll;
  }

  /** ⭐ A house's roll as the vote substrate reads it (D125): whose, and how a member weighs. */
  private rollRef(house: House): RollRef {
    return { source: { kind: 'stock', stock: house.roll.stock }, weighs: house.weighs };
  }

  /**
   * One house's count of `vote` now (D102): the vote's positions and the
   * house's roll as this walk read them, counted at this moment — the
   * count `VoteApi.houseCount` makes, with nothing read twice.
   */
  private async countOf(vote: number, house: House, rule: HouseRuleShares): Promise<HouseCount> {
    const [positions, roll] = await Promise.all([this.positionsFor(vote), this.rollFor(house)]);
    return new HouseCount(positions, roll, { ...rule, atS: this.nowS() });
  }

  /** Who holds which answer on `vote`, as this walk read it (D102) — one read per vote until a write. */
  private positionsFor(vote: number): Promise<VotePosition[]> {
    let kept = this.positions.get(vote);
    if (kept === undefined) {
      kept = VoteApi.positionsOf(vote);
      this.positions.set(vote, kept);
      // A read that failed is not kept: the next asks again.
      kept.catch(() => this.positions.delete(vote));
    }
    return kept;
  }

  /** Arm the floor's one wake (replacing the last) — game time (D12); it reconciles. */
  private arm(nextS: number | null): void {
    WorldClockApi.cancelByTag(WAKE_TAG);
    if (nextS === null) return;
    WorldClockApi.at(
      Quantity.of(nextS, 's'),
      () => {
        // A wake that fails is a defect said aloud; the next read reconciles again.
        this.reconcile().catch((err: unknown) => console.error('FloorLogic: the floor\'s wake could not reconcile', err));
      },
      { tag: WAKE_TAG },
    );
  }

  /**
   * File `events` on `bill` and do what each entails (D8, D26, D33): the
   * law written for an enactment, the vote closed when the bill leaves the
   * floor, the crawl's line, and the author told — or owed.
   */
  private async append(body: Body, bill: BillRecord, events: BillEvent[]): Promise<BillRecord> {
    let record: BillRecord = { ...bill, events: [...bill.events, ...events] };
    await this.refile(body, record);
    const told: BillEvent[] = [];
    for (const e of events) {
      const notice = await this.consequenceOf(body, record, e);
      if (notice !== null && (await this.tellAuthor(record, notice))) {
        told.push({ kind: 'told', what: notice.what, atS: this.nowS() });
      }
    }
    if (told.length > 0) {
      record = { ...record, events: [...record.events, ...told] };
      await this.refile(body, record);
    }
    return record;
  }

  /** What an event does beyond the record — and the notice it owes the author, if any. */
  private async consequenceOf(body: Body, bill: BillRecord, e: BillEvent): Promise<Notice | null> {
    switch (e.kind) {
      case 'seconded':
        return { what: `seconded:${e.version}`, reason: 'floor-notice-seconded', facts: { n: bill.n, name: await this.nameOf(e.by) } };
      case 'certified': {
        const house = body.houseOf(e.house);
        if (e.by === 'itself') {
          await this.crawl(body, `floor:certified:${bill.n}:${e.version}:${e.house}`, 'floor-crawl-certified-itself', {
            houseName: house.name,
            n: bill.n,
            support: e.support,
            oppose: e.oppose,
          });
        } else {
          await this.crawl(body, `floor:certified:${bill.n}:${e.version}:${e.house}`, 'floor-crawl-certified-speaker', {
            houseName: house.name,
            seat: house.seat.title,
            n: bill.n,
          });
        }
        return { what: `carried:${e.version}:${e.house}`, reason: 'floor-notice-carried', facts: { houseName: house.name, n: bill.n } };
      }
      case 'vetoed': {
        const executive = await this.executiveName(body);
        await this.crawl(body, `floor:vetoed:${bill.n}:${e.version}`, 'floor-crawl-vetoed', { n: bill.n, executive });
        return { what: `vetoed:${e.version}`, reason: 'floor-notice-vetoed', facts: { n: bill.n, reason: e.reason, executive } };
      }
      case 'enacted': {
        const second = bill.events.find((x): x is SecondedEvent => x.kind === 'seconded' && x.version === e.version);
        if (second !== undefined) await VoteApi.closeOwned(second.vote);
        await DocumentApi.enactLaw(body.billPath(bill.n), LAW_KIND);
        await this.crawl(body, `floor:enacted:${bill.n}`, 'floor-crawl-enacted', {
          n: bill.n,
          how: e.how,
          executive: await this.executiveName(body),
        });
        return { what: 'enacted', reason: 'floor-notice-law', facts: { n: bill.n } };
      }
      case 'lapsed': {
        const onFloor = this.ledgerOf(body, bill).stateAt(e.atS, this.windows(body)).onFloor;
        if (onFloor !== null) await VoteApi.closeOwned(onFloor.second.vote);
        return { what: 'lapsed', reason: 'floor-notice-lapsed', facts: { n: bill.n } };
      }
      default:
        return null;
    }
  }

  /** Every notice the bill's record owes its author, told or not, by what it tells (G12). */
  private async noticesOf(body: Body, bill: BillRecord): Promise<Notice[]> {
    const out: Notice[] = [];
    for (const e of bill.events) {
      if (e.kind === 'seconded') {
        out.push({ what: `seconded:${e.version}`, reason: 'floor-notice-seconded', facts: { n: bill.n, name: await this.nameOf(e.by) } });
      } else if (e.kind === 'certified') {
        out.push({
          what: `carried:${e.version}:${e.house}`,
          reason: 'floor-notice-carried',
          facts: { houseName: body.houseOf(e.house).name, n: bill.n },
        });
      } else if (e.kind === 'vetoed') {
        out.push({
          what: `vetoed:${e.version}`,
          reason: 'floor-notice-vetoed',
          facts: { n: bill.n, reason: e.reason, executive: await this.executiveName(body) },
        });
      } else if (e.kind === 'enacted') {
        out.push({ what: 'enacted', reason: 'floor-notice-law', facts: { n: bill.n } });
      } else if (e.kind === 'lapsed') {
        out.push({ what: 'lapsed', reason: 'floor-notice-lapsed', facts: { n: bill.n } });
      }
    }
    return out;
  }

  /** Tell the bill's author at once, when a body of theirs is in the world. True when told. */
  private async tellAuthor(bill: BillRecord, notice: Notice): Promise<boolean> {
    const playerId = bill.author.split('/').filter(Boolean).pop() ?? '';
    const body = PlayerApi.findAvatarByPlayerId(playerId);
    if (body === undefined || !PlayerApi.connectedAvatars().includes(body)) return false;
    const worded = await CommandApi.wordReason(notice.reason, notice.facts);
    if (worded === null) throw new Error(`FloorLogic: the notice row '${notice.reason}' did not word`);
    MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
    return true;
  }

  /** Offer a line to every on-air host's crawl, worded by its row (D26) — when the body's lines go to the crawl (D143). */
  private async crawl(body: Body, key: string, reason: string, facts: Record<string, unknown>): Promise<void> {
    if (!body.crawls()) return;
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`FloorLogic: the crawl row '${reason}' did not word`);
    StreamApi.offerRealmLine({ key, source: 'floor', text: Mml.stripTags(worded.line.toString()) });
  }

  /* ─────────────────────────── the record ─────────────────────────── */

  /** `file` for a draft made by `amend`: the bill's next version, beside the one on the floor. */
  private async fileVersion(
    body: Body,
    member: Member,
    n: number,
    text: Record<string, unknown>,
    now: number,
  ): Promise<FloorAnswer> {
    return this.inTurn(async () => {
      const bill = await this.billNumbered(body, n);
      if (bill === null) return this.no('floor-no-such-bill', { n: String(n) });
      const state = this.stateOf(body, bill);
      if (state.stage === 'lapsed') return this.no('floor-bill-lapsed', { n });
      if (state.enacted !== null) return this.no('floor-cannot-amend', { n, stage: 'enacted' });
      if (state.onFloor === null) return this.no('floor-not-on-floor', { n });
      const version = bill.versions.length + 1;
      await this.refile(body, {
        ...bill,
        versions: [...bill.versions, { version, body: text, author: member.subject, filedAtS: now }],
      });
      return this.yes('floor-filed-version', { n, version, onFloor: state.onFloor.version.version });
    });
  }

  /** The bill's state now (D3). */
  private stateOf(body: Body, bill: BillRecord): BillState {
    return this.ledgerOf(body, bill).stateAt(this.nowS(), this.windows(body));
  }

  /** A bill's record read against its body's shape (its houses, and how many pass it). */
  private ledgerOf(body: Body, bill: BillRecord): BillLedger {
    return new BillLedger(bill, body.shape());
  }

  /** Is the version on the floor still on it — not enacted, not lapsed? */
  private isOnFloor(state: BillState): boolean {
    return state.stage === 'on-the-floor' || state.stage === 'passed' || state.stage === 'vetoed';
  }

  /** Does the bill await the executive now — passed, unvetoed, its window open? (The refusal if not.) */
  private awaitsPrimeMinister(
    bill: BillRecord,
    state: BillState,
    executive: string,
  ): { ok: true; version: number } | FloorAnswer & { ok: false } {
    if (state.stage === 'passed' && state.onFloor !== null) return { ok: true, version: state.onFloor.version.version };
    if (state.stage === 'enacted-by-silence' && state.enacted !== null) {
      return { ok: false, reason: 'floor-window-closed', facts: { n: bill.n, date: this.dateWords(state.enacted.atS, true) } };
    }
    return { ok: false, reason: 'floor-nothing-awaits', facts: { executive } };
  }

  /** The bill and its vote on the floor, by the number typed — or the refusal. */
  private async onFloorTyped(
    body: Body,
    which: string,
  ): Promise<{ kind: 'on-the-floor'; n: number; vote: number } | { kind: 'refused'; answer: FloorAnswer }> {
    const bill = await this.billTyped(body, which);
    if (bill instanceof Refusal) return { kind: 'refused', answer: this.no(bill.reason, bill.facts) };
    const state = this.stateOf(body, bill);
    if (state.onFloor === null || !this.isOnFloor(state)) {
      return { kind: 'refused', answer: this.no('floor-not-on-floor', { n: bill.n }) };
    }
    return { kind: 'on-the-floor', n: bill.n, vote: state.onFloor.second.vote };
  }

  /** The bill a typed number names, or `floor-no-such-bill`. */
  private async billTyped(body: Body, which: string): Promise<BillRecord | Refusal> {
    const typed = String(which ?? '').trim().replace(/^#/, '');
    const n = /^\d+$/.test(typed) ? Number(typed) : NaN;
    const bill = Number.isInteger(n) && n > 0 ? await this.billNumbered(body, n) : null;
    return bill ?? new Refusal('floor-no-such-bill', { n: typed });
  }

  private async billNumbered(body: Body, n: number): Promise<BillRecord | null> {
    const doc = await DocumentApi.read(body.billPath(n));
    if (doc === null || doc.getKind() !== BILL_KIND) return null;
    return doc.getData() as unknown as BillRecord;
  }

  /** A bill just filed — re-read; its absence is a defect. */
  private async billOrThrow(body: Body, n: number): Promise<BillRecord> {
    const bill = await this.billNumbered(body, n);
    if (bill === null) throw new Error(`FloorLogic: bill ${n} vanished inside its own write turn`);
    return bill;
  }

  /** Every bill filed in the body, lowest number first. */
  private async allBills(body: Body): Promise<BillRecord[]> {
    const bills = body.billsPath();
    return (await DocumentApi.list(bills))
      .filter((d) => d.getKind() === BILL_KIND && d.getPath().startsWith(`${bills}/`))
      .map((d) => d.getData() as unknown as BillRecord)
      .sort((a, b) => a.n - b.n);
  }

  /** The highest number filed — 0 for none (after a wipe, the next bill is 1 again). */
  private async highestNumber(body: Body): Promise<number> {
    return (await this.allBills(body)).reduce((top, b) => Math.max(top, b.n), 0);
  }

  /** The body's book of bills — its register row (`<body>/floor-register/bill`). */
  private async register(body: Body): Promise<FloorRegister> {
    return StuffApi.singleton<FloorRegister>(`${body.getPath()}/floor-register/bill`);
  }

  /** File a bill — first, or again when only its growing lists changed (the kind's ledger refuses anything else). */
  private async refile(body: Body, bill: BillRecord): Promise<void> {
    await (await this.register(body)).file(bill.n, bill as unknown as Record<string, unknown>);
    this.written();
  }

  /**
   * ⭐ The floor was written: it is no longer settled (D101 — the next read
   * walks it), and the Govern screen's source is told it may have changed —
   * P17: a method call to its one consumer, no event (floor S16). Called
   * after every filing (an act's, and each reconcile that appended) and
   * every position cast or dropped; a secret ballot moves no deadline and
   * changes no public read, so it calls nothing (it pokes its voter's own
   * screen alone, D114).
   */
  private written(): void {
    this.writes += 1;
    this.positions.clear();
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null);
  }

  /** ⭐ D24: a bill's subject — under the law it amends, or the floor; one across its versions. */
  private subjectPathOf(body: Body, bill: BillRecord): string {
    const floor = body.floorSubject();
    const leaf = bill.amends?.split('/').filter(Boolean).pop();
    return leaf !== undefined ? `${floor}/${leaf}/bill-${bill.n}` : `${floor}/bill-${bill.n}`;
  }

  /** The one write turn: `step` runs after every earlier one, re-reading what it writes. */
  private inTurn<T>(step: () => Promise<T>): Promise<T> {
    const run = this.turn.then(step, step);
    this.turn = run.catch(() => undefined);
    return run;
  }

  /* ─────────────────────────── the houses ─────────────────────────── */

  /** Each house's count of `vote` now — in the body's order — with its certification. */
  private async housesOf(body: Body, vote: number, ledger: BillLedger, windows: FloorWindows): Promise<HouseFigures[]> {
    const rule = this.rule(body);
    const out: HouseFigures[] = [];
    const houses = body.getHouses();
    const counts = await Promise.all(houses.map((h) => this.countOf(vote, h, rule)));
    for (const [i, h] of houses.entries()) {
      const count = counts[i]!;
      // ⭐ The figures as a line prints them (Questions 2): weights whole,
      // each side's share of the house's total weight a whole percent.
      const share = (w: number): number => (count.total > 0 ? Math.round((w / count.total) * 100) : 0);
      out.push({
        ...this.namesOf(h),
        support: Math.round(count.support),
        oppose: Math.round(count.oppose),
        supportShare: share(count.support),
        opposeShare: share(count.oppose),
        present: Math.round(count.present),
        total: Math.round(count.total),
        needed: Math.round(count.quorumNeeded()),
        quorumMet: count.quorumMet(),
        carries: count.carries(),
        certification: this.certificationView(ledger.houseAt(h.key, windows.certifyWindowS)),
      });
    }
    return out;
  }

  /** Each house's count of `vote` by its key, its ballots as they stand (the ledger moves it in time). */
  private async countsOf(body: Body, vote: number): Promise<Map<string, HouseCount>> {
    const rule = this.rule(body);
    const out = new Map<string, HouseCount>();
    for (const [key, count] of await Promise.all(body.getHouses().map(async (h) => [h.key, await this.countOf(vote, h, rule)] as const))) {
      out.set(key, count);
    }
    return out;
  }

  private certificationView(c: HouseCertification): HouseCertificationView {
    switch (c.kind) {
      case 'counting':
        return { kind: 'counting' };
      case 'waiting':
        return { kind: 'waiting', crossed: this.dateWords(c.crossedAtS, true), deadline: this.dateWords(c.deadlineS, true) };
      case 'held':
        return { kind: 'held', reason: c.reason, since: this.dateWords(c.sinceS, false) };
      case 'certified':
        return { kind: 'certified', at: this.dateWords(c.atS, true), bySpeaker: c.by !== 'itself' };
    }
  }

  /** The Prime Minister's part in a bill, as `bill <n>` shows it — or null before it passes. */
  private primeMinisterOf(state: BillState, windows: FloorWindows): PrimeMinisterView | null {
    if (state.enacted?.how === 'signed') return { kind: 'signed', at: this.dateWords(state.enacted.atS, false) };
    if (state.enacted?.how === 'silence') return { kind: 'silence', at: this.dateWords(state.enacted.atS, false) };
    if (state.veto !== null) return { kind: 'vetoed', at: this.dateWords(state.veto.atS, false), reason: state.veto.reason };
    if (state.stage === 'passed' && state.passedAtS !== null) {
      return { kind: 'window', until: this.dateWords(state.passedAtS + windows.vetoWindowS, true) };
    }
    return null;
  }

  /** One house as `chamber` shows it: its Speaker, roll, quorum, room, and the counts waiting or held. */
  private async chamberOf(body: Body, house: House, bills: BillRecord[]): Promise<ChamberView> {
    const now = this.nowS();
    const windows = this.windows(body);
    const holder = await CompactApi.officeHolderOf(house.seat.office);
    // ⭐ A seat's "since" is its election's record (D75): the seating of
    // the holder there; a seat filled another way has none to show.
    let speaker: ChamberView['speaker'] = null;
    if (holder.kind === 'seated') {
      const seated = (await this.decidedElection(body, house))?.events
        .filter((e): e is Extract<ElectionEvent, { kind: 'seated' }> => e.kind === 'seated')
        .at(-1);
      speaker = {
        name: (await PlayerApi.storedNameOf(holder.holderPlayerId)) ?? 'somebody no longer on the rolls',
        since: seated !== undefined && seated.subject.endsWith(`/${holder.holderPlayerId}`) ? this.dateWords(seated.atS, false) : null,
      };
    }
    const roll = await this.rollFor(house);
    const total = roll.reduce((sum, m) => sum + m.scalar, 0);
    const roomPath = body.roomPath(house.key);
    const room = (await SubjectApi.subjectAt(roomPath)) !== null ? { path: roomPath, readers: await SubjectApi.readersWord(roomPath) } : null;
    const waiting: ChamberView['waiting'] = [];
    const held: ChamberView['held'] = [];
    for (const bill of bills) {
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(now, windows);
      if (!this.isOnFloor(state)) continue;
      const c = ledger.houseAt(house.key, windows.certifyWindowS);
      if (c.kind === 'waiting') {
        waiting.push({ n: bill.n, carried: this.dateWords(c.crossedAtS, true), deadline: this.dateWords(c.deadlineS, true) });
      } else if (c.kind === 'held') held.push({ n: bill.n, reason: c.reason, since: this.dateWords(c.sinceS, false) });
    }
    return {
      ...this.namesOf(house),
      speaker,
      members: roll.length,
      quorum: Math.round(this.rule(body).quorumShare * total),
      total: Math.round(total),
      room,
      waiting,
      held,
    };
  }

  /** The house whose seat the actor holds — the first, in the body's order — or null. */
  private async speakersHouse(body: Body, member: Member): Promise<House | null> {
    AccessApi.requireActor(member.body);
    for (const h of body.getHouses()) if (await CompactApi.holdsOffice(member.body, h.seat.office)) return h;
    return null;
  }

  /**
   * The seat's title a refusal names when the actor holds no house's seat
   * (*Only the house's Speaker …*) — the body's first house's: a body's
   * houses name their seats alike (the Compact's are all Speakers).
   */
  private seatTitle(body: Body): string {
    const first = body.getHouses()[0];
    if (first === undefined) throw new Error(`FloorLogic: the body ${body.getPath()} has no house`);
    return first.seat.title;
  }

  /** `floor-no-such-house`'s facts: the word typed, and the body's house keys as a line lists them. */
  private noSuchHouse(body: Body, word: string): { word: string; keys: string } {
    const keys = body.getHouses().map((h) => h.key);
    const listed = keys.length > 1 ? `${keys.slice(0, -1).join(', ')} and ${keys.at(-1)}` : (keys[0] ?? '');
    return { word: String(word ?? '').trim(), keys: listed };
  }

  /** A house as a view names it: its key, its short name, its name, its seat's title. */
  private namesOf(house: House): HouseNames {
    return { key: house.key, house: house.short, houseName: house.name, seat: house.seat.title };
  }

  /** A house's seat by its full name — its office's (`Speaker of the Capital House`). */
  private async seatNameOf(house: House): Promise<string> {
    return this.officeName(house.seat.office);
  }

  /** An office's name, from its row; an office the body names that does not exist is a defect (P3). */
  private async officeName(key: string): Promise<string> {
    const office = await CompactApi.office(key);
    if (office === null) throw new Error(`FloorLogic: the body names the office '${key}', which does not exist`);
    return office.getDisplayName();
  }

  /** The executive's seat and its name — W9's bodies all have one (`BodyCatalogue.parse`). */
  private async executiveOf(body: Body): Promise<{ office: string; name: string }> {
    const executive = body.getExecutive();
    if (executive === null) throw new Error(`FloorLogic: the body ${body.getPath()} has no executive`);
    return { office: executive.office, name: await this.officeName(executive.office) };
  }

  /** The executive's office by name (`Prime Minister`), or null for a body with none. */
  private async executiveName(body: Body): Promise<string | null> {
    const executive = body.getExecutive();
    return executive === null ? null : this.officeName(executive.office);
  }

  /** The attester's seat and its name — W9's bodies all have one (`BodyCatalogue.parse`). */
  private async attesterOf(body: Body): Promise<{ office: string; name: string }> {
    const attests = body.getAttests();
    if (attests === null) throw new Error(`FloorLogic: the body ${body.getPath()} has no attester`);
    return { office: attests.office, name: await this.officeName(attests.office) };
  }

  /**
   * ⭐ The body the floor acts in (D120): its `body` document, read per
   * path through its catalogue. A body with no document is a defect here
   * (D121's refusal is W11's, with `--in`).
   */
  private async body(): Promise<Body> {
    const catalogue = await StuffApi.singleton<BodyCatalogue>(BODY_CATALOGUE);
    return catalogue.ensure(DEFAULT_BODY);
  }

  /**
   * ⭐ The body's whole rule, read on use (never cached across a command):
   * each value its declaration states, else the platform's setting (D123 —
   * the Compact states none, so the PM's `config` is its rule).
   */
  private ruleOf(body: Body): BodyRule {
    return body.ruleOver({
      carryShare: this.numberSetting(AppSettingKeys.legislatureCarryShare),
      quorumShare: this.numberSetting(AppSettingKeys.legislatureQuorumShare),
      buildPeriodS: this.numberSetting(AppSettingKeys.convictionBuildPeriodSeconds),
      secondLapseS: this.numberSetting(AppSettingKeys.legislatureSecondLapseSeconds),
      floorLapseS: this.numberSetting(AppSettingKeys.legislatureFloorLapseSeconds),
      certifyWindowS: this.numberSetting(AppSettingKeys.legislatureCertifyWindowSeconds),
      vetoWindowS: this.numberSetting(AppSettingKeys.legislatureVetoWindowSeconds),
      seatVoteS: this.numberSetting(AppSettingKeys.legislatureSpeakerVoteSeconds),
    });
  }

  /** The houses' rule: the two shares and the ramp. */
  private rule(body: Body): HouseRuleShares {
    const r = this.ruleOf(body);
    return { carryShare: r.carryShare, quorumShare: r.quorumShare, buildPeriodS: r.buildPeriodS };
  }

  /** The floor's windows. */
  private windows(body: Body): FloorWindows {
    const r = this.ruleOf(body);
    return { secondLapseS: r.secondLapseS, floorLapseS: r.floorLapseS, certifyWindowS: r.certifyWindowS, vetoWindowS: r.vetoWindowS };
  }

  /** A setting that must be a number — a defect when it is not (P3). */
  private numberSetting(key: string): number {
    const raw = AppApi.setting(key);
    const n = Number(raw);
    if (raw === '' || !Number.isFinite(n) || n < 0) throw new Error(`FloorLogic: the setting ${key} is not a number (${JSON.stringify(raw)})`);
    return n;
  }

  /* ─────────────────────────── people and words ─────────────────────────── */

  /**
   * The acting body as a member: a player's body with an account. Anyone
   * else (a guest, an NPC, nobody) acting here is a defect of the view's
   * reach — the view is a citizen's — so it throws.
   */
  private member(): Member {
    const actor: unknown = ExecutionContextApi.getActor();
    if (!(actor instanceof Stuff) || !PlayerApi.isAvatarStuff(actor)) {
      throw new Refusal('floor-not-compact', {});
    }
    const user = actor.getUser();
    const subject = actor.getIdentityPath();
    if (subject === null) throw new Error('FloorLogic: a player body with no identity path');
    const playerId = actor.getPlayerId() ?? '';
    const compact =
      !actor.getIsGuest() && user !== null && user !== undefined && !user.anonymous && user.compactCharacterId() === playerId;
    const userId = user ? String(user._id ?? '') : '';
    return {
      body: actor,
      subject,
      homeKey: subject.split('/').filter(Boolean).pop() ?? '',
      compact,
      playerIds: user ? [...user.playerIds] : [],
      accountKey: userId !== '' ? `account:${userId}` : null,
    };
  }

  /** A character's name, by its identity path. */
  private nameOf(identityPath: string): Promise<string> {
    // D102: a name is read once a walk — a docket names every bill's author and seconder.
    let kept = this.names.get(identityPath);
    if (kept === undefined) {
      const playerId = identityPath.split('/').filter(Boolean).pop() ?? '';
      kept = PlayerApi.storedNameOf(playerId).then((name) => name ?? 'somebody no longer on the rolls');
      this.names.set(identityPath, kept);
      kept.catch(() => this.names.delete(identityPath));
    }
    return kept;
  }

  /**
   * The law under the body's laws (`/compact/law/**`) named by `word` — its
   * leaf (a leaf is unique across the tree), through the one naming rule;
   * none, or several, is no law.
   */
  private async lawNamed(body: Body, word: string): Promise<{ path: string; data: Record<string, unknown> } | null> {
    const laws = (await DocumentApi.list(body.getLawsRoot())).filter((d) => d.getKind() === LAW_KIND);
    const answer = GrammarApi.nameAmong(
      word,
      laws.map((d) => {
        const leaf = d.getPath().split('/').pop() ?? '';
        return { value: d, keywords: [leaf, leaf.replace(/-/g, ' ')], title: leaf };
      }),
    );
    return answer.kind === 'one' ? { path: answer.one.getPath(), data: { ...answer.one.getData() } } : null;
  }

  /** A draft's name from a title: its words, lowercase, joined by hyphens. */
  private slugOf(title: string): string {
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return slug === '' ? 'draft' : slug;
  }

  private draftPath(member: Member, name: string): string {
    return `/home/${member.homeKey}/${DRAFTS}/${name}`;
  }

  /**
   * ⭐ The floor's one date formatter (D12, G14): the game calendar's short
   * form — day, month and hour (`17 Teliminus 20:00`), the year only when it
   * is not this year; a date alone drops the hour (`2 Teliminus`).
   */
  private dateWords(atS: number, withHour: boolean): string {
    const calendar = DefaultCalendar.singleton();
    const at = Quantity.of(atS, 's');
    const sameYear = calendar.decompose(at).year === calendar.decompose(WorldClockApi.getNow()).year;
    const format = `{day} {month}${sameYear ? '' : ' {year}'}${withHour ? ' {hh}:{mm}' : ''}`;
    return calendar.formatDate(at, format);
  }

  /** The game clock in game seconds (D12: never the wall clock). */
  private nowS(): number {
    return WorldClockApi.getNow().value;
  }

  private yes(reason: string, facts: Record<string, unknown>): FloorAnswer {
    return { ok: true, reason, facts };
  }

  private no(reason: string, facts: Record<string, unknown>): FloorAnswer & { ok: false } {
    return { ok: false, reason, facts };
  }
}

/** A notice owed to a bill's author: what it tells (its told-once key), and its row. */
interface Notice {
  what: string;
  reason: string;
  facts: Record<string, unknown>;
}
