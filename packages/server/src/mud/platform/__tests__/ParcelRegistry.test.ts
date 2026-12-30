/**
 * ParcelRegistry / ParcelApi — the real-property title substrate
 * (property phase 0a). Covers the `ownerOf` resolution chain (title →
 * self-home → state), the sparse hierarchy (longest-prefix coverage),
 * `subdivide` / `transfer` with the append-only chain-of-title log, the
 * owner-ref mint-or-find, the narrow-entry gate, and the load-bearing
 * `can` / `canMutateZone` regression over a group-owned parcel (the
 * lounge/Terminus shape).
 *
 * Harness: a multi-collection in-memory PersistenceManager (parcels /
 * parcel_events / groups share a keyed store), the three registries
 * (Group → Parcel → Access) stood up in dependency order, and real
 * `Avatar` / `FolderZone` instances.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import ParcelRegistry from "../idea/registry/ParcelRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import AccessRegistry from "../idea/registry/AccessRegistry";
import Avatar from "../agent/PrimaryAvatar";
import FolderZone from "../idea/zone/FolderZone";
import { ParcelApi } from "../../api/parcel";
import { AccessApi } from "../../api/access";
import { GroupApi } from "../../api/group";
import { StuffApi } from "../../api/stuff";
import { ExecutionContextApi } from "../../api/execution-context";
import { SecurityError } from "../../lib/security/errors";
import { ParcelRecord, type ParcelOwner } from "../../lib/parcel/ParcelRecord";
import { LandUses, type LandUse } from "../../lib/parcel/LandUse";
import { Quantity } from "../../lib/quantity";
import { ParcelEvent } from "../../lib/parcel/ParcelEvent";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { Document } from "../../lib/persistence/Document";
import { installKeptFake } from "../../lib/document/__tests__/kept-fake";
import {
  asModule,
  makeStuffAtPath,
  withRootContext,
} from "../../lib/security/__tests__/test-setup";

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
  installKeptFake();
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

}

function seedParcel(entry: {
  extent: string;
  zonePath?: string;
  owner: ParcelOwner;
  parentParcel?: string | null;
  landUse?: LandUse | null;
  areaM2?: number;
  feeder?: string;
  powerBand?: string | null;
  waterSource?: string;
  wasteSink?: string;
  powerSource?: string;
  powerOrder?: string[];
  demandResponse?: boolean;
  powerPayer?: string;
  amenities?: Record<string, unknown>;
  amenitiesAt?: Record<string, Record<string, unknown>>;
}): void {
  col("parcels").push({
    _id: `seed-${++idCounter}`,
    extent: entry.extent,
    zonePath: entry.zonePath ?? entry.extent,
    owner: entry.owner,
    parentParcel: entry.parentParcel ?? null,
    grants: [],
    allowance: null,
    landUse: entry.landUse ?? null,
    area: entry.areaM2 ?? 0,
    feeder: entry.feeder ?? "",
    powerBand: entry.powerBand ?? null,
    waterSource: entry.waterSource ?? "",
    ...(entry.wasteSink !== undefined ? { wasteSink: entry.wasteSink } : {}),
    ...(entry.powerSource !== undefined ? { powerSource: entry.powerSource } : {}),
    ...(entry.powerOrder !== undefined ? { powerOrder: entry.powerOrder } : {}),
    ...(entry.demandResponse !== undefined ? { demandResponse: entry.demandResponse } : {}),
    ...(entry.powerPayer !== undefined ? { powerPayer: entry.powerPayer } : {}),
    ...(entry.amenities !== undefined ? { amenities: entry.amenities } : {}),
    ...(entry.amenitiesAt !== undefined ? { amenitiesAt: entry.amenitiesAt } : {}),
  });
}

/**
 * Seed a row the way a record written BEFORE land use existed looks: no
 * `landUse` / `area` keys at all. There is live parcel data, so the
 * backward-compatible load is a real requirement, not a hypothetical.
 */
function seedLegacyParcel(entry: {
  extent: string;
  owner: ParcelOwner;
  parentParcel?: string | null;
}): void {
  col("parcels").push({
    _id: `seed-${++idCounter}`,
    extent: entry.extent,
    zonePath: entry.extent,
    owner: entry.owner,
    parentParcel: entry.parentParcel ?? null,
    grants: [],
    allowance: null,
  });
}

async function boot(): Promise<void> {
  if (!StuffApi.findByTemplatePath("/platform/idea/registry/GroupRegistry")) {
    const groups = makeStuffAtPath(
      () => new GroupRegistry(),
      "/platform/idea/registry/GroupRegistry",
    );
    await groups.onCreate();
  }
  const parcels = makeStuffAtPath(
    () => new ParcelRegistry(),
    "/platform/idea/registry/ParcelRegistry",
  );
  await parcels.onCreate();
}

async function bootWithAccess(): Promise<void> {
  await boot();
  const access = makeStuffAtPath(
    () => new AccessRegistry(),
    "/platform/idea/registry/AccessRegistry",
  );
  await access.onCreate();
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

/**
 * Put a player on the group kept at `lounge`'s path (else `/test/groups/<name>`);
 * `owner` (paths D5: the owner role is retired) also titles the GROUP's own
 * path to them — the pen `canMutateZone` asks of a group-held extent.
 */
async function addGroupMember(
  name: string,
  playerId: string,
  role: "owner" | "admin" | "member" = "member",
): Promise<void> {
  const path = name === "lounge" ? "/world/lounge/groups/lounge" : `/test/groups/${name}`;
  await GroupApi.ensureMemberForTest(path, `/platform/agent/Avatar/${playerId}`, role === "admin" ? "admin" : "member");
  if (role === "owner") {
    await ParcelApi.grant({ extent: path, holder: { kind: "player", templatePath: `/platform/agent/Avatar/${playerId}` } });
  }
}

function reset(): void {
  vi.restoreAllMocks();
  ParcelApi._resetRegistryRefForReload();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
}

describe("ParcelApi.ownerOf — the resolution chain", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("rung 1 — an explicit parcel title (covering, longest-prefix)", async () => {
    seedParcel({ extent: "/world/lounge", owner: { kind: "group", path: "/world/lounge/groups/lounge" } });
    await boot();
    const owner = await ParcelApi.ownerOf("/world/lounge/place/bar/stool");
    expect(owner).toEqual({ kind: "group", path: "/world/lounge/groups/lounge" });
  });

  it("rung 2 — self-home identity, with NO parcels row", async () => {
    await boot();
    const owner = await ParcelApi.ownerOf("/home/iris/scripts/wave");
    expect(owner).toEqual({ kind: "player", templatePath: "/home/iris" });
    // No row was created for the self-home resolution.
    expect(await ParcelRecord.findByExtent("/home/iris")).toBeNull();
    expect(col("parcels").length).toBe(0);
  });

  it("untitled content is UNTITLED — null, no state default (content-packs wave 3)", async () => {
    await boot();
    expect(await ParcelApi.ownerOf("/world/nowhere/thing")).toBeNull();
  });

  it("an explicit title overrides self-home (title wins)", async () => {
    seedParcel({ extent: "/home/shared", owner: { kind: "group", path: "/test/groups/commons" } });
    await boot();
    const owner = await ParcelApi.ownerOf("/home/shared/room");
    expect(owner).toEqual({ kind: "group", path: "/test/groups/commons" });
  });

  it("the empty path is untitled too", async () => {
    await boot();
    expect(await ParcelApi.ownerOf("")).toBeNull();
  });
});

