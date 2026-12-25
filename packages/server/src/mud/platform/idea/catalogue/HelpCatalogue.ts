/**
 * HelpCatalogue — singleton Idea owning the boot-warmed help index.
 *
 * Lives at `/platform/idea/catalogue/HelpCatalogue` (the singleton-in-`obj/` convention,
 * sibling to `SoulCatalogue` / `RecipeCatalogue` / `CorpoCatalogue`).
 * The index is *harvested*, never registered: `warm()` pulls two
 * projectors — commands (every loaded `CommandDefinition`) and the
 * engine API surface (the enriched `author-surface.json` artifact +
 * the complete `Mixins` registry) — into a single uniform
 * `Map<id, HelpTopic>` plus derived category indexes.
 *
 * Read-only reference surface (help is transparency-by-default), so the
 * read methods are ungated — the `SoulCatalogue`/`RecipeCatalogue`
 * precedent. The single read chokepoint + the capability filter live in
 * the {@link HelpApi} facade, not here.
 *
 * Not a persisted record — the seed YAML is `{ class: /platform/idea/catalogue/HelpCatalogue,
 * data: {} }`; the index is rebuilt on demand by the projectors.
 */

import type {
  HelpTopic,
  HelpKind,
  HelpIndexEntry,
  HelpCategory,
  HelpRelation,
  HelpSearchGroup,
} from "@saxonberg/types";
import { Idea } from "../../../lib/stuff/Idea";
import { CallSecurity } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import { Mixins } from "../../../lib/mixin";
import { CommandApi } from "../../../api/command";
import { StudioApi } from "../../../api/studio";
import { Mml } from "../../../api/mml";
import type { CommandDefinition } from "../../../lib/command/CommandDefinition";
import type { VetoResult } from "../../../lib/errors";
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import { SourceTreeApi } from '../../../api/source-tree';
import { StuffApi } from '../../../api/stuff';
import { MixinApi, type AnyConstructor } from '../../../api/mixin';
import { SchemaDoc } from '../../../lib/persistence/SchemaDoc';
import type { FieldMeta } from '../../../lib/mixin';
import type { ConductCode } from '../../../api/moderation';
import type { Law, LawLine } from '../../../lib/governance/Law';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
// ── The parsed shape of `author-surface.json` (the build artifact the
//    projection script emits). Declared locally because the script lives
//    outside `src/` (rootDir) — a type-only re-import would break the
//    tsc project boundary. This is the file/wire contract, not code. ──
export interface AuthorSurfaceMember {
  kind: "api-static" | "stuff-method";
  module: string;
  face: string;
  name: string;
  qualified: string;
  signature: string;
  summary: string;
  params?: { name: string; text: string }[];
  returns?: string;
  examples?: string[];
  signatureTypes: string[];
}

export interface AuthorSurfaceType {
  id: number;
  name: string;
  module: string;
  kind: number;
}

export interface AuthorSurface {
  consumer: AuthorSurfaceMember[];
  extension: { name: string; contract: string; faces: string[] }[];
  types: AuthorSurfaceType[];
  /**
   * Each mixin's own one-line summary, from its factory's TSDoc (#89).
   * Absent in a surface built before it existed — the member fallback
   * stands then.
   */
  mixins?: { name: string; summary: string }[];
  /**
   * ⭐ Where the reference was published (cms D11): `base` is the site the
   * **Full reference ↗** link opens, `wiki` the public wiki. Both null for a
   * build that was not told (a local one) — then there is no link.
   */
  site?: { base: string | null; wiki: string | null };
  /** Help id → the page's path under `site.base`, TypeDoc's own URL for it. */
  sitePages?: Record<string, string>;
}

/** Fixed display order for kinds (categories + search groups). */
const KIND_ORDER: HelpKind[] = [
  // ⭐ Concepts come SECOND, after the commands and ahead of the author
  // surface. A player looking for the rulebook should meet *what
  // nitrogen is* before they meet `Soil.fixNitrogen`'s signature, and
  // the ordering is the only place that preference is expressed.
  "command",
  "concept",
  "api",
  "mixin",
  "type",
  "collection",
];
const KIND_TITLE: Record<HelpKind, string> = {
  command: "Commands",
  concept: "Concepts",
  api: "Apis",
  mixin: "Mixins",
  type: "Types",
  collection: "Collections",
  // ⚠ Never listed: a law is reached by `help law.<leaf>` and the last
  // bare-word rung only (cms ruling 15) — it is in no category, no search
  // group and no index slice, so KIND_ORDER leaves it out.
  law: "Laws",
};

/** Strip the `Mixin` suffix from a registry value: `ContainerMixin` → `Container`. */
function stripMixinSuffix(value: string): string {
  return value.endsWith("Mixin") ? value.slice(0, -"Mixin".length) : value;
}

/**
 * Load every authored schema doc; `null` if the directory is absent or a
 * doc is malformed.
 *
 * The mudlib's only legal read: `SourceTreeApi` resolves both the listing
 * and each file against this module's own `import.meta.url`, which is a
 * language construct rather than an import (docs/architecture.md § The
 * import boundary).
 */
function loadSchemaDocsFromDisk(): SchemaDoc[] | null {
  try {
    const dir = "../../../../schema";
    const files = SourceTreeApi.listResource(import.meta.url, dir).filter(
      (name) => name.endsWith(".yaml")
    );
    return files.map((file) =>
      SchemaDoc.parse(
        SourceTreeApi.readYamlResource<unknown>(
          import.meta.url,
          `${dir}/${file}`
        ),
        file
      )
    );
  } catch {
    return null;
  }
}

/** Load + parse the author-surface artifact; `null` if absent/unparseable. */
function loadAuthorSurfaceFromDisk(): AuthorSurface | null {
  try {
    return SourceTreeApi.readJsonResource<AuthorSurface>(
      import.meta.url,
      "../../../../../docs/api/author-surface.json"
    );
  } catch {
    return null;
  }
}

const HelpCatalogueBase = Idea;

