/**
 * ⭐ A destructed player tears down EVERY layer it is made of, each once
 * (sweep-2 D53, #265). `Avatar.onDestruct` used to stop the chain, so the
 * groups a player listened to and the shift they had open were never let go.
 */

import "../../../test-bootstrap";
import { describe, it, expect, vi, afterEach } from "vitest";
import Avatar from "../agent/PrimaryAvatar";
import ShadeAvatar from "../agent/ShadeAvatar";
import { Stuff } from "../../lib/stuff/Stuff";
import type { Character } from "../../lib/character/Character";
import { EmploymentLogic } from "../idea/api/EmploymentLogic";
import { makeStuff } from "../../lib/security/__tests__/test-setup";
import { StuffApi } from "../../api/stuff";
import { PlayerApi } from "../../api/player";
import { ScheduleApi } from "../../api/schedule";
import { ConditionApi } from "../../api/condition";
import { installCorpseMintStub } from "../../lib/mortality/__tests__/corpse-mint-test-helpers";
import { installV1QuantityMarshallers } from "../../lib/persistence/__tests__/quantity-marshaller-test-helpers";

interface Insides {
  playerId: string;
  _groupHandles: { cancel(): void }[];
  _groupsClosed: boolean;
  employments: unknown[];
  dropGrace: unknown;
}
const inside = (a: Character): Insides => a as unknown as Insides;

function player<T extends Character>(make: () => T, id: string): T {
  const a = makeStuff(make);
  inside(a).playerId = id;
  return a;
}

/** A connection whose going is what `ConnectionLogic.detach` makes of it. */
function connect(a: Avatar): { detach: ReturnType<typeof vi.fn> } {
  const line = {
    stuffId: "line-1",
    detach: vi.fn(() => {
      a.removeInteractive(line as never);
      if (a.isLinkdead()) a.onLinkdead();
    }),
  };
  a.addInteractive(line as never);
  return line;
}

const onShift = { organizationPath: "/stuff/test/house", positionKey: "hand", status: "on-shift", onShiftSince: 1 };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a destructed player", () => {
  it("⭐ runs each link once: the slot, the connection, the groups, the shift, the terminal", () => {
    const settle = vi.spyOn(EmploymentLogic.prototype, "leaveShifts").mockReturnValue(new Promise(() => undefined));
    const slot = vi.spyOn(PlayerApi, "unregisterAvatar");
    const terminal = vi.spyOn(Stuff.prototype, "onDestruct");
    const a = player(() => new Avatar(), "td-once");
    vi.spyOn(a, "save").mockResolvedValue(undefined);
    const heard = { cancel: vi.fn() };
    inside(a)._groupHandles = [heard];
    inside(a).employments = [{ ...onShift }];
    const line = connect(a);

    a.onDestruct();

    expect(slot).toHaveBeenCalledTimes(1);
    expect(line.detach).toHaveBeenCalledTimes(1);
    expect(heard.cancel).toHaveBeenCalledTimes(1);
    expect(inside(a)._groupsClosed).toBe(true);
    // ⭐⭐ The drop asks for the settle and so does the teardown, in one tick:
    // one settle, or the hand is paid twice.
    expect(settle).toHaveBeenCalledTimes(1);
    expect(terminal).toHaveBeenCalledTimes(1);
  });

  it("⭐ books no drop window that outlives it", () => {
    const a = player(() => new Avatar(), "td-grace");
    vi.spyOn(a, "save").mockResolvedValue(undefined);
    const cancel = vi.spyOn(ScheduleApi, "cancel");
    connect(a);
    a.onDestruct();
    expect(inside(a).dropGrace).toBeNull();
    expect(cancel).toHaveBeenCalled();
  });

  it("…and off shift, with no groups and no line, nothing is settled", () => {
    const settle = vi.spyOn(EmploymentLogic.prototype, "leaveShifts").mockResolvedValue(undefined);
    const a = player(() => new Avatar(), "td-idle");
    StuffApi.destruct(a);
    expect(settle).not.toHaveBeenCalled();
    expect(a.isDestroyed()).toBe(true);
  });

  it("a shade's groups stop listening too", () => {
    const a = player(() => new ShadeAvatar(), "td-shade");
    const heard = { cancel: vi.fn() };
    inside(a)._groupHandles = [heard];
    StuffApi.destruct(a);
    expect(heard.cancel).toHaveBeenCalledTimes(1);
  });
});

describe("a player dying on shift", () => {
  it("⭐ ends the shift before the save — a record left on shift is paid for the whole time dead", async () => {
    installV1QuantityMarshallers();
    installCorpseMintStub();
    const a = player(() => new Avatar(), "td-death");
    a.setLifecycleState("alive");
    const order: string[] = [];
    vi.spyOn(a, "recordDeed").mockResolvedValue(undefined as never);
    vi.spyOn(a, "leaveShifts").mockImplementation(async () => void order.push("shift ends"));
    vi.spyOn(a, "save").mockImplementation(async () => void order.push("saved"));
    await ConditionApi.die(a, "hypothermia");
    expect(order).toEqual(["shift ends", "saved"]);
    expect(a.isDestroyed()).toBe(true);
  });
});