describe("ParcelApi — the sparse hierarchy (coverage)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("resolves a nested path to the closest parcel-bearing ancestor", async () => {
    seedParcel({ extent: "/a", owner: { kind: "group", path: "/test/groups/g1" } });
    seedParcel({ extent: "/a/b/c", owner: { kind: "group", path: "/test/groups/g2" } });
    await boot();

    // Deep under the inner carve-out → the inner parcel.
    const inner = await ParcelApi.coveringParcelOf("/a/b/c/d/e");
    expect(inner?.getExtent()).toBe("/a/b/c");
    // Under the outer parcel but outside the carve-out → the outer parcel.
    const outer = await ParcelApi.coveringParcelOf("/a/x/y");
    expect(outer?.getExtent()).toBe("/a");
  });

  it("a zone with no row inherits its governing parcel's owner", async () => {
    seedParcel({ extent: "/a", owner: { kind: "group", path: "/test/groups/g1" } });
    await boot();
    // /a/deep has no row of its own → inherits /a.
    expect(await ParcelApi.ownerOf("/a/deep/room")).toEqual({
      kind: "group",
      path: "/test/groups/g1",
    });
  });
});

describe("ParcelApi.subdivide", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("mints a child row (inherited owner + parentParcel) and a genesis event", async () => {
    seedParcel({ extent: "/world/lounge", owner: { kind: "group", path: "/world/lounge/groups/lounge" } });
    await boot();

    const actor = makeAvatar("dave");
    await withRootContext(null, "test", () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return ParcelApi.subdivide("/world/lounge/east-wing", "/world/lounge", {
        kind: "group",
        path: "/world/lounge/groups/lounge",
      });
    });

    const child = await ParcelApi.coveringParcelOf("/world/lounge/east-wing/x");
    expect(child?.getExtent()).toBe("/world/lounge/east-wing");
    expect(child?.getParentParcel()).toBe("/world/lounge");
    expect(child?.getOwner()).toEqual({ kind: "group", path: "/world/lounge/groups/lounge" });

    const events = await ParcelEvent.findByExtent("/world/lounge/east-wing");
    expect(events).toHaveLength(1);
    expect(events[0]!.event).toBe("subdivide");
    expect(events[0]!.actor).toBe("/platform/agent/Avatar/dave");
  });
});

describe("ParcelApi.transfer — chain of title", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("moves the title, logs the handoff, and keeps the prior owner recoverable", async () => {
    seedParcel({ extent: "/plot/17", owner: { kind: "group", path: "/world/lounge/groups/lounge" } });
    await boot();

    const actor = makeAvatar("dave");
    const updated = await withRootContext(null, "test", () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return ParcelApi.transfer("/plot/17", {
        kind: "player",
        templatePath: "/platform/agent/Avatar/alice",
      });
    });

    // Current state reflects the new owner.
    expect(updated?.getOwner()).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/alice",
    });
    expect(await ParcelApi.ownerOf("/plot/17")).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/alice",
    });

    // The append-only log preserves the lineage — never a destructive
    // overwrite: the prior owner (the lounge group) is still on the record.
    const events = await ParcelEvent.findByExtent("/plot/17");
    expect(events).toHaveLength(1);
    expect(events[0]!.event).toBe("transfer");
    expect(events[0]!.from).toEqual({ kind: "group", path: "/world/lounge/groups/lounge" });
    expect(events[0]!.to).toEqual({
      kind: "player",
      templatePath: "/platform/agent/Avatar/alice",
    });
    expect(events[0]!.actor).toBe("/platform/agent/Avatar/dave");
  });

  it("returns null when no parcel claims the extent", async () => {
    await boot();
    expect(
      await ParcelApi.transfer("/nope", { kind: "group", path: "/test/groups/commons" }),
    ).toBeNull();
  });
});

describe("ParcelRegistry — the narrow-entry gate", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("denies a caller outside the parcel subsystem", async () => {
    await boot();
    const reg = StuffApi.findByTemplatePath<ParcelRegistry>("/platform/idea/registry/ParcelRegistry");
    expect(reg).not.toBeNull();
    // A direct call from this test module (not ParcelApi) is denied.
    expect(() => reg!.coveringParcelOf("/x")).toThrow(SecurityError);
  });
});

describe("ParcelApi — the lease (use-grant) surface", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("grant → hasUseGrant true; heldUnitOf returns it; another holder false", async () => {
    seedParcel({
      extent: "/dorms/f1-r1",
      owner: { kind: "group", path: "/test/groups/duncan" },
      parentParcel: "/dorms",
    });
    await boot();

    expect(await ParcelApi.grantUse("/dorms/f1-r1", "/platform/agent/Avatar/iris", null)).toBe(true);
    expect(await ParcelApi.hasUseGrant("/dorms/f1-r1", "/platform/agent/Avatar/iris")).toBe(true);
    expect(await ParcelApi.hasUseGrant("/dorms/f1-r1", "/platform/agent/Avatar/bob")).toBe(false);

    const held = await ParcelApi.heldUnitOf("/platform/agent/Avatar/iris");
    expect(held?.getExtent()).toBe("/dorms/f1-r1");
    expect(await ParcelApi.heldUnitOf("/platform/agent/Avatar/bob")).toBeNull();
  });

  it("a past-expiry grant is inactive; revoke clears it", async () => {
    seedParcel({
      extent: "/dorms/f1-r2",
      owner: { kind: "group", path: "/test/groups/duncan" },
      parentParcel: "/dorms",
    });
    await boot();

    await ParcelApi.grantUse("/dorms/f1-r2", "/platform/agent/Avatar/iris", Date.now() - 1000);
    expect(await ParcelApi.hasUseGrant("/dorms/f1-r2", "/platform/agent/Avatar/iris")).toBe(false);

    // A fresh indefinite grant, then revoke.
    await ParcelApi.grantUse("/dorms/f1-r2", "/platform/agent/Avatar/iris", null);
    expect(await ParcelApi.hasUseGrant("/dorms/f1-r2", "/platform/agent/Avatar/iris")).toBe(true);
    expect(await ParcelApi.revokeUse("/dorms/f1-r2", "/platform/agent/Avatar/iris")).toBe(true);
    expect(await ParcelApi.hasUseGrant("/dorms/f1-r2", "/platform/agent/Avatar/iris")).toBe(false);
  });

  it("grant persists through save / findByExtent", async () => {
    seedParcel({
      extent: "/dorms/f1-r3",
      owner: { kind: "group", path: "/test/groups/duncan" },
      parentParcel: "/dorms",
    });
    await boot();
    await ParcelApi.grantUse("/dorms/f1-r3", "/platform/agent/Avatar/iris", null);

    const row = await ParcelRecord.findByExtent("/dorms/f1-r3");
    expect(row?.getGrants()).toHaveLength(1);
    expect(row?.getGrants()[0]?.holder).toBe("/platform/agent/Avatar/iris");
    expect(row?.getGrants()[0]?.kind).toBe("lease");
  });

  it("grantUse returns false when no parcel claims the extent", async () => {
    await boot();
    expect(await ParcelApi.grantUse("/nope", "/platform/agent/Avatar/iris", null)).toBe(false);
  });
});

