/**
 * DisciplineCatalogue tests — warm-from-templates, key lookup, edge
 * readers, conferral readers, malformed-entry rejection, cold state, and
 * singleton destruct refusal.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { DocumentNotResidentError } from "../../lib/errors";
import DisciplineCatalogue from "../idea/catalogue/DisciplineCatalogue";
import Discipline from "../idea/Discipline";
import { StuffApi } from "../../api/stuff";
import { ShadowApi } from "../../api/shadow";
import { Template } from "../../lib/stuff/Template";
import { makeStuff, makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import { Exercise } from "../../lib/advancement/Exercise";
import { TemplatePaths } from "../../lib/paths";
import { readFileSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import YAML from "yaml";
const DISCIPLINE_PATH_PREFIX = '/system/arcana/idea/Discipline/';
const DISCIPLINE_CLASS = '/platform/idea/Discipline';

type Loose = Record<string, unknown>;

function stubDisciplineTemplates(seeds: Loose[]): void {
  vi.spyOn(Template, "findByClass").mockImplementation(
    async (basePath: string) => {
      if (basePath !== DISCIPLINE_CLASS) return [];
      return seeds.map((seed) => ({
        path: `${DISCIPLINE_PATH_PREFIX}${String(seed.key)}`,
        data: seed,
      })) as unknown as Template[];
    }
  );
}

async function warmCatalogue(seeds: Loose[]): Promise<DisciplineCatalogue> {
  stubDisciplineTemplates(seeds);
  const cat = makeStuff(() => new DisciplineCatalogue());
  await cat.onCreate();
  return cat;
}

const SEED: Loose[] = [
  { key: "bartending", channel: "skill", label: "Bartending" },
  { key: "recipe-knowledge", channel: "knowledge", label: "Recipe Knowledge" },
  {
    key: "mixology",
    channel: "skill",
    label: "Mixology",
    iscedf: "1013",
    requires: ["recipe-knowledge"],
    specializes: ["bartending"],
    conferrals: [{ band: "competent", verbs: ["flourish"] }],
  },
  { key: "appraisal", channel: "skill", label: "Appraisal", synergizes: ["mixology"] },
  { key: "darts", channel: "skill", label: "Darts" },
  { key: "alcohol-tolerance", channel: "conditioning", label: "Alcohol Tolerance", stock: " alcohol-tolerance " },
  { key: "wind", channel: "conditioning", label: "Wind", stock: "wind", conferrals: [] },
];

describe("DisciplineCatalogue", () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("a row that states no channel is a skill — every shipped Discipline warms", async () => {
    // The real rows: 87 of them leave `channel` unstated because `skill` is
    // the class default (agent-rows cut the restated lines), and the
    // catalogue reads raw rows, so it must apply that default itself.
    const here = dirname(fileURLToPath(import.meta.url));
    const dirs = [
      join(here, "../../../../../content/platform/content/platform/idea/Discipline"),
      join(here, "../../../../../content/arcana/content/system/arcana/idea/Discipline"),
    ];
    const seeds: Loose[] = [];
    for (const dir of dirs)
      for (const f of readdirSync(dir))
        if (f.endsWith(".yaml"))
          seeds.push((YAML.parse(readFileSync(join(dir, f), "utf8")) as { data: Loose }).data);
    const unstated = seeds.filter((s) => s.channel === undefined);
    expect(unstated.length).toBeGreaterThan(0);
    const cat = await warmCatalogue(seeds);
    for (const s of seeds) {
      const d = cat.getDiscipline(String(s.key));
      expect(d, `${String(s.key)} did not warm`).toBeDefined();
      if (s.channel === undefined) expect(d?.channel).toBe("skill");
    }
    // The catalogue's default is the class's own initializer.
    expect(makeStuff(() => new Discipline()).getChannel()).toBe("skill");
  });

  it("⭐ every shipped Discipline row, in every pack, warms — 100 (idea-rows: before and after --fix; species added natural-history)", async () => {
    // The whole roster, read the way the catalogue reads it (raw rows, kinds
    // skipped): an empty list the gate cut, or a value moved to a kind, must
    // never drop a discipline from `competence` (the !782 lesson).
    const here = dirname(fileURLToPath(import.meta.url));
    const content = join(here, "../../../../../content");
    const rows: { path: string; data: Loose; abstract: boolean }[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules") continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".yaml") && /\/idea\/Discipline\//.test(p)) {
          const raw = YAML.parse(readFileSync(p, "utf8")) as { data?: Loose; abstract?: boolean };
          rows.push({ path: p, data: raw.data ?? {}, abstract: raw.abstract === true });
        }
      }
    };
    walk(content);
    vi.spyOn(Template, "findByClass").mockImplementation(
      async () => rows as unknown as Template[],
    );
    const cat = makeStuff(() => new DisciplineCatalogue());
    await cat.onCreate();
    const concrete = rows.filter((r) => !r.abstract);
    expect(concrete.length).toBe(100);
    expect(cat.allDisciplines().length).toBe(concrete.length);
    // The few read off the body are kept apart: every read of a person's bands asks for them.
    const stocked = cat.allDisciplines().filter((d) => d.stock);
    expect(stocked.length).toBeGreaterThan(0);
    expect(cat.readOffTheBody()).toEqual(stocked.map((d) => ({ key: d.key, stock: d.stock })));
    for (const r of concrete) expect(cat.getDiscipline(String(r.data.key)), r.path).toBeDefined();
  });

  it("⭐ #207: `fit felling-axe` — a trade pack's Discipline is in the booted dictionary, so the recipe's exercise resolves", async () => {
    // The throw site of #207's *went-wrong*: `fit` records the recipe's
    // exercise through `Exercise.from`, which refuses a Discipline the
    // RESIDENT dictionary does not hold. The dictionary is warmed the way a
    // booted world warms it — every shipped row, raw, by class — and the
    // felling axe's recipe (trade-forestry) names carpentry (trade-carpentry),
    // whose row states no `channel` (it is a skill, the class default).
    const here = dirname(fileURLToPath(import.meta.url));
    const content = join(here, "../../../../../content");
    const rows: { path: string; data: Loose }[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules") continue;
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".yaml") && /\/idea\/Discipline\//.test(p)) {
          const raw = YAML.parse(readFileSync(p, "utf8")) as { data?: Loose; abstract?: boolean };
          if (raw.abstract !== true) rows.push({ path: p, data: raw.data ?? {} });
        }
      }
    };
    walk(content);
    const carpentry = rows.find((r) => r.data.key === "carpentry");
    expect(carpentry?.path).toMatch(/trade-carpentry/);
    expect(carpentry?.data.channel).toBeUndefined();
    vi.spyOn(Template, "findByClass").mockImplementation(async () => rows as unknown as Template[]);
    const dictionary = makeStuffAtPath(() => new DisciplineCatalogue(), TemplatePaths.disciplineCatalogue);
    await dictionary.onCreate();
    const recipe = YAML.parse(
      readFileSync(join(content, "trade-forestry/documents/recipes/felling-axe.recipe.yaml"), "utf8"),
    ) as { discipline: string; difficulty: string };
    const exercise = Exercise.from("/trade/forestry/recipes/felling-axe", recipe);
    expect(exercise?.lines[0]?.discipline).toBe("carpentry");
  });

  it("warms an authored descriptor keyed by `key`", async () => {
    const cat = await warmCatalogue(SEED);
    const d = cat.getDiscipline("mixology");
    expect(d?.key).toBe("mixology");
    expect(d?.channel).toBe("skill");
    expect(d?.label).toBe("Mixology");
  });

  it("carries the ISCED-F real-taxonomy anchor (defaulting to empty)", async () => {
    const cat = await warmCatalogue(SEED);
    expect(cat.getDiscipline("mixology")?.iscedf).toBe("1013");
    // Unanchored Disciplines default to '' (e.g. conditioning channels).
    expect(cat.getDiscipline("alcohol-tolerance")?.iscedf).toBe("");
  });

  it("seeds all three channels", async () => {
    const cat = await warmCatalogue(SEED);
    const channels = new Set(cat.allDisciplines().map((d) => d.channel));
    expect(channels).toEqual(new Set(["skill", "knowledge", "conditioning"]));
  });

  it("exposes all three edge kinds and a standalone leaf", async () => {
    const cat = await warmCatalogue(SEED);
    expect(cat.getRequires("mixology")).toEqual(["recipe-knowledge"]);
    expect(cat.getSpecializes("mixology")).toEqual(["bartending"]);
    expect(cat.getSynergizes("appraisal")).toEqual(["mixology"]);
    // Darts is a leaf — no edges.
    expect(cat.getRequires("darts")).toEqual([]);
    expect(cat.getSpecializes("darts")).toEqual([]);
    expect(cat.getSynergizes("darts")).toEqual([]);
  });

  it("reads band-gated conferrals off the node", async () => {
    const cat = await warmCatalogue(SEED);
    expect(cat.getConferrals("mixology")).toEqual([
      { band: "competent", verbs: ["flourish"] },
    ]);
    expect(cat.getConferrals("darts")).toEqual([]);
  });

  it("⭐ reads the body STOCK a conditioning Discipline names (trimmed; '' for the rest)", async () => {
    const cat = await warmCatalogue(SEED);
    expect(cat.getStock("wind")).toBe("wind");
    expect(cat.getStock("alcohol-tolerance")).toBe("alcohol-tolerance");
    expect(cat.getStock("mixology")).toBe("");
    expect(cat.getDiscipline("wind")?.stock).toBe("wind");
  });

  it("has() reflects catalog membership", async () => {
    const cat = await warmCatalogue(SEED);
    expect(cat.has("darts")).toBe(true);
    expect(cat.has("nonexistent")).toBe(false);
    expect(cat.getDiscipline("nonexistent")).toBeNull();
  });

  it("drops entries with a missing key or invalid channel", async () => {
    const cat = await warmCatalogue([
      { channel: "skill", label: "No Key" },
      { key: "bad-channel", channel: "vibes", label: "Bad Channel" },
      { key: "darts", channel: "skill", label: "Darts" },
    ]);
    expect(cat.allDisciplines().map((d) => d.key)).toEqual(["darts"]);
  });

  it("drops malformed conferral rules (unknown band)", async () => {
    const cat = await warmCatalogue([
      {
        key: "mixology",
        channel: "skill",
        label: "Mixology",
        conferrals: [
          { band: "wizard", verbs: ["x"] },
          { band: "expert", verbs: ["y"] },
        ],
      },
    ]);
    expect(cat.getConferrals("mixology")).toEqual([
      { band: "expert", verbs: ["y"] },
    ]);
  });

  it("returns defensive copies (caller mutation does not corrupt cache)", async () => {
    const cat = await warmCatalogue(SEED);
    const reqs = cat.getRequires("mixology");
    reqs.push("tampered");
    expect(cat.getRequires("mixology")).toEqual(["recipe-knowledge"]);
  });

  it("a cold read (never reached) throws DocumentNotResidentError — never no-such", () => {
    const cat = makeStuff(() => new DisciplineCatalogue());
    expect(() => cat.getDiscipline("mixology")).toThrow(DocumentNotResidentError);
    expect(() => cat.has("mixology")).toThrow(DocumentNotResidentError);
    expect(() => cat.allDisciplines()).toThrow(DocumentNotResidentError);
  });

  it("invalidateCache + re-warm picks up new templates", async () => {
    const cat = await warmCatalogue([
      { key: "darts", channel: "skill", label: "Darts" },
    ]);
    expect(cat.has("mixology")).toBe(false);
    stubDisciplineTemplates(SEED);
    cat.invalidateCache();
    await cat.onCreate();
    expect(cat.has("mixology")).toBe(true);
  });

  it("canDestruct refuses (singleton)", async () => {
    const cat = await warmCatalogue(SEED);
    const result = cat.canDestruct();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("singleton");
  });
});
