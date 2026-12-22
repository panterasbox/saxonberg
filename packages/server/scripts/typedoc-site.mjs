/**
 * typedoc-site — the reference site's local TypeDoc plugin (cms D11; the
 * site build, W7, adds the wiki link and the look here).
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
 */

import { mkdirSync, writeFileSync } from "fs";
import { dirname } from "path";
import { ParameterType, Renderer } from "typedoc";

/** @param {import("typedoc").Application} app */
export function load(app) {
  app.options.addDeclaration({
    name: "siteUrlMap",
    help: "Write each reflection's page URL, keyed by its id, to this JSON file.",
    type: ParameterType.Path,
    defaultValue: "",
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
