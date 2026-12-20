/**
 * The record rung of a lock (alpha-places W1 — D11, D12): a door that opens
 * for a seat's holder or a body's member, read live off the mover's own
 * employments. Unit tests build a `Door` (no testbed row).
 */
import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { StuffApi } from "../../../api/stuff";
import { BoundaryApi } from "../../../api/boundary";
import { ContainmentApi } from "../../../api/containment";
import { TestHarnessApi } from "../../../api/test-harness";
import { AccessRecord } from "../AccessRecord";
import { Lock } from "../Lock";
import Exit from "../../boundary/Exit";
import Door from "../../../platform/thing/Door";
import Location from "../../place/Location";
import CartesianZone from "../../../platform/idea/zone/CartesianZone";
import { EmployedMixin } from "../../employment/Employed";
import { SensorMixin } from "../../message/Sensor";
import { ContainableMixin } from "../../spatial/Containable";
import { MobileMixin } from "../../spatial/Mobile";
import { CredentialWalletMixin } from "../../credential/CredentialWallet";
import { NamedMixin } from "../../description/Named";
import { Idea } from "../../stuff/Idea";
import { ContactsMixin } from "../../social/Contacts";
import { GroupApi } from "../../../api/group";
import type { EmploymentData, EmploymentStatus } from "../../employment/Employment";
import { makeStuff, makeStuffAtPath, seedKernelContentStore } from "../../security/__tests__/test-setup";

const POST = "/test/idea/the-post";
const GUILD = "/test/idea/the-guild";

class Person extends EmployedMixin(
  NamedMixin(MobileMixin(CredentialWalletMixin(SensorMixin(ContainableMixin(Idea))))),
) {
  static _mixinName = "AccessRecordTestPerson";
  protected override handleMessage(): void {}
}

function seat(organizationPath: string, positionKey: string, status: EmploymentStatus = "employed"): EmploymentData {
  return { organizationPath, positionKey, status, hiredAt: 0, onShiftSince: null };
}

/** The test's raw write of a person's records (the roster's job in play). */
function hold(p: Person, ...records: EmploymentData[]): void {
  (p as unknown as { employments: EmploymentData[] }).employments = records;
}

/** A person whose groups a door can read (the body's resident groups). */
class Member extends ContactsMixin(Person) {
  static _mixinName = "AccessRecordTestMember";
}

// The plate's own text, as the rows author it — no full stop (the line adds it).
const RECORD = {
  notice: "CONSTABLES ONLY",
  admits: [{ organization: POST, position: "moderator" }, { organization: GUILD }],
};

describe("AccessRecord — the authored shape", () => {
  it("builds from the row and round-trips", () => {
    expect(new AccessRecord(RECORD).toData()).toEqual(RECORD);
    expect(new AccessRecord({ admits: [{ organization: GUILD }] }).notice).toBe("");
  });

  it("⛔ throws on an unknown key, an entry with no organization, or an empty list (P3)", () => {
    expect(() => new AccessRecord({ admits: [{ organization: GUILD }], notise: "x" })).toThrow(TypeError);
    expect(() => new AccessRecord({ admits: [{ org: GUILD }] })).toThrow(TypeError);
    expect(() => new AccessRecord({ admits: [{ organization: GUILD, seat: "x" }] })).toThrow(TypeError);
    expect(() => new AccessRecord({ admits: [] })).toThrow(TypeError);
    expect(() => new AccessRecord({ admits: [{ organization: "the-guild" }] })).toThrow(TypeError);
    expect(() => new AccessRecord(["x"])).toThrow(TypeError);
  });

  it("LockableMixin's setter validates the row and the lock carries it", async () => {
    seedKernelContentStore();
    const door = await StuffApi.create(() => new Door());
    expect(() => door.setAccessRecord({ admits: [{ organisation: GUILD }] })).toThrow(TypeError);
    door.setAccessRecord(RECORD);
    expect(door.getAccessRecord()?.toData()).toEqual(RECORD);
    expect(door.getLock().record).toBe(door.getAccessRecord());
    door.setAccessRecord(null);
    expect(door.getLock().record).toBeNull();
  });
});

