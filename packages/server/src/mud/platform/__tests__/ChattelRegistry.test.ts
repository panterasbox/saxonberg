/**
 * ChattelRegistry / ChattelApi — the movable-good possession core (the
 * parcel-title twin, one cardinality down). Proves the P0 acceptance
 * criteria **independent of the shop**:
 *
 *   - `ownerOf(item) = stamp ?? parcel-extent ?? authorOf` — three rungs,
 *     total. A stamp overrides; an unstamped good under a parcel extent is
 *     the parcel owner's (D5 — a landlord owns the fixtures in a unit they
 *     let); outside any extent it resolves to its author, unchanged; a
 *     stamped-then-`transfer`ed good re-resolves.
 *   - ownership survives a **container move** and a **persistence
 *     round-trip** (capture → clone → materialize restores the `_chattelId`
 *     and `ownerOf` still resolves).
 *   - `chattel_events` records a `mint` then a `transfer` row.
 *   - a fungible STACK (`Stackable`, quantity > 1) is **refused**
 *     (owned-by-possession) — but a LOT OF ONE can be titled, which is
 *     what lets a good whose fungibility is load-bearing be sold.
 *   - GC on destruct releases the current-state row + appends a terminal
 *     `released` event; a fresh clone is unaffected.
 *
 * Harness: a generic multi-collection in-memory `PersistenceManager` (the
 * `ParcelRegistry` test shape) over the real `ChattelRecord` /
 * `ChattelEvent` / `PersistedRecord` documents, the registry stood up via
 * `makeStuffAtPath`, and `StuffApi.clone` mocked to fresh fixtures (the
 * persistence-spine stand-in).
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import ChattelRegistry from "../idea/registry/ChattelRegistry";
import Good from "../../lib/stuff/Good";
import { ChattelApi } from "../../api/chattel";
import { ParcelApi } from "../../api/parcel";
import { StuffApi } from "../../api/stuff";
import { MixinApi } from "../../api/mixin";
import { ContainmentApi } from "../../api/containment";
import { PersistableApi } from "../../api/persistable";
import { PersistableMixin } from "../../lib/persistence/Persistable";
import { ContainerMixin } from "../../lib/spatial/Container";
import { EstateMixin } from "../../lib/chattel/Estate";
import { Idea } from "../../lib/stuff/Idea";
import TemplateApplier from "../idea/TemplateApplier";
import { ChattelEvent } from "../../lib/chattel/ChattelEvent";
import { TestHarnessApi } from "../../api/test-harness";
import { Document } from "../../lib/persistence/Document";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { ChattelRecord } from "../../lib/chattel/ChattelRecord";
import { PersistApi } from "../../api/persist";
import { asModule, makeStuffAtPath, withRootContext } from "../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import type { Stuff } from "../../lib/stuff/Stuff";
import type { Container } from "../../lib/spatial/Container";
import type { Containable } from "../../lib/spatial/Containable";
import type { FieldMeta } from "../../lib/mixin";
import type { Chattel } from '../../lib/chattel/Chattel';

/* ─────────────────────────── fixtures ─────────────────────────── */

const TORCH_PATH = "/obj/test/Torch";

/** A plain movable good — Chattel identity rides in via `Thing`. */
class Torch extends Good {}

/** A persistable container host (an Avatar / chest stand-in). */
class Vault extends PersistableMixin(
  ContainerMixin(Idea),
) {
  static fieldMeta: FieldMeta = {};
}

/** An OWNER: the same, plus the estate a stamped good persists into (D1). */
class EstateHolder extends PersistableMixin(
  EstateMixin(ContainerMixin(Idea)),
) {
  static fieldMeta: FieldMeta = {};
}

/* ─────────────────────────── PM mock ─────────────────────────── */

interface Doc extends Record<string, unknown> {
  _id?: string;
}

let store: Map<string, Doc[]>;
let idCounter = 0;

function col(collection: string): Doc[] {
  let arr = store.get(collection);
  if (!arr) {
    arr = [];
    store.set(collection, arr);
  }
  return arr;
}

