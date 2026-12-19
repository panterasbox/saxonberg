/**
 * `AccessApi.canAtPath` (content-packs wave 2, D11): the path-targeted
 * title check the document store gates on. The covering owner comes
 * from `ParcelApi.ownerOf` (rung 1 a parcel, rung 2 the self-home, else
 * untitled → nobody) and the owner's `can()` dispatch decides — no zone step. Null subjects and NPCs fail closed.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import Avatar from "../agent/PrimaryAvatar";
import { Idea } from "../../lib/stuff/Idea";
import { AccessApi } from "../../api/access";
import { ParcelApi } from "../../api/parcel";
import { GroupApi } from "../../api/group";
import { StuffApi } from "../../api/stuff";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import type { Stuff } from "../../lib/stuff/Stuff";
import { ExecutionContextApi } from "../../api/execution-context";
import { AccessToken, type AgentMark } from "../../lib/identity/AccessToken";

/** An access token's mark reaching only `extent` (the MCP build, D5). */
function markWithin(extent: string): AgentMark {
  return new AccessToken("f".repeat(64), {
    playerId: "alice", userId: "u-1", name: "laptop", scopes: ["run"], extent,
    issuedAt: 0, expiresAt: Number.MAX_SAFE_INTEGER, lastUsedAt: null, revokedAt: null,
  }).toMark();
}

/** Run `fn` as `actor` through a token's mark — the root a token's call plants. */
function throughToken<T>(actor: Stuff, agent: AgentMark, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(null, "test.token", fn, { acting: { actor, agent } });
}

type Doc = Record<string, unknown> & { _id?: string };

function installInMemoryStore(): void {
  const store: Doc[] = [];
  let seq = 0;
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save: vi.fn(async (_c: string, doc: Doc) => {
      const id = doc._id ?? `id-${++seq}`;
      const i = store.findIndex((d) => d._id === id);
      if (i >= 0) store[i] = { ...doc, _id: id };
      else store.push({ ...doc, _id: id });
      return id;
    }),
    find: vi.fn(async (_c: string, q: Doc) =>
      store.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)),
    ),
    findById: vi.fn(async (_c: string, id: string) => store.find((d) => d._id === id) ?? null),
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

beforeEach(() => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  installInMemoryStore();
});
afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});

describe("AccessApi.canAtPath", () => {
  it("a path under a parcel the actor's group holds → true; another group's → false", async () => {
    await bootRegistry();
    const alice = makeAvatar("alice");
    vi.spyOn(ParcelApi, "ownerOf").mockImplementation(async (path: string) =>
      path.startsWith("/world/mine/")
        ? ({ kind: "group", path: "/test/groups/mine" } as never)
        : ({ kind: "group", path: "/test/groups/theirs" } as never),
    );
    vi.spyOn(GroupApi, "isMember").mockImplementation(
      async (_key: string, ref: string) => ref === "/test/groups/mine",
    );
    expect(await AccessApi.canAtPath(alice, "write-document", "/world/mine/x")).toBe(true);
    expect(await AccessApi.canAtPath(alice, "write-document", "/world/theirs/x")).toBe(false);
    expect(ParcelApi.ownerOf).toHaveBeenCalledWith("/world/mine/x");
  });

  it("/home/<self>/x → true via rung 2 (the player owner identity match)", async () => {
    await bootRegistry();
    const alice = makeAvatar("alice");
    // The real rung-2 resolution: an untitled /home/<key>/… resolves to the
    // player owner /home/<key>; nothing else is stubbed.
    expect(await AccessApi.canAtPath(alice, "write-document", "/home/alice/scripts/a")).toBe(true);
    expect(await AccessApi.canAtPath(alice, "write-document", "/home/bob/scripts/a")).toBe(false);
  });

  it("⭐ a guest holds no pen under /home/guest-* — a guest has no home (owner, paths review)", async () => {
    await bootRegistry();
    const guest = makeAvatar("guest-1");
    expect(await AccessApi.canAtPath(guest, "write-document", "/home/guest-1/scripts/a")).toBe(false);
    expect(await AccessApi.canAtPath(guest, "eval", "/home/guest-1")).toBe(false);
  });

  it("⭐ the self-home ROOT /home/<self> is the player's own (controller-liquidity D9, lifted from eval)", async () => {
    await bootRegistry();
    const alice = makeAvatar("alice");
    expect(await AccessApi.canAtPath(alice, "eval", "/home/alice")).toBe(true);
    expect(await AccessApi.canAtPath(alice, "eval", "/home/bob")).toBe(false);
  });

  it("an untitled path admits nobody — there is no state default (content-packs wave 3)", async () => {
    await bootRegistry();
    const alice = makeAvatar("alice");
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue(null);
    const bob = makeAvatar("bob");
    expect(await AccessApi.canAtPath(alice, "write-document", "/emotes/grin")).toBe(false);
    expect(await AccessApi.canAtPath(bob, "write-document", "/emotes/grin")).toBe(false);
  });

  it("a null subject and an NPC fail closed", async () => {
    await bootRegistry();
    expect(await AccessApi.canAtPath(null, "write-document", "/emotes/grin")).toBe(false);
    const npc = makeStuffAtPath(() => new Idea(), "/obj/NPC/x") as unknown as Stuff;
    expect(await AccessApi.canAtPath(npc, "write-document", "/emotes/grin")).toBe(false);
  });

  it("through an access token, a title outside the token's extent answers no (the MCP build, D5)", async () => {
    await bootRegistry();
    const alice = makeAvatar("alice");
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({ kind: "group", path: "/test/groups/mine" } as never);
    vi.spyOn(GroupApi, "isMember").mockResolvedValue(true);
    // By hand, the title answers yes on both paths.
    expect(await AccessApi.canAtPath(alice, "write-document", "/world/mine/x")).toBe(true);
    expect(await AccessApi.canAtPath(alice, "write-document", "/world/mine-two/x")).toBe(true);
    // Through a token reaching /world/mine, only inside it (segment-wise).
    const agent = markWithin("/world/mine");
    expect(await throughToken(alice, agent, () => AccessApi.canAtPath(alice, "write-document", "/world/mine/x"))).toBe(true);
    expect(await throughToken(alice, agent, () => AccessApi.canAtPath(alice, "write-document", "/world/mine-two/x"))).toBe(false);
  });
});
