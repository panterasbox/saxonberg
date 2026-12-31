/**
 * @internal — the logic singleton behind `ContractApi`. Registers at
 * `/platform/idea/api/contract`; methods admit only the `ContractApi` face. Extends
 * `ApiLogic` (residency-exempt). All real logic lives in module-private
 * free functions (the `BankingLogic`/`EmploymentLogic` precedent — no
 * gated `this.x()` self-calls).
 *
 * **Stateless** — no watch index, no warm cache: with turn-in verification
 * every touchpoint reads `ContractRecord` by finder and judges the
 * petition against modeled state at that moment. Expiry is lazy-on-read
 * (`expireStale` at every touchpoint — the withdrawal-quota / residency
 * observe-first posture; conservation makes laziness safe, the held stake
 * sits in a real account `reconcile` counts while nobody looks).
 */

import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import { StuffApi } from "../../../api/stuff";
import LedgerEntry from "../../../lib/banking/LedgerEntry";
import { Terms } from "../../../lib/banking/Terms";
import { Template } from "../../../lib/stuff/Template";
import { Zone } from "../../../lib/zone/Zone";
import Locality from "../Locality";
import { MixinApi } from "../../../api/mixin";
import { Currency, BankingApi, Money, Account } from "../../../api/banking";
import { PlayerApi } from "../../../api/player";
import { ParcelApi } from "../../../api/parcel";
import { EmploymentApi } from "../../../api/employment";
import type { Business as BusinessShape } from "../Business";
import { ExecutionContextApi } from "../../../api/execution-context";
import { WorldClockApi } from "../../../api/worldclock";
import { PersistApi } from "../../../api/persist";
import { Collections } from "../../../lib/persistence/Collections";
import { SecurityApi } from "../../../api/security";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../../lib/config/AppSettings";
import { Condition } from "../../../lib/employment/Condition";
import type { ConditionData } from "../../../lib/employment/Condition";
import {
  ContractRecord,
  type ContractParty,
  type ContractState,
} from "../../../lib/employment/ContractRecord";
import {
  ContractEvent,
  type ContractEventKind,
} from "../../../lib/employment/ContractEvent";
import { Creature } from "../../../lib/creature/Creature";
import type {
  GigSpec,
  PostGigResult,
  ClaimResult,
  AbandonResult,
  FulfillResult,
  CompleteResult,
} from "../../../api/contract";
import { Stuff } from "../../../lib/stuff/Stuff";
import { Refusal } from "../../../lib/errors";
import { SerialQueue } from "../../../lib/SerialQueue";
import { CategoryMeasure } from '../../../lib/employment/CategoryMeasure';
import { ContainmentApi } from "../../../api/containment";
import { DocumentApi } from "../../../api/document";
import { AccessApi } from "../../../api/access";
import { GrammarApi } from "../../../api/grammar";
import { GroupApi } from "../../../api/group";
import { TemplateApi } from "../../../api/template";
import type { ParcelOwner } from "../../../lib/parcel/ParcelRecord";
import { SocialApi } from "../../../api/social";
import { EARTH_LIKE } from "../../../lib/time/CelestialProfile";
import type { Bank } from "../../../lib/banking/Bank";
import type { Container } from "../../../lib/spatial/Container";
import type { Containable } from "../../../lib/spatial/Containable";
import type {
  ContractKind,
  CreditRung,
  CreditSecurity,
  CreditTermsData,
} from "../../../lib/employment/CreditTerms";
import { DiagnosticApi } from "../../../api/diagnostics";
import type { ChattelOwner } from "../../../lib/chattel/ChattelRecord";
import type { RemittanceSplit } from "../../../lib/banking/Charge";
import type JobBoard from "../../thing/JobBoard";
import type { FrontPlayGig, FrontPlayGood, FrontPlayList } from "@saxonberg/types";
import type { ParLine } from "../../../lib/employment/ParLine";

const ContractApiCallers = SecurityPolicies.FromModule(
  "/api/contract#ContractApi",
);


/** One game-hour in game-seconds (the expiry math). */
const ONE_GAME_HOUR_S = 3_600;

/** How deep the downward destination search descends (chests in rooms). */
const MAX_SEARCH_DEPTH = 6;

/** Persistence is required for every contract touchpoint. */
function active(): boolean {
  return PersistApi.isConnected();
}

/** Game-time seconds, or 0 when no world clock is running. */
function worldSeconds(): number {
  try {
    return WorldClockApi.getNow().rawValue();
  } catch {
    return 0;
  }
}

