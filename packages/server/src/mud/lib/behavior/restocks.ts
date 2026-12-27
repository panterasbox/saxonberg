/**
 * `restocks` brain — the keeper reads the par sheet and buys the shortfall.
 *
 * The front half of the bar's supply chain (libations D7, decision h):
 * a Business keeps a **par manifest** (`parLines`, the level of each
 * category it means to have on hand and the supplier it buys from), and
 * whoever holds its `purchases` position keeps the rail to it. Each beat
 * on shift, the keeper reads `EmploymentApi.stockSheetFor` — the SAME
 * sheet `house stock` shows a player, perception-scoped, so she counts
 * what she can see from where she stands — groups the short lines by
 * supplier, and posts a goods order for each one that is short and
 * not already on the board. Then she empties the receiving bench onto
 * the rail. Then the bussing beat: any soiled, empty glass in the room
 * is collected, washed and racked.
 *
 * ⭐ **Nothing here is unavailable to a player.** Every act is a literal
 * verb through `forceCommand` (the giver's own method since the OO sweep)
 * — `wallet use house`, `job post`, `get`, `put … on`, `pour … into`,
 * `wash` — gated exactly as a typed line is.
 *
 * ## ⭐⭐ The keeper stopped TRAVELLING (logistics D11)
 *
 * She used to `teleport` to the supplier's counter, buy the shortfall,
 * and `teleport` back. **Distance was free** — the same magic as the
 * bar's `populates:` bottles, one level up the chain.
 *
 * She does not walk instead. She **posts the work and receives the
 * goods**, and somebody else carries them: a player, or the carrier's
 * own carter as the fallback. That is a better reading of the goal than
 * the literal one — not *"the keeper walks four rooms"* but ***"the
 * keeper does not travel, because carriage is somebody's job"*** — and
 * it is the whole point of the logistics build.
 *
 * ⚠ The literal reading was impossible anyway: this brain's host is the
 * **Saxonberg Lounge bar**, and *"Saxonberg and the Lounge joining the
 * map"* is a stated non-goal. The leg into the Lounge rides the TPA
 * lane, which is a lane with no intermediate stops and no duration —
 * D2's own limit case doing exactly the work D2 says it does.
 *
 * ## ⚠ Why the order names a BENCH and not the shelf
 *
 * A gig is refused if its condition **already holds**, and a short line
 * usually still has something on the shelf — so an order whose
 * destination was the shelf would be refused precisely when the bar most
 * wanted it. The order lands on a **receiving bench**, which the keeper
 * empties onto the shelf every beat and which is therefore empty by
 * construction. The bench is the loading dock, and it exists for a
 * mechanical reason rather than a decorative one.
 *
 * ⭐ The hauler buys at the supplier and is reimbursed by the reward, so
 * the distributor is still paid and the consignors still see their
 * resale. That is a real **second rung** of the labor market: the
 * producer leg needs no capital at all, and this one needs enough to
 * front a load.
 *
 * ⭐⭐ **An order's reward is the goods at the supplier's posted prices**
 * (owner, 2026-12-17), computed at posting time from the par sheet and the
 * supplier's counter — nothing authored per line. The goods are the pieces
 * of the line's exemplar on the counter (else its cheapest piece of the
 * category, by what one piece holds) that cover the shortfall, at the
 * counter's price. A line the counter sells nothing of has no price and is
 * not posted: nobody could buy it there.
 *
 * ⭐⭐ **The carriage is the house's courier run's, not the order's**
 * (front-page D83; the owner, 2026-12-25: *"it's all one thing. the goods
 * demand create the demand for the courier"*). Posting an order the
 * house's suppliers sell puts up the house's one run beside it — reward
 * `reward`, the row's figure — and the contract logic keeps it open while
 * anything needs stocking. Somebody who grows the limes fills the order
 * and is paid the goods; somebody who fetches them from the supplier is
 * paid the run as well. Each beat leaves the carriage in the till, so the
 * run can always be funded beside the orders. ⚠ Paying the supplier
 * directly (a purchase credential on the house's account) is the agreement
 * slate's, deferred from standing !890.
 *
 * Not presence-gated and not ambient: the back loop runs unwatched, on
 * the authored cadence.
 *
 * ⭐ **And the day's juice** (food-and-drink R22): any seat lent this brain with
 * `presses: [{ juice, by, keepL }]` presses a fruit into the bottle when what is
 * behind the bar runs under `keepL`, one a beat, and stands the bottle back on
 * `shelf`. The bartender's seat has it with nothing else to do.
 *
 * config: `{ shelf: string, rack?: string, bin?: string, cold?: string,
 * batch?: number, board?: string, bench?: string, reward?: number }` —
 * template paths of the fixtures in the keeper's own room (bottles and
 * crates go ON the shelf, glasses IN the rack, crushed ice is poured INTO
 * the bin, a block of ice goes IN the cold box and the box is shut again);
 * `batch` caps
 * the orders per beat (default 12); `board` the works board she posts
 * to, `bench` the receiving bench orders land on, and `reward` the
 * carriage the house's courier run pays for a run (D83) — the row's own
 * figure; with none the orders still go up and no run does. The supplier is
 * never config: it comes from each par line, and every line is ordered only
 * as far as the house can fund it.
 */

