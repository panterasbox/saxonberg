/**
 * ⭐⭐ The conservation property test (money-sweep D10) — the object-layer
 * proof that value moves only by a declared mint or drain.
 *
 * Seeded sequences of operations from {@link OPERATIONS} run against the
 * real ledger (over the in-memory store), sequentially and as racing
 * batches. After every step the value in the world is computed
 * **independently of the audit** — by replaying the ledger's own rows, never
 * through `fullReconcile` — and checked against what the operations
 * declared. Every wave of the money sweep adds its rows to the table: W0's
 * skeleton (transfer, mint, drain, first touch, and the racing pairs the
 * ordering of postings answers, D1) and W1's coin (issue cash, pay in coin
 * across the bridge and hand to hand, give part of a purse — one coin at
 * the ledger's unit, D5). Coin in the world counts toward value beside the
 * replayed balances.
 *
 * ⚠ The completeness guard runs in WARN mode until W8: a `BankingApi`
 * static in neither the operations table nor {@link READS} is listed, not
 * failed. W8 turns it into a failure.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { BankingApi } from "../../../api/banking";
import type { Charge } from "../../../api/banking";
import { AppApi } from "../../../api/app";
import { PlayerApi } from "../../../api/player";
import { AppSettingKeys } from "../../config/AppSettings";
import { ExecutionContextApi } from "../../../api/execution-context";
import { Idea } from "../../stuff/Idea";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import type { Container } from "../../spatial/Container";
import type { Stuff } from "../../stuff/Stuff";
import { StuffApi } from "../../../api/stuff";
import { MixinApi } from "../../../api/mixin";
import { ContainmentApi } from "../../../api/containment";
import Coin from "../../../platform/thing/Coin";
import { Money } from "../Money";
import { Account } from "../Account";
import { Refusal } from "../../errors";
import { Collections } from "../../../../backend/PersistenceManager";
import {
  makeStuff,
  makeStuffAtPath,
  makeStuffAtPathAsync,
  withRootContext,
} from "../../security/__tests__/test-setup";
import { CompactApi } from "../../../api/compact";
import TemplateApplier from "../../../platform/idea/TemplateApplier";
import { PersistableMixin } from "../../persistence/Persistable";
import { PersistableApi } from "../../../api/persistable";
import { Document } from "../../persistence/Document";
import { installV1QuantityMarshallers } from "../../persistence/__tests__/quantity-marshaller-test-helpers";
import {
  col,
  heldBalance,
  installBankingHarness,
  onGround,
  teardownBankingHarness,
  asModule,
  DOOR_CALLERS,
} from "./banking-test-harness";

const COIN_ROW = "/platform/thing/issued/Coin";
const DAVE = "/platform/agent/Avatar/dave";
const IFFY = "/platform/agent/Avatar/iffy";
const EMPLOYMENT = "/platform/idea/api/EmploymentLogic#EmploymentLogic";
const GROUND = "/test/bar";
/** Somebody who is not a player, and so keeps no account. */
const TOLLA = `${GROUND}/agent/tolla`;

/** A person: an acting body that can carry coin, and keeps a record of itself (W6). */
class TestOwner extends PersistableMixin(ContainerMixin(ContainableMixin(Idea))) {
  static _mixinName = "TestOwner";
}

/** What a death leaves holding the loadout (W6) — kept by nobody. */
class TestCorpse extends ContainerMixin(ContainableMixin(Idea)) {}

/** Every corpse this test has left, with what it holds. */
const morgue: TestCorpse[] = [];

/** The body acting as `path` (made on first ask; a path is a singleton). */
function actorAt(path: string): TestOwner {
  let actor = actors.get(path);
  if (!actor) {
    actor = makeStuffAtPath(() => new TestOwner(), path);
    actors.set(path, actor);
  }
  return actor;
}

const currency = (): string => BankingApi.compactCurrency();
const zm = (minor: number): Money => Money.of(minor, currency());

/** One acting body per path for the test's life (a path is a singleton). */
const actors = new Map<string, TestOwner>();

async function asActor<T>(path: string, fn: () => Promise<T>): Promise<T> {
  const actor = actorAt(path);
  return withRootContext(null, "conservation.property.test", () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  });
}

/** Σ value of the coin the two people carry, and the dead left — counted off the objects. */
function coinValue(): number {
  let total = 0;
  const holders: Container[] = [
    ...[DAVE, IFFY].map((who) => actorAt(who) as unknown as Container),
    ...(morgue as unknown as Container[]),
  ];
  for (const holder of holders) {
    for (const item of holder.getContents()) {
      if (MixinApi.isCash(item)) total += item.getValueMinor();
    }
  }
  return total;
}

/**
 * Sign `who` out (the body leaves on its record — `retire`) and back in (a
 * fresh body from that record). Returns the new body.
 */
