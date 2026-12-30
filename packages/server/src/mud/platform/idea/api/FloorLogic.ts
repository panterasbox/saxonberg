// FloorLogic — the hot-reloadable logic singleton behind FloorApi (floor S1).
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { Stuff } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Refusal } from '../../../lib/errors';
import { AccessApi } from '../../../api/access';
import { TrackedApi, type TrackedDeclaration } from '../../../api/tracked';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PlayerApi } from '../../../api/player';
import { DocumentApi } from '../../../api/document';
import { DiagnosticApi } from '../../../api/diagnostics';
import { VoteApi, type HouseRuleShares, type VotePosition } from '../../../api/vote';
import { StandingApi, type RollMember } from '../../../api/standing';
import type { RollRef } from '../../../lib/vote/Vote';
import { SubjectApi } from '../../../api/subject';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { AppApi } from '../../../api/app';
import { GrammarApi } from '../../../api/grammar';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { TemplatePathPrefixes } from '../../../lib/paths';
import { ScheduleApi, type ScheduleHandle } from '../../../api/schedule';
import { CompactApi } from '../../../api/compact';
import { ParcelApi } from '../../../api/parcel';
import { MixinApi } from '../../../api/mixin';
import type { ParcelOwner } from '../../../lib/parcel/ParcelRecord';
import { CommandApi } from '../../../api/command';
import { MessageApi } from '../../../api/message';
import { StreamApi } from '../../../api/stream';
import { Mml } from '../../../api/mml';
import { WikiApi } from '../../../api/wiki';
import { SubscriptionApi } from '../../../api/subscription';
import { SUBSCRIPTION_SOURCES, type FloorWhen } from '@saxonberg/types';
import { HouseCount, type HouseBallot, type HouseRule } from '../../../lib/vote/HouseCount';
import { Delegations, type DelegationEvent, type DelegationRecord, type CarriedDelegations } from '../../../lib/governance/Delegations';
import { law, LawClause } from '../../../lib/governance/LawBinding';
import {
  BillLedger,
  type BillEvent,
  type BillRecord,
  type BillState,
  type BillVersion,
  type EnactedEvent,
  type FloorWindows,
  type HouseCertification,
  type SecondedEvent,
  type StampedMethod,
} from '../../../lib/governance/BillLedger';
import {
  ElectionLedger,
  type ElectionEvent,
  type ElectionRecord,
  type ElectionPhase,
  type ElectionRefusal,
} from '../../../lib/governance/ElectionLedger';
import type { Body, BodyHouse, BodyRule } from '../../../lib/governance/Body';
import type Avatar from '../../../lib/character/Avatar';
import type BodyCatalogue from '../catalogue/BodyCatalogue';
import type LawCatalogue from '../catalogue/LawCatalogue';
import type { CountingMethod, Law } from '../../../lib/governance/Law';
import type {
  BillPosition,
  BillVersionLine,
  BillView,
  BodyCalendar,
  BodyCalendarRow,
  ChamberCounts,
  ChamberCountView,
  ChamberView,
  ClosingFigures,
  ElectionCandidateView,
  ElectionRoundView,
  ElectionView,
  FloorAnswer,
  FloorDelegations,
  FloorDelegationsCleared,
  FloorDocket,
  FloorMine,
  FloorBody,
  FloorCaughtUp,
  FloorPoke,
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

/** The kind a body is declared as. */
const BODY_KIND = 'body';

/** Where the `body` documents are served. */
const BODY_CATALOGUE = '/platform/idea/catalogue/BodyCatalogue';

/** The kind an election is filed as. */
const ELECTION_KIND = 'election';

/** The kind a body's delegations are filed as — one record, `<body>/delegations/1` (standing W10, D40). */
const DELEGATION_KIND = 'delegation';

/** Where the one reader of law stands (standing plan N2) — a house's `counts:` resolves there (D35). */
const LAW_CATALOGUE = '/platform/idea/catalogue/LawCatalogue';

/**
 * ⚠ The one place the kernel names the law pack's kind (D8, C6): a draft is
 * a `law` document, and a bill freezes one. With the law pack absent the
 * store refuses the kind (`document-kind-undeclared`).
 */
const LAW_KIND = 'law';

/**
 * ⭐ The answer that a line did not fit the view (bodies D138): the binder's
 * own reason, said by the command layer exactly as the binder says it (the
 * view's usage) — never a row of the floor's.
 */
const SHAPE_FALL_THROUGH = 'shape-fall-through';

/** The kind a bill is filed as. */
const BILL_KIND = 'bill';

/** A draft's folder in its author's home. */
const DRAFTS = 'bills';

/** A house of the body: its key, its names, its roll, its seat (the body's declaration). */
type House = BodyHouse;

/** The system a body's wake runs as (front-page D3; one wake per body, replaced on every arm). */
const WAKE_SYSTEM = 'floor';

/** How soon an enactment whose law could not be written is tried again, seconds. */
const ENACTMENT_RETRY_S = 300;

/**
 * ⭐ One body's floor (D2, D11, D74, D101, D102; bodies D134, D135): its
 * last reading, the reconcile queued and not yet started,
 * its writes counted, its settled walk, each house's roll and each open
 * vote's positions as the last walk read them, and each house's roll as
 * the vote substrate reads it (bound from the path's title when the body
 * is read).
 */
interface FloorState {
  /**
   * ⭐ D74: the real second (front-page D1) of this process's last reconcile — no crossing
   * is stamped before it (`HouseCount.walk`). Kept in the process only:
   * after a restart a record's own newest event is the floor (every event
   * was appended at a reading), which is never later than the truth.
   */
  lastReadingS: number | null;
  /** A reconcile queued in the write turn and not yet started — the one later reads join. */
  queuedReconcile: Promise<void> | null;
  /** Every write to the body's floor in this process, counted — what unsettles it. */
  writes: number;
  /**
   * ⭐⭐ D101: the floor as the last walk left it — the earliest moment
   * anything falls due (null: nothing does), the write count, the standing
   * revision, the settings it was walked at, and (D135) the holder rolls'
   * fingerprint. While the wall clock is short of that moment and none of
   * them moved, a read does not walk the floor again: nothing can be due.
   * ⚠ Decay moves no revision — a fading figure reaches the floor at its
   * next walk. Null: walk.
   */
  settled: { dueS: number | null; writes: number; standing: number; settings: string; rolls: string } | null;
  /**
   * ⭐ D102: each house's roll as the last walk read it, by the house's
   * key — once per house per walk, shared by every count in it and in the
   * reads that follow while the floor is settled.
   */
  rolls: Map<string, readonly RollMember[]>;
  /** D102: each open vote's positions as read since the last walk or write — a write forgets them. */
  positions: Map<string, Promise<VotePosition[]>>;
  /** Each holder-roll house's roll as the vote substrate reads it (D125, D126) — bound at the body's read. */
  refs: Map<string, RollRef>;
  /** ⭐ Each house's counting method as its law reads now (standing W10, D35) — bound at the body's read. */
  methods: Map<string, StampedMethod>;
  /** The body's delegations as read since the last write (D40) — a write forgets them. */
  delegations: Promise<Delegations> | null;
  /**
   * ⭐ The body's one wake (front-page D3) — a Node timer at the next real
   * deadline, replaced on every arm. A hint only: the read is the truth, and
   * a restart loses it (the boot arms it again, {@link FloorLogic.catchUp}).
   */
  wake: ScheduleHandle | null;
}

/**
 * ⭐ What a bill's count reads beside its ballots (standing W10, D37–D40):
 * each house's method as stamped at its second (null for a bill seconded
 * before — by standing alone, no delegation), who stands recused from
 * which houses, and the body's delegations.
 */
interface BillCounting {
  methods: Record<string, StampedMethod> | null;
  recused: ReadonlyMap<string, readonly string[]>;
  delegations: Delegations;
}

/** What a house's elections say together ({@link FloorLogic.SEATS}). */
interface SeatRecord {
  /** The subject of the latest seating — null while the seat is vacant, or has fallen vacant since. */
  holder: string | null;
  /** The real second of that seating. */
  seatedAtS: number | null;
  /** The highest-numbered election that seated somebody. */
  decided: number | null;
  /** The highest-numbered election filed. */
  latest: number;
}

/** The floor's one read as the world ({@link FloorLogic} § the books). */
function asFloorWorld<T>(read: () => Promise<T>): Promise<T> {
  return AccessApi.asWorld('floor', read);
}

/** One house's count with what delegation did to it. */
interface HouseTally {
  count: HouseCount;
  carried: CarriedDelegations[];
  uncounted: number;
}

/** The acting body, when it is a player's body with an account. */
interface Member {
  body: Avatar;
  /** Its identity path — whose standing weighs, whose name a line prints. */
  subject: string;
  /** Its home (`/home/<key>`), off its identity; empty for none. */
  home: string;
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
 * new bill's number is the kept transport's (paths D3: the highest filed
 * plus one, taken inside the folder's own turn — after a wipe it starts
 * again at 1).
 *
 * ⭐⭐ Reconcile on read (D11): every call first appends what the wall clock (front-page D1)
 * has made due — crossings, certifications, enactment by silence, the
 * override, lapses — each stamped with its true time ({@link BillLedger}),
 * then arms one wake at the next deadline, which reconciles again. Nothing
 * is persisted but the events; a restart reconciles every body before the
 * doors open ({@link FloorLogic.catchUp}), which arms them again.
 *
 * @internal
 */
export class FloorLogic extends ApiLogic {
  /**
   * ⭐⭐ **Who holds each body's own seat** (sweep-2 K16): a house's elections
   * folder → what its elections say, taken together ({@link SeatRecord}). A
   * house that never filed one is not in it, and its seat is vacant. An
   * authority check asks this, so it is kept current by the ELECTIONS themselves and
   * not by the acts that file them: any election filed, filed again, struck or
   * taken by the nightly wipe makes it cold, and a cold read reads the
   * elections again before it answers.
   */
  static readonly SEATS: TrackedDeclaration<unknown, SeatRecord> = {
    name: 'floor.seatHolder',
    storage: 'values',
    feed: { kind: 'rows', under: [], kinds: [ELECTION_KIND] },
    lifetime: 'relation',
    async rebuild() {
      const elections = (await asFloorWorld(() => DocumentApi.listOfKind(ELECTION_KIND)))
        .map((d) => ({ folder: d.getPath().replace(/\/[^/]+$/, ''), record: d.getData() as unknown as ElectionRecord }))
        .sort((a, b) => a.record.n - b.record.n);
      const seats = new Map<string, SeatRecord>();
      for (const { folder, record } of elections) {
        const seat: SeatRecord = { ...(seats.get(folder) ?? { holder: null, seatedAtS: null, decided: null }), latest: record.n };
        for (const e of record.events) {
          // ⭐ A seat its holder left is vacant by the record, so any replay says so too.
          if (e.kind === 'vacated' && seat.holder === e.subject) seat.holder = null;
          if (e.kind !== 'seated') continue;
          seat.decided = record.n;
          if (seat.seatedAtS === null || e.atS >= seat.seatedAtS) Object.assign(seat, { holder: e.subject, seatedAtS: e.atS });
        }
        seats.set(folder, seat);
      }
      return [...seats].map(([key, value]) => ({ key, value }));
    },
    readers: SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'),
  };

  /**
   * ⭐ Each body's floor, by its path (bodies plan D134) — its readings,
   * its settled walk, its rolls and positions — made on first
   * use. One logic for every body; a body's state is its own, so one body's
   * write never unsettles another's walk. (Its write turn is the document
   * store's, by the path written: `DocumentApi.keptTurns`.)
   */
  private floors = new Map<string, FloorState>();

  /** D102: the names a walk's reads print, read once until the next walk. */
  private names = new Map<string, Promise<string>>();

  /* ─────────────────────────── reads ─────────────────────────── */

  /** See {@link FloorApi.docket}. */
  @CallSecurity(FloorApiCallers)
  public async docket(inBody?: string): Promise<FloorDocket | Refusal> {
    const body = await this.body(inBody);
    const denied = await this.readRefusal(body);
    if (denied !== null) return denied;
    await this.reconcile(body);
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
          filed: this.when(state.pending.filedAtS),
          seconder: null,
          houses: null,
          pmUntil: null,
        });
      } else if (state.onFloor !== null && (state.stage === 'on-the-floor' || state.stage === 'vetoed' || state.stage === 'passed')) {
        const row = {
          n: bill.n,
          title: bill.title,
          author: await this.nameOf(state.onFloor.version.author),
          filed: this.when(state.onFloor.version.filedAtS),
          seconder: await this.nameOf(state.onFloor.second.by),
          houses: await this.housesOf(body, state.onFloor.second, ledger, windows, null),
          pmUntil: null as FloorWhen | null,
        };
        if (state.stage === 'passed' && state.passedAtS !== null) {
          out.awaiting.push({ ...row, pmUntil: this.when(state.passedAtS + windows.vetoWindowS) });
        } else out.floor.push(row);
        if (state.veto !== null) {
          recent.push({ at: state.veto.atS, row: { n: bill.n, how: 'vetoed', reason: state.veto.reason } });
        }
      } else if (state.enacted !== null) {
        const how: RecentBill['how'] =
          state.enacted.how === 'signed'
            ? 'signed'
            : state.enacted.how === 'silence'
              ? 'enacted-by-silence'
              : state.enacted.how === 'passed'
                ? 'passed'
                : 'overridden';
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
  public async bill(which: string, inBody?: string): Promise<BillView | Refusal> {
    const body = await this.body(inBody);
    const denied = await this.readRefusal(body);
    if (denied !== null) return denied;
    await this.reconcile(body);
    const bill = await this.billTyped(body, which);
    if (bill instanceof Refusal) return bill;
    const windows = this.windows(body);
    const ledger = this.ledgerOf(body, bill);
    const state = ledger.stateAt(this.nowS(), windows);
    const shown = state.onFloor?.version ?? state.pending ?? bill.versions.at(-1);
    if (shown === undefined) throw new Error(`FloorLogic: bill ${bill.n} has no version`);
    const diff = await this.asWorld(() => DocumentApi.diffOf(bill.amends ?? null, LAW_KIND, shown.body));
    // ⭐ The display of a line (owner, after W8/W9): a provision's line with its
    // links and mentions as stamped at filing; every other line as written.
    const marks = this.markedLines(shown);
    const markedLine = (line: string): string => marks.get(line.trim()) ?? Mml.escape(line);
    let versions: BillView['versions'] = null;
    if (state.onFloor !== null && bill.versions.length > 1) {
      const current = state.onFloor.version;
      const earlier: BillVersionLine[] = bill.versions
        .filter((v) => v.version < current.version)
        .sort((a, b) => b.version - a.version)
        .map((v) => ({ version: v.version, filed: this.when(v.filedAtS) }));
      if (earlier.length > 0) {
        versions = { current: { version: current.version, filed: this.when(current.filedAtS) }, earlier };
      }
    }
    const houses = state.onFloor !== null ? await this.housesOf(body, state.onFloor.second, ledger, windows, bill) : null;
    const supporting: BillPosition[] = [];
    const opposing: BillPosition[] = [];
    if (state.onFloor !== null) {
      const vote = state.onFloor.second.vote;
      const rule = this.rule(body);
      const counting = await this.countingOf(body, ledger, state.onFloor.second);
      const counts = await Promise.all(
        body.getHouses().map(async (h) => ({ h, count: await this.countOf(body, vote, h, rule, counting) })),
      );
      for (const p of await this.positionsFor(body, vote)) {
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
      textMml: diff.text.map(markedLine),
      against: diff.against,
      diff: diff.against === null ? [] : diff.lines,
      // A removed line is the law's, never this version's: it is shown as written.
      diffMml: diff.against === null ? [] : diff.lines.map((d) => (d.op === '-' ? Mml.escape(d.text) : markedLine(d.text))),
      houses,
      pm: this.primeMinisterOf(body, state, windows),
      executive: await this.executiveName(body),
      supporting,
      opposing,
      discussion: await this.subjectPathOf(body, bill),
    };
  }

  /** See {@link FloorApi.chambers}. */
  @CallSecurity(FloorApiCallers)
  public async chambers(inBody?: string): Promise<ChamberView[] | ChamberCounts | Refusal> {
    const body = await this.body(inBody);
    await this.reconcile(body);
    // ⭐ R2 (owner, 2026-12-12): somebody who may not read the body's books
    // still reads each house's count and its seat's holder — charter 0.4,
    // *anyone may read how many members it has* — and nothing else.
    if ((await this.readRefusal(body)) !== null) {
      return { counts: await Promise.all(body.getHouses().map((h) => this.chamberCountOf(body, h))) };
    }
    const bills = await this.openBills(body);
    return Promise.all(body.getHouses().map((h) => this.chamberOf(body, h, bills)));
  }

  /** See {@link FloorApi.chamber}. */
  @CallSecurity(FloorApiCallers)
  public async chamber(word: string, inBody?: string): Promise<ChamberView | Refusal> {
    const body = await this.body(inBody);
    const denied = await this.readRefusal(body);
    if (denied !== null) return denied;
    const house = body.houseNamed(word);
    if (house === null) return new Refusal('floor-no-such-house', this.noSuchHouse(body, word));
    await this.reconcile(body);
    return this.chamberOf(body, house, await this.openBills(body));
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
  public async mine(inBody?: string): Promise<FloorMine | Refusal> {
    const member = this.member();
    const body = await this.body(inBody);
    const denied = await this.readRefusal(body);
    if (denied !== null) return denied;
    await this.reconcile(body);
    const seats: string[] = [];
    for (const h of body.getHouses()) if (await this.holdsSeatOf(body, h, member.body)) seats.push(h.key);
    const executive = body.getExecutive();
    const holdsExecutive = executive !== null && (await CompactApi.holdsOffice(member.body, executive.office));
    const out: FloorMine = { positions: [], ballots: [], seats, executive: holdsExecutive };
    if ((await this.admission(body, member, null)) !== null) return out;
    const now = this.nowS();
    const windows = this.windows(body);
    for (const bill of await this.openBills(body)) {
      const state = this.ledgerOf(body, bill).stateAt(now, windows);
      if (state.onFloor === null) continue;
      const held = (await this.positionsFor(body, state.onFloor.second.vote)).find((p) => p.subject === member.subject);
      if (held?.answer === 1) out.positions.push({ n: bill.n, side: 'support' });
      else if (held?.answer === 2) out.positions.push({ n: bill.n, side: 'oppose' });
    }
    for (const h of body.getHouses()) {
      if (await this.seatHeld(body, h)) continue;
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

  /**
   * ⭐ See {@link FloorApi.myBodies} (bodies D157, G-B7): the default body
   * first, then every other `body` document whose roll admits the actor
   * (the admission every act asks, D128), by name. A body's declaration is
   * nameable by anyone (D152); only its roll decides whether it is listed.
   * Not the actor's account's Compact character only: the default body is
   * listed for everyone, as its screen is.
   */
  @CallSecurity(FloorApiCallers)
  public async myBodies(): Promise<FloorBody[]> {
    const member = this.member();
    const out: FloorBody[] = [];
    const others: FloorBody[] = [];
    for (const doc of await DocumentApi.listOfKind(BODY_KIND)) {
      const path = doc.getPath();
      // ⭐ D216 (floor audit #4): one body that will not bind — a malformed
      // declaration, a roll its holder does not keep — is skipped with a
      // diagnostic, never the whole list: every viewer's rail reads this.
      try {
        const body = await this.body(path);
        if (path === DEFAULT_BODY) {
          out.push({ path, name: body.getName(), isDefault: true });
          continue;
        }
        // ⚠ Read fresh: no walk runs here, so this walk's kept roll may predate an
        // admission (the walk drive found a new member listed nowhere).
        const fresh = (h: House) => VoteApi.rollOf(this.rollRef(body, h));
        if ((await this.admission(body, member, null, fresh)) !== null) continue;
        others.push({ path, name: body.getName(), isDefault: false });
      } catch (err) {
        // A body that will not bind is a content error: its title holder is
        // told, and the list reads on without it.
        void DiagnosticApi.record({
          path,
          channel: 'content-error',
          severity: 'error',
          message: `the body is skipped in the list of bodies: ${err instanceof Error ? err.message : String(err)}`,
        }).catch(() => undefined);
      }
    }
    others.sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
    return [...out, ...others];
  }

  /**
   * ⭐⭐ See {@link FloorApi.seatHolder} (D151): read from inside the access
   * gates — a `body-seat` authority heads an organization that holds a
   * path — so it takes no turn, walks nothing and asks no reader: the body
   * document is catalogued (anyone reads it) and the house's elections are
   * read as the world.
   */
  @CallSecurity(FloorApiCallers)
  public async seatHolder(bodyPath: string, houseKey: string): Promise<string | null> {
    const body = await (await StuffApi.singleton<BodyCatalogue>(BODY_CATALOGUE)).ensure(bodyPath);
    return this.holderOfSeat(body, body.houseOf(houseKey));
  }

  /**
   * ⭐⭐ See {@link FloorApi.catchUp}: every body with a bill or an election
   * under way reconciled once, in turn, before anybody can act — which files
   * what fell due while the server was down and arms the body's wake
   * ({@link arm}). A body with nothing under way has nothing to end. One that fails is said in
   * the log and to whoever keeps it, and the rest go on.
   */
  @CallSecurity(FloorApiCallers)
  public async catchUp(): Promise<FloorCaughtUp[]> {
    const out: FloorCaughtUp[] = [];
    const open = await this.asWorld(async () => [
      ...(await DocumentApi.findByKey(BILL_KIND, 'open', { eq: true })),
      ...(await DocumentApi.findByKey(ELECTION_KIND, 'open', { eq: true })),
    ]);
    for (const path of this.bodiesOf(open)) {
      const startedAt = performance.now();
      let failed: string | null = null;
      try {
        await this.reconcile(await this.body(path));
      } catch (err) {
        failed = err instanceof Error ? err.message : String(err);
        console.error(`FloorLogic: ${path} could not be caught up at boot — the first read of it will try again`, err);
        void DiagnosticApi.record({
          path,
          channel: 'content-error',
          severity: 'error',
          message: `the body could not count what ended while the server was down: ${failed}`,
        }).catch(() => undefined);
      }
      out.push({ body: path, tookMs: performance.now() - startedAt, failed });
    }
    return out;
  }

  /**
   * ⭐⭐ See {@link FloorApi.vacateSeatsOf}: the elections naming one of them
   * are found by their card (who stands, who holds). The body is reconciled first, so
   * a vote that ended unread seats its winner before the seat is asked about;
   * then, in the body's turn, each seat one of them holds is `vacated` on the
   * record of the election that filled it, and each still standing in an
   * election under way withdraws. A body that fails is logged, and stops
   * neither the others nor the closing.
   */
  @CallSecurity(FloorApiCallers)
  public async vacateSeatsOf(subjects: readonly string[]): Promise<number> {
    const leaving = new Set(subjects);
    let vacated = 0;
    const named: Array<{ getPath(): string }> = [];
    for (const subject of leaving) named.push(...(await this.asWorld(() => DocumentApi.findByKey(ELECTION_KIND, 'people', { eq: subject }))));
    for (const path of this.bodiesOf(named)) {
      try {
        const body = await this.body(path);
        await this.reconcile(body);
        await this.inTurn(body, async () => {
          for (const house of body.getHouses()) vacated += await this.leaveHouse(body, house, leaving);
          this.arm(body, await this.nextDeadline(body));
        });
      } catch (err) {
        console.error(`FloorLogic: ${path} could not vacate the seats of a closed account`, err);
        void DiagnosticApi.record({
          path,
          channel: 'content-error',
          severity: 'error',
          message: `the body could not empty the seat of a closed account: ${err instanceof Error ? err.message : String(err)}`,
        }).catch(() => undefined);
      }
    }
    return vacated;
  }

  /** {@link vacateSeatsOf} in one house: the seat, then who stands for it. How many seats went vacant. */
  private async leaveHouse(body: Body, house: House, leaving: ReadonlySet<string>): Promise<number> {
    const atS = this.nowS();
    const holder = await this.holderOfSeat(body, house);
    if (holder !== null) {
      const decided = leaving.has(holder) ? await this.decidedElection(body, house) : null;
      if (decided === null) return 0;
      await this.appendElection(body, decided, [{ kind: 'vacated', subject: holder, atS, why: 'account-closed' }]);
      await this.endHolds(body, house, holder, atS);
      return 1;
    }
    const open = await this.openElection(body, house);
    const standing = open !== null ? new ElectionLedger(open).candidates().filter((c) => leaving.has(c.subject)) : [];
    if (open !== null && standing.length > 0) {
      await this.appendElection(body, open, standing.map((c) => ({ kind: 'withdrew', subject: c.subject, atS })));
    }
    return 0;
  }

  /**
   * ⭐ With nobody in the seat a house's counts certify themselves — what
   * `chamber` says of a vacant one — so a count its holder held is released as
   * they go: nobody else could release it until the house had elected again.
   */
  private async endHolds(body: Body, house: House, by: string, atS: number): Promise<void> {
    const windows = this.windows(body);
    for (const bill of await this.openBills(body)) {
      const ledger = this.ledgerOf(body, bill);
      const onFloor = ledger.stateAt(atS, windows).onFloor;
      if (onFloor === null || ledger.houseAt(house.key, windows.certifyWindowS).kind !== 'held') continue;
      await this.append(body, bill, [{ kind: 'released', version: onFloor.version.version, house: house.key, atS, by }]);
      await this.reconcileBill(body, await this.billOrThrow(body, bill.n), atS, windows);
    }
  }

  /* ─────────────────────────── acts ─────────────────────────── */

  /** See {@link FloorApi.draft}. */
  @CallSecurity(FloorApiCallers)
  public async draft(title: string, amends?: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it at every act, drafting included.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    const name = this.slugOf(String(title ?? ''));
    const path = this.draftPath(member, name);
    if ((await DocumentApi.read(path)) !== null) return this.no('floor-draft-taken', { name });
    let data: Record<string, unknown>;
    const lawWord = String(amends ?? '').trim();
    if (lawWord !== '') {
      const law = await this.lawNamed(body, lawWord);
      // D215: a law the author may not read is no law to them — its text is never copied into their home.
      if (law === null || !(await AccessApi.mayRead(law.path))) return this.no('floor-no-such-law', { law: lawWord });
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
    // ⭐ D139: a draft for a body other than the default names it beside
    // its other floor markers; `file` reads it, and strips it with them.
    if (body.getPath() !== DEFAULT_BODY) data = { ...data, body: body.getPath() };
    await DocumentApi.save(path, LAW_KIND, data);
    return this.yes('floor-drafted', { path, name });
  }

  /** See {@link FloorApi.file}. */
  @CallSecurity(FloorApiCallers)
  public async file(draft: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const word = String(draft ?? '').trim();
    // A draft is named in your own home (`bill file <name>`); a path names
    // one anywhere — and one outside your home is not yours to file.
    const path = word.startsWith('/') ? word.replace(/\/+$/, '') : this.draftPath(member, word);
    const name = path.split('/').pop() ?? word;
    if (member.home === '' || !path.startsWith(`${member.home}/`)) return this.no('floor-draft-not-yours', {});
    const doc = await DocumentApi.read(path);
    if (doc === null) return this.no('floor-no-draft', { name });
    if (doc.getKind() !== LAW_KIND) return this.no('floor-not-a-draft', { name });
    // D139: the draft names its body (absent: the default). A `--in` that
    // names that body is fine; one naming another is refused (owner ruling
    // 2026-12-12, D196) — never silently unused.
    const marked = doc.getData().body;
    const body = await this.body(typeof marked === 'string' && marked !== '' ? marked : undefined);
    if (String(inBody ?? '').trim() !== '') {
      const named = await this.body(inBody);
      if (named.getPath() !== body.getPath()) return this.no('floor-draft-other-body', { name, body: body.getName() });
    }
    await this.reconcile(body);
    const refused = await this.admission(body, member, null);
    if (refused !== null) return refused;
    const data = { ...doc.getData() };
    const billOf = data.bill;
    const marker = typeof data.amends === 'string' && data.amends !== '' ? data.amends : null;
    const title = String(typeof data.billTitle === 'string' && data.billTitle !== '' ? data.billTitle : data.title ?? '').trim();
    // The draft's floor markers are not law: the frozen text is the law's alone.
    delete data.bill;
    delete data.amends;
    delete data.billTitle;
    delete data.body;
    const now = this.nowS();
    if (typeof billOf === 'number') {
      const lines = await this.markProvisions(data);
      if (!lines.ok) return lines;
      return this.fileVersion(body, member, billOf, data, now, lines.marks);
    }
    // ⭐⭐ D215 (floor audit #2, #3): the draft is the author's to edit, so
    // nothing on it is trusted — the law it amends is found again, and the
    // target is the body's to say.
    const target = await this.targetOf(body, marker, name);
    if (!target.ok) return target;
    const amendsPath = marker === null ? null : target.path;
    const lines = await this.markProvisions(data);
    if (!lines.ok) return lines;
    return this.inTurn(body, async () => {
      // ⭐ paths W2 (D3): the number is the kept transport's — the one
      // sequencer takes it under `<body>/bills` as the bill is filed.
      const draft: Omit<BillRecord, 'n'> = {
        title,
        target: target.path,
        ...(amendsPath !== null ? { amends: amendsPath } : {}),
        author: member.subject,
        filedAtS: now,
        versions: [{ version: 1, body: data, author: member.subject, filedAtS: now, ...lines.marks }],
        events: [],
        wipedWithAccounts: true,
      };
      const filed = await DocumentApi.fileKept(BILL_KIND, body.getPath(), this.filedBill(draft), { n: 'next' });
      this.written(body);
      const n = filed.n ?? 0;
      const record: BillRecord = { ...draft, n };
      // ⭐ D24: its discussion — the ordered forum lit, under the law it
      // amends (or the floor), dying with the bill at the nightly reset.
      await SubjectApi.makeFor(await this.subjectPathOf(body, record), {
        title,
        surfaces: { 'ordered-forum': {} },
        wipedWithAccounts: true,
      });
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-filed', { n, title });
    });
  }

  /**
   * ⭐⭐ Where a bill filed from a draft enacts (D215, floor audit #2, #3),
   * asked at filing and never read off the draft: a bill that amends names
   * a `law` under the body's own laws that the author may read — its path
   * found again, so a draft edited to point at a private paper or outside
   * the body's laws is refused as no law; a new law lands at
   * `<laws>/<name>`, refused while a law is already there (it would be
   * overwritten on enactment).
   */
  private async targetOf(
    body: Body,
    amends: string | null,
    name: string,
  ): Promise<{ ok: true; path: string } | (FloorAnswer & { ok: false })> {
    const laws = body.getLawsRoot();
    if (amends === null) {
      const path = `${laws}/${name}`;
      if ((await this.asWorld(() => DocumentApi.read(path))) !== null) return this.no('floor-law-exists', { path });
      return { ok: true, path };
    }
    const path = amends.replace(/\/+$/, '');
    const law =
      path.startsWith(`${laws}/`) && (await AccessApi.mayRead(path)) ? await this.asWorld(() => DocumentApi.read(path)) : null;
    if (law === null || law.getKind() !== LAW_KIND) return this.no('floor-no-such-law', { law: amends });
    return { ok: true, path };
  }

  /** See {@link FloorApi.second}. */
  @CallSecurity(FloorApiCallers)
  public async second(which: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    await this.reconcile(body);
    return this.inTurn(body, async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const state = this.stateOf(body, bill);
      if (state.stage === 'lapsed') return this.no('floor-bill-lapsed', { n: bill.n });
      if (state.pending === null) {
        return state.onFloor !== null && this.isOnFloor(state)
          ? this.no('floor-already-on-floor', { n: bill.n })
          : this.no('floor-not-on-floor', { n: bill.n });
      }
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
      // ⭐ D17: never the author's own account (any of its characters) …
      const authorId = state.pending.author.split('/').pop() ?? '';
      if (member.playerIds.includes(authorId)) return this.no('floor-own-second', {});
      // … and some weight in some house of the body (Questions 1: against
      // alts; D140 — a stock's house by standing, a holder's by its roll).
      if (!(await this.weighsSomewhere(body, member))) return this.no('floor-second-no-standing', {});
      const version = state.pending.version;
      const vote = await VoteApi.askOwned({
        question: `Bill ${bill.n}, version ${version}: ${bill.title}`,
        answers: ['support', 'oppose'],
        // ⭐ paths G4: a bill's vote is kept under the bill, one per version.
        where: { under: body.billPath(bill.n), as: { folder: 'votes', n: version } },
        secrecy: 'public',
        counting: 'standing',
        electorate: body.electorate(),
        wipedWithAccounts: true,
      });
      // ⭐ D37: the bill keeps the methods it opened under — each house's, as its law reads now.
      const methods = Object.fromEntries(this.floorOf(body).methods);
      const event: SecondedEvent = { kind: 'seconded', version, by: member.subject, atS: this.nowS(), vote, methods };
      // ⭐ N3, D7: the old version leaves the floor when the new one is
      // seconded — its vote ends, and no position carries.
      if (state.onFloor !== null) await VoteApi.closeOwned(state.onFloor.second.vote);
      await this.append(body, bill, [event]);
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-seconded', { n: bill.n });
    });
  }

  /** See {@link FloorApi.hold}. */
  @CallSecurity(FloorApiCallers)
  public async hold(which: string, side: 'support' | 'oppose', inBody?: string): Promise<FloorAnswer> {
    if (side !== 'support' && side !== 'oppose') throw new Error(`FloorApi.hold: '${String(side)}' is not a side`);
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    await this.reconcile(body);
    const onFloor = await this.onFloorTyped(body, which);
    if (onFloor.kind === 'refused') return onFloor.answer;
    const outside = await this.admission(body, member, null);
    if (outside !== null) return outside;
    const answer = side === 'support' ? 1 : 2;
    const held = (await VoteApi.positionsOf(onFloor.vote)).find((p) => p.subject === member.subject);
    // ⭐ D38, the Votes Act 4.3: holding a position again ends the recusal
    // — a position is held in every house at once, so in every house it
    // names; the same answer again included.
    const recused = await this.isRecused(body, onFloor.n, member.subject);
    if (held?.answer === answer && !recused) {
      return this.no(side === 'support' ? 'floor-already-support' : 'floor-already-oppose', { n: onFloor.n });
    }
    if (held?.answer !== answer) {
      const refused = await VoteApi.cast(onFloor.vote, answer);
      if (refused !== null) return this.no(refused.reason, refused.facts);
    }
    if (recused) await this.endRecusal(body, onFloor.n, member.subject);
    this.written(body);
    this.arm(body, await this.nextDeadline(body));
    return this.yes(side === 'support' ? 'floor-supported' : 'floor-opposed', { n: onFloor.n });
  }

  /** See {@link FloorApi.drop}. */
  @CallSecurity(FloorApiCallers)
  public async drop(which: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    await this.reconcile(body);
    const onFloor = await this.onFloorTyped(body, which);
    if (onFloor.kind === 'refused') return onFloor.answer;
    const refused = await this.admission(body, member, null);
    if (refused !== null) return refused;
    // ⭐ The Votes Act 4.3: only holding a position again in a house ends a
    // recusal there — dropping one holds none, so a recusal stands (W10-5).
    const dropped = await VoteApi.drop(onFloor.vote);
    if (!dropped) return this.no('floor-no-position', { n: onFloor.n });
    this.written(body);
    this.arm(body, await this.nextDeadline(body));
    return this.yes('floor-dropped', { n: onFloor.n });
  }

  /** See {@link FloorApi.amend}. */
  @CallSecurity(FloorApiCallers)
  public async amend(which: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    await this.reconcile(body);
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
      // D139: the draft names its body, so `file` files it there.
      ...(body.getPath() !== DEFAULT_BODY ? { body: body.getPath() } : {}),
    });
    return this.yes('floor-amended', { path, name, n: bill.n });
  }

  /** See {@link FloorApi.sign}. */
  @CallSecurity(FloorApiCallers)
  public async sign(which: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    const executive = await this.executiveOf(body);
    if (executive === null) return this.no('floor-no-executive', { body: body.getName() });
    if (!(await CompactApi.holdsOffice(member.body, executive.office))) return this.no('floor-sign-not-pm', { executive: executive.name });
    await this.reconcile(body);
    return this.inTurn(body, async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const now = this.nowS();
      const state = this.stateOf(body, bill);
      const awaits = this.awaitsPrimeMinister(bill, state, executive.name, this.windows(body), now);
      if (!awaits.ok) return awaits;
      const event: EnactedEvent = { kind: 'enacted', version: awaits.version, atS: now, how: 'signed', by: member.subject };
      await this.append(body, bill, [event]);
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-signed', { n: bill.n });
    });
  }

  /** See {@link FloorApi.veto}. */
  @CallSecurity(FloorApiCallers)
  public async veto(which: string, reason: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    const executive = await this.executiveOf(body);
    if (executive === null) return this.no('floor-no-executive', { body: body.getName() });
    if (!(await CompactApi.holdsOffice(member.body, executive.office))) return this.no('floor-veto-not-pm', { executive: executive.name });
    const why = String(reason ?? '').trim();
    if (why === '') return this.no('floor-veto-no-reason', {});
    await this.reconcile(body);
    return this.inTurn(body, async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(this.nowS(), this.windows(body));
      // ⭐ G8: ever, on any version — including before they were Prime
      // Minister; a dropped position is still one taken.
      if (member.accountKey !== null && (await VoteApi.everCast(ledger.votes(), member.accountKey))) {
        return this.no('floor-veto-position', { n: bill.n });
      }
      const now = this.nowS();
      const awaits = this.awaitsPrimeMinister(bill, state, executive.name, this.windows(body), now);
      if (!awaits.ok) return awaits;
      // ⭐ D40 (delegation-slate): a delegation that yields a position on the bill is a position taken.
      if (state.onFloor !== null && (await this.followsOn(body, ledger, state.onFloor.second, member.subject))) {
        return this.no('floor-veto-position', { n: bill.n });
      }
      // N2: a veto with every house already certified is overridden at
      // once — the ledger appends that with the veto's own time.
      await this.append(body, bill, [{ kind: 'vetoed', version: awaits.version, atS: now, by: member.subject, reason: why }]);
      await this.reconcileBill(body, await this.billOrThrow(body, bill.n), now, this.windows(body));
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-vetoed', { n: bill.n, houseCount: GrammarApi.inWords(body.getHouses().length) });
    });
  }

  /**
   * ⭐ See {@link FloorApi.recuse} (standing W10, D38; the Votes Act 4.3):
   * a `recused` event on the bill's ledger — the member's ballot counts in
   * neither test and toward no quorum in those houses (all of the body's
   * when none is named), and is listed with their measured stake. No ballot
   * is written, so a recused Prime Minister keeps the veto. Voluntary: the
   * 20 % threshold binds from ratification.
   */
  @CallSecurity(FloorApiCallers)
  public async recuse(which: string, houseWords: readonly string[], inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    const named = this.housesNamed(body, houseWords);
    if (!named.ok) return named;
    for (const h of named.houses) {
      const refused = await this.admission(body, member, h);
      if (refused !== null) return refused;
    }
    await this.reconcile(body);
    return this.inTurn(body, async () => {
      const bill = await this.billTyped(body, which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(this.nowS(), this.windows(body));
      if (state.onFloor === null || !this.isOnFloor(state)) return this.no('floor-not-on-floor', { n: bill.n });
      const already = ledger.recusals().get(member.subject) ?? [];
      const keys = named.houses.map((h) => h.key);
      const houses = body.getHouses().filter((h) => already.includes(h.key) || keys.includes(h.key)).map((h) => h.key);
      await this.append(body, bill, [{ kind: 'recused', by: member.subject, houses, atS: this.nowS() }]);
      this.arm(body, await this.nextDeadline(body));
      const stake = (await this.stakesOn(body, bill, [member.subject]))?.[member.subject];
      // The houses the member still holds a position in (the transcript's second line).
      const held = (await this.positionsFor(body, state.onFloor.second.vote)).some((p) => p.subject === member.subject);
      const kept = held ? body.getHouses().filter((h) => !houses.includes(h.key)) : [];
      return this.yes('floor-recused', {
        n: bill.n,
        houses: this.housesWords(named.houses),
        ...(stake !== undefined ? { stake: Math.round(stake * 100) } : {}),
        ...(kept.length > 0 ? { kept: this.housesWords(kept) } : {}),
      });
    });
  }

  /**
   * ⭐ See {@link FloorApi.delegate} (standing W10, D40; the Votes Act art.
   * 5): from now on, in each house named (all of the body's when none is),
   * on every bill where the member holds no position, their ballot follows
   * the delegate's — a member of that house, named as a line names them.
   * Filed in the body's books inside its floor turn; public (5.4).
   */
  @CallSecurity(FloorApiCallers)
  public async delegate(who: string, houseWords: readonly string[], inBody?: string): Promise<FloorAnswer> {
    // No one named (`bill delegate` alone): the line did not fit the view's shape.
    if (String(who ?? '').trim() === '') return this.no(SHAPE_FALL_THROUGH, {});
    const member = this.member();
    const body = await this.body(inBody);
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    const named = this.housesNamed(body, houseWords);
    if (!named.ok) return named;
    for (const h of named.houses) {
      const refused = await this.admission(body, member, h);
      if (refused !== null) return refused;
    }
    if (member.accountKey === null) return this.no('floor-not-compact', {});
    await this.reconcile(body);
    // The delegate: a member of a house named, by name — never the member's own account.
    const candidates = new Map<string, RollMember>();
    for (const h of named.houses) {
      for (const m of await this.rollFor(body, h)) if (m.accountKey !== member.accountKey) candidates.set(m.accountKey, m);
    }
    const entries = await Promise.all(
      [...candidates.values()].map(async (m) => {
        const name = await this.nameOf(m.subject);
        return { value: m, keywords: [name], title: name };
      }),
    );
    const found = GrammarApi.nameAmong(String(who ?? '').trim(), entries);
    if (found.kind !== 'one') return this.no('floor-no-such-delegate', { name: String(who ?? '').trim(), houses: this.housesWords(named.houses) });
    const to = found.one;
    const accountKey = member.accountKey;
    return this.inTurn(body, async () => {
      const record = (await this.delegationRecord(body)) ?? { n: 1, events: [], wipedWithAccounts: true as const };
      const atS = this.nowS();
      const events: DelegationEvent[] = named.houses.map((h): DelegationEvent => ({ kind: 'delegated', from: accountKey, to: to.accountKey, house: h.key, atS }));
      // paths W2 (D3): the body's one delegation ledger, kept at `<body>/delegations/1`.
      await DocumentApi.fileKept(DELEGATION_KIND, body.getPath(), { ...record, events: [...record.events, ...events] } as unknown as Record<string, unknown>, {
        n: 1,
      });
      this.written(body);
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-delegated', { houses: this.housesWords(named.houses), name: await this.nameOf(to.subject) });
    });
  }

  /**
   * ⭐ See {@link FloorApi.undelegate} (owner, 2026-12-17; the Votes Act
   * art. 5): end the member's delegation in each house named — every house
   * they follow someone in, when none is — a `cleared` event per house, in
   * the body's turn. The houses cleared, in the body's order; none when
   * they followed nobody there.
   */
  @CallSecurity(FloorApiCallers)
  public async undelegate(houseWords: readonly string[], inBody?: string): Promise<FloorDelegationsCleared> {
    const member = this.member();
    const body = await this.body(inBody);
    const named = this.housesNamed(body, houseWords);
    if (!named.ok) return named;
    if (member.accountKey === null) return this.no('floor-not-compact', {});
    const accountKey = member.accountKey;
    return this.inTurn(body, async (): Promise<FloorDelegationsCleared> => {
      const delegations = await this.delegationsOf(body);
      const houses = named.houses.filter((h) => delegations.of(accountKey, h.key) !== null);
      if (houses.length === 0) return { ok: true, houses: [] };
      const record = (await this.delegationRecord(body)) ?? { n: 1, events: [], wipedWithAccounts: true as const };
      const atS = this.nowS();
      const events: DelegationEvent[] = houses.map((h): DelegationEvent => ({ kind: 'cleared', from: accountKey, house: h.key, atS }));
      // paths W2 (D3): the body's one delegation ledger, kept at `<body>/delegations/1`.
      await DocumentApi.fileKept(DELEGATION_KIND, body.getPath(), { ...record, events: [...record.events, ...events] } as unknown as Record<string, unknown>, {
        n: 1,
      });
      this.written(body);
      this.arm(body, await this.nextDeadline(body));
      return { ok: true, houses: houses.map((h) => h.name) };
    });
  }

  /**
   * ⭐ See {@link FloorApi.delegations} (owner, 2026-12-17): whom the member
   * follows, grouped by delegate with the houses, and who follows them,
   * grouped by house — named through the body's rolls (a member on no
   * house's roll carries nothing and is not named). Public (5.4).
   */
  @CallSecurity(FloorApiCallers)
  public async delegations(inBody?: string): Promise<FloorDelegations | Refusal> {
    const member = this.member();
    const body = await this.body(inBody);
    if (member.accountKey === null) return new Refusal('floor-not-compact', {});
    await this.reconcile(body);
    const subjects = new Map<string, string>();
    for (const h of body.getHouses()) for (const m of await this.rollFor(body, h)) subjects.set(m.accountKey, m.subject);
    const delegations = await this.delegationsOf(body);
    const follow = new Map<string, House[]>();
    const following: FloorDelegations['following'] = [];
    for (const h of body.getHouses()) {
      const mine = delegations.of(member.accountKey, h.key);
      const to = mine !== null ? subjects.get(mine.to) : undefined;
      if (to !== undefined) follow.set(to, [...(follow.get(to) ?? []), h]);
      const names: string[] = [];
      for (const r of delegations.rows(h.key)) {
        const from = r.to === member.accountKey ? subjects.get(r.from) : undefined;
        if (from !== undefined) names.push(await this.nameOf(from));
      }
      if (names.length > 0) following.push({ house: h.name, names });
    }
    const followed = await Promise.all([...follow].map(async ([to, houses]) => ({ name: await this.nameOf(to), houses: this.housesWords(houses) })));
    return { follow: followed, following };
  }

  /** See {@link FloorApi.certify}. */
  @CallSecurity(FloorApiCallers)
  public async certify(which: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    const house = await this.speakersHouse(body, member);
    if (house === null) return this.no('floor-certify-not-speaker', { seat: this.seatTitle(body) });
    await this.reconcile(body);
    return this.inTurn(body, async () => {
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
      const counting = await this.countingOf(body, ledger, state.onFloor.second);
      const count = await this.countOf(body, state.onFloor.second.vote, house, this.rule(body), counting);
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
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-certified-early', facts);
    });
  }

  /** See {@link FloorApi.holdCount}. */
  @CallSecurity(FloorApiCallers)
  public async holdCount(which: string, reason: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    const house = await this.speakersHouse(body, member);
    if (house === null) return this.no('floor-hold-not-speaker', { seat: this.seatTitle(body) });
    const why = String(reason ?? '').trim();
    if (why === '') return this.no('floor-hold-no-reason', {});
    await this.reconcile(body);
    return this.inTurn(body, async () => {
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
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-count-held', { ...facts, reason: why });
    });
  }

  /** See {@link FloorApi.releaseCount}. */
  @CallSecurity(FloorApiCallers)
  public async releaseCount(which: string, inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    const house = await this.speakersHouse(body, member);
    if (house === null) return this.no('floor-release-not-speaker', { seat: this.seatTitle(body) });
    await this.reconcile(body);
    return this.inTurn(body, async () => {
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
      this.arm(body, await this.nextDeadline(body));
      return this.yes('floor-count-released', { houseName: house.name, n: bill.n });
    });
  }

  /* ─────────────────────────── elections (D30) ─────────────────────────── */

  /** See {@link FloorApi.elections}: every Speaker seat, in the houses' order. */
  @CallSecurity(FloorApiCallers)
  public async elections(inBody?: string): Promise<ElectionView[] | Refusal> {
    const body = await this.body(inBody);
    const denied = await this.readRefusal(body);
    if (denied !== null) return denied;
    await this.reconcile(body);
    const out: ElectionView[] = [];
    for (const h of body.getHouses()) out.push(await this.electionOf(body, h));
    return out;
  }

  /** See {@link FloorApi.election}. */
  @CallSecurity(FloorApiCallers)
  public async election(word: string, inBody?: string): Promise<ElectionView | Refusal> {
    const body = await this.body(inBody);
    const denied = await this.readRefusal(body);
    if (denied !== null) return denied;
    const house = body.houseNamed(word);
    if (house === null) return new Refusal('floor-no-such-house', this.noSuchHouse(body, word));
    await this.reconcile(body);
    return this.electionOf(body, house);
  }

  /** See {@link FloorApi.calendarOf}. */
  @CallSecurity(FloorApiCallers)
  public async calendarOf(bodyPath?: string): Promise<BodyCalendar | Refusal> {
    const path = String(bodyPath ?? '').trim() || DEFAULT_BODY;
    // A calendar is named by its path (the `--as` rule): a bare word is no body's.
    if (!path.startsWith('/')) return new Refusal('floor-no-such-body', { word: path });
    let body: Body;
    try {
      body = await this.body(path);
    } catch (err) {
      if (err instanceof Refusal) return err;
      throw err;
    }
    // ⭐ No `readRefusal`: a body's calendar is public (requirements: anyone
    // may follow any body's calendar) — what leaves is seat names and dates.
    await this.reconcile(body);
    const windows = this.windows(body);
    const rows: BodyCalendarRow[] = [];
    for (const house of body.getHouses()) {
      if (await this.seatHeld(body, house)) continue;
      const label = await this.seatNameOf(house);
      const record = await this.openElection(body, house);
      const phase: ElectionPhase | null = record !== null ? new ElectionLedger(record).phase(windows.certifyWindowS) : null;
      if (phase !== null && phase.kind === 'voting') {
        rows.push({
          house: house.key,
          label,
          phase: 'vote',
          openedAtMs: phase.closedAtS * 1000,
          closesAtMs: phase.closesAtS * 1000,
          entry: `${label} — the vote closes`,
        });
      } else if (phase === null || phase.kind === 'nominations') {
        rows.push({ house: house.key, label, phase: 'nominations' });
      }
    }
    const undated = this.undatedWords(body, rows);
    return { path: body.getPath(), name: body.getCalendarName(), rows, ...(undated !== null ? { undated } : {}) };
  }

  /**
   * ⭐ The one undated sentence for a body's seats whose nominations are
   * open (front-page G5, the owner's words): every house vacant and undated
   * → *Elections for the Speakers of all three houses. Every seat is
   * vacant.*; two or more → *Elections for the Speakers of the Labor and
   * Consumer Houses.*; one → *Election for the Speaker of the Consumer
   * House.*; none → null. A house is named by its `short`, its seat by its
   * title.
   */
  private undatedWords(body: Body, rows: readonly BodyCalendarRow[]): string | null {
    const houses = body.getHouses();
    const open = houses.filter((h) => rows.some((r) => r.house === h.key && r.phase === 'nominations'));
    const first = open[0];
    if (first === undefined) return null;
    const title = first.seat.title;
    if (open.length === 1) return `Election for the ${title} of the ${first.short} House.`;
    const titles = GrammarApi.pluralWord(title);
    if (open.length === houses.length) {
      return `Elections for the ${titles} of all ${GrammarApi.inWords(houses.length)} houses. Every seat is vacant.`;
    }
    return `Elections for the ${titles} of the ${GrammarApi.joinList(open.map((h) => h.short))} Houses.`;
  }

  /** See {@link FloorApi.stand}. */
  @CallSecurity(FloorApiCallers)
  public async stand(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    const named = this.houseAndRest(body, words, 1);
    if (!named.ok) return named;
    const house = named.house;
    const refused = await this.admission(body, member, house);
    if (refused !== null) return refused;
    await this.reconcile(body);
    const said = String(named.rest[0] ?? '').trim();
    return this.inTurn(body, async () => {
      if (await this.seatHeld(body, house)) return this.no('floor-election-seat-held', {});
      const record = await this.openOrNewElection(body, house);
      const refused = new ElectionLedger(record).standRefusal(member.subject, said);
      if (refused !== null) return this.refusedBy(refused);
      await this.appendElection(body, record, [{ kind: 'stood', subject: member.subject, statement: said, atS: this.nowS() }]);
      return this.yes('floor-election-stood', { seatName: await this.seatNameOf(house) });
    });
  }

  /** See {@link FloorApi.withdraw}. */
  @CallSecurity(FloorApiCallers)
  public async withdraw(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    const named = this.houseAndRest(body, words, 0);
    if (!named.ok) return named;
    const house = named.house;
    await this.reconcile(body);
    return this.inTurn(body, async () => {
      const record = (await this.seatHeld(body, house)) ? null : await this.openElection(body, house);
      if (record === null) return this.no('floor-election-not-standing', {});
      const refused = new ElectionLedger(record).withdrawRefusal(member.subject);
      if (refused !== null) return this.refusedBy(refused);
      await this.appendElection(body, record, [{ kind: 'withdrew', subject: member.subject, atS: this.nowS() }]);
      return this.yes('floor-election-withdrew', { seatName: await this.seatNameOf(house) });
    });
  }

  /** See {@link FloorApi.closing}. */
  @CallSecurity(FloorApiCallers)
  public async closing(words: readonly string[], side: 'close' | 'keep' | 'drop', inBody?: string): Promise<FloorAnswer> {
    if (side !== 'close' && side !== 'keep' && side !== 'drop') throw new Error(`FloorApi.closing: '${String(side)}' is not a side`);
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    const named = this.houseAndRest(body, words, 0);
    if (!named.ok) return named;
    const house = named.house;
    const refused = await this.admission(body, member, house);
    if (refused !== null) return refused;
    await this.reconcile(body);
    const seatName = await this.seatNameOf(house);
    const answer = await this.inTurn(body, async (): Promise<FloorAnswer> => {
      if (await this.seatHeld(body, house)) return this.no('floor-election-seat-held', {});
      const record = side === 'drop' ? await this.openElection(body, house) : await this.openOrNewElection(body, house);
      if (record === null) return this.no('floor-election-no-closing-position', {});
      const ledger = new ElectionLedger(record);
      const refused = ledger.closingRefusal();
      if (refused !== null) return this.refusedBy(refused);
      let vote = ledger.closingVote();
      if (side === 'drop') {
        if (vote === null || !(await VoteApi.drop(vote))) return this.no('floor-election-no-closing-position', {});
        this.written(body);
        return this.yes('floor-election-closing-dropped', { house: house.short });
      }
      const choice = side === 'close' ? 1 : 2;
      if (vote === null) {
        // ⭐ E1: the closing count is a bill's — public, by standing, the
        // Compact characters' — opened by the first position of this round.
        vote = await VoteApi.askOwned({
          question: `Close nominations for ${seatName}`,
          answers: ['close', 'keep'],
          // ⭐ paths G4 (D26): under the election — `closing`, then `closing-<k>` for a later round.
          where: {
            under: body.electionPath(house.key, record.n),
            as: { leaf: this.voteLeaf('closing', record.events.filter((e) => e.kind === 'closing-opened').length + 1) },
          },
          secrecy: 'public',
          counting: 'standing',
          electorate: body.electorate(),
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
      this.written(body);
      return side === 'close' ? this.yes('floor-election-close', { seatName }) : this.yes('floor-election-keep', { house: house.short });
    });
    this.arm(body, await this.nextDeadline(body));
    return answer;
  }

  /** See {@link FloorApi.ballot}. */
  @CallSecurity(FloorApiCallers)
  public async ballot(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // D128: a body whose roll is its holder's asks it first, at every act.
    if (body.gatesDrafting()) {
      const refused = await this.admission(body, member, null);
      if (refused !== null) return refused;
    }
    const named = this.houseAndRest(body, words, Infinity);
    if (!named.ok) return named;
    const house = named.house;
    const names = named.rest.map((n) => String(n ?? '').trim()).filter((n) => n !== '');
    // A ballot ranks at least one name — with none, the line did not fit
    // (the parser's own answer when it required them; D138).
    if (names.length === 0) return this.no(SHAPE_FALL_THROUGH, {});
    const refused = await this.admission(body, member, house);
    if (refused !== null) return refused;
    await this.reconcile(body);
    return this.inTurn(body, async () => {
      const record = (await this.seatHeld(body, house)) ? null : await this.openElection(body, house);
      if (record === null) {
        return (await this.seatHeld(body, house)) ? this.no('floor-vote-not-open', {}) : this.no('floor-election-vote-nominations-open', {});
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
      for (const typed of names) {
        const found = GrammarApi.nameAmong(typed, among);
        if (found.kind !== 'one') return this.no('floor-election-not-candidate', { name: typed });
        if (ranking.includes(found.one.answer)) return this.no('floor-election-ranked-twice', { name: found.one.name });
        ranking.push(found.one.answer);
        ranked.push(found.one.name);
      }
      const castRefused = await VoteApi.cast(phase.vote, ranking);
      if (castRefused !== null) return this.no(castRefused.reason, castRefused.facts);
      // ⭐ The voter's own screen reads their ballot back (D114): poked for
      // THEIR body alone — a secret ballot changes no public read.
      SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, member.body);
      return this.yes('floor-election-ballot', { names: ranked, until: this.whenFact(phase.closesAtS) });
    });
  }

  /** See {@link FloorApi.attest}. */
  @CallSecurity(FloorApiCallers)
  public async attest(words: readonly string[], inBody?: string): Promise<FloorAnswer> {
    const member = this.member();
    const body = await this.body(inBody);
    // A body that declares no attester: nobody attests its elections (owner, 2026-12-12).
    const attester = await this.attesterOf(body);
    if (attester === null) return this.no('floor-election-not-attested', { body: body.getName() });
    const named = this.houseAndRest(body, words, 0);
    if (!named.ok) return named;
    const house = named.house;
    await this.reconcile(body);
    return this.inTurn(body, async () => {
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
    if (await this.seatHeld(body, house)) return null;
    for (let step = 0; step < 16; step++) {
      const record = await this.openElection(body, house);
      if (record === null) return null;
      const ledger = new ElectionLedger(record);
      const windows = this.windows(body);
      const due = ledger.due(now, windows.certifyWindowS, await this.closingCountOf(body, house, ledger), this.notBefore(body, record.events));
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
      // ⭐ paths G4 (D26): the election's vote under it — `vote`, then `vote-<k>` for a runoff or a reopening.
      where: { under: body.electionPath(house.key, record.n), as: { leaf: this.voteLeaf('vote', k) } },
      secrecy: 'secret-changeable',
      method: 'ranked',
      counting: 'standing',
      weighs: this.rollRef(body, house),
      electorate: body.electorate(),
      closesAtS,
      wipedWithAccounts: true,
    });
    await this.appendElection(body, record, [{ kind, vote, atS, closesAtS, candidates: [...candidates] }]);
  }

  /** An election's `k`-th vote of one sort, as kept under it: `vote`, `vote-2`, … (paths D26). */
  private voteLeaf(sort: 'vote' | 'closing', k: number): string {
    return k <= 1 ? sort : `${sort}-${k}`;
  }

  /**
   * Count a vote whose window has ended (G5 — `VoteApi` weighs it at its
   * close and keeps only its rounds): the winner seated, a tie run off
   * among the tied, nobody voting reopens nominations.
   */
  private async countVote(body: Body, house: House, record: ElectionRecord, vote: string, atS: number): Promise<void> {
    const result = await VoteApi.rankedResult(vote);
    if (result === null) throw new Error(`FloorLogic: vote ${vote} is still open past its close`);
    const opening = new ElectionLedger(record).opening(vote);
    if (opening === null) throw new Error(`FloorLogic: election ${house.key}/${record.n} never opened vote ${vote}`);
    const subjectOf = (answer: number): string => {
      const subject = opening.candidates[answer - 1];
      if (subject === undefined) throw new Error(`FloorLogic: vote ${vote} has no answer ${answer}`);
      return subject;
    };
    // ⭐ Who left while the vote was open is out of a tie too (sweep-2 D214): their
    // account closed, and a runoff with them in it could only elect nobody. One
    // left standing has won it.
    const tiedAll = result.tied.map(subjectOf);
    const stayed = tiedAll.filter((s) => !new ElectionLedger(record).hasLeft(s));
    const winner = result.winner !== null ? subjectOf(result.winner) : stayed.length === 1 ? stayed[0]! : null;
    const tied = winner === null ? stayed : [];
    const counted: ElectionEvent = { kind: 'counted', vote, atS, winner, tied };
    if (winner !== null) {
      const playerId = winner.split('/').filter(Boolean).pop() ?? '';
      // ⭐ Every seat is the body's own, held by this record (paths D9); the
      // Compact asks its one question of the winner — under /compact, are
      // they their account's Compact character? — and announces the seating
      // on the world-wide office bus, its one emitter (D156, P17). A winner
      // it refuses cannot be seated: nominations open again.
      // ⭐ Nor can one who has left the election: their account closed while the
      // vote was open ({@link vacateSeatsOf}), and the seat would be nobody's.
      const seated =
        !new ElectionLedger(record).hasLeft(winner) &&
        (await CompactApi.seatElected(body.getPath(), house.key, playerId, house.name, house.seat.title, await this.seatNameOf(house))).ok;
      const next: ElectionEvent = seated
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
    if (tiedAll.length > 0) {
      await this.appendElection(body, record, [counted, { kind: 'reopened', atS, why: 'winner-ineligible', subject: tiedAll[0]! }]);
      return;
    }
    await this.appendElection(body, record, [
      counted,
      { kind: 'reopened', atS, why: opening.kind === 'runoff-opened' ? 'empty-runoff' : 'empty-vote' },
    ]);
  }

  /** One house's election as `election` shows it. */
  private async electionOf(body: Body, house: House): Promise<ElectionView> {
    const holder = await this.holderOfSeat(body, house);
    const windows = this.windows(body);
    const names = { ...this.namesOf(house), seatName: await this.seatNameOf(house) };
    if (holder !== null) {
      const holderPlayerId = holder.split('/').filter(Boolean).pop() ?? '';
      const decided = await this.decidedElection(body, house);
      const phase = decided !== null ? new ElectionLedger(decided).phase(windows.certifyWindowS) : null;
      const name = (await PlayerApi.storedNameOf(holderPlayerId)) ?? 'somebody no longer on the rolls';
      if (phase === null || phase.kind !== 'seated' || !phase.subject.endsWith(`/${holderPlayerId}`)) {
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
        seated: this.when(phase.atS),
        attested:
          phase.attested !== null ? { by: await this.nameOf(phase.attested.by), at: this.when(phase.attested.atS) } : null,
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
        closed: this.when(phase.closedAtS),
        until: this.when(phase.closesAtS),
        candidates: await this.candidateViews(phase.candidates),
      };
    }
    if (phase.kind !== 'nominations') throw new Error(`FloorLogic: ${house.name}'s open election reads seated`);
    let closing: ClosingFigures | null = null;
    if (phase.closing !== null) {
      const count = await this.countOf(body, phase.closing.vote, house, this.rule(body));
      const share = (w: number): number => (count.total > 0 ? Math.round((w / count.total) * 100) : 0);
      closing = {
        support: share(count.support),
        keep: share(count.oppose),
        quorumMet: count.quorumMet(),
        carries: phase.closing.crossing !== null,
        certifies: phase.closing.crossing !== null ? this.when(phase.closing.crossing.deadlineS) : null,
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
    return vote !== null ? this.countOf(body, vote, house, this.rule(body)) : null;
  }

  /** Is the house's seat filled — by its election or any other way? */
  private async seatHeld(body: Body, house: House): Promise<boolean> {
    return (await this.holderOfSeat(body, house)) !== null;
  }

  /**
   * ⭐ Who holds the house's seat now, by identity path — null while it is
   * vacant (D129). Every seat is the body's own (paths D9): the subject of
   * the latest seating among the house's elections, vacant when there is
   * none or its holder's account has closed since — a Speaker's office answers its holder from here.
   */
  private async holderOfSeat(body: Body, house: House): Promise<string | null> {
    return this.keptSeatHolder(body, house);
  }

  /**
   * ⭐⭐ A seat the body keeps: the subject of the latest `seated` event
   * among the house's elections (D129, D151), off {@link SEATS} — read as the
   * world, with no turn taken and no walk: asked from inside access gates (a body-seat
   * authority), it must never wait on the floor or ask who may read.
   */
  private async keptSeatHolder(body: Body, house: House): Promise<string | null> {
    return (await this.seatRecord(body, house))?.holder ?? null;
  }

  /** Does `who` hold the house's seat — by identity (an elected seat carries no vacancy duties)? */
  private async holdsSeatOf(body: Body, house: House, who: Stuff): Promise<boolean> {
    const id = who.getIdentityPath();
    return id !== null && id === (await this.keptSeatHolder(body, house));
  }

  /** What the house's elections say together — undefined where none was ever filed. */
  private seatRecord(body: Body, house: House): Promise<SeatRecord | undefined> {
    return TrackedApi.settled(FloorLogic.SEATS, body.electionsPath(house.key));
  }

  /** The house's election under way (D30): the latest with no seating — null for none. */
  private async openElection(body: Body, house: House): Promise<ElectionRecord | null> {
    const seat = await this.seatRecord(body, house);
    return seat !== undefined && seat.latest !== seat.decided ? this.electionNumbered(body, house, seat.latest) : null;
  }

  /** The house's latest election that filled its seat — null for none. */
  private async decidedElection(body: Body, house: House): Promise<ElectionRecord | null> {
    const decided = (await this.seatRecord(body, house))?.decided ?? null;
    return decided !== null ? this.electionNumbered(body, house, decided) : null;
  }

  /** The election under way, or a new one filed for the vacancy (made on the first act that needs one: D30). */
  private async openOrNewElection(body: Body, house: House): Promise<ElectionRecord> {
    const open = await this.openElection(body, house);
    if (open !== null) return open;
    // ⭐ paths W2 (D3): numbered per house by the kept transport's sequencer.
    const draft: Omit<ElectionRecord, 'n'> = { house: house.key, events: [], wipedWithAccounts: true };
    const filed = await DocumentApi.fileKept(ELECTION_KIND, body.getPath(), this.filedElection(draft), {
      n: 'next',
      house: body.houseOf(house.key).key,
    });
    this.written(body);
    return { ...draft, n: filed.n ?? 0 };
  }

  private async electionNumbered(body: Body, house: House, n: number): Promise<ElectionRecord> {
    const doc = await this.asWorld(() => DocumentApi.read(body.electionPath(house.key, n)));
    if (doc === null || doc.getKind() !== ELECTION_KIND) throw new Error(`FloorLogic: election ${house.key}/${n} vanished inside its own write turn`);
    return doc.getData() as unknown as ElectionRecord;
  }

  /** File `events` on an election (re-read first, inside the turn), and arm the wake. */
  private async appendElection(body: Body, record: ElectionRecord, events: ElectionEvent[]): Promise<void> {
    const current = await this.electionNumbered(body, body.houseOf(record.house), record.n);
    await this.fileElection(body, { ...current, events: [...current.events, ...events] });
  }

  /** File an election in the body's books (`<body>/elections/<house>/<n>`, D132). */
  private async fileElection(body: Body, record: ElectionRecord): Promise<void> {
    // paths W2: filed again at its number through the kept transport (D3).
    await DocumentApi.fileKept(ELECTION_KIND, body.getPath(), this.filedElection(record), {
      n: record.n,
      house: body.houseOf(record.house).key,
    });
    this.written(body);
  }

  /** An election as filed: its record, and on its card what finds it ({@link ElectionLedger.card}). */
  private filedElection(election: Omit<ElectionRecord, 'n'>): Record<string, unknown> {
    return { ...election, ...new ElectionLedger({ n: 0, ...election }).card() };
  }

  /**
   * The bodies these records are filed in, by path, each once: a bill lies at
   * `<body>/bills/<n>`, an election at `<body>/elections/<house>/<n>`.
   */
  private bodiesOf(records: ReadonlyArray<{ getPath(): string }>): string[] {
    const at = records.map((d) => /^(\/.+)\/(?:bills|elections\/[^/]+)\/\d+$/.exec(d.getPath())?.[1]);
    return [...new Set(at.filter((path): path is string => path !== undefined))].sort();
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
    const out: Mml[] = [];
    // ⭐ Every body's (D134): the author's bills by the card's `author`
    // key, each read against the body two folders above it
    // (`<body>/bills/<n>`), in that body's own turn.
    const byBody = new Map<string, BillRecord[]>();
    for (const doc of await this.asWorld(() => DocumentApi.findByKey(BILL_KIND, 'author', { eq: author }))) {
      const at = /^(\/.+)\/bills\/\d+$/.exec(doc.getPath());
      if (at === null) continue;
      byBody.set(at[1]!, [...(byBody.get(at[1]!) ?? []), doc.getData() as unknown as BillRecord]);
    }
    const playerId = author.split('/').filter(Boolean).pop() ?? '';
    const reader = PlayerApi.findAvatarByPlayerId(playerId);
    for (const [path, bills] of byBody) {
      // ⭐ D218 (floor audit #10): an author off a body's readers is owed nothing of it (kept untold).
      if (reader === undefined || !(await AccessApi.mayReadAs(reader, path))) continue;
      const body = await this.body(path);
      await this.reconcile(body);
      await this.inTurn(body, async () => {
        for (const filed of bills) {
          const bill = (await this.billNumbered(body, filed.n)) ?? filed;
          const ledger = this.ledgerOf(body, bill);
          const told: BillEvent[] = [];
          for (const notice of await this.noticesOf(body, bill)) {
            if (ledger.told(notice.what)) continue;
            const worded = await CommandApi.wordReason(notice.reason, notice.facts);
            if (worded === null) throw new Error(`FloorLogic: the notice row '${notice.reason}' did not word`);
            out.push(worded.line);
            told.push({ kind: 'told', what: notice.what, atS: this.nowS() });
          }
          // An enactment still to be finished stays on the open list ({@link finishEnactment}).
          const unfinished = (bill as { open?: boolean }).open === true && bill.events.some((e) => e.kind === 'enacted');
          if (told.length > 0) await this.refile(body, { ...bill, events: [...bill.events, ...told] }, unfinished);
        }
      });
    }
    return out;
  }

  /* ─────────────────────────── reconcile (D11) ─────────────────────────── */

  /**
   * ⭐ Append what the clock has made due on every bill of the body, then
   * arm its one wake at the next deadline. Runs in the body's write turn.
   */
  private reconcile(body: Body): Promise<void> {
    const floor = this.floorOf(body);
    // ⭐ A reconcile already queued and not yet started is joined, never
    // queued twice (W7): every read reconciles first, and the Govern
    // screen's source reads several scopes at once, so N reads queued
    // behind one act cost one walk of the floor, not N. One that has
    // started is not joined — it may have read the clock before the caller.
    if (floor.queuedReconcile !== null) return floor.queuedReconcile;
    const run = this.inTurn(body, async () => {
      floor.queuedReconcile = null;
      const now = this.nowS();
      const windows = this.windows(body);
      const settings = JSON.stringify([windows, this.rule(body), this.ruleOf(body).seatVoteS]);
      const settled = floor.settled;
      const standing = StandingApi.revision();
      // ⭐ D135: a holder roll moves no standing revision when somebody is
      // admitted — so a body with one re-reads its rolls on every read (one
      // indexed query each) and walks when they changed. A stock-only body
      // reads nothing here.
      const holderRolls = await this.readHolderRolls(body);
      const rolls = this.fingerprintOf(holderRolls);
      if (
        settled !== null &&
        settled.writes === floor.writes &&
        settled.standing === standing &&
        settled.settings === settings &&
        settled.rolls === rolls &&
        (settled.dueS === null || now < settled.dueS)
      ) {
        // D83: a read that finds nothing due is still a reading.
        floor.lastReadingS = now;
        return;
      }
      floor.settled = null;
      const writes = floor.writes;
      await this.readRolls(body, holderRolls);
      let next: number | null = null;
      const soonest = (t: number | null): void => {
        if (t !== null && (next === null || t < next)) next = t;
      };
      for (const bill of await this.openBills(body)) soonest(await this.reconcileBill(body, bill, now, windows));
      for (const house of body.getHouses()) soonest(await this.reconcileElection(body, house, now));
      // D74: the floor's last reading — no crossing is stamped before it.
      floor.lastReadingS = now;
      this.arm(body, next);
      // Settled only by a walk nothing wrote during (its own appends
      // included) and no standing changed during (D108): otherwise the next
      // read walks again, and finds it so.
      if (floor.writes === writes && StandingApi.revision() === standing) {
        floor.settled = { dueS: next, writes, standing, settings, rolls };
      }
    });
    floor.queuedReconcile = run;
    return run;
  }

  /** One bill's due events appended and acted on; the next moment it falls due. */
  private async reconcileBill(body: Body, bill: BillRecord, now: number, windows: FloorWindows): Promise<number | null> {
    const ledger = this.ledgerOf(body, bill);
    const state = ledger.stateAt(now, windows);
    // ⭐ Enacted, and still on the open list: its law was never seen to land.
    if (state.enacted !== null) return this.finishEnactment(body, bill, now);
    if (bill.events.some((e) => e.kind === 'lapsed')) return null;
    const counts =
      state.onFloor !== null ? await this.countsOf(body, state.onFloor.second.vote, await this.countingOf(body, ledger, state.onFloor.second)) : null;
    const due = ledger.due(now, windows, counts, this.notBefore(body, bill.events));
    if (due.events.length > 0) await this.append(body, bill, due.events);
    return due.nextS;
  }

  /**
   * ⭐⭐ The rest of an enactment the server stopped in the middle of (sweep-2
   * D214): the bill says enacted, and the law, the vote's close, the crawl and
   * the author's notice may not have followed. Each is done again as if for the
   * first time — but the law, which is written once ({@link writeLaw}) — and
   * the bill then leaves the open list, so it is done once. One that fails is
   * said aloud and tried again; it holds up nothing else before the body.
   */
  private async finishEnactment(body: Body, bill: BillRecord, now: number): Promise<number | null> {
    const enacted = bill.events.filter((e): e is EnactedEvent => e.kind === 'enacted').at(-1);
    if (enacted === undefined) throw new Error(`FloorLogic: bill ${bill.n} of ${body.getPath()} reads enacted with no enactment`);
    try {
      await this.assertEnactable(body, bill);
      await this.entail(body, bill, [enacted]);
      return null;
    } catch (err) {
      console.error(`FloorLogic: bill ${bill.n} of ${body.getPath()} is enacted and its law could not be written; it is tried again`, err);
      void DiagnosticApi.record({
        path: body.billPath(bill.n),
        channel: 'content-error',
        severity: 'error',
        message: `the bill is enacted and its law could not be written: ${err instanceof Error ? err.message : String(err)}`,
      }).catch(() => undefined);
      return now + ENACTMENT_RETRY_S;
    }
  }

  /** The next deadline across the floor, without appending — for the wake after an act. */
  private async nextDeadline(body: Body): Promise<number | null> {
    const now = this.nowS();
    const windows = this.windows(body);
    let next: number | null = null;
    const soonest = (t: number | null): void => {
      if (t !== null && (next === null || t < next)) next = t;
    };
    for (const bill of await this.openBills(body)) {
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(now, windows);
      if (state.enacted !== null || bill.events.some((e) => e.kind === 'lapsed')) continue;
      const counts =
        state.onFloor !== null ? await this.countsOf(body, state.onFloor.second.vote, await this.countingOf(body, ledger, state.onFloor.second)) : null;
      soonest(ledger.due(now, windows, counts, this.notBefore(body, bill.events)).nextS);
    }
    for (const house of body.getHouses()) {
      const record = await this.openElection(body, house);
      if (record === null) continue;
      const ledger = new ElectionLedger(record);
      const due = ledger.due(now, windows.certifyWindowS, await this.closingCountOf(body, house, ledger), this.notBefore(body, record.events));
      soonest(due.action !== null ? now : due.nextS);
    }
    return next;
  }

  /**
   * ⭐ D74: the earliest moment a crossing may be stamped on a record — the
   * body's last reading in this process, or, after a restart, the record's
   * newest event (each was appended at a reading).
   */
  private notBefore(body: Body, events: ReadonlyArray<{ atS: number }>): number {
    const newest = events.reduce((top, e) => Math.max(top, e.atS), Number.NEGATIVE_INFINITY);
    return Math.max(this.floorOf(body).lastReadingS ?? Number.NEGATIVE_INFINITY, newest);
  }

  /** D135: each holder-roll house's roll, read now — none for a body whose every house is a stock's. */
  private async readHolderRolls(body: Body): Promise<Map<string, readonly RollMember[]>> {
    const out = new Map<string, readonly RollMember[]>();
    for (const h of body.getHouses()) {
      if (h.roll.kind !== 'stock') out.set(h.key, await VoteApi.rollOf(this.rollRef(body, h)));
    }
    return out;
  }

  /** D135: the holder rolls as one string — each house's members, sorted, joined. */
  private fingerprintOf(rolls: ReadonlyMap<string, readonly RollMember[]>): string {
    return [...rolls.entries()].map(([key, roll]) => `${key}:${roll.map((m) => m.subject).sort().join(',')}`).join(';');
  }

  /** D102: every house's roll, read afresh for a walk — all at once (the holder rolls as just read). */
  private async readRolls(body: Body, holderRolls: ReadonlyMap<string, readonly RollMember[]>): Promise<void> {
    const floor = this.floorOf(body);
    const read = await Promise.all(
      body.getHouses().map(async (h) => [h.key, holderRolls.get(h.key) ?? (await VoteApi.rollOf(this.rollRef(body, h)))] as const),
    );
    floor.rolls = new Map(read);
    floor.positions.clear();
    this.names.clear();
  }

  /** A house's roll as this walk read it (D102); read now only if no walk has. */
  private async rollFor(body: Body, house: House): Promise<readonly RollMember[]> {
    const floor = this.floorOf(body);
    const kept = floor.rolls.get(house.key);
    if (kept !== undefined) return kept;
    const roll = await VoteApi.rollOf(this.rollRef(body, house));
    floor.rolls.set(house.key, roll);
    return roll;
  }

  /**
   * ⭐ A house's roll as the vote substrate reads it (D125): a stock's by
   * its stock; a seat's or a group's as bound from the body path's title
   * when the body was read ({@link bindTitle}) — absent is a defect.
   */
  private rollRef(body: Body, house: House): RollRef {
    if (house.roll.kind === 'stock') {
      // ⭐ D35: how a member weighs follows from the method the house cites — by head, one each.
      const method = this.floorOf(body).methods.get(house.key);
      if (method === undefined) throw new Error(`FloorLogic: ${body.getPath()}'s ${house.key} method was never bound from its law`);
      return { source: { kind: 'stock', stock: house.roll.stock }, weighs: method.kind === 'heads' ? 'heads' : 'standing' };
    }
    const ref = this.floorOf(body).refs.get(house.key);
    if (ref === undefined) throw new Error(`FloorLogic: ${body.getPath()}'s ${house.key} roll was never bound to its holder`);
    return ref;
  }

  /**
   * One house's count of `vote` now (D102): the vote's positions and the
   * house's roll as this walk read them, counted at this moment — the
   * count `VoteApi.houseCount` makes, with nothing read twice.
   */
  private async countOf(body: Body, vote: string, house: House, rule: HouseRuleShares, counting?: BillCounting): Promise<HouseCount> {
    return (await this.tally(body, vote, house, rule, counting)).count;
  }

  /**
   * ⭐⭐ One house's count of a bill's vote by its method (standing W10,
   * D36–D40): a recused member's ballot left out (4.3); on a stamped bill,
   * each silent member's ballot following their delegate's, the cap scaling
   * a delegate's carried standing evenly (art. 5); the double majority's
   * head test (4.1). Without `counting` (a closing count, an election) the
   * plain count by standing — an election never follows a delegation (5.4).
   */
  private async tally(body: Body, vote: string, house: House, rule: HouseRuleShares, counting?: BillCounting): Promise<HouseTally> {
    const [positions, roll] = await Promise.all([this.positionsFor(body, vote), this.rollFor(body, house)]);
    const method = counting?.methods?.[house.key] ?? null;
    const full: HouseRule = {
      ...rule,
      atS: this.nowS(),
      ...(method !== null ? { method: { kind: method.kind, headFloor: method.headFloor } } : {}),
    };
    if (counting === undefined) return { count: new HouseCount(positions, roll, full), carried: [], uncounted: 0 };
    const recused = new Set<string>();
    for (const [by, houses] of counting.recused) if (houses.includes(house.key)) recused.add(by);
    let ballots: HouseBallot[] = positions.filter((p) => !recused.has(p.subject));
    let carried: CarriedDelegations[] = [];
    let uncounted = 0;
    // D37: a bill seconded before the stamp counts with no delegation.
    if (method !== null) {
      const resolved = counting.delegations.resolve(house.key, positions, recused, roll, method.delegationCap);
      ballots = resolved.ballots;
      carried = resolved.carried;
      uncounted = resolved.uncounted;
    }
    const count = method?.kind === 'double-majority' ? this.doubleMajority(ballots, roll, full) : new HouseCount(ballots, roll, full);
    return { count, carried, uncounted };
  }

  /**
   * ⭐ The double majority (the Votes Act 4.1, bound): a house passes a
   * measure only when yea outweighs nay by its standing AND outnumbers it
   * by head — the count a house citing 4.1 is counted by.
   */
  @law(LawClause.DoubleMajority)
  private doubleMajority(ballots: readonly HouseBallot[], roll: readonly RollMember[], rule: HouseRule): HouseCount {
    if (rule.method?.kind !== 'double-majority') throw new Error('FloorLogic: a double-majority count needs the double majority');
    return new HouseCount(ballots, roll, rule);
  }

  /**
   * What a bill's count reads beside its ballots (D37–D40): the methods
   * stamped at the second of the version on the floor, the recusals on the
   * bill, the body's delegations.
   */
  private async countingOf(body: Body, ledger: BillLedger, second: SecondedEvent): Promise<BillCounting> {
    return { methods: second.methods ?? null, recused: ledger.recusals(), delegations: await this.delegationsOf(body) };
  }

  /** The body's delegations, read once until the next write (D40) — none filed, none standing. */
  private delegationsOf(body: Body): Promise<Delegations> {
    const floor = this.floorOf(body);
    if (floor.delegations === null) {
      const read = this.delegationRecord(body).then((r) => new Delegations(r?.events ?? []));
      floor.delegations = read;
      read.catch(() => {
        if (floor.delegations === read) floor.delegations = null;
      });
    }
    return floor.delegations;
  }

  /** The body's delegation record (`<body>/delegations/1`), or null before anyone delegated. */
  private async delegationRecord(body: Body): Promise<DelegationRecord | null> {
    const doc = await this.asWorld(() => DocumentApi.read(`${body.getPath()}/${DELEGATION_KIND}s/1`));
    if (doc === null || doc.getKind() !== DELEGATION_KIND) return null;
    return doc.getData() as unknown as DelegationRecord;
  }

  /** Who holds which answer on `vote`, as this walk read it (D102) — one read per vote until a write. */
  private positionsFor(body: Body, vote: string): Promise<VotePosition[]> {
    const positions = this.floorOf(body).positions;
    let kept = positions.get(vote);
    if (kept === undefined) {
      kept = VoteApi.positionsOf(vote);
      positions.set(vote, kept);
      // A read that failed is not kept: the next asks again.
      kept.catch(() => positions.delete(vote));
    }
    return kept;
  }

  /**
   * Arm the body's one wake (replacing its last) at the next REAL deadline
   * (front-page D3); it reconciles that body. A hint, never the truth: the
   * first read at or after a deadline acts whether or not the wake fired
   * (a restart, a test world's wall jump). Not the game clock — a paused or
   * jumped world clock must neither delay nor hasten a real deadline.
   */
  private arm(body: Body, nextS: number | null): void {
    const floor = this.floorOf(body);
    if (floor.wake !== null) ScheduleApi.cancel(floor.wake);
    floor.wake = null;
    if (nextS === null) return;
    floor.wake = ScheduleApi.schedule(
      Math.max(0, nextS * 1000 - WorldClockApi.wallNowMs()),
      () => {
        floor.wake = null;
        // A wake that fails is a defect said aloud; the next read reconciles again.
        this.reconcile(body).catch((err: unknown) => console.error(`FloorLogic: ${body.getPath()}'s wake could not reconcile`, err));
      },
      { system: WAKE_SYSTEM },
    );
  }

  /**
   * File `events` on `bill` and do what each entails (D8, D26, D33): the
   * law written for an enactment, the vote closed when the bill leaves the
   * floor, the crawl's line, and the author told — or owed.
   */
  private async append(body: Body, bill: BillRecord, events: BillEvent[]): Promise<BillRecord> {
    // ⭐ D215 (floor audit #2): an enactment is never recorded that cannot land.
    if (events.some((e) => e.kind === 'enacted')) await this.assertEnactable(body, bill);
    const record: BillRecord = { ...bill, events: [...bill.events, ...events] };
    // ⭐ An enactment stays on the open list until all it entails is done
    // (sweep-2 D214): filed off it here, a server that stopped before the law was
    // written left a bill that said enacted, and nothing ever asked again.
    await this.refile(body, record, events.some((e) => e.kind === 'enacted'));
    return this.entail(body, record, events);
  }

  /** Do what each of `events`, already on the record, entails; and say on it what the author was told. */
  private async entail(body: Body, bill: BillRecord, events: readonly BillEvent[]): Promise<BillRecord> {
    let record = bill;
    const told: BillEvent[] = [];
    for (const e of events) {
      if (e.kind === 'enacted') record = await this.writeLaw(body, record, e);
      const notice = await this.consequenceOf(body, record, e);
      // One already told keeps to it: an enactment finished later says nothing twice.
      if (notice !== null && !this.ledgerOf(body, record).told(notice.what) && (await this.tellAuthor(body, record, notice))) {
        told.push({ kind: 'told', what: notice.what, atS: this.nowS() });
      }
    }
    if (told.length > 0) record = { ...record, events: [...record.events, ...told] };
    if (told.length > 0 || events.some((e) => e.kind === 'enacted')) await this.refile(body, record);
    return record;
  }

  /**
   * ⭐ D215 (floor audit #2): the enactment's write is asked of the record
   * after the record says enacted (`DocumentApi.enactLaw` is pinned to a
   * bill whose last word is that), so what it would refuse is asked first:
   * the target under the body's own laws, and nothing there but a law. A
   * bill that fails is a defect said aloud before anything is filed — the
   * filing checked both, so only a hand on the store since can cause it.
   */
  private async assertEnactable(body: Body, bill: BillRecord): Promise<void> {
    const laws = body.getLawsRoot();
    if (!bill.target.startsWith(`${laws}/`)) {
      throw new Error(`FloorLogic: bill ${bill.n} of ${body.getPath()} would enact ${bill.target}, outside its laws (${laws})`);
    }
    const there = await this.asWorld(() => DocumentApi.read(bill.target));
    if (there !== null && there.getKind() !== LAW_KIND) {
      throw new Error(`FloorLogic: bill ${bill.n} of ${body.getPath()} would enact ${bill.target}, which holds a ${there.getKind()}`);
    }
  }

  /**
   * ⭐⭐ An enacted bill's law, written ONCE and the bill told so (sweep-2 D229).
   * A step after it that fails keeps the bill on the open list, and asking only
   * whose law stands there now let its next try put the old text back over what
   * a later bill had enacted.
   */
  private async writeLaw(body: Body, bill: BillRecord, enacted: EnactedEvent): Promise<BillRecord> {
    if (bill.events.some((e) => e.kind === 'written')) return bill;
    if (!(await this.isLawOrOvertaken(body, bill, enacted))) await DocumentApi.enactLaw(body.billPath(bill.n), LAW_KIND);
    const record: BillRecord = { ...bill, events: [...bill.events, { kind: 'written', atS: this.nowS() }] };
    await this.refile(body, record, true);
    return record;
  }

  /** Does the law at the bill's target come from this bill, or from one enacted after it (of one moment, the higher number)? */
  private async isLawOrOvertaken(body: Body, bill: BillRecord, enacted: EnactedEvent): Promise<boolean> {
    const there = await this.asWorld(() => DocumentApi.read(bill.target));
    const by = (there?.getData().enactment as { deliberation?: unknown } | undefined)?.deliberation;
    if (!Array.isArray(by)) return false;
    if (by.includes(body.billPath(bill.n))) return true;
    for (const path of by) {
      const doc = typeof path === 'string' ? await this.asWorld(() => DocumentApi.read(path)) : null;
      if (doc === null || doc.getKind() !== BILL_KIND) continue;
      const other = doc.getData() as unknown as BillRecord;
      const at = other.events.filter((e): e is EnactedEvent => e.kind === 'enacted').at(-1)?.atS ?? Number.NEGATIVE_INFINITY;
      if (at > enacted.atS || (at === enacted.atS && other.n > bill.n)) return true;
    }
    return false;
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
        // ⭐ The law's numbers go live with the law (standing plan D2); a
        // body's own laws project nothing (P29 — the catalogue reads only
        // the Compact's root).
        await AppApi.projectLaw();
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

  /**
   * Tell the bill's author at once, when a body of theirs is in the world —
   * and may still read the body (D218, floor audit #10: an author off a
   * private body's readers hears nothing more of it). True when told.
   */
  private async tellAuthor(body: Body, bill: BillRecord, notice: Notice): Promise<boolean> {
    const author = PlayerApi.connectedAvatarAt(bill.author);
    if (author === null) return false;
    if (!(await AccessApi.mayReadAs(author, body.getPath()))) return false;
    const worded = await CommandApi.wordReason(notice.reason, notice.facts);
    if (worded === null) throw new Error(`FloorLogic: the notice row '${notice.reason}' did not word`);
    MessageApi.scene(author).topic(worded.topic).toSelf(worded.line).send();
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

  /**
   * A version's stamped provision lines by the line the law's paper prints
   * for each (`<id> <text>`, as the diff reads it) → that line as display
   * MML: the id, then the stamped text.
   */
  private markedLines(version: BillVersion): Map<string, string> {
    const out = new Map<string, string>();
    const marked = version.marked ?? {};
    const articles = Array.isArray(version.body.articles) ? (version.body.articles as unknown[]) : [];
    for (const article of articles) {
      const provisions = (article as { provisions?: unknown } | null)?.provisions;
      if (!Array.isArray(provisions)) continue;
      for (const raw of provisions as unknown[]) {
        const p = (raw ?? {}) as Record<string, unknown>;
        const id = String(p.id ?? '');
        const mml = marked[id];
        if (mml === undefined || typeof p.text !== 'string') continue;
        out.set(`${id} ${p.text}`.trim(), `${Mml.escape(`${id} `)}${mml}`);
      }
    }
    return out;
  }

  /**
   * ⭐ A bill's provision lines, stamped as its author files it (owner, after
   * W8/W9): each provision's `text` under the `none` policy — its `[[…]]`
   * links and `@mentions` stamped, nothing else (no heading, no emphasis), so
   * the line diff, which compares the text as typed, stays honest. Kept as
   * `marked` on the version, only for the provisions that named something.
   * An `@name` or `[[…]]` that names two refuses the filing, as it refuses a
   * post. ⚠ A mention in a bill notifies nobody (not ruled — as a release's).
   */
  private async markProvisions(
    data: Record<string, unknown>,
  ): Promise<{ ok: true; marks: { marked?: Record<string, string> } } | (FloorAnswer & { ok: false })> {
    const marked: Record<string, string> = {};
    const articles = Array.isArray(data.articles) ? (data.articles as unknown[]) : [];
    for (const article of articles) {
      const provisions = (article as { provisions?: unknown } | null)?.provisions;
      if (!Array.isArray(provisions)) continue;
      for (const raw of provisions as unknown[]) {
        const p = (raw ?? {}) as Record<string, unknown>;
        const id = String(p.id ?? '');
        const text = typeof p.text === 'string' ? p.text : '';
        if (id === '' || text === '') continue;
        const stamped = await WikiApi.stamp(text, { policy: 'none' });
        if (!stamped.ok) return this.no(stamped.reason, stamped.facts);
        if (stamped.body !== Mml.escape(text)) marked[id] = stamped.body;
      }
    }
    return { ok: true, marks: Object.keys(marked).length > 0 ? { marked } : {} };
  }

  /** `file` for a draft made by `amend`: the bill's next version, beside the one on the floor. */
  private async fileVersion(
    body: Body,
    member: Member,
    n: number,
    text: Record<string, unknown>,
    now: number,
    marks: { marked?: Record<string, string> },
  ): Promise<FloorAnswer> {
    return this.inTurn(body, async () => {
      const bill = await this.billNumbered(body, n);
      if (bill === null) return this.no('floor-no-such-bill', { n: String(n) });
      const state = this.stateOf(body, bill);
      if (state.stage === 'lapsed') return this.no('floor-bill-lapsed', { n });
      if (state.enacted !== null) return this.no('floor-cannot-amend', { n, stage: 'enacted' });
      if (state.onFloor === null) return this.no('floor-not-on-floor', { n });
      const version = bill.versions.length + 1;
      await this.refile(body, {
        ...bill,
        versions: [...bill.versions, { version, body: text, author: member.subject, filedAtS: now, ...marks }],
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

  /**
   * Does the bill await the executive now — passed, unvetoed, its window
   * open? (The refusal if not.) ⭐ D217 (floor audit #7): the window is asked
   * against the clock here, inside the act — a `passed` stage is only what
   * the record has been told, and silence may have enacted it since the
   * last walk.
   */
  private awaitsPrimeMinister(
    bill: BillRecord,
    state: BillState,
    executive: string,
    windows: FloorWindows,
    now: number,
  ): { ok: true; version: number } | FloorAnswer & { ok: false } {
    if (state.stage === 'passed' && state.onFloor !== null) {
      const closesAtS = state.passedAtS !== null ? state.passedAtS + windows.vetoWindowS : null;
      if (closesAtS !== null && now >= closesAtS) {
        return { ok: false, reason: 'floor-window-closed', facts: { n: bill.n, date: this.whenFact(closesAtS) } };
      }
      return { ok: true, version: state.onFloor.version.version };
    }
    if (state.stage === 'enacted-by-silence' && state.enacted !== null) {
      return { ok: false, reason: 'floor-window-closed', facts: { n: bill.n, date: this.whenFact(state.enacted.atS) } };
    }
    return { ok: false, reason: 'floor-nothing-awaits', facts: { executive } };
  }

  /** The bill and its vote on the floor, by the number typed — or the refusal. */
  private async onFloorTyped(
    body: Body,
    which: string,
  ): Promise<{ kind: 'on-the-floor'; n: number; vote: string } | { kind: 'refused'; answer: FloorAnswer }> {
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
    const doc = await this.asWorld(() => DocumentApi.read(body.billPath(n)));
    if (doc === null || doc.getKind() !== BILL_KIND) return null;
    return doc.getData() as unknown as BillRecord;
  }

  /** A bill just filed — re-read; its absence is a defect. */
  private async billOrThrow(body: Body, n: number): Promise<BillRecord> {
    const bill = await this.billNumbered(body, n);
    if (bill === null) throw new Error(`FloorLogic: bill ${n} vanished inside its own write turn`);
    return bill;
  }

  /** The body's bills still before it — neither lapsed nor enacted into law — lowest number first. */
  private async openBills(body: Body): Promise<BillRecord[]> {
    return (await this.asWorld(() => DocumentApi.findByKey(BILL_KIND, 'open', { eq: true, prefix: body.billsPath() })))
      .map((d) => d.getData() as unknown as BillRecord)
      .sort((a, b) => a.n - b.n);
  }

  /**
   * A bill as filed: its record, and on its card whether it is still before the
   * body — `unfinished`, for one enacted whose law is still to be written.
   */
  private filedBill<T extends Omit<BillRecord, 'n'>>(bill: T, unfinished = false): Record<string, unknown> {
    return { ...bill, open: unfinished || !bill.events.some((e) => e.kind === 'enacted' || e.kind === 'lapsed') };
  }

  /** Every bill filed in the body, lowest number first — the docket lists them all. */
  private async allBills(body: Body): Promise<BillRecord[]> {
    const bills = body.billsPath();
    return (await this.asWorld(() => DocumentApi.list(bills)))
      .filter((d) => d.getKind() === BILL_KIND && d.getPath().startsWith(`${bills}/`))
      .map((d) => d.getData() as unknown as BillRecord)
      .sort((a, b) => a.n - b.n);
  }

  /**
   * File a bill in the body's books (`<body>/bills/<n>`, D132) — first, or
   * again when only its growing lists changed (the kind's ledger refuses
   * anything else).
   */
  private async refile(body: Body, bill: BillRecord, unfinished = false): Promise<void> {
    // paths W2: filed again at its number through the kept transport (D3).
    await DocumentApi.fileKept(BILL_KIND, body.getPath(), this.filedBill(bill, unfinished), { n: bill.n });
    this.written(body);
  }

  /**
   * ⭐ The body's floor was written: it is no longer settled (D101 — the
   * next read walks it), and the Govern screen's source is told it may have
   * changed — P17: a method call to its one consumer, no event (floor S16).
   * Called after every filing (an act's, and each reconcile that appended)
   * and every position cast or dropped; a secret ballot moves no deadline
   * and changes no public read, so it calls nothing (it pokes its voter's
   * own screen alone, D114).
   */
  private written(body: Body): void {
    const floor = this.floorOf(body);
    floor.writes += 1;
    floor.positions.clear();
    floor.delegations = null;
    const poke: FloorPoke = { body: body.getPath(), isDefault: body.getPath() === DEFAULT_BODY };
    SubscriptionApi.poke(SUBSCRIPTION_SOURCES.floor, null, poke);
  }

  /**
   * ⭐ D24: a bill's subject — under the law it amends, or the floor; one
   * across its versions. A body with no floor subject (the guild's, G-B9)
   * keeps its bills' discussions at its own path: `<body>/bill-<n>`.
   */
  private async subjectPathOf(body: Body, bill: BillRecord): Promise<string> {
    const floor = body.floorSubject();
    if ((await SubjectApi.subjectAt(floor)) === null) return `${body.getPath()}/bill-${bill.n}`;
    const leaf = bill.amends?.split('/').filter(Boolean).pop();
    return leaf !== undefined ? `${floor}/${leaf}/bill-${bill.n}` : `${floor}/bill-${bill.n}`;
  }

  /**
   * The body's one write turn: `step` runs after every earlier one, re-reading
   * what it writes. One turn for the bills, the elections and the delegations
   * together, whichever kind names it: a crossing moves all three.
   */
  private inTurn<T>(body: Body, step: () => Promise<T>): Promise<T> {
    return DocumentApi.keptTurns(BILL_KIND).run(body.getPath(), step);
  }

  /** The body's floor, made on first use (D134). */
  private floorOf(body: Body): FloorState {
    const path = body.getPath();
    let floor = this.floors.get(path);
    if (floor === undefined) {
      floor = {
        lastReadingS: null,
        queuedReconcile: null,
        writes: 0,
        settled: null,
        rolls: new Map(),
        positions: new Map(),
        refs: new Map(),
        methods: new Map(),
        delegations: null,
        wake: null,
      };
      this.floors.set(path, floor);
    }
    return floor;
  }

  /**
   * ⭐⭐ The floor reads its books as the world (bodies D152): a body's
   * bills, elections and votes may sit under a path only its people read,
   * and the floor's own walk — a wake has no actor — must read them all.
   * Whether the PERSON asking may read is asked once, at each public read's
   * door ({@link readRefusal}); an act asks the roll instead (D128). ⚠ Only
   * the document store's reads go through here: the system frame is not the
   * floor, so a call gated to the floor (`VoteApi`'s) is made outside it —
   * a vote is no path, and its positions are read as the floor itself.
   */
  private asWorld<T>(read: () => Promise<T>): Promise<T> {
    return asFloorWorld(read);
  }

  /* ─────────────────────────── the houses ─────────────────────────── */

  /**
   * Each house's count of the version on the floor now — in the body's
   * order — with its certification, and (standing W10) its method, both
   * tests, who is recused (with their stake, when `bill` is given and it
   * changes what pays someone — D39) and every delegate with whom they
   * carry (D40).
   */
  private async housesOf(
    body: Body,
    second: SecondedEvent,
    ledger: BillLedger,
    windows: FloorWindows,
    bill: BillRecord | null,
  ): Promise<HouseFigures[]> {
    const rule = this.rule(body);
    const out: HouseFigures[] = [];
    const houses = body.getHouses();
    const counting = await this.countingOf(body, ledger, second);
    const tallies = await Promise.all(houses.map((h) => this.tally(body, second.vote, h, rule, counting)));
    const recusedBy = [...counting.recused.keys()];
    const stakes = bill !== null && recusedBy.length > 0 ? await this.stakesOn(body, bill, recusedBy) : null;
    for (const [i, h] of houses.entries()) {
      const { count, carried, uncounted } = tallies[i]!;
      // ⭐ The figures as a line prints them (Questions 2): weights whole,
      // each side's share of the house's total weight a whole percent.
      const share = (w: number): number => (count.total > 0 ? Math.round((w / count.total) * 100) : 0);
      const method = counting.methods?.[h.key] ?? null;
      const recused: HouseFigures['recused'] = [];
      for (const [by, inHouses] of counting.recused) {
        if (!inHouses.includes(h.key)) continue;
        const stake = stakes?.[by];
        recused.push({ name: await this.nameOf(by), stake: stake === undefined ? null : Math.round(stake * 100) });
      }
      const delegates: HouseFigures['delegates'] = [];
      for (const c of carried) {
        delegates.push({
          name: await this.nameOf(c.delegate),
          side: c.answer === 1 ? 'support' : 'oppose',
          carries: await Promise.all(
            c.delegators.map(async (d) => {
              const through = c.through[d];
              return { name: await this.nameOf(d), through: through !== undefined ? await this.nameOf(through) : null };
            }),
          ),
          uncounted: Math.round(c.uncounted),
          // Past the cap (5.3): the whole percent each delegation counts at; else none.
          counts: c.share < 1 ? Math.round(c.share * 100) : null,
        });
      }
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
        method:
          method !== null
            ? {
                law: await this.lawTitleOf(method.citation),
                provision: method.citation.split('/').slice(1).join('/'),
                kind: method.kind,
                delegationCap: method.delegationCap !== null ? Math.round(method.delegationCap * 100) : null,
              }
            : null,
        byHead: method !== null && method.kind !== 'standing' ? { yea: count.headsFor, nay: count.headsAgainst } : null,
        failedBy: method !== null ? count.failedBy() : null,
        recused,
        delegates,
        uncounted: Math.round(uncounted),
      });
    }
    return out;
  }

  /** A law's title as a count line cites it — `Votes Act` (the transcript's), its citation's leaf when no law of the Compact has it. */
  private async lawTitleOf(citation: string): Promise<string> {
    const title = await (await this.laws()).titleOf(citation);
    return title !== null ? title.replace(/^The /, '') : (citation.split('/')[0] ?? citation);
  }

  /** Each house's count of `vote` by its key, its ballots as they stand (the ledger moves it in time). */
  private async countsOf(body: Body, vote: string, counting: BillCounting): Promise<Map<string, HouseCount>> {
    const rule = this.rule(body);
    const out = new Map<string, HouseCount>();
    for (const [key, count] of await Promise.all(
      body.getHouses().map(async (h) => [h.key, await this.countOf(body, vote, h, rule, counting)] as const),
    )) {
      out.set(key, count);
    }
    return out;
  }

  private certificationView(c: HouseCertification): HouseCertificationView {
    switch (c.kind) {
      case 'counting':
        return { kind: 'counting' };
      case 'waiting':
        return { kind: 'waiting', crossed: this.when(c.crossedAtS), deadline: this.when(c.deadlineS) };
      case 'held':
        return { kind: 'held', reason: c.reason, since: this.when(c.sinceS) };
      case 'certified':
        return { kind: 'certified', at: this.when(c.atS), bySpeaker: c.by !== 'itself' };
    }
  }

  /**
   * The executive's part in a bill, as `bill <n>` shows it — or null before
   * it passes. ⭐ A body with no executive (D158): its passing enacted it,
   * on the day of its last certification, in the executive's place.
   */
  private primeMinisterOf(body: Body, state: BillState, windows: FloorWindows): PrimeMinisterView | null {
    if (state.enacted?.how === 'passed') return { kind: 'passed', at: this.when(state.enacted.atS), body: body.getName() };
    if (state.enacted?.how === 'signed') return { kind: 'signed', at: this.when(state.enacted.atS) };
    if (state.enacted?.how === 'silence') return { kind: 'silence', at: this.when(state.enacted.atS) };
    if (state.veto !== null) return { kind: 'vetoed', at: this.when(state.veto.atS), reason: state.veto.reason };
    if (state.stage === 'passed' && state.passedAtS !== null) {
      return { kind: 'window', until: this.when(state.passedAtS + windows.vetoWindowS) };
    }
    return null;
  }

  /** One house as `chamber` shows it: its Speaker, roll, quorum, room, and the counts waiting or held. */
  private async chamberOf(body: Body, house: House, bills: BillRecord[]): Promise<ChamberView> {
    const now = this.nowS();
    const windows = this.windows(body);
    const holder = await this.holderOfSeat(body, house);
    // ⭐ A seat's "since" is its election's record (D75): the seating of
    // the holder there; a seat filled another way has none to show.
    let speaker: ChamberView['speaker'] = null;
    if (holder !== null) {
      const holderPlayerId = holder.split('/').filter(Boolean).pop() ?? '';
      const seated = (await this.decidedElection(body, house))?.events
        .filter((e): e is Extract<ElectionEvent, { kind: 'seated' }> => e.kind === 'seated')
        .at(-1);
      speaker = {
        name: (await PlayerApi.storedNameOf(holderPlayerId)) ?? 'somebody no longer on the rolls',
        since: seated !== undefined && seated.subject.endsWith(`/${holderPlayerId}`) ? this.when(seated.atS) : null,
      };
    }
    const roll = await this.rollFor(body, house);
    const total = roll.reduce((sum, m) => sum + m.scalar, 0);
    const roomPath = body.roomPath(house.key);
    // ⚠ D219: `subjectAt` is gated to its callers, so it is asked in the
    // floor's own frame — a world read's frame is the system's, not ours.
    // The reader has been asked at the door (`readRefusal`): only the
    // readers word is the world's read.
    const room =
      (await SubjectApi.subjectAt(roomPath)) !== null
        ? { path: roomPath, readers: await this.asWorld(() => SubjectApi.readersWord(roomPath)) }
        : null;
    const waiting: ChamberView['waiting'] = [];
    const held: ChamberView['held'] = [];
    for (const bill of bills) {
      const ledger = this.ledgerOf(body, bill);
      const state = ledger.stateAt(now, windows);
      if (!this.isOnFloor(state)) continue;
      const c = ledger.houseAt(house.key, windows.certifyWindowS);
      if (c.kind === 'waiting') {
        waiting.push({ n: bill.n, carried: this.when(c.crossedAtS), deadline: this.when(c.deadlineS) });
      } else if (c.kind === 'held') held.push({ n: bill.n, reason: c.reason, since: this.when(c.sinceS) });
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

  /**
   * ⭐ One house as somebody off the body's readers reads it (R2, owner
   * 2026-12-12): its seat's holder and how many are on its roll — never a
   * member's name, the quorum or a count waiting.
   */
  private async chamberCountOf(body: Body, house: House): Promise<ChamberCountView> {
    const holder = await this.holderOfSeat(body, house);
    const holderPlayerId = holder?.split('/').filter(Boolean).pop() ?? null;
    return {
      ...this.namesOf(house),
      speaker:
        holderPlayerId !== null ? { name: (await PlayerApi.storedNameOf(holderPlayerId)) ?? 'somebody no longer on the rolls' } : null,
      members: (await this.rollFor(body, house)).length,
    };
  }

  /**
   * ⭐⭐ Admission (D128) — the roll kind's own answer, one place: may the
   * member act in `house` (or, with none named, in some house of the body)?
   * A stock's house admits an account's Compact character (zero standing
   * weighs nothing, by arithmetic); a holder's house admits whoever is on
   * its roll. Null when admitted; else the refusal — `floor-not-compact`
   * for a stock's house, `floor-not-on-roll` (with the body's name) for a
   * holder's.
   *
   * `rollOf` reads a holder house's roll — this walk's (the default), or a
   * fresh read for a caller that runs no walk ({@link myBodies}).
   *
   * @nothing admitted — no refusal: the act may proceed.
   */
  private async admission(
    body: Body,
    member: Member,
    house: House | null,
    rollOf: (h: House) => Promise<readonly RollMember[]> = (h) => this.rollFor(body, h),
  ): Promise<(FloorAnswer & { ok: false }) | null> {
    const houses = house !== null ? [house] : body.getHouses();
    for (const h of houses) {
      if (h.roll.kind === 'stock' ? member.compact : (await rollOf(h)).some((m) => m.subject === member.subject)) return null;
    }
    const byStock = house !== null ? house.roll.kind === 'stock' : !body.gatesDrafting();
    return byStock ? this.no('floor-not-compact', {}) : this.no('floor-not-on-roll', { body: body.getName() });
  }

  /**
   * D140: does the member carry weight in some house of the body — standing
   * in a stock's house, a place on a holder's roll? (The second's rule,
   * against alts.)
   */
  private async weighsSomewhere(body: Body, member: Member): Promise<boolean> {
    for (const h of body.getHouses()) {
      if (h.roll.kind === 'stock') {
        if (StandingApi.standingOf(member.subject, h.roll.stock).scalar > 0) return true;
      } else if ((await this.rollFor(body, h)).some((m) => m.subject === member.subject && m.scalar > 0)) {
        return true;
      }
    }
    return false;
  }

  /** The house whose seat the actor holds — the first, in the body's order — or null. */
  private async speakersHouse(body: Body, member: Member): Promise<House | null> {
    AccessApi.requireActor(member.body);
    for (const h of body.getHouses()) if (await this.holdsSeatOf(body, h, member.body)) return h;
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

  /**
   * ⭐ D138 — the house an election act names, and the words after it, as
   * typed: a body of one house takes no house word (every word is the
   * rest — the statement, the ranked names); a body of several takes the
   * first. No word where a house is needed, or more words than the act
   * takes (`most`), is the line not fitting the view — the binder's own
   * answer, which the Compact's commands gave when the parser required the
   * house (the census pins those bytes).
   */
  private houseAndRest(
    body: Body,
    words: readonly string[],
    most: number,
  ): { ok: true; house: House; rest: string[] } | (FloorAnswer & { ok: false }) {
    const typed = words.map((w) => String(w ?? '')).filter((w) => w.trim() !== '');
    const sole = body.soleHouse();
    let house: House | null = sole;
    let rest = typed;
    if (sole === null) {
      const [word, ...after] = typed;
      if (word === undefined) return this.no(SHAPE_FALL_THROUGH, {});
      house = body.houseNamed(word);
      if (house === null) return this.no('floor-no-such-house', this.noSuchHouse(body, word));
      rest = after;
    }
    if (house === null) throw new Error(`FloorLogic: the body ${body.getPath()} has no house`);
    if (rest.length > most) return this.no(SHAPE_FALL_THROUGH, {});
    return { ok: true, house, rest };
  }

  /** The houses a list of words names — all of the body's for none — or `floor-no-such-house`. */
  private housesNamed(
    body: Body,
    words: readonly string[],
  ): { ok: true; houses: House[] } | (FloorAnswer & { ok: false }) {
    const typed = words.map((w) => String(w ?? '').trim()).filter((w) => w !== '');
    if (typed.length === 0) return { ok: true, houses: [...body.getHouses()] };
    const keys = new Set<string>();
    for (const word of typed) {
      const house = body.houseNamed(word);
      if (house === null) return this.no('floor-no-such-house', this.noSuchHouse(body, word));
      keys.add(house.key);
    }
    return { ok: true, houses: body.getHouses().filter((h) => keys.has(h.key)) };
  }

  /** Houses as a line names them — `Labor House`, `Capital and Consumer Houses` (the transcript's). */
  private housesWords(houses: readonly House[]): string {
    if (houses.length === 1) return houses[0]!.name;
    return `${GrammarApi.joinList(houses.map((h) => h.short))} Houses`;
  }

  /** Does the member stand recused on bill `n` now (D38)? */
  private async isRecused(body: Body, n: number, subject: string): Promise<boolean> {
    const bill = await this.billNumbered(body, n);
    return bill !== null && this.ledgerOf(body, bill).recusals().has(subject);
  }

  /** End a member's recusal on bill `n` (D38) — a `recused` event with no houses, in the body's turn. */
  private endRecusal(body: Body, n: number, subject: string): Promise<void> {
    return this.inTurn(body, async () => {
      const bill = await this.billOrThrow(body, n);
      if (!this.ledgerOf(body, bill).recusals().has(subject)) return;
      await this.append(body, bill, [{ kind: 'recused', by: subject, houses: [], atS: this.nowS() }]);
    });
  }

  /** Does a delegation of the member's yield a position on the version on the floor, in any house (D40 — it costs the veto)? */
  private async followsOn(body: Body, ledger: BillLedger, second: SecondedEvent, subject: string): Promise<boolean> {
    const counting = await this.countingOf(body, ledger, second);
    const rule = this.rule(body);
    for (const h of body.getHouses()) {
      const { carried } = await this.tally(body, second.vote, h, rule, counting);
      if (carried.some((c) => c.delegators.includes(subject))) return true;
    }
    return false;
  }

  /**
   * ⭐ D39 — the measured stakes on a bill that changes what pays someone:
   * each subject's share of the units paid in the last closed week under
   * the provisions it changes; null for a bill that changes none (no stake
   * is shown).
   */
  private async stakesOn(body: Body, bill: BillRecord, subjects: readonly string[]): Promise<Record<string, number> | null> {
    const citations = await this.payingCitations(body, bill);
    return citations.length === 0 ? null : StandingApi.stakes(citations, subjects);
  }

  /**
   * The provisions a bill's version changes that pay someone (D39) — one
   * carrying an `award`, a `trope`, a `weight` or a `standing.make.*`
   * parameter, before or after — by citation.
   */
  private async payingCitations(body: Body, bill: BillRecord): Promise<string[]> {
    const state = this.stateOf(body, bill);
    const version = state.onFloor?.version ?? state.pending ?? bill.versions.at(-1);
    if (version === undefined) return [];
    const before = bill.amends !== undefined ? ((await this.asWorld(() => DocumentApi.read(bill.amends!)))?.getData() ?? {}) : {};
    const was = this.provisionsOf(before);
    const now = this.provisionsOf(version.body);
    const leaf = bill.target.split('/').filter(Boolean).pop() ?? '';
    const out: string[] = [];
    for (const id of new Set([...was.keys(), ...now.keys()])) {
      const a = was.get(id);
      const b = now.get(id);
      if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
      if (this.pays(a) || this.pays(b)) out.push(`${leaf}/${id}`);
    }
    return out.sort();
  }

  /** A law's provisions by id, as its data holds them. */
  private provisionsOf(data: Record<string, unknown>): Map<string, Record<string, unknown>> {
    const out = new Map<string, Record<string, unknown>>();
    const articles = Array.isArray(data.articles) ? (data.articles as unknown[]) : [];
    for (const article of articles) {
      const provisions = (article as { provisions?: unknown })?.provisions;
      if (!Array.isArray(provisions)) continue;
      for (const raw of provisions as unknown[]) {
        const p = (raw ?? {}) as Record<string, unknown>;
        if (p.id !== undefined && p.id !== null) out.set(String(p.id), p);
      }
    }
    return out;
  }

  /** Does a provision pay someone (D39)? */
  private pays(p: Record<string, unknown> | undefined): boolean {
    if (p === undefined) return false;
    if (p.award !== undefined || p.trope !== undefined || p.weight !== undefined) return true;
    const parameter = p.parameter as { key?: unknown } | undefined;
    const keys = parameter === undefined ? [] : Array.isArray(parameter.key) ? parameter.key : [parameter.key];
    return keys.some((k) => typeof k === 'string' && k.startsWith('standing.make.'));
  }

  /** A house as a view names it: its key, its short name, its name, its seat's title. */
  private namesOf(house: House): HouseNames {
    return { key: house.key, house: house.short, houseName: house.name, seat: house.seat.title };
  }

  /** A house's seat by its full name — its office's (`Speaker of the Capital House`), or the name a kept seat declares. */
  private async seatNameOf(house: House): Promise<string> {
    return house.seat.office !== null ? this.officeName(house.seat.office) : (house.seat.name ?? house.seat.title);
  }

  /** An office's name, from its row; an office the body names that does not exist is a defect (P3). */
  private async officeName(key: string): Promise<string> {
    const office = await CompactApi.office(key);
    if (office === null) throw new Error(`FloorLogic: the body names the office '${key}', which does not exist`);
    return office.getDisplayName();
  }

  /**
   * The executive's seat and its name, or null for a body that declares
   * none — whose bills pass by its own majority (D131; `bill sign`/`veto`
   * answer that, the owner's ruling of 2026-12-12).
   *
   * @nothing a body with no executive: nobody signs or vetoes.
   */
  private async executiveOf(body: Body): Promise<{ office: string; name: string } | null> {
    const executive = body.getExecutive();
    if (executive === null) return null;
    return { office: executive.office, name: await this.officeName(executive.office) };
  }

  /** The executive's office by name (`Prime Minister`), or null for a body with none. */
  private async executiveName(body: Body): Promise<string | null> {
    const executive = body.getExecutive();
    return executive === null ? null : this.officeName(executive.office);
  }

  /**
   * The attester's seat and its name, or null for a body that declares
   * none — whose elections are not attested (the owner's ruling of
   * 2026-12-12).
   *
   * @nothing a body with no attester: nobody attests.
   */
  private async attesterOf(body: Body): Promise<{ office: string; name: string } | null> {
    const attests = body.getAttests();
    if (attests === null) return null;
    return { office: attests.office, name: await this.officeName(attests.office) };
  }

  /**
   * ⭐ The body the floor acts in (D120, D122): `inBody` as `--in` typed it
   * — a path (`/guild/moderators`), or a trailing part of one (`moderators`,
   * `guild/moderators`: the one naming rule, G-B8) — or the default body
   * when none is named. Its `body` document is read per path through its
   * catalogue: a catalogued kind reads for everyone, so anyone may name a
   * body (D152). Nothing named answers `floor-no-such-body` (D121: the
   * default body missing answers with its last word, and nothing is
   * synthesized); a part two bodies' paths end with answers
   * `floor-body-ambiguous`, the paths sorted. Its holder rolls are bound to
   * the path's title, and its laws checked against it, on every read
   * ({@link bindTitle}).
   */
  private async body(inBody?: string): Promise<Body> {
    const typed = String(inBody ?? '').trim();
    const path = typed === '' ? DEFAULT_BODY : await this.bodyPathNamed(typed);
    const doc = await DocumentApi.read(path);
    if (doc === null || doc.getKind() !== BODY_KIND) {
      throw new Refusal('floor-no-such-body', { word: typed !== '' ? typed : (path.split('/').pop() ?? path) });
    }
    const body = await (await StuffApi.singleton<BodyCatalogue>(BODY_CATALOGUE)).ensure(path);
    await this.bindTitle(body);
    await this.bindMethods(body);
    return body;
  }

  /**
   * The path a typed body name names (D122): a word starting `/` is the
   * path itself; any other is found among the `body` documents by its last
   * segment (the card's `word`, the leaf) and named by `GrammarApi.pathAmong`.
   */
  private async bodyPathNamed(typed: string): Promise<string> {
    if (typed.startsWith('/')) return typed.length > 1 ? typed.replace(/\/+$/, '') : typed;
    const leaf = typed.replace(/\/+$/, '').split('/').pop() ?? typed;
    const paths = (await DocumentApi.findByKey(BODY_KIND, 'word', { eq: leaf.toLowerCase() })).map((d) => d.getPath());
    const named = GrammarApi.pathAmong(typed, paths);
    if (named.kind === 'one') return named.one;
    if (named.kind === 'none') throw new Refusal('floor-no-such-body', { word: typed });
    throw new Refusal('floor-body-ambiguous', { word: typed, paths: [...named.tie].sort().join(', ') });
  }

  /**
   * ⭐⭐ A body against its path's title (D126, D133), asked every time the
   * floor reads it — title moves, so it is never cached:
   *
   * - **its laws are its holder's** — they lie under the body's own path, or
   *   under a path whose titleholder is the body path's. Otherwise anybody
   *   holding a path could declare `laws: /compact/law` and enact into it
   *   by their own majority;
   * - **a holder roll is the holder's own** — a `{ position }` house names
   *   a seat of the organization that holds the body's path, a `{ group }`
   *   house the stored group that holds it — and each is bound here into
   *   the roll the vote substrate reads.
   *
   * A body that fails either is a defect said aloud (P3): the floor does
   * nothing in it.
   */
  private async bindTitle(body: Body): Promise<void> {
    const path = body.getPath();
    const holder = await ParcelApi.ownerOf(path);
    const laws = body.getLawsRoot();
    if (laws !== path && !laws.startsWith(`${path}/`)) {
      const lawsHolder = await ParcelApi.ownerOf(laws);
      if (holder === null || lawsHolder === null || this.holderKey(holder) !== this.holderKey(lawsHolder)) {
        throw new Error(`FloorLogic: the body ${path} keeps its laws at ${laws}, which is not under its path nor held by its holder`);
      }
    }
    const refs = new Map<string, RollRef>();
    for (const h of body.getHouses()) {
      // ⭐⭐ D213 (floor audit #1): an office seat only in the body its office's
      // row names — else anyone holding a path could seat themselves in a
      // Compact office by their own body's vote. `seatElected` asks again.
      if (h.seat.office !== null) {
        const office = await CompactApi.office(h.seat.office);
        if (office === null || office.getElectedIn() !== path) {
          throw new Error(
            `FloorLogic: the body ${path} seats the office '${h.seat.office}', which ${office === null ? 'does not exist' : `is elected in ${office.getElectedIn() ?? 'no body'}`}`,
          );
        }
      }
      const roll = h.roll;
      if (roll.kind === 'stock') continue;
      if (roll.kind === 'position') {
        if (holder?.kind !== 'organization') throw new Error(`FloorLogic: the body ${path} counts a seat's roll, but no organization holds its path`);
        const org = await StuffApi.singleton<Stuff>(holder.templatePath).catch(() => null);
        if (org === null || !MixinApi.isOrganization(org) || org.getPosition(roll.position) === undefined) {
          throw new Error(`FloorLogic: the body ${path} counts the seat '${roll.position}', which ${holder.templatePath} does not have`);
        }
        refs.set(h.key, { source: { kind: 'position', organization: holder.templatePath, position: roll.position }, weighs: 'heads' });
      } else {
        // ⭐ P29 (paths W3): a body counts only a group kept UNDER its own
        // path — a group anyone else holds the pen of would let them pack
        // the roll.
        if (!roll.group.startsWith(`${path}/`)) {
          throw new Error(`FloorLogic: the body ${path} counts the group ${roll.group}, which is not kept under its path`);
        }
        refs.set(h.key, { source: { kind: 'group', group: roll.group }, weighs: 'heads' });
      }
    }
    this.floorOf(body).refs = refs;
  }

  /**
   * ⭐⭐ Each house's counting method, read from the law it cites (standing
   * W10, D35) every time the floor reads the body, as its title is: the
   * provision resolves in the body's own laws first, then the Compact's;
   * its head floor and delegation cap are the numbers the law sets now; and
   * a method that weighs by standing needs a stock's roll (a seat's or a
   * group's roll counts one each). A citation that names no counting method
   * is a defect said aloud (P3): the floor does nothing in the body.
   */
  private async bindMethods(body: Body): Promise<void> {
    const methods = new Map<string, StampedMethod>();
    for (const h of body.getHouses()) {
      const found = await this.methodCited(body, h.counts);
      if (found === null) {
        throw new Error(`FloorLogic: the body ${body.getPath()}'s ${h.key} house counts by ${h.counts}, which no law of its own or the Compact's defines as a counting method`);
      }
      const { method, law } = found;
      if (method.getKind() !== 'heads' && h.roll.kind !== 'stock') {
        throw new Error(`FloorLogic: the body ${body.getPath()}'s ${h.key} house counts by ${h.counts}, which weighs standing — only a stock's roll has standing`);
      }
      methods.set(h.key, {
        citation: method.getCitation(),
        version: method.getRef().version,
        kind: method.getKind(),
        headFloor: await this.lawNumber(law, method.getHeadFloor()),
        delegationCap: await this.lawNumber(law, method.getDelegationCap()),
      });
    }
    this.floorOf(body).methods = methods;
  }

  /** The counting method a citation names — in the body's own laws, else the Compact's — with the law that defines it (null: the Compact's). */
  private async methodCited(body: Body, citation: string): Promise<{ method: CountingMethod; law: Law | null } | null> {
    const catalogue = await this.laws();
    const root = body.getLawsRoot();
    if (root !== catalogue.getCompactRoot()) {
      const path = `${root}/${citation.split('/')[0] ?? ''}`;
      const doc = await this.asWorld(() => DocumentApi.read(path));
      if (doc !== null && doc.getKind() === LAW_KIND) {
        const own = catalogue.parse(doc.getData(), path);
        const method = own.getMethods().find((m) => m.getCitation() === citation);
        if (method !== undefined) return { method, law: own };
      }
    }
    const method = await catalogue.method(citation);
    return method !== null ? { method, law: null } : null;
  }

  /**
   * A number a method names by its parameter's key — set by the law that
   * defines the method (a body's own), else by the Compact's — or null when
   * the method names none. A key no law sets is a defect (D4: no default).
   */
  private async lawNumber(law: Law | null, key: string | null): Promise<number | null> {
    if (key === null) return null;
    const parameter = law?.getParameters().find((p) => p.getKey() === key) ?? (await (await this.laws()).parameter(key));
    const n = parameter !== null ? Number(parameter.getSetting()) : NaN;
    if (!Number.isFinite(n)) throw new Error(`FloorLogic: the counting parameter ${key} is set by no law (or not as a number)`);
    return n;
  }

  /** The one reader of law (standing plan N2). */
  private async laws(): Promise<LawCatalogue> {
    const { default: Catalogue } = await import('../catalogue/LawCatalogue');
    return StuffApi.singletonSync(LAW_CATALOGUE, () => new Catalogue());
  }

  /** A titleholder as one comparable string. */
  private holderKey(owner: ParcelOwner): string {
    if (owner.kind === 'group') return `group:${owner.path}`;
    return owner.kind === 'office' ? `office:${owner.office}` : `${owner.kind}:${owner.templatePath}`;
  }

  /**
   * ⭐ D152: may the person asking read the body's books? Asked once at
   * each public read's door — the books are then read as the world. A
   * reader refused answers the store's own line, naming the body's path.
   */
  private async readRefusal(body: Body): Promise<Refusal | null> {
    return (await AccessApi.mayRead(body.getPath())) ? null : new Refusal('document-read-denied', { path: body.getPath() });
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
      home: ParcelApi.homePathFor(subject) ?? '',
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
    const laws = (await this.asWorld(() => DocumentApi.list(body.getLawsRoot()))).filter((d) => d.getKind() === LAW_KIND);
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
    return `${member.home}/${DRAFTS}/${name}`;
  }

  /**
   * ⭐ The floor's one date formatter (front-page D4, D5): a real instant,
   * its words the `civic` form in the fallback zone (*Tue Jan 12, 6:00 PM*).
   * A view carries both; a line carries `Mml.when` built from it.
   */
  private when(atS: number): FloorWhen {
    const at = Math.round(atS * 1000);
    return { at, words: Mml.whenWords(at, 'civic') };
  }

  /** A floor time as a line's fact — the `<when>` the client re-renders. */
  private whenFact(atS: number): Mml {
    const w = this.when(atS);
    return Mml.when(w.at, 'civic', w.words);
  }

  /**
   * The floor's clock in REAL seconds since the epoch (front-page D1): every
   * window, vote and deadline is a real span. Never the game clock — a game
   * jump ends nothing.
   */
  private nowS(): number {
    return WorldClockApi.wallNowMs() / 1000;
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
