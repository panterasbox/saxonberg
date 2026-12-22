/**
 * ⭐ A law reads as a reference entry (cms D21, ruling 15): `help law.<leaf>`
 * and the LAST named rung of bare `help <word>` — the title, then each
 * provision's number and text in the document's order; a repealed provision
 * keeps its number and reads *repealed*. Nothing else: no typed clause, no
 * relations, no *cited by*, no category, no search hit.
 *
 * The census at the bottom is the rung's safety: every word a player can
 * type to `help` today — every view's verb and default alias, every command
 * category, every concept, every collection — resolves to what it resolved
 * to BEFORE the rung. The before-answers are COMPUTED, by the same resolver
 * with the laws withheld, never a frozen list.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import YAML from "yaml";
import type { HelpTopic } from "@saxonberg/types";
import HelpCatalogue from "../idea/catalogue/HelpCatalogue";
import LawCatalogue from "../idea/catalogue/LawCatalogue";
import { HelpApi } from "../../api/help";
import { StudioApi } from "../../api/studio";
import { StuffApi } from "../../api/stuff";
import { DocumentApi } from "../../api/document";
import { DiagnosticApi } from "../../api/diagnostics";
import { CommandDefinition } from "../../lib/command/CommandDefinition";
import type { Law } from "../../lib/governance/Law";
import type { StoredDocument } from "../../lib/document/StoredDocument";
import { makeStuff, makeStuffAtPath } from "../../lib/security/__tests__/test-setup";
import { TemplatePaths } from "../../lib/paths";

const CONTENT = fileURLToPath(new URL("../../../../../content/", import.meta.url));
const LAWS = `${CONTENT}compact-law/content/law/`;
const SKIP = new Set(["node_modules", ".git", "dist"]);

/** Every shipped law of the Compact, as the store would hold it. */
function shippedLaws(): Array<{ path: string; data: Record<string, unknown> }> {
  return (readdirSync(LAWS, { recursive: true }) as string[])
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => ({
      path: `/compact/law/${f.slice(0, -".yaml".length)}`,
      data: YAML.parse(readFileSync(LAWS + f, "utf8")) as Record<string, unknown>,
    }));
}

function parsed(): Law[] {
  const cat = makeStuff(() => new LawCatalogue());
  return shippedLaws().map((l) => cat.parse(l.data, l.path));
}

function fixtureLaw(): Law {
  const cat = makeStuff(() => new LawCatalogue());
  return cat.parse(
    {
      title: "The Test Act",
      instrument: "structural",
      status: "draft",
      version: "v2",
      enactment: {},
      preamble: "Not printed.",
      articles: [
        {
          id: "1",
          title: "Things",
          provisions: [
            { id: "1.1", text: "A thing is kept.", parameter: { key: "test.keep", value: 3 } },
            { id: "1.2", text: "Old words that no longer hold.", repealed: "v2" },
            { id: "1.3", text: "A parent.", provisions: [{ id: "1.3.1", text: "Its child." }] },
          ],
        },
        { id: "2", title: "More", provisions: [{ id: "2.1", text: "The last." }] },
      ],
    },
    "/compact/law/test-act",
  );
}

