/**
 * check-boundary-roles — the gate behind `static boundaryRole`.
 *
 * ## What it is for
 *
 * The sandbox boundary's class-level exemption used to live in two
 * hand-maintained enumerations: twelve
 * `SecurityApi._registerBoundaryExemptBase(...)` calls planted from
 * `BootstrapManager.installFrameworkWiring`, and twenty-seven
 * template-path strings inside `api/security.ts`. ⚠⚠ Thirty-nine
 * entries, and by their own comments **every one was added after
 * something broke in production** — *"found live: the wire body was
 * refused `go` as 'not currently animate'"*, *"every one of these was a
 * verb that simply died inside a circle … a player standing in their
 * own circle could not read the rulebook."*
 *
 * The classes declare it now (`mud/lib/security/BoundaryRole.ts`). This
 * gate is the half that keeps the declaration honest.
 *
 * ## ⛔ What it deliberately does NOT check
 *
 * **That a `commons` declarer is immutable.** That is the criterion a
 * reviewer applies, and it is not derivable: `Material` declares 32
 * public `set*` methods because the `TemplateApplier` dispatches
 * through them, so scanning for mutators distinguishes nothing. The
 * other two limbs of the old prose justification fare no better —
 * *seeded* is true of half the world, and *"the PM policy table REFUSEs
 * writes to their rows"* is simply **false** (`Collections.Content` is
 * `sandbox: pass`, deliberately). A fourth candidate, *nobody can hold
 * title to it*, is false too: `/platform` and `/stuff` are both claimed
 * extents.
 *
 * ⭐ So membership is a judgment, and this gate holds the judgment's
 * GROWTH instead of pretending to compute it — census-then-ratchet
 * (`docs/lint-family.md`). Widening the boundary becomes a visible
 * reviewed act: the ceiling has to move in the same commit.
 *
 * ## What it checks
 *
 * 1. **Totality** — every `static boundaryRole` value is one the
 *    vocabulary declares. A misspelling would otherwise resolve to
 *    `place` and silently un-exempt a class.
 * 2. **The `commons` ceiling** — the census may fall, never rise.
 * 3. **No central list** — `api/security.ts` holds no exempt-base array
 *    and no exempt-template-path set, and nothing anywhere calls
 *    `_registerBoundaryExemptBase`. This is the ratchet that stops the
 *    patchwork growing back, which is the actual failure mode: the
 *    lists were not wrong, they were *unbounded*.
 * 4. ⭐ **A holder says what it is** (sweep-2 review, #378). A registry, a
 *    catalogue, a subscription source, a standings singleton or a pack's
 *    ledger declares its role ITSELF, `place` included. Unmarked fails
 *    closed, which is safe and silent: a dozen of them were built that way
 *    and took `look`, `help`, `who` and `score` out of every circle. A base
 *    class's declaration does not count — a new holder would inherit an
 *    answer nobody gave.
 * 5. **The vocabulary is read out of its own source**, by text — never
 *    copied here. Copying is how a gate silently stops matching (the
 *    `lint:blessed-bands` lesson).
 */

import { readFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { basename } from "path";
import { MUD, packSources, packSrcFiles, stripComments } from "./pack-roots";
import { PackTrees } from "../src/mud/lib/pack/PackLayout";

const EXIT_ON_FINDINGS = true; // CI-gating

const SECURITY = fileURLToPath(
  new URL("../src/mud/api/security.ts", import.meta.url),
);
const VOCAB = fileURLToPath(
  new URL("../src/mud/lib/security/BoundaryRole.ts", import.meta.url),
);

/**
 * ⚠ The measured ceiling on `commons` declarers. It may FALL, never
 * rise — a build that adds one lowers nothing and must raise this line
 * in the same commit, which is the whole point: the diff shows somebody
 * widened the sandbox boundary.
 */
export const COMMONS_CEILING = 66; // master merge (religion, !945): this branch's two approved and master's one approved, over 63; measured. // religion W1 (2026-12-28, owner: "raise both limits"): +1 TextCatalogue (/platform/idea/catalogue/TextCatalogue, the `text` family's catalogue, as every document family has one) — the one door to a text a person may already read. CALLER AUDIT: Book.seedText and `read`, BooksApp (`books …`, a phone's copy) and the chronicle's references, all player verbs inside any circle; unlike its siblings its kind is `readers: path`, so every door asks the reader's own `mayRead` before it answers and a circle reaches no private draft. Was 63; // master merge (sweep-2, !937): this branch's two approved over master's 63, measured. // food-and-drink W17 (owner approved 2026-12-26): +1 PlaceSettingCatalogue, the `place-setting` family's catalogue, as every document family has one. Which pieces make a place at a table; a per-parcel copy of *plain* would be absurd. CALLER AUDIT: `arrange` (ArrangeController), inside any circle. Was 53, before sweep-2; // food-and-drink W5 (owner approved 2026-12-26; one more agreed for W17's PlaceSettingCatalogue): +1 SensationCatalogue, the `sensation` family's catalogue, as every document family has one. Shared reference rows any circle reads; a per-parcel copy of *fizz* would be absurd. CALLER AUDIT: TasteModality.flavorOf, Palate, and a material's setSensations: every `taste`, `eat` and `drink` inside any circle. // sweep-2 (owner, 2026-12-29: "yes approve all four gate changes"): +4, commons all along, in double quotes the census could not read · sweep-2 review (#378; owner, 2026-12-27: "yes build the circle fix in this MR"): +7, by exactly the number that proved to be pure reference (plan D174) — ArchetypeCatalogue, AuthorshipProjection, BooksProjection, LawCatalogue, ProviderCatalogue, ReadingCatalogue, and Reading, the class of the rows the last one hands out. CALLER AUDIT: `score` and `standing` read the law; `help` and `analyze rooms` read archetypes; provenance and the front page read the two generated files; `analyze`, `measure` and `readings` read the roster and its rows; the account links read the providers. All are reads any player's verb makes inside any circle, and nothing a player types changes one. Was 52; // culture-language W1 (plan § Documents, owner-approved host flags 2026-12-23): +3 CultureCatalogue, LanguageCatalogue and ScriptCatalogue (/platform/idea/catalogue/, the `culture`, `language` and `script` families' catalogues, as every document family has one) — shared reference rows any circle reads; no parcel holds title to *the hold tongue*. CALLER AUDIT: CultureCatalogue — enroll's name suggestion, `raiseIn` at a person's mint, the `calendar` verb, the `observes` brain, the guest login; LanguageCatalogue — every `say --in`, every Linguist's restore, every `raiseIn`, the installer's and a save's meaning check; ScriptCatalogue — every marked thing's `setMarkScript` and every `read`. All are reads any player's verb makes inside any circle. Was 49; // master merge (images !903, 2026-12-19): this branch's +1 and the images build's +2 over 46, measured. // images W1 (owner ruling 2026-12-17): +2 PenCatalogue and IllustrationCatalogue (/platform/idea/catalogue/, the `illustration-pen` and `illustration` families' catalogues, as every document family has one) — shared reference data any circle reads; nobody holds title to a pen or an image record. CALLER AUDIT: IllustrationLogic (the pens, the default pen, the label, `illustrate --set`) and Visible.getIllustration via IllustrationApi.hungKey, on every projected thing inside any circle. Was 46; // paths W1: +1 DescriptorBankCatalogue (/platform/idea/catalogue/DescriptorBankCatalogue, the `descriptor-bank` family's catalogue, as every document family has one; the banks were a Mongo Document's static cache before, which no boundary gated). CALLER AUDIT: its readers are `Identifiable.renderAppearance` / `renderUnidentifiedLong` / `unidentifiedDetailRootFor` and `RecognitionLogic`'s stale-record hedge — every look at, inventory line of and merge of an unidentified potion, wand, ring, amulet, scroll or spellbook, inside any circle; no parcel holds title to the word pool a wand's look is drawn from, and a per-parcel copy of it would be absurd. Was 46; // floor bodies W9 (owner ruling 2026-12-12, as OfficeCatalogue): +1 BodyCatalogue (/platform/idea/catalogue/BodyCatalogue, the `body` family's catalogue) — shared reference data any circle may read; readers: FloorLogic and the installer's meaning check. Was 45; // archive (owner-approved, 2026-12-06): +1 OfficeCatalogue (/platform/idea/catalogue/OfficeCatalogue, the `office` family's catalogue, as every document family has one). CALLER AUDIT: its one reader is OfficeRegistry, reached by anyone's `office`, every holdsOffice permission check and the archive's key line, inside any circle; no parcel holds title to an office definition, and a per-parcel copy of "the Archivist" would be absurd. Was 44; // master merge: tropes +2 and decomposition +1 over 41. decomposition W3: +1 DecayEnvironmentCatalogue (/platform/idea/catalogue/DecayEnvironmentCatalogue, the `decay-environment` family's catalogue, as every document family has one). CALLER AUDIT: its one reader is a row's `history:` seed at mint, which reads an environment by the path the row names; no parcel holds title to a peat bog's description, and a per-parcel copy of one would be absurd. // organism-biology W1: +1 BodyModuleCatalogue (/platform/idea/catalogue/BodyModuleCatalogue, the `body-module` family's catalogue, as every document family has one). CALLER AUDIT: every anatomy read goes through a body expanded from modules; no parcel holds title to a body part's shape. // naming-overhaul WA0+WA1: +2 DocumentKindCatalogue (the declared document kinds) and NameBankCatalogue (the name-bank family's catalogue, as every document family has one). CALLER AUDIT: every document write — a CMS save, a pack install, a parcel-bound script's write — asks the kind catalogue what the kind carries, and enroll reads name banks; a per-parcel copy of the kind "recipe" would be absurd. Was 38; // failure-model W0: +1 ReasonCatalogue (/platform/idea/catalogue/ReasonCatalogue, the `reason` family's catalogue as every document family has one). CALLER AUDIT: every refused command is worded through it at emit — open, unlock, a bank settle, a board post — inside any circle, and a parcel-bound script's `try … on` resolves its reasons through it at parse; a per-parcel copy of "locked" would be absurd. Was 37; // size and carrying W10j: −1 Form (the Idea retired — shapes are `shape` documents), +1 ShapeCatalogue (/platform/idea/catalogue/ShapeCatalogue, the family's catalogue as every document family has one — documents W5d). Net 0 against W1's +1: the Idea's commons slot became the catalogue's. CALLER AUDIT: `Shaped.getShape` reads it at every tangible thing's getDimensions/getFitBox, on every move into a sized container and every way crossed, inside any circle (put, go, a parcel's eval); a per-parcel copy of "rod" would be absurd. Was 36 (master after load-on-use); // load-on-use W4: +1 FractionScheduleCatalogue — the still's pour and cut read it inside a circle (MaturationProfileCatalogue was already commons). Was 35; // load-on-use W3: +1 DyestuffCatalogue (the dyeing pack's) — dye reads it inside a circle. Was 34; // load-on-use W2: +1 FabricCatalogue — look, wear and fit read a garment's fabric inside a circle. Was 33; // load-on-use W1: +1 CleanserCatalogue — wash reads it inside a circle (a player verb, the role's definition). Was 32; // load-on-use W0: +2 — MaterialCatalogue and ConditionCatalogue gain the sync read doors (ensure/need/peek/roster). CALLER AUDIT: smell, taste, analyze, measure and every craft act read materials, and look-at-yourself, assess, a sting or a dose read conditions — all player verbs inside a circle, the role's definition. Was 30; // documents W5d: +7 — the document families' catalogues are restored as commons singletons (Joint, Form, PumpMechanism, Operation, Formation, Dirt, Placement, Topic, Aroma). CALLER AUDIT: every one is read by any player's verbs inside a circle (smell, put…on, fit, operate, party adopt, pump, shape) — shared reference vocabulary, the role's definition. The −4 this branch reported earlier came from DELETING commons catalogues the owner asked back; master was 27. Was: documents W4: −1 more (TopicCatalogue). Was 24; // documents W4: −2 (Placement + PlacementCatalogue are documents now). Was 26; // +1 Biome (ceramics, 2026-10-22): every body's reconcile reads it; +2 PlacementCatalogue + Placement (ceramics, 2026-10-28): every PLACED body's reconcile reads them (`getEnclosingScope`), and a governed eval in a parcel was refused at a pan on a hearth // tropes W3: +2 TropeCatalogue and BeatCatalogue (the `trope` and `beat` families' catalogues, as every document family has one). CALLER AUDIT: every ledger writer and a listener's memory hand beats to the matcher inside any circle, and the matcher reads every closing trope; a per-parcel copy of a reading of the world would be absurd. Was 41; // organism-biology W1: +1 BodyModuleCatalogue (/platform/idea/catalogue/BodyModuleCatalogue, the `body-module` family's catalogue, as every document family has one). CALLER AUDIT: every anatomy read goes through a body expanded from modules; no parcel holds title to a body part's shape. // naming-overhaul WA0+WA1: +2 DocumentKindCatalogue (the declared document kinds) and NameBankCatalogue (the name-bank family's catalogue, as every document family has one). CALLER AUDIT: every document write — a CMS save, a pack install, a parcel-bound script's write — asks the kind catalogue what the kind carries, and enroll reads name banks; a per-parcel copy of the kind "recipe" would be absurd. Was 38; // failure-model W0: +1 ReasonCatalogue (/platform/idea/catalogue/ReasonCatalogue, the `reason` family's catalogue as every document family has one). CALLER AUDIT: every refused command is worded through it at emit — open, unlock, a bank settle, a board post — inside any circle, and a parcel-bound script's `try … on` resolves its reasons through it at parse; a per-parcel copy of "locked" would be absurd. Was 37; // size and carrying W10j: −1 Form (the Idea retired — shapes are `shape` documents), +1 ShapeCatalogue (/platform/idea/catalogue/ShapeCatalogue, the family's catalogue as every document family has one — documents W5d). Net 0 against W1's +1: the Idea's commons slot became the catalogue's. CALLER AUDIT: `Shaped.getShape` reads it at every tangible thing's getDimensions/getFitBox, on every move into a sized container and every way crossed, inside any circle (put, go, a parcel's eval); a per-parcel copy of "rod" would be absurd. Was 36 (master after load-on-use); // load-on-use W4: +1 FractionScheduleCatalogue — the still's pour and cut read it inside a circle (MaturationProfileCatalogue was already commons). Was 35; // load-on-use W3: +1 DyestuffCatalogue (the dyeing pack's) — dye reads it inside a circle. Was 34; // load-on-use W2: +1 FabricCatalogue — look, wear and fit read a garment's fabric inside a circle. Was 33; // load-on-use W1: +1 CleanserCatalogue — wash reads it inside a circle (a player verb, the role's definition). Was 32; // load-on-use W0: +2 — MaterialCatalogue and ConditionCatalogue gain the sync read doors (ensure/need/peek/roster). CALLER AUDIT: smell, taste, analyze, measure and every craft act read materials, and look-at-yourself, assess, a sting or a dose read conditions — all player verbs inside a circle, the role's definition. Was 30; // documents W5d: +7 — the document families' catalogues are restored as commons singletons (Joint, Form, PumpMechanism, Operation, Formation, Dirt, Placement, Topic, Aroma). CALLER AUDIT: every one is read by any player's verbs inside a circle (smell, put…on, fit, operate, party adopt, pump, shape) — shared reference vocabulary, the role's definition. The −4 this branch reported earlier came from DELETING commons catalogues the owner asked back; master was 27. Was: documents W4: −1 more (TopicCatalogue). Was 24; // documents W4: −2 (Placement + PlacementCatalogue are documents now). Was 26; // +1 Biome (ceramics, 2026-10-22): every body's reconcile reads it; +2 PlacementCatalogue + Placement (ceramics, 2026-10-28): every PLACED body's reconcile reads them (`getEnclosingScope`), and a governed eval in a parcel was refused at a pan on a hearth

export interface RoleDeclaration {
  file: string;
  cls: string;
  role: string;
}

/** The kernel folders whose every class holds something the whole world asks. */
const HOLDER_FOLDER = /\/platform\/idea\/(?:catalogue|registry|source|standings)\/[^/]+\.ts$/;
/** Everywhere else an Idea may live (a pack's, or the kernel's flat ones): never a controller or an Api's logic. */
const IDEA_FILE = new RegExp(`/(?:platform|${PackTrees.source})/idea/(?!(?:cmd|api)/)(?:[\\w-]+/)*[\\w-]+\\.ts$`);
/** …where a holder is known by its name, or by what it is made of. */
const HOLDER_NAME = /(?:Registry|Catalogue|Register|Projection|Standings|Source|Ledger)$/;
const HOLDER_BASE = /\b(?:RegistrarMixin|SubscriptionSourceMixin|WayIndexMixin|DocumentCatalogue)\b/;

/**
 * ⭐ Every holder in `files` whose own body states no role (rule 4). The class
 * a row names is the module's default export, else the one named for its file.
 */
export function undeclaredHolders(files: ReadonlyArray<{ file: string; src: string }>): Array<{ file: string; cls: string }> {
  const out: Array<{ file: string; cls: string }> = [];
  for (const { file, src } of files) {
    const inFolder = HOLDER_FOLDER.test(file);
    if (!inFolder && !IDEA_FILE.test(file)) continue;
    const text = stripComments(src);
    const own = basename(file, ".ts");
    const heads = [...text.matchAll(/^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)([^{]*)\{/gm)];
    const head = heads.find((h) => /\bdefault\b/.test(h[0])) ?? heads.find((h) => h[1] === own);
    if (!head) continue;
    if (!inFolder && !HOLDER_NAME.test(head[1]!) && !HOLDER_BASE.test(head[2]!)) continue;
    const from = head.index! + head[0].length;
    const next = heads.find((h) => h.index! > from)?.index ?? text.length;
    if (!/^\s*static\s+boundaryRole\b[^=;]*=\s*['"]/m.test(text.slice(from, next))) out.push({ file, cls: head[1]! });
  }
  return out;
}

/** Every module of the kernel and of every pack, with its text. */
function everyModule(): Array<{ file: string; src: string }> {
  const files: string[] = [...packSrcFiles(MUD)];
  for (const pack of packSources()) {
    if (existsSync(pack.srcDir)) files.push(...packSrcFiles(pack.srcDir));
  }
  return files.filter((f) => !f.includes("__tests__")).map((file) => ({ file, src: readFileSync(file, "utf8") }));
}

/** The legal values, read out of the vocabulary module's own source. */
export function legalRoles(): string[] {
  const src = readFileSync(VOCAB, "utf8");
  const m = /export type BoundaryRole =([^;]+);/.exec(src);
  if (!m) {
    throw new Error(
      "check-boundary-roles: could not read `export type BoundaryRole` out of " +
        "lib/security/BoundaryRole.ts — the gate's instrument is broken, " +
        "which is worse than a finding. Fix the parse, do not loosen it.",
    );
  }
  return [...m[1]!.matchAll(/'([a-z-]+)'/g)].map((x) => x[1]!);
}

/** Every `static boundaryRole` declaration in the kernel and every pack. */
export function scanDeclarations(): RoleDeclaration[] {
  const files: string[] = [...packSrcFiles(MUD)];
  for (const pack of packSources()) {
    if (existsSync(pack.srcDir)) files.push(...packSrcFiles(pack.srcDir));
  }
  const out: RoleDeclaration[] = [];
  for (const file of files) {
    if (file.includes("__tests__")) continue;
    const src = readFileSync(file, "utf8");
    if (!src.includes("boundaryRole")) continue;
    // Track the nearest preceding class name so a finding can name it.
    let cls = "(unknown)";
    for (const line of src.split("\n")) {
      const c = /\bclass\s+(\w+)/.exec(line);
      if (c) cls = c[1]!;
      const d = /static\s+boundaryRole[^=]*=\s*['"]([^'"]*)['"]/.exec(line);
      if (d) out.push({ file, cls, role: d[1]! });
    }
  }
  return out;
}

function main(): void {
  const findings: string[] = [];
  const legal = legalRoles();
  const decls = scanDeclarations();

  // 1 — totality
  for (const d of decls) {
    if (!legal.includes(d.role)) {
      findings.push(
        `${d.cls} (${d.file}) declares boundaryRole '${d.role}', which is not ` +
          `in the vocabulary [${legal.join(", ")}]. An unknown value resolves ` +
          `to 'place' and SILENTLY un-exempts the class.`,
      );
    }
  }

  // 2 — the commons ceiling
  const commons = decls.filter((d) => d.role === "commons");
  if (commons.length > COMMONS_CEILING) {
    findings.push(
      `${commons.length} classes declare boundaryRole 'commons'; the measured ` +
        `ceiling is ${COMMONS_CEILING}. Declaring one more WIDENS the sandbox ` +
        `boundary, so raise COMMONS_CEILING in the same commit and say in the ` +
        `message why this class is shared vocabulary nobody holds title to. ` +
        `The criterion: would minting a per-parcel copy of it be absurd?`,
    );
  }
  // ⚠ And a ceiling ABOVE the real count is a hole in the ratchet — this
  // family's documented failure mode. A build that removes a `commons`
  // declarer lowers this line in the same commit.
  if (commons.length < COMMONS_CEILING) {
    findings.push(
      `only ${commons.length} classes declare boundaryRole 'commons' but ` +
        `COMMONS_CEILING is ${COMMONS_CEILING} — a padded ceiling is a hole ` +
        `in the ratchet. Lower it to ${commons.length} in the same commit as ` +
        `the removal.`,
    );
  }

  // 4 — a holder says what it is
  for (const h of undeclaredHolders(everyModule())) {
    findings.push(
      `${h.cls} (${h.file}) holds something the whole world asks and does not ` +
        `say what it is to a sandbox circle. State \`static boundaryRole\` in ` +
        `its own body: 'commons' for reference data nothing a player types ` +
        `changes, 'infrastructure' for plumbing no act writes the world ` +
        `through, 'place' for anything else (read it from a circle through ` +
        `SecurityApi.projectAcross). See docs/subsystems/sandbox.md.`,
    );
  }

  // 3 — no central list may come back
  const sec = readFileSync(SECURITY, "utf8");
  for (const banned of [
    "#boundaryExemptBases",
    "BOUNDARY_EXEMPT_TEMPLATE_PATHS",
  ]) {
    if (sec.includes(banned)) {
      findings.push(
        `api/security.ts still holds \`${banned}\`. Class-level boundary ` +
          `exemption is DECLARED on the class (static boundaryRole); a central ` +
          `list is the thirty-nine-entry patchwork this gate exists to ` +
          `prevent returning.`,
      );
    }
  }
  const callers: string[] = [];
  const all: string[] = [...packSrcFiles(MUD)];
  const backend = fileURLToPath(new URL("../src/backend", import.meta.url));
  if (existsSync(backend)) all.push(...packSrcFiles(backend));
  for (const pack of packSources()) {
    if (existsSync(pack.srcDir)) all.push(...packSrcFiles(pack.srcDir));
  }
  for (const f of all) {
    const src = readFileSync(f, "utf8");
    // The gate's own prose names the retired call; skip comment-only hits.
    const hit = src
      .split("\n")
      .some(
        (l) =>
          l.includes("_registerBoundaryExemptBase(") &&
          !l.trimStart().startsWith("//") &&
          !l.trimStart().startsWith("*"),
      );
    if (hit) callers.push(f);
  }
  for (const f of callers) {
    findings.push(
      `${f} calls \`_registerBoundaryExemptBase\`. That registrar is retired — ` +
        `the class declares \`static boundaryRole\` instead, which arrives down ` +
        `the prototype chain the same way the base-instanceof list did.`,
    );
  }

  const byRole = new Map<string, number>();
  for (const d of decls) byRole.set(d.role, (byRole.get(d.role) ?? 0) + 1);

  if (findings.length === 0) {
    const census = [...byRole.entries()]
      .sort()
      .map(([r, n]) => `${r} ${n}`)
      .join(", ");
    console.log(
      `check-boundary-roles: ${decls.length} declaration(s) — ${census} ` +
        `(commons ceiling ${COMMONS_CEILING}); ` +
        `every holder declares its own; no central list.`,
    );
    return;
  }
  console.error(`check-boundary-roles: ${findings.length} finding(s)\n`);
  for (const f of findings) console.error(`  • ${f}\n`);
  if (EXIT_ON_FINDINGS) process.exit(1);
}

if (process.argv[1] && /check-boundary-roles\.ts$/.test(process.argv[1])) main();