describe("ParcelApi — child enumeration + retire (unit provisioning)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("childParcelsOf returns exactly the minted unit rows; retire frees a slot", async () => {
    seedParcel({ extent: "/dorms", owner: { kind: "group", path: "/test/groups/duncan" } });
    seedParcel({
      extent: "/dorms/f1-r1",
      owner: { kind: "group", path: "/test/groups/duncan" },
      parentParcel: "/dorms",
    });
    seedParcel({
      extent: "/dorms/f1-r2",
      owner: { kind: "group", path: "/test/groups/duncan" },
      parentParcel: "/dorms",
    });
    await boot();

    const kids = await ParcelApi.childParcelsOf("/dorms");
    expect(kids.map((k) => k.getExtent()).sort()).toEqual([
      "/dorms/f1-r1",
      "/dorms/f1-r2",
    ]);

    await ParcelApi.retire("/dorms/f1-r1");
    const after = await ParcelApi.childParcelsOf("/dorms");
    expect(after.map((k) => k.getExtent())).toEqual(["/dorms/f1-r2"]);
    // The freed extent can be re-minted (a fresh subdivide reuses the gap).
    expect(await ParcelRecord.findByExtent("/dorms/f1-r1")).toBeNull();
  });
});

describe("ParcelRecord — slot helpers (pure)", () => {
  it("round-trips (floor, pos) through the extent encoding", () => {
    const extent = ParcelRecord.extentForSlot("/dorms", 2, 7);
    expect(extent).toBe("/dorms/f2-r7");
    expect(ParcelRecord.slotOfExtent(extent)).toEqual({ floor: 2, pos: 7 });
  });

  it("slotOfExtent returns null for a non-slot leaf", () => {
    expect(ParcelRecord.slotOfExtent("/dorms/lobby")).toBeNull();
    expect(ParcelRecord.slotOfExtent("/dorms")).toBeNull();
  });

  it("activeGrantFor / hasActiveGrant honor expiry", () => {
    const rec = new ParcelRecord();
    rec.grants = [
      { kind: "lease", holder: "a", grantedAt: 0, expiresAt: null },
      { kind: "lease", holder: "b", grantedAt: 0, expiresAt: 100 },
    ];
    expect(ParcelRecord.hasActiveGrant(rec, "a", 999)).toBe(true);
    expect(ParcelRecord.hasActiveGrant(rec, "b", 50)).toBe(true);
    expect(ParcelRecord.hasActiveGrant(rec, "b", 150)).toBe(false);
    expect(ParcelRecord.hasActiveGrant(rec, "c", 0)).toBe(false);
  });
});

describe("AccessApi — can / canMutateZone over a parcel-owned slice (regression)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  /** A FolderZone resource at a templatePath (the access `resource`). */
  function zoneAt(path: string): FolderZone {
    return makeStuffAtPath(() => new FolderZone(), path);
  }

  it("can(): a group-owner member is permitted; a non-member is denied", async () => {
    seedParcel({ extent: "/world/lounge", owner: { kind: "group", path: "/world/lounge/groups/lounge" } });
    await bootWithAccess();
    await addGroupMember("lounge", "member1", "member");

    const resource = zoneAt("/world/lounge");
    expect(await AccessApi.can(makeAvatar("member1"), "write", resource)).toBe(true);
    expect(await AccessApi.can(makeAvatar("stranger"), "write", resource)).toBe(false);
    expect(await AccessApi.can(null, "write", resource)).toBe(false);
  });

  it("canMutateZone(): only the pen at the GROUP's own path passes — a member does not (paths D5)", async () => {
    seedParcel({ extent: "/world/lounge", owner: { kind: "group", path: "/world/lounge/groups/lounge" } });
    await bootWithAccess();
    await addGroupMember("lounge", "boss", "owner");
    await addGroupMember("lounge", "hand", "member");

    const zone = zoneAt("/world/lounge");
    expect(await AccessApi.canMutateZone(makeAvatar("boss"), zone)).toBe(true);
    expect(await AccessApi.canMutateZone(makeAvatar("hand"), zone)).toBe(false);
    expect(await AccessApi.canMutateZone(makeAvatar("stranger"), zone)).toBe(false);
  });

  it("a player-owned parcel authorizes exactly that individual (transferred title)", async () => {
    seedParcel({
      extent: "/plot/17",
      owner: { kind: "player", templatePath: "/platform/agent/Avatar/alice" },
    });
    await bootWithAccess();

    const zone = zoneAt("/plot/17");
    expect(await AccessApi.can(makeAvatar("alice"), "write", zone)).toBe(true);
    expect(await AccessApi.canMutateZone(makeAvatar("alice"), zone)).toBe(true);
    expect(await AccessApi.can(makeAvatar("bob"), "write", zone)).toBe(false);
  });

  it("untitled content admits NOBODY — every can fails closed (content-packs wave 3)", async () => {
    await bootWithAccess();
    await addGroupMember("commons", "anyone", "owner");

    const zone = zoneAt("/world/unowned");
    expect(await AccessApi.canMutateZone(makeAvatar("anyone"), zone)).toBe(false);
    expect(await AccessApi.canMutateZone(makeAvatar("stranger"), zone)).toBe(false);
    expect(await AccessApi.can(makeAvatar("anyone"), "write", zone)).toBe(false);
  });
});

