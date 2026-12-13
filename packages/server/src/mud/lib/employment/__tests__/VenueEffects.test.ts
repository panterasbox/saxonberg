/**
 * The house's dialogue effects (eternal-city D16, D17): `venue-list` keeps
 * the runners' list, `call-out` fetches a colleague who walks as himself,
 * and `NPC.answerCall` is who may call whom, to where.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, vi, afterEach } from "vitest";
import { VENUE_LIST_EFFECT, CALL_OUT_EFFECT } from "../VenueEffects";
import { DocumentApi } from "../../../api/document";
import { StuffApi } from "../../../api/stuff";
import { EmploymentApi } from "../../../api/employment";
import { MixinApi } from "../../../api/mixin";
import { TestHarnessApi } from "../../../api/test-harness";
import { ExecutionContextApi } from "../../../api/execution-context";
import { BrainMoves } from "../../behavior/BrainMoves";
import NPC from "../../npc/NPC";
import type { Stuff } from "../../stuff/Stuff";

const LIST = "/test/venue/idea/business/records/runners";
const BAR = "/test/venue/place/bar";

afterEach(() => {
  vi.restoreAllMocks();
});

function person(key: string | null): Stuff {
  return { getIdentityPath: () => key } as unknown as Stuff;
}

describe("venue-list", () => {
  const house = { employs: () => true } as never;
  const dave = { getContainer: () => ({ getTemplatePath: () => BAR }) } as unknown as Stuff;
  function atTheBar(): void {
    vi.spyOn(MixinApi, "isContainable").mockReturnValue(true);
    vi.spyOn(EmploymentApi, "businessAt").mockReturnValue(house);
  }

  it("files the interlocutor on the house's list AS THE HOUSE, a venue-list document", async () => {
    atTheBar();
    vi.spyOn(DocumentApi, "read").mockResolvedValue({ getData: () => ({ subjects: ["/a"] }) } as never);
    const save = vi.spyOn(DocumentApi, "saveAsBusiness").mockResolvedValue();
    await VENUE_LIST_EFFECT.apply({ npc: dave, player: person("/newcomer"), effect: { verb: "venue-list", path: LIST } });
    expect(save).toHaveBeenCalledWith(house, LIST, "venue-list", { subjects: ["/a", "/newcomer"] });
  });

  it("starts the list when there is none, and never lists a name twice", async () => {
    atTheBar();
    const read = vi.spyOn(DocumentApi, "read").mockResolvedValue(null);
    const save = vi.spyOn(DocumentApi, "saveAsBusiness").mockResolvedValue();
    await VENUE_LIST_EFFECT.apply({ npc: dave, player: person("/newcomer"), effect: { path: LIST } });
    expect(save).toHaveBeenLastCalledWith(house, LIST, "venue-list", { subjects: ["/newcomer"] });
    read.mockResolvedValue({ getData: () => ({ subjects: ["/newcomer"] }) } as never);
    await VENUE_LIST_EFFECT.apply({ npc: dave, player: person("/newcomer"), effect: { path: LIST } });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("throws where no house operates", async () => {
    vi.spyOn(MixinApi, "isContainable").mockReturnValue(true);
    vi.spyOn(EmploymentApi, "businessAt").mockReturnValue(null);
    await expect(
      VENUE_LIST_EFFECT.apply({ npc: dave, player: person("/newcomer"), effect: { path: LIST } }),
    ).rejects.toThrow(/no house operates/);
  });

  it("throws for someone with no identity to list", async () => {
    await expect(
      VENUE_LIST_EFFECT.apply({ npc: person("/dave"), player: person(null), effect: { path: LIST } }),
    ).rejects.toThrow(/no identity/);
  });

  it("validates its path", () => {
    expect(VENUE_LIST_EFFECT.validate!({})).toHaveLength(1);
    expect(VENUE_LIST_EFFECT.validate!({ path: LIST })).toEqual([]);
  });
});

describe("call-out", () => {
  const house = { employs: () => true } as never;
  const bartender = { getContainer: () => ({ getTemplatePath: () => BAR }) } as unknown as Stuff;

  it("asks the named colleague to come to where the speaker stands, for the house there", async () => {
    const dave = Object.create(NPC.prototype) as NPC;
    const answer = vi.spyOn(dave, "answerCall").mockResolvedValue(true);
    vi.spyOn(StuffApi, "findByTemplatePath").mockReturnValue(dave as never);
    vi.spyOn(MixinApi, "isContainable").mockReturnValue(true);
    const businessAt = vi.spyOn(EmploymentApi, "businessAt").mockReturnValue(house);
    await CALL_OUT_EFFECT.apply({ npc: bartender, player: person("/p"), effect: { who: "/test/venue/agent/owner" } });
    expect(businessAt).toHaveBeenCalledWith(BAR);
    expect(answer).toHaveBeenCalledWith(house, BAR);
  });

  it("stands a colleague up by the call when he is not standing yet (load on use)", async () => {
    vi.spyOn(StuffApi, "findByTemplatePath").mockReturnValue(undefined);
    const stood = vi.spyOn(StuffApi, "singleton").mockResolvedValue(person("/x") as never);
    const businessAt = vi.spyOn(EmploymentApi, "businessAt");
    await CALL_OUT_EFFECT.apply({ npc: bartender, player: person("/p"), effect: { who: "/test/venue/agent/owner" } });
    expect(stood).toHaveBeenCalledWith("/test/venue/agent/owner");
    // Not a person who can answer: nothing else happens.
    expect(businessAt).not.toHaveBeenCalled();
  });
});

describe("NPC.answerCall", () => {
  const bartender = person("/bartender");
  function houseWith(staff: unknown[], operates: string[]): never {
    return {
      employs: (s: unknown) => staff.includes(s),
      hasProprietor: async () => false,
      getOperatingLocations: () => operates,
    } as never;
  }

  it("walks to the place by his own moves, as himself, when a colleague calls him there", async () => {
    const dave = Object.create(NPC.prototype) as NPC;
    const asSelf = vi.spyOn(ExecutionContextApi, "runAsSelf").mockImplementation(((fn: () => unknown) => fn()) as never);
    const goTo = vi.spyOn(BrainMoves.prototype, "goTo").mockResolvedValue(true);
    const ok = await TestHarnessApi.actAs(bartender, () => dave.answerCall(houseWith([bartender, dave], [BAR]), BAR));
    expect(ok).toBe(true);
    expect(asSelf).toHaveBeenCalled();
    expect(goTo).toHaveBeenCalledWith(BAR);
  });

  it("does not answer a stranger, a house he does not work for, or a place it does not operate", async () => {
    const dave = Object.create(NPC.prototype) as NPC;
    const goTo = vi.spyOn(BrainMoves.prototype, "goTo").mockResolvedValue(true);
    const stranger = person("/stranger");
    expect(await TestHarnessApi.actAs(stranger, () => dave.answerCall(houseWith([bartender, dave], [BAR]), BAR))).toBe(false);
    expect(await TestHarnessApi.actAs(bartender, () => dave.answerCall(houseWith([bartender], [BAR]), BAR))).toBe(false);
    expect(await TestHarnessApi.actAs(bartender, () => dave.answerCall(houseWith([bartender, dave], [BAR]), "/elsewhere"))).toBe(false);
    expect(goTo).not.toHaveBeenCalled();
  });
});
