/**
 * `StuffApi.singleton` is a persistable singleton's establishing context.
 *
 * A `PersistentLocation` (a venue reached by an exit, or booted by a pack) and
 * a `Stock` counter (placed by a room's `props:`) are persistable
 * hosts with ONE instance per template path. On a persistable host
 * `applyProps` only retains the specs; something has to decide
 * restore-vs-seed, and for a keyed multi-instance host that is its
 * provisioner (`DormWarren.admit`). For a singleton nothing did — the
 * libations live drive walked into a bare cash-and-carry, a bare sports
 * booth. Now the mint through `singleton()` restores when a record exists
 * under the scope, else seeds the born-with fixtures and captures the
 * first record. A host that already carries a key is left to its
 * provisioner.
 */
import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import PersistentLocation from "../../platform/place/PersistentLocation";
import { StuffApi } from "../stuff";
import { PersistableApi } from "../persistable";
import {
  makeStuff,
  makeStuffAtPath,
} from "../../lib/security/__tests__/test-setup";

const ROOM_PATH = "/platform/place/PersistentLocation";

describe("StuffApi.singleton establishes a persistable singleton", () => {
  let room: PersistentLocation;
  let seed: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    StuffApi.clearAll();
    // Registered with NO template-path stamp, so `singleton()` has to mint.
    room = makeStuff(() => new PersistentLocation()) as PersistentLocation;
    seed = vi.fn(async () => undefined);
    (room as unknown as { seedBornWith: () => Promise<void> }).seedBornWith =
      seed;
    vi.spyOn(StuffApi, "clone").mockImplementation((async () =>
      room) as unknown as typeof StuffApi.clone);
    vi.spyOn(PersistableApi, "capture").mockResolvedValue(undefined);
    vi.spyOn(PersistableApi, "materialize").mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("seeds the born-with fixtures and captures the first record when none exists", async () => {
    vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(false);
    const got = await StuffApi.singleton(ROOM_PATH);
    expect(got).toBe(room);
    expect(seed).toHaveBeenCalledTimes(1);
    expect(PersistableApi.capture).toHaveBeenCalledWith(room);
    expect(PersistableApi.materialize).not.toHaveBeenCalled();
  });

  it("restores instead of seeding when the scope already has a record", async () => {
    vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(true);
    await StuffApi.singleton(ROOM_PATH);
    expect(seed).not.toHaveBeenCalled();
    expect(PersistableApi.materialize).toHaveBeenCalledWith(room);
    expect(PersistableApi.capture).not.toHaveBeenCalled();
  });

  it("leaves a host that already carries a key to its provisioner", async () => {
    vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(false);
    room.setPersistenceKey("unit-7");
    await StuffApi.singleton(ROOM_PATH);
    expect(seed).not.toHaveBeenCalled();
    expect(PersistableApi.capture).not.toHaveBeenCalled();
  });
});

/**
 * ⭐ `singletonOrClone` on a `Persistable` that is NOT `Singleton` (a
 * `Compartment`, a `PersistentLocation`): a landing by its bare path is the
 * row's one record — get-or-create through `singleton()`, never a second
 * bare clone (the harbors drive: every landing on the Hesper's deck by path
 * minted another, empty, deck). A row whose live instances are keyed is
 * named by its handle, so the bare row throws.
 */