describe("ParcelApi.landUseOf — longest-prefix zoning", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("answers a parcel's own declared use", async () => {
    seedParcel({
      extent: "/world/terminus/city/registry",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      landUse: "civic",
    });
    await boot();

    expect(ParcelApi.landUseOf("/world/terminus/city/registry")).toBe("civic");
  });

  it("inherits a covering parcel's use for ground inside it", async () => {
    seedParcel({
      extent: "/world/terminus/city/registry",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      landUse: "civic",
    });
    await boot();

    // No row of its own — the coverage trie's longest prefix answers.
    expect(ParcelApi.landUseOf("/world/terminus/city/registry/office")).toBe(
      "civic",
    );
  });

  it("⭐ walks parentParcel upward when the nearest row declares nothing", async () => {
    seedParcel({
      extent: "/world/hills",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "residential",
    });
    seedParcel({
      extent: "/world/hills/lot-1",
      owner: { kind: "player", templatePath: "/platform/agent/Avatar/alice" },
      parentParcel: "/world/hills",
      landUse: null, // explicit "inherit"
    });
    await boot();

    expect(ParcelApi.landUseOf("/world/hills/lot-1")).toBe("residential");
  });

  it("an explicit child use OVERRIDES its parent's", async () => {
    seedParcel({
      extent: "/world/hills",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "residential",
    });
    seedParcel({
      extent: "/world/hills/back-forty",
      owner: { kind: "group", path: "/test/groups/commons" },
      parentParcel: "/world/hills",
      landUse: "agricultural",
    });
    await boot();

    expect(ParcelApi.landUseOf("/world/hills/back-forty")).toBe("agricultural");
    expect(ParcelApi.landUseOf("/world/hills")).toBe("residential");
  });

  it("unclaimed ground answers wild", async () => {
    await boot();
    expect(ParcelApi.landUseOf("/world/nowhere")).toBe("wild");
  });

  it("⭐ a path-branch row with no use answers wild — so cultivation is refused", async () => {
    // /studio and /stuff/idea/lounge are titles over the TEMPLATE TREE, not
    // ground. They must not read as cultivable merely because nobody
    // thought to zone them. This is the fail-closed default in situ.
    seedParcel({ extent: "/studio", owner: { kind: "group", path: "/test/groups/commons" } });
    seedParcel({
      extent: "/stuff/idea/lounge",
      owner: { kind: "group", path: "/world/lounge/groups/lounge" },
    });
    await boot();

    expect(ParcelApi.landUseOf("/studio")).toBe("wild");
    expect(ParcelApi.landUseOf("/studio/some-group")).toBe("wild");
    expect(ParcelApi.landUseOf("/stuff/idea/lounge")).toBe("wild");
    expect(ParcelApi.cultivationScaleAt("/studio")).toBe("none");
    expect(ParcelApi.cultivationScaleAt("/stuff/idea/lounge")).toBe("none");
  });

  it("reports the cultivation scale for zoned ground", async () => {
    seedParcel({
      extent: "/world/hills",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "residential",
    });
    seedParcel({
      extent: "/world/farmland",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "agricultural",
    });
    await boot();

    expect(ParcelApi.cultivationScaleAt("/world/hills/yard")).toBe("bed");
    expect(ParcelApi.cultivationScaleAt("/world/farmland")).toBe("field");
  });

  it("⭐ a record written before land use existed loads and inherits", async () => {
    // There IS live parcel data. A row with no `landUse` key at all must
    // load cleanly and answer by inheritance, not throw or read as junk.
    seedParcel({
      extent: "/world/terminus",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      landUse: "commercial",
    });
    seedLegacyParcel({
      extent: "/world/terminus/city/general-store",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      parentParcel: "/world/terminus",
    });
    await boot();

    const record = await ParcelApi.coveringParcelOf(
      "/world/terminus/city/general-store",
    );
    expect(record?.getLandUse()).toBeNull();
    expect(record?.getArea()).toBe(0);
    expect(ParcelApi.landUseOf("/world/terminus/city/general-store")).toBe(
      "commercial",
    );
  });
});

