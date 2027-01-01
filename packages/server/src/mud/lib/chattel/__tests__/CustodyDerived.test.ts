/**
 * ⭐⭐ Custody is DERIVED by the movement primitive (assembly build,
 * MR !361): `ContainmentApi.move` titles a FRESH good by derivation —
 * first from what it was MADE FROM — and never retitles one that already
 * exists, so taking a thing stays theft.
 */

import "../../../../test-bootstrap";
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import ChattelRegistry from "../../../platform/idea/registry/ChattelRegistry";
import Good from "../../stuff/Good";
import Coin from "../../../platform/thing/Coin";
import { StuffApi } from "../../../api/stuff";
import { ContainmentApi } from "../../../api/containment";
import { ExecutionContextApi } from "../../../api/execution-context";
import { ContainerMixin } from "../../spatial/Container";
import { ContainableMixin } from "../../spatial/Containable";
import { Idea } from "../../stuff/Idea";
import { PersistenceManager } from "../../../../backend/PersistenceManager";
import { Document } from "../../persistence/Document";
import { makeStuffAtPath, withRootContext } from "../../security/__tests__/test-setup";
import type { Stuff } from "../../stuff/Stuff";
import type { Container } from "../../spatial/Container";
import type { Containable } from "../../spatial/Containable";
import type { Chattel } from "../Chattel";
import type { MadeFrom } from "../MadeFrom";
import type { FieldMeta } from "../../mixin";
import { CraftedMixin } from "../../craft/Crafted";
import { ChattelMixin } from "../Chattel";
import { EstateMixin } from "../Estate";
import { PersistableMixin } from "../../persistence/Persistable";
import { PersistableApi } from "../../../api/persistable";
import { ChattelApi } from "../../../api/chattel";
import { ParcelApi } from "../../../api/parcel";
import TemplateApplier from "../../../platform/idea/TemplateApplier";

class Thing1 extends Good {}
class Room extends ContainerMixin(Idea) {
  static fieldMeta: FieldMeta = {};
}
class Person extends ContainerMixin(ContainableMixin(Idea)) {
  static fieldMeta: FieldMeta = {};
}

const ALICE = "/platform/agent/Avatar/alice";
let n = 0;
const good = (): Thing1 => makeStuffAtPath(() => new Thing1(), `/test/thing/good-${++n}`);
const room = (path: string): Room => makeStuffAtPath(() => new Room(), path);
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

async function ownerOf(g: Thing1): Promise<string | null> {
  const o = await (g as unknown as Stuff & Chattel).chattelOwner();
  return o && "templatePath" in o ? o.templatePath : null;
}

/** Run `fn` with Alice as acting author but NO command frame — a deferred consequence. */
function asAlice<T>(alice: Stuff, fn: () => T): Promise<T> {
  return withRootContext(null, "custody.test", async () => {
    ExecutionContextApi.tagActingAuthor(alice);
    const out = fn();
    await settle();
    return out;
  }) as Promise<T>;
}