describe("StuffApi.singletonOrClone on a persistable, non-singleton class", () => {
  beforeEach(() => {
    StuffApi.clearAll();
    vi.spyOn(StuffApi, "classForRef").mockResolvedValue(
      PersistentLocation as never,
    );
    vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(false);
    vi.spyOn(PersistableApi, "capture").mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("routes through singleton() — the second landing gets the first room", async () => {
    const room = makeStuff(() => new PersistentLocation()) as PersistentLocation;
    const single = vi
      .spyOn(StuffApi, "singleton")
      .mockResolvedValue(room as never);
    const clone = vi.spyOn(StuffApi, "clone");
    expect(await StuffApi.singletonOrClone(ROOM_PATH)).toBe(room);
    expect(await StuffApi.singletonOrClone(ROOM_PATH)).toBe(room);
    expect(single).toHaveBeenCalledTimes(2);
    expect(clone).not.toHaveBeenCalled();
  });

  it("reuses a singleton whose first capture stashed its scope-derived owner", async () => {
    const room = makeStuffAtPath(
      () => new PersistentLocation(),
      ROOM_PATH,
    ) as PersistentLocation;
    room.setPersistenceKey("group:terminus", false);
    expect(await StuffApi.singletonOrClone(ROOM_PATH)).toBe(room);
  });

  it("throws on a bare row whose live instances are keyed", async () => {
    const unit = makeStuffAtPath(
      () => new PersistentLocation(),
      ROOM_PATH,
    ) as PersistentLocation;
    unit.setPersistenceKey("unit-7");
    await expect(StuffApi.singletonOrClone(ROOM_PATH)).rejects.toThrow(
      /keyed/,
    );
  });
});


/**
 * ⭐ A `WarrenMember` room that keeps no record (an authored ship's deck, a
 * plain `Compartment` since harbors review 2) is the same case: a landing
 * by its row's path gets the one standing room. The harbors drive
 * (2026-11-03) found eleven Corrigan decks — one per founder login on her
 * deck — and her `watchRoom` read none of them.
 */
describe("StuffApi.singletonOrClone on a warren member that keeps no record", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("routes through singleton(), never a second clone", async () => {
    StuffApi.clearAll();
    const { default: Compartment } = await import(
      "../../platform/place/Compartment"
    );
    vi.spyOn(StuffApi, "classForRef").mockResolvedValue(Compartment as never);
    const room = makeStuff(() => new Compartment());
    const single = vi
      .spyOn(StuffApi, "singleton")
      .mockResolvedValue(room as never);
    const clone = vi.spyOn(StuffApi, "clone");
    expect(await StuffApi.singletonOrClone("/test/ship/deck")).toBe(room);
    expect(await StuffApi.singletonOrClone("/test/ship/deck")).toBe(room);
    expect(single).toHaveBeenCalledTimes(2);
    expect(clone).not.toHaveBeenCalled();
  });
});

/**
 * ⭐⭐ Registered is not established (#305). A persistable singleton is
 * findable from the moment its clone registers, while its establishing
 * restore is still laying its contents down. The live drive's restart found
 * it: the employment roster stood Dave's Bar up at boot, a returning body's
 * restore asked for the bar a moment later, was handed the bare shell, and
 * the player read *It is pitch dark* in a lit room. An outside caller waits
 * for the establishment; a caller inside it takes the instance as it stands.
 */
describe("StuffApi.singleton during a persistable singleton's establishment", () => {
  const A = "/platform/place/PersistentLocation/a";
  const B = "/platform/place/PersistentLocation/b";

  /** A restore that finishes only when the test says so. */
  function gate(): { open: () => void; opened: Promise<void> } {
    let open!: () => void;
    const opened = new Promise<void>((r) => (open = r));
    return { open, opened };
  }

  beforeEach(() => {
    StuffApi.clearAll();
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new PersistentLocation(), path)) as unknown as typeof StuffApi.clone);
    vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("an outside caller is not handed the shell: it waits for the restore", async () => {
    const restore = gate();
    let restored = false;
    vi.spyOn(PersistableApi, "materialize").mockImplementation(async () => {
      await restore.opened;
      restored = true;
    });
    const first = StuffApi.singleton(A);
    // The room is registered — findable — and its restore is in flight.
    await vi.waitFor(() => expect(PersistableApi.materialize).toHaveBeenCalled());
    let seenRestored: boolean | null = null;
    const second = StuffApi.singleton(A).then((room) => {
      seenRestored = restored;
      return room;
    });
    await new Promise((r) => setTimeout(r, 10));
    const early = seenRestored;
    restore.open(); // never leave an establishment in flight for the next test
    expect(early, "answered before its restore finished").toBeNull();
    expect(await second).toBe(await first);
    expect(seenRestored).toBe(true);
  });

  it("a caller inside the establishment takes the instance as it stands — no wait on itself", async () => {
    let inner: unknown = null;
    vi.spyOn(PersistableApi, "materialize").mockImplementation(async () => {
      inner = await StuffApi.singleton(A);
    });
    const room = await StuffApi.singleton(A);
    expect(inner).toBe(room);
  });

  it("two establishments that each reach the other's room do not wait on each other", async () => {
    const both = gate();
    let started = 0;
    vi.spyOn(PersistableApi, "materialize").mockImplementation(async (host) => {
      started += 1;
      if (started === 2) both.open();
      await both.opened;
      await StuffApi.singleton(host.getTemplatePath() === A ? B : A);
    });
    const settled = await Promise.race([
      Promise.all([StuffApi.singleton(A), StuffApi.singleton(B)]).then(() => "settled"),
      new Promise((r) => setTimeout(() => r("deadlocked"), 2_000)),
    ]);
    expect(settled).toBe("settled");
  });
});

