/**
 * HeldGoods — **custody without a sale**: the coat check, whole. A held
 * good moves *custody* to a fixture while its owner-stamp stays with its
 * owner (custody ≠ ownership, the whole point of the chattel core). The
 * record is a join — "X is held here for Y" — never an ownership pointer:
 * "whose is it" is always answered by `ChattelApi.ownerOf`.
 *
 * `HeldGoodsMixin` is the base a coat-check rack composes alone and a
 * consignment shelf composes under its sale layer
 * (`ConsignmentShelfMixin`, `./ConsignmentShelf`).
 */

import { GrammarApi } from '../../api/grammar';
import { AccessApi } from "../../api/access";
import type { MixinConstructor, FieldMeta } from "../mixin";
import type { Stuff } from "../stuff/Stuff";
import type { Container } from "../spatial/Container";
import type { Containable } from "../spatial/Containable";
import { MixinApi } from "../../api/mixin";
import { SecurityApi } from "../../api/security";
import { BankingApi } from "../../api/banking";
import { StuffApi } from "../../api/stuff";
import type { Organization } from "../employment/Organization";
import { ContainmentApi } from "../../api/containment";
import { WorldClockApi } from "../../api/worldclock";
import type { ActRefusal } from "../craft/ActPlan";
import type { Chattel } from "../chattel/Chattel";
import { CallSecurity } from "../security/decorators";
import { SecurityPolicies } from "../security/SecurityPolicies";

/** The claim ticket a check-in hands back (`/platform/thing/Ticket`). */
type ClaimTicket = Stuff & Containable & { setClaim(pointPath: string, number: number): void };

/**
 * Why a held-goods fixture will not take a good into custody — the
 * CLOSED union every host's {@link HeldGoodsShelf.accepts} answers in (a
 * pack host's reasons are kernel words: the `rack check` controller words
 * them). `not-a-weapon`: a check rack holds arms (a shield is armor);
 * `fungible`: a loose stack is owned by possession, never checked.
 */
export type HoldRefusalReason = "not-a-weapon" | "fungible";
export type HoldRefusal = ActRefusal<HoldRefusalReason>;

/** A good checked in: the holding and the claim ticket handed back. */
export interface CheckedIn {
  ok: true;
  facts: { holding: HeldGood; ticket: Stuff | null };
}


/**
 * A good held in a shop's custody — the owner-stamp stays with the
 * consignor; this record is just the join that says "X is held here for
 * Y". The shared base of a consignment listing AND a checked weapon (the
 * coat-check rack): custody without a sale.
 */
export interface HeldGood {
  /** This holding's durable id. */
  holdingId: string;
  /** The held good's chattel id (the ownership join key). */
  itemChattelId: string;
  /** Whose it is (the reclaim / payout / cap key). */
  consignorKey: string;
  /**
   * When a piece made here to its owner's order is finished, game-seconds;
   * absent for a thing they left here. Nothing gives it back before then.
   */
  readyAtS?: number;
}

/** Why a held good is not given back now. */
export type ReleaseRefusal = ActRefusal<"sold-just-now" | "commission-not-ready">;

/**
 * The custody-registry surface — **the coat check, whole**: move a good
 * into custody (owner-stamp stays put), know whose it is, hand it back to
 * its owner. A {@link ConsignmentShelf} is this plus a sale layer.
 */
