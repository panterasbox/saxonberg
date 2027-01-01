/**
 * `lint:pack-layout` seen to FAIL on each of its arms, and the files that may
 * name a pack's folders without importing the rule held to it.
 */

import { execFileSync } from "child_process";
import { readFileSync } from "fs";
import { join, resolve } from "path";
import { describe, expect, it } from "vitest";
import { PackTrees } from "../../src/mud/lib/pack/PackLayout";
import { isPackSourcePath } from "../../src/services/loader/transform";
import { importRefusal } from "../../src/services/loader/import-rule";
import { elsewhereCounts, judgeCounts, judgeGrounds, parseCounts, sharedAddresses, sitesInModule, sitesInScript } from "../check-pack-layout";
import { CONTENT, packFiles, packManifests } from "../pack-roots";
import { PackFixture } from "./pack-fixture";

const REPO = resolve(CONTENT, "..", "..");
/** A file by its steps, so this test names a folder only as the rule does. */
const at = (...steps: string[]): string => steps.join("/");

describe("arm 1 — every file reads", () => {
  it("a file in the wrong tree, or one whose name says no kind, stops the gate with PackLayout's sentence", () => {
    const packs = new PackFixture().pack("p", "/trade/p");
    packs.document("p", "/trade/p/recipes/stew", "recipe", "name: Stew\n");
    expect(packFiles(packs.contentDir)).toHaveLength(1);
    packs.document("p", "/trade/p/recipes/soup", "soup", "name: Soup\n");
    expect(() => packFiles(packs.contentDir)).toThrow(/pack 'p': .*says it is a 'soup', and no pack declares that kind/);
  });
});

describe("one address, one file", () => {
  it("two packs, or two kinds, at one address are named; a row and a document may share a path", () => {
    const packs = new PackFixture().pack("a", "/trade/a").pack("b", "/trade/b");
    packs.document("a", "/trade/a/stew", "recipe", "name: Stew\n");
    packs.row("a", "/trade/a/stew", "class: /x/Y\n");
    expect(sharedAddresses(packs.contentDir)).toEqual([]);
    packs.document("b", "/trade/a/stew", "msh", "source: look\n");
    expect(sharedAddresses(packs.contentDir)).toEqual([expect.stringMatching(/^a's .* and b's .* are both \/trade\/a\/stew\.$/)]);
  });
});

describe("arm 2 — the count", () => {
  const packs = new PackFixture().pack("a", "/trade/a").pack("t", "/test/t", { manifest: "testOnly: true\n" });
  packs.row("a", "/trade/a/thing/own", "class: /x/Y\n");
  packs.row("a", "/stuff/thing/cup", "class: /x/Y\n");
  packs.document("a", "/wiki/main/cup", "wiki", "body: x\n");
  packs.row("t", "/stuff/thing/scaffold", "class: /x/Y\n");

  it("counts what is off a pack's own ground, rows and documents, and no test-only pack", () => {
    expect([...elsewhereCounts(packs.contentDir)]).toEqual([["a", 2]]);
  });
  it("its line says the same: quiet", () => {
    expect(judgeCounts(new Map([["a", 2]]), parseCounts("# why\na 2\n"))).toEqual([]);
  });
  it("a rise, and a pack with no line, in the words given", () => {
    expect(judgeCounts(new Map([["a", 3], ["new", 1]]), parseCounts("a 2\n"))).toEqual([
      "a has 3 files in elsewhere/, and its line says 2. The count may only fall.",
      "new has an elsewhere/ folder and no line. A new pack may not have one.",
    ]);
  });
  it("a fall asks for the line to be lowered, and an empty one to go", () => {
    expect(judgeCounts(new Map([["a", 1]]), parseCounts("a 2\n"))[0]).toMatch(/It fell: write 'a 1' in/);
    expect(judgeCounts(new Map(), parseCounts("a 2\n"))[0]).toMatch(/Take its line out/);
  });
  it("a line that is not one is refused", () => {
    expect(() => parseCounts("a two\n")).toThrow(/is not '<pack> <n>'/);
    expect(() => parseCounts("a 1\na 2\n")).toThrow(/has two lines/);
  });
});