export default class HelpCatalogue extends HelpCatalogueBase {
  /**
   * a seeded reference catalogue the engine reads to answer *what exists in the world* — every one of these was a verb that simply died inside a circle (`help`, `spells`, `recipes`/`craft`, `studio`, `competence`, `government`): a player standing in their own circle could not read the rulebook.
   *
   * ⭐ Declared, not enumerated. This was one of twenty-seven
   * template-path strings in `api/security.ts`, listed there
   * *"because each is a singleton rather than a class of many"* —
   * which a static on the class makes irrelevant. See
   * `lib/security/BoundaryRole.ts`.
   */
  static boundaryRole: BoundaryRole = 'commons';


  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  /** id → topic. `null` = not yet warmed. */
  private topics: Map<string, HelpTopic> | null = null;
  /** kind → topic ids, sorted by title. */
  private byKind: Map<HelpKind, string[]> = new Map();
  /**
   * command topic id → the mixins its view's slots `requires:` — kept at
   * warm (a cheap read of the definition) so the *answers:* section can be
   * filled on first READ, never at boot (controllers-are-io D8b).
   */
  private requiredMixins: Map<string, string[]> = new Map();
  /** Command topic id → its verb's `category:` (D24). */
  private commandCategory: Map<string, string> = new Map();
  /** command topic id → the topic with its *answers:* section, once read. */
  private answered: Map<string, HelpTopic> = new Map();
  /**
   * Where the reference's site is, and each topic's page on it (cms D11) —
   * read from the surface at warm; empty when the surface names none.
   */
  private siteBase: string | null = null;
  private sitePages: Record<string, string> = {};
  /**
   * ⭐ The laws of the Compact as reference entries (cms D21), by id
   * `law.<leaf>` — held APART from {@link topics}, so a law is reached only by
   * its id and by the last rung of `help <word>`: never by an index slice, a
   * category, a search or a typeahead (ruling 15 names exactly two ways in).
   */
  private lawTopics: Map<string, HelpTopic> = new Map();
  /** One-shot guard so the degrade warning logs exactly once. */
  private warnedMissingSurface = false;
  /** Same, for the schema docs. */
  private warnedMissingSchema = false;

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warm();
  }

  /**
   * (Re)build the index from the two projectors. Injectable for tests:
   *   - `commandDefs` defaults to the full loaded roster (`CommandApi.allDefinitions()`).
   *   - `surface` `undefined` → load from disk; `null` → simulate absent (degrade); object → use it.
   *   - `schema` follows the same three-state convention.
   */
  public async warm(opts?: {
    commandDefs?: CommandDefinition[];
    surface?: AuthorSurface | null;
    schema?: SchemaDoc[] | null;
    concepts?: HelpTopic[] | null;
    /** The laws to project — `undefined` reads the Compact's; `null`/`[]` none. */
    laws?: readonly Law[] | null;
  }): Promise<void> {
    this.concepts =
      opts === undefined || opts.concepts === undefined
        ? await loadConceptTopics()
        : (opts.concepts ?? []);
    const laws =
      opts === undefined || opts.laws === undefined
        ? await loadCompactLaws()
        : (opts.laws ?? []);
    this.lawTopics = new Map(laws.map((law) => {
      const topic = projectLaw(law);
      return [topic.id, topic] as const;
    }));
    const commandDefs = opts?.commandDefs ?? CommandApi.allDefinitions();
    const surface =
      opts === undefined || opts.surface === undefined
        ? loadAuthorSurfaceFromDisk()
        : opts.surface;
    const schema =
      opts === undefined || opts.schema === undefined
        ? loadSchemaDocsFromDisk()
        : opts.schema;
    const fields = schema === null ? new Map() : await harvestFields(schema);
    this.rebuild(commandDefs, surface, schema, fields);
  }

  /**
   * The authored concept topics, loaded at `warm`. ⚠ Held rather than
   * re-read on every rebuild, because the rebuild is synchronous and
   * reading templates is not.
   */
  private concepts: HelpTopic[] = [];

  /** ⭐ The help-concept kind's service: an edited concept drops the index; the next read re-warms. */
  public forget(_paths?: readonly string[]): void {
    this.invalidate();
  }

  /** Drop the warmed index (HMR / admin invalidation). */
  public invalidate(): void {
    this.topics = null;
    this.byKind = new Map();
    this.answered = new Map();
  }

  /**
   * Re-run the projectors from disk + the live command roster — after the
   * box fetched a new reference (cms W3). Its one caller is {@link HelpApi.reproject}.
   */
  @CallSecurity(SecurityPolicies.FromModule("/api/help#HelpApi"))
  public async reproject(): Promise<void> {
    await this.warm();
  }

  /**
   * ⭐ The **Full reference ↗** address for a topic (cms D11): the site's
   * base and the topic's own page, or null when either is missing — a local
   * world's reference names no site, and a topic the reference has no page
   * for has no link. A read that finds nothing is not a fault and says
   * nothing.
   */
  public referenceUrl(id: string): string | null {
    this.ensureWarm();
    const page = this.sitePages[id];
    return this.siteBase === null || page === undefined ? null : this.siteBase + page;
  }

  // ── Read surface (ungated; the chokepoint is HelpApi) ──────────────

  public getTopic(id: string): HelpTopic | null {
    this.ensureWarm();
    const topic = this.topics!.get(id);
    return topic ? this.withAnswers(topic) : (this.lawTopics.get(id) ?? null);
  }

  /**
   * ⭐ The law whose citation key is `leaf` (`access-act`), as its reference
   * entry — or null. The last named rung of `help <word>` (cms D21): a law
   * never takes a word from a verb, a category, a concept, a collection or
   * an Api, because every one of those is asked first.
   */
  public findLawTopic(leaf: string): HelpTopic | null {
    return this.lawTopics.get(`law.${leaf.trim().toLowerCase()}`) ?? null;
  }

  public indexSlice(): HelpIndexEntry[] {
    this.ensureWarm();
    return [...this.topics!.values()].map(toIndexEntry);
  }

  public categories(): HelpCategory[] {
    this.ensureWarm();
    const out: HelpCategory[] = [];
    for (const kind of KIND_ORDER) {
      const ids = this.byKind.get(kind) ?? [];
      if (ids.length === 0) continue;
      out.push({ kind, title: KIND_TITLE[kind], count: ids.length });
    }
    return out;
  }

  public listByKind(kind: HelpKind): HelpIndexEntry[] {
    this.ensureWarm();
    const ids = this.byKind.get(kind) ?? [];
    return ids
      .map((id) => this.topics!.get(id))
      .filter((t): t is HelpTopic => t !== undefined)
      .map(toIndexEntry);
  }

  /**
   * ⭐ The verb categories with their counts, alphabetical (D24): what bare
   * `help` lists, and `help <category>` drills into.
   */
  public commandCategories(): { category: string; count: number }[] {
    this.ensureWarm();
    const counts = new Map<string, number>();
    for (const category of this.commandCategory.values()) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, count]) => ({ category, count }));
  }

  /** The verbs of one category, in the command index's own order. */
  public listCommandCategory(category: string): HelpIndexEntry[] {
    return this.listByKind("command").filter(
      (e) => this.commandCategory.get(e.id) === category,
    );
  }

  public search(q: string): HelpSearchGroup[] {
    this.ensureWarm();
    const needle = q.trim().toLowerCase();
    if (needle.length === 0) return [];
    const byKind = new Map<HelpKind, HelpIndexEntry[]>();
    for (const topic of this.topics!.values()) {
      const hay = `${topic.summary}\n${topic.body}`.toLowerCase();
      if (!hay.includes(needle)) continue;
      if (!byKind.has(topic.kind)) byKind.set(topic.kind, []);
      byKind.get(topic.kind)!.push(toIndexEntry(topic));
    }
    const out: HelpSearchGroup[] = [];
    for (const kind of KIND_ORDER) {
      const hits = byKind.get(kind);
      if (hits && hits.length > 0) out.push({ kind, hits });
    }
    return out;
  }

  public typeaheadMatch(q: string): HelpIndexEntry[] {
    this.ensureWarm();
    const needle = q.trim().toLowerCase();
    if (needle.length === 0) return [];
    const out: HelpIndexEntry[] = [];
    for (const topic of this.topics!.values()) {
      const hay = [topic.title, ...topic.keywords, topic.kind]
        .join(" ")
        .toLowerCase();
      if (hay.includes(needle)) out.push(toIndexEntry(topic));
    }
    return out;
  }

  public findCommandTopic(verb: string): HelpTopic | null {
    this.ensureWarm();
    const lower = verb.toLowerCase();
    const direct = this.topics!.get(`command.${lower}`);
    if (direct) return this.withAnswers(direct);
    // Alias scan: a command's keywords carry its default aliases.
    for (const id of this.byKind.get("command") ?? []) {
      const t = this.topics!.get(id);
      if (t && t.keywords.includes(lower)) return this.withAnswers(t);
    }
    return null;
  }

  /**
   * ⭐ A command topic with its **answers:** section — the verb protocols
   * its view's slots `requires:`, and under each the classes that compose
   * it (controllers-are-io D8b; `help dip` lists the dip pot, the glaze
   * tub, the melt). Read LAZILY from Studio's source scan on the first read
   * of the topic and cached until the index is invalidated: no boot entry,
   * no build artifact. A verb whose slots name no protocol is returned
   * unchanged.
   */
  private withAnswers(topic: HelpTopic): HelpTopic {
    if (topic.kind !== "command") return topic;
    const cached = this.answered.get(topic.id);
    if (cached) return cached;
    const required = this.requiredMixins.get(topic.id) ?? [];
    const answerers =
      required.length === 0 ? [] : StudioApi.answerersOf(required);
    let out = topic;
    if (answerers.length > 0) {
      const lines = ["", "", "answers:"];
      for (const { mixin, composers } of answerers) {
        lines.push(
          `  ${mixin} — ${composers.length > 0 ? composers.join(", ") : "(nothing composes it yet)"}`,
        );
      }
      out = {
        ...topic,
        body: topic.body + Mml.compose`${lines.join("\n")}`.toString(),
      };
    }
    this.answered.set(topic.id, out);
    return out;
  }

  /** Resolve a collection topic by name (`bank_ledger` or the full id). */
  public findCollectionTopic(name: string): HelpTopic | null {
    this.ensureWarm();
    const lower = name.trim().toLowerCase();
    return (
      this.topics!.get(lower) ??
      this.topics!.get(`collection.${lower}`) ??
      null
    );
  }

  /**
   * Resolve a concept topic by its authored key (`extraction`,
   * `nitrogen`), or `null`.
   *
   * ⚠⚠ Concepts were indexed and searchable from the farmstead build on,
   * and `help <key>` could not reach one: the fallthrough tried verb →
   * collection → api and stopped. Four packs shipped concept rows whose
   * only readers were `help search`; the grain-chain drive was the first
   * to type `help extraction` and hear "no help topic".
   */
  public findConceptTopic(key: string): HelpTopic | null {
    this.ensureWarm();
    // A concept's word is its path's leaf, which has no spaces: a word typed
    // as two (`help hold tongue`) names the leaf `hold-tongue`.
    const lower = key.trim().toLowerCase().replace(/\s+/g, "-");
    return this.topics!.get(`concept.${lower}`) ?? null;
  }

  public findApiTopic(target: string): HelpTopic | null {
    this.ensureWarm();
    // Already-prefixed id, then face.member / bare-name resolution.
    const candidates = [
      target,
      `api.${target}`,
      `mixin.${target}`,
      `type.${target}`,
    ];
    for (const id of candidates) {
      const hit = this.topics!.get(id);
      if (hit) return hit;
    }
    return null;
  }

  // ── Projectors ─────────────────────────────────────────────────────

  private rebuild(
    commandDefs: CommandDefinition[],
    surface: AuthorSurface | null,
    schema: SchemaDoc[] | null,
    fields: Map<string, FieldMeta>
  ): void {
    const topics = new Map<string, HelpTopic>();
    for (const t of this.projectCommands(commandDefs)) topics.set(t.id, t);
    // ⭐⭐ The concept projector. Every other kind is harvested from
    // something that exists for another reason; this one is authored,
    // because *what nitrogen IS* is not derivable from any signature.
    for (const t of this.concepts) topics.set(t.id, t);

    if (schema === null) {
      if (!this.warnedMissingSchema) {
        this.warnedMissingSchema = true;
        console.warn(
          "HelpCatalogue: src/schema/ unreadable — collection topics " +
            "unavailable. Command topics unaffected."
        );
      }
    } else {
      for (const t of projectCollections(schema, fields)) topics.set(t.id, t);
    }

    if (surface === null) {
      if (!this.warnedMissingSurface) {
        this.warnedMissingSurface = true;
        console.warn(
          "HelpCatalogue: author-surface.json absent — api/mixin/type " +
            "topics unavailable (run `pnpm docs`). Command topics unaffected."
        );
      }
    } else {
      for (const t of this.projectApiSurface(surface)) topics.set(t.id, t);
      this.deriveRelations(topics, surface);
    }
    this.siteBase = surface?.site?.base ?? null;
    this.sitePages = surface?.sitePages ?? {};

    // A collection topic points at the engine surface for its concept:
    // the owner class where that class is itself documented, and the Api
    // face of its owning subsystem. Derived, never authored — and outside
    // the surface guard above, because a collection topic is worth having
    // with or without `author-surface.json`.
    //
    // ⚠ The owner edge is usually dormant: a `Document` subclass is not
    // Stuff and not an Api, so it has no topic of its own. The SUBSYSTEM
    // edge is the one that fires — `banking.md` → `BankingApi` — because
    // a subsystem doc and its Api face are named for the same concept.
    for (const topic of topics.values()) {
      if (topic.kind !== "collection") continue;
      const doc = (schema ?? []).find((d) => d.collection === topic.source.ref);
      if (!doc) continue;
      const stem = doc.subsystem.replace(/\.md$/, "").replace(/-/g, "");
      const candidates = [
        ...(doc.owner ? [`api.${doc.owner}`, `mixin.${doc.owner}`] : []),
        `api.${stem.charAt(0).toUpperCase()}${stem.slice(1)}Api`,
      ];
      for (const id of candidates) {
        const target = topics.get(id);
        if (!target) continue;
        topic.relations.push({
          kind: "see-also",
          targetId: id,
          targetTitle: target.title,
        });
      }
    }

    // Bodies are assembled as plain text — signatures and syntax that
    // naturally carry `<`, `>`, `&` (`Promise<Parser>`, `help <verb>`,
    // `Stuff & Container`). Escape every body once here so `HelpTopic.body`
    // is genuinely valid MML, the contract both the verb renderer and the
    // REST `body` field rely on. (Handing raw `<…>` to `Mml.fromMarkup`
    // makes the client `parseMml` treat it as a tag and drop it.)
    for (const topic of topics.values()) {
      topic.body = Mml.compose`${topic.body}`.toString();
    }

    this.topics = topics;
    this.answered = new Map();
    this.buildIndexes();
  }

  /**
   * One `HelpTopic` per command WORD. A word with one view keeps
   * `getHelpText()` verbatim; ⭐ a word whose shapes live in several views
   * (`throw`, `throw … at`, `throw … to`) gets them merged
   * (`getHelpText(siblings)`) — before controller-liquidity W1 the
   * topics map was keyed by verb and the last view registered won.
   */
  private projectCommands(defs: CommandDefinition[]): HelpTopic[] {
    const out: HelpTopic[] = [];
    this.requiredMixins = new Map();
    this.commandCategory = new Map();
    const byVerb = new Map<string, CommandDefinition[]>();
    for (const def of defs) {
      const verb = def.getPrimaryVerb();
      if (!verb) continue;
      const list = byVerb.get(verb);
      if (list) list.push(def);
      else byVerb.set(verb, [def]);
    }
    for (const [verb, views] of byVerb) {
      const first = views[0]!;
      this.requiredMixins.set(`command.${verb}`, [
        ...new Set(views.flatMap((v) => v.getRequiredMixins())),
      ]);
      this.commandCategory.set(`command.${verb}`, first.category);
      out.push({
        id: `command.${verb}`,
        kind: "command",
        title: verb,
        summary: first.description ?? "",
        keywords: [
          ...new Set(
            [verb, ...views.flatMap((v) => v.defaultAliases.map((a) => a.name)), "command"].map((k) =>
              k.toLowerCase(),
            ),
          ),
        ],
        body: first.getHelpText(views.slice(1)),
        relations: [],
        spoiler: false,
        source: { subdivision: "commands", ref: verb },
      });
    }
    return out;
  }

  /** The complete mixin/api/type roster — mixins drive completeness. */
  private projectApiSurface(surface: AuthorSurface): HelpTopic[] {
    const out: HelpTopic[] = [];
    const mixinConcepts = this.mixinConcepts();
    const byFace = new Map<string, AuthorSurfaceMember[]>();
    for (const m of surface.consumer) {
      if (!byFace.has(m.face)) byFace.set(m.face, []);
      byFace.get(m.face)!.push(m);
    }

    // 1. Mixins — the complete registry roster (the centerpiece).
    // ⭐ The mixin's OWN summary first (its factory's TSDoc, #89); the
    // first conferred member's summary only when it has none.
    const ownSummary = new Map((surface.mixins ?? []).map((m) => [m.name, m.summary]));
    for (const concept of mixinConcepts) {
      const conferred = byFace.get(concept) ?? [];
      const summary =
        ownSummary.get(concept) ||
        (conferred.find((m) => m.summary.length > 0)?.summary ?? "");
      out.push({
        id: `mixin.${concept}`,
        kind: "mixin",
        title: concept,
        summary,
        keywords: [concept.toLowerCase(), "mixin"],
        body: renderMixinBody(concept, summary, conferred),
        relations: [],
        spoiler: false,
        source: { subdivision: "api", ref: concept },
      });
    }

    // 2. Api faces — grouped landing + one member topic per static.
    const apiFaces = new Map<string, AuthorSurfaceMember[]>();
    for (const m of surface.consumer) {
      if (m.kind !== "api-static") continue;
      if (!apiFaces.has(m.face)) apiFaces.set(m.face, []);
      apiFaces.get(m.face)!.push(m);
    }
    for (const [face, members] of apiFaces) {
      const ref = members[0]?.module
        ? `${members[0].module}#${face}`
        : face;
      out.push({
        id: `api.${face}`,
        kind: "api",
        title: face,
        summary: members.find((m) => m.summary.length > 0)?.summary ?? "",
        keywords: [face.toLowerCase(), "api"],
        body: renderApiLandingBody(face, members),
        relations: [],
        spoiler: false,
        source: { subdivision: "api", ref },
      });
      for (const m of members) {
        out.push({
          id: `api.${face}.${m.name}`,
          kind: "api",
          title: `${face}.${m.name}`,
          summary: m.summary,
          keywords: [m.name.toLowerCase(), face.toLowerCase(), "api"],
          body: renderMemberBody(m),
          relations: [],
          spoiler: false,
          source: { subdivision: "api", ref: m.qualified },
        });
      }
    }

    // 3. Types — value-objects / option / result shapes (lighter).
    const seen = new Set(out.map((t) => t.id));
    for (const t of surface.types) {
      const kind = classify(t.name, t.module, mixinConcepts);
      if (kind !== "type") continue; // api/mixin already handled
      const id = `type.${t.name}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        kind: "type",
        title: t.name,
        summary: "",
        keywords: [t.name.toLowerCase(), "type"],
        body: `${t.name}\n\nDefined in ${t.module}.`,
        relations: [],
        spoiler: false,
        source: { subdivision: "api", ref: `${t.module}#${t.name}` },
      });
    }

    return out;
  }

  /** Derive the typed relation graph across all topics (never authored). */
  private deriveRelations(
    topics: Map<string, HelpTopic>,
    surface: AuthorSurface
  ): void {
    const mixinConcepts = this.mixinConcepts();
    const byFace = new Map<string, AuthorSurfaceMember[]>();
    for (const m of surface.consumer) {
      if (!byFace.has(m.face)) byFace.set(m.face, []);
      byFace.get(m.face)!.push(m);
    }

    // name → consuming api face ids (consumed-by index).
    const consumedBy = new Map<string, Set<string>>();
    for (const m of surface.consumer) {
      if (m.kind !== "api-static") continue;
      const faceId = `api.${m.face}`;
      for (const tname of m.signatureTypes) {
        if (!consumedBy.has(tname)) consumedBy.set(tname, new Set());
        consumedBy.get(tname)!.add(faceId);
      }
    }

    // Helper: a signatureType name → the topic id representing it (if any).
    const topicForType = (name: string): string | null => {
      if (mixinConcepts.has(name) && topics.has(`mixin.${name}`)) {
        return `mixin.${name}`;
      }
      if (topics.has(`type.${name}`)) return `type.${name}`;
      if (topics.has(`api.${name}`)) return `api.${name}`;
      return null;
    };
    const titleOf = (id: string): string => topics.get(id)?.title ?? id;
    const add = (id: string, rel: HelpRelation): void => {
      const t = topics.get(id);
      if (!t) return;
      if (
        t.relations.some(
          (r) =>
            r.kind === rel.kind &&
            r.targetId === rel.targetId &&
            r.targetTitle === rel.targetTitle
        )
      ) {
        return;
      }
      t.relations.push(rel);
    };

    // Api member topics: method-of (→ landing) + requires (→ types/mixins).
    for (const [id, topic] of topics) {
      if (topic.kind !== "api") continue;
      const parts = id.split(".");
      if (parts.length !== 3) continue; // member topic: api.Face.member
      const faceId = `api.${parts[1]}`;
      if (topics.has(faceId)) {
        add(id, {
          kind: "method-of",
          targetId: faceId,
          targetTitle: titleOf(faceId),
        });
      }
      const member = (byFace.get(parts[1]!) ?? []).find(
        (m) => m.name === parts[2]
      );
      for (const tname of member?.signatureTypes ?? []) {
        const target = topicForType(tname);
        if (target && target !== id) {
          add(id, { kind: "requires", targetId: target, targetTitle: titleOf(target) });
        }
      }
    }

    // Mixin topics: confers / composes / consumed-by.
    for (const concept of mixinConcepts) {
      const id = `mixin.${concept}`;
      const conferred = byFace.get(concept) ?? [];
      for (const m of conferred) {
        // Conferred methods are rendered inline in the mixin body this
        // wave (not standalone topics), so the edge resolves to the mixin
        // topic that documents them; the method name rides `targetTitle`.
        // Per-member drill-in topics are a later wave.
        add(id, {
          kind: "confers",
          targetId: id,
          targetTitle: m.name,
        });
        for (const tname of m.signatureTypes) {
          if (tname === concept) continue;
          if (mixinConcepts.has(tname) && topics.has(`mixin.${tname}`)) {
            add(id, {
              kind: "composes",
              targetId: `mixin.${tname}`,
              targetTitle: tname,
            });
          } else if (topics.has(`type.${tname}`)) {
            // ⭐ The value classes its methods speak (cms W4): the reference
            // block links each, and the type names the mixin back — a
            // type's *used by* reaches the mixins, not only the Apis.
            add(id, { kind: "requires", targetId: `type.${tname}`, targetTitle: tname });
            add(`type.${tname}`, { kind: "consumed-by", targetId: id, targetTitle: concept });
          }
        }
      }
      for (const faceId of consumedBy.get(concept) ?? []) {
        add(id, {
          kind: "consumed-by",
          targetId: faceId,
          targetTitle: titleOf(faceId),
        });
      }
    }

    // Type topics: consumed-by.
    for (const [id, topic] of topics) {
      if (topic.kind !== "type") continue;
      const name = id.slice("type.".length);
      for (const faceId of consumedBy.get(name) ?? []) {
        add(id, {
          kind: "consumed-by",
          targetId: faceId,
          targetTitle: titleOf(faceId),
        });
      }
    }

    // see-also: same-module siblings among api faces / mixins / types.
    const moduleOf = new Map<string, string>();
    for (const t of surface.types) moduleOf.set(t.name, t.module);
    for (const m of surface.consumer) moduleOf.set(m.face, m.module);
    const byModule = new Map<string, string[]>(); // module → topic ids
    for (const [id, topic] of topics) {
      if (topic.kind === "command") continue;
      const parts = id.split(".");
      if (parts.length !== 2) continue; // landing / mixin / type topics only
      const mod = moduleOf.get(parts[1]!);
      if (!mod) continue;
      if (!byModule.has(mod)) byModule.set(mod, []);
      byModule.get(mod)!.push(id);
    }
    for (const ids of byModule.values()) {
      if (ids.length < 2) continue;
      for (const a of ids) {
        for (const b of ids) {
          if (a === b) continue;
          add(a, { kind: "see-also", targetId: b, targetTitle: titleOf(b) });
        }
      }
    }
  }

  /** The set of mixin concept names (stripped registry values). */
  /**
   * ⭐ The mixin roster (cms D15): the kernel's {@link Mixins} and every
   * capability pack's declared mixin — a pack's `_mixinName` is registered
   * at pack discovery, and the reference carries its members.
   */
  private mixinConcepts(): Set<string> {
    return new Set(
      [...Object.values(Mixins), ...MixinApi.declaredPackMixins().keys()].map(stripMixinSuffix),
    );
  }

  private buildIndexes(): void {
    const byKind = new Map<HelpKind, string[]>();
    for (const topic of this.topics!.values()) {
      if (!byKind.has(topic.kind)) byKind.set(topic.kind, []);
      byKind.get(topic.kind)!.push(topic.id);
    }
    for (const ids of byKind.values()) {
      ids.sort((a, b) => {
        const ta = this.topics!.get(a)!.title;
        const tb = this.topics!.get(b)!.title;
        return ta.localeCompare(tb);
      });
    }
    this.byKind = byKind;
  }

  private ensureWarm(): void {
    // A unit test (or a read before boot) may touch the surface before
    // warm — start empty so reads return empties rather than throwing.
    if (this.topics === null) {
      this.topics = new Map();
      this.byKind = new Map();
    }
  }

  /** Singleton refusal (mirrors RecipeCatalogue / SoulCatalogue). */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        "HelpCatalogue is a system singleton and cannot be destructed; " +
        "use forceDestruct (admin-gated) if you really mean it",
    };
  }
}