async function signOutAndIn(who: string): Promise<TestOwner> {
  await asModule('/platform/idea/api/ResidencyLogic#ResidencyLogic', () => PersistableApi.retire(actorAt(who), { key: who }));
  return relog(who);
}

/** A fresh body for `who`, restored from its record — a login. */
async function relog(who: string): Promise<TestOwner> {
  const back = makeStuffAtPath(() => new TestOwner(), who);
  actors.set(who, back);
  await PersistableApi.materialize(back, who);
  return back;
}

/** A clone of the coin row with no domain collection behind it. */
function stubCoinClone(): void {
  vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
    makeStuffAtPath(() => new Coin(), path)) as unknown as typeof StuffApi.clone);
}

/** A small seeded generator (mulberry32) — a failing seed replays exactly. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────────────────────── the world ───────────────────────────── */

interface World {
  /** The two people's own accounts, by owner path. */
  people: Record<string, string>;
  /** Bare accounts the faucet and the drain touch. */
  bare: string[];
  /** The coffers of the ground {@link TOLLA} works on. */
  coffers: string;
  /** Fresh ids handed out by first touch. */
  fresh: number;
}

async function buildWorld(): Promise<World> {
  onGround(GROUND);
  const bank = BankingApi.defaultCustodianBank();
  const people: Record<string, string> = {};
  for (const who of [DAVE, IFFY]) {
    people[who] = await asActor(who, () => BankingApi.ensureVenueAccount(who, bank, "", currency()));
  }
  const coffers = (await BankingApi.coffersOf(GROUND))!.accountId;
  return { people, bare: ["acct-a", "acct-b"], coffers, fresh: 0 };
}

/* ─────────────────────── value, computed independently ─────────────────────── */

interface Replay {
  /** Each real account's balance, replayed from the ledger rows. */
  balances: Map<string, number>;
  /** Σ over every real account. */
  total: number;
  /** Σ mint legs − Σ drain legs, from the same rows. */
  issued: number;
}

function replayLedger(): Replay {
  const balances = new Map<string, number>();
  let issued = 0;
  for (const row of col(Collections.BankLedger).values()) {
    const from = String(row.fromAccount);
    const to = String(row.toAccount);
    const amount = Number(row.amount);
    if (Account.isSentinel(from)) issued += amount;
    else balances.set(from, (balances.get(from) ?? 0) - amount);
    if (Account.isSentinel(to)) issued -= amount;
    else balances.set(to, (balances.get(to) ?? 0) + amount);
  }
  let total = 0;
  for (const v of balances.values()) total += v;
  return { balances, total, issued };
}

/** Every invariant the ledger owes after any step, given what the steps declared. */
function assertConserved(declared: number, label: string): void {
  const replay = replayLedger();
  const coin = coinValue();
  // Value moved only by the declared mints and drains — in accounts or in coin.
  expect(replay.total + coin, `${label}: Σ balances + coin`).toBe(declared);
  expect(replay.issued + coin, `${label}: Σ issued`).toBe(declared);
  // The cache is the ledger's replay, and nothing is below the floor.
  for (const [accountId, balance] of replay.balances) {
    expect(heldBalance(accountId), `${label}: cache of ${accountId}`).toBe(balance);
    expect(balance, `${label}: ${accountId} below zero`).toBeGreaterThanOrEqual(0);
  }
  // One account row per account; one supply row for the currency, agreeing.
  const ids = [...col(Collections.BankAccounts).values()].map((r) => String(r.accountId));
  expect(new Set(ids).size, `${label}: duplicate account rows`).toBe(ids.length);
  const supply = [...col(Collections.BankSupply).values()].filter((r) => r.currency === currency());
  if (declared !== 0 || supply.length > 0) {
    expect(supply.length, `${label}: supply rows`).toBe(1);
    expect(Number(supply[0]!.minted) - Number(supply[0]!.drained), `${label}: supply row`).toBe(declared);
  }
}

/**
 * ⭐ The boot audit's own identity (money-sweep W7), read as a DRY RUN after
 * every step: it must read balanced — nothing to write off, no surplus, and
 * every record read. Independent of {@link assertConserved}'s replay: this
 * is the audit's read of the same world, with its residency and its vault
 * and circle rules. The value captures a move queued land first.
 */
async function assertAuditBalanced(label: string): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  const reports = await ExecutionContextApi.runRoot(
    null,
    "conservation.property.test",
    () => BankingApi.bootAudit({ dryRun: true }),
    { acting: { system: "boot" } },
  );
  const r = reports.find((x) => x.currency === currency());
  const why = r ? `${r.reason ?? ""} residual ${r.residual} surplus ${r.surplus}` : "no report";
  expect(r?.outcome, `${label}: the boot audit's identity (${why})`).toBe("balanced");
  // ⭐ One reckoning (alpha-money D12): the Governor's four sums agree wherever the audit does.
  const sums = await asModule(DOOR_CALLERS.supplyController, () => BankingApi.fullReconcile(currency()));
  expect(sums, `${label}: the four sums`).toMatchObject({ fullyBalanced: true, missing: 0, surplus: 0, outcome: "agrees" });
}