describe("ParcelApi.powerOf — the meter read (energy build)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("answers a parcel's own band and feeder", async () => {
    seedParcel({
      extent: "/world/terminus/city/mayfield-row",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      landUse: "residential",
      feeder: "terminus-main:mayfield",
      powerBand: "domestic",
    });
    await boot();

    const p = ParcelApi.powerOf("/world/terminus/city/mayfield-row");
    expect(p.band).toBe("domestic");
    expect(p.feeder).toBe("terminus-main:mayfield");
  });

  it("⭐ inherits the band and feeder from a covering parcel", async () => {
    seedParcel({
      extent: "/world/terminus/city/mayfield-row",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      landUse: "residential",
      feeder: "terminus-main:mayfield",
      powerBand: "domestic",
    });
    await boot();

    // A room inside the parcel with no row of its own.
    const p = ParcelApi.powerOf("/world/terminus/city/mayfield-row/seznick-house/lobby");
    expect(p.band).toBe("domestic");
    expect(p.feeder).toBe("terminus-main:mayfield");
  });

  it("⭐ a band and a feeder may inherit from DIFFERENT levels", async () => {
    // The district cites the feeder; the lot declares the band.
    seedParcel({
      extent: "/world/terminus/city/mayfield-row",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      feeder: "terminus-main:mayfield",
    });
    seedParcel({
      extent: "/world/terminus/city/mayfield-row/seznick-house",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      parentParcel: "/world/terminus/city/mayfield-row",
      powerBand: "domestic",
    });
    await boot();

    const p = ParcelApi.powerOf("/world/terminus/city/mayfield-row/seznick-house");
    expect(p.band).toBe("domestic"); // its own
    expect(p.feeder).toBe("terminus-main:mayfield"); // the district's
  });

  it("⭐ the payer a city's parcel names covers every premises under it; none named, the holder pays", async () => {
    // The owner, 2026-12-12: the Treasury pays Saxonberg's electricity.
    seedParcel({
      extent: "/world/saxonberg",
      owner: { kind: "organization", templatePath: "/compact/executive/organization/prime-minister" },
      powerPayer: "/compact/executive/organization/treasury",
    });
    seedParcel({
      extent: "/world/saxonberg/post/place/post",
      owner: { kind: "organization", templatePath: "/world/saxonberg/post/idea/saxonberg-post" },
      parentParcel: "/world/saxonberg",
      feeder: "saxonberg-main:square",
      powerBand: "commercial",
    });
    seedParcel({
      extent: "/world/market-street/shop",
      owner: { kind: "group", path: "/test/groups/market-street" },
      feeder: "market-street:alley",
      powerBand: "commercial",
    });
    await boot();

    const post = ParcelApi.powerOf("/world/saxonberg/post/place/post");
    expect(post.payer).toBe("/compact/executive/organization/treasury");
    expect(post.premises).toBe("/world/saxonberg/post/place/post"); // a payer makes no premises
    expect(ParcelApi.powerOf("/world/market-street/shop").payer).toBeNull();
  });

  it("⚠ ground nothing reaches or declares reads off-grid with no line", async () => {
    await boot();
    const p = ParcelApi.powerOf("/world/nowhere");
    expect(p.band).toBe("off-grid");
    expect(p.feeder).toBe("");
    expect(p.premises).toBeNull(); // no meter: nothing declares
    expect(p.source).toBeNull();
  });

  it("⭐ the premises is the first row up the walk that declares a band or a feeder (power-utility)", async () => {
    // The realm declares the band; the store declares its feeder; a room
    // inside the store has a row of its own that declares nothing.
    seedParcel({
      extent: "/world/terminus",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      powerBand: "commercial",
    });
    seedParcel({
      extent: "/world/terminus/city/general-store",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      parentParcel: "/world/terminus",
      feeder: "terminus-main:avenue",
    });
    seedParcel({
      extent: "/world/terminus/city/general-store/back-room",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      parentParcel: "/world/terminus/city/general-store",
    });
    await boot();

    const room = ParcelApi.powerOf("/world/terminus/city/general-store/back-room/shelf");
    expect(room.premises).toBe("/world/terminus/city/general-store"); // its feeder's row
    expect(room.band).toBe("commercial"); // inherited from the realm
    expect(room.feeder).toBe("terminus-main:avenue");
    expect(room.source).toBeNull(); // nothing on the walk names one

    // The realm root is its own premises where nothing below declares.
    expect(ParcelApi.powerOf("/world/terminus/square").premises).toBe("/world/terminus");
  });

  it("⭐ a premises' own power source: alone, or a backup beside its feeder (S11)", async () => {
    seedParcel({
      extent: "/world/testbed/cottage",
      owner: { kind: "group", path: "/world/terminus/groups/testbed" },
      powerBand: "domestic",
      powerSource: "/world/testbed/thing/mana-converter/cottage-converter",
    });
    seedParcel({
      extent: "/world/testbed/clinic",
      owner: { kind: "group", path: "/world/terminus/groups/testbed" },
      powerBand: "commercial",
      feeder: "testbed-line:lane",
      powerSource: "/world/testbed/thing/mana-converter/generator",
    });
    await boot();
    // Alone: the source is the whole supply, and the claim is the premises.
    const cottage = ParcelApi.powerOf("/world/testbed/cottage/kitchen");
    expect(cottage.source).toBe("/world/testbed/thing/mana-converter/cottage-converter");
    expect(cottage.feeder).toBe("");
    expect(cottage.premises).toBe("/world/testbed/cottage");
    // Beside a feeder: a backup.
    const clinic = ParcelApi.powerOf("/world/testbed/clinic");
    expect(clinic.source).toBe("/world/testbed/thing/mana-converter/generator");
    expect(clinic.feeder).toBe("testbed-line:lane");
    const record = ParcelApi.coveringParcelOfSync("/world/testbed/clinic")!;
    expect(() => record.setPowerSource("generator")).toThrow(/absolute template path/);
  });

  it("⭐ a premises' meter seeds: an authored order and enrollment, empty and false by default (S11)", async () => {
    seedParcel({
      extent: "/world/terminus/city/general-store",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      feeder: "terminus-main:avenue",
      powerOrder: ["/world/terminus/city/general-store/thing/shop-light"],
      demandResponse: true,
    });
    seedParcel({
      extent: "/world/terminus/city/infirmary",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      feeder: "terminus-main:avenue",
    });
    await boot();
    const store = ParcelApi.coveringParcelOfSync("/world/terminus/city/general-store")!;
    expect(store.getPowerOrder()).toEqual(["/world/terminus/city/general-store/thing/shop-light"]);
    expect(store.getDemandResponse()).toBe(true);
    // A row that says nothing — every shipped claim — is empty and unenrolled.
    const infirmary = ParcelApi.coveringParcelOfSync("/world/terminus/city/infirmary")!;
    expect(infirmary.getPowerOrder()).toEqual([]);
    expect(infirmary.getDemandResponse()).toBe(false);
    expect(() => infirmary.setPowerOrder(["shop-light"])).toThrow(/absolute template paths/);
  });

  it("off-grid is a first-class declaration, not the absence of one", async () => {
    seedParcel({
      extent: "/world/terminus/hills/hinkley-hills",
      owner: { kind: "group", path: "/test/groups/hinkley" },
      landUse: "residential",
      powerBand: "off-grid",
    });
    await boot();
    expect(ParcelApi.powerOf("/world/terminus/hills/hinkley-hills/lot-1").band).toBe(
      "off-grid",
    );
  });

  it("⭐ parcelsOnFeeder indexes the citing rows", async () => {
    seedParcel({
      extent: "/world/terminus/city/mayfield-row",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      feeder: "terminus-main:mayfield",
    });
    seedParcel({
      extent: "/world/terminus/city/counting-houses",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      feeder: "terminus-main:mayfield",
    });
    seedParcel({
      extent: "/world/terminus/city/wharfside",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      feeder: "terminus-main:bank",
    });
    await boot();

    const on = await ParcelApi.parcelsOnFeeder("terminus-main:mayfield");
    expect(on.map((r) => r.getExtent()).sort()).toEqual([
      "/world/terminus/city/counting-houses",
      "/world/terminus/city/mayfield-row",
    ]);
  });

  it("citeFeeder writes and reindexes", async () => {
    seedParcel({
      extent: "/world/terminus/city/registry",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
    });
    await boot();

    await withRootContext(null, "test", () =>
      ParcelApi.citeFeeder("/world/terminus/city/registry", "terminus-main:square"),
    );
    expect(ParcelApi.powerOf("/world/terminus/city/registry").feeder).toBe(
      "terminus-main:square",
    );
    const on = await ParcelApi.parcelsOnFeeder("terminus-main:square");
    expect(on).toHaveLength(1);
  });
});

describe("ParcelApi.waterOf — the premises water citation (water-supply D1)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  const MAIN = "/world/terminus/city/wharfside/thing/city-intake";

  it("answers a parcel's own citation, and a room inherits it", async () => {
    seedParcel({
      extent: "/world/terminus/city/mayfield-row",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      waterSource: MAIN,
    });
    await boot();
    expect(ParcelApi.waterOf("/world/terminus/city/mayfield-row").source).toBe(MAIN);
    expect(
      ParcelApi.waterOf("/world/terminus/city/mayfield-row/seznick-house/bath").source,
    ).toBe(MAIN);
  });

  it("⭐ `none` stops the walk — a declared dry premises under a served district", async () => {
    seedParcel({
      extent: "/world/terminus/hills/hinkley-hills",
      owner: { kind: "group", path: "/test/groups/hinkley" },
      waterSource: "/world/terminus/hills/hinkley-hills/thing/district-tank",
    });
    seedParcel({
      extent: "/world/terminus/hills/hinkley-hills/lots/lot-1",
      owner: { kind: "group", path: "/test/groups/hinkley" },
      parentParcel: "/world/terminus/hills/hinkley-hills",
      waterSource: "none",
    });
    await boot();
    expect(
      ParcelApi.waterOf("/world/terminus/hills/hinkley-hills/lots/lot-1/kitchen").source,
    ).toBe("none");
  });

  it("ground nobody cites reads '' (a tap reads unplumbed)", async () => {
    await boot();
    expect(ParcelApi.waterOf("/world/nowhere").source).toBe("");
  });

  it("⭐ citeWaterSource writes, reindexes, and the next read sees it", async () => {
    seedParcel({
      extent: "/world/terminus/hills/hinkley-hills/lots/lot-2",
      owner: { kind: "group", path: "/test/groups/hinkley" },
      waterSource: "none",
    });
    await boot();
    await withRootContext(null, "test", () =>
      ParcelApi.citeWaterSource("/world/terminus/hills/hinkley-hills/lots/lot-2", MAIN),
    );
    expect(
      ParcelApi.waterOf("/world/terminus/hills/hinkley-hills/lots/lot-2/kitchen").source,
    ).toBe(MAIN);
    const on = await ParcelApi.parcelsOnWaterSource(MAIN);
    expect(on.map((r) => r.getExtent())).toEqual([
      "/world/terminus/hills/hinkley-hills/lots/lot-2",
    ]);
  });

  it("a malformed citation throws naming the value", () => {
    const record = new ParcelRecord();
    expect(() => record.setWaterSource("city-intake")).toThrow(/city-intake/);
  });
});

