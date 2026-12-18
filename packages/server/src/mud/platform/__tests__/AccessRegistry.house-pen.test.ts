/**
 * A house's pen (floor D25, review question P23): the Capital House's
 * namespace is held by its organization, whose authority is the Speaker's
 * ELECTED seat. Its ancestors (`/compact/legislature`, `/compact`) are the
 * executive's, so P23 asks two things, both answered no here:
 *
 * - a readers setting filed at an ancestor does not govern the house's
 *   namespace once its Speaker has set one there;
 * - the Prime Minister cannot set one AT it — the executive override the
 *   proprietor test carries does not reach an organization an elected seat
 *   heads (the Prime Minister appoints no Speaker).
 *
 * The organization is a real one; the seats are `CompactApi`'s, stubbed.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import Organization from "../idea/Organization";
import Avatar from "../agent/PrimaryAvatar";
import { AccessApi, type ReadersAnswer } from "../../api/access";
import { ParcelApi } from "../../api/parcel";
import { StuffApi } from "../../api/stuff";
import { CompactApi } from "../../api/compact";
import { ExecutionContextApi } from "../../api/execution-context";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import { Refusal } from "../../lib/errors";
import { Stuff } from "../../lib/stuff/Stuff";
import { findDocuments } from "../../lib/document/__tests__/document-query";
import type { Office } from "../../lib/governance/Office";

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

function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, "test", fn, { acting: { actor: who } }) as Promise<T>;
}

function expectRefusal(answer: ReadersAnswer | Refusal, code: string): void {
  expect(answer).toBeInstanceOf(Refusal);
  expect((answer as Refusal).reason).toBe(code);
}

/** Synthetic paths (ugly on purpose): an executive branch, a house's namespace under it, the house's organization. */
const BRANCH = "/test/compact";
const LEGISLATURE = `${BRANCH}/legislature`;
const ROOM = `${LEGISLATURE}/capital`;
const HOUSE_ORG = `${LEGISLATURE}/organization/capital-house`;
const EXECUTIVE_ORG = "/test/compact/organization/executive";

let pm: Avatar;
let wren: Avatar;
let stranger: Avatar;
/** Who holds the Speaker's seat; null = vacant (an elected seat: nobody carries its duties). */
let speaker: Avatar | null;

/** An office row as `CompactApi.office` answers it: the Speaker's is elected (no appointer). */
function officeRow(key: string): Office {
  const appointedBy = key === "speaker-capital-house" ? [] : ["prime-minister"];
  return {
    getKey: () => key,
    getAppointedBy: () => appointedBy,
    isElected: () => appointedBy.length === 0,
    getBranch: () => (key === "speaker-capital-house" ? "legislative" : "executive"),
  } as unknown as Office;
}

beforeEach(async () => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  installInMemoryStore();
  await bootRegistry();
  pm = makeAvatar("pm");
  wren = makeAvatar("wren");
  stranger = makeAvatar("stranger");
  speaker = wren;
  const house = makeStuffAtPath(() => new Organization(), HOUSE_ORG);
  house.appointingAuthority = { kind: "office", office: "speaker-capital-house" };
  const executive = makeStuffAtPath(() => new Organization(), EXECUTIVE_ORG);
  executive.appointingAuthority = { kind: "office", office: "prime-minister" };
  vi.spyOn(StuffApi, "singleton").mockImplementation((async (path: string) =>
    path === HOUSE_ORG ? house : executive) as never);
  // The title: the house's namespace is its organization's; everything else here the executive's.
  vi.spyOn(ParcelApi, "ownerOf").mockImplementation(async (path: string) =>
    path === ROOM || path.startsWith(`${ROOM}/`)
      ? { kind: "organization", templatePath: HOUSE_ORG }
      : { kind: "organization", templatePath: EXECUTIVE_ORG });
  vi.spyOn(CompactApi, "office").mockImplementation(async (key: string) => officeRow(key));
  vi.spyOn(CompactApi, "holdsOffice").mockImplementation(async (who: Stuff | null, key: string) => {
    if (key === "prime-minister") return who === pm;
    // An elected seat: its holder, and nobody while it is vacant.
    if (key === "speaker-capital-house") return speaker !== null && who === speaker;
    return false;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});

describe("the Capital House's pen (floor D25, P23)", () => {
  it("the seated Speaker sets the house's readers", async () => {
    const set = await as(wren, () => AccessApi.setReaders(ROOM, { mode: "public" }));
    expect(set).toMatchObject({ mode: "public" });
    expect(await as(stranger, () => AccessApi.mayRead(ROOM))).toBe(true);
  });

  it("⭐ the Prime Minister cannot set readers AT the house's namespace — seated or vacant", async () => {
    expectRefusal(await as(pm, () => AccessApi.setReaders(ROOM, { mode: "private" })), "title-not-held");
    speaker = null;
    expectRefusal(await as(pm, () => AccessApi.setReaders(ROOM, { mode: "private" })), "title-not-held");
    // Nor anyone else while the seat is vacant: nobody holds it.
    expectRefusal(await as(wren, () => AccessApi.setReaders(ROOM, { mode: "private" })), "title-not-held");
  });

  it("⭐ a setting filed at an ancestor does not govern the namespace once the Speaker has set one", async () => {
    await as(wren, () => AccessApi.setReaders(ROOM, { mode: "public" }));
    // The executive closes both ancestors …
    expect(await as(pm, () => AccessApi.setReaders(LEGISLATURE, { mode: "private" }))).toMatchObject({ mode: "private" });
    expect(await as(pm, () => AccessApi.setReaders(BRANCH, { mode: "private" }))).toMatchObject({ mode: "private" });
    // … and the house's room stays as its Speaker set it.
    expect(await AccessApi.readersOf(ROOM)).toMatchObject({ mode: "public", from: ROOM });
    expect(await as(stranger, () => AccessApi.mayRead(ROOM))).toBe(true);
    expect(await as(stranger, () => AccessApi.mayRead(`${LEGISLATURE}/floor`))).toBe(false);
  });

  it("the executive's override still reaches an organization an appointed seat heads", async () => {
    expect(await as(pm, () => AccessApi.setReaders(`${LEGISLATURE}/floor`, { mode: "private" }))).toMatchObject({ mode: "private" });
  });
});