/* ───────────────────────────── the operations ───────────────────────────── */

/**
 * One operation: run it, return the value it DECLARES it created (+) or
 * destroyed (−). A refusal declares nothing. Each wave adds rows here.
 */
type Operation = (world: World, rand: () => number) => Promise<number>;

const amountFrom = (rand: () => number): number => 1 + Math.floor(rand() * 500);

/** Write-offs the destroy operations have asked for, this test. */
let writeOffsExpected = 0;
const shrinkageRows = (): number =>
  [...col(Collections.BankLedger).values()].filter((r) => r.category === "shrinkage").length;

/** A refusal declares nothing; anything else is a failure of the test. */
async function refusable(run: () => Promise<number>): Promise<number> {
  try {
    return await run();
  } catch (err) {
    // A split that lost its source to a racing spend while it cloned refuses
    // as the first check would have (D4's re-check), and so does a till.
    if (
      err instanceof Refusal ||
      /holds less than|balance under|changed while the split was cloned|exceeds source quantity/.test(String(err))
    ) {
      return 0;
    }
    throw err;
  }
}

const OPERATIONS: Record<string, Operation> = {
  mint: async (w, rand) => {
    const n = amountFrom(rand);
    const to = w.bare[Math.floor(rand() * w.bare.length)]!;
    await BankingApi.mint(to, zm(n), "property");
    return n;
  },
  drain: (w, rand) =>
    refusable(async () => {
      const n = amountFrom(rand);
      const from = w.bare[Math.floor(rand() * w.bare.length)]!;
      await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.drain(from, zm(n), "property"));
      return -n;
    }),
  transfer: (w, rand) =>
    refusable(async () => {
      const [from, to] = rand() < 0.5 ? [DAVE, IFFY] : [IFFY, DAVE];
      const n = amountFrom(rand);
      await asActor(from, () => BankingApi.transfer(w.people[from]!, w.people[to]!, zm(n), "property"));
      return 0;
    }),
  "first touch": async (w, rand) => {
    const n = amountFrom(rand);
    const id = `acct-fresh-${w.fresh++}`;
    w.bare.push(id);
    await BankingApi.mint(id, zm(n), "property");
    return n;
  },
  // ── W1: one coin at the ledger's unit (D5) ──
  issueCash: async (_w, rand) => {
    const n = amountFrom(rand);
    const who = rand() < 0.5 ? DAVE : IFFY;
    await BankingApi.issueCash(actorAt(who) as unknown as Stuff & Container, zm(n), "float");
    return n;
  },
  "pay in coin across the bridge": (w, rand) =>
    refusable(async () => {
      const [from, to] = rand() < 0.5 ? [DAVE, IFFY] : [IFFY, DAVE];
      const n = amountFrom(rand);
      await asActor(from, () =>
        BankingApi.settle(
          { amount: zm(n), reason: "property", presented: true, payeeAccountId: w.people[to]! },
          { kind: "cash" },
        ),
      );
      return 0;
    }),
  "pay in coin hand to hand": (w, rand) =>
    refusable(async () => {
      const [from, to] = rand() < 0.5 ? [DAVE, IFFY] : [IFFY, DAVE];
      const n = amountFrom(rand);
      await asActor(from, () =>
        BankingApi.settle(
          {
            amount: zm(n),
            reason: "property",
            presented: true,
            payeeAccountId: w.people[to]!,
            payeeContainer: actorAt(to) as unknown as Stuff & Container,
          },
          { kind: "cash" },
        ),
      );
      return 0;
    }),
  // ── W4: the leg chosen once, the tax in the sale's own posting (D3) ──
  "a sale by whichever leg clears": (w, rand) =>
    refusable(async () => {
      const [from, to] = rand() < 0.5 ? [DAVE, IFFY] : [IFFY, DAVE];
      const n = amountFrom(rand);
      await asActor(from, () =>
        BankingApi.settle(
          { amount: zm(n), reason: "property", presented: true, payeeAccountId: w.people[to]!, category: "sales", taxableMinor: n },
          { kind: "any" },
        ),
      );
      return 0;
    }),
  "give part of a purse": (_w, rand) =>
    refusable(async () => {
      const [from, to] = rand() < 0.5 ? [DAVE, IFFY] : [IFFY, DAVE];
      // A stack at zero is a conversion's, mid-flight (D4): worth nothing to give.
      const purse = (actorAt(from) as unknown as Stuff & Container)
        .getContents()
        .find((c) => MixinApi.isCash(c) && c.getQuantity() > 0);
      if (!purse || !MixinApi.isCash(purse)) return 0;
      const n = 1 + Math.floor(rand() * purse.getQuantity());
      const part = await purse.split(n);
      ContainmentApi.move(part as never, actorAt(to) as never);
      return 0;
    }),
  // ── W3: the write-off where coin dies (D4) ──
  "destroy a purse (written off)": async (_w, rand) => {
    const who = rand() < 0.5 ? DAVE : IFFY;
    const purse = (actorAt(who) as unknown as Stuff & Container)
      .getContents()
      .find((c) => MixinApi.isCash(c) && c.getQuantity() > 0);
    if (!purse || !MixinApi.isCash(purse)) return 0;
    const value = purse.getValueMinor();
    const expected = ++writeOffsExpected;
    StuffApi.destruct(purse);
    // The coin enqueues its own drain (its destruct is synchronous): wait
    // for it to land before the value is counted.
    for (let i = 0; i < 200 && shrinkageRows() < expected; i++) {
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(shrinkageRows(), "the write-off posted").toBeGreaterThanOrEqual(expected);
    return -value;
  },
  // ── W2: only the reserve makes coin (D6, D7) ──
  override: async (w, rand) => {
    const n = amountFrom(rand);
    const to = w.bare[Math.floor(rand() * w.bare.length)]!;
    await asGovernor(DOOR_CALLERS.overrideController, () => BankingApi.override(to, zm(n), "property"));
    return n;
  },
  retire: (w, rand) =>
    refusable(async () => {
      const n = amountFrom(rand);
      const from = w.bare[Math.floor(rand() * w.bare.length)]!;
      await asGovernor(DOOR_CALLERS.retireController, () => BankingApi.retire(from, zm(n), "property"));
      return -n;
    }),
  // ── W10: the window is shut for the alpha — its door refuses, mints nothing ──
  "windowAdvance (shut)": async (w, rand) => {
    const n = amountFrom(rand);
    const to = w.bare[Math.floor(rand() * w.bare.length)]!;
    await expect(
      asModule(DOOR_CALLERS.contractLogic, () => BankingApi.windowAdvance(to, zm(n), "c-property")),
    ).rejects.toThrow(/window is shut/);
    return 0;
  },
  // ── W10: the tariff indemnity is shut — the house pays nothing, says why ──
  "indemnify (shut)": async (w, rand) => {
    const [from, to] = rand() < 0.5 ? [DAVE, IFFY] : [IFFY, DAVE];
    const paid = await BankingApi.indemnify({
      houseAccountId: w.people[from]!,
      housePath: "/test/property/house",
      payeeKey: to,
      amount: zm(amountFrom(rand)),
      memo: "cover: property",
    });
    expect(paid).toEqual({ ok: false, reason: "cover-shut" });
    return 0;
  },
  windowRepay: async (w, rand) => {
    // ⭐ W5 (Q4): clamped to what the bank holds, and it SAYS what it drained
    // — read and posted in one section, so it races like any posting.
    const n = amountFrom(rand);
    const from = w.bare[Math.floor(rand() * w.bare.length)]!;
    const drained = await asModule(DOOR_CALLERS.contractLogic, () => BankingApi.windowRepay(from, zm(n), "c-property"));
    expect(drained).toBeLessThanOrEqual(n);
    return -drained;
  },
  // ── W5: supplier terms a house cannot pay are refused, never overdrawn ──
  "pay supplier terms": (w, rand) =>
    refusable(async () => {
      const [from, to] = rand() < 0.5 ? [DAVE, IFFY] : [IFFY, DAVE];
      const n = amountFrom(rand) * 4;
      await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(w.people[from]!, w.people[to]!, zm(n), "property"));
      return 0;
    }),
  // ── alpha-money D6, D7: out and straight back; paid to somebody with no account ──
  "a wage that comes straight back": async (w, rand) => {
    await BankingApi.payWage(w.coffers, TOLLA, zm(amountFrom(rand)));
    return 0;
  },
  "terms that come straight back": async (w, rand) => {
    await asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms(w.coffers, w.coffers, zm(amountFrom(rand)), "property"));
    return 0;
  },
  "a tip to somebody who keeps no account": (w, rand) =>
    refusable(async () => {
      const n = amountFrom(rand);
      await asActor(DAVE, () => BankingApi.transfer(w.people[DAVE]!, w.coffers, zm(n), "a tip", TOLLA));
      return 0;
    }),
  "a wage out of coffers to somebody with an account": (w, rand) =>
    refusable(async () => {
      await asModule(EMPLOYMENT, () => BankingApi.payWage(w.coffers, IFFY, zm(amountFrom(rand))));
      return 0;
    }),
  // ── alpha-money D9: a shift's wage, held and ended. ⭐ The hold outlives the step: it is counted while it stands. ──
  setWageAside: async (w, rand) => {
    const earnedMinor = amountFrom(rand);
    await asModule(EMPLOYMENT, () =>
      BankingApi.setWageAside({
        house: GROUND, worker: rand() < 0.5 ? DAVE : IFFY, fromAccountId: w.coffers, since: 0,
        earnedMinor, throughMinor: earnedMinor + amountFrom(rand), stands: () => true,
      }),
    );
    return 0;
  },
  payHeldWage: async (w, rand) => {
    await asModule(EMPLOYMENT, () =>
      BankingApi.payHeldWage({
        house: GROUND, worker: rand() < 0.5 ? DAVE : IFFY, restToAccountId: w.coffers, since: 0,
        earnedMinor: amountFrom(rand), coinTo: null,
      }),
    );
    return 0;
  },
  disburse: (w, rand) =>
    refusable(async () => {
      const who = rand() < 0.5 ? DAVE : IFFY;
      const n = amountFrom(rand);
      await asModule(DOOR_CALLERS.contractLogic, () =>
        BankingApi.disburse(w.people[who]!, actorAt(who) as unknown as Stuff & Container, zm(n), "arrival"),
      );
      return 0;
    }),
  "clone a coin (refused at birth)": async () => {
    await expect(makeStuffAtPathAsync(() => new Coin(), COIN_ROW)).rejects.toBeInstanceOf(Refusal);
    // The helper registers before the hook runs (a real clone unregisters
    // on the throw): take the refused blank back out of the world.
    for (const c of StuffApi.findAllByTemplatePath(COIN_ROW)) {
      if (MixinApi.isCash(c) && c.getCurrency() === "") StuffApi.destruct(c);
    }
    return 0;
  },
  "assign a purse's value (sealed)": async () => {
    for (const who of [DAVE, IFFY]) {
      const purse = (actorAt(who) as unknown as Stuff & Container).getContents().find((c) => MixinApi.isCash(c));
      if (!purse) continue;
      expect(() => {
        (purse as unknown as { quantity: number }).quantity = 1_000_000;
      }).toThrow(/sealed/);
    }
    return 0;
  },
  // ── W6: persistence and death (D8, D11) ──
  "sign out and in": async (_w, rand) => {
    await signOutAndIn(rand() < 0.5 ? DAVE : IFFY);
    return 0;
  },
  "a second restore (must throw)": async (_w, rand) => {
    const who = rand() < 0.5 ? DAVE : IFFY;
    const back = await signOutAndIn(who);
    await expect(PersistableApi.materialize(back, who)).rejects.toThrow(/already been restored/);
    return 0;
  },
  "die, relog twice dead, come back": async (_w, rand) => {
    const who = rand() < 0.5 ? DAVE : IFFY;
    const body = actorAt(who);
    // (f) the loadout goes to the corpse, (e) THEN the empty body is saved…
    const corpse = makeStuff(() => new TestCorpse());
    morgue.push(corpse);
    for (const item of (body as unknown as Stuff & Container).getContents()) {
      ContainmentApi.move(item as never, corpse as never);
    }
    await PersistableApi.capture(body, who);
    // (g) …and it reverts to that record. So does each dead relog's body.
    body.markForRevert();
    StuffApi.destruct(body);
    for (let i = 0; i < 2; i++) {
      const dead = await relog(who);
      dead.markForRevert();
      StuffApi.destruct(dead);
    }
    // `passage`: the body of record, from its record.
    await relog(who);
    return 0;
  },
  "go-live on the coin row": async () => {
    const applier = makeStuffAtPath(() => new TemplateApplier(), "/test/applier");
    for (const coin of StuffApi.findAllByTemplatePath(COIN_ROW)) {
      await applier.apply(coin, { keywords: ["coin"], quantity: 1, denomination: 100 }, { mode: "go-live" });
    }
    StuffApi.destruct(applier);
    return 0;
  },
};