function installStore(): void {
  store = new Map();
  idCounter = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    if (doc._id) {
      const idx = arr.findIndex((d) => d._id === doc._id);
      if (idx >= 0) arr[idx] = { ...doc };
      else arr.push({ ...doc });
      return doc._id;
    }
    const id = String(++idCounter);
    arr.push({ ...doc, _id: id });
    return id;
  });
  const findById = vi.fn(
    async (collection: string, id: string) =>
      col(collection).find((d) => d._id === id) ?? null,
  );
  const del = vi.fn(async (collection: string, id: string) => {
    const arr = col(collection);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr.splice(idx, 1);
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>) => {
      const arr = col(collection);
      const keys = Object.keys(query);
      if (keys.length === 0) return arr.slice();
      return arr.filter((d) =>
        keys.every((k) => {
          const stored = d[k];
          const wanted = query[k];
          if (Array.isArray(stored)) return stored.includes(wanted);
          return stored === wanted;
        }),
      );
    },
  );
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save,
    find,
    findById,
    delete: del,
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  // Thing composes WetMixin's marshalled Quantity gauge — register the
  // v1 quantity marshallers so the round-trip's restore can resolve it.
  installV1QuantityMarshallers();
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

async function boot(): Promise<void> {
  const reg = makeStuffAtPath(
    () => new ChattelRegistry(),
    "/platform/idea/registry/ChattelRegistry",
  );
  await reg.onCreate();
  makeStuffAtPath(
    () => new TemplateApplier(),
    TemplateApplier.templatePath,
  );
  // Item reconstitution → fresh Torch fixtures (the gated clone stand-in).
  vi.spyOn(StuffApi, "clone").mockImplementation(
    ((path: string) =>
      Promise.resolve(
        makeStuffAtPath(() => new Torch(), path),
      )) as unknown as typeof StuffApi.clone,
  );
}

function makeTorch(): Torch {
  return makeStuffAtPath(() => new Torch(), TORCH_PATH);
}

function makeOwner(id: string): Stuff {
  // A minimal owner principal — only its templatePath is read.
  return makeStuffAtPath(() => new Idea(), `/platform/agent/Avatar/${id}`);
}