export interface HeldGoodsShelf {
  recordHolding(itemChattelId: string, consignorKey: string, readyAtS?: number): HeldGood;
  removeHolding(itemChattelId: string): void;
  holdingFor(itemChattelId: string): HeldGood | null;
  holdingsOf(consignorKey: string): HeldGood[];
  countHeld(consignorKey: string): number;
  /** A held good on this fixture, matched by keyword. */
  resolveHeld(keyword: string, prefer?: (item: Stuff) => boolean): (Stuff & Containable) | null;
  /**
   * ⭐ The held good `actor` means by `keyword`: among the goods `actor` may
   * dispose of first (a shared locker holds many people's notebooks —
   * persistence-model, #155), else any held good, so a stranger's is still
   * named and refused rather than reported missing.
   */
  resolveHeldFor(actor: Stuff, keyword: string): Promise<(Stuff & Containable) | null>;
  /**
   * The Business `actor` acts as right now — the one whose operating
   * account is active in the wallet AND that `actor` buys for — or `null`
   * (acting personally). The principal a consign or reclaim is made as.
   */
  actingHouseOf(actor: Stuff): Promise<Stuff | null>;
  /**
   * ⭐⭐ May `actor` dispose of `item` here — list it, or take it back?
   * (controller-liquidity D9, C63.) ONE rule for both acts, so whatever a
   * hand may put up it may take down: the good is titled to `actor`, to the
   * house `actor` acts as, or to an organization above that house; or this
   * fixture's own record says that principal left it here.
   */
  mayDisposeOf(actor: Stuff, item: Stuff): Promise<boolean>;
  /**
   * ⭐ Will this fixture take `item` into custody? `null` = yes; else the
   * refusal (controller-liquidity W8, C61 — the controller asked
   * `isWeapon()` of a good that was not Wieldable and threw).
   */
  accepts(item: Stuff): HoldRefusal | null;
  /**
   * ⭐ Will this fixture give `item` back right now? `null` = yes; else the
   * refusal — a consignment shelf's good a sale in flight has claimed is
   * the buyer's the moment their money lands (money-sweep finalize), and a
   * piece made here to order is not finished before its time.
   */
  releases(item: Stuff): ReleaseRefusal | null;
  /**
   * ⭐ Keep `item`, made here to `owner`'s order and already theirs, until it
   * is finished at `readyAtS` (game-seconds) and they come for it — however
   * long that is.
   */
  keepForOwner(item: Stuff & Containable & Chattel, owner: Stuff, readyAtS: number): void;
  /** What is being made here for `person` and is not finished yet. */
  unfinishedFor(person: Stuff): (Stuff & Containable)[];
  /** What was made here for `person` and is finished: theirs to be handed. */
  finishedFor(person: Stuff): (Stuff & Containable)[];
  /**
   * ⭐ Hand `person` everything finished for them, onto them by the one
   * movement primitive (a hand, a bag, else at their feet). Answers what was
   * handed over: nothing twice, however many ask at once.
   */
  handToOwner(person: Stuff & Container): (Stuff & Containable)[];
  /**
   * ⭐ Check `item` in for `by`: what the fixture accepts, the owner-stamp
   * established (reclaim authorizes on it), custody moved here, the
   * holding recorded, and a claim ticket handed to `by`. Every refusal
   * before any write. `{ ticket: false }` holds the good with no ticket —
   * the holder is not standing there to take one (a landlord boxing a
   * former tenant's goods, persistence-model D11).
   */
  checkIn(
    item: Stuff & Containable & Chattel,
    by: Stuff & Container,
    opts?: { ticket?: boolean },
  ): Promise<HoldRefusal | CheckedIn>;
}

/**
 * Who may leave a made piece here for somebody: the shop's own slate, standing
 * where this does, with a piece that is that somebody's and has been put
 * nowhere yet.
 */
const TheShopThatMadeIt = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.FromMixin("PricedOfferMixin", {
    where: (shop, shelf, _method, [item, owner]) => {
      const placeOf = (s: Stuff): Stuff | null => (MixinApi.isContainable(s) ? s.getContainer() : null);
      const place = placeOf(shelf as Stuff);
      const piece = item as Stuff;
      const title = MixinApi.isChattel(piece) ? piece.stampedOwner() : null;
      return (
        place !== null &&
        placeOf(shop as Stuff)?.stuffId === place.stuffId &&
        placeOf(piece) === null &&
        title?.kind === "player" &&
        title.templatePath === (owner as Stuff).getIdentityPath()
      );
    },
  }),
);

/** A pure custody rack (the coat check) — the held-goods base, no sale. */
export type RackStuff = Stuff & Container & HeldGoodsShelf;