import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { EmploymentApi, type Business, type StockSheetLine, type SupplyCounter } from '../../api/employment';
import { ContractApi } from '../../api/contract';
import { CraftingApi } from '../../api/crafting';
import { BankingApi } from '../../api/banking';
import type { ConditionData } from '../employment/Condition';
import type { CommandGiver } from '../command/CommandGiver';
import type { Stuff } from '../stuff/Stuff';
import type { Mobile } from '../spatial/Mobile';
import type { Container } from '../spatial/Container';
import type { Containable } from '../spatial/Containable';
import type { BrainContext, BrainStatics } from './brain';
import type { EngagementSlot } from '../activity/Engaged';
import type { TaskKind } from './Urgency';
import { Urgency } from './Urgency';
import { CommandLineApi } from '../../api/command-line';

/** How a par unit is said in an order — the `job post` phrase's words. */
const UNIT_WORD: Record<string, string> = { L: 'litres', kg: 'kilos', count: 'pieces' };

const DEFAULT_BATCH = 12;

type Keeper = Stuff & Mobile & Containable & Container & CommandGiver;

/** A pool glass — names its par category and knows whether it is used. */
interface Glass {
  getCategory?(): string;
  isSoiled?(): boolean;
  isBulkEmpty?(affordance: 'interior'): boolean;
}

