/**
 * check-lazy-places — ⭐⭐ **a room, a person or a thing does not load a place
 * to set a scene.** Making one place makes one place.
 *
 * ## Why this gate exists
 *
 * The rule is old (*content loads when an act forces it*), and from 2026-05-22
 * to 2026-12-31 it was not so. The exits an author writes each loaded the place
 * at the far side AS THE ROOM WAS MADE, under a doc comment that said the exit
 * held its destination *"lazily"*. So one room made its neighbors, each of them
 * theirs, and a start of the launch world made thirty-eight places for nobody.
 * Travel consoles did the same by their routes. Two gates held the rule and
 * neither could see a way: `lint:boot-entries` reads the start list, and
 * `lint:template-scans` the searches. A comment is not a check.
 *
 * `world/__tests__/lazy-places.gate.test.ts` stands every authored place of the
 * launch world alone and finds the rows that break this. It cannot find the
 * class that will, before a row names it, nor one that breaks it only in a pack
 * the launch does not ship. That is what is read here.
 *
 * ## What counts
 *
 * Over the kernel's tree and every pack's `source/`, tests excluded: a call that
 * STANDS something by a path the object holds ({@link STANDS}), reached while
 * the object is being made — from `onCreate`, the constructor, a setter, an
 * `apply<Field>`, a `seed<Field>` or `seedBornWith` — directly, or through the
 * methods of its own class and the functions of its own file those call.
 *
 * What is not asked:
 *   - a **zone** and a **warren**: bringing places is their work (the owner,
 *     2026-12-31: orchestration is the zone's, and a warren's rooms are one
 *     making), and a **logic singleton**, which is nobody's making;
 *   - a path that is not a place's by its own words: a constant under
 *     `…/idea/`, `…/registry/`, `…/catalogue/` or `…/modalities/`. An Idea
 *     stands nowhere.
 *
 * Every other site is listed by class and method, and the line says what is
 * stood: in {@link NO_PLACE_STOOD} what it is that is no place, in
 * {@link PLACES_STOOD} whose place it is and why the object cannot be made
 * without it. A site not listed is refused, and so is a line whose site is gone.
 * {@link LAZY_PLACES_CEILING} counts the second list, and falls.
 *
 * ⛔ Before adding a line: does the object need it to BE, or to be used? What it
 * needs to be used is stood by the act that uses it. What belongs beside it in a
 * scene is its zone's to stage (`props:`, `cast:`).
 *
 * ⚠ What it cannot see: a load another file's function does for it; a path it
 * hands to somebody who stands it later; what a place's ATTACHMENTS bring (its
 * house, its stop), which is the record's, not the class's. The gate test sees
 * those, for every row that ships in the launch world.
 *
 *   pnpm lint:lazy-places                       # CI gate
 *   tsx scripts/check-lazy-places.ts --report   # every site, and how it is reached
 */

import { readFileSync } from "fs";
import { relative, join, dirname } from "path";
import { fileURLToPath } from "url";
import ts from "typescript";
import { fieldMetaKeys, mudSourceFiles, parseTs, ratchet } from "./pack-roots";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** The calls that stand whatever a path names, as `Api.method`, and a way's own `resolveDestination`. */
export const STANDS: ReadonlySet<string> = new Set([
  "StuffApi.singleton",
  "StuffApi.singletonOrClone",
  "ContainmentApi.resolveLanding",
  "NavigationApi.standInPlace",
  "EmploymentApi.ensureOperatorAt",
]);

/** The methods run while an object is being made, whatever it is. */
const BIRTH = new Set(["onCreate", "constructor", "seedBornWith"]);
/** …and what the applier calls to lay a row's field down, with its value and nothing else: `set<Field>`, `apply<Field>`, `seed<Field>`. */
const APPLIER = /^(?:set|apply|seed)([A-Z]\w*)$/;

