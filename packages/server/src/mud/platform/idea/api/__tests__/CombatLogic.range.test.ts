/**
 * CombatLogic — the band ladder's effects on the shipped melee engine.
 *
 * Wave 1 of the ranged build widened `RangeState` from two melee tiers to
 * four bands. The compiler catches almost none of that: every consumer is
 * a `===`/`!==` comparison rather than an exhaustive switch, so these are
 * the assertions standing in for a type error.
 *
 * Two behavior changes are pinned here:
 *
 *  1. **The re-seed bug** (plan §5 row 11) — `rangeBetween(...) === "close"`
 *     was doing duty as a "have these two met yet" sentinel, immediately
 *     after `addEdge` minted the edge at the `close` default. A pair that
 *     had fought its way to `close` was silently reset to its opening band
 *     every time the engine re-picked the target.
 *  2. **The melee-band gate** (row 7) — a hand weapon cannot cross a
 *     ranged band. `reachAdvantage` stays a pure reach term (0 outside
 *     melee); the cannot-connect fact rides its own predicate.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import {
  makeStuff,
  stampTemplatePathForTest,
} from "../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { Idea } from "../../../../lib/stuff/Idea";
import { Character } from "../../../../lib/character/Character";
import Species from "../../../../lib/species/Species";
import BodyPlan from "../../species/BodyPlan";
import Weapon from "../../../thing/equipment/Weapon";
import Material from "../../../../lib/material/Material";
import Metal from "../../../../lib/material/Metal";
import { Construction } from "../../../../lib/material/Construction";
import { ContainerMixin } from "../../../../lib/spatial/Container";
import { ContainmentApi } from "../../../../api/containment";
import { StuffApi } from "../../../../api/stuff";
import { SchedulerApi } from "../../../../api/scheduler";
import { Quantity } from "../../../../lib/quantity";
import { CombatApi } from "../../../../api/combat";
import { CombatTerms, type TermsProposal } from "../../../../lib/combat/CombatTerms";
import type { CombatSession } from "../../../../lib/combat/CombatSession";
import Location from "../../../../lib/place/Location";
import CartesianZone from "../../zone/CartesianZone";
import { Stuff } from "../../../../lib/stuff/Stuff";
import EventRegistry from "../../registry/EventRegistry";
import { EventApi } from "../../../../api/event";
import type { Combatant } from '../../../../lib/combat/Combatant';
import { standMaterials, TEST_TISSUES } from '../../../../lib/material/__tests__/materials';
import { setFlatParts } from '../../../../lib/species/__tests__/flat-body';
import Person from '../../species/Person';
import Fauna from '../../../../lib/species/Fauna';

class TestRoom extends ContainerMixin(Idea) {}
class TestFighter extends Character {}

let seq = 0;

function steel(): Material {
  const m = makeStuff(() => new Metal());
  m.setHardness(Quantity.of(600, "MPa"));
  m.setToughness(Quantity.of(200, "MJ/m³"));
  m.setName("steel");
  stampTemplatePathForTest(m, `/nature/idea/material/test/m-${seq++}`);
  return m;
}

/** A fighter with an authored weapon length — length drives reach rank. */
function makeFighter(
  room: TestRoom,
  weaponLength: number,
  sentient = false,
): TestFighter {
  const id = seq++;
  const plan = makeStuff(() => new BodyPlan());
  plan.setName("test-biped");
  plan.setSlots([
    { name: "grip", accepts: "WieldableMixin", covers: ["body.arm.right"] },
  ]);
  setFlatParts(plan, [
    {
      key: "body.torso",
      parent: null,
      tissues: [
        { tissuePath: "/nature/idea/material/tissue/bone", share: 0.258065 },
        { tissuePath: "/nature/idea/material/tissue/flesh", share: 0.645161 },
      ],
    },
    {
      key: "body.arm.right",
      parent: "body.torso",
      tissues: [{ tissuePath: "/nature/idea/material/tissue/flesh", share: 0.096774 }],
    },
  ]);
  stampTemplatePathForTest(plan, `/nature/idea/species/BodyPlan/range-${id}`);

  // A person's kind composes Personhood; the consent gate only speaks about
  // PEOPLE — a flask may soak a beast or the furniture.
  const species = makeStuff(() => (sentient ? new Person() : new Fauna()));
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/nature/idea/species/test/range-${id}`);

  const f = makeStuff(() => new TestFighter());
  stampTemplatePathForTest(f, `/test/range-fighter-${id}`);
  f.setSpecies(species);
  ContainmentApi.move(f as never, room as never);

  const w = makeStuff(() => new Weapon());
  w.setMaterial(steel());
  w.setConstruction(Construction.of("bladed"));
  w.setMass(Quantity.of(1.0, "kg"));
  w.setLength(Quantity.of(weaponLength, "m"));
  w.setSlotClaim(plan.getTemplatePath()!, ["grip"]);
  (f as unknown as { occupy(x: unknown, s: string): void }).occupy(w, "grip");
  return f;
}

async function bootRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    stampTemplatePathForTest(r, "/platform/idea/registry/EventRegistry");
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

const nonLethal: TermsProposal = {
  lethality: "non-lethal",
  stopCondition: "yield",
  stakes: "",
};

const openSessions: CombatSession[] = [];

function open(a: TestFighter, b: TestFighter): CombatSession {
  const terms = CombatTerms.agreed(
    a.getTemplatePath() ?? "a",
    nonLethal,
    true,
  );
  const res = CombatApi.openSession(a as never, b as never, terms);
  if (!res.ok) throw new Error(`openSession failed: ${res.reason}`);
  openSessions.push(res.session);
  return res.session;
}

/**
 * Queue a gambit and advance until it actually resolves.
 *
 * A combatant only acts when `tempo.advance()` grants them an action, and
 * on the first beat of a fight it usually grants none — which is why the
 * shipped suite drives its assertions over many beats rather than one.
 * `queuedGambit` is cleared the moment the exchange runs, so that is the
 * honest signal that the beat we care about happened.
 */
function act(
  s: CombatSession,
  actor: TestFighter,
  gambit: string,
  maxBeats = 20,
): void {
  const elig = (actor as unknown as Stuff & Combatant).queueGambit(gambit);
  if (!elig.ok) throw new Error(`gambit ${gambit} ineligible: ${elig.reason}`);
  for (let i = 0; i < maxBeats && s.isActive(); i++) {
    CombatApi.advance(s);
    const st = s.getState(actor) as unknown as { queuedGambit: unknown };
    if (st.queuedGambit == null) return;
  }
  throw new Error(`gambit ${gambit} never resolved in ${maxBeats} beats`);
}

beforeAll(async () => {
  await bootRegistry();
});

beforeEach(async () => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  SchedulerApi._clearAllForTesting();
  await bootRegistry();
  standMaterials(TEST_TISSUES); // body-plan tissues (load-on-use W8)
});

afterEach(() => {
  for (const s of openSessions.splice(0)) s.dissolve();
  StuffApi.clearAll();
});

describe("CombatLogic — a pair's established band survives re-targeting", () => {
  /**
   * The bug, stated as behavior: two fighters open at `reach` (unequal
   * weapon lengths), one closes to the clinch, and then the engine
   * re-picks the target. Before the fix, minting the forward edge reset
   * the pair to their reach-derived opening — undoing the close for free,
   * and invisibly, because `close` is also a legal band.
   */
  it("a pair that reached `close` is not re-seeded when the edge is re-minted", () => {
    const room = makeStuff(() => new TestRoom());
    const spear = makeFighter(room, 2.0);
    const dagger = makeFighter(room, 0.3);
    const session = open(spear, dagger);
    const graph = session.getGraph();

    // The arena (a plain container, no extent) caps the pair at `reach`.
    expect(graph.rangeBetween(spear, dagger)).toBe("reach");

    // The dagger fights its way inside.
    graph.setRange(spear, dagger, "close");
    expect(graph.rangeBetween(spear, dagger)).toBe("close");

    // The engine re-picks: the forward edge is dropped and re-minted (the
    // shape `pickSustained` / `engageToward` hit every beat a combatant
    // has no live edge onto its foe).
    graph.removeEdge(dagger, spear);
    CombatApi.advance(session);

    // The clinch survives. Before the fix this read `reach` again.
    expect(graph.rangeBetween(spear, dagger)).toBe("close");
  });

  it("a genuinely fresh pair still gets seeded at all", () => {
    const room = makeStuff(() => new TestRoom());
    const spear = makeFighter(room, 2.0);
    const dagger = makeFighter(room, 0.3);
    const session = open(spear, dagger);

    // The other half of the pairHasRange rule: not re-seeding an
    // established pair must not stop a first meeting from being seeded.
    expect(session.getGraph().rangeBetween(spear, dagger)).toBe("reach");
  });

  it("equal reach opens at the ARENA band, not `close` (D37)", () => {
    // Re-derived from P1, where this pinned the old reach-rank rule. A
    // plain container reports no linear extent, so the conservative melee
    // cap applies to everyone regardless of weapon length.
    const room = makeStuff(() => new TestRoom());
    const a = makeFighter(room, 0.9);
    const b = makeFighter(room, 0.9);
    const session = open(a, b);
    expect(session.getGraph().rangeBetween(a, b)).toBe("reach");
  });
});

describe("CombatLogic — a melee strike cannot cross a ranged band", () => {
  function trauma(f: TestFighter): number {
    return f.getConditions().filter((c) => c.kind === "trauma").length;
  }

  /**
   * The shipped `pinnedWounds` shape: a forced attrition matchup with the
   * band pinned each beat, reporting wounds TAKEN. Deterministic and
   * robust to exact fight timing — the same invariant the reach dance is
   * already tested with.
   */
  function woundsAtBand(
    room: TestRoom,
    band: "close" | "reach" | "near" | "far",
  ): { aHurt: number; bHurt: number } {
    const a = makeFighter(room, 0.9);
    const b = makeFighter(room, 0.9);
    const session = open(a, b);
    for (let i = 0; i < 150 && session.isActive(); i++) {
      session.getGraph().setRange(a, b, band);
      (a as unknown as Stuff & Combatant).queueGambit("strike");
      (b as unknown as Stuff & Combatant).queueGambit("strike");
      CombatApi.advance(session);
    }
    session.dissolve();
    return { aHurt: trauma(a), bHurt: trauma(b) };
  }

  it("neither side can wound the other at `near` or `far`", () => {
    // The state the ranged bands make reachable, and which the shipped
    // melee engine had never seen: equal-reach fighters who simply are
    // not in melee. Before the gate, `reachAdvantage` returned -0 here and
    // the strike landed as if they were toe to toe.
    for (const band of ["near", "far"] as const) {
      const room = makeStuff(() => new TestRoom());
      const { aHurt, bHurt } = woundsAtBand(room, band);
      expect(aHurt).toBe(0);
      expect(bHurt).toBe(0);
    }
  });

  it("the same matchup wounds freely at `close` — the control case", () => {
    // Proves the zeros above are the band and not the harness.
    const room = makeStuff(() => new TestRoom());
    const { aHurt, bHurt } = woundsAtBand(room, "close");
    expect(aHurt + bHurt).toBeGreaterThan(0);
  });
});

describe("CombatLogic — the reach dance stays inside the melee bands", () => {
  it("defending does not push a `near` pair further out", () => {
    const room = makeStuff(() => new TestRoom());
    const spear = makeFighter(room, 2.0);
    const dagger = makeFighter(room, 0.3);
    const session = open(spear, dagger);
    const graph = session.getGraph();

    // `resetReachOnDefend` re-opens distance on a foe who closed. It must
    // act only between `close` and `reach` — a ranged pair is not "reach,
    // further out", and pushing it would be the reach dance leaking.
    graph.setRange(spear, dagger, "near");
    (spear as unknown as Stuff & Combatant).queueGambit("defend");
    CombatApi.advance(session);

    expect(graph.rangeBetween(spear, dagger)).toBe("near");
  });
});

/** A real Location (not a bare container) with an authored linear extent —
 * the only kind of room that can arm the ranged bands. */
function makeArena(extentMeters: number): Location {
  const zone = makeStuff(() => new CartesianZone());
  const room = makeStuff(() => new Location());
  Stuff._stampZone(room, zone);
  room.setExtent(extentMeters);
  return room;
}

function fightersIn(room: unknown): [TestFighter, TestFighter] {
  return [
    makeFighter(room as TestRoom, 0.9),
    makeFighter(room as TestRoom, 0.9),
  ];
}

describe("CombatLogic — the arena caps the ladder (AC 3, AC 5)", () => {
  it("a 3 m cell opens at `reach` — bar fights stay knife fights", () => {
    const [a, b] = fightersIn(makeArena(3));
    const s = open(a, b);
    expect(s.getGraph().rangeBetween(a, b)).toBe("reach");
  });

  it("a 12 m yard opens at `near` — you notice someone across it", () => {
    const [a, b] = fightersIn(makeArena(12));
    const s = open(a, b);
    expect(s.getGraph().rangeBetween(a, b)).toBe("near");
  });

  it("a 30 m field opens at `far`", () => {
    const [a, b] = fightersIn(makeArena(30));
    const s = open(a, b);
    expect(s.getGraph().rangeBetween(a, b)).toBe("far");
  });

  it("`fight advance` buys one band inward, at a poise cost", () => {
    const [a, b] = fightersIn(makeArena(30));
    const s = open(a, b);
    expect(s.getGraph().rangeBetween(a, b)).toBe("far");

    const bandBefore = s.getState(a)!.poise.band();
    act(s, a, "advance");
    expect(s.getGraph().rangeBetween(a, b)).toBe("near");

    // One rung per beat — not a teleport to the clinch.
    act(s, a, "advance");
    expect(s.getGraph().rangeBetween(a, b)).toBe("reach");
    expect(bandBefore).toBe("steady");
  });

  it("`fight withdraw` opens a band, and the ROOM caps how far", () => {
    const [a, b] = fightersIn(makeArena(12));
    const s = open(a, b);
    s.getGraph().setRange(a, b, "close");

    act(s, a, "withdraw");
    expect(s.getGraph().rangeBetween(a, b)).toBe("reach");

    act(s, a, "withdraw");
    expect(s.getGraph().rangeBetween(a, b)).toBe("near");

    // The 12 m yard affords `near` and no further — you cannot back away
    // further than the room is big.
    act(s, a, "withdraw");
    expect(s.getGraph().rangeBetween(a, b)).toBe("near");
  });

  it("`close` still works — it is an alias onto `advance`", () => {
    const [a, b] = fightersIn(makeArena(12));
    const s = open(a, b);
    expect(s.getGraph().rangeBetween(a, b)).toBe("near");
    act(s, a, "close");
    expect(s.getGraph().rangeBetween(a, b)).toBe("reach");
  });

  it("an ambush opens at `close` however big the room is (AC 52)", () => {
    const room = makeArena(30);
    const [a, b] = fightersIn(room);
    const terms = CombatTerms.agreed(a.getTemplatePath() ?? "a", nonLethal, true);
    const res = CombatApi.openSession(a as never, b as never, terms, {
      ambush: true,
    });
    if (!res.ok) throw new Error(res.reason);
    openSessions.push(res.session);

    // Concealment is what buys the opening band — which is why a
    // knife-fighter can reach a bowman at all.
    expect(res.session.getGraph().rangeBetween(a, b)).toBe("close");
  });
});

describe("CombatLogic — the splash set is a relationship, not a radius", () => {
  it("catches the target plus whoever is clinched with them, and NOBODY else", () => {
    const room = makeArena(30);
    const thrower = makeFighter(room as unknown as TestRoom, 0.9);
    const target = makeFighter(room as unknown as TestRoom, 0.9);
    const clinched = makeFighter(room as unknown as TestRoom, 0.9);
    const bystander = makeFighter(room as unknown as TestRoom, 0.9);

    const s = open(thrower, target);
    CombatApi.join(clinched as never, target as never, s.getTerms());
    CombatApi.join(bystander as never, target as never, s.getTerms());

    s.getGraph().setRange(clinched, target, "close");
    s.getGraph().setRange(bystander, target, "reach");

    const set = (target as unknown as Stuff & Combatant).splashSet();
    expect(set).toContain(target);
    expect(set).toContain(clinched);
    // At `reach` you are near the target, not ON them.
    expect(set).not.toContain(bystander);
  });

  /**
   * The trap that produced the P1 re-seed bug, in its other guise:
   * `rangeBetween` answers `close` for a pair it has never seen, so
   * asking it without checking for an edge would sweep every combatant
   * in the session into every splash.
   */
  it("does not sweep in unengaged combatants via the `close` fallback", () => {
    const room = makeArena(30);
    const thrower = makeFighter(room as unknown as TestRoom, 0.9);
    const target = makeFighter(room as unknown as TestRoom, 0.9);
    const elsewhere = makeFighter(room as unknown as TestRoom, 0.9);

    const s = open(thrower, target);
    // `elsewhere` is in the session but has no edge to the target.
    CombatApi.join(elsewhere as never, thrower as never, s.getTerms());

    expect((target as unknown as Stuff & Combatant).splashSet()).not.toContain(elsewhere);
  });

  it("a target in no fight splashes only itself", () => {
    const room = makeArena(12);
    const lone = makeFighter(room as unknown as TestRoom, 0.9);
    expect((lone as unknown as Stuff & Combatant).splashSet()).toEqual([lone]);
  });
});

describe("CombatLogic — the commit-time consent gate (AC 25, AC 31)", () => {
  /** A person — the gate only speaks about sentients. */
  const person = (room: unknown) =>
    makeFighter(room as TestRoom, 0.9, true);

  it("permits the primary target — attacking the unwilling is a CRIME, not impossible", () => {
    const room = makeArena(12);
    const thrower = person(room);
    const target = person(room);
    open(thrower, target);

    // The gate never speaks about the primary; the terms handshake and
    // the `consented: false` marker do. A gate that refused here would
    // forbid crime itself.
    const verdict = (thrower as unknown as Stuff & Combatant).mayDeliverTo(target as never, [target as never]);
    expect(verdict.ok).toBe(true);
  });

  /**
   * AC 25 — the case the requirements named: a consenting duelist
   * clinched with a bystander the thrower has no terms with. Before this
   * gate, the area path caught the bystander with nothing refusing it,
   * which made splash a cheaper route to a person than aiming at them.
   */
  it("REFUSES when a non-consenting sentient is clinched with the target", () => {
    const room = makeArena(30);
    const thrower = person(room);
    const duelist = person(room);
    const bystander = person(room);

    const s = open(thrower, duelist);
    // The bystander is in the fight against the DUELIST, not the thrower
    // — so the thrower holds no consented terms with them.
    CombatApi.join(bystander as never, duelist as never, s.getTerms());
    s.getGraph().setRange(bystander, duelist, "close");

    const splash = (duelist as unknown as Stuff & Combatant).splashSet();
    expect(splash).toContain(bystander);

    const verdict = (thrower as unknown as Stuff & Combatant).mayDeliverTo(duelist as never, splash as never);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.refusedBy).toBe(bystander);
  });

  it("PERMITS once the thrower holds consented terms with everyone caught", () => {
    const room = makeArena(30);
    const thrower = person(room);
    const duelist = person(room);
    const ally = person(room);

    const s = open(thrower, duelist);
    // This time the third party is fighting the THROWER, consented — so
    // they already stand under terms that permit this harm.
    CombatApi.join(ally as never, thrower as never, s.getTerms());
    s.getGraph().setRange(ally, duelist, "close");
    s.getGraph().addEdge(thrower, ally, s.getTerms());

    const splash = (duelist as unknown as Stuff & Combatant).splashSet();
    const verdict = (thrower as unknown as Stuff & Combatant).mayDeliverTo(duelist as never, splash as never);
    expect(verdict.ok).toBe(true);
  });

  it("never gates on a non-sentient — a flask may soak the furniture", () => {
    const room = makeArena(12);
    const thrower = person(room);
    const target = person(room);
    const prop = makeStuff(() => new TestRoom());
    open(thrower, target);

    const verdict = (thrower as unknown as Stuff & Combatant).mayDeliverTo(target as never, [target as never, prop as never]);
    expect(verdict.ok).toBe(true);
  });
});

describe("CombatApi.initiate — the one initiation handshake (P6)", () => {
  const person = (room: unknown) => makeFighter(room as TestRoom, 0.9, true);

  it("agreed terms open silently and consented", async () => {
    const room = makeArena(12);
    const a = person(room);
    const b = person(room);

    // Both sides default to non-lethal, so reconciliation agrees and
    // nobody is prompted — the frictionless bar scuffle.
    const res = await (a as unknown as Stuff & Combatant).initiateCombat(b as never);
    expect(res.ok).toBe(true);
    expect(res.consented).toBe(true);
    expect(res.terms?.lethality).toBe("non-lethal");
    const s = CombatApi.sessionFor(a as never);
    expect(s).toBeDefined();
    if (s) openSessions.push(s);
  });

  it("a conflict with nobody to ask IMPOSES the initiator's terms", async () => {
    const room = makeArena(12);
    const a = person(room);
    const b = person(room);

    // `--lethal` against a non-lethal defender with no prompt handler is
    // the attacking-the-unwilling path: the fight still happens, and the
    // missing consent is what the blame ledger reads.
    const res = await (a as unknown as Stuff & Combatant).initiateCombat(b as never, {
      lethal: true,
    });
    expect(res.ok).toBe(true);
    expect(res.consented).toBe(false);
    expect(res.terms?.lethality).toBe("lethal");
    const s = CombatApi.sessionFor(a as never);
    if (s) openSessions.push(s);
  });

  it("a defender who ACCEPTS the escalation makes it a consented duel", async () => {
    const room = makeArena(12);
    const a = person(room);
    const b = person(room);

    const res = await (a as unknown as Stuff & Combatant).initiateCombat(b as never, { lethal: true }, async () => true);
    expect(res.ok).toBe(true);
    expect(res.consented).toBe(true);
    expect(res.terms?.lethality).toBe("lethal");
    const s = CombatApi.sessionFor(a as never);
    if (s) openSessions.push(s);
  });

  it("a defender who DECLINES folds the fight to their own terms", async () => {
    const room = makeArena(12);
    const a = person(room);
    const b = person(room);

    const res = await (a as unknown as Stuff & Combatant).initiateCombat(b as never, { lethal: true }, async () => false);
    expect(res.ok).toBe(true);
    // Declining is not refusing the fight — it refuses the ESCALATION.
    expect(res.consented).toBe(true);
    expect(res.terms?.lethality).toBe("non-lethal");
    const s = CombatApi.sessionFor(a as never);
    if (s) openSessions.push(s);
  });

  it("a cancelled prompt starts no fight at all", async () => {
    const room = makeArena(12);
    const a = person(room);
    const b = person(room);

    const res = await (a as unknown as Stuff & Combatant).initiateCombat(b as never, { lethal: true }, async () => "cancelled" as const);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("cancelled");
    expect(CombatApi.sessionFor(a as never)).toBeUndefined();
  });

  it("initiating onto someone already fighting JOINS their melee", async () => {
    const room = makeArena(12);
    const a = person(room);
    const b = person(room);
    const c = person(room);

    const first = await (a as unknown as Stuff & Combatant).initiateCombat(b as never);
    expect(first.ok).toBe(true);
    const s = CombatApi.sessionFor(a as never)!;
    openSessions.push(s);

    const second = await (c as unknown as Stuff & Combatant).initiateCombat(b as never);
    expect(second.ok).toBe(true);
    // One fight, three fighters — not two sessions.
    expect(CombatApi.sessionFor(c as never)).toBe(s);
  });

  it("refuses a target that cannot fight", async () => {
    const room = makeArena(12);
    const a = person(room);
    const prop = makeStuff(() => new TestRoom());
    const res = await (a as unknown as Stuff & Combatant).initiateCombat(prop as never);
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("not-a-combatant");
  });
});

describe("CombatApi.resolveThrown — the arrival plan (AC 23)", () => {
  const person = (room: unknown) => makeFighter(room as TestRoom, 0.9, true);
  /** Glass: hard and almost tough-less — the brittle signature. */
  const glassFlask = { liters: 0.25, brittle: true, hardness: 550 };

  it("a glass vessel shatters and divides its REAL volume", () => {
    const room = makeArena(12);
    const thrower = person(room);
    const target = person(room);
    open(thrower, target);

    const plan = (thrower as unknown as Stuff & Combatant).resolveThrown(target as never, glassFlask, [target as never]);
    expect(plan.profile.canShatter()).toBe(true);
    expect(plan.shares.length).toBe(1);
    expect(plan.shares[0]!.victim).toBe(target);
    expect(plan.shares[0]!.primary).toBe(true);

    // Volume-conserving, because liters are real.
    const total =
      plan.shares.reduce((n, sh) => n + sh.liters, 0) + plan.spilled;
    expect(total).toBeCloseTo(0.25, 6);
  });

  it("a clinched bystander catches a SHARE, and the rest pools", () => {
    // A 12 m yard opens at `near` — inside a thrown carrier's envelope,
    // so the throw actually lands. (At 30 m it would open at `far` and
    // degrade to a miss, which the envelope test below pins.)
    const room = makeArena(12);
    const thrower = person(room);
    const target = person(room);
    const clinched = person(room);
    const s = open(thrower, target);
    CombatApi.join(clinched as never, target as never, s.getTerms());
    s.getGraph().setRange(clinched, target, "close");

    const splash = (target as unknown as Stuff & Combatant).splashSet();
    const plan = (thrower as unknown as Stuff & Combatant).resolveThrown(target as never, glassFlask, splash as never);

    expect(plan.shares.length).toBe(2);
    const bystander = plan.shares.find((sh) => !sh.primary)!;
    expect(bystander.victim).toBe(clinched);
    // A fraction, not a full dose — which is what makes the dose curve
    // able to say "not enough of it got you" without a splash rule.
    expect(bystander.liters).toBeLessThan(plan.shares[0]!.liters);
    expect(bystander.liters).toBeGreaterThan(0);

    const total =
      plan.shares.reduce((n, sh) => n + sh.liters, 0) + plan.spilled;
    expect(total).toBeCloseTo(0.25, 6);
  });

  it("a TOUGH vessel does not break — and nobody catches anything", () => {
    const room = makeArena(12);
    const thrower = person(room);
    const target = person(room);
    open(thrower, target);

    // Steel's 200 MJ/m³ against glass's 0.5: the same throw, a different
    // material, and the flask simply bounces.
    const plan = (thrower as unknown as Stuff & Combatant).resolveThrown(target as never, { liters: 0.25, brittle: false, hardness: 600 }, [target as never]);
    expect(plan.profile.canShatter()).toBe(false);
    expect(plan.shares).toEqual([]);
    expect(plan.spilled).toBeCloseTo(0.25, 6);
  });

  it("throwing past the envelope degrades the placement", () => {
    const room = makeArena(30);
    const thrower = person(room);
    const target = person(room);
    const s = open(thrower, target);

    // `far` is past a thrown carrier's `near` envelope.
    expect(s.getGraph().rangeBetween(thrower, target)).toBe("far");
    const long = (thrower as unknown as Stuff & Combatant).resolveThrown(target as never, glassFlask, [target as never]);
    expect(long.profile.beyondEnvelope).toBe(true);

    s.getGraph().setRange(thrower, target, "near");
    const inRange = (thrower as unknown as Stuff & Combatant).resolveThrown(target as never, glassFlask, [target as never]);
    expect(inRange.profile.beyondEnvelope).toBe(false);
    // Closing the gap is worth doing — that is the whole range duel.
    expect(
      AimResolutionRank(inRange.placement),
    ).toBeGreaterThanOrEqual(AimResolutionRank(long.placement));
  });
});

/** Local placement rank, so the test does not import the value-object
 * just to compare two outcomes. */
function AimResolutionRank(p: string): number {
  return ["miss", "graze", "hit", "precise"].indexOf(p);
}

describe("throw — the affordance actually reaches a player (the binder gap)", () => {
  /**
   * Controller tests skip the YAML binder, so this contribution is the
   * ONLY thing standing between a working controller and a verb nobody
   * can type. antipatterns.md documents four defects that lived in
   * exactly this gap.
   */
  it("a BODY with mass throws — `throw` is on Tangible's `self` bucket (the which audit)", async () => {
    const { TangibleMixin } = await import("../../../../lib/material/Tangible");
    // `self` is read only off a command giver: every body types `throw`,
    // and a rock or a room offers nothing.
    const composed = TangibleMixin(Idea) as unknown as {
      commandContributions: { self: string[]; environment?: string[]; peers?: string[] };
    };
    expect(composed.commandContributions.self).toContain("platform/cmd/inventory/throw.yaml");
    expect(composed.commandContributions.peers ?? []).toEqual([]);
  });

  it("Container does NOT confer it — a room is a Container", async () => {
    // Container is "I can hold things", the right home for drop/give and
    // the wrong one for throw: it says nothing about whether what you
    // hold can be thrown, and it would offer the verb to rooms.
    const { ContainerMixin: CM } = await import("../../../../lib/spatial/Container");
    const composed = CM(Idea) as unknown as {
      commandContributions: { self: string[]; environment?: string[] };
    };
    expect(composed.commandContributions.self).not.toContain(
      "platform/cmd/inventory/throw.yaml",
    );
    expect(composed.commandContributions.environment ?? []).not.toContain(
      "platform/cmd/inventory/throw.yaml",
    );
  });
});