/**
 * ⭐ The Governor, acting through a reserve verb (D7): the door's caller is
 * the verb's module and the acting author holds the seat (the seat is
 * stubbed to answer yes for this one principal only).
 */
function asGovernor<T>(moduleId: string, fn: () => Promise<T>): Promise<T> {
  return asModule(moduleId, () => {
    ExecutionContextApi.tagActingAuthor(GOVERNOR);
    return fn();
  });
}
const GOVERNOR = { name: "the governor" };

/**
 * The operations that run in the sequences only. Coin races since W3: a
 * split re-checks its source after its clone resolves, and a conversion
 * takes its coin in one block (D4).
 */
const SEQUENTIAL_ONLY: ReadonlySet<string> = new Set([
  // ⚠ A test artifact, not a money rule: the fixture helper leaves the
  // refused blank registered (a real clone unregisters it on the throw), and
  // its cleanup cannot tell that blank from a conversion's receiving stack
  // in the instant before it is stamped.
  "clone a coin (refused at birth)",
  // A body signing out, or dying, while its own transfer races is no game
  // state: a body that is acting is held (`signOutHold`) and a death takes
  // the body it reads. The persistence ops run in the sequences.
  "sign out and in",
  "a second restore (must throw)",
  "die, relog twice dead, come back",
]);