export const brain = class {
  static label = 'restocks';
  static kind: TaskKind = 'work';
  static claims: readonly EngagementSlot[] = ['hands', 'body'];
  static summary =
    'Reads the par sheet from where she stands, posts a goods order ' +
    'for every short line, lands the bench onto the rail, and busses glasses.';
  static consumes: readonly string[] = ['stock'];
  /**
   * ⭐ A short line she can still ORDER is `pressing`, and a bench to clear
   * or a glass to bus is `wanted`: running out of gin beats collecting an
   * empty glass. ⭐⭐ And a rail with nothing left to do is `idle` — every
   * short line already on the board, or more than the house can fund, is
   * waiting on the road, not on her (culture-language drive step 6). Short
   * meant `pressing` forever until then, so on an unstocked rail — every
   * fresh world — the keeper never idled, muttered or kept a holiday on
   * shift; and a clean rail was `wanted` with nothing to do, which beat
   * every filler too. The read is the beat's own: `order`, dry — and
   * remembered until something it reads changes (`canOrder`, P36).
   *
   * The sheet is read from the rail, perception-scoped — the same read
   * `house stock` shows a player, so she counts what she can see.
   */
  static async urgency(ctx: BrainContext): Promise<Urgency> {
    const host = ctx.host;
    if (!MixinApi.isEmployed(host) || host.shiftState() !== 'on-shift') {
      return new Urgency("idle");
    }
    if (!MixinApi.isContainable(host)) return new Urgency("idle");
    const home = host.getContainer();
    if (!home || !MixinApi.isContainer(home)) return new Urgency("idle");
    // No word of why: anybody watching sees them do it.
    if (juiceToPress(ctx, home) !== null) return new Urgency('wanted');
    if (!buysOrBusses(ctx)) return new Urgency('idle');
    const business = await businessHere(host as unknown as Stuff, home);
    if (!business) return new Urgency("idle");
    const keeper = host as unknown as Keeper;
    const boardPath = ctx.config.board;
    const benchPath = ctx.config.bench;
    const reward = positiveInt(ctx.config.reward, 0);
    if (typeof boardPath === 'string' && typeof benchPath === 'string' && reward > 0) {
      const bySupplier = shortBySupplier(business, keeper);
      const batch = positiveInt(ctx.config.batch, DEFAULT_BATCH);
      if (bySupplier.size > 0 && (await canOrder(ctx, keeper, business, home, bySupplier, { boardPath, benchPath, reward, batch }))) {
        return new Urgency(
          'pressing',
          'runs an eye down the rail and reaches for the order book',
        );
      }
    }
    if (benchHolds(home, benchPath) || (home.getContents() as Stuff[]).some((t) => isGlass(t) && isSoiledEmpty(t))) {
      return new Urgency('wanted', 'starts gathering the empties');
    }
    return new Urgency('idle');
  }
  static presenceGated = false;
  // Functional poller (moves stock), not ambient chatter — exempt from
  // the global ambient-cadence dial.
  static ambient = false;

  static async act(ctx: BrainContext): Promise<void> {
    const host = ctx.host;
    if (
      !MixinApi.isMobile(host) ||
      !MixinApi.isContainer(host) ||
      !MixinApi.isCommandGiver(host)
    ) {
      return;
    }
    const keeper = host as Keeper;
    if (!MixinApi.isEmployed(keeper) || keeper.shiftState() !== 'on-shift')
      return;
    const home = keeper.getContainer();
    if (!home || !MixinApi.isContainer(home)) return;
    const juice = juiceToPress(ctx, home);
    if (juice !== null) return pressJuice(ctx, keeper, home, juice);
    if (!buysOrBusses(ctx)) return;

    // The business she buys for HERE — the one operating where she stands.
    const business = await businessHere(keeper, home);
    if (!business) return;

    const shelfPath = ctx.config.shelf;
    if (typeof shelfPath !== 'string') return;
    const batch = positiveInt(ctx.config.batch, DEFAULT_BATCH);

    // The sheet, read from the rail — what she can see is what is on hand.
    const bySupplier = shortBySupplier(business, keeper);

    // ⭐⭐ **Order the shortfall; do not go and get it.** One posting per
    // short line, bounded by `batch`, funded by the house, landing on
    // the receiving bench.
    // ⭐ The carriage is the row's (`reward`), and the courier run's (D83):
    // the orders keep it in the till so the run beside them can be funded.
    const boardPath = ctx.config.board;
    const benchPath = ctx.config.bench;
    const reward = positiveInt(ctx.config.reward, 0);
    if (typeof boardPath === 'string' && typeof benchPath === 'string') {
      await order(keeper, business, bySupplier, { boardPath, benchPath, reward, batch });
      // She posted (or tried): the board moved, so the urgency's remembered
      // answer is stale.
      delete ctx.state[ORDERABLE];
    }

    // ⭐ **Receive.** Anything a hauler put on the bench is the bar's
    // now — take it off and shelve it exactly as a purchase used to be
    // shelved. This is the whole of what "the keeper became a receiver"
    // means, and it is the same six lines as before with a different
    // source.
    const bought = await unpackBench(keeper, home, benchPath, batch);

    // Shelve what came in: ice into the bin, glasses into the rack,
    // everything else onto the shelf.
    const shelfKw = fixtureKeyword(home, shelfPath);
    const rackKw = fixtureKeyword(home, ctx.config.rack);
    const binKw = fixtureKeyword(home, ctx.config.bin);
    const coldKw = fixtureKeyword(home, ctx.config.cold);
    for (const item of bought) {
      const kw = keywordOf(item);
      if (!kw) continue;
      // ⭐ Ice goes in the cold box, and the box is shut again
      // (storage-and-ice D21).
      if (coldKw && isSolidIce(item)) {
        await unpackIntoCold(keeper, kw, coldKw);
        continue;
      }
      if (isIce(item) && binKw) {
        await keeper.forceCommand(`pour ${kw} into ${binKw}`);
      } else if (isGlass(item) && rackKw) {
        await keeper.forceCommand(`put ${CommandLineApi.word(kw)} in ${CommandLineApi.word(rackKw)}`);
      } else if (shelfKw) {
        await keeper.forceCommand(`put ${CommandLineApi.word(kw)} on ${CommandLineApi.word(shelfKw)}`);
      }
    }

    // The bussing beat: a used, empty glass loose in the room is
    // collected, washed and racked.
    //
    // ⚠⚠ `get 1 <kw>`, never a bare `get <kw>` — and this one WAS bare
    // until the logistics build's structural assertion caught it. `get`
    // binds GREEDILY, so a bar with six dirty coupes on it put all six
    // in the keeper's hands on the first pass of a loop that then washed
    // and racked one of them per iteration, five of them out of her
    // hands rather than off the bar. The sibling `consigns` brain
    // carries a long comment about exactly this failure, found by
    // driving; the bussing beat kept it.
    if (rackKw) {
      for (const item of home.getContents() as Stuff[]) {
        if (!isGlass(item) || !isSoiledEmpty(item) || !MixinApi.isContainable(item)) continue;
        const kw = keywordOf(item);
        if (!kw) continue;
        await keeper.forceCommand(`get 1 ${CommandLineApi.word(kw)}`);
        if (item.getContainer() !== keeper) continue;
        await keeper.forceCommand(`wash ${CommandLineApi.word(kw)}`);
        await keeper.forceCommand(`put ${CommandLineApi.word(kw)} in ${CommandLineApi.word(rackKw)}`);
      }
    }
  }
} satisfies BrainStatics;