beforeEach(async () => {
  StuffApi.clearAll();
  installStore();
  await boot();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/* ─────────────────────────── tests ─────────────────────────── */

describe("chattel possession core", () => {
  it("stamp establishes ownership; ownerOf resolves to the stamp", async () => {
    const torch = makeTorch();
    const alice = makeOwner("alice");

    const result = await torch.stampChattel(alice);
    expect(result.ok).toBe(true);
    expect(torch.getChattelId()).not.toBe("");

    const owner = await torch.chattelOwner();
    expect(owner).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });
  });

  it("transfer re-stamps; ownerOf follows the new owner", async () => {
    const torch = makeTorch();
    const alice = makeOwner("alice");
    const bob = makeOwner("bob");

    await torch.stampChattel(alice);
    const before = await torch.chattelOwner();
    expect(before).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });

    await torch.transferChattel(bob, { kind: "unrequited" });
    const after = await torch.chattelOwner();
    expect(after).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/bob" });

    // chattel_events records a mint then a transfer row (append-only).
    const events = await ChattelEvent.findByChattelId(torch.getChattelId());
    expect(events.map((e) => e.event)).toEqual(["mint", "transfer"]);
    expect(events[1]?.from).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });
    expect(events[1]?.to).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/bob" });
  });

  it("⭐ handed over, a good's title follows it — unless lent, or not the giver's (tropes D7)", async () => {
    const alice = makeOwner("alice");
    const bob = makeOwner("bob");
    const gift = makeTorch();
    await gift.stampChattel(alice);
    expect(await TestHarnessApi.actAs(alice, () => gift.handedOver(alice, bob))).toBe(true);
    expect(await gift.chattelOwner()).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/bob" });
    const events = await ChattelEvent.findByChattelId(gift.getChattelId());
    expect(events[events.length - 1]?.basis).toBe("unrequited");

    const loan = makeStuffAtPath(() => new Torch(), "/test/loan");
    await loan.stampChattel(alice);
    expect(await TestHarnessApi.actAs(alice, () => loan.handedOver(alice, bob, { lend: true }))).toBe(false);
    expect(await loan.chattelOwner()).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });

    // Bob carries Alice's torch: handing it on only changes hands.
    expect(await TestHarnessApi.actAs(bob, () => loan.handedOver(bob, makeOwner("cy")))).toBe(false);
    expect(await loan.chattelOwner()).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });
  });

  it("⭐ a transfer states its basis — a sale carries its money leg, a gift says so (tropes D7)", async () => {
    const torch = makeTorch();
    const alice = makeOwner("alice");
    await torch.stampChattel(alice);
    await torch.transferChattel(makeOwner("bob"), { kind: "sale", txId: "tx-1" });
    await torch.transferChattel(makeOwner("cy"), { kind: "unrequited" });
    const events = await ChattelEvent.findByChattelId(torch.getChattelId());
    expect(events.map((e) => [e.event, e.basis, e.txId])).toEqual([
      ["mint", "", ""],
      ["transfer", "sale", "tx-1"],
      ["transfer", "unrequited", ""],
    ]);
  });

  it("⭐ a stamp and a transfer write the title in one keyed write — no read of the row (db-performance H4)", async () => {
    const torch = makeTorch();
    // The production read path (the test's fake builds its saveMany on its own find).
    const find = vi.spyOn(PersistApi, "find");
    await torch.stampChattel(makeOwner("alice"));
    await torch.transferChattel(makeOwner("bob"), { kind: "unrequited" });
    expect(find.mock.calls.filter(([c]) => c === "chattel")).toHaveLength(0);
    const rows = await ChattelRecord.find<ChattelRecord>({ chattelId: torch.getChattelId() });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.owner).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/bob" });
  });

  /**
   * ⭐ The size-and-carrying drive (run 12, step 21's second restart): the
   * steading mule's restore re-minted its tack INTO it, and "the hands it
   * lands in" titled the saddle to the mule as a player. A beast keeps no
   * estate, so its own capture skipped the good as somebody else's, and
   * nobody's record carried it — the second restart lost the tack. A fresh
   * good is titled to the body it lands in only when that body keeps an
   * estate (a person whose own record carries their goods).
   */
  it("⭐ a fresh good landing on an agent with no estate stays untitled; on an estate holder it is theirs", async () => {
    const settle = async (): Promise<void> => {
      for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
    };
    const beast = makeStuffAtPath(() => new Vault(), "/test/agent/mule");
    vi.spyOn(beast, "isAgent").mockReturnValue(true);
    const saddle = makeTorch();
    ContainmentApi.move(saddle as unknown as Stuff & Containable, beast as unknown as Stuff & Container);
    await settle();
    expect(saddle.getChattelId(), "the mule is titled nothing").toBe("");

    const person = makeStuffAtPath(() => new EstateHolder(), "/platform/agent/Avatar/carol");
    vi.spyOn(person, "isAgent").mockReturnValue(true);
    const cup = makeTorch();
    ContainmentApi.move(cup as unknown as Stuff & Containable, person as unknown as Stuff & Container);
    await settle();
    expect(await cup.chattelOwner()).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/carol" });
  });

  it("ownership is unchanged by a container move (custody ≠ ownership)", async () => {
    const torch = makeTorch();
    const alice = makeOwner("alice");
    const box = makeStuffAtPath(() => new Vault(), "/obj/test/box");

    await torch.stampChattel(alice);
    ContainmentApi.move(
      torch as unknown as Stuff & Containable,
      box as unknown as Stuff & Container,
    );

    const owner = await torch.chattelOwner();
    expect(owner).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });
  });

  it("an unstamped good resolves to its author (stamp ?? authorOf)", async () => {
    const torch = makeTorch();
    // Seed the authorship ledger for the torch's template path.
    col("authoring_events").push({
      _id: "ae1",
      path: TORCH_PATH,
      author: "/platform/agent/Avatar/carol",
      kind: "save",
      at: 100,
      realAt: 100,
    });

    expect(torch.getChattelId()).toBe("");
    const owner = await torch.chattelOwner();
    expect(owner).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/carol" });
  });

  // ── rung 2: the parcel extent (D5) ──────────────────────────────────
  //
  // `ownerOf` is three rungs and total: `stamp ?? parcel-extent ??
  // authorOf`. The rung is inserted ABOVE the author fallback so that a
  // good outside any extent resolves exactly as it did before it existed
  // (the test above is that regression, and it passes unchanged because
  // `coveringParcelOf` returns null with no covering parcel).
  //
  // `coveringParcelOf` is the seam here, NOT `ParcelApi.ownerOf` — the
  // latter also answers the self-home rung, so building the rung on it
  // would retitle every authored good in somebody's home. That is exactly
  // what this pair of tests pins.

  it("rung 2: an unstamped good under a parcel extent is the parcel owner's", async () => {
    const torch = makeTorch();
    col("authoring_events").push({
      _id: "ae2",
      path: TORCH_PATH,
      author: "/platform/agent/Avatar/carol",
      kind: "save",
      at: 100,
      realAt: 100,
    });
    vi.spyOn(ParcelApi, "coveringParcelOf").mockResolvedValue({
      getOwner: () => ({ kind: "player", templatePath: "/platform/agent/Avatar/landlord" }),
    } as unknown as Awaited<ReturnType<typeof ParcelApi.coveringParcelOf>>);

    // The landlord, NOT carol the author — a tenancy needs a landlord who
    // is a person in the fiction, and the parcel is exactly that person.
    expect(await torch.chattelOwner()).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/landlord",
    });
  });

  it("rung 2 resolves a GROUP-held parcel — the read-side widening", async () => {
    const torch = makeTorch();
    vi.spyOn(ParcelApi, "coveringParcelOf").mockResolvedValue({
      getOwner: () => ({ kind: "group", path: "/test/groups/commons" }),
    } as unknown as Awaited<ReturnType<typeof ParcelApi.coveringParcelOf>>);

    // `ChattelOwner`'s group arm exists only so a group-held parcel is
    // expressible as a RESOLVED answer. Nothing stamps it: the `chattel`
    // collection stays empty here, so the persisted schema is untouched.
    expect(await torch.chattelOwner()).toEqual({
      kind: "group",
      path: "/test/groups/commons",
    });
    expect(col("chattel").length).toBe(0);
  });

  it("rung 1 still wins over rung 2 — a stamp beats the extent", async () => {
    const torch = makeTorch();
    const alice = makeOwner("alice");
    await torch.stampChattel(alice);
    vi.spyOn(ParcelApi, "coveringParcelOf").mockResolvedValue({
      getOwner: () => ({ kind: "player", templatePath: "/platform/agent/Avatar/landlord" }),
    } as unknown as Awaited<ReturnType<typeof ParcelApi.coveringParcelOf>>);

    // Only an explicit stamp transfers a fixture. A good that has changed
    // hands inside a let unit stays the holder's.
    expect(await torch.chattelOwner()).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/alice",
    });
  });

  it("refuses a fungible stack — owned by possession, never stamped", async () => {
    const stack = makeTorch();
    const alice = makeOwner("alice");
    vi.spyOn(MixinApi, "isStackable").mockImplementation((o) => o === stack);
    (stack as unknown as { getQuantity(): number }).getQuantity = () => 5;

    const stamp = await stack.stampChattel(alice);
    expect(stamp.ok).toBe(false);
    if (!stamp.ok) expect(stamp.reason).toMatch(/possession/);

    // ownerOf of a stack is null (not asked; owned-by-possession).
    expect(await stack.chattelOwner()).toBeNull();
    expect(stack.getChattelId()).toBe("");
  });

  it("⭐⭐ but a LOT OF ONE can be titled — the split has nothing to divide", async () => {
    /*
     * The doctrine's objection is "a split of a stack of five has no
     * answer for which unit keeps the id, and a merge equates
     * identities". Both halves are about a stack that is still a stack;
     * neither survives at quantity one, and the paired veto in
     * `StackableMixin.canMergeWith` (a titled stack does not merge)
     * closes the second. Without this, a mill could weave cloth it could
     * never sell — a bolt is a stack on purpose.
     */
    const lot = makeTorch();
    const alice = makeOwner("alice");
    vi.spyOn(MixinApi, "isStackable").mockImplementation((o) => o === lot);
    // A lot of one says so.
    (lot as unknown as { getQuantity(): number }).getQuantity = () => 1;

    const stamp = await lot.stampChattel(alice);
    expect(stamp.ok).toBe(true);
    expect(lot.getChattelId()).toBeTruthy();
    expect(await lot.chattelOwner()).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/alice",
    });
  });

  it("GC on destruct releases the current-state row + logs a terminal event", async () => {
    const torch = makeTorch();
    const alice = makeOwner("alice");
    await torch.stampChattel(alice);
    const id = torch.getChattelId();
    expect(col("chattel").some((d) => d.chattelId === id)).toBe(true);

    StuffApi.destruct(torch);
    // onDestruct fires a fire-and-forget async release (behind a dynamic
    // import); let it settle.
    await vi.waitFor(() => expect(col("chattel").some((d) => d.chattelId === id)).toBe(false));
    const events = await ChattelEvent.findByChattelId(id);
    expect(events.at(-1)?.event).toBe("released");

    // A fresh, unrelated clone is unaffected — resolves via author fallback.
    const fresh = makeTorch();
    expect(await fresh.chattelOwner()).toBeNull();
  });
});