// ── The collection projector — one topic per authored schema doc ──────

/**
 * Resolve each doc's owner class and harvest its `fieldMeta`.
 *
 * ⭐ D3, made real: the doc does NOT carry a field list. `fieldMeta` is
 * what the `TemplateApplier` actually reflects on, so a YAML restating it would
 * be two copies of one sentence and the copy that drifts is the one
 * nobody executes. Adding a persistent field to `LedgerEntry` changes
 * `help bank_ledger` with no edit to `bank_ledger.yaml`.
 *
 * `StuffApi.loadClassByPath` is the one place a class path becomes a
 * class — `ownerModule` is gated by `pnpm lint:schema` against the file
 * the class is really declared in, so it cannot dangle. A resolve that
 * fails anyway degrades to no field list rather than to no topic: the
 * purpose and the invariants are still worth reading.
 */
async function harvestFields(
  docs: SchemaDoc[]
): Promise<Map<string, FieldMeta>> {
  const out = new Map<string, FieldMeta>();
  for (const doc of docs) {
    if (doc.ownerModule === null) continue;
    try {
      const owner = await StuffApi.loadClassByPath(doc.ownerModule);
      if (typeof owner !== 'function') continue;
      out.set(doc.collection, MixinApi.getAllFieldMeta(owner as AnyConstructor));
    } catch {
      // Degrade to no field list; the rest of the topic still reads.
    }
  }
  return out;
}

