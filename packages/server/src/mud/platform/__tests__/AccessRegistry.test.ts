/**
 * AccessRegistry — the wizard (code-trust) axis: membership semantics
 * for `isWizard` and the `WIZARD_PLAYER_IDS` boot seed.
 *
 * Harness: an in-memory PersistenceManager (groups + templates share one
 * store, filtered by name/path), a hand-stamped Registry at
 * `/platform/idea/registry/AccessRegistry` whose `onCreate` mints the bootstrap groups,
 * and real `Avatar` instances (the `isWizard` predicate narrows on
 * `instanceof Avatar` + a non-empty playerId).
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { EXIT_KIND_TEST_ROWS } from '../../../mud/lib/security/__tests__/test-setup';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import OfficeRegistry from "../idea/registry/OfficeRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import ParcelRegistry from "../idea/registry/ParcelRegistry";
import Avatar from "../agent/PrimaryAvatar";
import { AccessApi } from "../../api/access";
import { CompactApi } from "../../api/compact";
import { ParcelApi } from "../../api/parcel";
import { GroupApi } from "../../api/group";
import { StuffApi } from "../../api/stuff";
import { SecurityError } from "../../lib/security/errors";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { Document } from "../../lib/persistence/Document";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";

interface Doc extends Record<string, unknown> {
  _id?: string;
  path?: string;
  name?: string;
  class?: string;
  data?: Record<string, unknown>;
  extent?: string;
  owner?: unknown;
}

function installInMemoryStore(initial: Doc[] = []): Doc[] {
  // ⭐ Every exit is a clone of a kind row and every boundary's anchor
  // pair is a clone too, so a store with no rows cannot build one.
  const store: Doc[] = [...(EXIT_KIND_TEST_ROWS as unknown as Doc[]), ...initial].map(
    (d, i) => ({ ...d, _id: String(i + 1) }),
  );
  const save = vi.fn(async (_collection: string, doc: Doc) => {
    const copy = { ...doc };
    if (copy._id) {
      const idx = store.findIndex((d) => d._id === copy._id);
      if (idx >= 0) store[idx] = copy;
      else store.push(copy);
      return copy._id!;
    }
    copy._id = String(store.length + 1);
    store.push(copy);
    return copy._id;
  });
  const find = vi.fn(
    async (_collection: string, query: Record<string, unknown>) => {
      if (typeof query.name === "string") {
        return store.filter((d) => d.name === query.name);
      }
      if (typeof query.extent === "string") {
        return store.filter((d) => d.extent === query.extent);
      }
      if (typeof query.path === "string") {
        return store.filter((d) => d.path === query.path);
      }
      if (
        typeof query.path === "object" &&
        query.path !== null &&
        "$regex" in (query.path as object)
      ) {
        const r = new RegExp((query.path as { $regex: string }).$regex);
        return store.filter(
          (d) => typeof d.path === "string" && r.test(d.path),
        );
      }
      return store.slice();
    },
  );
  const findById = vi.fn(async (_collection: string, id: string) =>
    store.find((d) => d._id === id) ?? null,
  );
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save,
    find,
    findById,
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  return store;
}


/** The office registry at its path, so office definitions read through the one door. */
function standOfficeRegistry(): void {
  CompactApi._resetOfficeRegistryRefForReload();
  makeStuffAtPath(() => new OfficeRegistry(), "/platform/idea/registry/OfficeRegistry");
}

async function bootRegistry(): Promise<AccessRegistry> {
  // The AccessRegistry's seeding talks to the GroupRegistry via
  // GroupApi.registry(); stand one up (providers register in its
  // onCreate) before AccessRegistry.onCreate runs.
  if (!StuffApi.findByTemplatePath("/platform/idea/registry/GroupRegistry")) {
    const groups = makeStuffAtPath(
      () => new GroupRegistry(),
      "/platform/idea/registry/GroupRegistry",
    );
    await groups.onCreate();
  }
  const reg = makeStuffAtPath(
    () => new AccessRegistry(),
    "/platform/idea/registry/AccessRegistry",
  );
  await reg.onCreate();
  return reg;
}

/** Stand up the ParcelRegistry (rebuilds its coverage index from the
 *  `parcels` rows in the shared store). Property 0a repointed the author
 *  scope + `can` onto it. */
async function bootParcelRegistry(): Promise<ParcelRegistry> {
  // `ParcelRecord.area` carries a QuantityMarshaller, so warming the
  // coverage index preloads it. No row here declares an area (null skips
  // the marshaller), so a no-op resolver suffices.
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
  const reg = makeStuffAtPath(
    () => new ParcelRegistry(),
    "/platform/idea/registry/ParcelRegistry",
  );
  await reg.onCreate();
  return reg;
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(
    () => new Avatar(),
    `/platform/agent/Avatar/${playerId}`,
  );
  av.setPlayerId(playerId);
  return av;
}