/** One juice the seat keeps: its material tag, the command that presses a fruit into the bottle, and how much to keep. */
interface Pressed {
  juice: string;
  by: string;
  keepL: number;
}

/**
 * ⭐ A juice behind the bar that has run low while there is fruit for it (food
 * and drink, R22): the first of the seat's `presses`. The recipe says which
 * fruit; with none on the shelf there is nothing to do about it.
 */
function juiceToPress(ctx: BrainContext, home: Stuff & Container): Pressed | null {
  const presses = Array.isArray(ctx.config.presses) ? (ctx.config.presses as Partial<Pressed>[]) : [];
  for (const { juice, by, keepL } of presses) {
    if (typeof juice !== 'string' || typeof by !== 'string' || typeof keepL !== 'number') continue;
    let litres = 0;
    for (const t of home.getContents()) {
      if (!MixinApi.isBulkable(t) || !t.hasInteriorBulk() || t.isBulkEmpty('interior')) continue;
      if (t.getBulkMaterial('interior')?.hasTag(juice)) litres += t.getBulkAmount('interior').rawValue();
    }
    if (litres < keepL && hasFruitFor(by, home)) return { juice, by, keepL };
  }
  return null;
}

/** Is there a fruit in reach the recipe `by` presses? In a bag of them counts. */
function hasFruitFor(by: string, home: Stuff & Container): boolean {
  const recipe = CraftingApi.recipes().getRecipe(by.split(' ').pop() ?? '');
  const fruit = recipe?.getInputSlots()[0]?.category;
  if (!fruit) return false;
  const isIt = (t: Stuff): boolean => MixinApi.isTangible(t) && t.getMaterial()?.hasTag(fruit) === true;
  return home.getContents().some((t) => isIt(t) || (MixinApi.isContainer(t) && !t.isAgent() && t.getContents().some(isIt)));
}

/** One fruit through the press into the day's bottle, and the bottle back where it stands. */
async function pressJuice(ctx: BrainContext, keeper: Keeper, home: Stuff & Container, { juice, by }: Pressed): Promise<void> {
  // Typed as their own act: the maker of a thing is whoever is acting.
  await keeper.executeCommand(by);
  const shelfKw = fixtureKeyword(home, ctx.config.shelf);
  for (const held of keeper.getContents() as Stuff[]) {
    if (!shelfKw || !MixinApi.isBulkable(held) || !held.hasInteriorBulk()) continue;
    if (held.getBulkMaterial('interior')?.hasTag(juice)) {
      await keeper.forceCommand(`put #${held.stuffId} on ${CommandLineApi.word(shelfKw)}`);
    }
  }
}

/** Does this wiring keep the stock or bus the glasses, or only press the juice? */
function buysOrBusses(ctx: BrainContext): boolean {
  return typeof ctx.config.bench === 'string' || typeof ctx.config.rack === 'string';
}

/** The short lines of the sheet, read from the rail, grouped by supplier. */
function shortBySupplier(business: Stuff & Business, keeper: Keeper): Map<string, StockSheetLine[]> {
  const bySupplier = new Map<string, StockSheetLine[]>();
  for (const l of business.stockSheetFor(keeper)) {
    if (!(l.shortfall > 0 && l.line.supplier)) continue;
    const bucket = bySupplier.get(l.line.supplier);
    if (bucket) bucket.push(l);
    else bySupplier.set(l.line.supplier, [l]);
  }
  return bySupplier;
}

