/**
 * PartyLogic / PartyApi — the party operational core, driven through the
 * real gated `PartyApi`. A party is a first-class Idea in the graph
 * (resolved by templatePath, no central registry); ad-hoc parties (never
 * persisted) let the whole lifecycle + the combat seam be exercised
 * without Mongo. Durable persistence + muster is validated by the live
 * demo.
 */

import "../../../../../test-bootstrap";
import { seedKernelContentStore } from '../../../../lib/security/__tests__/test-setup';
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  makeStuff,
  stampTemplatePathForTest,
} from "../../../../lib/security/__tests__/test-setup";
import { Idea } from "../../../../lib/stuff/Idea";
import { StuffApi } from "../../../../api/stuff";
import { PartyApi, DEFAULT_FORMATION_PATH } from "../../../../api/party";
import { SubjectApi } from "../../../../api/subject";
import { PlayerApi } from "../../../../api/player";
import { MixinApi } from "../../../../api/mixin";
import type Subject from "../../../../lib/forum/Subject";
import { type FormationPolicy } from "../../../../lib/combat/Formation";
import { PartyMemberMixin } from "../../../../lib/party/PartyMember";
import { AdvancementMixin } from '../../../../lib/advancement/Advancement';
import { Party } from "../../Party";
import { ProxyApi } from "../../../../api/proxy";
import type { Stuff } from "../../../../lib/stuff/Stuff";

// AdvancementMixin composed so the captain's own creditDeed exists —
// the command-deed mint lands on the actor since the OO sweep.
class TestMember extends AdvancementMixin(PartyMemberMixin(Idea)) {}

let seq = 0;

function member(): TestMember {
  const m = makeStuff(() => new TestMember());
  stampTemplatePathForTest(m, `/test/member-${seq++}`);
  return m;
}

/** An ad-hoc Party seeded through the real Api surface (`form` swallows
 * the faked chat subject), with `captain` as captain + active. The
 * party's mutation surface is participant/subsystem-gated now, so the
 * test drives the same path production does. */
async function seedParty(captain: TestMember, side = ""): Promise<Party> {
  const res = await captain.formParty(`party-${seq++}`, false);
  if (!res.ok) throw new Error(`seedParty: ${res.reason}`);
  if (side) await captain.setPartySide(side);
  return res.party;
}

/** Grow a seeded party by one member via the no-handshake hire path. */
async function seedJoin(captain: TestMember, joiner: TestMember): Promise<void> {
  const res = await captain.enlist(joiner as Stuff);
  if (!res.ok) throw new Error(`seedJoin: ${res.reason}`);
}

beforeEach(() => {
  vi.restoreAllMocks();
  // ⭐ A party is a CLONE with a minted identity now (the lineage is
  // `/platform/idea/Party`, the identity is the party's), so the store
  // has to hold the row.
  seedKernelContentStore([
    { path: '/platform/idea/Party', class: '/platform/idea/Party', data: {} },
  ]);
  StuffApi.clearAll();
  // Party chat (the floor build, N4): the subject the party's chat is,
  // made and closed by the party logic — faked at the subject seam.
  vi.spyOn(SubjectApi, "makeFor").mockResolvedValue({} as Subject);
  vi.spyOn(SubjectApi, "closeFor").mockResolvedValue(undefined);
});

describe("PartyApi — the combat seam (sideOf / areAllied)", () => {
  it("members of one party share a side; distinct solos never ally", async () => {
    const cap = member();
    const other = member();
    const party = await seedParty(cap);
    await seedJoin(cap, other);

    // Two members of the same party.
    expect(PartyApi.areAllied(cap as Stuff, other as Stuff)).toBe(true);
    expect(PartyApi.sideOf(cap as Stuff)).toBe(party.getCombatSide());

    // A partyless solo vs a party member.
    const loner = member();
    expect(PartyApi.sideOf(loner as Stuff)).toMatch(/^solo:/);
    expect(PartyApi.areAllied(cap as Stuff, loner as Stuff)).toBe(false);

    // Two distinct solos are their own sides.
    const loner2 = member();
    expect(PartyApi.areAllied(loner as Stuff, loner2 as Stuff)).toBe(false);
  });

  it("two parties pointed at the same combatSide are allied", async () => {
    const capA = member();
    const capB = member();
    await seedParty(capA, "faction:red");
    await seedParty(capB, "faction:red");
    expect(PartyApi.areAllied(capA as Stuff, capB as Stuff)).toBe(true);
  });
});