/** Fund the two people so a transfer has something to move. */
async function fundPeople(w: World): Promise<number> {
  await BankingApi.mint(w.people[DAVE]!, zm(1000), "property");
  await BankingApi.mint(w.people[IFFY]!, zm(1000), "property");
  return 2000;
}

/* ─────────────────────── the completeness guard ─────────────────────── */

/**
 * `BankingApi` statics that move no money (reads, lookups, and account
 * bookkeeping that posts nothing). A posting door is NEVER listed here — it
 * goes in {@link OPERATIONS}.
 */
const READS: ReadonlySet<string> = new Set([
  "compactCurrency", "money", "balanceOf", "moneySupply", "entriesFor", "latestDayOf",
  "rebuildBalance", "recomputeSupply", "rewarm", "myAccountAt", "accountsOf", "accountIdsOf",
  "primaryAccountIdOf", "corpoKeyOf", "ownerKeyOf", "bankFor", "canSettle", "settleRefusal", "quoteSettle",
  "cashOnHand", "activeCredential", "escrowBalanceOf", "wageHeld", "defaultCustodianBank", "branchOf",
  "custodianOf", "profitAndLoss", "reconcile", "fullReconcile", "priceIndex", "reserveDashboard",
  "treasuryAccountId", "coffersOf", "receivingAccountOf", "standingAccountOf", "ensureVenueAccount", "ensureCorpoTreasury", "openAccount", "linkAccount",
  "unlinkAccount", "discardScopeOverlay", "enrollCircle", "lastBootAudit",
]);

