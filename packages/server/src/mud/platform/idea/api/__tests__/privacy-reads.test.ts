/**
 * Money, contracts and the standing logs answer a fixed audience
 * (privacy-holes D6, D7): the owner, an organization's people for its
 * books, and the world's machinery reading as the system. Everyone else —
 * another player, a stranger at a business, nobody at all — is refused in
 * words, by the read itself, so a route with no controller (a wizard's
 * `eval`, a pack's code) is refused exactly as a command is.
 *
 * Per read: own, another player's, a seat, a stranger at a business, the
 * system. `balanceOf` of a person and of an institution. The tally runs
 * inside another person's command and weighs every holder as the world.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi, Money } from "../../../../api/banking";
import { ContractApi } from "../../../../api/contract";
import { EmploymentApi } from "../../../../api/employment";
import { RenownApi } from "../../../../api/renown";
import { ConsumerApi } from "../../../../api/consumer";
import { ProducerApi } from "../../../../api/producer";
import { ProvenanceApi } from "../../../../api/provenance";
import { ConvictionApi } from "../../../../api/conviction";
import { InfluenceApi } from "../../../../api/influence";
import { ExecutionContextApi } from "../../../../api/execution-context";
import { ContainmentApi } from "../../../../api/containment";
import { AppApi } from "../../../../api/app";
import { PlayerApi } from "../../../../api/player";
import { AppSettingKeys } from "../../../../lib/config/AppSettings";
import { Idea } from "../../../../lib/stuff/Idea";
import { ContainerMixin } from "../../../../lib/spatial/Container";
import { ContainableMixin } from "../../../../lib/spatial/Containable";
import type { Stuff } from "../../../../lib/stuff/Stuff";
import BusinessEntity from "../../Business";
import PaymentCard from "../../../thing/PaymentCard";
import Coin from "../../../thing/Coin";
import { StuffApi } from "../../../../api/stuff";
import {
  asSystem,
  makeStuffAtPath,
  withRootContext,
} from "../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "../../../../lib/banking/__tests__/banking-test-harness";

const ANN = "/platform/agent/Avatar/ann";
const BOB = "/platform/agent/Avatar/bob";
const PIA = "/platform/agent/Avatar/pia";
const SHOP = "/test/privacy/shop/idea/business";

class Body extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = "PrivacyReadsBody";
}

/** Run `fn` with `who` acting (the acting author is the actor). */
function as<T>(who: Stuff, fn: () => T): T {
  return withRootContext(null, "privacy-reads.test", () => {
    ExecutionContextApi.tagActingAuthor(who);
    return fn();
  });
}

/** Run `fn` with nobody acting — a boundary, not the system. */
function asNobody<T>(fn: () => T): T {
  return withRootContext(null, "privacy-reads.test", fn);
}

function body(path: string): Body {
  const b = makeStuffAtPath(() => new Body(), path);
  const card = makeStuffAtPath(() => new PaymentCard(), `${path}/card`);
  ContainmentApi.move(card as never, b as never);
  return b;
}

async function accountOf(who: Body, minor: number): Promise<string> {
  const id = await as(who, () => BankingApi.openAccount("goodkin", "goodkin", BankingApi.compactCurrency()));
  if (minor > 0) await BankingApi.mint(id, Money.of(minor, BankingApi.compactCurrency()), "harness");
  return id;
}

const refused = (reason: string) => expect.objectContaining({ reason });

let ann: Body;
let bob: Body;
let pia: Body;
let annAcct: string;

beforeEach(async () => {
  installV1QuantityMarshallers();
  installBankingHarness();
  const current = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) =>
    ({
      [AppSettingKeys.treasuryOpeningAdvance]: "500",
      [AppSettingKeys.reserveMoneyPerActiveMember]: "1000",
      [AppSettingKeys.treasuryArrivalPrincipal]: "20",
      [AppSettingKeys.treasuryNoteDischargeGameDays]: "30",
    })[k] ?? current(k),
  );
  vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(2);
  ann = body(ANN);
  bob = body(BOB);
  pia = body(PIA);
  annAcct = await accountOf(ann, 1200);
});

afterEach(() => {
  vi.restoreAllMocks();
  teardownBankingHarness();
});

