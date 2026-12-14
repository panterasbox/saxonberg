/**
 * The readers half of subjects at paths (the floor build, D22, S20):
 *
 *   - ⭐ `AccessApi.setReadersFor` — a subject the code has just made gets its
 *     readers with no holder acting; refused to every caller but the
 *     subject logic (P24);
 *   - the generalized `allow` — a person's identity path and any group
 *     reference the grouping facade resolves (`party:<id>`) are stored as
 *     given; a reference nobody answers names nobody;
 *   - `AccessApi.mayReadAs` — the one read rule, asked for somebody who is
 *     not acting (a subject's audience).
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
import { makeStuff, makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import { SubjectLogic } from "../idea/api/SubjectLogic";
import { Refusal } from "../../lib/errors";
import { Stuff } from "../../lib/stuff/Stuff";
import { findDocuments } from "../../lib/document/__tests__/document-query";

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

let ana: Avatar;
let ben: Avatar;
let cal: Avatar;

/** Run `fn` as the subject logic — the one caller `setReadersFor` admits — with nobody acting. */
function asSubjectLogic<T>(fn: () => Promise<T>): Promise<T> {
  const logic = makeStuff(() => new SubjectLogic());
  return ExecutionContextApi.runRoot(logic, "test", fn, { acting: { boundary: "test" } }) as Promise<T>;
}

const PARTY = "party:p-1";
const CHAT = "/home/ana/party";

beforeEach(async () => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  installInMemoryStore();
  await bootRegistry();
  ana = makeAvatar("ana");
  ben = makeAvatar("ben");
  cal = makeAvatar("cal");
  // The party provider: ben is in the party, cal is not.
  vi.spyOn(GroupApi, "membersOf").mockImplementation(async (ref: string) => {
    if (ref === PARTY) return [ben];
    throw new Error(`no provider for '${ref}'`);
  });
  vi.spyOn(GroupApi, "isMember").mockImplementation(async (id: string, ref: string) =>
    ref === PARTY && id === ben.getIdentityPath(),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});

describe("⭐ setReadersFor — the code that made a subject sets its readers (S20)", () => {
  it("is refused to any caller but the subject logic", async () => {
    await expect((async () => as(ana, () => AccessApi.setReadersFor(CHAT, { mode: "private" })))()).rejects.toThrow(/denied/);
    expect(await AccessApi.readersOf(CHAT)).toMatchObject({ from: null });
  });

  it("sets a private subject's readers with no holder acting, a party allowed as its ref", async () => {
    await asSubjectLogic(() => AccessApi.setReadersFor(CHAT, { mode: "private" }));
    await asSubjectLogic(() => AccessApi.setReadersFor(CHAT, { allow: PARTY }));
    const readers = await AccessApi.readersOf(CHAT);
    expect(readers).toMatchObject({ mode: "private", from: CHAT });
    expect(readers.allow).toEqual([PARTY]);
    // The party reads it, its leader (the home's member) reads it, nobody else does.
    expect(await as(ben, () => AccessApi.mayRead(CHAT))).toBe(true);
    expect(await as(ana, () => AccessApi.mayRead(CHAT))).toBe(true);
    expect(await as(cal, () => AccessApi.mayRead(CHAT))).toBe(false);
  });

  it("the same change by a holder's own hand still asks the holder", async () => {
    expectRefusal(await as(ben, () => AccessApi.setReaders(CHAT, { allow: PARTY })), "title-not-held");
  });
});

describe("the generalized allow (D22)", () => {
  it("stores a person's identity path and a group reference as they are given", async () => {
    const byPath = await as(ana, () => AccessApi.setReaders(CHAT, { allow: "/platform/agent/Avatar/cal" }));
    expect((byPath as ReadersAnswer).allow).toEqual(["/platform/agent/Avatar/cal"]);
    const byRef = await as(ana, () => AccessApi.setReaders(CHAT, { allow: PARTY }));
    expect((byRef as ReadersAnswer).allow).toEqual(["/platform/agent/Avatar/cal", PARTY]);
    expect(await as(cal, () => AccessApi.mayRead(CHAT))).toBe(true);
    // And it is taken off by the same words.
    const off = await as(ana, () => AccessApi.setReaders(CHAT, { deny: PARTY }));
    expect((off as ReadersAnswer).allow).toEqual(["/platform/agent/Avatar/cal"]);
  });

  it("a reference no provider answers names nobody", async () => {
    expectRefusal(await as(ana, () => AccessApi.setReaders(CHAT, { allow: "guild:nobody" })), "readers-nobody-named");
  });
});

describe("mayReadAs — the read rule, asked for somebody not acting", () => {
  it("answers for the person named, whoever is acting", async () => {
    await asSubjectLogic(() => AccessApi.setReadersFor(CHAT, { allow: PARTY }));
    expect(await asSubjectLogic(() => AccessApi.mayReadAs(ben, CHAT))).toBe(true);
    expect(await asSubjectLogic(() => AccessApi.mayReadAs(cal, CHAT))).toBe(false);
    expect(await asSubjectLogic(() => AccessApi.mayReadAs(cal, "/platform/help"))).toBe(true);
  });

  it("⭐ D219: is refused to anyone but its callers — it would name a private subject's readers", async () => {
    await expect((async () => as(cal, () => AccessApi.mayReadAs(ben, CHAT)))()).rejects.toThrow(/denied/);
  });
});
