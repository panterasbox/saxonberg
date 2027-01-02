/**
 * stocks — the keeper who STOCKS the counter (economic bootstrap D14): the
 * NPC shop that buys on terms when stock falls below target, sells at an
 * ask derived from its shelf, and repays from inflows — the predictable
 * repayer that builds the banks' capital and the world's credit history
 * before any player asks, and the market-maker a thin market needs.
 *
 * On cadence, for each SUPPLIED line of the host counter short of par
 * (`Stock.shortSuppliedLines`): walk to the supplier's counter, trade as
 * the house (`wallet use house`), `buy` up to the shortfall, carry the
 * goods home and `put <good> on <counter>`. Before buying, if the house
 * balance is short of what the shortfall would cost, walk to the bank
 * and `bank borrow <shortfall> --for stock` — rung 1, the real-bills
 * rung: the loan buys goods, the goods secure the loan, the sale repays
 * it. A refusal there is the ladder working, not a defect; the beat
 * buys what it can afford and tries again next time.
 *
 * ⭐⭐ **The keeper knows her own street** — and her row SAYS which
 * (`knows:`, an extent). Every walk is planned within it by the kernel
 * router and taken a `go` at a time (`ctx.goTo`, B107). It was an
 * AUTHORED list of directions (`ways:`), chosen at the pathfinding review
 * because the router of the day was the inter-city freight network; the
 * kernel's router since is budgeted and scoped to what a character knows,
 * which is the review's point kept and the hand-written lists retired —
 * a door added or a shop moved no longer silently strands an errand. A
 * place outside what she knows is a place she does not go.
 *
 * ⭐ Every step is the LITERAL verb through `forceCommand`, as `consigns`
 * and `restocks` do — an NPC following a rule is still a party posting a
 * price. Nothing here mints, nothing teleports, nothing routes around a
 * blocked door, and the beat is bounded by `batch` (default 6 goods).
 *
 * Config: `{ counter: <the host counter's path>, bank?: <the lender's
 * counter path — the branch of the house's bank when omitted>, batch?,
 * knows?: <extent> }`.
 * The host is a `boot:`-pinned NPC — a brain on an unspawned NPC never
 * fires, and this one must run with nobody online.
 */

import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { NavigationApi } from '@saxonberg/server/mud/api/navigation';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { BankingApi } from '@saxonberg/server/mud/api/banking';
import type { CommandGiver } from '@saxonberg/server/mud/lib/command/CommandGiver';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Mobile } from '@saxonberg/server/mud/lib/spatial/Mobile';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Containable } from '@saxonberg/server/mud/lib/spatial/Containable';
import type { BrainContext, BrainStatics } from '@saxonberg/server/mud/lib/behavior/brain';
import type { Employed } from '@saxonberg/server/mud/lib/employment/Employed';
import Stock from '@saxonberg/server/mud/lib/retail/Stock';
import { Urgency } from '@saxonberg/server/mud/lib/behavior/Urgency';
import type { TaskKind } from '@saxonberg/server/mud/lib/behavior/Urgency';
import type { EngagementSlot } from '@saxonberg/server/mud/lib/activity/Engaged';
import { CommandLineApi } from '@saxonberg/server/mud/api/command-line';

const DEFAULT_BATCH = 6;

type Keeper = Stuff & Mobile & Containable & Container & CommandGiver & Employed;

/** A way the keeper knows: where it goes, and how she walks it either way. */