export function HeldGoodsMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class HeldGoodsMixin extends Base implements HeldGoodsShelf {
    static _mixinName = "HeldGoodsMixin";

    static fieldMeta: FieldMeta = {
      heldGoods: { persistent: true, runtimeState: true },
    };

    /** The goods held in this fixture's custody (owner-stamps stay put). */
    public heldGoods: HeldGood[] = [];

    public recordHolding(
      itemChattelId: string,
      consignorKey: string,
      readyAtS?: number,
    ): HeldGood {
      const holding: HeldGood = {
        holdingId: `hg-${SecurityApi.uuid()}`,
        itemChattelId,
        consignorKey,
        ...(readyAtS === undefined ? {} : { readyAtS }),
      };
      this.heldGoods.push(holding);
      return holding;
    }

    public removeHolding(itemChattelId: string): void {
      this.heldGoods = this.heldGoods.filter(
        (h) => h.itemChattelId !== itemChattelId,
      );
    }

    public holdingFor(itemChattelId: string): HeldGood | null {
      return (
        this.heldGoods.find((h) => h.itemChattelId === itemChattelId) ?? null
      );
    }

    public holdingsOf(consignorKey: string): HeldGood[] {
      return this.heldGoods.filter((h) => h.consignorKey === consignorKey);
    }

    public countHeld(consignorKey: string): number {
      return this.holdingsOf(consignorKey).length;
    }

    public async actingHouseOf(actor: Stuff): Promise<Stuff | null> {
      const active = BankingApi.activeCredential()?.getActiveAccount() ?? null;
      if (!active) return null;
      const ownerKey = await BankingApi.ownerKeyOf(active);
      if (!ownerKey || ownerKey === actor.getIdentityPath()) return null;
      const live = StuffApi.findByTemplatePath(ownerKey);
      if (!live || !MixinApi.isBusiness(live)) return null;
      const mine = MixinApi.isEmployed(actor) ? await actor.buysFor() : [];
      return mine.includes(live) ? live : null;
    }

    public async mayDisposeOf(actor: Stuff, item: Stuff): Promise<boolean> {
      const house = await this.actingHouseOf(actor);
      const keys = new Set<string>();
      const self = actor.getIdentityPath();
      if (self) keys.add(self);
      const housePath = house?.getIdentityPath();
      if (housePath) keys.add(housePath);
      // This fixture's own book: who left it here.
      if (MixinApi.isChattel(item)) {
        const held = this.holdingFor(item.getChattelId());
        if (held && keys.has(held.consignorKey)) return true;
      }
      const owner = MixinApi.isChattel(item) ? await item.chattelOwner() : null;
      if (owner?.kind !== "player" && owner?.kind !== "organization") return false;
      if (keys.has(owner.templatePath)) return true;
      // A corpo's yard sells the corpo's goods: title held ABOVE the house.
      if (owner.kind === "organization" && house) {
        const chain = await (house as Stuff & Organization).organizationChain();
        return chain.some((o) => o.getOrganizationPath() === owner.templatePath);
      }
      return false;
    }

    /**
     * @hook The custody base holds any good; a host narrows what it takes
     * (a check rack: discrete weapons only).
     */
    public accepts(_item: Stuff): HoldRefusal | null {
      return null;
    }

    /**
     * @hook The custody base gives any held good back once it is finished; a
     * host with a sale layer refuses one a sale in flight has claimed.
     */
    public releases(item: Stuff): ReleaseRefusal | null {
      const held = MixinApi.isChattel(item) ? this.holdingFor(item.getChattelId()) : null;
      return held && !this.isFinished(held) ? { ok: false, reason: "commission-not-ready" } : null;
    }

    /** Is what this holding keeps ready to go: a thing left here always is. */
    private isFinished(held: HeldGood): boolean {
      return held.readyAtS === undefined || WorldClockApi.getNow().rawValue() >= held.readyAtS;
    }

    @CallSecurity(TheShopThatMadeIt)
    public keepForOwner(item: Stuff & Containable & Chattel, owner: Stuff, readyAtS: number): void {
      // Written before the move, which is what records this fixture.
      this.recordHolding(item.getChattelId(), owner.getIdentityPath() ?? "", readyAtS);
      ContainmentApi.move(item, this as unknown as Stuff & Container);
    }

    public unfinishedFor(person: Stuff): (Stuff & Containable)[] {
      return this.madeFor(person, false);
    }

    public finishedFor(person: Stuff): (Stuff & Containable)[] {
      return this.madeFor(person, true);
    }

    /** The pieces made here for `person`, finished or not. */
    private madeFor(person: Stuff, finished: boolean): (Stuff & Containable)[] {
      const key = person.getIdentityPath();
      return this.goodsHeldHere().filter((item) => {
        const held = MixinApi.isChattel(item) ? this.holdingFor(item.getChattelId()) : null;
        return (
          held !== null && held.readyAtS !== undefined && held.consignorKey === key && this.isFinished(held) === finished
        );
      });
    }

    public handToOwner(person: Stuff & Container): (Stuff & Containable)[] {
      const theirs = this.finishedFor(person);
      for (const item of theirs) {
        if (MixinApi.isChattel(item)) this.removeHolding(item.getChattelId());
        ContainmentApi.move(item, person);
      }
      return theirs;
    }

    public async checkIn(
      item: Stuff & Containable & Chattel,
      by: Stuff & Container,
      opts: { ticket?: boolean } = {},
    ): Promise<HoldRefusal | CheckedIn> {
      const refusal = this.accepts(item);
      if (refusal) return refusal;
      // The owner-stamp stays with the owner — custody is not title.
      if (!item.getChattelId()) await item.stampChattel(by);
      const consignorKey = by.getIdentityPath() ?? "";
      const self = this as unknown as Stuff & Container;
      ContainmentApi.move(item, self);
      const holding = this.recordHolding(item.getChattelId(), consignorKey);
      // The diegetic claim: a carried ticket stamped with this fixture.
      // The AUTHORITY to reclaim is the owner-stamp, not the ticket — so a
      // lost ticket never traps the good (it's flavor, not the key).
      // ⭐ No ticket when the holder is not standing there to take one — a
      // landlord boxing a former tenant's goods (persistence-model D11).
      if (opts.ticket === false) return { ok: true, facts: { holding, ticket: null } };
      const ticket = await StuffApi.clone<ClaimTicket>("/platform/thing/Ticket");
      ticket.setClaim(self.getTemplatePath() ?? "", this.countHeld(consignorKey));
      // The good is already in custody: to you, else set down where you stand.
      ContainmentApi.move(ticket, by);
      return { ok: true, facts: { holding, ticket } };
    }

    public resolveHeld(keyword: string, prefer?: (item: Stuff) => boolean): (Stuff & Containable) | null {
      const held = this.goodsHeldHere();
      const preferred = prefer ? this.nameAmongHeld(keyword, held.filter((item) => prefer(item))) : null;
      return preferred ?? this.nameAmongHeld(keyword, held);
    }

    public async resolveHeldFor(actor: Stuff, keyword: string): Promise<(Stuff & Containable) | null> {
      AccessApi.requireActor(actor);
      const held = this.goodsHeldHere();
      const mine: Array<Stuff & Containable> = [];
      for (const item of held) if (await this.mayDisposeOf(actor, item)) mine.push(item);
      return this.nameAmongHeld(keyword, mine) ?? this.nameAmongHeld(keyword, held);
    }

    /** The goods this fixture HOLDS for somebody. */
    private goodsHeldHere(): Array<Stuff & Containable> {
      return ((this as unknown as Stuff & Container).getContents() as Array<Stuff & Containable>).filter(
        (item) => MixinApi.isPerceptible(item) && MixinApi.isChattel(item) && this.holdingFor(item.getChattelId()),
      );
    }

    /** ⭐ By the one rule (naming overhaul D-C7) — keywords, article, plural, word start. */
    private nameAmongHeld(keyword: string, held: Array<Stuff & Containable>): (Stuff & Containable) | null {
      const answer = GrammarApi.nameAmong(
        keyword,
        held.map((item) => ({
          value: item,
          keywords: MixinApi.isPerceptible(item) ? [...item.getKeywords()].map((k) => k.toLowerCase()) : [],
          title: item.getPresentation(),
        })),
      );
      return answer.kind === 'one' ? answer.one : answer.kind === 'tie' ? answer.tie[0]! : null;
    }
  }
  return HeldGoodsMixin;
}