/**
 * ⭐⭐ A wait on a singleton that is still CLONING is a wait too (found hunting
 * the paths build's intermittent boot hang). The manifest's walk establishes
 * room A and reaches room B through an exit while another chain — a lamp's
 * grid stand-up, the lighting settle — has B's clone in flight but not yet
 * registered. The walk's wait on B was never recorded, so when B's
 * establishment reached back for A the cycle check saw no cycle and waited:
 * each establishment waited on the other, CPU flat, no error.
 */
describe("StuffApi.singleton — a wait on a clone still in flight closes no cycle", () => {
  const A = "/platform/place/PersistentLocation/a";
  const B = "/platform/place/PersistentLocation/b";

  beforeEach(() => {
    StuffApi.clearAll();
    vi.spyOn(PersistableApi, "hasRecord").mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("an establishment that reaches back into the one waiting on its clone takes it as it stands", async () => {
    // B's clone is held BEFORE it registers until A's establishment has asked for B.
    let releaseB!: () => void;
    const bMayRegister = new Promise<void>((r) => (releaseB = r));
    vi.spyOn(StuffApi, "clone").mockImplementation((async (path: string) => {
      if (path === B) await bMayRegister;
      return makeStuffAtPath(() => new PersistentLocation(), path);
    }) as unknown as typeof StuffApi.clone);
    vi.spyOn(PersistableApi, "materialize").mockImplementation(async (host) => {
      if (host.getTemplatePath() === A) {
        // A's establishment reaches B, whose clone is in flight elsewhere.
        const reached = StuffApi.singleton(B);
        releaseB();
        await reached;
      } else {
        // B's establishment reaches back for A, mid-establishment.
        await StuffApi.singleton(A);
      }
    });
    // Another chain (outside A's) starts B first; the walk then establishes A.
    const side = StuffApi.singleton(B);
    const walk = StuffApi.singleton(A);
    const settled = await Promise.race([
      Promise.all([walk, side]).then(() => "settled"),
      new Promise((r) => setTimeout(() => r("deadlocked"), 2_000)),
    ]);
    expect(settled).toBe("settled");
  });
});


/**
 * ⛔ finalize #13: a singleton whose first clone reaches back for itself
 * before it registers used to be handed its own in-flight promise — and
 * waited on itself forever, silently. It is a named defect now.
 */
describe("StuffApi.singleton refuses a cycle on a clone still in flight", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("throws naming the path instead of waiting on itself", async () => {
    StuffApi.clearAll();
    const CYCLE = "/platform/place/PersistentLocation";
    vi.spyOn(StuffApi, "clone").mockImplementation((async () => {
      await Promise.resolve();
      return StuffApi.singleton(CYCLE);
    }) as unknown as typeof StuffApi.clone);
    const outcome = await Promise.race([
      StuffApi.singleton(CYCLE).then(
        () => "resolved",
        (err: unknown) => (err instanceof Error ? err.message : String(err)),
      ),
      new Promise<string>((resolve) => setTimeout(() => resolve("deadlocked"), 500)),
    ]);
    expect(outcome).toMatch(/reached back for itself/);
    expect(outcome).toContain(CYCLE);
  });
});