describe("ParcelApi.wasteOf — the premises drain citation (sanitation D9)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  const OUTFALL = "/world/terminus/city/wharfside/thing/city-outfall";

  it("answers a parcel's own citation, and a room inherits it up the parent walk", async () => {
    seedParcel({
      extent: "/world/terminus/city/mayfield-row",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      wasteSink: OUTFALL,
    });
    seedParcel({
      extent: "/world/terminus/city/mayfield-row/seznick-house",
      owner: { kind: "group", path: "/world/terminus/groups/terminus" },
      parentParcel: "/world/terminus/city/mayfield-row",
    });
    await boot();
    expect(ParcelApi.wasteOf("/world/terminus/city/mayfield-row/seznick-house/place/bathroom").sink).toBe(OUTFALL);
  });

  it("`none` stops the walk; ground nobody cites reads ''", async () => {
    seedParcel({
      extent: "/world/terminus/hills/hinkley-hills",
      owner: { kind: "group", path: "/test/groups/hinkley" },
      wasteSink: OUTFALL,
    });
    seedParcel({
      extent: "/world/terminus/hills/hinkley-hills/lots/lot-1",
      owner: { kind: "group", path: "/test/groups/hinkley" },
      parentParcel: "/world/terminus/hills/hinkley-hills",
      wasteSink: "none",
    });
    await boot();
    expect(ParcelApi.wasteOf("/world/terminus/hills/hinkley-hills/lots/lot-1/bathroom").sink).toBe("none");
    expect(ParcelApi.wasteOf("/world/nowhere").sink).toBe("");
  });

  it("a malformed citation throws naming the value", () => {
    expect(() => new ParcelRecord().setWasteSink("city-outfall")).toThrow(/city-outfall/);
  });
});

describe("ParcelApi.amenityOf — where you go, the premises' word (sanitation D14, review R1d)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  const ELSEWHERE = "The nearest is the public convenience on the market square.";
  const TOWN = { kind: "group", path: "/test/groups/town" } as const;

  async function town(): Promise<void> {
    seedParcel({ extent: "/town", owner: TOWN, amenities: { restroom: { elsewhere: ELSEWHERE } } });
    seedParcel({
      extent: "/town/shops",
      owner: TOWN,
      parentParcel: "/town",
      amenitiesAt: {
        "/town/shops/shop": { restroom: "none" },
        "/town/shops/cafe": { restroom: { via: "north" } },
      },
    });
    seedParcel({ extent: "/wild", owner: TOWN, amenitiesAt: { "/wild/hut": { restroom: "none" } } });
    await boot();
  }

  it("a place that says nothing answers with its premises' elsewhere, up the parent walk", async () => {
    await town();
    expect(ParcelApi.amenityOf("/town/shops/hall", "restroom", "/town/shops/hall")).toEqual({
      via: null,
      answer: { kind: "elsewhere", words: ELSEWHERE, at: null },
    });
  });

  it("⭐ none names the first elsewhere above it as the nearest", async () => {
    await town();
    expect(ParcelApi.amenityOf("/town/shops/shop", "restroom", "/town/shops/shop").answer).toEqual({
      kind: "none",
      nearest: ELSEWHERE,
    });
  });

  it("none with nothing above: no nearest; nothing at all: unanswered", async () => {
    await town();
    expect(ParcelApi.amenityOf("/wild/hut", "restroom", "/wild/hut").answer).toEqual({ kind: "none", nearest: null });
    expect(ParcelApi.amenityOf("/wild/glade", "restroom", "/wild/glade").answer).toEqual({ kind: "unanswered" });
    expect(ParcelApi.amenityOf("/nowhere", "restroom").answer).toEqual({ kind: "unanswered" });
  });

  it("⭐ a place's entry names its way (the place says it, not the way), and what stands without it", async () => {
    await town();
    expect(ParcelApi.amenityOf("/town/shops/cafe", "restroom", "/town/shops/cafe")).toEqual({
      via: "north",
      answer: { kind: "elsewhere", words: ELSEWHERE, at: null },
    });
  });

  it("⭐ a keyed room asks by its premises and its template path (risk 3)", async () => {
    await town();
    expect(ParcelApi.amenityOf("/town/shops/cafe/unit-1", "restroom", "/town/shops/cafe").via).toBe("north");
  });

  it("a claim's amenities reach a new row, and fill an existing row that says nothing — never overwrite one", async () => {
    await boot();
    await ParcelApi.grant({
      extent: "/town",
      holder: TOWN,
      amenities: { restroom: { elsewhere: ELSEWHERE } },
      amenitiesAt: { "/town/shop": { restroom: "none" } },
    });
    expect(ParcelApi.amenityOf("/town/shop", "restroom", "/town/shop").answer).toEqual({ kind: "none", nearest: ELSEWHERE });
    await ParcelApi.grant({ extent: "/town", holder: TOWN, amenities: { restroom: "none" } });
    expect(ParcelApi.amenityOf("/town/hall", "restroom", "/town/hall").answer).toEqual({
      kind: "elsewhere",
      words: ELSEWHERE,
      at: null,
    });
  });

  it("a malformed record throws: a premises names no way, a place entry stays under the extent", () => {
    const record = new ParcelRecord();
    record.extent = "/town";
    expect(() => record.setAmenities({ restroom: { via: "north" } })).toThrow(/a premises has no ways/);
    expect(() => record.setAmenitiesAt({ "/elsewhere/shop": { restroom: "none" } })).toThrow(/\/elsewhere\/shop/);
    expect(() => record.setAmenitiesAt({ "/town/shop": { shower: "none" } })).toThrow(/not one of restroom/);
  });
});

describe("ParcelRecord — land use and area on the row", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("refuses an unknown land use on the setter path, naming it", () => {
    const record = new ParcelRecord();
    expect(() => record.setLandUse("recreational")).toThrow(/recreational/);
    expect(record.getLandUse()).toBeNull();
  });

  it("accepts null to restore inheritance", () => {
    const record = new ParcelRecord();
    record.setLandUse("civic");
    expect(record.getLandUse()).toBe("civic");
    record.setLandUse(null);
    expect(record.getLandUse()).toBeNull();
  });

  it("⭐ area round-trips, and bands for display", async () => {
    seedParcel({
      extent: "/world/hills/lot-1",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "residential",
      areaM2: 1_200,
    });
    await boot();

    const record = await ParcelApi.coveringParcelOf("/world/hills/lot-1");
    const area = record?.getArea();
    expect(area).toBe(1_200);
    // …and it bands for display rather than showing the raw figure.
    expect(Quantity.of(area!, "m²").tag("lot")).toBe("a quarter-acre lot");
  });
});