/** Whether anything a hauler left waits on the receiving bench. */
function benchHolds(home: Stuff & Container, benchPath: unknown): boolean {
  if (typeof benchPath !== 'string' || benchPath === '') return false;
  const bench = (home.getContents() as Stuff[]).find((c) => c.getTemplatePath() === benchPath);
  if (!bench) return false;
  if (MixinApi.isPlacing(bench)) return [...bench.getPlaced()].length > 0;
  return MixinApi.isContainer(bench) && bench.getContents().length > 0;
}

/** The business the keeper buys for that operates in `room`, else her only one. */
async function businessHere(
  keeper: Stuff,
  room: Stuff,
): Promise<(Stuff & Business) | null> {
  if (!MixinApi.isEmployed(keeper)) return null;
  const buysFor = await keeper.buysFor();
  if (buysFor.length === 0) return null;
  const herePath = room.getTemplatePath() ?? '';
  return (
    buysFor.find((b) => b.getOperatingLocations().includes(herePath)) ??
    (buysFor.length === 1 ? buysFor[0]! : null)
  );
}

/**
 * The supplier's selling counter and its room — `Business.supplyCounter`,
 * on the supplier the par line names. ⭐ LOADED ON USE (sugar W6): the
 * supplier is an authored reference, so it is followed, never only looked
 * up — a supplier across the sea that nobody has visited is not loaded, and
 * a registry read alone would never order from it at all.
 */
async function counterOf(supplierPath: string): Promise<SupplyCounter | null> {
  const supplier = await StuffApi.singleton(supplierPath).catch(() => null);
  if (!supplier || !MixinApi.isBusiness(supplier)) return null;
  return supplier.supplyCounter();
}

/** The primary keyword of the live instance of `templatePath` in `room`. */
function fixtureKeyword(room: Stuff & Container, templatePath: unknown): string | null {
  if (typeof templatePath !== 'string') return null;
  const fixture = (room.getContents() as Stuff[]).find(
    (c) => c.getTemplatePath() === templatePath,
  );
  return fixture ? keywordOf(fixture) : null;
}

function keywordOf(thing: Stuff): string | null {
  if (!MixinApi.isPerceptible(thing)) return null;
  return thing.getPrimaryKeyword() || (thing.getKeywords()[0] ?? null);
}

/**
 * ⭐ A delivered good that goes in the house's COLD box (storage-and-ice
 * D21) — a block or lump of ice, not a bag of crushed ice (that pours into
 * a bin). Read off the material's `ice` tag, like `isIce`.
 */
function isSolidIce(thing: Stuff): boolean {
  if (MixinApi.isBulkable(thing) && thing.hasInteriorBulk()) return false;
  if (!MixinApi.isTangible(thing)) return false;
  return thing.getMaterial()?.hasTag('ice') ?? false;
}

/**
 * ⭐ Unpack into the cold (storage-and-ice D21): open the box, put the
 * good in, shut it again — a cold box is shut to KEEP. ONE named branch
 * with a plain `cold:` config option, so a move of the receive step onto
 * the business carries it whole (the repair build's W7).
 */
async function unpackIntoCold(keeper: Keeper, kw: string, coldKw: string): Promise<void> {
  await keeper.forceCommand(`open ${CommandLineApi.word(coldKw)}`);
  await keeper.forceCommand(`put ${CommandLineApi.word(kw)} in ${CommandLineApi.word(coldKw)}`);
  await keeper.forceCommand(`close ${CommandLineApi.word(coldKw)}`);
}

function isIce(thing: Stuff): boolean {
  if (!MixinApi.isBulkable(thing) || !thing.hasInteriorBulk()) return false;
  return thing.getBulkMaterial('interior')?.hasTag('ice') ?? false;
}

function isGlass(thing: Stuff): boolean {
  return (
    MixinApi.isCrafted(thing) &&
    typeof (thing as unknown as Glass).getCategory === 'function' &&
    typeof (thing as unknown as Glass).isSoiled === 'function'
  );
}

function isSoiledEmpty(thing: Stuff): boolean {
  const g = thing as unknown as Glass;
  return g.isSoiled?.() === true && g.isBulkEmpty?.('interior') === true;
}

/** `ctx.state` key: the dry order's last answer and what it was read from. */
const ORDERABLE = 'orderable';
/** `ctx.state` key: the house's operating account (it never changes). */
const ACCOUNT = 'account';

