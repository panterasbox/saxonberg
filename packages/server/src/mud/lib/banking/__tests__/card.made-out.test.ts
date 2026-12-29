/**
 * ⭐⭐ A payment card is made out to one person (food-and-drink R28): it pays for
 * whoever owns the account, or buys for the house that does, whoever's hand it is in.
 * A stolen one, a found one and a dead man's pay nobody; one lent and handed back
 * pays its owner as before. An NPC's own is made out as its belongings are first
 * stood up, and never by whoever holds a blank one later.
 */

import "../../../../test-bootstrap";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BankingApi, Money, type Charge } from "../../../api/banking";
import { ContainmentApi } from "../../../api/containment";
import { ExecutionContextApi } from "../../../api/execution-context";
import { StuffApi } from "../../../api/stuff";
import PaymentCard from "../../../platform/thing/PaymentCard";
import { NPC } from "../../npc/NPC";
import { Template } from "../../stuff/Template";
import Good from "../../stuff/Good";
import Menu from "../../commerce/Menu";
import { ContainerMixin } from "../../spatial/Container";
import type { Stuff } from "../../stuff/Stuff";
import { asSystem, makeStuff, makeStuffAtPath, withRootContext } from "../../security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import { Quantity } from "../../quantity";
import { handsSpecies } from "../../slot/__tests__/carrying-fixture";
import { installBankingHarness, teardownBankingHarness } from "./banking-test-harness";

const TILL = "till-acct";
class Satchel extends ContainerMixin(Good) {}
/** Whoever asks why a customer cannot pay is a board with prices on it, and nobody else. */
class Board extends Menu {
  public async why(n: number): Promise<unknown> {
    return BankingApi.settleRefusal(zm(n));
  }
}

