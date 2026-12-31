/**
 * lint:folders — ⭐ **every folder holds one family, and no more than a
 * person can read** (row-folders, 2026-12).
 *
 * Content packs merge into one path tree, and a pack shows only its own
 * few files in a folder — so nobody sees the merged folder fill
 * (`/platform/reasons` held 255 files). This gate reads the MERGED tree:
 *
 * - **What a folder is.** (a) template rows, merged across packs by
 *   template path, plus controller rows (`<root>/idea/cmd/**`); (b) shipped
 *   documents, each at `<pack root>/<content-relative path>` under a kind dir at the content root or one folder down (two packs' recipes
 *   are two folders); (c) command views, merged by content-relative path;
 *   (d) a pack's settings (and its other non-document dirs), per pack.
 *   ⚠ Wiki pages are NOT counted — the owner ruled the wiki out of the
 *   folder pass (G1, 2026-12-06): a page is addressed by `{namespace,
 *   slug}`, which is what a person types in a link. The count is files
 *   DIRECTLY in the folder.
 * - **Arm C — the cap (25).** Census, then ratchet: the number of folders
 *   over the cap may fall, never rise; the folder pass drives it to 0.
 *   A finding names the folder, its count and its largest families.
 * - **Arm F — one family (rows).** A folder whose leaf is the kebab-case
 *   name of a class or of a kind (an `abstract: true` row's leaf) is a
 *   FAMILY folder (so is its plural, `brands/` — paths W5); `kind/` holds the enclosing family's abstract rows; a
 *   folder under `<root>/idea/cmd/<category>/` is a verb's; a folder
 *   under `/platform/idea` named for a role holds rows whose class name
 *   ends in that word. Two checks: (1) every row under a family folder IS
 *   that family; (2) a row whose nearest family has a folder inside the
 *   row's own `<root>/<branch>` sits under it. Folders that name no family
 *   are ADDRESS folders when the path convention names them (a pack root
 *   and the namespaces above it, a branch, a zone's own folder) and
 *   SUBJECT folders otherwise: both counted, never judged; the subject
 *   count is a ratchet. ⚠ Reported, not failing,
 *   until the folder pass has moved the tree (`ARM_F_HARD`).
 * - **Arm K — a kind's folder holds documents.** A folder named like a
 *   shipped document kind's dir (`recipes`, `languages`) holds that kind's
 *   documents at a pack's content root and one folder down (the
 *   installer's rule — one folder per culture), so a file there that
 *   states a `class` or an `extends` is a template row the installer would
 *   read as a document. Deeper, a kind-named folder is a template folder
 *   (`world/terminus/ships/`) and is not judged.
 * - **Arm S — settings basenames.** Within one pack no two settings files
 *   share a basename (the record key is the basename, so a subsystem
 *   folder may not change it).
 *
 * The gate's knowledge is its own: the folder tree and the class tree are
 * the declaration, and the role words are listed here. Nothing in the
 * kernel exists for it.
 */

import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { basename, join, relative, sep } from "path";
import { pathToFileURL } from "url";
import YAML from "yaml";
import {
  CONTENT,
  MUD,
  SERVER_SRC,
  classFileOf,
  classPathOfFile,
  commandViewFiles,
  effectiveRow,
  inheritanceIndex,
  kindDocumentFiles,
  mudSourceFiles,
  packManifests,
  packSources,
  ratchet,
  shippedKindDirs,
  type InheritanceIndex,
  type PackSource,
} from "./pack-roots";

const GATE = "lint:folders";

/** The most files a folder may hold directly. */
export const CAP = 25;

/**
 * ⭐ Folders over the cap today — census, then ratchet (row-folders W0).
 * It may fall, never rise; the folder pass drives it to zero.
 */
export const OVER_CAP_CEILING = 0;

/** Arm F is hard since row-folders W9: every row sits in its family's folder. */
export const ARM_F_HARD = true;

/**
 * ⭐ Subject folders (named for no class, kind, verb or role) — census, then ratchet (row-folders W9).
 * It may fall, never rise: a new folder is named for the family it holds.
 */
