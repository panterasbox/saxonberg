/**
 * check-identity — ⭐ **the world must agree with the prose, and nothing
 * an author wrote may be silently ignored.**
 *
 * A character is either **somebody** or **a role somebody fills**. The
 * shipped content has been marking which all along without being asked
 * to: of 39 written characters, 26 carry a proper name, and the rest
 * split on the article — *a* sentry, *a* sellsword, *a* hewer on tutwork,
 * against *the* collier, *the* smelterman, *the* storekeeper. The
 * `Cast` / `Extra` rungs make the engine say the same thing, and this
 * gate is what keeps the two from drifting apart.
 *
 * Every rule here guards a failure that is **closed and silent**:
 *
 *   1. **A proper `name:` on an `Extra`.** The prose says somebody, the
 *      class says nobody, and the player sees whichever surface they
 *      happened to hit. There is no error today; there is just a
 *      character who is a person in one place and a role in another.
 *   2. **A `register: definite` on an `Extra`** (*"the collier"*), or
 *      `indefinite` on a nameless `Cast`** (*"a sentry"*). Same drift,
 *      spelled the other way — and the register IS the signal, because
 *      the article is the one thing a player actually reads.
 *
 *      ⚠ It read the leading article out of the prose with a regex until
 *      2026-09-10. The presentation build moved the article into a
 *      `register:` field, at which point `/^the\s+/` matched **nothing**
 *      and this rule would have passed everything in silence — a gate
 *      that ships broken and quietly succeeds, which is the failure
 *      class the whole derived family exists to prevent. The rewrite
 *      lands in the same commit as the sweep, deliberately: one of them
 *      without the other is the bug.
 *   3. **A `Cast` row instantiated twice.** `CastMixin` composes
 *      `SingletonMixin`, so the second clone THROWS at standup — a boot
 *      failure rather than a lint one, which is worse for the person who
 *      has to debug it. Caught here, where the fix is obvious.
 *   4. ⭐⭐ **A sentient `Extra` that answers to nobody** — D7b, and the
 *      one that is really about the world rather than the code. The
 *      crime rule is the terms-free `!consented && sentient`, so if
 *      hurting something is a crime, the victim must be *someone*:
 *      either `Cast`, or institutionally answerable.
 *
 *      The shipped watchpost sentry is exactly this case, and its own
 *      header documents the behaviour at risk — *"a player who ambushes
 *      the sentry under lethal terms gets the imposed-terms crime
 *      marker."* It has no name, no employer, and stands on untitled
 *      ground, so it resolves to nothing and its crimes name nobody. It
 *      works today only because there is exactly ONE sentry, so the
 *      shared row *is* an individual — the accident this whole build
 *      exists to stop relying on.
 *
 *      ⚠ **The fix is authoring the watch, never weakening the rule.**
 *      The gate narrows the question from *"why did my crime vanish"* to
 *      **"who fields this picket?"** — which an author can answer, and
 *      the answer improves the world instead of silencing an error. A
 *      wolf is fine forever: not sentient, no institution, and nobody is
 *      to blame for a wolf.
 *
 *   5. **A dossier on an `Extra`.** A role has no history — that is what
 *      being a role means. Written history on one is content that can
 *      never be read back.
 *
 *   6. ⭐⭐ **A name-shaped key on an organism whose class cannot hold
 *      one.** `NamedMixin` is composed by `CastMixin` and by `Avatar`,
 *      and by any class that mints a proper name of its own (a pet, a
 *      named artefact) — it is NOT on the creature base. So a row that
 *      authors `name:` / `surname:` / `honorific:` / `nameSuffix:` /
 *      `alternateNames:` on an `Extra`, a corpse or a head of stock is
 *      writing a key the `TemplateApplier` will **discard without a word**,
 *      because it reflects only into fields a composed class declares.
 *
 *      ⚠ This is the rule that makes the proper-name move SAFE rather
 *      than merely correct. The failure it guards is the one the build
 *      itself creates: before the move every creature had a `name` slot,
 *      so an author could fill one in on anything and it would stick;
 *      after it, the same row is silently ignored. The gate turns that
 *      into a build error naming the file.
 *
 *      ⭐ Narrowed to **organisms** (a row with a `_speciesPath` or a
 *      brain) on purpose. Plenty of Ideas carry a bespoke `name` field
 *      of their own — `Locality`, `Material`, `Zone`, `Organization` —
 *      and none of them reaches `Named`. The general form of this rule
 *      (*every authored key must be a field somebody declares*) is a
 *      real gate and belongs to the mixin slate; it is not this one.
 *
 * ## How the rung is resolved
 *
 * From the class file, not from a list: a row's `class:` is resolved to
 * its source through `classFileOf` (the same longest-prefix rule
 * `StuffApi.resolveClassFile` uses), and its `extends` expression is
 * walked through its own imports until `CastMixin` turns up or the chain
 * ends. So `Crafter = CastMixin(MakerMixin(NPC))` is Cast without this
 * file knowing what a Crafter is, and a new combination is covered the
 * day it is written.
 *
 * Usage:
 *   tsx scripts/check-identity.ts            # CI gate
 *   tsx scripts/check-identity.ts --report   # the roster, by rung
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { composesMixin, packSources,
  effectiveDoc,
  inheritanceIndex,
  isAbstractRow,
  seatDutyHolders,
  type InheritanceIndex,
} from './pack-roots';

// ⚠ Template inheritance: a CHILD row states no `class:`, so selecting on
// the raw field skips it SILENTLY — which reads exactly like a pass. Every
// row this gate parses goes through `effectiveDoc` first.
let _inheritIdx: InheritanceIndex | null = null;
function inheritIdx(): InheritanceIndex {
  return (_inheritIdx ??= inheritanceIndex());
}
let _dutyHolders: Set<string> | null = null;
/** People whose job's brains are on their seat (agent-taxonomy W5). */
function dutyHolders(): Set<string> {
  return (_dutyHolders ??= seatDutyHolders(inheritIdx()));
}