/** A house whose proprietor is Pia, with its operating account (funded by the opening advance). */
async function shop(): Promise<{ biz: BusinessEntity; account: string }> {
  const biz = makeStuffAtPath(() => {
    const b = new BusinessEntity();
    b.proprietorPath = PIA;
    b.positions = [];
    b.operatingLocations = [];
    b.banksAt = BankingApi.defaultCustodianBank();
    return b;
  }, SHOP);
  // The seat leg is `opensBooksTo` (privacy-holes W0 proves its legs);
  // here it is asked, never re-derived.
  vi.spyOn(biz, "opensBooksTo").mockImplementation(async (actor: Stuff) => actor.getIdentityPath() === PIA);
  const account = await EmploymentApi.operatingAccountOf(biz);
  return { biz, account };
}

describe("a person's ledger (D6)", () => {
  it("entriesFor, latestDayOf and profitAndLoss: the owner and the system read; another player and nobody are refused", async () => {
    expect((await as(ann, () => BankingApi.entriesFor(annAcct))).length).toBeGreaterThan(0);
    expect((await asSystem(() => BankingApi.entriesFor(annAcct))).length).toBeGreaterThan(0);
    await expect(as(bob, () => BankingApi.entriesFor(annAcct))).rejects.toEqual(refused("accounts-not-yours"));
    await expect(asNobody(() => BankingApi.entriesFor(annAcct))).rejects.toEqual(refused("accounts-not-yours"));

    expect(await as(ann, () => BankingApi.profitAndLoss(annAcct))).toBeTruthy();
    await expect(as(bob, () => BankingApi.profitAndLoss(annAcct))).rejects.toEqual(refused("accounts-not-yours"));
    expect(await as(ann, () => BankingApi.latestDayOf(annAcct, "float"))).not.toBeNull();
    await expect(as(bob, () => BankingApi.latestDayOf(annAcct, "float"))).rejects.toEqual(refused("accounts-not-yours"));
  });

  it("⭐ the refusal is the row's line, and never names whose account it is", async () => {
    const err = await as(bob, () => BankingApi.entriesFor(annAcct)).catch((e: unknown) => e);
    expect(err).toEqual(refused("accounts-not-yours"));
    expect(JSON.stringify((err as { facts?: unknown }).facts ?? {})).not.toMatch(/ann/);
  });
});

describe("a business's books (D6, the seat leg)", () => {
  it("its proprietor reads; a stranger at the business is refused; the system reads", async () => {
    const { account } = await shop();
    expect(Array.isArray(await as(pia, () => BankingApi.entriesFor(account)))).toBe(true);
    expect(await as(pia, () => BankingApi.profitAndLoss(account))).toBeTruthy();
    await expect(as(bob, () => BankingApi.entriesFor(account))).rejects.toEqual(refused("accounts-not-yours"));
    await expect(as(bob, () => BankingApi.profitAndLoss(account))).rejects.toEqual(refused("accounts-not-yours"));
    expect(Array.isArray(await asSystem(() => BankingApi.entriesFor(account)))).toBe(true);
  });
});

describe("balanceOf (D7)", () => {
  it("a person's balance answers only them and the system", () => {
    expect(as(ann, () => BankingApi.balanceOf(annAcct)).minor).toBe(1200);
    expect(asSystem(() => BankingApi.balanceOf(annAcct)).minor).toBe(1200);
    expect(() => as(bob, () => BankingApi.balanceOf(annAcct))).toThrow(/accounts-not-yours/);
    expect(() => asNobody(() => BankingApi.balanceOf(annAcct))).toThrow(/accounts-not-yours/);
  });

  it("an institution's balance reads for anyone — the treasury, a house", async () => {
    const { account } = await shop();
    const treasury = await BankingApi.treasuryAccountId(BankingApi.compactCurrency());
    expect(() => as(bob, () => BankingApi.balanceOf(treasury))).not.toThrow();
    expect(as(bob, () => BankingApi.balanceOf(account)).minor).toBeGreaterThanOrEqual(0);
  });
});

