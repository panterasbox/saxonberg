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
import type { Stock } from '../../../lib/standing/InfluenceStanding';
import type Avatar from '../../../lib/character/Avatar';
import type FloorRegister from '../registry/FloorRegister';
import type {
  BillPosition,
  BillVersionLine,
  BillView,
  FloorAnswer,
  FloorDocket,
  HouseFigures,
  HouseWord,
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
 * word — in the order every line prints them.
 */
const HOUSES: ReadonlyArray<{ stock: Stock; word: HouseWord }> = [
  { stock: 'capital', word: 'Capital' },
  { stock: 'producer', word: 'Labor' },
  { stock: 'consumer', word: 'Consumer' },
];

/** A bill's version as frozen at filing. */
interface BillVersion {
  version: number;
  /** The law text — a `law` document's data. */
  body: Record<string, unknown>;
  /** Who filed it (an identity path). */
  author: string;
  filedAtS: number;
}

/** A version seconded: its vote opened, and it is on the floor. */
interface SecondedEvent {
  kind: 'seconded';
  version: number;
  /** Who seconded it (an identity path). */
  by: string;
  atS: number;
  /** The version's vote. */
  vote: number;
}

/** What has happened to a bill — the events this build knows (W5 and W6 add theirs). */
type BillEvent = SecondedEvent;

/** A bill's record, as its document holds it. */
interface BillRecord {
  n: number;
  title: string;
  target: string;
  amends?: string;
  author: string;
  filedAtS: number;
  versions: BillVersion[];
  events: BillEvent[];
  wipedWithAccounts: true;
}

/**
 * ⭐ Every stage a bill can be in (D3) — a pure function of its versions,
 * its events and the clock. This build reaches *seeking a second*, *on the
 * floor* and the lapse without a second; the rest are W5's.
 */
type BillStage =
  | 'seeking-a-second'
  | 'on-the-floor'
  | 'passed'
  | 'signed'
  | 'enacted-by-silence'
  | 'vetoed'
  | 'overridden'
  | 'enacted'
  | 'lapsed';

/** A bill's state at one moment: its stage, the version on the floor, the version seeking a second. */
interface BillState {
  stage: BillStage;
  /** The version on the floor and its second, or null. */
  onFloor: { version: BillVersion; second: SecondedEvent } | null;
  /** The newest version seeking a second (and not lapsed), or null. */
  pending: BillVersion | null;
  /** When the bill lapsed, for a lapsed one. */
  lapsedAtS: number | null;
}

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
}

