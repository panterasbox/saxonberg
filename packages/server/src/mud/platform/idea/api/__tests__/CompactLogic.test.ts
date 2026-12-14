/**
 * CompactApi / CompactLogic tests — the committee derivation from parcel
 * title (group-owned, player-held → null, untitled → null),
 * membership (group member / no office backstop / outsider),
 * and the committee channel (resolve, idempotent ensure via the bound-
 * channel seam, actor-from-context on the mint).
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { CompactApi } from "../../../../api/compact";
import { ParcelApi } from "../../../../api/parcel";
import { GroupApi } from "../../../../api/group";
import { SubjectApi } from "../../../../api/subject";
import type Subject from "../../../../lib/forum/Subject";
import { ExecutionContextApi } from "../../../../api/execution-context";
import { TemplatePaths } from "../../../../lib/paths";
import { Idea } from "../../../../lib/stuff/Idea";
import Avatar from "../../../agent/PrimaryAvatar";
import { EmploymentApi } from "../../../../api/employment";
import { OrganizationMixin } from "../../../../lib/employment/Organization";
import { StuffApi } from "../../../../api/stuff";
import { ShadowApi } from "../../../../api/shadow";
import type { ParcelOwner } from "../../../../lib/parcel/ParcelRecord";
import { EmploymentLogic } from '../EmploymentLogic';
import {
  makeStuffAtPath,
} from "../../../../lib/security/__tests__/test-setup";

/** The committee's channel: a subject at `/compact/committees/<name>` (floor G2). */
const CHANNEL = "/compact/committees/terminus";
const GROUP_REF = "managed:g-terminus";

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

/** Title fixture: /world/terminus/** → the `terminus` group;
 *  /home/alice/** → a player; everything else → untitled. */
function stubTitle(): void {
  vi.spyOn(ParcelApi, "ownerOf").mockImplementation(
    async (path: string): Promise<ParcelOwner | null> => {
      if (path.startsWith("/world/terminus")) {
        return { kind: "group", name: "terminus", ref: GROUP_REF };
      }
      if (path.startsWith("/home/alice")) {
        return { kind: "player", templatePath: "/home/alice" };
      }
      return null;
    }
  );
  vi.spyOn(ParcelApi, "resolveOwnerRef").mockImplementation(
    async (owner: ParcelOwner) => {
      if (owner.kind !== "group") return null;
      return owner.ref ?? `managed:g-${owner.name}`;
    }
  );
  vi.spyOn(ParcelApi, "coveringParcelOf").mockImplementation(
    async (path: string) => {
      if (!path.startsWith("/world/terminus")) return null;
      return {
        getExtent: () => "/world/terminus/city/registry",
      } as unknown as Awaited<ReturnType<typeof ParcelApi.coveringParcelOf>>;
    }
  );
}

/**
 * A stand-in OfficeRegistry whose `holdsOffice` always answers true —
 * installed at the registry template path for the no-backstop test.
 * (With NO registry installed, the office predicates fail closed — the
 * default the other tests rely on.)
 */
class OrganizationEntity extends OrganizationMixin(Idea) {}

class FakeEveryOfficeRegistry extends Idea {
  public async holdsOffice(_playerId: string, _officeKey: string): Promise<boolean> {
    return true;
  }
}