/** The doors covered so far — the operations table plus the racing pairs below. */
const COVERED: ReadonlySet<string> = new Set([
  ...Object.keys(OPERATIONS).filter((k) => !k.includes(" ")),
  "settle",
  "escrowHold",
  // Read as a dry run after every step (its write-off is boot-audit.test's).
  "bootAudit",
  "reconcilePerpetual",
  "payTerms",
  "payWage",
]);

/* ───────────────────────────────── tests ───────────────────────────────── */

describe("⭐⭐ conservation — the property (money-sweep D10)", () => {
  beforeEach(() => {
    actors.clear();
    morgue.length = 0;
    writeOffsExpected = 0;
    installBankingHarness();
    stubCoinClone();
    // ⭐ The spine stands (W6): a body signs out and back in on its record.
    installV1QuantityMarshallers();
    Document.setMarshallerResolver(() => undefined, async () => undefined);
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    // ⭐ A sales tax is set (W5): the `any` sale op carries its tax leg in the
    // sale's own posting, so the tax is inside the property too.
    const current = AppApi.setting.bind(AppApi);
    vi.spyOn(AppApi, "setting").mockImplementation((k: string) =>
      k === AppSettingKeys.bankingSalesTaxRate ? "0.1" : current(k),
    );
    // The sales tax is read at the sale's place (paths W9).
    const at = AppApi.settingAt.bind(AppApi);
    vi.spyOn(AppApi, "settingAt").mockImplementation(async (k: string, p: string) =>
      k === AppSettingKeys.bankingSalesTaxRate ? "0.1" : at(k, p),
    );
    vi.spyOn(CompactApi, "holdsOffice").mockImplementation(async (who) => who === (GOVERNOR as never));
  });
  afterEach(async () => {
    // The value captures a move queued (W6) land before the store goes.
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
    vi.restoreAllMocks();
    teardownBankingHarness();
    StuffApi.clearAll();
  });

  for (const seed of [1, 7, 42, 1337, 9001]) {
    it(`seed ${seed}: a sequence of operations moves value only by what it declares`, async () => {
      const rand = seeded(seed);
      const world = await buildWorld();
      let declared = await fundPeople(world);
      assertConserved(declared, "funded");
      const names = Object.keys(OPERATIONS);
      for (let step = 0; step < 60; step++) {
        const name = names[Math.floor(rand() * names.length)]!;
        declared += await OPERATIONS[name]!(world, rand);
        assertConserved(declared, `seed ${seed} step ${step} (${name})`);
        await assertAuditBalanced(`seed ${seed} step ${step} (${name})`);
      }
      // A positive control: the sequence really moved money between people.
      const transfers = [...col(Collections.BankLedger).values()].filter((r) => r.kind === "transfer");
      expect(transfers.length).toBeGreaterThan(0);
    });

    it(`seed ${seed}: racing batches of operations conserve just the same`, async () => {
      const rand = seeded(seed);
      const world = await buildWorld();
      let declared = await fundPeople(world);
      const names = Object.keys(OPERATIONS).filter((n) => !SEQUENTIAL_ONLY.has(n));
      for (let batch = 0; batch < 6; batch++) {
        const ops = Array.from({ length: 8 }, () => names[Math.floor(rand() * names.length)]!);
        const results = await Promise.all(ops.map((name) => OPERATIONS[name]!(world, rand)));
        declared += results.reduce((a, b) => a + b, 0);
        assertConserved(declared, `seed ${seed} batch ${batch} (${ops.join(", ")})`);
        await assertAuditBalanced(`seed ${seed} batch ${batch} (${ops.join(", ")})`);
      }
    });
  }

  it("the completeness guard (WARN until W8): every BankingApi static is an operation or a read", () => {
    const statics = Object.getOwnPropertyNames(BankingApi).filter(
      (name) => !["length", "name", "prototype"].includes(name) &&
        Object.getOwnPropertyDescriptor(BankingApi, name)?.value instanceof Function,
    );
    expect(statics.length).toBeGreaterThan(0);
    const uncovered = statics.filter((s) => !COVERED.has(s) && !READS.has(s)).sort();
    if (uncovered.length > 0) {
      console.warn(
        `conservation.property: ${uncovered.length} BankingApi door(s) not yet in the ` +
          `operations table (fails from W8): ${uncovered.join(", ")}`,
      );
    }
  });
});