export const SUBJECT_FOLDER_CEILING = 263; // master merge (religion, !945): this branch's 262 and master's `/religion`, measured. // religion (owner, 2026-12-30): +1, `/religion` — where a faith has an address of its own, outside the government, as `/guild` and `/corpo` are for guilds and firms; it holds one organization today (`/religion/jeruelism`) and a second faith sits beside it. // the cuisine move (2026-12-29): −1, measured — the citrus and vine rungs are Clade rows now, against the new pack's food, drink, larder and produce folders. Was 263: // food-and-drink W11: −3, measured — more plant rungs are Clade rows. Was 266: // food-and-drink W10b: −7, measured — more of the plant tree's rungs are Clade rows now, and the herbs and spices sit in folders named for their kinds. Was 273: // food-and-drink W10a: −15, measured — the plant and fungus rungs the larder's crops climb through are Clade rows now, so their folders are addresses (the species W5 rule). Was 288: // paths W11: −1, measured — `/stuff/idea/Locality/terminus` went with the locality tree's move to `/address`, where every folder is a locality's own (an address folder). // paths W6: +1, `/compact/executive` — the executive branch's folder (owner ruling G2, 2026-12-17: the legislature pattern), the same shape as floor W4's `/compact/legislature` +1; raised by the lead overnight, FLAGGED for the owner's morning read. // master merge (standing !890, species !889, 2026-12-18): master 300 under this branch's plural-family rule = 288, measured. // paths W5: a folder named for its family in the PLURAL is that family's (`/corpo/<firm>/brands`, the requirements' name for a firm's marks) — the rule also recognized 17 existing plural folders (`exits`, `boundaries`, …) with no new family finding, 318 → 301. // species W5: −18, measured — a Linnaean folder with its Clade row at its own path is that rung's (zone) folder, an address folder, not a subject one (the tree rows, D16). // master merge (!870, 2026-12-14): master 313 under its new counting rule + species W2 5 = 318, measured. // species W2: +5, the Linnaean folders the new peoples' binomials need (reptilia/squamata/sauridae/saurus, felidae/felis, constructa/constructa; constructa/metallica and metallica/tutor-bot removed) — owner ruling 2026-12-13. // master merge (!857, 2026-12-13), measured: alpha-places 311 + 2 the floor brought, under this branch's counting rule = 313. // master merge (!861): base 841, floor +1, eternal-city +7 → 849. // floor W4: +1, `/compact/legislature` — the legislature's branch (owner ruling 2026-12-11); its rows sit in folders named for their class (`/compact/legislature/floor-register/bill`). // +7 at the eternal-city pack (!861): a new world pack's own root/agent/idea/place/thing folders and Locality/terminus — owner-approved 2026-12-12. // +1 at the mind merge (!790): `/platform/idea/Condition/mind`, a subsystem folder beside its siblings `circulation/`, `metabolism/`, `thermal/` …

/** The role words a `/platform/idea` singleton folder may be named for. */
const ROLES = new Set(["registry", "catalogue", "source", "warden", "standings"]);

/** A pack's non-document dirs, counted per pack (never merged). */
const PACK_LOCAL_DIRS = ["settings", "subjects", "quantity"];

/** What a counted file is. */
export type FileSource = "row" | "controller" | "document" | "view" | "pack-local";

export interface FolderFile {
  /** The file's leaf (no extension). */
  name: string;
  source: FileSource;
  /** Template or document path (rows, controllers, documents, views); the rel path otherwise. */
  path: string;
  pack: string;
  file: string;
}

export interface FolderReport {
  /** Folder → the files directly in it. */
  folders: Map<string, FolderFile[]>;
  overCap: string[];
  familyFindings: string[];
  settingsFindings: string[];
  /** Arm K: a template row in a folder named like a document kind's dir. */
  kindDirFindings: string[];
  subjectFolders: string[];
  /** Folders named for where their rows are (a pack root, a branch, a zone): counted, never judged. */
  addressFolders: number;
  familyFolders: number;
}

const kebab = (name: string): string =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();

const leafOf = (p: string): string => p.slice(p.lastIndexOf("/") + 1);
const dirOf = (p: string): string => p.slice(0, p.lastIndexOf("/")) || "/";

function walkFiles(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.startsWith(".") || e === "node_modules") continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}