const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SERVER_ROOT, '../..');
const CONTENT = join(REPO_ROOT, 'packages/content');

const SOURCES = packSources();

/* ─────────────────────────── content walk ─────────────────────────── */

export interface Row {
  /** The content path this row installs at (`/world/lounge/agent/dave`). */
  path: string;
  file: string;
  raw: Record<string, unknown>;
  data: Record<string, unknown>;
}

function contentRows(): Row[] {
  const out: Row[] = [];
  if (!existsSync(CONTENT)) return out;
  for (const pack of readdirSync(CONTENT).sort()) {
    const root = join(CONTENT, pack, 'content');
    if (!existsSync(root) || !statSync(root).isDirectory()) continue;
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir)) {
        const abs = join(dir, entry);
        if (statSync(abs).isDirectory()) {
          walk(abs);
          continue;
        }
        if (!entry.endsWith('.yaml')) continue;
        let parsed: unknown;
        try {
          parsed = YAML.parse(readFileSync(abs, 'utf8'));
        } catch {
          continue; // a malformed row is another gate's finding
        }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          continue;
        }
        // ⭐ A KIND (`abstract: true`) is nobody: it answers to no one and
        // carries no dossier — the rows that extend it do (D3).
        if (isAbstractRow('/' + relative(root, abs).replace(/\.yaml$/, ''), inheritIdx().rows)) {
          continue;
        }
        const raw = effectiveDoc(abs, parsed as Record<string, unknown>, inheritIdx());
        out.push({
          path: '/' + relative(root, abs).replace(/\.yaml$/, ''),
          file: relative(REPO_ROOT, abs),
          raw,
          data: (raw.data ?? {}) as Record<string, unknown>,
        });
      }
    };
    walk(root);
  }
  return out;
}

/* ─────────────────────────── rung resolution ─────────────────────── */

