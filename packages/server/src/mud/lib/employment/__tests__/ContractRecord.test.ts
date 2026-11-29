/**
 * ContractRecord / ContractEvent — persistence round-trips through the
 * shared in-memory harness: fields survive save→find, the finders shape
 * their reads (live-by-board, active-by-claimant, oldest-first events).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { ContractRecord } from "../ContractRecord";
import { ContractEvent } from "../ContractEvent";
import { Condition } from "../Condition";
import { Template } from "../../stuff/Template";
import {
  installBankingHarness,
  teardownBankingHarness,
} from "../../banking/__tests__/banking-test-harness";

function makeRecord(overrides: Partial<ContractRecord> = {}): ContractRecord {
  const r = new ContractRecord();
  r.contractId = "gig-1";
  r.state = "open";
  r.boardPath = "/world/test/board";
  r.issuer = { kind: "player", templatePath: "/platform/agent/Avatar/issuer" };
  r.issuerAccountId = "acct-issuer";
  r.claimMode = "exclusive";
  r.clause = {
    shape: "achieve",
    condition: {
      template: "delivery",
      item: { kind: "template", path: "/obj/test/crate" },
      destinationPath: "/world/test/bar",
    },
  };
  r.rewardMinor = 25;
  r.postedAt = 100;
  Object.assign(r, overrides);
  return r;
}

describe("ContractRecord round-trip + finders", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  it("round-trips the full record shape", async () => {
    await makeRecord().save();
    const found = await ContractRecord.findByContractId("gig-1");
    expect(found?.issuer).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/issuer",
    });
    expect(found?.clause?.condition.destinationPath).toBe("/world/test/bar");
    expect(found?.rewardMinor).toBe(25);
    expect(await ContractRecord.findByContractId("gig-nope")).toBeNull();
  });

  it("findLiveByBoard returns open+claimed on this board, oldest-first", async () => {
    await makeRecord({ contractId: "a", postedAt: 300 }).save();
    await makeRecord({
      contractId: "b",
      postedAt: 100,
      state: "claimed",
      claimant: "/platform/agent/Avatar/courier",
    }).save();
    await makeRecord({ contractId: "c", state: "settled" }).save();
    await makeRecord({
      contractId: "d",
      boardPath: "/world/other/board",
    }).save();
    const live = await ContractRecord.findLiveByBoard("/world/test/board");
    expect(live.map((r) => r.contractId)).toEqual(["b", "a"]);
  });

  it("findActiveByClaimant resolves the single-active-claim read", async () => {
    await makeRecord({
      contractId: "held",
      state: "claimed",
      claimant: "/platform/agent/Avatar/courier",
    }).save();
    await makeRecord({ contractId: "other" }).save();
    const active = await ContractRecord.findActiveByClaimant(
      "/platform/agent/Avatar/courier",
    );
    expect(active.map((r) => r.contractId)).toEqual(["held"]);
  });

  it("⭐ findSettledBy counts FINISHED work, and nothing else", async () => {
    // The labor market's entry criterion (trades-and-labor D13): a house
    // that asks for two completed gigs is asking for something a newcomer
    // can go and do this afternoon off the nearest board.
    const WHO = "/platform/agent/Avatar/hand";
    await makeRecord({
      contractId: "done-1",
      state: "settled",
      settledBy: WHO,
    }).save();
    await makeRecord({
      contractId: "done-2",
      state: "settled",
      settledBy: WHO,
    }).save();
    // ⚠ None of these count: work in flight, work that broke, work
    // somebody else finished, and a loan that is not a gig at all.
    await makeRecord({ contractId: "in-flight", state: "claimed", claimant: WHO }).save();
    await makeRecord({ contractId: "broke", state: "breached", settledBy: WHO }).save();
    await makeRecord({
      contractId: "someone-else",
      state: "settled",
      settledBy: "/platform/agent/Avatar/other",
    }).save();
    await makeRecord({ contractId: "a-loan", kind: "loan", state: "settled", settledBy: WHO }).save();

    const mine = await ContractRecord.findSettledBy(WHO);
    expect(mine.map((r) => r.contractId).sort()).toEqual(["done-1", "done-2"]);
    // An empty key asks nothing and gets nothing — never everybody's work.
    expect(await ContractRecord.findSettledBy("")).toEqual([]);
  });

  it("ContractEvent chain reads oldest-first", async () => {
    for (const [event, at] of [
      ["claimed", 200],
      ["posted", 100],
      ["settled", 300],
    ] as const) {
      const e = new ContractEvent();
      e.contractId = "gig-1";
      e.event = event;
      e.at = at;
      await e.save();
    }
    const chain = await ContractEvent.findByContractId("gig-1");
    expect(chain.map((e) => e.event)).toEqual([
      "posted",
      "claimed",
      "settled",
    ]);
  });
});

/* ─────────── the watch reconcile's storage (no verb) ─────────── */