/** Every counted file, by folder. */
export function folderCensus(
  contentDir: string = CONTENT,
  idx: InheritanceIndex = inheritanceIndex(SERVER_SRC, contentDir),
): Map<string, FolderFile[]> {
  const folders = new Map<string, FolderFile[]>();
  const add = (folder: string, f: FolderFile): void => {
    const list = folders.get(folder) ?? [];
    if (!list.some((x) => x.path === f.path && x.source === f.source)) list.push(f);
    folders.set(folder, list);
  };
  for (const [path, row] of idx.rows) {
    add(dirOf(path), { name: leafOf(path), source: "row", path, pack: row.pack, file: row.file });
  }
  const kindDirs = shippedKindDirs(contentDir);
  for (const m of packManifests(contentDir)) {
    const content = join(m.dir, "content");
    if (!existsSync(content)) continue;
    // Controller rows: `<root>/idea/cmd/**`, which the row reader skips.
    for (const file of walkFiles(content)) {
      const rel = relative(content, file).split(sep).join("/");
      if (!rel.endsWith(".yaml") || !/(^|\/)idea\/cmd\//.test(rel)) continue;
      const path = "/" + rel.replace(/\.yaml$/, "");
      add(dirOf(path), { name: leafOf(path), source: "controller", path, pack: m.id, file });
    }
    for (const dir of readdirSync(content)) {
      const full = join(content, dir);
      if (!statSync(full).isDirectory() || dir === "wiki") continue;
      if (dir === "kinds" || kindDirs.has(dir)) {
        for (const file of walkFiles(full)) {
          const rel = relative(full, file).split(sep).join("/").replace(/\.[^./]+$/, "");
          const path = `${m.root}/${dir}/${rel}`;
          add(dirOf(path), { name: leafOf(path), source: "document", path, pack: m.id, file });
        }
      } else if (PACK_LOCAL_DIRS.includes(dir)) {
        for (const file of walkFiles(full)) {
          const rel = relative(content, file).split(sep).join("/");
          add(`${m.id}: content/${dirOf(rel)}`, {
            name: basename(file).replace(/\.[^.]+$/, ""),
            source: "pack-local",
            path: rel,
            pack: m.id,
            file,
          });
        }
      }
    }
    // A shipped kind's dir one folder down (`content/<culture>/languages/`)
    // holds that kind's documents too, at `<root>/<content-relative path>`.
    for (const d of kindDocumentFiles(content, contentDir)) {
      if (d.rel.split("/")[0] === d.dir) continue;
      const path = `${m.root}/${d.rel}`;
      add(dirOf(path), { name: leafOf(path), source: "document", path, pack: m.id, file: d.file });
    }
  }
  for (const file of commandViewFiles(contentDir)) {
    const fromPack = relative(contentDir, file).split(sep);
    const rel = fromPack.slice(2).join("/").replace(/\.yaml$/, "");
    const path = "/" + rel;
    add(dirOf(path), { name: leafOf(path), source: "view", path, pack: fromPack[0]!, file });
  }
  return folders;
}

/** A class's name and its ancestors' names, nearest first (mixin factories skipped). */
function classAncestry(
  classPath: string,
  sources: readonly PackSource[],
  mudDir: string,
  cache: Map<string, string[]>,
  depth = 0,
): string[] {
  const hit = cache.get(classPath);
  if (hit) return hit;
  const own = leafOf(classPath);
  const out = [own];
  cache.set(classPath, out);
  if (depth > 12) return out;
  const file = classFileOf(classPath, sources, mudDir);
  let src: string;
  try {
    src = readFileSync(file, "utf8");
  } catch {
    return out;
  }
  const clauses = [...src.matchAll(/class\s+\w+\s+extends\s+([^{]+?)\s*\{/g)];
  const clause = clauses[clauses.length - 1]?.[1];
  if (!clause) return out;
  const consts = [...src.matchAll(/const\s+(\w+)\s*=\s*([^;]+);/g)];
  const ids: string[] = [];
  const collect = (text: string, seen: Set<string>): void => {
    for (const id of text.match(/[A-Za-z_$][\w$]*/g) ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      const local = consts.find((c) => c[1] === id);
      if (local) collect(local[2]!, seen);
      else if (!id.endsWith("Mixin")) ids.push(id);
    }
  };
  collect(clause, new Set());
  for (const id of ids) {
    const imp = new RegExp(
      `import\\s+(?:type\\s+)?(?:${id}\\b|\\{[^}]*\\b${id}\\b[^}]*\\})[^;]*?from\\s+['"]([^'"]+)['"]`,
    ).exec(src);
    if (!imp) continue;
    const spec = imp[1]!;
    let parent: string | null = null;
    if (spec.startsWith("@saxonberg/server/mud/")) {
      parent = "/" + spec.slice("@saxonberg/server/mud/".length);
    } else if (spec.startsWith(".")) {
      parent = classPathOfFile(join(file, "..", spec) + ".ts", sources, mudDir);
    }
    if (!parent) continue;
    for (const name of classAncestry(parent, sources, mudDir, cache, depth + 1)) {
      if (!out.includes(name)) out.push(name);
    }
  }
  return out;
}

/** The Stuff branches a row path's folder may name. */
const BRANCHES = new Set(["thing", "idea", "agent", "place", "location", "shadow"]);

/** A row path up to and including its first branch segment (`/world/x/place`), else null. */
function rootBranchOf(path: string): string | null {
  const parts = path.split("/");
  for (let i = 1; i < parts.length - 1; i++) {
    if (BRANCHES.has(parts[i]!)) return parts.slice(0, i + 1).join("/");
  }
  return null;
}

/** Run every arm over a content tree. */
export function checkFolders(
  contentDir: string = CONTENT,
  mudDir: string = MUD,
  serverSrc: string = SERVER_SRC,
): FolderReport {
  const idx = inheritanceIndex(serverSrc, contentDir);
  const folders = folderCensus(contentDir, idx);
  const sources = packSources(contentDir);

  // ── arm C ──
  const overCap: string[] = [];
  for (const [folder, files] of [...folders].sort(([a], [b]) => a.localeCompare(b))) {
    if (files.length <= CAP) continue;
    const fam = new Map<string, number>();
    for (const f of files) {
      let key = f.name.split("-")[0]!;
      if (f.source === "row") {
        const row = idx.rows.get(f.path);
        const eff = effectiveRow(f.path, idx.rows, idx.rules);
        if (row?.raw.abstract === true) key = "kind";
        else if (eff.chain[0]) key = leafOf(eff.chain[0]);
        else if (eff.class) key = leafOf(eff.class);
      } else if (f.source === "controller") {
        key = kebab(f.name).split("-")[0]!;
      }
      fam.set(key, (fam.get(key) ?? 0) + 1);
    }
    const top = [...fam]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([k, n]) => `${k} ${n}`)
      .join(", ");
    overCap.push(`${folder}: ${files.length} files (cap ${CAP}) — split by: ${top}`);
  }

  // ── arm F ──
  const familyNames = new Set<string>(["kind"]);
  for (const { file } of mudSourceFiles(contentDir, mudDir)) {
    const name = basename(file, ".ts");
    if (/^[A-Z]/.test(name)) familyNames.add(kebab(name));
  }
  const ancestry = new Map<string, string[]>();
  const rowInfo = new Map<string, { chain: string[]; names: string[]; abstract: boolean }>();
  for (const [path, row] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (row.raw.abstract === true) familyNames.add(leafOf(path));
    const classNames = eff.class ? classAncestry(eff.class, sources, mudDir, ancestry) : [];
    rowInfo.set(path, {
      chain: eff.chain.map(leafOf),
      names: classNames.map(kebab),
      abstract: row.raw.abstract === true,
    });
  }
  const rowFolders = new Set<string>();
  for (const path of idx.rows.keys()) {
    for (let d = dirOf(path); d !== "/" && d.length > 0; d = dirOf(d)) rowFolders.add(d);
  }
  const familyOf = (folder: string): string | null => {
    const leaf = leafOf(folder);
    // A branch folder (`/stuff/thing`, `/world/x/agent`) is the branch, not a family.
    if (rootBranchOf(folder + "/x") === folder) return null;
    // A zone's folder (a row of its own name beside it) is a place's address, not a family.
    if (idx.rows.has(folder)) return null;
    if (dirOf(folder) === "/platform/idea" && ROLES.has(leaf)) return leaf;
    if (/\/idea\/cmd\/[^/]+\/[^/]+$/.test(folder)) return leaf;
    if (familyNames.has(leaf)) return leaf;
    // A folder named for its family in the plural (`/corpo/<firm>/brands`) is
    // that family's: the requirements' names give a firm's marks that way.
    return leaf.endsWith("s") && familyNames.has(leaf.slice(0, -1)) ? leaf.slice(0, -1) : null;
  };
  const familyFindings: string[] = [];
  const subjectFolders: string[] = [];
  let addressFolders = 0;
  let familyFolders = 0;
  const foldersByFamily = new Map<string, string[]>();
  const isFamily = (path: string, fam: string): boolean => {
    const info = rowInfo.get(path);
    if (!info) return true;
    if (fam === "kind") return info.abstract;
    if (leafOf(path) === fam) return true;
    if (info.chain.includes(fam) || info.names.includes(fam)) return true;
    const own = info.names[0];
    return own !== undefined && own.split("-").pop() === fam;
  };
  // A folder named like a family is that family's folder only when most of the rows directly in it
  // (at least half) ARE that family; otherwise the name is a subject that happens to match a class or kind
  // (`fixture/`, `magic/`, `vessel/`), and it is counted with the subject folders.
  const memberShare = (folder: string, fam: string): boolean => {
    const rows = (folders.get(folder) ?? []).filter((f) => f.source === "row");
    if (rows.length === 0) return true;
    const members = rows.filter((f) => isFamily(f.path, fam)).length;
    return members * 2 >= rows.length;
  };
  // ⭐ An ADDRESS folder is named for where its rows are, which the path convention decides, not the
  // author: a pack's root and the namespaces above it (`/world`, `/world/eternal-city`), a branch
  // (`/world/x/place`) and a zone's folder (`/world/x/market-street`, its row beside it). A new
  // locality must add them, so they are counted apart and never ratcheted (alpha-places: two
  // localities, twelve such folders, none of them a subject anybody chose).
  const packRoots = new Set<string>();
  for (const m of packManifests(contentDir)) {
    for (let d = m.root; d !== "/" && d.length > 0; d = dirOf(d)) packRoots.add(d);
  }
  const isAddress = (folder: string): boolean =>
    packRoots.has(folder) || rootBranchOf(folder + "/x") === folder || idx.rows.has(folder);
  for (const folder of [...rowFolders].sort()) {
    const named = familyOf(folder);
    const fam = named !== null && (named === "kind" || memberShare(folder, named)) ? named : null;
    if (!fam) {
      if (isAddress(folder)) addressFolders++;
      else subjectFolders.push(folder);
      continue;
    }
    familyFolders++;
    const list = foldersByFamily.get(fam) ?? [];
    list.push(folder);
    foldersByFamily.set(fam, list);
  }
  // (1) every row directly in a family folder is that family
  for (const [fam, list] of foldersByFamily) {
    for (const folder of list) {
      for (const f of folders.get(folder) ?? []) {
        if (f.source !== "row") continue;
        // A zone heads its own folder (a clade, a district): its address, not a member, sits here.
        if (rowFolders.has(f.path)) continue;
        if (!isFamily(f.path, fam)) {
          familyFindings.push(`${f.path} sits in ${folder}, but is not a ${fam}`);
        }
      }
    }
  }
  // (2) a row whose nearest family has a folder in its own root/branch sits under it
  for (const [path, info] of rowInfo) {
    if (info.abstract) continue;
    const rb = rootBranchOf(path);
    if (rb === null) continue;
    // The row's NEAREST family: the first kind on its extends chain, else its own class. A class's
    // ancestors decide membership (check 1) but never send a row to a broad base's folder (R7).
    for (const fam of [info.chain[0], info.names[0]].filter((f): f is string => f !== undefined)) {
      if (fam === "kind") continue;
      const homes = (foldersByFamily.get(fam) ?? []).filter(
        (f) => f !== rb && f.startsWith(rb + "/"),
      );
      if (homes.length === 0) continue;
      if (!homes.some((h) => path.startsWith(h + "/"))) {
        const deepest = homes.sort((a, b) => b.length - a.length)[0]!;
        familyFindings.push(`${path} is a ${fam}; its family's folder is ${deepest}`);
      }
      break;
    }
  }

  // ── arm S ──
  const settingsFindings: string[] = [];
  const byPack = new Map<string, Map<string, string[]>>();
  for (const files of folders.values()) {
    for (const f of files) {
      if (f.source !== "pack-local" || !f.path.startsWith("settings/")) continue;
      const m = byPack.get(f.pack) ?? new Map<string, string[]>();
      m.set(f.name, [...(m.get(f.name) ?? []), f.path]);
      byPack.set(f.pack, m);
    }
  }
  for (const [pack, m] of byPack) {
    for (const [name, paths] of m) {
      if (paths.length > 1) {
        settingsFindings.push(`${pack}: settings '${name}' is in ${paths.sort().join(" and ")}`);
      }
    }
  }

  // ── arm K ──
  // ⭐ A folder named like a shipped kind's dir holds that kind's documents
  // at the content root and one folder down (the installer's rule), so a
  // template row in one is no longer a row: it would install as a document of the wrong kind, or
  // fail. A file there that states a `class` or an `extends` is a template
  // row in the wrong folder — rename the folder.
  const kindDirFindings: string[] = [];
  for (const m of packManifests(contentDir)) {
    const content = join(m.dir, "content");
    if (!existsSync(content)) continue;
    for (const d of kindDocumentFiles(content, contentDir)) {
      if (!d.file.endsWith(".yaml")) continue;
      let raw: unknown;
      try {
        raw = YAML.parse(readFileSync(d.file, "utf8"));
      } catch {
        continue;
      }
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const r = raw as Record<string, unknown>;
      if (typeof r.class === "string" || typeof r.extends === "string") {
        kindDirFindings.push(
          `${relative(contentDir, d.file)}: a template row in a '${d.dir}' folder — a folder of that name holds ${d.dir} documents at the content root and one folder down`,
        );
      }
    }
  }

  return {
    folders,
    overCap,
    familyFindings: familyFindings.sort(),
    settingsFindings,
    kindDirFindings: kindDirFindings.sort(),
    subjectFolders,
    addressFolders,
    familyFolders,
  };
}

function main(): void {
  const r = checkFolders();
  let ok = true;
  ok =
    ratchet(
      GATE,
      `folders over ${CAP} files`,
      r.overCap.length,
      OVER_CAP_CEILING,
      r.overCap,
      "Split the folder by the family its files share — a kind's kinds, a subsystem's areas, " +
        "a role — never alphabetically. A new file goes in its family's folder.",
    ) && ok;
  if (process.argv.includes("--list")) for (const f of r.overCap) console.log(`  · ${f}`);
  const famLabel = `${r.familyFindings.length} row(s) outside their family's folder or in another's`;
  if (r.familyFindings.length > 0) {
    if (ARM_F_HARD) {
      console.error(`${GATE}: ✗ ${famLabel}:`);
      for (const f of r.familyFindings) console.error(`  ✗ ${f}`);
      ok = false;
    } else {
      console.log(`${GATE}: arm F (reported, not yet failing) — ${famLabel}.`);
      if (process.argv.includes("--families")) for (const f of r.familyFindings) console.log(`  · ${f}`);
    }
  } else console.log(`${GATE}: every row is in its family's folder ✔`);
  console.log(`${GATE}: ${r.familyFolders} family folder(s), ${r.addressFolders} address folder(s).`);
  ok =
    ratchet(
      GATE,
      "subject folders (named for no class, kind, verb or role)",
      r.subjectFolders.length,
      SUBJECT_FOLDER_CEILING,
      r.subjectFolders,
      "Name a new folder for the family it holds — the class or kind its rows are.",
    ) && ok;
  if (r.settingsFindings.length > 0) {
    console.error(`${GATE}: ✗ settings basenames repeat within a pack (the record key is the basename):`);
    for (const f of r.settingsFindings) console.error(`  ✗ ${f}`);
    ok = false;
  }
  if (r.kindDirFindings.length > 0) {
    console.error(`${GATE}: ✗ template rows in a folder named like a document kind's dir:`);
    for (const f of r.kindDirFindings) console.error(`  ✗ ${f}`);
    ok = false;
  } else console.log(`${GATE}: no template row sits in a folder named like a document kind's dir ✔`);
  console.log(`${GATE}: wiki namespaces are not counted (owner, 2026-12-06: the wiki is out).`);
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