describe("contracts and instruments (D6)", () => {
  /** Ann's Arrival Note — a contract whose issuer is Ann and whose holder is the Treasury. */
  async function annsNote(): Promise<string> {
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => {
        const coin = new Coin();
        coin.currency = "zorkmid";
        coin.denomination = 1;
        return coin;
      }, path)) as unknown as typeof StuffApi.clone);
    const issued = await as(ann, () => ContractApi.issueNote(ANN));
    if (!issued.ok) throw new Error(`no note: ${JSON.stringify(issued)}`);
    return issued.contractId;
  }

  it("instrumentsOf: own, the seat, the system read; another player and a stranger at the business are refused", async () => {
    await annsNote();
    await shop();
    expect((await as(ann, () => ContractApi.instrumentsOf(ANN))).length).toBe(1);
    expect((await asSystem(() => ContractApi.instrumentsOf(ANN))).length).toBe(1);
    await expect(as(bob, () => ContractApi.instrumentsOf(ANN))).rejects.toEqual(refused("accounts-not-yours"));
    // The house's paper: its proprietor reads (the seat), a stranger at it does not.
    expect(Array.isArray(await as(pia, () => ContractApi.instrumentsOf(SHOP)))).toBe(true);
    await expect(as(bob, () => ContractApi.instrumentsOf(SHOP))).rejects.toEqual(refused("accounts-not-yours"));
  });

  it("contractById and eventsFor answer the parties and the system", async () => {
    const id = await annsNote();
    expect((await as(ann, () => ContractApi.contractById(id)))?.contractId).toBe(id);
    expect((await as(ann, () => ContractApi.eventsFor(id))).length).toBeGreaterThan(0);
    await expect(as(bob, () => ContractApi.contractById(id))).rejects.toEqual(refused("accounts-not-yours"));
    await expect(as(bob, () => ContractApi.eventsFor(id))).rejects.toEqual(refused("accounts-not-yours"));
    expect((await asSystem(() => ContractApi.contractById(id)))?.contractId).toBe(id);
    // Nothing to read is a skip, whoever asks.
    expect(await as(bob, () => ContractApi.contractById("no-such-contract"))).toBeNull();
  });
});

describe("the standing logs (D6)", () => {
  beforeEach(async () => {
    const now = Date.now();
    await RenownApi.append({ subject: ANN, source: BOB, kind: "reception" });
    await ConsumerApi.append({ subject: ANN, kind: "command", realAt: now, at: 1 });
    await ProducerApi.append({ author: ANN, actor: BOB, realAt: now });
  });

  it("renown, participation and producer events: the subject and the system read; anyone else is refused", async () => {
    const reads: Array<() => Promise<readonly unknown[]>> = [
      () => RenownApi.eventsFor(ANN),
      () => ConsumerApi.eventsFor(ANN),
      () => ProducerApi.eventsFor(ANN),
    ];
    for (const read of reads) {
      expect((await as(ann, read)).length).toBe(1);
      expect((await asSystem(read)).length).toBe(1);
      await expect(as(bob, read)).rejects.toEqual(refused("standing-not-yours"));
      await expect(asNobody(read)).rejects.toEqual(refused("standing-not-yours"));
    }
  });

  it("a holder's stakes: theirs and the system's", async () => {
    expect(await as(ann, () => ConvictionApi.positionsOf(ANN))).toEqual([]);
    expect(await asSystem(() => ConvictionApi.positionsOf(ANN))).toEqual([]);
    await expect(as(bob, () => ConvictionApi.positionsOf(ANN))).rejects.toEqual(refused("standing-not-yours"));
  });

  it("who wrote a document is read with the document: a home's is its member's, a public path anyone's", async () => {
    expect(await as(ann, () => ProvenanceApi.eventsFor("/home/ann/papers/note"))).toEqual([]);
    await expect(as(bob, () => ProvenanceApi.eventsFor("/home/ann/papers/note"))).rejects.toEqual(
      refused("document-read-denied"),
    );
    expect(await as(bob, () => ProvenanceApi.eventsFor("/wiki/somewhere"))).toEqual([]);
  });
});

describe("the tally — the world weighs every holder (privacy-holes W4)", () => {
  it("runs inside another person's command, and each holder's weight is read as the system", async () => {
    await as(ann, () => ConvictionApi.hold(ANN, "consumer", "/test/bill/1", { yea: 1, nay: 0 }));
    const systems: Array<string | null> = [];
    vi.spyOn(InfluenceApi, "standingOf").mockImplementation(((subject: string) => {
      systems.push(ExecutionContextApi.actingSystem());
      return { subject, scalar: 2, band: "known" } as never;
    }) as never);
    const tally = await as(bob, () => ConvictionApi.tally("consumer", "/test/bill/1"));
    expect(tally.count).toBe(1);
    expect(systems).toEqual(["tally"]);
  });
});
