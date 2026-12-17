/**
 * A kept record's readers (paths D7, P23) — a hire at `<org>/hires/<n>`:
 * the employment logic files them with it (private, the applicant
 * allowed, starting from NOBODY — never what the folder above lets in);
 * the organization reads it by its SEAT, the appointing authority, never by
 * its people; and its holder can neither widen nor clear them — refused at
 * the setter, and a setting above it never reaches it at the read.
 */

import "../../../test-bootstrap";
import { withSaveMany } from "../../lib/persistence/__tests__/pm-fake";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import Avatar from "../agent/PrimaryAvatar";
import { AccessApi, type ReadersAnswer } from "../../api/access";
import { ParcelApi } from "../../api/parcel";
import { StuffApi } from "../../api/stuff";
import { MixinApi } from "../../api/mixin";
import { PlayerApi } from "../../api/player";
import { ExecutionContextApi } from "../../api/execution-context";
import { EmploymentApi } from "../../api/employment";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { makeStuff, makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import { Refusal } from "../../lib/errors";
import { Stuff } from "../../lib/stuff/Stuff";
import { findDocuments } from "../../lib/document/__tests__/document-query";
import { EmploymentLogic } from "../idea/api/EmploymentLogic";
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

async function bootRegistry(): Promise<void> {
  const groups = makeStuffAtPath(() => new GroupRegistry(), "/platform/idea/registry/GroupRegistry");
  await groups.onCreate();
  const reg = makeStuffAtPath(() => new AccessRegistry(), "/platform/idea/registry/AccessRegistry");
  await reg.onCreate();
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

function as<T>(who: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, "test", fn, { acting: { actor: who } }) as Promise<T>;
}

/** Run `fn` as the employment logic — the keeper that files a hire's readers. */
function asKeeper<T>(fn: () => Promise<T>): Promise<T> {
  const logic = makeStuff(() => new EmploymentLogic());
  return ExecutionContextApi.runRoot(logic, "test", fn, { acting: { boundary: "test" } }) as Promise<T>;
}

function expectRefusal(answer: ReadersAnswer | Refusal, code: string): void {
  expect(answer).toBeInstanceOf(Refusal);
  expect((answer as Refusal).reason).toBe(code);
}

const GUILD = "/guild/moderators";
const HIRE = `${GUILD}/hires/4`;

let wren: Avatar; // the Guild Master — the appointing authority
let alice: Avatar; // a member: one of the guild's people
let pm: Avatar; // the proprietor (the override the seat rule steps around)
let bob: Avatar; // the applicant
let carol: Avatar; // a stranger

beforeEach(async () => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  installInMemoryStore();
  await bootRegistry();
  wren = makeAvatar("wren");
  alice = makeAvatar("alice");
  pm = makeAvatar("pm");
  bob = makeAvatar("bob");
  carol = makeAvatar("carol");
  rowsOf("documents").push({
    _id: HIRE,
    path: HIRE,
    kind: "hire",
    owner: GUILD,
    data: { n: 4, applicant: bob.getIdentityPath(), filedAt: 0, answers: [], seats: [] },
    keys: { n: 4, applicant: bob.getIdentityPath() },
  });
  vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "organization", templatePath: GUILD });
  vi.spyOn(StuffApi, "singleton").mockImplementation((async () => ({
    getName: () => "the Moderators' Guild",
    getPresentation: () => GUILD,
    getAppointingAuthority: () => ({ kind: "office", office: "guild-master" }) as PrincipalRef,
    hasProprietor: async (a: Stuff) => a === pm,
    opensBooksTo: async (a: Stuff) => a === pm || a === wren || a === alice,
  })) as never);
  vi.spyOn(MixinApi, "isOrganization").mockReturnValue(true);
  vi.spyOn(EmploymentApi, "holdsAuthority").mockImplementation(async (who, ref) =>
    ref?.kind === "office" && ref.office === "guild-master" && who === wren,
  );
  vi.spyOn(PlayerApi, "findAvatarByName").mockImplementation((n: string) => (n === "Carol" ? carol : undefined));
  // The guild's own folder is members-only, and its proprietor let Carol in there.
  expect(await as(pm, () => AccessApi.setReaders(GUILD, { mode: "private", allow: "Carol" }))).toMatchObject({ mode: "private" });
  // The keeper files the hire's readers: private, the applicant allowed.
  await asKeeper(() => AccessApi.setReadersFor(HIRE, { mode: "private", allow: bob.getIdentityPath()! }));
});
afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});

describe("⭐ a hire is read by the applicant and the appointing authority — nobody else (paths D7)", () => {
  it("the keeper's setting starts from nobody: the folder's allow does not carry in", async () => {
    expect(await AccessApi.readersOf(HIRE)).toMatchObject({ mode: "private", from: HIRE, allow: [bob.getIdentityPath()] });
  });

  it("the applicant and the Guild Master read it; a member, the proprietor and a stranger do not", async () => {
    expect(await as(bob, () => AccessApi.mayRead(HIRE))).toBe(true);
    expect(await as(wren, () => AccessApi.mayRead(HIRE))).toBe(true);
    expect(await as(alice, () => AccessApi.mayRead(HIRE))).toBe(false);
    expect(await as(pm, () => AccessApi.mayRead(HIRE))).toBe(false);
    expect(await as(carol, () => AccessApi.mayRead(HIRE))).toBe(false);
    // The guild's folder itself still reads as its holder set it.
    expect(await as(alice, () => AccessApi.mayRead(GUILD))).toBe(true);
    expect(await as(carol, () => AccessApi.mayRead(GUILD))).toBe(true);
  });

  it("⭐ at the setter: the holder can neither widen nor clear it", async () => {
    expectRefusal(await as(pm, () => AccessApi.setReaders(HIRE, { allow: "Carol" })), "readers-kept-record");
    expectRefusal(await as(pm, () => AccessApi.setReaders(HIRE, { mode: "public" })), "readers-kept-record");
    expectRefusal(await as(pm, () => AccessApi.setReaders(HIRE, { inherit: true })), "readers-kept-record");
    // Somebody who holds nothing there is refused as ever.
    expectRefusal(await as(carol, () => AccessApi.setReaders(HIRE, { allow: "Carol" })), "title-not-held");
    expect(await as(carol, () => AccessApi.mayRead(HIRE))).toBe(false);
  });

  it("⭐ at the read: a setting above it — the hires folder opened wide — never reaches it", async () => {
    expect(await as(pm, () => AccessApi.setReaders(`${GUILD}/hires`, { mode: "public" }))).toMatchObject({ mode: "public" });
    expect(await as(carol, () => AccessApi.mayRead(`${GUILD}/hires`))).toBe(true);
    expect(await as(carol, () => AccessApi.mayRead(HIRE))).toBe(false);
    expect(await as(alice, () => AccessApi.mayRead(HIRE))).toBe(false);
    expect(await as(bob, () => AccessApi.mayRead(HIRE))).toBe(true);
  });
});