describe("a bound title (aether-devices D10)", () => {
  it("a bound title refuses transfer and re-stamp to anyone else; reads bound; survives an index rebuild", async () => {
    const pal = makeTorch();
    const alice = makeOwner("alice");
    const bob = makeOwner("bob");

    expect((await pal.stampChattel(alice, { bound: true })).ok).toBe(true);
    expect(pal.isTitleBound()).toBe(true);

    const moved = await pal.transferChattel(bob, { kind: "unrequited" });
    expect(moved).toEqual({ ok: false, reason: "bound" });
    expect(await pal.chattelOwner()).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });

    expect((await pal.stampChattel(bob)).ok).toBe(false);
    // Re-stamping to the same owner is not a move.
    expect((await pal.stampChattel(alice)).ok).toBe(true);

    // A restart rebuilds the index from the rows: still bound.
    const reg = StuffApi.findByTemplatePath<ChattelRegistry>("/platform/idea/registry/ChattelRegistry")!;
    await reg.onCreate(); // the boot path: rebuild the index from the rows
    expect(pal.isTitleBound()).toBe(true);
  });

  it("⭐ the rows wiped, nobody owns what they owned, with no restart (sweep-2 D211's leftover)", async () => {
    const torch = makeTorch();
    expect((await torch.stampChattel(makeOwner("alice"), { bound: true })).ok).toBe(true);
    expect(torch.stampedOwner()).not.toBeNull();
    for (const row of await ChattelRecord.findAll()) await row.delete();
    // the index still answers for the rows that are gone…
    expect(torch.stampedOwner()).not.toBeNull();
    await asModule("/api/record#RecordApi", () => ChattelApi.rebuildIndex());
    expect(torch.stampedOwner()).toBeNull();
    expect(torch.isTitleBound()).toBe(false);
  });

  it("⭐⭐ a title written while the rows are read again survives the re-read, and one released then stays released (sweep-2 D235)", async () => {
    const [kept, gone, fresh] = [makeTorch(), makeTorch(), makeTorch()];
    await kept.stampChattel(makeOwner("alice"));
    await gone.stampChattel(makeOwner("alice"));
    const goneId = gone.getChattelId()!;
    const rows = await ChattelRecord.findAll();
    let read = (_rows: ChattelRecord[]): void => undefined;
    vi.spyOn(ChattelRecord, "findAll").mockImplementationOnce(() => new Promise((r) => { read = r as never; }));
    const reread = asModule("/api/record#RecordApi", () => ChattelApi.rebuildIndex());
    await new Promise((r) => setImmediate(r));
    await fresh.stampChattel(makeOwner("bob"), { bound: true });
    await ChattelApi.release(goneId);
    read(rows);
    await reread;
    expect(fresh.stampedOwner()).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/bob" });
    expect(fresh.isTitleBound()).toBe(true);
    expect(kept.stampedOwner()).toEqual({ kind: "player", templatePath: "/platform/agent/Avatar/alice" });
    expect(gone.stampedOwner()).toBeNull();
  });

  it("⭐ the re-read is the wipe's alone (sweep-2 D240)", () => {
    expect(() => withRootContext(makeTorch(), "test", () => ChattelApi.rebuildIndex())).toThrow(/denied/i);
  });

  it("an unbound title still transfers", async () => {
    const torch = makeTorch();
    await torch.stampChattel(makeOwner("alice"));
    expect(torch.isTitleBound()).toBe(false);
    expect((await torch.transferChattel(makeOwner("bob"), { kind: "unrequited" })).ok).toBe(true);
  });
});
