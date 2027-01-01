/**
 * ⭐ A pattern is a recipe in a kit: the cloth four in any kit that sews, the
 * shoe and the boot in a cobbler's; and the foot a pair was cut to is the foot
 * it fits. Read off the SHIPPED recipe rows.
 */
import "@saxonberg/server/test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import { StuffApi } from "@saxonberg/server/mud/api/stuff";
import { ContainmentApi } from "@saxonberg/server/mud/api/containment";
import { CraftingApi } from "@saxonberg/server/mud/api/crafting";
import { WorldClockApi } from "@saxonberg/server/mud/api/worldclock";
import { Recipe } from "@saxonberg/server/mud/lib/craft/Recipe";
import { Quantity } from "@saxonberg/server/mud/lib/quantity";
import Material from "@saxonberg/server/mud/lib/material/Material";
import Garment from "@saxonberg/server/mud/platform/thing/equipment/Garment";
import MendingTool from "@saxonberg/server/mud/platform/thing/MendingTool";
import Good from "@saxonberg/server/mud/lib/stuff/Good";
import Place from "@saxonberg/server/mud/lib/stuff/Place";
import Hide from "@saxonberg/content-trade-tanning/source/thing/Hide";
import { makeStuff, makeStuffAtPath } from "@saxonberg/server/mud/lib/security/__tests__/test-setup";
import { makeBody } from "@saxonberg/server/mud/lib/slot/__tests__/carrying-fixture";
import { installV1QuantityMarshallers } from "@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers";
import CutPieces from "../thing/CutPieces";
import CuttingTool from "../thing/CuttingTool";
import SewingTool, { CLOTH_PATTERNS } from "../thing/SewingTool";

const CONTENT = fileURLToPath(new URL("../../content/", import.meta.url));
const COBBLER = ["/trade/tailoring/recipes/leather-shoes", "/trade/tailoring/recipes/leather-boots"];

function stuffOf(...tags: string[]): Material {
  const path = `/stuff/idea/material/_test/${tags.join("-")}`;
  const there = StuffApi.findByTemplatePath<Material>(path);
  if (there) return there;
  return makeStuffAtPath(() => {
    const m = new Material();
    m.setName(tags[0]!);
    m.setTags(tags);
    return m;
  }, path);
}
function pieces(...tags: string[]): CutPieces {
  const p = makeStuff(() => new CutPieces());
  p.setMaterial(stuffOf(...tags));
  return p;
}
function kit<T extends MendingTool>(make: () => T, rate: number, patterns?: string[]): T {
  const k = makeStuff(make);
  k.setCapabilities([{ kind: "mending", rate, control: "fair" }] as never);
  if (patterns && k instanceof SewingTool) k.patterns = patterns;
  return k;
}

