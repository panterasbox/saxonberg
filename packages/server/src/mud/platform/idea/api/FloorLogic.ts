// FloorLogic — the hot-reloadable logic singleton behind FloorApi (floor S1).
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { Stuff } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Refusal } from '../../../lib/errors';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PlayerApi } from '../../../api/player';
import { DocumentApi } from '../../../api/document';
import { VoteApi, type HouseRuleShares } from '../../../api/vote';
import { InfluenceApi } from '../../../api/influence';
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
import type { HouseCount } from '../../../lib/vote/HouseCount';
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
import type { Stock } from '../../../lib/standing/InfluenceStanding';
import type Avatar from '../../../lib/character/Avatar';
import type FloorRegister from '../registry/FloorRegister';
import type {
  BillPosition,
  BillVersionLine,
  BillView,
  ChamberView,
  FloorAnswer,
  FloorDocket,
  HouseCertificationView,
  HouseFigures,
  HouseWord,
  PrimeMinisterView,
  RecentBill,
} from '../../../api/floor';

/** Only the face calls the logic. */
const FloorApiCallers = SecurityPolicies.FromModule('/api/floor#FloorApi');

/** The bill register's row: it files the `bill` documents. */
const BILL_REGISTER = '/compact/legislature/floor-register/bill';

/** Where the bills are filed (the register's branch). */
const BILLS = '/compact/legislature/bills';

/** The floor's own subject; a bill's discussion sits under it, or under the law it amends. */
const FLOOR_SUBJECT = '/compact/legislature/floor';

/** Where the Compact's law lives; a law is named by its leaf, unique across the tree. */
const LAW_ROOT = '/compact/law';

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

/**
 * ⭐ The three houses (P25): the engine's own three stocks, each with its
 * word and its Speaker's seat — in the order every line prints them.
 */
const HOUSES: ReadonlyArray<{ stock: Stock; word: HouseWord; seat: string }> = [
  { stock: 'capital', word: 'Capital', seat: 'speaker-capital-house' },
  { stock: 'producer', word: 'Labor', seat: 'speaker-labor-house' },
  { stock: 'consumer', word: 'Consumer', seat: 'speaker-consumer-house' },
];

/** The Prime Minister's seat — who signs or vetoes (G8). */
const PRIME_MINISTER = 'prime-minister';