async function catalogueWith(laws: readonly Law[] | undefined, more: Parameters<HelpCatalogue["warm"]>[0] = {}): Promise<HelpCatalogue> {
  StuffApi.clearAll();
  const cat = makeStuffAtPath(() => new HelpCatalogue(), TemplatePaths.helpCatalogue);
  await cat.warm({ commandDefs: [], surface: null, schema: [], concepts: [], ...more, laws });
  return cat;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(StudioApi, "answerersOf").mockReturnValue([]);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe("a law as a reference entry", () => {
  it("⭐ every shipped law of the Compact has a topic", async () => {
    const laws = parsed();
    expect(laws.length).toBeGreaterThan(150);
    const cat = await catalogueWith(laws);
    const missing = laws.filter((l) => cat.getTopic(`law.${l.getLeaf()}`) === null).map((l) => l.getLeaf());
    expect(missing).toEqual([]);
  });

  it("⭐ the body is the title, then each number and text in order, nested under its parent", async () => {
    const cat = await catalogueWith([fixtureLaw()]);
    const topic = cat.getTopic("law.test-act")!;
    expect(topic.kind).toBe("law");
    expect(topic.title).toBe("The Test Act");
    expect(topic.body).toBe(
      [
        "The Test Act",
        "",
        "1. Things",
        "1.1 A thing is kept.",
        "1.2 repealed",
        "1.3 A parent.",
        "  1.3.1 Its child.",
        "",
        "2. More",
        "2.1 The last.",
      ].join("\n"),
    );
  });

  it("⭐ a repealed provision keeps its number, reads repealed, and its text is not printed", async () => {
    const body = (await catalogueWith([fixtureLaw()])).getTopic("law.test-act")!.body;
    expect(body).toContain("1.2 repealed");
    expect(body).not.toContain("Old words");
  });

  it("carries no clause details, no relations and no cited-by", async () => {
    const topic = (await catalogueWith([fixtureLaw()])).getTopic("law.test-act")!;
    expect(topic.relations).toEqual([]);
    expect(topic.body).not.toMatch(/test\.keep|parameter|cited/i);
    expect(topic.body).not.toContain("Not printed.");
  });

  it("⭐ help law.<leaf> and bare help <leaf> reach the same entry", async () => {
    await catalogueWith([fixtureLaw()]);
    expect(HelpApi.resolveTopic("law.test-act")?.id).toBe("law.test-act");
    expect(HelpApi.resolveTopic("test-act")?.id).toBe("law.test-act");
    expect(HelpApi.fullTopic("law.test-act")?.id).toBe("law.test-act");
  });

  it("is in no index, category or search — reached by its id and the last rung only", async () => {
    const cat = await catalogueWith([fixtureLaw()]);
    expect(cat.indexSlice().some((e) => e.id.startsWith("law."))).toBe(false);
    expect(cat.categories().some((c) => c.kind === "law")).toBe(false);
    expect(cat.search("thing")).toEqual([]);
    expect(cat.typeaheadMatch("test")).toEqual([]);
  });

  it("⭐ the default warm reads the Compact's laws through LawCatalogue; a malformed law has no topic and the rest still warm", async () => {
    const docs = [
      ...shippedLaws().slice(0, 3),
      { path: "/compact/law/broken-act", data: { title: "", articles: [] } },
    ].map(({ path, data }) => ({ getPath: () => path, getKind: () => "law", getData: () => data }) as unknown as StoredDocument);
    vi.spyOn(DocumentApi, "list").mockResolvedValue(docs);
    const recorded = vi.spyOn(DiagnosticApi, "record").mockResolvedValue(undefined as never);
    const cat = await catalogueWith(undefined);
    for (const d of docs.slice(0, 3)) {
      const leaf = d.getPath().slice(d.getPath().lastIndexOf("/") + 1);
      expect(cat.getTopic(`law.${leaf}`)).not.toBeNull();
    }
    expect(cat.getTopic("law.broken-act")).toBeNull();
    expect(recorded).toHaveBeenCalled();
  });
});

// ── The census: the rung takes no word from anything asked before it ──

function* yamlFiles(dir: string): Generator<string> {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const e of entries) {
    if (SKIP.has(e)) continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) yield* yamlFiles(p);
    else if (e.endsWith(".yaml")) yield p;
  }
}

/** Every command view every pack ships — a `cmd` dir is views unless its parent is `idea`. */
function views(): CommandDefinition[] {
  const out: CommandDefinition[] = [];
  for (const pack of readdirSync(CONTENT)) {
    const root = join(CONTENT, pack, "content");
    if (!existsSync(root)) continue;
    for (const file of yamlFiles(root)) {
      const rel = file.slice(root.length);
      if (!/\/cmd\//.test(rel) || /\/idea\/cmd\//.test(rel)) continue;
      try {
        out.push(CommandDefinition.fromYaml(readFileSync(file, "utf8"), file));
      } catch {
        // @quiet not a view (a cmd dir's README row, a fixture): the census counts views only.
      }
    }
  }
  return out;
}

/** Every concept every pack ships, as its topic. */
function concepts(): HelpTopic[] {
  const out: HelpTopic[] = [];
  for (const pack of readdirSync(CONTENT)) {
    const dir = join(CONTENT, pack, "content", "concepts");
    if (!existsSync(dir)) continue;
    for (const file of yamlFiles(dir)) {
      const data = YAML.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      const key = file.slice(file.lastIndexOf("/") + 1, -".yaml".length);
      out.push({
        id: `concept.${key}`,
        kind: "concept",
        title: String(data.title ?? key),
        summary: "",
        keywords: [key],
        body: "",
        relations: [],
        spoiler: false,
        source: { subdivision: "commands", ref: `concept:${key}` },
      });
    }
  }
  return out;
}

describe("⭐ the census — every word resolves as it did before the law rung", () => {
  it("no verb, alias, category, concept or collection changes its answer", async () => {
    const defs = views();
    const conceptTopics = concepts();
    // schema and surface `undefined`: read from disk exactly as the box does.
    const shared = { commandDefs: defs, concepts: conceptTopics, schema: undefined, surface: undefined };

    const before = await catalogueWith([], shared);
    const words = new Set<string>();
    for (const d of defs) {
      for (const v of d.verbs) words.add(v.toLowerCase());
      for (const a of d.defaultAliases) words.add(a.name.toLowerCase());
    }
    for (const c of HelpApi.commandCategories()) words.add(c.category);
    for (const t of conceptTopics) words.add(t.id.slice("concept.".length));
    for (const e of before.listByKind("collection")) words.add(e.title);
    const was = new Map([...words].map((w) => [w, HelpApi.resolveTopic(w)?.id ?? null]));

    await catalogueWith(parsed(), shared);
    const changed = [...words].filter((w) => (HelpApi.resolveTopic(w)?.id ?? null) !== was.get(w));

    // Positive controls (B2): the census read the real roster, and the one
    // known collision is in it — a scan that read nothing would pass.
    expect(words.size).toBeGreaterThan(450);
    expect(was.get("draft")).toBe("command.draft");
    expect(HelpApi.resolveTopic("law.draft")?.id).toBe("law.draft");
    expect(changed).toEqual([]);
  }, 120_000);
});