/** The sandbox policy in plain words — never `{ verb: 'stamp' }`. */
function sandboxSentence(doc: SchemaDoc): string {
  const policy = doc.sandbox;
  switch (policy.verb) {
    case 'stamp':
      return (
        'Inside a sandbox circle, a write here is STAMPED with the ' +
        'circle: it happens for real while you are in there, field reads ' +
        'never see it, and leaving the circle discards it.'
      );
    case 'refuse':
      return (
        'Inside a sandbox circle, a write here is REFUSED. This holds ' +
        'state the world outside the circle depends on, and a circle may ' +
        'not change it.'
      );
    case 'pass':
      return policy.mark
        ? 'Inside a sandbox circle, a write here PASSES — it is real and ' +
            'it stays — and the row is marked with the circle it happened ' +
            'in. Nothing filters reads by that mark.'
        : 'Inside a sandbox circle, a write here PASSES: it is real and ' +
            'it stays. What governs it is title, not where you were standing.';
    case 'shadow':
      return (
        'Inside a sandbox circle, a write here is SKIPPED. This is a ' +
        'rebuildable cache, and a reader in a circle derives the answer ' +
        'live from the ledger underneath instead.'
      );
  }
}

/** The reset disposition in plain words. */
function resetSentence(doc: SchemaDoc): string {
  const reset = doc.reset;
  if (reset.verb === 'wipe') {
    return 'The nightly reset EMPTIES this collection.';
  }
  if (reset.verb === 'keep') {
    return `The nightly reset KEEPS this collection, because ${reset.because}.`;
  }
  return (
    'The nightly reset empties this collection EXCEPT the rows it is ' +
    `told to spare, because ${reset.because}.`
  );
}

