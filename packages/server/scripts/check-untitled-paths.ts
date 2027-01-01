/**
 * check-untitled-paths — every path a pack ships under a title root is
 * covered by some pack's claim (content-packs wave 3, D3/D10).
 *
 * With `core` gone, an untitled path is untitled: `ownerOf` answers null
 * and every `can` there fails closed. A row nobody claims is therefore
 * a row nobody can edit, broadcast over, or teleport within — silently.
 * This gate reads every shipped `pack.yaml`, collects the claims
 * (`requires.title[].extent`) and the address of every row and document the
 * packs ship, and reports any path under one of the title roots with no
 * claim as a prefix. Zero is green.
 *
 * The `check-test-content.ts` shape: exported pure `classify`, a `--lint`
 * mode, a test beside it. CI-gating.
 */

import { readFileSync } from "fs";
import { join } from "path";
import YAML from "yaml";
import { packManifests, packYaml } from "./pack-roots";

/**
 * The title-bearing namespace roots, DERIVED from the claims (the
 * installer's `titleRootsOf`, mirrored): the first segment of every
 * extent any pack claims. A root nobody claims is a place no title
 * reaches; a root anyone claims is a place every path under it must be
 * covered in. No list.
 */
export function titleRootsOf(claims: readonly string[]): string[] {
  return [...new Set(claims.map((c) => "/" + c.split("/")[1]))];
}
export interface Untitled {
  path: string;
  pack: string;
}

/** A path a pack ships: a TEMPLATE row (a place, always title-checked) or a document / wiki page (checked under claimed roots). */
export interface Shipped {
  pack: string;
  path: string;
  template?: boolean;
}

function under(path: string, extent: string): boolean {
  return path === extent || path.startsWith(extent + "/");
}

/** The pure decision core: every template row, and every document under a claimed root, with no claim as a prefix. */
export function classify(
  shipped: ReadonlyArray<Shipped>,
  claims: readonly string[],
): Untitled[] {
  const roots = titleRootsOf(claims);
  return shipped
    .filter((s) => s.template || roots.some((r) => under(s.path, r)))
    .filter((s) => !claims.some((c) => under(s.path, c)))
    .map((s) => ({ path: s.path, pack: s.pack }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

interface Manifest { requires?: { title?: Array<{ extent: string }> } }

function scan(): { shipped: Shipped[]; claims: string[] } {
  const claims = packManifests().flatMap((m) => {
    const manifest = YAML.parse(readFileSync(join(m.dir, "pack.yaml"), "utf8")) as Manifest;
    return (manifest.requires?.title ?? []).map((t) => t.extent);
  });
  const shipped = packYaml().map(({ pack, address, tree }) => ({ pack, path: address, template: tree === "content" }));
  return { shipped, claims };
}

function main(): void {
  const { shipped, claims } = scan();
  const untitled = classify(shipped, claims);
  if (untitled.length === 0) {
    console.log(`check-untitled-paths: every shipped path under a title root is claimed (${shipped.length} paths, ${claims.length} claims).`);
    process.exit(0);
  }
  console.error(`check-untitled-paths: ${untitled.length} shipped path(s) under a title root that NO pack claims — untitled means nobody can edit, broadcast over or teleport within them:`);
  for (const u of untitled) console.error(`  ✗ ${u.path}  (shipped by ${u.pack})`);
  process.exit(1);
}

if (process.argv[1]?.includes("check-untitled-paths")) main();