function person(name: string): NPC {
  const p = makeStuffAtPath(() => new NPC(), `/world/_test/agent/${name}`) as NPC;
  p.setMass(Quantity.of(70, "kg"));
  p.setSpecies(handsSpecies().species);
  return p;
}
const as = <T,>(who: Stuff, fn: () => Promise<T>): Promise<T> =>
  withRootContext(null, "card.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
const zm = (n: number): Money => Money.of(n, BankingApi.compactCurrency());
const charge = (n: number): Charge => ({ amount: zm(n), reason: "supper", presented: true, payeeAccountId: TILL, category: "sales" });
const pay = (who: Stuff, n = 10): Promise<unknown> => as(who, () => BankingApi.settle(charge(n), { kind: "credential" }));
const money = (accountId: string): number => asSystem(() => BankingApi.balanceOf(accountId)).minor;

/** Born with a card in their `props:`, as a row's are stood up. */
async function born(name: string): Promise<{ p: NPC; card: PaymentCard; account: string }> {
  const p = person(name);
  const card = makeStuff(() => new PaymentCard());
  vi.spyOn(Template, "_stageEntries").mockImplementation(async () => ContainmentApi.move(card, p));
  await p.applyProps(["/stuff/thing/PaymentCard"]);
  const account = (await BankingApi.primaryAccountIdOf(p.getIdentityPath()!))!;
  return { p, card, account };
}

describe("a card made out to one person", () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  it("⭐ is theirs from their row, on an account of their own with nothing in it, and pays", async () => {
    const { p, card, account } = await born("tolla");
    expect(account).toBeTruthy();
    expect(money(account)).toBe(0);
    expect([...card.getCredential("payment")!.getLinkedAccounts()]).toEqual([account]);
    await BankingApi.mint(account, zm(50));
    await pay(p);
    expect(money(account)).toBe(40);
  });

  it("⭐⭐ stolen, found, or off a dead man, it pays nobody, and says whose account it is to nobody", async () => {
    const { p, card, account } = await born("tolla");
    await BankingApi.mint(account, zm(50));
    const thief = person("thief");
    ContainmentApi.move(card, thief);
    await expect(pay(thief)).rejects.toThrow(/house-card-declined/);
    // Its owner is gone and the card is only lying in somebody's hand.
    await StuffApi.destruct(p);
    const finder = person("finder");
    ContainmentApi.move(card, finder);
    await expect(pay(finder)).rejects.toThrow(/house-card-declined/);
    expect(await as(finder, () => BankingApi.quoteSettle(finder, zm(10)))).toBeNull();
    expect(money(account)).toBe(50);
  });

  it("⭐ is refused as what it is, whatever is behind it, and before anything is made", async () => {
    const { card, account } = await born("tolla");
    await BankingApi.mint(account, zm(50));
    const thief = person("thief");
    ContainmentApi.move(card, thief);
    const board = makeStuff(() => new Board());
    // Less than is behind it or more: one answer, so nobody reads a purse by asking prices.
    for (const n of [10, 5000]) {
      expect(await as(thief, async () => BankingApi.canSettle(zm(n)))).toBe(false);
      expect(await as(thief, () => board.why(n))).toMatchObject({ reason: "house-card-declined" });
      await expect(as(thief, () => BankingApi.settle(charge(n), { kind: "any" }))).rejects.toThrow(/house-card-declined/);
    }
    const broke = person("broke");
    expect(await as(broke, () => board.why(3))).toMatchObject({ reason: "insufficient-coin", facts: { have: "⊙0.00" } });
    await expect(as(broke, async () => BankingApi.settleRefusal(zm(3)))).rejects.toThrow(/settleRefusal/);
  });

  it("⭐ says the same of somebody who is in two bodies at once", async () => {
    const { card, account } = await born("tolla");
    await BankingApi.mint(account, zm(50));
    const thief = person("thief");
    ContainmentApi.move(card, thief);
    // The one inside a circle and the one outside it.
    person("tolla");
    expect(StuffApi.findByIdentityPath("/world/_test/agent/tolla")).toHaveLength(2);
    expect(await as(thief, async () => BankingApi.canSettle(zm(10)))).toBe(false);
    await expect(as(thief, () => BankingApi.settle(charge(10), { kind: "any" }))).rejects.toThrow(/house-card-declined/);
  });

  it("put in a bag, and lent and handed back, it is still hers and nobody else's", async () => {
    const { p, card, account } = await born("tolla");
    await BankingApi.mint(account, zm(50));
    const bag = makeStuff(() => new Satchel());
    ContainmentApi.move(card, bag);
    ContainmentApi.move(bag, p);
    await pay(p);
    const friend = person("friend");
    ContainmentApi.move(card, friend);
    await expect(pay(friend)).rejects.toThrow(/house-card-declined/);
    ContainmentApi.move(card, p);
    await pay(p);
    expect(money(account)).toBe(30);
  });

  it("⛔ a blank one that came to them later is made out to nobody", async () => {
    const p = person("keeper");
    const blank = makeStuff(() => new PaymentCard());
    await p.applyProps([]);
    ContainmentApi.move(blank, p);
    await p.applyProps(["/stuff/thing/PaymentCard"]);
    expect(blank.getCredential("payment")!.getLinkedAccounts().size).toBe(0);
  });

  it("⭐ after a restart the row makes it out again, on the account they had", async () => {
    const { p, account } = await born("tolla");
    await BankingApi.mint(account, zm(50));
    await StuffApi.destruct(p);
    const again = await born("tolla");
    expect(again.account).toBe(account);
    await pay(again.p);
    expect(money(account)).toBe(40);
  });

  it("⭐ somebody with their own card and another's pays with their own, whichever they took up first", async () => {
    const { p, card, account } = await born("tolla");
    await BankingApi.mint(account, zm(50));
    const { p: other, card: theirs, account: notHers } = await born("wren");
    await BankingApi.mint(notHers, zm(50));
    void other;
    // Put hers away and back, so the other is the first anybody comes to.
    const table = makeStuff(() => new Satchel());
    ContainmentApi.move(card, table);
    ContainmentApi.move(theirs, p);
    ContainmentApi.move(card, p);
    await pay(p);
    expect([money(account), money(notHers)]).toEqual([40, 50]);
  });
});