/** `{ subject: 1, at: -1 }` → `subject ascending, at descending`. */
function keyPhrase(keys: Readonly<Record<string, 1 | -1 | 'text'>>): string {
  return Object.entries(keys)
    .map(([field, direction]) => {
      if (direction === 'text') return `${field} (full text)`;
      return `${field} ${direction === 1 ? 'ascending' : 'descending'}`;
    })
    .join(', ');
}

/** The field list, harvested from the owner class. */
function fieldLines(meta: FieldMeta | undefined): string[] {
  if (!meta) return [];
  const rows: string[] = [];
  for (const [field, entry] of Object.entries(meta)) {
    if (!entry) continue;
    const notes: string[] = [];
    if (entry.persistent) notes.push('stored');
    if (entry.instruction) notes.push('applied at hydrate');
    if (entry.marshaller) notes.push(`via ${entry.marshaller}`);
    if (entry.stackIdentity) notes.push('part of stack identity');
    if (entry.ref) notes.push(`points at other stuff (${entry.ref})`);
    if (entry.lifetime) notes.push(`lifetime ${entry.lifetime}`);
    rows.push(
      notes.length > 0 ? `  ${field} — ${notes.join(', ')}` : `  ${field}`
    );
  }
  return rows;
}

/** Assemble the body of one collection topic. */
function renderCollectionBody(doc: SchemaDoc, meta: FieldMeta | undefined): string {
  const lines: string[] = [doc.collection, '', doc.purpose];

  if (doc.invariants.length > 0) {
    lines.push('', 'Always true here:');
    for (const invariant of doc.invariants) lines.push(`  - ${invariant}`);
  }

  const fields = fieldLines(meta);
  if (fields.length > 0) {
    lines.push('', `Fields (from ${doc.owner}):`, ...fields);
  } else if (doc.owner) {
    lines.push('', `Written by ${doc.owner}.`);
  } else {
    lines.push(
      '',
      'No record class owns this collection — everything that writes here ' +
        'goes straight through PersistApi.'
    );
  }

  if (doc.indexes.length > 0) {
    lines.push('', 'Indexes, and what each one is for:');
    for (const index of doc.indexes) {
      const flags: string[] = [];
      if (index.unique) flags.push('unique');
      if (index.text) flags.push('full-text');
      if (index.expireAfterSeconds !== undefined) flags.push('expiring');
      const head = flags.length > 0 ? ` [${flags.join(', ')}]` : '';
      lines.push(`  ${keyPhrase(index.keys)}${head}`);
      for (const line of index.why.split('\n')) {
        if (line.trim().length > 0) lines.push(`    ${line.trim()}`);
      }
    }
  } else {
    lines.push('', 'No indexes — nothing queries this by anything but its id.');
  }

  lines.push('', sandboxSentence(doc), '', resetSentence(doc));
  lines.push('', `The subsystem doc that owns this: docs/subsystems/${doc.subsystem}`);
  return lines.join('\n');
}