describe("⭐⭐ the order of postings (money-sweep D1) — racing pairs", () => {
  beforeEach(() => installBankingHarness());
  afterEach(() => teardownBankingHarness());

  it("⭐ #209: 25 concurrent first-touch mints leave one supply row, one account row each, cache = replay", async () => {
    const houses = Array.from({ length: 25 }, (_, i) => `acct-house-${i}`);
    // And five first touches of ONE account at once — the find-or-create
    // that used to make a row per racer.
    const shared = Array.from({ length: 5 }, () => "acct-shared");
    await Promise.all([...houses, ...shared].map((id) => BankingApi.mint(id, zm(100), "opening")));
    const accountRows = [...col(Collections.BankAccounts).values()].map((r) => String(r.accountId));
    for (const id of [...houses, "acct-shared"]) {
      expect(accountRows.filter((a) => a === id), id).toHaveLength(1);
    }
    expect(heldBalance("acct-shared")).toBe(500);
    assertConserved(3000, "#209");
  });

  it("⭐ two whole-balance spends from one account: one posts, one refuses insufficient-funds", async () => {
    await BankingApi.mint("acct-shop", zm(1000), "harness");
    const [first, second] = await Promise.allSettled([
      asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms("acct-shop", "acct-supplier", zm(1000), "terms")),
      asModule(DOOR_CALLERS.powerLedger, () => BankingApi.payTerms("acct-shop", "acct-other", zm(1000), "terms")),
    ]);
    const outcomes = [first!, second!];
    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    const refused = outcomes.find((o) => o.status === "rejected") as PromiseRejectedResult;
    expect(refused.reason).toBeInstanceOf(Refusal);
    expect((refused.reason as Refusal).reason).toBe("insufficient-funds");
    expect(heldBalance("acct-shop")).toBe(0);
    assertConserved(1000, "whole-balance spends");
  });

  it("two escrow holds that the issuer can cover only once: one holds, one refuses, one escrow row", async () => {
    await BankingApi.mint("acct-issuer", zm(600), "harness");
    const results = await Promise.all([
      BankingApi.escrowHold("acct-issuer", "c-1", zm(400)),
      BankingApi.escrowHold("acct-issuer", "c-1", zm(400)),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.reason === "insufficient-funds")).toHaveLength(1);
    const escrowId = Account.escrowAccountFor("c-1");
    const rows = [...col(Collections.BankAccounts).values()].filter((r) => r.accountId === escrowId);
    expect(rows).toHaveLength(1);
    assertConserved(600, "escrow holds");
  });

  it("two treasury touches at once buy the perpetual's shortfall once", async () => {
    const current = AppApi.setting.bind(AppApi);
    vi.spyOn(AppApi, "setting").mockImplementation((k: string) =>
      k === AppSettingKeys.reserveMoneyPerActiveMember ? "10" : current(k),
    );
    vi.spyOn(PlayerApi, "activeMemberCount").mockResolvedValue(3);
    const [a, b] = await Promise.all([
      BankingApi.reconcilePerpetual(currency()),
      BankingApi.reconcilePerpetual(currency()),
    ]);
    expect(a!.minted + b!.minted).toBe(a!.target);
    expect(BankingApi.moneySupply(currency()).minor).toBe(a!.target);
    assertConserved(a!.target, "perpetual");
  });
});