describe("⭐⭐ watch accrual — presence, not a verb", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  function watchGig(over: Partial<ContractRecord> = {}): ContractRecord {
    return makeRecord({
      contractId: "gig-watch",
      state: "claimed",
      claimant: "/platform/agent/Avatar/guard",
      clause: {
        shape: "achieve",
        condition: {
          template: "watch",
          item: { kind: "template", path: "/obj/test/nothing" },
          destinationPath: "/world/test/pithead",
          gameHours: 4,
        },
      },
      ...over,
    });
  }

  it("⭐ both watch fields round-trip", async () => {
    const r = watchGig({ watchedSec: 7_200, watchSeenSec: 99_000 });
    await r.save();
    const back = await ContractRecord.findByContractId("gig-watch");
    expect(back?.watchedSec).toBe(7_200);
    expect(back?.watchSeenSec).toBe(99_000);
  });

  it("⚠ a fresh claim carries NO high-water mark", async () => {
    // The first-touch rule lives on this default. If an unstamped record
    // read as `seen: 0` meaning "seen at the dawn of the world", the
    // first sweep would pay a claimant for the entire age of the game.
    const r = watchGig();
    expect(r.watchSeenSec).toBe(0);
    await r.save();
    expect((await ContractRecord.findByContractId("gig-watch"))?.watchSeenSec).toBe(0);
  });

  it("⭐ findAllClaimed is claimant-agnostic — a sweep asks nobody's question", async () => {
    await watchGig().save();
    await watchGig({ contractId: "gig-b", claimant: "/platform/agent/Avatar/other" }).save();
    await makeRecord({ contractId: "gig-open", state: "open" }).save();
    const claimed = await ContractRecord.findAllClaimed();
    expect(claimed.map((r) => r.contractId).sort()).toEqual(["gig-b", "gig-watch"]);
  });

  it("the clause holds once the hours are stood, and not before", async () => {
    const r = watchGig({ watchedSec: 3 * 3600 });
    const c = r.clause!.condition;
    expect(new Condition(c).watchHolds(r.watchedSec)).toBe(false);
    r.watchedSec = 4 * 3600;
    expect(new Condition(c).watchHolds(r.watchedSec)).toBe(true);
  });
});


describe("ContractRecord.actPhrase — the gig's act, the board's and the front page's words (front-page-sources S12)", () => {
  const condition = (c: Record<string, unknown>) =>
    makeRecord({ clause: { shape: "achieve", condition: c } } as unknown as Partial<ContractRecord>);

  it("⭐ the phrases `job` has always printed, with no reward and no poster", () => {
    expect(makeRecord().actPhrase()).toBe("deliver crate to bar");
    expect(
      condition({ template: "delivery", item: { kind: "chattel", chattelId: "abcdef123456" }, destinationPath: "/world/test/bar" }).actPhrase(),
    ).toBe("deliver a marked item (abcdef…) to bar");
    expect(
      condition({ template: "watch", item: { kind: "template", path: "/world/test/gate" }, destinationPath: "/world/test/gate", gameHours: 4 }).actPhrase(),
    ).toBe("watch gate");
    expect(
      condition({ template: "clean", item: { kind: "template", path: "/world/test/hall" }, destinationPath: "/world/test/hall" }).actPhrase(),
    ).toBe("clean hall");
    expect(
      condition({ template: "clean", item: { kind: "template", path: "/obj/test/pot" }, destinationPath: "/world/test/hall" }).actPhrase(),
    ).toBe("clean pot at hall");
    expect(makeRecord({ clause: null }).actPhrase()).toBe("deliver somewhere to somewhere");
  });
});