/** An argument that is a constant's name: `GRID_PATH`, `Warren.BAR_PATH`, `TemplatePaths.waterColumn`. A local is not. */
const NAMED = /^(?:\w+\.)?[A-Z][A-Z0-9_]+$|^\w*Paths\.\w+$/;

/** A path that says itself it is no place. */
const NO_PLACE = /\/(?:idea|registry|catalogue|modalities)\//;

/** What is stood at a birth and is NO place, by `Class.method`: what it is. */
export const NO_PLACE_STOOD: Readonly<Record<string, string>> = {
  "ExitableMixin.applyExits": "the door standing in the way (`look` prints its state, the crossing reads its lock). A Door, which holds its two rooms weakly and makes neither; the far place waits",
  "ComminutingMixin.setPendingGrind": "the material of the batch in the mill: an Idea",
  "ShoreMixin.onCreate": "the source that reads the shore's water: a sea or the reach catalogue, Ideas. The water place at its edge waits for a look or a swimmer",
  "Stock.onCreate": "a supplier's house, an Idea, asked what its counters hold when they stand (never stood to be asked); and the species a size is cut for",
  "ReadingCatalogue.onCreate": "the instrument readings, a roster of Ideas",
  "AddressRegistry.onCreate": "the Localities, a roster of Ideas",
  "CharterBook.setShips": "the ships the book lets: Structures, which are Ideas. What a ship brings is her own line, in PLACES_STOOD",
  "LoungeMixin.applyWarren": "the warren the room belongs to: an Idea, which makes no second room for it",
  "ManaPoweredMixin.onCreate": "the line it is wired to, a Thing that is one of its row: the supply is read synchronously, on the render path, and a line nobody stood supplies nothing",
};

/** ⭐ What stands a PLACE as it is made, by `Class.method`: whose place, and why it cannot be made without it. */
export const PLACES_STOOD: Readonly<Record<string, string>> = {
  "Avatar.applyStartLocation": "a person's OWN place, where they wake: signing in is the act, and it is theirs",
  "TpaTerminal.onCreate": "the console's OWN place and booth (`seatIn:`, `booth:`): a ride names a console by its path, and it cannot stand in nothing. It stands no stop it routes to",
  "Ship.seedBornWith": "the landing a ship lies made fast at: her lines go round its bollards, and a ship with nothing to be fast to lies off. ⚠ So a sea that stands its ships stands their landings; a mooring that waited for its landing would take this line away",
};

/** How many of those there are. It falls, and never rises. */
export const LAZY_PLACES_CEILING = 3;

export interface BirthLoad {
  file: string;
  line: number;
  /** `Class.method`, where the birth method is the one the load is reached from. */
  at: string;
  /** The call, and the path it is given. */
  call: string;
}

