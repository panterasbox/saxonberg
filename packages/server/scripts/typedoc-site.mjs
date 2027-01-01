/**
 * typedoc-site — the reference site's local TypeDoc plugin (cms D11, W7).
 *
 * ⭐ The page map. With `--siteUrlMap <file>`, the run writes every
 * reflection's page URL, as THIS run's router assigned it, keyed by the
 * reflection's id — the id the same run's JSON model carries. The
 * projection reads the pair (`docs/api/model/<run>.json` +
 * `<run>.urls.json`) and emits `sitePages` from it, so the game's
 * **Full reference ↗** is the URL TypeDoc rendered, never one re-derived
 * from the file layout by a second rule.
 *
 * Written at the renderer's BEGIN, when the router has built the pages and
 * before a page is written: a run that fails while writing pages still
 * leaves the map of what it was about to write, and the projection's guard
 * (a model older than its run is refused) is what decides whether it is used.
 *
 * ⭐ The site (W7), from `--siteParts <file>` (written by
 * `build-reference.ts`) and `--sitePrefix` (this run's folder under the
 * site root — `''` for the kernel, `packs/NN/` for a pack group):
 *
 *   - **every part, from every page** — the sidebar opens with the kernel
 *     and every pack, each linking its part's index. That is how a reader
 *     gets from the root to a pack's mixin: the root's sidebar names the
 *     pack, its group's index lists its folders (`<pack>/source/lib/…`), and
 *     the mixin's page is under them. A pack group's pages lead back to the
 *     root the same way.
 *   - **a mixin's page opens with its wiki page** — *"About Container on
 *     the wiki ↗"*, linking the page written about the mixin (the packs'
 *     wiki front matter), else its concept's name, which the game answers
 *     with the authored page or the stub (cms D13). No wiki address (a
 *     local build) → no link.
 *
 * The look is `typedoc-site.css` (the client's Marble and Ink grounds and
 * its four faces), copied in by TypeDoc's `customCss`.
 */

import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname } from "path";
import { DeclarationReflection, JSX, ParameterType, ReflectionKind, Renderer } from "typedoc";

/** @param {import("typedoc").Application} app */
export function load(app) {
  app.options.addDeclaration({
    name: "siteUrlMap",
    help: "Write each reflection's page URL, keyed by its id, to this JSON file.",
    type: ParameterType.Path,
    defaultValue: "",
  });
  app.options.addDeclaration({
    name: "siteParts",
    help: "The site's parts, its wiki address and the authored mixin pages (build-reference.ts writes it).",
    type: ParameterType.Path,
    defaultValue: "",
  });
  app.options.addDeclaration({
    name: "sitePrefix",
    help: "This run's folder under the site root ('' for the kernel, 'packs/NN/' for a pack group).",
    type: ParameterType.String,
    defaultValue: "",
  });

  /** @type {{ parts: Array<{ name: string; prefix: string; packs: string[] }>; wiki: string | null; wikiPages: Record<string, string> } | null} */
  let site = null;
  const siteOf = () => {
    if (site !== null) return site;
    const file = app.options.getValue("siteParts");
    site = file ? JSON.parse(readFileSync(file, "utf8")) : { parts: [], wiki: null, wikiPages: {} };
    return site;
  };

  app.renderer.hooks.on("content.begin", (ctx) => {
    const model = ctx.page.model;
    const { wiki, wikiPages } = siteOf();
    if (!wiki || !(model instanceof DeclarationReflection)) return JSX.createElement(JSX.Fragment, null);
    if (model.kind !== ReflectionKind.Function || !/Mixin$/.test(model.name)) {
      return JSX.createElement(JSX.Fragment, null);
    }
    const concept = model.name.replace(/Mixin$/, "");
    const href = wiki + (wikiPages[concept] ?? `/wiki/main/${wikiName(concept)}`);
    return JSX.createElement(
      "p",
      { class: "saxonberg-wiki" },
      JSX.createElement("a", { href, target: "_blank", rel: "noopener noreferrer" }, `About ${concept} on the wiki ↗`),
    );
  });

  app.renderer.hooks.on("sidebar.begin", (ctx) => {
    const { parts } = siteOf();
    if (parts.length < 2) return JSX.createElement(JSX.Fragment, null);
    const here = app.options.getValue("sitePrefix");
    const index = ctx.relativeURL("index.html");
    const root = index.slice(0, index.length - "index.html".length) + "../".repeat(here.split("/").filter(Boolean).length);
    const link = (prefix, text) =>
      JSX.createElement("a", { href: `${root}${prefix}index.html`, class: prefix === here ? "current" : undefined }, text);
    const kernel = parts.find((p) => p.prefix === "");
    return JSX.createElement(
      "nav",
      { class: "saxonberg-parts" },
      kernel ? link(kernel.prefix, "Kernel") : null,
      JSX.createElement(
        "ul",
        null,
        ...parts
          .filter((p) => p.prefix !== "")
          .flatMap((p) => p.packs.map((pack) => JSX.createElement("li", null, link(p.prefix, pack)))),
      ),
    );
  });

  app.renderer.on(Renderer.EVENT_BEGIN, () => {
    const file = app.options.getValue("siteUrlMap");
    if (!file) return;
    const router = app.renderer.router;
    if (!router) return;
    /** @type {Record<string, string>} */
    const urls = {};
    for (const target of router.getLinkTargets()) {
      // A reflection carries a numeric id; a document page does not.
      if (typeof target.id !== "number") continue;
      urls[String(target.id)] = router.getFullUrl(target);
    }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(urls) + "\n");
    app.logger.info(`typedoc-site: ${Object.keys(urls).length} page URLs → ${file}`);
  });
}

/** A wiki name as the game normalizes it (`WikiPage.normalizeName`, mirrored). */
function wikiName(raw) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9:.-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}
