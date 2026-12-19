/**
 * Readers of a path (privacy-holes D2, D3): the setting a holder files, the
 * defaults (a home private, `/home` itself and everything else public), the
 * subtree a setting covers, `inherit`, who may set, and who reads a private
 * path — the holder, the co-holders, an allow entry. Whoever is acting is
 * the reader, from the execution context.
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

beforeEach(async () => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  installInMemoryStore();
  await bootRegistry();
  ana = makeAvatar("ana");
  ben = makeAvatar("ben");
});
afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});

describe("the defaults", () => {
  it("a home is private to its member; /home itself and everything else is public", async () => {
    expect(await AccessApi.readersOf("/home/ana")).toMatchObject({ mode: "private", from: null });
    expect((await AccessApi.readersOf("/home/ana/papers/note")).holder).toEqual({
      kind: "player",
      templatePath: "/home/ana",
    });
    expect(await AccessApi.readersOf("/home")).toMatchObject({ mode: "public", from: null });
    expect(await AccessApi.readersOf("/test/terminus/store")).toMatchObject({ mode: "public", from: null });

    expect(await as(ana, () => AccessApi.mayRead("/home/ana/papers/note"))).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/papers/note"))).toBe(false);
    expect(await as(ben, () => AccessApi.mayRead("/home/ana"))).toBe(false);
    expect(await as(ben, () => AccessApi.mayRead("/home"))).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/wiki/guide/new-here"))).toBe(true);
  });

  it("the system reads every home; nobody acting reads none", async () => {
    expect(await asSystem(() => AccessApi.mayRead("/home/ana/papers/note"))).toBe(true);
    expect(await as(null, () => AccessApi.mayRead("/home/ana/papers/note"))).toBe(false);
    expect(await as(null, () => AccessApi.mayRead("/test/terminus"))).toBe(true);
  });

  it("⭐ the /home root's holder reads nothing inside a home — title is never asked there", async () => {
    const own = vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({
      kind: "organization",
      templatePath: "/compact/executive/organization/prime-minister",
    });
    const canAtPath = vi.spyOn(AccessApi, "canAtPath").mockResolvedValue(true);
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/papers/note"))).toBe(false);
    expect(canAtPath).not.toHaveBeenCalled();
    expect(own).not.toHaveBeenCalled();
  });

  it("the settings' own branch is always public", async () => {
    expect(await as(null, () => AccessApi.mayRead("/platform/readers/home/ana"))).toBe(true);
  });
});

describe("a setting covers its subtree until a deeper one", () => {
  it("public on a folder of a home; a deeper private folder; --inherit restores the parent's", async () => {
    const opened = await as(ana, () => AccessApi.setReaders("/home/ana/journal", { mode: "public" }));
    expect(opened).toMatchObject({ mode: "public", from: "/home/ana/journal" });
    // filed outside the branch it governs
    expect(rowsOf("documents").map((d) => d.path)).toContain("/platform/readers/home/ana/journal");

    expect(await as(ben, () => AccessApi.mayRead("/home/ana/journal"))).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/journal/day-1"))).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/papers/note"))).toBe(false);

    await as(ana, () => AccessApi.setReaders("/home/ana/journal/secret", { mode: "private" }));
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/journal/secret/x"))).toBe(false);
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/journal/day-2"))).toBe(true);

    const back = await as(ana, () => AccessApi.setReaders("/home/ana/journal", { inherit: true }));
    expect(back).toMatchObject({ mode: "private", from: null });
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/journal/day-1"))).toBe(false);
    expect(rowsOf("documents").map((d) => d.path)).not.toContain("/platform/readers/home/ana/journal");
  });

  it("a fresh registry loads the settings whole, and the load does not recurse", async () => {
    await as(ana, () => AccessApi.setReaders("/home/ana/journal", { mode: "public" }));
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
    await bootRegistry();
    ana = makeAvatar("ana");
    ben = makeAvatar("ben");
    const listOfKind = vi.spyOn(DocumentApi, "listOfKind");
    const answer = await Promise.race([
      as(ben, () => AccessApi.mayRead("/home/ana/journal/day-1")),
      new Promise<string>((r) => setTimeout(() => r("hung"), 2000)),
    ]);
    expect(answer).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/papers"))).toBe(false);
    expect(listOfKind.mock.calls.filter(([k]) => k === "readers")).toHaveLength(1);
  });
});

describe("who may set", () => {
  it("a home: its member, and nobody else — not the /home root's holder", async () => {
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "organization", templatePath: "/compact/executive/organization/prime-minister" });
    expectRefusal(await as(ben, () => AccessApi.setReaders("/home/ana", { mode: "public" })), "title-not-held");
    expectRefusal(await as(null, () => AccessApi.setReaders("/home/ana", { mode: "public" })), "title-not-held");
    expect(await as(ana, () => AccessApi.setReaders("/home/ana", { mode: "public" }))).toMatchObject({
      mode: "public",
    });
  });

  it("⭐ /home itself is nobody's to set — its title holder cannot open every home (D89)", async () => {
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "player", templatePath: ben.getIdentityPath()! });
    expectRefusal(await as(ben, () => AccessApi.setReaders("/home", { mode: "public" })), "title-not-held");
    expectRefusal(await as(ben, () => AccessApi.setReaders("/home/", { mode: "private", allow: "ben" })), "title-not-held");
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/papers/note"))).toBe(false);
  });

  it("⭐ a stale setting filed above a home never governs inside it (D89)", async () => {
    await as(ana, () => AccessApi.setReaders("/home/ana/journal", { mode: "public" }));
    const row = rowsOf("documents").find((d) => d.path === "/platform/readers/home/ana/journal")!;
    row.path = "/platform/readers/home";
    AccessApi._resetRegistryRefForReload();
    StuffApi.clearAll();
    await bootRegistry();
    ana = makeAvatar("ana");
    ben = makeAvatar("ben");
    expect(await AccessApi.readersOf("/home/ana/journal")).toMatchObject({ mode: "private", from: null });
    expect(await as(ben, () => AccessApi.mayRead("/home/ana/journal"))).toBe(false);
    expect(await as(ana, () => AccessApi.mayRead("/home/ana/journal"))).toBe(true);
  });

  it("an organization's proprietor sets; its staff and an outsider do not; staff and allowed read", async () => {
    const proprietor = makeAvatar("pat");
    const staff = makeAvatar("sam");
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "organization", templatePath: "/corpo/acme/organization" });
    const org = {
      getName: () => "Acme",
      getPresentation: () => "Acme",
      hasProprietor: async (a: Stuff) => a === proprietor,
      opensBooksTo: async (a: Stuff) => a === proprietor || a === staff,
      getAppointingAuthority: () => null,
    };
    vi.spyOn(StuffApi, "singleton").mockResolvedValue(org as never);
    vi.spyOn(MixinApi, "isOrganization").mockReturnValue(true);
    vi.spyOn(PlayerApi, "findAvatarByName").mockImplementation((n: string) => (n === "Ben" ? ben : undefined));

    expectRefusal(
      await as(staff, () => AccessApi.setReaders("/test/store/papers", { mode: "private" })),
      "title-not-held",
    );
    const closed = await as(proprietor, () => AccessApi.setReaders("/test/store/papers", { mode: "private" }));
    expect(closed).toMatchObject({ mode: "private", holder: { kind: "organization", templatePath: "/corpo/acme/organization" } });

    expect(await as(staff, () => AccessApi.mayRead("/test/store/papers/r1"))).toBe(true);
    expect(await as(proprietor, () => AccessApi.mayRead("/test/store/papers/r1"))).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/test/store/papers/r1"))).toBe(false);

    const allowed = await as(proprietor, () => AccessApi.setReaders("/test/store/papers", { allow: "Ben" }));
    expect(allowed).toMatchObject({ allow: [ben.getIdentityPath()] });
    expect(await as(ben, () => AccessApi.mayRead("/test/store/papers/r1"))).toBe(true);

    await as(proprietor, () => AccessApi.setReaders("/test/store/papers", { deny: "Ben" }));
    expect(await as(ben, () => AccessApi.mayRead("/test/store/papers/r1"))).toBe(false);

    expectRefusal(
      await as(proprietor, () => AccessApi.setReaders("/test/store/papers", { allow: "Nobodyhere" })),
      "readers-nobody-named",
    );
    await as(proprietor, () => AccessApi.setReaders("/test/store/papers", { mode: "public" }));
    expectRefusal(
      await as(proprietor, () => AccessApi.setReaders("/test/store/papers", { allow: "Ben" })),
      "readers-already-public",
    );
  });

  it("the pen at a group's own path sets; a member does not, but reads; an allowed group's member reads", async () => {
    const owner = makeAvatar("olga");
    const member = makeAvatar("mo");
    // The extent is held by the group; the GROUP's own path is held by Olga (paths D5).
    vi.spyOn(ParcelApi, "ownerOf").mockImplementation(async (path: string) =>
      path === "/test/groups/lantern"
        ? { kind: "player", templatePath: owner.getIdentityPath()! }
        : { kind: "group", path: "/test/groups/lantern" },
    );
    vi.spyOn(GroupApi, "isMember").mockImplementation(async (id: string, ref: string) =>
      ref === "/test/groups/lantern"
        ? id === owner.getIdentityPath() || id === member.getIdentityPath()
        : ref === "/test/groups/friends" && id === ben.getIdentityPath(),
    );
    expectRefusal(
      await as(member, () => AccessApi.setReaders("/guilds/lantern/records", { mode: "private" })),
      "title-not-held",
    );
    await as(owner, () => AccessApi.setReaders("/guilds/lantern/records", { mode: "private" }));
    expect(await as(member, () => AccessApi.mayRead("/guilds/lantern/records/minutes"))).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/guilds/lantern/records/minutes"))).toBe(false);

    // an allowed group: its members read
    vi.spyOn(GroupApi, "named").mockImplementation(async (typed: string) =>
      typed === "friends" ? { ok: true, facts: { path: "/test/groups/friends" } } : { ok: false, reason: "group-not-found" },
    );
    await as(owner, () => AccessApi.setReaders("/guilds/lantern/records", { allow: "friends" }));
    expect(await as(ben, () => AccessApi.mayRead("/guilds/lantern/records/minutes"))).toBe(true);
  });

  it("a player who holds the title sets and reads; another player does neither", async () => {
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "player", templatePath: ana.getIdentityPath()! });
    expectRefusal(await as(ben, () => AccessApi.setReaders("/test/plot", { mode: "private" })), "title-not-held");
    await as(ana, () => AccessApi.setReaders("/test/plot", { mode: "private" }));
    expect(await as(ana, () => AccessApi.mayRead("/test/plot/deed"))).toBe(true);
    expect(await as(ben, () => AccessApi.mayRead("/test/plot/deed"))).toBe(false);
  });
});
