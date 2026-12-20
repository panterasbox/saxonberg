/**
 * `ParcelApi.grant` — the content installer's title seam (content-packs
 * wave 3): a fresh extent is written with a `grant` event and indexed; the
 * same holder is `kept` with no event; a different holder is decided by the
 * chain of title — a group that only ever held it by a
 * pack's grant is `regranted`, anyone else (a buyer) is a `conflict` with
 * the row untouched; a malformed landUse throws.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import ParcelRegistry from "../idea/registry/ParcelRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import { ParcelApi } from "../../api/parcel";
import { AccessApi } from "../../api/access";
import { StuffApi } from "../../api/stuff";
import { ParcelRecord, type ParcelOwner } from "../../lib/parcel/ParcelRecord";
import { ParcelEvent } from "../../lib/parcel/ParcelEvent";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";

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
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save: vi.fn(async (collection: string, doc: Doc) => {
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
    }),
    find: vi.fn(async (collection: string, query: Record<string, unknown>) => {
      const arr = col(collection);
      const keys = Object.keys(query);
      if (keys.length === 0) return arr.slice();
      return arr.filter((d) => keys.every((k) => d[k] === query[k]));
    }),
    findById: vi.fn(
      async (collection: string, id: string) =>
        col(collection).find((d) => d._id === id) ?? null,
    ),
    delete: vi.fn(async () => undefined),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
}

function seedParcel(extent: string, owner: ParcelOwner): void {
  col("parcels").push({
    _id: `seed-${++idCounter}`,
    extent,
    zonePath: extent,
    owner,
    parentParcel: null,
    grants: [],
    allowance: null,
    landUse: null,
    area: 0,
  });
}

async function boot(): Promise<void> {
  const groups = makeStuffAtPath(() => new GroupRegistry(), "/platform/idea/registry/GroupRegistry");
  await groups.onCreate();
  const parcels = makeStuffAtPath(() => new ParcelRegistry(), "/platform/idea/registry/ParcelRegistry");
  await parcels.onCreate();
}

function reset(): void {
  vi.restoreAllMocks();
  ParcelApi._resetRegistryRefForReload();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
}

const EXECUTIVE: ParcelOwner = { kind: "organization", templatePath: "/compact/executive/organization/prime-minister" };

describe("ParcelApi.grant", () => {
  beforeEach(() => {
    reset();
    installStore();
  });
  afterEach(reset);

  it("a fresh extent → granted: row + `grant` event + indexed", async () => {
    await boot();
    const r = await ParcelApi.grant({ extent: "/stuff", holder: EXECUTIVE });
    expect(r).toEqual({ outcome: "granted", holder: EXECUTIVE });
    const row = await ParcelRecord.findByExtent("/stuff");
    expect(row?.getOwner()).toEqual(EXECUTIVE);
    expect(row?.getZonePath()).toBe("/stuff");
    const events = await ParcelEvent.findByExtent("/stuff");
    expect(events).toHaveLength(1);
    expect(events[0]!.event).toBe("grant");
    expect(events[0]!.from).toBeNull();
    expect(events[0]!.to).toEqual(EXECUTIVE);
    // Indexed: the covering lookup sees it without a rebuild.
    expect(await ParcelApi.ownerOf("/stuff/thing/gear/hat")).toEqual(EXECUTIVE);
  });

  it("carries landUse / areaM2 / parentParcel through", async () => {
    await boot();
    await ParcelApi.grant({ extent: "/studio/hills", holder: { kind: "group", path: "/test/groups/hills" }, landUse: "residential", areaM2: 240000 });
    const r = await ParcelApi.grant({ extent: "/studio/hills/lot-1", holder: { kind: "group", path: "/test/groups/hills" }, parentParcel: "/studio/hills", landUse: "residential", areaM2: 1000 });
    expect(r.outcome).toBe("granted");
    const lot = await ParcelRecord.findByExtent("/studio/hills/lot-1");
    expect(lot?.getParentParcel()).toBe("/studio/hills");
    expect(lot?.getLandUse()).toBe("residential");
    expect(lot?.getArea()).toBe(1000);
  });

  it("the same holder → kept: no write, no event", async () => {
    seedParcel("/wiki", { kind: "group", path: "/platform/groups/wiki-editors" });
    await boot();
    const r = await ParcelApi.grant({ extent: "/wiki", holder: { kind: "group", path: "/platform/groups/wiki-editors" } });
    expect(r.outcome).toBe("kept");
    expect(await ParcelEvent.findByExtent("/wiki")).toHaveLength(0);
    expect(col("parcels")).toHaveLength(1);
  });

  it("the same organization holder → kept", async () => {
    seedParcel("/stuff", EXECUTIVE);
    await boot();
    expect((await ParcelApi.grant({ extent: "/stuff", holder: EXECUTIVE })).outcome).toBe("kept");
  });

  // ⭐⭐ The drift rule (#46): a group that only ever held the
  // title by a pack's grant is a former pack holder, and nobody bought the
  // ground — the title follows the claim. Anyone else holding it is a sale.

  it("⭐ drift, case 1: a group holder with no event at all → regranted: owner moved, a `grant` event from the old holder", async () => {
    seedParcel("/studio/lounge", { kind: "group", path: "/test/groups/lounge" });
    await boot();
    const TERMINUS: ParcelOwner = { kind: "group", path: "/test/groups/terminus" };
    const r = await ParcelApi.grant({ extent: "/studio/lounge", holder: TERMINUS });
    expect(r).toEqual({ outcome: "regranted", holder: TERMINUS });
    expect(await ParcelApi.ownerOf("/studio/lounge/bar")).toEqual(TERMINUS);
    expect((await ParcelRecord.findByExtent("/studio/lounge"))?.getOwner()).toEqual(TERMINUS);
    const events = await ParcelEvent.findByExtent("/studio/lounge");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ event: "grant", from: { kind: "group", path: "/test/groups/lounge" }, to: TERMINUS });
    // Granted again under the new holder: kept, nothing more written.
    expect((await ParcelApi.grant({ extent: "/studio/lounge", holder: TERMINUS })).outcome).toBe("kept");
    expect(await ParcelEvent.findByExtent("/studio/lounge")).toHaveLength(1);
  });

  it("⭐ drift, case 2: a group whose last owner-changing event is a `grant` → regranted (a publish after it changes nobody)", async () => {
    seedParcel("/corpo/goodkin", { kind: "group", path: "/test/groups/goodkin" });
    col("parcel_events").push(
      { extent: "/corpo/goodkin", event: "grant", from: null, to: { kind: "group", path: "/test/groups/goodkin" }, actor: "", at: 1 },
      { extent: "/corpo/goodkin", event: "publish", from: { kind: "group", path: "/test/groups/goodkin" }, to: { kind: "group", path: "/test/groups/goodkin" }, actor: "", at: 2 },
    );
    await boot();
    const GOODKIN: ParcelOwner = { kind: "organization", templatePath: "/corpo/goodkin/organization" };
    expect(await ParcelApi.grant({ extent: "/corpo/goodkin", holder: GOODKIN })).toEqual({ outcome: "regranted", holder: GOODKIN });
    expect(await ParcelApi.ownerOf("/corpo/goodkin/x")).toEqual(GOODKIN);
    // ⭐ The firm's claim covers its marks (paths W5): the pen over
    // `/corpo/goodkin/brands/<mark>` is the claim on `/corpo/goodkin`.
    expect(await ParcelApi.ownerOf("/corpo/goodkin/brands/goodkin-reserve")).toEqual(GOODKIN);
    const events = await ParcelEvent.findByExtent("/corpo/goodkin");
    expect(events.map((e) => e.event)).toEqual(["grant", "publish", "grant"]);
    expect(events[2]!.from).toEqual({ kind: "group", path: "/test/groups/goodkin" });
  });

  it("⭐ drift, case 3: a group that received the title by `transfer` bought it → conflict: no write, no event", async () => {
    seedParcel("/studio", { kind: "group", path: "/test/groups/somebody" });
    col("parcel_events").push(
      { extent: "/studio", event: "grant", from: null, to: EXECUTIVE, actor: "", at: 1 },
      { extent: "/studio", event: "transfer", from: EXECUTIVE, to: { kind: "group", path: "/test/groups/somebody" }, actor: "", at: 2 },
    );
    await boot();
    expect(await ParcelApi.grant({ extent: "/studio", holder: EXECUTIVE })).toEqual({
      outcome: "conflict",
      holder: { kind: "group", path: "/test/groups/somebody" },
    });
    expect(await ParcelApi.ownerOf("/studio/x")).toEqual({ kind: "group", path: "/test/groups/somebody" });
    expect(await ParcelEvent.findByExtent("/studio")).toHaveLength(2);
  });

  it("⭐ drift, case 4: a player or an organization holding it is a sale, whatever its chain says → conflict", async () => {
    const BUYER: ParcelOwner = { kind: "player", templatePath: "/platform/agent/Avatar/buyer" };
    const FIRM: ParcelOwner = { kind: "organization", templatePath: "/corpo/firm" };
    seedParcel("/studio/hills", BUYER);
    seedParcel("/studio/vale", FIRM);
    col("parcel_events").push({ extent: "/studio/hills", event: "grant", from: null, to: BUYER, actor: "", at: 1 });
    await boot();
    const HILLS: ParcelOwner = { kind: "group", path: "/test/groups/hills" };
    expect(await ParcelApi.grant({ extent: "/studio/hills", holder: HILLS })).toEqual({ outcome: "conflict", holder: BUYER });
    expect(await ParcelApi.grant({ extent: "/studio/vale", holder: HILLS })).toEqual({ outcome: "conflict", holder: FIRM });
    expect(await ParcelApi.ownerOf("/studio/hills/x")).toEqual(BUYER);
    expect(await ParcelApi.ownerOf("/studio/vale/x")).toEqual(FIRM);
    expect(await ParcelEvent.findByExtent("/studio/hills")).toHaveLength(1);
    expect(await ParcelEvent.findByExtent("/studio/vale")).toHaveLength(0);
  });

  it("malformed claims throw: unknown landUse, non-positive area, no holder key", async () => {
    await boot();
    await expect(
      ParcelApi.grant({ extent: "/x", holder: { kind: "group", path: "/test/groups/g" }, landUse: "spaceport" as never }),
    ).rejects.toThrow(/unknown landUse/);
    await expect(
      ParcelApi.grant({ extent: "/x", holder: { kind: "group", path: "/test/groups/g" }, areaM2: 0 }),
    ).rejects.toThrow(/non-positive/);
    await expect(
      ParcelApi.grant({ extent: "/x", holder: { kind: "group", path: "lounge" } }),
    ).rejects.toThrow(/needs the group's path/);
    expect(col("parcels")).toHaveLength(0);
  });

  it("mints the registry when none is resident (the grant path mints)", async () => {
    const groups = makeStuffAtPath(() => new GroupRegistry(), "/platform/idea/registry/GroupRegistry");
    await groups.onCreate();
    // No ParcelRegistry mounted; a template-backed singleton clone is not
    // available in this harness, so the mint path is exercised through the
    // StuffApi.singleton seam.
    const mint = vi.spyOn(StuffApi, "singleton").mockImplementation(async () => {
      const reg = makeStuffAtPath(() => new ParcelRegistry(), "/platform/idea/registry/ParcelRegistry");
      await reg.onCreate();
      return reg as never;
    });
    const r = await ParcelApi.grant({ extent: "/stuff", holder: EXECUTIVE });
    expect(r.outcome).toBe("granted");
    expect(mint).toHaveBeenCalledWith("/platform/idea/registry/ParcelRegistry");
    expect(StuffApi.findByTemplatePath("/platform/idea/registry/ParcelRegistry")).not.toBeNull();
  });
});