let cloned: string[];
beforeEach(() => {
  installV1QuantityMarshallers();
  WorldClockApi._setNowProviderForTesting(() => 1000);
  vi.spyOn(CraftingApi, "recipes").mockReturnValue({
    getRecipeAt: (path: string) => {
      const leaf = path.split("/").pop()!;
      return Recipe.fromData(YAML.parse(readFileSync(`${CONTENT}recipes/${leaf}.yaml`, "utf8")) as never, path);
    },
  } as never);
  cloned = [];
  vi.spyOn(StuffApi, "clone").mockImplementation(async (path: string) => {
    cloned.push(path);
    return (path.endsWith("/pieces") ? makeStuff(() => new CutPieces()) : makeStuff(() => new Garment())) as never;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

const refused = (p: ReturnType<CutPieces["sewPlan"]>): unknown => (p.ok ? "a plan" : [p.reason, "facts" in p ? p.facts : null]);

describe("the patterns in a kit", () => {
  it("any kit that sews has the cloth four, and says so of a word that is none", () => {
    const { me } = makeBody();
    const linen = pieces("textile");
    for (const kits of [[kit(() => new SewingTool(), 1)], [kit(() => new MendingTool(), 3)], []]) {
      for (const word of ["shirt", "trousers", "coat", "apron"]) expect(linen.sewPlan(me, word, kits).ok, word).toBe(true);
      expect(refused(linen.sewPlan(me, "boots", kits))).toEqual([
        "unknown-pattern",
        { pattern: "boots", offered: ["shirt", "trousers", "coat", "apron"] },
      ]);
    }
  });

  it("a cobbler's has shoes and boots, cut from leather; the kit that holds the pattern paces it", () => {
    const { me } = makeBody();
    const last = kit(() => new SewingTool(), 1, COBBLER);
    const machine = kit(() => new MendingTool(), 3);
    const leather = pieces("leather", "hide");
    expect(refused(leather.sewPlan(me, "sandals", [last]))).toEqual(["unknown-pattern", { pattern: "sandals", offered: ["shoes", "boots"] }]);
    const boots = leather.sewPlan(me, "boots", [last, machine]);
    const coat = pieces("textile").sewPlan(me, "coat", [last, machine]);
    if (!boots.ok || !coat.ok) throw new Error("refused");
    expect(boots.durationMs, "a machine that has no boot pattern does not hurry a boot").toBe(coat.durationMs * 3);
    expect(refused(pieces("textile").sewPlan(me, "boots", [last]))).toEqual(["insufficient-input", { wants: "leather" }]);
    expect(refused(leather.sewPlan(me, "coat", [machine]))).toEqual(["insufficient-input", { wants: "textile" }]);
  });

  it("every pattern a kit names is a shipped recipe answering to its own word", () => {
    const words = [...CLOTH_PATTERNS, ...COBBLER].map((p) => CraftingApi.recipes().getRecipeAt(p)!.getKeywords()[0]);
    expect(words).toEqual(["shirt", "trousers", "coat", "apron", "shoes", "boots"]);
  });

  it("a failed mint leaves the pieces in hand", async () => {
    const { me } = makeBody();
    const linen = pieces("textile");
    const plan = linen.sewPlan(me, "shirt", []);
    if (!plan.ok) throw new Error(plan.reason);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(StuffApi, "clone").mockRejectedValue(new Error("no row"));
    expect(await plan.onComplete()).toEqual({ ok: false, reason: "not-made" });
    expect(linen.isDestroyed()).toBe(false);
  });

  it("⭐ what the pieces were cut to is what is sewn: the foot goes through", async () => {
    const { me } = makeBody();
    const p = pieces("leather", "hide");
    p.setCutTo("/stuff/idea/species/BodyPlan/biped", 1.7, 6.2, 0.281);
    p.setSeamAllowance(1);
    const plan = p.sewPlan(me, "shoes", [kit(() => new SewingTool(), 1, COBBLER)]);
    if (!plan.ok) throw new Error(plan.reason);
    const done = await plan.onComplete();
    if (!done.ok || done.facts.kind !== "garment") throw new Error("not sewn");
    const pair = done.facts.garment as Garment;
    expect(cloned).toEqual(["/trade/tailoring/thing/leather-shoes"]);
    expect(pair.getCutTo()).toEqual({ bodyPlanPath: "/stuff/idea/species/BodyPlan/biped", statureM: 1.7, girthIndex: 6.2, footM: 0.281 });
    expect(pair.getRecipe()).toBe("leather-shoes");
    expect(p.isDestroyed()).toBe(true);
  });
});

describe("a hide is cut as cloth is", () => {
  function hide(kg: number, ...tags: string[]): Hide {
    const h = makeStuff(() => new Hide());
    h.setMaterial(stuffOf(...tags));
    h.setMass(Quantity.of(kg, "kg"));
    return h;
  }
  it("tanned through, by weight, and what is left is still a hide; a green one and a folded good are not cut", async () => {
    const { me } = makeBody();
    const shears = makeStuff(() => new CuttingTool());
    shears.setCapabilities([{ kind: "cutting", rate: 1, control: "fine" }] as never);
    const cut = (target: Good): ReturnType<CuttingTool["cutPlanFor"]> =>
      shears.cutPlanFor(target, { actor: me, tools: [shears], part: null, length: null, into: null, options: {} });
    expect(await cut(hide(11, "rawhide"))).toBeNull();
    const book = makeStuff(() => new Good());
    book.setMaterial(stuffOf("leather"));
    expect(await cut(book)).toBeNull();
    expect(await cut(hide(1, "leather"))).toMatchObject({ ok: false, reason: "too-little-cloth" });

    // Cut where it lies, as in a shop; the pieces go down beside the cutter.
    const floor = makeStuff(() => new Place());
    ContainmentApi.move(me, floor);
    const skin = hide(11, "leather");
    ContainmentApi.move(skin, floor);
    const plan = await cut(skin);
    if (!plan?.ok) throw new Error("not cut");
    await plan.onComplete();
    expect(skin.isDestroyed()).toBe(false);
    expect(skin.getMass().rawValue()).toBeCloseTo(9.5, 6);
    expect(cloned).toEqual(["/trade/tailoring/thing/pieces", "/trade/tanning/thing/leather-offcuts"]);
  });
});