describe("ParcelApi.subdivide — zoning constrains the lot", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  async function subdivide(
    childPath: string,
    parentExtent: string,
    opts?: { landUse?: LandUse | null; areaM2?: number },
  ) {
    const actor = makeAvatar("dave");
    return withRootContext(null, "test", () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return ParcelApi.subdivide(
        childPath,
        parentExtent,
        { kind: "group", path: "/test/groups/commons" },
        opts?.areaM2 ?? 0,
        1,
        opts?.landUse ?? null,
      );
    });
  }

  it("stamps the declared use and area on the child row", async () => {
    seedParcel({
      extent: "/world/hills",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "residential",
    });
    await boot();

    await subdivide("/world/hills/lot-1", "/world/hills", {
      landUse: "residential",
      areaM2: 1_200,
    });

    const child = await ParcelApi.coveringParcelOf("/world/hills/lot-1");
    expect(child?.getLandUse()).toBe("residential");
    expect(child?.getArea()).toBe(1_200);
  });

  it("⭐ refuses a lot outside its use's area band, naming both", async () => {
    seedParcel({
      extent: "/world/hills",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "residential",
    });
    await boot();

    const band = LandUses.areaBandOf("residential");
    await expect(
      subdivide("/world/hills/absurd", "/world/hills", {
        landUse: "residential",
        areaM2: band.max + 1,
      }),
    ).rejects.toThrow(/residential/);

    // …and NOTHING was written — a refusal leaves no row behind.
    expect(await ParcelApi.coveringParcelOf("/world/hills/absurd")).toBe(
      (await ParcelApi.coveringParcelOf("/world/hills")),
    );
  });

  it("checks the band against the INHERITED use when none is declared", async () => {
    seedParcel({
      extent: "/world/farmland",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "agricultural",
    });
    await boot();

    // 3 m² is fine for a civic bench and absurd for a farm; the child
    // declares no use, so agricultural's band is the one that applies.
    await expect(
      subdivide("/world/farmland/sliver", "/world/farmland", { areaM2: 3 }),
    ).rejects.toThrow(/agricultural/);
  });

  it("leaves use and area untouched when opts is omitted (existing callers)", async () => {
    seedParcel({
      extent: "/world/lounge",
      owner: { kind: "group", path: "/world/lounge/groups/lounge" },
    });
    await boot();

    await subdivide("/world/lounge/east-wing", "/world/lounge");

    const child = await ParcelApi.coveringParcelOf("/world/lounge/east-wing");
    expect(child?.getLandUse()).toBeNull();
    expect(child?.getArea()).toBe(0);
    // …and it still inherits, so the walk is unaffected.
    expect(ParcelApi.landUseOf("/world/lounge/east-wing")).toBe("wild");
  });

  it("⭐ nothing reconciles area against rooms", async () => {
    // The guard against someone later 'helpfully' deriving parcel area
    // from room geometry. A parcel's area is a DECLARED land-tenure fact;
    // Location.getSizeScale() is a photometric denominator. Adding,
    // removing or resizing rooms inside a parcel must not move it.
    seedParcel({
      extent: "/world/hills",
      owner: { kind: "group", path: "/test/groups/commons" },
      landUse: "residential",
      areaM2: 1_200,
    });
    await boot();

    const before = (await ParcelApi.coveringParcelOf("/world/hills"))!;
    expect(before.getArea()).toBe(1_200);

    // Stand up zones inside the parcel — the closest thing to "adding
    // rooms" the title layer can even observe.
    makeStuffAtPath(() => new FolderZone(), "/world/hills/yard");
    makeStuffAtPath(() => new FolderZone(), "/world/hills/shed");

    const after = (await ParcelApi.coveringParcelOf("/world/hills"))!;
    expect(after.getArea()).toBe(1_200);
  });
});

/**
 * ⭐ sweep-2 K14 — the titled extents are TRACKED by the title acts, never
 * walked at the read. Each read is checked against a recount over the
 * rows themselves (the store is the source of truth), after every kind of
 * act that moves a key.
 */