type Doc = Record<string, unknown> & { _id?: string };
function installStore(): void {
  const store = new Map<string, Doc[]>();
  let id = 0;
  const col = (c: string): Doc[] => {
    let arr = store.get(c);
    if (!arr) store.set(c, (arr = []));
    return arr;
  };
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save: vi.fn(async (c: string, doc: Doc) => {
      const arr = col(c);
      const key = doc._id ?? String(++id);
      const i = arr.findIndex((d) => d._id === key);
      if (i >= 0) arr[i] = { ...doc, _id: key };
      else arr.push({ ...doc, _id: key });
      return key;
    }),
    find: vi.fn(async (c: string, q: Record<string, unknown>) =>
      col(c).filter((d) => Object.keys(q).every((k) => d[k] === q[k])),
    ),
    findById: vi.fn(async (c: string, i: string) => col(c).find((d) => d._id === i) ?? null),
    delete: vi.fn(async () => undefined),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

beforeEach(async () => {
  StuffApi.clearAll();
  installStore();
  const reg = makeStuffAtPath(() => new ChattelRegistry(), "/platform/idea/registry/ChattelRegistry");
  await reg.onCreate();
});
afterEach(() => vi.restoreAllMocks());

describe("custody derived by the movement primitive", () => {
  it("⭐⭐ a good is whoever's what it was MADE FROM was — whoever is acting", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const bob = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/bob");
    const yard = room("/test/Yard");
    const log = good();
    await (log as unknown as Stuff & Chattel).stampChattel(bob);
    const board = good();
    await (board as unknown as Stuff & MadeFrom).recordMadeFrom([log as unknown as Stuff]);
    // Alice saws Bob's log: the board is Bob's.
    await asAlice(alice, () =>
      ContainmentApi.move(board as unknown as Stuff & Containable, yard as unknown as Stuff & Container),
    );
    await settle();
    expect(await ownerOf(board)).toBe("/platform/agent/Avatar/bob");
  });

  it("inputs whose owners DISAGREE pass on no title", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const bob = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/bob");
    const a = good();
    const b = good();
    await (a as unknown as Stuff & Chattel).stampChattel(alice);
    await (b as unknown as Stuff & Chattel).stampChattel(bob);
    const made = good();
    await (made as unknown as Stuff & MadeFrom).recordMadeFrom([a, b] as unknown as Stuff[]);
    expect((made as unknown as Stuff & MadeFrom).getMadeFromOwner()).toBeNull();
  });

  it("⚠ a REST boundary's acting author is not a continuation — it titles nothing by itself", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const yard = room("/test/Yard");
    const g = good();
    // Alice is the acting author, but there is no live command (a clock
    // callback, an engagement's completion): the good is untitled.
    await asAlice(alice, () =>
      ContainmentApi.move(g as unknown as Stuff & Containable, yard as unknown as Stuff & Container),
    );
    await settle();
    expect((g as unknown as Stuff & Chattel).getChattelId()).toBe("");
  });

  it("⭐ a CONTINUATION carries its author — what a firing makes after `fire kiln` returned is the firer's", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const yard = room("/test/Yard");
    const g = good();
    // A scheduled callback or an engagement's completion: no command
    // frame, the root planted with who set it going.
    await withRootContext(null, "custody.test", async () => {
      ExecutionContextApi.updateCurrentFrameMetadata({ causingAuthor: alice });
      ContainmentApi.move(g as unknown as Stuff & Containable, yard as unknown as Stuff & Container);
      await settle();
    });
    await settle();
    expect(await ownerOf(g)).toBe(ALICE);
  });

  it("⭐⭐ a PROCESS mint declared nobody's is never its onlooker's (the pot that sets while you look)", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const yard = room("/test/Yard");
    const g = good();
    // ⚠ Test seam: `recordMadeBy` is the mold's alone (its gate), so the
    // fields it writes are set directly — the state a cast of nobody's
    // pool arrives in.
    const raw = g as unknown as { _madeByProcess: boolean; _madeFromOwner: null };
    raw._madeByProcess = true;
    raw._madeFromOwner = null;
    await withRootContext(null, "custody.test", async () => {
      ExecutionContextApi.updateCurrentFrameMetadata({ causingAuthor: alice });
      ContainmentApi.move(g as unknown as Stuff & Containable, yard as unknown as Stuff & Container);
      await settle();
    });
    await settle();
    expect((g as unknown as Stuff & Chattel).getChattelId()).toBe("");
  });

  it("⭐ a process mint is whose its CONTENTS were — the communal oven", async () => {
    const yard = room("/test/Yard");
    const g = good();
    const raw = g as unknown as { _madeByProcess: boolean; _madeFromOwner: { kind: "player"; templatePath: string } };
    raw._madeByProcess = true;
    raw._madeFromOwner = { kind: "player", templatePath: "/platform/agent/Avatar/bob" };
    ContainmentApi.move(g as unknown as Stuff & Containable, yard as unknown as Stuff & Container);
    await settle();
    expect(await ownerOf(g)).toBe("/platform/agent/Avatar/bob");
  });

  it("⭐ a conversion's blank receiving stack is never the PAYER's — a tip dropped in a jar (money-sweep review)", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const jar = room("/test/TipJar");
    const blank = makeStuffAtPath(() => {
      const c = new Coin();
      c._stampForTesting({ currency: "zorkmid", quantity: 0 });
      return c;
    }, "/platform/thing/issued/Coin");
    // Alice is paying: the stack moved in blank to receive her coin is not hers.
    await withRootContext(null, "custody.test", async () => {
      ExecutionContextApi.updateCurrentFrameMetadata({ causingAuthor: alice });
      ContainmentApi.move(blank as unknown as Stuff & Containable, jar as unknown as Stuff & Container);
      await settle();
    });
    await settle();
    expect((blank as unknown as Stuff & Chattel).getChattelId()).toBe("");
  });

  it("⚠ a good that already EXISTS is never retitled by being moved — taking it is theft", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const shelf = room("/test/Shelf");
    const yard = room("/test/Yard");
    const g = good();
    // Stood up by nobody (a restock): untitled.
    ContainmentApi.move(g as unknown as Stuff & Containable, shelf as unknown as Stuff & Container);
    await settle();
    await asAlice(alice, () =>
      ContainmentApi.move(g as unknown as Stuff & Containable, yard as unknown as Stuff & Container),
    );
    await settle();
    expect((g as unknown as Stuff & Chattel).getChattelId()).toBe("");
  });

  it("a good stamped before it arrives keeps that title", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const bob = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/bob");
    const yard = room("/test/Yard");
    const g = good();
    await (g as unknown as Stuff & Chattel).stampChattel(bob);
    await asAlice(alice, () =>
      ContainmentApi.move(g as unknown as Stuff & Containable, yard as unknown as Stuff & Container),
    );
    await settle();
    expect(await ownerOf(g)).toBe("/platform/agent/Avatar/bob");
  });
});

