/**
 * ⭐⭐ A signed-out body leaves the world; a linkdead one stays where it stands
 * (owner, controllers-are-io D30). It leaves through `PersistableApi.retire` —
 * snapshot and destruct in one tick (money-sweep D8) — and every way that can
 * go wrong: a refused save (it never keeps the body), a login racing it, a
 * body something is still holding here, several tabs, and the goods it carried.
 */

import "../../../test-bootstrap";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import Avatar from "../agent/PrimaryAvatar";
import { makeStuff } from "../../lib/security/__tests__/test-setup";
import { StuffApi } from "../../api/stuff";
import { CombatApi } from "../../api/combat";
import { ContainmentApi } from "../../api/containment";
import { BiomeApi } from "../../api/biome";
import { Idea } from "../../lib/stuff/Idea";
import { ContainerMixin } from "../../lib/spatial/Container";
import { PersistableApi } from "../../api/persistable";
import { PlayerApi } from "../../api/player";
import { RecordApi } from "../../api/record";
import Interactive from "../idea/Interactive";
import { User } from "../../lib/identity/User";
import { Tool, withHands } from "../../lib/slot/__tests__/carrying-fixture";

class Room extends ContainerMixin(Idea) {}
/** A thing a hand takes — what a body carries (size and carrying W8). */
class Goods extends Tool {}
class OfferedGoods extends Goods {
  static commandContributions = { peers: ["platform/cmd/perception/look.yaml"] };
}

/**
 * The spine's retire, stood in for: it asks `unless` inside its block (as the
 * real one does after its only await), then destructs. `gate` is that await.
 */
function stubRetire(gate: () => Promise<void> = async () => undefined, order?: string[]): void {
  vi.spyOn(PersistableApi, "retire").mockImplementation(async (host, opts) => {
    await gate();
    if (host.isDestroyed() || (opts?.unless !== undefined && opts.unless())) return false;
    order?.push("snapshot");
    StuffApi.destruct(host);
    return true;
  });
}

function body(id: string): Avatar {
  const a = makeStuff(() => new Avatar());
  (a as unknown as { playerId: string }).playerId = id;
  vi.spyOn(a, "save").mockResolvedValue(undefined);
  return a;
}
const settle = (): Promise<void> => new Promise((r) => setImmediate(r));
const signOut = async (a: Avatar): Promise<void> => {
  a.setLeaveIntent(true);
  a.onLinkdead();
  await settle();
};