/**
 * The legislature: bills and their lifecycle, the houses' counts and
 * certification, the elections of the houses' Speakers (floor D1). Its
 * votes are the vote substrate's (`VoteApi.askOwned` and the statics gated
 * to this class), and its records are `bill` and `election` documents filed
 * by the legislature's register.
 *
 * ⭐ Stateless but for one write chain (D2, D11): every write that reads a
 * bill and files it again runs in one turn, the bill re-read inside it, so
 * two acts on one bill never file over each other — and a new bill's number
 * is the highest filed plus one, read inside the same turn (after a wipe it
 * starts again at 1).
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
    const now = this.nowS();
    const lapseS = this.secondLapseS();
    const out: FloorDocket = { seeking: [], floor: [], awaiting: [], recently: [] };
    const recent: Array<{ at: number; row: RecentBill }> = [];
    for (const bill of await this.allBills()) {
      const state = this.stateOf(bill, now, lapseS);
      if (state.stage === 'seeking-a-second' && state.pending !== null) {
        out.seeking.push({
          n: bill.n,
          title: bill.title,
          author: await this.nameOf(state.pending.author),
          filed: this.dateWords(state.pending.filedAtS, false),
          seconder: null,
          houses: null,
        });
      } else if (state.stage === 'on-the-floor' && state.onFloor !== null) {
        out.floor.push({
          n: bill.n,
          title: bill.title,
          author: await this.nameOf(state.onFloor.version.author),
          filed: this.dateWords(state.onFloor.version.filedAtS, false),
          seconder: await this.nameOf(state.onFloor.second.by),
          houses: await this.housesOf(state.onFloor.second.vote),
        });
      } else if (state.stage === 'lapsed') {
        recent.push({
          at: state.lapsedAtS ?? 0,
          row: { n: bill.n, how: 'lapsed-unseconded', days: Math.round(lapseS / 86_400) },
        });
      }
    }
    out.recently = recent.sort((a, b) => b.at - a.at).map((r) => r.row);
    return out;
  }

  /** See {@link FloorApi.bill}. */
  @CallSecurity(FloorApiCallers)
  public async bill(which: string): Promise<BillView | Refusal> {
    const bill = await this.billTyped(which);
    if (bill instanceof Refusal) return bill;
    const state = this.stateOf(bill, this.nowS(), this.secondLapseS());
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
    const houses = state.onFloor !== null ? await this.housesOf(state.onFloor.second.vote) : null;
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
      supporting,
      opposing,
      discussion: this.subjectPathOf(bill).split('/').pop() ?? '',
    };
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
      return this.yes('floor-filed', { n, title });
    });
  }

  /** See {@link FloorApi.second}. */
  @CallSecurity(FloorApiCallers)
  public async second(which: string): Promise<FloorAnswer> {
    const member = this.member();
    return this.inTurn(async () => {
      const bill = await this.billTyped(which);
      if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
      const state = this.stateOf(bill, this.nowS(), this.secondLapseS());
      if (state.stage === 'lapsed') return this.no('floor-bill-lapsed', { n: bill.n });
      if (state.pending === null) {
        return state.onFloor !== null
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
      await this.refile({ ...bill, events: [...bill.events, event] });
      // ⭐ N3, D7: the old version leaves the floor when the new one is
      // seconded — its vote ends, and no position carries.
      if (state.onFloor !== null) await VoteApi.closeOwned(state.onFloor.second.vote);
      return this.yes('floor-seconded', { n: bill.n });
    });
  }

  /** See {@link FloorApi.hold}. */
  @CallSecurity(FloorApiCallers)
  public async hold(which: string, side: 'support' | 'oppose'): Promise<FloorAnswer> {
    if (side !== 'support' && side !== 'oppose') throw new Error(`FloorApi.hold: '${String(side)}' is not a side`);
    const member = this.member();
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
    return this.yes(side === 'support' ? 'floor-supported' : 'floor-opposed', { n: onFloor.n });
  }

  /** See {@link FloorApi.drop}. */
  @CallSecurity(FloorApiCallers)
  public async drop(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const onFloor = await this.onFloorTyped(which);
    if (onFloor.kind === 'refused') return onFloor.answer;
    if (!member.compact) return this.no('floor-not-compact', {});
    if (!(await VoteApi.drop(onFloor.vote))) return this.no('floor-no-position', { n: onFloor.n });
    return this.yes('floor-dropped', { n: onFloor.n });
  }

  /** See {@link FloorApi.amend}. */
  @CallSecurity(FloorApiCallers)
  public async amend(which: string): Promise<FloorAnswer> {
    const member = this.member();
    const bill = await this.billTyped(which);
    if (bill instanceof Refusal) return this.no(bill.reason, bill.facts);
    const state = this.stateOf(bill, this.nowS(), this.secondLapseS());
    if (state.stage === 'lapsed') return this.no('floor-cannot-amend', { n: bill.n, stage: 'lapsed' });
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
      const state = this.stateOf(bill, now, this.secondLapseS());
      if (state.stage === 'lapsed') return this.no('floor-bill-lapsed', { n });
      if (state.onFloor === null) return this.no('floor-not-on-floor', { n });
      const version = bill.versions.length + 1;
      await this.refile({
        ...bill,
        versions: [...bill.versions, { version, body, author: member.subject, filedAtS: now }],
      });
      return this.yes('floor-filed-version', { n, version, onFloor: state.onFloor.version.version });
    });
  }

  /**
   * ⭐ A bill's state at `now` (D3): pure — its versions, its events and the
   * clock. A version is on the floor once seconded, until a later one is; a
   * version seeking a second lapses `lapseS` after it was filed; a bill with
   * none on the floor whose newest version has lapsed has lapsed.
   */
  private stateOf(bill: BillRecord, now: number, lapseS: number): BillState {
    let second: SecondedEvent | null = null;
    for (const e of bill.events) {
      if (e.kind !== 'seconded') throw new Error(`FloorLogic: bill ${bill.n} has an event this build does not know: ${String((e as { kind?: unknown }).kind)}`);
      if (second === null || e.version > second.version) second = e;
    }
    const seconded = new Set(bill.events.map((e) => e.version));
    const onFloor = second === null ? null : { version: this.versionOf(bill, second.version), second };
    const floorVersion = onFloor?.version.version ?? 0;
    const newest = [...bill.versions].sort((a, b) => b.version - a.version)[0];
    if (newest === undefined) throw new Error(`FloorLogic: bill ${bill.n} has no version`);
    const waiting = newest.version > floorVersion && !seconded.has(newest.version) ? newest : null;
    const pending = waiting !== null && now < waiting.filedAtS + lapseS ? waiting : null;
    if (onFloor !== null) return { stage: 'on-the-floor', onFloor, pending, lapsedAtS: null };
    if (pending !== null) return { stage: 'seeking-a-second', onFloor: null, pending, lapsedAtS: null };
    return { stage: 'lapsed', onFloor: null, pending: null, lapsedAtS: newest.filedAtS + lapseS };
  }

  private versionOf(bill: BillRecord, version: number): BillVersion {
    const v = bill.versions.find((x) => x.version === version);
    if (v === undefined) throw new Error(`FloorLogic: bill ${bill.n} names version ${version}, which it does not have`);
    return v;
  }

  /** The bill and its vote on the floor, by the number typed — or the refusal. */
  private async onFloorTyped(
    which: string,
  ): Promise<{ kind: 'on-the-floor'; n: number; vote: number } | { kind: 'refused'; answer: FloorAnswer }> {
    const bill = await this.billTyped(which);
    if (bill instanceof Refusal) return { kind: 'refused', answer: this.no(bill.reason, bill.facts) };
    const state = this.stateOf(bill, this.nowS(), this.secondLapseS());
    if (state.onFloor === null) return { kind: 'refused', answer: this.no('floor-not-on-floor', { n: bill.n }) };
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

  /** Each house's count of `vote` now — Capital, Labor, Consumer. */
  private async housesOf(vote: number): Promise<HouseFigures[]> {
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
      });
    }
    return out;
  }

  /** The houses' rule, read on use (never cached across a command): the two shares and the ramp. */
  private rule(): HouseRuleShares {
    return {
      carryShare: this.numberSetting(AppSettingKeys.legislatureCarryShare),
      quorumShare: this.numberSetting(AppSettingKeys.legislatureQuorumShare),
      buildPeriodS: this.numberSetting(AppSettingKeys.convictionBuildPeriodSeconds),
    };
  }

  private secondLapseS(): number {
    return this.numberSetting(AppSettingKeys.legislatureSecondLapseSeconds);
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
    return {
      body: actor,
      subject,
      homeKey: subject.split('/').filter(Boolean).pop() ?? '',
      compact,
      playerIds: user ? [...user.playerIds] : [],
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

  private no(reason: string, facts: Record<string, unknown>): FloorAnswer {
    return { ok: false, reason, facts };
  }
}