const str = (v: unknown): string =>
  typeof v === 'string' ? v.trim().replace(/^["']|["']$/g, '') : '';

const rungCache = new Map<string, boolean>();

/**
 * Whether a class composes `mixin`. ⭐ Resolved from the class FILE, not
 * from a list — see `composesMixin`, which `lint:dossiers` shares.
 */
const composes = (classPath: string, mixin: string): boolean =>
  composesMixin(classPath, mixin, SOURCES, rungCache);

const isCastClass = (classPath: string): boolean =>
  composes(classPath, 'CastMixin');

/* ─────────────────────────── personhood ───────────────────────────── */

const PERSON_SOURCES = packSources();
const PERSON_CACHE = new Map<string, boolean>();
let PERSON_INDEX: InheritanceIndex | undefined;

/**
 * Whether a species path is a PERSON's kind — its class (inherited through
 * its kinds) composes Personhood (species W1; this read the retired
 * `sentient` flag up the path until then). An unknown path is no person.
 */
function isSentientSpecies(speciesPath: string): boolean {
  const index = (PERSON_INDEX ??= inheritanceIndex());
  const row = index.rows.get(speciesPath);
  if (!row) return false;
  const cls = effectiveDoc(row.file, row.raw, index).class;
  return typeof cls === 'string' && composesMixin(cls, 'PersonhoodMixin', PERSON_SOURCES, PERSON_CACHE);
}

/* ─────────────────────────── the gate ─────────────────────────────── */

/** Every path a content row INSTANTIATES (a list item, never a `key:` ref). */
function instantiations(rows: Row[]): Map<string, string[]> {
  const counts = new Map<string, string[]>();
  const visit = (node: unknown, file: string): void => {
    if (Array.isArray(node)) {
      for (const item of node) {
        // ⚠ The honest discriminator is the LIST ITEM. `- /…/agent/x`
        // instantiates; `key: /…/agent/x` (a roster assignee, a business
        // reference) merely refers, and counting those made an earlier
        // census read three characters as duplicated.
        if (typeof item === 'string' && item.startsWith('/')) {
          const at = counts.get(item) ?? [];
          at.push(file);
          counts.set(item, at);
        } else {
          visit(item, file);
        }
      }
      return;
    }
    if (!node || typeof node !== 'object') return;
    for (const value of Object.values(node as Record<string, unknown>)) {
      visit(value, file);
    }
  };
  for (const row of rows) visit(row.raw, row.file);
  return counts;
}

/**
 * Every character path a **Business** roster assigns — the static form of
 * the institution chain's tier 2.
 *
 * ⚠⚠ **Business, not Organization, and the difference is load-bearing.**
 * The roster tick enumerates `mixin.BusinessMixin` and nothing else, so a
 * plain `Organization`'s `rosterSlots:` materializes NO `Employment`
 * record and `getActiveEmployment()` never sees it. Crediting one here
 * would make this gate pass while the runtime resolve returned `null` —
 * a gate that ships broken and silently passes, which is the exact
 * failure class it exists to prevent.
 *
 * ⭐ So a role fielded by a body that does not trade (a watch) states its
 * `institution:` outright — tier 1 — and the gate is what makes sure it
 * does.
 */
function businessRosterAssignees(rows: Row[]): Set<string> {
  const out = new Set<string>();
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== 'object') return;
    const rec = node as Record<string, unknown>;
    if (typeof rec.assignee === 'string') out.add(rec.assignee);
    for (const value of Object.values(rec)) visit(value);
  };
  for (const row of rows) {
    const cls = typeof row.raw.class === 'string' ? row.raw.class : null;
    if (!cls || !composes(cls, 'BusinessMixin')) continue;
    visit(row.raw);
  }
  return out;
}

/**
 * ⚠ **No longer how rule 2 decides** — the register field is. Kept
 * because the roster report still reads prose, and because a test that
 * pins the old shape is the cheapest reminder of why it went.
 */
export const DEFINITE = /^the\s+/i;
export const INDEFINITE = /^an?\s+/i;

/**
 * The keys `NamedMixin` declares — the ones the applier will reflect
 * into if and only if the row's class composes it. Read off
 * `Named.fieldMeta`; a field added there must be added here.
 */