export const brain = class {
  static label = 'stocks';
  static kind: TaskKind = 'work';
  static summary =
    'Keeps a counter stocked against its stock lines, filling the shortfall from the house behind it.';
  static discipline = 'retail-sales';
  static claims: readonly EngagementSlot[] = ['hands'];
  /**
   * ⭐ IDLE when there is nothing to do — the counter has no supplied line
   * short and nothing is in hand to shelve. ⚠ It was a constant `wanted`,
   * and with one deliberation beat per agent a constant brain wins every
   * tie it is first in: an agent with `stocks` beside other work brains
   * (the silk mill's reeler) never did the other work (silk build).
   */
  static urgency(ctx: BrainContext): Urgency {
    const counterPath = ctx.config.counter;
    const counter = typeof counterPath === 'string' ? StuffApi.findByTemplatePath(counterPath) : null;
    const holding = goodsOn(ctx.host).length > 0;
    if (counter instanceof Stock && counter.shortSuppliedLines().length === 0 && !holding) {
      return new Urgency('idle');
    }
    return new Urgency('wanted', 'squares up the shelf and counts what is short');
  }
  static presenceGated = false;
  // A functional poller (moves stock and money), not ambient chatter.
  static ambient = false;

  static async act(ctx: BrainContext): Promise<void> {
    const host = ctx.host;
    if (
      !MixinApi.isMobile(host) ||
      !MixinApi.isContainer(host) ||
      !MixinApi.isCommandGiver(host) ||
      !MixinApi.isEmployed(host)
    ) {
      return;
    }
    const keeper = host as Keeper;
    const counterPath = ctx.config.counter;
    if (typeof counterPath !== 'string') return;
    const counter = await NavigationApi.standInPlace(counterPath);
    if (!(counter instanceof Stock) || !MixinApi.isContainable(counter)) return;
    const counterRoom = counter.getContainer();
    if (!counterRoom || !MixinApi.isContainer(counterRoom)) return;
    const homePath = counterRoom.getTemplatePath() ?? '';
    if (homePath === '') return;

    // The house the keeper buys for — the one operating the counter.
    const house = (await keeper.buysFor()).find((b) =>
      b.getOperatingLocations().includes(counterPath),
    );
    if (!house) return;

    // ⚠ Standing somewhere else means last beat's walk home was refused
    // (a shut door, a blocked step). Come back the way she went, and
    // only then trade — a keeper does not shop from a neighbor's floor.
    const standing = keeper.getContainer()?.getTemplatePath() ?? '';
    if (standing !== homePath && !(await ctx.goTo(homePath))) return;

    // ⚠ Anything already in hand goes on the counter FIRST, before any
    // decision to shop: a beat that ended stranded comes home holding
    // goods, and shelving them is not part of the shopping. (It was, and
    // a beat that found nothing short returned with the goods still in
    // her hands — where they stayed.)
    await shelve(keeper, counter, homePath);

    const short = counter.shortSuppliedLines();
    if (short.length === 0) return;
    const batch = positiveInt(ctx.config.batch, DEFAULT_BATCH);

    // What this beat would cost, at the suppliers' asks as they stand.
    let wanted = 0;
    const errands: Array<{ supplierCounter: Stock; supplierRoom: Stuff; template: string; count: number; each: number }> = [];
    let left = batch;
    for (const line of short) {
      if (left <= 0) break;
      const supplierCounter = await supplierCounterOf(line.supplier);
      if (!supplierCounter) continue;
      const room = supplierCounter.getContainer();
      if (!room) continue;
      // ⚠ Before the money is counted, not after: a supplier in a place
      // she does not know is not an errand, and borrowing for goods she
      // cannot go and fetch would put real paper on the book for a trip
      // that never happens.
      if (!ctx.knows(room.getTemplatePath() ?? '')) continue;
      const each = supplierCounter.priceFor(line.itemTemplatePath) ?? 0;
      const available = supplierCounter.onHand(line.itemTemplatePath);
      const count = Math.min(line.shortfall, left, available);
      if (count <= 0 || each <= 0) continue;
      errands.push({ supplierCounter, supplierRoom: room, template: line.itemTemplatePath, count, each });
      wanted += count * each;
      left -= count;
    }
    if (errands.length === 0) return;

    // Short of the money? Borrow first — rung 1, at the house's bank.
    const account = await EmploymentApi.operatingAccountOf(house);
    const held = BankingApi.balanceOf(account).minor;
    if (held < wanted) {
      const bankCounterPath =
        typeof ctx.config.bank === 'string'
          ? ctx.config.bank
          : BankingApi.branchOf(house.getBanksAt())?.getTemplatePath() ?? '';
      const bankCounter = bankCounterPath ? StuffApi.findByTemplatePath(bankCounterPath) : undefined;
      const bankRoom = bankCounter && MixinApi.isContainable(bankCounter) ? bankCounter.getContainer() : null;
      const bankPath = bankRoom?.getTemplatePath() ?? '';
      if (bankPath !== '' && ctx.knows(bankPath) && (await ctx.goTo(bankPath))) {
        await keeper.forceCommand('wallet use house');
        // A typed amount is whole zorkmids; the shortfall is minor (D14).
        const borrow = Math.ceil((wanted - held) / BankingApi.money(1).minor);
        await keeper.forceCommand(`bank borrow ${borrow} --for stock`);
        // Home before the shopping: out and back, one errand at a time.
        await ctx.goTo(homePath);
      }
    }

    // Buy what the house can now afford, supplier by supplier, and carry
    // it home onto the counter.
    try {
      for (const e of errands) {
        // Each errand leaves from home and comes back to it.
        if (!atRoom(keeper, homePath)) break;
        if (!(await ctx.goTo(e.supplierRoom.getTemplatePath() ?? ''))) break;
        await keeper.forceCommand('wallet use house');
        const kw = keywordOfTemplate(e.supplierCounter, e.template);
        if (!kw) continue;
        for (let i = 0; i < e.count; i += 1) {
          if (BankingApi.balanceOf(account).minor < (e.supplierCounter.priceFor(e.template) ?? 0)) break;
          const before = goodsOn(keeper).length;
          await keeper.forceCommand(`buy ${CommandLineApi.word(kw)}`);
          if (goodsOn(keeper).length <= before) break; // a refused buy — stop
        }
        await ctx.goTo(homePath);
      }
    } finally {
      // The goods onto the counter — if she got home with them. If she
      // did not, they stay in her hands and the guard at the top of the
      // next beat walks her back. ⚠ Blocked means blocked.
      await shelve(keeper, counter, homePath);
    }
  }
} satisfies BrainStatics;