describe("⭐ set out for anybody", () => {
  type Titled = Stuff & Chattel & Containable;
  it("its owner sets it out, and it is nobody's, wherever it goes and whoever picks it up", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const bob = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/bob");
    const yard = room("/test/Lounge") as unknown as Stuff & Container;
    const pie = good() as unknown as Titled;
    ContainmentApi.move(pie, yard);
    await pie.stampChattel(alice);
    let out = false;
    await asAlice(alice, async () => { out = await pie.setOutBy(alice); });
    await settle();
    expect(out).toBe(true);
    expect([pie.isStamped(), pie.stampedOwner()]).toEqual([false, null]);
    await asAlice(bob, () => ContainmentApi.move(pie, bob as unknown as Stuff & Container));
    expect(pie.stampedOwner()).toBeNull();
  });

  it("⭐ set out the moment it is made, before its title has landed, it is nobody's still", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const yard = room("/test/Lounge") as unknown as Stuff & Container;
    ContainmentApi.move(alice as never, yard);
    const pie = good() as unknown as Titled;
    let out = false;
    await asAlice(alice, async () => {
      ExecutionContextApi.updateCurrentFrameMetadata({ causingAuthor: alice });
      ContainmentApi.move(pie, yard);
      expect(pie.stampedOwner()).toBeNull();
      out = await pie.setOutBy(alice);
    });
    await settle();
    expect([out, pie.stampedOwner()]).toEqual([true, null]);
  });

  it("⛔ a patron's own dish keeps its owner: nobody else can set it out, nor in their name", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const cook = makeStuffAtPath(() => new Person(), "/platform/agent/Avatar/cook");
    const dish = good() as unknown as Titled;
    ContainmentApi.move(dish, room("/test/Lounge") as unknown as Stuff & Container);
    await dish.stampChattel(alice);
    await asAlice(cook, async () => {
      expect(await dish.setOutBy(cook)).toBe(false);
      await expect(dish.setOutBy(alice)).rejects.toThrow();
    });
    expect(dish.stampedOwner()).toMatchObject({ templatePath: ALICE });
  });
});

