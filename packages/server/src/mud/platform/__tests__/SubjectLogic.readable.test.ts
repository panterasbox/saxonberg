/**
 * ⭐ **Which subjects a person may read** (sweep-2 K18) — found by where a
 * subject can lie for them, instead of asking the read rule of every subject
 * in the world. The answer is the read rule's either way, so every case here
 * compares it with the walk it replaced: every subject document there is,
 * each asked. A subject somebody may not read is never in it, and one they may
 * is never missing, after everything that changes who reads a path: a subject
 * filed and struck, a readers setting filed, changed and cleared in a home and
 * outside one, a group's members, a seat inspecting a home.
 */

import "../../../test-bootstrap";
import { withSaveMany } from "../../lib/persistence/__tests__/pm-fake";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import SubjectCatalogue from "../idea/catalogue/SubjectCatalogue";
import Avatar from "../agent/PrimaryAvatar";
import { AccessApi } from "../../api/access";
import { DocumentApi } from "../../api/document";
import { ExecutionContextApi } from "../../api/execution-context";
import { GroupApi } from "../../api/group";
import { TrackedApi } from "../../api/tracked";
import { ModerationApi } from "../../api/moderation";
import { PlayerApi } from "../../api/player";
import { StuffApi } from "../../api/stuff";
import { SubjectApi } from "../../api/subject";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { asModule, makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import { Stuff } from "../../lib/stuff/Stuff";
import { findDocuments } from "../../lib/document/__tests__/document-query";

/** The homes a seat is inspecting now. */
const inspected = new Set<string>();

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

let ana: Avatar;
let ben: Avatar;
let mod: Avatar;

beforeEach(async () => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  installInMemoryStore();
  await bootRegistry();
  ana = makeAvatar("ana");
  ben = makeAvatar("ben");
  mod = makeAvatar("mod");
  makeStuffAtPath(() => new SubjectCatalogue(), "/platform/idea/catalogue/SubjectCatalogue").forget();
  // A seat that moderates may be inspecting any home; only `mod` has one here.
  vi.spyOn(ModerationApi, "moderates").mockImplementation(async (id) => id === mod.stuffId);
  vi.spyOn(ModerationApi, "inspecting").mockImplementation(async (home) => inspected.has(home) && ExecutionContextApi.getActor() === mod);
  inspected.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});


/** A subject document filed at `path`, told as the store tells it. */
async function file(path: string): Promise<void> {
  rowsOf("documents").push({
    _id: `doc-${path}`,
    path,
    kind: "subject",
    owner: "",
    data: { title: path.slice(path.lastIndexOf("/") + 1), surfaces: {} },
    keys: {},
  });
  told();
}

/** The subject at `path`, struck. */
function strike(path: string): void {
  const rows = rowsOf("documents");
  rows.splice(rows.findIndex((d) => d.path === path), 1);
  told();
}

function told(): void {
  asModule("/platform/idea/api/DocumentLogic#DocumentLogic", () => TrackedApi.kindWritten("subject"));
}

/** The walk it replaced: every subject there is, each asked. */
function walk(who: Stuff | null): Promise<string[]> {
  return as(who, async () => {
    const out: string[] = [];
    for (const doc of await DocumentApi.listOfKind("subject")) {
      if (await AccessApi.mayRead(doc.getPath())) out.push(doc.getPath());
    }
    return out.sort((a, b) => a.localeCompare(b));
  });
}

/** What each reader is answered — and that it is what the walk answers. */
async function answers(): Promise<{ ana: string[]; ben: string[]; mod: string[] }> {
  const out = { ana: [] as string[], ben: [] as string[], mod: [] as string[] };
  for (const [name, who] of [["ana", ana], ["ben", ben], ["mod", mod]] as const) {
    out[name] = (await as(who, () => SubjectApi.readableBy(who))).map((s) => s.getPath());
    expect([name, out[name]]).toEqual([name, await walk(who)]);
  }
  return out;
}

const HOUSE = "/test/house/board";
const GUILD = "/guild/weavers/hall";
const ANAS = "/home/ana/garden";