/**
 * One `HelpTopic` per schema doc — the third projector, harvesting
 * exactly as the other two do. Nothing is registered; the directory IS
 * the roster.
 */
function projectCollections(
  docs: SchemaDoc[],
  fields: Map<string, FieldMeta>
): HelpTopic[] {
  const out: HelpTopic[] = [];
  for (const doc of docs) {
    out.push({
      id: `collection.${doc.collection}`,
      kind: 'collection',
      title: doc.collection,
      summary: doc.summary,
      keywords: [
        doc.collection,
        ...doc.collection.split('_'),
        ...(doc.owner ? [doc.owner.toLowerCase()] : []),
        'collection',
        'persistence',
      ],
      body: renderCollectionBody(doc, fields.get(doc.collection)),
      relations: [],
      // ⚠ Never a spoiler: how the world remembers things is not a
      // secret, and the capability floor this cycle is anonymous.
      spoiler: false,
      source: { subdivision: 'persistence', ref: doc.collection },
    });
  }
  return out;
}

// ── Pure render helpers — assemble topic bodies as plain text; rebuild()
//    escapes each one to valid MML before the index is published. ───────

function toIndexEntry(t: HelpTopic): HelpIndexEntry {
  return {
    id: t.id,
    kind: t.kind,
    title: t.title,
    summary: t.summary,
    keywords: t.keywords,
  };
}