describe("⭐⭐ a good read back from a record is not a mint", () => {
  type Kept = Stuff & Container;
  type Titled = Stuff & Chattel & Containable;
  class Pie extends CraftedMixin(ChattelMixin(ContainableMixin(Idea))) {
    static fieldMeta: FieldMeta = {};
  }
  class KeptRoom extends PersistableMixin(ContainerMixin(Idea)) {
    static fieldMeta: FieldMeta = {};
  }
  class KeptPerson extends PersistableMixin(EstateMixin(ContainerMixin(ContainableMixin(Idea)))) {
    static fieldMeta: FieldMeta = {};
    override isAgent(): boolean {
      return true;
    }
  }
  /** A kept thing that is itself a good: whoever stands it up puts it down. */
  class KeptBox extends PersistableMixin(ContainerMixin(CraftedMixin(ChattelMixin(ContainableMixin(Idea))))) {
    static fieldMeta: FieldMeta = {};
  }

  beforeEach(() => {
    ChattelApi._resetRegistryRefForReload();
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "group", path: "/test/groups/g" });
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Pie(), path)) as unknown as typeof StuffApi.clone);
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
  });

  /** A pie Alice made. */
  const pie = (): Titled => {
    const p = makeStuffAtPath(() => new Pie(), "/test/thing/pie");
    p.setMaker(ALICE);
    return p as unknown as Titled;
  };

  /** Save `host`, stop the world, and stand it up again off its record. */
  async function restart(host: Kept, again: () => Kept): Promise<Titled[]> {
    await PersistableApi.capture(host);
    StuffApi.clearAll();
    ChattelApi._resetRegistryRefForReload();
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    const reg = makeStuffAtPath(() => new ChattelRegistry(), "/platform/idea/registry/ChattelRegistry");
    await reg.onCreate();
    const back = again();
    await PersistableApi.materialize(back);
    await settle();
    return back.getContents() as Titled[];
  }
  const kitchen = (): Kept => makeStuffAtPath(() => new KeptRoom(), "/test/Kitchen") as unknown as Kept;
  const bob = (): Kept => makeStuffAtPath(() => new KeptPerson(), "/platform/agent/Avatar/bob") as unknown as Kept;

  it("a new crafted good is its maker's, and after a restart still is", async () => {
    const room = kitchen();
    const made = pie();
    ContainmentApi.move(made, room);
    await settle();
    expect(made.stampedOwner()).toMatchObject({ templatePath: ALICE });
    const [back] = await restart(room, kitchen);
    expect(back!.getChattelId()).toBe(made.getChattelId());
    expect(back!.stampedOwner()).toMatchObject({ templatePath: ALICE });
  });

  it("⭐ one its maker set out for anybody is still nobody's", async () => {
    const alice = makeStuffAtPath(() => new Person(), ALICE);
    const room = kitchen();
    const made = pie();
    ContainmentApi.move(made, room);
    await settle();
    await asAlice(alice, () => made.setOutBy(alice));
    expect(made.stampedOwner()).toBeNull();
    const [back] = await restart(room, kitchen);
    expect((back as unknown as Pie).getMaker()).toBe(ALICE);
    expect([back!.isStamped(), back!.stampedOwner()]).toEqual([false, null]);
  });

  it("⭐ an unowned good somebody carries is not theirs for having signed out", async () => {
    const shelf = room("/test/Shelf") as unknown as Kept;
    const carrier = bob();
    const mug = makeStuffAtPath(() => new Pie(), "/test/thing/mug") as unknown as Titled;
    ContainmentApi.move(mug, shelf);
    await settle();
    ContainmentApi.move(mug, carrier);
    await settle();
    expect(mug.stampedOwner()).toBeNull();
    const [back] = await restart(carrier, bob);
    expect(back!.stampedOwner()).toBeNull();
  });

  it("a good minted into those same hands is theirs, as ever", async () => {
    const carrier = bob();
    const mug = makeStuffAtPath(() => new Pie(), "/test/thing/mug") as unknown as Titled;
    ContainmentApi.move(mug, carrier);
    await settle();
    expect(mug.stampedOwner()).toMatchObject({ templatePath: "/platform/agent/Avatar/bob" });
  });

  it("a kept good put down by whoever stood it up, after its record was read, is not a mint either", async () => {
    const stand = (): Kept => makeStuffAtPath(() => new KeptBox(), "/test/thing/box") as unknown as Kept;
    const box = stand();
    (box as unknown as Pie).setMaker(ALICE);
    await PersistableApi.capture(box);
    StuffApi.clearAll();
    ChattelApi._resetRegistryRefForReload();
    makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
    await makeStuffAtPath(() => new ChattelRegistry(), "/platform/idea/registry/ChattelRegistry").onCreate();
    const back = stand();
    await PersistableApi.materialize(back);
    ContainmentApi.move(back as unknown as Stuff & Containable, room("/test/Hall") as unknown as Kept);
    await settle();
    expect((back as unknown as Pie).getMaker()).toBe(ALICE);
    expect((back as unknown as Titled).stampedOwner()).toBeNull();
  });
});