/**
 * ⭐ Can she order a short line now? — the urgency's read, at a cost in
 * proportion to the answer (P36). The dry `order` asks the board, every
 * supplier's counter and the house's balance; its answer can only change
 * when one of those does, so it is remembered against what moves it:
 *
 * - the short lines themselves (a sale, a delivery shelved);
 * - what sits on the receiving bench (a carried gig lands there — and
 *   that is the only way one of her bounties leaves the board: it has no
 *   claim step and no expiry);
 * - the house's balance (a line she could not fund becomes one she can);
 * - her own posting (`act` forgets the answer when it orders).
 *
 * All four are read from memory (the sheet, the bench, the in-memory
 * balance); only a change pays for the board and the counters again.
 */
async function canOrder(
  ctx: BrainContext,
  keeper: Keeper,
  business: Stuff & Business,
  home: Stuff & Container,
  bySupplier: Map<string, StockSheetLine[]>,
  opts: { boardPath: string; benchPath: string; reward: number; batch: number },
): Promise<boolean> {
  let account = ctx.state[ACCOUNT];
  if (typeof account !== 'string') {
    account = await EmploymentApi.operatingAccountOf(business);
    ctx.state[ACCOUNT] = account;
  }
  const lines: string[] = [];
  for (const [supplier, short] of bySupplier) {
    for (const l of short) lines.push(`${supplier}|${l.line.category}|${l.shortfall}`);
  }
  const bench = (home.getContents() as Stuff[]).find((c) => c.getTemplatePath() === opts.benchPath);
  const onBench =
    bench && MixinApi.isContainer(bench) ? (bench.getContents() as Stuff[]).map((t) => t.stuffId).join(',') : '';
  const sig = `${lines.join(';')}#${onBench}#${BankingApi.balanceOf(account as string).minor}`;
  const memo = ctx.state[ORDERABLE] as { sig: string; can: boolean } | undefined;
  if (memo && memo.sig === sig) return memo.can;
  const can = await order(keeper, business, bySupplier, { ...opts, dryRun: true });
  ctx.state[ORDERABLE] = { sig, can };
  return can;
}

function positiveInt(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}

/**
 * Post one carriage order per short line, on the works board the keeper
 * stands beside.
 *
 * ⚠⚠ **How the order names what it wants.** A unit already on the rail
 * is the best answer: point at it and say `--kind`, so the order reads
 * *a bottle of this* rather than *this bottle* (every bottle a bar owns
 * is chattel-marked, because the bar bought it).
 *
 * ⭐⭐ But a bar that has RUN DRY has nothing to point at — and that is
 * exactly when it most wants a delivery. The rail-only version could
 * therefore never order a line at literal zero, which on a fresh realm
 * is every line: **Dave's Bar shipped unable to open.** The par line's
 * own `exemplar` names the kind (`job post --of <kind>`), which is the
 * proprietor's decision anyway — *which* gin this bar stocks. A line
 * with no `exemplar` still behaves the old way, and can only be
 * re-ordered while a unit is on the shelf.
 *
 * ⭐ `job post` takes its item as a STRING, resolved reachable-first and
 * falling back to a kind's path — the same rule its `destination` has
 * always used, and for the same reason: what you name may not be here.
 *
 * ⚠⚠ `--bounty` and NO `--expires`. A bounty escrows at post and has no
 * claim step, so **anyone may turn it in and the first to do so is
 * paid** — which is how "a player who takes it is paid and the NPC does
 * not also perform it" falls out for free. And a posting that lapsed
 * would revert the escrow and leave the bar unstocked, which is the
 * exact regression D11 forbids: the window a hauler waits is the
 * CARTER's patience, not the posting's lifetime.
 *
 * ⚠⚠⚠ **And a line already ordered is not ordered again.** A bounty with
 * no expiry sits on the board until somebody carries it, while the line
 * it was posted about stays short until they do — so without this the
 * keeper escrows another reward every single beat and the house is
 * bankrupt by morning. Nothing in the suite could see that (one beat
 * looks perfect) and the live drive's window was minutes, not a night.
 */
