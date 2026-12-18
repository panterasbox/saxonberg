/**
 * MagicLogic — the cast pipeline (gates → spend → effects → provenance →
 * Transcript) and the per-primitive executors, each proven against its
 * backing Api. The catalogue is warmed from the REAL authored roster
 * seeds; competence bands are stubbed on the caster class so the
 * band gate is exercised without grinding BKT evidence.
 *
 * The heavy scene physics (firebolt igniting a dummy, spark through the
 * shared pool shocking the caster) are the Practicum integration test's
 * job — here each executor's contract + the accountability/provenance
 * legs are pinned.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import YAML from "yaml";
import { MagicApi } from "../../../../api/magic";
import { AppApi } from "../../../../api/app";
import { AppSettingKeys } from "../../../../lib/config/AppSettings";
import { ContainmentApi } from "../../../../api/containment";
import { AccountabilityApi } from "../../../../api/accountability";
import { StuffApi } from "../../../../api/stuff";
import { WorldClockApi } from "../../../../api/worldclock";
import "../../registry/WorldClockRegistry";
import SpellCatalogue from "../../catalogue/SpellCatalogue";
import Spell from "../../magic/Spell";
import { LightSourceMixin } from "../../../../lib/perception/LightSource";
import Good from "../../../../lib/stuff/Good";
import Condition from "../../Condition";
import { Template } from "../../../../lib/stuff/Template";
import { Character } from "../../../../lib/character/Character";
import { Creature } from "../../../../lib/creature/Creature";
import Species from "../../../../lib/species/Species";
import BodyPlan from "../../species/BodyPlan";
import Garment from "../../../thing/equipment/Garment";
import Material from "../../../../lib/material/Material";
import { Construction } from "../../../../lib/material/Construction";
import type { Trauma } from "../../Condition";
import { Quantity } from "../../../../lib/quantity";
import { Faculty } from "../../../../lib/magic/Faculty";
import { MANA_RESERVE_KEY, OVERCHANNEL_STRAIN_PATH } from "../../../../lib/magic/Caster";
import type { CompetenceBandName } from "../../../../lib/advancement/CompetenceBand";
import {
  makeStuff,
  stampTemplatePathForTest,
} from "../../../../lib/security/__tests__/test-setup";
import { installV1QuantityMarshallers } from "../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers";
import { standBlankConditions } from "../../../../lib/vitals/__tests__/conditions";
import { standMaterials, TEST_TISSUES } from "../../../../lib/material/__tests__/materials";
import { setFlatParts } from '../../../../lib/species/__tests__/flat-body';
import Person from '../../species/Person';
import Fauna from '../../../../lib/species/Fauna';
/** A light source standing in for the arcane library's GlowlightMote — the executor clones whatever the row's `locus` names. */
class GlowlightOrb extends LightSourceMixin(Good) {}
const SPELL_PATH_PREFIX = '/stuff/idea/magic/Spell/';
const SPELL_CLASS = '/platform/idea/magic/Spell';

// The band gate reads the caster's own competenceBandFor since the
// OO sweep; pinned by the module `testBand` var.
let testBand: CompetenceBandName = "untrained";
class TestCharacter extends Character {
  override async competenceBandFor(): Promise<CompetenceBandName> {
    return testBand;
  }
}

const __filename = fileURLToPath(import.meta.url);
const SPELL_SEEDS_DIR = join(
  dirname(__filename),
  "../../../../../../../content/arcane-library/content/stuff/idea/magic/Spell",
);

let real = 0;
let seq = 0;

/** Warm a real SpellCatalogue from the authored roster seeds. Installed
 * once (the singleton path index survives across tests — no clearAll,
 * the WorldClockRegistry cache trap), re-warmed per test. */
let catalogueSingleton: SpellCatalogue | null = null;
async function installCatalogue(): Promise<void> {
  const seeds = readdirSync(SPELL_SEEDS_DIR)
    .filter((f) => f.endsWith(".yaml"))
    .map(
      (f) =>
        (
          YAML.parse(readFileSync(join(SPELL_SEEDS_DIR, f), "utf-8")) as {
            data: Record<string, unknown>;
          }
        ).data,
    );
  const spy = vi
    .spyOn(Template, "findByClass")
    .mockImplementation(async (prefix: string): Promise<Template[]> => {
      if (prefix !== SPELL_CLASS) return [];
      return seeds.map((seed) => ({
        path: `${SPELL_PATH_PREFIX}${String(seed.spellId)}`,
        data: seed,
      })) as unknown as Template[];
    });
  if (!catalogueSingleton) {
    catalogueSingleton = makeStuff(() => new SpellCatalogue());
    stampTemplatePathForTest(catalogueSingleton, "/platform/idea/catalogue/SpellCatalogue");
  }
  catalogueSingleton.invalidateCache();
  await catalogueSingleton.onCreate();
  spy.mockRestore();
}

