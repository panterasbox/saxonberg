/**
 * check-document-kinds — ⭐ **every document kind is declared, once, and
 * every declaration stands.**
 *
 * Kinds are free text (naming overhaul, Stage A): a kind exists because
 * somebody ships its declaration at `<root>/kinds/<kind>` — nothing in code
 * lists them. The installer refuses a broken declaration at boot; this gate
 * finds it in review:
 *
 *   1. every declaration parses (`DocumentKind.fromData` — an unknown trait
 *      or parameter is an error);
 *   2. one declaration per name — the namespace is global;
 *   3. a `catalogued.by` service resolves to a class file, as a view's
 *      `controller:` does;
 *   4. a pack ships documents only of kinds it declares, or a pack it
 *      depends on does;
 *   5. a `unique` keyword means one document across every pack (the word
 *      dispatches without asking — an emote, an archetype);
 *   6. a kind its catalogue resolves by LEAF ({@link LEAF_KEYED_KINDS}) ships
 *      each leaf once across every pack and every folder, though its other
 *      words may repeat — a folder groups the files and never changes the
 *      name an author or a recipe line writes (row-folders D2, G3).
 *
 * Usage: tsx scripts/check-document-kinds.ts
 */

import { existsSync, readFileSync } from 'fs';
import { relative } from 'path';
import YAML from 'yaml';
import { CONTENT, classFileOf, kindDeclarations, packManifests, packSources, shippedDocuments } from './pack-roots';
import { DocumentKind } from '../src/mud/lib/document/DocumentKind';

/**
 * Whether a service path names a class file — directly, or by the logic
 * singletons' one exception (`/platform/idea/api/command` is
 * `CommandLogic.ts`: the template is named for the feature, the class for
 * the logic).
 */
function serviceFileExists(by: string, sources: ReturnType<typeof packSources>): boolean {
  const file = classFileOf(by, sources);
  if (existsSync(file)) return true;
  const leaf = file.slice(file.lastIndexOf('/') + 1, -'.ts'.length);
  const logic = `${file.slice(0, file.lastIndexOf('/') + 1)}${leaf.charAt(0).toUpperCase()}${leaf.slice(1)}Logic.ts`;
  return by.includes('/idea/api/') && existsSync(logic);
}

/**
 * Kinds whose catalogue finds a document by its file's leaf (`RecipeCatalogue`
 * by a recipe's name), but whose keywords legitimately repeat (two wines, two
 * vermouths) so the kind cannot be `unique`. The leaf alone must be.
 */
export const LEAF_KEYED_KINDS: readonly string[] = ['recipe'];

export function checkDocumentKinds(content: string = CONTENT): string[] {
  const findings: string[] = [];
  const sources = packSources(content);
  const documents = shippedDocuments(undefined, content);
  const manifests = new Map(packManifests(content).map((m) => [m.id, m]));
  const declared = new Map<string, { pack: string; file: string; kind: DocumentKind }>();
  for (const d of kindDeclarations(content)) {
    const where = relative(content, d.file);
    let kind: DocumentKind;
    try {
      kind = new DocumentKind(d.name, d.data);
    } catch (err) {
      findings.push(`${where}: ${(err as Error).message}`);
      continue;
    }
    const first = declared.get(d.name);
    if (first) {
      findings.push(`kind '${d.name}' is declared twice: ${first.file} and ${where}`);
      continue;
    }
    if (d.name === DocumentKind.BOOTSTRAP_NAME) {
      findings.push(`${where}: 'kind' is the bootstrap — nobody declares it`);
      continue;
    }
    declared.set(d.name, { pack: d.pack, file: where, kind });
    const by = kind.servedBy();
    if (by && !serviceFileExists(by, sources)) {
      findings.push(`${where}: catalogued.by '${by}' resolves to no class file`);
    }
  }

  // A pack's documents are of kinds it declares, or a pack it depends on does.
  for (const m of manifests.values()) {
    const reach = new Set(['platform', m.id, ...m.depends]);
    const asked = new Set<string>();
    for (const doc of documents) {
      if (doc.pack !== m.id || asked.has(doc.kind)) continue;
      asked.add(doc.kind);
      const owner = declared.get(doc.kind);
      if (!owner || reach.has(owner.pack)) continue;
      findings.push(
        `pack '${m.id}' ships ${doc.kind} documents (${relative(content, doc.file)}) but neither declares ` +
          `the kind nor depends on '${owner.pack}', which does`,
      );
    }
  }

  // Unique words: one document per word across every pack.
  for (const [name, d] of declared) {
    if (!d.kind.isUnique()) continue;
    const seen = new Map<string, string>();
    for (const { file, kind, path } of documents) {
      if (kind !== name) continue;
      const data = (YAML.parse(readFileSync(file, 'utf8')) ?? {}) as Record<string, unknown>;
      for (const word of d.kind.keywordsOf(path, data)) {
        const here = relative(content, file);
        const first = seen.get(word);
        if (first) {
          findings.push(`${name} word '${word}' is shipped twice: ${first} and ${here} (the kind is unique)`);
        } else seen.set(word, here);
      }
    }
  }
  // Leaf-keyed kinds: one document per leaf across every pack and folder.
  for (const name of LEAF_KEYED_KINDS) {
    const seen = new Map<string, string>();
    for (const { file, kind, path } of documents) {
      if (kind !== name) continue;
      const leaf = path.slice(path.lastIndexOf('/') + 1);
      const here = relative(content, file);
      const first = seen.get(leaf);
      if (first) findings.push(`${name} '${leaf}' is shipped twice: ${first} and ${here} (its catalogue finds it by leaf)`);
      else seen.set(leaf, here);
    }
  }
  return findings;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const findings = checkDocumentKinds();
  if (findings.length > 0) {
    console.error(`✖ lint:document-kinds — ${findings.length} finding(s):`);
    for (const f of findings) console.error(`  ${f}`);
    process.exit(1);
  }
  console.log('✔ lint:document-kinds — every kind is declared once, and every declaration stands.');
}