async function order(
  keeper: Keeper,
  business: Stuff & Business,
  bySupplier: Map<string, StockSheetLine[]>,
  opts: { boardPath: string; benchPath: string; reward: number; batch: number; dryRun?: boolean },
): Promise<boolean> {
  let budget = opts.batch;
  let traded = false;
  const pending = await pendingKinds(opts.boardPath, opts.benchPath);
  // ⭐ What the house can still escrow this beat (sugar W6): a line orders
  // only as much as this pays for — a house with fifty in the till asks
  // for three blocks, not eight it cannot pay for, and a refused posting
  // would have ordered nothing at all. Read on the first line posted.
  let funds: number | null = null;
  const unitMinor = BankingApi.money(1).minor;
  const carriageMinor = BankingApi.money(opts.reward).minor;
  for (const [supplierPath, lines] of bySupplier) {
    if (budget <= 0) break;
    const at = await counterOf(supplierPath);
    if (!at) continue;
    const fromPath = at.room.getTemplatePath() ?? '';
    if (fromPath === '') continue;

    for (const line of lines) {
      if (budget <= 0) break;
      // What to name in the order, and how. A unit on the rail is the
      // best answer — point at it and say `--kind`. With the rail bare
      // there is nothing to point at, so the par line's own `exemplar`
      // names the kind directly.
      const onHand = exemplarFor(keeper, line);
      const kind = onHand?.getTemplatePath() ?? line.line.exemplar;
      if (!kind) continue;
      // Already on the board and still un-carried: wait for it.
      // ⚠ A FUNGIBLE good is ordered by its category, never its row: a
      // stack has no identity a kind-bound gig can count, so the board
      // refuses it ("fungible goods can't be contracted") and the line
      // was never ordered — the sugar house's lime, found by its drive.
      // ⭐⭐ The piece the supplier sells it in, priced at its counter (the
      // owner, 2026-12-17) — read FIRST, because it also decides how the
      // order names the line (front-page D35).
      const piece = at.counter.pieceFor(line.line);
      if (piece === null) continue;
      // ⚠⚠ A count line bought by the PACKAGE is ordered by its category
      // (front-page D35): a bag of ten limes is one piece holding ten, so a
      // kind-bound gig for the bag row counted BAGS — `supply 48 <bag>` —
      // while its reward priced five. Only a line whose piece IS one unit (a
      // glass, a coupe) is ordered by its kind.
      const byKind = line.line.unit === 'count' && piece.holds <= 1 && !isFungible(onHand, kind);
      const key = byKind ? kind : `cat:${line.line.category}`;
      if (pending.has(key)) continue;
      // What she names: the unit on the rail by keyword, or the kind by
      // its path when there is nothing to point at.
      const naming = onHand ? keywordOf(onHand) : kind;
      if (!naming) continue;
      if (!traded && !opts.dryRun) {
        // Every beat, not once: a forced command reports no outcome, and
        // a keeper dealt her card after a failed first attempt must still
        // trade as the house.
        await keeper.forceCommand('wallet use house');
        traded = true;
      }
      /*
       * ⭐⭐⭐ ONE gig per short line, in the LINE'S OWN WORDS.
       *
       * It posted twelve single-item bounties a beat before `supply`
       * existed, then one gig per line for a GUESSED bottle count — and
       * the guess was itself the bug the review found: a contract bound
       * to a template path means "eight of that exact row", so a hauler
       * who brought one demijohn holding six litres had done the job and
       * the engine counted zero.
       *
       * ⭐ Now it orders what the par sheet says: `supply 6 litres of
       * gin`. The unit conversion is gone because there is nothing left
       * to convert, and how somebody fills it — bottles, a keg, a
       * demijohn, bought or carried from home — is their business.
       */
      let shortfall = Math.round(line.shortfall * 1000) / 1000;
      if (line.line.unit === 'count') shortfall = Math.ceil(shortfall);
      // ⭐⭐ The reward: the pieces that cover the shortfall at the
      // supplier's posted price (owner, 2026-12-17) — the goods alone; the
      // carriage stays in the till for the house's run (D83).
      funds ??= BankingApi.balanceOf(
        await EmploymentApi.operatingAccountOf(business),
      ).minor;
      // Pieces to front, to the thousandth (a 0.75 L bottle's 6 L is 8, never 9).
      const wanted = line.line.piecesFor(shortfall, piece.holds);
      const affordable = Math.floor((funds - carriageMinor) / piece.priceMinor);
      const pieces = Math.min(wanted, affordable);
      if (pieces <= 0) continue;
      if (pieces < wanted) {
        // Only what the house can fund: the shortfall those pieces cover.
        shortfall = Math.round(pieces * piece.holds * 1000) / 1000;
        if (line.line.unit === 'count') shortfall = Math.floor(shortfall);
        if (shortfall <= 0) continue;
      }
      // ⭐ Dry (the urgency's read): there is a line she can order now.
      if (opts.dryRun) return true;
      // Whole zorkmids, in minor so a fractional price multiplies exactly.
      const reward = Math.ceil((pieces * piece.priceMinor) / unitMinor);
      const phrase =
        byKind
          ? `supply ${shortfall} ${naming}`
          : `supply ${shortfall} ${UNIT_WORD[line.line.unit]} of ${line.line.category}`;
      await keeper.forceCommand(
        `job post ${phrase} to ${opts.benchPath} for ${reward} ` +
          `--bounty --business --from ${fromPath}`,
      );
      funds -= BankingApi.money(reward).minor;
      pending.add(key);
      budget -= 1;
    }
  }
  return traded;
}

