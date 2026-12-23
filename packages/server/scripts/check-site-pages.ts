/**
 * check-site-pages — every page the game links into the reference site
 * exists (cms W7; the drive's *"points at an existing site page"*).
 *
 * The game builds **Full reference ↗** as `site.base + sitePages[id]`
 * (cms D11), so a `sitePages` value naming no file is a dead link on every
 * page that cites it. This reads `docs/api/author-surface.json` beside the
 * site it was projected with (`docs/api/html/`) and fails on the first
 * value with no file behind it, naming up to twenty.
 *
 * Usage (after `pnpm run docs`, which builds the site and projects the
 * file):
 *
 *   tsx scripts/check-site-pages.ts [apiDir]
 */

import { existsSync, readFileSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";

/** The `sitePages` values with no file under `htmlDir` (an anchor is not part of the file). */
export function missingSitePages(sitePages: Readonly<Record<string, string>>, htmlDir: string): string[] {
  const missing: string[] = [];
  for (const [id, page] of Object.entries(sitePages)) {
    const file = page.split("#", 1)[0]!;
    if (file === "" || !existsSync(join(htmlDir, file))) missing.push(`${id} → ${page}`);
  }
  return missing.sort();
}

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const apiDir = process.argv[2] ?? resolve(here, "..", "docs", "api");
  const surfaceFile = join(apiDir, "author-surface.json");
  if (!existsSync(surfaceFile)) {
    console.error(`site-pages: ${surfaceFile} is missing — run \`pnpm run docs\` first`);
    process.exit(1);
  }
  const surface = JSON.parse(readFileSync(surfaceFile, "utf8")) as { sitePages?: Record<string, string> };
  const pages = surface.sitePages ?? {};
  const missing = missingSitePages(pages, join(apiDir, "html"));
  if (missing.length > 0) {
    console.error(`site-pages: ✗ ${missing.length} of ${Object.keys(pages).length} site pages have no file:`);
    for (const line of missing.slice(0, 20)) console.error(`  ${line}`);
    process.exit(1);
  }
  console.log(`site-pages: ✔ all ${Object.keys(pages).length} site pages name a file`);
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