describe("PartyApi — lifecycle", () => {
  it("invite + accept grows the roster and sets the active pointer", async () => {
    const cap = member();
    const joiner = member();
    const party = await seedParty(cap);

    const inv = await cap.inviteToParty(joiner as Stuff);
    expect(inv.ok).toBe(true);
    const acc = await joiner.acceptPartyInvite();
    expect(acc.ok).toBe(true);
    expect(party.isMember(joiner.getTemplatePath()!)).toBe(true);
    expect(joiner.getActivePartyPath()).toBe(party.getIdentityPath());
    expect(PartyApi.areAllied(cap as Stuff, joiner as Stuff)).toBe(true);
  });

  it("rejects a second active party (one-active-party)", async () => {
    const cap = member();
    await seedParty(cap);
    const res = await cap.formParty("Second", false);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already-in-a-party");
  });

  it("only the captain can invite", async () => {
    const cap = member();
    const grunt = member();
    await seedParty(cap);
    await seedJoin(cap, grunt);

    const outsider = member();
    const res = await grunt.inviteToParty(outsider as Stuff);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not-the-captain");
  });

  it("captain leaving promotes an heir; last member out disbands ad-hoc", async () => {
    const cap = member();
    const heir = member();
    const party = await seedParty(cap);
    const path = party.getIdentityPath()!;
    await seedJoin(cap, heir);

    // Captain leaves → heir promoted.
    await cap.leaveParty();
    expect(party.getCaptainId()).toBe(heir.getTemplatePath());
    expect(party.isMember(cap.getTemplatePath()!)).toBe(false);
    expect(cap.getActivePartyPath()).toBe("");

    // Heir leaves → empty ad-hoc party is destructed from the graph.
    await heir.leaveParty();
    expect(StuffApi.findByTemplatePath(path)).toBeUndefined();
  });

  it("⭐ keeps the party's chat at /home/<leader>/party, read by the party, and closes it at disband (N4)", async () => {
    // A player founder: its workspace answers its home (paths D1).
    const founder = member();
    vi.spyOn(PlayerApi, "isAvatarStuff").mockImplementation(((s: Stuff) => s === founder) as never);
    const isWorkspace = MixinApi.isWorkspace.bind(MixinApi);
    vi.spyOn(MixinApi, "isWorkspace").mockImplementation(((s: Stuff) => s === founder || isWorkspace(s)) as never);
    const chat = "/home/leader-1/party";
    (founder as unknown as { getHomePath: () => string }).getHomePath = () => "/home/leader-1";
    const res = await founder.formParty("Vanguard", false);
    if (!res.ok) throw new Error(res.reason);
    expect(SubjectApi.makeFor).toHaveBeenCalledWith(
      chat,
      { title: "Vanguard", surfaces: { "open-chat": {} } },
      { mode: "private", allow: [res.party.partyRef()] },
    );
    expect(res.party.getChannelRef()).toBe(chat);
    expect(SubjectApi.closeFor).not.toHaveBeenCalled();
    const gone = await founder.disbandParty();
    expect(gone.ok).toBe(true);
    expect(SubjectApi.closeFor).toHaveBeenCalledWith(chat);
  });

  it("a founder with no home (an NPC) founds a party with no chat subject (paths D1)", async () => {
    const founder = member();
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const res = await founder.formParty("Vanguard", false);
    if (!res.ok) throw new Error(res.reason);
    expect(SubjectApi.makeFor).not.toHaveBeenCalled();
    expect(info.mock.calls.join(" ")).toContain("has no home; the party has no chat subject");
  });

  it("forms an ad-hoc party as an Idea in the graph, founder active + captain", async () => {
    const founder = member();
    const res = await founder.formParty("Vanguard", false);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const path = res.party.getIdentityPath()!;
      expect(res.party.isCaptain(founder.getTemplatePath()!)).toBe(true);
      expect(founder.getActivePartyPath()).toBe(path);
      expect(res.party.isDurable()).toBe(false);
      // The party is a live Idea, resolvable through the Stuff graph.
      expect(StuffApi.findByTemplatePath(path)).toBe(res.party);
    }
  });
});