function classify(
  name: string,
  module: string,
  mixinConcepts: Set<string>
): HelpKind {
  if (mixinConcepts.has(name)) return "mixin";
  if (name.endsWith("Api") && module.startsWith("api/")) return "api";
  return "type";
}

function renderMixinBody(
  concept: string,
  summary: string,
  conferred: AuthorSurfaceMember[]
): string {
  const lines: string[] = [concept];
  if (summary) lines.push("", summary);
  if (conferred.length === 0) {
    lines.push("", "(no authored documentation)");
    return lines.join("\n");
  }
  lines.push("", "Confers:");
  for (const m of conferred) {
    lines.push(`  ${m.signature}`);
    if (m.summary) lines.push(`    ${m.summary}`);
  }
  return lines.join("\n");
}

function renderApiLandingBody(
  face: string,
  members: AuthorSurfaceMember[]
): string {
  const lines: string[] = [face, "", "Members:"];
  for (const m of members) {
    lines.push(`  ${m.signature}`);
    if (m.summary) lines.push(`    ${m.summary}`);
  }
  return lines.join("\n");
}

function renderMemberBody(m: AuthorSurfaceMember): string {
  const lines: string[] = [m.signature];
  if (m.summary) lines.push("", m.summary);
  if (m.params && m.params.length > 0) {
    lines.push("", "Parameters:");
    for (const p of m.params) lines.push(`  ${p.name} — ${p.text}`);
  }
  if (m.returns) lines.push("", `Returns: ${m.returns}`);
  if (m.examples && m.examples.length > 0) {
    lines.push("", "Examples:");
    for (const ex of m.examples) lines.push(`  ${ex}`);
  }
  return lines.join("\n");
}

/**
 * Load every authored concept as a help topic.
 *
 * ⭐ It reads `help-concept` **documents**: a concept is authored
 * reference data with no runtime existence — nothing writes one, nothing
 * acts on one, nothing finds one with MQL (documents path identity, D6).
 *
 * ⚠ A row missing its key or title is skipped LOUDLY rather than taking
 * the index down with it — the `ArchetypeCatalogue` rule, and the reason
 * a malformed pack row degrades one topic instead of the rulebook.
 */