/** Whether the good a count line names is a merging stack. */
function isFungible(onHand: Stuff | null, kind: string): boolean {
  const exemplar = onHand ?? StuffApi.findAllByTemplatePath(kind)[0] ?? null;
  return exemplar !== null && MixinApi.isStackable(exemplar);
}

/**
 * What identifies a line on the board — a kind's path, or a category.
 * ⚠ The two shapes must produce the same key here and at the post site,
 * or the re-order guard silently stops guarding.
 */
function pendingKey(item: ConditionData['item']): string {
  if (item.kind === 'category') return `cat:${item.category}`;
  if (item.kind === 'template') return item.path;
  if (item.kind === 'identity') return `identity:${item.identityPath}`;
  return `chattel:${item.chattelId}`;
}

/** The kinds already posted to this bench and not yet carried. */
async function pendingKinds(
  boardPath: string,
  benchPath: string,
): Promise<Set<string>> {
  const open = await ContractApi.openGigsOn(boardPath);
  const kinds = new Set<string>();
  for (const gig of open) {
    const condition = gig.clause?.condition;
    if (!condition || condition.destinationPath !== benchPath) continue;
    // ⚠⚠ BOTH shapes. The guard read template paths only, and the day
    // the keeper started ordering by CATEGORY it went blind — every
    // beat re-posting a line already on the board, which is the bankrupt
    // -by-morning bug all over again. The key is whatever identifies the
    // line, and a category line is identified by its category.
    kinds.add(pendingKey(condition.item));
  }
  return kinds;
}

/**
 * Take everything a hauler left on the receiving bench, so the shelving
 * pass can put it away.
 *
 * ⚠⚠ `get 1 <kw>`, never a bare `get <kw>` — `get` binds GREEDILY, and a
 * bench holding six of one thing would otherwise put all six in the
 * keeper's arms in one call and make every bound above it meaningless.
 * The `consigns` brain learned this the expensive way.
 */
async function unpackBench(
  keeper: Keeper,
  home: Stuff & Container,
  benchPath: unknown,
  batch: number,
): Promise<Stuff[]> {
  if (typeof benchPath !== 'string' || benchPath === '') return [];
  const bench = (home.getContents() as Stuff[]).find(
    (c) => c.getTemplatePath() === benchPath,
  );
  if (!bench) return [];

  // A bench is a surface if it is one, and a container otherwise —
  // whichever it is, what a hauler put down is what comes off it.
  const landed: Stuff[] = MixinApi.isPlacing(bench)
    ? [...bench.getPlaced()]
    : MixinApi.isContainer(bench)
      ? (bench.getContents() as Stuff[])
      : [];

  const taken: Stuff[] = [];
  for (const item of landed.slice(0, batch)) {
    if (!MixinApi.isContainable(item)) continue;
    const kw = keywordOf(item);
    if (!kw) continue;
    await keeper.forceCommand(`get 1 ${CommandLineApi.word(kw)}`);
    if (item.getContainer() !== (keeper as unknown as Stuff)) continue;
    taken.push(item);
  }
  return taken;
}


/**
 * A unit of this line already on the rail — what `job post` names.
 *
 * ⚠⚠ **The same matcher the SHEET uses**, via `EmploymentApi.goodsFor`,
 * and that is the whole point: a par category is a MATERIAL tag (`gin`)
 * for a bulk line and a vessel kind (`coupe`) for a count line. This
 * scanned `getCategory()` alone until the post path got its first test —
 * which reads the vessel kind off a bottle (`bottle`), matches no bulk
 * line ever, and so ordered nothing for the flagship line while
 * reporting no error at all. Read the sheet with the sheet's own eyes.
 */
function exemplarFor(keeper: Keeper, line: StockSheetLine): Stuff | null {
  for (const good of EmploymentApi.goodsFor(keeper, line.line.category)) {
    if (MixinApi.isContainable(good) && keywordOf(good)) return good;
  }
  return null;
}