/**
 * Everything in hand onto the counter, if she is standing at it. Goods
 * only — the house card is chattel too and is not for sale.
 */
async function shelve(keeper: Keeper, counter: Stock, homePath: string): Promise<void> {
  if (!atRoom(keeper, homePath)) return;
  const counterKw = keywordOf(counter as unknown as Stuff) ?? 'counter';
  for (const good of goodsOn(keeper)) {
    const kw = keywordOf(good);
    if (!kw) continue;
    await keeper.forceCommand(`put ${CommandLineApi.word(kw)} in ${CommandLineApi.word(counterKw)}`);
  }
}

/**
 * ⭐ The goods the keeper has to shelve — what she CARRIES
 * (`getContents()` less what `Attired.wears`: a hand, a belt — never what she
 * wears, since the flip put her clothes in her contents too — and what is in
 * the pockets of what she wears, which is the garment's contents: size and
 * carrying W9), chattel, and never the house card (chattel too — not for sale).
 */
function goodsOn(holder: Stuff): Stuff[] {
  const worn = MixinApi.isAttired(holder) ? holder : null;
  const things: Stuff[] = [];
  if (MixinApi.isContainer(holder)) {
    for (const x of holder.getContents() as Stuff[]) {
      if (worn === null || !worn.wears(x)) {
        things.push(x);
        continue;
      }
      // A worn garment's pockets: what is in a region of it.
      if (!MixinApi.isContainer(x)) continue;
      for (const p of x.getContents() as Stuff[]) {
        if (MixinApi.isContainable(p) && p.getPlacement()?.host.stuffId === x.stuffId) things.push(p);
      }
    }
  }
  return things.filter((g) => MixinApi.isChattel(g) && !MixinApi.isCredentialWallet(g));
}

/** Is the keeper standing in this room? */
function atRoom(keeper: Keeper, path: string): boolean {
  return keeper.getContainer()?.getTemplatePath() === path;
}

/** The supplier's counter: the first Stock among the supplier Business's operating locations. */
async function supplierCounterOf(supplierPath: string): Promise<Stock | null> {
  const supplier = await StuffApi.singleton(supplierPath).catch(() => null);
  if (!supplier || !MixinApi.isBusiness(supplier)) return null;
  for (const path of supplier.getOperatingLocations()) {
    const live = StuffApi.findByTemplatePath(path);
    if (live instanceof Stock) return live;
  }
  return null;
}

/**
 * A keyword that BUYS the template at this counter: `buy <kw>` takes the
 * first shelf good carrying it, so the primary keyword alone is not
 * enough — every crate on the cash-and-carry answers to `crate`, and the
 * keeper sent for limes came home with grapes. Pick the first of the
 * good's keywords whose first match on the shelf IS the template.
 */
function keywordOfTemplate(counter: Stock, template: string): string | null {
  const item = counter.offeredItems().find((i) => i.getTemplatePath() === template);
  if (!item || !MixinApi.isPerceptible(item)) return null;
  const primary = item.getPrimaryKeyword();
  const candidates = [...(primary ? [primary] : []), ...item.getKeywords()];
  for (const kw of candidates) {
    if (counter.resolveBuy(kw)?.getTemplatePath() === template) return kw;
  }
  return null;
}

/**
 * A keyword the good ANSWERS TO. ⚠ The primary keyword is not always one:
 * a `Package`'s constructor names itself `bottle` and a row that authors
 * `keywords: [coffee, sack, beans]` leaves that primary standing outside
 * its own list — so `get 1 bottle` found nothing, the beat stopped at its
 * first good, and the pantry never delivered a sack. Found by the
 * economic bootstrap's drive.
 */
function keywordOf(good: Stuff): string | null {
  if (!MixinApi.isPerceptible(good)) return null;
  const primary = good.getPrimaryKeyword();
  if (primary && good.hasKeyword(primary)) return primary;
  return good.getKeywords()[0] ?? primary ?? null;
}

function positiveInt(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}
