/**
 * DisciplineCatalogue — singleton Idea owning the runtime Catalog: the
 * authored, typed field-of-study graph the advancement substrate measures
 * against.
 *
 * Lives at `/platform/idea/catalogue/DisciplineCatalogue`, per the singleton-in-`obj/`
 * convention. The cache is transient instance state; the source of truth
 * is the per-Discipline leaf templates under
 * `/platform/idea/Discipline/` in the `content` collection. Discipline
 * templates are pure data (`key` / `channel` / edges / `conferrals`), so
 * the catalogue loads descriptors directly from the template docs — no
 * need to clone them as live Stuff (the `SoulCatalogue` recipe).
 *
 * **Read-only canon.** Disciplines are authored as templates and warmed on
 * a character's first band read, never at boot (documents D11); there is no
 * runtime mutation surface this increment. Edges are
 * stored and queryable; their consumption (prerequisite gating, evidence
 * propagation) is deferred — the catalogue just exposes the graph.
 *
 * Keyed on the durable Discipline `key` (not templatePath), so additive
 * Catalog evolution (re-pathing, new branches) never invalidates the
 * edges or the recorded Transcript evidence that reference it.
 *
 * Not a persisted record. The seed YAML is `{ class:
 * /platform/idea/catalogue/DisciplineCatalogue, data: {} }`.
 */

import { DocumentNotResidentError } from "../../../lib/errors";
import { Idea } from "../../../lib/stuff/Idea";
import { Template } from "../../../lib/stuff/Template";
import Discipline, {
  DISCIPLINE_CHANNELS,
  type DisciplineChannel,
  type DisciplineDescriptor,
  type ConferralRule,
} from "../Discipline";
import { CompetenceBand } from "../../../lib/advancement/CompetenceBand";
import type { VetoResult } from "../../../lib/errors";
import type { EvictionContext } from '../../../lib/stuff/Stuff';

import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
const DisciplineCatalogueBase = Idea;

export default class DisciplineCatalogue extends DisciplineCatalogueBase {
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
  /**
   * Transient runtime cache keyed by Discipline `key`. `null` means "not
   * built yet"; warmed in `onCreate` (or lazily on first access in a
   * unit test that skips the clone pipeline). HMR drops it back to `null`.
   *
   * TypeScript `private` per the domain-code default — the mixin proxy
   * receiver can't reach `#`-private slots.
   */
  private cache: Map<string, DisciplineDescriptor> | null = null;

  /** The Disciplines whose band is read off the body, with the stock each reads; loaded with {@link cache}. */
  private onTheBody: ReadonlyArray<{ key: string; stock: string }> = [];

  /**
   * The authored descriptor for `key`, or `null` if no such Discipline is
   * cataloged. (There is no derived fallback — a
   * Discipline either exists in the canon or it does not.)
   */
  public getDiscipline(key: string): DisciplineDescriptor | null {
    this.ensureCache();
    return this.cache!.get(key) ?? null;
  }

  /** Whether `key` names a cataloged Discipline. */
  public has(key: string): boolean {
    this.ensureCache();
    return this.cache!.has(key);
  }

  /** Every authored descriptor (defensive copies). */
  public allDisciplines(): DisciplineDescriptor[] {
    this.ensureCache();
    return [...this.cache!.values()].map(cloneDescriptor);
  }

  /** The `requires` edge targets (Discipline keys) for `key`. */
  /**
   * Whether the dictionary has read its rows — a world always has; a bare
   * test world's empty fixture knows nothing to check a name against.
   */
  public isWarm(): boolean {
    return this.cache !== null && this.cache.size > 0;
  }

  public getRequires(key: string): string[] {
    return [...(this.getDiscipline(key)?.requires ?? [])];
  }

  /** The `specializes` edge targets for `key`. */
  public getSpecializes(key: string): string[] {
    return [...(this.getDiscipline(key)?.specializes ?? [])];
  }

  /** The `synergizes` edge targets for `key`. */
  public getSynergizes(key: string): string[] {
    return [...(this.getDiscipline(key)?.synergizes ?? [])];
  }

  /** The body stock a conditioning Discipline's band reads (`''` if none). */
  public getStock(key: string): string {
    return this.getDiscipline(key)?.stock ?? "";
  }

  /**
   * The Disciplines that name a body stock, and the stock each reads. Every
   * read of a person's bands asks, so it is the few that do and not the canon.
   */
  public readOffTheBody(): ReadonlyArray<{ key: string; stock: string }> {
    this.ensureCache();
    return this.onTheBody;
  }

  /** The band-gated conferral rules authored on `key`. */
  public getConferrals(key: string): ConferralRule[] {
    return (this.getDiscipline(key)?.conferrals ?? []).map((c) => ({
      band: c.band,
      verbs: [...c.verbs],
    }));
  }