/* ─────────────── the formation seam (combat-formations build) ─────────────── */

/** A resident formation Idea the chain can resolve (`StuffApi.singleton`
 * short-circuits to a live instance, so no template DB is needed). */
function residentFormation(name: string, roles: string[]): FormationPolicy {
  const path = `/platform/formations/${name}`;
  return PartyApi.formations().remember(path, PartyApi.formations().parse({ roles }, path));
}

describe("PartyApi — formation resolution (the total chain)", () => {
  it("a partyless combatant resolves to the default formation path", () => {
    const loner = member();
    expect(PartyApi.formationPathOf(loner as Stuff)).toBe(
      DEFAULT_FORMATION_PATH,
    );
    expect(PartyApi.roleOf(loner as Stuff)).toBe("");
    expect(PartyApi.isCaptain(loner as Stuff)).toBe(false);
  });

  it("a party that never chose resolves to the default formation path", async () => {
    const cap = member();
    await seedParty(cap);
    expect(PartyApi.formationPathOf(cap as Stuff)).toBe(DEFAULT_FORMATION_PATH);
    expect(PartyApi.isCaptain(cap as Stuff)).toBe(true);
  });

  it("a party of 1 can adopt any formation (no minimum-size gate)", async () => {
    residentFormation("vanguard", ["front", "back"]);
    const cap = member();
    await seedParty(cap);
    const res = await cap.setPartyFormation("vanguard");
    expect(res.ok).toBe(true);
    expect(PartyApi.formationPathOf(cap as Stuff)).toBe(
      "/platform/formations/vanguard",
    );
  });

  it("adopt + assign are captain-gated; roles come from the formation", async () => {
    residentFormation("vanguard", ["front", "back"]);
    const cap = member();
    const grunt = member();
    await seedParty(cap);
    await seedJoin(cap, grunt);

    // Non-captain can neither adopt nor assign.
    const adoptDenied = await grunt.setPartyFormation("vanguard");
    expect(adoptDenied).toEqual({ ok: false, reason: "not-the-captain" });
    // Assign before any formation is chosen → no role vocabulary yet.
    const early = await cap.assignPartyRole("front", grunt.getTemplatePath()!);
    expect(early).toEqual({ ok: false, reason: "no-formation" });

    await cap.setPartyFormation("vanguard");
    const assignDenied = await grunt.assignPartyRole("front", cap.getTemplatePath()!);
    expect(assignDenied).toEqual({ ok: false, reason: "not-the-captain" });

    // Unknown role rejected; a real role sticks and reads back via roleOf.
    const unknown = await cap.assignPartyRole("flanker", grunt.getTemplatePath()!);
    expect(unknown).toEqual({ ok: false, reason: "unknown-role" });
    const ok = await cap.assignPartyRole("front", grunt.getTemplatePath()!);
    expect(ok).toEqual({ ok: true });
    expect(PartyApi.roleOf(grunt as Stuff)).toBe("front");
    expect(PartyApi.roleOf(cap as Stuff)).toBe("");
  });

  it("adopting an unknown formation is rejected", async () => {
    const cap = member();
    await seedParty(cap);
    const res = await cap.setPartyFormation("phalanx");
    expect(res).toEqual({ ok: false, reason: "unknown-formation" });
  });

  it("roles are sets, not seats — many members may share one role", async () => {
    residentFormation("vanguard", ["front", "back"]);
    const cap = member();
    const a = member();
    const b = member();
    await seedParty(cap);
    await seedJoin(cap, a);
    await seedJoin(cap, b);
    await cap.setPartyFormation("vanguard");
    await cap.assignPartyRole("front", a.getTemplatePath()!);
    await cap.assignPartyRole("front", b.getTemplatePath()!);
    expect(PartyApi.roleOf(a as Stuff)).toBe("front");
    expect(PartyApi.roleOf(b as Stuff)).toBe("front");
  });

  it("a departing member's role assignment is released with them", async () => {
    residentFormation("vanguard", ["front", "back"]);
    const cap = member();
    const grunt = member();
    const party = await seedParty(cap);
    await seedJoin(cap, grunt);
    await cap.setPartyFormation("vanguard");
    await cap.assignPartyRole("front", grunt.getTemplatePath()!);
    await grunt.leaveParty();
    expect(party.roleOfMember(grunt.getTemplatePath()!)).toBe("");
  });

  it("formation + roles round-trip the durable record", () => {
    // The record mirror, not party mechanics — written past the
    // participant-gated mutation surface (the sanctioned RAW_TARGET /
    // unwrap test seam, the CombatLogic.test seedParty precedent).
    const party = makeStuff(() => new Party());
    stampTemplatePathForTest(party, `/obj/party/test-roundtrip-${seq++}`);
    const raw = ProxyApi.unwrap(party) as Party;
    raw.setDurable(true);
    raw.setFormationPath("/platform/formations/vanguard");
    raw.assignRole("player-1", "front");
    raw.assignRole("merc-2", "back");

    const rec = party.toRecord();
    expect(rec.formationPath).toBe("/platform/formations/vanguard");
    expect(rec.roleAssignments).toEqual({
      "player-1": "front",
      "merc-2": "back",
    });

    const revived = makeStuff(() => new Party());
    stampTemplatePathForTest(revived, `/obj/party/test-roundtrip-${seq++}`);
    (ProxyApi.unwrap(revived) as Party).applyRecord(rec);
    expect(revived.getFormationPath()).toBe(
      "/platform/formations/vanguard",
    );
    expect(revived.roleOfMember("player-1")).toBe("front");
    expect(revived.roleOfMember("merc-2")).toBe("back");
  });
});