describe("CompactApi — the committee reads", () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    CompactApi._resetOfficeRegistryRefForReload();
    stubTitle();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("derives the committee from the title-holding group", async () => {
    const committee = await CompactApi.committeeOf(
      "/world/terminus/city/registry/office"
    );
    expect(committee).toEqual({
      kind: "group",
      name: "terminus",
      groupRef: GROUP_REF,
      subdivisionPath: "/world/terminus/city/registry",
    });
  });

  it("a player-held subdivision has NO committee (committees are groups)", async () => {
    await expect(
      CompactApi.committeeOf("/home/alice/parlor")
    ).resolves.toBeNull();
    await expect(CompactApi.committeeOf("")).resolves.toBeNull();
  });

  it("an untitled path has NO committee (content-packs wave 3)", async () => {
    await expect(CompactApi.committeeOf("/lib/somewhere/else")).resolves.toBeNull();
  });

  it("isCommitteeMember: group member true, outsider false", async () => {
    // Members are keyed by IDENTITY PATH — what `group add` writes.
    vi.spyOn(GroupApi, "isMember").mockImplementation(
      async (memberKey: string, ref: string) =>
        ref === GROUP_REF && memberKey === "/platform/agent/Avatar/bob"
    );
    const bob = makeAvatar("bob");
    const eve = makeAvatar("eve");
    await expect(
      CompactApi.isCommitteeMember(bob, "/world/terminus/city/registry")
    ).resolves.toBe(true);
    await expect(
      CompactApi.isCommitteeMember(eve, "/world/terminus/city/registry")
    ).resolves.toBe(false);
    // No committee at all → false regardless.
    await expect(
      CompactApi.isCommitteeMember(bob, "/home/alice/parlor")
    ).resolves.toBe(false);
  });

  it("an organization-held parcel resolves to the organization arm", async () => {
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({
      kind: "organization",
      templatePath: "/compact/executive",
    });
    vi.spyOn(ParcelApi, "coveringParcelOf").mockResolvedValue({
      getExtent: () => "/obj",
    } as unknown as Awaited<ReturnType<typeof ParcelApi.coveringParcelOf>>);
    const committee = await CompactApi.committeeOf("/stuff/thing/gear/hat");
    expect(committee).toEqual({
      kind: "organization",
      name: "/compact/executive",
      templatePath: "/compact/executive",
      subdivisionPath: "/obj",
    });
    // No channel through this face for an organization.
    await expect(CompactApi.committeeChannelOf("/stuff/thing/gear/hat")).resolves.toBeNull();
    await expect(CompactApi.ensureCommitteeChannel("/stuff/thing/gear/hat")).resolves.toBeNull();
  });

  it("isCommitteeMember over an organization is staff-or-head, resident only", async () => {
    vi.spyOn(ParcelApi, "ownerOf").mockResolvedValue({
      kind: "organization",
      templatePath: "/compact/executive",
    });
    vi.spyOn(ParcelApi, "coveringParcelOf").mockResolvedValue(null);
    const staffer = makeAvatar("staffer");
    const pm = makeAvatar("pm");
    const eve = makeAvatar("eve");
    // Not resident yet → nobody.
    await expect(CompactApi.isCommitteeMember(pm, "/obj/x")).resolves.toBe(false);
    const org = makeStuffAtPath(() => new OrganizationEntity(), "/compact/executive");
    org.appointingAuthority = { kind: "office", office: "prime-minister" };
    vi.spyOn(EmploymentLogic.prototype, "holdsPosition").mockImplementation(
      (s) => s?.getIdentityPath() === "/platform/agent/Avatar/staffer",
    );
    vi.spyOn(EmploymentApi, "holdsAuthority").mockImplementation(
      async (s) => s?.getIdentityPath() === "/platform/agent/Avatar/pm",
    );
    await expect(CompactApi.isCommitteeMember(staffer, "/obj/x")).resolves.toBe(true);
    await expect(CompactApi.isCommitteeMember(pm, "/obj/x")).resolves.toBe(true);
    await expect(CompactApi.isCommitteeMember(eve, "/obj/x")).resolves.toBe(false);
  });

  it("⛔ isCommitteeMember: holding every office seats nobody on a committee (wizard-axis D18)", async () => {
    // Nobody sits on every committee — not the Prime Minister. Holding an
    // office seats nobody on a committee.
    vi.spyOn(GroupApi, "isMember").mockResolvedValue(false);
    makeStuffAtPath(
      () => new FakeEveryOfficeRegistry(),
      TemplatePaths.officeRegistry
    );
    CompactApi._resetOfficeRegistryRefForReload();
    const pm = makeAvatar("pm");
    await expect(
      CompactApi.isCommitteeMember(pm, "/world/terminus/city/registry")
    ).resolves.toBe(false);
    CompactApi._resetOfficeRegistryRefForReload();
  });

  it("committeeChannelOf names the committee's subject at /compact/committees/<name>", async () => {
    const at = vi
      .spyOn(SubjectApi, "subjectAt")
      .mockImplementation(async (path: string) =>
        path === CHANNEL ? ({} as Subject) : null
      );
    await expect(
      CompactApi.committeeChannelOf("/world/terminus/city/registry")
    ).resolves.toEqual({ name: CHANNEL });
    expect(at).toHaveBeenCalledWith(CHANNEL);
    // No committee → no channel.
    await expect(
      CompactApi.committeeChannelOf("/home/alice/parlor")
    ).resolves.toBeNull();
  });

  it("ensureCommitteeChannel is idempotent and makes the subject only inside an act", async () => {
    const make = vi.spyOn(SubjectApi, "makeFor").mockResolvedValue({} as Subject);
    // Existing subject → no make, same view.
    vi.spyOn(SubjectApi, "subjectAt").mockResolvedValue({} as Subject);
    await expect(
      CompactApi.ensureCommitteeChannel("/world/terminus/city/registry")
    ).resolves.toEqual({ name: CHANNEL });
    expect(make).not.toHaveBeenCalled();

    // Absent, NO acting command context → no make (reads pure).
    vi.spyOn(SubjectApi, "subjectAt").mockResolvedValue(null);
    vi.spyOn(
      ExecutionContextApi,
      "getCurrentCommandContext"
    ).mockReturnValue(null as never);
    await expect(
      CompactApi.ensureCommitteeChannel("/world/terminus/city/registry")
    ).resolves.toBeNull();
    expect(make).not.toHaveBeenCalled();

    // Absent WITH an acting giver → a private subject, chat lit, read by
    // the committee's group (D22).
    const giver = makeAvatar("op");
    vi.spyOn(
      ExecutionContextApi,
      "getCurrentCommandContext"
    ).mockReturnValue({ commandGiver: giver } as never);
    await expect(
      CompactApi.ensureCommitteeChannel("/world/terminus/city/registry")
    ).resolves.toEqual({ name: CHANNEL });
    expect(make).toHaveBeenCalledWith(
      CHANNEL,
      { title: "terminus-committee", surfaces: { "open-chat": {} } },
      { mode: "private", allow: [GROUP_REF] },
    );
  });
});