beforeEach(() => {
  stubRetire();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** What a session leaves behind it: when they were last told, and the alerts' numbers. */
interface Told {
  arrivalToldAtMs: number | null;
  _alertsPrinted: readonly string[];
}
const told = (a: Avatar): Told => {
  const { arrivalToldAtMs, _alertsPrinted } = a as unknown as Told;
  return { arrivalToldAtMs, _alertsPrinted };
};

describe("⭐ what belonged to the session goes with it, wherever the body does", () => {
  const FRESH = { arrivalToldAtMs: null, _alertsPrinted: [] };
  const inFight = (id: string): Avatar => {
    const a = body(id);
    Object.assign(a, { sessionActive: true, arrivalToldAtMs: 5, _alertsPrinted: ["/compact/x"] });
    vi.spyOn(CombatApi, "sessionFor").mockReturnValue({} as never);
    return a;
  };

  it("a sign-out whose body has to stay: the next time in, everything unread is told", async () => {
    const a = inFight("se-out");
    await signOut(a);
    expect(a.isDestroyed()).toBe(false);
    expect(told(a)).toEqual(FRESH);
  });

  it("the drop window's end, the same; and a drop alone ends nothing", async () => {
    const a = inFight("se-drop");
    a.onLinkdead();
    await settle();
    expect(told(a).arrivalToldAtMs).toBe(5);
    (a as unknown as { dropGraceEnded(): void }).dropGraceEnded();
    expect(told(a)).toEqual(FRESH);
  });

  it("⭐ a body gives up its place before it asks whether anybody else has it", () => {
    const ends = vi.spyOn(RecordApi, "sessionEnds").mockImplementation(() => undefined);
    const a = body("se-real");
    PlayerApi.registerAvatar(a);
    expect(PlayerApi.findAvatarByPlayerId("se-real")).toBe(a);
    StuffApi.destruct(a);
    expect(ends.mock.calls).toEqual([["se-real"]]);
  });

  it("⭐ the log ends with the last body of theirs, and goes on when another has their place", () => {
    const ends = vi.spyOn(RecordApi, "sessionEnds").mockImplementation(() => undefined);
    const other = body("se-gone");
    const place = vi.spyOn(PlayerApi, "findAvatarByPlayerId").mockReturnValue(other);
    StuffApi.destruct(body("se-gone"));
    expect(ends).not.toHaveBeenCalled();
    place.mockReturnValue(undefined);
    // Dying with somebody at the line: their next body is on its way, and takes the session with it.
    const dying = body("se-gone");
    const line = makeStuff(() => new Interactive("se-sock", "se-sess", Object.assign(new User(), { _id: "u-se" })));
    line.transferTo(dying);
    StuffApi.destruct(dying);
    expect(ends).not.toHaveBeenCalled();
    StuffApi.destruct(other);
    expect(ends).toHaveBeenCalledWith("se-gone");
  });
});

describe("signing out", () => {
  it("leaves through retire: the snapshot, THEN the destruct, in one tick (money-sweep D8)", async () => {
    const order: string[] = [];
    stubRetire(async () => undefined, order);
    const a = body("so-order");
    const destruct = vi.spyOn(StuffApi, "destruct").mockImplementation(() => {
      order.push("destruct");
    });
    await signOut(a);
    expect(PersistableApi.retire).toHaveBeenCalledWith(a, expect.anything());
    expect(order).toEqual(["snapshot", "destruct"]);
    expect(destruct).toHaveBeenCalledTimes(1);
  });

  it("⚠ a shift ends before the save: the record must not say on-shift, or the return's clock off pays the absence", async () => {
    const a = body("so-shift");
    const order: string[] = [];
    vi.spyOn(a, "leaveShifts").mockImplementation(async () => {
      order.push("leave shifts");
    });
    stubRetire(async () => undefined, order);
    vi.spyOn(StuffApi, "destruct").mockImplementation(() => undefined);
    await signOut(a);
    expect(order).toEqual(["leave shifts", "snapshot"]);
  });

  it("a bare drop stays, linkdead, with its session open", async () => {
    const a = body("so-drop");
    (a as unknown as { sessionActive: boolean }).sessionActive = true;
    const destruct = vi.spyOn(StuffApi, "destruct");
    a.onLinkdead();
    await settle();
    expect(destruct).not.toHaveBeenCalled();
    expect(a.hasLiveSession()).toBe(true);
  });

  it("⭐ a refused save never keeps the body — the last good record stands, the body leaves (persistence-model D10)", async () => {
    const a = body("so-fail");
    // The destruct has happened in the block; the write after it is refused.
    const retire = vi.spyOn(PersistableApi, "retire").mockImplementation(async (host) => {
      StuffApi.destruct(host);
      throw new Error("mongo down");
    });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await signOut(a);
    expect(retire).toHaveBeenCalledTimes(1);
    expect(a.isDestroyed()).toBe(true);
  });

  it("a login that lands before the snapshot wins", async () => {
    let finish: () => void = () => undefined;
    stubRetire(() => new Promise<void>((r) => { finish = r; }));
    const a = body("so-race");
    const destruct = vi.spyOn(StuffApi, "destruct");
    a.setLeaveIntent(true);
    a.onLinkdead();
    await settle();
    // The returning login has the body in hand, and has not entered it yet.
    a.claimForLogin();
    finish();
    await settle();
    expect(destruct).not.toHaveBeenCalled();
    expect(a.isDestroyed()).toBe(false);
  });

  it("⚠ mid-fight is no escape: it stays until the fight ends, then goes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const a = body("so-fight");
    const during = vi.spyOn(CombatApi, "sessionFor").mockReturnValue({} as never);
    const destruct = vi.spyOn(StuffApi, "destruct").mockImplementation(() => undefined);
    await signOut(a);
    expect(destruct).not.toHaveBeenCalled();
    during.mockReturnValue(undefined);
    await vi.advanceTimersByTimeAsync(Avatar.SIGN_OUT_RECHECK_MS + 1);
    await settle();
    expect(destruct).toHaveBeenCalledTimes(1);
  });

  it("⚠ dying is no escape", async () => {
    const a = body("so-dying");
    vi.spyOn(a, "isDying").mockReturnValue(true);
    const destruct = vi.spyOn(StuffApi, "destruct");
    await signOut(a);
    expect(destruct).not.toHaveBeenCalled();
    a.onDestruct();
  });

  it("parked keeps its veto: a parked body never starts leaving", async () => {
    const a = body("so-parked");
    a.setParked(true);
    const destruct = vi.spyOn(StuffApi, "destruct");
    await signOut(a);
    expect(destruct).not.toHaveBeenCalled();
    expect(a.isParked()).toBe(true);
    expect(a.canEvict({} as never).ok).toBe(false);
  });

  it("in water, the water holds it", async () => {
    const a = body("so-water");
    const room = makeStuff(() => new Room());
    ContainmentApi.move(a as never, room as never);
    const real = BiomeApi.mediumFor(a);
    vi.spyOn(BiomeApi, "mediumFor").mockReturnValue({ ...real, immersed: true, tag: "water" } as never);
    const destruct = vi.spyOn(StuffApi, "destruct");
    await signOut(a);
    expect(destruct).not.toHaveBeenCalled();
    a.onDestruct();
  });

  it("carried by somebody, it stays: it has no place of its own to come back to", async () => {
    const a = body("so-carried");
    const b = body("so-carrier");
    ContainmentApi.move(a as never, b as never);
    const destruct = vi.spyOn(StuffApi, "destruct");
    await signOut(a);
    expect(destruct).not.toHaveBeenCalled();
    a.onDestruct();
  });

  it("⭐ what it carried does not land on the floor (the record holds it)", async () => {
    vi.spyOn(PersistableApi, "capture").mockResolvedValue(undefined as never);
    // A body that carries holds what arrives (size and carrying W8); with
    // no hands it would set the thing down at its feet, on that floor.
    const a = withHands(body("so-goods"));
    const room = makeStuff(() => new Room());
    ContainmentApi.move(a as never, room as never);
    const good = makeStuff(() => new Goods());
    ContainmentApi.move(good as never, a as never);
    StuffApi.destruct(a);
    expect(room.getContents()).toHaveLength(0);
    expect(good.isDestroyed()).toBe(true);
  });

  it("⚠ a bystander's command stack lets go of what it carried, or the goods stay in memory", async () => {
    vi.spyOn(PersistableApi, "capture").mockResolvedValue(undefined as never);
    const room = makeStuff(() => new Room());
    const witness = body("so-witness");
    ContainmentApi.move(witness as never, room as never);
    const a = withHands(body("so-carrier"));
    const good = makeStuff(() => new OfferedGoods());
    ContainmentApi.move(good as never, a as never);
    ContainmentApi.move(a as never, room as never);
    const sources = (): unknown[] =>
      (witness as unknown as { _commandStack: { source: unknown }[] })._commandStack.map((e) => e.source);
    expect(sources()).toContain(good);
    StuffApi.destruct(a);
    expect(good.isDestroyed()).toBe(true);
    expect(sources()).not.toContain(good);
    expect(sources()).not.toContain(a);
  });

  it("a person it was holding steps out into the room", async () => {
    vi.spyOn(PersistableApi, "capture").mockResolvedValue(undefined as never);
    const a = body("so-holder");
    const b = body("so-held");
    const room = makeStuff(() => new Room());
    ContainmentApi.move(a as never, room as never);
    ContainmentApi.move(b as never, a as never);
    StuffApi.destruct(a);
    expect(room.getContents()).toContain(b);
  });

  it("the roster's unchosen body goes back; a played one does not", async () => {
    const unchosen = body("so-roster");
    const played = body("so-played");
    (played as unknown as { sessionActive: boolean }).sessionActive = true;
    const destruct = vi.spyOn(StuffApi, "destruct").mockImplementation(() => undefined);
    unchosen.retireIfSessionless();
    played.retireIfSessionless();
    await settle();
    expect(destruct).toHaveBeenCalledTimes(1);
    expect(destruct.mock.calls[0]?.[0]).toBe(unchosen);
  });
});

describe("a dropped connection is held, then signs out (sleep D13)", () => {
  /** Capture the booked window instead of waiting two real hours. */
  async function dropped(id: string): Promise<{ a: Avatar; expire: () => Promise<void>; booked: number[] }> {
    const { ScheduleApi } = await import("../../api/schedule");
    const { WorldClockApi } = await import("../../api/worldclock");
    const { Quantity } = await import("../../lib/quantity");
    let t = 1_000;
    vi.spyOn(WorldClockApi, "getNow").mockImplementation(() => Quantity.of(t, "s"));
    const booked: number[] = [];
    let cb: (() => void) | null = null;
    vi.spyOn(ScheduleApi, "schedule").mockImplementation(((ms: number, fn: () => void) => {
      booked.push(ms);
      cb = fn;
      return { id: booked.length } as never;
    }) as never);
    vi.spyOn(ScheduleApi, "cancel").mockImplementation((() => { cb = null; }) as never);
    const a = body(id);
    (a as unknown as { sessionActive: boolean }).sessionActive = true;
    a.onLinkdead();
    t = 5_000; // the world goes on while the body stands held
    await settle();
    return {
      a,
      booked,
      expire: async () => {
        const f = cb as (() => void) | null;
        cb = null;
        f?.();
        await settle();
      },
    };
  }

  it("a drop stamps leftAtS once, and books the two-hour window", async () => {
    const { a, booked } = await dropped("dg-stamp");
    expect(booked).toContain(7_200_000);
    expect(a.getLeftAtS()).toBe(1_000);
    // A save while linkdead records the drop, not now.
    expect((a as unknown as { leftAtS: number }).leftAtS).toBe(1_000);
  });

  it("at the window's end the body signs out — the sign-out path whole", async () => {
    const { a, expire } = await dropped("dg-expire");
    const destruct = vi.spyOn(StuffApi, "destruct").mockImplementation(() => undefined);
    expect(destruct).not.toHaveBeenCalled();
    await expire();
    expect(destruct).toHaveBeenCalledTimes(1);
    expect(a.hasLiveSession()).toBe(false);
  });

  it("a return inside the window cancels it: the same body stays", async () => {
    const { a, expire } = await dropped("dg-return");
    const destruct = vi.spyOn(StuffApi, "destruct").mockImplementation(() => undefined);
    a.claimForLogin();
    await expire();
    expect(destruct).not.toHaveBeenCalled();
  });

  it("a held reason at the window's end keeps the body, and rechecks", async () => {
    const { a, expire } = await dropped("dg-fight");
    vi.spyOn(CombatApi, "sessionFor").mockReturnValue({} as never);
    const destruct = vi.spyOn(StuffApi, "destruct").mockImplementation(() => undefined);
    await expire();
    expect(destruct).not.toHaveBeenCalled();
    expect(a.isDestroyed()).toBe(false);
  });
});