export const NAMED_KEYS = [
  'name',
  'honorific',
  'surname',
  'nameSuffix',
  'alternateNames',
] as const;

/** An organism row: it has a species, or it has a brain. */
export const isOrganismRow = (row: Row): boolean =>
  typeof row.data._speciesPath === 'string' ||
  Array.isArray(row.data.behaviors) ||
  dutyHolders().has(row.path);

function main(): void {
  const report = process.argv.includes('--report');
  const rows = contentRows();
  const counts = instantiations(rows);
  const assignees = businessRosterAssignees(rows);
  const failures: string[] = [];
  const roster: string[] = [];
  const namedKeys: string[] = [];

  for (const row of rows) {
    // A character is a row with a brain. ⚠ Census by BRAIN, never by
    // path: an earlier count used `*/agent/*` as a proxy for a kind and
    // swept in a corpse, a hog carcass and a key ring while MISSING
    // Odile, whose row was `terminus/registry/clerk.yaml` (now
    // `test-fixtures`' `world/terminus/city/registry/agent/clerk.yaml`).
    // ⭐ …or a brain on their SEAT: a job's work lives on the seat now
    // (agent-taxonomy W5), so a by-brain census alone would miss the
    // people whose only behaviors were their job.
    if (!Array.isArray(row.data.behaviors) && !dutyHolders().has(row.path)) continue;
    const classPath = typeof row.raw.class === 'string' ? row.raw.class : null;
    if (!classPath) continue;

    // ⚠⚠ **…and then by the NPC LADDER, because a brain is not a
    // person.** A brain was the right correction to a path glob and it is
    // still too wide: a kept animal has brains too, and every rule below
    // speaks the Cast/Extra vocabulary — *the prose says somebody and the
    // class says nobody* — which is about things that are playing a part.
    //
    // A named dog is not an `Extra` with a proper name; it is not on the
    // identity ladder at all. `pets.md` makes naming **the promotion that
    // makes an animal a pet** and ships `name` as the verb that does it,
    // so a farm collie called Moss is the documented design and this gate
    // was refusing it with a sentence about personhood.
    //
    // `CostumedMixin` is the discriminator because it is what `NPC` itself
    // composes (`CostumedMixin(BehavedMixin(Character))`) and the thing
    // the ladder is for: a role or a person presents an appearance, and a
    // dog does not, because a dog is not playing anybody. ⭐ Nothing is
    // exempted and no count moves — the host set is narrowed to what the
    // gate's own prose already said it was about, which is the same tell
    // as a controller guard that re-narrows its target.
    if (!composes(classPath, 'CostumedMixin')) continue;

    const cast = isCastClass(classPath);
    const name = typeof row.data.name === 'string' ? row.data.name.trim() : '';
    const short =
      typeof row.data.shortDescription === 'string'
        ? row.data.shortDescription.trim().replace(/^["']|["']$/g, '')
        : '';
    const species =
      typeof row.data._speciesPath === 'string' ? row.data._speciesPath : '';
    const sentient = species ? isSentientSpecies(species) : false;
    const where = row.file;

    if (report) {
      roster.push(
        `  ${cast ? 'Cast ' : 'Extra'}  ${sentient ? 'sentient' : '        '}  ` +
          `${(name || short).padEnd(34)} ${row.path}`,
      );
    }

    // 1 — a proper name on a role.
    if (!cast && name) {
      failures.push(
        `${where}: an Extra with a proper name ('${name}'). The prose says ` +
          `somebody and the class says nobody — pick one. If they are a ` +
          `person, the row's class is the Cast rung.`,
      );
    }
    // 2 — the register, which decides the article a player reads.
    const register = str(row.data.register) || 'indefinite';
    if (!cast && register !== 'indefinite') {
      failures.push(
        `${where}: an Extra with register '${register}' ('${short}'). ` +
          `"the collier" is one person and "Odile" is another; ` +
          `"a hewer on tutwork" is a role. A role is INDEFINITE — move ` +
          `the row to the Cast rung, or change the register.`,
      );
    }
    if (cast && !name && register === 'indefinite') {
      failures.push(
        `${where}: a Cast row with no name whose register is indefinite ` +
          `('${short}'), so it reads as a role. Give them a name, set ` +
          `'register: definite', or drop them to the Extra rung.`,
      );
    }
    // 3 — one live instance per Cast row.
    const instantiated = counts.get(row.path) ?? [];
    if (cast && instantiated.length > 1) {
      failures.push(
        `${where}: a Cast row instantiated ${instantiated.length} times ` +
          `(${instantiated.join(', ')}). CastMixin composes SingletonMixin, ` +
          `so the second clone THROWS at standup — there is only one of ` +
          `this person.`,
      );
    }
    // 4 — D7b: a sentient role must answer to somebody.
    const institution =
      typeof row.data.institution === 'string' && row.data.institution.trim()
        ? row.data.institution.trim()
        : null;
    if (!cast && sentient && !institution && !assignees.has(row.path)) {
      failures.push(
        `${where}: a SENTIENT Extra that answers to nobody. Hurting it is a ` +
          `crime (the terms-free !consented && sentient rule), so the ` +
          `victim has to be someone — and it is not a person, so the party ` +
          `that fields it is the only attribution it has. Author an ` +
          `'institution:', or put it on a BUSINESS roster (only a Business ` +
          `roster materializes an Employment record, so only that one ` +
          `resolves at runtime). ⚠ The fix is authoring the institution, ` +
          `never dropping the rule: a crime against nobody is a crime that ` +
          `vanishes.`,
      );
    }
    // 5 — a role has no history.
    for (const key of ['prologue', 'competence', 'circumstance', 'renown']) {
      if (!cast && row.data[key] !== undefined) {
        failures.push(
          `${where}: an Extra carrying '${key}'. A role has no history — ` +
            `that is what being a role means — so this can never be read ` +
            `back.`,
        );
      }
    }
  }

  // 6 — a name-shaped key the applier would discard. Its own pass: it
  // is about every organism row, not only the ones with a brain (a
  // corpse and a head of stock have no brain and can still be authored
  // a name by mistake).
  for (const row of rows) {
    if (!isOrganismRow(row)) continue;
    const classPath = typeof row.raw.class === 'string' ? row.raw.class : null;
    if (!classPath) continue;
    const authored = NAMED_KEYS.filter((k) => row.data[k] !== undefined);
    if (!authored.length) continue;
    if (report) {
      namedKeys.push(
        `  ${composes(classPath, 'NamedMixin') ? 'held    ' : 'DISCARDED'}  ` +
          `${authored.join(', ').padEnd(24)} ${row.path}`,
      );
    }
    if (composes(classPath, 'NamedMixin')) continue;
    failures.push(
      `${row.file}: authors ${authored.map((k) => `'${k}'`).join(', ')} on ` +
        `${classPath}, which does not compose NamedMixin — so the applier ` +
        `discards it in silence. A proper name belongs to somebody: put the ` +
        `row on the Cast rung, or compose NamedMixin on a class of its own ` +
        `(that is what a named animal or a named artefact does).`,
    );
  }

  if (report) {
    console.log(`${roster.length} characters:\n${roster.sort().join('\n')}`);
    console.log(
      `\n${namedKeys.length} organism row(s) authoring a name-shaped key:\n` +
        `${namedKeys.sort().join('\n')}`,
    );
  }
  if (failures.length) {
    console.error(`\n✖ lint:identity — ${failures.length} finding(s):\n`);
    for (const f of failures) console.error(`  ${f}\n`);
    process.exit(1);
  }
  console.log(
    `✔ lint:identity — every character's rung agrees with its prose, ` +
      `every Cast row is instanced once, every sentient role answers ` +
      `to somebody, and no organism authors a name its class cannot hold.`,
  );
}

if (process.argv[1] && /check-identity\.ts$/.test(process.argv[1])) main();