  /**
   * Warm the cache from the `content` collection — one query, on the first
   * reach (`StuffApi.singleton`), never at boot; then the surface is sync.
   */
  public override async onCreate(_context?: unknown): Promise<void> {
    await this.loadCacheFromTemplates();
  }

  /** Drop the cache; next access rebuilds. Fired by HMR on template churn. */
  public invalidateCache(): void {
    this.cache = null;
  }

  /** Singleton refusal — mirrors `SoulCatalogue.canDestruct`. */
  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason:
        "DisciplineCatalogue is a system singleton and cannot be destructed; " +
        "use forceDestruct (admin-gated) if you really mean it",
    };
  }

  private ensureCache(): void {
    if (this.cache !== null) return;
    // Reached only through `StuffApi.singleton`, whose onCreate warms it; a
    // cold read is an engine defect, never "no such discipline" (documents
    // D11 — the dictionary is never booted).
    throw new DocumentNotResidentError("discipline", "/platform/idea/catalogue/DisciplineCatalogue");
  }

  /**
   * Read every Discipline template — BY CLASS, wherever a pack shipped
   * it (the platform's trade disciplines under `/platform/idea/Discipline/`,
   * arcana's under `/system/arcana/idea/Discipline/`) — directly from the
   * `content` collection and populate the cache, keyed by the authored
   * `key`. Skips the runtime Stuff layer entirely.
   */
  private async loadCacheFromTemplates(): Promise<void> {
    const templates = await Template.findByClass(Discipline.CLASS_PATH);
    const map = new Map<string, DisciplineDescriptor>();
    for (const tpl of templates) {
      if (tpl.abstract === true) continue; // a kind (idea-rows D2.1)
      const descriptor = buildDescriptor(tpl.data);
      if (descriptor) map.set(descriptor.key, descriptor);
    }
    this.cache = map;
    this.onTheBody = [...map.values()].flatMap((d) => (d.stock ? [{ key: d.key, stock: d.stock }] : []));
  }
}

/**
 * The channel a row that states none is on: `Discipline`'s own initializer
 * (`public channel = "skill"`), restated here because this reader never
 * hydrates one. `DisciplineCatalogue.test.ts` pins the two equal.
 */
const DEFAULT_CHANNEL: DisciplineChannel = "skill";

/** Coerce a string array from loosely-typed template data. */
function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string");
}

/** Coerce the conferral rules from template data, dropping malformed entries. */
function conferralRules(value: unknown): ConferralRule[] {
  if (!Array.isArray(value)) return [];
  const rules: ConferralRule[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as { band?: unknown; verbs?: unknown };
    if (!CompetenceBand.isBand(r.band)) continue;
    rules.push({ band: r.band, verbs: stringArray(r.verbs) });
  }
  return rules;
}

/**
 * Build a {@link DisciplineDescriptor} from a template's `data`, or `null`
 * if it lacks the minimum (a non-empty `key` and a valid `channel`).
 */
function buildDescriptor(data: unknown): DisciplineDescriptor | null {
  if (!data || typeof data !== "object") return null;
  const d = data as {
    key?: unknown;
    channel?: unknown;
    label?: unknown;
    description?: unknown;
    iscedf?: unknown;
    requires?: unknown;
    specializes?: unknown;
    synergizes?: unknown;
    conferrals?: unknown;
    stock?: unknown;
    verb?: unknown;
  };
  if (typeof d.key !== "string" || d.key.length === 0) return null;
  // ⚠ The catalogue reads the RAW row, never a hydrated Discipline, so it
  // must apply the class's own default itself: a row states `channel` only
  // when it is not `skill` (`Discipline.channel = "skill"`; arm D of
  // `lint:row-repeats` cut the 87 restated `channel: skill` lines in
  // agent-rows, and this read then dropped every one of those Disciplines).
  const channel = d.channel === undefined ? DEFAULT_CHANNEL : d.channel;
  if (!DISCIPLINE_CHANNELS.includes(channel as DisciplineChannel)) {
    return null;
  }
  return {
    key: d.key,
    channel: channel as DisciplineChannel,
    label:
      typeof d.label === "string" && d.label.length > 0 ? d.label : d.key,
    description: typeof d.description === "string" ? d.description : "",
    iscedf: typeof d.iscedf === "string" ? d.iscedf : "",
    requires: stringArray(d.requires),
    specializes: stringArray(d.specializes),
    synergizes: stringArray(d.synergizes),
    conferrals: conferralRules(d.conferrals),
    stock: typeof d.stock === "string" ? d.stock.trim() : "",
    verb: typeof d.verb === "string" ? d.verb.trim() : "",
  };
}

/** Deep-ish copy so callers can't mutate the cached descriptor. */
function cloneDescriptor(d: DisciplineDescriptor): DisciplineDescriptor {
  return {
    ...d,
    requires: [...d.requires],
    specializes: [...d.specializes],
    synergizes: [...d.synergizes],
    conferrals: d.conferrals.map((c) => ({ band: c.band, verbs: [...c.verbs] })),
  };
}