describe("which subjects a person may read", () => {
  beforeEach(async () => {
    await file(HOUSE);
    await file(GUILD);
    await file(ANAS);
    await file("/home/ben/diary");
  });

  it("a home's subjects are its member's; everybody reads the rest", async () => {
    const said = await answers();
    expect(said.ana).toEqual([GUILD, ANAS, HOUSE]);
    expect(said.ben).toEqual([GUILD, "/home/ben/diary", HOUSE]);
    expect(said.mod).toEqual([GUILD, HOUSE]);
  });

  it("⭐ a home nobody shared anything of is asked about by nobody but its member", async () => {
    await answers();
    const asked = vi.spyOn(AccessApi, "mayRead");
    await as(ben, () => SubjectApi.readableBy(ben));
    expect(asked.mock.calls.map(([p]) => p).sort()).toEqual([GUILD, "/home/ben/diary", HOUSE]);
  });

  it("a subject filed is there on the next read, and one struck is gone", async () => {
    await answers();
    await file("/home/ben/plans");
    await file("/test/square");
    expect((await answers()).ben).toContain("/home/ben/plans");
    strike("/home/ben/plans");
    strike(HOUSE);
    expect((await answers()).ben).toEqual([GUILD, "/home/ben/diary", "/test/square"]);
  });

  it("⭐ a readers setting in a home opens it, narrows it and shuts it again, at once", async () => {
    await answers();
    await as(ana, () => AccessApi.setReaders("/home/ana/garden", { mode: "public" }));
    expect((await answers()).ben).toContain(ANAS);
    // Private again, and only Ben let in.
    await as(ana, () => AccessApi.setReaders("/home/ana/garden", { mode: "private" }));
    expect((await answers()).ben).not.toContain(ANAS);
    vi.spyOn(PlayerApi, "findAvatarByName").mockImplementation((name) => (name === "Ben" ? ben : undefined));
    await as(ana, () => AccessApi.setReaders("/home/ana/garden", { allow: "Ben" }));
    const let_in = await answers();
    expect(let_in.ben).toContain(ANAS);
    expect(let_in.mod).not.toContain(ANAS);
    await as(ana, () => AccessApi.setReaders("/home/ana/garden", { inherit: true }));
    expect((await answers()).ben).not.toContain(ANAS);
    // Beside the subject, never above it: the home counts as shared, the subject stays private.
    await as(ana, () => AccessApi.setReaders("/home/ana/other", { mode: "public" }));
    expect((await answers()).ben).not.toContain(ANAS);
  });

  it("⭐ who is in the group is asked when it is read: no member's coming or going is an event here", async () => {
    const inside = new Set<string>([ana.getIdentityPath()!]);
    vi.spyOn(GroupApi, "isMember").mockImplementation(async (id) => inside.has(id));
    await asSystem(() =>
      asModule("/api/access#AccessApi", () =>
        StuffApi.findByTemplatePath<AccessRegistry>("/platform/idea/registry/AccessRegistry")!.storeReadersSetting("/guild/weavers", {
          mode: "private",
          allow: [],
          holder: { kind: "group", path: "/guild/weavers" },
        }),
      ),
    );
    expect((await answers()).ana).toContain(GUILD);
    expect((await answers()).ben).not.toContain(GUILD);
    inside.clear();
    inside.add(ben.getIdentityPath()!);
    const now = await answers();
    expect(now.ana).not.toContain(GUILD);
    expect(now.ben).toContain(GUILD);
  });

  it("a seat inspecting a home reads its subjects, and stops when the inspection ends", async () => {
    expect((await answers()).mod).not.toContain(ANAS);
    inspected.add("ana");
    expect((await answers()).mod).toContain(ANAS);
    inspected.delete("ana");
    expect((await answers()).mod).not.toContain(ANAS);
  });

  it("the system reads them all; nobody acting reads what is public", async () => {
    expect((await asSystem(() => SubjectApi.childrenOf("/home/ana"))).map((s) => s.getPath())).toEqual([ANAS]);
    expect(await as(null, () => SubjectApi.childrenOf("/home/ana"))).toEqual([]);
    expect((await as(null, () => SubjectApi.childrenOf("/test/house"))).map((s) => s.getPath())).toEqual([HOUSE]);
  });
});
