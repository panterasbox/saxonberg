/**
 * `/ops` (archive plan D18, review question P23): a pen outside the game is
 * read by the SEAT that holds its title — not the organization's staff, not
 * the proprietor test (which carries the Prime Minister's override) — and a
 * readers setting governs it only when filed at or under the extent of the
 * title that covers it.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import Avatar from "../agent/PrimaryAvatar";
import { AccessApi, type ReadersAnswer } from "../../api/access";
import { ParcelApi } from "../../api/parcel";
import { GroupApi } from "../../api/group";
import { StuffApi } from "../../api/stuff";
import { MixinApi } from "../../api/mixin";
import { PlayerApi } from "../../api/player";
import { DocumentApi } from "../../api/document";
import { ExecutionContextApi } from "../../api/execution-context";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import { Refusal } from "../../lib/errors";
import { Stuff } from "../../lib/stuff/Stuff";
import { findDocuments } from "../../lib/document/__tests__/document-query";
import { EmploymentApi } from "../../api/employment";
import type { PrincipalRef } from "../../lib/employment/Authority";

type Doc = Record<string, unknown> & { _id?: string };

let store: Map<string, Doc[]>;

function rowsOf(c: string): Doc[] {
  if (!store.has(c)) store.set(c, []);
  return store.get(c)!;
}

function installInMemoryStore(): void {
  store = new Map();
  let seq = 0;
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save: vi.fn(async (c: string, doc: Doc) => {
      const rows = rowsOf(c);
      const id = doc._id ?? `id-${++seq}`;
      const i = rows.findIndex((d) => d._id === id);
      if (i >= 0) rows[i] = { ...doc, _id: id };
      else rows.push({ ...doc, _id: id });
      return id;
    }),
    find: vi.fn(async (c: string, q: Doc, o?: { sort?: Record<string, 1 | -1>; limit?: number }) =>
      c === "documents"
        ? findDocuments(rowsOf(c), q, o)
        : rowsOf(c).filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)),
    ),
    findById: vi.fn(async (c: string, id: string) => rowsOf(c).find((d) => d._id === id) ?? null),
    delete: vi.fn(async (c: string, id: string) => {
      const rows = rowsOf(c);
      const i = rows.findIndex((d) => d._id === id);
      if (i >= 0) rows.splice(i, 1);
      return i >= 0;
    }),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
}

async function bootRegistry(): Promise<AccessRegistry> {
  const groups = makeStuffAtPath(() => new GroupRegistry(), "/platform/idea/registry/GroupRegistry");
  await groups.onCreate();
  const reg = makeStuffAtPath(() => new AccessRegistry(), "/platform/idea/registry/AccessRegistry");
  await reg.onCreate();
  return reg;
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

function as<T>(who: Stuff | null, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, "test", fn, {
    acting: who === null ? { boundary: "test" } : { actor: who },
  }) as Promise<T>;
}

function asSystem<T>(fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, "test", fn, { acting: { system: "test" } }) as Promise<T>;
}

function expectRefusal(answer: ReadersAnswer | Refusal, code: string): void {
  expect(answer).toBeInstanceOf(Refusal);
  expect((answer as Refusal).reason).toBe(code);
}


let pm: Avatar;
let wren: Avatar;
let press: Avatar;
let stranger: Avatar;
/** Who holds the Archivist's seat; null = vacant (its duties are the PM's). */
let archivist: Avatar | null;

const SHARE = "/ops/archive/share-archivist";
const SHARE_PM = "/ops/archive/share-pm";

function org(path: string, office: string) {
  return {
    getName: () => (path === "/compact/executive/organization/archive" ? "the Archive" : "the Office of the Prime Minister"),
    getPresentation: () => path,
    getAppointingAuthority: () => ({ kind: "office", office }) as PrincipalRef,
    // The proprietor test carries the PM override: /ops must step around it.
    hasProprietor: async (a: Stuff) => a === pm || (office === "archivist" && a === archivist),
    opensBooksTo: async (a: Stuff) => a === pm || a === press || (office === "archivist" && a === archivist),
  };
}