describe("ContractRecord.namedActPhrase — the rows' own names, or nothing (front-page-sources D26c)", () => {
  const condition = (c: Record<string, unknown>) =>
    makeRecord({ clause: { shape: "achieve", condition: c } } as unknown as Partial<ContractRecord>);
  const rows: Record<string, Record<string, unknown>> = {
    "/trade/sugar/thing/raw-sugar-block": { shortDescription: "block of raw sugar", register: "indefinite" },
    "/trade/haulage/thing/receiving-bench": { shortDescription: "receiving bench", register: "definite" },
    "/world/test/hall": { shortDescription: "great hall", register: "definite" },
    "/world/test/plaza": { shortDescription: "Plaza Mayor", register: "proper" },
  };

  beforeEach(() => {
    vi.spyOn(Template, "findByPath").mockImplementation((async (path: string) =>
      path in rows ? ({ path, data: rows[path] } as unknown as Template) : null) as typeof Template.findByPath);
  });
  afterEach(() => vi.restoreAllMocks());

  it("⭐ the kind's and the place's presentation names — never a key", async () => {
    expect(
      await condition({
        template: "delivery",
        item: { kind: "template", path: "/trade/sugar/thing/raw-sugar-block" },
        destinationPath: "/trade/haulage/thing/receiving-bench",
      }).namedActPhrase(),
    ).toBe("deliver a block of raw sugar to the receiving bench");
    // A one-item gig: the kind stamped at post, named as THE one.
    expect(
      await condition({
        template: "delivery",
        item: { kind: "chattel", chattelId: "ch-dpM123456", templatePath: "/trade/sugar/thing/raw-sugar-block" },
        destinationPath: "/world/test/plaza",
      }).namedActPhrase(),
    ).toBe("deliver the block of raw sugar to Plaza Mayor");
    expect(
      await condition({ template: "clean", item: { kind: "template", path: "/world/test/hall" }, destinationPath: "/world/test/hall" }).namedActPhrase(),
    ).toBe("clean the great hall");
    expect(
      await condition({ template: "watch", item: { kind: "template", path: "/world/test/hall" }, destinationPath: "/world/test/hall", gameHours: 4 }).namedActPhrase(),
    ).toBe("watch the great hall");
    expect(
      await condition({ template: "supply", item: { kind: "category", category: "spirit-bottle", unit: "count" }, destinationPath: "/world/test/hall", count: 6 }).namedActPhrase(),
    ).toBe("deliver spirit bottle to the great hall");
  });

  it("null when any word is missing — an unnamed row, an unstamped one-item gig, a body, no clause", async () => {
    const at = { destinationPath: "/world/test/hall", template: "delivery" };
    expect(await condition({ ...at, item: { kind: "template", path: "/obj/unknown" } }).namedActPhrase()).toBeNull();
    expect(await condition({ ...at, item: { kind: "chattel", chattelId: "ch-dpM123456" } }).namedActPhrase()).toBeNull();
    expect(await condition({ ...at, item: { kind: "identity", identityPath: "/platform/agent/Avatar/x" } }).namedActPhrase()).toBeNull();
    expect(
      await condition({ template: "delivery", item: { kind: "template", path: "/trade/sugar/thing/raw-sugar-block" }, destinationPath: "/nowhere" }).namedActPhrase(),
    ).toBeNull();
    expect(await makeRecord({ clause: null }).namedActPhrase()).toBeNull();
  });
});