/** Each house's room, where one is kept (W6 ships the Capital House's). */
const ROOMS = '/compact/legislature';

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
 * certification, the elections of the houses' Speakers (floor D1). Its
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

  /* ─────────────────────────── reads ─────────────────────────── */

  /** See {@link FloorApi.docket}. */
  @CallSecurity(FloorApiCallers)
  public async docket(): Promise<FloorDocket> {
    await this.reconcile();
    const now = this.nowS();
    const windows = this.windows();
    const out: FloorDocket = { seeking: [], floor: [], awaiting: [], recently: [] };
    const recent: Array<{ at: number; row: RecentBill }> = [];
    for (const bill of await this.allBills()) {
      const ledger = new BillLedger(bill);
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
          houses: await this.housesOf(state.onFloor.second.vote, ledger, windows),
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
    await this.reconcile();
    const bill = await this.billTyped(which);
    if (bill instanceof Refusal) return bill;
    const windows = this.windows();
    const ledger = new BillLedger(bill);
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
    const houses = state.onFloor !== null ? await this.housesOf(state.onFloor.second.vote, ledger, windows) : null;
    const supporting: BillPosition[] = [];
    const opposing: BillPosition[] = [];
    if (state.onFloor !== null) {
      const vote = state.onFloor.second.vote;
      const rule = this.rule();
      const counts = await Promise.all(HOUSES.map(async (h) => ({ h, count: await VoteApi.houseCount(vote, h.stock, rule) })));
      for (const p of await VoteApi.positionsOf(vote)) {
        const weights: BillPosition['weights'] = [];
        for (const { h, count } of counts) {
          const row = count.rows.find((r) => r.subject === p.subject);
          if (row !== undefined) weights.push({ house: h.word, weight: Math.round(row.weight) });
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
      supporting,
      opposing,
      discussion: this.subjectPathOf(bill).split('/').pop() ?? '',
    };
  }

  /** See {@link FloorApi.chambers}. */
  @CallSecurity(FloorApiCallers)
  public async chambers(): Promise<ChamberView[]> {
    await this.reconcile();
    const bills = await this.allBills();
    return Promise.all(HOUSES.map((h) => this.chamberOf(h, bills)));
  }

  /** See {@link FloorApi.chamber}. */
  @CallSecurity(FloorApiCallers)
  public async chamber(word: string): Promise<ChamberView | Refusal> {
    const house = this.houseNamed(word);
    if (house === null) return new Refusal('floor-no-such-house', { word: String(word ?? '').trim() });
    await this.reconcile();
    return this.chamberOf(house, await this.allBills());
  }

  /** See {@link FloorApi.capitalHouseFigures}: the roll's sum and size. */
  @CallSecurity(FloorApiCallers)
  public async capitalHouseFigures(): Promise<{ total: number; members: number }> {
    const roll = await InfluenceApi.rollOf('capital');
    return { total: Math.round(roll.reduce((sum, m) => sum + m.scalar, 0)), members: roll.length };
  }

  /* ─────────────────────────── acts ─────────────────────────── */

  /** See {@link FloorApi.draft}. */
  @CallSecurity(FloorApiCallers)
  public async draft(title: string, amends?: string): Promise<FloorAnswer> {
    const member = this.member();
    const name = this.slugOf(String(title ?? ''));
    const path = this.draftPath(member, name);
    if ((await DocumentApi.read(path)) !== null) return this.no('floor-draft-taken', { name });
    let data: Record<string, unknown>;
    const lawWord = String(amends ?? '').trim();
    if (lawWord !== '') {
      const law = await this.lawNamed(lawWord);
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
        enactment: { process: 'enacted', body: 'the legislature', when: '' },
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
    if (typeof billOf === 'number') return this.fileVersion(member, billOf, data, now);
    return this.inTurn(async () => {
      const n = (await this.highestNumber()) + 1;
      const record: BillRecord = {
        n,
        title,
        target: amendsPath ?? `${LAW_ROOT}/${name}`,
        ...(amendsPath !== null ? { amends: amendsPath } : {}),
        author: member.subject,
        filedAtS: now,
        versions: [{ version: 1, body: data, author: member.subject, filedAtS: now }],
        events: [],
        wipedWithAccounts: true,
      };
      await (await this.register()).file(n, record as unknown as Record<string, unknown>);
      // ⭐ D24: its discussion — the ordered forum lit, under the law it
      // amends (or the floor), dying with the bill at the nightly reset.
      await SubjectApi.makeFor(this.subjectPathOf(record), {
        title,
        surfaces: { 'ordered-forum': {} },
        wipedWithAccounts: true,
      });
      this.arm(await this.nextDeadline());
      return this.yes('floor-filed', { n, title });
    });
  }

  /** See {@link FloorApi.second}. */
  @CallSecurity(FloorApiCallers)
  public async second(which: string): Promise<FloorAnswer> {
    const member = this.member();
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const state = this.stateOf(bill);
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
      // … and some standing, of any kind (Questions 1: against alts).
      const standing = HOUSES.some((h) => InfluenceApi.standingOf(member.subject, h.stock).scalar > 0);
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
      await this.append(bill, [event]);
      this.arm(await this.nextDeadline());
      return this.yes('floor-seconded', { n: bill.n });
    });
  }

  /** See {@link FloorApi.hold}. */
  @CallSecurity(FloorApiCallers)
  public async hold(which: string, side: 'support' | 'oppose'): Promise<FloorAnswer> {
    if (side !== 'support' && side !== 'oppose') throw new Error(`FloorApi.hold: '${String(side)}' is not a side`);
    const member = this.member();
    await this.reconcile();
    const onFloor = await this.onFloorTyped(which);
    if (onFloor.kind === 'refused') return onFloor.answer;
    if (!member.compact) return this.no('floor-not-compact', {});
    const answer = side === 'support' ? 1 : 2;
    const held = (await VoteApi.positionsOf(onFloor.vote)).find((p) => p.subject === member.subject);
    if (held?.answer === answer) {
      return this.no(side === 'support' ? 'floor-already-support' : 'floor-already-oppose', { n: onFloor.n });
    }
    const refused = await VoteApi.cast(onFloor.vote, answer);
    if (refused !== null) return this.no(refused.reason, refused.facts);
    this.arm(await this.nextDeadline());
    return this.yes(side === 'support' ? 'floor-supported' : 'floor-opposed', { n: onFloor.n });
  }

  /** See {@link FloorApi.drop}. */
  @CallSecurity(FloorApiCallers)
  public async drop(which: string): Promise<FloorAnswer> {
    const member = this.member();
    await this.reconcile();
    const onFloor = await this.onFloorTyped(which);
    if (onFloor.kind === 'refused') return onFloor.answer;
    if (!member.compact) return this.no('floor-not-compact', {});
    if (!(await VoteApi.drop(onFloor.vote))) return this.no('floor-no-position', { n: onFloor.n });
    this.arm(await this.nextDeadline());
    return this.yes('floor-dropped', { n: onFloor.n });
  }

  /** See {@link FloorApi.amend}. */
  @CallSecurity(FloorApiCallers)
  public async amend(which: string): Promise<FloorAnswer> {
    const member = this.member();
    await this.reconcile();
    const bill = await this.billTyped(which);
    if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
    const state = this.stateOf(bill);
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
    if (!(await CompactApi.holdsOffice(member.body, PRIME_MINISTER))) return this.no('floor-sign-not-pm', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const state = this.stateOf(bill);
      const awaits = this.awaitsPrimeMinister(bill, state);
      if (!awaits.ok) return awaits;
      const now = this.nowS();
      const event: EnactedEvent = { kind: 'enacted', version: awaits.version, atS: now, how: 'signed', by: member.subject };
      await this.append(bill, [event]);
      this.arm(await this.nextDeadline());
      return this.yes('floor-signed', { n: bill.n });
    });
  }

  /** See {@link FloorApi.veto}. */
  @CallSecurity(FloorApiCallers)
  public async veto(which: string, reason: string): Promise<FloorAnswer> {
    const member = this.member();
    if (!(await CompactApi.holdsOffice(member.body, PRIME_MINISTER))) return this.no('floor-veto-not-pm', {});
    const why = String(reason ?? '').trim();
    if (why === '') return this.no('floor-veto-no-reason', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = new BillLedger(bill);
      const state = ledger.stateAt(this.nowS(), this.windows());
      // ⭐ G8: ever, on any version — including before they were Prime
      // Minister; a dropped position is still one taken.
      if (member.accountKey !== null && (await VoteApi.everCast(ledger.votes(), member.accountKey))) {
        return this.no('floor-veto-position', { n: bill.n });
      }
      const awaits = this.awaitsPrimeMinister(bill, state);
      if (!awaits.ok) return awaits;
      const now = this.nowS();
      // N2: a veto with all three houses already certified is overridden at
      // once — the ledger appends that with the veto's own time.
      await this.append(bill, [{ kind: 'vetoed', version: awaits.version, atS: now, by: member.subject, reason: why }]);
      await this.reconcileBill(await this.billOrThrow(bill.n), now, this.windows());
      this.arm(await this.nextDeadline());
      return this.yes('floor-vetoed', { n: bill.n });
    });
  }

  /** See {@link FloorApi.certify}. */
  @CallSecurity(FloorApiCallers)
  public async certify(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const house = await this.speakersHouse(member);
    if (house === null) return this.no('floor-certify-not-speaker', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = new BillLedger(bill);
      const windows = this.windows();
      const state = ledger.stateAt(this.nowS(), windows);
      const facts = { house: house.word, n: bill.n };
      if (state.onFloor === null || !this.isOnFloor(state)) return this.no('floor-count-not-carried', facts);
      const cert = ledger.houseAt(house.stock, windows.certifyWindowS);
      if (cert.kind === 'certified') return this.no('floor-already-certified', {});
      if (cert.kind === 'counting') return this.no('floor-count-not-carried', facts);
      const count = await VoteApi.houseCount(state.onFloor.second.vote, house.stock, this.rule());
      if (!count.carries()) return this.no('floor-count-not-carried', facts);
      const now = this.nowS();
      const share = (w: number): number => (count.total > 0 ? Math.round((w / count.total) * 100) : 0);
      await this.append(bill, [
        {
          kind: 'certified',
          version: state.onFloor.version.version,
          house: house.stock,
          atS: now,
          by: member.subject,
          support: share(count.support),
          oppose: share(count.oppose),
        },
      ]);
      // What a certification entails — the bill passing, or an override.
      await this.reconcileBill(await this.billOrThrow(bill.n), now, windows);
      this.arm(await this.nextDeadline());
      return this.yes('floor-certified-early', facts);
    });
  }

  /** See {@link FloorApi.holdCount}. */
  @CallSecurity(FloorApiCallers)
  public async holdCount(which: string, reason: string): Promise<FloorAnswer> {
    const member = this.member();
    const house = await this.speakersHouse(member);
    if (house === null) return this.no('floor-hold-not-speaker', {});
    const why = String(reason ?? '').trim();
    if (why === '') return this.no('floor-hold-no-reason', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = new BillLedger(bill);
      const windows = this.windows();
      const state = ledger.stateAt(this.nowS(), windows);
      const facts = { house: house.word, n: bill.n };
      if (state.onFloor === null || !this.isOnFloor(state)) return this.no('floor-count-not-waiting', facts);
      const cert = ledger.houseAt(house.stock, windows.certifyWindowS);
      if (cert.kind === 'held') return this.no('floor-already-held', {});
      if (cert.kind !== 'waiting') return this.no('floor-count-not-waiting', facts);
      await this.append(bill, [
        { kind: 'held', version: state.onFloor.version.version, house: house.stock, atS: this.nowS(), by: member.subject, reason: why },
      ]);
      this.arm(await this.nextDeadline());
      return this.yes('floor-count-held', { ...facts, reason: why });
    });
  }

  /** See {@link FloorApi.releaseCount}. */
  @CallSecurity(FloorApiCallers)
  public async releaseCount(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const house = await this.speakersHouse(member);
    if (house === null) return this.no('floor-release-not-speaker', {});
    await this.reconcile();
    return this.inTurn(async () => {
      const bill = await this.billTyped(which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const ledger = new BillLedger(bill);
      const windows = this.windows();
      const state = ledger.stateAt(this.nowS(), windows);
      if (state.onFloor === null || ledger.houseAt(house.stock, windows.certifyWindowS).kind !== 'held') {
        return this.no('floor-not-held', {});
      }
      const now = this.nowS();
      await this.append(bill, [
        { kind: 'released', version: state.onFloor.version.version, house: house.stock, atS: now, by: member.subject },
      ]);
      // A release past the window's end decides the count now.
      await this.reconcileBill(await this.billOrThrow(bill.n), now, windows);
      this.arm(await this.nextDeadline());
      return this.yes('floor-count-released', { house: house.word, n: bill.n });
    });
  }

  /* ─────────────────────────── told once (D33) ─────────────────────────── */

  /**
   * See {@link FloorApi.owedNotices}: every notice of a bill `author` filed
   * that was not told when it happened — worded, and marked told.
   */
  @CallSecurity(FloorApiCallers)
  public async owedNotices(author: string): Promise<Mml[]> {
    await this.reconcile();
    const out: Mml[] = [];
    await this.inTurn(async () => {
      for (const doc of await DocumentApi.findByKey(BILL_KIND, 'author', { eq: author })) {
        if (!doc.getPath().startsWith(`${BILLS}/`)) continue;
        const bill = doc.getData() as unknown as BillRecord;
        const ledger = new BillLedger(bill);
        const told: BillEvent[] = [];
        for (const notice of await this.noticesOf(bill)) {
          if (ledger.told(notice.what)) continue;
          const worded = await CommandApi.wordReason(notice.reason, notice.facts);
          if (worded === null) throw new Error(`FloorLogic: the notice row '${notice.reason}' did not word`);
          out.push(worded.line);
          told.push({ kind: 'told', what: notice.what, atS: this.nowS() });
        }
        if (told.length > 0) await this.refile({ ...bill, events: [...bill.events, ...told] });
      }
    });
    return out;
  }

  /* ─────────────────────────── reconcile (D11) ─────────────────────────── */

  /**
   * ⭐ Append what the clock has made due on every bill, then arm the one
   * wake at the next deadline. Runs in the write turn.
   */
  private async reconcile(): Promise<void> {
    await this.inTurn(async () => {
      const now = this.nowS();
      const windows = this.windows();
      let next: number | null = null;
      for (const bill of await this.allBills()) {
        const t = await this.reconcileBill(bill, now, windows);
        if (t !== null && (next === null || t < next)) next = t;
      }
      this.arm(next);
    });
  }

  /** One bill's due events appended and acted on; the next moment it falls due. */
  private async reconcileBill(bill: BillRecord, now: number, windows: FloorWindows): Promise<number | null> {
    const ledger = new BillLedger(bill);
    const state = ledger.stateAt(now, windows);
    if (state.enacted !== null || bill.events.some((e) => e.kind === 'lapsed')) return null;
    const counts = state.onFloor !== null ? await this.countsOf(state.onFloor.second.vote) : null;
    const due = ledger.due(now, windows, counts);
    if (due.events.length > 0) await this.append(bill, due.events);
    return due.nextS;
  }

  /** The next deadline across the floor, without appending — for the wake after an act. */
  private async nextDeadline(): Promise<number | null> {
    const now = this.nowS();
    const windows = this.windows();
    let next: number | null = null;
    for (const bill of await this.allBills()) {
      const ledger = new BillLedger(bill);
      const state = ledger.stateAt(now, windows);
      if (state.enacted !== null || bill.events.some((e) => e.kind === 'lapsed')) continue;
      const counts = state.onFloor !== null ? await this.countsOf(state.onFloor.second.vote) : null;
      const t = ledger.due(now, windows, counts).nextS;
      if (t !== null && (next === null || t < next)) next = t;
    }
    return next;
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
  private async append(bill: BillRecord, events: BillEvent[]): Promise<BillRecord> {
    let record: BillRecord = { ...bill, events: [...bill.events, ...events] };
    await this.refile(record);
    const told: BillEvent[] = [];
    for (const e of events) {
      const notice = await this.consequenceOf(record, e);
      if (notice !== null && (await this.tellAuthor(record, notice))) {
        told.push({ kind: 'told', what: notice.what, atS: this.nowS() });
      }
    }
    if (told.length > 0) {
      record = { ...record, events: [...record.events, ...told] };
      await this.refile(record);
    }
    return record;
  }

  /** What an event does beyond the record — and the notice it owes the author, if any. */
  private async consequenceOf(bill: BillRecord, e: BillEvent): Promise<Notice | null> {
    switch (e.kind) {
      case 'seconded':
        return { what: `seconded:${e.version}`, reason: 'floor-notice-seconded', facts: { n: bill.n, name: await this.nameOf(e.by) } };
      case 'certified': {
        const house = this.houseOf(e.house);
        if (e.by === 'itself') {
          await this.crawl(`floor:certified:${bill.n}:${e.version}:${e.house}`, 'floor-crawl-certified-itself', {
            house: house.word,
            n: bill.n,
            support: e.support,
            oppose: e.oppose,
          });
        } else {
          await this.crawl(`floor:certified:${bill.n}:${e.version}:${e.house}`, 'floor-crawl-certified-speaker', {
            house: house.word,
            n: bill.n,
          });
        }
        return { what: `carried:${e.version}:${e.house}`, reason: 'floor-notice-carried', facts: { house: house.word, n: bill.n } };
      }
      case 'vetoed':
        await this.crawl(`floor:vetoed:${bill.n}:${e.version}`, 'floor-crawl-vetoed', { n: bill.n });
        return { what: `vetoed:${e.version}`, reason: 'floor-notice-vetoed', facts: { n: bill.n, reason: e.reason } };
      case 'enacted': {
        const second = bill.events.find((x): x is SecondedEvent => x.kind === 'seconded' && x.version === e.version);
        if (second !== undefined) await VoteApi.closeOwned(second.vote);
        await DocumentApi.enactLaw(`${BILLS}/${bill.n}`, LAW_KIND);
        await this.crawl(`floor:enacted:${bill.n}`, 'floor-crawl-enacted', { n: bill.n, how: e.how });
        return { what: 'enacted', reason: 'floor-notice-law', facts: { n: bill.n } };
      }
      case 'lapsed': {
        const onFloor = new BillLedger(bill).stateAt(e.atS, this.windows()).onFloor;
        if (onFloor !== null) await VoteApi.closeOwned(onFloor.second.vote);
        return { what: 'lapsed', reason: 'floor-notice-lapsed', facts: { n: bill.n } };
      }
      default:
        return null;
    }
  }

  /** Every notice the bill's record owes its author, told or not, by what it tells (G12). */
  private async noticesOf(bill: BillRecord): Promise<Notice[]> {
    const out: Notice[] = [];
    for (const e of bill.events) {
      if (e.kind === 'seconded') {
        out.push({ what: `seconded:${e.version}`, reason: 'floor-notice-seconded', facts: { n: bill.n, name: await this.nameOf(e.by) } });
      } else if (e.kind === 'certified') {
        out.push({
          what: `carried:${e.version}:${e.house}`,
          reason: 'floor-notice-carried',
          facts: { house: this.houseOf(e.house).word, n: bill.n },
        });
      } else if (e.kind === 'vetoed') {
        out.push({ what: `vetoed:${e.version}`, reason: 'floor-notice-vetoed', facts: { n: bill.n, reason: e.reason } });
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

  /** Offer a line to every on-air host's crawl, worded by its row (D26). */
  private async crawl(key: string, reason: string, facts: Record<string, unknown>): Promise<void> {
    const worded = await CommandApi.wordReason(reason, facts);
    if (worded === null) throw new Error(`FloorLogic: the crawl row '${reason}' did not word`);
    StreamApi.offerRealmLine({ key, source: 'floor', text: Mml.stripTags(worded.line.toString()) });
  }

  /* ─────────────────────────── the record ─────────────────────────── */

  /** `file` for a draft made by `amend`: the bill's next version, beside the one on the floor. */
  private async fileVersion(
    member: Member,
    n: number,
    body: Record<string, unknown>,
    now: number,
  ): Promise<FloorAnswer> {
    return this.inTurn(async () => {
      const bill = await this.billNumbered(n);
      if (bill === null) return this.no('floor-no-such-bill', { n: String(n) });
      const state = this.stateOf(bill);
      if (state.stage === 'lapsed') return this.no('floor-bill-lapsed', { n });
      if (state.enacted !== null) return this.no('floor-cannot-amend', { n, stage: 'enacted' });
      if (state.onFloor === null) return this.no('floor-not-on-floor', { n });
      const version = bill.versions.length + 1;
      await this.refile({
        ...bill,
        versions: [...bill.versions, { version, body, author: member.subject, filedAtS: now }],
      });
      return this.yes('floor-filed-version', { n, version, onFloor: state.onFloor.version.version });
    });
  }

  /** The bill's state now (D3). */
  private stateOf(bill: BillRecord): BillState {
    return new BillLedger(bill).stateAt(this.nowS(), this.windows());
  }

  /** Is the version on the floor still on it — not enacted, not lapsed? */
  private isOnFloor(state: BillState): boolean {
    return state.stage === 'on-the-floor' || state.stage === 'passed' || state.stage === 'vetoed';
  }

  /** Does the bill await the Prime Minister now — passed, unvetoed, its window open? (The refusal if not.) */
  private awaitsPrimeMinister(
    bill: BillRecord,
    state: BillState,
  ): { ok: true; version: number } | FloorAnswer & { ok: false } {
    if (state.stage === 'passed' && state.onFloor !== null) return { ok: true, version: state.onFloor.version.version };
    if (state.stage === 'enacted-by-silence' && state.enacted !== null) {
      return { ok: false, reason: 'floor-window-closed', facts: { n: bill.n, date: this.dateWords(state.enacted.atS, true) } };
    }
    return { ok: false, reason: 'floor-nothing-awaits', facts: {} };
  }

  /** The bill and its vote on the floor, by the number typed — or the refusal. */
  private async onFloorTyped(
    which: string,
  ): Promise<{ kind: 'on-the-floor'; n: number; vote: number } | { kind: 'refused'; answer: FloorAnswer }> {
    const bill = await this.billTyped(which);
    if (bill instanceof Refusal) return { kind: 'refused', answer: this.no(bill.reason, bill.facts) };
    const state = this.stateOf(bill);
    if (state.onFloor === null || !this.isOnFloor(state)) {
      return { kind: 'refused', answer: this.no('floor-not-on-floor', { n: bill.n }) };
    }
    return { kind: 'on-the-floor', n: bill.n, vote: state.onFloor.second.vote };
  }

  /** The bill a typed number names, or `floor-no-such-bill`. */
  private async billTyped(which: string): Promise<BillRecord | Refusal> {
    const typed = String(which ?? '').trim().replace(/^#/, '');
    const n = /^\d+$/.test(typed) ? Number(typed) : NaN;
    const bill = Number.isInteger(n) && n > 0 ? await this.billNumbered(n) : null;
    return bill ?? new Refusal('floor-no-such-bill', { n: typed });
  }

  private async billNumbered(n: number): Promise<BillRecord | null> {
    const doc = await DocumentApi.read(`${BILLS}/${n}`);
    if (doc === null || doc.getKind() !== BILL_KIND) return null;
    return doc.getData() as unknown as BillRecord;
  }

  /** A bill just filed — re-read; its absence is a defect. */
  private async billOrThrow(n: number): Promise<BillRecord> {
    const bill = await this.billNumbered(n);
    if (bill === null) throw new Error(`FloorLogic: bill ${n} vanished inside its own write turn`);
    return bill;
  }

  /** Every bill filed, lowest number first. */
  private async allBills(): Promise<BillRecord[]> {
    return (await DocumentApi.list(BILLS))
      .filter((d) => d.getKind() === BILL_KIND && d.getPath().startsWith(`${BILLS}/`))
      .map((d) => d.getData() as unknown as BillRecord)
      .sort((a, b) => a.n - b.n);
  }

  /** The highest number filed — 0 for none (after a wipe, the next bill is 1 again). */
  private async highestNumber(): Promise<number> {
    return (await this.allBills()).reduce((top, b) => Math.max(top, b.n), 0);
  }

  private async register(): Promise<FloorRegister> {
    return StuffApi.singleton<FloorRegister>(BILL_REGISTER);
  }

  /** File a bill again — only its growing lists changed (the kind's ledger refuses anything else). */
  private async refile(bill: BillRecord): Promise<void> {
    await (await this.register()).file(bill.n, bill as unknown as Record<string, unknown>);
  }

  /** ⭐ D24: a bill's subject — under the law it amends, or the floor; one across its versions. */
  private subjectPathOf(bill: BillRecord): string {
    const leaf = bill.amends?.split('/').filter(Boolean).pop();
    return leaf !== undefined ? `${FLOOR_SUBJECT}/${leaf}/bill-${bill.n}` : `${FLOOR_SUBJECT}/bill-${bill.n}`;
  }

  /** The one write turn: `step` runs after every earlier one, re-reading what it writes. */
  private inTurn<T>(step: () => Promise<T>): Promise<T> {
    const run = this.turn.then(step, step);
    this.turn = run.catch(() => undefined);
    return run;
  }

  /* ─────────────────────────── the houses ─────────────────────────── */

  /** Each house's count of `vote` now — Capital, Labor, Consumer — with its certification. */
  private async housesOf(vote: number, ledger: BillLedger, windows: FloorWindows): Promise<HouseFigures[]> {
    const rule = this.rule();
    const out: HouseFigures[] = [];
    for (const h of HOUSES) {
      const count = await VoteApi.houseCount(vote, h.stock, rule);
      // ⭐ The figures as a line prints them (Questions 2): weights whole,
      // each side's share of the house's total weight a whole percent.
      const share = (w: number): number => (count.total > 0 ? Math.round((w / count.total) * 100) : 0);
      out.push({
        house: h.word,
        support: Math.round(count.support),
        oppose: Math.round(count.oppose),
        supportShare: share(count.support),
        opposeShare: share(count.oppose),
        present: Math.round(count.present),
        total: Math.round(count.total),
        needed: Math.round(count.quorumNeeded()),
        quorumMet: count.quorumMet(),
        carries: count.carries(),
        certification: this.certificationView(ledger.houseAt(h.stock, windows.certifyWindowS)),
      });
    }
    return out;
  }

  /** Each house's count of `vote`, its ballots as they stand (the ledger moves it in time). */
  private async countsOf(vote: number): Promise<Map<Stock, HouseCount>> {
    const rule = this.rule();
    const out = new Map<Stock, HouseCount>();
    for (const h of HOUSES) out.set(h.stock, await VoteApi.houseCount(vote, h.stock, rule));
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
  private async chamberOf(house: { stock: Stock; word: HouseWord; seat: string }, bills: BillRecord[]): Promise<ChamberView> {
    const now = this.nowS();
    const windows = this.windows();
    const holder = await CompactApi.officeHolderOf(house.seat);
    // ⚠ A seat's "since" is its election's record (W6); a seat filled
    // another way has none to show.
    const speaker =
      holder.kind === 'seated'
        ? { name: (await PlayerApi.storedNameOf(holder.holderPlayerId)) ?? 'somebody no longer on the rolls', since: null }
        : null;
    const roll = await InfluenceApi.rollOf(house.stock);
    const total = roll.reduce((sum, m) => sum + m.scalar, 0);
    const roomPath = `${ROOMS}/${house.word.toLowerCase()}`;
    const room = (await SubjectApi.subjectAt(roomPath)) !== null ? { path: roomPath, readers: await SubjectApi.readersWord(roomPath) } : null;
    const waiting: ChamberView['waiting'] = [];
    const held: ChamberView['held'] = [];
    for (const bill of bills) {
      const ledger = new BillLedger(bill);
      const state = ledger.stateAt(now, windows);
      if (!this.isOnFloor(state)) continue;
      const c = ledger.houseAt(house.stock, windows.certifyWindowS);
      if (c.kind === 'waiting') {
        waiting.push({ n: bill.n, carried: this.dateWords(c.crossedAtS, true), deadline: this.dateWords(c.deadlineS, true) });
      } else if (c.kind === 'held') held.push({ n: bill.n, reason: c.reason, since: this.dateWords(c.sinceS, false) });
    }
    return {
      house: house.word,
      speaker,
      members: roll.length,
      quorum: Math.round(this.rule().quorumShare * total),
      total: Math.round(total),
      room,
      waiting,
      held,
    };
  }

  /** The house the actor is Speaker of — the first, in the houses' order — or null. */
  private async speakersHouse(member: Member): Promise<{ stock: Stock; word: HouseWord; seat: string } | null> {
    for (const h of HOUSES) if (await CompactApi.holdsOffice(member.body, h.seat)) return h;
    return null;
  }

  /** A house by the word typed (`capital`, `labor`, `consumer`), or null. */
  private houseNamed(word: string): { stock: Stock; word: HouseWord; seat: string } | null {
    const answer = GrammarApi.nameAmong(
      String(word ?? '').trim(),
      HOUSES.map((h) => ({ value: h, keywords: [h.word.toLowerCase()], title: h.word.toLowerCase() })),
    );
    return answer.kind === 'one' ? answer.one : null;
  }

  private houseOf(stock: Stock): { stock: Stock; word: HouseWord; seat: string } {
    const h = HOUSES.find((x) => x.stock === stock);
    if (h === undefined) throw new Error(`FloorLogic: '${stock}' is not a house`);
    return h;
  }

  /** The houses' rule, read on use (never cached across a command): the two shares and the ramp. */
  private rule(): HouseRuleShares {
    return {
      carryShare: this.numberSetting(AppSettingKeys.legislatureCarryShare),
      quorumShare: this.numberSetting(AppSettingKeys.legislatureQuorumShare),
      buildPeriodS: this.numberSetting(AppSettingKeys.convictionBuildPeriodSeconds),
    };
  }

  /** The floor's windows, read on use. */
  private windows(): FloorWindows {
    return {
      secondLapseS: this.numberSetting(AppSettingKeys.legislatureSecondLapseSeconds),
      floorLapseS: this.numberSetting(AppSettingKeys.legislatureFloorLapseSeconds),
      certifyWindowS: this.numberSetting(AppSettingKeys.legislatureCertifyWindowSeconds),
      vetoWindowS: this.numberSetting(AppSettingKeys.legislatureVetoWindowSeconds),
    };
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
  private async nameOf(identityPath: string): Promise<string> {
    const playerId = identityPath.split('/').filter(Boolean).pop() ?? '';
    return (await PlayerApi.storedNameOf(playerId)) ?? 'somebody no longer on the rolls';
  }

  /**
   * The law at `/compact/law/**` named by `word` — its leaf (a leaf is
   * unique across the tree), through the one naming rule; none, or several,
   * is no law.
   */
  private async lawNamed(word: string): Promise<{ path: string; data: Record<string, unknown> } | null> {
    const laws = (await DocumentApi.list(LAW_ROOT)).filter((d) => d.getKind() === LAW_KIND);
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
