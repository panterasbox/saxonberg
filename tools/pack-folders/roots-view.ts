/**
 * What the lint family's shared reader (`scripts/pack-roots.ts`) sees: every
 * row, document, command view and class, by address. Taken before the move and
 * after it, and compared (pack-folders D10.6).
 *
 *   cd packages/server && npx tsx ../../tools/pack-folders/roots-view.ts <out.json>
 */
import { createHash } from "crypto";
import { writeFileSync } from "fs";
import {
  classPathOfFile, commandViews, controllerFiles, kindDeclarations, packManifests, packSources, packSrcFiles,
  shippedDocuments, templateRows,
} from "../../packages/server/scripts/pack-roots";

const hash = (v: unknown): string => createHash("sha1").update(JSON.stringify(v) ?? "").digest("hex").slice(0, 12);
const view = {
  rows: [...templateRows().values()].map((r) => `${r.path} ${r.pack} ${hash(r.raw)}`).sort(),
  documents: packManifests().flatMap((m) => shippedDocuments(m).map((d) => `${d.path} ${m.id}`)).sort(),
  views: commandViews().map((v) => `${v.rel} ${v.pack} ${hash(v.doc)}`).sort(),
  kinds: kindDeclarations().map((k) => `${k.name} ${k.pack} ${hash(k.data)}`).sort(),
  classes: packSources().flatMap((s) => packSrcFiles(s.srcDir).map((f) => `${classPathOfFile(f, packSources())} ${s.id}`)).sort(),
  controllers: controllerFiles().map((c) => hash({ ...c, file: undefined })).length,
};
writeFileSync(process.argv[2]!, JSON.stringify(view, null, 1) + "\n");
console.log(Object.entries(view).map(([k, v]) => `${k} ${Array.isArray(v) ? v.length : v}`).join(" · "));