describe("ParcelRegistry — the tracked extents (sweep-2 K14)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  const IRIS = "/platform/agent/Avatar/iris";
  const BOB = "/platform/agent/Avatar/bob";
  const DUNCAN: ParcelOwner = { kind: "group", path: "/test/groups/duncan" };

  /** The recount: rows whose stored grants name `holder` and are active now. */
  function recountHeld(holder: string): string[] {
    const now = Date.now();
    return col("parcels")
      .filter((d) =>
        ((d.grants as Array<{ holder: string; expiresAt: number | null }>) ?? []).some(
          (g) => g.holder === holder && (g.expiresAt === null || g.expiresAt > now),
        ),
      )
      .map((d) => d.extent as string)
      .sort();
  }

  /** The recount: rows whose stored owner is `owner`. */
  function recountOwned(owner: ParcelOwner): string[] {
    return col("parcels")
      .filter((d) => JSON.stringify(d.owner) === JSON.stringify(owner))
      .map((d) => d.extent as string)
      .sort();
  }

  it("a holder's units follow grantUse, revokeUse and retire — and never walk the rows", async () => {
    for (const r of ["r1", "r2", "r3"]) {
      seedParcel({ extent: `/dorms/f1-${r}`, owner: DUNCAN, parentParcel: "/dorms" });
    }
    await boot();
    await ParcelApi.grantUse("/dorms/f1-r1", IRIS, null);
    await ParcelApi.grantUse("/dorms/f1-r2", IRIS, null);
    await ParcelApi.grantUse("/dorms/f1-r3", BOB, null);
    await ParcelApi.grantUse("/dorms/f1-r3", IRIS, Date.now() - 1000); // lapsed

    const findAll = vi.spyOn(ParcelRecord, "findAll");
    const held = async (h: string): Promise<string[]> =>
      (await ParcelApi.heldUnitsOf(h)).map((r) => r.getExtent()).sort();
    expect(await held(IRIS)).toEqual(recountHeld(IRIS));
    expect(await held(IRIS)).toEqual(["/dorms/f1-r1", "/dorms/f1-r2"]);
    expect(await held(BOB)).toEqual(recountHeld(BOB));

    await ParcelApi.revokeUse("/dorms/f1-r1", IRIS);
    expect(await held(IRIS)).toEqual(recountHeld(IRIS));
    expect((await ParcelApi.heldUnitOf(IRIS, "/dorms"))?.getExtent()).toBe("/dorms/f1-r2");

    await ParcelApi.retire("/dorms/f1-r2");
    expect(await held(IRIS)).toEqual([]);
    expect(await ParcelApi.heldUnitOf(IRIS)).toBeNull();
    // ⭐ The read is a bucket: no read above reached for every row.
    expect(findAll).not.toHaveBeenCalled();
  });

  it("an owner's extents follow subdivide and transfer; the seller's bucket empties", async () => {
    seedParcel({ extent: "/hills", owner: DUNCAN });
    await boot();
    await ParcelApi.subdivide("/hills/lot-1", "/hills", DUNCAN);
    await ParcelApi.subdivide("/hills/lot-2", "/hills", DUNCAN);
    const iris: ParcelOwner = { kind: "player", templatePath: IRIS };

    await ParcelApi.transfer("/hills/lot-1", iris);
    expect((await ParcelApi.extentsOwnedBy(iris)).sort()).toEqual(recountOwned(iris));
    expect((await ParcelApi.extentsOwnedBy(iris)).sort()).toEqual(["/hills/lot-1"]);
    expect((await ParcelApi.extentsOwnedBy(DUNCAN)).sort()).toEqual(recountOwned(DUNCAN));
    expect((await ParcelApi.extentsOwnedBy(DUNCAN)).sort()).toEqual(["/hills", "/hills/lot-2"]);
  });

  it("asks each INSTITUTION once and never a person; an emptied institution is no longer asked", async () => {
    const guild: ParcelOwner = { kind: "organization", templatePath: "/guild/masons" };
    seedParcel({ extent: "/yard", owner: guild });
    seedParcel({ extent: "/yard/shed", owner: guild });
    seedParcel({ extent: "/plot", owner: { kind: "player", templatePath: IRIS } });
    seedParcel({ extent: "/hall", owner: DUNCAN });
    await boot();

    const ACCESS = "/platform/idea/registry/AccessRegistry";
    const asked: string[] = [];
    const held = await asModule(ACCESS, () => ParcelApi.institutionExtentsHeldBy(async (owner) => {
      asked.push(owner.kind === "group" ? owner.path : owner.kind === "office" ? owner.office : owner.templatePath);
      return owner.kind === "organization";
    }));
    expect(held.sort()).toEqual(["/yard", "/yard/shed"]);
    expect(asked.sort()).toEqual(["/guild/masons", "/test/groups/duncan"]);

    // The guild sells both: it holds nothing, so it is not asked again.
    await ParcelApi.transfer("/yard", { kind: "player", templatePath: BOB });
    await ParcelApi.transfer("/yard/shed", { kind: "player", templatePath: BOB });
    asked.length = 0;
    expect(await asModule(ACCESS, () => ParcelApi.institutionExtentsHeldBy(async (o) => (asked.push(o.kind), true)))).toEqual(["/hall"]);
    // …and it is the access layer's question alone.
    expect(() => ParcelApi.institutionExtentsHeldBy(async () => true)).toThrow(/denied/);
    expect(asked).toEqual(["group"]);
  });

  it("⭐ an institution granted land while the others are asked keeps its place on the list", async () => {
    const guild: ParcelOwner = { kind: "organization", templatePath: "/guild/masons" };
    seedParcel({ extent: "/yard", owner: guild });
    seedParcel({ extent: "/hall", owner: DUNCAN });
    await boot();
    const ACCESS = "/platform/idea/registry/AccessRegistry";
    // Read once, so what follows is tracked and not found.
    await asModule(ACCESS, () => ParcelApi.institutionExtentsHeldBy(async () => false));
    // The guild sells its yard: it holds nothing, and is dropped when next read…
    await ParcelApi.transfer("/yard", { kind: "player", templatePath: BOB });
    await asModule(ACCESS, () => ParcelApi.institutionExtentsHeldBy(async () => {
      // …and is given it back while somebody else is asked.
      if ((await ParcelApi.ownerOf("/yard"))?.kind !== "organization") await ParcelApi.transfer("/yard", guild);
      return true;
    }));
    expect((await asModule(ACCESS, () => ParcelApi.institutionExtentsHeldBy(async () => true))).sort()).toEqual(["/hall", "/yard"]);
  });

  it("a re-cited reach moves its key (it went stale on an already-covered row)", async () => {
    seedParcel({ extent: "/bank/lot", owner: DUNCAN });
    await boot();
    await ParcelApi.citeReach("/bank/lot", "/stuff/idea/Watercourse/kestrel/upper");
    expect((await ParcelApi.parcelsOnReach("/stuff/idea/Watercourse/kestrel/upper")).map((r) => r.getExtent())).toEqual(["/bank/lot"]);
    await ParcelApi.citeReach("/bank/lot", "/stuff/idea/Watercourse/kestrel/lower");
    expect(await ParcelApi.parcelsOnReach("/stuff/idea/Watercourse/kestrel/upper")).toEqual([]);
    expect((await ParcelApi.parcelsOnReach("/stuff/idea/Watercourse/kestrel/lower")).map((r) => r.getExtent())).toEqual(["/bank/lot"]);
  });

  it("a rebuilt coverage index brings the tracked extents to the rows (a reset store)", async () => {
    seedParcel({ extent: "/a", owner: DUNCAN });
    seedParcel({ extent: "/b", owner: DUNCAN });
    await boot();
    expect((await ParcelApi.extentsOwnedBy(DUNCAN)).sort()).toEqual(["/a", "/b"]);
    store.set("parcels", col("parcels").filter((d) => d.extent !== "/a"));
    await ParcelApi.rebuildCoverageIndex();
    expect((await ParcelApi.extentsOwnedBy(DUNCAN)).sort()).toEqual(recountOwned(DUNCAN));
    expect(await ParcelApi.extentsOwnedBy(DUNCAN)).toEqual(["/b"]);
  });
});

describe("a title written while the rows are read again (sweep-2 D235)", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("⭐⭐ a grant and a lease survive the re-read, and a plot retired then stays retired", async () => {
    const owner: ParcelOwner = { kind: "group", path: "/test/groups/town" };
    for (const extent of ["/world/a", "/world/b"]) seedParcel({ extent, owner });
    await boot();
    const rows = await ParcelRecord.findAll();
    let read = (_rows: ParcelRecord[]): void => undefined;
    vi.spyOn(ParcelRecord, "findAll").mockImplementationOnce(() => new Promise((r) => { read = r as never; }) as never);
    const reread = ParcelApi.rebuildCoverageIndex();
    await new Promise((r) => setImmediate(r));
    await ParcelApi.grant({ extent: "/world/c", holder: owner });
    await ParcelApi.grantUse("/world/a", "/platform/agent/Avatar/iris", null);
    await ParcelApi.retire("/world/b");
    read(rows);
    await reread;
    expect(await ParcelApi.ownerOf("/world/c/room")).toEqual(owner);
    expect(await ParcelApi.hasUseGrant("/world/a", "/platform/agent/Avatar/iris")).toBe(true);
    expect((await ParcelApi.heldUnitOf("/platform/agent/Avatar/iris"))?.getExtent()).toBe("/world/a");
    expect(await ParcelApi.coveringParcelOf("/world/b")).toBeNull();
  });
});