describe("arm 4 — the grounds a manifest names", () => {
  const wrong = (fill: (packs: PackFixture) => PackFixture): string[] => judgeGrounds(packManifests(fill(new PackFixture()).contentDir));
  const keeper = (p: PackFixture): PackFixture => p.pack("platform", "/platform", { grounds: { wiki: "/wiki", compact: "/compact" }, manifest: "registers: [/wiki]\n" });

  it("a register is anybody's, ground nobody else stands on is a pack's own, and a host's ground is its dependents' too", () => {
    expect(wrong((p) => keeper(p).pack("a", "/trade/a", { grounds: { wiki: "/wiki", guild: "/guild/a" } }).pack("law", "/compact", { depends: ["platform"] }))).toEqual([]);
  });
  it("a neighbor's ground is refused, root or stated, from above or below", () => {
    expect(wrong((p) => p.pack("a", "/trade/a", { grounds: { b: "/trade/b/thing" } }).pack("b", "/trade/b"))).toEqual([
      "a: grounds: 'b' (/trade/b/thing) is not this pack's: /trade/b is b's.",
    ]);
    expect(wrong((p) => p.pack("a", "/trade/a", { grounds: { trades: "/trade" } }).pack("b", "/trade/b"))[0]).toMatch(/\/trade\/b is b's/);
    expect(wrong((p) => p.pack("a", "/trade/a", { grounds: { home: "/home" } }).pack("b", "/trade/b", { grounds: { home: "/home" } }))).toHaveLength(2);
  });
  it("a host founds ground under its dependents, never inside one, however far down the chain", () => {
    const chain = (at: string) => (p: PackFixture): PackFixture =>
      p.pack("host", "/nature", { grounds: { x: at } }).pack("mid", "/trade/m", { depends: ["host"] }).pack("leaf", "/trade/leaf", { depends: ["mid"] });
    expect(wrong(chain("/trade/leaf/thing"))).toEqual(["host: grounds: 'x' (/trade/leaf/thing) is not this pack's: /trade/leaf is leaf's."]);
    expect(wrong(chain("/trade/leaf"))).toEqual([]);
  });
  it("a register is opened only by the pack that stands on it", () => {
    expect(() => wrong((p) => p.pack("a", "/trade/a", { manifest: "registers: [/nature]\n" }))).toThrow("registers: /nature is not on the pack's own ground");
  });
  it("the packs we ship", () => {
    expect(judgeGrounds(packManifests())).toEqual([]);
  });
});

describe("arm 3 — who spells a pack's folder", () => {
  const sites = (code: string, isFile?: (p: string) => boolean): number => sitesInModule("f.ts", code, isFile).length;
  const { content, source, documents } = PackTrees;

  it("FINDS each way a reader has done it", () => {
    for (const code of [
      `join(CONTENT, pack, "${content}")`,
      `join(m.dir, '${source}', 'idea')`,
      `join(CONTENT, pack, "src")`,
      `join(CONTENT, 'platform/${documents}/settings/x.yaml')`,
      `resolve(HERE, "../../content/platform/${content}/cmd")`,
      `f.includes("/${content}/joints/")`,
      `f.startsWith('${source}/')`,
      "const p = `packages/content/${pack.id}/" + source + "/x`;",
      `const RE = /content\\/[^/]+\\/${source}\\/(.+)$/;`,
      `const ALT = /\\/(?:platform|${source})\\/idea\\//;`,
    ]) {
      expect([code, sites(code)]).toEqual([code, 1]);
    }
  });

  it("leaves the packs' own directory, another package's src, an address, prose and an import alone", () => {
    for (const code of [
      `join(HERE, "..", "..", "content")`,
      `join(REPO, "packages", "content")`,
      `join(SERVER, "src", "mud")`,
      `const a = "/platform/idea/source/StreamSource";`,
      `const b = f.tree === "${content}";`,
      `const c = "a pack's ${content}/ folder";`,
      `import x from '@saxonberg/content-water/${source}/lib/X';`,
      `/** join(pack, "${content}") */`,
    ]) {
      expect([code, sites(code)]).toEqual([code, 0]);
    }
  });

  it("the whole path of one file that is there is a name, not a rule", () => {
    const named = `const L = ["${at("water", source, "idea", "Sea.ts")}"];`;
    expect(sites(named, () => true)).toBe(0);
    expect(sites(named, () => false)).toBe(1);
  });

  it("reads a script of another language by its quoted strings, comments aside", () => {
    expect(sitesInScript("t.py", `p = f"{pack}/${content}/x"  # "${content}/y"\n`)).toHaveLength(1);
  });
});

describe("the files that cannot import the rule say what it says", () => {
  const file = (tree: string): string => at("", "r", "packages", "content", "water", tree, "idea", "Sea.ts");

  it("the loader stamps a pack's code, and nothing in its other trees", () => {
    for (const tree of Object.values(PackTrees)) expect([tree, isPackSourcePath(file(tree))]).toEqual([tree, tree === PackTrees.source]);
  });

  it("the import guard holds a pack's code, and nothing in its other trees", () => {
    const refused = (tree: string): boolean => importRefusal(`file://${file(tree)}`, "fs", "node:fs") !== null;
    for (const tree of Object.values(PackTrees)) expect([tree, refused(tree)]).toEqual([tree, tree === PackTrees.source]);
  });

  it("the source fingerprint leaves out a pack's data and counts its code, at HEAD and in the working tree", () => {
    const script = readFileSync(join(REPO, "tools", "source-fingerprint"), "utf8");
    const awk = /awk -F'\\t' '([^']+)'/.exec(script)?.[1];
    if (awk === undefined) throw new Error("tools/source-fingerprint: its file filter was not found");
    const counted = (path: string): boolean =>
      execFileSync("awk", ["-F\t", awk], { input: `100644 blob x\t${path}\n`, encoding: "utf8" }) !== "";
    for (const tree of Object.values(PackTrees)) {
      const isCode = tree === PackTrees.source;
      expect([tree, counted(at("packages", "content", "water", tree, "x.y"))]).toEqual([tree, isCode]);
      expect([tree, script.includes(`':(exclude)${at("packages", "content", "*", tree)}'`)]).toEqual([tree, !isCode]);
    }
  });
});