async function loadConceptTopics(): Promise<HelpTopic[]> {
  let rows: Array<{ path: string; data: Record<string, unknown> }> = [];
  try {
    const { DocumentApi } = await import("../../../api/document");
    rows = (await DocumentApi.listOfKind("help-concept")).map((d) => ({
      path: d.getPath(),
      data: d.getData(),
    }));
  } catch {
    // No store (pre-boot, a unit test): no concepts, and every other
    // projector is unaffected.
    return [];
  }
  const leaf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);
  const out: HelpTopic[] = [];
  for (const row of rows) {
    const d = row.data;
    // ⭐ A concept's word is its path's leaf (a typed word: `help nitrogen`).
    const key = leaf(row.path);
    const title = typeof d.title === "string" ? d.title : "";
    if (title === "") {
      console.warn(`HelpCatalogue: skipping help concept ${row.path} — it has no title`);
      continue;
    }
    const keywords = Array.isArray(d.keywords)
      ? (d.keywords as unknown[]).filter((k): k is string => typeof k === "string")
      : [];
    const seeAlso = Array.isArray(d.seeAlso)
      ? (d.seeAlso as unknown[]).filter((k): k is string => typeof k === "string")
      : [];
    out.push({
      id: `concept.${key}`,
      kind: "concept",
      title,
      summary: typeof d.summary === "string" ? d.summary : "",
      keywords: [key, ...keywords],
      body: typeof d.body === "string" ? d.body : "",
      // `seeAlso` cites other concepts by PATH; a topic id is `concept.<word>`.
      relations: seeAlso.map((other) => ({
        kind: "see-also" as const,
        targetId: `concept.${leaf(other)}`,
        targetTitle: leaf(other),
      })),
      spoiler: false,
      source: { subdivision: "commands", ref: `concept:${key}` },
    });
  }
  // ⭐ `help conduct` — now bare `conduct` (moderation-go-live W5, W11): the conduct code is a
  // second harvested document — read by PATH through `ModerationApi`, the
  // one reader that knows which path is in force — so the rulebook and the
  // code a sanction cites are one text, never a copy.
  if (!out.some((t) => t.id === "concept.conduct")) {
    const conduct = await loadConductTopic();
    if (conduct) out.push(conduct);
  }
  return out;
}

/**
 * The conduct code as the `concept.conduct` topic: its preamble, every
 * rule by its number (a retired rule keeps its number, marked), what it
 * does not cover and how it is enforced. Absent before the code is
 * installed.
 *
 * @nothing no store (a unit world, pre-boot) or no code installed at the path the setting names.
 */
async function loadConductTopic(): Promise<HelpTopic | null> {
  let code: ConductCode | null = null;
  try {
    const { ModerationApi } = await import("../../../api/moderation");
    code = await ModerationApi.conduct();
  } catch {
    // @quiet no store (pre-boot, a unit test): the rulebook goes on without it.
    return null;
  }
  if (code === null) return null;
  const rules = code.rules.map((r) =>
    r.retired ? `${r.number}. (retired) ${r.title}` : `${r.number}. ${r.title} ${r.text}`.trim(),
  );
  const body = [
    `${code.title} — ${code.status}`,
    "",
    code.applies,
    "",
    code.preamble,
    "",
    ...rules,
    "",
    `What this code does not cover: ${code.notCovered}`,
    "",
    `How it's enforced: ${code.enforcement}`,
    "",
    "Cite a rule by its number: `conduct report --rule 2`, `mod mute --rule 2`. The public log of every act is `conduct log`.",
  ].join("\n");
  return {
    id: "concept.conduct",
    kind: "concept",
    title: code.title,
    summary: "The rules every place Saxonberg gathers keeps, by number — what a report and a sanction cite.",
    keywords: ["conduct", "rules", "code", "moderation"],
    body: Mml.escape(body),
    relations: [],
    spoiler: false,
    source: { subdivision: "commands", ref: "concept:conduct" },
  };
}


// ── The law projector — the Compact's laws as reference entries (cms D21) ──

/**
 * Every law of the Compact that parses, read by the ONE reader of a law's
 * shape (`LawCatalogue`). Only the Compact's root: a body's own rules and a
 * realm's `local-law` get no entry (ruling 15).
 *
 * @nothing no store (a unit world, pre-boot): no law topics, and every other projector is unaffected.
 */
async function loadCompactLaws(): Promise<readonly Law[]> {
  try {
    const { default: Catalogue } = await import("./LawCatalogue");
    const laws = StuffApi.singletonSync("/platform/idea/catalogue/LawCatalogue", () => new Catalogue());
    return await laws.laws();
  } catch {
    // @quiet no document store yet (pre-boot, a unit test): the rulebook goes on without laws.
    return [];
  }
}

/**
 * One law as a reference entry: its title, then each article and provision
 * by its number, in the document's order, nested under its parent; a
 * repealed provision keeps its number and reads *repealed*. No typed clause,
 * no relations, no *cited by* (ruling 15).
 */
function projectLaw(law: Law): HelpTopic {
  const leaf = law.getLeaf();
  const lines: string[] = [law.getTitle()];
  const walk = (entries: readonly LawLine[], depth: number): void => {
    for (const line of entries) {
      const indent = "  ".repeat(depth);
      if (line.title !== undefined) {
        lines.push("", `${indent}${line.id ? `${line.id}. ` : ""}${line.title}${line.text ? ` ${line.text}` : ""}`);
      } else {
        lines.push(`${indent}${line.id} ${line.repealed ? "repealed" : line.text}`.trimEnd());
      }
      walk(line.provisions, line.title !== undefined ? depth : depth + 1);
    }
  };
  walk(law.getArticles(), 0);
  return {
    id: `law.${leaf}`,
    kind: "law",
    title: law.getTitle(),
    summary: "",
    keywords: [leaf],
    body: Mml.escape(lines.join("\n")),
    relations: [],
    spoiler: false,
    source: { subdivision: "commands", ref: `law:${leaf}` },
  };
}
