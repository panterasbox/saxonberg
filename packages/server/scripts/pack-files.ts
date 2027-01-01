/**
 * pack-files — the packs' layout for a tool that is not TypeScript: `PackLayout`
 * answers, and the tool spells no folder (`tools/pack-move.py`).
 *
 *   tsx scripts/pack-files.ts [<content dir>]            every pack's root, dependencies and files, as JSON
 *   tsx scripts/pack-files.ts --place < asks.json        [{ root, grounds?, tree, address, kind? }] → each one's pack-relative file
 */

import { readFileSync } from "fs";
import { PackLayout, type PackGrounds, type PackTree } from "../src/mud/lib/pack/PackLayout";
import { CONTENT, packFiles, packManifests } from "./pack-roots";

interface PlaceAsk {
  root: string;
  grounds?: PackGrounds;
  tree: PackTree;
  address: string;
  kind?: string;
}

function main(): void {
  const arg = process.argv[2];
  if (arg === "--place") {
    const asks = JSON.parse(readFileSync(0, "utf8")) as PlaceAsk[];
    console.log(JSON.stringify(asks.map((a) => new PackLayout(a.root, a.grounds).fileOf(a.tree, a.address, a.kind))));
    return;
  }
  const contentDir = arg ?? CONTENT;
  const packs = packManifests(contentDir).map(({ id, root, grounds, depends }) => ({ id, root, grounds, depends }));
  const files = packFiles(contentDir).map(({ pack, rel, tree, address, kind }) => ({ pack, rel, tree, address, kind }));
  console.log(JSON.stringify({ packs, files }));
}

main();