describe("PartyApi — the adopt mint (leadership deed)", () => {
  it("setFormation mints the captain's command deed; a failed mint never blocks", async () => {
    residentFormation("vanguard", ["front", "back"]);
    const cap = member();
    await seedParty(cap);

    // Credits land on the captain's own creditDeed since the OO sweep.
    const deeds: Array<Record<string, unknown>> = [];
    const spy = vi
      .spyOn(
        cap as unknown as { creditDeed(sub: unknown): Promise<void> },
        "creditDeed",
      )
      .mockImplementation(async (sub: unknown) => {
        deeds.push(sub as Record<string, unknown>);
      });
    try {
      const res = await cap.setPartyFormation("vanguard");
      expect(res.ok).toBe(true);
      expect(deeds.some((d) => d.discipline === "command")).toBe(true);
    } finally {
      spy.mockRestore();
    }

    // A rejecting mint never blocks the switch.
    residentFormation("focus", []);
    const failing = vi
      .spyOn(
        cap as unknown as { creditDeed(sub: unknown): Promise<void> },
        "creditDeed",
      )
      .mockRejectedValue(new Error("no transcript store in unit test"));
    try {
      const res2 = await cap.setPartyFormation("focus");
      expect(res2.ok).toBe(true);
    } finally {
      failing.mockRestore();
    }
  });
});