beforeEach(async () => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  installInMemoryStore();
  await bootRegistry();
  pm = makeAvatar("pm");
  wren = makeAvatar("wren");
  press = makeAvatar("press");
  stranger = makeAvatar("stranger");
  archivist = wren;
  // The two pens, stored as the installer leaves them (a path with no
  // document under /ops is a folder, and folders read as public).
  for (const path of [SHARE, SHARE_PM]) rowsOf("documents").push({ _id: path, path, kind: "pen", data: {}, owner: "/platform" });
  vi.spyOn(ParcelApi, "coveringParcelOf").mockImplementation(async (path: string) => {
    if (path === SHARE || path.startsWith(`${SHARE}/`)) {
      return { getExtent: () => SHARE, getOwner: () => ({ kind: "organization", templatePath: "/compact/executive/organization/archive" }) } as never;
    }
    if (path === "/ops" || path.startsWith("/ops/")) {
      return { getExtent: () => "/ops", getOwner: () => ({ kind: "organization", templatePath: "/compact/executive/organization/prime-minister" }) } as never;
    }
    return null;
  });
  vi.spyOn(StuffApi, "singleton").mockImplementation((async (path: string) =>
    path === "/compact/executive/organization/archive" ? org(path, "archivist") : org(path, "prime-minister")) as never);
  vi.spyOn(MixinApi, "isOrganization").mockReturnValue(true);
  vi.spyOn(EmploymentApi, "holdsAuthority").mockImplementation(async (who, ref) => {
    if (ref?.kind !== "office") return false;
    if (ref.office === "prime-minister") return who === pm;
    // The Archivist's seat: its holder; vacant, its duties rest with the PM.
    return archivist ? who === archivist : who === pm;
  });
  vi.spyOn(PlayerApi, "findAvatarByName").mockImplementation((n: string) => (n === "Stranger" ? stranger : undefined));
});
afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});

describe("/ops — a pen is read by its seat (archive D18)", () => {
  it("the seated Archivist reads her share and the Prime Minister does not", async () => {
    expect(await AccessApi.readersOf(SHARE)).toMatchObject({
      mode: "private",
      holder: { kind: "organization", templatePath: "/compact/executive/organization/archive" },
    });
    expect(await as(wren, () => AccessApi.mayRead(SHARE))).toBe(true);
    expect(await as(pm, () => AccessApi.mayRead(SHARE))).toBe(false);
  });

  it("with the seat vacant the Prime Minister reads it", async () => {
    archivist = null;
    expect(await as(pm, () => AccessApi.mayRead(SHARE))).toBe(true);
    expect(await as(wren, () => AccessApi.mayRead(SHARE))).toBe(false);
  });

  it("a stranger is refused", async () => {
    expect(await as(stranger, () => AccessApi.mayRead(SHARE))).toBe(false);
    expect(await as(stranger, () => AccessApi.mayRead(SHARE_PM))).toBe(false);
  });

  it("the PM's `title readers /ops public` does not open the share", async () => {
    const set = await as(pm, () => AccessApi.setReaders("/ops", { mode: "public" }));
    expect(set).toMatchObject({ mode: "public" });
    expect(await as(stranger, () => AccessApi.mayRead(SHARE_PM))).toBe(true);
    expect(await as(stranger, () => AccessApi.mayRead(SHARE))).toBe(false);
  });

  it("the PM's `--allow` at /ops/archive does not open the share", async () => {
    await as(pm, () => AccessApi.setReaders("/ops/archive", { allow: "Stranger" }));
    expect(await as(stranger, () => AccessApi.mayRead(SHARE_PM))).toBe(true);
    expect(await as(stranger, () => AccessApi.mayRead(SHARE))).toBe(false);
  });

  it("the PM cannot set readers on the share once the seat is filled; the Archivist can", async () => {
    expectRefusal(await as(pm, () => AccessApi.setReaders(SHARE, { mode: "public" })), "title-not-held");
    const opened = await as(wren, () => AccessApi.setReaders(SHARE, { allow: "Stranger" }));
    expect(opened).toMatchObject({ mode: "private" });
    expect(await as(stranger, () => AccessApi.mayRead(SHARE))).toBe(true);
  });

  it("the executive's press staff do not read /ops/archive/share-pm", async () => {
    expect(await as(press, () => AccessApi.mayRead(SHARE_PM))).toBe(false);
    expect(await as(pm, () => AccessApi.mayRead(SHARE_PM))).toBe(true);
  });

  it("a folder under /ops is not a pen: anyone may read (list) it", async () => {
    expect(await as(stranger, () => AccessApi.mayRead("/ops/archive"))).toBe(true);
    expect(await as(stranger, () => AccessApi.mayRead(SHARE))).toBe(false);
  });

  it("a home still reads as before", async () => {
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue(null);
    expect(await AccessApi.readersOf("/home/pm/journal")).toMatchObject({ mode: "private" });
    expect(await as(pm, () => AccessApi.mayRead("/home/pm/journal"))).toBe(true);
    expect(await as(wren, () => AccessApi.mayRead("/home/pm/journal"))).toBe(false);
    expect(await AccessApi.readersOf("/test/terminus/store")).toMatchObject({ mode: "public" });
  });
});