/** Is a class one whose work is to bring places: a zone, a warren, a logic? By what it extends. */
function bringsPlaces(cls: ts.ClassLikeDeclaration, file: string, sf: ts.SourceFile): boolean {
  if (/\/platform\/idea\/api\//.test(file)) return true;
  const base = (cls.heritageClauses ?? []).flatMap((h) => (h.token === ts.SyntaxKind.ExtendsKeyword ? h.types.map((t) => t.getText(sf)) : [])).join(" ");
  const own = cls.name?.text ?? "";
  return [base, own].some((s) => /(?:Warren|Zone)(?:Base|Mixin)?\b/.test(s));
}

/** What the whole tree knows and one file does not: the fields rows fill, and the paths constants hold. */
export interface Lore {
  fields: ReadonlySet<string>;
  paths: ReadonlyMap<string, string>;
}

/** Every declared field, and every string a name is given at a module's or a class's top. */
export function loreOf(texts: readonly string[]): Lore {
  const fields = new Set<string>();
  const paths = new Map<string, string>();
  for (const text of texts) {
    if (text.includes("fieldMeta")) for (const k of fieldMetaKeys(text)) fields.add(k);
    for (const m of text.matchAll(/(?:const\s+|readonly\s+|^\s+)(\w+)\s*[:=]\s*["'](\/[\w/-]+)["']/gm)) if (!paths.has(m[1]!)) paths.set(m[1]!, m[2]!);
  }
  return { fields, paths };
}

/** The birth loads of one file. */
export function scanFile(file: string, text: string, lore: Lore = loreOf([text])): BirthLoad[] {
  if (!/\b(?:singleton|singletonOrClone|resolveLanding|standInPlace|ensureOperatorAt|resolveDestination)\b/.test(text)) return [];
  const sf = parseTs(file, text);
  const functions = new Map<string, ts.Node>();
  const note = (n: ts.Node): void => {
    if ((ts.isVariableDeclaration(n) || ts.isPropertyDeclaration(n)) && n.initializer && (ts.isIdentifier(n.name) || ts.isPrivateIdentifier(n.name))) {
      if (ts.isVariableDeclaration(n) && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))) functions.set(n.name.text, n.initializer);
    }
    if (ts.isFunctionDeclaration(n) && n.name && n.body) functions.set(n.name.text, n.body);
    ts.forEachChild(n, note);
  };
  note(sf);

  const isBirth = (method: string, decl: ts.Node): boolean => {
    const field = APPLIER.exec(method)?.[1];
    if (BIRTH.has(method)) return true;
    const takesTheValue = ts.isMethodDeclaration(decl) && decl.parameters.filter((p) => p.questionToken === undefined && p.initializer === undefined).length === 1;
    return takesTheValue && (field !== undefined && lore.fields.has(field.charAt(0).toLowerCase() + field.slice(1)));
  };
  const out: BirthLoad[] = [];
  const seenSite = new Set<string>();
  const ofClass = (cls: ts.ClassLikeDeclaration): void => {
    if (bringsPlaces(cls, file, sf)) return;
    const name = cls.name?.text ?? "<class>";
    const methods = new Map<string, ts.Node[]>();
    for (const m of cls.members) {
      if (ts.isConstructorDeclaration(m)) methods.set("constructor", [m]);
      else if ((ts.isMethodDeclaration(m) || ts.isSetAccessor(m)) && m.body) {
        const key = m.name.getText(sf).replace(/^#/, "");
        methods.set(key, [...(methods.get(key) ?? []), m]);
      }
    }
    const reached = (birth: string, body: ts.Node, walked: Set<ts.Node>): void => {
      if (walked.has(body)) return;
      walked.add(body);
      const visit = (n: ts.Node): void => {
        if (n !== body && ts.isClassLike(n)) return;
        // What a constructor hands over to be called is called later.
        if (birth === "constructor" && (ts.isArrowFunction(n) || ts.isFunctionExpression(n))) return;
        if (ts.isCallExpression(n)) {
          const callee = n.expression;
          if (ts.isPropertyAccessExpression(callee)) {
            const method = callee.name.text.replace(/^#/, "");
            const said = `${callee.expression.getText(sf)}.${method}`;
            if (STANDS.has(said) || method === "resolveDestination") {
              const arg = n.arguments[0];
              const path = arg === undefined ? "" : ts.isStringLiteralLike(arg) ? arg.text : (NAMED.test(arg.getText(sf)) ? (lore.paths.get(arg.getText(sf).split(".").pop()!) ?? "") : "");
              const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
              if (!NO_PLACE.test(path) && !seenSite.has(`${birth}:${line}`)) {
                seenSite.add(`${birth}:${line}`);
                out.push({ file, line, at: `${name}.${birth}`, call: `${said}(${arg?.getText(sf) ?? ""})` });
              }
            }
            if (callee.expression.kind === ts.SyntaxKind.ThisKeyword || callee.expression.getText(sf) === name) {
              for (const m of methods.get(method) ?? []) reached(birth, m, walked);
            }
          }
          if (ts.isIdentifier(callee) && functions.has(callee.text)) reached(birth, functions.get(callee.text)!, walked);
        }
        ts.forEachChild(n, visit);
      };
      visit(body);
    };
    for (const [key, bodies] of methods) {
      for (const body of bodies) if (isBirth(key, body) || ts.isSetAccessor(body)) reached(key, body, new Set());
    }
  };
  const visit = (n: ts.Node): void => {
    if (ts.isClassLike(n)) ofClass(n);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** What is wrong, given what was found and the two lists. */
export function judge(
  sites: readonly BirthLoad[],
  noPlace: Readonly<Record<string, string>> = NO_PLACE_STOOD,
  places: Readonly<Record<string, string>> = PLACES_STOOD,
): { added: BirthLoad[]; gone: string[]; twice: string[]; places: BirthLoad[] } {
  const found = new Set(sites.map((s) => s.at));
  const listed = [...Object.keys(noPlace), ...Object.keys(places)];
  return {
    added: sites.filter((s) => !(s.at in noPlace) && !(s.at in places)),
    gone: listed.filter((k) => !found.has(k)),
    twice: listed.filter((k) => k in noPlace && k in places),
    places: sites.filter((s) => s.at in places),
  };
}

/** Every site in the tree as it stands, and what was read to find them. */
export function live(): { sites: BirthLoad[]; files: number; packFiles: number; calls: number } {
  const files = mudSourceFiles().map(({ file, owner }) => ({ file: relative(REPO, file), owner, text: readFileSync(file, "utf8") }));
  const lore = loreOf(files.map((f) => f.text));
  return {
    files: files.length,
    packFiles: files.filter((f) => f.owner !== "kernel").length,
    calls: files.reduce((n, f) => n + (f.text.match(/\.(?:singleton|resolveDestination|resolveLanding)\b/g)?.length ?? 0), 0),
    sites: files.flatMap((f) => scanFile(f.file, f.text, lore)),
  };
}

/** Did the gate read a tree at all? What it says when it did not. */
export function blind(read: { files: number; packFiles: number; calls: number; sites: readonly unknown[] }): string | null {
  if (read.files === 0 || read.packFiles === 0) return `read ${read.files} files, ${read.packFiles} of them a pack's`;
  if (read.calls === 0 || read.sites.length === 0) return `found ${read.calls} calls that stand something, ${read.sites.length} of them at a birth`;
  return null;
}

const show = (s: BirthLoad): string => `${s.at.padEnd(36)} ${s.file}:${s.line}  ${s.call}`;

function main(): void {
  const read = live();
  if (process.argv.includes("--report")) {
    for (const s of read.sites) console.log(show(s));
    return;
  }
  const nothing = blind(read);
  if (nothing !== null) {
    console.error(`check-lazy-places: ✗ it read nothing worth the name (${nothing}), which is not a clean tree.`);
    process.exit(1);
  }
  const { added, gone, twice, places } = judge(read.sites);
  if (added.length > 0) {
    console.error("check-lazy-places: ✗ something stood while an object is being made:\n");
    for (const s of added) console.error(`  ✗ ${show(s)}`);
    console.error(
      "\nIf it is a place, or may bring one: take it out of the birth. The act that needs it stands it" +
        " (`exit.resolveDestination()`, `NavigationApi.standInPlace`, `StuffApi.singleton` at the use), and what belongs" +
        " beside the object in a scene is its zone's to stage. If it is no place, say what it is in NO_PLACE_STOOD.",
    );
  }
  for (const k of gone) console.error(`check-lazy-places: ✗ listed, and no longer there. Take the line out: ${k}`);
  for (const k of twice) console.error(`check-lazy-places: ✗ ${k} is in both lists: it stands a place or it does not`);
  const held = ratchet(
    "check-lazy-places",
    "objects that stand a place as they are made",
    new Set(places.map((s) => s.at)).size,
    LAZY_PLACES_CEILING,
    places.map(show),
    "Making one place makes one place, and a person or a thing makes none to set a scene.",
  );
  if (!held || added.length + gone.length + twice.length > 0) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
