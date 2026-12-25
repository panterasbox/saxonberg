/**
 * `AccessApi.heldExtents` (content-packs wave 3): every parcel whose
 * holder admits the subject — group membership, organization staff or
 * head (an office holder), a player title — plus the subject's own
 * `/home/<key>`; a subject holding nothing gets only their home; null →
 * nothing.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import Avatar from "../agent/PrimaryAvatar";
import { Idea } from "../../lib/stuff/Idea";
import { OrganizationMixin } from "../../lib/employment/Organization";
import { AccessApi } from "../../api/access";
import { ParcelApi } from "../../api/parcel";
import { GroupApi } from "../../api/group";
import { EmploymentApi } from "../../api/employment";
import { StuffApi } from "../../api/stuff";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import type { ParcelOwner } from "../../lib/parcel/ParcelRecord";
import type { Stuff } from "../../lib/stuff/Stuff";
import { EmploymentLogic } from '../idea/api/EmploymentLogic';
import { ExecutionContextApi } from "../../api/execution-context";
import { AccessToken } from "../../lib/identity/AccessToken";

type Doc = Record<string, unknown> & { _id?: string };
class OrganizationEntity extends OrganizationMixin(Idea) {}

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

async function boot(): Promise<void> {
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

function record(extent: string, owner: ParcelOwner) {
  return { getExtent: () => extent, getOwner: () => owner };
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

/**
 * The title register, stood in by its two reads (sweep-2 K14): a person's
 * titles by key, an institution's by asking it.
 */
function stubRegister(rows: Array<{ getOwner(): ParcelOwner; getExtent(): string }>): void {
  vi.spyOn(ParcelApi, "extentsOwnedBy").mockImplementation((async (owner: ParcelOwner) =>
    rows
      .filter((r) => JSON.stringify(r.getOwner()) === JSON.stringify(owner))
      .map((r) => r.getExtent())) as never);
  vi.spyOn(ParcelApi, "institutionExtentsHeldBy").mockImplementation((async (
    admits: (owner: ParcelOwner) => Promise<boolean>,
  ) => {
    const out: string[] = [];
    for (const r of rows) {
      if (r.getOwner().kind !== "player" && (await admits(r.getOwner()))) out.push(r.getExtent());
    }
    return out;
  }) as never);
}

describe("AccessApi.heldExtents", () => {
  it("a group member, an organization staffer, the organization's head, a player title, and everyone's own home", async () => {
    await boot();
    const org = makeStuffAtPath(() => new OrganizationEntity(), "/compact/executive/organization/prime-minister");
    org.appointingAuthority = { kind: "office", office: "prime-minister" };
    // The registry now asks each DISTINCT owner once and unions its
    // extents, so the stand-in is owner-keyed the same way — which is
    // also what makes `/studio` and `/obj` one question, not two.
    const rows = [
      record("/studio/lounge", { kind: "group", path: "/test/groups/lounge" }),
      record("/studio/terminus", { kind: "group", path: "/test/groups/terminus" }),
      record("/studio", { kind: "organization", templatePath: "/compact/executive/organization/prime-minister" }),
      record("/obj", { kind: "organization", templatePath: "/compact/executive/organization/prime-minister" }),
      record("/plot/17", { kind: "player", templatePath: "/platform/agent/Avatar/alice" }),
    ];
    stubRegister(rows);
    vi.spyOn(GroupApi, "isMember").mockImplementation(
      async (key: string, ref: string) => ref === "/test/groups/lounge" && key === "/platform/agent/Avatar/alice",
    );
    vi.spyOn(EmploymentLogic.prototype, "holdsStaffPosition").mockImplementation(
      (s: Stuff | null) => s?.getIdentityPath() === "/platform/agent/Avatar/staffer",
    );
    vi.spyOn(EmploymentApi, "holdsAuthority").mockImplementation(
      async (s: Stuff | null) => s?.getIdentityPath() === "/platform/agent/Avatar/pm",
    );
    const alice = makeAvatar("alice");
    const staffer = makeAvatar("staffer");
    const pm = makeAvatar("pm");
    const nobody = makeAvatar("nobody");
    expect(await AccessApi.heldExtents(alice)).toEqual(["/home/alice", "/plot/17", "/studio/lounge"]);
    expect(await AccessApi.heldExtents(staffer)).toEqual(["/home/staffer", "/obj", "/studio"]);
    expect(await AccessApi.heldExtents(pm)).toEqual(["/home/pm", "/obj", "/studio"]);
    expect(await AccessApi.heldExtents(nobody)).toEqual(["/home/nobody"]);
    expect(await AccessApi.heldExtents(null)).toEqual([]);
  });

  it("through an access token, the extents held are narrowed to the token's (the MCP build, D5)", async () => {
    await boot();
    const rows = [
      record("/studio", { kind: "player", templatePath: "/platform/agent/Avatar/alice" }),
      record("/plot/17", { kind: "player", templatePath: "/platform/agent/Avatar/alice" }),
    ];
    stubRegister(rows);
    const alice = makeAvatar("alice");
    expect(await AccessApi.heldExtents(alice)).toEqual(["/home/alice", "/plot/17", "/studio"]);
    const agent = new AccessToken("f".repeat(64), {
      playerId: "alice", userId: "u-1", name: "laptop", scopes: ["run"], extent: "/studio/lounge",
      issuedAt: 0, expiresAt: Number.MAX_SAFE_INTEGER, lastUsedAt: null, revokedAt: null,
    }).toMark();
    // A held extent containing the token's becomes the token's; the rest go.
    const narrowed = await ExecutionContextApi.runRoot(null, "test.token", () => AccessApi.heldExtents(alice), {
      acting: { actor: alice, agent },
    });
    expect(narrowed).toEqual(["/studio/lounge"]);
  });
});