describe("⭐⭐ state flips before money (money-sweep D3) — racing pairs", () => {
  beforeEach(() => {
    actors.clear();
    installBankingHarness();
    stubCoinClone();
    const current = AppApi.setting.bind(AppApi);
    vi.spyOn(AppApi, "setting").mockImplementation((k: string) =>
      k === AppSettingKeys.bankingSalesTaxRate ? "0.1" : current(k),
    );
    // The sales tax is read at the sale's place (paths W9).
    const at = AppApi.settingAt.bind(AppApi);
    vi.spyOn(AppApi, "settingAt").mockImplementation(async (k: string, p: string) =>
      k === AppSettingKeys.bankingSalesTaxRate ? "0.1" : at(k, p),
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
    StuffApi.clearAll();
  });

  it("⭐ two taxed sales racing for one purse: one posts — sale and tax in ONE transaction — the other moves nothing", async () => {
    const world = await buildWorld();
    await BankingApi.issueCash(actorAt(DAVE) as unknown as Stuff & Container, zm(300), "float");
    const sale = (): Charge => ({
      amount: zm(200), reason: "property", presented: true, payeeAccountId: world.people[IFFY]!, category: "sales", taxableMinor: 200,
    });
    const outcomes = await Promise.allSettled([
      asActor(DAVE, () => BankingApi.settle(sale(), { kind: "any" })),
      asActor(DAVE, () => BankingApi.settle(sale(), { kind: "any" })),
    ]);
    const paid = outcomes.filter((o) => o.status === "fulfilled") as PromiseFulfilledResult<{ txId?: string }>[];
    expect(paid).toHaveLength(1);
    const lost = outcomes.find((o) => o.status === "rejected") as PromiseRejectedResult;
    expect((lost.reason as Refusal).reason).toBe("insufficient-coin");
    const rows = [...col(Collections.BankLedger).values()].filter((r) => r.txId === paid[0]!.value.txId);
    expect(rows.filter((r) => r.category === "tax")).toHaveLength(1);
    expect(rows.filter((r) => r.category === "tax")[0]!.amount).toBe(20);
    expect(new Set([...col(Collections.BankLedger).values()].filter((r) => r.category === "tax").map((r) => r.txId)).size).toBe(1);
    assertConserved(300, "taxed sales");
  });

  it("two releases of one held stake: one posts, the other refuses — escrow never below zero", async () => {
    await BankingApi.mint("acct-issuer", zm(400), "harness");
    await BankingApi.escrowHold("acct-issuer", "c-2", zm(400));
    const results = await Promise.allSettled([
      BankingApi.escrowRelease("c-2", "acct-payee", zm(400)),
      BankingApi.escrowRelease("c-2", "acct-payee", zm(400)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(BankingApi.escrowBalanceOf("c-2").minor).toBe(0);
    assertConserved(400, "escrow releases");
  });
});

describe("⭐ one coin at the ledger's unit (money-sweep D5)", () => {
  beforeEach(() => {
    actors.clear();
    writeOffsExpected = 0;
    installBankingHarness();
    stubCoinClone();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
    StuffApi.clearAll();
  });

  const purseOf = (who: string): Stuff | undefined =>
    (actorAt(who) as unknown as Stuff & Container).getContents().find((c) => MixinApi.isCash(c));

  it("a ⊙20.00 purse pays ⊙2.00 exactly and reads ⊙18.00", async () => {
    const world = await buildWorld();
    await BankingApi.issueCash(actorAt(DAVE) as unknown as Stuff & Container, zm(2000), "float");
    expect(purseOf(DAVE)!.getPresentation()).toBe("a purse of coin (⊙20.00)");
    await asActor(DAVE, () =>
      BankingApi.settle(
        { amount: zm(200), reason: "coffee", presented: true, payeeAccountId: world.people[IFFY]! },
        { kind: "cash" },
      ),
    );
    expect(purseOf(DAVE)!.getPresentation()).toBe("a purse of coin (⊙18.00)");
    expect(heldBalance(world.people[IFFY]!)).toBe(200);
    assertConserved(2000, "⊙2.00 coffee");
  });

  it("a fare priced in hundredths is paid exactly in coin", async () => {
    const world = await buildWorld();
    await BankingApi.issueCash(actorAt(DAVE) as unknown as Stuff & Container, zm(500), "float");
    await asActor(DAVE, () =>
      BankingApi.settle(
        { amount: zm(237), reason: "fare", presented: true, payeeAccountId: world.people[IFFY]! },
        { kind: "cash" },
      ),
    );
    expect(heldBalance(world.people[IFFY]!)).toBe(237);
    expect((await asActor(DAVE, async () => BankingApi.cashOnHand(actorAt(DAVE) as unknown as Stuff))).minor).toBe(263);
    assertConserved(500, "⊙2.37 fare");
  });
});