/** A dial read; unwarmed/unseeded (throw or empty) → the fallback. */
function dial(key: string, fallback: number): number {
  try {
    const v = AppApi.setting(key);
    if (v === "") return fallback;
    const raw = Number(v);
    return Number.isFinite(raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

/** The acting principal as a live Stuff, or null (unattributable). */
function actor(): Stuff | null {
  const author = ExecutionContextApi.getActingAuthor() as Stuff | null;
  if (author) return author;

  /*
   * ⭐ An NPC driving ITSELF.
   *
   * `getActingAuthor` refuses any chain containing a forced frame, and
   * that is right for AUTHORSHIP: a forced command may have been made to
   * run by somebody else, and a provenance row that named the wrong
   * person would be worse than none.
   *
   * But it made contracts the outlier in the economy. Every other
   * economic act an NPC performs — `buy` and `consign`, both of which
   * move real money — resolves its principal from the command GIVER and
   * the wallet's active account, and works. ⚠⚠ Found by DRIVING: the
   * supply brains' `job post` came back *"no attributable poster"* and
   * the whole labor market was inert, on a build whose second purpose is
   * that labor market. No unit test would have caught it, because no
   * unit test posts through a brain.
   *
   * ⚠ The narrowing is what makes it safe: a chain whose frames do not
   * all share ONE giver is still unattributable, so a forced command
   * somebody else caused is refused exactly as it was.
   */
  const commands = ExecutionContextApi.getCommandStack();
  if (commands.length === 0) return null;
  const givers = new Set(commands.map((c) => c.context.commandGiver));
  return givers.size === 1
    ? ((commands[0]!.context.commandGiver as Stuff) ?? null)
    : null;
}

/** The acting principal's durable key, or "". */
function actorKey(): string {
  return actor()?.getIdentityPath() ?? "";
}

/** Append one event row (money legs live in bank_ledger; txId links). */
async function appendEvent(
  contractId: string,
  event: ContractEventKind,
  fields: Partial<
    Pick<ContractEvent, "actor" | "counterparty" | "txId" | "memo" | "actId" | "causeId">
  > = {},
): Promise<void> {
  const act = ExecutionContextApi.getCurrentAct();
  const row = new ContractEvent();
  row.actId = fields.actId ?? act?.actId ?? "";
  row.causeId = fields.actId !== undefined ? (fields.causeId ?? null) : (act?.causeId ?? null);
  row.contractId = contractId;
  row.event = event;
  row.actor = fields.actor ?? actorKey() ?? "system";
  row.counterparty = fields.counterparty ?? "";
  row.txId = fields.txId ?? "";
  row.memo = fields.memo ?? "";
  row.at = WorldClockApi.getNow().rawValue();
  row.realAt = Date.now();
  await row.save();
}

/** Stamp the record's audit clock and save. */
async function saveRecord(record: ContractRecord): Promise<void> {
  record.realAt = Date.now();
  await record.save();
}

/**
 * ⭐⭐ **The contract's order** (money-sweep D3). A stored record is re-read
 * per call, so two commands, a tick and an NPC can each hold a copy: every
 * transition that money follows — a claim, a completion, a breach, an
 * expiry, a repayment — re-reads the record, checks it, flips it and saves
 * it inside ONE section per contract, and the section ENDS before any money
 * moves. A second arrival waits its turn, finds the flipped state, and
 * answers that state's own refusal. A money refusal after the claim puts the
 * record back; it never waits on another section to do it.
 *
 * ⭐ The section is the row's OWN turn (`Document.inTurn`), so it is one line
 * for the row whoever changes it, and a reload of this file starts no second.
 * Not `amend`: a refusal here saves nothing, and a row that is gone stays gone.
 *
 * ⚠ Innermost but for the ledger: a section here reads and writes contract
 * rows only — never a posting, never another queue (SerialQueue's rule), and
 * never the same row's turn again.
 *
 * Read `contractId` fresh in its turn, let `flip` check it and change it —
 * `false` refuses and saves nothing — and save. The flipped record, or `null`
 * when there is none or `flip` refused. ⚠ Every write of a row that already
 * stands goes through here: a save of a copy read earlier writes back
 * whatever another turn changed since.
 */
async function flipRecord(
  contractId: string,
  flip: (fresh: ContractRecord) => boolean,
): Promise<ContractRecord | null> {
  const row = await contractAt(contractId); // the turn is the row's, so its id first
  if (!row) return null;
  return row.inTurn(async () => {
    const fresh = await contractAt(contractId);
    if (!fresh || !flip(fresh)) return null;
    await saveRecord(fresh);
    return fresh;
  });
}

/** Claim a transition of `contractId` (D3): {@link flipRecord}, and a gig's paper follows its row. */
async function claimRecord(
  contractId: string,
  flip: (fresh: ContractRecord) => boolean,
): Promise<ContractRecord | null> {
  const flipped = await flipRecord(contractId, flip);
  // ⭐ The paper follows the row (paths D11) — after the section ends, so
  // the contract's section never waits on the board's.
  if (flipped) await followPaper(flipped);
  return flipped;
}

/* ─────────────── the gig's paper — `<board>/gigs/<n>` (paths D11) ─────────────── */

/** The kept kind a gig's paper is filed as. */
const GIG_KIND = "gig";

/**
 * What the board shows of a gig, as its paper: the work, the reward, where
 * it stands and the contract it is the paper of. `wipedWithAccounts` sends
 * it with its contract row at the nightly reset (the `contracts`
 * collection is wiped; a paper must not outlive its record).
 */
function paperOf(record: ContractRecord): Record<string, unknown> {
  return {
    contract: record.contractId,
    state: record.state,
    act: record.actPhrase(),
    rewardMinor: record.rewardMinor,
    claimMode: record.claimMode,
    wipedWithAccounts: true,
  };
}

/**
 * Re-file a numbered gig's paper from its row. ⭐ **One board's papers in
 * order** (paths D11): a paper is filed and re-filed inside its BOARD's turn
 * ({@link DocumentApi.keptTurns}), its row re-read fresh inside it, so two
 * transitions of one gig (a claim, then its lapse) can never land on the
 * paper out of order. Never inside the contract's section (SerialQueue's
 * lock order).
 */
async function followPaper(record: ContractRecord): Promise<void> {
  if (record.kind !== "gig" || record.n === undefined || record.boardPath === "") return;
  const n = record.n;
  await DocumentApi.keptTurns(GIG_KIND).run(record.boardPath, async () => {
    const fresh = (await contractAt(record.contractId)) ?? record;
    await DocumentApi.fileKept(GIG_KIND, fresh.boardPath, paperOf(fresh), { n });
  });
}

/**
 * ⭐ File a new gig's paper under its board — the board's next number, in
 * the board's turn — stamp the number and the path on the row, and, on a
 * board kept for one group, keep the paper to that group's members (D7's
 * mechanism: the record's own readers, set IN the filing, before the paper
 * is written — finalize #5).
 */
async function fileFirstPaper(record: ContractRecord, rules: BoardRules | null): Promise<void> {
  const audience = rules?.audience ?? null;
  const filed = await DocumentApi.keptTurns(GIG_KIND).run(record.boardPath, () =>
    DocumentApi.fileKept(GIG_KIND, record.boardPath, paperOf(record), {
      n: "next",
      ...(audience !== null ? { readers: { mode: "private" as const, allow: audience } } : {}),
    }),
  );
  record.n = filed.n ?? undefined;
  record.path = filed.path;
  const stamped = await flipRecord(record.contractId, (r) => {
    r.n = record.n;
    r.path = record.path;
    return true;
  });
  // Somebody claimed it while its paper was being filed: their transition
  // found no paper to write on, so the paper follows now.
  if (stamped && stamped.state !== record.state) await followPaper(stamped);
}

/**
 * ⭐ A board's rules (paths D12): who may use it and what a posting pays.
 * Read from the board when it stands in the world — else from its ROW, by
 * path (finalize #4): a board nobody has loaded keeps its rules all the
 * same, and is never read as open because it is not resident.
 */
interface BoardRules {
  /** The board in a sentence: the live fixture, or a reference by its row's name. */
  board: JobBoard | { stuffId: string; displayName: string };
  /** The group whose members alone may use it, by path — null: anyone. */
  audience: string | null;
  /** What a posting here pays the board's holder. */
  fee: Money;
  /** The title the fee is paid to: over the place it stands in, else over its row's path. */
  holder(): Promise<ParcelOwner | null>;
}

/** How far a board row's `extends:` chain is followed for its rules. */
const BOARD_EXTENDS_DEPTH = 8;

/** The rules of the board at `boardPath` (see {@link BoardRules}) — null when no board stands or is authored there. */
async function boardRulesAt(boardPath: string): Promise<BoardRules | null> {
  if (boardPath === "") return null;
  const { default: JobBoardClass } = await import("../../thing/JobBoard");
  const found = StuffApi.findAllByTemplatePath(boardPath)[0] ?? null;
  if (found instanceof JobBoardClass) {
    return { board: found, audience: found.getAudience(), fee: found.getPostingFee(), holder: () => found.getHolder() };
  }
  // Not in the world: the row's authored rules, its `extends:` chain followed.
  let row = await Template.findByPath(boardPath);
  if (row === null) return null;
  let audience: unknown;
  let fee: unknown;
  for (let depth = 0; row !== null && depth < BOARD_EXTENDS_DEPTH; depth++) {
    const data = row.data ?? {};
    audience ??= data.audience;
    fee ??= data.postingFee;
    if (typeof row.extends !== "string" || row.extends === "") break;
    row = await Template.findByPath(row.extends);
  }
  const named = await TemplateApi.presentationOf(boardPath);
  return {
    board: { stuffId: "", displayName: named?.definite() ?? "the board" },
    audience: typeof audience === "string" && audience.trim() !== "" ? audience.trim() : null,
    fee: BankingApi.money(typeof fee === "number" && Number.isFinite(fee) && fee > 0 ? fee : 0),
    holder: () => ParcelApi.ownerOf(boardPath),
  };
}

/** May `person` see a board's gigs, post to it and claim from it? Nobody unnamed may use a board kept for a group. */
async function mayUseBoard(rules: BoardRules | null, person: Stuff | null): Promise<boolean> {
  if (rules === null || rules.audience === null) return true;
  if (person === null) return false;
  return GroupApi.isMember(person.getIdentityPath() ?? "", rules.audience);
}

/**
 * The refusal a person who may not use the board is given: it is for the
 * members of its group, named by the group's title — or by its path when
 * no group stands there to have one.
 */
async function membersOnlyRefusal(rules: BoardRules): Promise<Refusal> {
  const path = rules.audience ?? "";
  const named = await GroupApi.nameOf(path);
  const leaf = path.split("/").filter(Boolean).pop() ?? path;
  return new Refusal("job-board-members-only", { board: rules.board, group: named === leaf ? path : named });
}

/**
 * ⭐ The account a board's posting fee is paid into — its holder's (paths
 * D12; the requirements: *the posting fee goes to the board's holder*). A
 * player holds one already or is not paid (no silent sign-up — the gig
 * payout's rule); a business is paid into its operating account; any other
 * organization into its own, opened where the fee comes from (*your first
 * account opens where your first money comes from*). A group, an office or
 * untitled ground keeps no account: null.
 */
async function feePayeeOf(rules: BoardRules, payerAccountId: string): Promise<string | null> {
  const holder = await rules.holder();
  if (holder === null) return null;
  if (holder.kind === "player") return BankingApi.primaryAccountIdOf(holder.templatePath);
  if (holder.kind !== "organization") return null;
  const org = await StuffApi.singleton<Stuff>(holder.templatePath);
  if (MixinApi.isBusiness(org)) {
    // Custody is the business's authored banksAt (never a default).
    return org.getBanksAt() ? EmploymentApi.operatingAccountOf(org) : null;
  }
  const own = await BankingApi.primaryAccountIdOf(holder.templatePath);
  if (own) return own;
  const custodian = await BankingApi.custodianOf(payerAccountId);
  if (!custodian) return null;
  return BankingApi.ensureVenueAccount(holder.templatePath, custodian, "", BankingApi.compactCurrency());
}

/**
 * Resolve the destination — live instance first, else the residency
 * re-clone path (`singletonOrClone`: an evicted room re-materializes on
 * demand). Null when the path names nothing buildable.
 */
async function resolveDestination(path: string): Promise<Stuff | null> {
  // ⚠ The multi-instance form, for the same reason the item check uses
  // it: fixtures are SHARED ROWS. One `/trade/haulage/thing/receiving-
  // bench` row stands in every venue that receives goods, so the
  // singleton lookup throws the day a second venue has one — and the
  // throw would land inside a forced NPC command, where it is invisible.
  const live = StuffApi.findAllByTemplatePath(path)[0];
  if (live) return live;
  try {
    return await StuffApi.singletonOrClone<Stuff>(path);
  } catch {
    return null;
  }
}

/**
 * Find a **delivered** matching item at the destination — a bounded
 * viewer-blind containment read (never a world scan): the destination's
 * contents (recursive, skipping Creatures — a carried item is not
 * delivered) plus, for a Placing fixture, the items placed on it. Each
 * candidate is confirmed with the authoritative `Condition.holdsFor`.
 */
/**
 * How much of what the condition asks for is delivered at `dest` — the
 * `supply` tally. ⭐ A COUNT of things for a kind, and a measured
 * QUANTITY for a category: six litres of gin is six litres whether it
 * arrived in one demijohn or eight bottles, which is the whole point of
 * letting a contract say what the business wants.
 *
 * ⭐ The same walk as {@link findDeliveredItemAt}, counting instead of
 * short-circuiting. It is a separate function rather than a flag because
 * the two questions differ in cost: delivery stops at the first hit and
 * supply cannot.
 *
 * ⚠ `Stackable` goods are refused by `matchesItem`, so this counts
 * DISCRETE things — ten lumps of ore, not a merged stack of ten. That is
 * the same identity rule crates exist for, and it is why a supply gig
 * for something fungible is unpostable rather than unverifiable.
 */
function countDeliveredItemsAt(
  dest: Stuff,
  condition: ConditionData,
  depth = 0,
): number {
  let found = 0;
  if (MixinApi.isPlacing(dest)) {
    for (const item of dest.getPlaced()) {
      if (
        new Condition(condition).matchesItem(item) &&
        new Condition(condition).holdsFor(item)
      ) {
        found += contributionOf(condition, item);
      }
      // What rests on the destination counts what it holds (a bag of limes
      // on the bench — front-page W8).
      if (depth <= MAX_SEARCH_DEPTH) found += countDeliveredItemsAt(item, condition, depth + 1);
    }
  }
  if (depth > MAX_SEARCH_DEPTH || !MixinApi.isContainer(dest)) return found;
  for (const item of dest.getContents()) {
    if (item instanceof Creature) continue;
    if (
      new Condition(condition).matchesItem(item) &&
      new Condition(condition).holdsFor(item)
    ) {
      found += contributionOf(condition, item);
    }
    found += countDeliveredItemsAt(item, condition, depth + 1);
  }
  return found;
}

/**
/**
 * ⚠ The longest gap a single sample may credit. The far-past guard the
 * condition reconciles already use: a world that was down overnight must
 * not pay a night's wages to somebody who logged out in the right
 * doorway. Comfortably longer than the sweep interval, so an ordinary
 * missed tick still pays in full.
 */
const MAX_WATCH_SAMPLE_SEC = 900;

/**
 * ⭐⭐⭐ **The watch reconcile — a guard is paid for being there, and
 * being there is something the engine can see without being told.**
 *
 * ⚠⚠ This replaced a `watch` VERB, and the reasoning is the build's
 * sharpest correction. Typing `watch` never made anybody keep watch; it
 * marked an intention, and the engine then trusted it. But the clause is
 * *"be at place P for N hours"*, and where somebody is standing is a
 * fact the engine already holds. So there is no verb, no engagement and
 * nothing to remember to type: you claim the gig, you go and stand at
 * the post, and the contract notices.
 *
 * ⭐ **The `AttendanceEngagement` precedent decided it.** A shopkeeper
 * does not type `attend` — attendance starts because a customer arrived
 * and the roster says who is on shift. Standing a post is the same
 * shape, and it should not have needed a word.
 *
 * ⭐⭐ **And the hands-free rule got better by losing its rule.** The old
 * engagement CLAIMED `body`/`hands`/`attention`, so the game refused to
 * let you craft while on watch. Now nothing refuses: craft if you like —
 * those minutes simply do not count. That is the same doctrine as the
 * guard who was robbed blind and still gets paid. **The engine measures
 * presence, not virtue**, and a bad guard is expressed by a short
 * paycheque instead of by a prohibition somebody had to write.
 */
async function reconcileWatchesImpl(): Promise<number> {
  if (!active()) return 0;
  const now = worldSeconds();
  if (now <= 0) return 0;
  let credited = 0;
  for (const { contractId, claimant } of await watchesStanding()) {
    // In the row's turn: a completion or a lapse since the list was read
    // stands, and the sample goes to nobody else's claim. The paper says
    // nothing of the time served, so it is not filed again for a sample.
    await flipRecord(contractId, (record) => {
      const condition = conditionOf(record);
      if (record.state !== "claimed" || record.claimant !== claimant || !condition) return false;
      const seen = record.watchSeenSec ?? 0;
      // ⚠ First sight stamps and pays nothing — the first-touch rule. An
      // unstamped record is a gig just claimed, not an eight-hour vigil.
      const elapsed = seen > 0 ? Math.min(now - seen, MAX_WATCH_SAMPLE_SEC) : 0;
      record.watchSeenSec = now;
      if (elapsed > 0 && standingThePost(record, condition)) {
        record.watchedSec = (record.watchedSec ?? 0) + elapsed;
        credited++;
      }
      return true;
    });
  }
  return credited;
}

/**
 * Is the claimant, right now, at the post with their hands free?
 *
 * ⚠ Deliberately three cheap facts and no fourth. Whether they were
 * *watching* is not a modelled thing and must never be guessed at.
 */
function standingThePost(
  record: ContractRecord,
  condition: ConditionData,
): boolean {
  const worker = claimantStuff(record);
  if (!worker) return false; // logged out, or not resident — nobody is there
  if (!MixinApi.isContainable(worker)) return false;
  if (worker.getContainer()?.getTemplatePath() !== condition.destinationPath) {
    return false;
  }
  // ⭐ Hands free, expressed as the absence of any other engagement
  // rather than as a rule about which acts a guard may perform. Hewing
  // takes your hands; while it does, you are not standing a post.
  if (MixinApi.isEngaged(worker) && worker.getEngagements().length > 0) {
    return false;
  }
  return true;
}

/**
 * The live body behind a claimant key, or null when nobody is standing
 * there.
 *
 * ⭐ Online, not merely in the world: a guard who logged out is not at
 * their post, so a claimant with nobody on the line should accrue nothing. The absent case and the not-here case are the same case.
 */
function claimantStuff(record: ContractRecord): Stuff | null {
  return record.claimant ? PlayerApi.connectedAvatarAt(record.claimant) : null;
}

/** Whether the condition is satisfied at `dest` — one, or a tally. */
function conditionHoldsAt(dest: Stuff, condition: ConditionData): boolean {
  // ⭐ A courier run never holds at a bench on its own (D83): it holds when
  // one of its house's goods orders settles with goods from the supplier,
  // and that order's settle pays it ({@link payCourierRun}).
  if (condition.template === 'courier') return false;
  if (condition.template === 'clean') {
    // ⭐ A `clean` clause names the place itself (its floor) or a thing in
    // it (a hearth, a garment brought there); either way it holds when the
    // subject is clean NOW (cleanliness D30).
    const clause = new Condition(condition);
    if (
      condition.item.kind === 'template' &&
      condition.item.path === condition.destinationPath
    ) {
      return clause.cleanHolds(dest);
    }
    return (
      findDeliveredItemAt(dest, condition, 0, (item) => clause.cleanHolds(item)) !==
      null
    );
  }
  if (condition.template === 'supply') {
    return (
      countDeliveredItemsAt(dest, condition) >= new Condition(condition).countOf()
    );
  }
  return findDeliveredItemAt(dest, condition) !== null;
}

function findDeliveredItemAt(
  dest: Stuff,
  condition: ConditionData,
  depth = 0,
  accept: (item: Stuff) => boolean = () => true,
): Stuff | null {
  if (MixinApi.isPlacing(dest)) {
    for (const item of dest.getPlaced()) {
      if (
        new Condition(condition).matchesItem(item) &&
        new Condition(condition).holdsFor(item) &&
        accept(item)
      ) {
        return item;
      }
    }
  }
  if (depth > MAX_SEARCH_DEPTH || !MixinApi.isContainer(dest)) return null;
  for (const item of dest.getContents()) {
    if (item instanceof Creature) continue;
    if (
      new Condition(condition).matchesItem(item) &&
      new Condition(condition).holdsFor(item) &&
      accept(item)
    ) {
      return item;
    }
    const inner = findDeliveredItemAt(item, condition, depth + 1, accept);
    if (inner) return inner;
  }
  return null;
}

/**
 * Whether `presenter` is at the destination — the environment chain
 * includes the destination itself or its immediate host (a fixture
 * destination like a counter: the presenter stands in the counter's room,
 * never inside the counter). The diegetic handoff is local, not remote.
 */
function presenterAtDestination(presenter: Stuff, dest: Stuff): boolean {
  const destHost = MixinApi.isContainable(dest) ? dest.getContainer() : null;
  let node: Stuff | null = MixinApi.isContainable(presenter)
    ? presenter.getContainer()
    : null;
  for (let depth = 0; node && depth < MAX_SEARCH_DEPTH; depth++) {
    if (node === dest || (destHost && node === destHost)) return true;
    node = MixinApi.isContainable(node) ? node.getContainer() : null;
  }
  return false;
}

/**
 * Resolve the issuer's *person* (the regard holder): the issuer itself
 * for a player, the proprietor for a business. Null when not live (lazy
 * NPC standup) — the nudge no-ops then (the regard face's documented degrade);
 * the durable `breached` row stays the authoritative record.
 */
function issuerPersonOf(record: ContractRecord): Stuff | null {
  if (record.issuer.kind === "player") {
    return StuffApi.findByTemplatePath(record.issuer.templatePath) ?? null;
  }
  const business = StuffApi.findByTemplatePath(record.issuer.templatePath);
  if (!business || !MixinApi.isBusiness(business)) return null;
  const proprietor = business.getProprietor();
  return proprietor
    ? (StuffApi.findByTemplatePath(proprietor) ?? null)
    : null;
}

/**
 * The breach path (`job abandon` — the one way a claimed job breaks your
 * word): revert the escrow to the issuer, record `breached` (naming the
 * claimant) + `released-back`, clear the claim, reopen the gig. What the
 * issuer thinks of it is a trope's reading of the `breached` row. The
 * zero-balance escrow row stays — the id is reused by the next claim's
 * hold (rows scale with open contracts either way).
 */
async function breachClaim(
  record: ContractRecord,
  reason: string,
): Promise<ContractRecord | null> {
  const claimant = record.claimant;
  // ⭐ Claimed before the stake moves (money-sweep D3): the claim this caller
  // saw, and only it, is struck and the gig reopened — a second breach of the
  // same claim (an abandon racing its own lapse) finds it gone and moves nothing.
  const fresh = await releaseClaim(record);
  if (!fresh) return null;
  const txId = await revertClaimStake(record);
  await appendEvent(record.contractId, "breached", {
    actor: claimant,
    counterparty: record.issuer.templatePath,
    txId,
    memo: reason,
  });
  // What the issuer thinks of it is a trope's reading of the `breached`
  // row (tropes W4 — *The Broken Promise*).
  await appendEvent(record.contractId, "released-back", { actor: claimant });
  return fresh;
}

/**
 * Strike the claim `record` names and reopen the gig, in the contract's
 * order (money-sweep D3) — `null` when that claim is no longer standing.
 */
function releaseClaim(record: ContractRecord): Promise<ContractRecord | null> {
  const claimant = record.claimant;
  return claimRecord(record.contractId, (r) => {
    if (r.state !== "claimed" || r.claimant !== claimant) return false;
    r.claimant = "";
    r.claimedAt = 0;
    r.claimExpiresAt = 0;
    r.state = "open";
    return true;
  });
}

/**
 * Revert a released claim's stake to the issuer. If the stake does not move
 * the claim stands as it was.
 */
async function revertClaimStake(record: ContractRecord): Promise<string> {
  if (BankingApi.escrowBalanceOf(record.contractId).minor <= 0) return "";
  const { claimant, claimedAt, claimExpiresAt } = record;
  try {
    return await BankingApi.escrowRevert(
      record.contractId,
      record.issuerAccountId,
      Money.of(record.rewardMinor, BankingApi.compactCurrency()),
    );
  } catch (err) {
    await claimRecord(record.contractId, (r) => {
      if (r.state !== "open" || r.claimant !== "") return false;
      Object.assign(r, { state: "claimed", claimant, claimedAt, claimExpiresAt });
      return true;
    });
    throw err;
  }
}

/**
 * ⭐ A missed deadline LAPSES (standing D23): the escrow back to the issuer,
 * `lapsed` + `released-back`, the gig reopened — no `breached` row, so no
 * `break` beat and no debt (running out of time is not breaking your word).
 * The claimant is sent word of it (R-G2), away or not. ⭐ The deferred seam:
 * a term that makes a deadline bind (the agreements build) is read here. Two
 * touches of one lapsed claim lapse it once (money-sweep D3): the second finds it gone → `null`.
 */
async function lapseClaim(record: ContractRecord): Promise<ContractRecord | null> {
  const claimant = record.claimant;
  // A lapse is the end of the claim's own act (tropes D5) — read from the
  // contract's events, never the reader whose touch noticed it.
  const claimedAct = await claimActOf(record);
  const fresh = await releaseClaim(record);
  if (!fresh) return null;
  const txId = await revertClaimStake(record);
  const act = claimedAct ? { actId: claimedAct.actId, causeId: claimedAct.causeId } : {};
  await appendEvent(record.contractId, "lapsed", {
    actor: claimant,
    counterparty: record.issuer.templatePath,
    txId,
    memo: "claim lapsed",
    ...act,
  });
  await appendEvent(record.contractId, "released-back", { actor: claimant, ...act });
  await tellOfLapse(record, claimant);
  return fresh;
}

/* ───────────────────── the rows, by what is asked of them ───────────────────── */

/** The current-state row for `contractId`, or null. */
async function contractAt(contractId: string): Promise<ContractRecord | null> {
  return (await ContractRecord.find<ContractRecord>({ contractId }))[0] ?? null;
}

/** Oldest posted first. */
function oldestFirst(rows: ContractRecord[]): ContractRecord[] {
  return rows.sort((a, b) => a.postedAt - b.postedAt);
}

/** The live (open or claimed) gigs posted to `boardPath`, oldest first. */
async function liveOnBoard(boardPath: string): Promise<ContractRecord[]> {
  const open = await ContractRecord.find<ContractRecord>({ boardPath, state: "open" });
  const claimed = await ContractRecord.find<ContractRecord>({ boardPath, state: "claimed" });
  return oldestFirst([...open, ...claimed]);
}

/**
 * The live gigs whose **origin** is `origin`, oldest first — the backhaul
 * read (D17). A hauler standing in Rejection asks this to see what wants
 * moving to Terminus.
 */
async function liveFromOrigin(origin: string): Promise<ContractRecord[]> {
  const open = await ContractRecord.find<ContractRecord>({ origin, state: "open" });
  const claimed = await ContractRecord.find<ContractRecord>({ origin, state: "claimed" });
  return oldestFirst([...open, ...claimed]);
}

/**
 * Every live gig `claimant` holds now — the bare
 * `complete`/`abandon`/`fulfill` single-active-claim resolution.
 */
async function claimedBy(claimant: string): Promise<ContractRecord[]> {
  return ContractRecord.find<ContractRecord>({ claimant, state: "claimed" });
}

/** The open instruments of `kind` whose ISSUER (the debtor) is `key`, oldest first. */
async function owedBy(key: string, kind: ContractKind): Promise<ContractRecord[]> {
  return oldestFirst((await contractsIn(kind, "open")).filter((r) => r.issuer.templatePath === key));
}

/** The open instruments of `kind` whose HOLDER (the creditor) is `key`, oldest first. */
async function heldBy(key: string, kind: ContractKind): Promise<ContractRecord[]> {
  return oldestFirst((await contractsIn(kind, "open")).filter((r) => r.holder?.templatePath === key));
}

/**
 * ⭐ The gigs `key` has COMPLETED — the one criterion a newcomer can satisfy
 * on their first afternoon, and therefore the entry rung of the labor
 * market. `settledBy` is stamped at settlement and never cleared, so this is
 * finished work and nothing else: a claimed gig in flight does not count,
 * and neither does a breached one. An empty key asks nothing.
 */
async function finishedBy(key: string): Promise<ContractRecord[]> {
  if (!key) return [];
  return ContractRecord.find<ContractRecord>({ kind: "gig", state: "settled", settledBy: key });
}

/** Every row of `kind` in `state`. */
async function contractsIn(kind: ContractKind, state: ContractState): Promise<ContractRecord[]> {
  return ContractRecord.find<ContractRecord>({ kind, state });
}

/**
 * ⭐ Every OPEN supply order a house posted, on any board (front-page D81,
 * Play's goods) — the `{ kind, state }` index, narrowed in the query by who
 * posted and what the clause asks, so the read costs the open orders, never
 * every row; `houseKey` narrows it to one house's (its courier run's needs,
 * D83).
 */
async function openHouseSupply(houseKey?: string): Promise<ContractRecord[]> {
  return ContractRecord.find<ContractRecord>({
    kind: "gig",
    state: "open",
    "issuer.kind": "business",
    "clause.condition.template": "supply",
    ...(houseKey !== undefined ? { "issuer.templatePath": houseKey } : {}),
  });
}

/**
 * ⭐ The live (open or claimed) courier runs `houseKey` has posted
 * (front-page D83) — at most one by construction; a house's own runs, by
 * the `{ kind, state }` index narrowed in the query.
 */
async function liveCouriersOf(houseKey: string): Promise<ContractRecord[]> {
  if (!houseKey) return [];
  const of = (state: ContractState): Promise<ContractRecord[]> =>
    ContractRecord.find<ContractRecord>({
      kind: "gig",
      state,
      "issuer.templatePath": houseKey,
      "clause.condition.template": "courier",
    });
  return [...(await of("open")), ...(await of("claimed"))];
}

/** ⭐ Every OPEN courier run any house has posted (front-page D83, Play's gigs) — the open runs, never every row. */
async function openCouriers(): Promise<ContractRecord[]> {
  return ContractRecord.find<ContractRecord>({
    kind: "gig",
    state: "open",
    "issuer.kind": "business",
    "clause.condition.template": "courier",
  });
}

/**
 * ⭐ The claimed gigs that ask somebody to stand a watch — all the watch
 * reconcile has to look at, whoever claimed them.
 */
async function watchesStanding(): Promise<ContractRecord[]> {
  return ContractRecord.find<ContractRecord>({ "clause.condition.template": "watch", state: "claimed" });
}

/** ⭐ A message to the claimant that their run lapsed, from whoever posted it: a business by its name, a person by theirs. */
async function tellOfLapse(record: ContractRecord, claimant: string): Promise<void> {
  const poster = StuffApi.findByTemplatePath(record.issuer.templatePath) ?? null;
  const person = issuerPersonOf(record) ?? poster;
  // A person who has signed out is named off their record.
  const issuer = person?.getPresentation() ?? (await PlayerApi.storedNameOf(record.issuer.templatePath.split("/").pop() ?? "")) ?? "someone";
  await SocialApi.message(claimant, {
    who: poster !== null && MixinApi.isOrganization(poster) ? poster.label() : issuer,
    reason: "contract-lapsed-notice",
    facts: { issuer, them: person ? GrammarApi.pronoun(person, "obj") : "them" },
  });
}

/** The act of the claim now standing — its latest `claimed` event's (tropes D5). */
async function claimActOf(
  record: ContractRecord,
): Promise<{ actId: string; causeId: string | null } | undefined> {
  const claims = (await ContractEvent.findByContractId(record.contractId)).filter(
    (e) => e.event === "claimed" && e.actor === record.claimant,
  );
  const last = claims[claims.length - 1];
  return last ? { actId: last.actId, causeId: last.causeId } : undefined;
}

/**
 * Lazy expiry (observe-first — no sweep): a claim past its expiry
 * lapses (no breach — standing D23) and reopens; an open posting past its lifetime
 * reverts any held escrow to the issuer and expires. Every touchpoint
 * runs this before acting. Returns the (possibly transitioned) record.
 */
async function expireStale(record: ContractRecord): Promise<ContractRecord> {
  const now = WorldClockApi.getNow().rawValue();
  let current = record;
  if (
    current.state === "claimed" &&
    current.claimExpiresAt > 0 &&
    now >= current.claimExpiresAt
  ) {
    // Two touches of one lapsed claim lapse it once (D3); the other reads
    // the record as the first left it.
    current =
      (await lapseClaim(current)) ??
      (await contractAt(current.contractId)) ??
      current;
  }
  if (
    current.state === "open" &&
    current.postingExpiresAt > 0 &&
    now >= current.postingExpiresAt
  ) {
    const expired = await claimRecord(current.contractId, (r) => {
      if (r.state !== "open" || !(r.postingExpiresAt > 0 && now >= r.postingExpiresAt)) return false;
      r.state = "expired";
      r.closedAt = now;
      return true;
    });
    if (!expired) {
      return (await contractAt(current.contractId)) ?? current;
    }
    let txId = "";
    if (BankingApi.escrowBalanceOf(expired.contractId).minor > 0) {
      try {
        txId = await BankingApi.escrowRevert(
          expired.contractId,
          expired.issuerAccountId,
          Money.of(expired.rewardMinor, BankingApi.compactCurrency()),
        );
      } catch (err) {
        // The stake did not move: the posting stands open as it was.
        await claimRecord(expired.contractId, (r) => {
          if (r.state !== "expired") return false;
          r.state = "open";
          r.closedAt = 0;
          return true;
        });
        throw err;
      }
    }
    await appendEvent(expired.contractId, "reverted", {
      counterparty: expired.issuer.templatePath,
      txId,
      memo: "posting expired",
    });
    await BankingApi.escrowClose(expired.contractId);
    current = expired;
  }
  // ⭐ An open courier run lasts while its house needs something stocked
  // (D83): asked lazily at every touch, so a run whose orders closed some
  // other way (one lapsed, one withdrawn) closes too.
  if (current.state === "open" && current.clause?.condition.template === "courier") {
    await reconcileCourierRunOf(current.issuer.templatePath, current.issuerAccountId);
    current = (await contractAt(current.contractId)) ?? current;
  }
  return current;
}

/** Resolve the issuer party + funding account for a post (a player's
 * primary account, or the proprietor's Business account with `asBusiness`;
 * bounty escrows now, exclusive funds-checks now and holds at claim). */
async function resolveIssuer(
  poster: Stuff,
  asBusiness: boolean,
): Promise<
  | { ok: true; party: ContractParty; accountId: string }
  | { ok: false; reason: string }
> {
  if (asBusiness) {
    /*
     * ⭐ The PROPRIETOR, or somebody who buys for the house.
     *
     * It used to be the proprietor alone, which made posting the one
     * economic act an employee could not do on the house's behalf —
     * `buy` and `consign … --ask` both already spend the house's money
     * through `buysFor` and the wallet's active account, and both are
     * how every producer floor in the realm works.
     *
     * ⚠⚠ Found by DRIVING: the supply brains' postings came back *"you
     * don't run a business"* on every floor at once, because a floor
     * hand holds a `purchases` position and not the proprietorship. The
     * whole labor market was inert behind it.
     *
     * **The seat is the authority.** A purchasing clerk posting work
     * their house funds is exactly what a purchasing clerk does, and it
     * carries the same authority `consign` already grants them.
     */
    const business =
      EmploymentApi.businessOfProprietor(poster) ??
      (await buysForOf(poster));
    if (!business) {
      return {
        ok: false,
        reason: "you don't run a business, and you buy for nobody",
      };
    }
    let accountId: string;
    try {
      // Custody is the business's authored banksAt (never a default).
      accountId = await EmploymentApi.operatingAccountOf(business);
    } catch {
      return { ok: false, reason: "the business banks nowhere" };
    }
    return {
      ok: true,
      party: {
        kind: "business",
        // ⚠ The house's IDENTITY, never its row: every stall shares one row,
        // so a stall's bounty was keyed to the row — its own keeper was not
        // "the issuing house's own" and was paid it (W8 drive, Q3).
        templatePath: business.getIdentityPath() ?? "",
      },
      accountId,
    };
  }
  const key = poster.getIdentityPath() ?? "";
  const accountId = await BankingApi.primaryAccountIdOf(key);
  if (!accountId) {
    return { ok: false, reason: "you have no account to fund the escrow" };
  }
  return { ok: true, party: { kind: "player", templatePath: key }, accountId };
}

async function postImpl(spec: GigSpec): Promise<PostGigResult> {
  if (!active()) return { ok: false, reason: "no persistence connection" };
  const poster = actor();
  if (!poster) return { ok: false, reason: "no attributable poster" };

  // The verification boundary: an invalid or non-template condition is
  // refused — a clause may only be escrowed if the engine can verify it.
  const invalid = Condition.validate(spec.condition);
  if (invalid) return { ok: false, reason: invalid };
  if (!Number.isInteger(spec.rewardMinor) || spec.rewardMinor <= 0) {
    return { ok: false, reason: "the reward must be a positive amount" };
  }

  // The destination must resolve to somewhere a delivery can land.
  const dest = await resolveDestination(spec.condition.destinationPath);
  if (!dest || !(MixinApi.isContainer(dest) || MixinApi.isPlacing(dest))) {
    return { ok: false, reason: "the destination can't receive a delivery" };
  }

  // A fungible stack can never satisfy a gig (no stable identity).
  if (spec.condition.item.kind === "template") {
    // ⚠⚠ `findAllByTemplatePath`, NEVER `findByTemplatePath` — the
    // singleton form THROWS when a path has more than one live instance,
    // and a kind-bound gig names a kind, which is to say the common case
    // is many. A live drive caught this: twelve bottles of gin exist, so
    // every one of the keeper's twelve postings died with
    // `expected singleton, found 12` — a controller-error, swallowed by
    // the forced command, leaving a bar that ordered nothing and said
    // nothing. It was latent until an order could name a kind the poster
    // was not holding; then it broke every kind-bound gig in the realm,
    // players included.
    const exemplar = StuffApi.findAllByTemplatePath(
      spec.condition.item.path,
    )[0];
    if (exemplar && MixinApi.isStackable(exemplar)) {
      return { ok: false, reason: "fungible goods can't be contracted" };
    }
    // ⭐ And the kind has to BE something. A poster naming a kind it has
    // none of (`job post --of <kind>`, which is how a venue that has run
    // dry orders anything at all) can name a path that is nothing at
    // all — and that gig could never be satisfied, so its escrow would
    // sit until somebody abandoned it.
    //
    // ⚠ A live instance IS the proof, checked first: if the world holds
    // one of these, the kind plainly exists and no store round-trip is
    // needed. The template row is the fallback, and it is the only path
    // a blind `--of` can take.
    if (!exemplar && !(await Template.findByPath(spec.condition.item.path))) {
      return { ok: false, reason: "there's no such kind" };
    }
  }

  // A pre-satisfied gig is degenerate — the work is already done.
  if (conditionHoldsAt(dest, spec.condition)) {
    return { ok: false, reason: "that condition already holds" };
  }

  // ⭐ The board's rules (paths D12): a board kept for one group takes
  // postings from its members only, and a posting fee goes to its holder.
  const board = await boardRulesAt(spec.boardPath);
  if (board !== null && !(await mayUseBoard(board, poster))) throw await membersOnlyRefusal(board);

  const issuer = await resolveIssuer(poster, spec.asBusiness === true);
  if (!issuer.ok) return { ok: false, reason: issuer.reason };
  const posted = await writeGig(spec, issuer, board, spec.originPath ?? originOfPoster(poster));
  // ⭐ A house's goods order is demand for a courier run (D83): the house's
  // one run goes up with its first order its suppliers sell.
  if (posted.ok && issuer.party.kind === "business" && spec.condition.template === "supply") {
    await keepCourierRun(issuer.party.templatePath, issuer.accountId);
  }
  return posted;
}

/**
 * ⭐ The gig's write, after every gate of the poster's (front-page D31): the
 * record, the bounty's stake held, the board's fee, the row, the event and
 * the paper — shared by a poster's `job post` ({@link postImpl}) and a
 * house's opening orders ({@link postOpeningOrdersImpl}), which posts as
 * the house with nobody acting. One write, two callers who differ only in
 * who answers for the post.
 */
async function writeGig(
  spec: GigSpec,
  issuer: { party: ContractParty; accountId: string },
  board: BoardRules | null,
  origin: string,
  title = "",
): Promise<PostGigResult> {
  const fee = board?.fee ?? BankingApi.money(0);
  let feePayee: string | null = null;
  if (board !== null && fee.minor > 0) {
    feePayee = await feePayeeOf(board, issuer.accountId);
    if (feePayee === null) throw new Refusal("job-fee-no-payee", { board: board.board });
  }

  const contractId = SecurityApi.uuid();
  const now = WorldClockApi.getNow().rawValue();
  const record = new ContractRecord();
  record.contractId = contractId;
  record.state = "open";
  record.boardPath = spec.boardPath;
  // Where the work starts. An explicit `--from` wins; otherwise the
  // poster's own environment, which is the right answer for an NPC
  // posting from its floor and costs the caller nothing.
  record.origin = origin;
  // ⭐ A posting that is worded where it is posted (a courier run, D83).
  record.title = title;
  record.issuer = issuer.party;
  record.issuerAccountId = issuer.accountId;
  record.claimMode = spec.claimMode;
  record.clause = { shape: "achieve", condition: spec.condition };
  record.rewardMinor = spec.rewardMinor;
  record.escrowAccountId = ""; // stamped below once a hold mints it
  record.postedAt = now;
  const lifetimeHours =
    spec.expiresGameHours ??
    dial(AppSettingKeys.contractPostingExpiryDefaultGameHours, 0);
  record.postingExpiresAt =
    lifetimeHours > 0 ? now + lifetimeHours * ONE_GAME_HOUR_S : 0;

  let postTxId = "";
  if (spec.claimMode === "open-bounty") {
    // A bounty escrows at post — the board never advertises a check the
    // system can't cash.
    const held = await BankingApi.escrowHold(
      issuer.accountId,
      contractId,
      Money.of(spec.rewardMinor, BankingApi.compactCurrency()),
    );
    if (!held.ok) {
      return { ok: false, reason: "you can't fund that reward" };
    }
    postTxId = held.txId;
    record.escrowAccountId = `escrow:contract:${contractId}`;
  } else if (
    BankingApi.balanceOf(issuer.accountId).minor <
    spec.rewardMinor + (feePayee !== null ? fee.minor : 0)
  ) {
    // Exclusive holds at claim, but posting still fails if the issuer
    // can't fund it now.
    return { ok: false, reason: "you can't fund that reward" };
  }

  // ⭐ The posting fee, paid to the board's holder (paths D12) from the
  // account that funds the posting — through the contract's own escrow, the
  // one way this logic moves a poster's money (held, then released to the
  // holder once the gig is written). After the bounty's stake is held, so a
  // fee is never taken for a posting that did not go up; a fee the account
  // cannot cover lets the stake go again and posts nothing.
  let feeTxId = "";
  if (feePayee !== null) {
    const held = await BankingApi.escrowHold(issuer.accountId, contractId, fee);
    if (!held.ok) {
      if (postTxId !== "") {
        await BankingApi.escrowRevert(
          contractId,
          issuer.accountId,
          Money.of(spec.rewardMinor, BankingApi.compactCurrency()),
        );
      }
      await BankingApi.escrowClose(contractId);
      throw new Refusal("job-fee-unpaid", { board: board!.board, fee: fee.render() });
    }
  }

  // ⭐ Nothing is paid until the gig exists (finalize #11): the fee waits in
  // the contract's escrow while the row is written; a write that fails
  // gives the fee — and a bounty's stake — back, and posts nothing.
  try {
    await saveRecord(record);
  } catch (err) {
    if (feePayee !== null) await BankingApi.escrowRevert(contractId, issuer.accountId, fee);
    if (postTxId !== "") {
      await BankingApi.escrowRevert(contractId, issuer.accountId, Money.of(spec.rewardMinor, BankingApi.compactCurrency()));
    }
    await BankingApi.escrowClose(contractId);
    throw err;
  }
  if (feePayee !== null) {
    feeTxId = await BankingApi.escrowRelease(contractId, feePayee, fee);
    if (postTxId === "") await BankingApi.escrowClose(contractId);
  }
  await appendEvent(contractId, "posted", {
    actor: issuer.party.templatePath,
    txId: postTxId,
    ...(feeTxId !== "" ? { memo: `posting fee ${fee.render()} (${feeTxId})` } : {}),
  });
  // ⭐ Its paper, under its board, at the board's next number (D11).
  await fileFirstPaper(record, board);
  return { ok: true, contractId, n: record.n ?? 0 };
}

async function claimImpl(contractId: string): Promise<ClaimResult> {
  if (!active()) return { ok: false, reason: "no persistence connection" };
  const claimer = actor();
  if (!claimer) return { ok: false, reason: "no attributable claimant" };
  let record = await contractAt(contractId);
  if (!record) return { ok: false, reason: "no such gig" };
  record = await expireStale(record);
  if (record.claimMode === "open-bounty") {
    return { ok: false, reason: "a bounty needs no claim — just deliver" };
  }
  // ⭐ Somebody holds it: the state found, in words (money-sweep D3).
  if (record.state === "claimed") throw new Refusal("job-already-claimed");
  if (record.state !== "open") {
    return { ok: false, reason: "that gig isn't open" };
  }
  const key = claimer.getIdentityPath() ?? "";
  if (key === record.issuer.templatePath || (await isIssuingHousesOwn(record, claimer))) {
    return { ok: false, reason: "you can't claim your own gig" };
  }
  // ⭐ A board kept for one group is claimed from by its members only (D12).
  const board = await boardRulesAt(record.boardPath);
  if (!(await mayUseBoard(board, claimer))) throw await membersOnlyRefusal(board!);
  // ⭐⭐ Claimed BEFORE the stake is held (D3): two claims of one open gig
  // flip it once — the second finds it claimed and is told so — and only
  // the claim that holds the gig escrows its reward.
  const now = WorldClockApi.getNow().rawValue();
  let found = record.state as ContractRecord["state"];
  const claimed = await claimRecord(contractId, (r) => {
    found = r.state;
    if (r.state !== "open") return false;
    r.escrowAccountId = `escrow:contract:${contractId}`;
    r.claimant = key;
    r.claimedAt = now;
    r.claimExpiresAt =
      now + dial(AppSettingKeys.contractClaimExpiryGameHours, 48) * ONE_GAME_HOUR_S;
    r.state = "claimed";
    return true;
  });
  if (!claimed) {
    if (found === "claimed") throw new Refusal("job-already-claimed");
    return { ok: false, reason: "that gig isn't open" };
  }
  const released = (to: ContractRecord["state"]): Promise<ContractRecord | null> =>
    claimRecord(contractId, (r) => {
      if (r.state !== "claimed" || r.claimant !== key) return false;
      r.claimant = "";
      r.claimedAt = 0;
      r.claimExpiresAt = 0;
      r.state = to;
      if (to === "expired") r.closedAt = WorldClockApi.getNow().rawValue();
      return true;
    });
  let held: Awaited<ReturnType<typeof BankingApi.escrowHold>>;
  try {
    held = await BankingApi.escrowHold(
      record.issuerAccountId,
      contractId,
      Money.of(record.rewardMinor, BankingApi.compactCurrency()),
    );
  } catch (err) {
    await released("open");
    throw err;
  }
  if (!held.ok) {
    // Funds moved since posting — the board never advertises a check the
    // system can't cash: close the gig.
    await released("expired");
    await appendEvent(contractId, "reverted", { memo: "unfundable" });
    await BankingApi.escrowClose(contractId);
    return { ok: false, reason: "the issuer can no longer fund this gig" };
  }
  // ⭐ The promisee is on the row (tropes D13): a claim is a promise to the issuer.
  await appendEvent(contractId, "claimed", { actor: key, counterparty: record.issuer.templatePath, txId: held.txId });
  return { ok: true };
}

/**
 * ⭐ Is `person` one of the issuing house's own people (money-sweep Q3)? A
 * bounty a business posted is paid out of that house's account, so nobody
 * who holds a seat there, or keeps it, may claim, fulfill or complete it —
 * the house would be paying its own. The rule the house's books already
 * keep ({@link Organization.opensBooksTo}): a seat here, or the
 * proprietorship. Loaded on use: a posting house need not be resident.
 */
async function isIssuingHousesOwn(record: ContractRecord, person: Stuff): Promise<boolean> {
  if (record.issuer.kind !== "business") return false;
  const house = await StuffApi.singleton(record.issuer.templatePath);
  if (!MixinApi.isOrganization(house)) return false;
  return house.opensBooksTo(person);
}

async function abandonImpl(contractId: string): Promise<AbandonResult> {
  if (!active()) return { ok: false, reason: "no persistence connection" };
  const key = actorKey();
  if (!key) return { ok: false, reason: "no attributable claimant" };
  let record = await contractAt(contractId);
  if (!record) return { ok: false, reason: "no such gig" };
  record = await expireStale(record);
  if (record.state !== "claimed" || record.claimant !== key) {
    return { ok: false, reason: "you don't hold that claim" };
  }
  // Lost to its own lapse meanwhile: the claim is not held any more (D3).
  if ((await breachClaim(record, "abandoned")) === null) {
    return { ok: false, reason: "you don't hold that claim" };
  }
  return { ok: true };
}

/** The condition of a live record (v1: exactly one achieve clause). */
function conditionOf(record: ContractRecord): ConditionData | null {
  return record.clause?.condition ?? null;
}

/**
 * Whether `key` already sealed a valid `fulfilled` row: actor matches,
 * minted after the claim (exclusive) or the posting (open-bounty — no
 * claim step exists).
 */
async function hasValidFulfilledRow(
  record: ContractRecord,
  key: string,
): Promise<boolean> {
  const since =
    record.claimMode === "exclusive" ? record.claimedAt : record.postedAt;
  const events = await ContractEvent.findByContractId(record.contractId);
  return events.some(
    (e) => e.event === "fulfilled" && e.actor === key && e.at >= since,
  );
}

async function fulfillImpl(contractId: string): Promise<FulfillResult> {
  if (!active()) return { ok: false, reason: "no persistence connection" };
  const presenter = actor();
  if (!presenter) return { ok: false, reason: "no attributable presenter" };
  let record = await contractAt(contractId);
  if (!record) return { ok: false, reason: "no such gig" };
  record = await expireStale(record);
  if (record.state !== "open" && record.state !== "claimed") {
    return { ok: false, reason: "that gig is closed" };
  }
  const key = presenter.getIdentityPath() ?? "";
  if (record.claimMode === "exclusive" && record.claimant !== key) {
    return { ok: false, reason: "that isn't your claim" };
  }
  if (key === record.issuer.templatePath || (await isIssuingHousesOwn(record, presenter))) {
    return { ok: false, reason: "you can't claim your own gig" };
  }
  const condition = conditionOf(record);
  if (!condition) return { ok: false, reason: "that gig has no condition" };

  // The handoff is diegetic, not remote — the presenter must be there.
  const dest = await resolveDestination(condition.destinationPath);
  if (!dest || !presenterAtDestination(presenter, dest)) {
    return { ok: false, reason: "you aren't at the destination" };
  }
  if (await hasValidFulfilledRow(record, key)) {
    return { ok: false, reason: "already fulfilled — redeem it at the board" };
  }
  // The engine checks NOW (strict possession included) — the player
  // petitions, the state decides.
  if (!conditionHoldsAt(dest, condition)) {
    return { ok: false, reason: "the delivery isn't done" };
  }
  // The engine-sealed proof-of-delivery: no money, no state transition.
  await appendEvent(contractId, "fulfilled", { actor: key, counterparty: record.issuer.templatePath });
  return { ok: true };
}

async function completeImpl(contractId: string): Promise<CompleteResult> {
  if (!active()) return { ok: false, reason: "no persistence connection" };
  const completer = actor();
  if (!completer) return { ok: false, reason: "no attributable completer" };
  let record = await contractAt(contractId);
  if (!record) return { ok: false, reason: "no such gig" };
  record = await expireStale(record);
  if (record.state !== "open" && record.state !== "claimed") {
    return { ok: false, reason: "that gig is closed" };
  }
  const key = completer.getIdentityPath() ?? "";
  if (record.claimMode === "exclusive" && record.claimant !== key) {
    return { ok: false, reason: "that isn't your claim" };
  }
  if (key === record.issuer.templatePath || (await isIssuingHousesOwn(record, completer))) {
    return { ok: false, reason: "you can't claim your own gig" };
  }
  const condition = conditionOf(record);
  if (!condition) return { ok: false, reason: "that gig has no condition" };

  // Verification: live `holdsFor` now, OR a sealed post-claim `fulfilled`
  // row whose actor is the completer (the payout survives state drift).
  let verified = false;
  // ⭐ A `watch` clause verifies against the ACCRUED WATCH on the record,
  // not against anything at a destination — there is no item to find.
  if (condition.template === "watch") {
    verified = new Condition(condition).watchHolds(record.watchedSec ?? 0);
    if (!verified) {
      return { ok: false, reason: "the watch isn't served out" };
    }
  }
  const dest = verified
    ? null
    : await resolveDestination(condition.destinationPath);
  if (dest && conditionHoldsAt(dest, condition)) verified = true;
  if (!verified && (await hasValidFulfilledRow(record, key))) verified = true;
  if (!verified) return { ok: false, reason: "the delivery isn't done" };
  // ⭐ A sale is of the seller's goods (front-page finalize): its own keg
  // lifted off the house's shelf, or one lifted off the merchant's, is no
  // delivery — whoever sets it on the bench.
  const sellers = await sellersOf(completer);
  if (dest && condition.template === "supply" && (await deliveredCount(dest, condition, sellers)) < new Condition(condition).countOf() - 1e-6) {
    return { ok: false, reason: "the delivery isn't done" };
  }

  // An open-bounty pays from the escrow held at post; an exclusive from
  // the escrow held at claim. Either way the stake must be in flight.
  if (BankingApi.escrowBalanceOf(contractId).minor < record.rewardMinor) {
    return { ok: false, reason: "the stake isn't held" };
  }

  // Resolve where the payout lands BEFORE the terminal flip (a settled-but-
  // unpaid record must be unreachable). Payer-derived, never a default: a
  // **player** must already hold an account — no silent sign-up; the
  // refusal is the nudge to open one (gig settlement in coin is a named
  // deferred seam). An NPC payee gets an account opened at the bank
  // custodying the escrow (your first account opens where your first
  // money comes from).
  let payee = await BankingApi.primaryAccountIdOf(key);
  if (!payee) {
    if (PlayerApi.isAvatarStuff(completer)) {
      return {
        ok: false,
        reason: "you have no account to be paid into — open one at a bank",
      };
    }
    const custodian = await BankingApi.custodianOf(
      Account.escrowAccountFor(contractId),
    );
    if (!custodian) {
      return { ok: false, reason: "the stake's bank can't be resolved" };
    }
    // A PAYEE opening an account to receive a gig's stake; it opens on
    // nothing, like every account.
    payee = await BankingApi.ensureVenueAccount(
      key,
      custodian,
      "",
      BankingApi.compactCurrency(),
    );
  }

  const settle = (): Promise<CompleteResult> => settleGig(contractId, record.claimMode === "exclusive", key, payee, condition, dest, sellers);
  // ⭐⭐ A house's order and its courier run settle in the house's one section
  // (D83): from the order's flip to the run's pay, nobody else's touch — a
  // second delivery, a page's read — finds the order gone and the run idle.
  return condition.template === "supply" && record.issuer.kind === "business"
    ? courierRuns.run(record.issuer.templatePath, settle)
    : settle();
}

/** {@link completeImpl}'s settle, after every refusal: the flip, the stake, the goods' title, the house's run, the issuer told. */
async function settleGig(
  contractId: string,
  exclusive: boolean,
  key: string,
  payee: string,
  condition: ConditionData,
  dest: Stuff | null,
  sellers: ReadonlySet<string>,
): Promise<CompleteResult> {
  // ⭐⭐ Claimed before the stake moves (D3): re-read, check, flip terminal
  // and save in the contract's one section — a concurrent second
  // `complete` waits, finds the gig settled, and is refused with the state
  // it found. One release, never two.
  let was: ContractRecord["state"] = "open";
  const fresh = await claimRecord(contractId, (r) => {
    if (r.state !== "open" && r.state !== "claimed") return false;
    if (exclusive && r.claimant !== key) return false;
    was = r.state;
    r.state = "settled";
    r.settledBy = key;
    r.closedAt = WorldClockApi.getNow().rawValue();
    return true;
  });
  if (!fresh) return { ok: false, reason: "that gig is closed" };
  let txId: string;
  try {
    txId = await BankingApi.escrowRelease(
      contractId,
      payee,
      Money.of(fresh.rewardMinor, BankingApi.compactCurrency()),
    );
  } catch (err) {
    // The stake did not move: the gig stands as it was.
    await claimRecord(contractId, (r) => {
      if (r.state !== "settled" || r.settledBy !== key) return false;
      r.state = was;
      r.settledBy = "";
      r.closedAt = 0;
      return true;
    });
    throw err;
  }
  await appendEvent(contractId, "settled", {
    actor: key,
    counterparty: key,
    txId,
  });
  await BankingApi.escrowClose(contractId);

  // The stored `issuer.templatePath` is a durable identity string, so the
  // identity read is the honest one — not a row enumeration.
  const issuerStuff = StuffApi.findByIdentityPath(fresh.issuer.templatePath)[0];

  // ⭐ A settled `supply` order is a SALE: the goods pass to the issuer.
  let carriageMinor = 0;
  if (condition.template === "supply") {
    // The order is paid: what follows it may fail and be recorded, never
    // told to the one who was paid as a failure of their delivery.
    try {
      const at = dest ?? (await resolveDestination(condition.destinationPath));
      if (at && issuerStuff) {
        const sold = await passSuppliedTitle(at, condition, sellers, issuerStuff, txId);
        // ⭐⭐ The run (D83): goods its supplier sells, brought to a house's
        // order, are a courier's delivery — the house's open run pays its fee
        // too. Goods that came some other way (a farmer's) pay the order alone.
        if (fresh.issuer.kind === "business" && MixinApi.isBusiness(issuerStuff)) {
          if (await fetchedFromSupplier(issuerStuff, condition, sold)) {
            carriageMinor = await payCourierRun(fresh.issuer.templatePath, key, payee);
          }
        }
      } else {
        console.warn(
          `ContractLogic: gig ${contractId} settled, but its ${at ? "issuer" : "destination"} is not loaded — the delivered goods keep their title`,
        );
      }
    } catch (error) {
      void DiagnosticApi.record(besideTheOrder(fresh.issuer.templatePath, `order ${contractId} was paid, but its goods' title or its courier run was not settled`, error)).catch(() => undefined);
    }
  }

  /*
   * ⭐⭐ Tell the ISSUER, and nobody else.
   *
   * A settled gig is a fact some trades act on — haulage files a bill of
   * lading, because **a player who claims a haul gig and delivers it has
   * to file the same paper `ship` at a counter does**, and D16 makes the
   * gig the dominant carriage path. The contract substrate has no
   * business knowing which trades those are, so it calls a `@hook` on
   * the business that posted the work and names no trade.
   *
   * ⚠⚠ This was a global bus event (`contract.settled`) with exactly one
   * emitter and one subscriber, and it cost the kernel three pieces of
   * vocabulary to serve one pack — an `Events` entry, an interface
   * shaped around that pack's fields, and an `emittableBy()` policy left
   * OPEN so anything could forge the announcement. The hook is narrower
   * in every direction and the kernel learns no new nouns.
   *
   * ⚠ Fire-and-forget, and it must stay that way: the money has already
   * moved. A throwing override must not unwind a completed contract.
   */
  if (issuerStuff && MixinApi.isBusiness(issuerStuff)) {
    void issuerStuff
      .onContractSettled(fresh)
      .catch((err) =>
        console.error('ContractLogic: onContractSettled failed', err),
      );
  }
  // ⭐ An order settled: the house's run goes on while it still needs
  // something stocked, and closes when it needs nothing (D83).
  if (condition.template === "supply" && fresh.issuer.kind === "business") {
    try {
      await reconcileCourierRunWithin(fresh.issuer.templatePath, fresh.issuerAccountId);
    } catch (error) {
      void DiagnosticApi.record(besideTheOrder(fresh.issuer.templatePath, `order ${contractId} was paid, but the courier run beside it was not kept`, error)).catch(() => undefined);
    }
  }
  return { ok: true, paidMinor: fresh.rewardMinor + carriageMinor };
}

/** The diagnostic for a failure in what follows a paid or posted order; the order itself stands. */
function besideTheOrder(houseKey: string, what: string, error: unknown): Parameters<typeof DiagnosticApi.record>[0] {
  return {
    path: houseKey,
    message: `${what}: ${error instanceof Error ? error.message : String(error)}`,
    stack: error instanceof Error ? (error.stack ?? null) : null,
  };
}

/** The pieces resting at `dest` — placed on it, or in it — bodies aside, in the order they lie. */
function piecesAt(dest: Stuff): Stuff[] {
  return [
    ...(MixinApi.isPlacing(dest) ? dest.getPlaced() : []),
    ...(MixinApi.isContainer(dest) ? dest.getContents() : []),
  ].filter((t) => !(t instanceof Creature));
}

/** What `piece` counts toward a supply clause: itself, and what it holds. */
function deliveredBy(piece: Stuff, condition: ConditionData, clause: Condition): number {
  const own = clause.matchesItem(piece) && clause.holdsFor(piece) ? contributionOf(condition, piece) : 0;
  return own + countDeliveredItemsAt(piece, condition, 1);
}

/**
 * Whose goods `completer` sells: their own, and those of the house they buy
 * for — a carter pays on the company's card, so what they carry is the
 * company's until it is sold.
 */
async function sellersOf(completer: Stuff): Promise<ReadonlySet<string>> {
  const house = await buysForOf(completer);
  return new Set([completer.getIdentityPath() ?? "", house?.getIdentityPath() ?? ""].filter((p) => p !== ""));
}

/** Is `owner` one of `sellers`? */
function isSellers(owner: ChattelOwner | null, sellers: ReadonlySet<string>): boolean {
  return owner !== null && (owner.kind === "player" || owner.kind === "organization") && sellers.has(owner.templatePath);
}

/**
 * How much of a supply clause rests at `dest` in goods `sellers` may sell. A
 * piece is whoever's name is on it, else whoever's ground its row lies in (a
 * shop's unsold stock is the shop's); one that is nobody's at all counts.
 */
async function deliveredCount(dest: Stuff, condition: ConditionData, sellers: ReadonlySet<string>): Promise<number> {
  const clause = new Condition(condition);
  let sum = 0;
  for (const piece of piecesAt(dest)) {
    const owner = MixinApi.isChattel(piece) ? (piece.stampedOwner() ?? (await piece.chattelOwner())) : null;
    if (owner === null || isSellers(owner, sellers)) sum += deliveredBy(piece, condition, clause);
  }
  return sum;
}

/**
 * ⭐ A settled `supply` order is a SALE (front-page W8b): the issuer paid the
 * goods' price and the carriage (`restocks`' reward is both), so the title
 * of what was delivered passes to it — the house's goods from the moment it
 * paid, never the hauler's left on its bench (a cleaner took a delivered keg
 * to the lost-and-found as somebody's left thing: the house had paid for a
 * keg it held no title to).
 *
 * Walks the pieces resting at the destination (placed on it, or in it) in
 * the order they lie, and passes each piece that delivers to the order and
 * was the SELLER's — with whatever of the seller's it holds (a bag of limes
 * and its limes) — until the order's count is met. A piece somebody else
 * holds title to (the house's own stock, a stranger's coat) is not sold by
 * this hauler and stays as it is; a bound title never moves (the
 * chokepoint's rule). Answers the pieces that passed (each with what it
 * holds), which a courier run's check reads (D83).
 */
async function passSuppliedTitle(
  dest: Stuff,
  condition: ConditionData,
  sellers: ReadonlySet<string>,
  buyer: Stuff,
  txId: string,
): Promise<Stuff[]> {
  const clause = new Condition(condition);
  const need = clause.countOf();
  const pieces = piecesAt(dest);
  const theirs = (t: Stuff): boolean => MixinApi.isChattel(t) && !t.isTitleBound() && isSellers(t.stampedOwner(), sellers);
  const pass = async (t: Stuff, depth: number): Promise<void> => {
    if (theirs(t) && MixinApi.isChattel(t)) {
      const moved = await t.transferChattel(buyer, { kind: "sale", txId });
      if (!moved.ok) console.warn(`ContractLogic: a supplied good's title did not pass (${moved.reason})`);
    }
    if (depth >= MAX_SEARCH_DEPTH || !MixinApi.isContainer(t)) return;
    for (const inner of t.getContents()) await pass(inner, depth + 1);
  };
  let met = 0;
  const passed: Stuff[] = [];
  for (const piece of pieces) {
    if (met >= need) break;
    const delivers = deliveredBy(piece, condition, clause);
    if (delivers <= 0 || !theirs(piece)) continue;
    await pass(piece, 0);
    met += delivers;
    passed.push(piece);
  }
  return passed;
}

async function openGigsOnImpl(boardPath: string): Promise<ContractRecord[]> {
  if (!active()) return [];
  // ⭐ The board's rule, asked HERE for every reader (paths D12, finalize
  // #4): a board kept for one group lists nothing to anybody else.
  if (!(await mayUseBoard(await boardRulesAt(boardPath), actor()))) return [];
  return liveAfterExpiry(await liveOnBoard(boardPath));
}

/**
 * ⭐ Play's goods (front-page D81 — *goods and gigs, any house*): the open
 * supply orders EVERY house has posted, on any board, highest pay first,
 * each in the page's words (*Ale, a keg*) with its buyer and its pay — the
 * top `limit`, and how many are open in all.
 *
 * B6 — what an anonymous reader may see: an order on a board kept for a
 * group is left off (members-only gigs never leave); an order is a
 * category, a count of pieces, the buyer's public name (a house's — only a
 * house's orders are Play's) and a whole-zorkmid reward — never a
 * claimant, a person, a path or an id. Anything this cannot word is
 * skipped and logged, never guessed. P36: the open house supply orders
 * (one indexed find, narrowed in the query), one rule read per board and a
 * few row reads — never the world.
 */
async function frontGoodsImpl(limit: number): Promise<FrontPlayList<FrontPlayGood>> {
  if (!active()) return { rows: [], total: 0 };
  const open = await liveAfterExpiry(await openHouseSupply());
  const supply = open.filter(
    (r) => r.state === "open" && r.issuer.kind === "business" && r.clause?.condition.template === "supply",
  );
  supply.sort((a, b) => b.rewardMinor - a.rewardMinor || a.postedAt - b.postedAt);
  const unitMinor = BankingApi.money(1).minor;
  const boards = new Map<string, boolean>();
  const houses = new Map<string, (Stuff & BusinessShape) | null>();
  const worded: FrontPlayGood[] = [];
  for (const record of supply) {
    const condition = record.clause?.condition;
    if (!condition || condition.item.kind !== "category") continue;
    if (!boards.has(record.boardPath)) {
      const rules = await boardRulesAt(record.boardPath);
      boards.set(record.boardPath, rules !== null && rules.audience === null);
    }
    if (!boards.get(record.boardPath)) continue;
    const issuer = record.issuer.templatePath;
    if (!houses.has(issuer)) {
      const found = await StuffApi.singleton(issuer).catch(() => null);
      houses.set(issuer, found !== null && MixinApi.isBusiness(found) ? found : null);
    }
    const house = houses.get(issuer) ?? null;
    const words = house ? await orderWords(house, condition.item.category, condition.item.unit, condition.count ?? 1) : null;
    if (house === null || words === null) {
      console.warn(`ContractLogic: the front page cannot word gig ${record.contractId} on ${record.boardPath}; it is left off`);
      continue;
    }
    worded.push({ words, buyer: house.label(), pay: Math.round(record.rewardMinor / unitMinor) });
  }
  return { rows: worded.slice(0, Math.max(0, limit)), total: worded.length };
}

/**
 * ⭐ Play's courier runs (front-page D83): every house's open run, on any
 * board, as posted — its title, the house's public name and its reward as
 * a fixed sum in the Goods rows' style (*3z*), highest first; the top
 * `limit`, and how many are open in all. B6 — as {@link frontGoodsImpl}: a
 * run on a board kept for a group is left off; a title, a house's public
 * name and a whole-zorkmid sum only. A run with no title or no live house
 * is left off and said. P36: the open runs, one rule read per board.
 */
async function frontCouriersImpl(limit: number): Promise<FrontPlayList<FrontPlayGig>> {
  if (!active()) return { rows: [], total: 0 };
  const open = (await liveAfterExpiry(await openCouriers())).filter((r) => r.state === "open");
  open.sort((a, b) => b.rewardMinor - a.rewardMinor || a.postedAt - b.postedAt);
  const unitMinor = BankingApi.money(1).minor;
  const boards = new Map<string, boolean>();
  const rows: FrontPlayGig[] = [];
  for (const record of open) {
    if (!boards.has(record.boardPath)) {
      const rules = await boardRulesAt(record.boardPath);
      boards.set(record.boardPath, rules !== null && rules.audience === null);
    }
    if (!boards.get(record.boardPath)) continue;
    const found = await StuffApi.singleton(record.issuer.templatePath).catch(() => null);
    if (found === null || !MixinApi.isBusiness(found) || record.title === "") {
      console.warn(`ContractLogic: the front page cannot word courier run ${record.contractId} on ${record.boardPath}; it is left off`);
      continue;
    }
    rows.push({ words: record.title, house: found.label(), pay: `${Math.round(record.rewardMinor / unitMinor)}z` });
  }
  return { rows: rows.slice(0, Math.max(0, limit)), total: rows.length };
}

/**
 * *Ale, a keg* (front-page D18): the category in words, capitalized, then
 * the pieces of the house's par line's exemplar that cover `count` — the
 * piece's noun the head of the exemplar row's name (*keg* of *keg of ale*).
 * ⭐ A COUNTABLE good's category is said in the plural (owner, W5b:
 * *Limes, two bags*, never *Lime, two bags*) by the grammar's own plural:
 * a good is countable when the house counts it (`unit: count`) and the
 * category names the things counted — the exemplar holds them (a bag of
 * limes) or is one (a coupe). A good measured by volume or weight is mass
 * (*Ale*, *Gin*, *Soda water*), and so is one counted by a measure of it
 * (*bar of soap*, *sheet of toilet paper* — an exemplar named *X of Y* that
 * holds nothing). Null when the house buys no such line, or its exemplar
 * names nothing.
 */
async function orderWords(house: Stuff & BusinessShape, category: string, unit: string, count: number): Promise<string | null> {
  const line = house.getParLines().find((l) => l.category === category && l.unit === unit);
  if (!line || line.exemplar === "") return null;
  const { holds, packs, stacked, stackNoun } = await exemplarHolds(line);
  const pieces = line.piecesFor(count, holds);
  const name = await TemplateApi.presentationOf(line.exemplar);
  if (pieces <= 0 || name === null) return null;
  const [noun = "", ...measured] = name.bare().split(" of ");
  if (noun.trim() === "") return null;
  // ⭐ A stack is ordered whole. A stack row that names itself (`stackNoun`
  // — a roll) is said in those (*Toilet paper, three rolls*; the owner,
  // 2026-12-24); one that does not is said as the game says a stack, in its
  // units (*six hundred sheets*).
  const named = stacked && stackNoun !== "";
  const piece = named ? stackNoun : noun.trim();
  const units = stacked && !named ? pieces * holds : pieces;
  const many = units === 1 ? `${GrammarApi.articleFor(piece)} ${piece}` : `${GrammarApi.inWords(units)} ${GrammarApi.pluralWord(piece)}`;
  const words = category.replace(/-/g, " ");
  const countable = line.unit === "count" && (packs || measured.length === 0);
  const what = countable ? words.replace(/(\S+)$/, (last) => GrammarApi.pluralWord(last)) : words;
  return `${GrammarApi.cap(what)}, ${many}`;
}

/**
 * What one piece of `line`'s exemplar holds of the line, read off the
 * exemplar's ROW (`extends:` resolved), and whether it holds them by
 * packing them (`packs`: a bag's authored props) — nothing is stood up for a page
 * read: litres are its authored interior, kilos those litres at its interior
 * material's density, a count the things it is authored to hold (a bag of
 * ten limes is ten), the stack it is authored as (`quantity:` — a roll of
 * 200 sheets is 200, `stacked`, with the stack's own name when the row
 * authors one — `stackNoun`, a roll), or itself. The keeper reads the same figure off the
 * piece on the counter (`CategoryMeasure`); this is the kind as authored.
 */
async function exemplarHolds(line: ParLine): Promise<{ holds: number; packs: boolean; stacked: boolean; stackNoun: string }> {
  const row = await Template.findByPath(line.exemplar);
  const data = (row?.data ?? {}) as Record<string, unknown>;
  if (line.unit === "count") {
    const props = Array.isArray(data.props) ? (data.props as Array<Record<string, unknown>>) : [];
    const held = props.reduce((n, p) => n + (typeof p.count === "number" && p.count > 0 ? p.count : 1), 0);
    if (held > 0) return { holds: held, packs: true, stacked: false, stackNoun: "" };
    // ⭐ A stack row (`quantity:` — a 200-sheet roll of toilet paper) is one
    // piece of that many: the keeper's counter counts a stack's whole
    // quantity (`CategoryMeasure`), so the page orders whole stacks too.
    const quantity = typeof data.quantity === "number" && data.quantity > 1 ? data.quantity : 1;
    const stackNoun = typeof data.stackNoun === "string" ? data.stackNoun.trim() : "";
    return { holds: quantity, packs: false, stacked: quantity > 1, stackNoun };
  }
  const litres = typeof data.interiorAmount === "number" ? data.interiorAmount : 0;
  if (line.unit === "L") return { holds: litres, packs: false, stacked: false, stackNoun: "" };
  const material = typeof data.interiorMaterial === "string" ? await Template.findByPath(data.interiorMaterial) : null;
  const density = Number((material?.data as Record<string, unknown> | undefined)?.density ?? 0);
  return { holds: density > 0 ? Math.round(((litres / 1000) * density) * 1000) / 1000 : 0, packs: false, stacked: false, stackNoun: "" };
}

async function openGigsFromImpl(
  originPath: string,
): Promise<ContractRecord[]> {
  if (!active() || originPath.length === 0) return [];
  const live = await liveAfterExpiry(await liveFromOrigin(originPath));
  // ⭐ Read across boards, so each board's rule is asked here (paths D12):
  // a gig on a board kept for one group is never shown to anybody else.
  const asker = actor();
  const usable = new Map<string, boolean>();
  const out: ContractRecord[] = [];
  for (const record of live) {
    let may = usable.get(record.boardPath);
    if (may === undefined) {
      may = await mayUseBoard(await boardRulesAt(record.boardPath), asker);
      usable.set(record.boardPath, may);
    }
    if (may) out.push(record);
  }
  return out;
}

/** Lazy expiry over a candidate set — the one place the sweep-free rule lives. */
async function liveAfterExpiry(
  live: ContractRecord[],
): Promise<ContractRecord[]> {
  const out: ContractRecord[] = [];
  for (const record of live) {
    const fresh = await expireStale(record);
    if (fresh.state === "open" || fresh.state === "claimed") out.push(fresh);
  }
  return out;
}

/**
 * The poster's own environment as a durable path — the default origin.
 * `""` when the poster is nowhere addressable, which reads as *this gig
 * names no origin* rather than as an error: a bounty for something to be
 * fetched from wherever is a legitimate posting.
 */
function originOfPoster(poster: Stuff): string {
  if (!MixinApi.isContainable(poster)) return "";
  return poster.getContainer()?.getTemplatePath() ?? "";
}


/* ═══════════════════ the credit face (economic bootstrap) ═══════════════════ */

/** Game-seconds in a game-year (the calendar's own year). */
const GAME_YEAR_S = EARTH_LIKE.yearLengthDays * EARTH_LIKE.dayLengthSeconds;
/** The Treasury organization — the Note's counterparty, the standing facility's lender. */
const TREASURY_PATH = "/compact/executive/organization/treasury";
/** The papers directory every instrument files under. */
const PAPERS_DIR = "papers";

/** `facts`, when present, are the reason row's (a wordless refusal). */
export type LoanRefusal = { ok: false; reason: string; detail: string; facts?: Record<string, unknown> };
export type IssueLoanResult = { ok: true; contractId: string; advanced: number } | LoanRefusal;

export interface IssueLoanSpec {
  /** The borrower — a Business (the house). */
  borrower: Stuff & BusinessShape;
  /** The lender's counter — its Terms carry the rate and the share. */
  counter: Stuff & Bank;
  principalMinor: number;
  rung: 1 | 2;
}

export interface WindowDefaultRate {
  currency: string;
  /** Σ window advances behind loans since boot (open + closed), minor units. */
  advanced: number;
  /** Σ window advances behind loans that defaulted, minor units. */
  defaulted: number;
  /** defaulted ÷ advanced, or 0. */
  rate: number;
}

export interface TreasuryPaper {
  currency: string;
  openingAdvancesOwed: number;
  notesOwed: number;
  unclaimedHeld: number;
}

/** What {@link ContractApi.writeArrears} records (power-utility D12). */
export interface ArrearsSpec {
  /** The debtor's durable key — a person's identity path, or a house's path. */
  debtorKey: string;
  /** Which the debtor is: a person, a house, or an organization (a town's treasury). */
  debtorKind: ContractParty["kind"];
  /**
   * The creditor — the utility's path for an unpaid bill; the premises'
   * holder for a demand-response credit the utility could not pay (a row
   * runs either way).
   */
  creditorKey: string;
  /** Which the creditor is; a house (`business`) when unsaid. */
  creditorKind?: ContractParty["kind"];
  /** The premises extent the bill was drawn at — its lines name it from this. */
  origin: string;
  /** Minor units unpaid. */
  amountMinor: number;
}

/** A readable line per instrument, for `wallet`, `house book`, `bank book`. */
export interface InstrumentLine {
  contractId: string;
  kind: ContractKind;
  role: "owes" | "holds";
  counterparty: string;
  owedMinor: number;
  principalMinor: number;
  rung: CreditRung;
  state: string;
  words: string;
}

function party(kind: ContractParty["kind"], templatePath: string): ContractParty {
  return { kind, templatePath };
}

/** The Business a party names, when it is resident. */
function businessOf(p: ContractParty): (Stuff & BusinessShape) | null {
  const live = StuffApi.findByTemplatePath(p.templatePath);
  return live && MixinApi.isBusiness(live) ? (live as Stuff & BusinessShape) : null;
}

/** The primary account a party's money lands in, or null. */
async function accountOfParty(p: ContractParty): Promise<string | null> {
  if (p.kind === "business") {
    const biz = businessOf(p);
    if (biz) return EmploymentApi.operatingAccountOf(biz);
  }
  return BankingApi.primaryAccountIdOf(p.templatePath);
}

/** What a party is called, for a paper. */
function labelOfParty(p: ContractParty): string {
  if (p.templatePath === TREASURY_PATH) return "the Treasury";
  const live = StuffApi.findByTemplatePath(p.templatePath);
  if (live && MixinApi.isOrganization(live)) return live.label();
  return live?.getPresentation() ?? p.templatePath;
}

/** The branch a party's papers file under, and the path of one instrument's paper. */
function paperPathFor(p: ContractParty, contractId: string, leaf?: string): string {
  const branch = p.kind === "player"
    ? (ParcelApi.homePathFor(p.templatePath) ?? p.templatePath)
    : p.templatePath;
  return `${branch}/${PAPERS_DIR}/${leaf ?? contractId}`;
}

/**
 * An amount (minor units) in WORDS with its unit — *twenty zorkmids* — the
 * no-gauge rule for a paper a person reads; an amount with a fraction keeps
 * the renderer's digits (*2.06 zorkmids*; D14).
 */
function moneyInWords(minor: number): string {
  const currency = BankingApi.compactCurrency();
  const record = Currency.of(currency);
  if (minor % record.minorPerUnit !== 0) return Money.of(minor, currency).render();
  const units = minor / record.minorPerUnit;
  const unit = units === 1 ? record.unit : record.plural;
  return `${GrammarApi.inWords(units)} ${unit}`;
}

function percentInWords(fraction: number): string {
  const pct = fraction * 100;
  const whole = Math.round(pct);
  return Math.abs(pct - whole) < 1e-9 ? GrammarApi.inWords(whole) : `${pct}`;
}

/** The instrument's face, in words — what a person reads. */
function faceOf(record: ContractRecord): string {
  const t = record.terms;
  if (!t) return "";
  const money = moneyInWords;
  const lines: string[] = [];
  if (record.kind === "note") {
    lines.push(
      `An Arrival Note. ${labelOfParty(record.issuer)} issues this note to the Treasury of the Compact.`,
      `Principal: ${money(t.principalMinor)} — money entered the world against this promise.`,
      `Rate: none — the Compact's rate for newcomers.`,
      `Discharge: forgiven on the first wage earned, or after ${GrammarApi.inWords(t.dischargeAfterGameDays)} game-days, whichever comes first. You earn it into being yours.`,
      `Security: the balance it funded, and nothing else.`,
      `Recourse: none beyond the security. Walk away and the worst case is the unspent balance goes home. No labor is ever owed.`,
    );
  } else if (record.kind === "loan") {
    const secured =
      t.security.kind === "inventory"
        ? "the goods on the counter, title retained by the lender until paid"
        : t.security.kind === "account"
          ? "the balance it funded"
          : "nothing — unsecured";
    lines.push(
      `A loan. ${labelOfParty(record.issuer)} owes ${labelOfParty(record.holder ?? record.issuer)}.`,
      `Principal: ${money(t.principalMinor)}${t.rung === "opening" ? " — the Treasury's standing advance on a new house's first account" : ""}.`,
      `Rate: ${t.ratePerGameYear > 0 ? Terms.free().describeRatePerGameYear(t.ratePerGameYear) : "none"}.`,
      `Repaid as ${percentInWords(t.share)} per cent of each inflow to the borrower's account until principal and interest are cleared. No due date.`,
      `Secured by ${secured}.`,
      `Default: no inflows for the Schedule's horizon while a balance is outstanding; the lender may then act on the security. Nothing chases the borrower beyond it.`,
    );
  } else if (record.kind === "unclaimed") {
    lines.push(
      `Unclaimed property. The Treasury holds ${money(t.principalMinor)} for ${labelOfParty(record.holder ?? record.issuer)}, reclaimable on return, whenever that is. The state cannot default.`,
    );
  }
  return lines.join("\n");
}

/** Write (or rewrite) an instrument's paper under each party's branch. */
async function fileInstrument(record: ContractRecord, appended: string[] = []): Promise<void> {
  const data = {
    contractId: record.contractId,
    kind: record.kind,
    state: record.state,
    issued: record.postedAt,
    face: faceOf(record),
    owedMinor: record.owedMinor,
    history: appended,
  };
  const parties: ContractParty[] = [record.issuer];
  if (record.holder) parties.push(record.holder);
  for (const p of parties) {
    const leaf = record.kind === "note" && p.kind === "player" ? "arrival-note" : record.contractId;
    try {
      await DocumentApi.saveInstrument(p.templatePath, paperPathFor(p, record.contractId, leaf), data);
    } catch {
      /* a party with no branch (a raw test key) keeps no paper — the row is the claim */
    }
  }
}

/** Append a dated line to an instrument's papers. */
async function appendToPapers(record: ContractRecord, line: string): Promise<void> {
  const leaf = record.kind === "note" && record.issuer.kind === "player" ? "arrival-note" : record.contractId;
  // ⭐ The machine reads the paper it is appending to (privacy-holes W1): an
  // append lands inside ANOTHER party's command (a lender discharging, a
  // wage landing), and a refused read would silently drop the history. Only
  // the prior lines leave the closure (D96); a paper not yet filed reads as
  // none (`read` answers null), and any other failure is thrown — never
  // floored to "no history" and the paper rewritten without it.
  const prior = await AccessApi.asWorld('papers', async () => {
    const existing = await DocumentApi.read(paperPathFor(record.issuer, record.contractId, leaf));
    const lines = (existing?.data as { history?: unknown } | undefined)?.history;
    return Array.isArray(lines) ? lines.filter((x): x is string => typeof x === "string") : [];
  });
  await fileInstrument(record, [...prior, line]);
}

/**
 * ⭐ Accrual is stamp-forward on every touch: `owed *= (1 + r)^(Δ game-years)`,
 * the continuous-compounding approximation over the interval since the
 * last stamp, in integer minor units. A 0% instrument only re-stamps.
 */
function accrue(record: ContractRecord): void {
  const now = worldSeconds();
  const t = record.terms;
  if (!t || record.owedMinor <= 0) {
    record.owedStampS = now;
    return;
  }
  const dt = Math.max(0, now - record.owedStampS);
  if (t.ratePerGameYear > 0 && dt > 0) {
    const years = dt / GAME_YEAR_S;
    record.owedMinor = Math.round(record.owedMinor * Math.pow(1 + t.ratePerGameYear, years));
  }
  record.owedStampS = now;
}

/** A new instrument row, common to every kind. */
function newInstrument(
  kind: ContractKind,
  issuer: ContractParty,
  holder: ContractParty,
  terms: CreditTermsData,
): ContractRecord {
  const record = new ContractRecord();
  record.contractId = SecurityApi.uuid();
  record.kind = kind;
  record.state = "open";
  record.issuer = issuer;
  record.holder = holder;
  record.terms = terms;
  record.owedMinor = terms.principalMinor;
  record.owedStampS = worldSeconds();
  record.postedAt = worldSeconds();
  return record;
}

/* ── who may read a contract (privacy-holes D6) ── */

/**
 * ⭐⭐ **May whoever is acting read paper whose parties are `owners`?**
 * (privacy-holes D6.) A party themselves or the system
 * (`AccessApi.isReader`), else — when a party is a live organization — one
 * of its people (`opensBooksTo`). Anyone else is refused
 * `accounts-not-yours`: contracts and instruments take the money refusal's
 * shape, and the line never names whose paper it is.
 */
async function requirePartyReader(owners: readonly string[]): Promise<void> {
  const known = owners.filter((o) => o !== "");
  if (AccessApi.isReader(known)) return;
  const actor = ExecutionContextApi.getActor();
  if (actor instanceof Stuff) {
    for (const owner of known) {
      const live = StuffApi.findByIdentityPath(owner)[0];
      if (live && MixinApi.isOrganization(live) && (await live.opensBooksTo(actor))) return;
    }
  }
  throw new Refusal("accounts-not-yours");
}

/** A contract's parties — issuer, claimant, holder — as owner keys. */
function partiesOf(record: ContractRecord): string[] {
  return [record.issuer.templatePath, record.claimant, record.holder?.templatePath ?? ""];
}

/* ── the gates: reads of the borrower's own ledger ── */

/**
 * Completed supplier terms — the borrower's PURCHASE HISTORY (the
 * requirements' rung-1 borrower is *"a shop with a clean purchase
 * history"*): `payment` legs OUT of the borrower's account that paid a
 * supplier for goods. Two shapes, one event: a `terms` leg (the shop
 * paying a consignor at sale — rung 0 completed) and a `sales` leg to
 * another HOUSE's account (the keeper paying at a supplier's counter —
 * the same term, settled on the spot). ⭐ Build decision (W7): the plan's
 * gate read only the `terms` leg, under which a shop that buys for cash
 * at the cash-and-carry — every keeper's `stocks` beat — could never
 * climb, and the NPC borrower the drive watches would have been dead.
 */
async function completedTermsOf(borrowerAccountId: string): Promise<number> {
  // ⭐ The lender's gate reads the borrower's ledger (privacy-holes W4): it
  // runs inside the borrower's command, a worker's or a customer's, so it is
  // the world's read. The rows stay here; only the count leaves.
  const rows = await AccessApi.asWorld('credit', () => BankingApi.entriesFor(borrowerAccountId));
  const houses = new Map<string, boolean>();
  let n = 0;
  for (const r of rows) {
    if (r.fromAccount !== borrowerAccountId || r.kind !== "payment") continue;
    if (r.category === "terms") {
      n += 1;
      continue;
    }
    if (r.category !== "sales" || !r.toAccount) continue;
    let isHouse = houses.get(r.toAccount);
    if (isHouse === undefined) {
      const owner = await BankingApi.ownerKeyOf(r.toAccount);
      const live = owner ? StuffApi.findByTemplatePath(owner) : null;
      isHouse = live !== undefined && live !== null && MixinApi.isBusiness(live);
      houses.set(r.toAccount, isHouse);
    }
    if (isHouse) n += 1;
  }
  return n;
}

/** Loans of `rung` the borrower has fully repaid. */
async function settledLoansOf(borrowerKey: string, rung: CreditRung): Promise<number> {
  const rows = await contractsIn("loan", "settled");
  return rows.filter((r) => r.issuer.templatePath === borrowerKey && r.terms?.rung === rung).length;
}

/** Loans the borrower has defaulted on (ever). */
async function breachedLoansOf(borrowerKey: string): Promise<ContractRecord[]> {
  const rows = await contractsIn("loan", "breached");
  return rows.filter((r) => r.issuer.templatePath === borrowerKey);
}

/**
 * ⭐⭐ The loans that still BAR this borrower: breached **and still owed**.
 *
 * The breach itself never leaves the record — the row stays `breached`
 * for good, and the papers keep saying so, because the deed happened and
 * a credit history is exactly that record. What lifts is the **bar**,
 * and it lifts when the lender is made whole: the creditor's claim on
 * this borrower's inflows continues past default (see
 * `repaymentSplitsForImpl`), so a house that keeps trading pays down
 * what the security did not cover and can borrow again.
 *
 * ⚠ It shipped without this: nothing could repay a breached row and
 * nothing cleared the count, so one default ended a business's access to
 * credit permanently, with no way to pay its way back. Nobody chose
 * that — it fell out of the gate being a bare count of breaches. **A
 * refusal is only honest if something lifts it.** What a future rating
 * wants is both facts, and both are on the row: it defaulted, and
 * whether it has since cleared.
 */
async function defaultedLoansOf(borrowerKey: string): Promise<number> {
  return (await breachedLoansOf(borrowerKey)).filter((r) => r.owedMinor > 0).length;
}

/** The share a lender posts, clamped to the reserve's bounds. */
function clampShare(posted: number): number {
  const min = dial(AppSettingKeys.reserveRepaymentShareMin, 0.1);
  const max = dial(AppSettingKeys.reserveRepaymentShareMax, 0.5);
  const share = posted > 0 ? posted : min;
  return Math.min(max, Math.max(min, share));
}

/**
 * ⭐ **Issue a loan** — rungs 1 and 2 (economic bootstrap D12). Every gate
 * is a read of the borrower's own ledger, and a refusal names the number.
 * Rung 1 (inventory finance): the bank advances the principal from its
 * own balance, then presents the paper at the window and is advanced
 * `(1 − h) × principal` back — so the bank need only hold the haircut
 * share. Rung 2 (working capital): from the bank's own balance only,
 * unsecured, bounded by the Schedule's cap. ⚠ Rung 1 is refused
 * `shut` while `reserve.windowOpen` is 0 (the alpha's setting).
 */
async function issueLoanImpl(spec: IssueLoanSpec): Promise<IssueLoanResult> {
  if (!active()) return { ok: false, reason: "offline", detail: "" };
  const { borrower, counter, principalMinor, rung } = spec;
  if (!Number.isInteger(principalMinor) || principalMinor <= 0) {
    return { ok: false, reason: "bad-amount", detail: String(principalMinor) };
  }
  const terms = counter.getTerms();
  if (!terms.lends()) {
    return { ok: false, reason: "no-lending-terms", detail: counter.getBank() };
  }
  const counterPath = counter.getTemplatePath() ?? "";
  const lender = counterPath ? await EmploymentApi.ensureOperatorAt(counterPath) : null;
  if (!lender) {
    return { ok: false, reason: "no-lender", detail: counterPath };
  }
  if (!lender.isChartered("bank")) {
    return { ok: false, reason: "not-chartered", detail: lender.getTemplatePath() ?? "" };
  }
  const borrowerKey = borrower.getAccountPath();
  const borrowerAccount = await EmploymentApi.operatingAccountOf(borrower);
  const lenderAccount = await EmploymentApi.operatingAccountOf(lender);
  const currency = BankingApi.compactCurrency();

  // The gates — numbers of ledger events, named in the refusal.
  const standing = (await breachedLoansOf(borrowerKey)).filter((r) => r.owedMinor > 0);
  if (standing.length > 0) {
    const outstanding = standing.reduce((n, r) => n + r.owedMinor, 0);
    return {
      ok: false,
      reason: "ladder-gate",
      detail: `a defaulted loan stands on the book: ${GrammarApi.inWords(standing.length)}, ${moneyInWords(outstanding)} still owed — the bar lifts when it is paid`,
    };
  }
  let security: CreditSecurity = { kind: "none" };
  let windowAdvanceMinor = 0;
  if (rung === 1) {
    // ⭐ The window is shut for the alpha (money-sweep W10; owner,
    // 2026-12-16: bank credit off) — rung 1 is the rung the window funds,
    // so a shut window refuses it at the door, before any gate is read.
    if (dial(AppSettingKeys.reserveWindowOpen, 0) <= 0) {
      return { ok: false, reason: "window-shut", detail: counter.getBank(), facts: { bank: counter.getBank() } };
    }
    const need = Math.max(0, Math.floor(dial(AppSettingKeys.reserveLadderTermsRequired, 3)));
    const have = await completedTermsOf(borrowerAccount);
    if (have < need) {
      return {
        ok: false,
        reason: "ladder-gate",
        detail: `${GrammarApi.inWords(need)} completed supplier terms are required; you have ${GrammarApi.inWords(have)}`,
      };
    }
    const counters = borrower.getOperatingLocations().filter((p) => {
      const live = StuffApi.findByTemplatePath(p);
      return live !== undefined && MixinApi.isConsignmentShelf(live);
    });
    const secured = counters[0];
    if (!secured) {
      return { ok: false, reason: "no-security", detail: "the house operates no counter to pledge" };
    }
    security = { kind: "inventory", counterPath: secured };
    const haircut = dial(AppSettingKeys.reserveHaircut, 0.2);
    windowAdvanceMinor = Math.floor(principalMinor * (1 - haircut));
    const bankMustHold = principalMinor - windowAdvanceMinor;
    if (BankingApi.balanceOf(lenderAccount).minor < bankMustHold) {
      return {
        ok: false,
        reason: "lender-short",
        detail: `the bank must hold the haircut share, ${Money.of(bankMustHold, currency).render()}`,
      };
    }
  } else {
    const need = Math.max(0, Math.floor(dial(AppSettingKeys.reserveLadderLoansRequired, 2)));
    const have = await settledLoansOf(borrowerKey, 1);
    if (have < need) {
      return {
        ok: false,
        reason: "ladder-gate",
        detail: `${GrammarApi.inWords(need)} repaid inventory loans are required; you have ${GrammarApi.inWords(have)}`,
      };
    }
    // The dial is whole zorkmids; the cap is minor (D14).
    const cap = BankingApi.money(Math.floor(dial(AppSettingKeys.reserveLadderWorkingCapitalCap, 5000))).minor;
    const drawn = (await owedBy(borrowerKey, "loan"))
      .filter((r) => r.terms?.rung === 2)
      .reduce((n, r) => n + r.owedMinor, 0);
    if (drawn + principalMinor > cap) {
      return {
        ok: false,
        reason: "ladder-gate",
        detail: `the working-capital line is capped at ${Money.of(cap, currency).render()}; ${Money.of(drawn, currency).render()} is drawn`,
      };
    }
    if (BankingApi.balanceOf(lenderAccount).minor < principalMinor) {
      return { ok: false, reason: "lender-short", detail: "the bank lends working capital from its own balance only" };
    }
  }

  // The bank must hold the whole principal at the moment it advances; the
  // window refills (1 − h) of it a breath later. So a rung-1 lender whose
  // balance is between the haircut share and the principal is bridged by
  // the window FIRST, memo'd to the paper's id.
  // ⭐ The money moves before the row is written open (money-sweep #278): a
  // loan that did not advance is never on anybody's book. An advance that
  // fails returns the window's mint and writes nothing.
  const record = newInstrument(
    "loan",
    party("business", borrowerKey),
    party("business", lender.getTemplatePath() ?? ""),
    {
      rung,
      ratePerGameYear: terms.getLoanRatePerGameYear(),
      share: clampShare(terms.getRepaymentShare()),
      security,
      principalMinor,
      windowAdvanceMinor,
      dischargeOnFirstWage: false,
      dischargeAfterGameDays: 0,
    },
  );
  if (windowAdvanceMinor > 0) {
    await BankingApi.windowAdvance(lenderAccount, Money.of(windowAdvanceMinor, currency), record.contractId);
  }
  let txId: string;
  try {
    txId = await BankingApi.advance(lenderAccount, borrowerAccount, Money.of(principalMinor, currency), `loan ${record.contractId}`);
  } catch (err) {
    if (windowAdvanceMinor > 0) {
      // ⭐ The window's mint goes back as far as the bank's account holds it
      // (money-sweep finalize): what it could not drain is the bank's debt
      // to the reserve, and it is written — on this paper, which advanced
      // nothing to the borrower and stands breached for the window alone.
      const drained = await BankingApi.windowRepay(lenderAccount, Money.of(windowAdvanceMinor, currency), record.contractId);
      const stillOwed = windowAdvanceMinor - drained;
      if (stillOwed > 0 && record.terms) {
        record.terms = { ...record.terms, principalMinor: 0, windowAdvanceMinor: stillOwed };
        record.owedMinor = 0;
        record.state = "breached";
        await saveRecord(record);
        await appendEvent(record.contractId, "defaulted", { memo: `the advance failed; window ${stillOwed}` });
      }
    }
    throw err;
  }
  await saveRecord(record);
  await appendEvent(record.contractId, "advanced", {
    counterparty: borrowerKey,
    txId,
    memo: rung === 1 ? `inventory finance; window ${windowAdvanceMinor}` : "working capital",
  });
  await fileInstrument(record);
  return { ok: true, contractId: record.contractId, advanced: principalMinor };
}

/** Did a pack's install write the content row at `path`? (Its `sourcePack` stamp, which only the installer writes.) */
async function isShippedRow(path: string | null): Promise<boolean> {
  if (!path) return false;
  const rows = (await PersistApi.find(Collections.Content, { path })) as Array<{ sourcePack?: unknown }>;
  return rows.some((r) => typeof r.sourcePack === "string" && r.sourcePack !== "");
}

/**
 * The standing facility (economic bootstrap D9): a business's OPENING
 * ADVANCE — a 0% loan from the Treasury on its first account, secured by
 * that account, repaid as a share of inflows like any loan. Refused (a
 * value) when the treasury cannot cover it. Idempotent per borrower.
 * ⭐ Sized by the house's own row (`openingAdvance`, money-sweep W10): a
 * house whose row names none is refused `no-facility` and opens on nothing.
 */
async function openingAdvanceImpl(businessKey: string): Promise<IssueLoanResult> {
  if (!active()) return { ok: false, reason: "offline", detail: "" };
  const lent = await lentOnce.run(businessKey, () => signOpeningAdvance(businessKey));
  if (!lent.ok) return lent;
  const { business, record, treasury, borrowerAccount, principal } = lent;
  const borrowerKey = business.getAccountPath();
  const txId = await BankingApi.advance(treasury, borrowerAccount, principal, `opening advance ${record.contractId}`);
  await appendEvent(record.contractId, "advanced", { counterparty: borrowerKey, txId, memo: "opening advance" });
  await fileInstrument(record);
  // ⭐ The house's opening orders go up with the money that funds them
  // (front-page D31) — on the advance's own once-test, so a restart, which
  // finds the advance already lent, posts nothing.
  await postOpeningOrdersImpl(business, borrowerAccount);
  return { ok: true, contractId: record.contractId, advanced: principal.minor };
}

/** What an opening advance is lent on, once its paper is signed. */
interface SignedAdvance {
  ok: true;
  business: Stuff & BusinessShape;
  record: ContractRecord;
  treasury: string;
  borrowerAccount: string;
  principal: Money;
}

/**
 * ⭐ The once-test and the paper that answers it, only ever inside the house's
 * {@link lentOnce} section: a roster standing up asks for its house's account once a
 * hand, and two that both found no advance were lent two. ⚠ The money and the orders come
 * after, outside: they ask for the account again, and would wait on themselves.
 */
async function signOpeningAdvance(
  businessKey: string,
): Promise<SignedAdvance | LoanRefusal> {
  const live =
    // A relation resolved at the act (the scan sweep): not booted.
    await StuffApi.singleton(businessKey).catch(() => null);
  if (!live || !MixinApi.isBusiness(live)) return { ok: false, reason: "no-business", detail: businessKey };
  const business = live as Stuff & BusinessShape;
  const borrowerKey = business.getAccountPath();
  const already = (await owedBy(borrowerKey, "loan")).some((r) => r.terms?.rung === "opening");
  if (already) return { ok: false, reason: "already-advanced", detail: borrowerKey };
  // ⭐ The house's OWN row says what it is advanced (money-sweep W10; owner,
  // 2026-12-16) — whole zorkmids; the principal is minor (D14). None = no
  // facility: the house opens on nothing.
  const principalMinor = BankingApi.money(business.getOpeningAdvance()).minor;
  // ⭐ The Treasury advances a house a PACK ships (owner, 2026-12-16: house by
  // house, by name). A row written in the world names its own figure, and
  // nobody at the Treasury has read it.
  if (principalMinor <= 0 || !(await isShippedRow(live.getTemplatePath()))) {
    return { ok: false, reason: "no-facility", detail: "" };
  }
  const currency = BankingApi.compactCurrency();
  await BankingApi.reconcilePerpetual(currency);
  const treasury = await BankingApi.treasuryAccountId(currency);
  // ⚠ The PRIMARY account read, not `operatingAccountOf` — that seam is
  // what asked for this advance, and asking it back would recurse until
  // the heap went (found the first time it ran).
  const borrowerAccount = await BankingApi.primaryAccountIdOf(borrowerKey);
  if (!borrowerAccount) return { ok: false, reason: "no-account", detail: borrowerKey };
  if (BankingApi.balanceOf(treasury).minor < principalMinor) {
    return { ok: false, reason: "treasury-short", detail: Money.of(principalMinor, currency).render() };
  }
  const record = newInstrument(
    "loan",
    party("business", borrowerKey),
    party("organization", TREASURY_PATH),
    {
      rung: "opening",
      ratePerGameYear: 0,
      share: clampShare(0),
      security: { kind: "account", accountId: borrowerAccount },
      principalMinor,
      windowAdvanceMinor: 0,
      dischargeOnFirstWage: false,
      dischargeAfterGameDays: 0,
    },
  );
  await saveRecord(record);
  return { ok: true, business, record, treasury, borrowerAccount, principal: Money.of(principalMinor, currency) };
}

/**
 * ⭐⭐ **The house's opening orders** (front-page D31; owner, 2026-12-23 G1:
 * *"its all just staged content"*): each `openingOrders` entry on the
 * Business row posted once, as the house, right after the Treasury lends
 * its opening advance — the same gig its keeper's `job post supply …
 * --bounty --business --from <supplier>` makes. The par line's category,
 * unit and supplier; count = pieces × what one piece holds; reward = the
 * pieces at the supplier counter's posted price (`counter.pieceFor`, the
 * keeper's own arithmetic) — the goods alone (D83); destination and board
 * from the purchasing seat's duty. Then the house's courier run, whose
 * reward is that duty's carriage, goes up beside them. Each escrows its
 * reward from the house's account, which the advance has just funded — a
 * loan and escrows, no new money door; an order is posted only while the
 * carriage stays funded beside it. An order the house cannot word, price or
 * fund is not posted, and is said (P3).
 */
async function postOpeningOrdersImpl(business: Stuff & BusinessShape, accountId: string): Promise<void> {
  const orders = business.getOpeningOrders();
  if (orders.length === 0) return;
  const where = business.getIdentityPath() ?? "";
  const duty = purchasingDutyOf(business);
  if (duty === null) {
    console.warn(`ContractLogic: ${where} names opening orders but no purchasing duty names a board, a bench and a carriage — none posted`);
    return;
  }
  const board = await boardRulesAt(duty.board);
  const unitMinor = BankingApi.money(1).minor;
  const carriageMinor = BankingApi.money(duty.carriage).minor;
  for (const order of orders) {
    const skip = (why: string): void =>
      console.warn(`ContractLogic: ${where}'s opening order for ${order.pieces} of ${order.category} is not posted — ${why}`);
    const line = business.getParLines().find((l) => l.category === order.category);
    if (!line || line.supplier === "") {
      skip("the house has no par line for it with a supplier");
      continue;
    }
    const supplier = await StuffApi.singleton(line.supplier).catch(() => null);
    const at = supplier !== null && MixinApi.isBusiness(supplier) ? await supplier.supplyCounter() : null;
    const fromPath = at?.room.getTemplatePath() ?? "";
    if (at === null || fromPath === "") {
      skip(`its supplier ${line.supplier} sells from no counter`);
      continue;
    }
    const piece = at.counter.pieceFor(line);
    if (piece === null) {
      skip(`${fromPath}'s counter sells nothing of it`);
      continue;
    }
    // Whole zorkmids, in minor so a fractional price multiplies exactly —
    // the goods alone; the carriage is the courier run's (D83).
    const rewardMinor = Math.ceil((order.pieces * piece.priceMinor) / unitMinor) * unitMinor;
    if (BankingApi.balanceOf(accountId).minor < rewardMinor + carriageMinor) {
      skip(`the house cannot fund ${Money.of(rewardMinor, BankingApi.compactCurrency()).render()} and the run beside it`);
      continue;
    }
    const condition: ConditionData = {
      template: "supply",
      item: { kind: "category", category: line.category, unit: line.unit },
      destinationPath: duty.bench,
      count: Math.round(order.pieces * piece.holds * 1000) / 1000,
    };
    const invalid = Condition.validate(condition);
    if (invalid) {
      skip(invalid);
      continue;
    }
    try {
      const posted = await writeGig(
        { boardPath: duty.board, condition, rewardMinor, claimMode: "open-bounty", asBusiness: true },
        { party: party("business", where), accountId },
        board,
        fromPath,
      );
      if (!posted.ok) skip(posted.reason);
    } catch (error) {
      // The advance is lent once, so these are never tried again: one order
      // that cannot be written must not cost the house the rest.
      void DiagnosticApi.record(besideTheOrder(where, `the opening order for ${order.pieces} of ${order.category} was not posted`, error)).catch(() => undefined);
    }
  }
  await keepCourierRun(where, accountId);
}

/**
 * The purchasing seat's duty that orders for the house (front-page D31): the
 * first duty of a `purchases` seat whose config names a board, a bench and
 * a carriage — the keeper's own config, read for the house's opening
 * orders. Null when no seat's duty names all three.
 */
function purchasingDutyOf(house: Stuff & BusinessShape): { board: string; bench: string; carriage: number } | null {
  for (const position of house.getPositions()) {
    if (!position.purchases) continue;
    for (const duty of position.duties) {
      const config = duty.config ?? {};
      const carriage = Number(config.reward);
      if (typeof config.board === "string" && typeof config.bench === "string" && Number.isFinite(carriage) && carriage > 0) {
        return { board: config.board, bench: config.bench, carriage };
      }
    }
  }
  return null;
}

/* ─────────────── the courier run (front-page D83) ─────────────── */

/**
 * ⭐ **One house's run, kept in order.** Posting and closing a house's run
 * read its open orders and its live run and write one of them; two settles
 * at once must not post two runs, and a settle holds it from the order's
 * flip to the run's pay ({@link completeImpl}). Outer to the contract's
 * section and the board's (SerialQueue's lock order): nothing inside those
 * calls back here. ⚠ Nothing inside it opens an account: the house's comes
 * in with the caller, since opening one can lend the house its advance,
 * whose opening orders ask for this section again — and it never comes.
 */
const courierRuns = new SerialQueue();

/**
 * The par line `condition` orders against, when the house buys it from a
 * supplier — a category by its category and unit, a kind by the line's
 * exemplar. Null when no line names a supplier for it: nobody can be sent
 * to fetch it.
 */
function suppliedLineFor(house: Stuff & BusinessShape, condition: ConditionData): ParLine | null {
  const item = condition.item;
  const line = house.getParLines().find((l) =>
    item.kind === "category" ? l.category === item.category && l.unit === item.unit : item.kind === "template" && l.exemplar === item.path,
  );
  return line !== undefined && line.supplier !== "" ? line : null;
}

/**
 * ⭐⭐ **The house's run follows its needs** (front-page D83; the owner,
 * 2026-12-25: *"it's for 'whatever needs to be stocked' and if that is
 * nothing then the gig goes away until something needs stocking"*). A house
 * that has an open goods order its suppliers sell has ONE open courier run
 * on its purchasing seat's board — reward the seat's carriage, escrowed
 * from the house; a house with none has no run, and a run left open is
 * closed with its stake returned. Asked after every order a house posts or
 * settles, and lazily of an open run by {@link expireStale}. P3: a house
 * whose seat names no carriage, or that cannot fund it, posts no run and
 * says so. P36: the house's own open orders and its one run. `accountId` is the
 * house's account, off the posting that asks.
 */
async function reconcileCourierRunOf(houseKey: string, accountId: string): Promise<void> {
  if (!active() || houseKey === "") return;
  await courierRuns.run(houseKey, () => reconcileCourierRunWithin(houseKey, accountId));
}

/** {@link reconcileCourierRunOf} beside an order already posted: a failure is recorded, and the order stands. */
async function keepCourierRun(houseKey: string, accountId: string): Promise<void> {
  try {
    await reconcileCourierRunOf(houseKey, accountId);
  } catch (error) {
    void DiagnosticApi.record(besideTheOrder(houseKey, "an order is posted, but the courier run beside it is not", error)).catch(() => undefined);
  }
}

/** {@link reconcileCourierRunOf}'s body — only ever inside the house's {@link courierRuns} section. */
async function reconcileCourierRunWithin(houseKey: string, accountId: string): Promise<void> {
  const live = StuffApi.findByIdentityPath(houseKey)[0] ?? (await StuffApi.singleton(houseKey).catch(() => null));
  if (live === null || !MixinApi.isBusiness(live)) {
    console.warn(`ContractLogic: ${houseKey} posts goods orders but is no house that stands up — its courier run is not kept`);
    return;
  }
  const house = live as Stuff & BusinessShape;
  const orders = await liveAfterExpiry(await openHouseSupply(houseKey));
  const needs = orders.filter((r) => r.state === "open" && r.clause !== null && suppliedLineFor(house, r.clause.condition) !== null);
  const runs = (await liveCouriersOf(houseKey)).filter((r) => r.state === "open");
  if (needs.length === 0) {
    for (const run of runs) await closePosting(run, "nothing left to fetch");
    return;
  }
  if (runs.length > 0) return;
  const duty = purchasingDutyOf(house);
  if (duty === null) {
    console.warn(`ContractLogic: ${houseKey} has goods to fetch, but no purchasing duty names a board, a bench and a carriage — no courier run posted`);
    return;
  }
  const condition: ConditionData = {
    template: "courier",
    item: { kind: "identity", identityPath: houseKey },
    destinationPath: duty.bench,
  };
  const rewardMinor = BankingApi.money(duty.carriage).minor;
  const posted = await writeGig(
    {
      boardPath: duty.board,
      condition,
      rewardMinor,
      claimMode: "open-bounty",
      asBusiness: true,
    },
    { party: party("business", houseKey), accountId },
    await boardRulesAt(duty.board),
    needs[0]!.origin,
    await courierTitle(house, needs),
  );
  if (!posted.ok) console.warn(`ContractLogic: ${houseKey}'s courier run is not posted — ${posted.reason}`);
}

/**
 * ⭐ The run's title, worded once where it is posted (D83):
 * *Courier: whatever needs stocking, from Market Street* —
 * where its suppliers sell (the board and the page name the house beside
 * it, so the title does not): each supplier
 * counter's locality by name (*Market Street*), else the supplier's own
 * public name; several, joined.
 */
async function courierTitle(house: Stuff & BusinessShape, needs: readonly ContractRecord[]): Promise<string> {
  const { AddressApi } = await import("../../../api/address");
  const places: string[] = [];
  const asked = new Set<string>();
  for (const need of needs) {
    const line = need.clause ? suppliedLineFor(house, need.clause.condition) : null;
    if (line === null || asked.has(line.supplier)) continue;
    asked.add(line.supplier);
    const supplier = await StuffApi.singleton(line.supplier).catch(() => null);
    if (supplier === null || !MixinApi.isBusiness(supplier)) continue;
    const at = await supplier.supplyCounter();
    // `resolveLocalityFor` never throws; a counter on no addressed street is
    // named by its house.
    const locality = at !== null ? await AddressApi.resolveLocalityFor(at.room) : null;
    const name = locality?.getName() ?? supplier.label();
    if (!places.includes(name)) places.push(name);
  }
  const from = places.length > 0 ? `, from ${GrammarApi.joinList(places)}` : "";
  return `Courier: whatever needs stocking${from}`;
}

/** Close an open posting nobody will fill — expired, its stake back to the issuer. The stake that will not move leaves it open. */
async function closePosting(posting: ContractRecord, memo: string): Promise<void> {
  const now = WorldClockApi.getNow().rawValue();
  const closed = await claimRecord(posting.contractId, (r) => {
    if (r.state !== "open") return false;
    r.state = "expired";
    r.closedAt = now;
    return true;
  });
  if (!closed) return;
  let txId = "";
  if (BankingApi.escrowBalanceOf(closed.contractId).minor > 0) {
    try {
      txId = await BankingApi.escrowRevert(
        closed.contractId,
        closed.issuerAccountId,
        Money.of(closed.rewardMinor, BankingApi.compactCurrency()),
      );
    } catch (err) {
      await claimRecord(closed.contractId, (r) => {
        if (r.state !== "expired") return false;
        r.state = "open";
        r.closedAt = 0;
        return true;
      });
      throw err;
    }
  }
  await appendEvent(closed.contractId, "reverted", { counterparty: closed.issuer.templatePath, txId, memo });
  await BankingApi.escrowClose(closed.contractId);
}

/**
 * ⭐ Did the goods that settled an order come from its supplier (D83)? Any
 * sold piece — or what it holds (a bag and its limes) — of a kind the
 * order's supplier posts a price for on its counter. A supplier that does
 * not load answers no, and says so.
 */
async function fetchedFromSupplier(house: Stuff & BusinessShape, condition: ConditionData, sold: readonly Stuff[]): Promise<boolean> {
  if (sold.length === 0) return false;
  const line = suppliedLineFor(house, condition);
  if (line === null) return false;
  const supplier = await StuffApi.singleton(line.supplier).catch(() => null);
  const counter = supplier !== null && MixinApi.isBusiness(supplier) ? (await supplier.supplyCounter())?.counter ?? null : null;
  if (counter === null || !MixinApi.isPricedOffer(counter)) {
    console.warn(`ContractLogic: ${line.supplier} sells from no priced counter — a delivery to ${house.getIdentityPath() ?? ""} is not read as a run`);
    return false;
  }
  const sells = (t: Stuff, depth: number): boolean => {
    if (counter.priceFor(t.getTemplatePath() ?? "") !== null) return true;
    if (depth >= MAX_SEARCH_DEPTH || !MixinApi.isContainer(t)) return false;
    return t.getContents().some((inner) => sells(inner, depth + 1));
  };
  return sold.some((piece) => sells(piece, 0));
}

/**
 * ⭐ Pay the house's open run to `completerKey` (D83): settled to them, its
 * stake released to `payee`, closed. Answers what it paid (minor), 0 when
 * the house has no open run. The run pays once — the next goes up from
 * {@link reconcileCourierRunOf} while the house still needs something.
 */
async function payCourierRun(houseKey: string, completerKey: string, payee: string): Promise<number> {
  const run = (await liveCouriersOf(houseKey)).find((r) => r.state === "open");
  if (run === undefined) return 0;
  const settled = await claimRecord(run.contractId, (r) => {
    if (r.state !== "open") return false;
    r.state = "settled";
    r.settledBy = completerKey;
    r.closedAt = WorldClockApi.getNow().rawValue();
    return true;
  });
  if (!settled) return 0;
  let txId: string;
  try {
    txId = await BankingApi.escrowRelease(run.contractId, payee, Money.of(settled.rewardMinor, BankingApi.compactCurrency()));
  } catch (err) {
    // The stake did not move: the run stands open as it was.
    await claimRecord(run.contractId, (r) => {
      if (r.state !== "settled" || r.settledBy !== completerKey) return false;
      r.state = "open";
      r.settledBy = "";
      r.closedAt = 0;
      return true;
    });
    throw err;
  }
  await appendEvent(run.contractId, "settled", { actor: completerKey, counterparty: completerKey, txId });
  await BankingApi.escrowClose(run.contractId);
  return settled.rewardMinor;
}

export type IssueNoteResult = { ok: true; contractId: string; principal: number; paperPath: string } | LoanRefusal;

/**
 * ⭐ **The Arrival Note** (economic bootstrap D10). At `embody confirm`
 * the member ISSUES a note to the Treasury and receives the principal as
 * coin in hand — money entered the world against this promise. Rate 0
 * (the Compact's rate for newcomers); discharged by the first wage or by
 * the Schedule's game-days, whichever first; secured by the balance it
 * funded and nothing else; NO RECOURSE beyond it. Written by the machine,
 * filed in the member's own papers at `/home/<key>/papers/arrival-note`.
 * No character in the fiction hands it over. Idempotent per member.
 */
async function issueNoteImpl(key: string): Promise<IssueNoteResult> {
  if (!active()) return { ok: false, reason: "offline", detail: "" };
  if (!key) return { ok: false, reason: "no-identity", detail: "" };
  // ⭐ One note per member, claimed in order (money-sweep D4): a second ask
  // waits for the first and finds it issued.
  return lentOnce.run(key, () => issueNoteWithin(key));
}

/**
 * What is lent once, per borrower: a member's Arrival Note, a house's opening
 * advance ({@link signOpeningAdvance}). Two asks at once issue one. The Note's
 * section holds across the disbursement on purpose — the record is saved
 * only after the coin is in hand — and never enters itself; the ledger's
 * queue inside it is innermost (SerialQueue's rule).
 */
const lentOnce = new SerialQueue();

/** {@link issueNoteImpl}'s body — only ever inside the member's {@link lentOnce} section. */
async function issueNoteWithin(key: string): Promise<IssueNoteResult> {
  // The member, resident: an Avatar by its player id, else whatever is
  // registered at the key (a fixture).
  const playerId = key.startsWith("/platform/agent/Avatar/") ? key.split("/").filter(Boolean).pop() ?? "" : "";
  const live = (playerId ? PlayerApi.findAvatarByPlayerId(playerId) : undefined) ?? StuffApi.findByTemplatePath(key);
  if (!live || !MixinApi.isContainer(live)) return { ok: false, reason: "no-hands", detail: key };
  const avatar = live as Stuff & Container;
  const already = await owedBy(key, "note");
  if (already.length > 0) return { ok: false, reason: "already-issued", detail: key };
  // The dial is whole zorkmids; the principal is minor (D14).
  const principal = BankingApi.money(Math.floor(dial(AppSettingKeys.treasuryArrivalPrincipal, 0))).minor;
  if (principal <= 0) return { ok: false, reason: "no-facility", detail: "" };
  const currency = BankingApi.compactCurrency();
  await BankingApi.reconcilePerpetual(currency);
  const treasury = await BankingApi.treasuryAccountId(currency);
  if (BankingApi.balanceOf(treasury).minor < principal) {
    return { ok: false, reason: "treasury-short", detail: Money.of(principal, currency).render() };
  }
  const record = newInstrument(
    "note",
    party("player", key),
    party("organization", TREASURY_PATH),
    {
      rung: "note",
      ratePerGameYear: 0,
      share: 0,
      security: { kind: "account", accountId: "" },
      principalMinor: principal,
      windowAdvanceMinor: 0,
      dischargeOnFirstWage: true,
      dischargeAfterGameDays: Math.floor(dial(AppSettingKeys.treasuryNoteDischargeGameDays, 0)),
    },
  );
  // The coin first, then the record (D4): a disbursement that fails leaves no
  // note on file against money that never arrived.
  await BankingApi.disburse(treasury, avatar, Money.of(principal, currency), "arrival");
  await saveRecord(record);
  await appendEvent(record.contractId, "advanced", { counterparty: key, memo: "the Arrival Note's principal, in hand" });
  await fileInstrument(record);
  return { ok: true, contractId: record.contractId, principal, paperPath: paperPathFor(record.issuer, record.contractId, "arrival-note") };
}

/** Settle an open instrument in its row's turn: nothing owed, closed now. The row as it stood with what was owed, or null when somebody settled it first. */
async function settleOpen(contractId: string): Promise<{ record: ContractRecord; owed: number } | null> {
  let owed = 0;
  const record = await flipRecord(contractId, (r) => {
    if (r.state !== "open") return false;
    owed = Math.max(0, r.owedMinor);
    r.state = "settled";
    r.owedMinor = 0;
    r.closedAt = worldSeconds();
    return true;
  });
  return record ? { record, owed } : null;
}

/** Put back what {@link settleOpen} settled, when the money that was to follow it did not move. */
async function reopen(contractId: string, owed: number): Promise<void> {
  await flipRecord(contractId, (r) => {
    if (r.state !== "settled") return false;
    r.state = "open";
    r.owedMinor = owed;
    r.closedAt = 0;
    return true;
  });
}

/** Discharge a note: forgiven, the row settled, the paper appended. False when it was no longer open. */
async function dischargeNote(note: ContractRecord, why: string): Promise<boolean> {
  const settled = await settleOpen(note.contractId);
  if (!settled) return false;
  await appendEvent(note.contractId, "discharged", { memo: why });
  await appendToPapers(settled.record, `Discharged: ${why}. The balance is yours.`);
  return true;
}

/**
 * ⭐ A wage landed for `workerKey` — the Note's discharge (economic
 * bootstrap D10): every open note the worker issued is forgiven. Returns
 * the discharged note ids so the payroll can tell them, if resident.
 */
async function onWageLandedImpl(workerKey: string): Promise<string[]> {
  if (!active() || !workerKey) return [];
  const notes = await owedBy(workerKey, "note");
  const out: string[] = [];
  for (const note of notes) {
    if (!note.terms?.dischargeOnFirstWage) continue;
    if (await dischargeNote(note, "the first wage was earned")) out.push(note.contractId);
  }
  return out;
}

/**
 * ⭐ RECOVER an open Arrival Note from the balance that secured it
 * (economic bootstrap D17, step 2): `min(balance, owed)` moves primary →
 * treasury as a `recovery` leg, the row settles, the paper is appended.
 * Non-recourse means exactly this — nothing beyond the security is
 * touched, and a balance short of the principal ends the matter. Returns
 * the amount recovered (0 when there is no note, no account, no balance).
 *
 * ⭐ The row settles BEFORE the money moves, so two calls at once take it
 * once; money that does not move opens the row again. The ledger has no key
 * that says a posting was already made, so a crash between the two leaves a
 * settled note and the balance untaken: it is never taken twice.
 */
async function recoverNoteImpl(memberKey: string): Promise<number> {
  if (!active() || !memberKey) return 0;
  const notes = await owedBy(memberKey, "note");
  if (notes.length === 0) return 0;
  const primary = await BankingApi.primaryAccountIdOf(memberKey);
  let recovered = 0;
  for (const { contractId } of notes) {
    const settled = await settleOpen(contractId);
    if (!settled) continue; // settled by somebody else since the list was read
    const { record: note, owed } = settled;
    // ⭐ The estate's read of an absent member's balance (privacy-holes W4),
    // inside whoever's command posted the credit: only the figure leaves.
    const held = primary ? AccessApi.asWorld('estate', () => BankingApi.balanceOf(primary).minor) : 0;
    const take = Math.min(owed, held);
    let txId = "";
    if (take > 0 && primary) {
      try {
        txId = await BankingApi.escheat(
          primary,
          Money.of(take, BankingApi.compactCurrency()),
          "recovery",
          `recovered: the Arrival Note, from the balance that secured it`,
        );
      } catch (err) {
        await reopen(contractId, owed);
        throw err;
      }
      recovered += take;
    }
    await appendEvent(note.contractId, "recovered", { txId, memo: take > 0 ? `${moneyInWords(take)} recovered from the balance` : "nothing to recover" });
    await appendToPapers(note, `Recovered: the estate passed; ${take > 0 ? `${moneyInWords(take)} taken from the balance that secured it` : "the balance held nothing"}. No recourse beyond the security — the matter ends here.`);
  }
  return recovered;
}

/**
 * ⭐ UNCLAIMED PROPERTY (D17, step 6): a row the treasury issues and the
 * member holds — `owedMinor` is what the state holds for them, at no
 * rate, reclaimable on return, whenever that is. The paper is filed in
 * their own records so the claim is readable from the first login back.
 */
async function writeUnclaimedImpl(memberKey: string, amountMinor: number): Promise<string | null> {
  if (!active() || !memberKey || amountMinor <= 0) return null;
  const record = newInstrument(
    "unclaimed",
    party("organization", TREASURY_PATH),
    party("player", memberKey),
    {
      rung: "note",
      ratePerGameYear: 0,
      share: 0,
      security: { kind: "none" },
      principalMinor: amountMinor,
      windowAdvanceMinor: 0,
      dischargeOnFirstWage: false,
      dischargeAfterGameDays: 0,
    },
  );
  await saveRecord(record);
  await appendEvent(record.contractId, "escheated", { counterparty: memberKey, memo: `${moneyInWords(amountMinor)} held unclaimed` });
  await fileInstrument(record);
  return record.contractId;
}

/**
 * ⭐ ARREARS (power-utility D12): a utility bill the debtor's account could
 * not cover. One open row per (debtor, premises, utility): an unpaid day
 * ADDS to it rather than opening a second, so it is collected whole. No
 * rate, no security, no default horizon, never a repayment share. No paper
 * is filed — the surface words it on the books only. Returns the row id.
 */
async function writeArrearsImpl(spec: ArrearsSpec): Promise<string | null> {
  if (!active() || !spec.debtorKey || !spec.creditorKey || spec.amountMinor <= 0) return null;
  const open = (await owedBy(spec.debtorKey, "arrears")).find(
    (r) => r.origin === spec.origin && r.holder?.templatePath === spec.creditorKey,
  );
  // ⭐ Added in the row's own section (money-sweep D3): an unpaid day and a
  // repayment landing at once each change it once.
  const added =
    open && open.terms
      ? await claimRecord(open.contractId, (r) => {
          if (r.state !== "open" || !r.terms) return false;
          r.owedMinor += spec.amountMinor;
          r.terms = { ...r.terms, principalMinor: r.terms.principalMinor + spec.amountMinor };
          return true;
        })
      : null;
  if (added) {
    await appendEvent(added.contractId, "unpaid", { counterparty: spec.creditorKey, memo: `${spec.amountMinor} unpaid` });
    return added.contractId;
  }
  const record = newInstrument(
    "arrears",
    party(spec.debtorKind, spec.debtorKey),
    party(spec.creditorKind ?? "business", spec.creditorKey),
    {
      // ⚠ The rung field is the credit ladder's; arrears sit on no rung of
      // it. `note` is the shipped value for "issued off the ladder" (the
      // unclaimed claim's precedent) — and nothing reads an arrears row's rung.
      rung: "note",
      ratePerGameYear: 0,
      share: 0,
      security: { kind: "none" },
      principalMinor: spec.amountMinor,
      windowAdvanceMinor: 0,
      dischargeOnFirstWage: false,
      dischargeAfterGameDays: 0,
    },
  );
  record.origin = spec.origin;
  await saveRecord(record);
  await appendEvent(record.contractId, "unpaid", { counterparty: spec.creditorKey, memo: `${spec.amountMinor} unpaid` });
  return record.contractId;
}

/**
 * What `debtorKey` owes on arrears for premises `origin` — to `creditorKey`
 * when one is named (a credit row is owed to the holder who earned it,
 * whoever holds the premises now) — or `null`.
 */
async function arrearsOwedImpl(
  debtorKey: string,
  origin: string,
  creditorKey?: string,
): Promise<{ contractId: string; owedMinor: number; creditorKey: string } | null> {
  return (await arrearsOnImpl(debtorKey, origin)).find(
    (r) => creditorKey === undefined || r.creditorKey === creditorKey,
  ) ?? null;
}

/** Every open arrears row `debtorKey` owes for premises `origin`, with its creditor. */
async function arrearsOnImpl(
  debtorKey: string,
  origin: string,
): Promise<Array<{ contractId: string; owedMinor: number; creditorKey: string }>> {
  if (!active() || !debtorKey) return [];
  return (await owedBy(debtorKey, "arrears"))
    .filter((r) => r.origin === origin && r.owedMinor > 0)
    .map((r) => ({ contractId: r.contractId, owedMinor: r.owedMinor, creditorKey: r.holder?.templatePath ?? "" }));
}

/** An arrears line in the books' words — `arrears: the general store, 2.06`. */
async function arrearsWords(record: ContractRecord): Promise<string> {
  const per = Currency.of(BankingApi.compactCurrency()).minorPerUnit;
  const digits = String(per - 1).length;
  return `arrears: ${await originWords(record.origin)}, ${(record.owedMinor / per).toFixed(digits)}`;
}

/**
 * ⭐ What an arrears row's origin is called, read when the row is (never
 * stored): a premises' zone by its `name` as a definite description (*The
 * General Store* → *the general store*; a proper name kept), a locality's
 * streets as *the street lighting of* it, anything else by its
 * presentation — or its path's leaf in words when nothing stands there.
 */
async function originWords(origin: string): Promise<string> {
  if (origin === "") return origin;
  // With nothing standing there, its leaf in words (*store*).
  const leaf = (origin.split("/").pop() ?? origin).replace(/-/g, " ");
  let at: Stuff | null = null;
  try {
    at = (await Template.findByPath(origin)) !== null ? await StuffApi.singleton<Stuff>(origin) : null;
  } catch {
    // @quiet not silent — the path itself names it below.
    at = null;
  }
  if (at === null) return leaf;
  if (at instanceof Locality) return `the street lighting of ${at.getPresentation()}`;
  const name = at instanceof Zone ? at.getName() : at.getPresentation();
  if (name === "") return leaf;
  const bare = GrammarApi.withoutArticle(name);
  return bare === name.trim() ? bare : GrammarApi.phrase(bare.toLowerCase(), "definite").render();
}

/**
 * ⭐ RECLAIM (D17): every open `unclaimed` row `memberKey` holds is paid by
 * the treasury to their primary account — the treasury cannot refuse —
 * the rows settle, the papers say so. Returns the total paid.
 *
 * ⭐ Each row settles BEFORE the treasury pays it, so two returns at once
 * are paid once; a payment that fails opens the row again and is paid on the
 * next return. The ledger has no key that says a posting was already made,
 * so a crash between the two leaves the row settled, unpaid, and without its
 * `reclaimed` event, which is how it is found: it is never paid twice.
 */
async function reclaimUnclaimedImpl(memberKey: string): Promise<number> {
  if (!active() || !memberKey) return 0;
  const rows = await heldBy(memberKey, "unclaimed");
  if (rows.length === 0) return 0;
  const primary = await BankingApi.primaryAccountIdOf(memberKey);
  if (!primary) return 0;
  let paid = 0;
  for (const { contractId } of rows) {
    const settled = await settleOpen(contractId);
    if (!settled) continue; // paid by somebody else since the list was read
    const { record: row, owed } = settled;
    let txId = "";
    if (owed > 0) {
      try {
        txId = await BankingApi.reclaim(primary, Money.of(owed, BankingApi.compactCurrency()), "reclaimed: unclaimed property, on return");
      } catch (err) {
        await reopen(contractId, owed);
        throw err;
      }
      paid += owed;
    }
    await appendEvent(row.contractId, "reclaimed", { txId, counterparty: memberKey, memo: `${moneyInWords(owed)} reclaimed` });
    await appendToPapers(row, `Reclaimed: the Treasury paid ${moneyInWords(owed)} on your return.`);
  }
  return paid;
}

/** The lazy discharge: a note past its game-days active is forgiven on any touch. */
async function reconcileNotesImpl(issuerKey: string): Promise<string[]> {
  if (!active() || !issuerKey) return [];
  const notes = await owedBy(issuerKey, "note");
  const out: string[] = [];
  const now = worldSeconds();
  for (const note of notes) {
    const days = note.terms?.dischargeAfterGameDays ?? 0;
    if (days <= 0) continue;
    if (now - note.postedAt < days * 86_400) continue;
    if (await dischargeNote(note, `${GrammarApi.inWords(days)} game-days active`)) out.push(note.contractId);
  }
  return out;
}

/**
 * The share of an inflow taken for the payee's creditors — the rider
 * splits `settle` appends (economic bootstrap D12): for each open loan
 * the payee has issued (oldest first), `share × amount` up to what is
 * owed, to the creditor's account, category `repayment`; accrued interest
 * first as `interest`. One transaction, conserving.
 */
async function repaymentSplitsForImpl(
  payeeAccountId: string,
  amountMinor: number,
): Promise<Array<RemittanceSplit & { contractId: string }>> {
  if (!active() || amountMinor <= 0) return [];
  const ownerKey = await BankingApi.ownerKeyOf(payeeAccountId);
  if (!ownerKey) return [];
  // ⭐ Open loans AND a defaulted one still owed: the security did not
  // cover the debt, the lender is still out of pocket, and the claim on
  // this borrower's inflows does not end because the row says
  // `breached`. This is what lets a default be CURED by trading — see
  // `defaultedLoansOf`.
  const loans = [
    ...(await owedBy(ownerKey, "loan")),
    ...(await breachedLoansOf(ownerKey)).filter((r) => r.owedMinor > 0),
  ];
  const out: Array<RemittanceSplit & { contractId: string }> = [];
  let left = amountMinor;
  for (const listed of loans) {
    if (left <= 0) break;
    // ⚠ Interest STOPS at the breach. A shortfall that keeps compounding
    // outruns the borrower and the lift above would be a lift in name
    // only; the debt after default is a fixed sum to clear.
    // In the row's turn: a repayment landing at once is not written back over.
    const loan =
      (await flipRecord(listed.contractId, (r) => {
        if (r.state !== "open") return false;
        accrue(r);
        return true;
      })) ?? (await contractAt(listed.contractId));
    if (!loan?.holder || !loan.terms || (loan.state !== "open" && loan.state !== "breached")) continue;
    const creditor = await accountOfParty(loan.holder);
    if (!creditor || creditor === payeeAccountId) continue;
    const take = Math.min(loan.owedMinor, Math.round(amountMinor * loan.terms.share), left);
    if (take <= 0) continue;
    const interest = Math.max(0, loan.owedMinor - loan.terms.principalMinor);
    const asInterest = Math.min(interest, take);
    if (asInterest > 0) {
      out.push({ contractId: loan.contractId, accountId: creditor, amount: Money.of(asInterest, BankingApi.compactCurrency()), category: "interest" });
    }
    if (take - asInterest > 0) {
      out.push({ contractId: loan.contractId, accountId: creditor, amount: Money.of(take - asInterest, BankingApi.compactCurrency()), category: "repayment" });
    }
    left -= take;
  }
  return out;
}

/**
 * Record a repayment that landed: reduce what is owed, append `repaid`,
 * repay the window pro rata, and settle the row when it clears (the lien
 * releases with it).
 */
async function recordRepaymentImpl(contractId: string, amountMinor: number, txId: string): Promise<void> {
  if (!active()) return;
  // ⭐⭐ Claimed, then the window moves (money-sweep D3): what is owed is
  // reduced and the window's share taken off the record in the contract's
  // one section — two repayments landing at once each reduce it once — and
  // the section ends before the reserve is repaid.
  let before = 0;
  let windowShare = 0;
  let lenderAccount: string | null = null;
  let wasBreached = false;
  // The lender's account is read before the section (an account read is not a contract row).
  const peek = await contractAt(contractId);
  if (peek?.holder && (peek.terms?.windowAdvanceMinor ?? 0) > 0) lenderAccount = await accountOfParty(peek.holder);
  const record = await claimRecord(contractId, (r) => {
    // `open` or a `breached` row still owed — the cure. Anything else is
    // closed and takes nothing.
    if (!r.terms) return false;
    if (r.state !== "open" && !(r.state === "breached" && r.owedMinor > 0)) return false;
    accrue(r);
    before = r.owedMinor;
    wasBreached = r.state === "breached";
    r.owedMinor = Math.max(0, r.owedMinor - amountMinor);
    const principalPaid = Math.min(amountMinor, r.terms.principalMinor);
    r.terms = { ...r.terms, principalMinor: Math.max(0, r.terms.principalMinor - principalPaid) };
    // The window: the bank repays the reserve the same fraction of the advance.
    // ⭐ On a defaulted row the whole remainder is the bank's debt to the
    // reserve already (PG5): every repayment that reaches the bank drains
    // as much of it as the bank then holds.
    if (r.terms.windowAdvanceMinor > 0 && lenderAccount) {
      const originalPrincipal = r.terms.principalMinor + principalPaid;
      windowShare = wasBreached
        ? r.terms.windowAdvanceMinor
        : originalPrincipal > 0 ? Math.round(r.terms.windowAdvanceMinor * (principalPaid / originalPrincipal)) : 0;
      if (windowShare > 0) {
        r.terms = { ...r.terms, windowAdvanceMinor: Math.max(0, r.terms.windowAdvanceMinor - windowShare) };
      }
    }
    if (r.owedMinor <= 0) {
      r.closedAt = worldSeconds();
      // ⭐⭐ A breached row is NOT `settled`: the default happened and the
      // row keeps saying so for good. What changes is that nothing is owed
      // on it any more, which is what lifts the bar on borrowing again.
      if (!wasBreached) r.state = "settled";
    }
    return true;
  });
  if (!record) return;
  await appendEvent(contractId, "repaid", { txId, memo: `${amountMinor} of ${before}` });
  if (windowShare > 0 && lenderAccount) await repayWindow(contractId, lenderAccount, windowShare);
  if (record.owedMinor > 0) return;
  if (wasBreached) {
    await appendEvent(contractId, "satisfied", {
      memo: "the shortfall after the security was paid in full; the default stands on the record",
    });
    await appendToPapers(
      record,
      "Satisfied: what the security did not cover has been paid. The default remains on this record — it is history, not a debt.",
    );
    return;
  }
  await appendEvent(contractId, "settled", { memo: "repaid in full; the lien is released" });
  await appendToPapers(record, "Repaid in full. The lien is released.");
}

/**
 * ⭐ The bank repays the reserve `share` of a loan's window advance — already
 * taken off the record by the caller's claim — as far as its account holds
 * it (money-sweep Q4, PG5). What it could not drain is put back on the
 * record: the bank's debt to the reserve, drained by the next repayment that
 * reaches it. Nothing is forgiven and nothing is created. A posting that
 * throws puts the whole share back and propagates.
 */
async function repayWindow(contractId: string, lenderAccount: string, share: number): Promise<number> {
  const putBack = (minor: number): Promise<ContractRecord | null> =>
    claimRecord(contractId, (r) => {
      if (!r.terms || minor <= 0) return false;
      r.terms = { ...r.terms, windowAdvanceMinor: r.terms.windowAdvanceMinor + minor };
      return true;
    });
  let drained: number;
  try {
    drained = await BankingApi.windowRepay(lenderAccount, Money.of(share, BankingApi.compactCurrency()), contractId);
  } catch (err) {
    await putBack(share);
    throw err;
  }
  if (drained < share) await putBack(share - drained);
  return drained;
}

/**
 * ⭐ A loan in default: the window advance behind it is drained against the
 * lending bank's account as far as that account covers it, and the rest
 * stands on the row as the bank's debt to the reserve (money-sweep Q4, PG5)
 * — drained as repayments reach the bank (`recordRepaymentImpl`). Claimed
 * off the row first, so a repayment landing meanwhile takes it once.
 */
async function drainWindowOnDefault(loan: ContractRecord): Promise<void> {
  if (!loan.holder || (loan.terms?.windowAdvanceMinor ?? 0) <= 0) return;
  const lenderAccount = await accountOfParty(loan.holder);
  if (!lenderAccount) return;
  let share = 0;
  const claimed = await claimRecord(loan.contractId, (r) => {
    if (!r.terms || r.terms.windowAdvanceMinor <= 0) return false;
    share = r.terms.windowAdvanceMinor;
    r.terms = { ...r.terms, windowAdvanceMinor: 0 };
    return true;
  });
  if (!claimed || share <= 0) return;
  await repayWindow(loan.contractId, lenderAccount, share);
}

/** The newest inflow (a credit) to `accountId`, in game-seconds, or 0. */
async function lastInflowAt(accountId: string): Promise<number> {
  // The newest credit only — one indexed, sorted, limited read, not every
  // row the account ever touched (a busy house has hundreds).
  const [newest] = await LedgerEntry.find<LedgerEntry>(
    { toAccount: accountId },
    { sort: { at: -1 }, limit: 1 },
  );
  return newest?.at ?? 0;
}

/**
 * ⭐ Default is REVEALED on read, never scheduled (economic bootstrap
 * D12): a loan whose borrower has had no inflows for the Schedule's
 * horizon while a balance is outstanding is in default. The creditor's
 * rule then acts — repossession of the pledged counter's goods to the
 * lender's counter — and the window advance behind it is written off on
 * the record (the reserve's default rate reads it). Returns how many
 * loans defaulted on this read.
 */
async function reconcileLoansImpl(borrowerKey: string | null): Promise<number> {
  if (!active()) return 0;
  const horizonDays = dial(AppSettingKeys.reserveDefaultHorizonGameDays, 30);
  const horizonS = horizonDays * 86_400;
  const open = borrowerKey
    ? await owedBy(borrowerKey, "loan")
    : await contractsIn("loan", "open");
  let defaulted = 0;
  const now = worldSeconds();
  for (const listed of open) {
    if (!listed.terms || listed.owedMinor <= 0) continue;
    const account = await accountOfParty(listed.issuer);
    if (!account) continue;
    const last = Math.max(await lastInflowAt(account), listed.postedAt);
    if (now - last < horizonS) continue;
    const loan = await flipRecord(listed.contractId, (r) => {
      // Touched since it was listed: a repayment is landing, so the silence
      // read above is over. The next read judges it.
      if (r.state !== "open" || r.owedMinor !== listed.owedMinor || r.owedStampS !== listed.owedStampS) return false;
      accrue(r);
      r.state = "breached";
      r.closedAt = now;
      return true;
    });
    if (!loan?.terms) continue;
    await appendEvent(loan.contractId, "defaulted", {
      memo: `no inflows for ${GrammarApi.inWords(Math.floor(horizonDays))} game-days; window ${loan.terms.windowAdvanceMinor}`,
    });
    defaulted += 1;
    await drainWindowOnDefault(loan);
    await repossess(loan);
    await appendToPapers(loan, "In default: no inflows for the horizon. The lender has acted on the security.");
  }
  return defaulted;
}

/** The creditor's rule on default: every good on the pledged counter the borrower owns goes to the lender's counter. */
async function repossess(loan: ContractRecord): Promise<void> {
  const t = loan.terms;
  if (!t || t.security.kind !== "inventory" || !loan.holder) return;
  const shelf = StuffApi.findByTemplatePath(t.security.counterPath);
  const lender = businessOf(loan.holder);
  if (!shelf || !MixinApi.isContainer(shelf) || !lender) return;
  const lenderCounter = lender
    .getOperatingLocations()
    .map((p) => StuffApi.findByTemplatePath(p))
    .find((s): s is Stuff & Container => s !== undefined && MixinApi.isContainer(s) && MixinApi.isBank(s));
  if (!lenderCounter) return;
  let taken = 0;
  for (const item of [...shelf.getContents()]) {
    if (!MixinApi.isChattel(item)) continue;
    const owner = await item.chattelOwner();
    if (!owner || owner.kind === "group" || owner.kind === "office" || owner.templatePath !== loan.issuer.templatePath) continue;
    // A bound title never moves (aether-devices D10); it stays where it is.
    if (item.isTitleBound()) continue;
    // Taken under the loan's security terms (tropes D7).
    await item.transferChattel(lender as unknown as Stuff, { kind: "terms" });
    ContainmentApi.move(item as unknown as Stuff & Containable, lenderCounter);
    if (MixinApi.isConsignmentShelf(shelf)) shelf.removeListing(item.getChattelId());
    taken += 1;
  }
  await appendEvent(loan.contractId, "repossessed", { memo: `${taken} good(s) taken to the lender's counter` });
}

/** The reserve's default rate on window paper: Σ defaulted window advances ÷ Σ window advances. */
async function windowDefaultRateImpl(currency: string): Promise<WindowDefaultRate> {
  if (!active()) return { currency, advanced: 0, defaulted: 0, rate: 0 };
  const rows = await ContractRecord.find<ContractRecord>({ kind: "loan" });
  let advanced = 0;
  let defaulted = 0;
  for (const r of rows) {
    if (r.terms?.rung !== 1) continue;
    // The window advance BEHIND the paper is the figure at issue. A live
    // or settled row carries what is still outstanding on it; a defaulted
    // one wrote the figure it was written off at onto its `defaulted`
    // event. The advance ORIGINALLY made rides the `advanced` event's
    // memo? No — it rides the `window` mint leg; the row's terms are
    // enough here: outstanding-at-default is what the reserve ate.
    const events = await ContractEvent.findByContractId(r.contractId);
    const wroteOff = events.find((e) => e.event === "defaulted");
    const behind = wroteOff
      ? Number(/window (\d+)/.exec(wroteOff.memo)?.[1] ?? r.terms.windowAdvanceMinor)
      : r.terms.windowAdvanceMinor;
    const original = Number(/window (\d+)/.exec(events.find((e) => e.event === "advanced")?.memo ?? "")?.[1] ?? NaN);
    advanced += Number.isFinite(original) ? original : behind;
    // ⭐ What the reserve is STILL out of pocket, not what it was out of
    // pocket the day the loan broke. A borrower who cures a default pays
    // down the loan, the bank repays the window its share as it comes in
    // (see `recordRepaymentImpl`), and this dial falls with it. Reading
    // the figure at default would leave a rate that feeds POLICY
    // permanently overstating a loss the reserve has since got back.
    if (r.state === "breached") defaulted += Math.min(behind, r.terms.windowAdvanceMinor);
  }
  return { currency, advanced, defaulted, rate: advanced > 0 ? defaulted / advanced : 0 };
}

/** The Treasury's paper: what it is owed on opening advances and notes, and what it holds unclaimed. */
async function treasuryPaperImpl(currency: string): Promise<TreasuryPaper> {
  if (!active()) return { currency, openingAdvancesOwed: 0, notesOwed: 0, unclaimedHeld: 0 };
  const held = await heldBy(TREASURY_PATH, "loan");
  const notes = await heldBy(TREASURY_PATH, "note");
  const unclaimed = await owedBy(TREASURY_PATH, "unclaimed");
  const sum = (rows: ContractRecord[]) => rows.reduce((n, r) => n + r.owedMinor, 0);
  return { currency, openingAdvancesOwed: sum(held), notesOwed: sum(notes), unclaimedHeld: sum(unclaimed) };
}

/** Every open instrument `ownerKey` issues or holds, as readable lines. */
async function instrumentsOfImpl(ownerKey: string): Promise<InstrumentLine[]> {
  if (!active() || !ownerKey) return [];
  await requirePartyReader([ownerKey]);
  await reconcileNotesImpl(ownerKey);
  const out: InstrumentLine[] = [];
  const money = moneyInWords;
  for (const kind of ["note", "loan", "unclaimed", "arrears"] as const) {
    // ⭐ A defaulted loan still owed is listed with the open ones: it is
    // money this borrower owes, the bar it carries lifts when it is
    // paid, and a book that hides it is the one read that would leave
    // them unable to find out why the window says no.
    const rows =
      kind === "loan"
        ? [
            ...(await owedBy(ownerKey, kind)),
            ...(await breachedLoansOf(ownerKey)).filter((r) => r.owedMinor > 0),
          ]
        : await owedBy(ownerKey, kind);
    for (const r of rows) {
      accrue(r);
      const other = r.holder ? labelOfParty(r.holder) : "";
      const rate = r.terms && r.terms.ratePerGameYear > 0 ? `at ${percentInWords(r.terms.ratePerGameYear)} per cent a game-year` : "at no interest";
      const words =
        kind === "note"
          ? `You hold an Arrival Note for ${money(r.terms?.principalMinor ?? 0)}, ${rate}, to ${other}.`
          : kind === "loan"
            ? r.state === "breached"
              ? `IN DEFAULT to ${other}: ${money(r.owedMinor)} still owed after the security. No interest runs on it, and paying it lifts the bar on borrowing again.`
              : `You owe ${other} ${money(r.owedMinor)} ${rate}${r.terms?.rung === "opening" ? " (the Treasury's opening advance)" : ""}.`
            : kind === "arrears"
              ? await arrearsWords(r)
              : `The Treasury holds ${money(r.owedMinor)} of yours, unclaimed — reclaimable on return.`;
      out.push({ contractId: r.contractId, kind, role: "owes", counterparty: other, owedMinor: r.owedMinor, principalMinor: r.terms?.principalMinor ?? 0, rung: r.terms?.rung ?? 1, state: r.state, words });
    }
    for (const r of await heldBy(ownerKey, kind)) {
      accrue(r);
      const other = labelOfParty(r.issuer);
      const words =
        kind === "unclaimed"
          ? `The Treasury holds ${money(r.owedMinor)} for you, unclaimed — reclaimable on return.`
          : kind === "arrears"
            ? await arrearsWords(r)
            : `${other} owes you ${money(r.owedMinor)}${r.terms?.security.kind === "inventory" ? " — a lien on their counter's goods" : ""}.`;
      out.push({ contractId: r.contractId, kind, role: "holds", counterparty: other, owedMinor: r.owedMinor, principalMinor: r.terms?.principalMinor ?? 0, rung: r.terms?.rung ?? 1, state: r.state, words });
    }
  }
  return out;
}

@Unshadowable
export class ContractLogic extends ApiLogic {
  /** See {@link ContractApi.post}. */
  @CallSecurity(ContractApiCallers)
  public async post(spec: GigSpec): Promise<PostGigResult> {
    return postImpl(spec);
  }

  /** See {@link ContractApi.claim}. */
  @CallSecurity(ContractApiCallers)
  public async claim(contractId: string): Promise<ClaimResult> {
    return claimImpl(contractId);
  }

  /**
   * See {@link ContractApi.reconcileWatches}.
   *
   * ⚠ The CADENCE lives on `WatchWarden`, not here. `AttendantLogic`
   * keeps its own sweep handle because it is entangled with that
   * module's hot-reload re-assertion; this one only calls a static, so
   * the timer belongs with the operator-shaped singleton that arms it —
   * and putting it there also keeps `ScheduleApi` out of this module's
   * import graph, which is not cosmetic (see the warden's docstring).
   */
  @CallSecurity(ContractApiCallers)
  public async reconcileWatches(): Promise<number> {
    return reconcileWatchesImpl();
  }

  /** See {@link ContractApi.abandon}. */
  @CallSecurity(ContractApiCallers)
  public async abandon(contractId: string): Promise<AbandonResult> {
    return abandonImpl(contractId);
  }

  /** See {@link ContractApi.settleClaimsOf}. */
  @CallSecurity(ContractApiCallers)
  public async settleClaimsOf(claimant: string): Promise<void> {
    if (!active()) return;
    for (const record of await claimedBy(claimant)) await expireStale(record);
  }

  /** See {@link ContractApi.fulfill}. */
  @CallSecurity(ContractApiCallers)
  public async fulfill(contractId: string): Promise<FulfillResult> {
    return fulfillImpl(contractId);
  }

  /** See {@link ContractApi.complete}. */
  @CallSecurity(ContractApiCallers)
  public async complete(contractId: string): Promise<CompleteResult> {
    return completeImpl(contractId);
  }

  /** See {@link ContractApi.openGigsFrom}. */
  @CallSecurity(ContractApiCallers)
  public async openGigsFrom(originPath: string): Promise<ContractRecord[]> {
    return openGigsFromImpl(originPath);
  }

  /** See {@link ContractApi.settledGigsBy}. */
  @CallSecurity(ContractApiCallers)
  public async settledGigsBy(identityPath: string): Promise<number> {
    return (await finishedBy(identityPath)).length;
  }

  /** See {@link ContractApi.openGigsOn}. */
  @CallSecurity(ContractApiCallers)
  public async openGigsOn(boardPath: string): Promise<ContractRecord[]> {
    return openGigsOnImpl(boardPath);
  }

  /** See {@link ContractApi.frontGoods}. */
  @CallSecurity(ContractApiCallers)
  public async frontGoods(limit: number): Promise<FrontPlayList<FrontPlayGood>> {
    return frontGoodsImpl(limit);
  }

  /** See {@link ContractApi.frontCouriers}. */
  @CallSecurity(ContractApiCallers)
  public async frontCouriers(limit: number): Promise<FrontPlayList<FrontPlayGig>> {
    return frontCouriersImpl(limit);
  }

  /** See {@link ContractApi.activeClaims}. */
  @CallSecurity(ContractApiCallers)
  public async activeClaims(): Promise<ContractRecord[]> {
    if (!active()) return [];
    const key = actorKey();
    if (!key) return [];
    const held = await claimedBy(key);
    const out: ContractRecord[] = [];
    for (const record of held) {
      const fresh = await expireStale(record);
      if (fresh.state === "claimed" && fresh.claimant === key) out.push(fresh);
    }
    return out;
  }

  /** See {@link ContractApi.contractById}. */
  @CallSecurity(ContractApiCallers)
  public async contractById(
    contractId: string,
  ): Promise<ContractRecord | null> {
    if (!active()) return null;
    const record = await contractAt(contractId);
    if (!record) return null;
    await requirePartyReader(partiesOf(record));
    return expireStale(record);
  }

  /** See {@link ContractApi.eventsFor}. */
  @CallSecurity(ContractApiCallers)
  public async eventsFor(contractId: string): Promise<ContractEvent[]> {
    if (!active()) return [];
    const record = await contractAt(contractId);
    if (!record) return [];
    await requirePartyReader(partiesOf(record));
    return ContractEvent.findByContractId(contractId);
  }

  /* ── the credit face (economic bootstrap) ── */

  /** See {@link ContractApi.issueLoan}. */
  @CallSecurity(ContractApiCallers)
  public async issueLoan(spec: IssueLoanSpec): Promise<IssueLoanResult> {
    return issueLoanImpl(spec);
  }

  /**
   * An opening advance being made, by borrower — so a second ask in the
   * same tick waits on the first instead of racing it (sugar drive,
   * 2026-10-19: a house whose wages and whose keeper's order all opened
   * its account at once took THREE advances; "idempotent per borrower"
   * held only for asks that did not overlap).
   */
  private openingInFlight: Map<string, Promise<IssueLoanResult>> = new Map();

  /** See {@link ContractApi.openingAdvance}. */
  @CallSecurity(ContractApiCallers)
  public async openingAdvance(businessKey: string): Promise<IssueLoanResult> {
    let pending = this.openingInFlight.get(businessKey);
    if (!pending) {
      pending = openingAdvanceImpl(businessKey).finally(() =>
        this.openingInFlight.delete(businessKey),
      );
      this.openingInFlight.set(businessKey, pending);
    }
    return pending;
  }

  /** See {@link ContractApi.issueNote}. */
  @CallSecurity(ContractApiCallers)
  public async issueNote(memberKey: string): Promise<IssueNoteResult> {
    return issueNoteImpl(memberKey);
  }

  /** See {@link ContractApi.onWageLanded}. */
  @CallSecurity(ContractApiCallers)
  public async onWageLanded(workerKey: string): Promise<string[]> {
    return onWageLandedImpl(workerKey);
  }

  /** See {@link ContractApi.reconcileNotes}. */
  @CallSecurity(ContractApiCallers)
  public async reconcileNotes(issuerKey: string): Promise<string[]> {
    return reconcileNotesImpl(issuerKey);
  }

  /** See {@link ContractApi.closePostingsOf}. */
  @CallSecurity(ContractApiCallers)
  public async closePostingsOf(issuerKey: string, memo: string): Promise<number> {
    if (!active()) return 0;
    const open = await owedBy(issuerKey, "gig");
    for (const posting of open) await closePosting(posting, memo);
    return open.length;
  }

  /** See {@link ContractApi.recoverNote}. */
  @CallSecurity(ContractApiCallers)
  public async recoverNote(memberKey: string): Promise<number> {
    return recoverNoteImpl(memberKey);
  }

  /** See {@link ContractApi.writeUnclaimed}. */
  @CallSecurity(ContractApiCallers)
  public async writeUnclaimed(memberKey: string, amountMinor: number): Promise<string | null> {
    return writeUnclaimedImpl(memberKey, amountMinor);
  }

  /** See {@link ContractApi.writeArrears}. */
  @CallSecurity(ContractApiCallers)
  public async writeArrears(spec: ArrearsSpec): Promise<string | null> {
    return writeArrearsImpl(spec);
  }

  /** See {@link ContractApi.arrearsOwed}. */
  @CallSecurity(ContractApiCallers)
  public async arrearsOwed(
    debtorKey: string,
    origin: string,
    creditorKey?: string,
  ): Promise<{ contractId: string; owedMinor: number; creditorKey: string } | null> {
    return arrearsOwedImpl(debtorKey, origin, creditorKey);
  }

  /** See {@link ContractApi.arrearsOn}. */
  @CallSecurity(ContractApiCallers)
  public async arrearsOn(
    debtorKey: string,
    origin: string,
  ): Promise<Array<{ contractId: string; owedMinor: number; creditorKey: string }>> {
    return arrearsOnImpl(debtorKey, origin);
  }

  /** See {@link ContractApi.reclaimUnclaimed}. */
  @CallSecurity(ContractApiCallers)
  public async reclaimUnclaimed(memberKey: string): Promise<number> {
    return reclaimUnclaimedImpl(memberKey);
  }

  /** See {@link ContractApi.repaymentSplitsFor}. */
  @CallSecurity(ContractApiCallers)
  public async repaymentSplitsFor(
    payeeAccountId: string,
    amountMinor: number,
  ): Promise<Array<RemittanceSplit & { contractId: string }>> {
    return repaymentSplitsForImpl(payeeAccountId, amountMinor);
  }

  /** See {@link ContractApi.recordRepayment}. */
  @CallSecurity(ContractApiCallers)
  public async recordRepayment(contractId: string, amountMinor: number, txId: string): Promise<void> {
    return recordRepaymentImpl(contractId, amountMinor, txId);
  }

  /** See {@link ContractApi.reconcileLoans}. */
  @CallSecurity(ContractApiCallers)
  public async reconcileLoans(borrowerKey: string | null): Promise<number> {
    return reconcileLoansImpl(borrowerKey);
  }

  /** See {@link ContractApi.windowDefaultRate}. */
  @CallSecurity(ContractApiCallers)
  public async windowDefaultRate(currency: string): Promise<WindowDefaultRate> {
    return windowDefaultRateImpl(currency);
  }

  /** See {@link ContractApi.treasuryPaper}. */
  @CallSecurity(ContractApiCallers)
  public async treasuryPaper(currency: string): Promise<TreasuryPaper> {
    return treasuryPaperImpl(currency);
  }

  /** See {@link ContractApi.instrumentsOf}. */
  @CallSecurity(ContractApiCallers)
  public async instrumentsOf(ownerKey: string): Promise<InstrumentLine[]> {
    return instrumentsOfImpl(ownerKey);
  }
}

/**
 * The business this poster buys for — the house whose account a
 * purchasing seat may spend. One, or the one operating where the poster
 * stands; ambiguity is refused rather than guessed at.
 */
async function buysForOf(
  poster: Stuff,
): Promise<(Stuff & BusinessShape) | null> {
  if (!MixinApi.isEmployed(poster)) return null;
  const houses = await poster.buysFor();
  if (houses.length === 0) return null;
  if (houses.length === 1) return houses[0] as Stuff & BusinessShape;
  const here = MixinApi.isContainable(poster)
    ? (poster.getContainer()?.getTemplatePath() ?? "")
    : "";
  return (
    (houses.find((b) => b.getOperatingLocations().includes(here)) as
      | (Stuff & BusinessShape)
      | undefined) ?? null
  );
}

/** One item's contribution toward a condition's count — inlined from
 *  `Condition` when this file turned out to be its only caller. A
 *  non-category condition counts the item once. */
function contributionOf(data: ConditionData, item: Stuff): number {
  if (data.item.kind !== 'category') return 1;
  return CategoryMeasure.contribution(item, data.item.category, data.item.unit);
}
