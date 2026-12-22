/**
 * The Receivership's title (capital-faucet D9, D10; review question P23): the
 * Receiver-General's seat writes the terms draft and the split rows under
 * `/compact/executive/organization/capital`, and the sub-extent claim wins over its ancestor
 * `/compact` (the executive's) — so a seated Receiver-General's draft is not
 * the Prime Minister's to write. The era's weight (`/compact/eras`) is NOT
 * under the seat: the Receiver-General cannot move how much an era counts.
 * Who can: the holder of `/compact` — the Prime Minister's seat, the same as
 * `/compact/law` today (recorded in the plan).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import AccessRegistry from "../idea/registry/AccessRegistry";
import GroupRegistry from "../idea/registry/GroupRegistry";
import Avatar from "../agent/PrimaryAvatar";
import { AccessApi } from "../../api/access";
import { ParcelApi } from "../../api/parcel";
import { StuffApi } from "../../api/stuff";
import { MixinApi } from "../../api/mixin";
import { EmploymentApi } from "../../api/employment";
import { PersistenceManager } from "../../../backend/PersistenceManager";
import { withSaveMany } from "../../lib/persistence/__tests__/pm-fake";
import { makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import type { PrincipalRef } from "../../lib/employment/Authority";
import type { Stuff } from "../../lib/stuff/Stuff";

/** The claims the platform pack ships (pack.yaml), longest prefix wins. */
const CLAIMS: Array<[string, string]> = [
  ["/compact/executive/organization/capital", "/compact/executive/organization/capital"],
  ["/compact", "/compact/executive/organization/prime-minister"],
];

let pm: Avatar;
let wren: Avatar;
let stranger: Avatar;
/** Who sits the Receiver-General's seat; null = vacant (duties with the PM). */
let receiver: Avatar | null;

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

function org(path: string) {
  const office = path === "/compact/executive/organization/capital" ? "receiver-general" : "prime-minister";
  return {
    getName: () => path,
    getPresentation: () => path,
    getAppointingAuthority: () => ({ kind: "office", office }) as PrincipalRef,
    employsAsStaff: () => false,
    hasProprietor: async (a: Stuff) => a === pm,
    opensBooksTo: async (a: Stuff) => a === pm,
  };
}

beforeEach(async () => {
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
  vi.spyOn(PersistenceManager, "get").mockReturnValue(withSaveMany({
    save: vi.fn(async () => "id"),
    find: vi.fn(async () => []),
    findById: vi.fn(async () => null),
    delete: vi.fn(async () => false),
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  const groups = makeStuffAtPath(() => new GroupRegistry(), "/platform/idea/registry/GroupRegistry");
  await groups.onCreate();
  const reg = makeStuffAtPath(() => new AccessRegistry(), "/platform/idea/registry/AccessRegistry");
  await reg.onCreate();
  pm = makeAvatar("pm");
  wren = makeAvatar("wren");
  stranger = makeAvatar("stranger");
  receiver = wren;
  vi.spyOn(ParcelApi, "ownerOf").mockImplementation(async (path: string) => {
    const hit = CLAIMS.find(([extent]) => path === extent || path.startsWith(`${extent}/`));
    return hit ? ({ kind: "organization", templatePath: hit[1] } as never) : null;
  });
  vi.spyOn(StuffApi, "singleton").mockImplementation((async (path: string) => org(path)) as never);
  vi.spyOn(MixinApi, "isOrganization").mockReturnValue(true);
  vi.spyOn(EmploymentApi, "holdsAuthority").mockImplementation(async (who, ref) => {
    if (ref?.kind !== "office") return false;
    if (ref.office === "prime-minister") return who === pm;
    return receiver ? who === receiver : who === pm;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  StuffApi.clearAll();
});

const TERMS = "/compact/executive/organization/capital/terms/alpha";
const SPLIT = "/compact/executive/organization/capital/splits/twitch";
const ERA = "/compact/eras/alpha";

describe("the Receivership's title (P23)", () => {
  it("the seated Receiver-General writes the draft and the splits", async () => {
    expect(await AccessApi.canAtPath(wren, "write-document", TERMS)).toBe(true);
    expect(await AccessApi.canAtPath(wren, "write-document", SPLIT)).toBe(true);
  });

  it("the sub-extent wins: the Prime Minister does not write a seated Receiver-General's draft", async () => {
    expect(await AccessApi.canAtPath(pm, "write-document", TERMS)).toBe(false);
  });

  it("vacant, the seat's duties are the Prime Minister's", async () => {
    receiver = null;
    expect(await AccessApi.canAtPath(pm, "write-document", TERMS)).toBe(true);
    expect(await AccessApi.canAtPath(wren, "write-document", TERMS)).toBe(false);
  });

  it("the Receiver-General cannot move an era's weight; the holder of /compact can", async () => {
    expect(await AccessApi.canAtPath(wren, "write-document", ERA)).toBe(false);
    expect(await AccessApi.canAtPath(pm, "write-document", ERA)).toBe(true);
  });

  it("a stranger writes none of it", async () => {
    for (const p of [TERMS, SPLIT, ERA]) expect(await AccessApi.canAtPath(stranger, "write-document", p)).toBe(false);
  });
});