const ENV_KEY = "WIZARD_PLAYER_IDS";

describe("AccessRegistry — wizard axis", () => {
  let prevEnv: string | undefined;

  beforeEach(() => {
    prevEnv = process.env[ENV_KEY];
    delete process.env[ENV_KEY];
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
  });

  afterEach(() => {
    if (prevEnv === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = prevEnv;
    vi.restoreAllMocks();
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
  });

  it("isWizard is true for a wizards member, false otherwise", async () => {
    installInMemoryStore();
    await bootRegistry();

    // Add a member to the freshly-minted (empty) wizards group.
    const reg = await GroupApi.registry();
    const wizards = await reg.managed().findByName("wizards");
    expect(wizards).not.toBeNull();
    wizards!.addMember("/platform/agent/Avatar/alice");
    await wizards!.save();
    if (wizards!._id) reg.managed().fireChange(wizards!._id);

    const alice = makeAvatar("alice");
    const bob = makeAvatar("bob");
    expect(await AccessApi.isWizard(alice)).toBe(true);
    expect(await AccessApi.isWizard(bob)).toBe(false);
  });

  it("seeds members from WIZARD_PLAYER_IDS additively + idempotently", async () => {
    process.env[ENV_KEY] = " p1 , p2 ,, ";
    installInMemoryStore();
    await bootRegistry();

    const reg = await GroupApi.registry();
    let wizards = await reg.managed().findByName("wizards");
    expect(wizards!.memberIds.sort()).toEqual(["/platform/agent/Avatar/p1", "/platform/agent/Avatar/p2"]);

    // A second boot against the already-seeded group is a no-op (no
    // duplicates, members intact).
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
    await bootRegistry();
    const reg2 = await GroupApi.registry();
    wizards = await reg2.managed().findByName("wizards");
    expect(wizards!.memberIds.sort()).toEqual(["/platform/agent/Avatar/p1", "/platform/agent/Avatar/p2"]);
  });
});

const ARCH_ENV = "ARCHWIZARD_PLAYER_IDS";

describe("AccessRegistry — archwizard axis + wizard conferral", () => {
  let prevWiz: string | undefined;
  let prevArch: string | undefined;

  beforeEach(() => {
    prevWiz = process.env[ENV_KEY];
    prevArch = process.env[ARCH_ENV];
    delete process.env[ENV_KEY];
    delete process.env[ARCH_ENV];
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
  });

  afterEach(() => {
    if (prevWiz === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = prevWiz;
    if (prevArch === undefined) delete process.env[ARCH_ENV];
    else process.env[ARCH_ENV] = prevArch;
    vi.restoreAllMocks();
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
  });

  it("isArchwizard is true for an archwizards member, false otherwise", async () => {
    installInMemoryStore();
    await bootRegistry();

    const reg = await GroupApi.registry();
    const arch = await reg.managed().findByName("archwizards");
    expect(arch).not.toBeNull();
    arch!.addMember("/platform/agent/Avatar/boss");
    await arch!.save();
    if (arch!._id) reg.managed().fireChange(arch!._id);

    expect(await AccessApi.isArchwizard(makeAvatar("boss"))).toBe(true);
    expect(await AccessApi.isArchwizard(makeAvatar("rando"))).toBe(false);
  });

  it("⭐ an archwizard is a wizard, never stored (wizard-axis D17); a plain wizard is not an archwizard", async () => {
    installInMemoryStore();
    await bootRegistry();

    const reg = await GroupApi.registry();
    const arch = await reg.managed().findByName("archwizards");
    arch!.addMember("/platform/agent/Avatar/boss");
    await arch!.save();
    if (arch!._id) reg.managed().fireChange(arch!._id);
    const wiz = await reg.managed().findByName("wizards");
    wiz!.addMember("/platform/agent/Avatar/plain");
    await wiz!.save();
    if (wiz!._id) reg.managed().fireChange(wiz!._id);

    // boss is in `archwizards` only — and is a wizard by derivation.
    expect(await AccessApi.isWizard(makeAvatar("boss"))).toBe(true);
    // plain is in `wizards` only — the axis confers no conferral.
    expect(await AccessApi.isWizard(makeAvatar("plain"))).toBe(true);
    expect(await AccessApi.isArchwizard(makeAvatar("plain"))).toBe(false);
  });

  it("seeds archwizards from ARCHWIZARD_PLAYER_IDS", async () => {
    process.env[ARCH_ENV] = "boss1, boss2";
    installInMemoryStore();
    await bootRegistry();

    const reg = await GroupApi.registry();
    const arch = await reg.managed().findByName("archwizards");
    expect(arch!.memberIds.sort()).toEqual(["/platform/agent/Avatar/boss1", "/platform/agent/Avatar/boss2"]);
  });

  it("setWizardMembership is narrow-entry gated (rejects a caller other than the wizard grant/revoke controllers)", () => {
    // The facade carries FromModule(WizardGrantController | WizardRevokeController); a call from
    // this test module (not the controller) is denied synchronously.
    expect(() => AccessApi.setWizardMembership("alice", true)).toThrow(
      SecurityError,
    );
  });

  it("a wizards-membership change + fireChange invalidates the cache (next isWizard reflects it)", async () => {
    installInMemoryStore();
    await bootRegistry();

    const alice = makeAvatar("alice");
    expect(await AccessApi.isWizard(alice)).toBe(false); // warms the cache

    // The mechanism setWizardMembership relies on: mutate the group +
    // fireChange → the lazy wizard cache invalidates.
    const reg = await GroupApi.registry();
    const wizards = await reg.managed().findByName("wizards");
    wizards!.addMember("/platform/agent/Avatar/alice");
    await wizards!.save();
    reg.managed().fireChange(wizards!._id!);

    expect(await AccessApi.isWizard(alice)).toBe(true);
  });
});

/**
 * ⭐⭐ **The Prime Minister is always a wizard and an archwizard, and it
 * is DERIVED.**
 *
 * The world ships with no wizards and no seeded operator identities.
 * There is exactly one credential anywhere in the system — the
 * founder's provider id, read by `OfficeRegistry` — and all it does is
 * make the founder the default HOLDER of the offices until somebody is
 * seated explicitly. Everything downstream is playerIds.
 *
 * ⚠⚠ Derived rather than stored is the property under test. A stored
 * grant survives the handoff that was supposed to end it: hand the
 * office on and the old holder silently keeps code trust, because a
 * group row outlives the seat.
 */
describe("the Prime Minister backstop", () => {
  beforeEach(() => {
    delete process.env[ENV_KEY];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("⚠ keys on an office that actually exists", async () => {
    // The registry names the seat as a string literal. If the
    // governance vocabulary renames it, the backstop would point at
    // nothing and silently confer nothing at all.
    standOfficeRegistry();
    expect(await CompactApi.office("prime-minister")).toBeTruthy();
  });

  it("makes the office-holder a wizard AND an archwizard", async () => {
    installInMemoryStore();
    await bootRegistry();
    const pm = makeAvatar("pm");
    vi.spyOn(CompactApi, "holdsOffice").mockImplementation(
      async (_subject, key) => key === "prime-minister",
    );

    expect(await AccessApi.isWizard(pm)).toBe(true);
    expect(await AccessApi.isArchwizard(pm)).toBe(true);
  });

  it("⚠⚠ confers nothing on somebody who does not hold it", async () => {
    installInMemoryStore();
    await bootRegistry();
    const other = makeAvatar("other");
    vi.spyOn(CompactApi, "holdsOffice").mockResolvedValue(false);

    expect(await AccessApi.isWizard(other)).toBe(false);
    expect(await AccessApi.isArchwizard(other)).toBe(false);
  });

  it("⭐ follows the seat — asked every time, never stored", async () => {
    /*
     * The whole reason it is derived. A stored grant would leave the
     * old holder with code trust after the office moved on.
     */
    installInMemoryStore();
    await bootRegistry();
    const holder = makeAvatar("holder");
    let seated = true;
    vi.spyOn(CompactApi, "holdsOffice").mockImplementation(async () => seated);

    expect(await AccessApi.isWizard(holder)).toBe(true);
    seated = false; // the seat is handed on
    expect(await AccessApi.isWizard(holder)).toBe(false);
  });

  it("⚠ fails closed when the governance substrate is not up", async () => {
    // A backstop layered on top of the ordinary group answer must not
    // turn a plain "no" into a throw at a security gate.
    installInMemoryStore();
    await bootRegistry();
    const someone = makeAvatar("someone");
    vi.spyOn(CompactApi, "holdsOffice").mockRejectedValue(
      new Error("governance not up"),
    );

    expect(await AccessApi.isWizard(someone)).toBe(false);
  });

  it("⚠ an explicit wizard needs no office read at all", async () => {
    // The group cache is consulted FIRST, so the backstop costs an
    // ordinary wizard nothing.
    installInMemoryStore();
    await bootRegistry();
    const reg = await GroupApi.registry();
    const wizards = await reg.managed().findByName("wizards");
    wizards!.addMember("/platform/agent/Avatar/plain");
    await wizards!.save();
    if (wizards!._id) reg.managed().fireChange(wizards!._id);

    const holdsOffice = vi.spyOn(CompactApi, "holdsOffice");
    const plain = makeAvatar("plain");

    expect(await AccessApi.isWizard(plain)).toBe(true);
    expect(holdsOffice).not.toHaveBeenCalled();
  });
});