describe("a record lock at the door", () => {
  let locA: Location;
  let stranger: Person;
  let holder: Person;

  beforeEach(() => {
    seedKernelContentStore();
    const zone = makeStuff(() => new CartesianZone());
    locA = makeStuff(() => new Location());
    locA.setShortDescription("the Post");
    zone.addLocation(locA, 0, 0, 0);
    stranger = makeStuff(() => new Person());
    stranger.setName("Wren");
    holder = makeStuff(() => new Person());
    holder.setName("Ada");
    ContainmentApi.move(stranger, locA);
    ContainmentApi.move(holder, locA);
  });

  async function keyedDoor(): Promise<{ door: Door; exit: Exit }> {
    const door = await StuffApi.create(() => new Door());
    door.setShortDescription("door");
    door.setLockTechnology("keycard");
    door.setAccessRecord(RECORD);
    door.setClosesBehind(true);
    door.setLocked(true);
    const exit = makeStuff(() => new Exit({ direction: "north", source: locA, destination: locA }));
    BoundaryApi.attach(door, exit);
    return { door, exit };
  }

  it("⛔ a stranger is refused with the plate's notice after the shipped line", async () => {
    const { exit } = await keyedDoor();
    const r = await exit.canTraverse(stranger);
    expect(r.ok).toBe(false);
    expect(r.gate).toBe("locked");
    expect(r.reason).toMatch(/^.+ is locked\. CONSTABLES ONLY\.$/i);
  });

  it("a plate that already ends a sentence is not given a second full stop", async () => {
    const { door, exit } = await keyedDoor();
    door.setAccessRecord({ ...RECORD, notice: "KEEP OUT!" });
    const r = await exit.canTraverse(stranger);
    expect(r.reason).toMatch(/^.+ is locked\. KEEP OUT!$/i);
  });

  it("⭐ a holder of the named seat passes the shut door, and the bolt stays thrown", async () => {
    const { door, exit } = await keyedDoor();
    hold(holder, seat(POST, "moderator"));
    expect((await exit.canTraverse(holder)).ok).toBe(true);
    expect(door.isLocked()).toBe(true);
  });

  it("a different seat at the same organization is not named", async () => {
    const { exit } = await keyedDoor();
    hold(holder, seat(POST, "editor-in-chief"));
    expect((await exit.canTraverse(holder)).ok).toBe(false);
  });

  it("⭐ a member of the named body passes (no position named)", async () => {
    const { exit } = await keyedDoor();
    hold(holder, seat(GUILD, "member"));
    expect((await exit.canTraverse(holder)).ok).toBe(true);
  });

  it("⭐⭐ access follows the seat live — quitting closes it in the same tick", async () => {
    const { exit } = await keyedDoor();
    hold(holder, seat(POST, "moderator"));
    expect((await exit.canTraverse(holder)).ok).toBe(true);
    for (const exited of ["quit", "fired", "vacated"] as const) {
      hold(holder, seat(POST, "moderator", exited));
      expect((await exit.canTraverse(holder)).ok, exited).toBe(false);
    }
    hold(holder, seat(POST, "moderator", "on-shift"));
    expect((await exit.canTraverse(holder)).ok).toBe(true);
  });

  it("lock / unlock follow the record: the named may, a stranger may not", async () => {
    const { door } = await keyedDoor();
    hold(holder, seat(GUILD, "member"));
    expect(TestHarnessApi.actAs(stranger, () => door.unlock(stranger))).toEqual({
      ok: false,
      reason: "no-key",
      facts: { target: door },
    });
    expect(TestHarnessApi.actAs(holder, () => door.unlock(holder)).ok).toBe(true);
    expect(door.isLocked()).toBe(false);
    expect(TestHarnessApi.actAs(holder, () => door.lock(holder)).ok).toBe(true);
    expect(door.isLocked()).toBe(true);
  });

  it("⛔ open does not open a bolted door — not even for the named", async () => {
    const { door } = await keyedDoor();
    hold(holder, seat(POST, "moderator"));
    expect(door.canOpen(holder).ok).toBe(false);
  });

  it("a thing that is not Employed is named by nothing", () => {
    const rec = new AccessRecord(RECORD);
    const lump = makeStuff(() => new Location());
    expect(rec.names(lump)).toBe(false);
    expect(new Lock("", "keycard", rec).opensFor(lump)).toBe(false);
  });
});

describe("a group entry — the members of a group kept at a path (paths W3c: a guild's roll is its one list)", () => {
  const ROLL = "/test/idea/the-guild/members";
  let members: string[];

  beforeEach(() => {
    seedKernelContentStore();
    members = [];
    vi.spyOn(GroupApi, "groupsOf").mockImplementation(async (keys) =>
      keys.some((k) => members.includes(k)) ? [{ path: ROLL, name: "members", members: [...members] }] : [],
    );
    vi.spyOn(GroupApi, "onMembershipChange").mockResolvedValue({ cancel: () => {} } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("parses alone and round-trips; a group beside an organization is refused", () => {
    expect(new AccessRecord({ admits: [{ group: ROLL }] }).toData()).toEqual({ admits: [{ group: ROLL }] });
    expect(() => new AccessRecord({ admits: [{ group: ROLL, organization: GUILD }] })).toThrow(TypeError);
    expect(() => new AccessRecord({ admits: [{ group: "members" }] })).toThrow(TypeError);
  });

  it("⭐ names a person on the group as their body reads it — and nobody once they are off it", async () => {
    const rec = new AccessRecord({ admits: [{ group: ROLL }] });
    const ada = makeStuffAtPath(() => new Member(), "/platform/agent/Avatar/ada");
    const key = ada.getIdentityPath() ?? "";
    expect(key).not.toBe("");
    await ada.refreshGroups();
    expect(rec.names(ada)).toBe(false);
    members = [key];
    await ada.refreshGroups();
    expect(rec.names(ada)).toBe(true);
    members = [];
    await ada.refreshGroups();
    expect(rec.names(ada)).toBe(false);
  });
});