/** Stub the competence bands (the band gate's read seam). */
function stubBands(band: CompetenceBandName): void {
  testBand = band;
}

function makeCaster(): TestCharacter {
  const n = seq++;
  const species = makeStuff(() => new Person());
  species.setFacultyProfile({ depth: "mid", serenity: "mid", composure: "mid" });
  species.setInnateMixins(["CasterMixin"]);
  stampTemplatePathForTest(species, `/stuff/idea/species/test/magic-${n}`);
  const actor = makeStuff(() => new TestCharacter());
  actor.setSpecies(species);
  stampTemplatePathForTest(actor, `/obj/test/caster-${n}`);
  actor.installArcaneReserve();
  return actor;
}

function makeBystander(sentient: boolean): TestCharacter {
  const n = seq++;
  const species = makeStuff(() => (sentient ? new Person() : new Fauna()));
  stampTemplatePathForTest(species, `/stuff/idea/species/test/by-${n}`);
  const actor = makeStuff(() => new TestCharacter());
  actor.setSpecies(species);
  stampTemplatePathForTest(actor, `/obj/test/by-${n}`);
  return actor;
}

/** A woundable target — a Creature with a torso of flesh, so a cast that
 * reaches the body arm can actually leave a trauma. */
function makeBodiedTarget(): Creature {
  const n = seq++;
  const plan = makeStuff(() => new BodyPlan());
  plan.setName(`mg-biped-${n}`);
  plan.setSlots([
    { name: "torso", accepts: "WearableMixin", capacity: 4, covers: ["body.torso"] },
  ]);
  setFlatParts(plan, [
    {
      key: "body.torso",
      parent: null,
      tissues: [{ tissuePath: "/stuff/idea/material/tissue/flesh", share: 1.0 }],
    },
  ]);
  stampTemplatePathForTest(plan, `/stuff/idea/species/BodyPlan/mg-${n}`);
  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/stuff/idea/species/test/mgt-${n}`);
  const c = makeStuff(() => new Creature());
  c.setSpecies(species);
  return c;
}

/** Clad the target's torso in a garment of the given material + form. */
function wearTorso(c: Creature, material: Material, form: string): void {
  const g = makeStuff(() => new Garment());
  g.setMaterial(material);
  g.setConstruction(Construction.of(form));
  stampTemplatePathForTest(g, `/stuff/thing/test/mg-g-${seq++}`);
  const plan = c.getSpecies()!.getBodyPlan()!.getTemplatePath()!;
  g.setSlotClaims({ [plan]: ["torso"] });
  c.occupy(g, "torso");
}

function steel(): Material {
  const m = makeStuff(() => new Material());
  m.setTags(["metal"]);
  m.setDensity(Quantity.of(7850, "kg/m³"));
  stampTemplatePathForTest(m, `/stuff/idea/material/test/mg-steel-${seq++}`);
  return m;
}

const traumaOf = (c: Creature): Trauma | undefined =>
  c.getConditions().find((x): x is Trauma => x.kind === "trauma");

let dreadSeed: Condition | null = null;
function installDreadSeed(): void {
  if (dreadSeed) return;
  dreadSeed = makeStuff(() => new Condition());
  dreadSeed.setMentalBands([
    { threshold: 5, stage: 1 },
    { threshold: 15, stage: 2 },
    { threshold: 30, stage: 3 },
  ]);
  stampTemplatePathForTest(dreadSeed, "/platform/idea/Condition/magic/dread");
}

function mana(c: TestCharacter): number {
  return c.getMana()!.current.rawValue();
}

describe("MagicLogic — the cast pipeline", () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    WorldClockApi._resetForTesting();
    real = 100000;
    WorldClockApi._setNowProviderForTesting(() => real);
    await installCatalogue();
    standMaterials(TEST_TISSUES); // the body plans' tissues (load-on-use W8)
    // load-on-use W6: the rows the cast lands (strain) and the dispel test
    // names (collapse), there and blank.
    standBlankConditions(
      "/platform/idea/Condition/magic/overchannel-strain",
      "/platform/idea/Condition/metabolism/collapse",
    );
    // (The transcript credit no-ops with PM disconnected; tests that
    // assert it spy the caster instance.)
    vi.spyOn(StuffApi, "clone").mockImplementation(async () =>
      makeStuff(() => new GlowlightOrb()),
    );
  });
  afterEach(() => {
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
  });

  it("gates: no faculty / unknown spell / band too low", async () => {
    stubBands("untrained");
    const beast = makeBystander(false);
    expect((await beast.prepareCast("firebolt")).refusal).toMatch(
      /no gift/,
    );
    const caster = makeCaster();
    expect(
      (await caster.prepareCast("no-such-spell")).refusal,
    ).toMatch(/know no working/);
    // untrained on both axes refuses a novice-floor spell — competence IS access
    const refused = await caster.prepareCast("glowlight");
    expect(refused.ok).toBe(false);
    expect(refused.refusal).toMatch(/beyond your/);
  });

  it("spends the reserve at resolution; overchannel floors it and afflicts strain", async () => {
    stubBands("competent");
    const caster = makeCaster();
    const before = mana(caster); // 120 (mid depth)
    const out = await caster.resolveCast("glowlight");
    expect(out.ok).toBe(true);
    expect(mana(caster)).toBe(before - 10); // glowlight costs 10

    // drain to nearly nothing, then overchannel
    caster.adjustReserve(MANA_RESERVE_KEY, Quantity.of(-(mana(caster) - 3), "pt"));
    const over = await caster.resolveCast("dispel"); // costs 20 > 3
    expect(over.ok).toBe(true);
    expect(over.overchanneled).toBe(true);
    expect(mana(caster)).toBe(0);
    expect(
      caster.hasCondition(
        (c) =>
          c.kind === "affliction" && c.templatePath === OVERCHANNEL_STRAIN_PATH,
      ),
    ).toBe(true);
    // strain slows the next cast
    const slowed = await caster.prepareCast("glowlight");
    expect(slowed.castSeconds!).toBeGreaterThan(2);
  });

  it("credits BOTH grid axes on the Transcript per cast", async () => {
    stubBands("competent");
    const caster = makeCaster();
    const record = vi
      .spyOn(
        caster as unknown as { creditSignature(sig: unknown): Promise<void> },
        "creditSignature",
      )
      .mockResolvedValue(undefined);
    await caster.resolveCast("glowlight");
    expect(record).toHaveBeenCalledTimes(1);
    const signature = record.mock.calls[0]![0] as {
      discipline: Array<{ discipline: string }>;
    };
    expect(signature.discipline.map((s) => s.discipline).sort()).toEqual([
      "magic-create",
      "magic-light",
    ]);
  });

  it("glowlight = a bound orb + a SustainedEffect (the modifier)", async () => {
    stubBands("competent");
    const clone = vi
      .spyOn(StuffApi, "clone")
      .mockImplementation(async () => makeStuff(() => new GlowlightOrb()));
    const caster = makeCaster();
    const out = await caster.resolveCast("glowlight");
    expect(out.ok).toBe(true);
    expect(clone).toHaveBeenCalledWith("/stuff/thing/magic/glowlight-mote");
    const sustained = caster
      .getConditions()
      .find((c) => c.kind === "sustained");
    expect(sustained).toBeTruthy();
    expect(sustained!.magicOrigin).toMatchObject({
      verb: "create",
      noun: "light",
      spellId: "glowlight",
      specifiedBy: caster.getTemplatePath(),
      firedBy: caster.getTemplatePath(),
    });
    // the bound orb realizes lit on the reconcile pull
    const orb = StuffApi.findById(
      (sustained as { boundStuffId?: string }).boundStuffId!,
    )!;
    expect(
      (orb as unknown as { getEmittedFlux(): Quantity<"lumen"> })
        .getEmittedFlux()
        .rawValue(),
    ).toBeGreaterThan(0);
  });

  it("dread stages worse against a drained target (the Composure factor)", async () => {
    stubBands("competent");
    const caster = makeCaster();
    const rested = makeCaster();
    const drained = makeCaster();
    drained.adjustReserve(
      MANA_RESERVE_KEY,
      Quantity.of(-Faculty.capacityFor("mid"), "pt"),
    );
    installDreadSeed();

    await caster.resolveCast("dread", rested);
    await caster.resolveCast("dread", drained);
    const stageOf = (t: TestCharacter): number =>
      (
        t
          .getConditions()
          .find((c) => c.kind === "affliction") as { stage: number }
      ).stage;
    expect(stageOf(drained)).toBeGreaterThan(stageOf(rested));
  });

  it("dispel is tag-keyed — magical workings unravel, a mundane condition is untouchable", async () => {
    stubBands("competent");
    const caster = makeCaster();
    const target = makeBystander(true);
    target.afflict({
      kind: "affliction",
      templatePath: "/platform/idea/Condition/metabolism/collapse",
      stage: 1,
      elapsed: 0,
    });
    // nothing magical yet — dispel refuses
    const nothing = await caster.resolveCast("dispel", target);
    expect(nothing.reports.join(" ")).toMatch(/nothing magical/i);

    target.afflict({
      kind: "affliction",
      templatePath: "/platform/idea/Condition/magic/dread",
      stage: 2,
      elapsed: 0,
      magicOrigin: {
        verb: "destroy",
        noun: "mind",
        spellId: "dread",
        specifiedBy: "/obj/test/other",
        firedBy: "/obj/test/other",
      },
    });
    const out = await caster.resolveCast("dispel", target);
    expect(out.reports.join(" ")).toMatch(/unravel/);
    expect(
      target.hasCondition(
        (c) => c.kind === "affliction" && c.templatePath.includes("dread"),
      ),
    ).toBe(false);
    // the mundane collapse survives — structurally untouchable
    expect(
      target.hasCondition(
        (c) => c.kind === "affliction" && c.templatePath.includes("collapse"),
      ),
    ).toBe(true);
  });

  it("a hostile cast appends the accountability harm row (a person, non-consented)", async () => {
    stubBands("competent");
    const record = vi
      .spyOn(AccountabilityApi, "record")
      .mockImplementation(() => {});
    const caster = makeCaster();
    const victim = makeBystander(true);
    installDreadSeed();

    await caster.resolveCast("dread", victim);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0]![0]).toMatchObject({
      kind: "harm",
      initiator: caster.getTemplatePath(),
      victim: victim.getTemplatePath(),
      consented: false,
      person: true,
    });
  });

  it("shove routes through the posture surface; veil imposes a disguise", async () => {
    stubBands("competent");
    const caster = makeCaster();
    const target = makeBystander(true);
    await caster.resolveCast("shove", target);
    expect(target.getPosture()).toBe("lie");

    await caster.resolveCast("veil");
    const disguise = caster.getDisguise();
    expect(disguise?.appearsAs).toMatch(/veiled/);
    // held up by a sustained effect — dispellable
    expect(caster.hasCondition((c) => c.kind === "sustained")).toBe(true);
  });

  it("arcane sight reads the provenance tags (detect magic)", async () => {
    stubBands("competent");
    const caster = makeCaster();
    const target = makeBystander(true);
    target.afflict({
      kind: "affliction",
      templatePath: "/platform/idea/Condition/magic/dread",
      stage: 1,
      elapsed: 0,
      magicOrigin: {
        verb: "destroy",
        noun: "mind",
        spellId: "dread",
        specifiedBy: "/obj/test/other",
        firedBy: "/obj/test/other",
      },
    });
    const out = await caster.resolveCast("arcane-sight", target);
    expect(out.reports.join(" ")).toMatch(/destroy·mind/);
    const clean = await caster.resolveCast("arcane-sight", caster);
    expect(clean.reports.join(" ")).toMatch(/no workings/i);
  });

  it("an anti-magic field vetoes casting at cast time, grid-filterable", async () => {
    stubBands("competent");
    const { default: Location } = await import("../../../../lib/stuff/Place");
    class WardRoom extends Location {}
    const warded = makeStuff(() => new WardRoom());
    warded.setSuppressesMagic({ nouns: ["fire"] });
    const caster = makeCaster();
    ContainmentApi.move(caster as never, warded as never);

    // 'no ·fire here' blocks firebolt…
    const fire = await caster.prepareCast("firebolt", caster);
    expect(fire.ok).toBe(false);
    expect(fire.refusal).toMatch(/suppresses/);
    // …but admits glowlight (create·light)
    const light = await caster.prepareCast("glowlight");
    expect(light.ok).toBe(true);

    // the blanket ward blocks everything
    warded.setSuppressesMagic({ all: true });
    expect((await caster.prepareCast("glowlight")).ok).toBe(false);
  });

  /**
   * ⚠ The band gate shipped with the ranged build CODE-COMPLETE AND
   * TEST-FREE — found in the pre-merge sweep. A gate nobody exercises
   * rots into either a silent no-op or a silent refusal, and the second
   * fact below is the one that matters: the seeded default must refuse
   * NOTHING, or every shipped spell quietly shrinks.
   */
  it("a working refuses a target further out than its envelope reaches", async () => {
    stubBands("competent");
    const { default: Location } = await import("../../../../lib/stuff/Place");
    class WideRoom extends Location {
      public override getLinearExtent(): number {
        return 30; // an authored open cell — the arena affords `far`
      }
    }
    const yard = makeStuff(() => new WideRoom());
    const caster = makeCaster();
    const victim = makeBystander(true);
    ContainmentApi.move(caster as never, yard as never);
    ContainmentApi.move(victim as never, yard as never);
    installDreadSeed();

    // Narrow the envelope to arm's length. The pair has no combat edge,
    // so the band is the ARENA maximum — `far` in a 30 m yard.
    const spy = vi
      .spyOn(AppApi, "setting")
      .mockImplementation((key: string) =>
        key === AppSettingKeys.magicSpellEnvelope
          ? "close"
          : (undefined as never),
      );
    const near = await caster.resolveCast("dread", victim);
    expect(near.reports.join(" ")).toMatch(/too far off/i);

    // …and the seeded default reaches anywhere in the scene, which is
    // what keeps the gate inert for every spell that shipped before it.
    spy.mockImplementation((key: string) =>
      key === AppSettingKeys.magicSpellEnvelope
        ? "far"
        : (undefined as never),
    );
    const far = await caster.resolveCast("dread", victim);
    expect(far.reports.join(" ")).not.toMatch(/too far off/i);
  });

  it("the spells view speaks bands, never numbers", async () => {
    stubBands("novice");
    const caster = makeCaster();
    const view = await caster.spellsView();
    expect(view.faculty.capable).toBe(true);
    expect(view.faculty.mana).toBe("brimming");
    expect(view.spells.length).toBeGreaterThanOrEqual(9);
    const glow = view.spells.find((s) => s.spellId === "glowlight")!;
    expect(glow.castable).toBe(true);
    expect(glow.band).toBe("novice");
    const spark = view.spells.find((s) => s.spellId === "spark")!;
    expect(spark.castable).toBe(false); // competent floor, novice caster
    for (const row of view.spells) {
      expect(JSON.stringify(row)).not.toMatch(/\d\d+ ?pt/);
    }
  });

  // ⭐⭐ The magic-expression seams — magic now reaches every mechanical
  // channel and, through the substance-contact seam, corrosion. Each cast
  // goes through the ONE injury door and the ONE fold, so armour answers a
  // magic blow exactly as it answers a weapon.
  describe("magic reaches every damage channel", () => {
    it("stonefist → a BLUNT wound (a contusion on flesh)", async () => {
      stubBands("novice");
      const caster = makeCaster();
      const target = makeBodiedTarget();
      await caster.resolveCast("stonefist", target);
      expect(traumaOf(target)?.type).toBe("contusion");
    });

    it("stone-lance → a POINT wound (a puncture)", async () => {
      stubBands("novice");
      const caster = makeCaster();
      const target = makeBodiedTarget();
      await caster.resolveCast("stone-lance", target);
      expect(traumaOf(target)?.type).toBe("puncture");
    });

    it("windrazor → an EDGE wound (a laceration)", async () => {
      stubBands("novice");
      const caster = makeCaster();
      const target = makeBodiedTarget();
      await caster.resolveCast("windrazor", target);
      expect(traumaOf(target)?.type).toBe("laceration");
    });

    it("all four new workings are discovered, castable, and span the channels", async () => {
      // Reachability: the rows self-register from the Spell dir (no
      // manifest), and a novice caster can reach every one — the boot,
      // data and affordance links a shipped-but-dead spell fails silently.
      stubBands("novice");
      const caster = makeCaster();
      const view = await caster.spellsView();
      for (const id of ["stonefist", "stone-lance", "windrazor", "acid-splash"]) {
        const row = view.spells.find((s) => s.spellId === id);
        expect(row, id).toBeDefined();
        expect(row!.castable, id).toBe(true);
      }
    });

    it("⭐ armour answers a MAGIC blunt blow — a steel plate blunts it", async () => {
      stubBands("novice");
      const caster = makeCaster();
      const bare = makeBodiedTarget();
      const clad = makeBodiedTarget();
      wearTorso(clad, steel(), "plate");
      await caster.resolveCast("stonefist", bare);
      await caster.resolveCast("stonefist", clad);
      const bareSev = traumaOf(bare)?.severity ?? 0;
      const cladSev = traumaOf(clad)?.severity ?? 0;
      // The blow lands on bare flesh; the plate takes the mechanical
      // energy the same way it would a mace's — a magic blow is not a
      // special case, it is the same fold.
      expect(bareSev).toBeGreaterThan(0);
      expect(cladSev).toBeLessThan(bareSev);
    });
  });
});
