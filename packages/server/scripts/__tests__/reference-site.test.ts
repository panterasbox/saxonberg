/**
 * The reference site's facts (cms W7): what every run's pages are told
 * about the whole site (`build-reference.ts`'s `site.json`), and the check
 * that every page the game links into the site exists.
 */

import { mkdtempSync, mkdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, describe, expect, it } from "vitest";
import { authoredMixinPages, runs, siteParts } from "../build-reference";
import { missingSitePages } from "../check-site-pages";

const ENV = process.env.SAXONBERG_PUBLIC_URL;
afterEach(() => {
  if (ENV === undefined) delete process.env.SAXONBERG_PUBLIC_URL;
  else process.env.SAXONBERG_PUBLIC_URL = ENV;
});

describe("site.json", () => {
  it("names every part: the kernel at the root, each pack group under packs/NN/", () => {
    const parts = siteParts(runs()).parts;
    expect(parts[0]).toEqual({ name: "kernel", prefix: "", packs: [] });
    const groups = parts.slice(1);
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) expect(g.prefix).toMatch(/^packs\/\d\d\/$/);
    expect(groups.flatMap((g) => g.packs)).toContain("arcana");
  });

  it("finds a mixin's authored page by the subject in its front matter", () => {
    const pages = authoredMixinPages();
    expect(pages.Chattel).toBe("/wiki/main/chattel");
    expect(pages.Container).toBeUndefined();
  });

  it("reads the authored pages from any content tree", () => {
    const content = mkdtempSync(join(tmpdir(), "site-"));
    mkdirSync(join(content, "a-pack", "content", "wiki", "guide"), { recursive: true });
    writeFileSync(
      join(content, "a-pack", "content", "wiki", "guide", "the-seal.md"),
      "---\ntitle: The seal\nsubject:\n  kind: mixin\n  ref: SealableMixin\n---\nBody.\n",
    );
    writeFileSync(join(content, "a-pack", "content", "wiki", "guide", "other.md"), "---\ntitle: Other\n---\nBody.\n");
    expect(authoredMixinPages(content)).toEqual({ Sealable: "/wiki/guide/the-seal" });
  });

  it("the wiki address is the build's SAXONBERG_PUBLIC_URL, or none", () => {
    process.env.SAXONBERG_PUBLIC_URL = "https://mud.example/";
    expect(siteParts([]).wiki).toBe("https://mud.example");
    delete process.env.SAXONBERG_PUBLIC_URL;
    expect(siteParts([]).wiki).toBeNull();
  });
});

describe("missingSitePages", () => {
  it("passes a page that is a file (its anchor ignored) and names one that is not", () => {
    const html = mkdtempSync(join(tmpdir(), "html-"));
    mkdirSync(join(html, "functions"));
    writeFileSync(join(html, "functions", "a.html"), "");
    expect(
      missingSitePages({ "mixin.A": "functions/a.html", "api.A#x": "functions/a.html#x", "mixin.B": "functions/b.html" }, html),
    ).toEqual(["mixin.B → functions/b.html"]);
  });
});
